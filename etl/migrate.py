"""
One-time migration: reads merged_harare_restaurants.json and loads
all data into Supabase.

Usage:
    python -m etl.migrate
"""

from __future__ import annotations
import json
import logging
import sys
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from etl.config import JSON_DB_PATH
from etl.schema import (
    ParsedRestaurant, ParsedMenuCategory, ParsedMenuItem, ParsedLocation,
    classify_item_type, parse_price_from_line, slugify,
)
from etl.loaders.supabase_loader import SupabaseLoader
from etl.loaders.batch_loader import BatchLoader

logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(message)s")
logger = logging.getLogger("etl.migrate")


def _ensure_list(val) -> list:
    """Coerce a value to a list — handles None, str 'null', and already-list."""
    if val is None or val == "null":
        return []
    if isinstance(val, list):
        return val
    return []  # discard unexpected types like bare strings


def _sanitize(raw: dict) -> dict:
    """Replace literal string 'null' values with Python None."""
    return {k: (None if v == "null" else v) for k, v in raw.items()}


def _convert_raw_location(raw: dict) -> ParsedLocation:
    """Convert a raw JSON location object into a ParsedLocation."""
    raw = _sanitize(raw)
    return ParsedLocation(
        title=raw.get("title") or "",
        address=raw.get("address"),
        latitude=raw.get("latitude"),
        longitude=raw.get("longitude"),
        category=raw.get("category"),
        phone=raw.get("phone"),
        website=raw.get("website"),
        status=raw.get("status") or "Open",
        place_id=raw.get("place_id"),
        google_cid=str(int(raw.get("cid"))) if raw.get("cid") is not None else None,
        google_maps_link=raw.get("link"),
        thumbnail=raw.get("thumbnail"),
        timezone=raw.get("timezone") or "Africa/Harare",
        review_count=raw.get("review_count") or 0,
        review_rating=raw.get("review_rating"),
        plus_code=raw.get("plus_code"),
        images=raw.get("images") or [],
        about=raw.get("about") or [],
        owner=raw.get("owner"),
        complete_address=raw.get("complete_address"),
        reservations=raw.get("reservations"),
        order_online=raw.get("order_online"),
        emails=raw.get("emails"),
        open_hours=raw.get("open_hours"),
        popular_times=raw.get("popular_times"),
        user_reviews=_ensure_list(raw.get("user_reviews")) + _ensure_list(raw.get("user_reviews_extended")),
    )


def _convert_raw_menu(raw_menu: list[dict], source: str = "docx") -> list[ParsedMenuCategory]:
    """Convert raw menu_structured JSON into ParsedMenuCategory list.
    Merges duplicate category names."""
    merged: dict[str, list[ParsedMenuItem]] = {}  # cat_name → items
    order: list[str] = []  # preserve first-seen order

    for raw_cat in raw_menu:
        cat_name = raw_cat.get("category", "Menu")
        if cat_name not in merged:
            merged[cat_name] = []
            order.append(cat_name)

        for item_line in raw_cat.get("items", []):
            name, price = parse_price_from_line(item_line)
            if name:
                item_type = classify_item_type(cat_name)
                merged[cat_name].append(ParsedMenuItem(
                    name=name,
                    price=price,
                    item_type=item_type,
                ))

    return [
        ParsedMenuCategory(name=cat_name, items=merged[cat_name], source=source)
        for cat_name in order
    ]


def _convert_raw_restaurant(raw: dict) -> ParsedRestaurant:
    """Convert a single raw JSON restaurant entry into ParsedRestaurant."""
    name = raw.get("restaurant_name", "").strip()
    if not name:
        return None

    locations = [_convert_raw_location(loc) for loc in (raw.get("locations") or [])]
    menu_categories = _convert_raw_menu(raw.get("menu_structured") or [])
    menu_raw = raw.get("menu_raw", "")

    return ParsedRestaurant(
        name=name,
        locations=locations,
        menu_categories=menu_categories,
        menu_raw=menu_raw,
    )


def run_migration(json_path: str | Path | None = None, dry_run: bool = False):
    """
    Main migration entry point.
    
    Args:
        json_path: Path to the JSON file. Defaults to data/merged_harare_restaurants.json.
        dry_run: If True, parse and validate but don't write to DB.
    """
    path = Path(json_path) if json_path else JSON_DB_PATH

    if not path.exists():
        logger.error(f"JSON file not found: {path}")
        sys.exit(1)

    logger.info(f"Loading JSON from: {path}")
    with open(path, "r", encoding="utf-8") as f:
        raw_data = json.load(f)

    logger.info(f"Found {len(raw_data)} raw entries")

    # Convert all entries
    restaurants: list[ParsedRestaurant] = []
    skipped = 0
    for raw in raw_data:
        parsed = _convert_raw_restaurant(raw)
        if parsed:
            restaurants.append(parsed)
        else:
            skipped += 1

    logger.info(f"Converted {len(restaurants)} restaurants ({skipped} skipped)")

    # Count totals
    total_locations = sum(len(r.locations) for r in restaurants)
    total_categories = sum(len(r.menu_categories) for r in restaurants)
    total_items = sum(
        sum(len(c.items) for c in r.menu_categories) for r in restaurants
    )

    logger.info(f"Totals: {len(restaurants)} restaurants, {total_locations} locations, "
                f"{total_categories} menu categories, {total_items} menu items")

    if dry_run:
        logger.info("DRY RUN — no database writes")
        # Print a few samples
        for r in restaurants[:3]:
            logger.info(f"  Sample: {r.name} — {len(r.locations)} locs, "
                       f"{len(r.menu_categories)} cats, "
                       f"{sum(len(c.items) for c in r.menu_categories)} items")
        return

    # Load into Supabase
    logger.info("Connecting to Supabase...")
    loader = BatchLoader()

    logger.info("Clearing existing data for clean migration...")
    loader.clear_all()

    logger.info("Loading restaurants into database (batch mode)...")
    loader.load_all(restaurants)
    loader.print_counts()

    logger.info("✓ Migration completed successfully!")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Migrate JSON data to Supabase")
    parser.add_argument("--json", type=str, help="Path to JSON file")
    parser.add_argument("--dry-run", action="store_true", help="Parse only, no DB writes")
    args = parser.parse_args()

    run_migration(json_path=args.json, dry_run=args.dry_run)
