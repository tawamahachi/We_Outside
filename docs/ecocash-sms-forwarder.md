# EcoCash SMS Forwarder — Phone Setup

The merchant phone (the one receiving EcoCash confirmation SMSes for
**0783322331**) forwards every EcoCash SMS to the `sms-ingest` edge function,
which parses it, records it in `payments_received`, and auto-matches it against
pending subscriptions. This document is the one-time phone setup plus the test
harness.

Secrets referenced below (never commit values):

| Placeholder | Where it lives |
|---|---|
| `<SMS_HOOK_SECRET>` | `supabase secrets list` → `SMS_HOOK_SECRET` (also the MacroDroid header value) |
| Ingest URL | `https://jtyqoqyrfujwmiefbhba.supabase.co/functions/v1/sms-ingest` |

## MacroDroid macro (Android)

Install [MacroDroid](https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid),
then create one macro:

**Trigger** — `SMS Received`
- Option: *Contains text*, or *From sender* if your Android exposes it
- Sender filter: `EcoCash` (the alphanumeric sender ID)
- Forward **all** EcoCash SMSes — the server quietly stores non-payment
  messages (promos, balance notices) and only alerts on real transfer
  confirmations that fail to parse. Do NOT filter on "Transfer Confirmation"
  in MacroDroid; if EcoCash ever rewords the SMS you'd silently drop payments.

**Action** — `HTTP Request`
- Method: `POST`
- URL: the ingest URL above
- Content type: `application/json`
- Request headers: `x-sms-secret` = `<SMS_HOOK_SECRET>`
- Body (magic text buttons insert the bracketed tokens):

```json
{"from":"[sms_number]","body":"[sms_message]"}
```

- In the HTTP Request options enable **"Follow redirects"** and set a generous
  timeout (30s) — Zimbabwean mobile data can be slow.

**Constraints** — none (must fire on any network, any battery state).

## Retry / offline safety net

The server is idempotent: re-sending the same SMS is answered 200 with no side
effects (dedupe on the approval code), so retries are always safe.

1. In the HTTP Request action, enable MacroDroid's retry option if your
   version has it (*"Retry on failure"*).
2. Add a catch-all second macro for outages:
   - **Trigger**: `Connectivity → Internet Available` (fires when data returns)
   - **Action**: `HTTP Request` re-posting the *last* EcoCash SMS —
     `[sms_message]` isn't available here, so use MacroDroid variables:
     in macro 1, before the HTTP action, add `Set Variable` →
     `last_ecocash_sms = [sms_message]`; in macro 2 post
     `{"from":"EcoCash","body":"[v=last_ecocash_sms]"}`.
   - This only replays the most recent SMS. For longer outages, the daily
     digest's "older payments still unmatched" / a user's "I paid but nothing
     happened" screenshot fallback catch the rest — and the SMSes stay in the
     inbox for manual curl replay (below).
3. Android settings on the phone:
   - Battery optimisation: **exempt MacroDroid** (Settings → Apps → MacroDroid
     → Battery → Unrestricted).
   - Data saver: allow MacroDroid unrestricted data.
   - MIUI/Huawei phones: also enable *Autostart* for MacroDroid.

## Test harness (curl)

Replay any SMS by hand (or test the pipeline end-to-end):

```bash
curl -s -X POST "https://jtyqoqyrfujwmiefbhba.supabase.co/functions/v1/sms-ingest" \
  -H "x-sms-secret: <SMS_HOOK_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{"from":"EcoCash","body":"Transfer Confirmation: USD 0.99 from TEST PAYER PERSON. Approval Code: PPTEST.0001.T0000001 New balance: USD 1.00"}'
```

Expected responses:
- new SMS → `{"stored":true,"parsed":true,"id":"..."}`
- exact replay → `{"stored":false,"duplicate":"redelivery"}` (no side effects)
- unparseable transfer → `{"stored":true,"parsed":false}` + Telegram alert
- wrong/missing secret → 401

## What runs server-side (for reference)

- `payments_received` insert → matcher trigger → auto-grant or
  `payment_exceptions` row → Telegram alert with Approve/Reject buttons.
- pg_cron jobs: `expire-pending-payments` (5 min), `rematch-unconsumed-payments`
  (10 min — also pairs up pay-first users), `payment-daily-summary`
  (20:00 Harare, Telegram digest).

## Audit & RLS spot-checks (SQL editor)

Every grant traces back to a source (run as `postgres`):

```sql
-- Each grant entry names its SMS payment / submission / admin action
select u.user_id, u.tier, g.value
from user_subscriptions u, jsonb_array_elements(u.metadata->'grants') g
order by u.updated_at desc limit 20;

-- Orphan check: consumed payments must be referenced by a matched pending,
-- an approved exception, or an approved submission
select pr.id, pr.amount, pr.external_ref
from payments_received pr
where pr.consumed
  and not exists (select 1 from pending_payments where matched_payment_id = pr.id)
  and not exists (select 1 from payment_exceptions
                  where payment_id = pr.id and status = 'approved');
```

RLS (run in the SQL editor's role-switching block):

```sql
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub":"<some-user-uuid>","role":"authenticated"}';
select count(*) from payments_received;   -- 0 rows
select count(*) from payment_exceptions;  -- 0 rows
select count(*) from pending_payments;    -- only own rows
rollback;
```
