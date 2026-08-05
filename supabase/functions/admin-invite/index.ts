// Grants portal admin rights to an email address. Callable only by a full
// admin (verified below via is_full_admin(), not "any authenticated user" and
// not merely "any portal user" — that's the one check this function exists to
// enforce, and without the role check an editor could promote itself).
//
// There is no password and no invite token: the new admin signs in at the
// portal with the same email OTP the consumer app uses, so all this does is
//   1. resolve (or create) the auth.users row for that email,
//   2. upsert public.app_admins,
//   3. email them that they're an admin, with a link to the portal sign-in.
// Re-submitting the same email is therefore a role change + a resend, not a
// second invite.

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
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const WELCOME_EMAIL_FROM =
  Deno.env.get("WELCOME_EMAIL_FROM") ?? "We Outside <hello@weoutside.co.zw>";
const PORTAL_URL = Deno.env.get("PORTAL_URL") ?? "https://portal.weoutside.co.zw";

// Mirrors lib/auth-validation.ts's EMAIL_RE. Keep in sync — Deno edge functions
// can't share code with the RN app's lib/ directly.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getServiceClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Supabase service role credentials are not configured.");
  }
  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function requireAdmin(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();

  if (!token || !supabaseUrl || !supabaseAnonKey) {
    throw new Error("Sign in as an admin to continue.");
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
    throw new Error("Sign in as an admin to continue.");
  }

  const { data: isFullAdmin, error: adminCheckError } = await client.rpc(
    "is_full_admin",
  );
  if (adminCheckError || !isFullAdmin) {
    throw new Error("Admin privileges required.");
  }

  return user;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      (({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }) as Record<string, string>)[c],
  );
}

function renderAdminGrantedHtml(portalUrl: string, role: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F4F1EA;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1EA;padding:32px 0;">
      <tr><td align="center">
        <table role="presentation" width="100%" style="max-width:520px;background:#FBFAF5;border-radius:18px;overflow:hidden;border:1px solid #E4DAC8;">
          <tr><td style="background:#2E2A24;padding:26px 32px;">
            <div style="font-family:Georgia,'Times New Roman',serif;color:#F4F1EA;font-size:26px;font-weight:700;letter-spacing:1px;">WE OUTSIDE</div>
          </td></tr>
          <tr><td style="padding:32px;font-family:-apple-system,'Segoe UI',Roboto,sans-serif;color:#2E2A24;">
            <p style="font-size:18px;font-weight:700;margin:0 0 12px;">You're now a We Outside ${escapeHtml(role)}</p>
            <p style="font-size:15px;line-height:22px;color:#4a443c;margin:0 0 20px;">
              Your account has been given access to the We Outside admin portal.
              There's no separate password — sign in with this email address and
              we'll send you a 6-digit code, exactly like the app.
            </p>
            <a href="${escapeHtml(portalUrl)}" style="display:inline-block;background:#C96E3F;color:#ffffff;text-decoration:none;font-family:-apple-system,'Segoe UI',Roboto,sans-serif;font-size:15px;font-weight:700;padding:13px 26px;border-radius:14px;">Open the admin portal &rarr;</a>
            <p style="font-size:13px;line-height:20px;color:#6A6258;margin:26px 0 0;">
              If you weren't expecting this, you can ignore this email — nothing
              on your account changed.
            </p>
          </td></tr>
          <tr><td style="padding:18px 32px;border-top:1px solid #E4DAC8;font-family:-apple-system,'Segoe UI',Roboto,sans-serif;font-size:11px;color:#9a9080;">
            Harare, Zimbabwe &middot; weoutside.co.zw
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(req) });
  }

  try {
    if (req.method !== "POST") {
      throw new Error("Method not allowed.");
    }

    const caller = await requireAdmin(req);

    const body = await req.json().catch(() => ({}));
    const email = String(body?.email ?? "").trim().toLowerCase();
    const role = String(body?.role ?? "admin") === "editor" ? "editor" : "admin";

    if (!EMAIL_RE.test(email)) {
      throw new Error("Enter a valid email address.");
    }
    if (!RESEND_API_KEY) {
      throw new Error("Email service is not configured.");
    }

    const serviceClient = getServiceClient();

    const { data: existingUserId, error: lookupError } = await serviceClient.rpc(
      "admin_user_id_by_email",
      { p_email: email },
    );
    if (lookupError) {
      console.error("admin-invite lookup error:", lookupError.message);
      throw new Error("Failed to add admin.");
    }

    let targetUserId = existingUserId as string | null;
    const path: "granted_new" | "granted_existing" = targetUserId
      ? "granted_existing"
      : "granted_new";

    if (!targetUserId) {
      // Confirmed with no password: OTP sign-in works immediately, and the
      // handle_new_user() trigger still lays down their profile row.
      const { data: created, error: createError } =
        await serviceClient.auth.admin.createUser({
          email,
          email_confirm: true,
        });
      if (createError || !created?.user) {
        console.error("admin-invite createUser error:", createError?.message);
        throw new Error("Failed to add admin.");
      }
      targetUserId = created.user.id;
    }

    const { error: upsertError } = await serviceClient.from("app_admins").upsert(
      {
        user_id: targetUserId,
        role,
        invited_by: caller.id,
        invited_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (upsertError) {
      console.error("admin-invite app_admins upsert error:", upsertError.message);
      throw new Error("Failed to add admin.");
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: WELCOME_EMAIL_FROM,
        to: email,
        subject: "You've been added as a We Outside admin",
        html: renderAdminGrantedHtml(PORTAL_URL, role),
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("admin-invite Resend error:", res.status, detail);
      // The role is already granted — say so rather than implying nothing
      // happened, or the caller re-submits chasing a successful email.
      throw new Error("Admin access granted, but the email failed to send.");
    }

    return new Response(
      JSON.stringify({ success: true, userId: targetUserId, path }),
      {
        headers: { ...corsHeaders(req), "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error) {
    const rawMessage = String((error as { message?: string })?.message ?? "Unexpected error");
    console.error("admin-invite error:", rawMessage);
    const safeMessages = new Set([
      "Method not allowed.",
      "Sign in as an admin to continue.",
      "Admin privileges required.",
      "Enter a valid email address.",
      "Failed to add admin.",
      "Admin access granted, but the email failed to send.",
      "Email service is not configured.",
    ]);
    const clientMessage = safeMessages.has(rawMessage)
      ? rawMessage
      : "Something went wrong. Please try again.";
    return new Response(JSON.stringify({ error: clientMessage }), {
      headers: { ...corsHeaders(req), "Content-Type": "application/json" },
      status: 400,
    });
  }
});
