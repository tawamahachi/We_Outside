# We Outside — Full System Audit

**Date:** 2026-07-04 · **Scope:** entire repo (Expo/RN app, Supabase edge functions + migrations, CI, config)
**Method:** static review against OWASP, least-privilege, defense-in-depth. Supersedes the 2026-03-27 audit (now stale — several of its findings are fixed; its CRITICAL was based on `.env.local` being tracked, which is no longer true).

## Verdict

The backend has matured a lot since March: RLS is enabled on every user table, content tables are admin-only write, edge functions validate JWTs server-side and mask errors, occupancy reports require a verified visit + rate limiting, account deletion and GDPR export are real, and payment-proof PII is behind a private bucket with signed URLs. **One CRITICAL remains: a real `service_role` key lives in git history and must be rotated.** After that plus the HIGH item, this is close to production-grade for its size.

---

## 🔴 CRITICAL

### C1. `service_role` JWT (and anon key) are in git history
Deleted ETL scripts (`import_locations.js`, `test_db.py`, `check_db.ts`, `import_csv_to_supabase.py`) were committed with keys baked in, then removed and gitignored. Removal does **not** erase history. Decoding the JWTs still reachable via `git rev-list --all` confirms:

```
{"iss":"supabase","ref":"jtyqoqyrfujwmiefbhba","role":"service_role","exp":2088666876}  # valid until 2036
{"iss":"supabase","ref":"jtyqoqyrfujwmiefbhba","role":"anon","exp":2088666876}
```

`service_role` bypasses **all** RLS — full read/write/delete on the entire database. Anyone who has ever cloned the repo (or the host, if the repo is public/leaked) has it.

**Fix (do now, in order):**
1. Rotate the Supabase API keys (Dashboard → Settings → API → roll `service_role` + `anon`). Rotating instantly voids the leaked key — history scrubbing is secondary.
2. Rotate the DeepSeek key and the Resend key if either ever sat in a committed file.
3. Update the keys in Supabase function env + local `.env`/`.env.local`.
4. Scrub history so scanners stop flagging it: `git filter-repo --path import_locations.js --path test_db.py --path check_db.ts --path import_csv_to_supabase.py --invert-paths` (or BFG), then force-push and have collaborators re-clone.
5. Turn on GitHub secret scanning + push protection so this can't recur.

---

## 🟠 HIGH

### H1. `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` ships in the client bundle
`EXPO_PUBLIC_*` vars are compiled into the JS bundle and trivially extractable from an `.apk`/web build. That's correct for the Supabase anon key and the PostHog ingest key (both designed to be public), but a Google Maps key is billable. If it isn't locked down it can be lifted and used to run up your bill.

