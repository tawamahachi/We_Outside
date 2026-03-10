#!/usr/bin/env python3
"""
merge_munch.py
==============
Merges munchlist.csv (flat menu items) and munchscrape.xlsx (Google Maps metadata)
into the existing merged_harare_restaurants.json database.

Strategy:
  - munchlist.csv  → menu_structured data (dish names, prices, categories)
  - munchscrape.xlsx → location metadata (address, coords, ratings, hours, etc.)
  - Cross-reference both sources by restaurant name
  - Fuzzy-match against existing DB entries
  - Additive merge: new menu categories/items are appended, nothing is overwritten
  - Brand consolidation: chain branches (KFC Joina, KFC Borrowdale) → single entry

Usage:
    python merge_munch.py
"""

import sys, io, os, json, re, csv, copy, shutil, unicodedata
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

import openpyxl
from thefuzz import fuzz

# ─── Paths ────────────────────────────────────────────────────────────────────
CSV_PATH = "munchlist.csv"
XLSX_PATH = "munchscrape.xlsx"
DB_PATH = "data/merged_harare_restaurants.json"
BACKUP_PATH = "data/merged_harare_restaurants.pre_munch.json"

# ─── Stats Counters ──────────────────────────────────────────────────────────
stats = {
    "db_before": 0,
    "db_after": 0,
    "csv_restaurants": 0,
    "xlsx_locations": 0,
    "existing_updated_menu": 0,
    "existing_updated_location": 0,
    "new_restaurants_added": 0,
    "new_locations_added": 0,
    "menu_categories_added": 0,
    "menu_items_added": 0,
    "brands_consolidated": 0,
    "xlsx_spam_filtered": 0,
}

# ─── Normalization ────────────────────────────────────────────────────────────

# Branch/suburb suffixes to strip when deriving brand names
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

# Known spam/non-restaurant entries in munchscrape.xlsx
XLSX_SPAM_TITLES = {
    "attechi house eastend",
    "bagz",
    "xtraz",
    "moscape bags",
    "temp-bag",
    "tempbag",
    "cooler sales",
    "bags & luggage",
}

def normalize(name: str) -> str:
    """Normalize a restaurant name for fuzzy matching."""
    if not name:
        return ""
    name = unicodedata.normalize('NFKD', name)
    # Fix mojibake: â€™ → '
    name = name.replace('\u2019', "'").replace('\u2018', "'")
    name = name.replace('â€™', "'").replace('â€˜', "'")
    # Common suffixes
    name = re.sub(r'\b(restaurant|café|cafe|bar\s*&?\s*grill|bar|grill|lounge|bistro|kitchen|beverages?\s*(and|&)\s*spirits?)\b', '', name, flags=re.IGNORECASE)
    name = re.sub(r'[^\w\s\']', '', name)
    name = re.sub(r'\s+', ' ', name).strip().lower()
    return name


def extract_brand_name(full_name: str) -> str:
    """
    Extract a canonical brand name from a branch-specific name.
    e.g. "KFC Joina City" → "KFC", "Pizza Inn Samora" → "Pizza Inn"
    """
    brand = full_name.strip()
    # Strip " - Branch" pattern
    brand = re.sub(r'\s*[-–]\s*(' + '|'.join(re.escape(s) for s in BRANCH_SUFFIXES) + r').*$', '', brand, flags=re.IGNORECASE)
    # Strip " (Branch)" pattern
    brand = re.sub(r'\s*\(.*?\)\s*$', '', brand)
    # Strip trailing branch suffix words
    for suffix in sorted(BRANCH_SUFFIXES, key=len, reverse=True):
        pattern = r'\s+' + re.escape(suffix) + r'\s*$'
        brand = re.sub(pattern, '', brand, flags=re.IGNORECASE)
    brand = brand.strip().rstrip('.')
    return brand if brand else full_name.strip()


