# The Next Call

A bank's fraud agents that remember which of the bank's own checks were fooled.

In a coached account takeover, a scammer talks the real customer through setting up their account on the scammer's
phone. The bank asks "Is this your new phone?", and the customer says yes, because they were told to. One such chat
looks like any other. Several of them, remembered together, do not.

Built for ContextCon 2026, Track 3: Remember the Attacker. **All data is synthetic**, and the system only
recommends: it never blocks, pays or contacts anyone.

## See it

You need Docker. This starts the screen, its API and a database, and needs no keys:

    docker compose -f docker-compose.demo.yml up --build

Open http://localhost:8080 and choose **Recorded live run**. It shows one saved run with live Meko and Gemini.
You can switch memories off, take the approval away and give it yourself. Your changes stay in your own copy. The
answers are worked out again from the saved evidence each time.

## How it works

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
as an artifact. Agents share findings only through Meko.

## Results

One test, run once on 66 unseen chats in four languages, with the method frozen beforehand
([full results](docs/final-results.md)):

| Version | Coached caught, of 20 | Innocent flagged, of 40 | Prompt tokens |
|---|---|---|---|
| No memory | 18 | 18 | 23,031 |
| Keyword search, top 3 | 11 | 0 | 22,540 |
| **Meko, top 3** | **20** | **1** | 23,551 |
| All 80 past cases in the prompt | 19 | 0 | 246,787 |

It missed all 3 chats from a scam it had never seen, and all 3 variants. Two things in the app differ from that
test. The app needs two confirmed cases and an approval, while the test flagged on one matching case. And in the
recorded run the app wrongly flagged Daniel, an innocent customer. The screen shows that as it happened.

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

A run with live Meko and Gemini needs both keys in `.env` and four empty Meko datapacks. It wipes and reloads the app
database first: `python backend/story.py`. To put a run into the demo: `python backend/demo_run.py <database address>`.

## Where things are

- `backend/app`: the agents, the rules, the API. `backend/demo_server.py`: the public demo.
- `frontend`: the screen. `src/nextcall`: the tested method.
- `data`: synthetic chats, cases and events. `eval`: the labels, which agent code never reads.
- `docs/stronger-app.md`: what the app does in detail, its API and its limits.
