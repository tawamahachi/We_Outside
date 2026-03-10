"""Apply the 2 remaining fuzzy matches using exact line positions."""
import json, re

DATA_FILE = r'c:\Users\tawan\Desktop\We_Outside-1\data\merged_harare_restaurants.json'
MENU_TXT  = r'c:\Users\tawan\Desktop\We_Outside-1\menu3_extracted.txt'

with open(MENU_TXT, encoding='utf-8') as f:
    raw_lines = [l.rstrip('\r\n') for l in f.readlines()]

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
                 or re.match(r'^[A-Z\u00C0-\u017E\s\'&/,().:!%-\u2665\u2764]+$', s)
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

# Known exact line positions from scanning:
# Harry's Café starts at line 1258 (0-indexed)
# The Fairy Café Menu starts at line 1861 (0-indexed)
# Next section after Harry's Café: You Real Restaurant (find it)
# Next section after The Fairy Café Menu: The Coconut

def find_line(text, start=45):
    for i in range(start, len(raw_lines)):
        if raw_lines[i].strip() == text:
            return i
    return None

harrys_start = 1258   # confirmed
harrys_end   = find_line("You Real Restaurant", harrys_start + 1) or 1337

fairy_start  = 1861   # confirmed
fairy_end    = find_line("The Coconut", fairy_start + 1) or 1944

harrys_section = raw_lines[harrys_start:harrys_end]
fairy_section  = raw_lines[fairy_start:fairy_end]

print(f"Harry's section: lines {harrys_start}-{harrys_end}, {len(harrys_section)} lines")
print(f"Fairy section:   lines {fairy_start}-{fairy_end}, {len(fairy_section)} lines")

with open(DATA_FILE, encoding='utf-8') as f:
    rests = json.load(f)

def find_rest(name):
    nn = re.sub(r'[^a-z0-9]', '', name.lower())
    for r in rests:
        if re.sub(r'[^a-z0-9]', '', r['restaurant_name'].lower()) == nn:
            return r
    return None

updates = [
    ("Harry's Coffee Shop",  harrys_section, "Harry's Café"),
    ("Fairytale cafe",       fairy_section,  "The Fairy Café"),
]

for json_name, section, doc_name in updates:
    menu = parse_menu(section)
    r = find_rest(json_name)
    if not r:
        print(f"  SKIP: [{json_name}] not in JSON")
        continue
    r['menu_structured'] = menu
    r['menu_raw'] = '\n'.join(section)
    cats = len(menu)
    items = sum(len(c['items']) for c in menu)
    print(f"  UPDATED: [{json_name}] <= [{doc_name}] ({cats} cats, {items} items)")

with open(DATA_FILE, 'w', encoding='utf-8') as f:
    json.dump(rests, f, ensure_ascii=False, indent=2)

no_menu = [r['restaurant_name'] for r in rests
           if not (r.get('menu_structured') or r.get('menu_raw', '').strip())]
print(f"\nSaved. Still without menu: {len(no_menu)}")
for n in sorted(no_menu):
    print(f"  - {n}")