def fuzzy_score(a: str, b: str) -> int:
    """Combined fuzzy score with containment bonus (matching merge_restaurants.py)."""
    na, nb = normalize(a), normalize(b)
    if not na or not nb:
        return 0
    scores = [
        fuzz.ratio(na, nb),
        fuzz.partial_ratio(na, nb),
        fuzz.token_sort_ratio(na, nb),
        fuzz.token_set_ratio(na, nb),
    ]
    best = max(scores)
    # Containment bonus
    if na in nb or nb in na:
        best = min(best + 30, 100)
    return best


def normalize_item_key(item_str: str) -> str:
    """Normalize a menu item string for dedup comparison."""
    # Extract just the item name (before the price)
    name = re.split(r'[:\$]', item_str)[0].strip()
    return re.sub(r'[^\w\s]', '', name).strip().lower()


def normalize_category_key(cat: str) -> str:
    """Normalize a category name for comparison."""
    return re.sub(r'[^\w\s]', '', cat).strip().lower()


def is_spam_title(title: str) -> bool:
    """Check if a munchscrape title is not a restaurant."""
    norm = normalize(title)
    for spam in XLSX_SPAM_TITLES:
        if spam in norm:
            return True
    return False


# ─── 1. Create backup ────────────────────────────────────────────────────────
print("[1/8] Creating backup ...")

if not os.path.exists(BACKUP_PATH):
    shutil.copy2(DB_PATH, BACKUP_PATH)
    print(f"  Backup created: {BACKUP_PATH}")
else:
    print(f"  Backup already exists: {BACKUP_PATH}")

# ─── 2. Load existing database ───────────────────────────────────────────────
print("[2/8] Loading existing database ...")

with open(DB_PATH, encoding='utf-8') as f:
    db: list[dict] = json.load(f)

stats["db_before"] = len(db)
print(f"  {len(db)} existing restaurants loaded.")

# Build name → index lookup for the DB
db_name_index: dict[str, int] = {}
db_norm_index: dict[str, int] = {}
for i, entry in enumerate(db):
    name = entry.get("restaurant_name", "")
    db_name_index[name] = i
    db_norm_index[normalize(name)] = i

# ─── 3. Parse munchlist.csv ──────────────────────────────────────────────────
print("[3/8] Parsing munchlist.csv ...")

csv_grouped: dict[str, dict[str, list[str]]] = {}  # restaurant → section → items

with open(CSV_PATH, encoding='utf-8') as f:
    reader = csv.DictReader(f)
    row_count = 0
    for row in reader:
        row_count += 1
        rname = row.get("restaurant_name", "").strip()
        section = row.get("menu_section", "").strip() or "General"
        item_name = row.get("item_name", "").strip()
        item_desc = row.get("item_description", "").strip()
        item_price = row.get("item_price", "").strip()

        if not rname or not item_name:
            continue

        if rname not in csv_grouped:
            csv_grouped[rname] = {}
        if section not in csv_grouped[rname]:
            csv_grouped[rname][section] = []

        # Format price: "$ 6.5" → "$6.50"
        price_str = ""
        if item_price:
            price_clean = item_price.replace("$", "").replace(",", "").strip()
            try:
                price_val = float(price_clean)
                price_str = f"${price_val:.2f}"
            except ValueError:
                price_str = item_price

        # Build item string in the canonical format: "Item Name: $X.XX"
        if price_str:
            item_str = f"{item_name}: {price_str}"
        else:
            item_str = item_name

        csv_grouped[rname][section].append(item_str)

stats["csv_restaurants"] = len(csv_grouped)
print(f"  {row_count} rows → {len(csv_grouped)} restaurants, "
      f"{sum(len(s) for sects in csv_grouped.values() for s in sects.values())} menu items.")


def build_menu_structured(sections: dict[str, list[str]]) -> list[dict]:
    """Convert grouped sections into menu_structured format."""
    result = []
    for cat_name, items in sections.items():
        result.append({
            "category": cat_name,
            "items": items,
        })
    return result


# ─── 4. Parse munchscrape.xlsx ───────────────────────────────────────────────
print("[4/8] Parsing munchscrape.xlsx ...")

