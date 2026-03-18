import os
import sys
from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from etl.parsers.txt_parser import parse_text_menus
from etl.schema import slugify

def main():
    root = Path(__file__).resolve().parent
    load_dotenv(root / '.env.local', override=True)
    load_dotenv(root / '.env')
    
    url = os.getenv('SUPABASE_URL')
    key = os.getenv('SUPABASE_SERVICE_ROLE_KEY') or os.getenv('SUPABASE_ANON_KEY')
    if not url or not key:
        print("Missing Supabase credentials")
        return
        
    client = create_client(url, key)
    
    slugs = ['cosmopolitan-restaurant-and-bar', "valis-bakery", "kellys-kuttings"]
    
    # Clean up categories first
    for slug in slugs:
        res = client.table('restaurants').select('id').eq('slug', slug).execute()
        if res.data:
            rid = res.data[0]['id']
            print(f"Cleaning existing items for {slug} ({rid})")
            client.table('menu_categories').delete().eq('restaurant_id', rid).execute()
            
    # Now parse the text file
    restaurants = parse_text_menus(Path('menu3_extracted.txt'))
    
    # Update menu_raw and let the ETL pipeline know we're ready
    target_names = ["Cosmopolitan Restaurant and Bar", "Vali's Bakery", "Kelly's Kuttings"]
    
    for r in restaurants:
        if r.name in target_names:
            print(f"Updating menu_raw for {r.name}")
            slug = slugify(r.name)
            res = client.table('restaurants').select('id').eq('slug', slug).execute()
            if res.data:
                rid = res.data[0]['id']
                client.table('restaurants').update({'menu_raw': r.menu_raw}).eq('id', rid).execute()
            else:
                print(f"Creating new restaurant entry for {r.name}")
                client.table('restaurants').insert({
                    'name': r.name,
                    'slug': slug,
                    'menu_raw': r.menu_raw
                }).execute()

if __name__ == '__main__':
    main()
