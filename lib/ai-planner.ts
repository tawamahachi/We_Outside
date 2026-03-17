/**
 * AI-powered date planner using Deepseek via Supabase Edge Functions.
 * Uses the recommended Harare lifestyle expert prompt with
 * financial accuracy, geographical logic, and local context.
 */

import { supabase } from './supabase';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface MealItem {
  dish: string;
  price: number;
  is_extra?: boolean;
}

export interface MealOption {
  combo_name: string;
  items: MealItem[];
  combo_total: number;
}

export interface ItineraryItem {
  time: string;
  activity: string;
  location: string;
  meal_options: MealOption[];
  estimated_cost_usd: number;
}

export interface AIPlan {
  plan_title: string;
  tagline: string;
  itinerary: ItineraryItem[];
  total_estimated_spend: number;
  pro_tip: string;
}

export interface AIPlansResponse {
  options: AIPlan[];
}



// ─── Supabase-based menu & venue context ─────────────────────────────────────

/** Fetch full menu text for a restaurant by name (for AI prompt context) */
async function getMenuContextForRestaurant(restaurantName: string): Promise<{ name: string; menu: string; address: string; category: string; rating: number | null; reviewCount: number }> {
  const { data: rest } = await supabase
    .from('restaurants')
    .select('id, name, slug')
    .ilike('name', restaurantName)
    .maybeSingle();

  if (!rest) return { name: restaurantName, menu: '', address: 'Harare', category: 'Restaurant', rating: null, reviewCount: 0 };

  const [
    { data: locData },
    { data: catsData },
    { data: itemsData }
  ] = await Promise.all([
    supabase
      .from('locations')
      .select('address, category, review_rating, review_count')
      .eq('restaurant_id', (rest as any)?.id)
      .order('review_count', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('menu_categories')
      .select('id, name, sort_order')
      .eq('restaurant_id', (rest as any)?.id)
      .order('sort_order'),
    supabase
      .from('menu_items')
      .select('name, price, category_id')
      .eq('restaurant_id', (rest as any)?.id)
  ]);

  const loc = locData as any;
  const cats = catsData as any[];
  const items = itemsData as any[];

  // Build human-readable menu text
  const catMap = new Map<string, string[]>();
  for (const c of cats ?? []) catMap.set(c.id, []);
  for (const item of items ?? []) {
    const bucket = catMap.get(item.category_id);
    if (bucket) {
      bucket.push(item.price ? `${item.name} $${item.price}` : item.name);
    }
  }

  const menuText = (cats ?? []).map(c => {
    const entries = catMap.get(c.id) ?? [];
    return `  [${c.name}]\n    ${entries.slice(0, 10).join('\n    ')}`;
  }).join('\n');

  return {
    name: (rest as any).name,
    menu: menuText,
    address: loc?.address ?? 'Harare',
    category: loc?.category ?? 'Restaurant',
    rating: loc?.review_rating ?? null,
    reviewCount: loc?.review_count ?? 0,
  };
}

async function buildVenueContext(): Promise<string> {
  // Fetch top 40 restaurants by review count for richer AI context
  const { data: restaurantsData } = await supabase
    .from('restaurant_list_view')
    .select('name, location, category, rating, review_count')
    .order('review_count', { ascending: false })
    .limit(40);

  const restaurants = restaurantsData as any[];

  if (!restaurants?.length) return 'No venue data available.';

  const blocks: string[] = [];
  // Fetch menus in parallel for the top 20
  const top = restaurants.slice(0, 20);
  const contexts = await Promise.all(top.map(r => getMenuContextForRestaurant(r.name)));

  for (const ctx of contexts) {
    blocks.push(`--- ${ctx.name} ---
Address: ${ctx.address}
Category: ${ctx.category}
Rating: ${ctx.rating ?? 'N/A'}/5 (${ctx.reviewCount} reviews)
Menu:
${ctx.menu || '  No menu data'}`);
  }

  return blocks.join('\n\n');
}

// ─── AI Planner ──────────────────────────────────────────────────────────────

export async function generateAIPlans(
  budget: number,
  vibe: string,
  location: string,
  transport: string,
  people: number = 2,
  stops: number = 2,
  cuisine?: string,
): Promise<AIPlan[]> {
  const venueContext = await buildVenueContext();

  const { data, error } = await supabase.functions.invoke('curate-vibe', {
    body: {
      action: 'generateAIPlans',
      budget,
      vibe,
      location,
      transport,
      people,
      stops,
      cuisine,
      venueContext
    }
  });

  if (error) {
    console.error('Edge function error:', error);
    throw new Error('AI service error. Please try again in a moment.');
  }

  const parsed = data?.data as AIPlansResponse;

  if (!parsed || !parsed.options || !Array.isArray(parsed.options) || parsed.options.length === 0) {
    throw new Error('AI returned empty options. Please try again.');
  }

  // Validate each plan
  for (const plan of parsed.options) {
    if (!plan.itinerary || !Array.isArray(plan.itinerary) || plan.itinerary.length === 0) {
      throw new Error('AI returned an incomplete plan. Please try again.');
    }
  }

  return parsed.options;
}

// ─── Per-Restaurant Meal Combos ──────────────────────────────────────────────

export async function generateRestaurantCombos(
  restaurantName: string,
  budget: number,
  people: number = 2,
  preselectedItems: string[] = [],
): Promise<MealOption[]> {
  // Fetch the restaurant's menu from Supabase
  const ctx = await getMenuContextForRestaurant(restaurantName);
  if (!ctx.menu.trim()) throw new Error('No menu data available for this restaurant.');

  const menuContext = ctx.menu;
  const resolvedName = ctx.name;

  const { data, error } = await supabase.functions.invoke('curate-vibe', {
    body: {
      action: 'generateRestaurantCombos',
      budget,
      people,
      resolvedName,
      menuContext,
      preselectedItems
    }
  });

  if (error) {
    console.error('Edge function error:', error);
    throw new Error('AI service error. Try again.');
  }

  const parsed = data?.data as { combos: MealOption[] };

  if (!parsed || !parsed.combos || !Array.isArray(parsed.combos) || parsed.combos.length === 0) {
    throw new Error('No combos generated. Try a higher budget.');
  }

  return parsed.combos;
}

// ─── Date Ideas from Nearby Venues ───────────────────────────────────────────

export interface DateStop {
  venue: string;
  activity: string;
  meal_options: MealOption[];
  estimated_cost_usd: number;
}

export interface DateIdea {
  idea_title: string;
  tagline: string;
  vibe: string;
  stops: DateStop[];
  total_estimated_spend: number;
  pro_tip: string;
}

/**
 * Generate date ideas using ONLY the provided nearby venues.
 * @param nearbyVenues – list of { name, type, price } objects within the user's radius
 * @param budget – hard budget cap in USD
 * @param people – number of people (default 2)
 */
export async function generateDateIdeas(
  nearbyVenues: { name: string; type: string; price: string }[],
  budget: number,
  people: number = 2,
  stops: number = 2,
): Promise<DateIdea[]> {
  if (nearbyVenues.length === 0) throw new Error('No restaurants found in your radius. Try expanding it.');

  // Build venue + menu context by fetching from Supabase in parallel
  const venueContexts = await Promise.all(
    nearbyVenues.map(v => getMenuContextForRestaurant(v.name))
  );

  const venueBlocks = nearbyVenues.map((v, i) => {
    const ctx = venueContexts[i];
    return `--- ${v.name} ---
Type: ${v.type}
Price: ${v.price}
Address: ${ctx.address}
Rating: ${ctx.rating ?? 'N/A'}/5
Menu:
${ctx.menu || '  No menu data'}`;
  }).join('\n\n');

  const { data, error } = await supabase.functions.invoke('curate-vibe', {
    body: {
      action: 'generateDateIdeas',
      budget,
      people,
      stops,
      venueBlocks
    }
  });

  if (error) {
    console.error('Edge function error:', error);
    throw new Error('AI service error. Try again.');
  }

  const parsed = data?.data as { ideas: DateIdea[] };

  if (!parsed || !parsed.ideas || !Array.isArray(parsed.ideas) || parsed.ideas.length === 0) {
    throw new Error('No date ideas generated. Try a higher budget or wider radius.');
  }

  return parsed.ideas;
}
