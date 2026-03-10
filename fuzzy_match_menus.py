"""
Fuzzy matching: tries to match the 35 unmatched JSON restaurants
against ALL section headers found in the menu3.0 extracted text,
then applies the best matches and reports what was updated.
"""

import json, re

DATA_FILE = r'c:\Users\tawan\Desktop\We_Outside-1\data\merged_harare_restaurants.json'
MENU_TXT  = r'c:\Users\tawan\Desktop\We_Outside-1\menu3_extracted.txt'

# ── Read extracted text ────────────────────────────────────────────────────────
with open(MENU_TXT, encoding='utf-8') as f:
    raw_lines = [l.rstrip('\r\n') for l in f.readlines()]

# ── The 35 restaurants currently without menu data ────────────────────────────
NO_MENU = [
    "Afters Café.",
    "Café Urban Heart",
    "Café de Paris",
    "Coconut restaurant",
    "Eats Café",
    "Fairytale cafe",
    "Fired Stone Bar & Grill",
    "Firepit Bar and Grill",
    "Foodbox Restaurant",
    "Freshly Ground Coffee Shop.",
    "Gavas Restaurant",
    "Great Zimbabwe Cafe and Curios Shop",
    "Grey cafe",
    "Harry's Coffee Shop",
    "KONKE RESTAURANT AND BAR",
    "La Fontaine",
    "Monos Restaurant At Crowne Plaza",
    "PaRoots",
    "Pachedu Restaurant",
    "Paramount Signature CBD",
    "Parkview",
    "Perfect pub and grill",
    "RICH$GARDNER HOLDINGS",
    "Spraytech Cafe",
    "The Cafe",
    "The Don Bar and Grill",
    "The Fridge",
    "The Plot",
    "The Pointe",
    "The Rabbit Hole PaGomo",
    "The Yard Restro-Bar Harare",
    "The grill yard",
    "Tiffany's Restaurant",
    "Warren Bar",
    "Yanaya Lifestyle Joina",
]

