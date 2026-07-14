# We Outside

**An AI going-out concierge for Harare, Zimbabwe — grounded in real venue, menu and price data.**

We Outside turns a structured catalogue of Harare venues (with their menus and current USD prices) into personalised discovery, budget-accurate AI itinerary planning, and a conversational planner ("Tari"). It runs as one React Native / Expo codebase across **iOS, Android, and an installable PWA**, backed by Supabase (Postgres + Deno edge functions).

- **Live app:** https://app.weoutside.co.zw
- **Status:** deployed MVP · 8 test suites / 80 tests passing · CI-gated deploys
- **AI4I 2026 submission (Track 3 — Development):** see [`docs/ai4i/`](docs/ai4i/)

> **Design principle:** *deterministic code owns the facts; the language model owns only the language.* Venue selection, budgets and meal-time fit are computed by testable code — the LLM is used only to compose meal combos and copy, where natural language is the actual product. This keeps AI use justified, debuggable, and safe.

---

## The problem

In Harare, planning where to go out on a real budget is fragmented guesswork. Venue info is scattered across Google Maps, Instagram and WhatsApp, and the most decision-relevant data — **the menu with current prices** — is the most scattered and stale. Zimbabwe transacts in USD, so a wrong price guess is a real financial sting. There is no trustworthy, up-to-date catalogue of Harare venues *with* menus and prices to plan around.

## What it does

- **Personalised discovery** — a "Tonight's picks" home feed ranked by saved vibes, time of day and area, powered by semantic (vector) search over real venues.
- **AI itinerary planning** — "just a meal" or a multi-stop night, built to a budget and party size, costed from real menus, with over-budget items flagged.
- **"Tari" concierge** — a multi-turn chat that learns what the outing is about, then proposes routes grounded strictly in real venues.
- **Live occupancy** — a "how busy right now" signal and map heatmap from Google `popular_times`.

## Architecture

```mermaid
flowchart LR
  U["Consumers / Ops"] --> C["React Native / Expo<br/>native + PWA"]
  C --> E["Supabase Edge Functions<br/>(Deno · 11 functions)"]
  E --> DB[("Postgres + pgvector<br/>venues · menus · embeddings")]
  E --> EMB["gte-small embeddings<br/>(in-region, no external key)"]
  E --> LLM["DeepSeek v4-flash<br/>(external · env-swappable)"]
  ETL["Python ETL<br/>menus.co.zw + Google Maps"] --> DB
  E -. "grounding + hallucination filter<br/>+ output sanitisation" .-> LLM
  C -. "credits 5/day · 20/wk" .- E
```

Full diagram: [`docs/ai4i/architecture.svg`](docs/ai4i/architecture.svg). Architecture notes also live in [`CLAUDE.md`](CLAUDE.md).

| Layer | Technology |
|---|---|
| Client | React Native + Expo SDK 54, expo-router, NativeWind (iOS · Android · PWA) |
| API / logic | 11 Supabase Edge Functions (Deno) |
| Data | Supabase Postgres + **pgvector**; views `restaurant_list_view`, `map_locations_view` |
| Generative AI | **DeepSeek** `deepseek-v4-flash` (model id overridable via `DEEPSEEK_MODEL`) |
| Embeddings | Supabase built-in **`gte-small`** (384-dim) — runs inside Supabase, no external key |
| Integrations | Google `popular_times`, Resend (email), EcoCash / Paynow (local payments) |

## How the AI works (and why it's justified)

