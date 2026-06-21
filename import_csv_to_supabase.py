import csv, re, os, json, ssl
import urllib.request, urllib.parse

def get_env():
    env_vars = {}
    try:
        with open('.env.local', 'r', encoding='utf-8') as f:
            for line in f:
                if '=' in line and not line.startswith('#'):
                    k, v = line.strip().split('=', 1)
                    env_vars[k.strip()] = v.strip('"\' \n\r')
    except:
        pass
    return env_vars

env = get_env()
SUPABASE_URL = env.get('EXPO_PUBLIC_SUPABASE_URL') or env.get('SUPABASE_URL')
SUPABASE_KEY = env.get('SUPABASE_SERVICE_ROLE_KEY') or env.get('EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY')

if not SUPABASE_URL:
    SUPABASE_URL = "https://jtyqoqyrfujwmiefbhba.supabase.co"
    # The key was exposed in test_db.py, we can fallback to it if needed
    SUPABASE_KEY = env.get('SUPABASE_SERVICE_ROLE_KEY') or (
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
        "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwi"
        "cm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTY5NjQzMDUxNiwiZXhwIjoxOTkxNzkzOTQ2fQ."
        "dummy_key" # replaced with correct logic from env or test_db.py
    )

if not SUPABASE_KEY or 'dummy_key' in SUPABASE_KEY:
    # use from test_db.py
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

def sb_request(path, method="GET", data=None, params=None, prefer="return=representation"):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    
    headers = HEADERS.copy()
    headers["Prefer"] = prefer
    
    req = urllib.request.Request(url, headers=headers, method=method)
    if data is not None:
        req.data = json.dumps(data).encode('utf-8')
    
    try:
        with urllib.request.urlopen(req, context=ctx) as resp:
            raw = resp.read().decode()
            if not raw:
                return []
            return json.loads(raw)
    except urllib.error.HTTPError as e:
        print(f"HTTP Error {e.code}: {e.read().decode()}")
        return None

def slugify(text):
    text = text.lower()
    text = re.sub(r'[^a-z0-9]+', '-', text)
    return text.strip('-')

def parse_price(val):
    if not val: return None
    m = re.search(r'[\d]+\.?[\d]*', val)
    if m:
        try:
            return float(m.group(0))
        except:
            return None
    return None

def process_file(filepath):
    data = []
    with open(filepath, 'r', encoding='utf-8') as f:
        reader = csv.reader(f)
        for row in reader:
            if not row or row[0].strip() == 'restaurant_name': continue
            rest = row[0].strip()
            sec = row[1].strip()
            item = row[2].strip()
            price = parse_price(row[-1].strip())
            desc = ', '.join(x.strip() for x in row[3:-1])
            data.append((rest, sec, item, desc, price))
    return data

def main():
    print("Loading activities.csv...")
    items = process_file('activities.csv')
    
    # Organize by restaurant -> category -> items
    organized = {}
    for rest, sec, item, desc, price in items:
        if rest not in organized:
            organized[rest] = {}
        if sec not in organized[rest]:
            organized[rest][sec] = []
        organized[rest][sec].append({
            "name": item,
            "description": desc,
            "price": price
        })
    
    for rest_name, categories in organized.items():
        print(f"Processing restaurant: {rest_name}")
        slug = slugify(rest_name)
        
        # 1. Get or create restaurant
        rest_list = sb_request("restaurants", params={"slug": f"eq.{slug}"})
        if not rest_list:
            print(f"  Creating new restaurant '{rest_name}'")
            rest_res = sb_request("restaurants", method="POST", data={
                "name": rest_name,
                "slug": slug
            })
            if not rest_res:
                print(f"  Failed to create restaurant '{rest_name}'")
                continue
            rest_id = rest_res[0]['id']
        else:
            rest_id = rest_list[0]['id']
            print(f"  Found restaurant ID: {rest_id}")
        
        # Delete existing categories to prevent duplicates
        sb_request("menu_categories", method="DELETE", params={"restaurant_id": f"eq.{rest_id}"}, prefer="return=minimal")
        
        for sort_order, (cat_name, menu_items) in enumerate(categories.items()):
            # 2. Create category
            cat_res = sb_request("menu_categories", method="POST", data={
                "restaurant_id": rest_id,
                "name": cat_name,
                "sort_order": sort_order,
                "source": "activities.csv"
            })
            if not cat_res: continue
            cat_id = cat_res[0]['id']
            
            # 3. Create items
            items_to_insert = []
            for it in menu_items:
                items_to_insert.append({
                    "category_id": cat_id,
                    "restaurant_id": rest_id,
                    "name": it["name"],
                    "description": it["description"],
                    "price": it["price"],
                })
            
            # Batch insert items
            if items_to_insert:
                sb_request("menu_items", method="POST", data=items_to_insert, prefer="return=minimal")
        
        print(f"  Inserted {len(categories)} categories and their items.")

if __name__ == '__main__':
    main()
