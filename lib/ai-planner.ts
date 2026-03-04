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

  const prompt = `You are an EXECUTIVE MENU DESIGNER and local lifestyle curator in Harare, Zimbabwe. Create 3 DISTINCT date plan options. Showcase your expertise in crafting the BEST meal combinations — flavour pairings, course flow, and value.

Constraints:
- Budget: $${budget} USD total for ${peopleLabel}
- People: ${people}
- Stops: exactly ${stops} per plan
- Area: ${location || 'Any area in Harare'}
- Vibe: ${vibe || 'Relaxed'}
- Transport: ${transport || 'Own car'}

REAL venues (ONLY use these):

${venueContext}

Rules:
1. Budget is a HARD cap — include transport, tips (15%), all costs for ${peopleLabel}.
2. Keep venues within 15 min of each other.
3. Activity text must be SHORT (1-2 sentences max). No essays.
4. For EACH stop, provide MULTIPLE "meal_options" — exhaust ALL viable meal combos the restaurant can offer within the stop's budget allocation. Each combo should be a different way to eat at that venue (e.g. "Light Bites", "Full Course", "Sharing Platter"). Give each combo a short name, list the dishes with prices, and a combo_total.
5. Each plan must feel DIFFERENT: vary the venues, cuisines, and vibe.${people === 1 ? ' Tailor for solo dining — cozy, solo-friendly spots.' : ''}
6. estimated_cost_usd for each stop should reflect the CHEAPEST combo option (the user picks which combo).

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
              "combo_name": "Short combo label",
              "items": [{ "dish": "Dish name", "price": 0 }],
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

Return EXACTLY 3 options. total_estimated_spend ≤ $${budget} for each. Provide at least 2-3 meal_options per stop.`;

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

  const prompt = `You are an EXECUTIVE MENU DESIGNER. Given the menu below for "${restaurant.restaurant_name}", create ALL viable meal combo options for ${peopleLabel} within a $${budget} budget.

FULL MENU:
${menuContext}

Rules:
1. Budget cap: $${budget} for ${peopleLabel}. Include 15% tip in combo_total.
2. Each combo should be a DIFFERENT dining experience (e.g. "Light Lunch", "Full Course", "Sharing Feast", "Budget Saver", "Premium Pick").
3. Pick dishes that PAIR WELL together — think starter+main+drink, or sharing plates, etc.
4. List every viable combo the menu can support. Aim for 3-6 combos.
5. Keep combo_name to 2-3 words max.
6. Use REAL dish names and prices from the menu above only.

Respond with ONLY valid JSON (no markdown):
{
  "combos": [
    {
      "combo_name": "Short label",
      "items": [{ "dish": "Dish name", "price": 0 }],
      "combo_total": 0
    }
  ]
}`;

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
