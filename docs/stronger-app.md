# What the app does, in detail

Built with stand-ins for Meko and Gemini, then run live on 30 Dec 2026 (the recorded run). The event stream
was run live once, on 31 Dec 2026 (*The stream, live*). The comparison step is still
version 2, unchanged. Versions 3 and 4 were tried and failed (`comparison-decision.md`).

## What is new

- **Lessons are about one check.** A lesson only applies to a case whose latest question is the one the lesson is
  about. Evidence saved earlier is read as "Is this your new phone?", the only check that existed.
- **Follow-up answers and outcomes.** A person records whether the customer passed the suggested question, and
  later whether the case was a takeover. A failed follow-up gives `human_review`.
- **Questions can be fooled too.** A question passed in one confirmed takeover with the same event order is no
  longer suggested in that situation. After two, the learning agent drafts a lesson about it, which needs
  approval like any other. If no question is left, a person takes over.
- **New examples join a lesson.** A later confirmed case that matches an approved lesson is added to its support
  automatically, without a new approval, and says so in its Meko metadata. Without this, newer cases push the
  first two out of the 3 closest and the lesson stops working.
- **Track record.** `GET /checks` counts, for each question, how often it was passed in takeovers, by event order.
- **Fewer calls.** A case that no published lesson can apply to is decided by code, with no search or comparison.
- **Control.** Every change needs a reviewer's token (`REVIEWERS` in `.env`). Drafts can be rejected and approved
  lessons retired. When a customer that a lesson flagged is cleared, the lesson is marked for review.
- **Event stream.** `scripts/16_make_stream.py` writes 2,000 events, 48 support contacts and 16 planted takeovers.
  `backend/stream.py` plays them in time order and scores the result.

- **Tricks in the chat.** Code looks for text that tries to steer the system ("ignore your rules", fake extra
  messages, hidden characters) before any model reads the chat. Such a chat goes to a person, no model sees it, and
  it is never added to the shared memory of finished cases. The patterns cover direct attempts in four languages,
  not every wording: `python scripts/17_tricks.py --run` (25 Gemini calls) measures what Gemini does without them.
  **Not run yet.**
- **Case reports.** Publishing a lesson also saves a one-page report to Meko as an artifact, written by code, and
  reads it back to check it. If that fails, the approval still stands. In the live run of 30 Dec
  2026 the report was saved and read back unchanged.
- **Meko's self-learning.** The playbook is looked up with `context_search`, the only search Meko's self-learning
  measures, and with `knowledgebase_search` if that finds nothing. The 3 closest finished cases still come from the
  tested `memory_search`. `GET /learnings` is Meko's saved view of those searches; its advice never reaches an agent.
- **A person approves the live run.** `story.py --stop-at-draft` stops at the drafted lesson, `live_server.py` shows it
  on the screen, and `story.py --finish` completes the run ([steps](live-run.md)). The recorded run was made this way.
- **Public demo.** `backend/demo_server.py` serves one recorded run. The first change a visitor makes gives them a
  separate copy (a Postgres schema). It allows reading, the memory switches, and taking away or giving the approval,
  and refuses everything else. It will not start if a Meko or Gemini key is set.
- **What the demo survives.** If its Postgres stops, `backend/demo_online.py` starts it again, and pages that nobody
  changed are still served meanwhile. If that fails 5 times in a minute, or the server itself stops, the container ends so
  that the host starts a new one. One address may start 10 copies a minute and hold 20; past that, its own least used copy
  makes room. Only a salted mark of the address is kept, until the server stops. The screen reads again by itself while
  the server restarts, never repeats a change, and a page that breaks says so while the rest keeps working.
- **Attacked on purpose** (`backend/tests/test_attack.py`). A finished case or lesson in Meko only counts if it agrees
  with the bank's own record, so a memory written straight into the datapack, or one that Meko made by itself, cannot
  flag or clear anyone. A case saved twice takes one of the 3 places, not two. Two people approving or closing at the
  same moment do it once. An answer in an unexpected form goes to a person. A customer who does *not* pass the
  check also goes to a person; before, the app said "keep monitoring". A reset, or a new run, refuses to erase a saved run.
- **Faults on purpose** (`backend/tests/test_edge_cases.py`). An odd, missing or late answer from Meko (60 seconds) or
  Gemini gives `human_review`, never a guess, and so does a published lesson that could apply but that Meko did not
  return. A slow model does not stop the API. Odd input gets 422 and a missing database 503. A step that was cut short
  can be sent again.
- **A blinded memory.** Found while building the Poison page: a takeover behind a lesson that was changed or deleted in
  Meko, a lesson whose cases were bent, or changed signals could turn "ask another question" into "keep monitoring"
  without a trace. Now everything the review agent reads from Meko about a case must match the bank's own record, and
  the cases behind a lesson are read again by id before each review. If not, a person looks. This was added after the
  recorded run; replaying that run's review of Elena with it gives the same result. It adds one `memory_get_by_id` for
  each case behind a lesson, no searches. It has not been run against live Meko, and it does not protect against
  someone who can also change the bank's own database.