# ── All known menu3.0 section headers (including what we already processed) ──
DOCX_HEADERS = [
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

# ── Find header start positions ───────────────────────────────────────────────
def find_all_header_positions(headers, lines, start_from=45):
    positions = {}
    for h in headers:
        for i in range(start_from, len(lines)):
            if lines[i].strip() == h:
                if h not in positions:  # first occurrence
                    positions[h] = i
    return positions

header_positions = find_all_header_positions(DOCX_HEADERS, raw_lines)
sorted_headers = sorted(header_positions.items(), key=lambda x: x[1])

def get_section_lines(header):
    pos = header_positions.get(header)
    if pos is None:
        return []
    next_pos = len(raw_lines)
    for h, p in sorted_headers:
        if p > pos:
            next_pos = p
            break
    return raw_lines[pos:next_pos]

# ── Simple tokenized similarity ───────────────────────────────────────────────
def tokens(s):
    return set(re.sub(r'[^a-z0-9]', ' ', s.lower()).split())

def jaccard(a, b):
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0
    return len(ta & tb) / len(ta | tb)

# Common words to strip for better comparison
STOP = {'restaurant', 'bar', 'grill', 'cafe', 'café', 'coffee', 'the', 'and', 'shop', 'house'}

def core_tokens(s):
    return tokens(s) - STOP

def fuzzy_score(json_name, doc_header):
    j = jaccard(json_name, doc_header)
    # Also check if the core (non-stop) words have high overlap
    cj = core_tokens(json_name)
    cd = core_tokens(doc_header)
    if cj and cd:
        core_overlap = len(cj & cd) / max(len(cj), len(cd))
    else:
        core_overlap = 0
    return max(j, core_overlap * 0.85)  # weight core overlap a bit lower

# ── Find best docx match for each no-menu restaurant ─────────────────────────
# Explicit hand-coded overrides (strong fuzzy candidates after careful review)
MANUAL_OVERRIDES = {
    "Coconut restaurant":          "The Coconut",
    "Fairytale cafe":              "The Fairy Café",
    "Firepit Bar and Grill":       "Firepit Grill, Bar & Dining",
    "Freshly Ground Coffee Shop.": "Freshly Ground Coffee Bar",
    "Harry's Coffee Shop":         "Harry's Café",
}

THRESHOLD = 0.30  # minimum auto-match score

candidates = {}  # json_name -> [(score, docx_header)]
for jname in NO_MENU:
    scores = []
    for dh in DOCX_HEADERS:
        s = fuzzy_score(jname, dh)
        scores.append((s, dh))
    scores.sort(reverse=True)
    candidates[jname] = scores[:5]  # top 5

print("=== FUZZY MATCH CANDIDATES ===\n")
matches_to_apply = {}  # json_name -> docx_header

for jname in NO_MENU:
    top = candidates[jname]
    best_score, best_header = top[0]
    
    # Check manual override first
    override = MANUAL_OVERRIDES.get(jname)
    if override:
        chosen = override
        print(f"[MANUAL] '{jname}'")
        print(f"         => '{chosen}'")
        matches_to_apply[jname] = chosen
    elif best_score >= THRESHOLD:
        chosen = best_header
        print(f"[AUTO {best_score:.2f}] '{jname}'")
        print(f"         => '{chosen}'")
        matches_to_apply[jname] = chosen
    else:
        print(f"[SKIP  {best_score:.2f}] '{jname}'  (no good match found)")
        # show top 3 anyway
        for s, h in top[:3]:
            print(f"           ? {s:.2f} '{h}'")
    print()

# ── Parse section into menu_structured ────────────────────────────────────────
def parse_section_to_menu(section_lines):
    menu = []
    current_cat = "General"
    current_items = []
    price_re = re.compile(r'\$\s*[\d]|£\s*[\d]')
    body_started = False

    for line in section_lines[1:]:
        stripped = line.strip()
        if not stripped:
            continue
        has_price = bool(price_re.search(stripped))
        is_short  = len(stripped) < 70
        is_allcaps = stripped.isupper() and len(stripped) > 2
        is_category = (
            is_short
            and not has_price
            and not stripped[0].isdigit()
            and (is_allcaps
                 or re.match(r'^[A-Z\u00C0-\u017E\'\s&/,()✓🍔🍹☕💨🍾-]+$', stripped)
                 or (stripped[0].isupper() and ':' not in stripped and len(stripped.split()) <= 6))
        )
        if is_category and body_started:
            if current_items:
                menu.append({"category": current_cat, "items": current_items})
            current_cat = stripped
            current_items = []
        else:
            body_started = True
            if stripped:
                current_items.append(stripped)

    if current_items:
        menu.append({"category": current_cat, "items": current_items})
    return menu

# ── Load JSON ─────────────────────────────────────────────────────────────────
with open(DATA_FILE, encoding='utf-8') as f:
    restaurants = json.load(f)

def normalize(name):
    return re.sub(r'[^a-z0-9]', '', name.lower())

def find_json_restaurant(name):
    n = normalize(name)
    for r in restaurants:
        if normalize(r['restaurant_name']) == n:
            return r
    return None

# ── Apply matches ─────────────────────────────────────────────────────────────
print("\n=== APPLYING MATCHES ===\n")
updated = []
skipped = []

# Collect menu data per docx header (to avoid re-parsing)
docx_menu_cache = {}

for json_name, docx_header in matches_to_apply.items():
    # Get or build menu for this docx header
    if docx_header not in docx_menu_cache:
        sec = get_section_lines(docx_header)
        if sec:
            docx_menu_cache[docx_header] = {
                "menu_structured": parse_section_to_menu(sec),
                "menu_raw": "\n".join(sec),
            }
        else:
            docx_menu_cache[docx_header] = None

    menu_data = docx_menu_cache.get(docx_header)
    if not menu_data:
        print(f"  [!] Could not get section for '{docx_header}'")
        skipped.append(json_name)
        continue

    r = find_json_restaurant(json_name)
    if not r:
        print(f"  [!] '{json_name}' not found in JSON")
        skipped.append(json_name)
        continue

    r['menu_structured'] = menu_data['menu_structured']
    r['menu_raw'] = menu_data['menu_raw']
    cats = len(menu_data['menu_structured'])
    items = sum(len(c['items']) for c in menu_data['menu_structured'])
    print(f"  [OK] '{json_name}'  <-  '{docx_header}'  ({cats} cats, {items} items)")
    updated.append(json_name)

print(f"\nUpdated {len(updated)} restaurants, skipped {len(skipped)}.")

# ── Save ──────────────────────────────────────────────────────────────────────
with open(DATA_FILE, 'w', encoding='utf-8') as f:
    json.dump(restaurants, f, ensure_ascii=False, indent=2)
print(f"Saved to {DATA_FILE}")

# ── Final summary of still-missing ───────────────────────────────────────────
still_missing = []
for r in restaurants:
    ms = r.get('menu_structured') or []
    mr = r.get('menu_raw') or ''
    if not ms and not mr.strip():
        still_missing.append(r['restaurant_name'])

print(f"\n{'='*60}")
print(f"Still without menu data after fuzzy match: {len(still_missing)}")
print(f"{'='*60}")
for n in sorted(still_missing):
    print(f"  • {n}")
