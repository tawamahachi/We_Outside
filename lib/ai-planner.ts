/**
 * AI-powered date planner using Gemini.
 * Uses the recommended Harare lifestyle expert prompt with
 * financial accuracy, geographical logic, and local context.
 */

import { GoogleGenAI } from '@google/genai';
import { getAllRestaurants, type RestaurantListItem } from './restaurants';
import rawData from '@/data/merged_harare_restaurants.json';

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

// ─── API Key ─────────────────────────────────────────────────────────────────

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ─── Menu & venue context extraction ─────────────────────────────────────────

interface RawMenuCategory {
  category: string;
  items: string[];
}

interface RawLocation {
  title: string;
  address: string | null;
  category: string | null;
  review_rating: number | null;
  review_count: number | null;
  latitude: number | null;
  longitude: number | null;
}

interface RawRestaurant {
  restaurant_name: string;
  locations: RawLocation[];
  menu_structured: RawMenuCategory[];
}

const _raw: RawRestaurant[] = rawData as unknown as RawRestaurant[];

function buildVenueContext(): string {
  const venues = _raw.slice(0, 20).map((r) => {
    const loc = r.locations?.[0];
    const menuPreview = (r.menu_structured ?? [])
      .slice(0, 6)
      .map(cat => {
        const items = cat.items.slice(0, 8).join('\n    ');
        return `  [${cat.category}]\n    ${items}`;
      })
      .join('\n');

    return `--- ${r.restaurant_name} ---
Address: ${loc?.address ?? 'Harare'}
Category: ${loc?.category ?? 'Restaurant'}
Rating: ${loc?.review_rating ?? 'N/A'}/5 (${loc?.review_count ?? 0} reviews)
Menu:
${menuPreview || '  No menu data'}`;
  });

  return venues.join('\n\n');
}

// ─── AI Planner ──────────────────────────────────────────────────────────────