**Fix:** In Google Cloud Console restrict the key to your Android package name + signing SHA-1, iOS bundle id, and the web referrers (`*.weoutside.co.zw`), and enable only the Maps APIs you use. This can't be verified from the repo — confirm it's set. (This is the one HIGH that isn't already handled in code.)

---

## 🟡 MEDIUM

### M1. AI rate limit fails open
`supabase/functions/curate-vibe/index.ts:135` — if `check_and_increment_ai_rate_limit` returns an error, the code logs and `return`s, letting the request through unmetered. A DB hiccup (or anything that reliably errors the RPC) removes all metering on a shared, paid DeepSeek key → cost/DoS vector.

**Fix:** fail closed on error for anonymous/free tiers (return 429), or add a cheap in-memory backstop counter. Keep fail-open only for paying tiers if availability matters more there.

### M2. Typecheck was failing and blocking the CI deploy pipeline — FIXED
Correcting the first draft of this report: `npm run typecheck` did **not** pass — it had **25 errors** (nullability mismatches where the Supabase-generated types mark view columns `string | null`, but the domain mappers in `ai-planner.ts` / `occupancy.ts` / `restaurants.ts` assume non-null). The `Typecheck` step is a hard gate in the CI `build` job (`.github/workflows/deploy.yml:68`), and `deploy-edge-functions` + `deploy-web` both `needs: build` — so **every deploy was blocked** by these errors, not merely "quality debt."

Fixed on 2026-07-04 by coercing the nullable view columns at each mapper site (behavior-preserving — those columns are never null at runtime). Typecheck is now 0 errors; 57 tests + lint stay green. Separately, 119 `as any` casts remain (67 on `supabase`); the durable fix is regenerating `lib/database.types.ts` (`supabase gen types`) after each migration and dropping the casts — deferred because it needs DB access and `custom_tags` is missing from the current types file.

### M3. Poll votes are anonymously writable to any row
`supabase/migrations/20260327153000_*.sql:122-130` — `plan_poll_votes` has `INSERT WITH CHECK (true)` and `UPDATE USING (true) WITH CHECK (true)`. Anyone with a poll's share link (or who guesses the endpoint) can stuff the ballot or overwrite other people's votes; `voter_token` is never enforced server-side.

**Fix:** move voting behind a `SECURITY DEFINER` RPC keyed on `voter_token` (same pattern already used for `get_shared_plan`/`get_shared_poll`), or add a policy that scopes `UPDATE` to the caller's own `voter_token`. Low blast radius (friend polls), but it's an unauthenticated write-to-any-row.

---

## 🟢 LOW

- **L1. Unauthenticated `submissions` insert** (`001_initial_schema.sql:279`, `Public insert submissions WITH CHECK (true)`) has no rate limit or captcha → spam vector. Add throttling or require auth.
- **L2. Repo hygiene.** Tracked artifacts that shouldn't be: `.next/` build cache, `~$Menus.docx` / `~$enu3.0.docx` (Office lock files), `etl/__pycache__/*.pyc`, `supabase/.temp/*`, and ~9 MB of `data/merged_*.json` dumps (`.backup`, `.pre_munch`) whose data now lives in Supabase. `git rm --cached` them and extend `.gitignore`.
- **L3. CORS `*` on all edge functions.** Fine for JWT-gated endpoints (CORS doesn't protect a bearer-token API), but tightening `Access-Control-Allow-Origin` to your app origins on `account-center`/`admin-invite` is cheap defense-in-depth.
- **L4. `.env` and `.env.local` sit in the working tree.** Correctly gitignored, but ensure no one ever `git add -f`s them; the history incident (C1) started this way.

---

## ✅ Already solid (and fixed since the March audit)

- **Auth:** PKCE on both platforms; native session encrypted at rest (`LargeSecureStore`, AES key in Keychain/Keystore); web localStorage rationale documented; foreground-gated token refresh. Public-route allow-list is unit-tested (`lib/auth-validation.ts`).
- **RLS:** enabled on every user table; content tables are **admin-only write** via `is_app_admin()` (`20260328013000`), superseding the old "any authenticated user" policies.
- **Edge functions:** server-side `getUser(token)` validation, tiered rate limiting, server-side concierge gate, and error masking (no internal detail leaks to clients). `send-welcome-email` uses a constant-time shared-secret check.
- **Occupancy abuse (old HIGH):** `submit_popularity_report` now requires sign-in + a verified visit within 90 days (unless admin) + 4-per-15-min throttle, EWMA-blended. Fully closed.
- **Payment PII (old bug):** `payment-proofs` bucket flipped to private, admin-only read via signed URLs (`20260628030000`).
- **GDPR:** real account deletion (`account-center`) and data export (`lib/account.ts` → `exportCurrentUserData`/`shareCurrentUserDataExport`); legal pages have real content; "Reset AI memory" / cache-clear are wired.
- **Old audit stubs closed:** `ErrorBoundary` wraps the root layout; push token passes `projectId`; "Delete Account" is real, not a fake alert.
- **Share tokens:** 72-bit random (`gen_random_bytes(9)`) via `SECURITY DEFINER` lookup RPCs → no IDOR on shared plans/polls.
- **CI:** `lint → test → build` (build includes `typecheck` + `build:web`); edge/web deploy gated behind it. Auth/vibe/gamification logic has Vitest coverage (57 tests); Maestro e2e flows exist. (The typecheck gate was red — see M2 — now green.)

---

## Priority remediation

| # | Task | Effort | Sev |
|---|------|--------|-----|
| 1 | Rotate Supabase/DeepSeek/Resend keys; scrub git history; enable push protection | 45 min | 🔴 |
| 2 | Lock the Google Maps key to bundle-id/SHA + referrers in GCP | 15 min | 🟠 |
| 3 | Make the AI rate limit fail closed for free/anon tiers | 30 min | 🟡 |
| 4 | Scope poll-vote writes to `voter_token` (RPC or RLS) | 1 hr | 🟡 |
| 5 | Burn down `(supabase as any)` casts, high-traffic files first | ongoing | 🟡 |
| 6 | Throttle public `submissions` inserts; repo-hygiene `git rm --cached` sweep | 1 hr | 🟢 |

---

## Remediation log — 2026-07-04

### Done in code (this session)
Verified green locally: `typecheck` 0 errors, `test` 57 passing, `lint` 0 errors.

| Item | Change | Files |
|------|--------|-------|
| M1 | AI rate limit now fails **closed** for free/anon tiers on RPC error (paid tiers stay open) | `supabase/functions/curate-vibe/index.ts` |
| M3 | Poll votes go through a new `cast_poll_vote` SECURITY DEFINER RPC; anon INSERT/UPDATE policies dropped; identity derived from `auth.uid()`, spoofed `usr_` tokens rejected | `supabase/migrations/20260704000000_audit_hardening.sql`, `lib/plans.ts` |
| L1 | `submissions` INSERT restricted to authenticated users | same migration; cast dropped in `app/(tabs)/add-location.tsx` |
| L3 | `account-center` + `admin-invite` CORS now lock to `ALLOWED_ORIGINS` when set (fallback `*`) | both function `index.ts`, `.env.example` |
| L2 | Untracked 30 junk files (`.next/`, `~$*.docx`, `__pycache__`, `supabase/.temp/`, redundant `data/*` dumps); extended `.gitignore` | `.gitignore` |
| M2 | Fixed the 25 CI-blocking typecheck errors (nullable view columns coerced) | `lib/ai-planner.ts`, `lib/occupancy.ts`, `lib/restaurants.ts` |

**To ship these:** apply the migration (`supabase db push`) and redeploy functions (`npm run deploy:edge` — note CI only auto-deploys curate-vibe/account-center/test-ping, so `admin-invite` needs the script or a manual `supabase functions deploy admin-invite`). Optionally set the CORS lock: `supabase secrets set ALLOWED_ORIGINS=https://app.weoutside.co.zw,https://portal.weoutside.co.zw`.

### Manual — only you can do these (credentials / dashboards)

**C1 — rotate keys (do first; this is what actually neutralizes the leak):**
1. Supabase Dashboard → Settings → API → roll `service_role` **and** `anon`.
2. Rotate the DeepSeek key (DeepSeek dashboard) and Resend key if either was ever committed.
3. Update `.env` / `.env.local` and the Supabase function env with the new values.

**C1 — scrub history (after rotating; this rewrites history + needs a force-push, so I did not run it):**
```bash
pip install git-filter-repo
git filter-repo --invert-paths \
  --path import_locations.js --path import_csv_to_supabase.py \
  --path test_db.py --path check_db.ts
git push --force --all      # coordinate: collaborators must re-clone
```
Then enable GitHub secret scanning + push protection (repo → Settings → Code security).

**H1 — lock the Google Maps key** (Google Cloud Console → Credentials): restrict `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` to your Android package + signing SHA-1, iOS bundle id, and web referrers (`*.weoutside.co.zw`), and to only the Maps/Places APIs you use.

**M2 (follow-up)** — regenerate types and drop the remaining `as any` casts: `supabase gen types typescript --project-id <ref> > lib/database.types.ts` (this also adds the missing `custom_tags` table).
