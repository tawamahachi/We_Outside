// Telegram alerts for payment exceptions, resolved with native callback buttons.
//
// Routes:
//   POST /notify-telegram          — called by the payment_exceptions DB trigger
//                                    over pg_net (see migration 20260712000000),
//                                    gated by x-telegram-secret (constant time).
//                                    Body: { exception_id } or { summary } (the
//                                    daily digest cron reuses this function).
//   POST /notify-telegram/webhook  — Telegram's Bot API webhook, delivering
//                                    Approve/Reject button taps. Gated by the
//                                    X-Telegram-Bot-Api-Secret-Token header set
//                                    at setWebhook time (= TELEGRAM_LINK_SECRET).
//
// Why callback buttons, not URL buttons: the Supabase gateway force-serves
// function responses as text/plain (sandbox CSP), so HTML result pages can't
// render — and Android link scanners prefetch URLs, consuming single-use GET
// links before the admin's browser ever opens them. callback_data never leaves
// Telegram, so there is nothing to prefetch and no page to render.
//
// One-time setup after deploy (registers the webhook):
//   curl "https://api.telegram.org/bot$TOKEN/setWebhook" \
//     --data-urlencode "url=https://<ref>.supabase.co/functions/v1/notify-telegram/webhook" \
//     --data-urlencode "secret_token=$TELEGRAM_LINK_SECRET" \
//     --data-urlencode 'allowed_updates=["callback_query"]'

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-telegram-secret",
};

const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const TELEGRAM_CHAT_ID = Deno.env.get("TELEGRAM_CHAT_ID") ?? "";
const TELEGRAM_HOOK_SECRET = Deno.env.get("TELEGRAM_HOOK_SECRET") ?? "";
const TELEGRAM_LINK_SECRET = Deno.env.get("TELEGRAM_LINK_SECRET") ?? "";

const API = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function getServiceClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } },
  );
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>]/g,
    (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }) as Record<string, string>)[c],
  );
}

async function tg(method: string, payload: Record<string, unknown>): Promise<boolean> {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.error(`${method} failed:`, res.status, await res.text().catch(() => ""));
  }
  return res.ok;
}

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

