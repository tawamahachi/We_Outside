/**
 * Canonical vibe taxonomy — the SINGLE SOURCE OF TRUTH for the aesthetic / mood
 * tags an admin attaches to a venue and that the AI planner + home filter match
 * against.
 *
 * Why this exists:
 *  - `restaurants.vibes text[]` (migration 20260415000000_restaurant_tags) stores
 *    these keys per venue.
 *  - The admin venue editor (`app/admin/restaurant/[id].tsx`, INFO section) lets an admin quick-select
 *    any of these via chips, grouped by `category`, to hand-tag a venue. A venue
 *    can carry several vibes (it's an array).
 *  - The home "Choose the Vibe" filter (`app/(tabs)/index.tsx`) surfaces the
 *    `home: true` subset as quick chips; picking one filters venues whose stored
 *    `vibes` array contains that key.
 *  - `assignItineraryVenues` (`lib/restaurants.ts`) scores venues by
 *    `vibes.includes(selectedVibe)`, so EVERY key here is directly queryable by
 *    the planner.
 *
 * Keys are LOWERCASE and STABLE — they are persisted, so never rename a key
 * without a data migration. `label` is presentation-only and safe to change.
 * Grouping by `category` is what makes the large vibe set browsable ("grouped
 * with ease") both in the admin UI and when reasoning about a venue.
 */

export type VibeCategory = "aesthetic" | "setting" | "energy" | "occasion";

export interface VibeDef {
  /** Stable, lowercase identifier persisted in `restaurants.vibes[]`. */
  key: string;
  /** UPPERCASE display label for chips. */
  label: string;
  /** Grouping bucket — lets the admin UI and queries group vibes with ease. */
  category: VibeCategory;
  /** Surfaced as a quick-filter chip on the home screen. */
  home?: boolean;
}

/** Ordered category metadata — drives the grouped sections in the admin editor. */
export const VIBE_CATEGORIES: { key: VibeCategory; label: string; blurb: string }[] = [
  { key: "aesthetic", label: "Aesthetic", blurb: "The look & feel" },
  { key: "setting", label: "Setting", blurb: "The space itself" },
  { key: "energy", label: "Energy", blurb: "The mood in the room" },
  { key: "occasion", label: "Good for", blurb: "What it suits" },
];

/**
 * The full vibe vocabulary, declared grouped by category. The 10 `home: true`
 * entries are exactly the legacy home-filter chips, so existing query behaviour
 * is preserved while admins gain a richer set to tag with.
 */
export const VIBE_DEFS: VibeDef[] = [
  // ── Aesthetic · the look & feel ──────────────────────────────────────────
  { key: "cozy", label: "COZY", category: "aesthetic", home: true },
  { key: "romantic", label: "ROMANTIC", category: "aesthetic", home: true },
  { key: "upscale", label: "UPSCALE", category: "aesthetic", home: true },
  { key: "trendy", label: "TRENDY", category: "aesthetic" },
  { key: "rustic", label: "RUSTIC", category: "aesthetic" },
  { key: "artsy", label: "ARTSY", category: "aesthetic" },
  { key: "minimalist", label: "MINIMALIST", category: "aesthetic" },

  // ── Setting · the space ──────────────────────────────────────────────────
  { key: "outdoor", label: "OUTDOOR", category: "setting", home: true },
  { key: "rooftop", label: "ROOFTOP", category: "setting" },
  { key: "garden", label: "GARDEN", category: "setting" },
  { key: "waterfront", label: "WATERFRONT", category: "setting" },
  { key: "indoor", label: "INDOOR", category: "setting" },

  // ── Energy · the mood in the room ────────────────────────────────────────
  { key: "lively", label: "LIVELY", category: "energy", home: true },
  { key: "chaotic", label: "CHAOTIC", category: "energy", home: true },
  { key: "chill", label: "CHILL", category: "energy" },
  { key: "intimate", label: "INTIMATE", category: "energy" },
  { key: "buzzing", label: "BUZZING", category: "energy" },

  // ── Occasion · what it suits ─────────────────────────────────────────────
  { key: "family", label: "FAMILY", category: "occasion", home: true },
  { key: "quick grab", label: "QUICK GRAB", category: "occasion", home: true },
  { key: "fine dining", label: "FINE DINING", category: "occasion", home: true },
  { key: "hidden gem", label: "HIDDEN GEM", category: "occasion", home: true },
  { key: "date night", label: "DATE NIGHT", category: "occasion" },
  { key: "business", label: "BUSINESS", category: "occasion" },
  { key: "group hangout", label: "GROUP HANGOUT", category: "occasion" },
  { key: "late night", label: "LATE NIGHT", category: "occasion" },
  { key: "casual", label: "CASUAL", category: "occasion" },
  { key: "cocktails", label: "COCKTAILS", category: "occasion" },
  { key: "brunch", label: "BRUNCH", category: "occasion" },
];

