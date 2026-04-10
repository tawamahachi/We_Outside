import csv, re

def check_prices(path):
    print(f"\nChecking {path}...")
    with open(path, encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for i, r in enumerate(reader):
            price_str = (r.get("item_price") or "").strip()
            price = None
            if price_str:
                m = re.search(r"\d+(?:\.\d+)?", price_str.replace(',', ''))
                if m:
                    try:
                        p = float(m.group(0))
                        if p < 100000:
                            price = p
                    except ValueError:
                        pass
            if price_str and price is None:
                print(f"Row {i+2}: Failed to parse price '{price_str}'")

check_prices(r"c:\Users\tawan\Desktop\We_Outside-1\menus.csv")
check_prices(r"c:\Users\tawan\Desktop\We_Outside-1\munchlist.csv")
