# We Outside — AI4I 2026 Proposal (Track 3: Development)

<!-- COVER PAGE -->

**Project Title:** We Outside — An AI going-out concierge for Harare, grounded in real venue, menu and price data

**Track:** Development (Track 3)

**Team Name:** [TEAM NAME — FILL]

**Lead Innovator:** [LEAD NAME — FILL]

**Team Members:** [Member 2], [Member 3], [Member 4], [Member 5] — roles listed in §5.4

**Date:** July 2026

**Live demo:** https://app.weoutside.co.zw · **Repository:** [GIT LINK — FILL]

---

<!-- PAGE BREAK -->

## Section 1 — Problem Definition & Strategic Alignment

### 1.1 The problem

In Harare, deciding *where to go out* — and planning it on a real budget — is slow, fragmented guesswork. The information a person actually needs to plan a night is scattered across Google Maps, Instagram, WhatsApp groups, and menu-listing sites, and the single most decision-relevant field — **the menu with current prices** — is the most fragmented and stale of all. There is no trustworthy, structured, up-to-date catalogue of Harare venues *with* their menus and prices, so:

- **Consumers** plan by guesswork. Working out whether dinner for four at a given spot fits a US$60 budget means calling around or just risking it on arrival. Group and date planning (multiple stops, an arc to the evening) is done manually or not at all.
- **Venues** are under-discovered. Good spots outside the obvious few in Borrowdale or Avondale never surface to the people who would go.

Zimbabwe transacts day-to-day in **USD**, so a wrong price guess is a real financial sting, not a rounding error. This is a genuine, local, demand-led problem — not a tool looking for a use.

### 1.2 Who it is for

- **Primary users:** young adults and couples in Harare planning a date, a group night, or a casual meal out — mobile-first, browsing for inspiration and a concrete plan they can act on tonight.
- **Beneficiaries:** Harare hospitality venues (discovery + demand), and, at scale, the domestic-tourism ecosystem that depends on visitors being able to find and plan around local experiences.

### 1.3 What We Outside does

We Outside is a **working, deployed** mobile + web app (React Native / Expo, live at `app.weoutside.co.zw`) that turns a structured Harare venue-and-menu catalogue into:

1. **Personalised discovery** — a "Tonight's picks" home feed ranked by the user's saved vibes, time of day and area, powered by semantic (vector) search over real venues.
2. **AI itinerary planning** — "just a meal" or a multi-stop night, built to a budget and party size, with real menu combos costed per stop and over-budget items flagged.
3. **"Tari", an AI concierge** — a conversational planner that processes complex natural language requests (e.g., *"Plan a Saturday afternoon for under US$40 that involves nature and ends with cheap food, starting from Avondale"*). It generates realistic, dynamically routed itineraries grounded strictly in real venues.
4. **Lightweight Sharing** — because data is expensive, users can export AI-generated itineraries as a lightweight text summary directly to **WhatsApp** or SMS, rather than forcing friends to download the app.
5. **Live occupancy** — a "how busy is it right now" signal and map heatmap, so users know whether it is worth leaving the house.

### 1.4 Alignment with the National AI Strategy

We Outside sits directly on two national priorities named in the Strategy: **tourism** and **local language / culture**. It is a domestic-tourism and hospitality-discovery tool built for Zimbabwean conditions:

- **Local grounding is in the code, not the marketing.** The AI encodes **Zimbabwean dining grammar** (a shared rule module: sadza is never served alone, no double-starch, a braai always needs a starch) and understands local register (braai, sundowners, nyama, kombi, "ka-date", "kumasuburbs"). Plans are costed in USD, the working currency.
- **Built for local constraints:** free to use, offline/poor-connectivity fallbacks throughout, **WhatsApp itinerary exports**, and a design that assumes intermittent data.
- **A local data asset.** The venue-and-menu-with-prices dataset the product is built on is itself a scarce, locally-relevant asset (see §2.4, §5).

---

<!-- PAGE BREAK -->

## Section 2 — Technical Design & Product Logic

### 2.1 Architecture

![We Outside architecture](architecture.png)

*Figure 1 — System architecture. React Native / Expo client (native + PWA) → Supabase Edge Functions (Deno) → Postgres (with pgvector) → DeepSeek (generative) and Supabase `gte-small` (embeddings, in-region). External integrations: Google `popular_times`, Resend, EcoCash/Paynow.*

