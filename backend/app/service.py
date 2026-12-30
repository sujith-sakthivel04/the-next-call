"""Database actions that need no Meko or model call. Each only records a recommendation."""
import re
from datetime import datetime, timedelta, timezone

from nextcall.order import KEPT

from . import db, frozen, llm, policy, store
from .agents import conversation
from .agents.playbook import questions as playbook_questions

EVENT_WINDOW = timedelta(hours=48)     # a new case gets the account's events from this long before the contact


class NotFound(Exception):
    pass


class Refused(Exception):
    pass


def decide_saved(conn, trigger: str) -> list[dict]:
    """Recompute each open case from the evidence saved with its last decision and today's switches.
    A case with no saved evidence has never been given a lesson."""
    db.lock(conn)
    off, retired = store.disabled_ids(conn), store.retired_ids(conn)
    made = []
    for row in store.cases(conn, "open"):
        history = store.decisions(conn, row["id"])
        last = history[-1] if history else None
        if last and last["inputs"]:
            decision, playbook = frozen.decide(last["inputs"], off, retired)
            made.append(store.add_decision(
                conn, row["id"], decision, trigger, inputs=last["inputs"], memory_ids=last["memory_ids"],
                conversation_id=last["conversation_id"], playbook=playbook))
        else:
            made.append(store.add_decision(conn, row["id"], policy.decide(open_case(conn, row), []), trigger))
    return made


def open_case(conn, row: dict) -> policy.OpenCase:
    """The bank's records of a case, with nothing from Meko."""
    return policy.OpenCase(row["id"], row["passed_check"], store.policy_events(conn, row["id"]),
                           check_question=row["check_question"], follow_ups=store.policy_follow_ups(conn, row["id"]))


def skippable(conn, row: dict) -> policy.Decision | None:
    """The decision for a case that no published lesson can apply to, or None if it needs a review.
    Only for a case both agents have read, so that a failed reading is never hidden."""
    if not all(store.memory_of(conn, kind, row["id"]) for kind in ("account_signals", "chat_finding")):
        return None
    case = open_case(conn, row)
    lessons = [l for l in store.policy_lessons(conn) if store.memory_of(conn, "lesson", l.id)]
    if case.passed_check is None or any(policy.can_apply(case, l) for l in lessons):
        return None
    return policy.decide(case, lessons)


def reading(conn, case_id: str) -> dict | None:
    """What the conversation agent took from the chat: the reason, and the customer's own message that gives it.
    None if the chat was not read, or the answer was rejected."""
    row = conn.execute("SELECT text FROM gemini_results WHERE purpose = 'chat' AND subject_id = %s "
                       "ORDER BY id DESC LIMIT 1", (case_id,)).fetchone()
    try:
        found = row and conversation.checked(row["text"], store.chat(conn, case_id))
    except llm.GeminiError:
        return None
    return found and {"reason": found["reason"], "quote": found["quote"]}


def explain(conn, decision_id: int) -> dict:
    """Everything recorded about one decision. Whatever was not recorded is null; nothing is worked out anew
    except the event order, which is always checked by code."""
    row = store.decision(conn, decision_id)
    if row is None:
        raise NotFound(f"No decision {decision_id}")
    run = row["conversation_id"] and conn.execute(
        "SELECT agent_id, conversation_id, message_id, steps, failure, created_at FROM agent_runs "
        "WHERE conversation_id = %s ORDER BY id DESC LIMIT 1", (row["conversation_id"],)).fetchone()
    closest = []
    if row["inputs"]:
        case, _ = frozen.load(row["inputs"], set())
        steps = "\n".join(run["steps"]) if run else ""
        scores = dict(re.findall(r"^Meko returned (\S+) \(score ([\d.]+),", steps, re.M))
        for past in case.retrieved:
            compared = case.comparisons.get(past.id)
            saved = compared and conn.execute("SELECT why, source FROM comparisons WHERE id = %s",
                                              (compared.id,)).fetchone()
            matched = row["evidence"].get("matched_case_ids")
            closest.append({
                "case_id": past.id, "outcome": "confirmed" if past.confirmed else "cleared",
                "score": float(scores[past.id]) if past.id in scores else None,
                "same_reason": compared and compared.same_reason, "why": saved and saved["why"],
                "source": saved and saved["source"], "order_matches": policy.same_order(case.events, past.events),
                "matched": None if matched is None else past.id in matched})
    memories = conn.execute("SELECT meko_id, role, kind, subject_id FROM meko_memories WHERE meko_id = ANY(%s) "
                            "ORDER BY run_id, meko_id", (row["memory_ids"] or [],)).fetchall()
    return {"decision": row, "closest": closest, "trace": run or None, "memories": memories}


