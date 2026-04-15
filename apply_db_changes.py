import os
import json
import urllib.request
import urllib.parse
import pandas as pd
from fuzzywuzzy import process

def get_env():
    env_vars = {}
    with open('.env.local', 'r', encoding='utf-8') as f:
        for line in f:
            if '=' in line and not line.startswith('#'):
                k, v = line.strip().split('=', 1)
                env_vars[k.strip()] = v.strip('"\' \n\r')
    return env_vars

env = get_env()
url = env.get('EXPO_PUBLIC_SUPABASE_URL') or env.get('SUPABASE_URL')
key = env.get('SUPABASE_SERVICE_ROLE_KEY') or env.get('EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY')

if not url or not url.startswith('http'):
    print(f"Invalid URL: {url}")
    exit(1)
    print("Could not find URL or SERVICE_ROLE_KEY in .env.local")
    exit(1)

headers = {
    'apikey': key,
    'Authorization': f'Bearer {key}',
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
}

def make_request(endpoint, method='GET', data=None):
    req = urllib.request.Request(f"{url}{endpoint}", method=method, headers=headers)
    if data is not None:
        req.data = json.dumps(data).encode('utf-8')
    try:
        with urllib.request.urlopen(req) as response:
            if response.status == 204:
                return []
            return json.loads(response.read().decode() or '[]')
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code} {e.reason} for {endpoint}")
        print(e.read().decode())
        return None

def main():
    # 1. Add admin role for tawandamhch@gmail.com
    print("--- Adding Admin ---")
    users_resp = make_request('/auth/v1/admin/users?page=1&per_page=1000')
    if users_resp and 'users' in users_resp:
        target_user = next((u for u in users_resp['users'] if u.get('email') == 'tawandamhch@gmail.com'), None)
        if target_user:
            admin_data = {"user_id": target_user['id'], "role": "admin"}
            headers['Prefer'] = 'resolution=merge-duplicates,return=representation'
            admin_res = make_request('/rest/v1/app_admins?on_conflict=user_id', method='POST', data=admin_data)
            print("Admin added successfully:", json.dumps(admin_res, indent=2))
        else:
            print("User tawandamhch@gmail.com not found.")
    
    # 2. Insert missing locations
    print("\n--- Inserting Locations ---")
    restaurants = make_request('/rest/v1/restaurants?select=id,name')
    if not restaurants:
        print("Failed to fetch restaurants.")
        return
        
    db_rests = {r['name']: r['id'] for r in restaurants}
    db_names = list(db_rests.keys())

    df = pd.read_excel("missing locations.xlsx")
    df = df.dropna(subset=['title'])

    overrides = {
        "Garfunkels Grill": "Garfunkel's on",
        "NoodleBox Harare": "Noodle Box",
    }

    locations_to_insert = []
    for idx, row in df.iterrows():
        title = str(row['title']).strip()
        address = str(row['address']) if pd.notna(row['address']) else None
        category = str(row['category']) if pd.notna(row['category']) else None
        lat = row['latitude']
        lon = row['longitude']
        
        if title in overrides:
            best_match = (overrides[title], 100)
        else:
            best_match = process.extractOne(title, db_names)
            
        if best_match and best_match[1] >= 65:
            r_id = db_rests[best_match[0]]
            locations_to_insert.append({
                "restaurant_id": r_id,
                "address": address,
                "category": category,
                "latitude": float(lat) if pd.notna(lat) else None,
                "longitude": float(lon) if pd.notna(lon) else None,
                "title": title
            })
            print(f"Prepared location for: {title} -> {best_match[0]}")

    if locations_to_insert:
        headers['Prefer'] = 'return=minimal'
        res = make_request('/rest/v1/locations', method='POST', data=locations_to_insert)
        if res is not None:
             print(f"\nInserted {len(locations_to_insert)} locations into the DB!")
    else:
        print("No locations to insert.")

if __name__ == "__main__":
    main()
