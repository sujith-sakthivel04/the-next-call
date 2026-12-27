"""Loads the sample data (sample_data.json). Reset wipes every table first, history included,
but keeps the saved datapack ids."""
import json
from pathlib import Path

from . import db, library, service


class HoldsRun(Exception):
    """The database holds a run with live agents, which a reset would erase for good."""

SAMPLE = Path(__file__).with_name("sample_data.json")
TABLES = ("meko_learnings, lesson_reports, event_log, follow_ups, lesson_status, decisions, approvals, comparisons, memory_switches, lesson_supporting_cases, lessons, "
          "past_case_outcomes, chat_messages, account_events, cases, meko_memories, agent_runs, "
          "gemini_results")


def _add_case(conn, case: dict, kind: str, check_question: str, is_library: bool = False) -> None:
    conn.execute(
        "INSERT INTO cases (id, kind, name, language, check_question, passed_check, is_sample, is_library) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
        (case["id"], kind, case.get("name"), case["language"], check_question, case.get("passed_check"),
         not is_library, is_library))
    for position, e in enumerate(case["events"]):
        conn.execute("INSERT INTO account_events (id, case_id, type, occurred_at, minutes_before_chat, detail, "
                     "position) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                     (e["id"], case["id"], e["type"], e.get("occurred_at"), e.get("minutes_before_chat"),
                      e["detail"], position))
    for position, m in enumerate(case["chat"]):
        conn.execute("INSERT INTO chat_messages (case_id, position, sender, text, english) "
                     "VALUES (%s, %s, %s, %s, %s)",
                     (case["id"], position, m["sender"], m["text"], m["english"]))


def _add_outcome(conn, case_id, incident, outcome, decided_on, note) -> None:
    conn.execute("INSERT INTO past_case_outcomes (case_id, incident, outcome, decided_on, note) "
                 "VALUES (%s, %s, %s, %s, %s)", (case_id, incident, outcome, decided_on, note))


def _add_library(conn, check_question: str) -> None:
    """Synthetic library cases of the final test. Whether they passed the check is not known yet."""
    for d in library.cases():
        case = {"id": d["case_id"], "language": d["language_hint"],
                "events": [{**e, "id": e["event_id"]} for e in d["events"]],
                "chat": [{"sender": "customer" if m["speaker"] == "customer" else "bank", "text": m["text"],
                          "english": None} for m in d["chat"]]}
        _add_case(conn, case, "past", check_question, is_library=True)
        _add_outcome(conn, d["case_id"], f"LIB-{d['case_id']}",
                     "confirmed" if d["outcome"] == "confirmed_takeover" else "cleared", None, d["resolution_note"])


def refuse_to_erase(conn) -> None:
    """Called wherever a person can ask for a reset. A live run costs quota and cannot be made again as it was."""
    if (conn.execute("SELECT to_regclass('agent_runs') AS t").fetchone()["t"]
            and conn.execute("SELECT 1 FROM agent_runs LIMIT 1").fetchone()):
        name = conn.execute("SELECT current_database() AS d").fetchone()["d"]
        raise HoldsRun(f"The database {name} holds a saved run of the agents, and this would erase it.")


def reset(conn, open_cases: bool = True) -> None:
    """open_cases=False leaves out Elena and Daniel, for the event stream."""
    db.lock(conn)
    data = json.loads(SAMPLE.read_text(encoding="utf-8"))
    conn.execute(f"TRUNCATE {TABLES} RESTART IDENTITY")
    for case in data["open_cases"] if open_cases else []:
        _add_case(conn, case, "open", data["check_question"])
    for case in data["past_cases"]:
        _add_case(conn, case, "past", data["check_question"])
        _add_outcome(conn, case["id"], case["incident"], case["outcome"], case["decided_on"], case["note"])
    _add_library(conn, data["check_question"])
    service.decide_saved(conn, "sample data loaded")


def seed_if_empty(conn) -> None:
    db.lock(conn)
    if conn.execute("SELECT count(*) AS n FROM cases").fetchone()["n"] == 0:
        reset(conn)
