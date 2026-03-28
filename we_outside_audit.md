# We Outside — Full System Audit Report
**Date:** 27 March 2026 | **Auditor:** Antigravity (Solutions Eng / DevOps / Security)

---

## Executive Summary

We Outside is a well-conceived, feature-rich Expo / React Native app targeting the Harare restaurant & date-planning market. The core architecture is sound and several features (AI planner, occupancy engine, gamification) show real engineering depth. However, **there is a critical, show-stopping security issue** — real production secrets are committed in [.env.local](file:///c:/Users/tawan/Desktop/We_Outside-1/.env.local) and that file is in the repo. Everything else can be fixed. That one needs to be fixed _right now_.

---

## 🔴 CRITICAL — Fix Immediately

### 1. Production Secrets Committed to the Repository

**File:** [.env.local](file:///c:/Users/tawan/Desktop/We_Outside-1/.env.local)

The following production secrets are sitting in plain text in your repo today:

| Secret | Risk |
|---|---|
| `EXPO_PUBLIC_DEEPSEEK_API_KEY = sk-e3d6642b7dfc40...` | AI API key — anyone can burn your quota or bill you |
| `SUPABASE_SERVICE_ROLE_KEY = eyJhbGci...` | **Full database admin access — bypasses all RLS policies.** This is the biggest risk. |
| `SUPABASE_ANON_KEY` | Lower risk but still public |
| `EXPO_PUBLIC_SUPABASE_URL` | Reveals your project ref |

**Impact:** Any developer who has ever cloned this repo has these keys permanently in git history, even if you delete the file now.

**Immediate actions required:**

1. **Rotate all Supabase keys NOW** from [app.supabase.com → Settings → API](https://app.supabase.com). Rotating voids the old key — it doesn't matter that it's in history.
2. **Rotate the Deepseek API key** in the Deepseek dashboard.
3. **Audit [.gitignore](file:///c:/Users/tawan/Desktop/We_Outside-1/.gitignore)** — [.env.local](file:///c:/Users/tawan/Desktop/We_Outside-1/.env.local) IS listed in [.gitignore](file:///c:/Users/tawan/Desktop/We_Outside-1/.gitignore), which means it should never have been committed in the first place. Run `git rm --cached .env.local` and force-push.
4. **Scrub git history** using `git filter-repo --path .env.local --invert-paths` or use GitHub's secret scanning alerts to confirm exposure.
5. **Never use `SUPABASE_SERVICE_ROLE_KEY` client-side**. It belongs only in secure backend Edge Functions.

> [!CAUTION]
> The `SUPABASE_SERVICE_ROLE_KEY` overrides all Row Level Security (RLS). If this key is extracted from the git history by a bad actor, they have **full read/write/delete** access to your entire database.

---

## 🟠 HIGH — Fix Before Launch

### 2. `EXPO_PUBLIC_` Prefix Exposes Secrets in the Mobile Bundle

`EXPO_PUBLIC_DEEPSEEK_API_KEY` is visible in the compiled JavaScript bundle of any `.apk` / `.ipa` being shipped. Anyone can extract it with a decompiler.

**Fix:** Move all AI calls to Supabase Edge Functions (you've already done this with `curate-vibe` — but the key must NOT be in the client bundle). The client should never hold the Deepseek key.

### 3. No Row-Level Security (RLS) Audit Visible

The code makes direct client-side writes to:
- `push_tokens` (upsert)
- `user_xp_events` (upsert)
- `user_badges` (upsert)
- `popular_times` (upsert via [upsertPopularTime()](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts#391-412))
- `user_public_profiles` (upsert)

These all use the anon key. Without confirmed RLS policies on each of these tables, **any user can write to any row for any other user's ID**.

**Fix:** Confirm every one of these tables has RLS enabled with a policy like `auth.uid() = user_id` before allowing write access.

### 4. [upsertPopularTime()](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts#391-412) is Open to Abuse

[lib/occupancy.ts L391](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts#L391-L411) — Any authenticated user can call this and inject fake `busyness_pct` data for any `locationId`. There is no validation that the user actually visited the location, and no rate-limiting.

**Fix:** Add an RLS policy requiring a verified visit record, or move this to a server-side Edge Function with rate limiting.

### 5. Hardcoded Default Location (Harare Coordinates)

Multiple places default to `lat: -17.8292, lng: 31.0522`. If the app ever expands, this silent fallback will show wrong data without any error.

---

## 🟡 MEDIUM — Should Fix Before Production Scale

### 6. Rampant `as any` Type Casting

The codebase has dozens of [(supabase as any).from(...)](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts#144-146) calls across [restaurants.ts](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/restaurants.ts), [occupancy.ts](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts), [gamification.ts](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/gamification.ts), etc. This defeats the entire purpose of the strongly-typed `Database` type you have in [database.types.ts](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/database.types.ts).

**Impact:** TypeScript won't catch query mistakes (wrong table names, wrong column names) at compile time.

**Fix:** Generate and use the full Supabase type client from [database.types.ts](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/database.types.ts). Most `as any` casts can be eliminated.

### 7. N+1 Query Problem in AI Planner

[lib/ai-planner.ts L203-L204](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/ai-planner.ts#L203-L204) — [buildVenueContext()](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/ai-planner.ts#189-217) fetches 20 restaurants, then fires 20 _parallel_ individual Supabase queries to get each restaurant's menu. That's 21 network round-trips before the AI call even starts.

**Fix:** Use a single JOIN query or a SQL view that returns restaurant + menu data together.

### 8. In-Memory Cache is Process-Local and Volatile

[lib/restaurants.ts L349-L361](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/restaurants.ts#L349-L361) — The 5-minute list cache is a module-level variable. It resets on every app restart/background kill. On a mobile app this is effectively useless after any background cycle.

**Fix:** Persist the cache to `AsyncStorage` with a timestamp, similar to how [generateRestaurantCombos()](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/ai-planner.ts#300-359) already does it correctly.

### 9. `estimatedTaxi` is Random and Non-Deterministic

[lib/restaurants.ts L398, L563](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/restaurants.ts#L398) — `Math.round(3 + Math.random() * 7)` generates a different taxi estimate on every render. This is a placeholder that has made it into production code.

**Fix:** Compute a real estimate using the Haversine distance function you've already written ([getDistanceKm](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/restaurants.ts#107-126)), combined with a rough ZWD/USD rate.

### 10. Settings Actions Are Mostly Stubs

Several settings in [settings.tsx](file:///c:/Users/tawan/Desktop/We_Outside-1/app/settings.tsx) show `Alert('Coming Soon', ...)` or do nothing on press:
- "Vibe & Price Anchors" → Coming Soon
- "Restaurant Exclusions" → Coming Soon
- "Sync to Calendar" → toggle exists but does nothing
- "Connect Partner Loyalty" → Coming Soon
- "Privacy Policy" / "Terms of Service" → `onPress={() => {}}`
- "Delete Account" → Shows alert but doesn't delete anything
- "Export Your Data" → Shows fake "sent" message
- "Reset AI Memory" → Shows alert but doesn't reset anything

**Impact:** Users who tap "Delete Account" will think their account is deleted when it isn't. This is a GDPR/legal risk.

### 11. No Error Boundaries in the App Layout

[app/_layout.tsx](file:///c:/Users/tawan/Desktop/We_Outside-1/app/_layout.tsx) — There are no React Error Boundaries. An unhandled exception in any screen component will crash the entire app with a white screen.

**Fix:** Wrap the root layout in an `<ErrorBoundary>` component.

### 12. Push Notification Token Registered Without `projectId`

[lib/notifications.ts L71](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/notifications.ts#L71) — `Notifications.getExpoPushTokenAsync()` is called without passing `{ projectId }`. Expo requires the EAS project ID for production push tokens. This will silently fail in production builds.

**Fix:**
```ts
const tokenData = await Notifications.getExpoPushTokenAsync({
  projectId: Constants.expoConfig?.extra?.eas?.projectId,
});
```

---

## 🟢 WHAT'S SOLID — Architecture Strengths

### ✅ Auth Flow is Well-Implemented
[AuthContext.tsx](file:///c:/Users/tawan/Desktop/We_Outside-1/context/AuthContext.tsx) correctly handles:
- PKCE OAuth code exchange (the secure flow)
- Both cold-start and foreground deep-link scenarios
- Implicit token fallback
- Sync of user profile and favourites on auth state change
- Auto-cleanup with `subscription.unsubscribe()`

### ✅ Offline Resilience is a First-Class Citizen
[generateAIPlans()](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/ai-planner.ts#220-276) has a well-designed offline fallback: network error detection → structured offline plans with realistic cost estimates. The per-restaurant combo cache (AsyncStorage, 24h TTL, stale-while-error) is properly implemented.

### ✅ Occupancy Engine is Genuinely Sophisticated
[occupancy.ts](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts) implements a full Gaussian popularity model, merging real reported data with modelled estimates, correct "best time" picker (targeting ~38% busyness), proper time-range parsing including overnight sessions, and a `satisfies` constraint for type safety. This is quality work.

### ✅ Gamification System is Complete and Idempotent
XP events use `upsert + ignoreDuplicates` on [(user_id, source_key)](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts#144-146) — users can't farm XP by repeated actions. Badge logic is clean and badge-key-based upserts are idempotent.

### ✅ Vibe Engine is Thorough
`restaurants.ts deriveVibes()` uses pre-compiled regexes (performance-conscious), covers cuisine types, settings, dietary, neighborhoods, and about-section enrichment. Returns a sensible default of `"casual"` when nothing matches.

### ✅ Supabase Client is Correctly Configured
[supabase.ts](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/supabase.ts) uses `AsyncStorage` for session persistence, `autoRefreshToken: true`, and `detectSessionInUrl: false` (correct for React Native). Startup warning on missing env vars is a nice touch.

### ✅ Edge Function Architecture is Good
AI calls are proxied through Supabase Edge Functions (`curate-vibe`), keeping model logic server-side. Retry logic ([withRetry](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/ai-planner.ts#279-295) with exponential backoff × 3) is correctly implemented.

### ✅ [.gitignore](file:///c:/Users/tawan/Desktop/We_Outside-1/.gitignore) Correctly Lists Secrets
[.env.local](file:///c:/Users/tawan/Desktop/We_Outside-1/.env.local) and `.env` are in [.gitignore](file:///c:/Users/tawan/Desktop/We_Outside-1/.gitignore). The critical issue is that they were committed at some point in the past — not that the ignore is wrong.

---

## 📊 Feature Health Matrix

| Feature | Status | Quality | Issues |
|---|---|---|---|
| Google OAuth | ✅ Live | High | None |
| AI Date Planner | ✅ Live | High | N+1 queries, key exposure |
| Restaurant Browser | ✅ Live | Medium | Volatile cache, random taxi cost |
| Occupancy / Live Pulse | ✅ Live | High | Open write to `popular_times` |
| Push Notifications | ⚠️ Partial | Medium | Missing `projectId` |
| Gamification / XP | ✅ Live | High | RLS confirmation needed |
| User Reviews | ✅ Live | Medium | RLS confirmation needed |
| Favourites Sync | ✅ Live | Medium | RLS confirmation needed |
| Settings | ⚠️ Mostly Stubs | Low | 7+ stubs, fake "Delete Account" |
| Onboarding | ✅ Live | Medium | (Fixed in prev session) |
| Offline Mode | ✅ Live | High | None |
| Shared Plans | ✅ Live | Medium | RLS confirmation needed |
| Theme System | ✅ Live | High | None |

---

## 🗺️ Infrastructure Overview

```mermaid
graph TD
    A[Expo / React Native App] -->|anon key| B[Supabase Postgres]
    A -->|Edge Function invoke| C[Supabase Edge Function: curate-vibe]
    C -->|API call| D[Deepseek AI API]
    A -->|AsyncStorage| E[Local Device Cache]
    A -->|Expo Push| F[Expo Push Notification Service]
    F -->|relay| G[APNs / FCM]
    B --> H[(Tables: restaurants, locations, menu_items, menu_categories, open_hours, popular_times, user_profiles, user_xp_events, user_badges, push_tokens, saved_plans)]
```

---

## 🎯 Prioritised Remediation Plan

| Priority | Task | Effort |
|---|---|---|
| 🔴 P0 | Rotate ALL Supabase & Deepseek keys NOW | 15 min |
| 🔴 P0 | Remove [.env.local](file:///c:/Users/tawan/Desktop/We_Outside-1/.env.local) from git history | 30 min |
| 🟠 P1 | Audit & confirm RLS on all write tables | 2 hrs |
| 🟠 P1 | Remove `EXPO_PUBLIC_DEEPSEEK_API_KEY` from client | 1 hr |
| 🟠 P1 | Add `projectId` to `getExpoPushTokenAsync()` | 5 min |
| 🟡 P2 | Fix "Delete Account" to actually delete | 2 hrs |
| 🟡 P2 | Replace `as any` with typed Supabase queries | 4 hrs |
| 🟡 P2 | Fix N+1 queries in [buildVenueContext()](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/ai-planner.ts#189-217) | 2 hrs |
| 🟡 P2 | Persist restaurant list cache to AsyncStorage | 1 hr |
| 🟡 P2 | Replace random taxi cost with Haversine estimate | 2 hrs |
| 🟢 P3 | Add React Error Boundary to root layout | 1 hr |
| 🟢 P3 | Implement "Settings" stubs (calendar, exclusions) | 5+ hrs |
| 🟢 P3 | Rate-limit [upsertPopularTime()](file:///c:/Users/tawan/Desktop/We_Outside-1/lib/occupancy.ts#391-412) | 2 hrs |
