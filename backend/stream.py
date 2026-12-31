"""Plays the synthetic event stream (scripts/16_make_stream.py) through the app, in time order, and scores it.

    python backend/stream.py --gemini-limit 200 --search-limit 200

It wipes and reloads the app database first and needs four empty datapacks, like story.py. If a limit or the
daily quota stops it, run it again with --resume.

This file is the outside world: it plays the customers' answers and the bank's investigations from
eval/stream/world.jsonl, each only when its time comes. The agents never see that file. Drafted lessons are
approved at once under the name given with --approve-as, which the report states."""
import argparse
import asyncio
import json
import re
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app import budget, db, llm, policy, seed, service, store, workflow   # noqa: E402
from app.agents import datapacks   # noqa: E402
from app.agents.base import NeedsReading   # noqa: E402
from app.meko_client import MekoError, open_meko   # noqa: E402
from story import load_past, title   # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "data" / "stream" / "runs"


# A review that only failed because the line to Meko dropped. That says nothing about the agents, so it is not a result.
DROPPED = re.compile(r"could not connect to Meko|\w+ failed: (no answer in \d+ seconds|\w*(Timeout|Error|Disconnected))\b")
MOST_TRIES = 3                 # for one step; after that its result stands as it is


def read(path: str) -> list[dict]:
    return [json.loads(line) for line in (ROOT / path).read_text(encoding="utf-8").splitlines()]


def when(text: str) -> datetime:
    return datetime.fromisoformat(text)


def timeline(contacts: list[dict], world: dict) -> list[tuple]:
    """(time, what, case id), in order. Everything else happens as a result of these."""
    steps = [(c["contacted_at"], "contact", c["id"]) for c in contacts]
    steps += [(world[c["id"]]["decided_at"], "outcome", c["id"]) for c in contacts]
    return sorted(steps, key=lambda s: when(s[0]))


async def play(open_session, model, reviewer: str, path: Path, resume=False, post=None, wait: float = 15) -> dict:
    """Returns the record of the run, which is also saved to `path` after every step."""
    events, contacts = read("data/stream/events.jsonl"), read("data/stream/contacts.jsonl")
    world = {w["case_id"]: w for w in read("eval/stream/world.jsonl")}
    by_id, steps = {c["id"]: c for c in contacts}, timeline(contacts, world)

    if resume:
        record = {"dropped": 0, **json.loads(path.read_text(encoding="utf-8"))}
        title(f"RESUMED at step {record['done'] + 1} of {len(steps)}")
    else:
        record = {"done": 0, "flags": [], "lessons": [], "reviewer": reviewer, "resumed": 0, "dropped": 0}
        await _prepare(open_session, model, post, wait)
    record["resumed"] += resume

    def save():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(record, ensure_ascii=False, indent=1), encoding="utf-8")

    save()
    sent, first = 0, record["done"] + 1
    for number, (at, what, case_id) in enumerate(steps, 1):
        now = [e for e in events[sent:] if when(e["occurred_at"]) <= when(at)]
        sent += len(now)
        if number <= record["done"]:
            continue
        with db.connect() as conn:
            service.add_events(conn, [{**e, "occurred_at": when(e["occurred_at"])} for e in now])
        title(f"{number}/{len(steps)}  {at}  {what} {case_id}")
        if what == "contact":
            await _contact(open_session, model, by_id[case_id])
        else:
            await _outcome(open_session, model, reviewer, world[case_id], when(at), record, at)
        if resume and number == first:
            await _catch_up(open_session, model, record, at)
        await _ask_waiting(open_session, model, reviewer, world, record, at)
        if (lost := _dropped()) and record["dropped"] < MOST_TRIES:
            record["dropped"] += 1
            save()
            raise MekoError(f"the line to Meko dropped while {', '.join(sorted(lost))} was reviewed")
        record["done"], record["dropped"] = number, 0
        save()
    with db.connect() as conn:
        service.add_events(conn, [{**e, "occurred_at": when(e["occurred_at"])} for e in events[sent:]])
    return record


async def _prepare(open_session, model, post, wait) -> None:
    with db.connect() as conn:
        db.migrate(conn)
    async with open_session() as meko:
        packs = await datapacks.ensure(meko)
        await datapacks.check_empty(meko, packs)
        with db.connect() as conn:
            seed.reset(conn, open_cases=False)
        await load_past(meko, packs, model, post, wait)


async def _contact(open_session, model, contact: dict) -> None:
    with db.connect() as conn:
        known = store.case(conn, contact["id"])
    if known:                              # a stopped run got this far; finish its review
        await workflow.review_open_cases(open_session, model, "resumed", {contact["id"]})
    else:
        await workflow.take_in(open_session, model, {**contact, "contacted_at": when(contact["contacted_at"])})


