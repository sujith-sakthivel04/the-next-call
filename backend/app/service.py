"""The actions: recheck, approve, switch a memory. Each only records a recommendation."""
from . import db, policy, store


class NotFound(Exception):
    pass


class Refused(Exception):
    pass


def recheck(conn, trigger: str) -> list[dict]:
    db.lock(conn)
    lessons = store.policy_lessons(conn)
    return [store.add_decision(conn, row["id"], policy.decide(store.policy_case(conn, row), lessons), trigger)
            for row in store.cases(conn, "open")]


def lesson_view(conn, lesson_id: str) -> dict:
    row = store.lesson(conn, lesson_id)
    if row is None:
        raise NotFound(f"No lesson {lesson_id}")
    lesson = next(l for l in store.policy_lessons(conn) if l.id == lesson_id)
    approval = store.approval(conn, lesson_id)
    incidents = policy.incident_count(lesson)
    status = ("draft" if approval is None
              else "approved" if incidents >= policy.MIN_INCIDENTS else "approved, not enough support")
    return {**row, "status": status, "approval": approval, "incident_count": incidents,
            "incidents_needed": policy.MIN_INCIDENTS,
            "supporting_cases": [{"case_id": p.id, "incident": p.incident, "enabled": p.enabled}
                                 for p in lesson.supports]}


def approve(conn, lesson_id: str, approved_by: str) -> dict:
    db.lock(conn)
    view = lesson_view(conn, lesson_id)
    if view["approval"]:
        raise Refused("This lesson is already approved.")
    if view["incident_count"] < policy.MIN_INCIDENTS:
        raise Refused("A lesson needs two confirmed cases from separate incidents.")
    conn.execute("INSERT INTO approvals (lesson_id, approved_by) VALUES (%s, %s)", (lesson_id, approved_by))
    decisions = recheck(conn, f"approved {lesson_id}")
    return {"lesson": lesson_view(conn, lesson_id), "decisions": decisions}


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
    return {"past_case_id": past_case_id, "enabled": enabled, "decisions": recheck(conn, trigger)}
