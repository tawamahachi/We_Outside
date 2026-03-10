"""
Supabase loader — upserts parsed restaurant data into the database.
Handles deduplication, additive merges, and logging.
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

logger = logging.getLogger("etl.loader")


class LoaderStats:
    """Tracks insert/update/skip counts per table."""
    def __init__(self):
        self.counts: dict[str, dict[str, int]] = {}

    def record(self, table: str, action: str):
        self.counts.setdefault(table, {"insert": 0, "update": 0, "skip": 0})
        self.counts[table][action] = self.counts[table].get(action, 0) + 1

    def summary(self) -> str:
        lines = []
        for table, actions in sorted(self.counts.items()):
            parts = [f"{a}: {c}" for a, c in actions.items() if c > 0]
            lines.append(f"  {table}: {', '.join(parts)}")
        return "\n".join(lines) if lines else "  (no operations)"


class SupabaseLoader:
    """
    Loads ParsedRestaurant objects into Supabase.
    
    Strategy:
      - Restaurants: upsert by name (ON CONFLICT on slug)
      - Locations: upsert by place_id when available, else by title + close coords
      - Menu categories: upsert by (restaurant_id, name)
      - Menu items: additive — skip if same (restaurant, category, item name) exists
    """

    def __init__(self, url: str = "", key: str = ""):
        self.url = url or SUPABASE_URL
        self.key = key or SUPABASE_SERVICE_KEY
        if not self.url or not self.key:
            raise ValueError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required")
        self.client: Client = create_client(self.url, self.key)
        self.stats = LoaderStats()
        # Caches to avoid repeated lookups
        self._restaurant_cache: dict[str, str] = {}  # slug → id
        self._category_cache: dict[str, str] = {}    # "rest_id|cat_name" → id

    def _get_or_create_restaurant(self, parsed: ParsedRestaurant) -> str:
        """Returns restaurant UUID, creating if needed."""
        slug = slugify(parsed.name)

        # Check cache
        if slug in self._restaurant_cache:
            return self._restaurant_cache[slug]

        # Check DB
        result = (
            self.client.table("restaurants")
            .select("id")
            .eq("slug", slug)
            .maybe_single()
            .execute()
        )

        if result and result.data:
            rid = result.data["id"]
            self._restaurant_cache[slug] = rid
            return rid

        # Insert
        data = {
            "name": parsed.name,
            "slug": slug,
            "menu_raw": parsed.menu_raw or "",
        }
        result = self.client.table("restaurants").insert(data).execute()
        rid = result.data[0]["id"]
        self._restaurant_cache[slug] = rid
        self.stats.record("restaurants", "insert")
        logger.info(f"Created restaurant: {parsed.name} ({rid})")
        return rid

    def _upsert_location(self, restaurant_id: str, loc: ParsedLocation) -> Optional[str]:
        """Upsert a location, deduplicating by place_id or title+coords."""
        # Try by place_id first
        if loc.place_id:
            result = (
                self.client.table("locations")
                .select("id")
                .eq("place_id", loc.place_id)
                .maybe_single()
                .execute()
            )
            if result and result.data:
                # Update existing
                lid = result.data["id"]
                update_data = self._location_to_dict(restaurant_id, loc)
                self.client.table("locations").update(update_data).eq("id", lid).execute()
                self.stats.record("locations", "update")
                return lid

        # Try by title similarity (same restaurant)
        if loc.title:
            result = (
                self.client.table("locations")
                .select("id, title")
                .eq("restaurant_id", restaurant_id)
                .execute()
            )
            for existing in (result.data or []):
                if existing["title"] and existing["title"].lower().strip() == loc.title.lower().strip():
                    lid = existing["id"]
                    update_data = self._location_to_dict(restaurant_id, loc)
                    self.client.table("locations").update(update_data).eq("id", lid).execute()
                    self.stats.record("locations", "update")
                    return lid

        # Insert new
        data = self._location_to_dict(restaurant_id, loc)
        result = self.client.table("locations").insert(data).execute()
        lid = result.data[0]["id"]
        self.stats.record("locations", "insert")

        # Insert open_hours
        if loc.open_hours and isinstance(loc.open_hours, dict):
            self._insert_open_hours(lid, loc.open_hours)

        # Insert popular_times
        if loc.popular_times and isinstance(loc.popular_times, dict):
            self._insert_popular_times(lid, loc.popular_times)

        # Insert reviews
        for review in loc.user_reviews:
            self._insert_review(lid, review)

        return lid

    def _location_to_dict(self, restaurant_id: str, loc: ParsedLocation) -> dict:
        # Safely handle google_cid — may be stored as TEXT or BIGINT depending on migration state
        cid = loc.google_cid
        if cid is not None:
            try:
                cid_int = int(cid)
                if cid_int > 9223372036854775807:  # exceeds BIGINT max
                    cid = None  # skip oversized CIDs if column is still BIGINT
            except (ValueError, TypeError):
                cid = None

        return {
            "restaurant_id": restaurant_id,
            "title": loc.title or None,
            "address": loc.address,
            "latitude": loc.latitude,
            "longitude": loc.longitude,
            "category": loc.category,
            "phone": loc.phone,
            "website": loc.website,
            "status": loc.status,
            "place_id": loc.place_id,
            "google_cid": cid,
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
        }

    def _insert_open_hours(self, location_id: str, open_hours: dict):
        """Insert open_hours rows for a location."""
        rows = []
        for day_name, time_ranges in open_hours.items():
            day_int = DAY_NAME_TO_INT.get(day_name.lower())
            if day_int is None:
                continue
            if isinstance(time_ranges, list):
                rows.append({
                    "location_id": location_id,
                    "day_of_week": day_int,
                    "time_ranges": time_ranges,
                })
        if rows:
            self.client.table("open_hours").upsert(
                rows, on_conflict="location_id,day_of_week"
            ).execute()
            self.stats.record("open_hours", "insert")

    def _insert_popular_times(self, location_id: str, popular_times: dict):
        """Insert popular_times rows for a location."""
        rows = []
        for day_name, hours in popular_times.items():
            day_int = DAY_NAME_TO_INT.get(day_name.lower())
            if day_int is None:
                continue
            if isinstance(hours, dict):
                for hour_str, pct in hours.items():
                    try:
                        rows.append({
                            "location_id": location_id,
                            "day_of_week": day_int,
                            "hour": int(hour_str),
                            "busyness_pct": int(pct),
                        })
                    except (TypeError, ValueError):
                        continue
        if rows:
            self.client.table("popular_times").upsert(
                rows, on_conflict="location_id,day_of_week,hour"
            ).execute()
            self.stats.record("popular_times", "insert")

    def _insert_review(self, location_id: str, review: dict):
        """Insert a single review."""
        row = {
            "location_id": location_id,
            "author_name": review.get("Name") or review.get("name"),
            "rating": review.get("Rating") or review.get("rating"),
            "description": review.get("Description") or review.get("description"),
            "review_date": review.get("When") or review.get("when"),
            "profile_picture": review.get("ProfilePicture") or review.get("profile_picture"),
        }
        if row["author_name"]:
            self.client.table("reviews").insert(row).execute()
            self.stats.record("reviews", "insert")

    def _get_or_create_category(
        self, restaurant_id: str, cat: ParsedMenuCategory, sort_order: int
    ) -> str:
        """Returns menu_category UUID, creating if needed."""
        cache_key = f"{restaurant_id}|{cat.name}"
        if cache_key in self._category_cache:
            return self._category_cache[cache_key]

        # Check DB
        result = (
            self.client.table("menu_categories")
            .select("id")
            .eq("restaurant_id", restaurant_id)
            .eq("name", cat.name)
            .maybe_single()
            .execute()
        )

        if result and result.data:
            cid = result.data["id"]
            self._category_cache[cache_key] = cid
            return cid

        # Insert
        data = {
            "restaurant_id": restaurant_id,
            "name": cat.name,
            "sort_order": sort_order,
            "source": cat.source,
        }
        result = self.client.table("menu_categories").insert(data).execute()
        cid = result.data[0]["id"]
        self._category_cache[cache_key] = cid
        self.stats.record("menu_categories", "insert")
        return cid

    def _upsert_menu_item(
        self, restaurant_id: str, category_id: str, item: ParsedMenuItem
    ):
        """Insert a menu item if it doesn't already exist (additive merge)."""
        # Check for existing item with same name in same category
        result = (
            self.client.table("menu_items")
            .select("id")
            .eq("category_id", category_id)
            .eq("name", item.name)
            .maybe_single()
            .execute()
        )

        if result and result.data:
            # Update price if we have one and existing doesn't
            if item.price is not None:
                self.client.table("menu_items").update(
                    {"price": float(item.price)}
                ).eq("id", result.data["id"]).is_("price", "null").execute()
            self.stats.record("menu_items", "skip")
            return

        data = {
            "category_id": category_id,
            "restaurant_id": restaurant_id,
            "name": item.name,
            "price": float(item.price) if item.price is not None else None,
            "description": item.description,
            "item_type": item.item_type,
        }
        self.client.table("menu_items").insert(data).execute()
        self.stats.record("menu_items", "insert")

    # ─── Public API ───────────────────────────────────────────────────────────

    def load_restaurant(self, parsed: ParsedRestaurant):
        """
        Load a single ParsedRestaurant into Supabase.
        Handles upsert for restaurant, locations, menu categories, and items.
        """
        rid = self._get_or_create_restaurant(parsed)

        # Locations
        for loc in parsed.locations:
            self._upsert_location(rid, loc)

        # Menu categories + items
        for idx, cat in enumerate(parsed.menu_categories):
            cid = self._get_or_create_category(rid, cat, sort_order=idx)
            for item in cat.items:
                self._upsert_menu_item(rid, cid, item)

    def load_many(self, restaurants: list[ParsedRestaurant]):
        """Load a batch of restaurants."""
        for i, r in enumerate(restaurants):
            try:
                self.load_restaurant(r)
                if (i + 1) % 10 == 0:
                    logger.info(f"  Loaded {i + 1}/{len(restaurants)} restaurants...")
            except Exception as e:
                logger.error(f"  Failed to load '{r.name}': {e}")
                self.stats.record("restaurants", "skip")

    def print_summary(self):
        """Print a summary of all operations."""
        print("\n═══ Loader Summary ═══")
        print(self.stats.summary())
        print("═════════════════════\n")