JSON_FIELDS = {
    "open_hours", "popular_times", "reviews_per_rating", "images",
    "reservations", "order_online", "menu", "owner", "complete_address",
    "about", "user_reviews",
}
NUMBER_FIELDS = {
    "review_count", "review_rating", "latitude", "longitude", "cid",
}

wb = openpyxl.load_workbook(XLSX_PATH)
ws = wb.active
headers = [cell.value for cell in ws[1]]

xlsx_locations: list[dict] = []

for row in ws.iter_rows(min_row=2, max_row=ws.max_row, values_only=True):
    title = row[2] if len(row) > 2 else None  # 'title' column
    if not title or not str(title).strip():
        continue

    title_str = str(title).strip()

    # Filter out spam entries
    if is_spam_title(title_str):
        stats["xlsx_spam_filtered"] += 1
        continue

    record = {}
    for h, v in zip(headers, row):
        if h is None:
            continue
        if v is None:
            record[h] = None
        elif isinstance(v, str):
            stripped = v.strip()
            if h in JSON_FIELDS and (stripped.startswith('{') or stripped.startswith('[')):
                try:
                    record[h] = json.loads(stripped)
                except (json.JSONDecodeError, ValueError):
                    record[h] = v if stripped != "null" else None
            elif stripped == "null":
                record[h] = None
            else:
                record[h] = v
        else:
            record[h] = v

    # Cast number fields
    for nf in NUMBER_FIELDS:
        if nf in record and record[nf] is not None:
            try:
                record[nf] = float(record[nf])
                if nf == "review_count":
                    record[nf] = int(record[nf])
            except (ValueError, TypeError):
                pass

    xlsx_locations.append(record)

stats["xlsx_locations"] = len(xlsx_locations)
print(f"  {len(xlsx_locations)} valid location records loaded ({stats['xlsx_spam_filtered']} spam filtered).")

# ─── 5. Cross-reference CSV restaurants with XLSX locations ───────────────────
print("[5/8] Cross-referencing munchlist ↔ munchscrape ...")

# Build a structure: brand_name → { csv_names: [...], menu_sections: {...}, xlsx_locs: [...] }
brands: dict[str, dict] = {}

# Group CSV restaurants by brand
for csv_name, sections in csv_grouped.items():
    brand = extract_brand_name(csv_name)
    if brand not in brands:
        brands[brand] = {"csv_names": [], "menu_sections": {}, "xlsx_locs": []}
    brands[brand]["csv_names"].append(csv_name)
    # Merge sections (union of items per section)
    for sec, items in sections.items():
        if sec not in brands[brand]["menu_sections"]:
            brands[brand]["menu_sections"][sec] = []
        brands[brand]["menu_sections"][sec].extend(items)

# Deduplicate items within each section (by normalized item name, keep first occurrence)
for brand_data in brands.values():
    for sec in brand_data["menu_sections"]:
        seen = set()
        deduped = []
        for item in brand_data["menu_sections"][sec]:
            key = normalize_item_key(item)
            if key not in seen:
                seen.add(key)
                deduped.append(item)
        brand_data["menu_sections"][sec] = deduped

# Match XLSX locations to brands
xlsx_matched = set()
for i, loc in enumerate(xlsx_locations):
    title = loc.get("title", "")
    loc_brand = extract_brand_name(title)

    # Try exact brand match first
    if loc_brand in brands:
        brands[loc_brand]["xlsx_locs"].append(loc)
        xlsx_matched.add(i)
        continue

    # Try fuzzy match against known brands
    best_score = 0
    best_brand = None
    for brand in brands:
        score = fuzzy_score(loc_brand, brand)
        if score > best_score:
            best_score = score
            best_brand = brand

    if best_brand and best_score >= 75:
        brands[best_brand]["xlsx_locs"].append(loc)
        xlsx_matched.add(i)
    else:
        # XLSX location has no matching CSV data → create a brand entry with no menu
        if loc_brand not in brands:
            brands[loc_brand] = {"csv_names": [], "menu_sections": {}, "xlsx_locs": []}
        brands[loc_brand]["xlsx_locs"].append(loc)
        xlsx_matched.add(i)

