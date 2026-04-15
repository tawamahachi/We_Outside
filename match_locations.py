import pandas as pd
import json
import urllib.request
import urllib.parse
from fuzzywuzzy import process

def get_restaurants():
    url = "https://jtyqoqyrfujwmiefbhba.supabase.co/rest/v1/restaurants"
    req = urllib.request.Request(url)
    anon_key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMwOTA4NzYsImV4cCI6MjA4ODY2Njg3Nn0.t7pwC2VwesLUrW7OEg3m-5CATD7Bd5aLkRzG1FXMV_0"
    req.add_header('apikey', anon_key)
    req.add_header('Authorization', f'Bearer {anon_key}')
    with urllib.request.urlopen(req) as response:
        return json.loads(response.read().decode())

def main():
    print("Fetching restaurants from Supabase...")
    restaurants = get_restaurants()
    db_rests = {r['name']: r['id'] for r in restaurants}
    db_names = list(db_rests.keys())
    
    print("Loading missing locations.xlsx...")
    df = pd.read_excel("missing locations.xlsx")
    df = df.dropna(subset=['title'])
    
    sql_statements = []
    
    print(f"Loaded {len(df)} locations from python.")
    for idx, row in df.iterrows():
        title = str(row['title']).strip()
        address = str(row['address']) if pd.notna(row['address']) else None
        category = str(row['category']) if pd.notna(row['category']) else None
        lat = row['latitude']
        lon = row['longitude']
        
        # known manual overrides that string matching misses due to string length metrics
        overrides = {
            "Garfunkels Grill": "Garfunkel's on",
            "NoodleBox Harare": "Noodle Box",
        }
        
        if title in overrides:
            r_name = overrides[title]
            best_match = (r_name, 100)
        else:
            best_match = process.extractOne(title, db_names)
        
        if best_match and best_match[1] >= 65:
            r_name = best_match[0]
            r_id = db_rests[r_name]
            print(f"Matched '{title}' to DB '{r_name}' (Score: {best_match[1]})")
            
            addr_sql = f"'{address.replace(chr(39), chr(39)+chr(39))}'" if address else "NULL"
            desc_sql = f"'{category.replace(chr(39), chr(39)+chr(39))}'" if category else "NULL"
            
            # Using latitude/longitude from excel, description from category
            sql = f"INSERT INTO public.locations (restaurant_id, display_address, description, lat, lng) "\
                  f"VALUES ('{r_id}', {addr_sql}, {desc_sql}, {lat}, {lon}) "\
                  f"ON CONFLICT DO NOTHING;"
            sql_statements.append(sql)
        else:
            print(f"Could not match '{title}' (best score: {best_match[1] if best_match else 0})")
            
    with open("import_missing_locations.sql", "w", encoding="utf-8") as f:
        f.write("\n".join(sql_statements))
    
    print(f"\nGenerated {len(sql_statements)} SQL INSERT statements in 'import_missing_locations.sql'")

if __name__ == "__main__":
    main()
