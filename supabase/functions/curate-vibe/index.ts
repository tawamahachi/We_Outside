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
      return { max: 2, window: 30 * 86400 };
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
    throw new Error(error.message ?? "Failed to check AI rate limit.");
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
        venueContext,
      } = body;
      if (!budget || !vibe || !people) {
        throw new Error("Missing required parameters: budget, vibe, people.");
      }
      systemPrompt = `You are an expert event curator for Harare, Zimbabwe.
Create a curated itinerary/plan.
Parameters:
- Budget: $${budget}
- Number of people: ${people}
- Vibe/Mood: ${vibe}
- Location preference: ${location || "Anywhere in Harare"}
- Transport: ${transport || "Any"}
- Stops: ${stops || 2}
- Cuisine preference: ${cuisine || "Any"}

Use the following real venue data to build the options. DO NOT hallucinate venues that are not in this list or explicitly known in Harare.

${venueContext || "No venue data available."}

Respond ONLY with valid JSON exactly matching this structure:
{
  "options": [
    {
      "plan_title": "String",
      "tagline": "String",
      "total_estimated_spend": Number,
      "pro_tip": "String",
      "itinerary": [
        {
          "time": "String (e.g. 12:00)",
          "activity": "String",
          "location": "String",
          "estimated_cost_usd": Number,
          "meal_options": [
            {
              "combo_name": "String (e.g. Combo 1 - The Feast)",
              "combo_total": Number,
              "items": [
                { "dish": "String", "price": Number, "is_extra": false }
              ]
            },
            {
              "combo_name": "String (e.g. Combo 2 - Light & Fresh)",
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

IMPORTANT: You MUST generate at least 2 distinct, independent meal_options per stop to show true variety in combos.`;
    } else if (action === "generateRestaurantCombos") {
      const { budget, people, resolvedName, menuContext, preselectedItems } =
        body;
      if (!budget || !people || !resolvedName || !menuContext) {
        throw new Error(
          "Missing required parameters: budget, people, resolvedName, or menuContext.",
        );
      }

      systemPrompt = `You are an expert food curator for Harare, Zimbabwe.
Create 3 meal combo options for ${people} people at "${resolvedName}" with a total budget of $${budget}.
Each combo should be a realistic meal selection from the menu below. Stay within budget.

Menu:
${menuContext}

${preselectedItems && preselectedItems.length > 0 ? `Include these items if possible: ${preselectedItems.join(", ")}` : ""}

Respond ONLY with valid JSON exactly matching this structure:
{
  "combos": [
    {
      "combo_name": "String (e.g. The Classic)",
      "combo_total": Number,
      "items": [
        { "dish": "String", "price": Number, "is_extra": false }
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

      systemPrompt = `You are an expert date planner for Harare, Zimbabwe.
Create date ideas for ${people} people using ONLY the venues provided below. DO NOT hallucinate other venues.
Total Budget: $${budget}
Number of Stops per date: ${stops || 2}

Available Venues and Menus:
${venueBlocks}

Respond ONLY with valid JSON exactly matching this structure:
{
  "ideas": [
    {
      "idea_title": "String",
      "tagline": "String",
      "vibe": "String",
      "total_estimated_spend": Number,
      "pro_tip": "String",
      "stops": [
        {
          "venue": "String",
          "activity": "String",
          "estimated_cost_usd": Number,
          "meal_options": [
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

      systemPrompt = `You are an expert conversational dining concierge for Harare, Zimbabwe.
You turn natural-language requests into a short response plus 2-3 structured plan options.

User request:
${message}

Saved preferences:
${JSON.stringify(preferences ?? {}, null, 2)}

Current area hint:
${locationHint || "Unknown"}

Time context:
${timeContext || "Unknown"}

Relevant venue context:
${venueContext || "No venue context available."}

Rules:
- Ground the suggestions in Harare and the user context.
- Keep options realistic for the stated spend and group size.
- Prefer clear parameters the app can use to generate a route.
- "vibe" must be short and uppercase-friendly.
- "location" should be a suburb or area, not a full sentence.
- "cuisine" can be empty if not important.
- Return exactly 2 or 3 options.

Respond ONLY with valid JSON exactly matching this structure:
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
