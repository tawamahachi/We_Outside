"""
Parser for Google Maps scrape CSVs (menus2.0.csv format).
Handles embedded JSON in CSV cells, converts to ParsedRestaurant objects.
Replaces logic from merge_csv.js.
"""

from __future__ import annotations
import csv
import json
import re
from pathlib import Path
from typing import Any, Optional

from etl.schema import ParsedRestaurant, ParsedLocation


def _safe_json(val: str) -> Any:
    """Try to parse a JSON string; return the raw string if it fails."""
    if not val or not val.strip():
        return None
    try:
        return json.loads(val)
    except (json.JSONDecodeError, TypeError):
        # Try fixing single quotes → double quotes
        try:
            return json.loads(val.replace("'", '"'))
        except Exception:
            return val


def _safe_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _safe_int(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return None


def _row_to_location(row: dict[str, str]) -> ParsedLocation:
    """Convert a CSV row dictionary into a ParsedLocation."""
    return ParsedLocation(
        title=row.get("title", "").strip(),
        address=row.get("address", "").strip() or None,
        latitude=_safe_float(row.get("latitude")),
        longitude=_safe_float(row.get("longitude")),
        category=row.get("category", "").strip() or None,
        phone=row.get("phone", "").strip() or None,
        website=row.get("website", "").strip() or None,
        status=row.get("status", "Open").strip(),
        place_id=row.get("place_id", "").strip() or None,
        google_cid=str(_safe_int(row.get("cid"))) if _safe_int(row.get("cid")) else None,
        google_maps_link=row.get("link", "").strip() or None,
        thumbnail=row.get("thumbnail", "").strip() or None,
        timezone=row.get("timezone", "Africa/Harare").strip(),
        review_count=_safe_int(row.get("review_count")) or 0,
        review_rating=_safe_float(row.get("review_rating")),
        plus_code=row.get("plus_code", "").strip() or None,
        images=_safe_json(row.get("images", "[]")) or [],
        about=_safe_json(row.get("about", "[]")) or [],
        owner=_safe_json(row.get("owner", "")) or None,
        complete_address=_safe_json(row.get("complete_address", "")) or None,
        reservations=_safe_json(row.get("reservations", "")) or None,
        order_online=_safe_json(row.get("order_online", "")) or None,
        emails=row.get("emails", "").strip() or None,
        open_hours=_safe_json(row.get("open_hours", "")) or None,
        popular_times=_safe_json(row.get("popular_times", "")) or None,
        user_reviews=_safe_json(row.get("user_reviews", "[]")) or [],
    )


def parse_maps_csv(file_path: str | Path) -> list[ParsedRestaurant]:
    """
    Parse a Google Maps scrape CSV. Each row becomes a location.
    Restaurants are grouped by the 'title' field (which is the branch name).
    Returns one ParsedRestaurant per unique location — the caller will use
    fuzzy matching to merge these into existing restaurants.
    """
    restaurants: list[ParsedRestaurant] = []

    with open(str(file_path), "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            title = row.get("title", "").strip()
            if not title:
                continue

            loc = _row_to_location(row)
            restaurants.append(ParsedRestaurant(
                name=title,
                locations=[loc],
            ))

    return restaurants
