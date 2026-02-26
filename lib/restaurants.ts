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
          id: `${slug}-${lIdx}`,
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
