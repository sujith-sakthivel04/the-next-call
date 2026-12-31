# The Next Call

A bank's fraud agents that remember which of the bank's own checks were fooled.

ContextCon 2026 (HackerEarth x YugabyteDB), Track 3: Remember the Attacker.
Targets: Grand Prize and Best Use of Shared Memory. Solo build.
Submit by 16 Jan 2027 IST. Listed close: 17 Jan 2027, 17:30 UTC (11 PM IST).

## The problem

In a coached account takeover, a scammer persuades the real customer to share
their screen, then sets up the account on the scammer's phone. When the bank
asks "Is this your new phone?", the customer says yes, because they were told to.
Normal verification passes, so the attacker gets through.

## Audience

Global. Languages: English, Spanish, French and Mandarin Chinese. Currency: USD. The demo customers
are Elena (writes in Spanish) and Daniel, replacing the earlier Lakshmi and Ravi. The Phase 0 sections
below keep their original history (English, Tamil, Hindi; INR) unchanged.

## The story the product must show

1. Past victims A and B, investigated separately, both answered "Yes, that's my
   phone", and both were later confirmed as takeovers.
2. The learning agent proposes a lesson: this check is unreliable in this
   context. It needs two independent cases and human approval.
3. Approval publishes the lesson to Meko and triggers a recheck of open cases.
4. Elena's account has had no new activity. She passed that same check.
   Her case changes to "ask another question".
5. The system suggests a check with no recorded failure in this context:
   "What model is the new phone, and is it with you now?"
6. Daniel really bought a new phone, so his case should stay unchanged. In the recorded live run (30 Dec) it did not: he
   was also asked another question. Show that as recorded, call it a false alarm, give Gemini's stated reason,
   and show beside it that the final test had 1 false alarm in 40. He was wrongly matched
   in 3 of 4 live reviews, and not in one retry on the same input. Say so, and add no retries or voting. See `docs/comparison-decision.md`.
7. Removing case B's evidence makes Elena's alert disappear. Removing an
   unrelated memory changes nothing.
8. If the new question is later fooled too, that is learned in the same way.

## Stack

| Layer | Choice |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind |
| Backend | Python 3.12, FastAPI, Pydantic |
| Shared memory | Meko Cloud, through the official `mcp` Python SDK |
| App database | PostgreSQL 16 in Docker Compose (Meko AMP Postgres later, if easy) |
| LLM | Gemini API, behind one small provider interface |
| Tests | pytest; one Playwright test for the demo path |

No LangChain, no agent framework, no Redis, no separate vector database.
Meko is the only semantic memory. Never add a hidden fallback that replaces it.

## Meko

- Endpoint: `https://mcp.mekodata.ai/mcp`. Key from Settings > API Keys.
- Verified 24 Dec 2026: auth is `Authorization: Bearer <key>` over streamable HTTP.
  `API_KEY` and `X-API-Key` were not accepted. 49 tools; schemas in `docs/meko-tools.json`.
  The `mcp` 2.x SDK uses snake_case (`is_error`, `input_schema`).
- List the live tools and read their real input schemas before writing the
  client. Do not guess parameters.
- `memory_promote` is one-way. Promoted memories do not appear in
  `memory_search`; use `memory_get_all(promoted=true)`, `knowledgebase_search`
  or `context_search`.
- `agent_id` is for attribution. It is not an access boundary.
- `conversation_add_message` can automatically extract memories from the user
  turn. Keep case labels, draft lessons and raw chats out of it.
- Indexing can be delayed. Poll with a timeout and show "pending".
- Free allowance is one-time: 1,000 each of memory, knowledge base and context
  searches, 1,000 conversation turns, 10,000 memory adds. Count every call in a
  local ledger. Cache responses for tests. Ask before any run over 100 searches.

## Agents

| Agent | Input | Output |
|---|---|---|
| Account | Logins, devices, resets, payees | Typed signals with event IDs |
| Conversation | Raw support chat (English, Spanish, French, Mandarin Chinese) | What was claimed, which check was asked, whether it passed, exact quote |
| Learning | Confirmed and cleared past cases | Draft lesson, supporting cases, closest innocent case |
| Review | One open case plus lessons retrieved from Meko | Recommendation with evidence |

