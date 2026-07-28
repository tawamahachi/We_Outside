/**
 * Selection probe — A/B for the RAG removal in `selectItineraryVenues`.
 *
 * Runs the LIVE venue-selection half of the planner (real DB pool, real tag
 * classification, real scoring) with NO DeepSeek involved, and prints which
 * venues each plan variant picks:
 *
 *   OLD = pool pre-filtered by the deleted RAG step, then assigned
 *   NEW = full pool assigned directly (what ships now)
 *
 * Both sides share one seeded RNG, so any difference in the picks is caused by
 * the POOL, not by the sampler's dice roll.
 *
 * Needs EXPO_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env
 * (service role: menu_items RLS is TO authenticated, and match_venues EXECUTE
 * is revoked from anon — the old path can't be replayed on the anon key).
 *
 *   npm run probe:selection
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { beforeAll, describe, expect, it, vi } from "vitest";

config();

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!URL || !SERVICE_KEY) {
  throw new Error(
    "Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env to run this probe.",
  );
}

// lib/restaurants.ts pulls the RN Supabase client + AsyncStorage at module load.
// Swap in a plain node client (same trick as tests/lib/itinerary-venues.test.ts,
// except this one is REAL — the probe is meant to hit the live DB).
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
  },
}));
vi.mock("../lib/supabase", () => ({
  supabase: createClient(URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
}));

const {
  getAllRestaurants,
  assignItineraryVenues,
}: typeof import("../lib/restaurants") = await import("../lib/restaurants");
const { searchVenuesByIntent }: typeof import("../lib/venue-search") = await import(
  "../lib/venue-search"
);

type Restaurant = Awaited<ReturnType<typeof getAllRestaurants>>[number];
type Criteria = Parameters<typeof assignItineraryVenues>[1];

/** Deterministic PRNG — same sequence for OLD and NEW so pools are the variable. */
function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The suburb filter. OLD used a flat `>= 2`; NEW requires enough venues to fill
 * all 3 variants (suburb as preference, not hard filter) — pass the threshold so
 * each side is replayed with the rule it actually shipped with.
 */
function applyLocationFilter(
  pool: Restaurant[],
  location: string | undefined,
  minLocal: number,
): Restaurant[] {
  if (!location?.trim() || location.toLowerCase() === "anywhere") return pool;
  const loc = location.trim().toLowerCase();
  const local = pool.filter((r) => r.location.toLowerCase().includes(loc));
  return local.length >= minLocal ? local : pool;
}

/** NEW threshold — mirrors selectItineraryVenues (STOP_DEFS caps stops at 5). */
function minLocalFor(criteria: Criteria): number {
  return Math.max(1, Math.min(criteria.stops ?? 3, 5)) * 3;
}

/**
 * Replay of the DELETED RAG pre-filter, verbatim from the removed block, so the
 * A/B compares against what actually used to ship (not an approximation).
 */
async function applyRagFilter(
  pool: Restaurant[],
  criteria: Criteria,
): Promise<{ pool: Restaurant[]; applied: boolean; ragCount: number }> {
  const queryParts: string[] = [];
  if (criteria.vibe) queryParts.push(criteria.vibe);
  if (criteria.cuisines?.length) queryParts.push(criteria.cuisines.join(" "));
  if (criteria.activities?.length) queryParts.push(criteria.activities.join(" "));
  if (criteria.location && criteria.location.toLowerCase() !== "anywhere") {
    queryParts.push(criteria.location);
  }
  if (criteria.budget) queryParts.push(`$${criteria.budget} per person`);
  queryParts.push(criteria.mealType?.trim() || "dinner", "restaurant");

  const searchQuery = queryParts.join(" ").trim();
  if (!searchQuery) return { pool, applied: false, ragCount: 0 };

  const excluded = new Set(
    (criteria.excludedVenueNames ?? []).map((n) => n.trim().toLowerCase()),
  );
  const ragResults = (
    await searchVenuesByIntent(searchQuery, { limit: 30, threshold: 0.2 })
  ).filter((r) => !excluded.has(r.restaurantName.trim().toLowerCase()));

  if (ragResults.length >= 6) {
    const ragIds = new Set(ragResults.map((r) => r.restaurantId));
    const ragPool = pool.filter((r) => ragIds.has(r.id));
    if (ragPool.length >= 6) {
      return { pool: ragPool, applied: true, ragCount: ragResults.length };
    }
  }
  return { pool, applied: false, ragCount: ragResults.length };
}

interface Pick {
  variant: string;
  venues: string[];
}

function runAssign(pool: Restaurant[], criteria: Criteria, seed: number): Pick[] {
  return assignItineraryVenues(pool, criteria, mulberry32(seed)).map((p) => ({
    variant: p.variant,
    venues: p.stops.map((s) => s.restaurant.name),
  }));
}

/** Count picks that don't serve the requested meal despite alternatives existing. */
function mealTypeMisses(
  picks: Pick[],
  pool: Restaurant[],
  mealType: string | undefined,
): string[] {
  if (!mealType) return [];
  const byName = new Map(pool.map((r) => [r.name, r]));
  const alternativesExist = pool.some(
    (r) => r.menuItemCount > 0 && r.mealTypes.includes(mealType),
  );
  if (!alternativesExist) return [];
  const bad: string[] = [];
  for (const p of picks) {
    for (const name of p.venues) {
      const r = byName.get(name);
      if (r && r.mealTypes.length > 0 && !r.mealTypes.includes(mealType)) {
        bad.push(name);
      }
    }
  }
  return bad;
}

