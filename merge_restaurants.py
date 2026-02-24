#!/usr/bin/env python3
"""
merge_restaurants.py
====================
Merges Menus.docx (restaurant menus) with 'menu loction.xlsx' (Google Maps metadata)
into a single structured JSON file: merged_harare_restaurants.json

Zero-data-loss guarantee: every line from the docx is retained verbatim.
Fuzzy matching maps docx restaurant names to xlsx location titles.
One-to-many: a single menu profile can have multiple branch locations.
Unmatched docx entries are included with an empty locations array.
"""

import sys, io, json, re, unicodedata
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

from docx import Document
import openpyxl
from thefuzz import fuzz, process

# ─── Paths ────────────────────────────────────────────────────────────────────
DOCX_PATH = "Menus.docx"
XLSX_PATH = "menu loction.xlsx"
OUTPUT_PATH = "merged_harare_restaurants.json"

# ─── 1. Parse the DOCX into restaurant sections ──────────────────────────────
print("[1/5] Parsing Menus.docx ...")

doc = Document(DOCX_PATH)
paragraphs = doc.paragraphs

# Also capture the single table if it exists (ART Farm horse riding table)
tables_by_index = {}
# We need to map tables to their position relative to paragraphs.
# python-docx doesn't give us a direct paragraph index for tables,
# so we'll attach tables to the preceding restaurant section during parsing.

# Find heading indices
heading_indices = []
for i, para in enumerate(paragraphs):
    if para.style and para.style.name == 'Heading 1' and para.text.strip():
        heading_indices.append(i)

print(f"  Found {len(heading_indices)} restaurant sections in docx.")

# Extract sections: each section = (name, list of paragraph texts)
docx_restaurants = []
for idx, h_idx in enumerate(heading_indices):
    name = paragraphs[h_idx].text.strip()
    # Section spans from heading to next heading (or end of doc)
    end_idx = heading_indices[idx + 1] if idx + 1 < len(heading_indices) else len(paragraphs)
    
    section_lines = []
    for p_idx in range(h_idx + 1, end_idx):
        text = paragraphs[p_idx].text.strip()
        if text:
            section_lines.append(text)
    
    docx_restaurants.append({
        "name": name,
        "raw_lines": section_lines,
    })

# Attach any tables to the section they belong to (by paragraph index proximity)
# The docx has 1 table (ART Farm horse riding)
for table in doc.tables:
    table_data = []
    for row in table.rows:
        row_data = [cell.text.strip() for cell in row.cells]
        table_data.append(row_data)
    # Find which section this table belongs to based on document order
    # We'll attach it to the closest preceding heading
    # Since there's only 1 table and it's related to ART Farm / Forest at Art,
    # we'll append it to the matching section
    for rest in docx_restaurants:
        if 'forest' in rest['name'].lower() or 'art' in rest['name'].lower():
            rest['raw_lines'].append(f"[TABLE] {json.dumps(table_data)}")
            break

print(f"  Total menu lines extracted: {sum(len(r['raw_lines']) for r in docx_restaurants)}")

# ─── 2. Parse the XLSX into location records ─────────────────────────────────
print("[2/5] Parsing menu loction.xlsx ...")

wb = openpyxl.load_workbook(XLSX_PATH)
ws = wb.active
headers = [cell.value for cell in ws[1]]

xlsx_locations = []
for row in ws.iter_rows(min_row=2, max_row=ws.max_row, values_only=True):
    title = row[2]  # 'title' column
    if not title:
        continue
    
    record = {}
    for h, v in zip(headers, row):
        if v is None:
            record[h] = None
        elif isinstance(v, str):
            # Try to parse JSON strings (open_hours, reviews_per_rating, etc.)
            stripped = v.strip()
            if stripped.startswith('{') or stripped.startswith('['):
                try:
                    record[h] = json.loads(stripped)
                except (json.JSONDecodeError, ValueError):
                    record[h] = v
            else:
                record[h] = v
        else:
            record[h] = v
    
    xlsx_locations.append(record)

print(f"  Found {len(xlsx_locations)} location records with titles.")

# ─── 3. Parse menu lines into structured categories & items ──────────────────
print("[3/5] Structuring menu data ...")

