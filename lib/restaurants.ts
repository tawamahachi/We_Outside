/**
 * Central data layer that reads merged_harare_restaurants.json
 * and transforms it into the shapes the app expects.
 *
 * This file runs on the client — uses bundled JSON import instead of fs.
 */

import rawData from '@/data/merged_harare_restaurants.json';

// ─── Raw JSON types ──────────────────────────────────────────────────────────

interface RawLocation {
  title: string;
  category: string | null;
  address: string | null;
  open_hours: Record<string, string[]> | string | null;
  phone: string | null;
  review_count: number | null;
  review_rating: number | null;
  latitude: number | null;
  longitude: number | null;
  thumbnail: string | null;
  website: string | null;
  google_maps_link: string | null;
  about?: Array<{
    id?: string;
    name?: string;
    options?: Array<{ name: string; enabled: boolean }>;
  }> | null;
  reservations?: Array<{ link?: string; source?: string }> | null;
  order_online?: Array<{ link?: string; source?: string }> | null;
}

interface RawMenuCategory {
  category: string;
  items: string[];
  notes?: string[];
}

interface RawRestaurant {
  restaurant_name: string;
  locations: RawLocation[];
  menu_structured: RawMenuCategory[];
  menu_raw: string;
}

// ─── App-facing types ────────────────────────────────────────────────────────

export interface RestaurantListItem {
  id: string;
  name: string;
  slug: string;
  location: string;
  description: string;
  rating: number;
  priceLevel: string;
  image: string;
  trending: boolean;
  estimatedTaxi: number;
  costPerPerson: number;
  vibes: string[];
}

export interface MenuItem {
  name: string;
  price: number;
  description: string;
  type: string;
  image: string;
}

export interface LocationDetail {
  title: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  openHours: string | null;
  rating: number | null;
  reviewCount: number | null;
  category: string | null;
  website: string | null;
  thumbnail: string | null;
  googleMapsLink: string | null;
}

export interface RestaurantDetail {
  name: string;
  slug: string;
  location: string;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviews: string;
  priceLevel: string;
  vibe: string;
  vibeDescription: string;
  image: string;
  images: string[];
  costPerPerson: number;
  estimatedTaxi: number;
  openHours: string;
  vibes: string[];
  trending: boolean;
  menu: MenuItem[];
  menuFull: RawMenuCategory[];
  locations: LocationDetail[];
  about: Array<{
    id?: string;
    name?: string;
    options?: Array<{ name: string; enabled: boolean }>;
  }> | null;
}

export interface MapLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  type: string;
  price: string;
  slug: string;
}

/**
 * Haversine distance between two lat/lng points in kilometres.
 */
export function getDistanceKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Cache the data ──────────────────────────────────────────────────────────

const _data: RawRestaurant[] = rawData as unknown as RawRestaurant[];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Extract all numeric dollar prices from a text line */
function extractPrices(text: string): number[] {
  const matches = text.match(/\$\s*([\d]+(?:\.[\d]{1,2})?)/g);
  if (!matches) return [];
  return matches.map(m => parseFloat(m.replace('$', '').trim()));
}

/** Estimate average cost per person from menu items */
function estimateCostPerPerson(menu: RawMenuCategory[]): number {
  const allPrices: number[] = [];

  for (const cat of menu) {
    for (const item of cat.items) {
      const prices = extractPrices(item);
      allPrices.push(...prices);
    }
  }

  if (allPrices.length === 0) return 15; // default

  // Sort prices and take the median range items
  allPrices.sort((a, b) => a - b);
  const lower = Math.floor(allPrices.length * 0.25);
  const upper = Math.ceil(allPrices.length * 0.75);
  const midRange = allPrices.slice(lower, upper);

  if (midRange.length === 0) return 15;

  const avg = midRange.reduce((s, p) => s + p, 0) / midRange.length;

  // A single person typically orders 1-2 items
  if (avg <= 5) return Math.round(avg * 2);
  return Math.round(avg);
}

