# Google Play launch plan — We Outside

Drafted 2026-08-10, then updated the same day as the Phase 1 code fixes landed. Repo at time
of writing: `main`, Expo SDK 54, RN 0.81.5, EAS project id already provisioned
(`a518a3a5-…` in [app.json](app.json)), no Play Console listing yet. The native `android/`
directory is no longer committed — see 1.0, it was the reason the Android config in
`app.json` was being ignored.

Order matters. Phase 0 decisions are irreversible after first upload; Phase 1 blockers
will get you rejected or ship a broken app; Phase 4 is the 14-day clock you cannot compress.

---

## Phase 0 — Three irreversible decisions (do these first)

### 0.1 Developer account type: **organization, not individual**

This is the single biggest schedule lever.

| | Individual account | Organization account |
|---|---|---|
| Fee | $25 one-time | $25 one-time |
| Verification | ID + address + phone | ID + **D-U-N-S number** + legal entity name + official email + website |
| **Closed test before production** | **Required: ≥12 testers opted in for 14 continuous days** | **Not required** |
| Public developer name | Your legal name is shown | Company name is shown |

You are already forming the Pvt Ltd (`docs/company/`). Register the Play account as the
company and you skip the 12-tester/14-day gate entirely, and the store listing says
"We Outside" instead of "Tawanda Mhc…".

Cost of that: you need a D-U-N-S number for the Pvt Ltd (free from Dun & Bradstreet,
allow up to 30 days, often ~1–2 weeks), and the company must exist with a registered
address matching what you submit. If the Pvt Ltd isn't registered yet, that's the
critical path — start the D-U-N-S request the same week the CR14/certificate lands.

Fallback if you want to ship sooner: individual account, run the closed test with 12
real testers (Phase 4). Adds ~3 weeks but no company paperwork. **You cannot convert an
individual account to an organization account later** — you'd start over with a new
account and a new listing. Decide once.

### 0.2 Package name: `com.hararevibe.app` → keep or change?

