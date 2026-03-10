"""
Injects menu data from menu3.0.docx into merged_harare_restaurants.json.
Matches restaurant names fuzzily and updates menu_structured + menu_raw.
"""

import json, re, os

DATA_FILE = r'c:\Users\tawan\Desktop\We_Outside-1\data\merged_harare_restaurants.json'
MENU_TXT  = r'c:\Users\tawan\Desktop\We_Outside-1\menu3_extracted.txt'

# ── Read extracted text ────────────────────────────────────────────────────────
with open(MENU_TXT, encoding='utf-8') as f:
    raw_lines = [l.rstrip('\r\n') for l in f.readlines()]

# ── Table of Contents names from the docx ─────────────────────────────────────
# These are the restaurant "header" names as they appear in the document body
RESTAURANT_HEADERS = [
    "Cake Fairy",
    "Sabai Thai",
    "China Garden",
    "The Puttery Barn",
    "The Three Monkeys",
    "Pamuzinda Restaurant",
    "Café Mocha Ethiopian",
    "Classic Desserts",
    "Haley's Village Classic",
    "Old Rock Café",
    "Turkish Café",
    "The Smokehouse",
    "The Duncan's",
    "RocoMamas",
    "Moongate",
    "Moo Ka Thai Café",
    "Hungry Panda",
    "Harry's Café",
    "You Real Restaurant",
    "Delicious Fine",
    "Coco Mia Café",
    "Bean Tree Café",
    "Freshly Ground Coffee Bar",
    "Foodnest Restaurant Menu",
    "Foodnest Restaurant",
    "Flame Zone",
    "The Fairy Café Menu",
    "The Fairy Café",
    "The Coconut",
    "Firepit Grill, Bar & Dining",
    "Chai Café",
    "Cafénion Ala Carte",
    "Boss Café",
    "The Forest Café",
    "Aroma",
    "Afrotopia Café",
    "Afropolitan Restaurant",
    "Kelly's Kuttings",
    "Cosmopolitan Restaurant and Bar",
    "Vali's Bakery",
    "Cobblestone",
]

# Canonical name (for matching JSON) → docx header(s)
CANONICAL = {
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

# ── Find start line for each header in the doc ────────────────────────────────
def find_headers_in_doc(headers, lines):
    """Return dict: header_text -> start_line_index (first match after TOC)."""
    # Skip TOC (first 45 lines roughly)
    start_search = 45
    positions = {}
    for h in headers:
        for i in range(start_search, len(lines)):
            if lines[i].strip() == h:
                positions[h] = i
                break
    return positions

header_positions = find_headers_in_doc(RESTAURANT_HEADERS, raw_lines)
# Sort by position
sorted_headers = sorted(header_positions.items(), key=lambda x: x[1])

def get_section_lines(header, all_sorted_headers, raw_lines):
    """Return lines belonging to this restaurant's section."""
    pos = header_positions.get(header)
    if pos is None:
        return []
    # Find next header position
    next_pos = len(raw_lines)
    for h, p in all_sorted_headers:
        if p > pos:
            next_pos = p
            break
    return raw_lines[pos:next_pos]

# ── Parse section lines into menu_structured ─────────────────────────────────
def parse_section_to_menu(section_lines):
    """Convert raw text lines into [{category, items}] format."""
    menu = []
    current_cat = "General"
    current_items = []

    # Heuristics: category lines tend to be short, no price, Often Title Case
    price_re = re.compile(r'\$\s*[\d]')

    # Skip the first line (restaurant name) and any descriptive preamble lines
    body_started = False
    for line in section_lines[1:]:
        stripped = line.strip()
        if not stripped:
            continue

        has_price = bool(price_re.search(stripped))
        is_short  = len(stripped) < 60  # category headers tend to be short
        is_allcaps = stripped.isupper() and len(stripped) > 2

        # Detect category lines: short, no $ price, not all numbers
        is_category = (
            is_short
            and not has_price
            and not stripped[0].isdigit()
            and (is_allcaps or re.match(r'^[A-Z\u00C0-\u017E\'\s&/,()-]+$', stripped)
                or (stripped[0].isupper() and ':' not in stripped and len(stripped.split()) <= 6))
        )

        if is_category and body_started:
            # Save previous category
            if current_items:
                menu.append({"category": current_cat, "items": current_items})
            current_cat = stripped
            current_items = []
        else:
            body_started = True
            if stripped:
                current_items.append(stripped)

    # Flush last category
    if current_items:
        menu.append({"category": current_cat, "items": current_items})

    return menu

# ── Build per-canonical-name menu data ────────────────────────────────────────
menu_data = {}  # canonical_name -> {menu_structured, menu_raw}

for canonical, headers in CANONICAL.items():
    all_items = []
    all_raw_lines = []

    for h in headers:
        sec = get_section_lines(h, sorted_headers, raw_lines)
        if sec:
            parsed = parse_section_to_menu(sec)
            all_items.extend(parsed)
            all_raw_lines.extend(sec)

    if all_items:
        menu_data[canonical] = {
            "menu_structured": all_items,
            "menu_raw": "\n".join(all_raw_lines),
        }

print(f"Parsed menu data for {len(menu_data)} restaurants:")
for name in sorted(menu_data.keys()):
    cats = menu_data[name]['menu_structured']
    item_count = sum(len(c['items']) for c in cats)
    print(f"  ✓ {name}: {len(cats)} categories, {item_count} items")

# ── Load JSON and inject menus ────────────────────────────────────────────────
with open(DATA_FILE, encoding='utf-8') as f:
    restaurants = json.load(f)

def normalize(name):
    """Lowercase, collapse whitespace and punctuation for matching."""
    return re.sub(r'[^a-z0-9]', '', name.lower())

def find_restaurant(canonical, restaurants):
    """Find matching restaurant entry in the JSON list."""
    cn = normalize(canonical)
    # Exact match first
    for r in restaurants:
        if normalize(r['restaurant_name']) == cn:
            return r
    # Prefix / substring match
    for r in restaurants:
        rn = normalize(r['restaurant_name'])
        if cn in rn or rn in cn:
            return r
    return None

updated = []
not_found_in_json = []

for canonical, data in menu_data.items():
    match = find_restaurant(canonical, restaurants)
    if match:
        match['menu_structured'] = data['menu_structured']
        match['menu_raw'] = data['menu_raw']
        updated.append(match['restaurant_name'])
    else:
        not_found_in_json.append(canonical)

print(f"\nUpdated {len(updated)} restaurants in JSON:")
for n in sorted(updated):
    print(f"  ✓ {n}")

if not_found_in_json:
    print(f"\nMenu doc restaurants NOT found in JSON ({len(not_found_in_json)}):")
    for n in not_found_in_json:
        print(f"  ✗ {n}")

# ── Save updated JSON ─────────────────────────────────────────────────────────
with open(DATA_FILE, 'w', encoding='utf-8') as f:
    json.dump(restaurants, f, ensure_ascii=False, indent=2)
print(f"\nSaved updated JSON to {DATA_FILE}")

# ── Report restaurants still without menu data ────────────────────────────────
no_menu = []
for r in restaurants:
    ms = r.get('menu_structured') or []
    mr = r.get('menu_raw') or ''
    has_menu = (len(ms) > 0) or (len(mr.strip()) > 0)
    if not has_menu:
        no_menu.append(r['restaurant_name'])

print(f"\n{'='*60}")
print(f"Restaurants WITHOUT menu data: {len(no_menu)}")
print(f"{'='*60}")
for n in sorted(no_menu):
    print(f"  • {n}")