/** Derive vibe tags from category, about data, and restaurant name */
function deriveVibes(loc: RawLocation | null, name: string): string[] {
  const vibes: Set<string> = new Set();
  const lowerName = name.toLowerCase();

  // Category based
  const cat = loc?.category?.toLowerCase() ?? '';
  if (cat.includes('bar') || cat.includes('pub') || cat.includes('lounge')) vibes.add('lively');
  if (cat.includes('café') || cat.includes('cafe') || cat.includes('coffee')) vibes.add('cozy');
  if (cat.includes('fast food') || cat.includes('delivery')) vibes.add('casual');
  if (cat.includes('fine dining')) vibes.add('romantic');
  if (cat.includes('family')) vibes.add('family');
  if (cat.includes('hotel') || cat.includes('resort')) vibes.add('upscale');

  // Name based  
  if (lowerName.includes('spur') || lowerName.includes('nando')) vibes.add('family');
  if (lowerName.includes('cafe') || lowerName.includes('café') || lowerName.includes('coffee')) vibes.add('cozy');
  if (lowerName.includes('lounge') || lowerName.includes('bar') || lowerName.includes('club')) vibes.add('lively');
  if (lowerName.includes('grill') || lowerName.includes('steak') || lowerName.includes('bbq')) vibes.add('casual');
  if (lowerName.includes('garden') || lowerName.includes('terrace')) vibes.add('outdoor');

  // About data based
  if (loc?.about) {
    for (const section of loc.about) {
      const opts = section.options ?? [];
      for (const opt of opts) {
        const n = opt.name.toLowerCase();
        if (opt.enabled) {
          if (n.includes('dine-in')) vibes.add('cozy');
          if (n.includes('outdoor') || n.includes('rooftop') || n.includes('terrace')) vibes.add('outdoor');
          if (n.includes('live') || n.includes('music') || n.includes('entertainment')) vibes.add('lively');
          if (n.includes('romantic') || n.includes('intimate')) vibes.add('romantic');
          if (n.includes('family') || n.includes('kids') || n.includes('child')) vibes.add('family');
        }
      }
    }
  }

  if (vibes.size === 0) vibes.add('casual');
  return Array.from(vibes);
}

/** Format open_hours into a readable string for the primary location */
function formatOpenHours(openHours: Record<string, string[]> | string | null): string {
  if (!openHours) return 'Hours not available';
  if (typeof openHours === 'string') return openHours;

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const today = days[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];

  const todayHours = openHours[today];
  if (todayHours && todayHours.length > 0) {
    return `Today: ${todayHours.join(', ')}`;
  }

  // Fallback: show first available day's hours
  for (const day of days) {
    if (openHours[day]?.length) {
      return `${day}: ${openHours[day].join(', ')}`;
    }
  }

  return 'Hours not available';
}

function formatReviewCount(count: number | null): string {
  if (!count) return 'No reviews';
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k reviews`;
  return `${count} reviews`;
}

/** Get a placeholder image if none available */
function getImage(loc: RawLocation | null, index: number): string {
  if (loc?.thumbnail) return loc.thumbnail;
  return `https://picsum.photos/seed/${index}/400/300`;
}

/** Parse a single menu item line into a structured MenuItem */
function parseMenuItem(line: string, category: string, index: number): MenuItem {
  // Try to extract price from line like "Item Name $12.50" or "Item Name .... $12.50"
  const priceMatch = line.match(/\$\s*([\d]+(?:\.[\d]{1,2})?)/);
  const price = priceMatch ? parseFloat(priceMatch[1]) : 0;

  // Extract name: everything before the first price or dots
  let name = line;
  if (priceMatch) {
    name = line.substring(0, line.indexOf(priceMatch[0])).trim();
  }
  // Clean up dots/dashes used as separators
  name = name.replace(/[.·]{2,}/g, '').replace(/-{2,}/g, '').trim();
  if (!name) name = line.trim();

  // Determine type based on category
  const catLower = category.toLowerCase();
  let type = 'main';
  if (catLower.includes('drink') || catLower.includes('beverage') || catLower.includes('juice') || catLower.includes('cocktail') || catLower.includes('wine') || catLower.includes('beer') || catLower.includes('coffee') || catLower.includes('tea') || catLower.includes('milkshake') || catLower.includes('smoothie') || catLower.includes('cold drink') || catLower.includes('hot drink') || catLower.includes('soft drink')) {
    type = 'drink';
  } else if (catLower.includes('dessert') || catLower.includes('sweet') || catLower.includes('cake') || catLower.includes('ice cream')) {
    type = 'dessert';
  } else if (catLower.includes('side') || catLower.includes('extra') || catLower.includes('add')) {
    type = 'side';
  } else if (catLower.includes('starter') || catLower.includes('appetizer') || catLower.includes('salad') || catLower.includes('soup')) {
    type = 'starter';
  }

  return {
    name,
    price,
    description: category,
    type,
    image: `https://picsum.photos/seed/menu-${index}/200/200`,
  };
}

