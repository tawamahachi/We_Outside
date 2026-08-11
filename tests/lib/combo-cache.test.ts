import { beforeEach, describe, expect, it, vi } from "vitest";

const { store, server, from, invoke } = vi.hoisted(() => {
  // The cache layers below (device cache, in-flight sharing, cron-warmed rows)
  // exist only on the AI path — the code planner deliberately skips all of them.
  // Hoisted so it lands before ai-planner's module-level flag read.
  vi.stubEnv("EXPO_PUBLIC_AI_PLANNER", "1");
  const server: { combos: unknown[] | null } = { combos: null };
  return {
    store: new Map<string, string>(),
    server,
    // venue_combo_cache reads are served from `server`; anything else means the
    // call fell through to a live generation.
    from: vi.fn((table: string) => {
      if (table !== "venue_combo_cache") throw new Error("network");
      const chain: Record<string, unknown> = {};
      for (const method of ["select", "eq", "ilike", "limit"]) {
        chain[method] = () => chain;
      }
      chain.maybeSingle = async () => ({
        data: server.combos ? { combos: server.combos } : null,
      });
      return chain;
    }),
    invoke: vi.fn(() => { throw new Error("network"); }),
  };
});

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (k: string) => store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => { store.set(k, v); }),
    removeItem: vi.fn(async (k: string) => { store.delete(k); }),
  },
}));

vi.mock("../../lib/supabase", () => ({ supabase: { from, functions: { invoke } } }));

import {
  edgeErrorMessage,
  generateRestaurantCombos,
  isPermanentEdgeError,
  prefetchRestaurantCombos,
} from "../../lib/ai-planner";

const CACHED = [{ combo_name: "SET A", items: [{ dish: "Pizza", price: 12 }], combo_total: 12 }];

describe("restaurant combo cache", () => {
  beforeEach(() => {
    store.clear();
    store.set("@combos_v1_Kite_50_2_", JSON.stringify({ ts: Date.now(), data: CACHED }));
    server.combos = null;
    from.mockClear();
    invoke.mockClear();
  });

  it("serves a plain request from cache without hitting the network", async () => {
    await expect(generateRestaurantCombos("Kite", 50, 2)).resolves.toEqual(CACHED);
    expect(from).not.toHaveBeenCalled();
  });

  it("ignores stale cache entries", async () => {
    store.set(
      "@combos_v1_Kite_50_2_",
      JSON.stringify({ ts: Date.now() - 25 * 60 * 60 * 1000, data: CACHED }),
    );
    await expect(generateRestaurantCombos("Kite", 50, 2)).rejects.toThrow();
    expect(from).toHaveBeenCalled();
  });

  // One name per call: two concurrent workers each re-import the AsyncStorage
  // mock, and vitest hands the second one the real module ("window is not
  // defined"). That is a test-env artifact, not app behaviour.
  it("prefetch skips cached venues and warms cold ones", async () => {
    await prefetchRestaurantCombos(["Kite"], 50, 2);
    expect(from).not.toHaveBeenCalled();
    await prefetchRestaurantCombos(["Cold Venue"], 50, 2);
    expect(from).toHaveBeenCalled();
  });

  it("uses the cron-warmed server row instead of generating", async () => {
    // Stored raw, as the model returned it: two lines of the same dish fold
    // into one qty line and the total is recomputed on read.
    server.combos = [
      {
        combo_name: "SET B",
        items: [
          { dish: "Burger", price: 8 },
          { dish: "Burger", price: 8 },
        ],
        combo_total: 99,
      },
    ];
    await expect(generateRestaurantCombos("Warm Venue", 50, 2)).resolves.toEqual([
      {
        combo_name: "SET B",
        items: [{ dish: "Burger", price: 8, qty: 2, is_extra: false }],
        combo_total: 16,
      },
    ]);
    expect(invoke).not.toHaveBeenCalled();
    // and it lands on device, so the next open needs no query at all
    expect(store.has("@combos_v1_Warm Venue_50_2_")).toBe(true);
  });

  // A spent DeepSeek balance (HTTP 402) or a tripped rate limit is the same on
  // every attempt — retrying it tripled the failing wait and the 400 storm.
  it("does not retry permanent edge failures", () => {
    expect(isPermanentEdgeError(new Error("AI provider error (HTTP 402)."))).toBe(true);
    expect(isPermanentEdgeError(new Error("AI rate limit exceeded."))).toBe(true);
    expect(isPermanentEdgeError(new Error("network"))).toBe(false);
  });

  it("reads the edge function's message out of the response body", async () => {
    const err = { message: "non-2xx status code", context: { json: async () => ({ error: "AI provider error (HTTP 402)." }) } };
    await expect(edgeErrorMessage(err)).resolves.toBe("AI provider error (HTTP 402).");
    await expect(edgeErrorMessage(new Error("boom"))).resolves.toBe("boom");
  });

  it("bypasses the cache when items are preselected", async () => {
    // Falls back to the cached combos once the network fails, but only after trying.
    await expect(generateRestaurantCombos("Kite", 50, 2, ["Pizza"])).resolves.toEqual(CACHED);
    expect(from).toHaveBeenCalled();
  });
});
