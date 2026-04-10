import csv, re

CSV_PATH = r"c:\Users\tawan\Desktop\We_Outside-1\menus.csv"

with open(CSV_PATH, encoding="utf-8-sig") as f:
    reader = csv.DictReader(f)
    for i, r in enumerate(reader):
        price_str = (r.get("item_price") or "").strip()
        price = None
        if price_str:
            cleaned = re.sub(r"[^\d.]", "", price_str)
            try:
                price = float(cleaned)
                if price >= 100000:
                    print(f"Row {i+2}: item={r.get('item_name')} price_str='{price_str}' -> cleaned='{cleaned}' -> {price}")
            except ValueError:
                pass
