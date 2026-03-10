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
import sys
from pathlib import Path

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


def _merge_into_existing(
    new_restaurants: list[ParsedRestaurant],
    loader: SupabaseLoader,
) -> list[ParsedRestaurant]:
    """
    For each new restaurant, try to match it to an existing DB restaurant.
    If matched, merge data under the existing name. If not, keep as new.
    """
    # Get existing restaurant names from DB
    result = loader.client.table("restaurants").select("name, slug").execute()
    existing_names = [r["name"] for r in (result.data or [])]

    merged: list[ParsedRestaurant] = []

    for r in new_restaurants:
        # First try brand resolution
        canonical = resolve_brand(r.name)

        # Then fuzzy match against existing DB names
        match, score, method = find_best_match(canonical, existing_names)

        if match and score >= 80:
            logger.info(f"  Matched: '{r.name}' → '{match}' (score={score}, {method})")
            # Create merged restaurant with the existing name
            merged.append(ParsedRestaurant(
                name=match,
                locations=r.locations,
                menu_categories=r.menu_categories,
                menu_raw=r.menu_raw,
            ))
        else:
            # New restaurant
            merged.append(ParsedRestaurant(
                name=canonical,
                locations=r.locations,
                menu_categories=r.menu_categories,
                menu_raw=r.menu_raw,
            ))

    return merged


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

    else:
        logger.error(f"Unknown source type: {source}")
        logger.info("Valid sources: docx, maps, munch, munch-xlsx, txt, csv")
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
        return

    # Connect to Supabase
    logger.info("Connecting to Supabase...")
    loader = SupabaseLoader()

    # Merge with existing data
    logger.info("Matching against existing restaurants...")
    merged = _merge_into_existing(restaurants, loader)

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
        choices=["docx", "maps", "munch", "munch-xlsx", "txt", "csv"],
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
