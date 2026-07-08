"""
CLI pipeline runner — single entry point for all ETL operations.

Usage:
    python -m etl.run_pipeline --migrate                              # One-time JSON → Supabase
    python -m etl.run_pipeline --migrate --dry-run                    # Parse only, no writes
    python -m etl.run_pipeline --source munch --file munchlist.csv    # Import munch CSV
    python -m etl.run_pipeline --source docx --file menus.docx        # Import docx menus
    python -m etl.run_pipeline --source maps --file menus2.0.csv      # Import Maps CSV
    python -m etl.run_pipeline --source txt --file menu3_extracted.txt # Import text menus
    python -m etl.run_pipeline --source csv --file new_data.csv       # Import generic CSV
    python -m etl.run_pipeline --source munch-xlsx --file scrape.xlsx  # Import munch XLSX
"""

from __future__ import annotations
import argparse
import logging
import re
import sys
import unicodedata
from pathlib import Path
from typing import Optional

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from etl.schema import ParsedRestaurant
from etl.loaders.supabase_loader import SupabaseLoader
from etl.matchers.fuzzy_matcher import find_best_match
from etl.matchers.brand_resolver import resolve_brand

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-5s %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("etl.pipeline")


# Generic venue/place words that must not drive a merge on their own. Two
# names only merge when their DISTINCTIVE tokens match exactly, so "Lookout
# Cafe" never collapses into an existing "The Cafe". A duplicate is recoverable;
# a false-merge silently corrupts a venue — so we bias toward "new".
_GENERIC_TOKENS = frozenset({
    "the", "a", "an", "and", "of", "at",
    "restaurant", "restaurants", "cafe", "coffee", "bar", "grill", "grille",
    "bistro", "pub", "lounge", "hotel", "kitchen", "shop", "house", "eatery",
    "harare", "bulawayo", "zimbabwe", "zw",
})


def _core_tokens(name: str) -> frozenset:
    """Distinctive name tokens: accent-folded, apostrophes stripped, generic
    venue/place words removed. Used as an exact-match key for strict merging."""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    s = s.lower().replace("'", "").replace("`", "")
    return frozenset(
        t for t in re.split(r"[^a-z0-9]+", s) if t and t not in _GENERIC_TOKENS
    )


def _build_core_index(existing_names: list[str]) -> dict:
    index: dict[frozenset, str] = {}
    for name in existing_names:
        key = _core_tokens(name)
        if key:
            index.setdefault(key, name)
    return index


def _resolve_match(
    canonical: str, existing_names: list[str], core_index: dict, strict: bool
) -> tuple[Optional[str], str]:
    """Return (existing name to merge into | None, method).

    strict: merge only when distinctive tokens match exactly (high precision).
    default: the fuzzy ≥80 behaviour used by the other sources.
    """
    if strict:
        key = _core_tokens(canonical)
        if key and key in core_index:
            return core_index[key], "core"
        return None, "core"
    match, score, method = find_best_match(canonical, existing_names)
    if match and score >= 80:
        return match, f"{method}={score}"
    return None, ""


def _merge_into_existing(
    new_restaurants: list[ParsedRestaurant],
    loader: SupabaseLoader,
    strict: bool = False,
) -> list[ParsedRestaurant]:
    """
    For each new restaurant, try to match it to an existing DB restaurant.
    If matched, merge data under the existing name. If not, keep as new.
    """
    result = loader.client.table("restaurants").select("name").execute()
    existing_names = [r["name"] for r in (result.data or [])]
    core_index = _build_core_index(existing_names) if strict else {}

    merged: list[ParsedRestaurant] = []
    for r in new_restaurants:
        canonical = resolve_brand(r.name)
        match, method = _resolve_match(canonical, existing_names, core_index, strict)
        if match:
            logger.info(f"  Matched: '{r.name}' → '{match}' ({method})")
        merged.append(ParsedRestaurant(
            name=match or canonical,
            locations=r.locations,
            menu_categories=r.menu_categories,
            menu_raw=r.menu_raw,
        ))
    return merged


def _preview_matches(restaurants: list[ParsedRestaurant], strict: bool = True) -> None:
    """Read-only preview of which parsed brands would merge into an existing DB
    restaurant, under the same rule the real run uses. Best-effort — skipped if
    Supabase credentials are unavailable."""
    try:
        loader = SupabaseLoader()
        result = loader.client.table("restaurants").select("name").execute()
    except Exception as e:
        logger.info(f"Match preview skipped (no DB connection): {e}")
        return

    existing_names = [r["name"] for r in (result.data or [])]
    core_index = _build_core_index(existing_names) if strict else {}

    matched = 0
    logger.info("Match preview (scraped brand → existing DB restaurant):")
    for r in restaurants:
        canonical = resolve_brand(r.name)
        match, method = _resolve_match(canonical, existing_names, core_index, strict)
        if match:
            matched += 1
            logger.info(f"  MERGE  '{r.name}' → '{match}' ({method})")
    logger.info(f"  → {matched} would merge into existing, {len(restaurants) - matched} new")