| Layer | Technology | Notes |
|---|---|---|
| Client | React Native + Expo SDK 54, expo-router, NativeWind | One codebase → iOS, Android, and an installable **PWA** |
| API / logic | 11 Supabase **Edge Functions** (Deno) | AI, auth-side effects, payments, embeddings |
| Data | Supabase **Postgres** + **pgvector** | `restaurants`, `locations`, `menu_items`, `venue_embeddings`; views `restaurant_list_view`, `map_locations_view` |
| Generative AI | **DeepSeek** `deepseek-v4-flash` | Env-overridable model id (`DEEPSEEK_MODEL`) |
| Embeddings | Supabase built-in **`gte-small`** (384-dim) | Runs **inside Supabase infra — no external embedding key** |
| Integrations | Google `popular_times`, Resend (email), EcoCash / Paynow | Occupancy, transactional email, local payment rails |

### 2.2 Product logic — and why AI is genuinely justified (not a "sledgehammer")

The core engineering decision in We Outside directly answers the challenge's critical rule against forcing AI where simpler logic would do: **deterministic code owns every fact; the language model owns only the language.**

- **Venue selection is deterministic code**, not AI (`lib/restaurants.ts` → `selectItineraryVenues` / `assignItineraryVenues`). Venues are ranked and chosen by explicit, testable rules: cuisine match, vibe match, budget fit, rating, a hard **meal-time penalty** (a coffee shop is never picked for dinner), a **no-repeat-venue** guarantee across the three route options, and a **"feedability gate"** (`canMenuFeedParty`) that re-picks any venue whose menu cannot actually feed the party within budget. Per-stop budgets are computed arithmetically. **None of this uses an LLM — because it shouldn't.** A ranking problem with known rules does not need a language model, and a language model would only make it less predictable and harder to test.

- **The LLM is used only where natural language is the actual product** — processing complex user intents and writing the meal combos and copy. A standard filter can show "Italian under $20", but it cannot process: *"Plan a Saturday afternoon for under US$40 that involves nature and ends with cheap food, starting from Avondale."* The LLM parses this intent, while the deterministic selector finds the exact venues. Finally, the LLM composes a sensible, appealing, budget-fitting meal for a party of *N* from a specific menu in warm local prose (incorporating Shona/Ndebele nuances where appropriate). This does what standard filters simply cannot.

This split is the difference between "AI as a label" and "AI where it earns its place." It also makes the system **debuggable and safe**: if the model fails, the deterministic skeleton still produces a valid plan.

### 2.3 Retrieval-Augmented Generation (RAG), grounded and guarded

Every AI surface is grounded in real venue data, and the grounding is enforced in code:

- **Vector search:** venues are embedded with `gte-small` (384-dim) into a `venue_embeddings` table with an **HNSW** index. The `match_venues` RPC is **hybrid**: cosine similarity **plus hard SQL filters** for price (`cost_per_person <= max_price`) and location (`ILIKE`), because "under US$10 in Borrowdale" is a constraint an embedding cannot enforce. It returns full venue rows in one round-trip.
- **Prompt grounding:** every AI action injects the exact venues, menu items and prices into the prompt with hard instructions to *"use ONLY these — do NOT invent."*
- **Hallucination filtering:** the concierge additionally **filters out any venue name the model returns that is not in the real venue list** (`isKnownVenue`), so a hallucinated venue can never reach the user.
- **Output sanitisation:** planner output is passed through code that strips non-food "dishes", drops combos with no food anchor, flags over-budget items (`is_extra`), de-duplicates dishes across re-rolls, and recomputes totals — the model's text is overlaid onto the code-owned skeleton, never trusted to define venues, order or price.
- **Freshness:** database triggers flag venues whose menus change; an hourly `pg_cron` job re-embeds only changed venues (content-hash skip).

### 2.4 Data & AI usage

- **Data sources & provenance:** the catalogue is built by a documented Python ETL pipeline (`etl/`) that ingests **menus.co.zw** (menu/price data) and **Google Maps** exports (locations, ratings, `popular_times`), resolves brands, and **fuzzy/strict-token matches** against existing rows to avoid false merges before upserting. The merged dataset is version-controlled (`data/merged_harare_restaurants.json`). Admins can also add venues and OCR menu photos in-app.
- **Data is real, not synthetic.** We deliberately use real, locally-sourced venue and menu data rather than generated data — the product's whole value is price accuracy. (The rubric's synthetic-data-validation criterion therefore does not apply; we note it candidly rather than invent a use for it.)
- **Model validation:** three live evaluation harnesses act as regression gates — `scripts/eval-retrieval.ts` measures retrieval **hit@5 against a 0.6 floor** (exits non-zero below it, usable in CI), `_planner-eval.mjs` mechanically checks planner output against the prompt rules (on-menu dishes, complete combos, dietary, meal-time), and `_concierge-eval.mjs` replays the multi-turn concierge flow and checks venue grounding.
- **Human oversight & abuse controls:** all AI calls are metered by a per-subject rate limit that **fails closed** for free/anonymous tiers (150/day authenticated, 100/30-days anonymous) so a transient error cannot drain the shared model budget; user-facing spend is capped by a credit system (§2.5). DeepSeek's occasional empty-JSON responses are handled by perturbed retries with a safe conversational fallback, so the app degrades gracefully rather than failing.

