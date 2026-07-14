# We Outside — Deployment Plan (AI4I Annex B)

| Field | Response |
|---|---|
| **Deployment environment** | Hybrid: managed cloud backend + mobile/PWA clients. Native (iOS/Android) via Expo EAS; web/PWA via Vercel; backend on Supabase (Postgres + 11 Deno edge functions). Optional self-hosted inference on the ZCHPC CCE (roadmap). |
| **Hosting provider / site** | Supabase (DB + edge + storage), Vercel (web/PWA, live at `app.weoutside.co.zw`), Expo EAS (native builds). |
| **Operator** | The We Outside team owns operation and maintenance after the challenge. |
| **Pilot site** | Harare — a defined consumer cohort plus 10–20 partner venues across a spread of suburbs (not only Borrowdale/Avondale). |
| **Users to onboard** | Pilot: an initial cohort of everyday planners + participating venue managers (for profile/menu verification). |
| **Training & support** | In-app onboarding + walkthrough; a short WhatsApp guide for venue partners; team email/WhatsApp support during the pilot; admin portal for venue/menu fixes. |
| **Monitoring** | CI-gated deploys (lint/test/typecheck); edge-function logs; AI evaluation harnesses re-run on change (RAG hit@5, planner/concierge grounding); usage analytics instrumented in the 0–30-day window; per-subject rate-limit + credit metering as live abuse signals. |
| **Backup & recovery** | Managed Supabase Postgres backups; the merged dataset is version-controlled (`data/merged_harare_restaurants.json`) and reproducible from the ETL pipeline; embeddings are regenerable (`npm run embed:venues`). |
| **Connectivity plan** | Built for intermittent data: deterministic offline plan fallback, cached restaurant combos, explicit poor-connectivity/no-internet states, and an installable PWA for low-friction access. |
| **Scale pathway** | Harden + pilot in Harare → expand venue coverage suburb-by-suburb → onboard institutional partner(s) → evaluate a ZCHPC-hosted open model behind a feature flag → geographic expansion to a second city once the data-curation process is repeatable. |
| **Milestones** | **0–30d:** security remediation, docs, first pilot venues, analytics, judge demo build. **31–60d:** Harare pilot (cohort + partner venues), dataset expansion, benchmark open model on CCE against evals. **61–90d:** ship CCE model if evals pass, publish measured-outcomes note, prepare adoption/partnership case. |
