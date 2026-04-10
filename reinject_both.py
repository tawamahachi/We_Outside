"""
Reinject munchlist.csv AND menus.csv into Supabase menu_categories + menu_items.

Steps:
  1. Fetch all restaurants from DB
  2. Parse both CSVs
  3. Fuzzy-match CSV restaurant_name -> DB restaurant id
  4. Deduplicate items by (restaurant_id, category, item_name)
  5. Delete ALL existing menu_items and menu_categories
  6. Batch-insert categories then items
"""

import csv, re, sys, time
from collections import defaultdict
import urllib.request, urllib.parse, json, ssl

SUPABASE_URL = "https://jtyqoqyrfujwmiefbhba.supabase.co"
SUPABASE_KEY = (
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
    "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwi"
    "cm9sZSI6ImFub24iLCJpYXQiOjE3NzMwOTA4NzYsImV4cCI6MjA4ODY2Njg3Nn0."
    "t7pwC2VwesLUrW7OEg3m-5CATD7Bd5aLkRzG1FXMV_0"
)

HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation",
}

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def sb_request(method, path, body=None, params=None):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(url, data=data, headers=HEADERS, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw.strip() else []
    except urllib.error.HTTPError as e:
        err_body = e.read().decode()
        print(f"  HTTP {e.code}: {err_body[:300]}")
        raise

def sb_get(path, params=None):
    return sb_request("GET", path, params=params)

def sb_post(path, body):
    return sb_request("POST", path, body=body)

def sb_delete(path, params=None):
    h = {**HEADERS, "Prefer": "return=minimal"}
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=h, method="DELETE")
    with urllib.request.urlopen(req, context=ctx) as resp:
        return resp.status

def normalize(name: str) -> str:
    s = name.lower().strip()
    s = re.sub(r"[''`‘’]", "", s)
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s

def tokenize(name: str) -> set:
    return set(normalize(name).split())

LOCATION_WORDS = {
    "samora", "joina", "city", "belgravia", "avondale", "borrowdale",
    "showgrounds", "halaal", "halal", "fife", "avenue", "eastgate",
    "westgate", "sam", "levy", "village", "mall", "centre", "center",
    "harare", "msasa", "highlands", "greendale", "mount", "pleasant",
    "chisipite", "newlands", "gunhill", "food", "court", "branch",
    "arundel", "kamfinsa", "shop", "plaza", "arcade",
}

def strip_location(name: str) -> str:
    tokens = normalize(name).split()
    while len(tokens) > 1 and tokens[-1] in LOCATION_WORDS:
        tokens.pop()
    return " ".join(tokens)

def fuzzy_match(csv_name: str, db_restaurants: list) -> dict | None:
    csv_norm = normalize(csv_name)
    csv_core = strip_location(csv_name)
    best, best_score = None, 0.0

    for r in db_restaurants:
        db_norm = normalize(r["name"])
        db_core = strip_location(r["name"])
        if csv_norm == db_norm: return r
        if csv_core == db_core: return r
        if csv_core in db_norm or db_core in csv_norm: return r
        t_csv = tokenize(csv_name) - LOCATION_WORDS
        t_db = tokenize(r["name"]) - LOCATION_WORDS
        if t_csv and t_db:
            jaccard = len(t_csv & t_db) / len(t_csv | t_db)
            if jaccard > best_score:
                best_score = jaccard
                best = r

    if best_score >= 0.5:
        return best
    return None

def extract_price(price_str: str) -> float | None:
    if not price_str:
        return None
    # Replace commas with nothing (e.g. 1,000 -> 1000) so we can parse nicely
    clean_str = price_str.replace(',', '')
    # Match the first number sequence including decimals
    # Also we match space separated numbers but avoid grouping them into huge ints
    m = re.search(r"\d+(?:\.\d+)?", clean_str)
    if m:
        try:
            p = float(m.group(0))
            if p < 100000:
                return p
        except ValueError:
            pass
    return None