// ─── Public API ──────────────────────────────────────────────────────────────

/** Get the flat list for the home page / listing API */
export function getAllRestaurants(): RestaurantListItem[] {
  return _data.map((r, i) => {
    const primaryLoc = r.locations?.[0] ?? null;
    const slug = slugify(r.restaurant_name);
    const vibes = deriveVibes(primaryLoc, r.restaurant_name);
    const costPerPerson = estimateCostPerPerson(r.menu_structured ?? []);

    return {
      id: `r-${i}`,
      name: r.restaurant_name,
      slug,
      location: primaryLoc?.address ?? primaryLoc?.title ?? 'Harare',
      description: primaryLoc?.category ?? 'Restaurant',
      rating: primaryLoc?.review_rating ?? 4.0,
      priceLevel: costPerPerson <= 8 ? '$' : costPerPerson <= 15 ? '$$' : '$$$',
      image: getImage(primaryLoc, i),
      trending: (primaryLoc?.review_count ?? 0) > 100,
      estimatedTaxi: Math.round(3 + Math.random() * 7),
      costPerPerson,
      vibes,
    };
  });
}

/** Get detailed data for a single restaurant by slug */
export function getRestaurantBySlug(slug: string): RestaurantDetail | null {
  const idx = _data.findIndex(r => slugify(r.restaurant_name) === slug);
  if (idx === -1) return null;

  const r = _data[idx];
  const primaryLoc = r.locations?.[0] ?? null;
  const vibes = deriveVibes(primaryLoc, r.restaurant_name);
  const costPerPerson = estimateCostPerPerson(r.menu_structured ?? []);

  // Parse menu items
  const menu: MenuItem[] = [];
  let menuIdx = 0;
  for (const cat of (r.menu_structured ?? [])) {
    for (const item of cat.items) {
      menu.push(parseMenuItem(item, cat.category, menuIdx++));
    }
  }

  // Map locations
  const locations: LocationDetail[] = (r.locations ?? []).map(loc => ({
    title: loc.title,
    address: loc.address ?? '',
    lat: loc.latitude,
    lng: loc.longitude,
    phone: loc.phone,
    openHours: formatOpenHours(loc.open_hours),
    rating: loc.review_rating,
    reviewCount: loc.review_count,
    category: loc.category,
    website: loc.website,
    thumbnail: loc.thumbnail,
    googleMapsLink: loc.google_maps_link,
  }));

  // Collect all images
  const images = r.locations
    .filter(l => l.thumbnail)
    .map(l => l.thumbnail as string);
  if (images.length === 0) {
    images.push(`https://picsum.photos/seed/${idx}/800/600`);
  }

  return {
    name: r.restaurant_name,
    slug: slugify(r.restaurant_name),
    location: primaryLoc?.address ?? primaryLoc?.title ?? 'Harare',
    address: primaryLoc?.address ?? '',
    lat: primaryLoc?.latitude ?? -17.8292,
    lng: primaryLoc?.longitude ?? 31.0522,
    rating: primaryLoc?.review_rating ?? 4.0,
    reviews: formatReviewCount(primaryLoc?.review_count ?? null),
    priceLevel: costPerPerson <= 8 ? '$' : costPerPerson <= 15 ? '$$' : '$$$',
    vibe: vibes[0] ?? 'casual',
    vibeDescription: `A ${vibes.join(' & ')} spot in Harare`,
    image: getImage(primaryLoc, idx),
    images,
    costPerPerson,
    estimatedTaxi: Math.round(3 + Math.random() * 7),
    openHours: formatOpenHours(primaryLoc?.open_hours ?? null),
    vibes,
    trending: (primaryLoc?.review_count ?? 0) > 100,
    menu,
    menuFull: r.menu_structured ?? [],
    locations,
    about: primaryLoc?.about ?? null,
  };
}