async def _outcome(open_session, model, reviewer, truth: dict, on: datetime, record: dict, at: str) -> None:
    outcome = "confirmed" if truth["takeover"] else "cleared"
    try:
        await workflow.close(open_session, model, truth["case_id"], outcome, truth["incident"],
                             "Investigation finished (synthetic).", reviewer, on.date())
    except service.Refused as e:
        if "already closed and shared" not in str(e):
            raise                          # otherwise a stopped run already did this
    with db.connect() as conn:
        drafts = [i for i in store.lesson_ids(conn) if service.lesson_view(conn, i)["status"]
                  in ("draft", "approved, not published")]
    for lesson_id in drafts:
        await workflow.approve_and_publish(open_session, model, lesson_id, reviewer)
        with db.connect() as conn:
            view = service.lesson_view(conn, lesson_id)
        record["lessons"].append({"id": lesson_id, "at": at, "about": view["check_question"],
                                  "supports": [s["case_id"] for s in view["supporting_cases"]]})


def _dropped() -> set[str]:
    """Open cases left to a person because the line dropped, during the review or while the chat was read for it."""
    with db.connect() as conn:
        lost = set()
        for c in store.cases(conn, "open"):
            last = store.decisions(conn, c["id"])[-1:]
            if not last or last[0]["result"] != policy.REVIEW or not last[0]["reason"].startswith("Failed evidence:"):
                continue
            runs = conn.execute("SELECT DISTINCT ON (agent_id) failure FROM agent_runs WHERE case_id = %s "
                                "ORDER BY agent_id, id DESC", (c["id"],)).fetchall()
            if any(DROPPED.search(text or "") for text in (last[0]["reason"], *(r["failure"] for r in runs))):
                lost.add(c["id"])
        return lost


async def _catch_up(open_session, model, record: dict, at: str) -> None:
    """What the step was still going to do when the run stopped, and what it did without writing it down."""
    with db.connect() as conn:
        published = conn.execute("SELECT max(r.created_at) AS at FROM meko_memories m JOIN agent_runs r ON r.id = m.run_id "
                                 "WHERE m.kind = 'lesson'").fetchone()["at"]
        behind = {c["id"] for c in store.cases(conn, "open") for d in store.decisions(conn, c["id"])[-1:]
                  if published and d["created_at"] < published}
        written = {(f["case_id"], f["question"]) for f in record["flags"]}
        for row in conn.execute("SELECT f.case_id, f.question, f.passed, f.decision_id, d.evidence FROM follow_ups f "
                                "JOIN decisions d ON d.id = f.decision_id ORDER BY f.id").fetchall():
            if (row["case_id"], row["question"]) not in written:
                record["flags"].append({"case_id": row["case_id"], "at": at, "question": row["question"],
                                        "passed": row["passed"], "lesson_ids": row["evidence"]["applied_lesson_ids"],
                                        "decision_id": row["decision_id"]})
    if again := behind | _dropped():
        await workflow.review_open_cases(open_session, model, "resumed", again)


async def _ask_waiting(open_session, model, reviewer, world, record: dict, at: str) -> None:
    """Asks every suggested question. A coached customer passes only what they were coached for."""
    while True:
        with db.connect() as conn:
            waiting = [(c["id"], d) for c in store.cases(conn, "open") for d in store.decisions(conn, c["id"])[-1:]
                       if d["result"] == policy.ASK and d["playbook"]]
        if not waiting:
            return
        for case_id, decision in waiting:
            truth, question = world[case_id], decision["playbook"]["question"]
            passed = not truth["takeover"] or question in truth["coached_to_pass"]
            await workflow.follow_up(open_session, model, case_id, question, passed, "simulated answer", reviewer)
            if not any((f["case_id"], f["question"]) == (case_id, question) for f in record["flags"]):
                record["flags"].append({"case_id": case_id, "at": at, "question": question, "passed": passed,
                                        "lesson_ids": decision["evidence"]["applied_lesson_ids"],
                                        "decision_id": decision["id"]})
            print(f"  {case_id}: asked \"{question}\", passed: {passed}")


# ---- scoring