def runs(conn) -> list[dict]:
    """Every agent run in the order it ended: its Meko conversation, its own steps, the memories it saved, and the
    memories its decision rests on."""
    saved, used = {}, {}
    for m in conn.execute("SELECT meko_id, role, kind, subject_id, run_id FROM meko_memories ORDER BY run_id, meko_id"):
        saved.setdefault(m["run_id"], []).append(m)
    for m in conn.execute("SELECT DISTINCT m.meko_id, m.role, m.kind, m.subject_id, d.conversation_id FROM decisions d "
                          "JOIN meko_memories m ON d.memory_ids @> to_jsonb(m.meko_id) WHERE d.trigger NOT LIKE 'memory %' "
                          "AND d.conversation_id IS NOT NULL ORDER BY m.role, m.meko_id"):
        used.setdefault(m["conversation_id"], []).append(m)
    return [{**r, "saved": saved.get(r["id"], []), "used": used.get(r["conversation_id"], [])}
            for r in conn.execute("SELECT id, agent_id, case_id, conversation_id, message_id, steps, failure, created_at "
                                  "FROM agent_runs ORDER BY id").fetchall()]


def lesson_view(conn, lesson_id: str) -> dict:
    row = store.lesson(conn, lesson_id)
    if row is None:
        raise NotFound(f"No lesson {lesson_id}")
    lesson = next(l for l in store.policy_lessons(conn) if l.id == lesson_id)
    approval = store.approval(conn, lesson_id)
    incidents = policy.incident_count(lesson)
    changed = store.lesson_status(conn, lesson_id)
    status = (changed["status"] if changed and changed["status"] in ("rejected", "retired")
              else "draft" if approval is None
              else "approved, not published" if not store.memory_of(conn, "lesson", lesson_id)
              else "approved, not enough support" if incidents < policy.MIN_INCIDENTS
              else "approved, needs review" if changed and changed["status"] == "needs_review" else "approved")
    statement = (f'Customers passed “{row["check_question"]}” in earlier cases later confirmed as takeovers, with the '
                 "same kind of reason and the same order of account events. In such a case, ask another question.")
    return {**row, "statement": statement, "status": status, "approval": approval, "last_change": changed,
            "report": store.report(conn, lesson_id), "incident_count": incidents,
            "incidents_needed": policy.MIN_INCIDENTS,
            "supporting_cases": [{"case_id": p.id, "incident": p.incident, "enabled": p.enabled}
                                 for p in lesson.supports]}


def record_approval(conn, lesson_id: str, approved_by: str) -> None:
    """Approving again after a failed publish keeps the first approval, so it can be retried."""
    db.lock(conn)
    view = lesson_view(conn, lesson_id)
    if view["status"] in ("rejected", "retired"):
        raise Refused(f"This lesson was {view['status']}. A new confirmed case can draft it again.")
    if store.memory_of(conn, "lesson", lesson_id):
        raise Refused("This lesson is already approved and published.")
    if view["incident_count"] < policy.MIN_INCIDENTS:
        raise Refused("A lesson needs two confirmed cases from separate incidents.")
    if not view["approval"]:
        conn.execute("INSERT INTO approvals (lesson_id, approved_by) VALUES (%s, %s)", (lesson_id, approved_by))


def switch_memory(conn, past_case_id: str, enabled: bool) -> dict:
    db.lock(conn)
    found = store.case(conn, past_case_id)
    if found is None or found["kind"] != "past":
        raise NotFound(f"No past case {past_case_id}")
    conn.execute(
        "INSERT INTO memory_switches (past_case_id, enabled) VALUES (%s, %s) "
        "ON CONFLICT (past_case_id) DO UPDATE SET enabled = excluded.enabled, changed_at = clock_timestamp()",
        (past_case_id, enabled))
    trigger = f"memory {past_case_id} switched {'on' if enabled else 'off'}"
    return {"past_case_id": past_case_id, "enabled": enabled, "decisions": decide_saved(conn, trigger)}


