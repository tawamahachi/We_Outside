"""
Offline self-check for the strict merge gate used by the menus-zw import.
No DB or network needed. Run: python -m etl.matching_selfcheck

Guards against the fuzzy-matcher false-merges (e.g. "Lookout Cafe" collapsing
into an existing "The Cafe") that would silently corrupt a venue.
"""

from etl.run_pipeline import _build_core_index, _resolve_match, _core_tokens

# A stand-in for the existing DB restaurant names, incl. the generic "magnet"
# names that the fuzzy matcher over-matched on.
EXISTING = [
    "The Cafe", "The Kitchen", "Alo Alo Restaurant", "Salt Zimbabwe",
    "Lush Restaurant", "Steers", "Fairy Café", "Old Rock Café",
    "Firepit Bar and Grill", "Gavas Restaurant",
]


def _match(name: str) -> str | None:
    idx = _build_core_index(EXISTING)
    m, _ = _resolve_match(name, EXISTING, idx, strict=True)
    return m


def main() -> None:
    # Genuine matches — distinctive tokens equal → merge.
    assert _match("Alo Alo") == "Alo Alo Restaurant"
    assert _match("Salt") == "Salt Zimbabwe"
    assert _match("Old Rock Cafe") == "Old Rock Café"        # accent-folded
    assert _match("Gava's") == "Gavas Restaurant"            # apostrophe-folded
    assert _match("Firepit") == "Firepit Bar and Grill"

    # Fuzzy would have merged these into unrelated venues — must stay separate.
    assert _match("Lookout Cafe") is None                    # not "The Cafe"
    assert _match("Cake Fairy") is None                      # not "Fairy Café"
    assert _match("Chelsea Bees Restaurant") is None         # not "Lush Restaurant"
    assert _match("Roosters Fried Chicken") is None          # not "Steers"

    # Generic-only names have an empty core and must never merge on emptiness.
    assert _core_tokens("The Coffee Shop") == frozenset()
    assert _match("The Coffee Shop") is None

    print("matching_selfcheck: all assertions passed")


if __name__ == "__main__":
    main()
