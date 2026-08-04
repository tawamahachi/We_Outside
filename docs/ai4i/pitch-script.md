# We Outside — AI4I 2026 Live Pitch Script (5 minutes)

Companion to [walkthrough-script.md](walkthrough-script.md). Format: **5-min pitch + 7-min Q&A**.

**Rule from the guide:** *"Explain the solution simply and reference the pre-recorded walkthrough. Do not rebuild the full technical demo on stage."* The walkthrough already proved the tech. This five minutes is **value, market, traction, team, moat**. Resist the urge to demo.

Each segment below is ~140 spoken words ≈ 60 seconds. Rehearse with a timer; if you're over at 3:00, cut from segment 3, never from segment 5.

**Fill these in before you present** (read the real numbers off your admin panel — never state a number you can't open and show):
- `[N_VENUES]` — venues in the catalogue
- `[N_MENU_ITEMS]` — priced menu items
- `[N_PLANS]` / `[N_USERS]` — plans generated, users to date

---

## 0:00–1:00 — Problem and local context

> "Last month a friend of mine took someone out in Harare. He'd budgeted forty US dollars. He found the place on Instagram, got there, opened the menu — and the prices were from last year. That evening ended at the till doing arithmetic in his head.
>
> That is not a rare story here, it's the default. In Harare, the single most decision-relevant piece of information about going out — **the menu with current prices** — is the most fragmented and the most stale. It's scattered across Instagram posts, WhatsApp groups and Google Maps listings that nobody updates. There is no trustworthy catalogue.
>
> And in a US-dollar cash economy where people budget to the dollar, a wrong price isn't an inconvenience. It's someone's evening and someone's money. Our users are young adults and couples in Harare planning a night out on a real budget — mobile-first, deciding tonight."

**Delivery:** open cold with the story, no "good afternoon my name is". Land "there is no trustworthy catalogue" as the problem statement.

---

## 1:00–2:00 — The AI solution

> "We Outside is a working, deployed app — live now at app.weoutside.co.zw — built on a structured catalogue of **[N_VENUES] Harare venues and [N_MENU_ITEMS] priced menu items** that we built ourselves through an ETL pipeline.
>
> On top of that sits Tari, an AI concierge. You tell it, in an ordinary sentence: *'Saturday afternoon, under forty US dollars, something outdoors, ending with cheap food, starting from Avondale.'* It gives you a routed, three-stop night out with real venues, real dishes off the real menu, and a party total you can trust.
>
> The technical walkthrough shows this running end to end, so I'll give you only the one design decision that matters. **We split the work: code selects the venues and does every calculation. The AI only interprets your sentence and writes the meal.** The model never touches a price and can never return a venue that our retrieval step didn't hand it. That's why we can put a dollar figure in front of a Zimbabwean and stand behind it."

**Delivery:** the split is your thesis. Slow down for that sentence. Everything else in the pitch hangs off it.

---

## 2:00–3:00 — Business model, payer and owner

> "The citizen never pays. That's deliberate — a paywall during validation would distort the very adoption data we need.
>
> Three revenue lines, in order of proof. **One: venue partnerships.** Venues outside three or four suburbs are effectively invisible; they pay for verified profiles and promoted discovery. One twenty-dollar-a-month venue partnership covers the inference and database cost of five hundred active free users — inference is our dominant variable cost and it's hard-capped per user by a credit system, so that number is bounded by design, not by hope.
>
> **Two: institutional licensing.** The structured venue-and-menu dataset and the planning engine are directly useful to tourism bodies and hospitality groups — that's a B2B line independent of consumer pricing.
>
> **Three, in reserve: a micro-priced consumer tier** — ninety-nine cents a week over EcoCash. That isn't a slide. It's built, tested and archived in our codebase; re-enabling it is a configuration change, not a build."

**Delivery:** this segment is where adjudicators check for fantasy TAM. You're claiming a small, bounded, defensible model on purpose — say "deliberately" out loud so it reads as judgement, not modesty.

---

## 3:00–4:00 — Traction and 30/90-day roadmap

> "Evidence of motion. The product is **live and usable today**, not a prototype — mobile and web, with authentication, payments infrastructure, an admin curation panel and `[N_PLANS]` plans generated. The dataset is real and locally sourced, not synthetic; we'd rather disclose our coverage limits than invent data, because price accuracy is the entire product.
>
> We also measure the AI rather than assert it. Three evaluation harnesses run against the live system as regression gates — retrieval accuracy is gated at hit@5 with a floor of 0.6, and a change that drops below it doesn't ship.
>
> Next thirty days: onboard the first pilot venues and instrument usage analytics. Days thirty-one to sixty: run a Harare pilot with a defined user cohort and ten to twenty partner venues, and benchmark an open model on the **ZCHPC national compute** against those same harnesses. By ninety days: ship the locally-hosted model behind a feature flag if the evals pass, and publish measured outcomes — plans generated, venues discovered, budget accuracy."

**Delivery:** ZCHPC is a deliberate signal to this room — sovereign compute, POTRAZ's own agenda. Name it clearly.

---

## 4:00–5:00 — Team and defensibility

> "I'm Tawanda. I designed and built this — the data pipeline, the app, the retrieval layer, the evaluation harnesses. It's incorporated as a private company with committed investment behind it.
>
> The moat isn't the model — anyone can call an API. It's three things.
>
> **The data asset.** A structured, price-accurate Harare venue-and-menu catalogue doesn't exist anywhere else. We built it, and keeping it fresh is an operational cost most people won't pay. That's the barrier.
>
> **The engineering discipline around the AI.** Grounded retrieval, deterministic pricing, hallucinated-venue filtering, and evals that gate deploys. A competitor who wraps a chatbot around Google Maps ships a confident wrong price in week one and loses trust permanently.
>
> **And the local fit.** Dollar budgets, EcoCash rails, WhatsApp sharing because data is expensive, and a path onto national compute.
>
> We built the catalogue Harare didn't have. Thank you."

**Delivery:** end on the last line and stop. Don't trail into "so, yeah, any questions". Silence is fine.

---

## Q&A landmines — prepare these five answers

The guide says adjudicators *"may ask you to open and verify any submitted artefact live"* and expects you to *"separate verified evidence from assumptions."* Have the app, the repo and `docs/ai4i/architecture.svg` open in tabs before you walk in.

1. **"You're a solo founder — what happens if you're hit by a bus?"** Don't dodge. Name your investor's role honestly as capital, not engineering, and say what your first hire is and when the pilot revenue funds it.
2. **"Where does the data come from and do you have the right to use it?"** Answer: documented ETL from menus.co.zw and Google Maps exports, fuzzy/strict-token matched before upsert, version-controlled, plus in-app admin entry and OCR. Have the provenance section ready to open.
3. **"What if DeepSeek disappears or changes pricing?"** Answer: the model is environment-swappable — you've already migrated once — embeddings are local, and the ZCHPC open-model path is on the 90-day roadmap. That's a rehearsed answer, not an improvised one.
4. **"How do you know the prices are right?"** Answer honestly: prices are copied from menu rows, never generated, so the AI can't be wrong about a price — but the *catalogue* can be stale between refreshes, and you disclose that in-product. Say the limitation out loud before they find it.
5. **Data protection.** You are a data controller under the Cyber and Data Protection Act and your registration is outstanding. If it's raised, state the position plainly and give the date you'll have it filed. Do not volunteer it, do not misrepresent it if asked. Best case: file it before the session.

---

## Presentation-day checklist

- [ ] Real numbers filled into the four placeholders above, each openable in the admin panel
- [ ] App, repo, architecture diagram and the walkthrough video open in tabs, logged in as the **test** account
- [ ] Same version as submitted — no last-minute deploy
- [ ] No secrets, keys, or personal records visible on any screen you might share
- [ ] Rehearsed twice with a timer, once out loud standing up
