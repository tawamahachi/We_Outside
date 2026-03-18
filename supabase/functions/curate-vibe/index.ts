// Standard CORS headers across Supabase Edge Functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Parse incoming request body
    const body = await req.json();
    const { budget, heads, vibe } = body;

    // Validate inputs
    if (!budget || !heads || !vibe) {
      throw new Error("Missing required parameters: budget, heads, or vibe.");
    }

    // Retrieve the Gemini API key securely from environment variables
    const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
    if (!GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not configured in the environment.");
    }

    const systemPrompt = `You are an expert event curator for Harare, Zimbabwe. 
Please create a curated itinerary/plan.
Parameters:
- Budget: ${budget}
- Number of people: ${heads}
- Vibe/Mood: ${vibe}

Respond ONLY with valid JSON structure representing the plan.`;

    // Make the request using native fetch API to bypass issues with the
    // Deno runtime compatibility that the official @google/generative-ai SDK sometimes causes.
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: systemPrompt }]
          }],
          generationConfig: {
            response_mime_type: "application/json",
          }
        })
      }
    );

    if (!response.ok) {
      const errorData = await response.text();
      console.error("Gemini API Error:", errorData);
      throw new Error("Failed to generate plan from Gemini API.");
    }

    const data = await response.json();
    const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    
    // Attempt to parse the valid JSON requested from Gemini
    let resultJson;
    try {
      resultJson = JSON.parse(generatedText);
    } catch (e) {
      // Fallback in case the generation includes markdown
      console.warn("Could not directly parse JSON. Raw output:", generatedText);
      resultJson = { raw: generatedText };
    }

    return new Response(JSON.stringify(resultJson), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error) {
    console.error("Function error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });
  }
});