def change_lesson(conn, lesson_id: str, status: str, reason: str, by: str) -> list[dict]:
    """Reject a draft, retire an approved lesson, or keep one that was sent back for review."""
    db.lock(conn)
    now = lesson_view(conn, lesson_id)["status"]
    allowed = {"rejected": now == "draft", "retired": now.startswith("approved"),
               "kept": now == "approved, needs review"}
    if not allowed[status]:
        raise Refused(f"This lesson is {now}, so it cannot be {status}.")
    _set_status(conn, lesson_id, status, reason, by)
    return decide_saved(conn, f"{lesson_id} {status}") if status == "retired" else []


def _set_status(conn, lesson_id, status, reason, by) -> None:
    conn.execute("INSERT INTO lesson_status (lesson_id, status, reason, changed_by) VALUES (%s, %s, %s, %s)",
                 (lesson_id, status, reason, by))


def _open(conn, case_id: str) -> dict:
    row = store.case(conn, case_id)
    if row is None:
        raise NotFound(f"No case {case_id}")
    if row["kind"] != "open":
        raise Refused(f"{case_id} is closed.")
    return row


def record_follow_up(conn, case_id: str, question: str, passed: bool, note: str, by: str) -> None:
    """The answer to the question that the latest recommendation suggested. Nothing else can be recorded."""
    db.lock(conn)
    _open(conn, case_id)
    last = next(iter(store.decisions(conn, case_id)[-1:]), None)      # none if taking the case in was cut short
    suggested = last["playbook"]["question"] if last and last["result"] == policy.ASK and last["playbook"] else None
    if suggested is None:
        raise Refused(f"No follow-up question is suggested for {case_id} now.")
    if question != suggested:
        raise Refused(f'The question suggested now is "{suggested}".')
    before = next((f for f in store.follow_ups(conn, case_id) if f["question"] == question), None)
    if before and before["passed"] == passed:
        return                             # saved before, but the review after it was cut short: review again
    if before:
        raise Refused("Another answer to this question is already recorded.")
    conn.execute("INSERT INTO follow_ups (case_id, decision_id, question, passed, note, recorded_by) "
                 "VALUES (%s, %s, %s, %s, %s, %s)", (case_id, last["id"], question, passed, note, by))


def close_case(conn, case_id: str, outcome: str, incident: str, note: str, by: str,
               decided_on=None) -> list[str]:
    """The bank's own investigation is finished. Returns the lessons sent back for review, which happens when
    a lesson flagged a customer who turned out to be innocent."""
    db.lock(conn)
    _open(conn, case_id)
    conn.execute("INSERT INTO past_case_outcomes (case_id, incident, outcome, decided_on, note, decided_by) "
                 "VALUES (%s, %s, %s, %s, %s, %s)",
                 (case_id, incident, outcome, decided_on or datetime.now(timezone.utc).date(), note, by))
    conn.execute("UPDATE cases SET kind = 'past' WHERE id = %s", (case_id,))
    if outcome != "cleared":
        return []
    flagged = {i for d in store.decisions(conn, case_id) if d["result"] == policy.ASK
               for i in d["evidence"].get("applied_lesson_ids", [])}
    back = [i for i in sorted(flagged) if lesson_view(conn, i)["status"] == "approved"]
    for lesson_id in back:
        _set_status(conn, lesson_id, "needs_review", f"{case_id} was flagged by it and later cleared as innocent.", by)
    return back


def add_events(conn, events: list[dict]) -> int:
    """Adds account events from the bank. The same event sent twice counts once; a changed copy is refused."""
    new = 0
    for e in events:
        row = conn.execute("INSERT INTO event_log (id, account_id, type, occurred_at, detail) VALUES "
                           "(%(id)s, %(account_id)s, %(type)s, %(occurred_at)s, %(detail)s) "
                           "ON CONFLICT (id) DO NOTHING RETURNING id", e).fetchone()
        if row:
            new += 1
            continue
        old = conn.execute("SELECT id, account_id, type, occurred_at, detail FROM event_log WHERE id = %s",
                           (e["id"],)).fetchone()
        if old != {k: e[k] for k in old}:
            raise Refused(f"Event {e['id']} already exists with different contents. None of these events was added.")
    return new