1. **Deterministic selection (code, not AI).** `lib/restaurants.ts` ranks and picks venues by cuisine/vibe/budget/rating with a hard meal-time penalty, a no-repeat-venue guarantee, and a "feedability gate" (`canMenuFeedParty`). Per-stop budgets are arithmetic. A ranking problem with known rules does not need an LLM.
2. **LLM composition (only where language is the product).** The `composeItineraries` edge action receives venues, order and budgets *already decided* by the selector and writes only the meal combos + copy.
3. **RAG, grounded and guarded.** Venues are embedded (`gte-small`) into `venue_embeddings` (HNSW index); `match_venues` is **hybrid** — cosine similarity **plus** hard SQL filters for price and location. Prompts inject the exact menus with a "use ONLY these" instruction; the concierge additionally **filters out any venue the model invents**; planner output is sanitised (non-food stripped, over-budget flagged, totals recomputed).
4. **Cost/abuse control.** All AI calls are metered by a per-subject rate limit that **fails closed** for free/anon tiers; user spend is capped at **5 generations/day, 20/week** (`check_ai_plan_quota`).

## Getting started

**Prerequisites:** Node.js 20+, a Supabase project, a DeepSeek API key.

```bash
npm install
cp .env.example .env      # then fill in the values (see below)
npx expo start            # native (Expo Go / dev client)
npm run web               # web / PWA
```

### Environment variables

Copy `.env.example` → `.env` and fill in. Client vars are `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` (safe to ship). Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY`, `RESEND_API_KEY`, `WELCOME_HOOK_SECRET`) are set in the Supabase project environment / Vault — **never commit them.** `.env` is gitignored; only `.env.example` is tracked.

## Scripts

```bash
npm run typecheck     # tsc --noEmit
npm run lint          # eslint
npm run test          # vitest run  (8 suites, 80 tests)
npm run test:watch    # vitest watch
npm run build:web     # expo export -p web  → dist/
npm run embed:venues  # (re)generate venue embeddings
npm run deploy:edge   # deploy all 11 Supabase edge functions
```

### Tests & evaluation

- **Unit tests** (Vitest, `tests/`): auth validation + public-route gate, vibe taxonomy, meal-combo builder, itinerary assignment, venue-tag classifiers, EcoCash SMS parser, gamification, image utils.
- **AI evaluation harnesses** (`scripts/`, run against live edge functions): `eval-retrieval.ts` (RAG hit@5 vs a 0.6 floor, exits non-zero below), `_planner-eval.mjs` (planner output vs prompt rules), `_concierge-eval.mjs` (multi-turn grounding).
- **E2E:** Maestro flows in `.maestro/`.
- **CI** (`.github/workflows/deploy.yml`): `lint → test → build` (build = typecheck + web build); edge + web deploys are hard-gated on green.

## Deployment

- **Native:** Expo EAS (`eas.json` profiles).
- **Web (PWA):** `expo export -p web` → Vercel (`vercel.json`, security headers, portal `noindex`).
- **Backend:** Supabase Postgres + 11 Deno edge functions (`npm run deploy:edge`).

## Security & privacy

- **Row-Level Security** on every user table; content tables are admin-only write via `is_app_admin()`. Anti-scraping hardening routes bulk reads through metered `SECURITY DEFINER` feed RPCs (`supabase/migrations/20260720*`).
- **Auth:** PKCE both platforms; native sessions encrypted at rest (`lib/secure-store-adapter.ts`).
- **Data protection:** a real privacy policy built on Zimbabwe's **Cyber and Data Protection Act [Chapter 12:07]** (`app/legal/privacy.tsx`); working **data export** (`lib/account.ts`) and **account deletion** (`account-center`).
- A self-authored security audit lives in [`we_outside_audit.md`](we_outside_audit.md).

## Known limitations

- Venue coverage is currently **Harare-focused**; geographic expansion is a dataset milestone, not an implicit claim.
- The generative model is an external API (DeepSeek); embeddings are already local and the model id is env-swappable — see the ZCHPC CCE sovereignty roadmap in [`docs/ai4i/proposal-development.md`](docs/ai4i/proposal-development.md).
- Before making this repository public, rotate the keys flagged in `we_outside_audit.md` §C1 (git-history leak) and scrub history.
- The npm package name is still `harare-vibe` (product renamed to We Outside).

## Team

[FILL: team members and roles — see `docs/ai4i/proposal-development.md` §5.4.]

## License

See [`LICENSE`](LICENSE).
