import json, ssl
import urllib.request, urllib.parse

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

def sb_get(path, params=None):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS, method="GET")
    with urllib.request.urlopen(req, context=ctx) as resp:
        raw = resp.read().decode()
        return json.loads(raw) if raw.strip() else []

def main():
    chains = ["Pizza Inn", "Chicken Inn", "KFC", "Steers", "Ocean Basket"]
    for chain in chains:
        rs = sb_get("restaurants", {"select": "id,name", "name": f"ilike.*{chain}*"})
        print(f"\n{chain} branches in DB:")
        for r in rs:
            menus = sb_get("menu_items", {"select": "id", "restaurant_id": f"eq.{r['id']}"})
            print(f" - {r['name']} (ID: {r['id']}) - Menu items count: {len(menus)}")
    print("Nandos branches in DB:")
    for r in rs:
        print(f" - {r['name']} (ID: {r['id']})")
        # Check menus
        menus = sb_get("menu_items", {"select": "id", "restaurant_id": f"eq.{r['id']}"})
        print(f"   Menu items count: {len(menus)}")

if __name__ == "__main__":
    main()