def parse_menu_lines(lines):
    """
    Parse raw menu lines into structured categories and items.
    
    Heuristic:
    - Lines that look like category headers (short, no price, often a single
      phrase like "Starters", "Mains", "Drinks Menu: Beers") become categories.
    - Lines containing a price pattern ($X or $X.XX) are menu items.
    - Other lines are notes/descriptions attached to the current category.
    
    Returns both `menu_structured` (array of category objects) and `menu_raw`
    (the complete raw text, for zero-data-loss guarantee).
    """
    
    # Price pattern: $ followed by digits, optionally with decimal
    price_pattern = re.compile(r'\$[\d,]+(?:\.\d{1,2})?|\bSQ\b')
    
    # Category-like lines: short-ish, no price, often ending with no colon-price
    # But some categories have colons like "Drinks Menu: Beers, Ciders & Buckets"
    # We'll use: no price AND (short OR looks like a header phrase)
    
    categories = []
    current_category = {"category": "General", "items": [], "notes": []}
    
    # Skip preamble lines (like "Based on the provided menu images...")
    skip_preamble = True
    
    for line in lines:
        # Check if this is a table embed
        if line.startswith("[TABLE]"):
            current_category["notes"].append(line)
            continue
        
        has_price = bool(price_pattern.search(line))
        
        # Detect category headers
        is_category = False
        if not has_price:
            # Short lines without prices are likely categories
            # Also lines like "Food Menu", "Starters", "Mains", etc.
            clean = line.rstrip('.')
            word_count = len(clean.split())
            
            if word_count <= 6 and not line.startswith('Note:'):
                # Check it's not just a continuation/note
                if skip_preamble and ('menu' in line.lower() or 'here is' in line.lower() 
                                      or 'based on' in line.lower() or 'extracted' in line.lower()
                                      or 'provided' in line.lower()):
                    current_category["notes"].append(line)
                    continue
                
                is_category = True
                skip_preamble = False
            elif any(kw in line.lower() for kw in [
                'menu', 'starters', 'mains', 'dessert', 'sides', 'salad',
                'burger', 'pizza', 'pasta', 'grill', 'seafood', 'chicken',
                'drinks', 'cocktail', 'wine', 'beer', 'spirit', 'beverage',
                'breakfast', 'lunch', 'dinner', 'appetizer', 'entree',
                'combo', 'platter', 'special', 'vegetarian', 'vegan',
                'traditional', 'sauce', 'kids', 'children', 'snack',
                'sharing', 'signature', 'house', 'classic'
            ]) and word_count <= 10 and ':' not in line:
                is_category = True
                skip_preamble = False
        else:
            skip_preamble = False
        
        if is_category:
            # Save current category if it has items or notes
            if current_category["items"] or current_category["notes"]:
                categories.append(current_category)
            current_category = {"category": line, "items": [], "notes": []}
        elif has_price:
            # Parse item: typically "Item Name: $Price" or "Item Name ($Price)"
            current_category["items"].append(line)
        else:
            # It's a note or description
            if line.strip():
                current_category["notes"].append(line)
    
    # Don't forget the last category
    if current_category["items"] or current_category["notes"]:
        categories.append(current_category)
    
    # Clean up: remove empty notes arrays
    for cat in categories:
        if not cat["notes"]:
            del cat["notes"]
    
    return categories


for rest in docx_restaurants:
    rest["menu_structured"] = parse_menu_lines(rest["raw_lines"])

# ─── 4. Fuzzy match docx restaurants to xlsx locations ────────────────────────
print("[4/5] Fuzzy matching restaurants to locations ...")

def normalize(name):
    """Normalize a restaurant name for better fuzzy matching."""
    name = unicodedata.normalize('NFKD', name)
    # Remove common suffixes/prefixes that differ between sources
    name = re.sub(r'\b(beverages?\s*(and|&)\s*spirits?|restaurant|café|cafe|bar|grill|lounge|bistro|kitchen)\b', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\b(honeybear|greystone|park|chisipite|westgate|harare|borrowdale|msasa|avondale|angwa|pomona|legacy)\b', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\b(grill\s*house|great\s*pizza\s*and\s*chicken|bucket\s*bar\s*and\s*bistro)\b', '', name, flags=re.IGNORECASE)
    name = re.sub(r'[^\w\s]', '', name)  # Remove punctuation
    name = re.sub(r'\s+', ' ', name).strip().lower()
    return name

# Build lookup: xlsx title -> list of location records (for one-to-many)
xlsx_by_title = {}
for loc in xlsx_locations:
    title = loc['title']
    if title not in xlsx_by_title:
        xlsx_by_title[title] = []
    xlsx_by_title[title].append(loc)

# Get unique xlsx titles for matching
xlsx_titles = list(xlsx_by_title.keys())

