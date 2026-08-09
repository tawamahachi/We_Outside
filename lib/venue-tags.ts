/**
 * Shared venue classifier — single source of truth for cuisine / country /
 * activity tagging.
 *
 * Used by BOTH the one-time backfill script (`scripts/backfill-restaurant-tags.ts`)
 * and the runtime fallback in `lib/restaurants.ts`, so stored tags and
 * runtime-derived tags always agree. Vibe derivation stays in
 * `lib/restaurants.ts` (`deriveVibes`).
 *
 * Canonical cuisine/activity keys are LOWERCASE and match the lowercased chip
 * labels in `app/(tabs)/index.tsx` (CUISINE_CHIPS / ACTIVITY_CHIPS), so the URL
 * params (`cuisine=indian,thai`, `activity=movies`) filter directly against them.
 */

// ── Cuisine detection ─────────────────────────────────────────────────────────
// Keys mirror CUISINE_CHIPS (lowercased) plus a few extras we can detect.
export const CUISINE_REGEXES: Record<string, RegExp> = {
  chinese: /chinese|dim sum|\bwok\b|peking|canton(?:ese)?|chow mein|lo mein|szechuan|sichuan/,
  japanese: /sushi|teppanyaki|japanese|\bramen\b|nigiri|sashimi|izakaya|\bsake\b|maki\b|teriyaki/,
  thai: /\bthai\b|pad thai|green curry|red curry|tom yum|tom kha|massaman/,
  indian: /indian|curry|masala|tandoor|biryani|tikka|\bnaan\b|samosa|bollywood|vindaloo/,
  mexican: /mexican|taco|burrito|quesadilla|nachos|fajita|enchilada|guacamole|tex.?mex/,
  portuguese: /portugu|mozambi|piri.?piri|peri.?peri|nando|espetada|churrasqueira|\bprego\b/,
  greek: /greek|mediterran|gyros?|souvlaki|hummus|tzatziki|taverna?|\bmeze\b|falafel/,
  turkish: /turkish|kebab|shawarma|doner|kofta|baklava|mezze|shisha/,
  italian: /italian|pizza|pasta|spaghetti|lasagn[ae]|risotto|trattoria|napole|margherita|gnocchi/,
  zimbabwean: /zimbabwe|zimbo|sadza|\bnyama\b|mopane|matemba|muriwo|chakalaka|shisa.?nyama|\bbraai\b|umngqusho/,
  spanish: /spanish|\btapas\b|paella|sangria|chorizo|iberian/,
  french: /french|bistro|patisserie|croissant|baguette|cr[eê]pe|coq au vin/,
  fusion: /\bfusion\b/,
  grills: /\bgrills?\b|\bgrilled\b|steakhouse|barbecue|\bbbq\b|charcoal.?grill|flame.?grilled|smokehouse/,
  cafe: /\bcaf[eé]\b|coffee shop/,
  bakery: /bakery|patisserie|\bpastry\b/,
  desserts: /\bdesserts?\b/,
};

/** Canonical cuisine → country of origin (for the `country` tag + display). */
export const CUISINE_COUNTRY: Record<string, string> = {
  chinese: "China",
  japanese: "Japan",
  thai: "Thailand",
  indian: "India",
  mexican: "Mexico",
  portuguese: "Portugal",
  greek: "Greece",
  turkish: "Turkey",
  italian: "Italy",
  zimbabwean: "Zimbabwe",
  spanish: "Spain",
  french: "France",
};

// ── Activity detection ────────────────────────────────────────────────────────
// Keys match ACTIVITY_CHIPS lowercased (note: spaces preserved, e.g. "roller skating").
export const ACTIVITY_REGEXES: Record<string, RegExp> = {
  movies: /cinema|movie|ster.?kinekor|\bfilm\b|theatre|theater|imax|drive.?in/,
  bowling: /bowl(?:ing)?|megalanes|ten.?pin|tenpin/,
  park: /\bpark\b|\bgardens?\b|botanical|recreation|picnic|nature reserve|playground/,
  painting: /paint|pottery|\bart\b|canvas|ceramic|craft|sip.?and.?paint|studio/,
  "roller skating": /roller|\bskat(?:e|ing|er)\b|\brink\b/,
  "live music": /live.?music|live.?band|\bjazz\b|nightclub|music venue|entertainment|\bdj\b/,
};

