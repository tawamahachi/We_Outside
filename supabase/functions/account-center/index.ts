import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

// Locks CORS to an env-configured allow-list when ALLOWED_ORIGINS is set;
// falls back to "*" when unset so existing deploys are unaffected. Native apps
// send no Origin and don't enforce CORS, so this only tightens web callers.
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allowOrigin =
    ALLOWED_ORIGINS.length === 0
      ? "*"
      : ALLOWED_ORIGINS.includes(origin)
        ? origin
        : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    Vary: "Origin",
  };
}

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

async function getAuthenticatedUser(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();

  if (!token || !supabaseUrl || !supabaseAnonKey) {
    throw new Error("Sign in to manage your account.");
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error,
  } = await client.auth.getUser(token);

  if (error || !user) {
    throw new Error("Sign in to manage your account.");
  }

  return user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(req) });
  }

  try {
    if (req.method !== "POST") {
      throw new Error("Method not allowed.");
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");

    if (action !== "deleteMyAccount") {
      throw new Error("Unsupported action.");
    }

    const user = await getAuthenticatedUser(req);
    const serviceClient = getServiceClient();

    const { error } = await serviceClient.auth.admin.deleteUser(user.id);
    if (error) {
      throw new Error(error.message ?? "Failed to delete account.");
    }

    return new Response(
      JSON.stringify({ success: true, userId: user.id }),
      {
        headers: { ...corsHeaders(req), "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error: any) {
    const rawMessage = String(error?.message ?? "Unexpected error");
    console.error("account-center error:", rawMessage);
    // "Sign in…" / "Unsupported action." / "Method not allowed." are safe and
    // user-actionable; anything else (e.g. internal admin API errors) is masked.
    const safeMessages = new Set([
      "Sign in to manage your account.",
      "Unsupported action.",
      "Method not allowed.",
    ]);
    const clientMessage = safeMessages.has(rawMessage)
      ? rawMessage
      : "Something went wrong handling your request. Please try again.";
    return new Response(JSON.stringify({ error: clientMessage }), {
      headers: { ...corsHeaders(req), "Content-Type": "application/json" },
      status: 400,
    });
  }
});
