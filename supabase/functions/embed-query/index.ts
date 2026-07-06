/**
 * embed-query — Supabase Edge Function
 *
 * Generates embeddings using Supabase's built-in gte-small model.
 * No external API key required.
 *
 * Endpoints:
 *   POST { text: string }         → { embedding: number[] }
 *   POST { texts: string[] }      → { embeddings: number[][] }
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Supabase built-in AI session — gte-small produces 384-dim vectors.
// This runs inside Supabase's infrastructure: no external calls, no API key.
const session = new Supabase.ai.Session("gte-small");

Deno.serve(async (req) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();

    // ── Single text embedding ─────────────────────────────────────────────
    if (typeof body.text === "string" && body.text.trim()) {
      const embedding = await session.run(body.text, {
        mean_pool: true,
        normalize: true,
      });

      return new Response(
        JSON.stringify({ embedding: Array.from(embedding) }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        },
      );
    }

    // ── Batch text embeddings ─────────────────────────────────────────────
    if (Array.isArray(body.texts) && body.texts.length > 0) {
      const MAX_BATCH = 50;
      const texts = body.texts.slice(0, MAX_BATCH);

      const embeddings: number[][] = [];
      for (const text of texts) {
        if (typeof text !== "string" || !text.trim()) {
          embeddings.push([]);
          continue;
        }
        const emb = await session.run(text, {
          mean_pool: true,
          normalize: true,
        });
        embeddings.push(Array.from(emb));
      }

      return new Response(
        JSON.stringify({ embeddings }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        },
      );
    }

    return new Response(
      JSON.stringify({
        error: "Provide either { text: string } or { texts: string[] }",
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[embed-query] Error:", message);
    return new Response(
      JSON.stringify({ error: message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      },
    );
  }
});