// ── POST / — exception alert (from DB trigger) or {summary} digest ────────────
async function handleNotify(req: Request): Promise<Response> {
  const provided = req.headers.get("x-telegram-secret") ?? "";
  if (!TELEGRAM_HOOK_SECRET || !constantTimeEqual(provided, TELEGRAM_HOOK_SECRET)) {
    return json({ error: "Unauthorized." }, 401);
  }

  const body = await req.json().catch(() => ({}));

  if (typeof body?.summary === "string" && body.summary) {
    const ok = await tg("sendMessage", {
      chat_id: TELEGRAM_CHAT_ID,
      text: escapeHtml(body.summary),
      parse_mode: "HTML",
    });
    return json({ sent: ok }, ok ? 200 : 502);
  }

  const exceptionId = String(body?.exception_id ?? "");
  if (!exceptionId) {
    return json({ error: "Missing exception_id." }, 400);
  }

  const supabase = getServiceClient();
  const { data: ex } = await supabase
    .from("payment_exceptions")
    .select("*")
    .eq("id", exceptionId)
    .maybeSingle();
  if (!ex) {
    return json({ error: "Exception not found." }, 404);
  }

  const [payRes, pendRes] = await Promise.all([
    ex.payment_id
      ? supabase.from("payments_received").select("*").eq("id", ex.payment_id).maybeSingle()
      : Promise.resolve({ data: null }),
    ex.pending_id
      ? supabase.from("pending_payments").select("*").eq("id", ex.pending_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const pay = payRes.data;
  const pend = pendRes.data;

  let userEmail = "";
  if (pend?.user_id) {
    const { data: userData } = await supabase.auth.admin.getUserById(pend.user_id);
    userEmail = userData?.user?.email ?? "";
  }

  const lines: string[] = [`⚠️ <b>Payment exception: ${escapeHtml(ex.reason)}</b>`];
  if (pay) {
    lines.push(
      `Amount: <b>${escapeHtml(pay.currency ?? "USD")} ${escapeHtml(String(pay.amount ?? "?"))}</b>` +
        (pay.sender_name ? ` from <b>${escapeHtml(pay.sender_name)}</b>` : ""),
    );
    if (pay.external_ref) lines.push(`Ref: <code>${escapeHtml(pay.external_ref)}</code>`);
  }
  if (pend) {
    lines.push(
      `User: <b>${escapeHtml(userEmail || pend.user_id)}</b> — wanted ${escapeHtml(pend.tier)}/${escapeHtml(pend.billing_cycle)}, ` +
        `expected USD ${escapeHtml(String(pend.expected_amount))} from "${escapeHtml(pend.payer_name)}"`,
    );
  }
  if (ex.detail && Object.keys(ex.detail).length > 0 && !pay) {
    lines.push(`Detail: <code>${escapeHtml(JSON.stringify(ex.detail))}</code>`);
  }
  if (pay?.raw_sms) {
    lines.push(`<pre>${escapeHtml(String(pay.raw_sms).slice(0, 300))}</pre>`);
  }
  const grantable = Boolean(ex.payment_id && ex.pending_id);
  if (!grantable) {
    lines.push("<i>Approve = acknowledge only (no user attached to grant).</i>");
  }

  const sent = await tg("sendMessage", {
    chat_id: TELEGRAM_CHAT_ID,
    text: lines.join("\n"),
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [[
        { text: grantable ? "✅ Approve & grant" : "✅ Acknowledge", callback_data: `approve:${ex.id}` },
        { text: "❌ Reject", callback_data: `reject:${ex.id}` },
      ]],
    },
  });
  if (sent) {
    await supabase
      .from("payment_exceptions")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", ex.id);
  }
  return json({ sent }, sent ? 200 : 502);
}

// ── POST /webhook — Approve/Reject button taps from Telegram ──────────────────
async function handleWebhook(req: Request): Promise<Response> {
  const provided = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!TELEGRAM_LINK_SECRET || !constantTimeEqual(provided, TELEGRAM_LINK_SECRET)) {
    return json({ error: "Unauthorized." }, 401);
  }

  // Always answer 200 from here on: Telegram retries non-200s aggressively and
  // a retry storm on a broken update helps nobody.
  const update = await req.json().catch(() => ({}));
  const cb = update?.callback_query;
  if (!cb?.id) return json({ ok: true }, 200);

  const answer = (text: string) =>
    tg("answerCallbackQuery", { callback_query_id: cb.id, text });

  if (String(cb.from?.id ?? "") !== TELEGRAM_CHAT_ID) {
    await answer("Not authorized.");
    return json({ ok: true }, 200);
  }

  const [action, id] = String(cb.data ?? "").split(":");
  if ((action !== "approve" && action !== "reject") || !UUID_RE.test(id ?? "")) {
    await answer("Unrecognised action.");
    return json({ ok: true }, 200);
  }

  const { data, error } = await getServiceClient().rpc("resolve_payment_exception", {
    p_exception_id: id,
    p_decision: action === "approve" ? "approved" : "rejected",
  });
  if (error) {
    console.error("resolve_payment_exception error:", error);
    await answer("Error — check function logs.");
    return json({ ok: true }, 200);
  }

  const outcome = data?.outcome ?? "unknown";
  const resultLine = {
    granted: `✅ Approved — ${data?.tier}/${data?.billing_cycle} granted.`,
    acknowledged: "✅ Closed (acknowledged — nothing to grant).",
    rejected: "❌ Rejected — nothing granted.",
    payment_already_used: "⚠️ Closed — that payment was already spent on another grant.",
    already_resolved: "Already handled earlier.",
  }[outcome as string] ?? `Outcome: ${outcome}`;

  await answer(resultLine);

  // Strip the buttons and pin the outcome under the original alert so the
  // chat history reads as an audit log.
  if (outcome !== "already_resolved" && cb.message?.message_id) {
    await tg("editMessageReplyMarkup", {
      chat_id: cb.message.chat?.id ?? TELEGRAM_CHAT_ID,
      message_id: cb.message.message_id,
      reply_markup: { inline_keyboard: [] },
    });
    await tg("sendMessage", {
      chat_id: TELEGRAM_CHAT_ID,
      text: resultLine,
      reply_parameters: { message_id: cb.message.message_id },
    });
  }
  return json({ ok: true }, 200);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  const url = new URL(req.url);
  try {
    if (req.method === "POST" && url.pathname.endsWith("/webhook")) {
      return await handleWebhook(req);
    }
    if (req.method === "POST") {
      return await handleNotify(req);
    }
    return json({ error: "Method not allowed." }, 405);
  } catch (error) {
    console.error("notify-telegram error:", error);
    return json({ error: "Internal error." }, 500);
  }
});
