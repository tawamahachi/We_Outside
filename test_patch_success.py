import urllib.request, urllib.parse, json, ssl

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
HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation"
}

def sb(method, path, body=None, params=None):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params: url += "?" + urllib.parse.urlencode(params, safe=".,")
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, context=ctx) as r:
        raw = r.read().decode()
        return json.loads(raw) if raw.strip() else []

# Did "Nandos Avondale" locations get moved?
nandos_avondale = sb("GET", "restaurants", params={"name": "eq.Nandos Avondale"})
nandos = sb("GET", "restaurants", params={"name": "eq.Nando's"})

if nandos_avondale:
    print(f"Nandos Avondale ID: {nandos_avondale[0]['id']}")
    locs = sb("GET", "locations", params={"restaurant_id": f"eq.{nandos_avondale[0]['id']}"})
    print(f"Locations left on Nandos Avondale: {len(locs)}")
    
if nandos:
    print(f"Nando's ID: {nandos[0]['id']}")
    locs = sb("GET", "locations", params={"restaurant_id": f"eq.{nandos[0]['id']}"})
    print(f"Locations on Nando's: {len(locs)}")

