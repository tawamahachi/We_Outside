// Ingests EcoCash confirmation SMSes forwarded from the merchant phone
// (MacroDroid HTTP POST — see docs/ecocash-sms-forwarder.md).
//
// NOT JWT-gated (verify_jwt = false in config.toml) — the forwarder sends a
// shared `x-sms-secret` header matching SMS_HOOK_SECRET, compared in constant
// time (same pattern as send-welcome-email).
//
// Contract with the forwarder, which queue-retries on failure:
//  * Every raw SMS is stored, parseable or not — money never silently vanishes.
//  * Redelivery of the SAME SMS is answered 200 without side effects
//    (dedupe on the EcoCash approval code via UNIQUE (source, external_ref)).
//  * Only a genuine storage failure returns 5xx, so the forwarder retries.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import {
  looksLikeEcocashTransfer,
  parseEcocashSms,
} from "../_shared/ecocash-sms.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sms-secret",
};

const SMS_HOOK_SECRET = Deno.env.get("SMS_HOOK_SECRET") ?? "";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  // trim(): phone-side copy-paste loves to smuggle in trailing whitespace,
  // and whitespace can never be part of the hex secret.
  const provided = (req.headers.get("x-sms-secret") ?? "").trim();
  if (!SMS_HOOK_SECRET || !constantTimeEqual(provided, SMS_HOOK_SECRET.trim())) {
    return json({ error: "Unauthorized." }, 401);
  }

  const body = await req.json().catch(() => null);
  const rawSms = String(body?.body ?? "").trim();
  if (!rawSms) {
    // Permanently malformed — a retry would fail identically, so 400 not 5xx.
    return json({ error: "Missing SMS body." }, 400);
  }
  const receivedAtMs = Date.parse(String(body?.received_at ?? ""));
  const receivedAt = Number.isFinite(receivedAtMs)
    ? new Date(receivedAtMs).toISOString()
    : new Date().toISOString();

  const supabase = getServiceClient();
  const parsed = parseEcocashSms(rawSms);

  try {
    if (!parsed) {
      const { data: row, error } = await supabase
        .from("payments_received")
        .insert({ raw_sms: rawSms, received_at: receivedAt, parsed_ok: false })
        .select("id")
        .single();
      if (error) throw error;

      // Alert only when a real transfer failed to parse (format drift) —
      // promos/balance messages are stored quietly.
      if (looksLikeEcocashTransfer(rawSms)) {
        const { error: exError } = await supabase
          .from("payment_exceptions")
          .insert({
            payment_id: row.id,
            reason: "parse_failed",
            detail: { raw_sms: rawSms },
          });
        if (exError) console.error("parse_failed exception insert:", exError);
      }
      return json({ stored: true, parsed: false }, 200);
    }

    const { data: row, error } = await supabase
      .from("payments_received")
      .insert({
        source: "ecocash_sms",
        raw_sms: rawSms,
        sender_name: parsed.senderName,
        amount: parsed.amount, // decimal string → numeric; never a JS float
        currency: parsed.currency,
        external_ref: parsed.ref,
        received_at: receivedAt,
        parsed_ok: true,
      })
      .select("id")
      .single();

    if (error?.code === "23505") {
      // Same approval code already stored. Forwarder redelivery of the same
      // SMS is expected (queue-retry) → silent 200. A DIFFERENT SMS claiming
      // the same code is replay/fraud → exception for the admin.
      const { data: existing } = await supabase
        .from("payments_received")
        .select("id, raw_sms")
        .eq("source", "ecocash_sms")
        .eq("external_ref", parsed.ref)
        .maybeSingle();
      if (existing && existing.raw_sms === rawSms) {
        return json({ stored: false, duplicate: "redelivery" }, 200);
      }
      const { error: exError } = await supabase
        .from("payment_exceptions")
        .insert({
          payment_id: existing?.id ?? null,
          reason: "duplicate_ref",
          detail: { raw_sms: rawSms, external_ref: parsed.ref },
        });
      if (exError) console.error("duplicate_ref exception insert:", exError);
      return json({ stored: false, duplicate: "ref_conflict" }, 200);
    }
    if (error) throw error;

    return json({ stored: true, parsed: true, id: row.id }, 200);
  } catch (error) {
    console.error("sms-ingest error:", error);
    // 5xx so the forwarder queues and retries — never drop a payment SMS.
    return json({ error: "Storage failed, retry." }, 500);
  }
});
