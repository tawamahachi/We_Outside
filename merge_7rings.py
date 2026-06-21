#!/usr/bin/env python3
"""
merge_7rings.py
===============
Merges '7 Rings' and '7 Rings Donuts & Coffee' into one restaurant
in Supabase, keeping the richer of the two records as the primary.

Strategy:
1. Find both restaurant rows.
2. Pick the one with more data (locations, menu items) as the KEEPER.
3. Re-point all child rows (locations, menu_categories, menu_items,
   favourites, etc.) from the DUPLICATE to the KEEPER.
4. Delete the DUPLICATE restaurant row.
5. Update the KEEPER's name/slug to "7 Rings Donuts & Coffee" (the
   canonical full name) if it isn't already.
"""

import json, re, os, ssl
import urllib.request, urllib.parse

# ── Credentials (same pattern as import_csv_to_supabase.py) ─────────────────
def get_env():
    ev = {}
    for fname in ('.env.local', '.env'):
        try:
            with open(fname, encoding='utf-8') as f:
                for line in f:
                    if '=' in line and not line.startswith('#'):
                        k, v = line.strip().split('=', 1)
                        ev[k.strip()] = v.strip('"\'').strip()
        except FileNotFoundError:
            pass
    return ev

env = get_env()
URL  = env.get('EXPO_PUBLIC_SUPABASE_URL') or env.get('SUPABASE_URL', '')
KEY  = env.get('SUPABASE_SERVICE_ROLE_KEY', '')

if not URL or not KEY:
    raise SystemExit("Missing EXPO_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local")

HEADERS = {
    "apikey": KEY,
    "Authorization": f"Bearer {KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation",
}

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def req(path, method="GET", data=None, params=None, prefer="return=representation"):
    url = f"{URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    headers = {**HEADERS, "Prefer": prefer}
    r = urllib.request.Request(url, headers=headers, method=method)
    if data is not None:
        r.data = json.dumps(data).encode()
    try:
        with urllib.request.urlopen(r, context=ctx) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw else []
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        print(f"  HTTP {e.code}: {body}")
        return None

def count_rows(table, col, val):
    rows = req(table, params={col: f"eq.{val}", "select": "id"})
    return len(rows) if rows else 0

# ── 1. Find both restaurants ─────────────────────────────────────────────────
print("Looking up restaurants…")
all_r = req("restaurants", params={"select": "id,name,slug", "name": "ilike.%7 ring%"})
if not all_r:
    raise SystemExit("No matching restaurants found. Check DB manually.")

print(f"  Found {len(all_r)} match(es):")
for r in all_r:
    print(f"    id={r['id']}  name={r['name']}  slug={r['slug']}")

if len(all_r) < 2:
    raise SystemExit("Only one restaurant found — nothing to merge!")

# ── 2. Score each by richness ────────────────────────────────────────────────
def score(r):
    rid = r['id']
    locs  = count_rows("locations",        "restaurant_id", rid)
    cats  = count_rows("menu_categories",  "restaurant_id", rid)
    items = count_rows("menu_items",       "restaurant_id", rid)
    s = locs * 10 + cats * 3 + items
    print(f"  [{r['name']}]  locations={locs}  categories={cats}  items={items}  score={s}")
    return s

print("\nScoring richness…")
scores = [(r, score(r)) for r in all_r]
scores.sort(key=lambda x: x[1], reverse=True)

keeper, kscore = scores[0]
dupe,   dscore = scores[1]

print(f"\nKEEPER → {keeper['name']} (id={keeper['id']}, score={kscore})")
print(f"DUPE   → {dupe['name']}   (id={dupe['id']}, score={dscore})")

# ── 3. Re-parent child rows ──────────────────────────────────────────────────
CHILD_TABLES = [
    ("locations",       "restaurant_id"),
    ("menu_categories", "restaurant_id"),
    ("menu_items",      "restaurant_id"),
    ("favourites",      "restaurant_id"),
]

dupe_id   = dupe['id']
keeper_id = keeper['id']

print("\nRe-parenting child rows…")
for table, col in CHILD_TABLES:
    n_before = count_rows(table, col, dupe_id)
    if n_before == 0:
        print(f"  {table}: nothing to move")
        continue
    result = req(table, method="PATCH",
                 data={col: keeper_id},
                 params={col: f"eq.{dupe_id}"},
                 prefer="return=minimal")
    n_after = count_rows(table, col, dupe_id)
    if n_after == 0:
        print(f"  {table}: moved {n_before} row(s) ✓")
    else:
        print(f"  {table}: WARNING — {n_after} row(s) still point to dupe!")

# ── 4. Delete the duplicate restaurant ───────────────────────────────────────
print(f"\nDeleting duplicate restaurant '{dupe['name']}' (id={dupe_id})…")
req("restaurants", method="DELETE",
    params={"id": f"eq.{dupe_id}"},
    prefer="return=minimal")
gone = req("restaurants", params={"id": f"eq.{dupe_id}", "select": "id"})
if not gone:
    print("  Deleted ✓")
else:
    print("  WARNING — dupe still exists!")

# ── 5. Normalise keeper name & slug ─────────────────────────────────────────
TARGET_NAME = "7 Rings Donuts & Coffee"
TARGET_SLUG = "7-rings-donuts-coffee"

if keeper['name'] != TARGET_NAME or keeper['slug'] != TARGET_SLUG:
    print(f"\nUpdating keeper name → '{TARGET_NAME}', slug → '{TARGET_SLUG}'…")
    req("restaurants", method="PATCH",
        data={"name": TARGET_NAME, "slug": TARGET_SLUG},
        params={"id": f"eq.{keeper_id}"},
        prefer="return=minimal")
    print("  Updated ✓")
else:
    print(f"\nKeeper name/slug already correct.")

print("\n✅ Merge complete!")
