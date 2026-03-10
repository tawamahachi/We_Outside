"""
Brand resolution — normalises restaurant names to canonical forms,
strips branch suffixes, and consolidates chain variants.

Consolidates logic from merge_munch.py (CONSOLIDATION_RULES, BRANCH_SUFFIXES)
and cleanup_merge.js (consolidations array).
"""

from __future__ import annotations
import re
from typing import Optional


# ─── Branch suffixes ──────────────────────────────────────────────────────────
# Stripped to extract the brand name from branch-specific titles
# e.g. "KFC Joina City" → "KFC"

BRANCH_SUFFIXES = [
    "Borrowdale", "Sam Levy", "Avondale", "Harare", "Mount Pleasant",
    "Chisipite", "Eastlea", "Highlands", "Msasa", "Greystone", "Belgravia",
    "CBD", "Greendale", "Mbare", "Newlands", "Ballantyne", "Mandara",
    "Braeside", "Mabelreign", "Hatfield", "Waterfalls", "Westgate",
    "The Avenues", "Emerald Hill", "Marlborough", "Warren Park", "Milton Park",
    "Joina City", "Joina", "Greenfields", "Pomona", "Samora", "Showgrounds",
    "Showgrounds Halaal", "Showground", "Village Walk", "Fife Avenue",
    "Highlands Park", "Highland Park", "Mt Pleasant", "Cork Corner",
    "Kamfinsa", "Angwa", "Grill House", "Bond Street", "Rolfe",
    "Halaal", "Drive Thru", "On The Run", "AMC", "Parkwell", "Harare Drive",
    "Tynwald Complex", "Five Avenue", "Eastgate Mall", "Aspindale Mall",
    "Samora Machel", "Ndizvo", "Patio",
]

# Sort longest first so "Highlands Park" matches before "Highlands"
BRANCH_SUFFIXES.sort(key=len, reverse=True)

# Pre-compile suffix patterns
_SUFFIX_PATTERNS = [
    re.compile(r"\s*[-–—]?\s*" + re.escape(s) + r"\s*$", re.IGNORECASE)
    for s in BRANCH_SUFFIXES
]


# ─── Consolidation rules ─────────────────────────────────────────────────────
# Merged from merge_munch.py + cleanup_merge.js
# Each tuple: (compiled regex, canonical name)

CONSOLIDATION_RULES: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\bkfc\b", re.I), "KFC"),
    (re.compile(r"\bchicken\s*inn\b", re.I), "Chicken Inn"),
    (re.compile(r"\bpizza\s*inn\b", re.I), "Pizza Inn"),
    (re.compile(r"\bnando.?s\b", re.I), "Nando's"),
    (re.compile(r"\bsteers\b", re.I), "Steers"),
    (re.compile(r"\brocomamas\b", re.I), "RocoMamas"),
    (re.compile(r"\bcafe.?nush\b|café.?nush\b", re.I), "Cafe Nush"),
    (re.compile(r"\bcaf[eé]\s*de\s*paris\b", re.I), "Café de Paris"),
    (re.compile(r"\bthe\s*caf[eé]$", re.I), "The Cafe"),
    (re.compile(r"\bkonke\b", re.I), "KONKE Restaurant and Bar"),
    (re.compile(r"\bchop\s*chop\b", re.I), "Chop Chop"),
    (re.compile(r"\bcottage\s*bites\b", re.I), "Cottage Bites"),
    (re.compile(r"\bspur\b", re.I), "Spur Zimbabwe"),
    (re.compile(r"\borganikks\b", re.I), "Organikks"),
    (re.compile(r"\bmozambik\b", re.I), "Mozambik Beverages and Spirits"),
    (re.compile(r"\bhungry\s*lion\b", re.I), "Hungry Lion"),
    (re.compile(r"\bmanna\b(?!\s*safari)", re.I), "Manna"),
    (re.compile(r"\bdough\s*by\s*zo\b|doughbyzo\b", re.I), "Dough by Zo"),
    (re.compile(r"\bst\s*elmo", re.I), "St Elmo's"),
    (re.compile(r"\blugar\s*de\s*pollo\b", re.I), "Lugar de Pollo"),
    (re.compile(r"\bsubs.?n.?mo\b", re.I), "Subs n Mo"),
    (re.compile(r"\bshisha\s*warma\b|shishawarma\b", re.I), "Shishawarma"),
    (re.compile(r"\bocean\s*basket\b", re.I), "Ocean Basket"),
    (re.compile(r"\bpizza\s*hut\b", re.I), "Pizza Hut"),
]


# ─── Spam / skip titles ──────────────────────────────────────────────────────

SKIP_TITLES = {
    "attechi house eastend",
    "bagz",
    "xtraz",
    "moscape bags",
    "temp-bag",
    "tempbag",
    "cooler sales",
    "bags & luggage",
    "bagz & xtraz park city village",
}


def is_spam_title(title: str) -> bool:
    """Check if a title is a known spam/irrelevant entry."""
    return title.lower().strip() in SKIP_TITLES


def strip_branch_suffix(name: str) -> str:
    """
    Remove branch location suffixes from a restaurant name.
    e.g. "KFC Joina City" → "KFC"
    """
    result = name.strip()
    for pat in _SUFFIX_PATTERNS:
        result = pat.sub("", result).strip()
    return result if result else name.strip()


def consolidate_brand(name: str) -> str:
    """
    Apply consolidation rules to map variant names to their canonical form.
    e.g. "rocomamas borrowdale" → "RocoMamas"
    """
    for pattern, canonical in CONSOLIDATION_RULES:
        if pattern.search(name):
            return canonical
    return name


def resolve_brand(raw_name: str) -> str:
    """
    Full brand resolution pipeline:
      1. Strip branch suffixes
      2. Apply consolidation rules
      3. Return canonical name
    """
    stripped = strip_branch_suffix(raw_name)
    canonical = consolidate_brand(stripped)
    # If consolidation didn't match, try on the original too
    if canonical == stripped:
        canonical = consolidate_brand(raw_name)
    return canonical if canonical != raw_name else stripped
