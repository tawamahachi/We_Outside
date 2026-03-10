"""
Parser for generic CSV uploads — handles arbitrary restaurant data CSVs
with flexible column mapping.
"""

from __future__ import annotations
import csv
from pathlib import Path
from typing import Optional

from etl.schema import (
    ParsedRestaurant, ParsedMenuCategory, ParsedMenuItem,
    ParsedLocation, classify_item_type,
)
from etl.matchers.brand_resolver import resolve_brand, is_spam_title


# Common column name aliases
_NAME_COLS = {"restaurant_name", "name", "title", "restaurant", "business_name"}
_SECTION_COLS = {"menu_section", "section", "category", "menu_category"}
_ITEM_COLS = {"item_name", "item", "dish", "dish_name", "menu_item"}
_PRICE_COLS = {"item_price", "price", "cost", "amount"}
_DESC_COLS = {"item_description", "description", "desc", "details"}
_ADDR_COLS = {"address", "location", "street_address"}
_LAT_COLS = {"latitude", "lat"}
_LNG_COLS = {"longitude", "lng", "lon"}
_PHONE_COLS = {"phone", "telephone", "tel"}
_WEB_COLS = {"website", "url", "web"}
_CAT_COLS = {"category", "type", "cuisine"}


def _find_col(headers: list[str], aliases: set[str]) -> Optional[str]:
    """Find the first matching column header from a set of aliases."""
    lower_map = {h.lower().strip(): h for h in headers}
    for alias in aliases:
        if alias in lower_map:
            return lower_map[alias]
    return None


def _safe_float(val: str) -> Optional[float]:
    if not val or not val.strip():
        return None
    cleaned = val.replace("$", "").replace(",", "").strip()
    try:
        return round(float(cleaned), 2)
    except ValueError:
        return None


def parse_generic_csv(file_path: str | Path) -> list[ParsedRestaurant]:
    """
    Parse a generic CSV file with flexible column detection.
    Supports both menu-focused CSVs (restaurant + items) and
    location-focused CSVs (restaurant + address/coords).

    Returns one ParsedRestaurant per unique restaurant name found.
    """
    with open(str(file_path), "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        headers = reader.fieldnames or []

        # Detect columns
        name_col = _find_col(headers, _NAME_COLS)
        section_col = _find_col(headers, _SECTION_COLS)
        item_col = _find_col(headers, _ITEM_COLS)
        price_col = _find_col(headers, _PRICE_COLS)
        desc_col = _find_col(headers, _DESC_COLS)
        addr_col = _find_col(headers, _ADDR_COLS)
        lat_col = _find_col(headers, _LAT_COLS)
        lng_col = _find_col(headers, _LNG_COLS)
        phone_col = _find_col(headers, _PHONE_COLS)
        web_col = _find_col(headers, _WEB_COLS)
        cat_col = _find_col(headers, _CAT_COLS)

        if not name_col:
            raise ValueError(
                f"Cannot find a restaurant name column. "
                f"Headers found: {headers}. "
                f"Expected one of: {_NAME_COLS}"
            )

        has_menu = item_col is not None
        has_location = lat_col is not None or addr_col is not None

        # Accumulate data by brand
        brand_data: dict[str, dict] = {}
        # brand → {"menus": {section → [items]}, "locations": [ParsedLocation]}

        for row in reader:
            raw_name = (row.get(name_col, "") or "").strip()
            if not raw_name:
                continue

            brand = resolve_brand(raw_name)
            if is_spam_title(brand):
                continue

            if brand not in brand_data:
                brand_data[brand] = {"menus": {}, "locations": []}

            # Menu items
            if has_menu:
                item_name = (row.get(item_col, "") or "").strip()
                if item_name:
                    section = (row.get(section_col, "") or "Menu").strip() if section_col else "Menu"
                    price = _safe_float(row.get(price_col, "")) if price_col else None
                    desc = (row.get(desc_col, "") or "").strip() if desc_col else ""
                    item_type = classify_item_type(section)

                    item = ParsedMenuItem(
                        name=item_name,
                        price=price,
                        description=desc,
                        item_type=item_type,
                    )
                    brand_data[brand]["menus"].setdefault(section, []).append(item)

            # Location data
            if has_location:
                lat = _safe_float(row.get(lat_col, "")) if lat_col else None
                lng = _safe_float(row.get(lng_col, "")) if lng_col else None
                addr = (row.get(addr_col, "") or "").strip() if addr_col else None

                if lat or addr:
                    loc = ParsedLocation(
                        title=raw_name,
                        address=addr,
                        latitude=lat,
                        longitude=lng,
                        phone=(row.get(phone_col, "") or "").strip() if phone_col else None,
                        website=(row.get(web_col, "") or "").strip() if web_col else None,
                        category=(row.get(cat_col, "") or "").strip() if cat_col else None,
                    )
                    brand_data[brand]["locations"].append(loc)

    # Convert to ParsedRestaurant objects
    restaurants: list[ParsedRestaurant] = []
    for brand, data in brand_data.items():
        categories = []
        for section_name, items in data["menus"].items():
            # Deduplicate
            seen: set[str] = set()
            unique: list[ParsedMenuItem] = []
            for item in items:
                key = item.name.lower().strip()
                if key not in seen:
                    seen.add(key)
                    unique.append(item)
            categories.append(ParsedMenuCategory(
                name=section_name, items=unique, source="csv"
            ))

        restaurants.append(ParsedRestaurant(
            name=brand,
            menu_categories=categories,
            locations=data["locations"],
        ))

    return restaurants
