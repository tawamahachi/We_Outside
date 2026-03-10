"""Apply the 5 confirmed fuzzy matches to merged_harare_restaurants.json"""
import json, re, sys

DATA_FILE = r'c:\Users\tawan\Desktop\We_Outside-1\data\merged_harare_restaurants.json'
MENU_TXT  = r'c:\Users\tawan\Desktop\We_Outside-1\menu3_extracted.txt'

with open(MENU_TXT, encoding='utf-8') as f:
    raw_lines = [l.rstrip('\r\n') for l in f.readlines()]

# 5 confirmed fuzzy matches
FUZZY_MATCHES = [
    ('Coconut restaurant',          'The Coconut'),
    ('Fairytale cafe',              'The Fairy Cafe'),
    ('Firepit Bar and Grill',       'Firepit Grill, Bar & Dining'),
    ('Freshly Ground Coffee Shop.', 'Freshly Ground Coffee Bar'),
    ("Harry's Coffee Shop",         "Harry's Cafe"),
]

def norm(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())

def find_header(target, lines):
    nt = norm(target)
    for i in range(45, len(lines)):
        if norm(lines[i].strip()) == nt:
            return i
    return None

# Find ALL header positions so we can bound sections correctly
ALL_DOCX_HEADERS = [
    "Cake Fairy","Sabai Thai","China Garden","The Puttery Barn","The Three Monkeys",
    "Pamuzinda Restaurant","Cafe Mocha Ethiopian","Classic Desserts","Haley's Village Classic",
    "Old Rock Cafe","Turkish Cafe","The Smokehouse","The Duncan's","RocoMamas","Moongate",
    "Moo Ka Thai Cafe","Hungry Panda","Harry's Cafe","You Real Restaurant","Delicious Fine",
    "Coco Mia Cafe","Bean Tree Cafe","Freshly Ground Coffee Bar","Foodnest Restaurant Menu",
    "Foodnest Restaurant","Flame Zone","The Fairy Cafe Menu","The Fairy Cafe","The Coconut",
    "Firepit Grill, Bar & Dining","Chai Cafe","Cafenion Ala Carte","Boss Cafe","The Forest Cafe",
    "Aroma","Afrotopia Cafe","Afropolitan Restaurant","Kelly's Kuttings",
    "Cosmopolitan Restaurant and Bar","Vali's Bakery","Cobblestone",
]

positions = {}
for h in ALL_DOCX_HEADERS:
    p = find_header(h, raw_lines)
    if p is not None and h not in positions:
        positions[h] = p

sorted_hdrs = sorted(positions.items(), key=lambda x: x[1])

def get_section(header):
    key = None
    nh = norm(header)
    for h in positions:
        if norm(h) == nh:
            key = h
            break
    if key is None:
        return []
    pos = positions[key]
    nxt = len(raw_lines)
    for h, p in sorted_hdrs:
        if p > pos:
            nxt = p
            break
    return raw_lines[pos:nxt]

def parse_menu(section_lines):
    menu = []
    cur_cat = 'General'
    cur_items = []
    price_re = re.compile(r'[\$\xa3\u00a3]\s*[\d]')
    started = False
    for line in section_lines[1:]:
        s = line.strip()
        if not s:
            continue
        has_price = bool(price_re.search(s))
        is_cat = (
            len(s) < 70 and not has_price and not s[0].isdigit()
            and (s.isupper()
                 or re.match(r'^[A-Z\u00C0-\u017E\s\'&/,().:!@#%-]+$', s)
                 or (s[0].isupper() and len(s.split()) <= 6))
        )
        if is_cat and started:
            if cur_items:
                menu.append({'category': cur_cat, 'items': cur_items})
            cur_cat = s
            cur_items = []
        else:
            started = True
            cur_items.append(s)
    if cur_items:
        menu.append({'category': cur_cat, 'items': cur_items})
    return menu

with open(DATA_FILE, encoding='utf-8') as f:
    rests = json.load(f)

def find_rest(name):
    nn = norm(name)
    for r in rests:
        if norm(r['restaurant_name']) == nn:
            return r
    return None

print(f"Processing {len(FUZZY_MATCHES)} fuzzy matches...")
updated = []
for json_name, docx_header in FUZZY_MATCHES:
    sec = get_section(docx_header)
    if not sec:
        print(f"  SKIP: no section found for [{docx_header}]")
        continue
    menu = parse_menu(sec)
    r = find_rest(json_name)
    if not r:
        print(f"  SKIP: [{json_name}] not in JSON")
        continue
    r['menu_structured'] = menu
    r['menu_raw'] = '\n'.join(sec)
    cats = len(menu)
    items = sum(len(c['items']) for c in menu)
    print(f"  UPDATED: [{json_name}] <= [{docx_header}] ({cats} cats, {items} items)")
    updated.append(json_name)

with open(DATA_FILE, 'w', encoding='utf-8') as f:
    json.dump(rests, f, ensure_ascii=False, indent=2)

print(f"\nDone. Updated {len(updated)} restaurants.")

no_menu = [r['restaurant_name'] for r in rests
           if not (r.get('menu_structured') or r.get('menu_raw', '').strip())]
print(f"Total without menu: {len(no_menu)}")
for n in sorted(no_menu):
    print(f"  - {n}")