def open_from_stream(conn, case: dict) -> None:
    """A customer contacted support: the case gets the account's events from the 48 hours before that."""
    db.lock(conn)
    if store.case(conn, case["id"]):
        raise Refused(f"{case['id']} already exists.")
    events = conn.execute(
        "SELECT id, type, occurred_at, detail FROM event_log WHERE account_id = %s AND occurred_at <= %s "
        "AND occurred_at > %s ORDER BY occurred_at, received",
        (case["account_id"], case["contacted_at"], case["contacted_at"] - EVENT_WINDOW)).fetchall()
    if not events:
        raise Refused(f"Account {case['account_id']} has no events in the 48 hours before this contact.")
    conn.execute("INSERT INTO cases (id, kind, name, language, check_question, account_id, contacted_at) "
                 "VALUES (%(id)s, 'open', %(name)s, %(language)s, %(check_question)s, %(account_id)s, "
                 "%(contacted_at)s)", case)
    for position, e in enumerate(events):
        conn.execute("INSERT INTO account_events (id, case_id, type, occurred_at, minutes_before_chat, detail, "
                     "position) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                     (e["id"], case["id"], e["type"], e["occurred_at"],
                      int((case["contacted_at"] - e["occurred_at"]).total_seconds() // 60), e["detail"], position))
    for position, m in enumerate(case["chat"]):
        conn.execute("INSERT INTO chat_messages (case_id, position, sender, text, english) VALUES (%s, %s, %s, %s, %s)",
                     (case["id"], position, m["sender"], m["text"], m.get("english")))


def check_records(conn) -> list[dict]:
    """How each question has done in finished cases whose memory is switched on. Counts, never predictions."""
    past = [store.policy_past(conn, p) for p in store.past_cases(conn) if p["enabled"]]
    retired = store.retired_ids(conn)
    lessons = [(i, store.lesson(conn, i)["check_question"]) for i in store.lesson_ids(conn)
               if i not in retired and store.approval(conn, i)]
    asked = [p.check_question for p in past] + [f.question for p in past for f in p.follow_ups]
    return [_record(q, past, [i for i, about in lessons if about == q])
            for q in dict.fromkeys(asked + playbook_questions())]


def _record(question: str, past: list, lesson_ids: list[str]) -> dict:
    was_asked = [p for p in past if question == p.check_question or any(f.question == question for f in p.follow_ups)]
    answered = [(p, policy.passed(p, question)) for p in was_asked]
    fooled = [p for p, ok in answered if ok and p.confirmed]
    situations = {}
    for p in fooled:
        order = tuple(e.type for e in sorted(p.events, key=lambda e: e.at) if e.type in KEPT)
        situations.setdefault(order, []).append(p)
    grouped = sorted(({"event_order": list(order), "incidents": len({p.incident for p in cases}),
                       "case_ids": [p.id for p in cases],
                       "wearing_out": len({p.incident for p in cases}) >= policy.MIN_INCIDENTS} for order, cases in situations.items()),
                     key=lambda s: -s["incidents"])
    worst = grouped[0]["incidents"] if grouped else 0
    return {
        "question": question,
        "status": ("never asked" if not was_asked else "wearing out" if worst >= policy.MIN_INCIDENTS
                   else "fooled once" if len({p.incident for p in fooled}) == 1
                   else "fooled in different situations" if fooled else "no recorded failure"),
        "asked": len(was_asked),
        "passed_in_takeovers": len({p.incident for p in fooled}),
        "stopped_takeovers": len({p.incident for p, ok in answered if ok is False and p.confirmed}),
        "passed_by_innocent": sum(1 for p, ok in answered if ok and not p.confirmed),
        "failed_by_innocent": sum(1 for p, ok in answered if ok is False and not p.confirmed),
        "answer_unknown": sum(1 for _, ok in answered if ok is None),
        "situations": grouped, "lesson_ids": lesson_ids}
