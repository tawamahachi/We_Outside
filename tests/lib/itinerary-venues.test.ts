import { describe, expect, it, vi } from "vitest";

// lib/restaurants.ts pulls in the Supabase client and AsyncStorage at module
// load — neither resolves under the plain node test environment. The venue
// assignment under test is pure, so stub those modules to import it safely.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

import {
  assignItineraryVenues,
  coverageNotes,
  slugsWithinRadius,
  type RestaurantListItem,
} from "../../lib/restaurants";

/** Small deterministic PRNG so the "variety" assertions never flake. */
function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let idSeq = 0;
function venue(over: Partial<RestaurantListItem> = {}): RestaurantListItem {
  idSeq += 1;
  return {
    id: `v${idSeq}`,
    name: `Venue ${idSeq}`,
    slug: `venue-${idSeq}`,
    location: "Harare",
    description: "",
    rating: 4,
    priceLevel: "$$",
    image: "",
    trending: false,
    estimatedTaxi: 5,
    costPerPerson: 12,
    vibes: [],
    cuisines: [],
    activities: [],
    country: "Zimbabwe",
    mealTypes: [],
    menuItemCount: 8,
    ...over,
  };
}

/** First food venue id of the "balanced" plan — the spot the user sees first. */
function firstBalancedVenueId(
  pool: RestaurantListItem[],
  rng: () => number,
): string | undefined {
  const plans = assignItineraryVenues(pool, { budget: 90, stops: 3 }, rng);
  const balanced = plans.find((p) => p.variant === "balanced");
  return balanced?.stops.find((s) => !s.isActivity)?.restaurant.id;
}

describe("slugsWithinRadius", () => {
  // Harare CBD. ~0.009° of latitude ≈ 1 km.
  const me = { lat: -17.8292, lng: 31.0522, radiusKm: 3 };

  it("keeps venues inside the circle and drops the ones outside", () => {
    const inRange = slugsWithinRadius(
      [
        { slug: "close", latitude: -17.838, longitude: 31.0522 }, // ~1 km
        { slug: "far", latitude: -17.98, longitude: 31.0522 }, // ~17 km
      ],
      me,
    );
    expect(inRange.has("close")).toBe(true);
    expect(inRange.has("far")).toBe(false);
  });

  it("includes a chain when only its nearest branch is in range", () => {
    // Branch order must not matter: far one first, near one second.
    const inRange = slugsWithinRadius(
      [
        { slug: "chain", latitude: -17.98, longitude: 31.0522 }, // out
        { slug: "chain", latitude: -17.833, longitude: 31.0522 }, // in
      ],
      me,
    );
    expect(inRange.has("chain")).toBe(true);
  });

  it("ignores rows with no slug or no coordinates", () => {
    const inRange = slugsWithinRadius(
      [
        { slug: null, latitude: -17.83, longitude: 31.0522 },
        { slug: "no-coords", latitude: null, longitude: 31.0522 },
      ],
      me,
    );
    expect(inRange.size).toBe(0);
  });
});

describe("assignItineraryVenues · variety", () => {
  it("does NOT always open with the same venue across prompts", () => {
    // 15 near-equivalent venues — the old argmax always returned the same #1.
    const pool = Array.from({ length: 15 }, (_, i) =>
      venue({ rating: 4 + (i % 3) * 0.1 }),
    );

    const firsts = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      firsts.add(firstBalancedVenueId(pool, mulberry32(seed))!);
    }
    // Different prompts surface different first spots (the reported bug).
    expect(firsts.size).toBeGreaterThanOrEqual(3);
  });

  it("is reproducible for a fixed rng (rng === () => 0 always takes the top pick)", () => {
    const pool = Array.from({ length: 12 }, () => venue());
    const a = assignItineraryVenues(pool, { budget: 90, stops: 3 }, () => 0);
    const b = assignItineraryVenues(pool, { budget: 90, stops: 3 }, () => 0);
    const ids = (p: typeof a) =>
      p.flatMap((v) => v.stops.map((s) => s.restaurant.id));
    expect(ids(a)).toEqual(ids(b));
  });
});

