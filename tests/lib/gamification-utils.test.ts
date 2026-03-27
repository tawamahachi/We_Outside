import { describe, expect, it } from "vitest";
import {
  computeWeekendStreak,
  getLevelMeta,
  levelFloor,
  levelRequirement,
} from "../../lib/gamification-utils";

describe("gamification-utils", () => {
  it("calculates level floors and thresholds", () => {
    expect(levelFloor(1)).toBe(0);
    expect(levelRequirement(1)).toBe(120);
    expect(levelFloor(3)).toBe(300);
    expect(levelRequirement(3)).toBe(540);
  });

  it("returns level metadata with bounded progress", () => {
    const meta = getLevelMeta(250);

    expect(meta.level).toBe(2);
    expect(meta.currentLevelFloor).toBe(120);
    expect(meta.nextLevelXp).toBe(300);
    expect(meta.progressToNext).toBeCloseTo(130 / 180, 5);
    expect(meta.title).toBe("Neighborhood Regular");
  });

  it("counts consecutive weekends from the most recent visit bucket", () => {
    const visits = [
      { visit_date: "2026-03-22T18:00:00Z" },
      { visit_date: "2026-03-15T12:00:00Z" },
      { visit_date: "2026-03-08T09:30:00Z" },
      { visit_date: "2026-03-01T21:00:00Z" },
    ];

    expect(computeWeekendStreak(visits)).toBe(4);
  });

  it("stops the streak when a weekend gap appears", () => {
    const visits = [
      { visit_date: "2026-03-22T18:00:00Z" },
      { visit_date: "2026-03-08T09:30:00Z" },
      { visit_date: "2026-03-01T21:00:00Z" },
    ];

    expect(computeWeekendStreak(visits)).toBe(1);
  });
});
