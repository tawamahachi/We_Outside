# We Outside — Venue Economics One-Pager (Pilot)

Pilot-month view of the money: what the company pays out each month and to whom, what the 10
launch venues pay in, and how many venues cover which layer of cost. All amounts USD. Venue-side
only — end users never pay (5 AI credits/day, 20/week, free).

The 3-year scenario model stays in `14_Financial-Model.xlsx` (Conservative/Base/Optimistic);
this page is the itemised monthly run rate behind that model's "fixed infrastructure" line.

## Money out — monthly run rate (~US$185/month)

### Fixed costs (~$155/month)

| Vendor | What it pays for | $/month |
|---|---|---:|
| Supabase (Pro) | Database, auth, 11 edge functions, storage, vector search | 25.00 |
| Vercel (Pro) | Web hosting — weoutside.co.zw, app. + portal. subdomains (2 projects) | 20.00 |
| Apple Developer | iOS App Store presence ($99/year) | 8.25 |
| ZISPA registrar | weoutside.co.zw domain (~$18/year) | 1.50 |
| Expo EAS | App builds — free tier covers pilot volume | 0.00 |
| Resend | Sign-in OTP + welcome emails — free tier (3,000/month) covers pilot | 0.00 |
| GitHub | Private repo + CI — free tier | 0.00 |
| **Infrastructure subtotal** | | **54.75** |
| POTRAZ + ZIMRA + accounting | Data-controller licence, tax filings, bookkeeping ($1,200/year) | 100.00 |
| **Fixed total** | | **154.75** |

One-off (not run rate): Google Play developer registration, $25.
Grows with scale, not time: EAS → $19/mo when build volume demands; Resend → $20/mo past
3,000 emails/month.

> **Urgent:** the POTRAZ data-controller licence is overdue (deadline 12 Mar 2025) — fine up to
> ~$1,000 and/or up to 7 years. Filing it is what the $100/month compliance line funds. See
> `01_Data-Protection-Compliance-Guide`.

### Variable costs (~$30/month at pilot scale: 500 MAU, 10 venues)

| Item | Driver | $/month |
|---|---|---:|
| DeepSeek API (deepseek-v4-flash) | AI plans + concierge: $0.04 per active user/month, hard-capped by the 5/day + 20/week credit system | 20.00 |
| Payment fees | IMTT 2% + EcoCash/Paynow gateway margin ≈ 5% of venue fees collected | 10.00 |
| **Variable total** | | **30.00** |

**Total cash run rate ≈ $185/month.** The founder draws no salary at pilot (sweat equity). The
first paid hire — 0.5 FTE ops/curation at ~$550/month blended (~$275/month) — is a deliberate
later step, priced into the ladder below.

## Money in — 10 launch venue partners at $20/month flat

| | $/month |
|---|---:|
| 10 venues × $20 ("Founding Partner" flat rate) | 200.00 |
| Total cash run rate (the $10 collection fee is already inside it) | −184.75 |
| **Net cash position** | **+15.25** |

**What a venue gets for $20:** verified profile with full menu and live prices, featured
placement in discovery, and eligibility to appear as a stop in AI-generated itineraries — demand
delivery, not ad impressions. Benchmark: Harare venues already spend **$30–100/month** on boosted
social posts; $20 undercuts the cheapest of them.

**Unit maths:** one $20 partnership funds the AI + database cost of **500 free users**
($20 ÷ $0.04/user/month).

## Break-even ladder (each venue nets $19 after fees)

| Venues signed | What's covered | Layer cost |
|---:|---|---:|
| **4** | Servers + AI inference (all infrastructure) | ~$75/mo |
| **10** | Everything above + full compliance bill — **the pilot runs cash-positive** | ~$175/mo |
| **24** | Everything above + the 0.5 FTE ops/curation hire | ~$450/mo |

Layer costs are quoted before collection fees — each venue contributes $19 after its own 5% fee,
so the fee follows the venue count (4 × $19 = $76, 10 × $19 = $190, 24 × $19 = $456).

The Year-2 base case in `14_Financial-Model.xlsx` (35 paying venues) clears the 24-venue rung
with room to spare.

## After the pilot

- **Pricing:** $20 flat is the founding rate for the first 10, locked 12 months. Venues 11+ move
  to the modelled $30 entry / $60 premium tiers, lifting blended revenue per venue toward $40.
- **Costs:** infrastructure grows step-wise ($75 → $150 → $250/month across Y1→Y3 in the model),
  not linearly — the credit cap keeps inference bounded at $0.04/user/month.
- **Other revenue lines** (institutional licensing ~$6,000/year, brand campaigns ~$1,500 each)
  start in Year 2 and are out of scope for this page.
