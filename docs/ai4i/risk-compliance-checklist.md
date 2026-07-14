# We Outside — Risk & Compliance Checklist (AI4I)

## Data protection — Cyber and Data Protection Act [Chapter 12:07]

| Requirement | Status | Evidence |
|---|---|---|
| Privacy policy, jurisdiction-specific | ✅ | `app/legal/privacy.tsx` — built on the Act; reachable pre-login |
| Lawful basis + data minimisation | ✅ | Location used live, not accumulated into a movement history |
| AI processing disclosed; processors named | ✅ | DeepSeek named as processor; full list (Supabase/Resend/Google/Expo/Vercel) |
| Cross-border transfer consent | ✅ | Consent obtained per the Act; POTRAZ named as complaints authority |
| Data-subject rights (access/correct/delete/object/withdraw) | ✅ | Export (`lib/account.ts`) + real deletion (`account-center` → `auth.admin.deleteUser`) |
| No sale of data / no ad trackers / no marketing email | ✅ | Stated in policy; no third-party analytics/advertising SDKs |

## Security safeguards

| Control | Status | Evidence |
|---|---|---|
| Row-Level Security on user tables | ✅ | Content tables admin-only write via `is_app_admin()` |
| Anti-scraping (metered feed RPCs, column REVOKE) | ✅ | `supabase/migrations/20260720*` |
| Auth: PKCE + encrypted session at rest | ✅ | `lib/supabase.ts`, `lib/secure-store-adapter.ts` |
| Server-side JWT validation + error masking | ✅ | Edge functions; internal errors never leaked to clients |
| Secrets management | ✅ | `.env` gitignored; only `.env.example` tracked; Vault for hook secret |
| AI abuse control | ✅ | Per-subject rate limit **fails closed** for free/anon; credit quota 5/day·20/wk |
| CI security gate | ✅ | Deploys blocked unless lint + tests + typecheck pass |

## Responsible AI

| Concern | Mitigation |
|---|---|
| Hallucination / wrong prices | Deterministic facts + strict prompt grounding + **hallucinated-venue filtering** + output sanitisation; prices copied from menus, never generated |
| Human oversight | Deterministic skeleton always produces a valid plan if the model fails; safe conversational fallback for the concierge |
| Bias / coverage | Coverage is Harare-focused and **disclosed**; expansion treated as an explicit dataset milestone |
| Model validation | Live eval harnesses: RAG hit@5 (0.6 floor), planner rule checks, concierge grounding |

## Open risk register (candid)

| # | Risk | Severity | Action / owner |
|---|---|---|---|
| 1 | `service_role` key in **git history** (self-found) | 🔴 | Rotate keys + scrub history **before repo is public**, or share privately with read access — **team, pre-submission** |
| 2 | Billable Google Maps key in client bundle | 🟠 | Restrict to bundle-id/SHA + `*.weoutside.co.zw` referrers in GCP — team |
| 3 | External LLM dependency (sovereignty + availability) | 🟡 | Local embeddings already; env-swappable model; ZCHPC CCE roadmap |
| 4 | Data-freshness / small curation team | 🟡 | Freshness triggers + hourly re-embed; admin tooling; pilot-scoped |

Full audit: [`we_outside_audit.md`](../../we_outside_audit.md).
