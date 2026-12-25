"""Loads the sample data (sample_data.json). Reset wipes every table first, history included."""
import json
from pathlib import Path

from . import db, service

SAMPLE = Path(__file__).with_name("sample_data.json")
TABLES = ("decisions, approvals, comparisons, memory_switches, lesson_supporting_cases, lessons, "
          "past_case_outcomes, chat_messages, account_events, cases, meko_datapacks, meko_memories, agent_runs, "
          "gemini_results")


def _add_case(conn, case: dict, kind: str, check_question: str) -> None:
    conn.execute(
        "INSERT INTO cases (id, kind, name, language, check_question, passed_check, is_sample) "
        "VALUES (%s, %s, %s, %s, %s, %s, true)",
        (case["id"], kind, case.get("name"), case["language"], check_question, case["passed_check"]))
    for position, e in enumerate(case["events"]):
        conn.execute("INSERT INTO account_events (id, case_id, type, occurred_at, detail, position) "
                     "VALUES (%s, %s, %s, %s, %s, %s)",
                     (e["id"], case["id"], e["type"], e["occurred_at"], e["detail"], position))
    for position, m in enumerate(case["chat"]):
        conn.execute("INSERT INTO chat_messages (case_id, position, sender, text, english) "
                     "VALUES (%s, %s, %s, %s, %s)",
                     (case["id"], position, m["sender"], m["text"], m["english"]))


def reset(conn, sample_lesson: bool = True) -> None:
    db.lock(conn)
    data = json.loads(SAMPLE.read_text(encoding="utf-8"))
    conn.execute(f"TRUNCATE {TABLES} RESTART IDENTITY")
    for case in data["open_cases"]:
        _add_case(conn, case, "open", data["check_question"])
    for case in data["past_cases"]:
        _add_case(conn, case, "past", data["check_question"])
        conn.execute("INSERT INTO past_case_outcomes (case_id, incident, outcome, decided_on, note) "
                     "VALUES (%s, %s, %s, %s, %s)",
                     (case["id"], case["incident"], case["outcome"], case["decided_on"], case["note"]))
    if sample_lesson:
        lesson = data["lesson"]
        conn.execute("INSERT INTO lessons (id, check_question, next_question, drafted_at, is_sample) "
                     "VALUES (%s, %s, %s, %s, true)",
                     (lesson["id"], lesson["check_question"], lesson["next_question"], lesson["drafted_at"]))
        for case_id in lesson["supporting_case_ids"]:
            conn.execute("INSERT INTO lesson_supporting_cases (lesson_id, case_id) VALUES (%s, %s)",
                         (lesson["id"], case_id))
    service.recheck(conn, "sample data loaded")


def seed_if_empty(conn) -> None:
    db.lock(conn)
    if conn.execute("SELECT count(*) AS n FROM cases").fetchone()["n"] == 0:
        reset(conn)