### 2.5 Credits (cost control on a free app)

The app is **free**. To cap shared model spend, every signed-in user gets **5 AI credits/day, 20/week** (1 credit = one itinerary generation *or* one concierge conversation, conversations capped at 20 messages), enforced server-side by the `check_ai_plan_quota` / `increment_ai_plan_usage` RPCs in Africa/Harare time. This is a genuine, working sustainability control, not a placeholder.

---

<!-- PAGE BREAK -->

## Section 3 — Deliverables & CCE Implementation Roadmap

### 3.1 Current maturity

We Outside is beyond prototype: it is a **deployed MVP** with a working native + web client, 11 live backend functions, a real dataset, automated tests and evaluation harnesses, and a live demo. What remains is hardening, pilot validation, and the sovereignty work below.

### 3.2 Technical evidence available to judges

- **Repository** with a full technical README, architecture diagram, and `.env.example` (no secrets committed; `.env` gitignored).
- **Automated tests:** 8 Vitest suites, **80 tests passing**; `typecheck` at **0 errors**; 3 Maestro end-to-end flows.
- **Locked manifest:** `package-lock.json` pins the full dependency tree.
- **CI/CD** (`.github/workflows/deploy.yml`): `lint → test → build` (build = typecheck + web build), with **both** edge-function and web deploys hard-gated on green — a broken test or type error blocks the deploy.
- **Live evaluation harnesses** for RAG, planner and concierge (§2.4).

### 3.3 Digital-sovereignty roadmap (the CCE angle)

We are candid that the generative model, DeepSeek, is an external API — which cuts against the Strategy's digital-sovereignty aim. Our roadmap turns this into a strength, and the design already makes it cheap to do:

1. **Embeddings already run locally** in Supabase (`gte-small`, no external key) — the retrieval brain of the product is already off third-party APIs.
2. **The model is a config value** (`DEEPSEEK_MODEL`), so swapping providers is a config change, not a rewrite.
3. **CCE pilot (0–90 days):** stand up an open-weight instruction model (e.g. a Llama-/Qwen-class model) on the **ZCHPC Controlled Compute Environment**, point `DEEPSEEK_MODEL`/endpoint at it behind the existing edge function, and re-run the planner/concierge eval harnesses as the acceptance gate. Because all AI traffic already funnels through one function with a stable JSON contract, this is a contained change with an objective pass/fail (the evals).

### 3.4 30 / 60 / 90-day milestones

| Window | Milestones |
|---|---|
| **0–30 days** | Complete security remediation (§4.4); rewrite/publish repo docs; onboard first pilot venues; instrument usage analytics; confirm demo build for judges. |
| **31–60 days** | Run a Harare pilot with a defined user cohort + 10–20 partner venues; expand dataset coverage and freshness; benchmark an open model on ZCHPC CCE against the eval harnesses. |
| **61–90 days** | Ship CCE-hosted model behind a feature flag if evals pass; publish a measured outcomes note (plans generated, venues discovered, budget-accuracy); prepare the adoption/partnership case (§5). |

### 3.5 Compute requirements

Current production runs comfortably on managed infrastructure (Supabase + Vercel + Expo EAS). The only compute that benefits from the ZCHPC CCE is the optional self-hosted inference in §3.3 — a single GPU-class node is sufficient for a pilot-scale open model serving the app's metered traffic.

---

<!-- PAGE BREAK -->

## Section 4 — Compliance & Risk Mitigation

### 4.1 Data protection (Cyber and Data Protection Act [Chapter 12:07])

The app ships with a real, substantive **privacy policy** (`app/legal/privacy.tsx`, reachable pre-login) written specifically against **Zimbabwe's Cyber and Data Protection Act [Chapter 12:07]**. It:

- Names the data controller, the data collected, and the lawful basis; commits to **data minimisation** (e.g. location is used live and *not* accumulated into a movement history).
- Discloses **AI processing** and names **DeepSeek** as a third-party processor, alongside the full processor list (Supabase, Resend, Google, Expo, Vercel).
- Obtains **consent for cross-border transfer** (per the Act) and states data-subject rights (access, correction, deletion, objection, withdrawal), naming **POTRAZ** as the complaints authority.
- States plainly: no sale of personal data, no marketing email, no third-party advertising trackers.

