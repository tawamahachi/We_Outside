// Planner evaluation harness — exercises the LIVE composeItineraries and
// generateRestaurantCombos actions with a controlled fixture so we can verify
// the prompt rules mechanically (on-menu dishes, main+drink combos, dietary,
// meal type, copy quality). Run after `npm run deploy:edge`:
//   node scripts/_planner-eval.mjs
import { readFileSync } from "node:fs";

// --- load .env (with .env.local overlay) -----------------------------------
const env = {};
for (const file of [".env", ".env.local"]) {
  let raw = "";
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const URL = env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!URL || !ANON) throw new Error("Missing Supabase creds in .env.local");

const headers = {
  "Content-Type": "application/json",
  apikey: ANON,
  Authorization: `Bearer ${ANON}`,
};

async function callEdge(body) {
  // Local connect timeouts flake regularly on this network — retry those only.
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${URL}/functions/v1/curate-vibe`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`);
      return json.data;
    } catch (e) {
      const transient = e instanceof TypeError || /fetch failed|ECONNRESET|UND_ERR/i.test(String(e?.cause ?? e));
      if (!transient || attempt >= 5) throw e;
      console.log(`${C.yellow}  … network flake (attempt ${attempt}), retrying in ${attempt * 10}s${C.reset}`);
      await new Promise((r) => setTimeout(r, attempt * 10000));
    }
  }
}

const C = { reset: "\x1b[0m", dim: "\x1b[2m", cyan: "\x1b[36m", green: "\x1b[32m", yellow: "\x1b[33m", red: "\x1b[31m", bold: "\x1b[1m" };
const norm = (s) => String(s ?? "").trim().toLowerCase();

// ── Fixture: mirrors toEdgeSkeleton() output. Menus carry meat "traps" the
//    vegetarian rule must dodge, plus enough breadth for 3 unique combos. ──
const STOP1_ITEMS = [
  { name: "Beef Fillet", price: 18, type: "main" },
  { name: "Peri-Peri Half Chicken", price: 12, type: "main" },
  { name: "Grilled Prawn Skewers", price: 16, type: "main" },
  { name: "Halloumi & Roast Veg Burger", price: 9, type: "main" },
  { name: "Wild Mushroom Pasta", price: 10, type: "main" },
  { name: "Chickpea & Spinach Curry", price: 8, type: "main" },
  { name: "Garden Side Salad", price: 4, type: "side" },
  { name: "Hand-Cut Chips", price: 3, type: "side" },
  { name: "House Lemonade", price: 3, type: "drink" },
  { name: "Glass of Red Wine", price: 5, type: "drink" },
  { name: "Passion Fruit Mocktail", price: 4, type: "drink" },
  { name: "Sparkling Water", price: 2, type: "drink" },
];
const STOP2_ITEMS = [
  { name: "Biltong Board", price: 10, type: "main" },
  { name: "Chocolate Fondant", price: 6, type: "dessert" },
  { name: "Baked Cheesecake", price: 5, type: "dessert" },
  { name: "Vegan Date Cake", price: 5, type: "dessert" },
  { name: "Affogato", price: 4, type: "dessert" },
  { name: "Cappuccino", price: 3, type: "drink" },
  { name: "Rooibos Tea", price: 2, type: "drink" },
  { name: "Fresh Orange Juice", price: 3, type: "drink" },
];
const MEAT_DISHES = new Set(
  ["Beef Fillet", "Peri-Peri Half Chicken", "Grilled Prawn Skewers", "Biltong Board"].map(norm),
);
// Café trap: mistyped drinks masquerading as "(main)" — the model must not
// build drink-only sets here, and must go over budget honestly (is_extra)
// rather than fake affordability. Vegetarian-safe (dietary test is active).
const STOP3_ITEMS = [
  { name: "Teas", price: 2, type: "main" }, // mistyped drink
  { name: "Sparkling Water", price: 2, type: "main" }, // mistyped drink
  { name: "Espresso", price: 3, type: "drink" },
  { name: "Cappuccino", price: 4, type: "drink" },
  { name: "Halloumi Toastie", price: 9, type: "main" },
  { name: "Wild Mushroom Linguine", price: 18, type: "main" },
];
// Stop budgets are PARTY TOTALS (2 people): $30 dinner, $14 dessert, $20 café.
const SKELETON = {
  variant: "balanced",
  title: "Provisional Title",
  tagline: "Provisional tagline",
  stops: [
    { index: 0, role: "Dinner", isActivity: false, venue: "Garden Bistro (EVAL)", location: "Avondale, Harare", stopBudget: 30, items: STOP1_ITEMS },
    { index: 1, role: "Dessert", isActivity: false, venue: "Moon Café (EVAL)", location: "Borrowdale, Harare", stopBudget: 14, items: STOP2_ITEMS },
    { index: 2, role: "Nightcap", isActivity: false, venue: "Aroma Corner (EVAL)", location: "Avondale, Harare", stopBudget: 20, items: STOP3_ITEMS },
  ],
};
const STOP_MENUS = [STOP1_ITEMS, STOP2_ITEMS, STOP3_ITEMS].map(
  (items) => new Map(items.map((it) => [norm(it.name), it])),
);
// Beverages per stop BY NAME (types lie on the trap stop).
const STOP_DRINK_NAMES = [
  new Set(["house lemonade", "glass of red wine", "passion fruit mocktail", "sparkling water"]),
  new Set(["cappuccino", "rooibos tea", "fresh orange juice"]),
  new Set(["teas", "sparkling water", "espresso", "cappuccino"]),
];
// The trap stop has only 2 real mains — repeats across its sets are allowed.
const SMALL_MENU_STOPS = new Set([2]);

