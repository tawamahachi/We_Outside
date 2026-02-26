import { NextResponse } from 'next/server';
import { getAllRestaurants, getRestaurantBySlug, type RestaurantListItem } from '@/lib/restaurants';
import { isValidMealCombo, getVibeScore } from '@/lib/curate-picks';

export interface MealSuggestion {
  name: string;
  price: number;
  category: string;
}

export interface MealCombo {
  id: string;
  label: string;
  emoji: string;
  meals: MealSuggestion[];
  total: number;
}

export interface PlanStop {
  name: string;
  slug: string;
  image: string;
  location: string;
  address: string;
  rating: number;
  vibe: string;
  openHours: string;
  lat: number;
  lng: number;
  costPerPerson: number;
  priceLevel: string;
  mealCombos: MealCombo[];
  mealTotal: number;       // first combo total (used for plan budget calculation)
  taxiEstimate: number;
}

export interface DatePlan {
  id: string;
  label: string;
  emoji: string;
  budget: number;
  vibe: string | null;
  totalSpend: number;
  remaining: number;
  stops: PlanStop[];
  summary: string;
}

// ─── Meal picking helpers ────────────────────────────────────────────────────

const MAIN_KEYWORDS = ['mains', 'main', 'grill', 'chicken', 'burger', 'pizza', 'pasta',
  'seafood', 'steak', 'entree', 'platters', 'wraps', 'sandwiches', 'breakfast'];
const DRINK_KEYWORDS = ['drinks', 'beverages', 'cocktails', 'beer', 'wine', 'smoothies',
  'milkshakes', 'coffees', 'coffee', 'hot drinks', 'cold drinks', 'juices', 'soft drinks'];
const DESSERT_KEYWORDS = ['dessert', 'desserts', 'sweets', 'cakes', 'ice cream'];

