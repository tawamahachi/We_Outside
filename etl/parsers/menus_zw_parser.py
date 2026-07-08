"""
Parser for the menus.co.zw scrape (structured JSON).

The source is already two-tier — chain (brand) → locations, each location
carrying its own address/coords/phone, opening_hours and menu_sections — so it
maps directly onto the ETL shapes. One ParsedRestaurant is emitted per resolved
brand; every scraped location becomes a ParsedLocation, and each brand's menus
are merged (deduped by item name) into the restaurant-level menu.

Input record shape:
    {
      "chain_name", "chain_slug", "location_name", "location_slug", "city",
      "url", "address", "phone", "latitude", "longitude",
      "opening_hours": [{"day", "opens", "closes"}],
      "menu_sections": [{"name", "items": [{"name", "description", "price_usd"}]}]
    }
"""

from __future__ import annotations
import json
from pathlib import Path
from typing import Optional

from etl.schema import (
    ParsedRestaurant, ParsedMenuCategory, ParsedMenuItem,
    ParsedLocation, classify_item_type,
)
from etl.matchers.brand_resolver import resolve_brand, is_spam_title

MENU_SOURCE = "menus.co.zw"


def _infer_category(name: str) -> Optional[str]:
    """Light category hint from the venue name (feeds the occupancy heuristic
    and the list-view card). Falls back to 'Restaurant'."""
    n = name.lower()
    if any(k in n for k in ("cafe", "café", "coffee", "bakery", "patisserie")):
        return "Cafe"
    if any(k in n for k in (" bar", "pub", "lounge", "grill house")):
        return "Bar"
    return "Restaurant"


def _convert_open_hours(opening_hours: list) -> dict:
    """[{day, opens, closes}] → {"Monday": ["09:00–14:30"], ...}.

    Accumulates per day (handles split shifts); skips entries missing a
    start or end. The 24-hour string is parsed natively by lib/occupancy.ts.
    """
    out: dict[str, list[str]] = {}
    for entry in opening_hours or []:
        day = (entry.get("day") or "").strip()
        opens = (entry.get("opens") or "").strip()
        closes = (entry.get("closes") or "").strip()
        if not day or not opens or not closes:
            continue
        out.setdefault(day, []).append(f"{opens}–{closes}")
    return out


def parse_menus_zw(file_path: str | Path) -> list[ParsedRestaurant]:
    """Parse the menus.co.zw JSON into ParsedRestaurant objects (one per brand)."""
    with open(str(file_path), "r", encoding="utf-8") as f:
        records = json.load(f)

    # brand → {"menus": {section_name: [ParsedMenuItem]}, "locations": [ParsedLocation]}
    brand_data: dict[str, dict] = {}

    for rec in records:
        chain_name = (rec.get("chain_name") or "").strip()
        location_name = (rec.get("location_name") or "").strip()
        if not chain_name:
            continue

        brand = resolve_brand(chain_name)
        if is_spam_title(brand):
            continue

        entry = brand_data.setdefault(brand, {"menus": {}, "locations": []})

        # ── Location ──────────────────────────────────────────────────────
        entry["locations"].append(ParsedLocation(
            title=location_name or brand,
            address=(rec.get("address") or "").strip() or None,
            latitude=rec.get("latitude"),
            longitude=rec.get("longitude"),
            phone=(rec.get("phone") or "").strip() or None,
            category=_infer_category(location_name or chain_name),
            status="Open",
            open_hours=_convert_open_hours(rec.get("opening_hours") or []),
        ))

        # ── Menu (merged into the brand) ──────────────────────────────────
        for section in rec.get("menu_sections") or []:
            section_name = (section.get("name") or "Menu").strip() or "Menu"
            bucket = entry["menus"].setdefault(section_name, [])
            for item in section.get("items") or []:
                item_name = (item.get("name") or "").strip()
                if not item_name:
                    continue
                bucket.append(ParsedMenuItem(
                    name=item_name,
                    price=item.get("price_usd"),
                    description=(item.get("description") or "").strip(),
                    item_type=classify_item_type(section_name),
                ))

    # ── Build ParsedRestaurant per brand ─────────────────────────────────
    restaurants: list[ParsedRestaurant] = []
    for brand, data in brand_data.items():
        categories = []
        for section_name, items in data["menus"].items():
            seen: set[str] = set()
            unique: list[ParsedMenuItem] = []
            for item in items:
                key = item.name.lower().strip()
                if key in seen:
                    continue
                seen.add(key)
                unique.append(item)
            categories.append(ParsedMenuCategory(
                name=section_name, items=unique, source=MENU_SOURCE,
            ))
        restaurants.append(ParsedRestaurant(
            name=brand,
            menu_categories=categories,
            locations=data["locations"],
        ))

    return restaurants