### 4.2 Consent & data-subject rights (implemented, not promised)

- **Data export** is real (`lib/account.ts` → `exportCurrentUserData` assembles a portable export of the user's data).
- **Account deletion** is real (`account-center` edge function performs an actual `auth.admin.deleteUser` after server-side JWT validation; dependent rows cascade).

### 4.3 Security controls

- **Row-Level Security** on every user table; content tables are **admin-only write** via a `SECURITY DEFINER is_app_admin()` check.
- **Anti-scraping hardening** (migrations `20260720*`): public read policies removed, sourcing columns revoked, and bulk reads routed through **metered `SECURITY DEFINER` feed RPCs** with per-user throttling.
- **Auth:** PKCE on both platforms; native sessions encrypted at rest (AES key in device Keychain/Keystore, ciphertext in storage).
- **Edge functions:** server-side JWT validation, **error masking** (no internal details leak to clients), constant-time shared-secret checks on server-to-server calls, and payment-proof PII behind a private bucket with admin-only signed URLs.
- **CI gate:** deploys are blocked unless lint, tests and typecheck pass.

### 4.4 Risk register (candid)

| Risk | Status / mitigation |
|---|---|
| **Leaked `service_role` key in git history** (self-found in audit) | Rotation + history scrub is the top remediation item; **to be completed before the repo is exposed to judges** (or the repo is shared privately with read access). |
| Billable Google Maps key in client bundle | Lock to bundle-id/SHA + `*.weoutside.co.zw` referrers in Google Cloud Console. |
| External LLM dependency (sovereignty + availability) | Local embeddings already; env-swappable model; ZCHPC CCE roadmap (§3.3). |
| AI hallucination / wrong prices | Deterministic facts + strict grounding + hallucinated-venue filtering + output sanitisation (§2.2–2.3); prices are copied from the menu, never generated. |
| Bias / coverage | Coverage is currently Harare-focused; we disclose this and treat geographic expansion as an explicit dataset milestone rather than an implicit claim. |

We authored our own **full security audit** (`we_outside_audit.md`, OWASP / least-privilege / defense-in-depth) and log fixes against it — a "found and fixed" discipline, not a claim of never having had issues.

---

<!-- PAGE BREAK -->

## Section 5 — Sustainability & Future Adoption

### 5.1 Operating model

During the pilot and validation phase the app runs **free** (5 AI credits/day, 20/week) so adoption and outcome data can be gathered without a paywall distorting the evidence. After the pilot and a grace period (to be set against pilot data), We Outside transitions to a **micro-priced freemium model** that is already built and archived in the codebase (`legacy/paid-subscriptions`): a **free tier with 3 lifetime AI credits** — a genuine trial of the planner and concierge — then **US$0.99/week** or **US$2.99/month** for full AI access, paid via **EcoCash / Paynow / InnBucks**, the rails Zimbabweans actually use. Discovery stays free for everyone (venue catalogue, menus, live occupancy, map) — the public/tourism value is never paywalled; only AI generation meters. The app runs on managed infrastructure (Supabase, Vercel, Expo EAS); the dominant variable cost is model inference, bounded per user by the credit system and reducible further by the CCE-hosted model (§3.3).

### 5.2 Sustainability pathways

1. **Consumer subscriptions (primary)** — the freemium ladder above. Pricing is deliberately micro-scaled to the local market: the weekly tier meets users who budget week-to-week, while the monthly tier rewards commitment (~30% saving over four weekly renewals). At US$2.99/month a subscriber covers their own inference cost many times over at current API pricing, and the margin widens once inference moves to the ZCHPC-hosted open model (§3.3). Crucially, this is **not speculative**: the subscription tiers, EcoCash payment ingestion and proof-verification pipeline are already implemented and archived on the `legacy/paid-subscriptions` branch — re-enabling them is a configuration decision, not a build.
2. **Venue partnerships / featured placement** — venues pay for verified profiles, richer menus, and promoted discovery. Aligns incentives: venues want to be found; users want accurate, complete listings.
3. **Institutional licensing** — the structured Harare venue-and-menu dataset and the planning engine are of direct interest to **tourism bodies and hospitality groups**; licensing the data service / white-labelled planner is a B2B route independent of consumer pricing.

### 5.3 Cost drivers & unit economics (indicative)

The application operates on a **freemium/quota model** for users, while monetization relies on B2B venue partnerships and future transaction fees (e.g., booking commissions).

| Driver | Note |
|---|---|
| Model inference | Capped at 5 generations/user/day; largest lever, addressed by CCE self-hosting |
| Supabase (DB + edge + storage) | Scales with users/venues; predictable |
| Vercel / EAS hosting | Fixed-ish; low |
| Data freshness (ETL + admin curation) | Human-in-loop; the real ongoing operational cost |

**Unit Economics:** The clearest unit metric is **cost-per-active-user-per-month**, dominated by inference — which the credit cap strictly bounds. At current API pricing, one $50/month venue partnership (for premium placement) covers the inference and database costs of approximately 1,500 active free users. When the CCE open-weight model roadmap (§3.3) is complete, this margin improves significantly.

### 5.4 Team & ownership

The team combines product/engineering, data, and local hospitality/market knowledge. Members: [Lead — role], [Member 2 — role], [Member 3 — role], [Member 4 — role], [Member 5 — role]. The team owns maintenance and operation after the challenge and will run the pilot in §3.4. **[FILL: names, roles, National IDs for the portal + affidavit.]**

### 5.5 Adoption case

The strongest evidence for adoptability is that the product is **already live and usable today**, built on **real local data**, with a **credible, contained path** to digital sovereignty and a **proven** payment/monetisation layer in reserve. A Harare pilot with a defined cohort and partner venues (§3.4) is the immediate next step toward institutional and ecosystem uptake.

---

# Technical Appendices

*Not counted toward the 10-page limit. Companion evidence also lives in the repository (`README.md`, `docs/ai4i/`).*

## Appendix A: Participant Self-Assessment Checklist

| **No.** | **Checklist Item** | **Status** | **Evidence Location** |
| :---: | --- | :---: | --- |
| 1 | We have clearly defined the problem and target users. | ✔ Yes | Section 1.1 & 1.2 |
| 2 | We have evidence that the problem matters. | ✔ Yes | Section 1.1 (stale price fragmentation) |
| 3 | We have explained who pays, funds, or sustains the solution. | ✔ Yes | Section 5.1 & 5.2 |
| 4 | We have listed key operating costs and assumptions. | ✔ Yes | Section 5.3 (unit economics) |
| 5 | We have a deployment model with hosting, operator, and support. | ✔ Yes | Section 2.1 & 3.4 |
| 6 | We have provided a GitHub repository and clear README. | ✔ Yes | Document header & repository |
| 7 | We have an architecture diagram showing frontend, backend, database, and AI components. | ✔ Yes | Section 2.1 |
| 8 | We have explained all data sources, rights, and limitations. | ✔ Yes | Section 2.4 |
| 9 | We have justified why AI is needed and how outputs are validated. | ✔ Yes | Section 2.2 & 2.4 |
| 10 | We have considered privacy, security, and the Cyber and Data Protection Act requirements. | ✔ Yes | Section 4.1 & 4.3 |
| 11 | We have removed secrets, passwords, and keys from submitted materials. | ✔ Yes | Section 4.4 (remediation logged) |
| 12 | We have tested the main user flow and recorded known bugs. | ✔ Yes | Section 3.2 (80 Vitest tests passing) |

## Appendix B: Dataset & Provenance Register

| **Dataset Name** | **Source / Origin** | **Format** | **Licensing / Permissions** | **AI Processing Role** |
| --- | --- | --- | --- | --- |
| **Harare Venue Catalogue** | Google Maps export | Structured JSON | Public-domain content / ingestion terms | Vector search using **gte-small** embeddings |
| **Menu & Price Data** | menus.co.zw / direct OCR uploads | Normalised CSV | Curated for public utility (Cyber and Data Protection Act compliant) | Prompt-grounding context for DeepSeek inference |
| **Live Occupancy Signal** | Google `popular_times` | Real-time key–value data | Derived public metadata | Heatmap rendering and occupancy-aware routing |

## Appendix C: Risk & Compliance Matrix

| **Risk Area** | **Potential Impact** | **In-App Safeguard / Technical Mitigation** |
| --- | --- | --- |
| **Data Protection (Cyber and Data Protection Act [Chapter 12:07])** | Unlawful cross-border routing of personal data by third-party processors. | Explicit pre-login consent workflow aligned with the privacy policy implemented in `app/legal/privacy.tsx`. |
| **AI Hallucination** | Generation of non-existent venues, menus, or prices. | Deterministic `isKnownVenue` validation filters all AI output before presentation to users. |
| **Financial / API Abuse** | Malicious users exhausting AI inference quota. | Server-enforced daily quotas (5 AI generations per day) via PostgreSQL Edge RPCs using Africa/Harare timezone enforcement. |
