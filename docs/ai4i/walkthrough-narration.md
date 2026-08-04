# We Outside — Walkthrough Narration (read-aloud script)

Word-for-word narration for the recording. Stage directions in *italics* — don't read those.
~580 spoken words ≈ 4:30 with the click-and-load gaps. Shot list and setup: [walkthrough-script.md](walkthrough-script.md).

**How to use it:** read it out loud twice before recording, then record looking at the app, not at this page. If you fluff a line, pause two seconds and say it again — you'll trim it out. Don't restart the whole take.

---

### [0:00] Identity

*App on screen, home feed visible.*

Project name: **We Outside**. Track three, Development. This is commit *[read the hash off the screen]*, the same build submitted through the form, running live at app dot weoutside dot co dot zw.

We Outside answers one question for people in Harare: where do we go tonight, and what will it actually cost? Menu and price data here lives in Instagram posts and WhatsApp groups. There's no trustworthy catalogue. So we built one — and put an AI concierge on top of it.

---

### [0:20] Proof 1 — The core workflow

*Open the concierge. Type as you speak.*

Here's the concierge. I'll give it a real request.

*Type: "Anniversary dinner for two in Avondale, $40 total, somewhere quiet then dessert after."*

Anniversary dinner for two, in Avondale, forty US dollars total, somewhere quiet, then dessert after.

*Send. While it generates:*

That sentence is being embedded and matched against our venue index right now. I'll trace exactly how in a moment.

*Plan appears. Point at each part.*

Three stops. Real venues from our catalogue. Real dishes off the menus we actually hold. And a party total of *[read it]* — that's the total for the table, not per person.

The prices there are summed in code from the menu rows. The model didn't write them.

*Save the plan. Copy the share link. Alt-tab to incognito, paste, load.*

Now I'll save it — and open that share link in a private window with no session.

There it is. That's the verifiable state change: the plan is a row in Postgres, publicly readable at this link.

---

### [1:30] Proof 2 — Failure handling

*Back to the concierge.*

Now something the data can't satisfy.

*Type: "sushi in Chitungwiza for two dollars." Send.*

It doesn't invent a restaurant. The model can only choose from venues that retrieval actually returned — so when nothing matches, it says so and relaxes one condition. It doesn't fabricate a place and a price.

In a market where a wrong price wastes someone's evening and their money, that's the difference between useful and dangerous.

*Switch to the credit-exhausted account. Trigger a generation. Modal appears.*

Second case. This account is out of credits.

Every generation is metered server-side by a Postgres function — five a day, twenty a week, per user. The client can't bypass it. And if the quota check itself fails, it fails closed. No check, no generation. That's our abuse and cost ceiling.

---

### [2:10] Proof 3 — Tracing one request

*Alt-tab to the Supabase Edge Function logs. Follow with the cursor as you speak.*

One request, end to end.

The typed sentence goes into `venue-search` — the single retrieval module every discovery surface in the app shares.

That calls the `embed-query` function, which turns the sentence into a three-hundred-and-eighty-four dimension vector using gte-small.

The vector goes to `match_venues` — a pgvector similarity search in Postgres. And this part matters: price and location are applied as **hard SQL filters**, not similarity. Cosine distance can't do arithmetic. So a forty-dollar budget is enforced by the database, not hoped for from the model.

The matched rows — and only those rows — go into the prompt for `curate-vibe`, which calls the model to compose the meals and write the copy.

Coming back, the response is schema-sanitised before it reaches the interface, and usage is incremented.

*Point at the timestamps.*

These are the live logs for the request I just ran. Each hop, and its latency.

---

### [3:00] Proof 4 — The repository

*Switch to the repo. Four scrolls, keep moving.*

The repository. The README carries the architecture diagram — Expo client, Supabase Postgres with row-level security, Deno edge functions, the AI layer.

*Open `lib/venue-search.ts`, scroll to the header comment.*

This is the retrieval module, with the contract documented at the top.

*Open `supabase/functions/curate-vibe/`.*

Prompt construction, and `meal-composition` — where the deterministic rules live.

*Show test output, then `scripts/eval-retrieval.ts`, then `git log`.*

Eight test suites, three evaluation harnesses — retrieval, planner, concierge. And meaningful commit history, with no secrets in the tree.

---

### [3:35] Proof 5 — Justifying the AI

*Back to the app. Open plain search.*

Why AI at all? Here's the baseline — ordinary keyword search.

*Type: "romantic anniversary under $40."*

Nothing useful. Those words appear on no menu in Zimbabwe. Keyword matching fails on intent. Semantic retrieval is what turns an ordinary sentence into a usable query — and that's the only place we use AI.

The method is retrieval-augmented generation: gte-small embeddings, hybrid vector search, re-embedded on a schedule as menus change.

And we measure it. Our retrieval eval runs grounded query-to-expected-venue cases against the live function and gates on hit-at-five, with a floor of point-six. Drop below it and the eval exits non-zero — it doesn't ship.

The guardrail is the split. **Code selects the venues and does every calculation. The AI only writes the meal composition and the language.** The model never touches a price, never picks a venue retrieval didn't return, and its output is schema-validated coming back. That's why we can put a dollar figure in front of a user.

The limitations, honestly: our coverage is Harare, not the country. Menu prices go stale between refreshes and we disclose that in-product. The model is a third-party API — a dependency risk — and our per-user quota is what caps inference cost.

Human oversight: venue and menu data is curated by a person through an admin panel before it goes live, and the user can override any stop in a plan. Nothing auto-publishes.

---

### [4:20] Close

The repository, the live app, the architecture diagram and the evaluation harnesses are all in the submitted folder, and open for verification.

Thank you.

*Stop recording. Trim head and tail only.*
