import { describe, expect, it, vi } from "vitest";

// lib/concierge.ts pulls in RN/Expo modules at load — stub them so the pure
// normalization logic under test imports safely in the node environment.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));
vi.mock("expo-location", () => ({}));
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("@/app/onboarding", () => ({ USER_PREFS_KEY: "wo-user-prefs" }));

import { normalizeResponse } from "../../lib/concierge";

const option = (budget: number) => ({
  title: "Pub crawl starter",
  summary: "Beers at The Brahman.",
  budget,
  vibe: "LIVELY",
  location: "Borrowdale",
  cuisine: "",
  people: 4,
  stops: 1,
  transport: "Ride share",
  reason: "Cheap beers.",
});

describe("normalizeResponse budget pinning", () => {
  it("overrides a model route budget with the user's stated per-person budget", () => {
    // Bug report: user said $15/person; the model emitted the venue's ~$5/person
    // price as the route budget, producing a "$20 total" plan for 4 people.
    const res = normalizeResponse({
      reply: "Here you go",
      understanding: { budget: 15, people: 4 },
      options: [option(5)],
    });
    expect(res?.options[0].budget).toBe(15);
  });

  it("falls back to the prior understanding when the model blanks its own", () => {
    const res = normalizeResponse(
      {
        reply: "Here you go",
        understanding: { budget: null },
        options: [option(40)],
      },
      undefined,
      undefined,
      { budget: 15 },
    );
    expect(res?.options[0].budget).toBe(15);
  });

  it("keeps the model's budget when the user never stated one", () => {
    const res = normalizeResponse({
      reply: "Here you go",
      understanding: { budget: null },
      options: [option(12)],
    });
    expect(res?.options[0].budget).toBe(12);
  });
});
