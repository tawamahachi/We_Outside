# We Outside — AI4I Self-Assessment Checklist (Product Readiness §16)

| # | Item | Status | Notes |
|---|---|---|---|
| 1 | Clearly defined problem and target users | ✅ Yes | §1; fragmented Harare venue/menu/price data; consumers + venues |
| 2 | Evidence that the problem matters | ✅ Yes | USD pricing sting; no trustworthy menu-with-prices catalogue; local grounding in code |
| 3 | Explained who pays / funds / sustains | ✅ Yes | Venue partnerships + institutional licensing; archived subscription fallback (`business-model.md`) |
| 4 | Key operating costs & assumptions listed | ✅ Yes | Inference (capped), Supabase, hosting, data freshness (`business-model.md` §cost drivers) |
| 5 | Deployment model (hosting, operator, pilot, support) | ✅ Yes | `deployment-plan.md`; EAS + Vercel + Supabase, Harare pilot |
| 6 | Repository / technical evidence pack | ✅ Yes | Repo + README + `docs/ai4i/`; 8 test suites, 3 eval harnesses, CI |
| 7 | Clear README / technical guide | ✅ Yes | Rewritten `README.md` (was stale) + `CLAUDE.md` |
| 8 | Architecture diagram (frontend, backend, data, AI, integrations) | ✅ Yes | `docs/ai4i/architecture.svg` + README Mermaid |
| 9 | Data sources, rights, limitations explained | ✅ Yes | ETL from menus.co.zw + Google Maps; §2.4; coverage limits disclosed |
| 10 | AI justified + outputs validated | ✅ Yes | Deterministic/LLM split; RAG grounding; eval harnesses (hit@5, planner, concierge) |
| 11 | Privacy, security, consent, responsible-AI considered | ✅ Yes | CDPA policy, RLS, rate-limit fail-closed, export/delete; `risk-compliance-checklist.md` |
| 12 | Secrets/keys/PII removed from submitted materials | ⚠️ In progress | `.env` gitignored; **rotate git-history key (audit §C1) before repo is public** |
| 13 | Main user flow tested; known bugs recorded | ✅ Yes | Vitest + Maestro e2e; audit records known issues candidly |
| 14 | Demo script / screenshots / video | ⚠️ In progress | Live demo at `app.weoutside.co.zw`; short walkthrough video to record |
| 15 | 30-day and 90-day plan | ✅ Yes | §3.4 milestones |

**Remaining team actions before submission:** (12) confirm key rotation or share repo privately with judges; (14) record a short demo walkthrough; fill team names/roles/IDs; obtain notarized affidavit; complete the online portal and get the ProjectID for the PDF filename.