/** Get all locations with coordinates for the interactive map */
export function getMapLocations(): MapLocation[] {
  const results: MapLocation[] = [];

  _data.forEach((r, rIdx) => {
    const slug = slugify(r.restaurant_name);
    const costPerPerson = estimateCostPerPerson(r.menu_structured ?? []);
    const price = costPerPerson <= 8 ? '$' : costPerPerson <= 15 ? '$$' : '$$$';

    r.locations.forEach((loc, lIdx) => {
      if (loc.latitude != null && loc.longitude != null) {
        results.push({
          id: `${slug}-${rIdx}-${lIdx}`,
          name: loc.title || r.restaurant_name,
          lat: loc.latitude,
          lng: loc.longitude,
          type: loc.category ?? 'Restaurant',
          price,
          slug,
        });
      }
    });
  });

  return results;
}

// ─── Date Plan Types & Logic ──────────────────────────────────────────────────

export interface PlanMenuItem {
  name: string;
  price: number;
  type: string;
}

export interface MealSet {
  label: string;        // e.g. "Set A", "Set B"
  items: PlanMenuItem[];
  total: number;
}

export interface PlanStop {
  stopNumber: number;
  role: 'cafe' | 'lunch' | 'dinner' | 'drinks' | 'dessert';
  roleLabel: string;
  restaurant: RestaurantListItem;
  mealSets: MealSet[];
}

// Stop definitions for the date flow
const STOP_DEFS: Array<{
  role: PlanStop['role'];
  label: string;
  budgetPct: number;
}> = [
  { role: 'cafe',    label: '☕ Café & Starters',    budgetPct: 0.15 },
  { role: 'lunch',   label: '🥗 Light Bites',        budgetPct: 0.20 },
  { role: 'dinner',  label: '🍽️ Main Dinner',        budgetPct: 0.30 },
  { role: 'drinks',  label: '🍹 Drinks & Vibes',     budgetPct: 0.15 },
  { role: 'dessert', label: '🍰 Dessert Spot',        budgetPct: 0.20 },
];

const SET_LABELS = ['Set A', 'Set B', 'Set C'];

/**
 * Builds a curated date plan with up to 5 stops.
 * Each stop shows 3 meal-set options, each a balanced combo fitting the budget.
 */