print(f"  {len(brands)} unique brands identified.")
for brand, data in sorted(brands.items()):
    csv_count = len(data['csv_names'])
    loc_count = len(data['xlsx_locs'])
    menu_count = sum(len(items) for items in data['menu_sections'].values())
    parts = []
    if csv_count:
        parts.append(f"{csv_count} csv names")
    if loc_count:
        parts.append(f"{loc_count} locations")
    if menu_count:
        parts.append(f"{menu_count} items")
    print(f"    {brand}: {', '.join(parts)}")


# ─── 6. Fuzzy match brands against existing DB ───────────────────────────────
print("[6/8] Matching brands against existing database ...")

FUZZY_THRESHOLD = 80

# Manual overrides for known matches (munch brand → existing DB restaurant_name)
MANUAL_MATCHES = {
    "Alo Alo": "Alo Alo Restaurant",
    "Casa Mia": "Casa Mia Ristorante",
    "Cafe Veldemeers": "Cafe Veldemeer",
    "Mara Mara": "Mara Mara Restaurant",
    "Pogo": "Pogo's",
    "Pogos": "Pogo's",
    "Oh So Sushi": None,  # New restaurant, not "Oh So Scrumptious"
    "Rocomamas": "RocoMamas",
    "Tinroof": "Tin Roof",
    "The Duncan": "The Duncan's",
    "The Duncans": "The Duncan's",
    "Taco Cabana": "Taco Kabana",
    "Wonderful": "Wonderful",
    "Wonderful Restaurant": "Wonderful",
    "Subs n Mo": None,  # Needs fresh entry or special match
    "Subs'n'Mo": None,
    "Sorrel Restaurant and Lounge": "Sorrel Restaurant",
    "Mozambik": "Mozambik Beverages and Spirits",
    "Spur": None,  # Multiple Spur branches — new entry
    "Spur Zimbabwe": None,
    "Garfunkel": None,  # New
    "Garfunkel's on Rolfe": None,  # New
    "Shangri la": None,  # New
    "7 Rings": None,  # New
    "7 Rings Highlands Park": None,  # New
    "You Real": None,  # New
    "Dough by Zo": None,  # New
    "DoughByZo": None,
    "St Elmo": None,  # New
    "St Elmo's Belgravia": None,
    "Lugar De Pollo": None,  # New
    "Lugar de Pollo": None,
    "Alechi": None,  # New
    "Antonio": None,  # New
    "Noodle Box": None,  # New
    "Sushi Shack": None,  # New
    "Coimbra": None,  # New
    "XO": None,  # New
    "La Casa": None,  # New
    "Mtotwe": None,  # New
    "Fishmonger": None,  # New
    "Taj": None,  # New
    "Shishawarma": None,  # New
    "Pizza Hut": None,  # New chain
    "Pizza Inn": None,  # New chain (many branches)
    "Pizza inn": None,  # Case variant
    "Chang Thai": None,  # New
    "Chicken Basket": None,  # New — NOT "Chai Cafe"
    "Chicken Hut": None,  # New
    "Chicken Inn": None,  # New chain — NOT "Chai Cafe"
    "Chicken Hotspot": None,  # New
    "Hungry Lion": None,  # New — different from Hungry Panda
    "Hungry Panda": "Hungry Panda & Grill Shack",  # Existing match
    "Cafe Momo": None,  # New — Cafe' Momo
    "Cafe' Momo": None,
    "Manna": None,  # New
    "Manna Safari Lodge": None,  # New — different from Manna
    "Organikks": None,  # New
    "Paula": None,  # New
    "Paula's Place": None,  # New
    "Cottage Bites": None,  # New
    "Nando's": None,  # New chain
    "Nandos": None,  # Case/apostrophe variant
    "Steers": None,  # New — multiple branches, don't merge with existing Steers Mandela
    "Ocean Basket": None,  # New
    "Spice Lounge": None,  # New
    "Antonio's": None,  # New
    "Garfunkel's on": None,  # New (truncated brand)
    "Bagz & Xtraz PARK CITY VILLAGE": None,  # Spam - skip
    "TEMP-BAG": None,  # Spam - skip
    "Bukhara": None,  # New Indian restaurant
    "Kow Lee": None,  # New Chinese restaurant
}

