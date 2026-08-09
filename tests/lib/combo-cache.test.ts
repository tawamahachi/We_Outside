import { beforeEach, describe, expect, it, vi } from "vitest";

const { store, from } = vi.hoisted(() => ({
  store: new Map<string, string>(),
  // Any supabase touch means the combo call went to the network.
  from: vi.fn(() => { throw new Error("network"); }),
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (k: string) => store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => { store.set(k, v); }),
    removeItem: vi.fn(async (k: string) => { store.delete(k); }),
  },
}));

vi.mock("../../lib/supabase", () => ({ supabase: { from, functions: { invoke: vi.fn() } } }));

import { generateRestaurantCombos } from "../../lib/ai-planner";

const CACHED = [{ combo_name: "SET A", items: [{ dish: "Pizza", price: 12 }], combo_total: 12 }];

describe("restaurant combo cache", () => {
  beforeEach(() => {
    store.clear();
    store.set("@combos_v1_Kite_50_2_", JSON.stringify({ ts: Date.now(), data: CACHED }));
    from.mockClear();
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

  it("bypasses the cache when items are preselected", async () => {
    // Falls back to the cached combos once the network fails, but only after trying.
    await expect(generateRestaurantCombos("Kite", 50, 2, ["Pizza"])).resolves.toEqual(CACHED);
    expect(from).toHaveBeenCalled();
  });
});
