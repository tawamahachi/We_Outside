/**
 * AI-powered date planner using Gemini.
 * Uses the recommended Harare lifestyle expert prompt with
 * financial accuracy, geographical logic, and local context.
 */

import { GoogleGenAI } from '@google/genai';
import { getAllRestaurants, type RestaurantListItem } from './restaurants';
import rawData from '@/data/merged_harare_restaurants.json';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ItineraryItem {
  time: string;
  activity: string;
  location: string;
  estimated_cost_usd: number;
}

export interface AIPlan {
  plan_title: string;
  itinerary: ItineraryItem[];
  total_estimated_spend: number;
  vibe_summary: string;
  pro_tip: string;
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
  // Build a rich context of all available venues with menus
  const venues = _raw.slice(0, 20).map((r, i) => {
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

export async function generateAIPlan(
  budget: number,
  vibe: string,
  location: string,
  transport: string,
  people: number = 2,
  stops: number = 2,
): Promise<AIPlan> {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('Gemini API key not found. Please set EXPO_PUBLIC_GEMINI_API_KEY in your .env.local file.');

  const venueContext = buildVenueContext();

  const peopleLabel = people === 1 ? '1 person' : `${people} people`;

  const prompt = `You are a local lifestyle expert in Harare, Zimbabwe. Your task is to design a creative, logically consistent date plan based on the user's specific constraints.

Input Data:
- Budget: $${budget} USD total for ${peopleLabel}
- Number of People: ${people}
- Number of Stops Requested: ${stops}
- Location Preference: ${location || 'Any area in Harare'}
- Activity Vibe: ${vibe || 'Relaxed'}
- Transportation: ${transport || 'Own car'}

Here are REAL venues in Harare with their actual menus and prices. You MUST only suggest places from this list:

${venueContext}

Rules for Reasoning:
1. Financial Accuracy: You must account for gas/transport, entry fees, and 15% tips in the total budget. The total_estimated_spend MUST NOT exceed $${budget}. All costs should be calculated for ${peopleLabel}.
2. Geographical Logic: Ensure venues are within a 15-minute drive of each other to minimize travel time.
3. Local Context: Only suggest places from the venue list above that currently exist in Harare.
4. Meal Quality: Each stop should suggest REAL, substantial food items (not just drinks or teas). Include specific dish names and their actual prices from the menus above.
5. Create an itinerary with EXACTLY ${stops} dining/activity stop${stops === 1 ? '' : 's'}. Each stop should have a specific time, a clear activity description (mentioning specific dishes/items to order with prices), and the estimated cost for ${peopleLabel} at that stop.
6. The activity description should read like a personal recommendation — mention the exact dishes, their prices, and why they're worth trying.${people === 1 ? ' Since this is a solo outing, tailor recommendations for a single diner — comfortable solo-friendly spots.' : ''}

Please provide your response in valid JSON format only (no markdown fences, no explanation, just the JSON object), following this schema:
{
  "plan_title": "String - a catchy name for the date",
  "itinerary": [
    {
      "time": "HH:MM",
      "activity": "String - detailed description with specific dishes and prices",
      "location": "String - venue name from the list above",
      "estimated_cost_usd": 0
    }
  ],
  "total_estimated_spend": 0,
  "vibe_summary": "String - a short, exciting summary of the vibe",
  "pro_tip": "String - a local insider tip"
}

CRITICAL: total_estimated_spend must be ≤ $${budget}. This is a HARD budget cap.`;

  const ai = new GoogleGenAI({ apiKey });

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.6,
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

  // Extract JSON object from response (handle possible markdown wrapping)
  let jsonStr = text;
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) jsonStr = jsonMatch[0];

  let plan: AIPlan;
  try {
    plan = JSON.parse(jsonStr);
  } catch {
    throw new Error('AI returned invalid format. Please try again.');
  }

  // Validate the plan
  if (!plan.itinerary || !Array.isArray(plan.itinerary) || plan.itinerary.length === 0) {
    throw new Error('AI returned an empty plan. Please try again.');
  }

  return plan;
}