export function getPlanStops(budget: number, vibe: string): PlanStop[] {
  let pool = getAllRestaurants();
  if (vibe) {
    const vibePool = pool.filter(r => r.vibes.includes(vibe));
    if (vibePool.length >= 5) pool = vibePool;
  }
  pool.sort((a, b) => b.rating - a.rating);

  /** Parse all priced menu items for a restaurant */
  function getAllMenuItems(restaurant: RestaurantListItem): PlanMenuItem[] {
    const raw = _data.find(d => d.restaurant_name === restaurant.name);
    if (!raw?.menu_structured?.length) return [];
    const items: PlanMenuItem[] = [];
    let idx = 0;
    for (const cat of raw.menu_structured) {
      for (const line of cat.items) {
        const parsed = parseMenuItem(line, cat.category, idx++);
        if (parsed.name.length > 2 && parsed.price > 0) {
          items.push({ name: parsed.name, price: parsed.price, type: parsed.type });
        }
      }
    }
    return items;
  }

  /**
   * Build a single balanced meal combo from available items.
   * Always: 1 main/food + 1 starter/side + 1 drink, fitting within stopBudget.
   * `exclude` names already used in previous sets to avoid duplicates across sets.
   */
  function buildMealCombo(
    allItems: PlanMenuItem[],
    stopBudget: number,
    exclude: Set<string>,
  ): PlanMenuItem[] | null {
    const mains    = allItems.filter(i => i.type === 'main' && !exclude.has(i.name));
    const starters = allItems.filter(i => (i.type === 'starter' || i.type === 'side') && !exclude.has(i.name));
    const drinks   = allItems.filter(i => i.type === 'drink' && !exclude.has(i.name));
    const desserts = allItems.filter(i => i.type === 'dessert' && !exclude.has(i.name));
    const food     = allItems.filter(i => i.type !== 'drink' && !exclude.has(i.name));

    // Pick a main (required)
    let mainPick: PlanMenuItem | null = null;
    for (const m of mains) {
      if (m.price <= stopBudget) { mainPick = m; break; }
    }
    // Fallback: most expensive non-drink food item
    if (!mainPick) {
      const sorted = food.sort((a, b) => b.price - a.price);
      if (sorted.length > 0 && sorted[0].price <= stopBudget) mainPick = sorted[0];
      else if (sorted.length > 0) mainPick = sorted[0];
    }
    if (!mainPick) return null;

    const remaining = stopBudget - mainPick.price;
    const combo: PlanMenuItem[] = [mainPick];

    // Pick a starter/side that fits
    const sideOptions = starters.filter(s => s.name !== mainPick!.name);
    let sidePick: PlanMenuItem | null = null;
    for (const s of sideOptions) {
      if (s.price <= Math.max(remaining, 5)) { sidePick = s; break; }
    }
    // Fallback: dessert or another main
    if (!sidePick) {
      for (const d of desserts) {
        if (d.name !== mainPick.name) { sidePick = d; break; }
      }
    }
    if (!sidePick) {
      for (const m of mains) {
        if (m.name !== mainPick.name && !exclude.has(m.name)) { sidePick = m; break; }
      }
    }
    if (sidePick) combo.push(sidePick);

    // Pick a drink that fits
    const drinkBudget = stopBudget - combo.reduce((s, i) => s + i.price, 0);
    let drinkPick: PlanMenuItem | null = null;
    for (const d of drinks) {
      if (d.price <= Math.max(drinkBudget, 5)) { drinkPick = d; break; }
    }
    if (drinkPick) combo.push(drinkPick);

    // Ensure at least 2 items
    if (combo.length < 2) return null;

    return combo;
  }

  /** Build 3 distinct meal sets for a restaurant within budget */
  function buildMealSets(restaurant: RestaurantListItem, stopBudget: number): MealSet[] {
    const allItems = getAllMenuItems(restaurant);
    if (allItems.length === 0) return [];

    const sets: MealSet[] = [];
    const usedMains = new Set<string>();

    for (let s = 0; s < 3; s++) {
      const combo = buildMealCombo(allItems, stopBudget, usedMains);
      if (!combo) break;

      // Mark the main dish as used so next set picks a different one
      if (combo[0]) usedMains.add(combo[0].name);

      const total = combo.reduce((sum, i) => sum + i.price, 0);
      sets.push({
        label: SET_LABELS[s],
        items: combo,
        total,
      });
    }

    return sets;
  }

  // Pick restaurants for each stop
  const chosen: string[] = [];
  const stops: PlanStop[] = [];

  for (const def of STOP_DEFS) {
    const stopBudget = Math.round(budget * def.budgetPct);

    let restaurant: RestaurantListItem | null = null;
    const withinBudget = pool.filter(r => r.costPerPerson <= Math.max(stopBudget, 10) && !chosen.includes(r.id));
    if (withinBudget.length > 0) {
      restaurant = withinBudget[0];
    } else {
      const any = pool.filter(r => !chosen.includes(r.id));
      if (any.length > 0) restaurant = any[0];
    }
    if (!restaurant) continue;
    chosen.push(restaurant.id);

    const mealSets = buildMealSets(restaurant, stopBudget);

    stops.push({
      stopNumber: stops.length + 1,
      role: def.role,
      roleLabel: def.label,
      restaurant,
      mealSets,
    });
  }

  return stops;
}
