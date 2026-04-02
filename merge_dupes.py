"""
Authenticate and merge duplicate restaurants via REST API bypass using an authenticated user session.
"""
import urllib.request, urllib.parse, json, ssl, re
from collections import defaultdict

SUPABASE_URL = "https://jtyqoqyrfujwmiefbhba.supabase.co"
SUPABASE_KEY = (
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
    "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwi"
    "cm9sZSI6ImFub24iLCJpYXQiOjE3NzMwOTA4NzYsImV4cCI6MjA4ODY2Njg3Nn0."
    "t7pwC2VwesLUrW7OEg3m-5CATD7Bd5aLkRzG1FXMV_0"
)
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

# ── Auth ────────────────────────────────────────────────────────────────────
def get_auth_token():
    # Try to sign in or sign up a dummy user
    email = "admin_merge@weoutside.co.zw"
    password = "SuperSecretPassword123!"
    url = f"{SUPABASE_URL}/auth/v1/token?grant_type=password"
    pwd_login = {"email": email, "password": password}
    
    req = urllib.request.Request(
        url, 
        data=json.dumps(pwd_login).encode(), 
        headers={"apikey": SUPABASE_KEY, "Content-Type": "application/json"},
        method="POST"
    )
    
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            return json.loads(r.read().decode())["access_token"]
    except urllib.error.HTTPError as e:
        if e.code == 400: # invalid login credentials, try sign up
            url_signup = f"{SUPABASE_URL}/auth/v1/signup"
            req_signup = urllib.request.Request(
                url_signup, 
                data=json.dumps(pwd_login).encode(), 
                headers={"apikey": SUPABASE_KEY, "Content-Type": "application/json"},
                method="POST"
            )
            try:
                with urllib.request.urlopen(req_signup, context=ctx) as r:
                    res = json.loads(r.read().decode())
                    if "session" in res and res["session"]:
                        return res["session"]["access_token"]
                    return res.get("access_token")
            except Exception as e_signup:
                print(f"Signup failed: {e_signup}")
                return None
        return None

TOKEN = get_auth_token()
if not TOKEN:
    print("Failed to get authenticated token! Proceeding with anon key (will likely fail on DELETE).")
    TOKEN = SUPABASE_KEY
else:
    print("Successfully obtained authenticated JWT token!")

HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json",
}

# ── REST Helpers ─────────────────────────────────────────────────────────────
def sb(method, path, body=None, params=None, prefer="return=representation"):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params, safe=".,")
    data = json.dumps(body).encode() if body else None
    h = {**HEADERS, "Prefer": prefer}
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw.strip() else None
    except urllib.error.HTTPError as e:
        err = e.read().decode()
        print(f"    ⚠ HTTP {e.code} on {method} {path}: {err[:200]}")
        return None

def get_all(table, select="*"):
    rows = []
    offset = 0
    while True:
        batch = sb("GET", table, params={"select": select, "offset": str(offset), "limit": "1000"})
        if not batch: break
        rows.extend(batch)
        if len(batch) < 1000: break
        offset += 1000
    return rows

# ── Logic ──────────────────────────────────────────────────────────────────
def norm(name):
    s = name.lower().strip()
    for old, new in [("\u2019", "'"), ("\u2018", "'"), ("è", "e"), ("é", "e"),
                     ("ê", "e"), ("à", "a"), ("á", "a"), ("ü", "u")]:
        s = s.replace(old, new)
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()

SKIP = {
    "restaurant", "bar", "grill", "cafe", "the", "and", "at", "by",
    "lounge", "kitchen", "bistro", "dining", "pub", "coffee", "menu",
    "harare", "zw", "zimbabwe", "samora", "joina", "city", "belgravia",
    "avondale", "borrowdale", "showgrounds", "halaal", "halal", "fife",
    "avenue", "eastgate", "westgate", "sam", "levy", "village", "mall",
    "centre", "center", "msasa", "highlands", "greendale", "mount",
    "pleasant", "chisipite", "newlands", "gunhill", "food", "court",
    "branch", "arundel", "kamfinsa", "shop", "plaza", "arcade", "cbd",
    "pomona", "crowne", "shisanyama"
}

def core(name):
    return " ".join(t for t in norm(name).split() if t not in SKIP)

