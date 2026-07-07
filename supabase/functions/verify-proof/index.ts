// Screenshot-fallback verifier: when a user uploads EcoCash payment proof
// (payment_submissions insert), this function OCRs the screenshot with
// DeepSeek vision and cross-checks the extracted transaction against
// payments_received — the SMS ledger is the only source of truth.
//
//   * Extracted ref (or sender name + amount) matches an unconsumed SMS row
//     → consume it, grant the subscription, auto-approve the submission.
//   * Anything else → screenshot_unverified exception → Telegram alert (the
//     payment_exceptions trigger fires it automatically). NEVER grant from a
//     screenshot alone — screenshots can be faked; SMS rows can't.
//
// Called server-to-server by the payment_submissions DB trigger over pg_net
// (see migration 20260713000000); gated by x-proof-secret / PROOF_HOOK_SECRET.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { normalizeSenderName } from "../_shared/ecocash-sms.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-proof-secret",
};

const PROOF_HOOK_SECRET = Deno.env.get("PROOF_HOOK_SECRET") ?? "";
const DEEPSEEK_API_KEY = Deno.env.get("DEEPSEEK_API_KEY") ?? "";
const DEEPSEEK_MODEL = Deno.env.get("DEEPSEEK_MODEL") ?? "deepseek-v4-flash";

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

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/** Same token-subset rule as public.sender_names_match in SQL. */
function namesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ta = a.split(" ");
  const tb = b.split(" ");
  const subset = (x: string[], y: string[]) => x.every((t) => y.includes(t));
  return subset(ta, tb) || subset(tb, ta);
}

type Extracted = {
  ecocash_ref: string | null;
  amount: string | null;
  sender_name: string | null;
};