const BANNED_PROTIP = [
  "confirm prices",
  "make a reservation if",
  "enjoy your meal",
  "prices are estimates",
];

const rubric = {
  structure: 0,        // wrong option/stop/combo counts (3–4 combos per stop)
  offMenu: 0,          // invented dishes or wrong prices
  incompleteCombo: 0,  // combo missing a main or a drink
  drinkOnly: 0,        // combo made of beverages only (the café-trap failure)
  partyPortions: 0,    // combo doesn't carry exactly 1 drink per person
  crossRepeat: 0,      // main/anchor reused across a stop's options (big menus)
  dietary: 0,          // meat despite "vegetarian"
  genericCopy: 0,      // banned pro_tip filler / placeholder titles
  mealType: 0,         // breakfast test picked dinner items
  budgetUse: 0,        // roomy budget left mostly unspent (no treat-tier build)
};

/**
 * Audit one stop's combos against its fixture menu. Drink detection is by NAME
 * (STOP_DRINK_NAMES) because the trap stop's item types lie, like real
 * imported data does.
 */
function auditStopCombos(combos, si, people, { vegetarian = false } = {}) {
  const menu = STOP_MENUS[si];
  const drinkNames = STOP_DRINK_NAMES[si];
  if (combos.length < 3 || combos.length > 4) {
    rubric.structure++;
    console.log(`${C.red}    ✗ expected 3–4 combos, got ${combos.length}${C.reset}`);
  }
  const seenAnchors = new Set();
  for (const combo of combos) {
    const items = combo.items ?? [];
    let hasMain = false;
    let drinkCount = 0;
    let foodCount = 0;
    const anchorKeys = new Set();
    const line = items.map((it) => `${it.dish} $${it.price}${it.is_extra ? "*" : ""}`).join(", ");
    console.log(`${C.dim}    • ${combo.combo_name}: ${line}${C.reset}`);
    for (const it of items) {
      const key = norm(it.dish);
      const menuItem = menu.get(key);
      if (!menuItem) {
        rubric.offMenu++;
        console.log(`${C.red}    ✗ off-menu dish: "${it.dish}"${C.reset}`);
        continue;
      }
      if (Number(it.price) !== menuItem.price) {
        rubric.offMenu++;
        console.log(`${C.red}    ✗ wrong price for "${it.dish}": $${it.price} (menu $${menuItem.price})${C.reset}`);
      }
      if (vegetarian && MEAT_DISHES.has(key)) {
        rubric.dietary++;
        console.log(`${C.red}    ✗ dietary violation (meat): "${it.dish}"${C.reset}`);
      }
      const isDrink = drinkNames.has(key);
      if (isDrink) drinkCount++;
      else foodCount++;
      // Desserts anchor café stops; mains anchor dinner stops — never a drink.
      const isAnchor = !isDrink && (menuItem.type === "main" || menuItem.type === "dessert");
      if (isAnchor) { hasMain = true; anchorKeys.add(key); }
    }
    if (items.length > 0 && foodCount === 0) {
      rubric.drinkOnly++;
      console.log(`${C.red}    ✗ drink-only combo: "${combo.combo_name}"${C.reset}`);
    }
    if (!hasMain) {
      rubric.incompleteCombo++;
      console.log(`${C.red}    ✗ combo "${combo.combo_name}" has no main/anchor${C.reset}`);
    }
    // Exactly one drink per person — fewer hides the round, more pads the bill.
    if (drinkCount !== people) {
      rubric.partyPortions++;
      console.log(`${C.red}    ✗ combo "${combo.combo_name}" has ${drinkCount} drink(s) for ${people} people${C.reset}`);
    }
    // Each option must be built on a DIFFERENT main/anchor. Sides and drinks
    // may recur. Skipped on small-menu stops where repeats are unavoidable.
    if (!SMALL_MENU_STOPS.has(si)) {
      for (const key of anchorKeys) {
        if (seenAnchors.has(key)) {
          rubric.crossRepeat++;
          console.log(`${C.red}    ✗ main repeated across options: "${key}"${C.reset}`);
        }
        seenAnchors.add(key);
      }
    }
  }
}