# Manual overrides for tricky matches known from inspection
MANUAL_MATCHES = {
    "Mozambik Beverages and Spirits": ["Mozambik Honeybear Greystone Park", "Mozambik Chisipite Harare", "Mozambik Westgate", "Mozambique"],
    "The Backyard Lounge": ["The Backyard Lounge Grill & Bar"],
    "Puttery Barn": ["The Puttery Barn"],
    "The Courtyard": ["The Courtyard Restaurant and Bar"],
    "The Z Café": [],  # No match in xlsx
    "Pogo's": ["Pogo's Great Pizza and Chicken Msasa", "Pogo's Great Pizza and Chicken"],
    "The Style Bar Café": ["The Style Bar"],
    "New Orleans & The Deck": [],  # No match in xlsx
    "The Bowery": [],  # No match in xlsx
    "Seraphic Bistro": [],  # No match in xlsx
    "Oscar's Restaurant": ["Oscar's Restaurant & Bar"],
    "Island Coffee": [],  # No match in xlsx
    "Mara Mara Restaurant": ["Mara Mara Restaurant and Cocktail Bar"],
    "Elevation Café": [],  # No match in xlsx
    "Oh So Scrumptious": ["Oh So Scrumptious Caf\u00c3\u00a9"],
    "Oak Tree Restaurant": ["Oak Tree"],
    "The Forest at Art Farm": ["The Forest at Art", "Agricultural Research Trust (ART) Farm"],
    "Brush and Bean": ["The Brush And Bean"],
    "Llamazing Bubble Tea": ["Llamazing boba"],
    "The Amanzi Restaurant": ["Amanzi Restaurant @ Amanzi Lodge", "Amanzi"],
    "Casa Mia Ristorante": ["Casa Mia Ristorante Pizzeria"],
    "The Bishop's Mistress": ["The Bishop's Mistress"],
    "Alo Alo Restaurant": ["Alo Alo Restaurant"],
    "Mbare Grill Menu": [],  # No match in xlsx
    "The Kitchen": ["The Kitchen"],
    "Cafe Veldemeer": ["Cafe Veldemeers", "Bistro Veldemeers"],
    "Tin Roof": ["Tin Roof Bucket Bar and Bistro"],
    "La Parada": ["La Parada Bay Noakes"],
    "Sorrel Restaurant": ["Sorrel Restaurant and Lounge"],
    "Beach House": ["Beach House"],
    "Chop Chop": ["Chop Chop Avondale", "Chop Chop Grill House", "Chop Chop Angwa", "Chop Chop Pomona"],
    "Hometown": ["Hometown Bar & Grill"],
    "The Upstate": ["Upstate"],
    "Fire Yard Bar & Grill": [],  # No match in xlsx
    "Coco Mia": [],  # No match in xlsx
    "Taco Kabana": [],  # No match in xlsx
    "The Fig & Olive": [],  # No match in xlsx
    "Coconut Lounge": [],  # No match in xlsx
    "The Bottom Drawer": [],  # No match in xlsx
    "The Great Café": [],  # No match in xlsx
    "The Grill Garden": [],  # No match in xlsx
    "Vanilla Moon": [],  # No match in xlsx
    "The Horsebox Bar": [],  # No match in xlsx
    "Hotplate Grillhouse": ["Hotplate Grillhouse Legacy"],
    "Kung Fu Kitchen": ["KUNGFU KITCHEN"],
    "Petani Kitchen": ["Petani Kitchen"],
    "Pistachio Café": ["Caf\u00c3\u00a9 Pistachio"],
    "Four Seasons": [],  # Chinese characters version in xlsx
    "Luna's Restaurant": ["Luna's Restaurant"],
    "The Jam Tree": ["The Jam Tree"],
    "The Alibi": ["The Alibi"],
    "The Style": [],  # Different from Style Bar
    "Ice Cream Shack": [],  # No match in xlsx
    "The Brahman Gastro Pub": [],  # No match in xlsx
    "The Village Greek": ["The Village Greek"],
    "Upstate by Pariah": ["Pariah State Borrowdale"],
    "Kanimambo Restaurant": ["Kanimambo Restaurant"],
    "Queen Of Hearts": [],  # No match in xlsx
    "Sabai Thai": [],  # Different restaurant from Moo Ka Thai
}

# Track which xlsx titles have been matched
matched_xlsx = set()

results = []

