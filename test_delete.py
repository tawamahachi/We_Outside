"""Check which tables have FK references to a specific restaurant."""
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
}
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE


def get(path, params=None):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params, safe=".,")
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, context=ctx) as r:
        return json.loads(r.read().decode())


def delete(path, params):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params, safe=".,")
    h = {**HEADERS, "Prefer": "return=representation"}
    req = urllib.request.Request(url, headers=h, method="DELETE")
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            body = r.read().decode()
            print(f"  DELETE {path}: {r.status} - {body[:200]}")
            return r.status
    except urllib.error.HTTPError as e:
        err = e.read().decode()
        print(f"  DELETE {path}: HTTP {e.code} - {err[:300]}")
        return e.code


# Pick "Coconut restaurant" as a test dupe (no items, no cats)
test_name = "Coconut restaurant"
restaurants = get("restaurants", {"select": "id,name", "name": f"eq.{test_name}"})
if not restaurants:
    print(f"No restaurant named '{test_name}' found")
    exit()

r = restaurants[0]
rid = r["id"]
print(f"Testing delete of: {r['name']} (id={rid})\n")

# Check all possible FK tables
tables = [
    "menu_items", "menu_categories", "locations", "restaurant_photos",
    "user_reviews", "user_saved_spots", "open_hours",
]
for t in tables:
    try:
        rows = get(t, {"select": "id", "restaurant_id": f"eq.{rid}", "limit": "5"})
        print(f"  {t}: {len(rows)} rows")
    except Exception as e:
        # table might not have restaurant_id
        try:
            rows = get(t, {"select": "id", "limit": "1"})
            print(f"  {t}: exists but no restaurant_id column")
        except:
            print(f"  {t}: table might not exist")

# Check open_hours via locations
locs = get("locations", {"select": "id", "restaurant_id": f"eq.{rid}"})
print(f"\n  Locations for this restaurant: {len(locs)}")
for loc in locs:
    hours = get("open_hours", {"select": "id", "location_id": f"eq.{loc['id']}"})
    print(f"    Location {loc['id'][:8]}: {len(hours)} open_hours rows")

# Try the delete
print(f"\nAttempting delete of restaurant {rid} …")
status = delete("restaurants", {"id": f"eq.{rid}"})
print(f"Result: {status}")