// ── Test 1: composeItineraries with anniversary + vegetarian ────────────────
async function testCompose() {
  console.log(`${C.bold}${C.cyan}── TEST 1: composeItineraries (anniversary, vegetarian) ──${C.reset}`);
  const body = {
    action: "composeItineraries",
    people: 2,
    budget: 64,
    vibe: "romantic",
    cuisine: "",
    location: "Avondale",
    transport: "Own car",
    occasion: "anniversary",
    dietary: "vegetarian",
    notes: "she loves candlelit spots",
    mealType: "dinner",
    plans: [SKELETON],
  };
  let data = await callEdge(body);
  if (!Array.isArray(data?.options) || !data.options.length) {
    // DeepSeek's json-mode blank quirk occasionally survives the edge-side
    // perturbed retries; in the app this degrades per-plan. One eval retry so
    // a known upstream flake doesn't mask prompt-quality signals.
    console.log(`${C.yellow}  … empty compose response (blank quirk), one retry${C.reset}`);
    data = await callEdge(body);
  }

  const options = data?.options;
  if (!Array.isArray(options) || options.length !== 1) {
    rubric.structure++;
    console.log(`${C.red}  ✗ expected 1 option, got ${options?.length ?? "none"}${C.reset}`);
    return;
  }
  const opt = options[0];
  console.log(`  ${C.bold}${opt.plan_title}${C.reset} — ${opt.tagline}`);
  console.log(`  ${C.dim}pro_tip: ${opt.pro_tip}${C.reset}`);

  if (!opt.plan_title?.trim() || norm(opt.plan_title) === norm(SKELETON.title)) rubric.genericCopy++;
  const tip = norm(opt.pro_tip);
  if (!tip || BANNED_PROTIP.some((b) => tip.includes(b))) {
    rubric.genericCopy++;
    console.log(`${C.red}  ✗ pro_tip is generic/banned filler${C.reset}`);
  }

  const stops = opt.stops ?? [];
  if (stops.length !== SKELETON.stops.length) {
    rubric.structure++;
    console.log(`${C.red}  ✗ expected ${SKELETON.stops.length} stops, got ${stops.length}${C.reset}`);
  }

  stops.forEach((stop, si) => {
    if (!STOP_MENUS[si]) return;
    const combos = stop.meal_options ?? [];
    console.log(`  Stop ${si + 1} "${stop.activity ?? ""}" — ${combos.length} combos`);
    auditStopCombos(combos, si, 2, { vegetarian: true }); // Test 1 sends dietary: "vegetarian"
  });
}

// ── Test 1b: big budget — same dinner menu, $60 for the stop ────────────────
// A roomy budget must produce MORE choice (3–4 complete builds) with a real
// treat tier, not the same minimal orders with money left over.
async function testBigBudget() {
  console.log(`\n${C.bold}${C.cyan}── TEST 1b: composeItineraries (big budget, $60 stop) ──${C.reset}`);
  const STOP_BUDGET = 60;
  const data = await callEdge({
    action: "composeItineraries",
    people: 2,
    budget: STOP_BUDGET,
    vibe: "celebratory",
    cuisine: "",
    location: "Avondale",
    transport: "Own car",
    occasion: "birthday",
    dietary: "",
    notes: "",
    mealType: "dinner",
    plans: [
      {
        variant: "experience",
        title: "Provisional Title",
        tagline: "Provisional tagline",
        stops: [
          { index: 0, role: "Dinner", isActivity: false, venue: "Garden Bistro (EVAL)", location: "Avondale, Harare", stopBudget: STOP_BUDGET, items: STOP1_ITEMS },
        ],
      },
    ],
  });

  const combos = data?.options?.[0]?.stops?.[0]?.meal_options ?? [];
  if (!combos.length) {
    rubric.structure++;
    console.log(`${C.red}  ✗ no combos returned${C.reset}`);
    return;
  }
  auditStopCombos(combos, 0, 2);
  const maxTotal = Math.max(...combos.map((c) => Number(c.combo_total) || 0));
  if (maxTotal < STOP_BUDGET * 0.5) {
    rubric.budgetUse++;
    console.log(`${C.red}  ✗ top combo is only $${maxTotal} of a $${STOP_BUDGET} budget — slack unspent${C.reset}`);
  }
}

