# We Outside — AI4I 2026 Recorded Technical Walkthrough (Track 3: Development)

**Target length: 4:30** (mandatory window is 3–5 min). **Deadline: today, 28 July 2026, 23:59 CAT.**

The guide is explicit: *"The recorded walkthrough is the main technical demonstration… Slides cannot replace missing or inaccessible evidence."* So: **no slides, no intro animation, no music.** Screen recording + your voice only. Every second is a live artefact.

Track 3 requires exactly five proofs. This script is those five, in order, nothing else:

| # | Required proof | Your scene |
|---|---|---|
| 1 | Run the core workflow (real processing + verifiable saved state) | Concierge → 3-stop plan → saved → shared link opens in incognito |
| 2 | Show failure handling | Impossible request (no hallucination) + credit quota block |
| 3 | Trace one request | UI → RAG retrieval → Postgres → LLM → sanitiser, in live Edge logs |
| 4 | Show the repository | README architecture, `lib/venue-search.ts`, tests, commit history |
| 5 | Justify the AI | Keyword-search baseline vs RAG, hit@5 metric, deterministic/LLM split |

---

## Before you hit record (15 min)

- [ ] **Two windows only.** Left: browser at `app.weoutside.co.zw` sized to a phone viewport (~400×850). Right: a second browser window with three tabs pre-opened — Supabase Edge Function logs (`curate-vibe`), the GitHub repo, and a blank incognito window. Alt-tab between them; do not screen-share your whole desktop.
- [ ] **Log in as a clean test account** with credits available. Never show your own email or a production key. If Supabase logs display any header values, blur or scroll past — the guide bans exposed secrets on screen.
- [ ] **Pre-seed one credit-exhausted second account** (or note the exact click that triggers `CreditsModal`) so scene 2 doesn't stall.
- [ ] **Warm the app once** before recording — first cold Edge Function call is slow and you'll lose 20 seconds to a spinner.
- [ ] **Recorder:** Windows Game Bar (`Win+G`) or OBS, 1080p, system audio off, mic on. Do a 10-second test and check your mic is actually the one recording.
- [ ] **Rehearse once with a stopwatch.** Overrunning 5:00 is a rule breach.

Say your lines from the beats below — don't read them word for word, it sounds like it.

---

## 0:00–0:20 — Identity (required opener)

> "Project name: **We Outside**. Track 3, Development. This is version *[commit hash / build]*, the same build submitted through the form, running live at app.weoutside.co.zw.
>
> We Outside answers one question for people in Harare: *where do we go tonight, and what will it actually cost?* Menu and price data here is scattered across Instagram posts and WhatsApp — there is no trustworthy catalogue. We built one, and put an AI concierge on top of it."

Show: the running app on screen while you say it. Read the commit hash off the screen so it's verifiable.

---

## 0:20–1:30 — Proof 1: Run the core workflow

Required: *"Use realistic data and show real processing, output and a verifiable state change or saved result."*

1. Open **Concierge** (Tari). Type a real, constrained request out loud as you type:
   > "Anniversary dinner for two in Avondale, forty US dollars total, we want somewhere quiet then dessert after."
2. While it generates, narrate what is happening (don't fill dead air with "umm"):
   > "That sentence is being embedded and matched against our venue index — I'll trace exactly how in a moment."
3. When the plan lands, point at the concrete parts:
   > "Three stops. Real venues, real dishes off the actual menu we hold, and a party total of *[$X]* — not per person. The prices are summed in code from the menu rows, not written by the model."
4. **Save the plan.** Then copy the share link, alt-tab to **incognito**, paste, and load it.
   > "That's the verifiable state change — the plan is a row in Postgres, publicly readable at this link, and here it is in a browser with no session."

⏱ If this scene runs past 1:15, cut the dessert stop from your request and ask for two stops.

---

## 1:30–2:10 — Proof 2: Failure handling

Required: *"Demonstrate an invalid input, permission issue, unavailable dependency or other edge case and the recovery path."* Show **two**, fast. This is where most entrants lose marks — do not skip it.

**a) The hallucination guardrail (your strongest 20 seconds):**
> "Now an impossible request." — type something your data cannot satisfy, e.g. *"sushi in Chitungwiza for two dollars."*
>
> "It doesn't invent a restaurant. The model can only choose from venues our retrieval step actually returned, so when nothing matches the constraint it says so and relaxes one condition instead of fabricating a place and a price. In a market where a wrong price wastes someone's evening and their money, that's the difference between useful and dangerous."

**b) The quota / permission path:**
> Switch to the exhausted account, trigger a generation, show `CreditsModal`.
>
> "Every generation is metered server-side by a Postgres function — five a day, twenty a week, per user. The client can't bypass it, and if the quota check itself fails, it **fails closed**: no credits check, no generation. That's also our abuse and cost ceiling."

---