# Brands to entirely skip (spam, not restaurants)
SKIP_BRANDS = {
    "Bagz & Xtraz PARK CITY VILLAGE",
    "TEMP-BAG",
    "Manna Safari Lodge",  # Safari lodge, not a city restaurant
}

# brand_name → (db_index | None)
brand_to_db: dict[str, int | None] = {}

for brand in brands:
    # Skip spam/non-restaurant brands
    if brand in SKIP_BRANDS:
        continue

    # Check manual overrides first
    if brand in MANUAL_MATCHES:
        target = MANUAL_MATCHES[brand]
        if target and target in db_name_index:
            brand_to_db[brand] = db_name_index[target]
            continue
        elif target is None:
            brand_to_db[brand] = None
            continue

    # Exact normalized match
    norm_brand = normalize(brand)
    if norm_brand in db_norm_index:
        brand_to_db[brand] = db_norm_index[norm_brand]
        continue

    # Fuzzy match
    best_score = 0
    best_idx = None
    for db_entry_idx, entry in enumerate(db):
        db_name = entry.get("restaurant_name", "")
        score = fuzzy_score(brand, db_name)
        if score > best_score:
            best_score = score
            best_idx = db_entry_idx

    if best_score >= FUZZY_THRESHOLD:
        brand_to_db[brand] = best_idx
    else:
        brand_to_db[brand] = None

# Print matching results
matched_count = sum(1 for v in brand_to_db.values() if v is not None)
new_count = sum(1 for v in brand_to_db.values() if v is None)
print(f"  {matched_count} brands matched to existing entries, {new_count} are new.")

for brand, idx in sorted(brand_to_db.items()):
    if idx is not None:
        print(f"    ✓ {brand} → {db[idx]['restaurant_name']}")
    else:
        print(f"    + {brand} (new)")


# ─── 7. Perform the merge ────────────────────────────────────────────────────
print("[7/8] Merging data ...")

def location_is_duplicate(existing_locs: list[dict], new_loc: dict) -> int | None:
    """Check if new_loc duplicates an existing location. Returns index or None."""
    new_title = normalize(new_loc.get("title", ""))
    new_lat = new_loc.get("latitude")
    new_lng = new_loc.get("longitude")

    for i, loc in enumerate(existing_locs):
        # Same normalized title
        if normalize(loc.get("title", "")) == new_title and new_title:
            return i
        # Same coords (within ~11m)
        loc_lat = loc.get("latitude")
        loc_lng = loc.get("longitude")
        if (new_lat is not None and loc_lat is not None
                and new_lng is not None and loc_lng is not None):
            if abs(float(new_lat) - float(loc_lat)) < 0.0001 and abs(float(new_lng) - float(loc_lng)) < 0.0001:
                return i
    return None


def merge_menu_structured(existing_menu: list[dict], new_menu: list[dict]) -> tuple[int, int]:
    """
    Additively merge new menu categories/items into existing.
    Returns (categories_added, items_added).
    """
    cats_added = 0
    items_added = 0

    # Build lookup of existing category keys
    existing_cat_keys: dict[str, int] = {}
    for i, cat in enumerate(existing_menu):
        key = normalize_category_key(cat.get("category", ""))
        existing_cat_keys[key] = i

    for new_cat in new_menu:
        new_key = normalize_category_key(new_cat.get("category", ""))
        if new_key in existing_cat_keys:
            # Category exists — append only new items
            idx = existing_cat_keys[new_key]
            existing_items = existing_menu[idx].get("items", [])
            existing_item_keys = {normalize_item_key(it) for it in existing_items}
            for item in new_cat.get("items", []):
                if normalize_item_key(item) not in existing_item_keys:
                    existing_items.append(item)
                    existing_item_keys.add(normalize_item_key(item))
                    items_added += 1
            existing_menu[idx]["items"] = existing_items
        else:
            # New category — append entirely
            existing_menu.append(new_cat)
            existing_cat_keys[new_key] = len(existing_menu) - 1
            cats_added += 1
            items_added += len(new_cat.get("items", []))

    return cats_added, items_added


