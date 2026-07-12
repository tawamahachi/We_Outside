// Sends a one-time welcome email via Resend.
//
// Called server-to-server by the public.handle_new_user() trigger over pg_net
// (see migration 20260630120000). It is therefore NOT JWT-gated (verify_jwt =
// false in config.toml) — instead it requires a shared `x-welcome-secret` header
// that matches WELCOME_HOOK_SECRET, compared in constant time so only the DB
// (which holds the secret) can trigger sends.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-welcome-secret",
};

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const WELCOME_EMAIL_FROM =
  Deno.env.get("WELCOME_EMAIL_FROM") ?? "We Outside <hello@weoutside.co.zw>";
const WELCOME_HOOK_SECRET = Deno.env.get("WELCOME_HOOK_SECRET") ?? "";
const APP_WEB_URL = Deno.env.get("APP_URL") ?? "https://app.weoutside.co.zw";

/** Length-safe constant-time string comparison. */
function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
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

function renderWelcomeText(name: string): string {
  const greeting = name ? `Hi ${name},` : "Hi there,";
  return `${greeting}

Welcome to We Outside — your guide to the best of Harare. Plan a night out with AI, find spots that are buzzing right now, and save the places that match your vibe.

Open We Outside: ${APP_WEB_URL}

See you out there,
The We Outside team

Harare, Zimbabwe · weoutside.co.zw`;
}

function renderWelcomeHtml(name: string): string {
  const greeting = name ? `Hi ${escapeHtml(name)},` : "Hi there,";
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F4F1EA;">
    <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">
      Your guide to the best of Harare — plan a night out with AI and find what's buzzing.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1EA;padding:32px 0;">
      <tr><td align="center">
        <table role="presentation" width="100%" style="max-width:520px;background:#FBFAF5;border-radius:18px;overflow:hidden;border:1px solid #E4DAC8;">
          <tr><td style="background:#2E2A24;padding:26px 32px;">
            <div style="font-family:Georgia,'Times New Roman',serif;color:#F4F1EA;font-size:26px;font-weight:700;letter-spacing:1px;">WE OUTSIDE</div>
          </td></tr>
          <tr><td style="padding:32px;font-family:-apple-system,'Segoe UI',Roboto,sans-serif;color:#2E2A24;">
            <p style="font-size:18px;font-weight:700;margin:0 0 12px;">${greeting}</p>
            <p style="font-size:15px;line-height:22px;color:#4a443c;margin:0 0 20px;">
              Welcome to We Outside — your guide to the best of Harare. Plan a night
              out with AI, find spots that are buzzing right now, and save the places
              that match your vibe.
            </p>
            <a href="${APP_WEB_URL}" style="display:inline-block;background:#C96E3F;color:#ffffff;text-decoration:none;font-family:-apple-system,'Segoe UI',Roboto,sans-serif;font-size:15px;font-weight:700;padding:13px 26px;border-radius:14px;">Open We Outside &rarr;</a>
            <p style="font-size:13px;line-height:20px;color:#6A6258;margin:26px 0 0;">
              See you out there,<br/>The We Outside team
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
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      throw new Error("Method not allowed.");
    }

    // Shared-secret gate. Reject anything that isn't the DB trigger.
    const provided = req.headers.get("x-welcome-secret") ?? "";
    if (
      !WELCOME_HOOK_SECRET ||
      !constantTimeEqual(provided, WELCOME_HOOK_SECRET)
    ) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    const body = await req.json().catch(() => ({}));
    const email = String(body?.email ?? "").trim();
    const name = String(body?.name ?? "").trim();
    if (!email) {
      throw new Error("Missing email.");
    }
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
        reply_to: "hello@weoutside.co.zw",
        subject: "Welcome to We Outside 🎉",
        html: renderWelcomeHtml(name),
        text: renderWelcomeText(name),
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("Resend error:", res.status, detail);
      throw new Error("Failed to send welcome email.");
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const rawMessage = String((error as { message?: string })?.message ?? "Unexpected error");
    console.error("send-welcome-email error:", rawMessage);
    // Only echo safe, caller-actionable messages; mask everything else.
    const safeMessages = new Set(["Method not allowed.", "Missing email."]);
    const clientMessage = safeMessages.has(rawMessage)
      ? rawMessage
      : "Something went wrong sending the email.";
    return new Response(JSON.stringify({ error: clientMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