describe("assignItineraryVenues · no venue appears twice in one generation", () => {
  it("never repeats a venue across plans, even when the pool is too small for 3", () => {
    // Only 2 food venues but 3 single-stop plans wanted — the old code reused a
    // venue (same spot showed up under two plans). Now it drops to 2 plans.
    const pool = [venue(), venue()];
    for (let seed = 1; seed <= 25; seed++) {
      const plans = assignItineraryVenues(pool, { budget: 30, stops: 1 }, mulberry32(seed));
      const ids = plans.flatMap((p) => p.stops.map((s) => s.restaurant.id));
      expect(new Set(ids).size).toBe(ids.length); // all venues distinct
      expect(plans.length).toBeLessThanOrEqual(2); // fewer plans, never a duplicate
    }
  });

  it("keeps every stop distinct across a healthy multi-stop generation", () => {
    const pool = Array.from({ length: 12 }, () => venue());
    for (let seed = 1; seed <= 25; seed++) {
      const plans = assignItineraryVenues(pool, { budget: 120, stops: 3 }, mulberry32(seed));
      const ids = plans.flatMap((p) => p.stops.map((s) => s.restaurant.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe("assignItineraryVenues · meal-time fit", () => {
  it("never books a daytime café for a dinner plan while dinner venues exist", () => {
    // 6 cafés (higher rated!) + 9 dinner-capable restaurants.
    const cafes = Array.from({ length: 6 }, () =>
      venue({ rating: 5, mealTypes: ["breakfast", "brunch", "lunch", "snack"] }),
    );
    const cafeIds = new Set(cafes.map((c) => c.id));
    const restaurants = Array.from({ length: 9 }, () =>
      venue({ rating: 4, mealTypes: ["lunch", "dinner", "supper"] }),
    );
    const pool = [...cafes, ...restaurants];

    for (let seed = 1; seed <= 30; seed++) {
      const plans = assignItineraryVenues(
        pool,
        { budget: 90, stops: 3, mealType: "dinner" },
        mulberry32(seed),
      );
      for (const p of plans) {
        for (const s of p.stops) {
          expect(cafeIds.has(s.restaurant.id)).toBe(false);
        }
      }
    }
  });
});

describe("assignItineraryVenues · vibe match survives casing + multi-select", () => {
  // 12 "cozy" venues rated LOWER than 12 "lively" ones: only the +40 vibe boost
  // can flip the pick to cozy, so these fail if the boost silently misses (the
  // old `r.vibes.includes(vibe)` never matched UPPERCASE or comma-joined input).
  const cozyVsLively = (): RestaurantListItem[] => [
    ...Array.from({ length: 12 }, () => venue({ vibes: ["cozy"], rating: 4 })),
    ...Array.from({ length: 12 }, () => venue({ vibes: ["lively"], rating: 5 })),
  ];
  const pickedVibes = (vibe: string): string[][] =>
    assignItineraryVenues(cozyVsLively(), { budget: 120, stops: 3, vibe }, () => 0)
      .flatMap((p) =>
        p.stops.filter((s) => !s.isActivity).map((s) => s.restaurant.vibes),
      );

  it("boosts the venue when the vibe arrives UPPERCASE (concierge-drill path)", () => {
    for (const v of pickedVibes("COZY")) expect(v).toContain("cozy");
  });

  it("boosts on a comma-joined multi-select vibe string (manual-plan path)", () => {
    for (const v of pickedVibes("chaotic, cozy")) expect(v).toContain("cozy");
  });
});

describe("assignItineraryVenues · relevance is preserved", () => {
  it("keeps honouring the cuisine filter while randomising within it", () => {
    // Plenty of italian venues (more than the 9 slots needed) plus some sushi.
    const italian = Array.from({ length: 12 }, () =>
      venue({ cuisines: ["italian"] }),
    );
    const sushi = Array.from({ length: 6 }, () =>
      venue({ cuisines: ["japanese"], rating: 5 }), // higher rating, wrong cuisine
    );
    const pool = [...italian, ...sushi];

    for (let seed = 1; seed <= 30; seed++) {
      const plans = assignItineraryVenues(
        pool,
        { budget: 90, stops: 3, cuisines: ["italian"] },
        mulberry32(seed),
      );
      const pickedCuisines = plans.flatMap((p) =>
        p.stops.filter((s) => !s.isActivity).map((s) => s.restaurant.cuisines),
      );
      // Cuisine match (+100) dominates rating, so every stop stays italian even
      // though the sushi spots are rated higher.
      for (const c of pickedCuisines) expect(c).toContain("italian");
    }
  });
});

describe("assignItineraryVenues · pinned activity venues (concierge drill-down)", () => {
  it("keeps a pinned menuless activity venue as an activity stop", () => {
    // A Tari route like "dinner → drinks → bowling": the bowling venue has no
    // menu, so before the pin-derived activities fix it was silently dropped.
    const bowling = venue({ name: "Strike Zone", menuItemCount: 0, activities: ["bowling"] });
    const food = [venue(), venue()];
    const pool = [bowling, ...food];

    const plans = assignItineraryVenues(
      pool,
      { budget: 90, stops: 3, pinnedVenueNames: pool.map((r) => r.name) },
      () => 0,
    );

    // A pinned pool exhausts after one variant — a single plan with all pins.
    expect(plans).toHaveLength(1);
    const stops = plans[0].stops;
    expect(stops).toHaveLength(3);
    const activityStops = stops.filter((s) => s.isActivity);
    expect(activityStops).toHaveLength(1);
    expect(activityStops[0].restaurant.id).toBe(bowling.id);
    expect(stops.filter((s) => !s.isActivity)).toHaveLength(2);
  });

  it("still drops menuless venues when nothing is pinned (unchanged default)", () => {
    const bowling = venue({ menuItemCount: 0, activities: ["bowling"] });
    const pool = [bowling, venue(), venue()];
    const plans = assignItineraryVenues(pool, { budget: 90, stops: 3 }, () => 0);
    for (const p of plans) {
      for (const s of p.stops) expect(s.restaurant.id).not.toBe(bowling.id);
    }
  });

  it("keeps a DESIGNATED activity venue as the activity stop even though it has a menu", () => {
    // Real Harare data: every activity venue (Roller's, The Smokehouse, …)
    // carries a menu, so without the designation the food loop would consume
    // it as a dinner stop and the skating would vanish.
    const rollers = venue({ name: "Roller's", menuItemCount: 82, activities: ["roller skating"] });
    const food = [venue(), venue()];
    const pool = [rollers, ...food];

    const plans = assignItineraryVenues(
      pool,
      {
        budget: 90,
        stops: 3,
        pinnedVenueNames: pool.map((r) => r.name),
        pinnedActivityVenueNames: [rollers.name],
      },
      () => 0,
    );

    expect(plans).toHaveLength(1);
    const stops = plans[0].stops;
    expect(stops).toHaveLength(3);
    const activityStops = stops.filter((s) => s.isActivity);
    expect(activityStops).toHaveLength(1);
    expect(activityStops[0].restaurant.id).toBe(rollers.id);
    // Never doubles as a food stop.
    for (const s of stops.filter((x) => !x.isActivity)) {
      expect(s.restaurant.id).not.toBe(rollers.id);
    }
  });

  it("matches a designated name variant fuzzily", () => {
    const rollers = venue({ name: "Roller's", menuItemCount: 82, activities: ["roller skating"] });
    const pool = [rollers, venue(), venue()];
    const plans = assignItineraryVenues(
      pool,
      {
        budget: 90,
        stops: 3,
        pinnedVenueNames: pool.map((r) => r.name),
        pinnedActivityVenueNames: ["Roller's Skating Harare"],
      },
      () => 0,
    );
    expect(plans[0]?.stops.filter((s) => s.isActivity).map((s) => s.restaurant.id)).toEqual([
      rollers.id,
    ]);
  });

  it("ignores a designation pointing at a tagless restaurant (model mislabel guard)", () => {
    const mislabeled = venue({ name: "Vanilla Moon", menuItemCount: 40, activities: [] });
    const pool = [mislabeled, venue(), venue()];
    const plans = assignItineraryVenues(
      pool,
      {
        budget: 90,
        stops: 3,
        pinnedVenueNames: pool.map((r) => r.name),
        pinnedActivityVenueNames: [mislabeled.name],
      },
      () => 0,
    );
    expect(plans).toHaveLength(1);
    // No activity stop conjured; the venue plans as a normal food stop.
    expect(plans[0].stops.some((s) => s.isActivity)).toBe(false);
    expect(plans[0].stops.map((s) => s.restaurant.id)).toContain(mislabeled.id);
  });
});

describe("assignItineraryVenues · restaurant-first activity venues", () => {
  /** Puttery Barn: a full restaurant menu AND a $10 putt-putt section. */
  const putteryBarn = () =>
    venue({ name: "Puttery Barn", menuItemCount: 212, activities: ["games"] });

  it("gives a restaurant-first venue BOTH the meal and the activity when it's the only pin", () => {
    const barn = putteryBarn();
    const plans = assignItineraryVenues(
      [barn],
      {
        budget: 90,
        stops: 2,
        pinnedVenueNames: [barn.name],
        pinnedActivityVenueNames: [barn.name],
      },
      () => 0,
    );

    // The old code returned [] here: the designation stripped the only venue out
    // of the food pool, so there was nothing left to plan a meal with.
    const balanced = plans.find((p) => p.variant === "balanced");
    expect(balanced?.stops).toHaveLength(2);
    expect(balanced?.stops.map((s) => s.restaurant.id)).toEqual([barn.id, barn.id]);
    expect(balanced?.stops.map((s) => s.isActivity)).toEqual([false, true]);
    // The food stop still gets a real budget; the activity stop is priced from
    // the venue's own ticket rows in selectItineraryVenues.
    expect(balanced?.stops[0].stopBudget).toBeGreaterThan(0);
    expect(balanced?.stops[1].stopBudget).toBe(0);
  });

  it("fills a role the food pool ran out for, and keeps the activity adjacent", () => {
    const barn = putteryBarn();
    const dinner = venue({ name: "Amanzi" });
    const plans = assignItineraryVenues(
      [barn, dinner],
      {
        budget: 90,
        stops: 3,
        pinnedVenueNames: [barn.name, dinner.name],
        pinnedActivityVenueNames: [barn.name],
      },
      () => 0,
    );

    const balanced = plans.find((p) => p.variant === "balanced");
    expect(balanced?.stops.map((s) => s.restaurant.id)).toEqual([dinner.id, barn.id, barn.id]);
    expect(balanced?.stops.map((s) => s.isActivity)).toEqual([false, false, true]);
  });

  it("never evicts a promised food venue to seat the dual stop", () => {
    // Two real food venues cover both food roles, so the dual venue has no gap to
    // fill and stays activity-only — pre-assigning it a role would have dropped a
    // venue the concierge actually named for dinner.
    const barn = putteryBarn();
    const food = [venue({ name: "Amanzi" }), venue({ name: "Sorrel" })];
    const plans = assignItineraryVenues(
      [barn, ...food],
      {
        budget: 90,
        stops: 3,
        pinnedVenueNames: [barn.name, ...food.map((f) => f.name)],
        pinnedActivityVenueNames: [barn.name],
      },
      () => 0,
    );

    const stops = plans.find((p) => p.variant === "balanced")!.stops;
    expect(stops.filter((s) => !s.isActivity).map((s) => s.restaurant.id).sort()).toEqual(
      food.map((f) => f.id).sort(),
    );
    expect(stops.filter((s) => s.isActivity).map((s) => s.restaurant.id)).toEqual([barn.id]);
  });

  it("keeps a menuless activity venue activity-only", () => {
    const park = venue({ name: "Haka Game Park", menuItemCount: 0, activities: ["park"] });
    const food = [venue(), venue()];
    const plans = assignItineraryVenues(
      [park, ...food],
      {
        budget: 90,
        stops: 3,
        pinnedVenueNames: [park.name, ...food.map((f) => f.name)],
        pinnedActivityVenueNames: [park.name],
      },
      () => 0,
    );
    const stops = plans.find((p) => p.variant === "balanced")!.stops;
    for (const s of stops.filter((x) => !x.isActivity)) {
      expect(s.restaurant.id).not.toBe(park.id);
    }
  });

  it("gives every variant an activity stop when only one activity venue exists", () => {
    // Previously the global `chosen` set consumed the sole activity venue in the
    // first variant, so "The Experience" and "Budget-Smart" silently lost the
    // activity the user asked for.
    const bowling = venue({ name: "Roller's", menuItemCount: 0, activities: ["bowling"] });
    const pool = [bowling, ...Array.from({ length: 8 }, () => venue())];

    const plans = assignItineraryVenues(pool, { budget: 90, stops: 3, activities: ["bowling"] }, () => 0);

    expect(plans).toHaveLength(3);
    for (const p of plans) {
      expect(p.stops.filter((s) => s.isActivity).map((s) => s.restaurant.id)).toEqual([bowling.id]);
    }
  });
});

describe("coverageNotes", () => {
  // The report that produced this: "chinese" + "movies" inside a 3 km radius,
  // where the pool holds neither. The picks were pizza and fried chicken and the
  // screen said nothing about why.
  const near = { lat: -17.83, lng: 31.05, radiusKm: 3 };

  it("says when the requested activity has no venue in range, and offers to widen", () => {
    const pool = Array.from({ length: 8 }, () => venue({ mealTypes: ["dinner"] }));
    const plans = assignItineraryVenues(pool, { budget: 60, stops: 2, activities: ["movies"] }, () => 0);

    const notes = coverageNotes(pool, { budget: 60, stops: 2, activities: ["movies"], near }, plans);

    expect(notes.some((n) => /Movies/.test(n.text) && n.fix === "widen")).toBe(true);
  });

  it("stays quiet about the activity once a route actually got one", () => {
    const cinema = venue({ menuItemCount: 0, activities: ["movies"] });
    const pool = [cinema, ...Array.from({ length: 8 }, () => venue())];
    const criteria = { budget: 60, stops: 2, activities: ["movies"] };

    const notes = coverageNotes(pool, criteria, assignItineraryVenues(pool, criteria, () => 0));

    expect(notes.some((n) => /Movies/.test(n.text))).toBe(false);
  });

  it("counts how many stops missed the cuisine, and how many kitchens existed", () => {
    const pool = [
      venue({ name: "Kow Lee", cuisines: ["chinese"] }),
      ...Array.from({ length: 8 }, () => venue({ cuisines: ["italian"] })),
    ];
    const criteria = { budget: 60, stops: 2, cuisines: ["chinese"] };

    const notes = coverageNotes(pool, criteria, assignItineraryVenues(pool, criteria, () => 0));

    // 6 food stops across 3 variants, 1 of them Chinese → 5 misses, 1 kitchen.
    expect(notes.some((n) => /Only 1 Chinese kitchen/.test(n.text) && /5 of 6 stops/.test(n.text))).toBe(true);
  });

  it("names the per-stop budget when the party total is spread thin", () => {
    const pool = Array.from({ length: 8 }, () => venue());
    const criteria = { budget: 15, stops: 2, people: 1 };

    const notes = coverageNotes(pool, criteria, assignItineraryVenues(pool, criteria, () => 0));

    expect(notes.some((n) => /\$8 a stop/.test(n.text))).toBe(true);
  });

  it("has nothing to say when everything asked for was delivered", () => {
    const pool = Array.from({ length: 8 }, () => venue({ cuisines: ["italian"] }));
    const criteria = { budget: 80, stops: 2, cuisines: ["italian"] };

    expect(coverageNotes(pool, criteria, assignItineraryVenues(pool, criteria, () => 0))).toEqual([]);
  });
});