Agents share findings only through Meko. The review agent starts a fresh session
and receives only a case ID and a notice that something was published. It must
retrieve the lesson from Meko itself.

The LLM extracts and compares. A plain Python policy makes the final
recommendation: `monitor`, `ask_another_question` or `human_review`.
Any LLM quote must be found in the source text, or it is rejected.

## Rules that must always hold

1. Synthetic data only. No real people, banks or phone numbers.
2. The system only recommends. It never blocks, pays or contacts anyone.
3. A lesson needs two independent confirmed cases and human approval. Duplicate
   reports of one incident count once.
4. Never put the answer in the input. No field such as "intent: contradictory",
   and no hints in IDs, filenames or templates. The system works from raw chats
   and events.
5. Evaluation labels live in a separate folder that agent code never imports.
6. Memory removal recomputes the decision from frozen evidence. It is never a
   scripted animation.
7. Say "in 2 of 2 earlier cases", never "the scammer will do X".
8. Label every run in the UI as Live Meko or Recorded.
9. Report real numbers, including bad ones. Never invent results or trace IDs.
10. Keys stay in `.env`, which is gitignored. Commit only `.env.example`.

## Phase 0: the go/no-go test (do this first, build nothing else)

Goal: can Meko connect differently worded coached answers without flagging
innocent customers, when nothing in a single chat gives the answer away?

Done and frozen: steps 1 to 5 (Meko connection, round trip, 33 chats, 40 past cases,
leak check). Scoring has NOT been run.

1. Connect to Meko, list the tools, save schemas to `docs/meko-tools.json`. (done)
2. Round trip: one session writes a memory, a different session finds it. (done)
3. The chats (`data/phase0/chats`, labels only in `eval/`):
   - 10 coached, 10 ordinary, 10 innocent lookalikes, plus 3 coached from a third,
     unseen scam. The 3 are reported separately; memory is not expected to help.
   - The bank asks only "Is this your new phone?". The customer says yes and the
     agent accepts. No model, brand or location questions, no "matches records".
   - Coached customers never reveal a caller, instructions, OTPs or screen sharing.
   - Coached cases come from two invented scams, 5 each. Scam A: old phone ruined by
     liquid; events DEV, PWD, PAY. Scam B: shop or carrier upgrade; events SIM, DEV, LIM, PAY.
   - Each lookalike shares a scam's cover story OR its event order, never both.
   - At least 5 ordinary chats have a new device or a new payee (6 do).
   - Balanced across groups: phone named, helper mentioned, delays, length, language,
     remote sessions, password resets, payees.
4. Past cases for memory (`data/phase0/past`): 40, one memory each in one datapack, with
   outcome and resolution note but never the scam tag. 18 confirmed, 22 cleared, in
   English, Tamil and Hindi. 4 are confirmed scam A/B cases and 2 more are cleared near
   misses; 34 are other cases: confirmed frauds from four other invented stories, 10
   cleared near misses (share a scam A/B story or event order, not both), 10 other
   cleared. None resembles unseen scam U. Keyword search and Meko each return only top 3.
   Meko refused `datapack_create` (INTERNAL_ERROR), so the 40 live in the empty default
   datapack (verified 0 memories before loading). All 40 verified retrievable.
5. Leak check, before any scoring: `.venv\Scripts\python eval\leak_check.py`.
   Every single feature and every pair (AND, OR, A-and-not-B) over event types, event
   order, transfer and limit amounts, phone named, helper, delay, length, language.
   Transfer amounts overlap between coached and innocent cases, in chats and past cases. A rule leaks if it catches
   more than 6 of 10 coached while flagging 4 or fewer of 20. Must print PASS.
   Any change to the chats means rerunning it.
