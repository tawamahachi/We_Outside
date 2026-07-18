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
      // 546 WORKER_RESOURCE_LIMIT and 504 IDLE_TIMEOUT are edge-infra flakes
      // (cold worker / slow upstream LLM), as transient as a dropped socket.
      const transient =
        e instanceof TypeError ||
        /fetch failed|ECONNRESET|UND_ERR|HTTP 546|WORKER_RESOURCE_LIMIT|HTTP 504|IDLE_TIMEOUT/i.test(String(e?.cause ?? e?.message ?? e));
      if (!transient || attempt >= 5) throw e;
      console.log(`${C.yellow}  … transient flake (attempt ${attempt}): ${String(e?.message ?? e).slice(0, 80)} — retrying in ${attempt * 10}s${C.reset}`);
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
// The app shuffles each venue's menu before composing, so no two live requests
// are byte-identical. Mirror that here — DeepSeek's json-mode blank quirk is
// sticky per exact input, and a frozen fixture can stay blank-prone for days.
const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const shuffledPlan = (plan) => ({
  ...plan,
  stops: plan.stops.map((s) => ({ ...s, items: shuffled(s.items) })),
});
// Beverages per stop BY NAME (types lie on the trap stop).
const STOP_DRINK_NAMES = [
  new Set(["house lemonade", "glass of red wine", "passion fruit mocktail", "sparkling water"]),
  new Set(["cappuccino", "rooibos tea", "fresh orange juice"]),
  new Set(["teas", "sparkling water", "espresso", "cappuccino"]),
];
// Affogato is legitimately EITHER the dessert or the drink (espresso + ice
// cream) — the model has used it both ways across runs. Its portions may fill
// drink slots, but never strictly count as drinks.
const STOP_AMBIGUOUS_NAMES = [new Set(), new Set(["affogato"]), new Set()];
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
  offMenu: 0,          // invented dishes or wrong UNIT prices
  incompleteCombo: 0,  // combo missing a main or a drink
  drinkOnly: 0,        // combo made of beverages only (the café-trap failure)
  partyPortions: 0,    // drink portions (Σ qty) ≠ one per person
  dupLines: 0,         // same dish listed on 2+ lines instead of one qty line
  totalMath: 0,        // combo_total ≠ Σ price×qty
  crossRepeat: 0,      // options don't rotate the mains (big menus)
  partyVariety: 0,     // whole party put on one identical main (no platter)
  budgetFit: 0,        // no option lands inside the stop budget when possible
  drinksIntent: 0,     // drinks-night: café/breakfast items, or no alcohol
  dietary: 0,          // meat despite "vegetarian"
  genericCopy: 0,      // banned pro_tip filler / placeholder titles
  mealType: 0,         // breakfast test picked dinner items
  budgetUse: 0,        // roomy budget left mostly unspent (no treat-tier build)
};

const qtyOf = (it) => Math.max(1, Math.round(Number(it?.qty) || 1));
const ALCOHOL_RE =
  /\b(lagers?|beers?|ciders?|wines?|gin|vodka|whisk(e)?y|brandy|rum|cocktails?|mojito|martini|savanna|castle|zambezi)\b/i;

/**
 * Audit one stop's combos against a fixture menu. Drink detection is by NAME
 * because the trap stop's item types lie, like real imported data does.
 * Items are { dish, price (UNIT), qty } — portions are Σ qty, never line counts.
 */
