"""SQL reads and writes. No decisions are made here."""
from psycopg.types.json import Jsonb

from .policy import Comparison, Event, Lesson, OpenCase, PastCase

NOT_COMPARED = "not compared yet"


def cases(conn, kind: str) -> list[dict]:
    return conn.execute("SELECT * FROM cases WHERE kind = %s ORDER BY id", (kind,)).fetchall()


def case(conn, case_id: str) -> dict | None:
    return conn.execute("SELECT * FROM cases WHERE id = %s", (case_id,)).fetchone()


def events(conn, case_id: str) -> list[dict]:
    return conn.execute("SELECT id, type, occurred_at, detail FROM account_events "
                        "WHERE case_id = %s ORDER BY occurred_at, position", (case_id,)).fetchall()


def chat(conn, case_id: str) -> list[dict]:
    return conn.execute("SELECT sender, text, english FROM chat_messages "
                        "WHERE case_id = %s ORDER BY position", (case_id,)).fetchall()


def decisions(conn, case_id: str) -> list[dict]:
    return conn.execute("SELECT * FROM decisions WHERE case_id = %s ORDER BY id", (case_id,)).fetchall()


def past_cases(conn) -> list[dict]:
    return conn.execute(
        "SELECT c.id, c.language, c.passed_check, c.is_sample, o.incident, o.outcome, o.decided_on, o.note, "
        "coalesce(s.enabled, true) AS enabled "
        "FROM cases c JOIN past_case_outcomes o ON o.case_id = c.id "
        "LEFT JOIN memory_switches s ON s.past_case_id = c.id ORDER BY c.id").fetchall()


def latest_comparisons(conn, open_case_id: str) -> dict[str, dict]:
    rows = conn.execute("SELECT DISTINCT ON (past_case_id) * FROM comparisons WHERE open_case_id = %s "
                        "ORDER BY past_case_id, id DESC", (open_case_id,)).fetchall()
    return {r["past_case_id"]: r for r in rows}


def comparison_view(conn, open_case_id: str) -> list[dict]:
    """One entry per past case. A pair with no row says so; nothing is filled in."""
    found = latest_comparisons(conn, open_case_id)
    view = []
    for past in past_cases(conn):
        row = found.get(past["id"])
        status = NOT_COMPARED if row is None else "failed" if row["same_reason"] is None else "compared"
        view.append({"past_case_id": past["id"], "enabled": past["enabled"], "status": status,
                     "comparison_id": row and row["id"], "same_reason": row and row["same_reason"],
                     "why": row and row["why"], "source": row and row["source"]})
    return view


def add_comparison(conn, open_case_id, past_case_id, same_reason, why, source) -> int:
    """For the agents, when they exist. Tests use it with source='TEST DATA'."""
    return conn.execute(
        "INSERT INTO comparisons (open_case_id, past_case_id, same_reason, why, source) "
        "VALUES (%s, %s, %s, %s, %s) RETURNING id",
        (open_case_id, past_case_id, same_reason, why, source)).fetchone()["id"]


def lesson(conn, lesson_id: str) -> dict | None:
    return conn.execute("SELECT * FROM lessons WHERE id = %s", (lesson_id,)).fetchone()


def lesson_ids(conn) -> list[str]:
    return [r["id"] for r in conn.execute("SELECT id FROM lessons ORDER BY id")]


def supporting_ids(conn, lesson_id: str) -> list[str]:
    rows = conn.execute("SELECT case_id FROM lesson_supporting_cases WHERE lesson_id = %s ORDER BY case_id",
                        (lesson_id,))
    return [r["case_id"] for r in rows]


def approval(conn, lesson_id: str) -> dict | None:
    return conn.execute("SELECT * FROM approvals WHERE lesson_id = %s", (lesson_id,)).fetchone()


def _events(conn, case_id) -> tuple[Event, ...]:
    return tuple(Event(e["id"], e["type"], e["occurred_at"].timestamp() / 60) for e in events(conn, case_id))


def policy_lessons(conn) -> list[Lesson]:
    past = {p["id"]: p for p in past_cases(conn)}
    result = []
    for lesson_id in lesson_ids(conn):
        supports = tuple(
            PastCase(i, past[i]["incident"], past[i]["outcome"] == "confirmed", past[i]["passed_check"],
                     _events(conn, i), past[i]["enabled"])
            for i in supporting_ids(conn, lesson_id))
        found = approval(conn, lesson_id)
        result.append(Lesson(lesson_id, supports, found and found["id"]))
    return result


def policy_case(conn, row: dict) -> OpenCase:
    comparisons = {past_id: Comparison(c["id"], past_id, c["same_reason"])
                   for past_id, c in latest_comparisons(conn, row["id"]).items()}
    return OpenCase(row["id"], row["passed_check"], _events(conn, row["id"]), comparisons)


def add_decision(conn, case_id, decision, trigger, **extra) -> dict:
    """extra: inputs, conversation_id, memory_ids, playbook (set when the review agent's evidence was used)."""
    values = [Jsonb(extra[k]) if extra.get(k) is not None else None for k in ("inputs", "memory_ids", "playbook")]
    return conn.execute(
        "INSERT INTO decisions (case_id, result, reason, evidence, trigger, conversation_id, inputs, memory_ids, "
        "playbook) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING *",
        (case_id, decision.result, decision.reason, Jsonb(decision.evidence), trigger,
         extra.get("conversation_id"), *values)).fetchone()


def disabled_ids(conn) -> set[str]:
    return {r["past_case_id"] for r in conn.execute("SELECT past_case_id FROM memory_switches WHERE NOT enabled")}
