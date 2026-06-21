#!/usr/bin/env python3
import sys, io, csv, re, json, ssl
import urllib.request, urllib.parse
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

def get_env():
    ev = {}
    try:
        with open('.env.local', encoding='utf-8') as f:
            for line in f:
                if '=' in line and not line.startswith('#'):
                    k, v = line.strip().split('=', 1)
                    ev[k.strip()] = v.strip('"\'').strip()
    except Exception:
        pass
    return ev

env = get_env()
URL = env.get('EXPO_PUBLIC_SUPABASE_URL', '')
KEY = env.get('SUPABASE_SERVICE_ROLE_KEY', '')
HEADERS = {
    'apikey': KEY,
    'Authorization': 'Bearer ' + KEY,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation',
}
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def req(path, method='GET', data=None, params=None, prefer='return=representation'):
    url = URL + '/rest/v1/' + path
    if params:
        url += '?' + urllib.parse.urlencode(params)
    headers = dict(HEADERS)
    headers['Prefer'] = prefer
    r = urllib.request.Request(url, headers=headers, method=method)
    if data is not None:
        r.data = json.dumps(data).encode()
    try:
        with urllib.request.urlopen(r, context=ctx) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw else []
    except urllib.error.HTTPError as e:
        print('  HTTP ' + str(e.code) + ': ' + e.read().decode())
        return None

def parse_price(val):
    if not val:
        return None
    m = re.search(r'[\d]+\.?[\d]*', val)
    return float(m.group(0)) if m else None

RESTAURANT_ID = '2be05680-a82d-4dc0-a1ee-029a35da7023'
TARGET = '7 Rings Donuts & Coffee'

print('Reading activities.csv for "' + TARGET + '"...')
categories = {}
with open('activities.csv', encoding='utf-8') as f:
    reader = csv.reader(f)
    for row in reader:
        if not row or row[0].strip() in ('restaurant_name', ''):
            continue
        if row[0].strip() != TARGET:
            continue
        sec = row[1].strip()
        item = row[2].strip()
        price = parse_price(row[-1].strip())
        desc = ', '.join(x.strip() for x in row[3:-1] if x.strip())
        if sec not in categories:
            categories[sec] = []
        categories[sec].append({'name': item, 'description': desc, 'price': price})

total_csv = sum(len(v) for v in categories.values())
print('  Found ' + str(len(categories)) + ' categories, ' + str(total_csv) + ' items')

print('Clearing existing categories (cascade deletes items)...')
req('menu_categories', method='DELETE',
    params={'restaurant_id': 'eq.' + RESTAURANT_ID},
    prefer='return=minimal')

print('Re-inserting categories and items...')
total_items = 0
for sort_order, (cat_name, items) in enumerate(categories.items()):
    cat_res = req('menu_categories', method='POST', data={
        'restaurant_id': RESTAURANT_ID,
        'name': cat_name,
        'sort_order': sort_order,
        'source': 'activities.csv',
    })
    if not cat_res:
        print('  Failed to create category: ' + cat_name)
        continue
    cat_id = cat_res[0]['id']
    batch = [{
        'category_id': cat_id,
        'restaurant_id': RESTAURANT_ID,
        'name': it['name'],
        'description': it['description'],
        'price': it['price'],
    } for it in items]
    req('menu_items', method='POST', data=batch, prefer='return=minimal')
    total_items += len(batch)
    print('  [' + cat_name + ']: ' + str(len(batch)) + ' items')

print('')
print('Done! ' + str(len(categories)) + ' categories, ' + str(total_items) + ' items restored.')
