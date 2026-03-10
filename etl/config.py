"""
ETL Configuration — environment variables, thresholds, and constants.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root (check .env.local first, then .env)
_root = Path(__file__).resolve().parent.parent
load_dotenv(_root / ".env.local", override=True)
load_dotenv(_root / ".env")

# ─── Supabase ─────────────────────────────────────────────────────────────────

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "") or os.getenv("SUPABASE_ANON_KEY", "")

if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
    import warnings
    warnings.warn(
        "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) must be set in .env for DB operations."
    )

# ─── File paths ───────────────────────────────────────────────────────────────

DATA_DIR = _root / "data"
JSON_DB_PATH = DATA_DIR / "merged_harare_restaurants.json"

# ─── Fuzzy match thresholds ───────────────────────────────────────────────────

FUZZY_MATCH_THRESHOLD = 80        # minimum score (0-100) to consider a fuzzy match
FUZZY_HIGH_CONFIDENCE = 90        # auto-accept above this score
LOCATION_DEDUP_DEGREES = 0.0001   # ~11 metres — coordinate proximity for dedup

# ─── Menu parsing ─────────────────────────────────────────────────────────────

MAX_CATEGORY_LINE_LEN = 70   # lines shorter than this without prices are treated as category headers
DEFAULT_COST_PER_PERSON = 15.0

# ─── Item type keywords ──────────────────────────────────────────────────────

DRINK_KEYWORDS = frozenset([
    "drink", "beverage", "juice", "cocktail", "wine", "beer", "coffee", "tea",
    "milkshake", "smoothie", "cold drink", "hot drink", "soft drink", "spirit",
    "gin", "vodka", "whisky", "whiskey", "rum", "tequila", "mocktail", "soda",
    "water", "lemonade", "cordial",
])

DESSERT_KEYWORDS = frozenset([
    "dessert", "sweet", "cake", "ice cream", "pastry", "pudding", "brownie",
    "waffle", "donut", "doughnut", "croissant", "muffin", "tart",
])

SIDE_KEYWORDS = frozenset([
    "side", "extra", "add", "topping", "fries", "chips", "onion rings",
])

STARTER_KEYWORDS = frozenset([
    "starter", "appetizer", "appetiser", "salad", "soup", "antipasti",
])

# ─── Day of week mapping ─────────────────────────────────────────────────────

DAY_NAME_TO_INT = {
    "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3,
    "friday": 4, "saturday": 5, "sunday": 6,
}
