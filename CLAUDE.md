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
npm run deploy:edge       # deploys curate-vibe + test-ping
```

## Architecture Overview

### Stack
React Native + Expo (SDK 54), TypeScript, Supabase (Postgres + Edge Functions + Auth), NativeWind/Tailwind for styling, `expo-router` for file-based navigation.

### Navigation (`app/`)
File-based routing via expo-router:
- `app/_layout.tsx` — root layout; wraps everything in `ThemeProvider → AuthProvider → SubscriptionProvider`; redirects unauthenticated users to `/onboarding`
- `app/(tabs)/` — bottom-tab navigator: `index.tsx` (home), `map.tsx`, `profile.tsx`, `add-location.tsx`
- `app/restaurant/[slug].tsx` — venue detail page with AI combo generation and photo uploads
- `app/plan.tsx` — AI date plan builder
- `app/concierge.tsx` — AI concierge chat
- `app/admin/` — admin panel (venues, menus, locations, photos, payments, popularity); gated behind admin role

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
- `AuthContext` — wraps Supabase auth; exposes `session`, `user`, `authLoading`, `signInWithGoogle`, `signOut`
- `ThemeContext` — dark/light theme toggle; exposes `colors`, `isDark`
- `SubscriptionContext` — current user tier; exposes `tier`, `hasFeature()`, `setUpgradeHandler()`

### Data Layer (`lib/`)
All Supabase queries live in `lib/restaurants.ts`. Key exported types: `RestaurantListItem`, `MenuItem`, `RestaurantDetail`. The file falls back gracefully when env vars are missing.

- `lib/supabase.ts` — singleton client; web uses `localStorage` + no-op lock (avoids React Strict Mode navigator.locks race); native uses `AsyncStorage`
- `lib/ai-planner.ts` — constructs prompts and calls the `curate-vibe` Edge Function; sanitises returned `AIPlan[]` before use
- `lib/subscription-tiers.ts` — **single source of truth** for all feature gates. Four tiers: `explorer` (free), `vibe_pass`, `spot_partner`, `city_curator`. Use `hasFeature(tier, featureKey)` and `getFeatureLimit()` everywhere; never hardcode tier checks inline
- `lib/subscription-access.ts` — React hooks that combine `SubscriptionContext` with the tier definitions
- `lib/useFeatureGate.ts` — convenience hook for gating UI behind a feature key

### Supabase Edge Functions (`supabase/functions/`)
- `curate-vibe/` — main AI function: resolves user tier from JWT, rate-limits by tier, builds LLM prompt with live venue data, returns `AIPlan[]`; called by `lib/ai-planner.ts`
- `account-center/` — account deletion and data export
- `test-ping/` — health check

Edge functions run on Deno. Use `supabase functions deploy <name>` or `npm run deploy:edge`.

### Database
Migrations live in `supabase/migrations/` in chronological order. Key views used by the app: `restaurant_list_view`, `map_locations_view`. Types are auto-generated to `lib/database.types.ts` — do not hand-edit this file.

### Subscription / Feature Gating
All feature gates ultimately resolve through `lib/subscription-tiers.ts`. When adding a new gated feature:
1. Add a `FeatureKey` to the union in `subscription-tiers.ts`
2. Add it to the relevant tier's feature array
3. Use `useFeatureGate(featureKey)` in the component, or `hasFeature(tier, key)` in non-React code
4. Show `<PaywallModal />` on denial

### Payments
Payment submissions are manual (no Stripe integration yet). Users submit payment proof; admins approve via `app/admin/payments.tsx`. Supported methods: EcoCash, Paynow, InnBucks, OneMoney, Visa/Mastercard — defined in `lib/subscription-tiers.ts`.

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
Edge functions read `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from the Supabase project environment.