def update_location_fields(existing_loc: dict, new_loc: dict):
    """Update existing location with non-null fields from new location."""
    for key, val in new_loc.items():
        if val is not None and (existing_loc.get(key) is None):
            existing_loc[key] = val


for brand, data in brands.items():
    if brand in SKIP_BRANDS:
        continue
    db_idx = brand_to_db.get(brand)
    new_menu = build_menu_structured(data["menu_sections"])
    new_locs = data["xlsx_locs"]

    if db_idx is not None:
        # ── Merge into existing entry ──
        entry = db[db_idx]

        # Merge menu
        if new_menu:
            existing_menu = entry.get("menu_structured", [])
            if existing_menu is None:
                existing_menu = []
            cats, items = merge_menu_structured(existing_menu, new_menu)
            entry["menu_structured"] = existing_menu
            if cats > 0 or items > 0:
                stats["existing_updated_menu"] += 1
                stats["menu_categories_added"] += cats
                stats["menu_items_added"] += items

        # Merge locations
        for new_loc in new_locs:
            existing_locs = entry.get("locations", [])
            dup_idx = location_is_duplicate(existing_locs, new_loc)
            if dup_idx is not None:
                update_location_fields(existing_locs[dup_idx], new_loc)
                stats["existing_updated_location"] += 1
            else:
                existing_locs.append(new_loc)
                stats["new_locations_added"] += 1
            entry["locations"] = existing_locs

    else:
        # ── Create new entry ──
        new_entry = {
            "restaurant_name": brand,
            "locations": new_locs,
            "menu_structured": new_menu,
            "menu_raw": "",
        }
        db.append(new_entry)
        stats["new_restaurants_added"] += 1
        stats["menu_categories_added"] += len(new_menu)
        stats["menu_items_added"] += sum(len(cat.get("items", [])) for cat in new_menu)
        stats["new_locations_added"] += len(new_locs)

print(f"  Menu updates: {stats['existing_updated_menu']} restaurants updated, "
      f"{stats['menu_categories_added']} categories added, "
      f"{stats['menu_items_added']} items added.")
print(f"  Location updates: {stats['existing_updated_location']} existing updated, "
      f"{stats['new_locations_added']} new locations added.")
print(f"  New restaurants: {stats['new_restaurants_added']}")


# ─── 8. Brand consolidation ──────────────────────────────────────────────────
print("[8/8] Consolidating brand variants ...")

# After merge, check for remaining duplicates with very similar names
# E.g. "KFC Greenfields" (from original DB) should consolidate with "KFC" (newly created/updated)

CONSOLIDATION_RULES = [
    (r'\bkfc\b', "KFC"),
    (r'\bchicken\s*inn\b', "Chicken Inn"),
    (r'\bpizza\s*inn\b', "Pizza Inn"),
    (r'\bnando.?s\b', "Nando's"),
    (r'\bsteers\b', "Steers"),
    (r'\brocomamas\b', "RocoMamas"),
    (r'\bcafe.?nush\b', "Cafe Nush"),
    (r'\bcaf[eé]\s*de\s*paris\b', "Café de Paris"),
    (r'\bthe\s*caf[eé]$', "The Cafe"),
    (r'\bkonke\b', "KONKE RESTAURANT AND BAR"),
    (r'\bchop\s*chop\b', "Chop Chop"),
    (r'\bcottage\s*bites\b', "Cottage Bites"),
    (r'\bspur\b', "Spur Zimbabwe"),
    (r'\borganikks\b', "Organikks"),
    (r'\bmozambik\b', "Mozambik Beverages and Spirits"),
    (r'\bhungry\s*lion\b', "Hungry Lion"),
    (r'\bmanna\b(?!\s*safari)', "Manna"),
    (r'\bdough\s*by\s*zo\b|doughbyzo\b', "Dough by Zo"),
    (r'\bst\s*elmo', "St Elmo's"),
    (r'\blugar\s*de\s*pollo\b', "Lugar de Pollo"),
    (r'\bsubs.?n.?mo\b', "Subs n Mo"),
    (r'\bshisha\s*warma\b|shishawarma\b', "Shishawarma"),
    (r'\bocean\s*basket\b', "Ocean Basket"),
    (r'\bpizza\s*hut\b', "Pizza Hut"),
]