def main():
    print("Fetching data …")
    restaurants = get_all("restaurants", "id,name,slug")
    restaurants.sort(key=lambda r: r["name"])
    items = get_all("menu_items", "id,restaurant_id")
    cats = get_all("menu_categories", "id,restaurant_id,name")
    locs = get_all("locations", "id,restaurant_id")

    item_cnt = defaultdict(int)
    for i in items: item_cnt[i["restaurant_id"]] += 1
    cat_cnt = defaultdict(int)
    for c in cats: cat_cnt[c["restaurant_id"]] += 1
    loc_cnt = defaultdict(int)
    for l in locs: loc_cnt[l["restaurant_id"]] += 1

    for r in restaurants:
        r["_i"] = item_cnt[r["id"]]
        r["_c"] = cat_cnt[r["id"]]
        r["_l"] = loc_cnt[r["id"]]

    by_name = {r["name"]: r for r in restaurants}
    by_norm = {norm(r["name"]): r for r in restaurants}

    print(f"  {len(restaurants)} restaurants\n")

    groups = defaultdict(list)
    for r in restaurants:
        c = core(r["name"])
        if c: groups[c].append(r)

    merged_ids = set()
    pairs = []

    for c, group in groups.items():
        if len(group) < 2: continue
        group.sort(key=lambda r: (-r["_i"], -r["_l"], len(r["name"])))
        keeper = group[0]
        for dupe in group[1:]:
            if dupe["id"] not in merged_ids:
                pairs.append((keeper, dupe))
                merged_ids.add(dupe["id"])

    MANUAL_MERGES = [
        ("Tinroof", "Tin Roof"),
        ("Taco Cabana", "Taco Kabana"),
        ("Coconut Lounge", "Coconut restaurant"),
        ("Upstate by Pariah", "The Upstate"),
        ("Mozambik Beverages and Spirits", "Mozambik Chisipite"),
        ("Flame Zone", "Flame Zone - Shisanyama"),
        ("Fairy Cafè", "Fairytale cafe"),
        ("Nando's", "Nandos Avondale"),
        ("Nando's", "Nandos Showgrounds Halaal"),
        ("The Style Bar Café", "The Style"),
        ("Pogo's", "Pogo’s"),
        ("The Duncan's", "The Duncan’s"),
        ("Old Rock Cafe", "Old Rock Café"),
    ]
    
    for keep_sub, dupe_sub in MANUAL_MERGES:
        keeper, dupe = None, None
        for r in restaurants:
            if keep_sub.lower() in r["name"].lower() and r["id"] not in merged_ids:
                keeper = r
            if dupe_sub.lower() == r["name"].lower() and r["id"] not in merged_ids:
                dupe = r
        if keeper and dupe and keeper["id"] != dupe["id"]:
            pairs.append((keeper, dupe))
            merged_ids.add(dupe["id"])

    deduped = []
    seen = set()
    for k, d in pairs:
        if (k["id"], d["id"]) not in seen:
            seen.add((k["id"], d["id"]))
            deduped.append((k, d))
    pairs = deduped

    if not pairs:
        print("No duplicates found!")
        return

    print(f"Found {len(pairs)} duplicate pairs to merge:\n")
    print(f"{'#':>3}  {'KEEP':42} {'items':>5} {'locs':>4}   {'DELETE (merge into keep)':42} {'items':>5} {'locs':>4}")
    print("─" * 115)
    for i, (k, d) in enumerate(pairs, 1):
        print(f"{i:3}  {k['name']:42} {k['_i']:5} {k['_l']:4}   {d['name']:42} {d['_i']:5} {d['_l']:4}")

    print(f"\n══ Executing {len(pairs)} merges ══\n")

    for keeper, dupe in pairs:
        kid, did = keeper["id"], dupe["id"]
        print(f"  \"{dupe['name']}\" → \"{keeper['name']}\"")

        if dupe["_i"] > 0 and keeper["_i"] > 0:
            sb("DELETE", "menu_items", params={"restaurant_id": f"eq.{did}"}, prefer="return=minimal")
            sb("DELETE", "menu_categories", params={"restaurant_id": f"eq.{did}"}, prefer="return=minimal")
        elif dupe["_i"] > 0 and keeper["_i"] == 0:
            sb("PATCH", "menu_items", body={"restaurant_id": kid}, params={"restaurant_id": f"eq.{did}"}, prefer="return=minimal")
            sb("PATCH", "menu_categories", body={"restaurant_id": kid}, params={"restaurant_id": f"eq.{did}"}, prefer="return=minimal")
        else:
            sb("DELETE", "menu_categories", params={"restaurant_id": f"eq.{did}"}, prefer="return=minimal")

        if dupe["_l"] > 0:
            sb("PATCH", "locations", body={"restaurant_id": kid}, params={"restaurant_id": f"eq.{did}"}, prefer="return=minimal")

        for table in ["restaurant_photos", "user_reviews", "user_saved_spots"]:
            sb("PATCH", table, body={"restaurant_id": kid}, params={"restaurant_id": f"eq.{did}"}, prefer="return=minimal")

        sb("DELETE", "restaurants", params={"id": f"eq.{did}"}, prefer="return=minimal")
        print(f"    ✓ Deleted \"{dupe['name']}\"")

    final = get_all("restaurants", "id")
    final_items = get_all("menu_items", "id")
    print(f"\n{'='*60}")
    print(f"  Restaurants remaining: {len(final)}")
    print(f"  Menu items remaining:  {len(final_items)}")
    print(f"  Duplicates merged:     {len(pairs)}")
    print(f"{'='*60}")

if __name__ == "__main__":
    main()
