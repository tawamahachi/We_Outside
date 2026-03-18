import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: any) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Health check for testing deployment
  if (req.url.endsWith('/health')) {
     return new Response(JSON.stringify({ status: 'ok', time: new Date().toISOString() }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
     });
  }

  try {
    const deepseekApiKey = Deno.env.get('DEEPSEEK_API_KEY');
    if (!deepseekApiKey) {
      console.error('DEEPSEEK_API_KEY is missing');
      throw new Error('DEEPSEEK_API_KEY environment variable is missing.');
    }

    // Initialize Supabase client for cache reading/writing
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || Deno.env.get('DB_URL') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('DB_KEY') || '';
    
    if (!supabaseUrl || !supabaseServiceKey) {
       console.error('Supabase configuration missing (URL or Service Key)');
    }
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const payload = await req.json();
    const { action } = payload;
    console.log(`Action: ${action}, payload keys: ${Object.keys(payload)}`);
    let prompt = "";
    let cacheKey = "";

    if (action === "generateAIPlans") {
      const { budget, vibe, location, transport, people, stops, cuisine, venueContext } = payload;
      
      // Compute deterministic cache key
      cacheKey = `generateAIPlans|budget:${budget}|vibe:${vibe || ''}|loc:${location || ''}|trans:${transport || ''}|ppl:${people}|stops:${stops}|cuis:${cuisine || ''}`;
      
      const peopleLabel = people === 1 ? '1 person' : `${people} people`;
      prompt = `You are an EXECUTIVE MENU DESIGNER and local lifestyle curator in Harare, Zimbabwe — the kind who architects tasting menus for luxury restaurants. Create 3 DISTINCT date plan options that showcase your mastery of flavour pairing, course progression, and value extraction.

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
${cuisine ? `- Cuisines/Countries: ${cuisine} (PRIORITIZE restaurants that serve these cuisines if matching venues are found)` : ''}

REAL venues (ONLY use these):

${payload.venueContext}

MENU DESIGN RULES:
0. STRICT ZERO HALLUCINATION POLICY: You MUST ONLY use items explicitly listed in the provided menu/venues context. Do NOT invent, guess, modify, or assume any dishes, drinks, or prices. Re-verify every selected item against the source text before returning.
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
10. OVER-BUDGET & ADD-ONS RULE:
    - If the budget is too tight to build a truly complete meal (e.g. food + drink or food + side), STILL suggest the best-matching add-on (like a drink, side, or dessert) but mark it with "is_extra": true so the UI can flag that it exceeds budget.
    - Items marked "is_extra": true do NOT count towards the strict budget cap or the combo_total. The combo_total MUST reflect ONLY the sum of non-extra items.
    - Extra suggestions (is_extra: true items) must cost at most 40% of the total budget ($${Math.round(budget * 0.4)}).
    - In the items array, set "is_extra": false for normal items, and "is_extra": true for over-budget suggestions.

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

    } else if (action === "generateRestaurantCombos") {
      const { resolvedName, budget, people, preselectedItems, previousCombos } = payload;
      
      let previousDishesStr = '';
      let previousHistoryText = '';
      if (previousCombos && Array.isArray(previousCombos) && previousCombos.length > 0) {
        const dishNames = previousCombos.flatMap((c: any) => c.items?.map((i: any) => i.dish) || []);
        const uniqueDishes = [...new Set(dishNames)].sort();
        previousDishesStr = uniqueDishes.join(',').substring(0, 100); // truncate for cache key safety
        previousHistoryText = `\nPREVIOUSLY SUGGESTED ITEMS (AVOID REPEATING):
- ${uniqueDishes.join('\n- ')}

Crucially, you MUST try to suggest DIFFERENT menu items from the ones listed above to give the user variety and new choices.`;
      }

      // Compute deterministic cache key
      const preselectsStr = preselectedItems ? preselectedItems.sort().join(',') : '';
      cacheKey = `generateRestaurantCombos|name:${resolvedName}|budget:${budget}|ppl:${people}|presel:${preselectsStr}|hist:${previousDishesStr}`;

      const peopleLabel = people === 1 ? '1 person' : `${people} people`;
      let preselectedText = "";
      if (preselectedItems && preselectedItems.length > 0) {
        preselectedText = `\nPRESELECTED ITEMS (MUST INCLUDE):\n- ${preselectedItems.join('\n- ')}\n\nCrucially, you MUST build the generated combos AROUND these preselected items. Create meals that suit them, and include the preselected items in the combos. Make sure the total cost (including preselected items) stays within the $${budget} budget constraint.`;
      }

      prompt = `You are an EXECUTIVE MENU DESIGNER — the kind who architects tasting menus for luxury restaurants. Given the full menu below for "${resolvedName}", design ALL viable curated meal combos for ${peopleLabel} within a $${budget} budget.
${preselectedText}${previousHistoryText}
Your culinary philosophy:
- Every combo tells a STORY through course progression: light → rich, subtle → bold
- Flavour PAIRING is non-negotiable: balance textures (crispy vs creamy), temperatures, and sauce variety
- Drinks must MATCH the food: pair bold mains with refreshing drinks, desserts with coffee/tea
- Each combo should read like a mini TASTING MENU, not a random assortment

FULL MENU:
${payload.menuContext}

MENU DESIGN RULES:
0. STRICT ZERO HALLUCINATION POLICY: You MUST ONLY use items explicitly listed in the provided menu/venues context. Do NOT invent, guess, modify, or assume any dishes, drinks, or prices. Re-verify every selected item against the source text before returning.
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
7. OVER-BUDGET & ADD-ONS RULE:
   - If the budget is too tight to build a truly complete meal, STILL suggest the best-matching add-on (like a drink, side, or dessert) from the menu but mark it with "is_extra": true so the UI can flag that it exceeds budget.
   - Items marked "is_extra": true do NOT count towards the strict combo_total or the budget cap. The combo_total must reflect ONLY the sum of non-extra items.
   - Extra suggestions (is_extra: true items) must cost at most 40% of the total budget ($${Math.round(budget * 0.4)}).
8. PRESELECTED ITEMS: If any preselected items are listed above, YOU MUST include them in the generated combos. Design the rest of the meal to perfectly compliment these preselected items. Ensure everything fits within the budget.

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

    } else if (action === "generateDateIdeas") {
      const { stops, budget, people } = payload;
      
      // Hash or stringify venue block info so exact same venues + budget reuses cache
      // A simple hash of venue count is enough for uniqueness along with budget
      const venueCount = (payload.venueBlocks.match(/---/g) || []).length;
      cacheKey = `generateDateIdeas|stops:${stops}|budget:${budget}|ppl:${people}|venues:${venueCount}`;

      const peopleLabel = people === 1 ? '1 person' : `${people} people`;
      const stopsLabel = stops === 1 ? '1 stop' : `${stops} stops`;
      prompt = `You are an EXECUTIVE MENU DESIGNER and lifestyle curator in Harare, Zimbabwe — the kind who designs tasting menus for luxury restaurants. Your job: architect ${stops === 1 ? 'a single unforgettable dining experience' : `a ${stopsLabel} date itinerary`} using ONLY the venues below.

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

${payload.venueBlocks}

MENU DESIGN RULES:
0. STRICT ZERO HALLUCINATION POLICY: You MUST ONLY use items explicitly listed in the provided menu/venues context. Do NOT invent, guess, modify, or assume any dishes, drinks, or prices. Re-verify every selected item against the source text before returning.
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
9. OVER-BUDGET & ADD-ONS RULE:
   - If the budget is too tight to build a truly complete meal, STILL suggest the best-matching add-on (like a drink, side, or dessert) from the menu but mark it with "is_extra": true so the UI can flag that it exceeds budget.
   - Items marked "is_extra": true do NOT count towards the strict combo_total or the budget cap. The combo_total must reflect ONLY the sum of non-extra items.
   - Extra suggestions (is_extra: true items) must cost at most 40% of the total budget ($${Math.round(budget * 0.4)}).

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
    } else {
      return new Response(JSON.stringify({ error: "Invalid action" }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }});
    }

    // --- CACHE CHECK (Step 2) ---
    if (cacheKey) {
      console.log(`Checking cache for key: ${cacheKey}`);
      // Only get results less than 30 days old
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      const { data: cached, error: cacheErr } = await supabase
        .from('ai_plans_cache')
        .select('response_data')
        .eq('cache_key', cacheKey)
        .gte('created_at', thirtyDaysAgo.toISOString())
        .maybeSingle();
        
      if (!cacheErr && cached && cached.response_data) {
        console.log(`Cache HIT! Returning saved data for ${cacheKey}`);
        return new Response(JSON.stringify({ data: cached.response_data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Cache': 'HIT' },
          status: 200,
        });
      }
      console.log(`Cache MISS for ${cacheKey}. Hitting Deepseek API...`);
    }

    // Native fetch call to Deepseek API
    const deepseekUrl = `https://api.deepseek.com/chat/completions`;
    console.log("Calling Deepseek via REST API...");
    
    const deepseekResponse = await fetch(deepseekUrl, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${deepseekApiKey}`
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.7
      })
    });

    if (!deepseekResponse.ok) {
       const errText = await deepseekResponse.text();
       console.error("Deepseek API Error:", errText);
       throw new Error(`Deepseek API returned ${deepseekResponse.status} ${deepseekResponse.statusText}`);
    }

    const deepseekData = await deepseekResponse.json();
    const rawText = deepseekData.choices?.[0]?.message?.content || '{}';
    
    // Clean up response if Deepseek returns code blocks
    const cleanText = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const parsedResponse = JSON.parse(cleanText || '{}');

    // --- CACHE SAVE (Step 3) ---
    if (cacheKey && Object.keys(parsedResponse).length > 0) {
      // Background insert to not delay the response to the user
      // Fire and forget (upsert in case of race condition)
      supabase
        .from('ai_plans_cache')
        .upsert({ 
          cache_key: cacheKey, 
          action: action, 
          response_data: parsedResponse,
          created_at: new Date().toISOString() 
        }, { onConflict: 'cache_key' })
        .then(({ error }: { error: any }) => {
          if (error) console.error("Failed to write to cache:", error);
          else console.log(`Successfully cached ${cacheKey}`);
        });
    }

    return new Response(JSON.stringify({ data: parsedResponse }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Cache': 'MISS' },
      status: 200,
    });
  } catch (error: any) {
    console.error('Edge Function Error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
