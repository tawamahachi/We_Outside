"""
Parser for Word documents (.docx) containing restaurant menus.
Extracts menu_structured + menu_raw from docx headings and body text.
Replaces logic from merge_restaurants.py.
"""

from __future__ import annotations
import re
from pathlib import Path
from typing import Optional

from docx import Document

from etl.config import MAX_CATEGORY_LINE_LEN
from etl.schema import (
    ParsedRestaurant, ParsedMenuCategory, ParsedMenuItem,
    classify_item_type, parse_price_from_line,
)


def _is_category_line(line: str) -> bool:
    """Heuristic: short lines without prices are likely category headers."""
    stripped = line.strip()
    if not stripped:
        return False
    if len(stripped) > MAX_CATEGORY_LINE_LEN:
        return False
    if "$" in stripped:
        return False
    # All-caps or title-case short lines
    if stripped.isupper() and len(stripped) < 50:
        return True
    if len(stripped) < 40 and not any(c.isdigit() for c in stripped):
        return True
    return False


def _parse_section_to_menu(text: str, source: str = "docx") -> list[ParsedMenuCategory]:
    """
    Parse a block of menu text into categories and items.
    Lines without prices that are short → category headers.
    Lines with $ prices → menu items.
    """
    categories: list[ParsedMenuCategory] = []
    current_cat: Optional[ParsedMenuCategory] = None

    for line in text.split("\n"):
        stripped = line.strip()
        if not stripped:
            continue

        if _is_category_line(stripped):
            # Start new category
            current_cat = ParsedMenuCategory(name=stripped, items=[], source=source)
            categories.append(current_cat)
        elif "$" in stripped:
            # Menu item with price
            name, price = parse_price_from_line(stripped)
            if name:
                item_type = classify_item_type(current_cat.name if current_cat else "")
                item = ParsedMenuItem(
                    name=name,
                    price=price,
                    item_type=item_type,
                )
                if current_cat is None:
                    current_cat = ParsedMenuCategory(name="Menu", items=[], source=source)
                    categories.append(current_cat)
                current_cat.items.append(item)
        else:
            # Non-price line that isn't a category — could be a no-price item
            if current_cat is not None and len(stripped) > 3:
                item_type = classify_item_type(current_cat.name)
                item = ParsedMenuItem(name=stripped, price=None, item_type=item_type)
                current_cat.items.append(item)

    return categories


def parse_docx(file_path: str | Path) -> list[ParsedRestaurant]:
    """
    Parse a .docx file where each Heading 1 is a restaurant name,
    and the body text contains the menu.

    Returns a list of ParsedRestaurant objects.
    """
    doc = Document(str(file_path))
    restaurants: list[ParsedRestaurant] = []

    current_name: Optional[str] = None
    current_text_lines: list[str] = []

    def _flush():
        nonlocal current_name, current_text_lines
        if current_name:
            raw_text = "\n".join(current_text_lines)
            categories = _parse_section_to_menu(raw_text, source="docx")
            restaurants.append(ParsedRestaurant(
                name=current_name.strip(),
                menu_categories=categories,
                menu_raw=raw_text,
            ))
        current_name = None
        current_text_lines = []

    for para in doc.paragraphs:
        if para.style and para.style.name and para.style.name.startswith("Heading 1"):
            _flush()
            current_name = para.text.strip()
        else:
            if current_name is not None:
                current_text_lines.append(para.text)

    _flush()  # last section

    return restaurants
