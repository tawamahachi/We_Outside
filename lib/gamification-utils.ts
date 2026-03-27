export function levelFloor(level: number): number {
  return Array.from({ length: Math.max(level - 1, 0) }).reduce(
    (sum: number, _, index: number) => sum + 120 + index * 60,
    0,
  );
}

export function levelRequirement(level: number): number {
  return levelFloor(level + 1);
}

export function getLevelMeta(xp: number) {
  let level = 1;
  while (xp >= levelRequirement(level)) {
    level += 1;
  }

  const floor = levelFloor(level);
  const next = levelRequirement(level);
  const progress = next === floor ? 1 : (xp - floor) / (next - floor);

  const titles = [
    "Harare Rookie",
    "Neighborhood Regular",
    "Harare Connoisseur",
    "Midnight Cartographer",
    "City Oracle",
  ];

  return {
    level,
    currentLevelFloor: floor,
    nextLevelXp: next,
    progressToNext: Math.max(0, Math.min(progress, 1)),
    title: titles[Math.min(level - 1, titles.length - 1)],
  };
}

export function computeWeekendStreak(visits: Array<{ visit_date: string }>): number {
  const weekendBuckets = new Set<string>();

  for (const visit of visits) {
    const date = new Date(visit.visit_date);
    const day = date.getDay();
    if (day !== 0 && day !== 6) continue;

    const saturday = new Date(date);
    saturday.setHours(0, 0, 0, 0);
    saturday.setDate(saturday.getDate() - (day === 0 ? 1 : 0));
    weekendBuckets.add(saturday.toISOString().slice(0, 10));
  }

  const weekends = Array.from(weekendBuckets).sort((a, b) => b.localeCompare(a));
  if (!weekends.length) return 0;

  let streak = 0;
  let previousDate: Date | null = null;

  for (const iso of weekends) {
    const current = new Date(`${iso}T00:00:00Z`);
    if (!previousDate) {
      streak += 1;
      previousDate = current;
      continue;
    }

    const diffDays = Math.round(
      (previousDate.getTime() - current.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (diffDays === 7) {
      streak += 1;
      previousDate = current;
      continue;
    }
    break;
  }

  return streak;
}