## 2:10–3:00 — Proof 3: Trace one request

Required: *"Follow a request through the interface, API/application layer, database, AI and integrations using logs or request/response evidence."*

Alt-tab to the **Supabase Edge Function logs**, keep them on screen, and walk the path with your cursor:

> "One request, end to end.
>
> **1 — Interface.** The typed sentence goes into `lib/venue-search.ts`, the single retrieval module every discovery surface in the app shares.
>
> **2 — Embedding.** It calls the `embed-query` Edge Function, which turns the sentence into a 384-dimension vector using the gte-small model.
>
> **3 — Database.** That vector goes to the `match_venues` Postgres function — pgvector similarity search over our venue index. Crucially, price and location are applied as **hard SQL filters**, not similarity — cosine distance can't do arithmetic, so a forty-dollar budget is enforced by the database, not hoped for from the model.
>
> **4 — AI.** The matched rows — and only those rows — are built into the prompt for `curate-vibe`, which calls the LLM to compose the meals and write the copy.
>
> **5 — Back out.** The response is schema-sanitised before it ever reaches the UI, and usage is incremented through `increment_ai_plan_usage`.
>
> These are the live logs for the request I just ran — you can see each hop and its latency."

Point at the actual timestamps. Judges want to see the log, not hear about it.

---

## 3:00–3:35 — Proof 4: Show the repository

Required: *"Open the relevant code, README, dependencies, tests and commit history and explain the key modules."*

Move fast — four scrolls, four sentences:

1. **README architecture diagram** — "Expo client, Supabase Postgres with row-level security, Deno Edge Functions, the AI layer."
2. **`lib/venue-search.ts`** — scroll to the header comment: "the retrieval contract, documented at the top of the module."
3. **`supabase/functions/curate-vibe/`** — "prompt construction and `meal-composition.ts`, which is where the deterministic rules live."
4. **Tests + evals** — show `npm run test` output (or the CI check) and `scripts/eval-retrieval.ts`: "eight test suites plus three evaluation harnesses — retrieval, planner, concierge."
5. **`git log`** — "meaningful history, no secrets in the tree."

---

## 3:35–4:20 — Proof 5: Justify the AI (the highlight — do not rush this)

Required: *"Demonstrate an AI result, compare it with a simpler baseline and explain data, metric, uncertainty, limitations, guardrails and human oversight."*

Hit all six, one sentence each:

> **Why AI at all / the baseline.** "Here's the non-AI baseline — keyword search." Type *"romantic anniversary under $40"* into plain search and show it return nothing useful. "Those words appear on no menu in Zimbabwe. Keyword matching fails on intent. Semantic retrieval is what makes an ordinary sentence a usable query — that's the case for AI here, and it's the only place we use it."
>
> **The method.** "Retrieval-augmented generation: gte-small embeddings, pgvector hybrid search, re-embedded on a schedule as menus change."
>
> **The metric.** "We measure it. `eval-retrieval.ts` runs grounded query-to-expected-venue cases against the live function and gates on hit@5 with a floor of 0.6 — if a change to the embeddings or thresholds drops us below that, the eval exits non-zero and it doesn't ship."
>
> **The guardrail — say this clearly, it's your differentiator:** "We split the work deliberately. **Code selects the venues and does every calculation. The AI only writes the meal composition and the language.** The model never touches a price, never picks a venue that retrieval didn't return, and its output is schema-validated on the way back. That is why we can put a dollar figure in front of a user."
>
> **The limitations — be honest, the guide rewards it:** "Our coverage is Harare, not the whole country. Menu prices go stale between refreshes and we disclose that. The model is a third-party API, so it's a dependency risk, and our per-user quota caps our inference cost."
>
> **Human oversight.** "Venue and menu data is curated through an admin panel by a human before it's live, and the user can override any stop in a plan. Nothing auto-publishes."

---

## 4:20–4:30 — Close

> "The repository, the live app, the architecture diagram and the evaluation harnesses are all in the submitted folder and are open for verification. Thank you."

Stop recording. Trim the head and tail. **No other editing.**

---

## After recording

- [ ] Watch it once at full length — check audio is audible and no secret, key, email or personal record is legible in any frame.
- [ ] Upload unlisted to YouTube or Google Drive, set to **"anyone with the link can view"**, and **test the link in an incognito window**. The guide calls this out explicitly.
- [ ] Confirm the demo account and share link stay live until adjudication ends — do not rotate or take anything down.
- [ ] Paste the link into the Google Form with the rest of the Track 3 evidence.

## Two open items from `self-assessment.md` that this recording doesn't fix

1. **Item 12 — the key in git history is still unrotated.** If you submit a public repo link, that key is exposed to judges and to everyone else. Rotate it, or share the repo privately with reviewer access instead. Decide before you paste the link.
2. **Item 14** is closed by this recording.