export async function generateAIPlans(
  budget: number,
  vibe: string,
  location: string,
  transport: string,
  people: number = 2,
  stops: number = 2,
): Promise<AIPlan[]> {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('Gemini API key not found. Please set EXPO_PUBLIC_GEMINI_API_KEY in your .env.local file.');

  const venueContext = buildVenueContext();
  const peopleLabel = people === 1 ? '1 person' : `${people} people`;

  const prompt = `You are an EXECUTIVE MENU DESIGNER and local lifestyle curator in Harare, Zimbabwe — the kind who architects tasting menus for luxury restaurants. Create 3 DISTINCT date plan options that showcase your mastery of flavour pairing, course progression, and value extraction.

Your culinary philosophy:
- Every meal tells a STORY through course progression: light → rich, subtle → bold, cold → warm
- Flavour PAIRING is non-negotiable: balance textures (crispy vs creamy), temperatures, protein/starch/veg, and sauce variety
- Each combo should read like a curated TASTING MENU, not a random order
- Consider the FLOW across stops: what you eat at stop 1 should complement stop 2, not repeat it
- Drinks must MATCH the food: pair bold mains with refreshing drinks, desserts with coffee/tea

Constraints:
- Budget: $${budget} USD total for ${peopleLabel} (HARD cap, include 15% tip)
- People: ${people}
- Stops: exactly ${stops} per plan
- Area: ${location || 'Any area in Harare'}
- Vibe: ${vibe || 'Relaxed'}
- Transport: ${transport || 'Own car'}

REAL venues (ONLY use these):

${venueContext}

MENU DESIGN RULES:
1. Budget is a HARD cap — include transport, tips (15%), all costs for ${peopleLabel}.
2. Keep venues within 15 min of each other.
3. Activity text must be SHORT (1-2 sentences max). No essays.
4. For EACH stop, design 2-3 meal_options — each a DISTINCT dining concept:
   • "Tasting Flight" — small plates / starters to share, maximise variety
   • "Signature Course" — the restaurant's hero dish with proper sides & a drink
   • "The Full Experience" — starter → main → dessert/drink, proper course flow
   • "Budget Smart" — best value combination without sacrificing quality
   • "Sharing Feast" — communal plates designed for the table
5. Use REAL dish names and prices from the menus above. Parse prices carefully.
6. Within each combo, PAIR dishes intentionally: consider protein + starch balance, complementary sauces, and drink matching.
7. Allocate budget INTELLIGENTLY across stops — build anticipation, don't front-load.
8. Each plan must feel DIFFERENT: vary the venues, cuisines, and vibe.${people === 1 ? ' Tailor for solo dining — cozy, solo-friendly spots.' : ''}
9. estimated_cost_usd for each stop = the CHEAPEST combo option (user picks which combo).
10. DRINK RULE — CRITICAL:
    - Every combo MUST include at least one drink.
    - If the budget can afford a drink, include it in the combo normally (is_extra: false).
    - If the budget is too tight for a proper drink, STILL suggest the best-matching drink but mark it with "is_extra": true. The combo_total should reflect ONLY the non-extra items. The extra drink is a recommendation the user can optionally add.
    - Extra suggestions (is_extra: true items) must cost at most 40% of the total budget ($${Math.round(budget * 0.4)}).
    - In the items array, set "is_extra": false for normal items (or omit the field), and "is_extra": true for over-budget drink suggestions.

Respond with ONLY valid JSON (no markdown, no explanation):
{
  "options": [
    {
      "plan_title": "Short catchy name",
      "tagline": "One-liner describing the vibe (max 10 words)",
      "itinerary": [
        {
          "time": "HH:MM",
          "activity": "1-2 sentence description",
          "location": "Venue name",
          "meal_options": [
            {
              "combo_name": "Concept label (2-3 words)",
              "items": [{ "dish": "Exact dish name from menu", "price": 0, "is_extra": false }],
              "combo_total": 0
            }
          ],
          "estimated_cost_usd": 0
        }
      ],
      "total_estimated_spend": 0,
      "pro_tip": "One short insider tip"
    }
  ]
}

Return EXACTLY 3 options. total_estimated_spend ≤ $${budget} for each. Provide 2-3 meal_options per stop. combo_total must NOT include is_extra items.`;

  const ai = new GoogleGenAI({ apiKey });

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.85,
      },
    });
  } catch (apiErr: any) {
    const msg = apiErr?.message ?? '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
      throw new Error('Gemini API quota exceeded. The free tier has a limit of 15 requests/minute and 1,500/day. Please wait a minute and try again.');
    }
    if (msg.includes('401') || msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
      throw new Error('Invalid API key. Please check your EXPO_PUBLIC_GEMINI_API_KEY in .env.local.');
    }
    if (msg.includes('fetch') || msg.includes('network') || msg.includes('ECONNREFUSED')) {
      throw new Error('Network error. Please check your internet connection and try again.');
    }
    throw new Error('AI service error. Please try again in a moment.');
  }

  let text = response.text ?? '';

  // Strip <think> tags (for DeepSeek compatibility)
  text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

  // Extract JSON object from response
  let jsonStr = text;
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) jsonStr = jsonMatch[0];

  let parsed: AIPlansResponse;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('AI returned invalid format. Please try again.');
  }

  if (!parsed.options || !Array.isArray(parsed.options) || parsed.options.length === 0) {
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
): Promise<MealOption[]> {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('Gemini API key not found. Please set EXPO_PUBLIC_GEMINI_API_KEY in your .env.local file.');

  // Find the restaurant in raw data
  const restaurant = _raw.find(
    r => r.restaurant_name.toLowerCase() === restaurantName.toLowerCase()
  );

  if (!restaurant) throw new Error(`Restaurant "${restaurantName}" not found in database.`);

  const peopleLabel = people === 1 ? '1 person' : `${people} people`;

  // Build full menu context for this restaurant
  const menuContext = (restaurant.menu_structured ?? [])
    .map(cat => {
      const items = cat.items.join('\n  ');
      return `[${cat.category}]\n  ${items}`;
    })
    .join('\n\n');

  if (!menuContext.trim()) throw new Error('No menu data available for this restaurant.');

  const prompt = `You are an EXECUTIVE MENU DESIGNER — the kind who architects tasting menus for luxury restaurants. Given the full menu below for "${restaurant.restaurant_name}", design ALL viable curated meal combos for ${peopleLabel} within a $${budget} budget.

Your culinary philosophy:
- Every combo tells a STORY through course progression: light → rich, subtle → bold
- Flavour PAIRING is non-negotiable: balance textures (crispy vs creamy), temperatures, and sauce variety
- Drinks must MATCH the food: pair bold mains with refreshing drinks, desserts with coffee/tea
- Each combo should read like a mini TASTING MENU, not a random assortment

FULL MENU:
${menuContext}

MENU DESIGN RULES:
1. Budget cap: $${budget} for ${peopleLabel}. Include 15% tip in combo_total.
2. Design 3-6 combos — each a DISTINCT dining concept:
   • "Tasting Flight" — small plates / starters to share, maximise variety across categories
   • "Signature Course" — the restaurant's hero dish with proper sides + a drink pairing
   • "The Full Experience" — starter → main → dessert/drink, proper course flow & progression
   • "Budget Smart" — best value combination without sacrificing taste or satisfaction
   • "Sharing Feast" — communal/family-style plates designed for the table
   • "Light & Sweet" — lighter options + dessert for a relaxed bite
3. Within each combo, PAIR dishes intentionally:
   - Balance protein + starch + veg
   - Vary sauces and preparation methods (grilled + fried + fresh)
4. Use REAL dish names and prices from the menu above ONLY. Parse prices carefully ("$5" = 5).
5. Keep combo_name to 2-3 words that describe the dining CONCEPT.
6. Order items within each combo in course sequence: drinks/starters first, mains, then desserts.
7. DRINK RULE — CRITICAL:
   - Every combo MUST include at least one drink.
   - If the budget can afford a drink, include it normally with "is_extra": false (or omit the field).
   - If the budget is too tight for a proper drink, STILL suggest the best-matching drink from the menu but mark it with "is_extra": true. The combo_total should reflect ONLY the non-extra items.
   - Extra suggestions (is_extra: true items) must cost at most 40% of the budget ($${Math.round(budget * 0.4)}).

Respond with ONLY valid JSON (no markdown):
{
  "combos": [
    {
      "combo_name": "Concept label (2-3 words)",
      "items": [{ "dish": "Exact dish name from menu", "price": 0, "is_extra": false }],
      "combo_total": 0
    }
  ]
}

combo_total must NOT include is_extra items. is_extra items are optional add-on suggestions shown separately.`;

  const ai = new GoogleGenAI({ apiKey });

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { temperature: 0.7 },
    });
  } catch (apiErr: any) {
    const msg = apiErr?.message ?? '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
      throw new Error('API quota exceeded. Please wait a minute and try again.');
    }
    if (msg.includes('401') || msg.includes('403')) {
      throw new Error('Invalid API key.');
    }
    throw new Error('AI service error. Try again.');
  }

  let text = response.text ?? '';
  text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

  let jsonStr = text;
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) jsonStr = jsonMatch[0];

  let parsed: { combos: MealOption[] };
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('AI returned invalid format. Please try again.');
  }

  if (!parsed.combos || !Array.isArray(parsed.combos) || parsed.combos.length === 0) {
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
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('Gemini API key not found. Please set EXPO_PUBLIC_GEMINI_API_KEY in your .env.local file.');

  if (nearbyVenues.length === 0) throw new Error('No restaurants found in your radius. Try expanding it.');

  const peopleLabel = people === 1 ? '1 person' : `${people} people`;

  // Build venue + menu context for ONLY the nearby venues
  const venueBlocks = nearbyVenues.map(v => {
    const raw = _raw.find(r => r.restaurant_name.toLowerCase() === v.name.toLowerCase());
    const loc = raw?.locations?.[0];
    const menuPreview = (raw?.menu_structured ?? [])
      .slice(0, 8)
      .map(cat => {
        const items = cat.items.slice(0, 10).join('\n    ');
        return `  [${cat.category}]\n    ${items}`;
      })
      .join('\n');

    return `--- ${v.name} ---
Type: ${v.type}
Price: ${v.price}
Address: ${loc?.address ?? 'Harare'}
Rating: ${loc?.review_rating ?? 'N/A'}/5
Menu:
${menuPreview || '  No menu data'}`;
  }).join('\n\n');

  const stopsLabel = stops === 1 ? '1 stop' : `${stops} stops`;

  const prompt = `You are an EXECUTIVE MENU DESIGNER and lifestyle curator in Harare, Zimbabwe — the kind who designs tasting menus for luxury restaurants. Your job: architect ${stops === 1 ? 'a single unforgettable dining experience' : `a ${stopsLabel} date itinerary`} using ONLY the venues below.

Your culinary philosophy:
- Every meal tells a STORY through course progression (light → rich, subtle → bold)
- Flavour PAIRING is non-negotiable: balance textures, temperatures, and cuisines across ${stopsLabel}
- Each combo should read like a curated tasting menu, not a random order
- Consider the FLOW of the date: what you eat at stop 1 should complement stop 2, not repeat it

CONSTRAINTS:
- Budget: $${budget} USD total for ${peopleLabel} (HARD cap, include 15% tip)
- People: ${people}
- Stops: EXACTLY ${stops} per idea
- Venues: ONLY from the list below

AVAILABLE VENUES:

${venueBlocks}

MENU DESIGN RULES:
1. For each stop, design 2-3 meal_options — each should be a DISTINCT dining concept:
   • "Tasting Flight" — small plates / starters to share, maximise variety
   • "Signature Course" — the restaurant's hero dish with proper sides & a drink
   • "The Full Experience" — starter → main → dessert/drink, proper course flow
   • "Budget Smart" — best value combination without sacrificing quality
2. Use REAL dish names and prices from the menu. Parse prices carefully ("$5" means 5, "$12.50" means 12.50).
3. PAIR dishes within each combo: consider protein + starch + veg balance, sauce variety, and drink matching.
4. If a venue has no menu data, position it as an experience stop (drinks, ambiance) with a $5-10 estimated cost.
5. Allocate budget INTELLIGENTLY across stops — don't blow it all on stop 1.
6. "vibe" = 1-2 word mood label: "Romantic", "Chill", "Adventurous", "Street Eats", "Upscale", "Sunset Vibes"
7. estimated_cost_usd per stop = the cheapest combo option's total.
8. total_estimated_spend must be ≤ $${budget}.
9. DRINK RULE — CRITICAL:
   - Every combo MUST include at least one drink.
   - If the budget can afford a drink, include it normally with "is_extra": false (or omit the field).
   - If the budget is too tight for a proper drink, STILL suggest the best-matching drink but mark it with "is_extra": true. The combo_total should reflect ONLY the non-extra items.
   - Extra suggestions (is_extra: true items) must cost at most 40% of the budget ($${Math.round(budget * 0.4)}).

Respond with ONLY valid JSON (no markdown, no explanation):
{
  "ideas": [
    {
      "idea_title": "Short catchy name (3-5 words)",
      "tagline": "One-liner max 10 words",
      "vibe": "1-2 word vibe label",
      "stops": [
        {
          "venue": "Venue name from list",
          "activity": "1-2 sentence description",
          "meal_options": [
            {
              "combo_name": "Concept label (2-3 words)",
              "items": [{ "dish": "Exact dish name from menu", "price": 0, "is_extra": false }],
              "combo_total": 0
            }
          ],
          "estimated_cost_usd": 0
        }
      ],
      "total_estimated_spend": 0,
      "pro_tip": "One insider tip"
    }
  ]
}

Return EXACTLY 3 ideas. Each must have EXACTLY ${stops} stop${stops !== 1 ? 's' : ''}. combo_total must NOT include is_extra items.`;

  const ai = new GoogleGenAI({ apiKey });

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { temperature: 0.9 },
    });
  } catch (apiErr: any) {
    const msg = apiErr?.message ?? '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
      throw new Error('API quota exceeded. Please wait a minute and try again.');
    }
    if (msg.includes('401') || msg.includes('403')) {
      throw new Error('Invalid API key.');
    }
    throw new Error('AI service error. Try again.');
  }

  let text = response.text ?? '';
  text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

  let jsonStr = text;
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) jsonStr = jsonMatch[0];

  let parsed: { ideas: DateIdea[] };
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('AI returned invalid format. Please try again.');
  }

  if (!parsed.ideas || !Array.isArray(parsed.ideas) || parsed.ideas.length === 0) {
    throw new Error('No date ideas generated. Try a higher budget or wider radius.');
  }

  return parsed.ideas;
}
