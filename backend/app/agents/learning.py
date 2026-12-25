"""Learning agent: finished past cases -> draft lesson in Postgres -> (after approval) published to Meko."""
import json

from nextcall import compare
from nextcall.order import kept_sequence, order_matches

from .. import db, llm, policy, store
from ..meko_client import MekoError
from .base import FAILURES, STOPS, Run

AGENT = "nextcall_learning"
NEXT_QUESTION = "What model is the new phone, and is it with you now?"


async def publish_past_case(meko, packs, case_id: str, finding: dict | None, events: list[dict]) -> None:
    """A finished case goes to nextcall-confirmed with its outcome. A failed chat reading leaves passed_check unknown."""
    agent = Run(AGENT, case_id, meko, packs)
    with db.connect() as conn:
        past = next(p for p in store.past_cases(conn) if p["id"] == case_id)
    finding = finding or {"summary": "No chat finding.", "reason": None, "passed_check": None}
    outcome = "confirmed account takeover" if past["outcome"] == "confirmed" else "cleared, not a takeover"
    failure = None
    try:
        await agent.open()
        agent.step(f"received finished case {case_id}")
        await agent.add_memory(
            "confirmed", "past_case", case_id,
            f"Past case {case_id}. Outcome: {outcome}. Resolution: {past['note']} {finding['summary']}",
            json.dumps({"kind": "past_case", "case_id": case_id, "incident": past["incident"],
                        "outcome": past["outcome"], "events": events, "passed_check": finding["passed_check"],
                        "reason": finding["reason"], "summary": finding["summary"]}, ensure_ascii=False))
        await agent.save_trace("finished case published", "Its outcome was already decided by an investigation.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)


def _events(meta) -> list[dict]:
    return meta["events"]


def same_order(a, b) -> bool:
    return order_matches(_events(a), _events(b)) or order_matches(_events(b), _events(a))


def closest_innocent(cleared: list[dict], same_reason: set[str], anchor: dict) -> dict | None:
    """Prefer the same reason, then the most events shared with the lesson's cases."""
    shared = lambda c: len(set(kept_sequence(_events(c))) & set(kept_sequence(_events(anchor))))
    return max(cleared, key=lambda c: (c["case_id"] in same_reason, shared(c)), default=None)


async def draft(meko, packs, model) -> str | None:
    """Returns the new draft's lesson id, or None. The draft stays in Postgres."""
    agent = Run(AGENT, None, meko, packs)
    failure = lesson_id = None
    try:
        await agent.open()
        cases, ids = [], {}
        for row in await agent.list_memories("confirmed"):
            meta = (await agent.read_memory("confirmed", row["id"])).get("metadata") or {}
            if meta.get("kind") == "past_case":
                cases.append(meta)
                ids[meta["case_id"]] = row["id"]
        cases.sort(key=lambda c: c["case_id"])
        agent.step(f"read {len(cases)} finished cases from nextcall-confirmed")
        confirmed = [c for c in cases if c["outcome"] == "confirmed" and c["passed_check"]]
        cleared = [c for c in cases if c["outcome"] == "cleared"]
        for anchor in confirmed:
            partners = [c for c in confirmed
                        if c is not anchor and c["incident"] != anchor["incident"] and same_order(anchor, c)]
            if not partners:
                continue
            others = {c["case_id"]: c["summary"] for c in partners + cleared}
            out = model.run("learn", [compare.SYSTEM[2], anchor["summary"], others],
                            lambda: compare.compare(2, anchor["summary"], others))
            agent.step(llm.model_line(out))
            with db.connect() as conn:
                llm.save_result(conn, "learn", anchor["case_id"], out)
            if set(out["items"]) != set(others):
                raise llm.GeminiError("Gemini's comparison did not cover every case")
            same = {k for k, x in out["items"].items() if x.get("same_reason") is True}
            supports = [anchor] + [c for c in partners if c["case_id"] in same]
            if len({c["incident"] for c in supports}) < policy.MIN_INCIDENTS:
                continue
            innocent = closest_innocent(cleared, same, anchor)
            with db.connect() as conn:
                db.lock(conn)
                lesson_id = f"LESSON-{len(store.lesson_ids(conn)) + 1}"
                conn.execute(
                    "INSERT INTO lessons (id, check_question, next_question, drafted_at, is_sample, "
                    "closest_innocent_case_id) VALUES (%s, %s, %s, clock_timestamp(), false, %s)",
                    (lesson_id, store.case(conn, anchor["case_id"])["check_question"], NEXT_QUESTION,
                     innocent and innocent["case_id"]))
                for c in supports:
                    conn.execute("INSERT INTO lesson_supporting_cases (lesson_id, case_id) VALUES (%s, %s)",
                                 (lesson_id, c["case_id"]))
            print(f"    draft {lesson_id} (kept in Postgres): supports "
                  f"{[c['case_id'] for c in supports]}, closest innocent {innocent and innocent['case_id']} "
                  f"(same reason: {bool(innocent) and innocent['case_id'] in same})")
            break
        # The trace says a draft exists but carries none of it: drafts do not go to Meko.
        await agent.save_trace("a draft is waiting for a person" if lesson_id else "no lesson",
                               "A lesson needs two confirmed cases from separate incidents with the same reason "
                               "and event order, then a person's approval.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        if isinstance(e, STOPS):
            raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
    return lesson_id


async def publish_lesson(meko, packs, lesson_id: str) -> str:
    """Refuses unless a person has approved the lesson."""
    agent = Run(AGENT, lesson_id, meko, packs)
    with db.connect() as conn:
        lesson = store.lesson(conn, lesson_id)
        approval = store.approval(conn, lesson_id)
        supporting = store.supporting_ids(conn, lesson_id)
        if not approval:
            raise PermissionError(f"{lesson_id} is a draft. Drafts are never sent to Meko.")
        memory_ids = {r["subject_id"]: r["meko_id"] for r in conn.execute(
            "SELECT subject_id, meko_id FROM meko_memories WHERE kind = 'past_case'")}
    missing = [c for c in supporting if c not in memory_ids]
    if missing:
        raise MekoError(f"no Meko memory for supporting cases {missing}")
    failure = None
    try:
        await agent.open()
        supports = [{"case_id": c, "memory_id": memory_ids[c]} for c in supporting]
        first = (await agent.read_memory("confirmed", supports[0]["memory_id"]))["metadata"]
        text = (f"Approved lesson {lesson_id} about the check \"{lesson['check_question']}\". Customers passed it in "
                f"{len(supporting)} of {len(supporting)} earlier cases that were confirmed as takeovers, with the same "
                f"reason ({first['reason']}) and the same order of account events. Supporting cases: "
                f"{', '.join(supporting)}. In such a case, ask another question.")
        memory_id = await agent.add_memory("confirmed", "lesson", lesson_id, text, json.dumps(
            {"kind": "lesson", "lesson_id": lesson_id, "approval_id": approval["id"], "supports": supports,
             "closest_innocent": lesson["closest_innocent_case_id"]}))
        await agent.save_trace(f"published {lesson_id}", f"Approved by {approval['approved_by']}.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
    return memory_id
