"""
Consolidated fuzzy matching — merges logic from apply_fuzzy.py,
apply_fuzzy2.py, fuzzy_match_menus.py, merge_munch.py, and merge_csv.js
into a single reusable module.
"""

from __future__ import annotations
import re
from typing import Optional
from thefuzz import fuzz

from etl.config import FUZZY_MATCH_THRESHOLD, FUZZY_HIGH_CONFIDENCE


# ─── Unified manual matches ──────────────────────────────────────────────────
# Consolidated from all scripts — maps variant names → canonical DB name.
# None means "skip / no match in our DB".

MANUAL_MATCHES: dict[str, Optional[str]] = {
    # From merge_munch.py
    "Alo Alo": "Alo Alo Restaurant",
    "Casa Mia": "Casa Mia Ristorante",
    "Cafe Veldemeers": "Cafe Veldemeer",
    "Mara Mara": "Mara Mara Restaurant",
    "Pogo": "Pogo's",
    "Pogos": "Pogo's",
    "Oh So Sushi": None,
    "Rocomamas": "RocoMamas",
    "Tinroof": "Tin Roof",
    "The Duncan": "The Duncan's",
    "The Duncans": "The Duncan's",
    "Taco Cabana": "Taco Kabana",
    "Wonderful": "Wonderful",
    "Wonderful Restaurant": "Wonderful",
    "Subs n Mo": None,
    "Subs'n'Mo": None,
    "Sorrel Restaurant and Lounge": "Sorrel Restaurant",
    "Mozambik": "Mozambik Beverages and Spirits",
    "Spur": None,
    "Spur Zimbabwe": None,
    "Garfunkel": None,
    "Garfunkel's on Rolfe": None,
    "Shangri la": None,
    "7 Rings": None,
    "7 Rings Highlands Park": None,
    "You Real": None,
    "Dough by Zo": None,
    "DoughByZo": None,
    "St Elmo": None,
    "St Elmo's Belgravia": None,
    "Lugar De Pollo": None,
    "Lugar de Pollo": None,
    "Alechi": None,
    "Antonio": None,
    "Noodle Box": None,
    "Sushi Shack": None,
    "Coimbra": None,
    "XO": None,
    "La Casa": None,
    "Mtotwe": None,
    "Fishmonger": None,
    "Taj": None,
    "Shishawarma": None,
    "Pizza Hut": None,
    "Pizza Inn": None,
    "Pizza inn": None,
    "Chang Thai": None,
    "Chicken Basket": None,
    "Chicken Hut": None,
    "Chicken Inn": None,
    "Chicken Hotspot": None,
    "Hungry Lion": None,
    "Hungry Panda": "Hungry Panda & Grill Shack",
    "Cafe Momo": None,
    "Cafe' Momo": None,
    "Manna": None,
    "Manna Safari Lodge": None,
    "Organikks": None,
    "Paula": None,
    "Paula's Place": None,
    "Cottage Bites": None,
    "Nando's": None,
    "Nandos": None,
    "Steers": None,
    "Ocean Basket": None,
    "Spice Lounge": None,
    "Antonio's": None,
    "Garfunkel's on": None,
    "Bagz & Xtraz PARK CITY VILLAGE": None,
    "TEMP-BAG": None,
    "Bukhara": None,
    "Kow Lee": None,
    # From apply_fuzzy.py / fuzzy_match_menus.py (docx header → DB name)
    "Coconut restaurant": "The Coconut",
    "Fairytale cafe": "The Fairy Cafe",
    "Firepit Bar and Grill": "Firepit Grill, Bar & Dining",
    "Freshly Ground Coffee Shop.": "Freshly Ground Coffee Bar",
    "Freshly Ground Coffee Shop": "Freshly Ground Coffee Bar",
    "Harry's Coffee Shop": "Harry's Cafe",
}


