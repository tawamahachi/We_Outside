"""
Reinject menus.csv into Supabase menu_categories + menu_items.

Steps:
  1. Fetch all restaurants from DB
  2. Parse menus.csv
  3. Fuzzy-match CSV restaurant_name -> DB restaurant id
  4. Delete ALL existing menu_items and menu_categories
  5. Batch-insert categories then items
"""

import csv, re, sys, time
from collections import defaultdict

# ── Supabase REST config ─────────────────────────────────────────────────────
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

CSV_PATH = r"c:\Users\tawan\Desktop\We_Outside-1\menus.csv"

# ── HTTP helpers (stdlib only — no pip install needed) ────────────────────────
import urllib.request, urllib.parse, json, ssl

# Ignore SSL cert issues on some Windows Python installs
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


# ── Fuzzy matching ───────────────────────────────────────────────────────────

def normalize(name: str) -> str:
    """Lowercase, strip accents-ish, remove punctuation, collapse spaces."""
    s = name.lower().strip()
    s = re.sub(r"[''`]", "", s)           # smart quotes
    s = re.sub(r"[^a-z0-9\s]", " ", s)    # punctuation → space
    s = re.sub(r"\s+", " ", s).strip()
    return s


def tokenize(name: str) -> set:
    return set(normalize(name).split())


# Location suffixes commonly appended to CSV names
LOCATION_WORDS = {
    "samora", "joina", "city", "belgravia", "avondale", "borrowdale",
    "showgrounds", "halaal", "halal", "fife", "avenue", "eastgate",
    "westgate", "sam", "levy", "village", "mall", "centre", "center",
    "harare", "msasa", "highlands", "greendale", "mount", "pleasant",
    "chisipite", "newlands", "gunhill", "food", "court", "branch",
    "arundel", "kamfinsa", "shop", "plaza", "arcade",
}


def strip_location(name: str) -> str:
    """Remove trailing location words from a restaurant name."""
    tokens = normalize(name).split()
    # Walk backwards removing location words
    while len(tokens) > 1 and tokens[-1] in LOCATION_WORDS:
        tokens.pop()
    return " ".join(tokens)


def fuzzy_match(csv_name: str, db_restaurants: list) -> dict | None:
    """
    Try to match csv_name to a DB restaurant. Returns the DB dict or None.
    Strategy (in order):
      1. Exact normalised match
      2. Strip location words, then exact match
      3. CSV core is a substring of DB name (or vice-versa)
      4. Token overlap (Jaccard) ≥ 0.5
    """
    csv_norm = normalize(csv_name)
    csv_core = strip_location(csv_name)

    best, best_score = None, 0.0

    for r in db_restaurants:
        db_norm = normalize(r["name"])
        db_core = strip_location(r["name"])

        # 1) Exact
        if csv_norm == db_norm:
            return r

        # 2) Core exact
        if csv_core == db_core:
            return r

        # 3) Substring
        if csv_core in db_norm or db_core in csv_norm:
            return r

        # 4) Token Jaccard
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


# ═════════════════════════════════════════════════════════════════════════════
# MAIN
# ═════════════════════════════════════════════════════════════════════════════

def main():
    # ── 1. Fetch restaurants ──────────────────────────────────────────────────
    print("Fetching restaurants from DB …")
    db_restaurants = sb_get("restaurants", {"select": "id,name,slug", "order": "name"})
    print(f"  Found {len(db_restaurants)} restaurants in DB.\n")

    # ── 2. Parse CSV ──────────────────────────────────────────────────────────
    print(f"Parsing {CSV_PATH} …")
    rows = []
    with open(CSV_PATH, encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for r in reader:
            rows.append(r)
    print(f"  {len(rows)} rows parsed.\n")

    # ── 3. Match CSV names to DB ──────────────────────────────────────────────
    print("Fuzzy-matching CSV restaurant names to DB …")
    # Collect unique CSV names
    csv_names = sorted(set(r["restaurant_name"].strip() for r in rows))
    print(f"  {len(csv_names)} unique restaurant names in CSV.\n")

    match_map: dict[str, dict | None] = {}  # csv_name -> db row
    matched_count = 0
    unmatched = []

    for cn in csv_names:
        m = fuzzy_match(cn, db_restaurants)
        match_map[cn] = m
        if m:
            matched_count += 1
            print(f"  ✓ \"{cn}\"  →  \"{m['name']}\" (id={m['id'][:8]}…)")
        else:
            unmatched.append(cn)

    print(f"\n  Matched: {matched_count}/{len(csv_names)}")
    if unmatched:
        print(f"  UNMATCHED ({len(unmatched)}):")
        for u in unmatched:
            print(f"    ✗ \"{u}\"")

    # ── 4. Delete existing menu data ──────────────────────────────────────────
    print("\n══ Clearing existing menu data ══")
    print("  Deleting all menu_items …")
    sb_delete("menu_items", {"id": "neq.00000000-0000-0000-0000-000000000000"})
    print("  Deleting all menu_categories …")
    sb_delete("menu_categories", {"id": "neq.00000000-0000-0000-0000-000000000000"})
    print("  Done.\n")

    # ── 5. Build and insert categories & items ────────────────────────────────
    print("══ Inserting new menu data ══")

    # Group rows: restaurant_id -> category_name -> [items]
    grouped: dict[str, dict[str, list]] = defaultdict(lambda: defaultdict(list))
    skipped = 0

    for r in rows:
        csv_name = r["restaurant_name"].strip()
        db_row = match_map.get(csv_name)
        if not db_row:
            skipped += 1
            continue
        rid = db_row["id"]
        section = (r.get("menu_section") or "").strip() or "General"
        item_name = (r.get("item_name") or "").strip()
        if not item_name:
            skipped += 1
            continue
        price_str = (r.get("item_price") or "").strip()
        price = None
        if price_str:
            m = re.search(r"\d+(?:\.\d+)?", price_str)
            if m:
                try:
                    p = float(m.group(0))
                    if p < 100000:
                        price = p
                except ValueError:
                    pass

        grouped[rid][section].append({
            "name": item_name,
            "description": (r.get("item_description") or "").strip() or None,
            "price": price,
        })

    total_cats = 0
    total_items = 0
    batch_size = 500  # Supabase max per request

    for rid, sections in grouped.items():
        db_name = next((r["name"] for r in db_restaurants if r["id"] == rid), rid[:8])

        # Insert categories for this restaurant
        cat_payloads = [
            {"restaurant_id": rid, "name": cat_name}
            for cat_name in sections.keys()
        ]

        # Batch insert categories
        inserted_cats = []
        for i in range(0, len(cat_payloads), batch_size):
            batch = cat_payloads[i:i + batch_size]
            result = sb_post("menu_categories", batch)
            inserted_cats.extend(result)

        # Map category name -> id
        cat_id_map = {c["name"]: c["id"] for c in inserted_cats}
        total_cats += len(inserted_cats)

        # Build item payloads
        item_payloads = []
        for cat_name, items in sections.items():
            cat_id = cat_id_map.get(cat_name)
            if not cat_id:
                continue
            for item in items:
                item_payloads.append({
                    "restaurant_id": rid,
                    "category_id": cat_id,
                    "name": item["name"],
                    "description": item["description"],
                    "price": item["price"],
                    "item_type": "main",
                })

        # Batch insert items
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
    print(f"{'='*60}")
    print("Done!")


if __name__ == "__main__":
    main()
