// EcoCash merchant confirmation SMS parser — pure functions, no imports, so it
// runs identically in the app (React Native), the sms-ingest edge function
// (Deno, via the _shared copy made by scripts/sync-shared.mjs) and Vitest.
//
// Built against real forwarded SMSes (2026 format). Whitespace and line breaks
// vary wildly between messages, so everything is matched on a
// whitespace-collapsed copy. Canonical shape:
//
//   Transfer Confirmation: USD 12.00 from RUMBIDZAI MAHACHI.
//   Approval Code: PP260507.1414.T4258121 New balance: USD 33.19.
//
// Note: the SMS carries the payer's registered NAME, never their phone number —
// matching keys on (normalized name, amount). Amounts stay strings end to end;
// Postgres compares them as numeric. USD only by design: ZiG (or any future
// format drift) fails to parse, the raw SMS is stored with parsed_ok = false
// and a parse_failed exception alerts the admin — money is never silently lost.

export type ParsedEcocashSms = {
  amount: string; // e.g. "12.00" — decimal string, never a float
  currency: "USD";
  ref: string; // e.g. "PP260507.1414.T4258121" — the dedupe/replay key
  senderName: string; // normalized, e.g. "RUMBIDZAI MAHACHI"
};

/**
 * Canonical form for payer names on both sides of a match: uppercase, every
 * run of non-letters (dots, hyphens, apostrophes, digits, newlines) becomes a
 * single space. MUST stay in sync with public.normalize_sender_name() in
 * migration 20260710010000.
 */
export function normalizeSenderName(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]+/g, " ")
    .trim();
}

/**
 * True if the SMS is a money-in transfer confirmation. Used to decide whether
 * a parse failure is alert-worthy (format drift on a real payment) or just an
 * unrelated EcoCash message (promo, balance, airtime) to store quietly.
 */
export function looksLikeEcocashTransfer(body: string): boolean {
  return /transfer\s+confirmation/i.test(body);
}

const TRANSFER_RE =
  /transfer\s+confirmation:\s*USD\s*([\d,]+\.\d{2})\s*from\s+(.+?)\.?\s*approval\s+code:?\s*(PP\d{6}\.\d{4}\.T\d+)/i;

export function parseEcocashSms(body: string): ParsedEcocashSms | null {
  const text = body.replace(/\s+/g, " ").trim();
  const m = text.match(TRANSFER_RE);
  if (!m) return null;

  const senderName = normalizeSenderName(m[2]);
  if (!senderName) return null;

  return {
    amount: m[1].replace(/,/g, ""),
    currency: "USD",
    ref: m[3].toUpperCase(),
    senderName,
  };
}