def _normalise(name: str) -> str:
    """Lowercase, strip accents, collapse whitespace."""
    s = name.lower().strip()
    s = re.sub(r"[''`]", "'", s)
    s = re.sub(r"[éè]", "e", s)
    s = re.sub(r"[àá]", "a", s)
    s = re.sub(r"\s+", " ", s)
    return s


def _jaccard_tokens(a: str, b: str) -> float:
    """Jaccard similarity on word tokens."""
    ta = set(a.lower().split())
    tb = set(b.lower().split())
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def _containment(a: str, b: str) -> float:
    """Fraction of a's tokens found in b."""
    ta = set(a.lower().split())
    tb = set(b.lower().split())
    if not ta:
        return 0.0
    return len(ta & tb) / len(ta)


def find_best_match(
    name: str,
    candidates: list[str],
    threshold: int = FUZZY_MATCH_THRESHOLD,
) -> tuple[Optional[str], int, str]:
    """
    Find the best fuzzy match for `name` among `candidates`.

    Returns: (matched_name | None, score, method_used)
    
    Strategy (best of):
      1. Manual override lookup
      2. Exact normalised match
      3. thefuzz token_set_ratio (good for reordered words)
      4. thefuzz partial_ratio (good for substring matches)
      5. Jaccard + containment bonus
    """
    # 1. Manual override
    if name in MANUAL_MATCHES:
        target = MANUAL_MATCHES[name]
        if target is None:
            return None, 0, "manual_skip"
        # Find the target in candidates
        norm_target = _normalise(target)
        for c in candidates:
            if _normalise(c) == norm_target:
                return c, 100, "manual"
        # Target not in candidates but we know the canonical name
        return target, 100, "manual_external"

    norm_name = _normalise(name)

    # 2. Exact normalised match
    for c in candidates:
        if _normalise(c) == norm_name:
            return c, 100, "exact"

    # 3–5. Score all candidates
    best_match: Optional[str] = None
    best_score = 0
    best_method = "none"

    for c in candidates:
        norm_c = _normalise(c)

        # token_set_ratio — order-independent
        tsr = fuzz.token_set_ratio(norm_name, norm_c)
        # partial_ratio — substring
        pr = fuzz.partial_ratio(norm_name, norm_c)
        # Jaccard + containment bonus
        jac = _jaccard_tokens(norm_name, norm_c) * 100
        cont = _containment(norm_name, norm_c) * 100
        hybrid = jac * 0.6 + cont * 0.4

        # Take the best of the three approaches
        scores = [
            (tsr, "token_set_ratio"),
            (pr, "partial_ratio"),
            (hybrid, "jaccard_hybrid"),
        ]
        score, method = max(scores, key=lambda x: x[0])

        if score > best_score:
            best_score = int(score)
            best_match = c
            best_method = method

    if best_score >= threshold:
        return best_match, best_score, best_method

    return None, best_score, "below_threshold"


def find_all_matches(
    name: str,
    candidates: list[str],
    threshold: int = 50,
    top_n: int = 5,
) -> list[tuple[str, int, str]]:
    """
    Return the top N candidate matches above `threshold`, sorted by score desc.
    Useful for audit / manual review.
    """
    results: list[tuple[str, int, str]] = []

    for c in candidates:
        norm_name = _normalise(name)
        norm_c = _normalise(c)

        tsr = fuzz.token_set_ratio(norm_name, norm_c)
        pr = fuzz.partial_ratio(norm_name, norm_c)
        jac = _jaccard_tokens(norm_name, norm_c) * 100
        cont = _containment(norm_name, norm_c) * 100
        hybrid = jac * 0.6 + cont * 0.4

        score, method = max(
            [(tsr, "token_set"), (pr, "partial"), (hybrid, "jaccard")],
            key=lambda x: x[0],
        )
        if score >= threshold:
            results.append((c, int(score), method))

    results.sort(key=lambda x: x[1], reverse=True)
    return results[:top_n]