/** DeepSeek vision OCR — same request shape as curate-vibe's analyzeMenuImage. */
async function extractFromScreenshot(
  imageBase64: string,
  mimeType: string,
): Promise<Extracted> {
  const systemPrompt = `You are verifying an EcoCash (Zimbabwe mobile money) payment confirmation screenshot.
Extract the transaction details EXACTLY as shown. A confirmation contains an approval code like "PP260426.2212.T3945986".

Return ONLY valid JSON with this exact structure:
{
  "ecocash_ref": "the approval code exactly as shown, or null if not visible",
  "amount": "the transfer amount as a decimal string like \\"2.99\\" (no currency symbol), or null",
  "sender_name": "the sender's full name as shown, or null"
}

Rules:
- Copy the approval code character-for-character. Do not guess missing characters — use null instead.
- If the image is not an EcoCash confirmation, return all three fields as null.`;

  const messages = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: [
        { type: "text", text: "Extract the EcoCash transaction details from this screenshot." },
        {
          type: "image_url",
          image_url: { url: `data:${mimeType};base64,${imageBase64}` },
        },
      ],
    },
  ];

  // Retry-on-empty like curate-vibe: deepseek json_object mode can return
  // blank content deterministically; a perturbed retry breaks it loose.
  let content = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages,
        response_format: { type: "json_object" },
        max_tokens: 400,
        temperature: attempt === 1 ? 0 : 0.4 * attempt,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`DeepSeek error ${res.status}: ${detail.slice(0, 200)}`);
    }
    const data = await res.json();
    content = data.choices?.[0]?.message?.content ?? "";
    if (content.trim()) break;
    console.warn(`DeepSeek empty content, attempt ${attempt}/3`);
  }

  const parsed = JSON.parse(content);
  const rawAmount = parsed?.amount;
  const amountNum = rawAmount == null ? NaN : Number(String(rawAmount).replace(/[^0-9.]/g, ""));
  return {
    ecocash_ref: parsed?.ecocash_ref ? String(parsed.ecocash_ref).toUpperCase().trim() : null,
    amount: Number.isFinite(amountNum) && amountNum > 0 ? amountNum.toFixed(2) : null,
    sender_name: parsed?.sender_name ? normalizeSenderName(String(parsed.sender_name)) || null : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }
  const provided = req.headers.get("x-proof-secret") ?? "";
  if (!PROOF_HOOK_SECRET || !constantTimeEqual(provided, PROOF_HOOK_SECRET)) {
    return json({ error: "Unauthorized." }, 401);
  }

  const body = await req.json().catch(() => ({}));
  const submissionId = String(body?.submission_id ?? "");
  if (!submissionId) {
    return json({ error: "Missing submission_id." }, 400);
  }

  const supabase = getServiceClient();

  const { data: sub } = await supabase
    .from("payment_submissions")
    .select("*")
    .eq("id", submissionId)
    .maybeSingle();
  if (!sub || sub.status !== "pending" || !sub.proof_url) {
    return json({ skipped: true }, 200);
  }

  // Anything that stops verification becomes an exception — the admin sees it
  // in Telegram and falls back to manual review, exactly like before.
  const fileException = async (detail: Record<string, unknown>) => {
    const { error } = await supabase.from("payment_exceptions").insert({
      submission_id: submissionId,
      reason: "screenshot_unverified",
      detail,
    });
    if (error) console.error("exception insert failed:", error);
    return json({ verified: false, ...detail }, 200);
  };

  try {
    // Fetch the (private-bucket) screenshot via a short-lived signed URL —
    // same pattern the admin review UI uses.
    const { data: signed, error: signError } = await supabase.storage
      .from("payment-proofs")
      .createSignedUrl(sub.proof_url, 300);
    if (signError || !signed?.signedUrl) {
      return await fileException({ stage: "storage", error: signError?.message ?? "no url" });
    }
    const imgRes = await fetch(signed.signedUrl);
    if (!imgRes.ok) {
      return await fileException({ stage: "fetch", error: `HTTP ${imgRes.status}` });
    }
    const ext = (sub.proof_url.split(".").pop() ?? "jpg").toLowerCase();
    const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    const imageBase64 = toBase64(await imgRes.arrayBuffer());

    const extracted = await extractFromScreenshot(imageBase64, mime);

    // Cross-check against the SMS ledger: exact ref first, then
    // name+amount within a 3-day window.
    let payment: { id: string; consumed: boolean } | null = null;
    if (extracted.ecocash_ref) {
      const { data } = await supabase
        .from("payments_received")
        .select("id, consumed, parsed_ok")
        .eq("source", "ecocash_sms")
        .eq("external_ref", extracted.ecocash_ref)
        .maybeSingle();
      if (data?.parsed_ok) payment = data;
    }
    if (!payment && extracted.sender_name && extracted.amount) {
      const since = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
      const { data: candidates } = await supabase
        .from("payments_received")
        .select("id, consumed, parsed_ok, sender_name")
        .eq("source", "ecocash_sms")
        .eq("amount", extracted.amount)
        .eq("consumed", false)
        .gte("received_at", since);
      payment =
        (candidates ?? []).find(
          (c) => c.parsed_ok && namesMatch(c.sender_name ?? "", extracted.sender_name!),
        ) ?? null;
    }

    if (!payment) {
      return await fileException({ stage: "no_sms_match", extracted });
    }
    if (payment.consumed) {
      return await fileException({ stage: "payment_already_used", extracted, payment_id: payment.id });
    }

    const { data: result, error: rpcError } = await supabase.rpc(
      "approve_submission_with_payment",
      { p_submission_id: submissionId, p_payment_id: payment.id },
    );
    if (rpcError) {
      return await fileException({ stage: "grant", error: rpcError.message, payment_id: payment.id });
    }
    if (result?.outcome !== "granted") {
      return await fileException({ stage: "grant", ...result, payment_id: payment.id, extracted });
    }

    return json({ verified: true, outcome: result }, 200);
  } catch (error) {
    console.error("verify-proof error:", error);
    return await fileException({
      stage: "vision",
      error: String((error as { message?: string })?.message ?? error).slice(0, 300),
    });
  }
});