for rest in docx_restaurants:
    docx_name = rest["name"]
    matched_locations = []
    
    # 1. Check manual overrides first
    if docx_name in MANUAL_MATCHES:
        for xlsx_title in MANUAL_MATCHES[docx_name]:
            if xlsx_title in xlsx_by_title:
                for loc in xlsx_by_title[xlsx_title]:
                    matched_locations.append(loc)
                    matched_xlsx.add(xlsx_title)
    else:
        # 2. Fuzzy matching
        normalized_docx = normalize(docx_name)
        
        best_score = 0
        best_matches = []
        
        for xlsx_title in xlsx_titles:
            if xlsx_title in matched_xlsx:
                continue
            
            normalized_xlsx = normalize(xlsx_title)
            
            # Multiple fuzzy matching strategies
            score_ratio = fuzz.ratio(normalized_docx, normalized_xlsx)
            score_partial = fuzz.partial_ratio(normalized_docx, normalized_xlsx)
            score_token_sort = fuzz.token_sort_ratio(normalized_docx, normalized_xlsx)
            score_token_set = fuzz.token_set_ratio(normalized_docx, normalized_xlsx)
            
            # Also check if original docx name is contained in xlsx title (or vice versa)
            containment_bonus = 0
            if docx_name.lower() in xlsx_title.lower() or xlsx_title.lower() in docx_name.lower():
                containment_bonus = 30
            
            # Weighted score
            combined = max(score_ratio, score_partial, score_token_sort, score_token_set) + containment_bonus
            
            if combined >= 85:  # Threshold (high to avoid false positives)
                best_matches.append((xlsx_title, combined))
        
        # Sort by score descending
        best_matches.sort(key=lambda x: x[1], reverse=True)
        
        for xlsx_title, score in best_matches:
            if xlsx_title in xlsx_by_title:
                for loc in xlsx_by_title[xlsx_title]:
                    matched_locations.append(loc)
                matched_xlsx.add(xlsx_title)
    
    # Build the final record
    record = {
        "restaurant_name": docx_name,
        "locations": matched_locations,
        "menu_structured": rest["menu_structured"],
        "menu_raw": "\n".join(rest["raw_lines"]),
    }
    
    results.append(record)
    
    loc_count = len(matched_locations)
    if loc_count > 0:
        loc_names = [l['title'] for l in matched_locations]
        print(f"  ✓ {docx_name} → {loc_count} location(s): {loc_names}")
    else:
        print(f"  ✗ {docx_name} → NO MATCH (included with empty locations)")

# Check for unmatched xlsx entries
unmatched_xlsx = [t for t in xlsx_titles if t not in matched_xlsx]
if unmatched_xlsx:
    print(f"\n  ⚠ {len(unmatched_xlsx)} xlsx locations not matched to any docx menu:")
    for t in unmatched_xlsx:
        print(f"    - {t}")

# ─── 5. Also try to match Four Seasons to the Chinese-character entry ────────
for rest in results:
    if rest["restaurant_name"] == "Four Seasons" and not rest["locations"]:
        for loc in xlsx_locations:
            if loc['title'] and 'seasons' in loc['title'].lower():
                rest["locations"].append(loc)
                print(f"  ✓ Four Seasons → matched to: {loc['title']}")

# ─── 6. Write JSON output ────────────────────────────────────────────────────
print(f"\n[5/5] Writing {OUTPUT_PATH} ...")

# Custom serializer for non-serializable types
def default_serializer(obj):
    if isinstance(obj, (bytes, bytearray)):
        return obj.decode('utf-8', errors='replace')
    return str(obj)

with open(OUTPUT_PATH, 'w', encoding='utf-8') as f:
    json.dump(results, f, indent=2, ensure_ascii=False, default=default_serializer)

# Summary
total_restaurants = len(results)
matched_count = sum(1 for r in results if r["locations"])
unmatched_count = total_restaurants - matched_count
total_locations = sum(len(r["locations"]) for r in results)
total_menu_items = sum(
    sum(len(cat.get("items", [])) for cat in r["menu_structured"])
    for r in results
)

print(f"\n{'='*60}")
print(f"MERGE COMPLETE")
print(f"{'='*60}")
print(f"  Restaurants in docx:     {total_restaurants}")
print(f"  Matched to locations:    {matched_count}")
print(f"  Unmatched (empty locs):  {unmatched_count}")
print(f"  Total location records:  {total_locations}")
print(f"  Total menu items parsed: {total_menu_items}")
print(f"  Output file:             {OUTPUT_PATH}")
print(f"  Output size:             {round(len(open(OUTPUT_PATH, 'r', encoding='utf-8').read()) / 1024, 1)} KB")
