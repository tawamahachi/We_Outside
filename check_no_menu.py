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
    "Prefer": "count=exact",
}
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE


def get_all(path, select="*"):
    """Paginate through all rows (Supabase caps at 1000 per request)."""
    all_rows = []
    page_size = 1000
    offset = 0
    while True:
        url = (
            f"{SUPABASE_URL}/rest/v1/{path}"
            f"?select={urllib.parse.quote(select)}"
            f"&offset={offset}&limit={page_size}"
        )
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, context=ctx) as r:
            data = json.loads(r.read().decode())
        all_rows.extend(data)
        if len(data) < page_size:
            break
        offset += page_size
    return all_rows


restaurants = get_all("restaurants", "id,name,slug")
restaurants.sort(key=lambda r: r["name"])
items = get_all("menu_items", "restaurant_id")

print(f"Total restaurants: {len(restaurants)}")
print(f"Total menu items:  {len(items)}\n")

ids_with_menu = set(i["restaurant_id"] for i in items)
no_menu = [r for r in restaurants if r["id"] not in ids_with_menu]
has_menu = [r for r in restaurants if r["id"] in ids_with_menu]

print(f"WITH menu items:    {len(has_menu)}")
print(f"WITHOUT menu items: {len(no_menu)}\n")

print("=" * 60)
print(f"Restaurants WITHOUT menu items ({len(no_menu)}):")
print("=" * 60)
for i, r in enumerate(no_menu, 1):
    print(f"  {i:3}. {r['name']}")
