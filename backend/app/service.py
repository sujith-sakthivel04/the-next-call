"""Database actions that need no Meko or model call. Each only records a recommendation."""
from . import db, frozen, policy, store


class NotFound(Exception):
    pass


class Refused(Exception):
    pass


def decide_saved(conn, trigger: str) -> list[dict]:
    """Recompute each open case from the evidence saved with its last decision and today's switches.
    A case with no saved evidence has never been given a lesson."""
    db.lock(conn)
    made = []
    for row in store.cases(conn, "open"):
        history = store.decisions(conn, row["id"])
        last = history[-1] if history else None
        if last and last["inputs"]:
            decision = policy.decide(*frozen.load(last["inputs"], store.disabled_ids(conn)))
            made.append(store.add_decision(
                conn, row["id"], decision, trigger, inputs=last["inputs"], memory_ids=last["memory_ids"],
                conversation_id=last["conversation_id"],
                playbook=last["inputs"].get("playbook") if decision.result == policy.ASK else None))
        else:
            case = policy.OpenCase(row["id"], row["passed_check"], store.policy_events(conn, row["id"]))
            made.append(store.add_decision(conn, row["id"], policy.decide(case, []), trigger))
    return made


def lesson_view(conn, lesson_id: str) -> dict:
    row = store.lesson(conn, lesson_id)
    if row is None:
        raise NotFound(f"No lesson {lesson_id}")
    lesson = next(l for l in store.policy_lessons(conn) if l.id == lesson_id)
    approval = store.approval(conn, lesson_id)
    incidents = policy.incident_count(lesson)
    status = ("draft" if approval is None
              else "approved, not published" if not store.memory_of(conn, "lesson", lesson_id)
              else "approved" if incidents >= policy.MIN_INCIDENTS else "approved, not enough support")
    return {**row, "status": status, "approval": approval, "incident_count": incidents,
            "incidents_needed": policy.MIN_INCIDENTS,
            "supporting_cases": [{"case_id": p.id, "incident": p.incident, "enabled": p.enabled}
                                 for p in lesson.supports]}


def record_approval(conn, lesson_id: str, approved_by: str) -> None:
    """Approving again after a failed publish keeps the first approval, so it can be retried."""
    db.lock(conn)
    view = lesson_view(conn, lesson_id)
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