def run_source(source: str, file_path: str, dry_run: bool = False):
    """Run the pipeline for a specific source type."""
    path = Path(file_path)
    if not path.exists():
        logger.error(f"File not found: {path}")
        sys.exit(1)

    logger.info(f"Parsing source '{source}' from: {path}")

    # Parse based on source type
    restaurants: list[ParsedRestaurant] = []

    if source == "docx":
        from etl.parsers.docx_parser import parse_docx
        restaurants = parse_docx(path)

    elif source == "maps":
        from etl.parsers.csv_parser import parse_maps_csv
        restaurants = parse_maps_csv(path)

    elif source == "munch":
        from etl.parsers.munch_parser import parse_munch_csv
        restaurants = parse_munch_csv(path)

    elif source == "munch-xlsx":
        from etl.parsers.munch_parser import parse_munch_xlsx
        restaurants = parse_munch_xlsx(path)

    elif source == "txt":
        from etl.parsers.txt_parser import parse_text_menus
        restaurants = parse_text_menus(path)

    elif source == "csv":
        from etl.parsers.upload_parser import parse_generic_csv
        restaurants = parse_generic_csv(path)

    elif source == "menus-zw":
        from etl.parsers.menus_zw_parser import parse_menus_zw
        restaurants = parse_menus_zw(path)

    else:
        logger.error(f"Unknown source type: {source}")
        logger.info("Valid sources: docx, maps, munch, munch-xlsx, txt, csv, menus-zw")
        sys.exit(1)

    logger.info(f"Parsed {len(restaurants)} restaurants")

    # Stats
    total_locs = sum(len(r.locations) for r in restaurants)
    total_cats = sum(len(r.menu_categories) for r in restaurants)
    total_items = sum(sum(len(c.items) for c in r.menu_categories) for r in restaurants)
    logger.info(f"  Locations: {total_locs}, Categories: {total_cats}, Items: {total_items}")

    if dry_run:
        logger.info("DRY RUN — no database writes")
        for r in restaurants[:5]:
            locs = len(r.locations)
            cats = len(r.menu_categories)
            items = sum(len(c.items) for c in r.menu_categories)
            logger.info(f"  {r.name}: {locs} locs, {cats} cats, {items} items")
        if source == "menus-zw":
            _preview_matches(restaurants)
        return

    # Connect to Supabase
    logger.info("Connecting to Supabase...")
    loader = SupabaseLoader()

    # Merge with existing data. menus-zw uses strict distinctive-token matching
    # (clean brand names, corruption-averse); other sources keep fuzzy ≥80.
    logger.info("Matching against existing restaurants...")
    merged = _merge_into_existing(restaurants, loader, strict=(source == "menus-zw"))

    # Load
    logger.info("Loading into database...")
    loader.load_many(merged)
    loader.print_summary()
    logger.info("✓ Done!")


def main():
    parser = argparse.ArgumentParser(
        description="We Outside ETL Pipeline",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python -m etl.run_pipeline --migrate
  python -m etl.run_pipeline --migrate --dry-run
  python -m etl.run_pipeline --source munch --file munchlist.csv
  python -m etl.run_pipeline --source docx --file menus.docx
  python -m etl.run_pipeline --source maps --file menus2.0.csv
  python -m etl.run_pipeline --source txt --file menu3_extracted.txt
  python -m etl.run_pipeline --source csv --file new_data.csv
        """,
    )

    parser.add_argument(
        "--migrate", action="store_true",
        help="Run one-time migration from JSON to Supabase",
    )
    parser.add_argument(
        "--source", type=str,
        choices=["docx", "maps", "munch", "munch-xlsx", "txt", "csv", "menus-zw"],
        help="Source type to import",
    )
    parser.add_argument(
        "--file", type=str,
        help="Path to the source file",
    )
    parser.add_argument(
        "--dry-run", action="store_true",
        help="Parse and validate only — no database writes",
    )

    args = parser.parse_args()

    if args.migrate:
        from etl.migrate import run_migration
        run_migration(dry_run=args.dry_run)
    elif args.source:
        if not args.file:
            parser.error("--file is required when using --source")
        run_source(args.source, args.file, dry_run=args.dry_run)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
