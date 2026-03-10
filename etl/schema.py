"""
Pydantic models for the ETL pipeline — shared data shapes that all parsers
produce and the loader consumes.
"""

from __future__ import annotations
import re
from typing import Optional
from pydantic import BaseModel, Field, field_validator

from etl.config import (
    DRINK_KEYWORDS, DESSERT_KEYWORDS, SIDE_KEYWORDS, STARTER_KEYWORDS,
)


# ─── Menu Item ────────────────────────────────────────────────────────────────

class ParsedMenuItem(BaseModel):
    """A single dish / drink extracted from a source."""
    name: str
    price: Optional[float] = None
    description: str = ""
    item_type: str = "main"   # main | drink | dessert | side | starter

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, v: str) -> str:
        # Strip trailing separators: dots, dashes
        v = re.sub(r"[.·]{2,}", "", v)
        v = re.sub(r"-{2,}", "", v)
        return v.strip()

    @field_validator("price", mode="before")
    @classmethod
    def normalise_price(cls, v):
        if v is None:
            return None
        if isinstance(v, str):
            v = v.replace("$", "").replace(",", "").strip()
            try:
                return round(float(v), 2)
            except ValueError:
                return None
        return round(float(v), 2) if v else None


class ParsedMenuCategory(BaseModel):
    """A named section of a menu (e.g. 'Mains', 'Cocktails')."""
    name: str
    items: list[ParsedMenuItem] = Field(default_factory=list)
    source: str = "manual"   # docx | munch | menu3 | scan | manual


# ─── Location ─────────────────────────────────────────────────────────────────

class ParsedLocation(BaseModel):
    """A physical branch / Google Maps listing."""
    title: str = ""
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    category: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    status: str = "Open"
    place_id: Optional[str] = None
    google_cid: Optional[str] = None
    google_maps_link: Optional[str] = None
    thumbnail: Optional[str] = None
    timezone: str = "Africa/Harare"
    review_count: int = 0
    review_rating: Optional[float] = None
    plus_code: Optional[str] = None
    images: list[dict] = Field(default_factory=list)      # [{title, url}]
    about: list[dict] = Field(default_factory=list)        # [{id, name, options}]
    owner: Optional[dict] = None
    complete_address: Optional[dict] = None
    reservations: Optional[list] = None
    order_online: Optional[list] = None
    emails: Optional[str] = None

    # Nested data kept as-is for the loader to flatten
    open_hours: Optional[dict] = None       # {"Monday": ["11 AM–10 PM"]}
    popular_times: Optional[dict] = None    # {"Monday": {"8": 10, ...}}
    user_reviews: list[dict] = Field(default_factory=list)


# ─── Restaurant (top-level parsed output) ─────────────────────────────────────

class ParsedRestaurant(BaseModel):
    """A complete parsed restaurant ready for loading into Supabase."""
    name: str
    menu_categories: list[ParsedMenuCategory] = Field(default_factory=list)
    locations: list[ParsedLocation] = Field(default_factory=list)
    menu_raw: str = ""


# ─── Helpers ──────────────────────────────────────────────────────────────────

def classify_item_type(category_name: str) -> str:
    """Determine item type from the category name it belongs to."""
    cat = category_name.lower()
    for kw in DRINK_KEYWORDS:
        if kw in cat:
            return "drink"
    for kw in DESSERT_KEYWORDS:
        if kw in cat:
            return "dessert"
    for kw in SIDE_KEYWORDS:
        if kw in cat:
            return "side"
    for kw in STARTER_KEYWORDS:
        if kw in cat:
            return "starter"
    return "main"


def parse_price_from_line(line: str) -> tuple[str, Optional[float]]:
    """
    Split a menu line like 'Beef Burger: $8.50' into (name, price).
    Returns (cleaned_name, price_or_None).
    """
    match = re.search(r"\$\s*([\d]+(?:\.[\d]{1,2})?)", line)
    if match:
        price = round(float(match.group(1)), 2)
        name = line[: match.start()].strip().rstrip(":").rstrip(".").strip()
        if not name:
            name = line.strip()
        return name, price
    # No price found
    name = line.strip().rstrip(":").rstrip(".")
    return name, None


def slugify(name: str) -> str:
    """Generate a URL-safe slug from a restaurant name."""
    s = name.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")
