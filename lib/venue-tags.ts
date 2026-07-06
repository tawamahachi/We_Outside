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
