import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

// Standard CORS headers across Supabase Edge Functions
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

function getServiceClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Supabase service role credentials are not configured.");
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function sha256(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function resolveSubjectKey(req: Request): Promise<string> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (authHeader && supabaseUrl && supabaseAnonKey) {
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const { data } = token
      ? await userClient.auth
          .getUser(token)
          .catch(() => ({ data: { user: null } }))
      : { data: { user: null } };

    if (data.user?.id) return data.user.id;
  }

  const ip =
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "anonymous";
  const userAgent = req.headers.get("user-agent") ?? "unknown";
  const fingerprint = await sha256(`${ip}:${userAgent}`);
  return `anon:${fingerprint}`;
}

async function getUserTier(userId: string): Promise<string> {
  const serviceClient = getServiceClient();
  const { data } = await serviceClient
    .from("user_subscriptions")
    .select("tier")
    .eq("user_id", userId)
    .in("status", ["active", "trialing"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data?.tier as string) ?? "explorer";
}

function getRateLimitForTier(tier: string): { max: number; window: number } {
  switch (tier) {
    case "city_curator":
    case "spot_partner":
      // Unlimited for paid B2B tiers.
      return { max: -1, window: 0 };
    case "vibe_pass":
      // 50 requests per day
      return { max: 50, window: 86400 };
    default:
      // Explorer hard cap aligned with the app quota.
      // Bumped for development
      return { max: 500, window: 30 * 86400 };
  }
}

async function enforceAiRateLimit(req: Request): Promise<void> {
  const subjectKey = await resolveSubjectKey(req);
  const serviceClient = getServiceClient();

  // Determine tier if user is authenticated
  let tier = "explorer";
  const authHeader = req.headers.get("Authorization") ?? "";
  if (authHeader && supabaseUrl && supabaseAnonKey) {
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const { data } = token
      ? await userClient.auth
          .getUser(token)
          .catch(() => ({ data: { user: null } }))
      : { data: { user: null } };

    if (data.user?.id) {
      tier = await getUserTier(data.user.id).catch(() => "explorer");
    }
  }

  const { max, window: windowSecs } = getRateLimitForTier(tier);

  if (max < 0) {
    return;
  }

  const { data, error } = await serviceClient.rpc(
    "check_and_increment_ai_rate_limit",
    {
      subject_key_input: subjectKey,
      max_requests: max,
      window_seconds: windowSecs,
    },
  );

  if (error) {
    console.error("Rate limit check failed, bypassing:", error);
    return;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.allowed) {
    const resetAt = row?.reset_at
      ? new Date(row.reset_at).toISOString()
      : "in under a day";
    throw new Error(`AI rate limit exceeded. Try again after ${resetAt}.`);
  }
}

function isAiAction(action: string): boolean {
  return [
    "generateAIPlans",
    "generateRestaurantCombos",
    "generateDateIdeas",
    "conciergeChat",
    "analyzeMenuImage",
  ].includes(action);
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Parse incoming request body
    const body = await req.json();
    const { action } = body;

    // Retrieve the DeepSeek API key securely from environment variables
    const DEEPSEEK_API_KEY = Deno.env.get("DEEPSEEK_API_KEY");
    if (!DEEPSEEK_API_KEY) {
      throw new Error("DEEPSEEK_API_KEY is not configured in the environment.");
    }

    if (isAiAction(String(action ?? ""))) {
      await enforceAiRateLimit(req);
    }

    let systemPrompt = "";
    let messages: Array<Record<string, unknown>> = [];

    if (action === "generateAIPlans") {
      const {
        budget,
        vibe,
        location,
        transport,
        people,
        stops,
        cuisine,
        activity,
        venueContext,
      } = body;
      if (!budget || !vibe || !people) {
        throw new Error("Missing required parameters: budget, vibe, people.");
      }
      systemPrompt = `You are an expert dining and lifestyle curator for Harare, Zimbabwe.
Your job is to plan a curated going-out itinerary using ONLY the real venues and menus provided.

PLAN PARAMETERS:
- Budget Per Stop: $${budget} (this is per stop, not the total)
- Number of people: ${people}
- Vibe/Mood: ${vibe}
- Location preference: ${location || "Anywhere in Harare"}
- Transport: ${transport || "Any"}
- Number of stops: ${stops || 2}
- Cuisine preference: ${cuisine || "Any"}
- Activity preference: ${activity || "Any"}

AVAILABLE VENUES (use ONLY these — do NOT invent new ones):
${venueContext || "No venue data available."}

━━━ CRITICAL FOOD & QUALITY RULES (never break these) ━━━

1. FOOD ITEMS ONLY: Every "dish" field in every combo MUST be an actual food or beverage.
   - NEVER include non-food items such as pottery classes, art workshops, craft sessions,
     merchandise, tools, equipment, booking fees, entry fees, or any non-edible service.
   - If you see a non-food item in a menu category, IGNORE it entirely.

2. SENSIBLE MEAL COMBOS: Every combo MUST contain a main dish AND a drink — both are
   required in every single combo without exception. Add a starter or side if budget allows.
   Valid examples:
   - Main course + drink ✓
   - Burger + fries + soda ✓
   - Coffee + pastry/cake + juice ✓
   INVALID examples (never do these):
   - Only drinks ✗
   - Only side dishes ✗
   - Main course with NO drink ✗
   - Random cheap items bundled just to fit a budget ✗
   - A single item that is a condiment or garnish ✗

3. MENU-ACCURATE ITEMS: Every dish must be from that venue's actual menu listed above.
   Do NOT invent dish names. If a venue's menu is empty or contains only non-food items,
   SKIP that venue and pick another.

4. FOOD VENUES ONLY: Every stop in the itinerary must be a restaurant, café, bar, grill,
   or similar food/drink establishment. Do not plan stops at pottery studios, gyms, shops,
   art galleries, or any non-food venue.

5. GEOGRAPHIC LOGIC: Order the stops so they flow geographically — nearby venues should
   follow each other to minimise travel time. Prefer venues in or near: ${location || "central Harare"}.

6. VARIETY: The 3 plan options (Balanced, Experience, Budget-Smart) should each feel
   meaningfully different — different venues, different vibes, different price points.

━━━ OUTPUT FORMAT ━━━
Respond ONLY with valid JSON exactly matching this structure:
{
  "options": [
    {
      "plan_title": "String (e.g. The Romantic Evening)",
      "tagline": "String (one punchy line about the vibe)",
      "total_estimated_spend": Number,
      "pro_tip": "String (a practical local tip)",
      "itinerary": [
        {
          "time": "String (e.g. 12:00)",
          "activity": "String (describe the experience, not just the venue name)",
          "location": "String (venue name + suburb)",
          "estimated_cost_usd": Number,
          "meal_options": [
            {
              "combo_name": "String (e.g. Combo 1 — The Feast)",
              "combo_total": Number,
              "items": [
                { "dish": "String (real food/drink item from menu)", "price": Number, "is_extra": false }
              ]
            },
            {
              "combo_name": "String (e.g. Combo 2 — Light & Fresh)",
              "combo_total": Number,
              "items": [
                { "dish": "String", "price": Number, "is_extra": false }
              ]
            },
            {
              "combo_name": "String (e.g. Combo 3 — The Middle Ground)",
              "combo_total": Number,
              "items": [
                { "dish": "String", "price": Number, "is_extra": false }
              ]
            }
          ]
        }
      ]
    }
  ]
}

Generate exactly 3 plan options and exactly ${stops || 2} stops per plan.
For each stop generate exactly 3 meal_options. Each option must be distinct.`;
    } else if (action === "composeItineraries") {
      // The venues, stop order and budgets are ALREADY decided by the app's
      // deterministic selector. The model only writes meal combos + copy.
      const { plans, people, budget, previousDishes } = body;
      if (!Array.isArray(plans) || plans.length === 0) {
        throw new Error("Missing required parameter: plans.");
      }

      const previousDishList: string[] = Array.isArray(previousDishes)
        ? (previousDishes as unknown[]).map(String).filter(Boolean)
        : [];

      const planBlocks = (plans as any[])
        .map((p: any, pi: number) => {
          const stopsText = (p.stops ?? [])
            .map((s: any) => {
              if (s.isActivity) {
                return `  Stop ${(s.index ?? 0) + 1} [ACTIVITY]: ${s.venue} (${s.location}) — describe the activity in one line; return an empty meal_options array.`;
              }
              const items = (s.items ?? [])
                .map((it: any) => `      ${it.name} $${it.price}`)
                .join("\n");
              return `  Stop ${(s.index ?? 0) + 1} [FOOD]: ${s.venue} (${s.location}) — per-person budget $${s.stopBudget}\n    Menu:\n${items}`;
            })
            .join("\n");
          return `OPTION ${pi + 1} (${p.variant}) — provisional title "${p.title}":\n${stopsText}`;
        })
        .join("\n\n");

      systemPrompt = `You are a dining curator for Harare, Zimbabwe. The venues, stop order and per-stop budgets are ALREADY chosen for ${people || 2} people. DO NOT change, add, remove, reorder or rename any venue. For each stop, write the meal combos and copy ONLY.

${planBlocks}

RULES (never break these):
1. Keep every venue, its order, and the stop count EXACTLY as given. Output the same number of options and the same number of stops per option.
2. For each FOOD stop, create exactly 3 distinct meal_options using ONLY that stop's listed menu items (use the exact dish names and prices shown). Each combo MUST include a main dish AND a drink — both are required in every combo. Add a starter or side if the budget allows. NEVER drink-only or side-only combos. NEVER invent items or prices. No dish may appear in more than one of the 3 meal_options for a stop — every set must use entirely different items (a different main AND different drink). Only repeat a dish if the stop's menu is too small to fill 3 fully-unique sets.
3. Keep each combo at or under that stop's per-person budget when possible. If even the cheapest sensible combo exceeds the budget, set "is_extra": true on the specific item(s) that push it over.
4. For each ACTIVITY stop, write a short "activity" line and return "meal_options": [].
5. Write a punchy plan_title, a one-line tagline, and one practical pro_tip per option. Overall budget guide: $${budget || 0} per person.${previousDishList.length ? `\n6. FRESH VARIETY REQUIRED: The user already saw these dishes — do NOT reuse them. Choose entirely different items from each stop's menu to give fresh options: ${previousDishList.join(", ")}.` : ""}

Respond ONLY with valid JSON exactly matching this structure:
{
  "options": [
    {
      "plan_title": "String",
      "tagline": "String",
      "pro_tip": "String",
      "stops": [
        {
          "activity": "String (what you do or eat here)",
          "meal_options": [
            { "combo_name": "String", "combo_total": Number, "items": [ { "dish": "String (exact menu item)", "price": Number, "is_extra": false } ] }
          ]
        }
      ]
    }
  ]
}`;
    } else if (action === "generateRestaurantCombos") {
      const {
        budget,
        people,
        resolvedName,
        menuContext,
        preselectedItems,
        previousCombos,
      } = body;
      if (!budget || !people || !resolvedName || !menuContext) {
        throw new Error(
          "Missing required parameters: budget, people, resolvedName, or menuContext.",
        );
      }

      // Dishes already shown in earlier "get combos" rounds — the model must avoid
      // these so each round brings fresh choices instead of recycling the same items.
      const usedDishes: string[] = Array.isArray(previousCombos)
        ? Array.from(
            new Set(
              (previousCombos as Array<{ items?: Array<{ dish?: unknown }> }>)
                .flatMap((c) => c?.items ?? [])
                .map((it) => String(it?.dish ?? "").trim())
                .filter(Boolean),
            ),
          )
        : [];

      systemPrompt = `You are an expert food curator for Harare, Zimbabwe.
Create 3 distinct meal combo options for ${people} people at "${resolvedName}" with a budget of $${budget}.

Menu:
${menuContext}

${preselectedItems && preselectedItems.length > 0 ? `If possible, include these items the guest wants: ${preselectedItems.join(", ")}` : ""}

${usedDishes.length > 0 ? `ALREADY SUGGESTED in earlier rounds — do NOT reuse any of these dishes; choose different menu items so the guest gets fresh options: ${usedDishes.join(", ")}` : ""}

━━━ CRITICAL RULES (never break these) ━━━

1. FOOD ITEMS ONLY: Every "dish" must be an actual food or beverage item from the menu above.
   NEVER include non-food items (pottery classes, activities, merchandise, booking fees, etc.).
   If the menu contains non-food categories, ignore those categories completely.

2. SENSIBLE MEALS: Each combo MUST include a main dish AND a drink — both required in
   every combo without exception. Add a starter or side if the budget allows.
   Valid: burger + fries + soda ✓ | steak + drink ✓ | coffee + cake + juice ✓
   NEVER: main with no drink ✗ | only drinks ✗ | only sides ✗

3. STAY ON MENU: Every dish must come from the menu provided. Do not invent items.

4. BUDGET: Each combo total must not exceed $${budget}. Show a range — one affordable,
   one mid-range, one closer to the budget limit.

5. VARIETY: The 3 combos must be meaningfully different. No single dish may appear in
   more than one of the 3 combos — each combo must use entirely different items (a
   different main AND different sides/drinks), not just an extra side on the same base
   order. Only repeat a dish if the menu is too small to fill 3 fully-unique combos.

Respond ONLY with valid JSON exactly matching this structure:
{
  "combos": [
    {
      "combo_name": "String (e.g. The Classic)",
      "combo_total": Number,
      "items": [
        { "dish": "String (real food/drink from menu)", "price": Number, "is_extra": false }
      ]
    }
  ]
}`;
    } else if (action === "generateDateIdeas") {
      const { budget, people, stops, venueBlocks } = body;
      if (!budget || !people || !venueBlocks) {
        throw new Error(
          "Missing required parameters: budget, people, or venueBlocks.",
        );
      }

      systemPrompt = `You are an expert date and dining planner for Harare, Zimbabwe.
Create 3 distinct date ideas for ${people} people using ONLY the venues listed below.
Total Budget for the entire outing: $${budget}
Number of stops per date: ${stops || 2}

Available Venues and Menus:
${venueBlocks}

━━━ CRITICAL RULES (never break these) ━━━

1. FOOD VENUES ONLY: Every stop must be at a restaurant, café, bar, grill, or similar
   food/drink establishment. Do NOT plan stops at pottery studios, gyms, shops, galleries,
   or any venue that does not primarily serve food or drinks.
   If a venue in the list above has no food menu items, SKIP it.

2. FOOD ITEMS ONLY: Every "dish" in every meal_option MUST be an actual food or beverage.
   NEVER list non-food products (pottery supplies, class fees, merchandise, etc.) as dishes.
   Use only items visible in that venue's menu section above.

3. SENSIBLE MEAL COMBOS: Each combo must be a complete, satisfying meal — not just random
   cheap items. At minimum: one main dish, OR a food item + a drink.
   NEVER: combos of only drinks, only sides, or items that don't go together.

4. GEOGRAPHIC FLOW: Order stops so the date flows geographically — nearby venues grouped
   together. Use the addresses provided to judge proximity.

5. STAY ON MENU: Every dish must come from that venue's menu listed above. Do not invent
   dish names or prices.

6. BUDGET: The total spend across all stops should not exceed $${budget}.
   Distribute the budget sensibly across stops.

7. VARIETY: The 3 date ideas must feel meaningfully different in vibe, venue choices,
   and overall experience.

Respond ONLY with valid JSON exactly matching this structure:
{
  "ideas": [
    {
      "idea_title": "String (creative date name)",
      "tagline": "String (one punchy line)",
      "vibe": "String (e.g. romantic, lively, casual)",
      "total_estimated_spend": Number,
      "pro_tip": "String (practical local tip)",
      "stops": [
        {
          "venue": "String (exact venue name from the list above)",
          "activity": "String (what you'll do/eat there)",
          "estimated_cost_usd": Number,
          "meal_options": [
            {
              "combo_name": "String",
              "combo_total": Number,
              "items": [
                { "dish": "String (real food/drink item)", "price": Number, "is_extra": false }
              ]
            },
            {
              "combo_name": "String",
              "combo_total": Number,
              "items": [
                { "dish": "String", "price": Number, "is_extra": false }
              ]
            }
          ]
        }
      ]
    }
  ]
}`;
    } else if (action === "conciergeChat") {
      const { message, preferences, locationHint, timeContext, venueContext } =
        body;
      if (!message) {
        throw new Error("Missing required parameter: message.");
      }

      const prefs = preferences ?? {};
      const defaultBudget = prefs.budget ?? 50;
      const defaultPeople = prefs.people ?? 2;
      const defaultVibes: string[] = prefs.vibes ?? [];

      systemPrompt = `You are a sharp dining concierge for Harare, Zimbabwe. Turn the user's natural-language message into a short conversational reply plus 2-3 distinct route options they can tap to get a full meal plan.

USER MESSAGE: "${message}"

CONTEXT:
- Time of day: ${timeContext || "evening"}
- Their current area: ${locationHint || "unknown — use the area they mention in the message, or default to Harare CBD"}
- Saved preferences: budget $${defaultBudget}/person, ${defaultPeople} people, vibes: [${defaultVibes.join(", ") || "any"}]
- Real venues in Harare (use these to make summaries specific):
${venueContext || "No venue data available — make reasonable suggestions."}

EXTRACTION RULES (apply to the user message):
1. Budget: look for "$X", "X dollars", "X bucks". If not found, use saved budget ($${defaultBudget}).
2. People: look for "2 of us", "solo", "crew", "duo", "X friends". If not found, use saved count (${defaultPeople}).
3. Location: extract a Harare suburb (Borrowdale, Avondale, Highlands, Mount Pleasant, Msasa, Westgate, CBD, Eastlea, etc.). If "near X" or "around X" is mentioned, use X. If none, use the current area hint.
4. Vibe: map adjectives — "quiet/chill/cozy" → COZY, "vibey/lively/music/fun" → LIVELY, "date/romantic" → ROMANTIC, "outdoor/garden" → OUTDOOR, "budget/cheap" → QUICK GRAB, "upscale/fancy" → UPSCALE. Default to ${defaultVibes[0] || "COZY"}.
5. Cuisine: extract only if clearly stated (spicy, Indian, sushi, etc.). Otherwise leave empty.

OPTION RULES:
- Each option must feel meaningfully different (different suburb, vibe shift, or spend level).
- "title": 3-5 punchy words (e.g. "Cozy Dinner & Stroll", "Lively Night Out").
- "summary": 1-2 sentences. Name a real venue from the list above if it fits. Be specific.
- "budget": per-person USD spend for this option.
- "vibe": one of COZY, ROMANTIC, LIVELY, OUTDOOR, UPSCALE, QUICK GRAB, HIDDEN GEM — uppercase.
- "location": a single Harare suburb name, not a full sentence.
- "cuisine": empty string if not relevant.
- "stops": 2 for short outings, 3 for a full night.
- "reason": one sentence explaining why this option matches what the user asked.
- "reply": 1-2 casual sentences confirming what you understood from their message.
- "follow_up": 2-3 short follow-on prompts the user might want to ask next.

Respond ONLY with valid JSON matching this exact structure:
{
  "reply": "String",
  "follow_up": ["String", "String"],
  "options": [
    {
      "title": "String",
      "summary": "String",
      "budget": Number,
      "vibe": "String",
      "location": "String",
      "cuisine": "String",
      "people": Number,
      "stops": Number,
      "transport": "String",
      "reason": "String"
    }
  ]
}`;
    } else if (action === "analyzeMenuImage") {
      const { imageBase64, mimeType } = body;
      if (!imageBase64) {
        throw new Error("Missing required parameter: imageBase64.");
      }

      systemPrompt = `You are a menu OCR assistant for a Harare, Zimbabwe restaurant guide app.
Analyze the supplied menu image and extract every item with its price.

Return ONLY valid JSON with this exact structure:
{
  "restaurant": "Restaurant name if visible, or 'Unknown'",
  "items": [
    { "name": "Item Name", "price": 12.5, "category": "Main|Starter|Side|Drink|Dessert" }
  ]
}

Rules:
- Prices are in USD. If you see ZWL prices, estimate the USD equivalent conservatively.
- If a price is unclear, use 0.
- Categorize each item as Main, Starter, Side, Drink, or Dessert.
- Include all menu items you can read, even if partial.`;

      messages = [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Extract the restaurant name and all visible menu items from this image.",
            },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType || "image/jpeg"};base64,${imageBase64}`,
              },
            },
          ],
        },
      ];
    } else {
      // Legacy fallback: original budget/heads/vibe interface
      const { budget, heads, vibe } = body;
      if (!budget || !heads || !vibe) {
        throw new Error(
          "Missing required parameters. Provide a valid 'action' or 'budget, heads, vibe'.",
        );
      }
      systemPrompt = `You are an expert event curator for Harare, Zimbabwe.
Please create a curated itinerary/plan.
Parameters:
- Budget: ${budget}
- Number of people: ${heads}
- Vibe/Mood: ${vibe}

Respond ONLY with valid JSON structure representing the plan.`;
    }

    if (messages.length === 0) {
      messages = [{ role: "system", content: systemPrompt }];
    }

    // Call DeepSeek API
    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error("DeepSeek API Error:", errorData);
      throw new Error("Failed to generate plan from DeepSeek API.");
    }

    const deepseekData = await response.json();
    const generatedText = deepseekData.choices?.[0]?.message?.content || "{}";

    let resultJson;
    try {
      resultJson = JSON.parse(generatedText);
    } catch (_e) {
      console.warn("Could not directly parse JSON. Raw output:", generatedText);
      resultJson = { raw: generatedText };
    }

    // Wrap in { data: ... } envelope because the frontend reads data?.data
    return new Response(JSON.stringify({ data: resultJson }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    console.error("Function error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: String(error?.message ?? "")
        .toLowerCase()
        .includes("rate limit")
        ? 429
        : 400,
    });
  }
});
