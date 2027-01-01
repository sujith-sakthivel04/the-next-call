# The Next Call

A bank's fraud agents that remember which of the bank's own checks were fooled.

In a coached account takeover, a scammer talks the real customer through setting up their account on the scammer's
phone. The bank asks "Is this your new phone?", and the customer says yes, because they were told to. One such chat
looks like any other. Several of them, remembered together, do not.

Built for ContextCon 2026, Track 3: Remember the Attacker. **All data is synthetic**, and the system only
recommends: it never blocks, pays or contacts anyone.

## See it

**Live demo: https://the-next-call-production.up.railway.app**

To run it yourself you need Docker. This starts the screen, its API and a database, and needs no keys:

    docker compose -f docker-compose.demo.yml up --build

If another program uses port 8080, set `DEMO_PORT` first, for example to 8081, and open that port instead.

Open http://localhost:8080 (or the live demo) for the landing page, then **Open the app**. It opens on
**Recorded live run**: one saved run with live Meko and Gemini. You can switch memories off, take the approval away
and give it yourself. Your changes stay in your own copy. The answers are worked out again from the saved evidence
each time.

To put it online, any host that runs a Dockerfile will do. The image starts a small Postgres of its own when
`DATABASE_URL` is not set, uses about 110 MB of memory and needs no keys. The live demo runs this way on Railway (`railway.json`).

**All features** (lift the receiver at the bottom of every page) is a telephone dial with everything the app can do: what it is, why it is
there, how we checked it, and a way straight to it. **Take the two-minute tour** shows the best parts. **Agents** replays what each agent put into Meko and took out of it,
**Fool it** lets you play the scammer or poison the shared memory, and **Impact** uses your own bank's numbers.
**Stream** plays 2,000 events and shows the result of the one live run over them.

## What the track asks for, and where it is

| The brief | Here |
|---|---|
| A stream of up to 2,000 events with planted takeovers | **Stream** in the app, `data/stream`; the live result is in [the details](docs/stronger-app.md#the-stream-live) |
| Several agents that share memory through Meko | **Agents** in the app, `backend/app/agents` |
| Raw signals and confirmed patterns kept apart | Four datapacks: signals, finished cases, lessons, records |
| Fraud playbooks in the knowledge base | `backend/playbook.md`, looked up with `context_search` |
| Catches, false alarms, and how early | 11 of 16 takeovers caught and 3 of 32 genuine customers asked again. Each catch came 2 or 3 account events before the money would have left, the transfer itself included; the median was 341 minutes |
| The same without shared memory | The table under *Results*, and **Stream** in the app |
| Walkthroughs of at least three decisions | [Four, step by step](docs/walkthroughs.md), and **Decisions** in the app |

## How it works

```mermaid
flowchart LR
  E[Account events] --> A[Account agent]
  C[Chat] --> V[Conversation agent]
  A --> S[(Signals)]
  V --> S
  F[Confirmed outcome] --> L[Learning agent]
  S --> L
  L <--> P[(Finished cases)]
  L --> D[Draft lesson] --> H{A person approves}
  H --> N[(Lessons)]
  S --> R[Review agent]
  P --> R
  N --> R
  K[(Playbook)] --> R
  R --> O[Keep monitoring, ask another question, or human review]
```

The round shapes are in Meko. Every agent run is also saved there as a conversation.

| Agent | What it does |
|---|---|
| Account | Turns account events into signals. Plain code. |
| Conversation | Reads the chat with Gemini. It points at messages, and code copies the words. |
| Learning | When a case is confirmed, looks in Meko for the same pattern and drafts a lesson. |
| Review | Finds approved lessons and the 3 closest finished cases in Meko, for one open case. |

A lesson needs two separate confirmed takeovers and a person's approval. The recommendation itself (keep
monitoring, ask another question, or human review) is made by plain rules in `backend/app/policy.py`, not by a
model. If the next question is fooled as well, that is learned in the same way.

**What Meko holds:** agent findings, finished cases and approved lessons as memories in separate datapacks; the fraud
playbook in the knowledge base; every agent run as a conversation with its steps; and a case report for each lesson
as an artifact. Agents share findings only through Meko. The playbook is looked up with Meko's `context_search`, the
search that its self-learning measures; the Memory page shows what Meko says about those searches.

## Results

One test, run once on 66 synthetic chats in four languages, with the method frozen beforehand
([full results](docs/final-results.md)). The last two rows were worked out later from the same saved answers
(`python scripts/18_what_each_part_adds.py`):