`applicationId 'com.hararevibe.app'` ([android/app/build.gradle:92](android/app/build.gradle#L92))
is **permanent after the first upload**. It's the old "Harare Vibe" brand. It's invisible
to users in the store listing, but it shows in the Play URL
(`play.google.com/store/apps/details?id=com.hararevibe.app`), in deep links, and in
crash reports forever.

Recommendation: change it to `co.zw.weoutside` or `com.weoutside.app` **now**, before the
first upload. Cost is one search-replace plus a fresh `expo prebuild`, and re-registering
the OAuth client (Google sign-in SHA-1/package pair) — an hour, versus permanent brand debt.

Touches: `app.json` (`android.package`, `ios.bundleIdentifier`),
`android/app/build.gradle` (`namespace`, `applicationId`), the Java/Kotlin package dirs
under `android/app/src/main/java/…`, and the Google Cloud OAuth Android client.

### 0.3 Store name: "We Outside" (30 char limit)

`"name": "We Outside"` is fine and available-looking. Consider
`We Outside: Harare Nights` (25 chars) — Play indexes the title heavily and "We Outside"
alone carries zero search intent. Title is changeable later; the package name is not.

The stale brand strings in the permission prompts are fixed — they said "Harare Vibe", and
they're shown in the OS permission dialog, so reviewers saw them too. They now say "We
Outside" and describe what the permission is actually for (photo upload + menu scanning,
nearby ranking), which is what a reviewer looks for.

Still on the old brand and left alone until you decide 0.2: `slug`, the `harare-vibe://`
deep-link scheme, and the package name. Change them together or not at all — the scheme is
in the Supabase Auth redirect allow-list.

---

## Phase 1 — Code and config blockers

These are ordered by "will this get rejected / ship broken". **DONE** means the repo
change has landed (2026-08-10); **YOURS** means it needs an account, a dashboard or a key
that only you can produce.

### 1.0 `android/` was committed, so none of the config below applied — DONE

The root cause under 1.3 and 1.4. EAS Build only runs `expo prebuild` when there is no
native directory in the uploaded tree. `android/` was committed, so EAS built it verbatim
and every Android setting in `app.json` was decoration: `blockedPermissions` never became
`tools:node="remove"`, and `android.config.googleMaps.apiKey` never became the
`com.google.android.geo.API_KEY` meta-data the map needs.

Fix: `git rm -r --cached android` plus `/android/` and `/ios/` in `.gitignore` — back to
Continuous Native Generation, where `app.json` + `app.config.js` are the single source of
truth and every build gets a clean native project. Nothing in the old `android/` was
hand-edited (checked: `MainActivity.kt`, `MainApplication.kt`, gradle files were all stock
prebuild output), so nothing was lost. The `@xml/secure_store_backup_rules` the manifest
points at is not missing — it ships inside the `expo-secure-store` Android module and is
merged by AAPT at build time.

Verified by regenerating: `npx expo prebuild --clean -p android` now emits both
`tools:node="remove"` permissions and the geo API key meta-data.

Consequence: `npx expo run:android` needs a local prebuild first, and `android/` is no
longer a place to keep changes — anything native goes in a config plugin or `app.json`.

### 1.1 Release builds are signed with the **debug keystore** — no code change needed

```gradle
release {
    // Caution! In production, you need to generate your own keystore file.
    signingConfig signingConfigs.debug
}
```
That line is in the Expo prebuild template itself, and `android/` is now generated
(1.0), so editing it is pointless — EAS Build rewrites the release `signingConfig` to
its own keystore during the "Prepare credentials" step. It only matters for a local
`./gradlew bundleRelease`, which you have no reason to run.

Play refuses debug-signed uploads. What you do: let EAS Build manage the upload keystore — run
`eas build --platform android --profile production` and accept "Generate a new Android
keystore". EAS then holds the key and signs the AAB. Enroll in **Play App Signing**
(default for new apps) so Google holds the app signing key and a lost upload key is
recoverable.

**Back up the keystore** (`eas credentials` → download) somewhere that isn't your laptop.
Losing it without Play App Signing means you can never update the app.

### 1.2 `eas.json` production env holds placeholder Supabase values — DONE / YOURS

```json
"production": { "env": {
  "EXPO_PUBLIC_SUPABASE_URL": "your_supabase_url_here",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY": "your_supabase_anon_key_here"
} }
```
[eas.json](eas.json)

A production build with these ships an app that can't reach the backend — and
`lib/restaurants.ts` "falls back gracefully when env vars are missing", so it will look
like an empty app rather than crash. Worse failure mode: it passes your smoke test as
"loading…" and gets rejected as broken functionality.

Done in the repo: the literal `env` block is gone and each profile now names an EAS
environment (`"environment": "development" | "preview" | "production"`), so the values come
from EAS server-side and never sit in git.

Yours — the variables don't exist yet, and a build with a missing Supabase URL is the exact
silent-empty-app failure above:

```bash
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "https://<ref>.supabase.co" --visibility plaintext
```

Repeat for `EXPO_PUBLIC_SUPABASE_ANON_KEY` and `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (1.3), and
again for the `preview` environment if you want internal APKs to work. `eas env:list
--environment production` to confirm all three before the first build.

### 1.3 Google Maps API key is empty — the map tab will be blank on Android — DONE / YOURS

`android.config.googleMaps.apiKey` was `""` and the generated manifest had no
`com.google.android.geo.API_KEY` meta-data. `react-native-maps@1.20.1` on Android renders a
grey/blank map without it. That's a whole tab of the app dead, and "broken core
functionality" is a standard rejection reason.

Done in the repo: [app.config.js](app.config.js) now extends `app.json` and injects the key
from `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` — the same variable
[lib/location-search.ts](lib/location-search.ts) already uses for Places, so there's one key
to manage, not two. A production build with the variable unset **throws instead of
building**, because a store release with a dead map tab is worse than a failed build. Static
`app.json` could not do this; it cannot read `process.env`.

Yours: create an Android-restricted Maps SDK key in Google Cloud (restrict it to your
package name + the release SHA-1 from `eas credentials`) and add it as an EAS variable per
1.2 plus `.env` for local builds.
Note this key is embedded in the APK and cannot be secret — the package+SHA-1 restriction
is the actual protection. Set a billing budget alert; Maps SDK for Android has a free tier
but an unrestricted key is a billing incident waiting to happen.

### 1.4 Unused sensitive permissions in the manifest — DONE

Generated manifest declares:

```
RECORD_AUDIO           ← zero usages anywhere in app/ components/ lib/
SYSTEM_ALERT_WINDOW    ← draw-over-other-apps; reviewers flag this hard
WRITE_EXTERNAL_STORAGE ← legacy, pulled in by a dependency
READ_EXTERNAL_STORAGE  ← legacy
```
[android/app/src/main/AndroidManifest.xml](android/app/src/main/AndroidManifest.xml)

`RECORD_AUDIO` comes from `app.json`'s `android.permissions` array — nothing in the code
records audio. Every permission you declare must be justified in the Play console, and
`SYSTEM_ALERT_WINDOW` + a mic permission on a restaurant app is a "please explain"
from review.

Done in `app.json`: `RECORD_AUDIO` dropped from the `permissions` array, and
`blockedPermissions` now removes `RECORD_AUDIO` + `SYSTEM_ALERT_WINDOW`. Confirmed in a
fresh prebuild — both come out as `tools:node="remove"`.

The two legacy storage permissions are **left in deliberately**. They come from a
dependency, Play does not treat them as sensitive (unlike mic and overlay), and blocking
`READ_EXTERNAL_STORAGE` risks breaking photo upload on API ≤ 32 devices — which are exactly
the phones your Harare users have. Not worth the trade for a permission nobody reviews.

Still worth doing once you have an AAB: `aapt dump permissions` on the built artifact rather
than trusting the source manifest, since dependency manifests merge in at build time.

Keep the two location permissions; they're genuinely used and you'll declare "approximate
+ precise location, used for app functionality, not shared" in Data safety.

### 1.5 Email-OTP-only sign-in blocks the reviewer — YOURS (hard blocker)

The whole app is auth-gated (`RootNavigator` in [app/_layout.tsx](app/_layout.tsx)), and
sign-in is email OTP or Google OAuth. A Play reviewer cannot receive your OTP email, and
Google sign-in on a review device usually trips a security challenge. Apps that gate
content behind a login the reviewer can't pass get rejected under "App access" every time.

Laziest fix: a **fixed test OTP** for one demo address, configured in Supabase Auth
(`test_otp` mapping, e.g. `reviewer@weoutside.co.zw:123456`) — no app code changes, and
the code never sends a real email for that address. Verify your project's Auth settings
expose this for email (it's long-standing for phone; confirm for email in the dashboard
before relying on it).

If it isn't available for email, fallback: enable email+password on Supabase, create the
one demo user, and accept `password` as an alternative on the verify screen for that path.
Either way, seed the demo account with saved plans and credits so the reviewer sees a
populated app, and fill in **App access → All functionality requires credentials** with
the email, the code, and step-by-step instructions.

No code was written for this on purpose: the fixed-OTP route needs zero code, and adding a
password path to `AuthContext` before knowing whether you need it means new auth surface
(and brute-force exposure) for nothing. Check the dashboard first — if email test OTPs
aren't there, that's when the password path gets built, scoped to the one demo address.

### 1.6 No way to report AI-generated content — DONE / YOURS

Play's Generative AI policy requires apps with user-facing generative AI features to give
users an in-app mechanism to report offensive AI output, and you declare that mechanism in
the content rating questionnaire. `app/plan.tsx` and `app/concierge.tsx` produce LLM output
and there is no report/flag affordance anywhere in the codebase.

Built, as one component and one migration:

- [supabase/migrations/20260810010000_ai_content_reports.sql](supabase/migrations/20260810010000_ai_content_reports.sql)
  — `ai_content_reports`, insert-only for the reporting user, admin-read, with a
  `(user_id, md5(content))` unique index so a double-tap is one report. Content is
  snapshotted verbatim rather than referenced by id, because plans get regenerated and
  cached combos get evicted — a report pointing at content nobody can read again is useless.
- [components/ReportAiButton.tsx](components/ReportAiButton.tsx) +
  [lib/ai-reports.ts](lib/ai-reports.ts) — a small "Report" affordance; the unique-violation
  code is swallowed, since "you already reported this" is not an error the user needs.
- Mounted on all three surfaces that show model output: concierge replies
  ([app/(tabs)/concierge.tsx](app/(tabs)/concierge.tsx), skipping the seeded greeting),
  the generated itinerary ([app/(tabs)/plan.tsx](app/(tabs)/plan.tsx), one control for the
  plan as a whole), and venue meal combos
  ([app/restaurant/[slug].tsx](app/restaurant/[slug].tsx), per combo card). Combos are model
  output too — a policy answer that covers two of three surfaces isn't one.

No moderation queue, no status column, no admin screen: read the table from the SQL editor
until someone is triaging these daily.

Yours: apply the migration (`supabase db push`), then regenerate
`lib/database.types.ts` — `lib/ai-reports.ts` casts through `as any` until the table is in
the generated types.

### 1.7 Smaller items

- **`versionCode`** — DONE. `eas.json` now has `cli.appVersionSource: "remote"` and
  `autoIncrement: true` on the production profile, so EAS owns the version counter and you
  can't upload a duplicate. Also set there: `buildType: "app-bundle"` for production (Play
  requires an AAB), and a `submit.production` block that pushes to the **internal** track as
  a **draft** — a mis-typed `eas submit` can't accidentally ship to production.
- **No `expo-updates`** (`ENABLED=false` in the manifest, package not installed). Means
  every JS-only bugfix is a full Play review cycle (hours to days). Adding EAS Update
  before launch is worth it — a bad copy string or a broken query becomes a 5-minute push
  instead of a release. Play permits it as long as updates don't change the app's purpose.
- **`android:allowBackup="true"`** with encrypted sessions in AsyncStorage. The
  `secure_store_backup_rules` already exclude the secure store, so this is fine — just
  don't regress it in a prebuild.
- **Target SDK**: Expo SDK 54 targets API 36, above Play's API 35 floor for new apps. No
  action.
- **Adaptive icon** has `backgroundColor` but no `foregroundImage`
  ([app.json:26](app.json#L26)). The prebuilt `mipmap-anydpi-v26/ic_launcher.xml` exists,
  so check the launcher icon on a real device — a full-bleed `icon.png` in an adaptive mask
  gets its edges cropped.
- **Deep link scheme** is still `harare-vibe`. Cosmetic, but if you change the package name
  change this too, and update the Supabase Auth redirect allow-list.

---

## Phase 2 — Store listing assets

All required before you can submit, none of them technical. `assets/screenshots/` currently
holds WhatsApp-compressed JPEGs — Play accepts JPEG/PNG but WhatsApp recompression looks
cheap next to competitors. Re-capture from a device or emulator at native resolution.

| Asset | Spec | Notes |
|---|---|---|
| App icon | 512×512 PNG, 32-bit, no alpha | Not the adaptive icon — a separate flat upload |
| Feature graphic | 1024×500 PNG/JPEG | Shown at the top of the listing. No small text; it gets cropped in places |
| Phone screenshots | 2–8, 16:9 or 9:16, 1080px min on the short side | Do 6: home, plan result, venue+menu, map, concierge, saved |
| Tablet screenshots | Optional | `supportsTablet` is iOS-only here — skip |
| Short description | ≤80 chars | The only copy shown before "read more". Make it a benefit, not a category |
| Full description | ≤4000 chars | First 2 lines matter; the rest is for Play search indexing |
| Promo video | Optional YouTube URL | You have `marketing/ig-feed-animated.mp4` — a 30s cut would help conversion |

Copy the positioning from `marketing/` and the AI4I deliverables rather than writing fresh.
The `/aso` skill in this environment will audit the finished listing — worth running once
the draft copy exists.

---

## Phase 3 — Console setup and compliance forms

Create the app in Play Console (Free, Apps not Games) and work down the "Dashboard →
Set up your app" checklist. The forms that actually take thought:

1. **Privacy policy URL** — you have real content at
   [app/legal/privacy.tsx](app/legal/privacy.tsx), and `legal` is on the public route
   allow-list, so `https://weoutside.co.zw/legal/privacy` resolves. But `vercel.json`
   rewrites everything to `index.html`, so that URL is a JS-rendered SPA. Automated policy
   checks sometimes see an empty document. Safest: also drop a static `public/privacy.html`
   with the same text and point Play at that.
2. **Account deletion URL** — Play requires a deletion path reachable **without installing
   the app**, in addition to the in-app one you already have
   (`deleteCurrentAccount` in [lib/account.ts:91](lib/account.ts#L91)). Add a public
   `/delete-account` page explaining the in-app route plus a
   `hello@weoutside.co.zw` request address. Static page, no backend.
3. **Data safety form** — declare, based on what the code actually does: email address
   (account management, required, not shared); name + photo from Google sign-in (optional);
   approximate + precise location (app functionality, not shared, not stored as history);
   photos (user uploads); user-generated content (plans, reviews, poll votes); app activity
   (AI credit usage, XP, visits). Data is encrypted in transit; users can request deletion.
   **No third-party analytics or ad SDKs** — a genuine selling point, say so.
   Cross-check every claim against the privacy policy text; a mismatch between the two is
   one of the most common enforcement actions.
4. **Content rating** — IARC questionnaire. Expect Teen/PEGI 12 because of user-generated
   content and AI chat. Declare the AI feature and the reporting mechanism from 1.6.
5. **App access** — reviewer credentials from 1.5.
6. **Ads** — declare "No ads".
7. **Target audience** — 18+ (it's a date-planning app; anything under 13 pulls in Families
   policy and you don't want that).
8. **Government apps / financial features** — No. The dormant EcoCash tables aren't
   user-facing; the app is free with no in-app purchases, so no billing declarations.
9. **News app** — No.
10. **Health** — No.

---

## Phase 4 — Testing tracks and rollout

1. **Internal testing** (up to 100 testers, no review delay, available in minutes). Upload
   the first production-signed AAB here. Verify on a real device: sign-in, map renders,
   plan generation end-to-end against production Supabase, photo upload, account deletion.
2. **Closed testing.** *Only mandatory if you went individual in 0.1* — 12+ testers opted
   in and staying opted in for 14 continuous days. Recruit real people (friends in Harare
   are ideal, they're the actual market); Play checks opt-in count, and testers dropping out
   mid-window restarts your clock. Even with an org account, run a week of closed testing
   with ~15 people — it's the cheapest bug-finding you'll ever get.
3. **Production, staged rollout at 20%.** Watch Android vitals (ANR rate, crash-free users)
   for 48h, then 50%, then 100%. Staged rollout is a halt button; a full rollout is not.
4. **Post-launch**: Play's crash reporting is thin — the Vitals dashboard plus your existing
   Supabase logs will do for v1. Don't add Sentry until something is actually invisible.

Review times: first submission of a new app commonly takes **up to 7 days**, occasionally
longer for a brand-new developer account. Budget for it; do not schedule a launch event
against an unapproved app.

---

## Critical path summary

```
Pvt Ltd registered ──► D-U-N-S request (up to 30d) ──► Play org account + verification (up to 3d)
                                                                     │
Phase 1 code fixes (1.1–1.6, ~2–3 days) ──► first EAS production build ──┤
                                                                     │
Phase 2 assets + Phase 3 forms (~2 days) ────────────────────────────┴──► internal test
                                                                              │
                                                              closed test (7d, or 14d if individual)
                                                                              │
                                                                    production review (up to 7d)
                                                                              │
                                                                      staged rollout
```

Realistic earliest live date, organization route with the company already registered:
**~4–5 weeks**, dominated by D-U-N-S and review. Individual route: ~4 weeks, dominated by
the mandatory 14-day closed test. If the Pvt Ltd is more than a couple of weeks out,
individual-then-never-convert is a trap — wait for the company.

## Do-this-week list

Phase 1's code side is done (1.0, 1.2 repo half, 1.3 repo half, 1.4, 1.6, 1.7 versioning).
What's left is all keys, accounts and dashboards:

1. Decide account type (0.1) and start the D-U-N-S request if organization.
2. Change the package name (0.2) — it gets harder every day, and it's the one Phase 0
   decision that's still open in the code.
3. Get a Maps API key, then `eas env:create` all three production variables (1.2, 1.3).
   The production build now **fails loudly** if the Maps key is missing, so do this before
   you queue a build.
4. `eas build -p android --profile production` → accept "Generate a new Android keystore" →
   back the keystore up off your laptop (1.1).
5. Apply the `ai_content_reports` migration and regenerate `lib/database.types.ts` (1.6).
6. Sort the reviewer sign-in path (1.5) — this one has the longest tail of surprises.
7. On the first AAB: `aapt dump permissions`, and check the map + a full plan generation on
   a real device against production Supabase.