/**
 * Activity signals found in a venue's MENU — the only place a restaurant-first
 * activity spot declares itself. Puttery Barn's Google category is "Restaurant"
 * and Eden Place's is null, so ACTIVITY_REGEXES above (name + category + about)
 * classifies both to [] and every downstream gate — Tari's prompt, the
 * stop_breakdown validator, the planner's activity pool — treats them as plain
 * restaurants.
 *
 * Deliberately a SEPARATE, tighter map: the patterns above are loose enough for
 * a venue name ("Kori Studio Cafe" → painting) but shred a drinks list — bare
 * `craft` would tag every bar selling "Craft Beers" as a painting studio.
 */
export const MENU_ACTIVITY_REGEXES: Record<string, RegExp> = {
  movies: /\bcinemas?\b|\bmovies?\b|\bfilms?\b|\bimax\b/,
  bowling: /\bbowling\b|ten.?pin|megalanes/,
  // paint(?!ball) — "Paintball" belongs to outdoor adventure, not to a pottery studio.
  painting: /\bpottery\b|paint(?!ball)|\bceramics?\b|arts? ?(?:&|and) ?crafts?|\bcanvas\b/,
  "roller skating": /roller.?skat|ice.?skat|\brink\b/,
  "live music": /live music|live band|open mic/,
  games:
    /putt.?putt|mini.?golf|\barcade\b|foosball|ping.?pong|table tennis|pool table|\bdarts\b|\bsnooker\b|karaoke|\bjenga\b|board games?|video games?|playstation|\bps gaming\b|\bxbox\b|\bvr\b|virtual reality|\bchess\b|\bpinball\b|pac.?man/,
  "outdoor adventure":
    /quad ?(?:bike|adventure|adrenaline)|zorbing|archery|paintball|zip.?line|go.?kart|jumping castle|bumper (?:car|boat)|trampoline|obstacle course|\bkayak|canoe|abseil|horse ?rid|axe throw|\bvolleyball\b|tug of war/,
  park: /game drive|nature (?:walk|trail)|picnic (?:site|spot)/,
};

/**
 * Menu sections that price an ACTIVITY rather than food, and whose item names are
 * therefore safe to read as activity descriptors ("Quad Bike Thriller Trail",
 * "Putt-Putt") instead of dishes. Narrower than `TICKET_TEXT` in lib/restaurants.ts,
 * which prices a stop and can afford `fees|hire|sessions` — as a classifier gate
 * those match real food sections ("Corking Fees" at Mozambik).
 */
const ACTIVITY_SECTION_RE =
  /\bactivit|\bgames?\b|\bentrance\b|\badmissions?\b|\btickets?\b|price list/;

export interface MenuSectionSignal {
  category: string;
  /** Item names in this section. Only read when the category is an activity section. */
  items: string[];
}

/**
 * Detect activities from a venue's menu structure. Two passes, because the two
 * carry different risk:
 *  1. Category names always — tight patterns, safe against a food menu.
 *  2. Item names ONLY inside an activity section — "Activities" doesn't say WHICH
 *     activity, its rows do (Puttery Barn → putt-putt/arcade → games; Eden Place →
 *     quad bikes/zorbing → outdoor adventure). Reading item names unconditionally
 *     is what turns a "Pool Party Cocktail" into a games venue.
 */
export function classifyActivitiesFromMenu(sections: MenuSectionSignal[]): string[] {
  const hits: string[] = [];
  const match = (text: string) => {
    if (!text.trim()) return;
    for (const [key, re] of Object.entries(MENU_ACTIVITY_REGEXES)) {
      if (re.test(text)) hits.push(key);
    }
  };
  for (const section of sections) {
    const category = normalise(section.category);
    match(category);
    if (ACTIVITY_SECTION_RE.test(category)) match(normalise(section.items.join(" | ")));
  }
  return [...new Set(hits)];
}