| Version | Coached caught, of 20 | Innocent flagged, of 40 | Changed or new scams caught, of 6 |
|---|---|---|---|
| Gemini, no memory | 18 | 18 | 5 |
| Keyword search, top 3 | 11 | 0 | 0 |
| **Meko, top 3** | **20** | **1** | **0** |
| All 80 past cases in the prompt, 10 times the tokens | 19 | 0 | 0 |
| Memory of event order alone, no Gemini and no Meko | 20 | 14 | 0 |
| Meko, top 3, customer's reason alone | 20 | 11 | 3 |

Memory finds the scam, and needing both the reason and the event order is what spares innocent customers.

**What this does not show**

- It is a small test. With 95% confidence, the real rates behind 20 of 20 and 1 of 40 could be as low as 84% caught
  and as high as 13% flagged.
- The 20 coached chats come from two invented scams, and memory held two confirmed cases of each. The chats were
  written with the design in view, so they are not an outside test, and not real bank data.
- The first time a scam is used, memory cannot help. It also missed all 3 cases where the scammer changed the order
  of events. It is one more signal beside a bank's other checks, not a replacement for them.
- The app is stricter than the test: it needs two confirmed cases and a person's approval, while the test flagged on
  one. On the saved answers, needing two gives the same result.
- In the recorded run (30 December 2026, the lesson approved by a person on the screen) the app wrongly flagged Daniel,
  an innocent customer. The screen shows that as it happened, calls it a false alarm, and gives Gemini's reason. The
  final test had 1 false alarm in 40.
- In the one live run over 2,000 synthetic events (31 December 2026), the app caught 11 of 16 takeovers before the money
  left and asked 3 of 32 genuine customers one more question. The order of events alone would have caught 12, but asked
  15 of 32. All 5 misses came before the app had a lesson about that scam. We wrote that stream ourselves and a script
  approved its lessons, so it shows how the app works over time and is not an independent test. The connection to Meko dropped once, and the run continued from the same step.
- Daniel is not a rare slip. He was wrongly matched in 3 of the 4 live reviews so far. In the fourth, a retry on the same
  input minutes after a wrong match, he was not. We did not add retries or voting to hide this.
- We tried twice to fix that kind of error, each time with new chats and a pass mark fixed beforehand, and both
  attempts failed. Version 3 flagged 0 of 32 innocent customers but caught only 12 of 18 coached ones
  ([results](docs/compare-v3-results.md)). Version 4 caught 13 of 16, where 14 were needed, and flagged 2 of 24
  ([results](docs/compare-v4-results.md)). So the app keeps version 2, the one that passed the final test.

## Develop

You need Python 3.12, Node 22 and Docker.

    docker compose up -d
    python -m venv .venv
    .venv/bin/pip install -r backend/requirements.txt        # Windows: .venv\Scripts\pip
    cp .env.example .env                                     # Windows: copy

Tests use stand-ins and never call Meko or Gemini. They wipe the database in `TEST_DATABASE_URL`:

    export TEST_DATABASE_URL=postgresql://nextcall:nextcall_local_dev@127.0.0.1:5433/nextcall_test
    .venv/bin/python -m pytest -c backend/pytest.ini backend/tests tests
    cd frontend && npm ci && npm test && npm run build

A run with live Meko and Gemini needs both keys in `.env` and four empty Meko datapacks: `python backend/story.py`. To
approve the lesson on the screen yourself, see [a live run you approve](docs/live-run.md). `story.py`
reloads the app database first, and stops if that database holds a saved run. To put a run into the demo: `python backend/demo_run.py <database address>`.

### Keep a run

A live run costs quota and cannot be repeated exactly, so save the database before anything else touches it:

    docker compose exec db pg_dump -U nextcall -Fc -f /tmp/run.dump nextcall
    docker compose cp db:/tmp/run.dump run.dump

## Where things are

- `backend/app`: the agents, the rules, the API. `backend/demo_server.py`: the public demo.
- `frontend`: the landing page at `/` (`src/landing`, plain JavaScript; its numbers come from
  `scripts/19_landing_data.py`) and the app at `/app/` (React). Both share
  one look: colours, moving silk, sound and buttons are in `src/look`. `src/nextcall`: the tested method.
- `data`: synthetic chats, cases and events. `eval`: the labels, which agent code never reads.
- `docs/stronger-app.md`: what the app does in detail, its API and its limits.

## Licence

MIT, see [LICENSE](LICENSE).