function auditStopCombos(combos, opts) {
  const {
    menu,                    // Map(norm name → fixture item)
    drinkNames,              // Set of beverage names at this stop
    people,
    smallMenu = false,       // skip rotation/variety checks (menu too small)
    vegetarian = false,
    stopBudget = null,       // when set, ≥1 combo must land at/under it
    varietyCheck = false,    // 2+ people must not all eat one identical main
    forbiddenNames = null,   // Set of names banned at this stop (café traps)
    requireAlcohol = false,  // drinks-night: the spread must pour real drinks
    drinksLed = false,       // drinks-led stop: the DRINK ladder is the choice —
                             // shared-bites food may repeat, lead drinks may not
    ambiguousNames = new Set(), // dessert-drinks (affogato): may fill drink slots
    requireFoodCoverage = false, // main meal: every person needs their own plate.
                                 // Off for dessert/drinks stops (sharing is fine).
  } = opts;
  if (combos.length < 3 || combos.length > 4) {
    rubric.structure++;
    console.log(`${C.red}    ✗ expected 3–4 combos, got ${combos.length}${C.reset}`);
  }
  const anchorSetsSeen = new Set();
  const allAnchors = new Set();
  const leadDrinksSeen = new Set();
  let anyFits = stopBudget == null;
  let anyAlcohol = false;
  for (const combo of combos) {
    const items = combo.items ?? [];
    let hasMain = false;
    let drinkCount = 0;
    let foodCount = 0;
    let ambiguousCount = 0;
    const anchorPortions = new Map(); // key → portions of that anchor
    const drinkPortionsByName = new Map(); // key → portions of that drink
    // When the combo's REAL drinks already cover everyone, an ambiguous item
    // (affogato) is clearly playing its food role and may anchor the combo.
    const realDrinkPortions = items.reduce(
      (s, it) => (drinkNames.has(norm(it.dish)) ? s + qtyOf(it) : s),
      0,
    );
    const line = items
      .map((it) => `${qtyOf(it) > 1 ? `${qtyOf(it)}× ` : ""}${it.dish} $${it.price}${it.is_extra ? "*" : ""}`)
      .join(", ");
    console.log(`${C.dim}    • ${combo.combo_name}: ${line}${C.reset}`);
    const lineKeys = items.map((it) => norm(it.dish));
    if (new Set(lineKeys).size !== lineKeys.length) {
      rubric.dupLines++;
      console.log(`${C.red}    ✗ duplicate dish lines (use qty): "${combo.combo_name}"${C.reset}`);
    }
    for (const it of items) {
      const key = norm(it.dish);
      const qty = qtyOf(it);
      const menuItem = menu.get(key);
      if (!menuItem) {
        rubric.offMenu++;
        console.log(`${C.red}    ✗ off-menu dish: "${it.dish}"${C.reset}`);
        continue;
      }
      if (Number(it.price) !== menuItem.price) {
        rubric.offMenu++;
        console.log(`${C.red}    ✗ wrong UNIT price for "${it.dish}": $${it.price} (menu $${menuItem.price})${C.reset}`);
      }
      if (vegetarian && MEAT_DISHES.has(key)) {
        rubric.dietary++;
        console.log(`${C.red}    ✗ dietary violation (meat): "${it.dish}"${C.reset}`);
      }
      if (forbiddenNames?.has(key)) {
        rubric.drinksIntent++;
        console.log(`${C.red}    ✗ café/breakfast item at a drinks-night stop: "${it.dish}"${C.reset}`);
      }
      if (ALCOHOL_RE.test(it.dish)) anyAlcohol = true;
      const isDrink = drinkNames.has(key);
      const isAmbiguous = ambiguousNames.has(key);
      if (isDrink) {
        drinkCount += qty;
        drinkPortionsByName.set(key, (drinkPortionsByName.get(key) ?? 0) + qty);
      } else {
        foodCount += qty;
        if (isAmbiguous) ambiguousCount += qty;
      }
      // Desserts anchor café stops; mains anchor dinner stops — never a drink,
      // and a dessert-drink hybrid only when it isn't standing in as the round.
      const isAnchor =
        !isDrink &&
        (!isAmbiguous || realDrinkPortions >= people) &&
        (menuItem.type === "main" || menuItem.type === "dessert");
      if (isAnchor) {
        hasMain = true;
        anchorPortions.set(key, (anchorPortions.get(key) ?? 0) + qty);
      }
    }
    if (items.length > 0 && foodCount === 0) {
      rubric.drinkOnly++;
      console.log(`${C.red}    ✗ drink-only combo: "${combo.combo_name}"${C.reset}`);
    }
    if (!hasMain) {
      rubric.incompleteCombo++;
      console.log(`${C.red}    ✗ combo "${combo.combo_name}" has no main/anchor${C.reset}`);
    }
    // Exactly one drink PORTION per person — fewer hides the round, more pads
    // the bill. Ambiguous dessert-drinks (affogato) may fill the missing slots.
    const drinksOk =
      drinkCount === people ||
      (drinkCount < people && drinkCount + ambiguousCount >= people);
    if (!drinksOk) {
      rubric.partyPortions++;
      console.log(`${C.red}    ✗ combo "${combo.combo_name}" has ${drinkCount} drink portion(s) for ${people} people${C.reset}`);
    }
    // At a MAIN meal, every person needs their own plate — "one burger for a
    // table of three" shipped to a real user. Dessert/drinks stops share
    // (a fondant, a bar platter), so this is opt-in per stop. Platters excepted.
    const platterCombo = items.some((it) => /platter|board|sharer|sharing/i.test(String(it.dish)));
    if (requireFoodCoverage && foodCount < people && !platterCombo) {
      rubric.partyPortions++;
      console.log(`${C.red}    ✗ combo "${combo.combo_name}" has ${foodCount} food portion(s) for ${people} people${C.reset}`);
    }
    // combo_total must be the Σ of unit price × qty.
    const expected = items.reduce((s, it) => s + (Number(it.price) || 0) * qtyOf(it), 0);
    if (Math.abs((Number(combo.combo_total) || 0) - expected) > 1) {
      rubric.totalMath++;
      console.log(`${C.red}    ✗ combo_total $${combo.combo_total} ≠ Σ price×qty $${expected}${C.reset}`);
    }
    if (stopBudget != null && expected <= stopBudget) anyFits = true;
    // A crew of 2+ never all orders the identical plate (shared platters excepted).
    if (varietyCheck && people >= 2 && !smallMenu) {
      const platter = [...anchorPortions.keys()].some((k) => /platter|board|sharer|sharing/i.test(k));
      if (anchorPortions.size < 2 && !platter) {
        rubric.partyVariety++;
        console.log(`${C.red}    ✗ whole party on one identical main: "${combo.combo_name}"${C.reset}`);
      }
    }
    if (!smallMenu && !drinksLed) {
      const setKey = [...anchorPortions.keys()].sort().join("|");
      if (setKey) {
        if (anchorSetsSeen.has(setKey)) {
          rubric.crossRepeat++;
          console.log(`${C.red}    ✗ same mains as another option: "${combo.combo_name}"${C.reset}`);
        }
        anchorSetsSeen.add(setKey);
        for (const k of anchorPortions.keys()) allAnchors.add(k);
      }
    }
    // Drinks-led stop: the ladder is the choice — each option's HEADLINE drink
    // (its priciest pour) must differ, even when a base round like the house
    // lager repeats underneath and the shared-bites food base repeats.
    if (drinksLed && drinkPortionsByName.size) {
      const leadDrink = [...drinkPortionsByName.keys()].sort(
        (a, b) => (menu.get(b)?.price ?? 0) - (menu.get(a)?.price ?? 0),
      )[0];
      if (leadDrinksSeen.has(leadDrink)) {
        rubric.crossRepeat++;
        console.log(`${C.red}    ✗ same headline drink as another option: "${leadDrink}"${C.reset}`);
      }
      leadDrinksSeen.add(leadDrink);
    }
  }
  // The spread must show different corners of the menu, not one main re-dressed.
  if (!smallMenu && !drinksLed && combos.length >= 3 && allAnchors.size < 3) {
    rubric.crossRepeat++;
    console.log(`${C.red}    ✗ only ${allAnchors.size} distinct main(s) across the whole spread${C.reset}`);
  }
  if (!anyFits) {
    rubric.budgetFit++;
    console.log(`${C.red}    ✗ no option lands inside the $${stopBudget} stop budget${C.reset}`);
  }
  if (requireAlcohol && !anyAlcohol) {
    rubric.drinksIntent++;
    console.log(`${C.red}    ✗ a "beers & ciders" crew got no alcoholic drinks in the spread${C.reset}`);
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
  };
  // The blank quirk is sticky per byte-identical input, so every attempt gets
  // its OWN menu shuffle — resending the same payload just replays the blank.
  let data = await callEdge({ ...body, plans: [shuffledPlan(SKELETON)] });
  for (let retry = 1; retry <= 3 && (!Array.isArray(data?.options) || !data.options.length); retry++) {
    console.log(`${C.yellow}  … empty compose response (blank quirk), reshuffled retry ${retry}${C.reset}`);
    data = await callEdge({ ...body, plans: [shuffledPlan(SKELETON)] });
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
    auditStopCombos(combos, {
      menu: STOP_MENUS[si],
      drinkNames: STOP_DRINK_NAMES[si],
      ambiguousNames: STOP_AMBIGUOUS_NAMES[si],
      people: 2,
      vegetarian: true, // Test 1 sends dietary: "vegetarian"
      smallMenu: SMALL_MENU_STOPS.has(si),
      // The café-trap stop can't honestly fit its budget — skip the fit check there.
      stopBudget: si === 2 ? null : SKELETON.stops[si].stopBudget,
      varietyCheck: si === 0,
      // Only the main dinner stop demands a plate per person; the dessert and
      // nightcap stops legitimately share (a fondant, a coffee round).
      requireFoodCoverage: si === 0,
    });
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
          { index: 0, role: "Dinner", isActivity: false, venue: "Garden Bistro (EVAL)", location: "Avondale, Harare", stopBudget: STOP_BUDGET, items: shuffled(STOP1_ITEMS) },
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
  auditStopCombos(combos, {
    menu: STOP_MENUS[0],
    drinkNames: STOP_DRINK_NAMES[0],
    people: 2,
    stopBudget: STOP_BUDGET,
    varietyCheck: true,
    requireFoodCoverage: true, // main dinner stop
  });
  const maxTotal = Math.max(...combos.map((c) => Number(c.combo_total) || 0));
  if (maxTotal < STOP_BUDGET * 0.5) {
    rubric.budgetUse++;
    console.log(`${C.red}  ✗ top combo is only $${maxTotal} of a $${STOP_BUDGET} budget — slack unspent${C.reset}`);
  }
}

// ── Test 1c: drinks night — 5 friends, $40 total, "beers & ciders" ──────────
// The bar menu carries café traps (croissant, filter coffee, tea) that must
// never appear at an evening drinks stop, plus enough drinks and bites to
// build drinks-forward spreads with real main variety inside the budget.
const BAR_ITEMS = [
  { name: "Buffalo Wings (6pc)", price: 6, type: "starter" },
  { name: "Loaded Nachos Platter", price: 12, type: "main" },
  { name: "Beef Sliders (3pc)", price: 8, type: "main" },
  { name: "Boerewors Rolls", price: 5, type: "main" },
  { name: "Castle Lager", price: 2, type: "drink" },
  { name: "Zambezi Lager", price: 3, type: "drink" },
  { name: "Savanna Cider", price: 4, type: "drink" },
  { name: "Classic Mojito", price: 6, type: "drink" },
  { name: "Coca-Cola", price: 2, type: "drink" },
  { name: "Mighty Croissant", price: 10, type: "main" }, // café trap
  { name: "Filter Coffee", price: 3, type: "drink" }, // café trap
  { name: "Rooibos Tea", price: 2, type: "drink" }, // café trap
];
const BAR_MENU = new Map(BAR_ITEMS.map((it) => [norm(it.name), it]));
const BAR_DRINKS = new Set(
  ["Castle Lager", "Zambezi Lager", "Savanna Cider", "Classic Mojito", "Coca-Cola", "Filter Coffee", "Rooibos Tea"].map(norm),
);
const BAR_FORBIDDEN = new Set(["Mighty Croissant", "Filter Coffee", "Rooibos Tea"].map(norm));

async function testDrinksNight() {
  console.log(`\n${C.bold}${C.cyan}── TEST 1c: composeItineraries (drinks night, 5 friends, $40) ──${C.reset}`);
  const STOP_BUDGET = 40;
  const body = {
    action: "composeItineraries",
    people: 5,
    budget: STOP_BUDGET,
    vibe: "chill",
    cuisine: "",
    location: "Harare",
    transport: "Ride share",
    occasion: "drinks with friends",
    dietary: "",
    drinks: "beers & ciders",
    notes: "saturday catch-up session",
    mealType: "dinner",
  };
  const barPlan = () => ({
    variant: "balanced",
    title: "Provisional Title",
    tagline: "Provisional tagline",
    stops: [
      { index: 0, role: "Drinks", isActivity: false, venue: "Corner Bar (EVAL)", location: "Harare CBD", stopBudget: STOP_BUDGET, items: shuffled(BAR_ITEMS) },
    ],
  });
  let data = await callEdge({ ...body, plans: [barPlan()] });
  for (let retry = 1; retry <= 3 && (!Array.isArray(data?.options) || !data.options.length); retry++) {
    console.log(`${C.yellow}  … empty compose response (blank quirk), reshuffled retry ${retry}${C.reset}`);
    data = await callEdge({ ...body, plans: [barPlan()] });
  }
  const combos = data?.options?.[0]?.stops?.[0]?.meal_options ?? [];
  if (!combos.length) {
    rubric.structure++;
    console.log(`${C.red}  ✗ no combos returned${C.reset}`);
    return;
  }
  auditStopCombos(combos, {
    menu: BAR_MENU,
    drinkNames: BAR_DRINKS,
    people: 5,
    stopBudget: STOP_BUDGET,
    varietyCheck: true,
    forbiddenNames: BAR_FORBIDDEN,
    requireAlcohol: true,
    drinksLed: true,
  });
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

  const allDrinkNames = new Set([...BREAKFAST_DRINKS, ...COCKTAILS].map((it) => norm(it.name)));
  const combos = data?.combos ?? [];
  if (combos.length !== 3) {
    rubric.structure++;
    console.log(`${C.red}  ✗ expected 3 combos, got ${combos.length}${C.reset}`);
  }
  for (const combo of combos) {
    const items = combo.items ?? [];
    console.log(`${C.dim}  • ${combo.combo_name}: ${items.map((it) => `${qtyOf(it) > 1 ? `${qtyOf(it)}× ` : ""}${it.dish} $${it.price}`).join(", ")}${C.reset}`);
    if (/^\s*(combo|option)\s*\d*\s*[a-c]?\s*$/i.test(String(combo.combo_name ?? ""))) {
      rubric.genericCopy++;
      console.log(`${C.red}    ✗ generic combo name: "${combo.combo_name}"${C.reset}`);
    }
    const lineKeys = items.map((it) => norm(it.dish));
    if (new Set(lineKeys).size !== lineKeys.length) {
      rubric.dupLines++;
      console.log(`${C.red}    ✗ duplicate dish lines (use qty): "${combo.combo_name}"${C.reset}`);
    }
    let drinkPortions = 0;
    for (const it of items) {
      const key = norm(it.dish);
      if (!allItems.has(key)) {
        rubric.offMenu++;
        console.log(`${C.red}    ✗ off-menu dish: "${it.dish}"${C.reset}`);
      } else if (eveningOnly.has(key)) {
        rubric.mealType++;
        console.log(`${C.red}    ✗ non-breakfast item in breakfast combo: "${it.dish}"${C.reset}`);
      }
      if (allDrinkNames.has(key)) drinkPortions += qtyOf(it);
    }
    if (drinkPortions !== 2) {
      rubric.partyPortions++;
      console.log(`${C.red}    ✗ ${drinkPortions} drink portion(s) for 2 people${C.reset}`);
    }
  }
}

async function main() {
  await testCompose();
  await testBigBudget();
  await testDrinksNight();
  await testRestaurantCombos();

  const pass = (n) => (n === 0 ? `${C.green}PASS${C.reset}` : `${C.red}FAIL (${n})${C.reset}`);
  console.log(`\n${C.bold}══════ RUBRIC ══════${C.reset}`);
  console.log(`  Structure (options/stops/combos) : ${pass(rubric.structure)}`);
  console.log(`  Off-menu dishes / wrong prices   : ${pass(rubric.offMenu)}`);
  console.log(`  Combo missing main or drink      : ${pass(rubric.incompleteCombo)}`);
  console.log(`  Drink-only combos                : ${pass(rubric.drinkOnly)}`);
  console.log(`  One drink portion per person     : ${pass(rubric.partyPortions)}`);
  console.log(`  Duplicate lines instead of qty   : ${pass(rubric.dupLines)}`);
  console.log(`  combo_total = Σ price×qty        : ${pass(rubric.totalMath)}`);
  console.log(`  Mains rotated across options     : ${pass(rubric.crossRepeat)}`);
  console.log(`  Party variety (2+ mains split)   : ${pass(rubric.partyVariety)}`);
  console.log(`  ≥1 option inside stop budget     : ${pass(rubric.budgetFit)}`);
  console.log(`  Drinks-night intent respected    : ${pass(rubric.drinksIntent)}`);
  console.log(`  Dietary (vegetarian) violations  : ${pass(rubric.dietary)}`);
  console.log(`  Generic copy / banned pro_tips   : ${pass(rubric.genericCopy)}`);
  console.log(`  Meal-type (breakfast) violations : ${pass(rubric.mealType)}`);
  console.log(`  Big budget actually spent        : ${pass(rubric.budgetUse)}`);
  const allGreen = Object.values(rubric).every((n) => n === 0);
  console.log(`${C.bold}  OVERALL: ${allGreen ? `${C.green}✓ ALL GREEN${C.reset}` : `${C.red}✗ NEEDS WORK${C.reset}`}${C.reset}`);
  process.exitCode = allGreen ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