/** Every activity key an admin can pick from — the union of both taxonomies, so
 *  menu-only keys (games, outdoor adventure) are still hand-assignable. */
export const ACTIVITY_KEYS = [
  ...new Set([...Object.keys(ACTIVITY_REGEXES), ...Object.keys(MENU_ACTIVITY_REGEXES)]),
];

// ── Query-side intent detection ───────────────────────────────────────────────

/**
 * Activity words as USERS type them. A third map on purpose — neither classifier
 * above can do this job:
 *  - `MENU_ACTIVITY_REGEXES` must NOT match a bare "games", or every "Game Meat"
 *    section tags its venue as an arcade. Users say exactly "some games".
 *  - `ACTIVITY_REGEXES` is too loose for a search box ("garden", "studio", "art",
 *    "entertainment"), and here a false positive displaces a food venue from the
 *    snapshot on a plain dinner conversation.
 * Kept deliberately narrow: a missed intent costs the old behaviour, a wrong one
 * costs a date-night query a restaurant slot.
 */
const QUERY_ACTIVITY_HINTS: Record<string, RegExp> = {
  games: /\bgames?\b|\bgaming\b|\bplay\b|arcade|putt.?putt|mini.?golf|pool table|\bdarts\b|foosball|ping.?pong|karaoke|\bvr\b|virtual reality/,
  "outdoor adventure": /\badventure\b|adrenaline|quad ?bike|zorb|archery|paintball|zip.?lin|go.?kart|trampoline|axe throw/,
  movies: /\bmovies?\b|\bcinemas?\b|\bfilms?\b/,
  bowling: /\bbowl(?:ing)?\b/,
  painting: /\bpaint|\bpottery\b|\bceramics?\b|sip.?and.?paint/,
  "roller skating": /\bskat(?:e|ing)\b|\brink\b/,
  "live music": /live music|live band|\bjazz\b/,
  park: /\bpark\b|\bpicnic\b|game drive|nature (?:walk|trail)/,
};

/** Wants SOMETHING to do, without naming it. */
const GENERIC_ACTIVITY_RE =
  /\bactivit|things? to do|something to do|entertainment|after (?:dinner|we eat)|not just (?:food|dinner|eating)/i;

/**
 * Read activity intent out of free text (a chat message, Tari's `stop_types`).
 * `keys` narrows the follow-up search and verifies its results against real venue
 * tags; `wantsActivity` is true even when no specific activity is named, so
 * "we want to do something after dinner" still pulls activity venues in.
 */
export function detectActivityIntent(text: string): { keys: string[]; wantsActivity: boolean } {
  const t = normalise(text);
  if (!t.trim()) return { keys: [], wantsActivity: false };
  const keys: string[] = [];
  for (const [key, re] of Object.entries(QUERY_ACTIVITY_HINTS)) {
    if (re.test(t)) keys.push(key);
  }
  return { keys, wantsActivity: keys.length > 0 || GENERIC_ACTIVITY_RE.test(t) };
}

function normalise(text: string): string {
  return (text ?? "").toLowerCase();
}

/**
 * Detect cuisines from any combination of signal text (name, category, menu
 * item names). Returns canonical lowercase cuisine keys.
 */
export function classifyCuisines(...parts: (string | null | undefined)[]): string[] {
  const text = normalise(parts.filter(Boolean).join(" \n "));
  if (!text.trim()) return [];
  const hits: string[] = [];
  for (const [key, re] of Object.entries(CUISINE_REGEXES)) {
    if (re.test(text)) hits.push(key);
  }
  return hits;
}

/**
 * Detect activities a venue offers from signal text (name, category, "about"
 * amenity labels). Returns canonical lowercase activity keys.
 */
