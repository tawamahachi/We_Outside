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
    if params:
        url += "?" + urllib.parse.urlencode(params, safe=".,")
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(url, data=data, headers=HEADERS, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            raw = r.read().decode()
            return json.loads(raw) if raw.strip() else []
    except urllib.error.HTTPError as e:
        print(f"Error {e.code}: {e.read().decode()}")
        return None

res = sb("GET", "restaurants", params={"name": "eq.Coconut restaurant"})
if not res:
    print("Not found")
    exit()

r_id = res[0]["id"]
print(f"Updating {r_id}...")
update_res = sb("PATCH", "restaurants", body={"name": "DELETE_ME_Coconut restaurant"}, params={"id": f"eq.{r_id}"})
print(update_res)