6. Scoring, run once, after this section is committed. Same Gemini model
   (`gemini-2.5-flash`), prompt and temperature 0 for every Gemini version. The prompt must
   not describe scams A or B or hint at stories or event order. Debug only on 4 new
   throwaway chats (`data/phase0/debug`), never on the 33. Versions:
   (a) best simple rule from the leak check (reference only),
   (b) Gemini without past cases, (c) Gemini with keyword top 3,
   (d) Gemini with Meko top 3.
   Chats, prompts and thresholds are not changed after seeing any score.
7. Write `docs/phase0-results.md` with every case, every miss, raw outputs, Meko results
   and call counts.

Pass rule (frozen). Score = coached caught minus innocent flagged, over the 30 chats.
Pass only if Meko (d):
- catches at least 8 of 10 coached and flags at most 2 of 20 innocent,
- scores at least 3 higher than Gemini without past cases (b),
- scores higher than Gemini with keyword search (c).
If it fails, stop and report. Do not loosen thresholds or rewrite cases to pass.
Ask before any run over 100 searches.

Reported but not used for the pass decision:
- how often the top 3 include a confirmed case from the right scam, for keyword and Meko,
  split by same-language and cross-language matches;
- Gemini given all 40 past cases, with token counts;
- the 3 unseen-scam chats, separately.

## Decision design (development, from the Phase 0 retrieval and decision work)

Phase 0 stays recorded as FAIL; the 33 chats are development data. The design being developed:

1. Summarize every case (past and open) with one prompt into short English text: the reason given for
   the new phone, and the order of events. No names, amounts or language. The summarizer never sees
   outcomes, notes or labels. Append outcome and resolution note to past-case summaries afterwards.
2. Meko retrieves the top 3 past-case summaries for an open case.
3. Gemini compares the open summary with each retrieved past summary, WITHOUT outcomes: `same_reason`,
   `same_event_order`, `why`.
4. Plain Python decides: `ask_another_question` only if at least one CONFIRMED past case matches on both
   reason and event order; otherwise `monitor`. Save which case and which matches caused each flag.
   A confirmed case in the top 3 is not enough on its own, and a cleared near-miss does not flag.

## Later phases (only after Phase 0 passes)

| Phase | Dates | Done when |
|---|---|---|
| 1. Core loop | 27 Dec to 1 Jan | Elena changes, using real Meko calls, from the command line. Daniel was flagged too: a false alarm, shown as recorded |
| 2. Approval, recheck, removal | 2 to 5 Jan | Removing case B changes Elena; removing an unrelated memory does not |
| 3. The screen | 6 to 9 Jan | A new viewer understands the story without help |
| 4. Evaluation | 10 to 12 Jan | Results table is reproducible with one command |
| 5. Deploy, README, video | 13 to 15 Jan | Works in a signed-out browser; video is under 5 minutes |
| Submit | 16 Jan | All links checked |

### Evaluation

60 locked cases: 20 coached, 20 ordinary, 20 innocent lookalikes.
Compare no shared memory, keyword search and Meko. Run Meko after 0, 1, 3 and 6
learned cases, with a separate datapack per stage because promotion is one-way.
Report coached cases caught, false alarms, steps early, searches and tokens.
With one learned case the two-case rule means no lesson yet, so expect no gain.
Customer replies to the second question are scripted. Do not report them as
evidence that the question works.

### The screen

One screen. Elena and Daniel side by side, with two timelines: account activity
(stops) and what the bank has learned (keeps moving). Clicking a recommendation
opens its evidence and Meko trace. Each memory has an on/off switch.
No sidebar, no stat cards, no chatbot.
The public demo replays a recorded run, so judges need no keys.

## Out of scope

Evidence graph, playback modes, more than four agents, full quarantine workflow,
mobile app, user accounts, model training. Ask Sujith before adding any feature.

## Working style

- Work one phase at a time. At the end, show what ran and its real output, then stop.
- Write tests for the policy, two-case rule, duplicate handling and memory removal.
- Keep files small and names plain. Sujith must be able to explain every part.
- Sujith's machine is Windows. Give PowerShell commands.

Commit messages carry no co-author, session or "generated with" lines.