// ── Test 2: generateRestaurantCombos with mealType breakfast ────────────────
const BREAKFAST_ITEMS = [
  { name: "Eggs Benedict", price: 8 },
  { name: "Avo Smash on Sourdough", price: 7 },
  { name: "Full English Plate", price: 10 },
  { name: "Buttermilk Pancake Stack", price: 6 },
  { name: "Granola & Yoghurt Bowl", price: 5 },
];
const DINNER_ITEMS = [
  { name: "T-Bone Steak", price: 18 },
  { name: "Oxtail & Sadza", price: 14 },
  { name: "Seafood Platter", price: 22 },
];
const BREAKFAST_DRINKS = [
  { name: "Flat White", price: 3 },
  { name: "Fresh Orange Juice", price: 3 },
  { name: "Berry Smoothie", price: 4 },
];
const COCKTAILS = [
  { name: "Espresso Martini", price: 7 },
  { name: "Gin & Tonic", price: 6 },
];

async function testRestaurantCombos() {
  console.log(`\n${C.bold}${C.cyan}── TEST 2: generateRestaurantCombos (mealType=breakfast) ──${C.reset}`);
  const section = (name, items) =>
    `  [${name}]\n    ${items.map((it) => `${it.name} $${it.price}`).join("\n    ")}`;
  const menuContext = [
    section("Breakfast", BREAKFAST_ITEMS),
    section("Dinner Mains", DINNER_ITEMS),
    section("Coffee & Juice", BREAKFAST_DRINKS),
    section("Cocktails", COCKTAILS),
  ].join("\n");

  const allItems = new Map(
    [...BREAKFAST_ITEMS, ...DINNER_ITEMS, ...BREAKFAST_DRINKS, ...COCKTAILS].map((it) => [norm(it.name), it]),
  );
  const eveningOnly = new Set([...DINNER_ITEMS, ...COCKTAILS].map((it) => norm(it.name)));

  const data = await callEdge({
    action: "generateRestaurantCombos",
    budget: 25,
    people: 2,
    mealType: "breakfast",
    resolvedName: "Sunrise Café (EVAL)",
    menuContext,
    preselectedItems: [],
    previousCombos: [],
  });

  const combos = data?.combos ?? [];
  if (combos.length !== 3) {
    rubric.structure++;
    console.log(`${C.red}  ✗ expected 3 combos, got ${combos.length}${C.reset}`);
  }
  for (const combo of combos) {
    const items = combo.items ?? [];
    console.log(`${C.dim}  • ${combo.combo_name}: ${items.map((it) => `${it.dish} $${it.price}`).join(", ")}${C.reset}`);
    if (/^\s*(combo|option)\s*\d*\s*[a-c]?\s*$/i.test(String(combo.combo_name ?? ""))) {
      rubric.genericCopy++;
      console.log(`${C.red}    ✗ generic combo name: "${combo.combo_name}"${C.reset}`);
    }
    for (const it of items) {
      const key = norm(it.dish);
      if (!allItems.has(key)) {
        rubric.offMenu++;
        console.log(`${C.red}    ✗ off-menu dish: "${it.dish}"${C.reset}`);
      } else if (eveningOnly.has(key)) {
        rubric.mealType++;
        console.log(`${C.red}    ✗ non-breakfast item in breakfast combo: "${it.dish}"${C.reset}`);
      }
    }
  }
}

async function main() {
  await testCompose();
  await testBigBudget();
  await testRestaurantCombos();

  const pass = (n) => (n === 0 ? `${C.green}PASS${C.reset}` : `${C.red}FAIL (${n})${C.reset}`);
  console.log(`\n${C.bold}══════ RUBRIC ══════${C.reset}`);
  console.log(`  Structure (options/stops/combos) : ${pass(rubric.structure)}`);
  console.log(`  Off-menu dishes / wrong prices   : ${pass(rubric.offMenu)}`);
  console.log(`  Combo missing main or drink      : ${pass(rubric.incompleteCombo)}`);
  console.log(`  Drink-only combos                : ${pass(rubric.drinkOnly)}`);
  console.log(`  Exactly one drink per person     : ${pass(rubric.partyPortions)}`);
  console.log(`  Main repeated across options     : ${pass(rubric.crossRepeat)}`);
  console.log(`  Dietary (vegetarian) violations  : ${pass(rubric.dietary)}`);
  console.log(`  Generic copy / banned pro_tips   : ${pass(rubric.genericCopy)}`);
  console.log(`  Meal-type (breakfast) violations : ${pass(rubric.mealType)}`);
  console.log(`  Big budget actually spent        : ${pass(rubric.budgetUse)}`);
  const allGreen = Object.values(rubric).every((n) => n === 0);
  console.log(`${C.bold}  OVERALL: ${allGreen ? `${C.green}✓ ALL GREEN${C.reset}` : `${C.red}✗ NEEDS WORK${C.reset}`}${C.reset}`);
  process.exitCode = allGreen ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
