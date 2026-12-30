"""Learning agent: a newly confirmed case -> the 3 closest finished cases -> maybe a draft lesson.
After a person approves it, the lesson is published to the lessons datapack."""
import json

from nextcall import compare

from .. import db, library, llm, policy, store
from ..meko_client import MekoError
from . import conversation, loader, playbook
from .account import signals
from .base import FAILURES, STOPS, NeedsReading, Run, agrees

AGENT = "nextcall_learning"
CLOSEST = 3


def _past(case_id: str) -> dict:
    with db.connect() as conn:
        return next(p for p in store.past_cases(conn) if p["id"] == case_id)


async def publish_past_case(meko, packs, case_id: str, finding: dict | None, lessons: list[str] = ()) -> None:
    """A finished case goes to the finished datapack. One whose chat could not be read is not published."""
    if not finding:
        raise NeedsReading(case_id)
    agent = Run(AGENT, case_id, meko, packs)
    with db.connect() as conn:
        events = signals(store.events(conn, case_id))
        later = [{"question": f["question"], "passed": f["passed"]} for f in store.follow_ups(conn, case_id)]
    failure = None
    try:
        await agent.open()
        await loader.add_finished(agent, _past(case_id), finding["summary"], events, finding["passed_check"],
                                  finding["reason"], later, lessons)
        await agent.save_trace("finished case published", "Its outcome was already decided by an investigation.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)


def vector(events: list[dict]) -> tuple:
    return tuple(policy.Event(e["id"], e["type"], -float(e["minutes_before_chat"])) for e in events)


async def _passed_check(meko, packs, model, case_id: str) -> bool | None:
    """Known from the sample chat readings; a library case is read now, with its saved summary."""
    with db.connect() as conn:
        row = store.case(conn, case_id)
    if not row["is_library"]:
        return None
    print(f"    {case_id} matches and is a library case: reading its chat first")
    finding = await conversation.run(meko, packs, model, case_id, saved_summary=library.summaries()[case_id])
    if not finding:
        raise NeedsReading(case_id)
    return finding["passed_check"]


def _passed_later(meta: dict, question: str) -> bool:
    return any(f["question"] == question and f["passed"] for f in meta.get("follow_ups", ()))


async def _supports(agent, meko, packs, model, question: str, first: str, matches: list[dict]) -> list[str]:
    """The matching confirmed cases that passed this question. Only the first check of a library case may still
    be unknown; its chat is read once."""
    found = []
    for meta in matches:
        if question != meta.get("check_question", policy.ORIGINAL_CHECK):
            passed = _passed_later(meta, question)
        else:
            passed = meta["passed_check"]
            if passed is None:
                passed = await _passed_check(meko, packs, model, meta["case_id"])
        agent.step(f"{meta['case_id']} passed the check: {passed}" + ("" if question == first else f' ("{question}")'))
        if passed:
            found.append(meta["case_id"])
    return found


def _covered(question: str, supporting: list[str]) -> str | None:
    """A lesson still in use about the same question that shares a case already says this."""
    with db.connect() as conn:
        retired = store.retired_ids(conn)
        return next((i for i in store.lesson_ids(conn) if i not in retired
                     and store.lesson(conn, i)["check_question"] == question
                     and set(supporting) & set(store.supporting_ids(conn, i))), None)


async def confirmed(meko, packs, model, case_id: str, finding: dict | None) -> list[str]:
    """Called when a case is newly confirmed. Returns the ids of the lessons it drafted: at most one for each
    question the case passed. Drafts stay in Postgres. Safe to call again after a failure."""
    if not finding:
        raise NeedsReading(case_id)
    agent = Run(AGENT, case_id, meko, packs)
    failure, drafts, joined, published = None, [], [], False
    try:
        await agent.open()
        new = _past(case_id)
        if new["outcome"] != "confirmed" or not finding["passed_check"]:
            agent.step("this case cannot support a lesson: not confirmed, or the check was not passed")
        with db.connect() as conn:
            events = signals(store.events(conn, case_id))
            first = new["check_question"]
            asked = ([first] if finding["passed_check"] else []) + [
                f["question"] for f in store.follow_ups(conn, case_id) if f["passed"]]
            published = store.memory_of(conn, "past_case", case_id) is not None
        # Search before publishing, so the case cannot find itself. On a second try it is already there.
        hits = await agent.closest_cases(f"Open case. Summary: {finding['summary']}", CLOSEST,
                                         case_id if published else None)
        near = [h["metadata"] for h in hits]
        for hit in hits:
            agent.step(f"Meko returned {hit['metadata']['case_id']} (score {hit.get('score', 0):.3f}, "
                       f"{hit['metadata']['outcome']})")
        usable = near and finding["passed_check"] and new["outcome"] == "confirmed"
        if usable:
            summaries = {m["case_id"]: m["summary"] for m in near}
            out = await llm.ask(model, "learn", [compare.SYSTEM[2], finding["summary"], summaries],
                            lambda: compare.compare(2, finding["summary"], summaries))
            agent.step(llm.model_line(out))
            with db.connect() as conn:
                llm.save_result(conn, "learn", case_id, out)
            if any(not isinstance(out["items"].get(k, {}).get("same_reason"), bool) for k in summaries):
                raise llm.GeminiError("Gemini's comparison did not cover every case")
            matches, innocent = [], None
            for meta in near:
                item = out["items"][meta["case_id"]]
                order = policy.same_order(vector(events), vector(meta["events"]))
                agent.step(f"{meta['case_id']}: same reason {item['same_reason']} ({item.get('why')}); "
                           f"order matches {order}")
                if not (item["same_reason"] and order):
                    continue
                if meta["outcome"] != "confirmed":
                    innocent = innocent or meta["case_id"]
                elif meta["incident"] != new["incident"]:
                    matches.append(meta)
            innocent = innocent or next((m["case_id"] for m in near if m["outcome"] == "cleared"), None)
            for question in asked:
                supports = await _supports(agent, meko, packs, model, question, first, matches)
                known = supports and _covered(question, supports)
                if known:
                    agent.step(f'{known} already says this about "{question}": {case_id} is one more example of it')
                    if _join(known, case_id):
                        joined.append(known)
                elif supports:
                    drafts.append(_draft(question, [case_id, *supports], innocent))
                    print(f"    draft {drafts[-1]} (kept in Postgres): supports {[case_id, *supports]}, "
                          f"closest innocent {innocent}")
        # Published only now, so that the case carries the lessons it belongs to. Later reviews need that: as
        # cases pile up, the closest ones are often newer than the two that a lesson was first drafted from.
        if not published:
            await publish_past_case(meko, packs, case_id, finding, joined)
            published = True
        # The trace says a draft exists but carries none of it: drafts do not go to Meko.
        await agent.save_trace("a draft is waiting for a person" if drafts else "no lesson",
                               "A lesson needs two confirmed cases from separate incidents with the same reason "
                               "and event order, then a person's approval.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        if isinstance(e, STOPS) or not published:
            raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
    return drafts


def _draft(question: str, supporting: list[str], innocent: str | None) -> str:
    with db.connect() as conn:
        db.lock(conn)
        lesson_id = f"LESSON-{len(store.lesson_ids(conn)) + 1}"
        conn.execute(
            "INSERT INTO lessons (id, check_question, next_question, drafted_at, is_sample, "
            "closest_innocent_case_id) VALUES (%s, %s, %s, clock_timestamp(), false, %s)",
            (lesson_id, question, next(q for q in playbook.questions() if q != question), innocent))
        for case_id in supporting:
            conn.execute("INSERT INTO lesson_supporting_cases (lesson_id, case_id) VALUES (%s, %s)",
                         (lesson_id, case_id))
    return lesson_id


def _join(lesson_id: str, case_id: str) -> bool:
    """Adds a confirmed case to a lesson's support. True if the lesson is already published in Meko; a draft
    takes the case along when it is approved."""
    with db.connect() as conn:
        conn.execute("INSERT INTO lesson_supporting_cases (lesson_id, case_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                     (lesson_id, case_id))
        return store.memory_of(conn, "lesson", lesson_id) is not None


async def publish_lesson(meko, packs, lesson_id: str) -> str:
    """Refuses unless a person has approved the lesson."""
    agent = Run(AGENT, lesson_id, meko, packs)
    with db.connect() as conn:
        lesson = store.lesson(conn, lesson_id)
        approval = store.approval(conn, lesson_id)
        supporting = store.supporting_ids(conn, lesson_id)
        if not approval:
            raise PermissionError(f"{lesson_id} is a draft. Drafts are never sent to Meko.")
        memory_ids = {c: store.memory_of(conn, "past_case", c) for c in supporting}
    missing = [c for c, m in memory_ids.items() if not m]
    if missing:
        raise MekoError(f"no Meko memory for supporting cases {missing}")
    failure = None
    try:
        await agent.open()
        supports = []
        for case_id in supporting:
            meta = (await agent.read_memory("finished", memory_ids[case_id]))["metadata"]
            if not agrees(meta):
                raise MekoError(f"the memory of {case_id} is not as the bank recorded it")
            with db.connect() as conn:
                row = store.case(conn, case_id)
                passed = row["passed_check"] if meta["passed_check"] is None else None
            supports.append({"case_id": case_id, "memory_id": memory_ids[case_id], "incident": meta["incident"],
                             "outcome": meta["outcome"], "events": meta["events"],
                             "check_question": row["check_question"], "follow_ups": meta.get("follow_ups", []),
                             "passed_check": meta["passed_check"] if passed is None else passed})
        text = (f"Approved lesson {lesson_id} about the check \"{lesson['check_question']}\". Customers passed it in "
                f"{len(supporting)} of {len(supporting)} earlier cases that were confirmed as takeovers, with the same "
                f"kind of reason and the same order of account events. Supporting cases: {', '.join(supporting)}. "
                "In such a case, ask another question.")
        memory_id = await agent.add_memory("lessons", "lesson", lesson_id, text, json.dumps(
            {"kind": "lesson", "lesson_id": lesson_id, "approval_id": approval["id"], "supports": supports,
             "check_question": lesson["check_question"],
             "closest_innocent": lesson["closest_innocent_case_id"]}, ensure_ascii=False))
        await agent.save_trace(f"published {lesson_id}", f"Approved by {approval['approved_by']}.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
    return memory_id
