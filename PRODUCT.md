# Product

## Register

product

## Users

Two audiences, one codebase:

- **Consumers** (app.weoutside.co.zw + native): young adults in Harare planning nights out — discovering venues, building AI date plans, chatting with the Tari concierge. Mobile-first, casual context, browsing for inspiration.
- **Operators** (portal.weoutside.co.zw → `/admin`): the small internal We Outside team running the business — approving EcoCash payments, curating venues/menus/photos, managing users and admin invites. Desktop web, long data-dense sessions, task-focused. This is an ops tool: trust, density, and speed over spectacle.

## Product Purpose

We Outside is a going-out discovery and planning app for Harare, Zimbabwe: venue catalog with vibe-tagged metadata, AI-generated date plans, collaborative polls, and a subscription business (Free/Weekly/Monthly) paid via local rails (EcoCash, Paynow, InnBucks). The Operator Portal is the business's command center — success means an admin can verify a payment, fix a menu, or spot a revenue dip in seconds.

## Brand Personality

- **Consumer app**: "Golden Hour" — warm, editorial, serif-led, cream canvas. Evenings, anticipation, cinematic warmth.
- **Operator Portal**: "Obsidian Console" — the night-side of the same brand. Near-black forest canvas, luminous emerald accent (evolved from the portal's forest-green mark), warm gold for money, serif reserved for page titles, monospaced tabular numerals for data. Calm, precise, ops-room confidence. Three words: **precise, nocturnal, trustworthy**.

## Anti-references

- The previous flat cream admin panel (undifferentiated from the consumer app, zero motion, toy charts) — the direct reason for this revamp.
- Generic SaaS-template dashboards: identical card grids, gradient text, glassmorphism sprayed everywhere, side-stripe alert cards.
- Crypto-dashboard neon: no purple-blue gradients, no glow for glow's sake. Glow is reserved for the accent on interactive/active states.

## Design Principles

1. **The tool disappears into the task** — familiarity of Linear/Stripe-class ops tools; no invented affordances.
2. **Motion conveys state, never decoration** — count-ups say "fresh data", draw-ins say "loaded", tilt says "interactive". 150–250ms in-app; the cinematic moment is reserved for the auth screen.
3. **Money is gold, health is emerald, danger is ember** — one semantic color vocabulary across every screen.
4. **Density is respect** — operators scan tables all day; compact rows, tabular numbers, no padding theater.
5. **One kit, every screen** — all portal surfaces compose `components/admin/ui.tsx`; nothing bespoke per page.

## Accessibility & Inclusion

- WCAG AA: body text ≥4.5:1 on the dark canvas (soft-white ink #F2F5F3 on #0C120F ≈ 16:1; secondary text chosen ≥7:1; placeholders ≥4.5:1).
- All animations respect the OS reduced-motion setting via Reanimated's `ReduceMotion.System`.
- Focus states are visible (emerald ring) on all inputs and controls; touch targets ≥44px on mobile web.