const KEY_TO_DEF = new Map(VIBE_DEFS.map((v) => [v.key, v] as const));

/** All canonical vibe keys (lowercase). */
export const VIBE_KEYS: string[] = VIBE_DEFS.map((v) => v.key);

/** Vibes grouped by category, in declaration order — for the admin editor. */
export const VIBES_BY_CATEGORY: Record<VibeCategory, VibeDef[]> = VIBE_CATEGORIES.reduce(
  (acc, c) => {
    acc[c.key] = VIBE_DEFS.filter((v) => v.category === c.key);
    return acc;
  },
  {} as Record<VibeCategory, VibeDef[]>,
);

/**
 * Home-filter chip labels, pinned to the legacy order so the home screen renders
 * identically. Throws at module load if a home key is ever removed from
 * VIBE_DEFS, keeping the filter and the taxonomy from silently drifting apart.
 */
const HOME_ORDER = [
  "cozy", "lively", "romantic", "chaotic", "outdoor",
  "family", "upscale", "quick grab", "fine dining", "hidden gem",
];
export const HOME_VIBE_LABELS: string[] = HOME_ORDER.map((k) => {
  const def = KEY_TO_DEF.get(k);
  if (!def) throw new Error(`vibes.ts: home vibe "${k}" missing from VIBE_DEFS`);
  return def.label;
});

/** UPPERCASE display label for a stored vibe key (falls back to the raw key). */
export function vibeLabel(key: string): string {
  return KEY_TO_DEF.get(key)?.label ?? key.toUpperCase();
}

/** True when `key` is a recognised canonical vibe. */
export function isVibeKey(key: string): boolean {
  return KEY_TO_DEF.has(key);
}

/**
 * Synonyms emitted by the legacy `deriveVibes()` heuristic (and likely free-text
 * input) that fold onto a canonical key. Lets older/derived data line up with
 * the taxonomy without a rename.
 */
const VIBE_SYNONYMS: Record<string, string> = {
  "garden setting": "garden",
  "open air": "outdoor",
  "al fresco": "outdoor",
  "alfresco": "outdoor",
  "quick bite": "quick grab",
  "family outing": "family",
  "fine-dining": "fine dining",
  "laid back": "chill",
  "laid-back": "chill",
  "vibrant": "buzzing",
  "date-night": "date night",
};

/**
 * Normalise arbitrary input to a canonical vibe key, or `null` if unrecognised.
 * Used to sanitise admin input and fold legacy derived vibes onto the taxonomy.
 */
export function normalizeVibe(input: string): string | null {
  const k = input.trim().toLowerCase();
  if (!k) return null;
  if (KEY_TO_DEF.has(k)) return k;
  return VIBE_SYNONYMS[k] ?? null;
}

/** Normalise + de-duplicate a list of vibe inputs to canonical keys. */
export function normalizeVibes(inputs: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const raw of inputs) {
    if (!raw) continue;
    const key = normalizeVibe(raw);
    if (key && !out.includes(key)) out.push(key);
  }
  return out;
}
