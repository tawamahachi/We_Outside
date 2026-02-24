/**
 * Central data layer that reads merged_harare_restaurants.json
 * and transforms it into the shapes the app expects.
 *
 * This file runs server-side only (used by API routes).
 */

import fs from 'fs';
import path from 'path';

// ─── Raw JSON types ──────────────────────────────────────────────────────────

interface RawLocation {
  title: string;
  category: string | null;
  address: string | null;
  open_hours: Record<string, string[]> | string | null;
  phone: string | null;
  review_count: number | null;
  review_rating: number | null;
  reviews_per_rating: Record<string, number> | null;
  latitude: number | null;
  longitude: number | null;
  price_range: string | null;
  thumbnail: string | null;
  website: string | null;
  images: Array<{ title?: string; image?: string }> | null;
  about: Array<{ id?: string; name?: string; options?: Array<{ name: string; enabled: boolean }> }> | null;
  user_reviews: Array<{ Name?: string; Rating?: number; Description?: string }> | null;
  complete_address: { borough?: string; street?: string; city?: string; country?: string } | null;
  status: string | null;
  link: string | null;
  popular_times: Record<string, Record<string, number>> | null;
  reservations: Array<{ link?: string; source?: string }> | null;
  order_online: Array<{ link?: string; source?: string }> | null;
  [key: string]: unknown;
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
  openHours: string;
  contact: string;
  website: string | null;
  menuHighlights: MenuItem[];
  menuFull: RawMenuCategory[];
  menuRaw: string;
  locations: LocationDetail[];
  userReviews: Array<{ name: string; rating: number; text: string }>;
  reviewsPerRating: Record<string, number> | null;
  about: Array<{ id?: string; name?: string; options?: Array<{ name: string; enabled: boolean }> }> | null;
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

// ─── Load & cache the JSON once ──────────────────────────────────────────────

let _cache: RawRestaurant[] | null = null;

function loadRawData(): RawRestaurant[] {
  if (_cache) return _cache;
  const filePath = path.join(process.cwd(), 'merged_harare_restaurants.json');
  const raw = fs.readFileSync(filePath, 'utf-8');
  _cache = JSON.parse(raw) as RawRestaurant[];
  return _cache;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/&/g, 'and')
    .replace(/é|è|ê/g, 'e')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Extract all numeric dollar prices from a text line */
function extractPrices(text: string): number[] {
  const matches = text.matchAll(/\$(\d+(?:\.\d{1,2})?)/g);
  return Array.from(matches, m => parseFloat(m[1]));
}

/** Estimate average cost per person from menu items */
function estimateCostPerPerson(menu: RawMenuCategory[]): number {
  const mainCategories = ['mains', 'main', 'grill', 'chicken', 'burger', 'pizza', 'pasta', 'seafood', 'steak', 'entree'];
  
  const mainPrices: number[] = [];
  const allPrices: number[] = [];

  for (const cat of menu) {
    const catLower = cat.category.toLowerCase();
    const isMain = mainCategories.some(kw => catLower.includes(kw));
    
    for (const item of cat.items) {
      const prices = extractPrices(item);
      if (prices.length > 0) {
        const medianPrice = prices[Math.floor(prices.length / 2)];
        allPrices.push(medianPrice);
        if (isMain) {
          mainPrices.push(medianPrice);
        }
      }
    }
  }

  // Use main course prices if available, otherwise all prices
  const pricesToUse = mainPrices.length >= 3 ? mainPrices : allPrices;
  if (pricesToUse.length === 0) return 15; // default fallback

  const avg = pricesToUse.reduce((a, b) => a + b, 0) / pricesToUse.length;
  return Math.round(avg);
}

/** Derive vibe tags from category, about data, and restaurant name */
function deriveVibes(loc: RawLocation | null, name: string): string[] {
  const vibes: Set<string> = new Set();
  const nameLower = name.toLowerCase();
  
  // From category
  const cat = loc?.category?.toLowerCase() || '';
  if (cat.includes('bar') || cat.includes('pub')) vibes.add('Lively');
  if (cat.includes('cafe') || cat.includes('coffee')) vibes.add('Cozy');
  if (cat.includes('bistro') || cat.includes('fine')) vibes.add('Fine Dining');
  if (cat.includes('grill') || cat.includes('barbecue')) vibes.add('Casual');
  if (cat.includes('family')) vibes.add('Casual');
  if (cat.includes('thai') || cat.includes('greek') || cat.includes('chinese') || cat.includes('asian')) vibes.add('Fine Dining');
  if (cat.includes('tapas')) vibes.add('Trendy');
  if (cat.includes('takeout') || cat.includes('fast food')) vibes.add('Casual');

  // From about options (outdoor seating, etc.)
  if (loc?.about) {
    for (const section of loc.about) {
      if (section.options) {
        for (const opt of section.options) {
          if (opt.enabled) {
            if (opt.name?.toLowerCase().includes('outdoor')) vibes.add('Outdoor');
            if (opt.name?.toLowerCase().includes('live') || opt.name?.toLowerCase().includes('music')) vibes.add('Live Music');
          }
        }
      }
    }
  }

  // From name heuristics
  if (nameLower.includes('lounge') || nameLower.includes('cocktail')) vibes.add('Lively');
  if (nameLower.includes('garden') || nameLower.includes('forest') || nameLower.includes('farm')) vibes.add('Outdoor');
  if (nameLower.includes('bistro') || nameLower.includes('ristorante')) vibes.add('Fine Dining');
  if (nameLower.includes('bubble tea') || nameLower.includes('boba')) vibes.add('Trendy');
  if (nameLower.includes('bar')) vibes.add('Lively');
  if (nameLower.includes('cafe') || nameLower.includes('café')) vibes.add('Cozy');
  if (nameLower.includes('kitchen')) vibes.add('Casual');

  // Ensure at least one vibe
  if (vibes.size === 0) vibes.add('Casual');

  return Array.from(vibes);
}

/** Format open_hours into a readable string for the primary location */
function formatOpenHours(openHours: Record<string, string[]> | string | null): string {
  if (!openHours) return 'Hours not available';
  if (typeof openHours === 'string') return openHours;

  // Get today's day name
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const today = days[new Date().getDay()];
  
  if (openHours[today] && openHours[today].length > 0) {
    return openHours[today].join(', ');
  }
  
  // Fallback: show first available day's hours
  for (const day of days) {
    if (openHours[day] && openHours[day].length > 0) {
      return openHours[day].join(', ');
    }
  }
  return 'Hours not available';
}

function formatReviewCount(count: number | null): string {
  if (!count) return '0';
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return count.toString();
}

/** Get a placeholder image if none available */
function getImage(loc: RawLocation | null, index: number): string {
  if (loc?.thumbnail) return loc.thumbnail;
  if (loc?.images && loc.images.length > 0 && loc.images[0].image) return loc.images[0].image;
  return `https://picsum.photos/800/600?random=${index + 100}`;
}

/** Parse a single menu item line into a structured MenuItem */
function parseMenuItem(line: string, category: string, index: number): MenuItem {
  // Try to extract name and price from "Name: $Price" or "Name ($Price)" patterns
  const prices = extractPrices(line);
  const price = prices.length > 0 ? prices[0] : 0;
  
  // Remove price patterns to get name
  let name = line
    .replace(/:\s*\$[\d,.]+(?:\s*[/|]\s*\$[\d,.]+)*/g, '')
    .replace(/\(\$[\d,.]+\)/g, '')
    .replace(/\$[\d,.]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  
  // If name is empty after cleanup, use the full line
  if (!name) name = line;
  
  // Truncate very long names
  if (name.length > 60) name = name.substring(0, 57) + '...';

  return {
    name,
    price,
    description: line, // Keep the full original line as description
    type: category,
    image: `https://picsum.photos/200/200?random=${index + 200}`,
  };
}

// ─── Public API ──────────────────────────────────────────────────────────────

/** Get the flat list for the home page / listing API */
export function getAllRestaurants(): RestaurantListItem[] {
  const raw = loadRawData();
  
  // Track used slugs to avoid duplicates
  const usedSlugs = new Set<string>();
  
  return raw.map((r, idx) => {
    let baseSlug = slugify(r.restaurant_name);
    // Handle duplicate restaurant names (e.g., two "The Village Greek")
    if (usedSlugs.has(baseSlug)) {
      baseSlug = `${baseSlug}-${idx}`;
    }
    usedSlugs.add(baseSlug);

    const primaryLoc = r.locations.length > 0 ? r.locations[0] : null;
    
    // Determine location description
    let locationStr = 'Harare';
    if (primaryLoc?.address) {
      locationStr = primaryLoc.address;
    } else if (primaryLoc?.complete_address) {
      const ca = primaryLoc.complete_address;
      locationStr = [ca.street, ca.borough, ca.city].filter(Boolean).join(', ') || 'Harare';
    }

    const rating = primaryLoc?.review_rating || 0;
    const reviewCount = primaryLoc?.review_count || 0;

    return {
      id: baseSlug,
      name: r.restaurant_name,
      slug: baseSlug,
      location: locationStr,
      description: primaryLoc?.category || 'Restaurant',
      rating: rating,
      priceLevel: primaryLoc?.price_range || '$$',
      image: getImage(primaryLoc, idx),
      trending: reviewCount > 500,
      estimatedTaxi: 5,
      costPerPerson: estimateCostPerPerson(r.menu_structured),
      vibes: deriveVibes(primaryLoc, r.restaurant_name),
    };
  });
}

/** Get detailed data for a single restaurant by slug */
export function getRestaurantBySlug(slug: string): RestaurantDetail | null {
  const raw = loadRawData();
  const usedSlugs = new Map<string, number>();
  
  // Build slug → index mapping (same logic as getAllRestaurants)
  for (let idx = 0; idx < raw.length; idx++) {
    let baseSlug = slugify(raw[idx].restaurant_name);
    if (usedSlugs.has(baseSlug)) {
      baseSlug = `${baseSlug}-${idx}`;
    }
    usedSlugs.set(baseSlug, idx);
  }

  const idx = usedSlugs.get(slug);
  if (idx === undefined) return null;

  const r = raw[idx];
  const primaryLoc = r.locations.length > 0 ? r.locations[0] : null;

  // Build location string
  let locationStr = 'Harare';
  let addressStr = 'Harare, Zimbabwe';
  if (primaryLoc?.address) {
    locationStr = primaryLoc.address;
    addressStr = primaryLoc.address;
  }
  if (primaryLoc?.complete_address) {
    const ca = primaryLoc.complete_address;
    addressStr = [ca.street, ca.borough, ca.city, ca.country].filter(Boolean).join(', ') || addressStr;
  }

  // Build menu highlights: pick first ~6 priced items from different categories
  const highlights: MenuItem[] = [];
  let itemIndex = 0;
  for (const cat of r.menu_structured) {
    if (highlights.length >= 6) break;
    for (const item of cat.items) {
      if (highlights.length >= 6) break;
      const prices = extractPrices(item);
      if (prices.length > 0) {
        highlights.push(parseMenuItem(item, cat.category, itemIndex++));
      }
    }
  }

  // Build per-location details
  const locationDetails: LocationDetail[] = r.locations.map(loc => ({
    title: loc.title,
    address: loc.address || 'Address not available',
    lat: loc.latitude || null,
    lng: loc.longitude || null,
    phone: loc.phone || null,
    openHours: formatOpenHours(loc.open_hours as Record<string, string[]> | string | null),
    rating: loc.review_rating || null,
    reviewCount: loc.review_count || null,
    category: loc.category || null,
    website: loc.website || null,
    thumbnail: loc.thumbnail || null,
    googleMapsLink: loc.link || null,
  }));

  // Build user reviews
  const userReviews: Array<{ name: string; rating: number; text: string }> = [];
  if (primaryLoc?.user_reviews && Array.isArray(primaryLoc.user_reviews)) {
    for (const rev of primaryLoc.user_reviews) {
      if (rev.Name && rev.Description) {
        userReviews.push({
          name: rev.Name,
          rating: rev.Rating || 5,
          text: rev.Description,
        });
      }
    }
  }

  const vibes = deriveVibes(primaryLoc, r.restaurant_name);

  return {
    name: r.restaurant_name,
    slug,
    location: locationStr,
    address: addressStr,
    lat: primaryLoc?.latitude || -17.8216,
    lng: primaryLoc?.longitude || 31.0492,
    rating: primaryLoc?.review_rating || 0,
    reviews: formatReviewCount(primaryLoc?.review_count || null),
    priceLevel: primaryLoc?.price_range || '$$',
    vibe: vibes[0] || 'Casual',
    vibeDescription: `${primaryLoc?.category || 'Restaurant'} — ${vibes.join(', ')}`,
    image: getImage(primaryLoc, idx),
    openHours: formatOpenHours(primaryLoc?.open_hours as Record<string, string[]> | string | null),
    contact: primaryLoc?.phone || 'Not available',
    website: primaryLoc?.website || null,
    menuHighlights: highlights,
    menuFull: r.menu_structured,
    menuRaw: r.menu_raw,
    locations: locationDetails,
    userReviews,
    reviewsPerRating: (primaryLoc?.reviews_per_rating as Record<string, number>) || null,
    about: (primaryLoc?.about as RestaurantDetail['about']) || null,
  };
}

/** Get all locations with coordinates for the interactive map */
export function getMapLocations(): MapLocation[] {
  const raw = loadRawData();
  const results: MapLocation[] = [];
  const usedSlugs = new Set<string>();
  let counter = 0;

  for (let idx = 0; idx < raw.length; idx++) {
    const r = raw[idx];
    let baseSlug = slugify(r.restaurant_name);
    if (usedSlugs.has(baseSlug)) {
      baseSlug = `${baseSlug}-${idx}`;
    }
    usedSlugs.add(baseSlug);

    for (const loc of r.locations) {
      if (loc.latitude && loc.longitude) {
        results.push({
          id: `loc-${counter++}`,
          name: loc.title || r.restaurant_name,
          lat: loc.latitude,
          lng: loc.longitude,
          type: loc.category?.toLowerCase() || 'restaurant',
          price: loc.price_range || '$$',
          slug: baseSlug,
        });
      }
    }
  }

  return results;
}