function parseMenuItems(detail: { menuFull: { category: string; items: string[] }[] }): MealSuggestion[] {
  const allMenuItems: MealSuggestion[] = [];
  for (const cat of detail.menuFull) {
    for (const itemLine of cat.items) {
      const priceMatch = itemLine.match(/\$(\d+(?:\.\d{1,2})?)/);
      if (priceMatch) {
        const price = parseFloat(priceMatch[1]);
        let name = itemLine
          .replace(/:\s*\$[\d,.]+(?:\s*[/|]\s*\$[\d,.]+)*/g, '')
          .replace(/\(\$[\d,.]+\)/g, '')
          .replace(/\$[\d,.]+/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (name.length > 50) name = name.substring(0, 47) + '...';
        if (name) allMenuItems.push({ name, price, category: cat.category });
      }
    }
  }
  return allMenuItems;
}

function categorise(item: MealSuggestion): 'main' | 'drink' | 'dessert' | 'side' {
  const cat = item.category.toLowerCase();
  if (MAIN_KEYWORDS.some(kw => cat.includes(kw))) return 'main';
  if (DRINK_KEYWORDS.some(kw => cat.includes(kw))) return 'drink';
  if (DESSERT_KEYWORDS.some(kw => cat.includes(kw))) return 'dessert';
  return 'side';
}

type MealStrategy = 'mid' | 'cheap' | 'splurge' | 'random';

/**
 * Generate as many distinct meal combos as possible from a restaurant's menu,
 * each fitting within the budgetForStop.
 */
function pickAllMealCombos(
  allItems: MealSuggestion[],
  budgetForStop: number,
): MealCombo[] {
  const mains = allItems.filter(m => categorise(m) === 'main' && m.price <= budgetForStop);
  const drinks = allItems.filter(m => categorise(m) === 'drink' && m.price <= budgetForStop);
  const desserts = allItems.filter(m => categorise(m) === 'dessert' && m.price <= budgetForStop);
  const sides = allItems.filter(m => categorise(m) === 'side' && m.price <= budgetForStop);

  mains.sort((a, b) => a.price - b.price);
  drinks.sort((a, b) => a.price - b.price);
  desserts.sort((a, b) => a.price - b.price);
  sides.sort((a, b) => a.price - b.price);

  const combos: MealCombo[] = [];
  const seen = new Set<string>(); // fingerprint → avoid dupes

  function addCombo(id: string, label: string, emoji: string, meals: MealSuggestion[]) {
    if (meals.length === 0) return;
    const total = meals.reduce((s, m) => s + m.price, 0);
    if (total > budgetForStop) return;
    const fp = meals.map(m => m.name + m.price).sort().join('||');
    if (seen.has(fp)) return;
    seen.add(fp);
    combos.push({ id, label, emoji, meals: [...meals], total: Math.round(total * 100) / 100 });
  }

  // Helper: pick a drink that fits remaining budget
  function bestDrink(remaining: number, pref: 'cheap' | 'mid' | 'pricey'): MealSuggestion | undefined {
    const filtered = drinks.filter(d => d.price <= remaining);
    if (filtered.length === 0) return undefined;
    if (pref === 'cheap') return filtered[0];
    if (pref === 'pricey') return filtered[filtered.length - 1];
    return filtered[Math.floor(filtered.length / 2)];
  }

  function bestDessert(remaining: number): MealSuggestion | undefined {
    return desserts.find(d => d.price <= remaining);
  }

  function bestSide(remaining: number): MealSuggestion | undefined {
    return sides.find(s => s.price <= remaining);
  }

  // ── Strategy-based combos ──────────────────────────────────────────────────

  // 1. Light Bite — cheapest main + cheapest drink
  if (mains.length > 0) {
    const m = mains[0];
    const items: MealSuggestion[] = [m];
    const d = bestDrink(budgetForStop - m.price, 'cheap');
    if (d) items.push(d);
    addCombo('light-bite', 'Light Bite', '🥗', items);
  }

  // 2. Classic Combo — mid-range main + drink + dessert
  if (mains.length > 0) {
    const m = mains.length > 2 ? mains[Math.floor(mains.length / 3)] : mains[0];
    const items: MealSuggestion[] = [m];
    let rem = budgetForStop - m.price;
    const d = bestDrink(rem, 'mid');
    if (d) { items.push(d); rem -= d.price; }
    const ds = bestDessert(rem);
    if (ds) { items.push(ds); }
    addCombo('classic', 'Classic Combo', '🍽️', items);
  }

  // 3. Treat Yourself — most expensive main that fits + nice drink
  if (mains.length > 0) {
    const m = mains[mains.length - 1];
    const items: MealSuggestion[] = [m];
    let rem = budgetForStop - m.price;
    const d = bestDrink(rem, 'pricey');
    if (d) { items.push(d); rem -= d.price; }
    const ds = bestDessert(rem);
    if (ds) items.push(ds);
    addCombo('treat', 'Treat Yourself', '✨', items);
  }

  // 4. Hearty Meal — mid main + side + drink
  if (mains.length > 0 && sides.length > 0) {
    const m = mains[Math.min(Math.floor(mains.length / 2), mains.length - 1)];
    const items: MealSuggestion[] = [m];
    let rem = budgetForStop - m.price;
    const s = bestSide(rem);
    if (s) { items.push(s); rem -= s.price; }
    const d = bestDrink(rem, 'cheap');
    if (d) items.push(d);
    addCombo('hearty', 'Hearty Meal', '🥩', items);
  }

  // 5. Sweet Tooth — main + dessert focus
  if (mains.length > 0 && desserts.length > 0) {
    const m = mains[0]; // cheap main to save room for dessert
    const items: MealSuggestion[] = [m];
    let rem = budgetForStop - m.price;
    // Pick the best dessert
    const ds = [...desserts].reverse().find(d => d.price <= rem);
    if (ds) { items.push(ds); rem -= ds.price; }
    const d = bestDrink(rem, 'cheap');
    if (d) items.push(d);
    addCombo('sweet-tooth', 'Sweet Tooth', '🍰', items);
  }

  // 6. Drinks & Bites — 2-3 drinks + a side/small
  if (drinks.length >= 2) {
    const items: MealSuggestion[] = [];
    let rem = budgetForStop;
    // Pick 2 different drinks
    const d1 = drinks[0];
    items.push(d1); rem -= d1.price;
    const d2 = drinks.find(d => d.name !== d1.name && d.price <= rem);
    if (d2) { items.push(d2); rem -= d2.price; }
    const s = bestSide(rem) || mains.find(m => m.price <= rem);
    if (s) items.push(s);
    if (items.length >= 2) addCombo('drinks-bites', 'Drinks & Bites', '🍹', items);
  }

  // 7-N. Rotate through different mains — each with a drink
  let comboIdx = 0;
  const usedMainNames = new Set<string>();
  // Mark mains already used above
  if (mains.length > 0) {
    usedMainNames.add(mains[0].name);
    if (mains.length > 2) usedMainNames.add(mains[Math.floor(mains.length / 3)].name);
    usedMainNames.add(mains[mains.length - 1].name);
    if (mains.length > 1) usedMainNames.add(mains[Math.floor(mains.length / 2)].name);
  }

  for (const m of mains) {
    if (combos.length >= 12) break;
    if (usedMainNames.has(m.name)) continue;
    usedMainNames.add(m.name);

    const items: MealSuggestion[] = [m];
    let rem = budgetForStop - m.price;
    const d = bestDrink(rem, comboIdx % 2 === 0 ? 'mid' : 'cheap');
    if (d) { items.push(d); rem -= d.price; }
    const extra = comboIdx % 2 === 0 ? bestDessert(rem) : bestSide(rem);
    if (extra) items.push(extra);

    const mainShort = m.name.length > 18 ? m.name.substring(0, 16) + '…' : m.name;
    addCombo(`pick-${comboIdx}`, mainShort, '🍴', items);
    comboIdx++;
  }

  // 8. Fallback — if nothing matched, just cheapest items
  if (combos.length === 0) {
    const cheapest = allItems
      .filter(m => m.price > 0 && m.price <= budgetForStop)
      .sort((a, b) => a.price - b.price);
    const items: MealSuggestion[] = [];
    let total = 0;
    for (const item of cheapest.slice(0, 3)) {
      if (total + item.price <= budgetForStop) { items.push(item); total += item.price; }
    }
    if (items.length > 0) {
      addCombo('fallback', 'Best We Found', '🔍', items);
    }
  }

  // ── Sound Mind validation: filter out combos that are only sides / only drinks ──
  const validCombos = combos.filter(combo => {
    const itemTypes = combo.meals.map(m => {
      const cat = categorise(m);
      return { type: cat };
    });
    return isValidMealCombo(itemTypes);
  });

  // If ALL combos were filtered out, return the originals as a graceful fallback
  return validCombos.length > 0 ? validCombos : combos;
}

// ─── Build a single plan with a given candidate ordering ─────────────────────

function buildPlan(
  candidates: RestaurantListItem[],
  budget: number,
  vibe: string | null,
  includeTaxi: boolean,
  maxStops: number,
  preferredComboIndex: number,       // which combo to use for budget calc (0=first/cheapest-feeling)
  usedSlugs: Set<string>,
): { stops: PlanStop[]; spent: number; remaining: number } {
  const taxiPerTrip = 5;
  const stops: PlanStop[] = [];
  let spent = 0;
  let remaining = budget;

  for (const candidate of candidates) {
    if (stops.length >= maxStops) break;
    if (usedSlugs.has(candidate.slug)) continue;

    const taxi = includeTaxi ? taxiPerTrip : 0;
    const detail = getRestaurantBySlug(candidate.slug);
    if (!detail) continue;

    const allMenuItems = parseMenuItems(detail);
    const stopsRemaining = maxStops - stops.length;
    const budgetForThisStop = Math.floor((remaining - taxi) / stopsRemaining);
    if (budgetForThisStop <= 0) continue;

    const mealCombos = pickAllMealCombos(allMenuItems, budgetForThisStop);
    if (mealCombos.length === 0) continue;

    // Use the preferred combo for budget calculation (clamped to available)
    const comboForBudget = mealCombos[Math.min(preferredComboIndex, mealCombos.length - 1)];
    const mealTotal = comboForBudget.total;
    const stopTotal = mealTotal + taxi;
    if (stopTotal > remaining) continue;

    stops.push({
      name: detail.name,
      slug: candidate.slug,
      image: detail.image,
      location: detail.location,
      address: detail.address,
      rating: detail.rating,
      vibe: detail.vibe,
      openHours: detail.openHours,
      lat: detail.lat,
      lng: detail.lng,
      costPerPerson: candidate.costPerPerson,
      priceLevel: detail.priceLevel,
      mealCombos,
      mealTotal,
      taxiEstimate: taxi,
    });

    spent += stopTotal;
    remaining -= stopTotal;
  }

  return { stops, spent, remaining };
}

function makeSummary(stops: PlanStop[], spent: number, remaining: number, budget: number, vibe: string | null): string {
  if (stops.length === 0) {
    return vibe
      ? `No ${vibe} spots found within your $${budget} budget. Try a higher budget or different vibe!`
      : `No spots found within your $${budget} budget. Try increasing it a bit!`;
  }
  if (stops.length === 1) {
    return `Perfect solo stop at ${stops[0].name}! You'll spend ~$${spent} and have $${remaining} left over.`;
  }
  const names = stops.map(s => s.name);
  const last = names.pop();
  return `Hit up ${names.join(', ')} then ${last}! Total ~$${spent} with $${remaining} to spare.`;
}

// ─── Main handler ────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const budget = parseInt(searchParams.get('budget') || '25', 10);
  const vibe = searchParams.get('vibe') || null;
  const includeTaxi = searchParams.get('includeTaxi') !== 'false';

  const allRestaurants = getAllRestaurants();

  // Base filter
  let baseCandidates = allRestaurants.filter(r => {
    const totalCost = r.costPerPerson + (includeTaxi ? r.estimatedTaxi : 0);
    const matchesVibe = vibe ? r.vibes.includes(vibe) : true;
    return totalCost <= budget && matchesVibe;
  });

  // Enrich candidates with vibe alignment scores for smarter ranking
  if (vibe) {
    baseCandidates = baseCandidates.map(r => ({
      ...r,
      _vibeScore: getVibeScore(r.vibes, vibe),
    })).sort((a, b) => {
      const aScore = (a as any)._vibeScore ?? 0;
      const bScore = (b as any)._vibeScore ?? 0;
      return bScore - aScore;
    });
  }

  const maxStops = budget >= 60 ? 3 : budget >= 30 ? 2 : 1;

  // Plan strategies — each produces a distinct plan
  const strategies: { id: string; label: string; emoji: string; sort: (a: RestaurantListItem, b: RestaurantListItem) => number; comboIdx: number }[] = [
    {
      id: 'top-rated',
      label: 'Top Rated',
      emoji: '⭐',
      sort: (a, b) => (b.rating - a.rating) || (a.costPerPerson - b.costPerPerson),
      comboIdx: 1, // classic combo
    },
    {
      id: 'budget-saver',
      label: 'Budget Saver',
      emoji: '💰',
      sort: (a, b) => (a.costPerPerson - b.costPerPerson) || (b.rating - a.rating),
      comboIdx: 0, // light bite (cheapest)
    },
    {
      id: 'treat-yourself',
      label: 'Treat Yourself',
      emoji: '✨',
      sort: (a, b) => (b.costPerPerson - a.costPerPerson) || (b.rating - a.rating),
      comboIdx: 2, // treat yourself combo
    },
    {
      id: 'hidden-gems',
      label: 'Hidden Gems',
      emoji: '💎',
      sort: (a, b) => {
        const aScore = a.rating * (a.trending ? 0.8 : 1.2);
        const bScore = b.rating * (b.trending ? 0.8 : 1.2);
        return bScore - aScore;
      },
      comboIdx: 1,
    },
    {
      id: 'adventure',
      label: 'Lucky Dip',
      emoji: '🎲',
      sort: () => Math.random() - 0.5,
      comboIdx: Math.floor(Math.random() * 4),
    },
  ];

  const plans: DatePlan[] = [];

  for (const strat of strategies) {
    const sorted = [...baseCandidates].sort(strat.sort);
    const { stops, spent, remaining } = buildPlan(sorted, budget, vibe, includeTaxi, maxStops, strat.comboIdx, new Set());

    if (stops.length === 0) continue;

    // Avoid duplicate plans (same first stop + same meals)
    const fingerprint = stops.map(s => s.slug).join('|');
    if (plans.some(p => p.stops.map(s => s.slug).join('|') === fingerprint)) continue;

    plans.push({
      id: strat.id,
      label: strat.label,
      emoji: strat.emoji,
      budget,
      vibe,
      totalSpend: spent,
      remaining,
      stops,
      summary: makeSummary(stops, spent, remaining, budget, vibe),
    });
  }

  // If we have very few candidates, some strategies may produce the same result.
  // Also generate "single-restaurant" plans for variety.
  if (plans.length < 3) {
    let soloIdx = 0;
    for (const candidate of baseCandidates.sort((a, b) => b.rating - a.rating)) {
      if (plans.length >= 5) break;
      const fingerprint = candidate.slug;
      if (plans.some(p => p.stops.length === 1 && p.stops[0].slug === fingerprint)) continue;

      const { stops, spent, remaining } = buildPlan([candidate], budget, vibe, includeTaxi, 1, 1, new Set());
      if (stops.length === 0) continue;

      plans.push({
        id: `solo-${soloIdx++}`,
        label: `Just ${candidate.name.length > 16 ? candidate.name.substring(0, 14) + '…' : candidate.name}`,
        emoji: '📍',
        budget,
        vibe,
        totalSpend: spent,
        remaining,
        stops,
        summary: makeSummary(stops, spent, remaining, budget, vibe),
      });
    }
  }

  // Always return at least one plan (even if empty)
  if (plans.length === 0) {
    plans.push({
      id: 'empty',
      label: 'No Results',
      emoji: '😔',
      budget,
      vibe,
      totalSpend: 0,
      remaining: budget,
      stops: [],
      summary: vibe
        ? `No ${vibe} spots found within your $${budget} budget. Try a higher budget or different vibe!`
        : `No spots found within your $${budget} budget. Try increasing it a bit!`,
    });
  }

  return NextResponse.json(plans);
}
