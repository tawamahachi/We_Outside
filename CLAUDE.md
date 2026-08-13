# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Start dev server
npx expo start

# Platform-specific
npx expo start --android
npx expo start --ios
npx expo start --web

# Type check
npm run typecheck

# Lint
npm run lint

# Tests (Vitest)
npm run test              # run once
npm run test:watch        # watch mode

# Deploy Supabase Edge Functions
npm run deploy:edge       # syncs _shared, then deploys ALL 9 functions
npx supabase functions deploy curate-vibe   # deploy just one (usually what you want)
```

## Architecture Overview

### Stack
React Native + Expo (SDK 54), TypeScript, Supabase (Postgres + Edge Functions + Auth), React Native `StyleSheet` + the `lib/design.ts` tokens for styling, `expo-router` for file-based navigation.

### Navigation (`app/`)
File-based routing via expo-router:
- `app/_layout.tsx` — root layout; wraps everything in `ThemeProvider → AuthProvider → CreditsProvider`. **Auth is mandatory**: `RootNavigator` gates the whole app — unauthenticated users are redirected to `/(auth)/sign-in` (except the public allow-list in `lib/auth-validation.ts` → `(auth)`, `shared-plan`, `poll`, `legal`); authenticated users go to `/onboarding` (first run) then `/(tabs)`. A splash overlay covers the pre-resolution frame.
- `app/(auth)/` — sign-in flow: `sign-in.tsx` (email OTP + Google), `verify.tsx` (6-digit code, resend cooldown)
- `app/(tabs)/` — bottom-tab navigator: `index.tsx` (home), `map.tsx`, `profile.tsx`, `add-location.tsx`
- `app/restaurant/[slug].tsx` — venue detail page with AI combo generation and photo uploads
- `app/plan.tsx` — AI date plan builder
- `app/concierge.tsx` — AI concierge chat
- `app/admin/` — admin panel (venues, menus, locations, photos, popularity); gated behind admin role. Sign-in is the **same email OTP as the app** (no admin password/username); admin rights are granted by a full admin from the Team tab, which calls the `admin-invite` edge function. Two roles (`app_admins.role`): `admin` = everything; `editor` = content only (venues, menus, photos, promos, dashboard) — the Users/Claims/Team tabs are hidden **and** refused server-side by `is_full_admin()` (migration `20260805010000`). `is_app_admin()` still means "may use the portal at all" and gates all the content RLS both roles need

### Design System — "Elevated Brutalist" (`components/ui/`, `lib/design.ts`)
The app's visual identity is a terminal / monospace "WE OUTSIDE" system. The revamp keeps that DNA (mono type, hard borders, uppercase, `[01]` section indices) but layers on depth + motion. Reuse these primitives instead of re-implementing bordered boxes:
- `lib/design.ts` — shared tokens: `mono` font, `pressSpring`/`enterSpring`/`smoothTiming`, `DEPTH` (offset-shadow sizes), `TRACK` (letter-spacing), `RADIUS`.
- `OffsetShadowCard` — signature surface: bordered panel above a solid offset "block" shadow; springs down on press when `onPress` is set. Replaces flat bordered `View`s.
- `PressableScale` — generic press target with spring scale + haptic (chips, icon buttons).
- `TiltCard` — pseudo-3D perspective tilt that follows touch (`passThroughTap` lets a pressable child still receive taps).
- `ParallaxHero` — full-bleed looping video/image hero with Ken-Burns drift, scroll parallax (`scrollY` shared value), scanlines, and a gradient scrim into the page background.
- `ExtrudedText` — layered 3D-extruded wordmark (used for "WE OUTSIDE"); crisper than a rendered logo.
- `SectionLabel` — animated `[01] TITLE` header with draw-in rule + blinking cursor.
- `Marquee`, `ScanlineOverlay`, `GlassPanel` — ticker, CRT texture, frosted plate.
- Theme tokens added in `ThemeContext`: `hardShadow`, `glass`, `glassBorder`, `gradientHero`, `gradientAccent`, `glow`, `scrim`.
- `lib/brand-assets.ts` — Higgsfield-generated media bundled in `assets/brand/` (hero video + poster, 3D food renders). Requires `expo-video`, `expo-linear-gradient`, `expo-blur`.

### Context Providers (`context/`)
Three global providers, all in the root layout tree:
- `AuthContext` — wraps Supabase auth; exposes `session`, `user`, `authLoading`, `signInWithGoogle`, `signInWithEmailOtp`, `verifyEmailOtp`, `signOut`. Two methods: email OTP (any address) + Google OAuth, both PKCE. Sign-in methods return a typed `AuthResult` (see `lib/auth-validation.ts`) and do **not** toggle `authLoading` (reserved for initial session resolution); screens own local pending state
- `ThemeContext` — dark/light theme toggle; exposes `colors`, `isDark`
- `CreditsContext` — the user's daily/weekly AI-credit state (loaded via the `check_ai_plan_quota` RPC); exposes `credits`, `remainingToday`, `canUseAI()`, `refresh()`

### Data Layer (`lib/`)
All Supabase queries live in `lib/restaurants.ts`. Key exported types: `RestaurantListItem`, `MenuItem`, `RestaurantDetail`. The file falls back gracefully when env vars are missing.

- `lib/supabase.ts` — singleton client; `flowType: 'pkce'`. Web uses `localStorage` + no-op lock (avoids React Strict Mode navigator.locks race; localStorage also keeps the PKCE verifier across the OAuth redirect); native encrypts the session via `lib/secure-store-adapter.ts` (`LargeSecureStore`: AES key in Keychain/Keystore, ciphertext in AsyncStorage) and refreshes tokens via an `AppState` listener
- `lib/auth-validation.ts` — pure, unit-tested auth helpers: `isValidEmail`/`normalizeEmail`, `normalizeOtp`/`isCompleteOtp`, `mapAuthError` (→ typed `AuthResult`), `isPublicRoute` (root gate allow-list)
- `lib/ai-planner.ts` — constructs prompts and calls the `curate-vibe` Edge Function; sanitises returned `AIPlan[]` before use. Checks `check_ai_plan_quota` before generating and calls `increment_ai_plan_usage` after
- `lib/credits.ts` — **single source of truth** for the free-credit allowance: `DAILY_CREDITS`, `WEEKLY_CREDITS`, `CONCIERGE_MAX_MESSAGES`. Keep in sync with the constants in `supabase/migrations/20260716000000_free_daily_credits.sql`

### Supabase Edge Functions (`supabase/functions/`)
- `curate-vibe/` — main AI function: rate-limits per subject (150/day authed, stricter anon), builds LLM prompt with live venue data, returns `AIPlan[]`; called by `lib/ai-planner.ts`
- `account-center/` — account deletion and data export
- `admin-invite/` — grants portal admin rights to an email (caller must already be an admin), creating the auth user if new, and emails them a link to the portal. No password/token — they sign in with an email OTP
- `send-welcome-email/` — sends the one-time welcome email via Resend. **Not JWT-gated** (`verify_jwt = false`); called server-to-server by the `handle_new_user()` trigger over `pg_net` and authorised by a constant-time `x-welcome-secret` check. New-user side effects (profile row + welcome email) live in migration `20260630120000_welcome_email_and_profile_trigger.sql`; the client `syncUserProfile` is now just a profile backfill
- `warm-combos/` — pre-generates meal combos into `venue_combo_cache` for the shapes in `WARM_GRID` ($30 / $50 / $80, 2 people) so opening a venue is a table read, not a ~20s LLM call. pg_cron → `invoke_warm_combos()` (migration `20260809000000`) → this function → `curate-vibe`, with `x-warm-secret` telling curate-vibe to skip the per-subject rate limit (the cron acts for nobody). Client reads it in `generateRestaurantCombos`; a miss just generates live
- `test-ping/` — health check

Edge functions run on Deno. Use `supabase functions deploy <name>` or `npm run deploy:edge`. Secrets: `RESEND_API_KEY`, `WELCOME_EMAIL_FROM`, `WELCOME_HOOK_SECRET`, `WARM_HOOK_SECRET` (must match the `warm_hook_secret` vault entry; `warm_fn_url` holds the function URL) (the welcome one must match the `welcome_hook_secret` stored in **Supabase Vault**; the trigger reads `welcome_fn_url` + `welcome_hook_secret` from `vault.decrypted_secrets` — hosted Supabase blocks `ALTER DATABASE ... SET`).

### Database
Migrations live in `supabase/migrations/` in chronological order. Key views used by the app: `restaurant_list_view`, `map_locations_view`. Types are auto-generated to `lib/database.types.ts` — do not hand-edit this file.

### AI Credits (free app — no subscriptions)
The app is free. Every signed-in user gets **5 AI credits/day, 20/week** (1 credit = one instant itinerary generation OR one concierge conversation; conversations cap at `CONCIERGE_MAX_MESSAGES`). Credits reset at midnight Africa/Harare; the week runs Mon–Sun.
- Authoritative enforcement: the `check_ai_plan_quota` / `increment_ai_plan_usage` RPCs (day keys written into `ai_plan_usage.month_key`). The client meters through these; `curate-vibe`'s per-subject rate limit is the abuse backstop.
- UI: `CreditsContext` + the profile-tab meter card; show `<CreditsModal />` when out of credits.
- All formerly tier-gated features (menus, live pulse, XP, favourites, reviews, concierge) are free for everyone.

### Legacy paid model
The subscription/paywall version (3 paid tiers, manual payment approval) is archived on the **`legacy/paid-subscriptions`** branch. The client and edge code for it is gone from `main` (payment approval screen, `sms-ingest` / `verify-proof` / `notify-telegram`, the EcoCash SMS parser). What remains deployed is **database-side only** — the payment tables (`user_subscriptions`, `credit_packs`, `payment_submissions`, `payment_exceptions`), their pg_net triggers, and the revenue/tier keys still returned by `admin_dashboard_metrics`. The dashboard's revenue + tier sections and the users tab's tier controls still read those; they are dormant too and are the next thing to cut if the free model sticks.

### Platform Differences
- `components/MapView.tsx` vs `components/MapView.web.tsx` — native uses `react-native-maps`, web uses Leaflet
- Supabase auth on web disables `autoRefreshToken` and bypasses `navigator.locks` (see `lib/supabase.ts` comments for why)
- `WebSafeSlider` wraps the community slider with a web-compatible fallback

## Environment Variables

Required in `.env`:
```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```

Optional:
```
EXPO_PUBLIC_AI_PLANNER=1   # opt back into the LLM meal/plan passes
```
**Default (unset or anything but `1`) is the code planner**: every LLM pass that builds meals or plans is off (`AI_PLANNER_ENABLED` in `lib/ai-planner.ts`), leaving the concierge as the only AI surface in the app. The default is deliberate — an EAS build with no environment entry ships the deterministic planner rather than silently re-enabling the model.

| Surface | Default (flag unset) | `=1` |
| --- | --- | --- |
| Plan tab — generate + reshuffle | `selectItineraryVenues` + `buildStopCombos` | AI rewrites copy + combos |
| Venue combos — home tab picks, map, venue page | same `buildStopCombos`, off the venue's menu (`deterministicVenueCombos`) | `curate-vibe` (~20s) |
| Concierge chat | **AI** (no algorithmic equivalent) | AI |

All four meal surfaces route through the same builder: the plan tab via `selectItineraryVenues`, and the home picks / map / venue page via `generateRestaurantCombos` → `deterministicVenueCombos` → `buildStopCombos`. Venue selection and combo building were always deterministic — the AI pass only rewrote copy and re-picked combos, and the merge/sanitise layer already threw much of that away (see the `ComboStats` counters). With the flag off, meals are instant, spend no AI credits and survive a provider outage; what's lost is model-written prose — plan titles fall back to `VARIANT_COPY` and combo names to `SET_LABELS` ("Set A") instead of "The Braai Board". The venue page's dish preselection still works: `buildStopCombos` takes a `preferNames` bias, mirroring the edge prompt's "include these items if possible". Expo inlines public env vars at build time, so flipping it needs a rebuild. Covered by `tests/lib/ai-planner-flag.test.ts`.

Edge functions read `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from the Supabase project environment.