- **Call limits.** The API stops after 100 Gemini calls and 100 Meko searches since its start (`GEMINI_CALL_LIMIT`,
  `MEKO_SEARCH_LIMIT`). `story.py` stops after 200 and 100 (`--gemini-limit`, `--search-limit`).

## Known limits

- **Event order is brittle.** A scammer who swaps two steps is missed: 0 of 3 in the final test. The reason alone caught
  those 3, but it also flags 11 of 40 innocent customers, so it cannot simply replace the order.
- **A confirmed case joins a lesson without a new approval.** A wrongly confirmed case can be switched off, but its
  outcome cannot be corrected in the app yet.
- **Reading needs no sign-in.** Anyone who can reach the API can read the chats. Keep it on a private network.
- The locks against two people at once hold within one server process, not across several.

## API

| Method and path | What it does |
|---|---|
| `GET /checks`, `GET /lessons` | Track record of each question; all lessons |
| `GET /decisions/{id}` | Why: the closest cases with scores and order checks, trace steps, Meko memories |
| `POST /events` | Add account events (up to 2,000 at once) |
| `POST /cases` | A support contact becomes a case, with the account's last 48 hours of events |
| `POST /cases/{id}/follow-up` | `{"question", "passed", "note"}` |
| `POST /cases/{id}/outcome` | `{"outcome": "confirmed" or "cleared", "incident", "note"}` |
| `POST /lessons/{id}/approve` | No body any more: the name comes from the token |
| `GET /lessons/{id}/report` | The case report, as saved in Meko. `POST` saves it again |
| `POST /lessons/{id}/reject`, `/retire`, `/keep` | `{"reason"}` |

Changes need the header `Authorization: Bearer <token>`.

## The screen

The recorded live run shows Meko's scores, the saved reasons, the event-order checks, the review agent's
steps and what each Meko memory holds. The Decisions page explains one decision step by step. The Questions page draws `GET /checks`: which questions takeovers
got past, and with which events. 

These pages show the whole thing working, and the two-minute tour on the Calls page goes through them:

- **Agents** replays the run: which agent put what into Meko, and who took it out, read from the steps each agent
  saved (`GET /runs`). A step the page does not know is left out of the map and still stands in the agent's record.
- **Fool it** lets a visitor play the scammer. The excuses, the closest calls and Gemini's answers are saved ones from
  the final test (`scripts/20_fool_data.py`); only the event order is worked out in the browser, with the final test's
  rule. It makes no Meko or Gemini calls, and it shows the weak spot: two swapped steps get through.
- **Poison the memory** (from the Fool it page) lets a visitor change, delete or add memories. The answers come from the
  real review agent, run on a copy of what the recorded run left in Meko (`scripts/22_poison_data.py`, no calls).
- **Impact** applies the final test's rates and their 95% ranges to a bank's own numbers. The first numbers are an
  example.
- **Stream** plays the 2,000 events. Its results come from the finished live run:
  `python scripts/21_stream_page.py data/stream/runs`, then build the frontend again. An unfinished run is refused.

To run it, see `frontend/live/README.md`.

## The stream, live

Run once, on 31 Dec 2026, and shown as it came out:

| | Takeovers caught before the money left | Genuine customers asked once more |
|---|---|---|
| No shared memory | 0 of 16 | 0 of 32 |
| Only the order of events | 12 of 16 | 15 of 32 |
| The app | 11 of 16 | 3 of 32 |

By scam: 7 of 8, 4 of 6, 0 of 1 and 0 of 1. The median catch came 341 minutes before the money left, and every catch 2 or 3
account events before it, counting the transfer itself. 11 takeovers
began after a lesson about the same scam existed, and all 11 were caught; the 5 misses came before one did. A script approved
the lessons, not a person. The run stopped at step 7 of 96 when the line to Meko dropped, and was continued with
`--resume`. It must not be run again for a better number.

    python backend/stream.py --gemini-limit 200 --search-limit 200

It wipes the app database and needs four empty datapacks. The stand-in run used about 150 Gemini calls, retries
not included. If the quota ends, continue with `--resume`. Results go to `data/stream/runs/`; then fill the Stream page
(see *The screen*). If the line to Meko drops, also continue with `--resume`: the
stopped step is finished first. A review that failed only because the line dropped is done again (at most 3 stops for one
step), and is not a result. Any other failure stands. This rule was added on 31 Dec 2026, after the live run stopped at
step 7 of 96 and before it had any result.

The stand-in tests use a reader that is never wrong and a made-up search order. Their catch counts check the
code. They are not results and must not be quoted.

## Known limits

- Only the 3 closest finished cases are compared, as in the final test. Many similar innocent cases can push a
  confirmed one out, so some takeovers are missed even with a lesson.
- Two lessons about the same pattern can exist if their cases never appear together in a search.
- "Without shared memory" catches nothing by design, because the policy only acts on lessons. The fairer
  comparison in the score is the event-order rule, which asks everyone with a known order.
- The stream was written by the same author as the code. It is a demonstration, not an independent test.
