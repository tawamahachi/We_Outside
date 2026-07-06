// Invites a new portal admin. Callable only by an existing admin (verified
// below via is_app_admin(), not just "any authenticated user" — that's the one
// check this function exists to enforce). Two outcomes depending on whether
// the target email already has an auth.users row:
//  - brand new email  -> Supabase's own inviteUserByEmail (sends its built-in
//    invite template).
//  - existing email (e.g. a consumer OTP/Google account being promoted) ->
//    inviteUserByEmail errors "already registered", so we fall back to
//    generateLink({type:'recovery'}) and send our own email via Resend, reusing
//    the send-welcome-email template style.
// Either path upserts public.app_admins with must_set_password = true; a
// re-invite of an already-set-up admin (role/username change) must not regress
// that flag back to true, so conflicts are handled as an explicit
// select-then-update rather than a blind upsert.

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

// Mirrors lib/auth-validation.ts's EMAIL_RE / username CHECK constraint
// (migration 20260701010000). Keep in sync if either changes — Deno edge
// functions can't share code with the RN app's lib/ directly.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9_.]{3,32}$/;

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

  const { data: isAdmin, error: adminCheckError } = await client.rpc(
    "is_app_admin",
  );
  if (adminCheckError || !isAdmin) {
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

function renderAdminInviteHtml(actionLink: string): string {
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
            <p style="font-size:18px;font-weight:700;margin:0 0 12px;">You've been added as an admin</p>
            <p style="font-size:15px;line-height:22px;color:#4a443c;margin:0 0 20px;">
              You now have access to the We Outside admin portal. Set a password
              to finish activating your account.
            </p>
            <a href="${escapeHtml(actionLink)}" style="display:inline-block;background:#C96E3F;color:#ffffff;text-decoration:none;font-family:-apple-system,'Segoe UI',Roboto,sans-serif;font-size:15px;font-weight:700;padding:13px 26px;border-radius:14px;">Set your password &rarr;</a>
            <p style="font-size:13px;line-height:20px;color:#6A6258;margin:26px 0 0;">
              If you weren't expecting this, you can ignore this email.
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
    const username = String(body?.username ?? "").trim().toLowerCase();
    const role = String(body?.role ?? "admin") === "editor" ? "editor" : "admin";

    if (!EMAIL_RE.test(email)) {
      throw new Error("Enter a valid email address.");
    }
    if (!USERNAME_RE.test(username)) {
      throw new Error(
        "Username must be 3-32 characters: letters, numbers, underscore, or period.",
      );
    }

    const serviceClient = getServiceClient();

    const { data: usernameOwner } = await serviceClient
      .from("app_admins")
      .select("user_id")
      .eq("username", username)
      .maybeSingle();

    if (usernameOwner) {
      const { data: ownerData } = await serviceClient.auth.admin.getUserById(
        usernameOwner.user_id,
      );
      if ((ownerData?.user?.email ?? "").toLowerCase() !== email) {
        throw new Error("That username is already taken.");
      }
    }

    const redirectTo = `${PORTAL_URL}/set-admin-password`;

    let targetUserId: string;
    let path: "invited_new" | "invited_existing";

    const { data: inviteData, error: inviteError } =
      await serviceClient.auth.admin.inviteUserByEmail(email, { redirectTo });

    if (!inviteError && inviteData?.user) {
      targetUserId = inviteData.user.id;
      path = "invited_new";
    } else {
      const alreadyExists =
        (inviteError as { code?: string } | null)?.code === "email_exists" ||
        inviteError?.status === 422 ||
        (inviteError?.message ?? "").toLowerCase().includes("already");

      if (!alreadyExists) {
        console.error("admin-invite inviteUserByEmail error:", inviteError?.message);
        throw new Error("Failed to send invite.");
      }

      const { data: linkData, error: linkError } =
        await serviceClient.auth.admin.generateLink({
          type: "recovery",
          email,
          options: { redirectTo },
        });

      if (linkError || !linkData?.user || !linkData?.properties?.action_link) {
        console.error("admin-invite generateLink error:", linkError?.message);
        throw new Error("Failed to send invite.");
      }

      targetUserId = linkData.user.id;
      path = "invited_existing";

      if (!RESEND_API_KEY) {
        throw new Error("Email service is not configured.");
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
          html: renderAdminInviteHtml(linkData.properties.action_link),
        }),
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        console.error("admin-invite Resend error:", res.status, detail);
        throw new Error("Failed to send invite.");
      }
    }

    const invitedAt = new Date().toISOString();
    const { data: existingRow } = await serviceClient
      .from("app_admins")
      .select("user_id")
      .eq("user_id", targetUserId)
      .maybeSingle();

    if (existingRow) {
      const { error: updateError } = await serviceClient
        .from("app_admins")
        .update({ role, username, invited_by: caller.id, invited_at: invitedAt })
        .eq("user_id", targetUserId);
      if (updateError) {
        console.error("admin-invite app_admins update error:", updateError.message);
        throw new Error("Failed to send invite.");
      }
    } else {
      const { error: insertError } = await serviceClient.from("app_admins").insert({
        user_id: targetUserId,
        role,
        username,
        must_set_password: true,
        invited_by: caller.id,
        invited_at: invitedAt,
      });
      if (insertError) {
        console.error("admin-invite app_admins insert error:", insertError.message);
        throw new Error("Failed to send invite.");
      }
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
      "Username must be 3-32 characters: letters, numbers, underscore, or period.",
      "That username is already taken.",
      "Failed to send invite.",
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