def main():
    print("Fetching restaurants from DB ...")
    db_restaurants = sb_get("restaurants", {"select": "id,name,slug", "order": "name"})
    print(f"  Found {len(db_restaurants)} restaurants in DB.\n")

    CSVS = [
        r"c:\Users\tawan\Desktop\We_Outside-1\munchlist.csv",
        r"c:\Users\tawan\Desktop\We_Outside-1\menus.csv"
    ]

    all_rows = []
    
    for csv_file in CSVS:
        print(f"Parsing {csv_file} ...")
        with open(csv_file, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            count = 0
            for r in reader:
                all_rows.append(r)
                count += 1
        print(f"  {count} rows parsed.\n")

    csv_names = sorted(set((r.get("restaurant_name") or "").strip() for r in all_rows if (r.get("restaurant_name") or "").strip()))
    
    match_map = {}
    matched_count = 0
    
    MANUAL_MAP = {
        "Mozambik Beverages and Spirits": ["Mozambik Chisipite"],
        "Mbare Grill Menu": ["Mbare Grills"],
        "Coco Mia Cafe": ["Coco Mia", "Coconut restaurant"], # Left coconut in case it's valid
        "Foodnest Restaurant Menu": ["Food Nest"],
        "The Rabbit Hole": ["The Rabbit Hole PaGomo"],
        "The Fridge": ["The Fridge"],
        "Upstate by Pariah": ["Upstate by Pariah", "The Upstate"],
        "The Style Bar Café": ["The Style Bar Café"],
        "The Yard Restro-Bar Harare": ["The Yard Restro-Bar Harare"],
        "The grill yard": ["The grill yard"],
        "The Plot": ["The Plot"],
        "The Pointe": ["The Pointe"],
        "Harry's Café": ["Harry's Coffee Shop"],
        "The Fairy Café Menu": ["Fairytale cafe"],
        "Oscar's Restaurant": ["Oscar's Restaurant", "OscarÔÇÖs Restaurant", "Oscar’s Restaurant"],
        "The Duncan's": ["The Duncan's", "The DuncanÔÇÖs", "The Duncan’s"],
        "Pogo's": ["Pogos Kamfinsa", "Pogo's", "PogoÔÇÖs", "Pogo’s"],
        "Nando's": ["Nando's", "Nandos Avondale", "Nandos Showgrounds Halaal"],
        "Nandos": ["Nando's", "Nandos Avondale", "Nandos Showgrounds Halaal"],
        "Nando's Samora": ["Nando's", "Nandos Avondale", "Nandos Showgrounds Halaal"]
    }

    NORM_MANUAL_MAP = {
        normalize(k): v for k, v in MANUAL_MAP.items()
    }

    def map_csv_to_db(csv_name: str, db_restaurants: list) -> list:
        norm_csv = normalize(csv_name)
        results = []
        if norm_csv in NORM_MANUAL_MAP:
            for target_name in NORM_MANUAL_MAP[norm_csv]:
                norm_target = normalize(target_name)
                found = next((r for r in db_restaurants if normalize(r["name"]) == norm_target), None)
                if found:
                    results.append(found)
            if results:
                return results

        m = fuzzy_match(csv_name, db_restaurants)
        if m:
            return [m]
        return []

    print("Fuzzy-matching CSV restaurant names to DB ...")
    for cn in csv_names:
        matches = map_csv_to_db(cn, db_restaurants)
        match_map[cn] = matches
        if matches:
            matched_count += 1

    print(f"  Matched: {matched_count}/{len(csv_names)}")
    
    print("\n══ Clearing existing menu data ══")
    sb_delete("menu_items", {"id": "neq.00000000-0000-0000-0000-000000000000"})
    sb_delete("menu_categories", {"id": "neq.00000000-0000-0000-0000-000000000000"})
    print("  Done.\n")

    # Structure: dict[restaurant_id][category_name][item_name] = item_dict
    grouped = defaultdict(lambda: defaultdict(dict))
    
    skipped = 0
    prices_missing = 0
    
    for r in all_rows:
        csv_name = (r.get("restaurant_name") or "").strip()
        db_rows = match_map.get(csv_name)
        if not db_rows:
            skipped += 1
            continue
            
        for db_row in db_rows:
            rid = db_row["id"]
            section = (r.get("menu_section") or "").strip() or "General"
            item_name = (r.get("item_name") or "").strip()
            if not item_name:
                skipped += 1
                continue
                
            price_str = (r.get("item_price") or "").strip()
            price = extract_price(price_str)
            
            if price_str and price is None:
                prices_missing += 1
                
            description = (r.get("item_description") or "").strip() or None
            
            grouped[rid][section][item_name] = {
                "name": item_name,
                "description": description,
                "price": price,
                "original_csv_name": csv_name
            }

    total_cats = 0
    total_items = 0
    batch_size = 500

    print("══ Inserting new menu data ══")
    for rid, sections in grouped.items():
        db_name = next((r["name"] for r in db_restaurants if r["id"] == rid), rid[:8])

        cat_payloads = [{"restaurant_id": rid, "name": cat_name} for cat_name in sections.keys()]
        
        inserted_cats = []
        for i in range(0, len(cat_payloads), batch_size):
            batch = cat_payloads[i:i + batch_size]
            result = sb_post("menu_categories", batch)
            inserted_cats.extend(result)

        cat_id_map = {c["name"]: c["id"] for c in inserted_cats}
        total_cats += len(inserted_cats)

        item_payloads = []
        for cat_name, items_dict in sections.items():
            cat_id = cat_id_map.get(cat_name)
            if not cat_id: continue
            for _, item in items_dict.items():
                item_payloads.append({
                    "restaurant_id": rid,
                    "category_id": cat_id,
                    "name": item["name"],
                    "description": item["description"],
                    "price": item["price"],
                    "item_type": "main"
                })

        items_inserted = 0
        for i in range(0, len(item_payloads), batch_size):
            batch = item_payloads[i:i + batch_size]
            sb_post("menu_items", batch)
            items_inserted += len(batch)

        total_items += items_inserted
        print(f"  ✓ {db_name}: {len(inserted_cats)} categories, {items_inserted} items")

    print(f"\n{'='*60}")
    print(f"  Total categories inserted: {total_cats}")
    print(f"  Total items inserted:      {total_items}")
    print(f"  Rows skipped (no match):   {skipped}")
    print(f"  Items with missing prices: {prices_missing}")
    print(f"{'='*60}")
    print("Done!")

if __name__ == "__main__":
    main()
