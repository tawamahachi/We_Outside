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