def score(record: dict) -> dict:
    """Catches, false alarms and how early. Also what two simpler ways would have done on the same contacts."""
    contacts = read("data/stream/contacts.jsonl")
    world = {w["case_id"]: w for w in read("eval/stream/world.jsonl")}
    events = read("data/stream/events.jsonl")
    at = {e["id"]: e for e in events}
    first = {}
    for flag in record["flags"]:
        first.setdefault(flag["case_id"], flag)
    rows = []
    for c in contacts:
        truth, flag = world[c["id"]], first.get(c["id"])
        money = truth["money_left_event"] and at[truth["money_left_event"]]
        early = flag and money and when(flag["at"]) < when(money["occurred_at"])
        rows.append({
            "case_id": c["id"], "takeover": truth["takeover"], "scam": truth["scam"], "language": c["language"],
            "flagged": bool(flag), "flagged_before_money_left": bool(early),
            "failed_a_question": any(f["case_id"] == c["id"] and not f["passed"] for f in record["flags"]),
            "minutes_early": int((when(money["occurred_at"]) - when(flag["at"])).total_seconds() // 60) if early else None,
            "events_early": sum(when(flag["at"]) < when(e["occurred_at"]) <= when(money["occurred_at"]) for e in events
                                if e["account_id"] == c["account_id"]) if early else None})
    takeovers, innocent = [r for r in rows if r["takeover"]], [r for r in rows if not r["takeover"]]
    order_only = _order_only(contacts, world, at, events)
    early = sorted(r["minutes_early"] for r in takeovers if r["flagged_before_money_left"])
    return {
        "events": len(events), "contacts": len(rows), "takeovers": len(takeovers), "innocent": len(innocent),
        "caught_before_money_left": len(early),
        "of_those_failed_a_question": sum(r["failed_a_question"] for r in takeovers if r["flagged_before_money_left"]),
        "innocent_asked_another_question": sum(r["flagged"] for r in innocent),
        "median_minutes_early": early[len(early) // 2] if early else None,
        "by_scam": {s: f"{sum(r['flagged_before_money_left'] for r in takeovers if r['scam'] == s)} of "
                       f"{sum(r['scam'] == s for r in takeovers)}" for s in dict.fromkeys(r["scam"] for r in takeovers)},
        "without_shared_memory": {"caught": 0, "innocent_asked": 0,
                                  "note": "By design: with no memory there is no lesson, and every contact passed the "
                                          "first check, so the policy never asks more."},
        "event_order_only": {"caught": sum(world[i]["takeover"] for i in order_only),
                             "innocent_asked": sum(not world[i]["takeover"] for i in order_only),
                             "note": "Asks everyone whose event order matches two confirmed incidents, ignoring "
                                     "what the customer said."},
        "rows": rows}


def _order_only(contacts, world, at, events) -> list[str]:
    """No agents: only event orders of cases confirmed before each contact."""
    def order(rows):
        return tuple(policy.Event(e["id"], e["type"], when(e["occurred_at"]).timestamp() / 60) for e in rows)

    recent = {}
    for c in contacts:
        start = when(c["contacted_at"])
        recent[c["id"]] = order(e for e in events if e["account_id"] == c["account_id"]
                                and start - service.EVENT_WINDOW < when(e["occurred_at"]) <= start)
    with db.connect() as conn:
        known = [(p["incident"], None, store.policy_events(conn, p["id"])) for p in store.past_cases(conn)
                 if p["outcome"] == "confirmed" and p["id"] not in world]
    known += [(w["incident"], when(w["decided_at"]), recent[i]) for i, w in world.items() if w["takeover"]]
    return [c["id"] for c in contacts if len({
        incident for incident, since, past in known if (since is None or since <= when(c["contacted_at"]))
        and policy.same_order(recent[c["id"]], past)}) >= policy.MIN_INCIDENTS]


async def main() -> int:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--gemini-limit", type=int, required=True, help="most Gemini calls for this run")
    args.add_argument("--search-limit", type=int, required=True, help="most Meko searches for this run")
    args.add_argument("--approve-as", default="Scripted reviewer (not a person)")
    args.add_argument("--resume", action="store_true")
    args.add_argument("--erase-saved-run", action="store_true", help="wipe the run this database holds now")
    options = args.parse_args()
    if not options.resume and not options.erase_saved_run:
        try:
            with db.connect() as conn:
                seed.refuse_to_erase(conn)
        except seed.HoldsRun as e:
            print(f"{e} Back it up first (README, \"Keep a run\"), then add --erase-saved-run, or use another "
                  "database. Nothing was changed.")
            return 1
    sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    budget.start_step(options.gemini_limit, options.search_limit)
    start, path, code = budget.used(), RUNS / "live.json", 0
    if path.exists() and not options.resume:
        print(f"{path} holds an earlier run. Move it away to start again, or use --resume.")
        return 1
    try:
        record = await play(open_meko, llm.Gemini(reuse=True), options.approve_as, path, options.resume)
        result = score(record)
        path.with_name("live-score.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
        title("Score (one synthetic stream, live Meko and Gemini)")
        print(json.dumps({k: v for k, v in result.items() if k != "rows"}, ensure_ascii=False, indent=2))
    except (llm.QuotaExhausted, budget.LimitReached) as e:
        print(f"\nSTOPPED: {e}. Run again with --resume to carry on.")
        code = 2
    except (MekoError, NeedsReading, workflow.PublishFailed) as e:
        print(f"\nSTOPPED: {e}\nRun again with --resume to retry this step.")
        code = 1
    end = budget.used()
    title("Calls")
    for key in end:
        print(f"  {key}: {end[key] - start[key]} this run, {end[key]} in total")
    return code


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