/** Count picks that miss the requested cuisine although on-cuisine venues existed. */
function cuisineMisses(picks: Pick[], pool: Restaurant[], cuisines: string[]): number {
  if (!cuisines.length) return 0;
  const byName = new Map(pool.map((r) => [r.name, r]));
  const onCuisine = pool.filter(
    (r) => r.menuItemCount > 0 && r.cuisines.some((c) => cuisines.includes(c)),
  ).length;
  if (onCuisine === 0) return 0;
  let miss = 0;
  for (const p of picks) {
    for (const name of p.venues) {
      const r = byName.get(name);
      if (r && r.menuItemCount > 0 && !r.cuisines.some((c) => cuisines.includes(c))) {
        miss += 1;
      }
    }
  }
  return miss;
}

const SCENARIOS: Array<{ label: string; criteria: Criteria }> = [
  {
    label: "romantic italian dinner, Borrowdale, $80, 2 stops",
    criteria: {
      budget: 80,
      vibe: "romantic",
      cuisines: ["italian"],
      people: 2,
      stops: 2,
      location: "Borrowdale",
      mealType: "dinner",
    },
  },
  {
    label: "casual lunch anywhere, $30, 2 stops",
    criteria: {
      budget: 30,
      vibe: "cozy",
      people: 2,
      stops: 2,
      location: "anywhere",
      mealType: "lunch",
    },
  },
  {
    label: "lively drinks night, 5 people, $60, 3 stops",
    criteria: {
      budget: 60,
      vibe: "lively",
      people: 5,
      stops: 3,
      location: "anywhere",
      mealType: "dinner",
    },
  },
  {
    label: "breakfast for 2, Avondale, $25",
    criteria: {
      budget: 25,
      vibe: "cozy",
      people: 2,
      stops: 1,
      location: "Avondale",
      mealType: "breakfast",
    },
  },
];

const SEED = 20260728;

describe("venue selection: RAG-filtered pool (OLD) vs full pool (NEW)", () => {
  let basePool: Restaurant[];

  beforeAll(async () => {
    basePool = await getAllRestaurants({ includeMenuless: true });
    console.log(`\nPool loaded: ${basePool.length} venues (${basePool.filter((r) => r.menuItemCount > 0).length} with menus)\n`);
  });

  it("loads a usable venue pool", () => {
    expect(basePool.length).toBeGreaterThan(0);
  });

  for (const { label, criteria } of SCENARIOS) {
    it(label, async () => {
      const located = applyLocationFilter(basePool, criteria.location, minLocalFor(criteria));

      // NEW: full pool, suburb applied only when it can fill all 3 variants.
      const newPicks = runAssign(located, criteria, SEED);

      // OLD: RAG first, then the old flat >= 2 location filter, then assign.
      let oldPicks: Pick[] = [];
      let ragNote = "";
      try {
        const rag = await applyRagFilter(basePool, criteria);
        const oldPool = applyLocationFilter(rag.pool, criteria.location, 2);
        oldPicks = runAssign(oldPool, criteria, SEED);
        ragNote = rag.applied
          ? `RAG narrowed ${basePool.length} → ${rag.pool.length} (${rag.ragCount} hits)`
          : `RAG returned ${rag.ragCount} hits — below guard, pool unchanged`;
      } catch (err) {
        ragNote = `RAG replay failed: ${(err as Error).message.slice(0, 80)}`;
      }

      console.log(`\n━━ ${label}`);
      console.log(`   pool: ${basePool.length} → located ${located.length} | ${ragNote}`);
      const variants = new Set([
        ...newPicks.map((p) => p.variant),
        ...oldPicks.map((p) => p.variant),
      ]);
      for (const v of variants) {
        const o = oldPicks.find((p) => p.variant === v)?.venues ?? [];
        const n = newPicks.find((p) => p.variant === v)?.venues ?? [];
        const same = o.join("|") === n.join("|");
        console.log(`   ${v.padEnd(11)} OLD: ${o.join(" → ") || "(none)"}`);
        console.log(`   ${"".padEnd(11)} NEW: ${n.join(" → ") || "(none)"}  ${same ? "= same" : "≠ changed"}`);
      }

      // Judge against the superset — OLD and NEW draw from different pools, and a
      // pick missing from the other side's pool must still be looked up.
      const mtMissNew = mealTypeMisses(newPicks, basePool, criteria.mealType);
      const mtMissOld = mealTypeMisses(oldPicks, basePool, criteria.mealType);
      const cuMissNew = cuisineMisses(newPicks, basePool, criteria.cuisines ?? []);
      const cuMissOld = cuisineMisses(oldPicks, basePool, criteria.cuisines ?? []);
      console.log(
        `   quality  meal-type misses OLD ${mtMissOld.length} / NEW ${mtMissNew.length}` +
          ` | off-cuisine stops OLD ${cuMissOld} / NEW ${cuMissNew}`,
      );
      if (mtMissNew.length) console.log(`   ⚠ NEW picked wrong-meal venues: ${mtMissNew.join(", ")}`);

      // The one hard regression guard: dropping the pre-filter must never let a
      // venue that doesn't serve this meal through while valid ones remain.
      expect(mtMissNew).toEqual([]);
      // Every plan must still be fillable.
      expect(newPicks.length).toBeGreaterThan(0);
      for (const p of newPicks) expect(p.venues.length).toBeGreaterThan(0);
    });
  }
});
