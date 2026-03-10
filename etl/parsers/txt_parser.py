"""
Parser for plain-text menu files (menu3_extracted.txt format).
Extracts menus from a text file where each restaurant section starts
with a known header line.
Replaces logic from inject_menus.py + apply_fuzzy.py + apply_fuzzy2.py.
"""

from __future__ import annotations
import re
from pathlib import Path
from typing import Optional

from etl.schema import (
    ParsedRestaurant, ParsedMenuCategory, ParsedMenuItem,
    classify_item_type, parse_price_from_line,
)
from etl.config import MAX_CATEGORY_LINE_LEN


# ─── Known restaurant headers in menu3_extracted.txt ──────────────────────────

RESTAURANT_HEADERS = [
    "Cake Fairy", "Sabai Thai", "China Garden", "The Puttery Barn",
    "The Three Monkeys", "Pamuzinda Restaurant", "Café Mocha Ethiopian",
    "Classic Desserts", "Haley's Village Classic", "Old Rock Café",
    "Turkish Café", "The Smokehouse", "The Duncan's", "RocoMamas", "Moongate",
    "Moo Ka Thai Café", "Hungry Panda", "Harry's Café", "You Real Restaurant",
    "Delicious Fine", "Coco Mia Café", "Bean Tree Café",
    "Freshly Ground Coffee Bar", "Foodnest Restaurant Menu",
    "Foodnest Restaurant", "Flame Zone", "The Fairy Café Menu", "The Fairy Café",
    "The Coconut", "Firepit Grill, Bar & Dining", "Chai Café",
    "Cafénion Ala Carte", "Boss Café", "The Forest Café", "Aroma",
    "Afrotopia Café", "Afropolitan Restaurant", "Kelly's Kuttings",
    "Cosmopolitan Restaurant and Bar", "Vali's Bakery", "Cobblestone",
]

# Map canonical DB name → list of header variants in the text file
CANONICAL_MAPPING: dict[str, list[str]] = {
    "Cake Fairy":                          ["Cake Fairy"],
    "Sabai Thai":                          ["Sabai Thai"],
    "China Garden":                        ["China Garden"],
    "The Puttery Barn":                    ["The Puttery Barn"],
    "The Three Monkeys":                   ["The Three Monkeys"],
    "Pamuzinda Restaurant":                ["Pamuzinda Restaurant"],
    "Café Mocha Ethiopian":                ["Café Mocha Ethiopian"],
    "Classic Desserts":                    ["Classic Desserts"],
    "Haley's Village Classic":             ["Haley's Village Classic"],
    "Old Rock Café":                       ["Old Rock Café"],
    "Turkish Café":                        ["Turkish Café"],
    "The Smokehouse":                      ["The Smokehouse"],
    "The Duncan's":                        ["The Duncan's"],
    "RocoMamas":                           ["RocoMamas"],
    "Moongate":                            ["Moongate"],
    "Moo Ka Thai Café":                    ["Moo Ka Thai Café"],
    "Hungry Panda":                        ["Hungry Panda"],
    "Harry's Café":                        ["Harry's Café"],
    "You Real Restaurant":                 ["You Real Restaurant"],
    "Delicious Fine":                      ["Delicious Fine"],
    "Coco Mia Café":                       ["Coco Mia Café"],
    "Bean Tree Café":                      ["Bean Tree Café"],
    "Freshly Ground Coffee Bar":           ["Freshly Ground Coffee Bar"],
    "Foodnest Restaurant":                 ["Foodnest Restaurant Menu", "Foodnest Restaurant"],
    "Flame Zone":                          ["Flame Zone"],
    "The Fairy Café":                      ["The Fairy Café Menu", "The Fairy Café"],
    "The Coconut":                         ["The Coconut"],
    "Firepit Grill, Bar & Dining":         ["Firepit Grill, Bar & Dining"],
    "Chai Café":                           ["Chai Café"],
    "Cafénion Ala Carte":                  ["Cafénion Ala Carte"],
    "Boss Café":                           ["Boss Café"],
    "The Forest Café":                     ["The Forest Café"],
    "Aroma":                               ["Aroma"],
    "Afrotopia Café":                      ["Afrotopia Café"],
    "Afropolitan Restaurant":              ["Afropolitan Restaurant"],
    "Kelly's Kuttings":                    ["Kelly's Kuttings"],
    "Cosmopolitan Restaurant and Bar":     ["Cosmopolitan Restaurant and Bar"],
    "Vali's Bakery":                       ["Vali's Bakery"],
    "Cobblestone":                         ["Cobblestone"],
}


def _is_category_line(line: str) -> bool:
    """Heuristic: short lines without prices are likely category headers."""
    stripped = line.strip()
    if not stripped:
        return False
    if len(stripped) > MAX_CATEGORY_LINE_LEN:
        return False
    if "$" in stripped:
        return False
    if stripped.isupper() and len(stripped) < 50:
        return True
    if len(stripped) < 40 and not any(c.isdigit() for c in stripped):
        return True
    return False


def _parse_section_text(text: str) -> list[ParsedMenuCategory]:
    """Parse a block of menu text into categories and items."""
    categories: list[ParsedMenuCategory] = []
    current_cat: Optional[ParsedMenuCategory] = None

    for line in text.split("\n"):
        stripped = line.strip()
        if not stripped:
            continue

        if _is_category_line(stripped):
            current_cat = ParsedMenuCategory(name=stripped, items=[], source="menu3")
            categories.append(current_cat)
        elif "$" in stripped:
            name, price = parse_price_from_line(stripped)
            if name:
                item_type = classify_item_type(current_cat.name if current_cat else "")
                item = ParsedMenuItem(name=name, price=price, item_type=item_type)
                if current_cat is None:
                    current_cat = ParsedMenuCategory(name="Menu", items=[], source="menu3")
                    categories.append(current_cat)
                current_cat.items.append(item)
        else:
            if current_cat is not None and len(stripped) > 3:
                item_type = classify_item_type(current_cat.name)
                current_cat.items.append(
                    ParsedMenuItem(name=stripped, price=None, item_type=item_type)
                )

    return categories


def parse_text_menus(file_path: str | Path) -> list[ParsedRestaurant]:
    """
    Parse menu3_extracted.txt — a plain text file with known restaurant headers.
    Each header marks the start of a restaurant's menu section.

    Returns one ParsedRestaurant per section found.
    """
    text = Path(file_path).read_text(encoding="utf-8")
    lines = text.split("\n")

    # Find positions of each header in the text
    header_positions: list[tuple[str, int]] = []  # (header, line_index)

    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped in RESTAURANT_HEADERS:
            header_positions.append((stripped, i))

    # Sort by position
    header_positions.sort(key=lambda x: x[1])

    restaurants: list[ParsedRestaurant] = []

    for idx, (header, start_line) in enumerate(header_positions):
        # Extract text between this header and the next
        end_line = header_positions[idx + 1][1] if idx + 1 < len(header_positions) else len(lines)
        section_text = "\n".join(lines[start_line + 1: end_line])

        # Find canonical name
        canonical_name = header
        for canon, variants in CANONICAL_MAPPING.items():
            if header in variants:
                canonical_name = canon
                break

        categories = _parse_section_text(section_text)

        restaurants.append(ParsedRestaurant(
            name=canonical_name,
            menu_categories=categories,
            menu_raw=section_text,
        ))

    return restaurants