for pattern, canonical_name in CONSOLIDATION_RULES:
    # Find all entries matching this pattern
    matching_indices = []
    for i, entry in enumerate(db):
        if entry is None:
            continue
        name = entry.get("restaurant_name", "")
        if re.search(pattern, name, flags=re.IGNORECASE):
            matching_indices.append(i)

    if len(matching_indices) == 0:
        continue

    # If only one match, just rename to canonical if needed
    if len(matching_indices) == 1:
        entry = db[matching_indices[0]]
        if entry["restaurant_name"] != canonical_name:
            old_name = entry["restaurant_name"]
            entry["restaurant_name"] = canonical_name
            print(f"  Renamed '{old_name}' → '{canonical_name}'")
        continue

    # Find the primary entry (prefer one with the canonical name, else first)
    primary_idx = matching_indices[0]
    for idx in matching_indices:
        if db[idx]["restaurant_name"] == canonical_name:
            primary_idx = idx
            break

    primary = db[primary_idx]
    merged_count = 0

    for idx in matching_indices:
        if idx == primary_idx:
            continue

        donor = db[idx]

        # Move locations
        for loc in donor.get("locations", []):
            if location_is_duplicate(primary.get("locations", []), loc) is None:
                primary.setdefault("locations", []).append(loc)

        # Move menu data (additive)
        donor_menu = donor.get("menu_structured", [])
        if donor_menu:
            primary_menu = primary.get("menu_structured", [])
            if primary_menu is None:
                primary_menu = []
            merge_menu_structured(primary_menu, donor_menu)
            primary["menu_structured"] = primary_menu

        # Move menu_raw if primary is empty
        if not primary.get("menu_raw") and donor.get("menu_raw"):
            primary["menu_raw"] = donor["menu_raw"]

        # Mark for removal
        db[idx] = None
        merged_count += 1

    # Set canonical name
    primary["restaurant_name"] = canonical_name

    if merged_count > 0:
        print(f"  Consolidated {merged_count + 1} entries → '{canonical_name}'")
        stats["brands_consolidated"] += merged_count

# Remove None entries
db = [e for e in db if e is not None]

# Sort alphabetically
db.sort(key=lambda e: (e.get("restaurant_name") or "").lower())

stats["db_after"] = len(db)

# ─── Write output ─────────────────────────────────────────────────────────────
print("\nWriting merged database ...")

with open(DB_PATH, 'w', encoding='utf-8') as f:
    json.dump(db, f, indent=2, ensure_ascii=False)

print(f"  Written to {DB_PATH}")

# ─── Summary ──────────────────────────────────────────────────────────────────
print("\n" + "=" * 60)
print("  MERGE COMPLETE — SUMMARY")
print("=" * 60)
print(f"  Database before:        {stats['db_before']} restaurants")
print(f"  Database after:         {stats['db_after']} restaurants")
print(f"  CSV restaurants parsed: {stats['csv_restaurants']}")
print(f"  XLSX locations parsed:  {stats['xlsx_locations']}")
print(f"  ──────────────────────────────────────")
print(f"  Existing restaurants updated (menu):     {stats['existing_updated_menu']}")
print(f"  Existing locations updated (metadata):   {stats['existing_updated_location']}")
print(f"  New restaurants added:                   {stats['new_restaurants_added']}")
print(f"  New locations added:                     {stats['new_locations_added']}")
print(f"  Menu categories added:                   {stats['menu_categories_added']}")
print(f"  Menu items added:                        {stats['menu_items_added']}")
print(f"  Brands consolidated:                     {stats['brands_consolidated']}")
print(f"  XLSX spam filtered:                      {stats['xlsx_spam_filtered']}")
print("=" * 60)
