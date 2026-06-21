import { describe, expect, it } from "vitest";
import {
  HOME_VIBE_LABELS,
  VIBE_DEFS,
  VIBE_KEYS,
  VIBES_BY_CATEGORY,
  VIBE_CATEGORIES,
  isVibeKey,
  normalizeVibe,
  normalizeVibes,
  vibeLabel,
} from "../../lib/vibes";

describe("vibes · taxonomy integrity", () => {
  it("has unique, lowercase keys", () => {
    expect(new Set(VIBE_KEYS).size).toBe(VIBE_KEYS.length);
    for (const k of VIBE_KEYS) expect(k).toBe(k.toLowerCase());
  });

  it("partitions every vibe into exactly one category bucket", () => {
    const grouped = VIBE_CATEGORIES.flatMap((c) => VIBES_BY_CATEGORY[c.key]);
    expect(grouped.length).toBe(VIBE_DEFS.length);
    expect(new Set(grouped.map((v) => v.key)).size).toBe(VIBE_DEFS.length);
  });
});

describe("vibes · home filter alignment", () => {
  it("surfaces the legacy 10 home chips, in order", () => {
    expect(HOME_VIBE_LABELS).toEqual([
      "COZY", "LIVELY", "ROMANTIC", "CHAOTIC", "OUTDOOR",
      "FAMILY", "UPSCALE", "QUICK GRAB", "FINE DINING", "HIDDEN GEM",
    ]);
  });

  it("every home label is backed by a home:true definition", () => {
    const homeDefs = VIBE_DEFS.filter((v) => v.home);
    expect(homeDefs.length).toBe(HOME_VIBE_LABELS.length);
    for (const def of homeDefs) expect(HOME_VIBE_LABELS).toContain(def.label);
  });
});

describe("vibes · normalizeVibe", () => {
  it("passes canonical keys through, case/whitespace-insensitive", () => {
    expect(normalizeVibe("cozy")).toBe("cozy");
    expect(normalizeVibe("  ROMANTIC ")).toBe("romantic");
    expect(normalizeVibe("Fine Dining")).toBe("fine dining");
  });

  it("folds legacy deriveVibes synonyms onto canonical keys", () => {
    expect(normalizeVibe("garden setting")).toBe("garden");
    expect(normalizeVibe("open air")).toBe("outdoor");
    expect(normalizeVibe("quick bite")).toBe("quick grab");
    expect(normalizeVibe("family outing")).toBe("family");
  });

  it("returns null for unrecognised input", () => {
    expect(normalizeVibe("teleporting")).toBeNull();
    expect(normalizeVibe("")).toBeNull();
  });

  it("de-duplicates and drops unknowns in normalizeVibes", () => {
    expect(normalizeVibes(["cozy", "Cozy", "open air", "outdoor", "nope", null]))
      .toEqual(["cozy", "outdoor"]);
  });
});

describe("vibes · helpers", () => {
  it("vibeLabel returns the display label, or uppercased key as fallback", () => {
    expect(vibeLabel("quick grab")).toBe("QUICK GRAB");
    expect(vibeLabel("unknown vibe")).toBe("UNKNOWN VIBE");
  });

  it("isVibeKey recognises canonical keys only", () => {
    expect(isVibeKey("hidden gem")).toBe(true);
    expect(isVibeKey("garden setting")).toBe(false);
  });
});
