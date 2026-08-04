# We Outside — Business Model Summary (AI4I Annex A)

| Field | Response |
|---|---|
| **Problem** | Planning where to go out in Harare on a real USD budget is fragmented guesswork; there is no trustworthy, up-to-date catalogue of venues *with* menus and current prices to plan around. |
| **Primary user** | Young adults and couples in Harare planning a date, a group night, or a casual meal out (mobile-first). |
| **Beneficiary** | Harare hospitality venues (discovery + demand) and the domestic-tourism ecosystem; citizens get a free planning tool. |
| **Customer / payer** | Not the citizen. Payers are **venues** (featured/verified placement) and **institutions** (tourism bodies, hospitality groups) licensing the data service / planner. A proven consumer-subscription layer exists in reserve. |
| **Value proposition** | Budget-accurate, menu-grounded plans in seconds ("the best way to enjoy your money"), and verified discovery for venues that are otherwise invisible outside a handful of suburbs. |
| **Revenue / funding model** | (1) **Venue partnerships / featured placement**; (2) **institutional licensing** of the structured Harare venue-and-menu dataset + white-label planner; (3) **archived subscription tiers** (EcoCash/Paynow/InnBucks) already built on `legacy/paid-subscriptions`, re-enable if a direct-consumer line is warranted. Free-to-citizen throughout. |
| **Cost drivers** | Model inference (largest lever — capped at 5 generations/user/day, reducible via a ZCHPC-hosted open model); Supabase (DB + edge + storage); Vercel / EAS hosting; **data freshness** (ETL + human curation — the real ongoing operational cost). |
| **Partnerships** | Harare venues (data + demand); a tourism/hospitality body for institutional uptake; ZCHPC for sovereign compute; local payment providers (already integrated). |
| **Pilot market** | Harare, with a defined user cohort + 10–20 partner venues (see deployment plan). |
| **Adoption risks** | Data-freshness burden; venue willingness to pay; external-LLM dependency (mitigated: local embeddings, env-swappable model, CCE roadmap); reliance on a small curation team. |
| **Success metrics** | 30/60/90-day: plans generated, unique venues discovered per user, budget-accuracy of plans (flagged-overspend rate), pilot venue sign-ups, weekly active planners, credit utilisation. |

**Unit economics (indicative):** the clearest metric is **cost-per-active-user-per-month**, dominated by model inference — bounded by the per-user credit cap and reduced further by self-hosting an open model on the ZCHPC CCE. A small, realistic B2B2C model (venues + institutions pay, citizens don't) is deliberately chosen over an unsupported mass-consumer revenue claim.

## Who pays, funds, procures or owns — with TAM/SAM/SOM

*Portal-ready answer. Figures recalculate from `docs/company/14_Financial-Model.xlsx` (base case).*

**Who pays.** Not the citizen. The app is free to users (5 AI credits/day, 20/week) through pilot and validation. Revenue comes from the demand side of the same market: (1) **venues** ("Spot Partners") paying US$20–60/month tiered featured placement (a flat US$20/month founding rate for the first 10 pilot venues, rising toward a ~US$40 blend as the US$30/US$60 tiers roll out) — capturing budget Harare venues already spend on boosted social posts (US$30–100/month). Partner unit economics are strong: ~88% gross margin after support and mobile-money fees, a modelled 24-month partner lifetime value of ~US$720 against ~US$82 acquisition cost (LTV:CAC ≈ 8.8:1). (2) **Institutions** — tourism bodies, hospitality groups and bank lifestyle programmes — licensing the structured venue-and-menu dataset or the white-labelled planner at ~US$6,000/year. (3) **Brands** (QSR groups, beverage companies) buying clearly-labelled sponsored stops in AI itineraries. A proven micro-priced consumer layer ("Vibe Pass": US$0.99/week / US$2.99/month via EcoCash/Paynow/InnBucks) is already built and archived on `legacy/paid-subscriptions`; re-enabling it is a configuration decision, held in reserve.

**Who funds.** Self-funded to date; We Outside (Pvt) Ltd is incorporating with committed private investment covering the pilot-to-revenue runway. The cash need is deliberately small because costs are bounded by design: at a 1,000-user pilot the full running cost is ~US$90/month (Supabase, Vercel, capped inference at ~US$0.035/active user/month), so **the first 4 venue partners cover the entire infrastructure bill** — and 2 cover the lean-launch floor (US$32/month). Modelled Year-1 net is roughly −US$2,000 with breakeven in Year 2.

**Who procures.** Venues subscribe directly over mobile-money rails. Institutional buyers procure annual data / white-label licences; the natural first procurement is a domestic-tourism body (e.g. ZTA's domestic-tourism drive).

**Who owns.** The IP is being assigned into We Outside (Pvt) Ltd (incorporation in progress). The founding team owns operation and maintenance after the challenge, including POTRAZ data-controller obligations.

**TAM/SAM/SOM (adoption base, deliberately bounded).**
- **TAM:** ~330,000 people — urban Zimbabweans aged 18–39 with smartphones who go out at least monthly (2022 census ~5.8m urban × 38% age band × 60% smartphone/internet × 25% discretionary filter) — plus ~500 catalogued venues nationally: a realistic annual revenue pool of ~US$250–300k.
- **SAM (Harare-first):** ~137,000 people (Harare province 2.4m through the same filters) and ~300 addressable Harare venues (~200 actively marketing) — a ~US$110k/yr pool.
- **SOM (3-year base case):** 10,000 monthly active users (~7% of SAM), 90 paying venues and 2 institutional licences ≈ **US$62k annual revenue by Year 3**, growing from a Year-1 pilot of 10–20 partner venues and ~500 MAU. Small, bounded and defensible by design.
