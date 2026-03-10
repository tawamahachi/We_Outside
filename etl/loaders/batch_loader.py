"""
Batch Supabase loader — inserts all migration data using bulk operations.
Much faster than one-by-one since it minimizes HTTP round-trips.
"""

from __future__ import annotations
import json
import logging
from typing import Optional

from supabase import create_client, Client

from etl.config import SUPABASE_URL, SUPABASE_SERVICE_KEY, DAY_NAME_TO_INT
from etl.schema import (
    ParsedRestaurant, ParsedMenuCategory, ParsedMenuItem,
    ParsedLocation, slugify,
)

logger = logging.getLogger("etl.batch_loader")

BATCH_SIZE = 50  # rows per insert call


class BatchLoader:
    """
    Bulk-inserts parsed restaurant data into Supabase.
    Designed for initial migration — clears existing data first.
    """

    def __init__(self, url: str = "", key: str = ""):
        self.url = url or SUPABASE_URL
        self.key = key or SUPABASE_SERVICE_KEY
        if not self.url or not self.key:
            raise ValueError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required")
        self.client: Client = create_client(self.url, self.key)

    def clear_all(self):
        """Delete all data (child tables first due to FK constraints)."""
        tables = [
            "reviews", "popular_times", "open_hours",
            "menu_items", "menu_categories",
            "submissions", "locations", "restaurants",
        ]
        for t in tables:
            self.client.table(t).delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()
            logger.info(f"  Cleared {t}")

    def _batch_insert(self, table: str, rows: list[dict]) -> list[dict]:
        """Insert rows in batches with retry, returning all inserted rows with IDs."""
        import time
        all_results = []
        for i in range(0, len(rows), BATCH_SIZE):
            chunk = rows[i : i + BATCH_SIZE]
            for attempt in range(3):
                try:
                    result = self.client.table(table).insert(chunk).execute()
                    all_results.extend(result.data)
                    break
                except Exception as e:
                    if attempt < 2:
                        wait = 2 ** attempt
                        logger.warning(f"  Retry {attempt+1}/3 for {table} batch {i//BATCH_SIZE}: {e}")
                        time.sleep(wait)
                    else:
                        logger.error(f"  Failed batch {i//BATCH_SIZE} for {table}: {e}")
                        raise
        return all_results

    def _safe_cid(self, cid_val) -> Optional[str]:
        """Safely convert google_cid — skip oversized values for BIGINT columns."""
        if cid_val is None:
            return None
        try:
            v = int(cid_val)
            if v > 9223372036854775807:
                return None
            return str(v)
        except (ValueError, TypeError):
            return None

    def load_all(self, restaurants: list[ParsedRestaurant]):
        """
        Bulk-load all restaurants with locations, menus, reviews, etc.
        """
        # ── 1. Insert restaurants ─────────────────────────────────────────
        rest_rows = []
        slug_to_parsed: dict[str, ParsedRestaurant] = {}
        for r in restaurants:
            slug = slugify(r.name)
            rest_rows.append({
                "name": r.name,
                "slug": slug,
                "menu_raw": r.menu_raw or "",
            })
            slug_to_parsed[slug] = r

        logger.info(f"Inserting {len(rest_rows)} restaurants...")
        inserted_rests = self._batch_insert("restaurants", rest_rows)
        slug_to_id = {row["slug"]: row["id"] for row in inserted_rests}
        logger.info(f"  ✓ {len(inserted_rests)} restaurants inserted")

        # ── 2. Insert locations ───────────────────────────────────────────
        loc_rows = []
        loc_meta = []  # parallel list: (restaurant_slug, location_index)
        seen_place_ids: set[str] = set()
        for slug, rid in slug_to_id.items():
            parsed = slug_to_parsed[slug]
            for loc_idx, loc in enumerate(parsed.locations):
                # Deduplicate by place_id
                if loc.place_id:
                    if loc.place_id in seen_place_ids:
                        logger.debug(f"  Skipping duplicate place_id: {loc.place_id}")
                        continue
                    seen_place_ids.add(loc.place_id)

                loc_rows.append({
                    "restaurant_id": rid,
                    "title": loc.title or None,
                    "address": loc.address,
                    "latitude": loc.latitude,
                    "longitude": loc.longitude,
                    "category": loc.category,
                    "phone": loc.phone,
                    "website": loc.website,
                    "status": loc.status,
                    "place_id": loc.place_id,
                    "google_cid": self._safe_cid(loc.google_cid),
                    "google_maps_link": loc.google_maps_link,
                    "thumbnail": loc.thumbnail,
                    "timezone": loc.timezone,
                    "review_count": loc.review_count,
                    "review_rating": loc.review_rating,
                    "plus_code": loc.plus_code,
                    "images": json.dumps(loc.images) if loc.images else "[]",
                    "about": json.dumps(loc.about) if loc.about else "[]",
                    "owner": json.dumps(loc.owner) if loc.owner else None,
                    "complete_address": json.dumps(loc.complete_address) if loc.complete_address else None,
                    "reservations": json.dumps(loc.reservations) if loc.reservations else None,
                    "order_online": json.dumps(loc.order_online) if loc.order_online else None,
                    "emails": loc.emails,
                })
                loc_meta.append((slug, loc_idx))

        logger.info(f"Inserting {len(loc_rows)} locations...")
        inserted_locs = self._batch_insert("locations", loc_rows)
        logger.info(f"  ✓ {len(inserted_locs)} locations inserted")

        # Build location_id lookup: (slug, loc_index) → location_id
        loc_id_map: dict[tuple[str, int], str] = {}
        for i, row in enumerate(inserted_locs):
            loc_id_map[loc_meta[i]] = row["id"]

        # ── 3. Insert open_hours ──────────────────────────────────────────
        oh_rows = []
        for (slug, loc_idx), lid in loc_id_map.items():
            parsed = slug_to_parsed[slug]
            loc = parsed.locations[loc_idx]
            if loc.open_hours and isinstance(loc.open_hours, dict):
                for day_name, time_ranges in loc.open_hours.items():
                    day_int = DAY_NAME_TO_INT.get(day_name.lower())
                    if day_int is not None and isinstance(time_ranges, list):
                        oh_rows.append({
                            "location_id": lid,
                            "day_of_week": day_int,
                            "time_ranges": time_ranges,
                        })

        if oh_rows:
            logger.info(f"Inserting {len(oh_rows)} open_hours rows...")
            self._batch_insert("open_hours", oh_rows)
            logger.info(f"  ✓ {len(oh_rows)} open_hours inserted")

        # ── 4. Insert popular_times ───────────────────────────────────────
        pt_rows = []
        for (slug, loc_idx), lid in loc_id_map.items():
            parsed = slug_to_parsed[slug]
            loc = parsed.locations[loc_idx]
            if loc.popular_times and isinstance(loc.popular_times, dict):
                for day_name, hours in loc.popular_times.items():
                    day_int = DAY_NAME_TO_INT.get(day_name.lower())
                    if day_int is None or not isinstance(hours, dict):
                        continue
                    for hour_str, pct in hours.items():
                        try:
                            pt_rows.append({
                                "location_id": lid,
                                "day_of_week": day_int,
                                "hour": int(hour_str),
                                "busyness_pct": int(pct),
                            })
                        except (TypeError, ValueError):
                            continue

        if pt_rows:
            logger.info(f"Inserting {len(pt_rows)} popular_times rows...")
            self._batch_insert("popular_times", pt_rows)
            logger.info(f"  ✓ {len(pt_rows)} popular_times inserted")

        # ── 5. Insert reviews ─────────────────────────────────────────────
        rev_rows = []
        for (slug, loc_idx), lid in loc_id_map.items():
            parsed = slug_to_parsed[slug]
            loc = parsed.locations[loc_idx]
            for review in loc.user_reviews:
                author = review.get("Name") or review.get("name")
                if author:
                    rev_rows.append({
                        "location_id": lid,
                        "author_name": author,
                        "rating": review.get("Rating") or review.get("rating"),
                        "description": review.get("Description") or review.get("description"),
                        "review_date": review.get("When") or review.get("when"),
                        "profile_picture": review.get("ProfilePicture") or review.get("profile_picture"),
                    })

        if rev_rows:
            logger.info(f"Inserting {len(rev_rows)} reviews...")
            self._batch_insert("reviews", rev_rows)
            logger.info(f"  ✓ {len(rev_rows)} reviews inserted")

        # ── 6. Insert menu_categories ─────────────────────────────────────
        cat_rows = []
        cat_meta = []  # (slug, cat_index)
        for slug, rid in slug_to_id.items():
            parsed = slug_to_parsed[slug]
            for cat_idx, cat in enumerate(parsed.menu_categories):
                cat_rows.append({
                    "restaurant_id": rid,
                    "name": cat.name,
                    "sort_order": cat_idx,
                    "source": cat.source,
                })
                cat_meta.append((slug, cat_idx))

        if cat_rows:
            logger.info(f"Inserting {len(cat_rows)} menu categories...")
            inserted_cats = self._batch_insert("menu_categories", cat_rows)
            logger.info(f"  ✓ {len(inserted_cats)} categories inserted")

            # Build category_id lookup
            cat_id_map: dict[tuple[str, int], str] = {}
            for i, row in enumerate(inserted_cats):
                cat_id_map[cat_meta[i]] = row["id"]

            # ── 7. Insert menu_items ──────────────────────────────────────
            item_rows = []
            for (slug, cat_idx), cid in cat_id_map.items():
                parsed = slug_to_parsed[slug]
                rid = slug_to_id[slug]
                cat = parsed.menu_categories[cat_idx]
                for item in cat.items:
                    item_rows.append({
                        "category_id": cid,
                        "restaurant_id": rid,
                        "name": item.name,
                        "price": float(item.price) if item.price is not None else None,
                        "description": item.description,
                        "item_type": item.item_type,
                    })

            if item_rows:
                logger.info(f"Inserting {len(item_rows)} menu items...")
                self._batch_insert("menu_items", item_rows)
                logger.info(f"  ✓ {len(item_rows)} menu items inserted")

    def print_counts(self):
        """Print row counts for all tables."""
        print("\n═══ Database Counts ═══")
        for t in ["restaurants", "locations", "open_hours", "popular_times",
                   "reviews", "menu_categories", "menu_items"]:
            r = self.client.table(t).select("id", count="exact").limit(0).execute()
            print(f"  {t}: {r.count}")
        print("═══════════════════════\n")