export function classifyActivities(...parts: (string | null | undefined)[]): string[] {
  const text = normalise(parts.filter(Boolean).join(" \n "));
  if (!text.trim()) return [];
  const hits: string[] = [];
  for (const [key, re] of Object.entries(ACTIVITY_REGEXES)) {
    if (re.test(text)) hits.push(key);
  }
  return hits;
}

/** Pick the primary country for a venue from its detected cuisines. */
export function cuisineToCountry(cuisines: string[]): string {
  for (const c of cuisines) {
    if (CUISINE_COUNTRY[c]) return CUISINE_COUNTRY[c];
  }
  return "Zimbabwe";
}

// ── Meal-type detection ───────────────────────────────────────────────────────
// Which meals a venue can plausibly serve, derived from its name + category.
// "supper" is treated as an alias of dinner (common Zim usage). The core
// guarantee: a coffee shop / bakery / tea room is NEVER tagged dinner, so a
// night-out plan can't land on a tea-and-cake café.

export const MEAL_TYPES = ["breakfast", "brunch", "lunch", "dinner", "supper", "snack", "drinks"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

/** Daytime-only venues: cafés, coffee shops, bakeries, tea rooms, juice bars.
 *  NB: no trailing \b after the accented vowel — \b is ASCII-only in JS, so
 *  "\bcafé\b" would never match. */
const DAYTIME_ONLY_RE =
  /\bcaff?[eéè]|coffee|espresso bar|bakery|patisserie|tea (?:room|house|garden)|juice bar|smoothie|ice.?cream|creamery|dessert|donut|doughnut|pancake|waffle|brunch spot/;

/** Evening-capable venues: restaurants, grills, bars — anything that serves supper. */
const EVENING_RE =
  /restaurant|grill|steakhouse|chophouse|smokehouse|shisa.?nyama|braai|\bbar\b|pub|tavern|lounge|bistro|brasserie|nightclub|\bclub\b|fine dining|buffet|pizzeria|takeaway|fast food|food court|eatery|kitchen|diner|sports bar|wine bar|cocktail/;

/** Explicit breakfast signals in the name ("All-Day Breakfast", "Sunrise Café"). */
const BREAKFAST_RE = /breakfast|brunch|sunrise|morning/;

const DRINKS_RE = /\bbar\b|pub|tavern|lounge|nightclub|\bclub\b|shisha|cocktail|brewery|wine/;

/**
 * Classify which meal types a venue serves from its name + category text.
 * Unknown venues default to lunch + dinner (safe for a generic restaurant);
 * daytime-only venues get breakfast/brunch/lunch/snack and NO dinner.
 */
export function classifyMealTypes(...parts: (string | null | undefined)[]): MealType[] {
  const text = normalise(parts.filter(Boolean).join(" \n "));
  const daytime = DAYTIME_ONLY_RE.test(text);
  const evening = EVENING_RE.test(text);
  const out = new Set<MealType>();

  if (daytime) {
    out.add("breakfast");
    out.add("brunch");
    out.add("lunch");
    out.add("snack");
  }
  if (evening || !daytime) {
    // Evening-capable, or nothing matched at all (generic venue): lunch + dinner.
    out.add("lunch");
    out.add("dinner");
    out.add("supper");
  }
  if (BREAKFAST_RE.test(text)) {
    out.add("breakfast");
    out.add("brunch");
  }
  if (DRINKS_RE.test(text)) out.add("drinks");
  return [...out];
}

// ── Venue kind: food vs activity ──────────────────────────────────────────────
// The single answer to "what IS this place". Everything else in the app used to
// proxy it as `menu_item_count > 0`, which is true of a cinema's popcorn counter
// and an arcade's snack bar — so a "just dinner" request could land on
// Ster-Kinekor. A venue can be BOTH (Puttery Barn feeds you AND runs putt-putt);
// `venueGroups` returns it under both headings on purpose.

/**
 * Categories that name a venue whose PRODUCT is the activity, not a meal.
 * Only ever demotes a venue when nothing in its name/category mentions food —
 * see `servesFood`.
 */
const ACTIVITY_ONLY_CATEGORY_RE =
  /cinema|movie theat|film theat|\bimax\b|drive.?in theat|bowling|\barcade\b|amusement|theme park|water ?park|mini.?golf|golf (?:course|club)|skating rink|ice rink|roller rink|\bmuseum\b|art galler|\bgym\b|fitness cent|\bparks?\b|botanical|nature reserve|game reserve|\bzoo\b|paintball|go.?kart|trampoline|escape room/;

/** Does this text say the venue actually feeds people? Union of the meal-type
 *  signals — a venue matching it keeps its food role even when its category also
 *  names an activity ("Puttery Barn · Restaurant"). */
export function hasFoodSignal(...parts: (string | null | undefined)[]): boolean {
  const text = normalise(parts.filter(Boolean).join(" \n "));
  return DAYTIME_ONLY_RE.test(text) || EVENING_RE.test(text) || BREAKFAST_RE.test(text);
}

export interface VenueKindInput {
  name?: string | null;
  /** The venue's Google category — `description` on a RestaurantListItem. */
  category?: string | null;
  activities?: string[] | null;
  menuItemCount?: number | null;
}

/**
 * Can a person eat a meal here? Needs a menu, and must not be a pure activity
 * venue.
 *
 * The default is FOOD: a venue is demoted only when its category POSITIVELY
 * names an activity venue and nothing mentions food. Most scraped rows have a
 * blank category, and erring the other way would hide real restaurants —
 * a false positive offers one extra venue for dinner, a false negative makes a
 * restaurant unbookable.
 */
export function servesFood(v: VenueKindInput): boolean {
  if (!(Number(v.menuItemCount) > 0)) return false;
  const text = `${v.name ?? ""} ${v.category ?? ""}`;
  // ponytail: category text is the only food signal available on a list row.
  // If a real restaurant ever gets mis-demoted, add a nullable `serves_food`
  // override column on `restaurants` + a toggle in components/admin/TagPicker.
  return !(ACTIVITY_ONLY_CATEGORY_RE.test(normalise(text)) && !hasFoodSignal(text));
}

/** Browse-order for the grouped venue lists. Food first, then the activities. */
export const VENUE_GROUP_ORDER = [
  "food",
  "movies",
  "games",
  "bowling",
  "roller skating",
  "park",
  "painting",
  "live music",
  "outdoor adventure",
] as const;

export const VENUE_GROUP_LABELS: Record<string, string> = {
  food: "Food & drink",
  movies: "Cinemas",
  games: "Games & arcades",
  bowling: "Bowling",
  "roller skating": "Skating",
  park: "Parks & gardens",
  painting: "Art & pottery",
  "live music": "Live music",
  "outdoor adventure": "Outdoor adventure",
};

/** Every group a venue belongs to — "food" plus one per activity tag. */
export function venueGroups(v: VenueKindInput): string[] {
  return [
    ...(servesFood(v) ? ["food"] : []),
    ...new Set(v.activities ?? []),
  ];
}

/**
 * Bucket venues into ordered sections. A venue that both feeds people and runs
 * an activity appears in BOTH sections — that duplication is the point.
 * Activity tags outside VENUE_GROUP_ORDER (admin-added custom tags) still get a
 * section, sorted after the known ones by their own name.
 */
export function groupVenues<T extends VenueKindInput>(
  venues: T[],
): { key: string; label: string; venues: T[] }[] {
  const buckets = new Map<string, T[]>();
  for (const v of venues) {
    for (const key of venueGroups(v)) {
      const bucket = buckets.get(key);
      if (bucket) bucket.push(v);
      else buckets.set(key, [v]);
    }
  }
  const rank = (k: string) => {
    const i = (VENUE_GROUP_ORDER as readonly string[]).indexOf(k);
    return i === -1 ? VENUE_GROUP_ORDER.length : i;
  };
  return [...buckets.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([key, list]) => ({
      key,
      label: VENUE_GROUP_LABELS[key] ?? titleCaseTag(key),
      venues: list,
    }));
}

const titleCaseTag = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
