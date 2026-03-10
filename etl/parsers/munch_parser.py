"""
Parser for food delivery platform data (munchlist.csv + munchscrape.xlsx).
Extracts menus from CSV and locations from XLSX, groups by brand.
Replaces logic from merge_munch.py.
"""

from __future__ import annotations
import csv
import re
from pathlib import Path
from typing import Optional

from etl.schema import (
    ParsedRestaurant, ParsedMenuCategory, ParsedMenuItem,
    ParsedLocation, classify_item_type,
)
from etl.matchers.brand_resolver import (
    strip_branch_suffix, resolve_brand, is_spam_title,
)


def _normalise_price(raw: str) -> Optional[float]:
    """Normalise prices like '$ 6.5' → 6.50"""
    if not raw or not raw.strip():
        return None
    cleaned = raw.replace("$", "").replace(",", "").strip()
    try:
        return round(float(cleaned), 2)
    except ValueError:
        return None


def parse_munch_csv(file_path: str | Path) -> list[ParsedRestaurant]:
    """
    Parse munchlist.csv — columns: restaurant_name, menu_section, item_name,
    item_description, item_price.

    Groups items by brand (after stripping branch suffixes), then by menu section.
    Returns one ParsedRestaurant per unique brand.
    """
    # brand → {section_name → list of items}
    brand_menus: dict[str, dict[str, list[ParsedMenuItem]]] = {}

    with open(str(file_path), "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            raw_name = row.get("restaurant_name", "").strip()
            if not raw_name:
                continue

            brand = resolve_brand(raw_name)
            if is_spam_title(brand):
                continue

            section = row.get("menu_section", "Menu").strip() or "Menu"
            item_name = row.get("item_name", "").strip()
            item_desc = row.get("item_description", "").strip()
            item_price = _normalise_price(row.get("item_price", ""))

            if not item_name:
                continue

            item_type = classify_item_type(section)
            item = ParsedMenuItem(
                name=item_name,
                price=item_price,
                description=item_desc,
                item_type=item_type,
            )

            brand_menus.setdefault(brand, {}).setdefault(section, []).append(item)

    # Convert to ParsedRestaurant objects
    restaurants: list[ParsedRestaurant] = []
    for brand, sections in brand_menus.items():
        categories = []
        for idx, (section_name, items) in enumerate(sections.items()):
            # Deduplicate items by name within section
            seen_names: set[str] = set()
            unique_items: list[ParsedMenuItem] = []
            for item in items:
                key = item.name.lower().strip()
                if key not in seen_names:
                    seen_names.add(key)
                    unique_items.append(item)

            categories.append(ParsedMenuCategory(
                name=section_name,
                items=unique_items,
                source="munch",
            ))

        restaurants.append(ParsedRestaurant(
            name=brand,
            menu_categories=categories,
        ))

    return restaurants


def parse_munch_xlsx(file_path: str | Path) -> list[ParsedRestaurant]:
    """
    Parse munchscrape.xlsx — Google Maps data for delivery platform restaurants.
    Returns one ParsedRestaurant per row with location data.
    """
    try:
        from openpyxl import load_workbook
    except ImportError:
        print("⚠ openpyxl not installed — skipping XLSX parsing")
        return []

    wb = load_workbook(str(file_path), read_only=True, data_only=True)
    ws = wb.active
    if ws is None:
        return []

    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return []

    # First row is headers
    headers = [str(h).strip().lower() if h else "" for h in rows[0]]
    restaurants: list[ParsedRestaurant] = []

    for row in rows[1:]:
        data = dict(zip(headers, row))
        title = str(data.get("title", "") or "").strip()
        if not title or is_spam_title(title):
            continue

        brand = resolve_brand(title)

        loc = ParsedLocation(
            title=title,
            address=str(data.get("address", "") or "").strip() or None,
            latitude=_safe_float(data.get("latitude")),
            longitude=_safe_float(data.get("longitude")),
            category=str(data.get("category", "") or "").strip() or None,
            phone=str(data.get("phone", "") or "").strip() or None,
            website=str(data.get("website", "") or "").strip() or None,
            thumbnail=str(data.get("thumbnail", "") or "").strip() or None,
            review_count=_safe_int(data.get("review_count")) or 0,
            review_rating=_safe_float(data.get("review_rating")),
        )

        restaurants.append(ParsedRestaurant(
            name=brand,
            locations=[loc],
        ))

    wb.close()
    return restaurants


def _safe_float(val) -> Optional[float]:
    if val is None:
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _safe_int(val) -> Optional[int]:
    if val is None:
        return None
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return None
