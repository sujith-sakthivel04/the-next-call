"""The public demo. It shows one recorded live run, and each visitor who changes something gets a separate copy.

Nothing here can reach Meko or Gemini. A visitor's change is worked out by the same policy code from the evidence
saved during the run, never from a script. Copies are Postgres schemas, made when a visitor first changes something
and dropped when the demo needs the room."""
import json
import re
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path

from psycopg import sql
from psycopg.types.json import Jsonb

from . import auth, db, frozen, service, store

START = "demo_start"                       # what everyone sees first; never changed
MAX_COPIES = 200
IDLE = timedelta(minutes=30)               # a copy unused for this long may be dropped to make room
NEW_PER_MINUTE = 60
PER_CLIENT_PER_MINUTE = 10                # one address cannot use up what everyone shares
PER_CLIENT = 20                           # past this, its own least used copy makes room, never someone else's
MAX_DECISIONS = 400                        # per copy: about 200 changes, then "start again"
APPROVED = "approved by a demo visitor"
# In an order that keeps every reference valid. Datapack ids and the event log are left out: the demo needs neither.
TABLES = ("cases", "account_events", "chat_messages", "past_case_outcomes", "comparisons", "lessons",
          "lesson_supporting_cases", "approvals", "agent_runs", "decisions", "meko_memories", "gemini_results",
          "follow_ups", "lesson_status", "lesson_reports", "meko_learnings")
PRIVATE = re.compile(r"[\w.+-]+@[\w-]+\.\w+|\bBearer\b|\bAIza[\w-]{20,}|postgres(ql)?://", re.I)


class Busy(Exception):
    pass


def export(conn) -> dict:
    """The recorded run as plain data. Only reads, and refuses if anything looks like an address or a key."""
    conn.execute("SET TRANSACTION READ ONLY")
    data = {}
    for table in TABLES:
        if conn.execute("SELECT to_regclass(%s) AS t", (table,)).fetchone()["t"]:
            data[table] = conn.execute(sql.SQL("SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]') AS rows FROM {} t")
                                       .format(sql.Identifier(table))).fetchone()["rows"]
    # The run as it stood after the approval: the switch tests that followed are left out.
    data["decisions"] = [d for d in data["decisions"] if not d["trigger"].startswith("memory ")]
    if found := PRIVATE.search(json.dumps(data, ensure_ascii=False)):
        raise ValueError(f"The run holds something that looks private, so nothing was exported: {found[0][:12]}...")
    return data


def _fresh(conn, schema: str) -> None:
    conn.execute(sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(sql.Identifier(schema)))
    conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
    conn.execute("SELECT set_config('search_path', %s, true)", (schema,))
    db.migrate(conn)


def _sequences(conn) -> None:
    for table in TABLES:
        if conn.execute("SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND "
                        "table_name = %s AND column_name = 'id' AND is_identity = 'YES'", (table,)).fetchone():
            conn.execute(sql.SQL("SELECT setval(pg_get_serial_sequence({}, 'id'), (SELECT coalesce(max(id), 0) + 1 "
                                 "FROM {}), false)").format(sql.Literal(table), sql.Identifier(table)))


def load(conn, data: dict) -> None:
    """Puts a recorded run in as the start that everyone sees, and drops copies of an earlier one."""
    conn.execute("CREATE SCHEMA IF NOT EXISTS demo_admin")
    conn.execute("CREATE TABLE IF NOT EXISTS demo_admin.copies (schema text PRIMARY KEY, "
                 "made_at timestamptz NOT NULL DEFAULT clock_timestamp(), "
                 "used_at timestamptz NOT NULL DEFAULT clock_timestamp())")
    conn.execute("ALTER TABLE demo_admin.copies ADD COLUMN IF NOT EXISTS client text")
    for row in conn.execute("DELETE FROM demo_admin.copies RETURNING schema").fetchall():
        conn.execute(sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(sql.Identifier(row["schema"])))
    _fresh(conn, START)
    for table in TABLES:
        conn.execute(sql.SQL("INSERT INTO {t} OVERRIDING SYSTEM VALUE SELECT * FROM jsonb_populate_recordset("
                             "null::{t}, %s)").format(t=sql.Identifier(table)), (Jsonb(data.get(table, [])),))
    _sequences(conn)
    if not (store.cases(conn, "open") and store.lesson_ids(conn)):
        raise ValueError("This run has no open cases, or no lesson, so there is nothing to show.")


def load_file(path: Path) -> None:
    with db.connect() as conn:
        load(conn, json.loads(path.read_text(encoding="utf-8")))


def new_visitor() -> str:
    return "demo_" + secrets.token_hex(16)


def known(schema: str | None) -> bool:
    """Whether this visitor has a copy. The name comes from a cookie, so only our own shape is looked up."""
    if not re.fullmatch(r"demo_[0-9a-f]{32}", schema or ""):
        return False
    with db.connect() as conn:
        return bool(conn.execute("UPDATE demo_admin.copies SET used_at = clock_timestamp() WHERE schema = %s "
                                 "RETURNING schema", (schema,)).fetchone())


def _room(conn, client: str | None) -> None:
    now = datetime.now(timezone.utc)
    rows = conn.execute("SELECT schema, made_at, used_at, client FROM demo_admin.copies ORDER BY used_at").fetchall()
    new = [r for r in rows if r["made_at"] > now - timedelta(minutes=1)]
    mine = [r for r in rows if client and r["client"] == client]
    if sum(r in mine for r in new) >= PER_CLIENT_PER_MINUTE:
        raise Busy("Many copies were just started from your connection. Try again in a minute.")
    if len(mine) >= PER_CLIENT:
        rows.remove(mine[0])
        drop(conn, mine[0]["schema"])
    if len(new) >= NEW_PER_MINUTE:
        raise Busy("Many visitors have just started. Try again in a minute.")
    if len(rows) >= MAX_COPIES:
        if rows[0]["used_at"] > now - IDLE:
            raise Busy("The demo is full right now. Try again in a few minutes.")
        drop(conn, rows[0]["schema"])


def drop(conn, schema: str) -> None:
    conn.execute(sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(sql.Identifier(schema)))
    conn.execute("DELETE FROM demo_admin.copies WHERE schema = %s", (schema,))


def make_copy(schema: str, approved: bool = True, client: str | None = None) -> None:
    """approved=False: the run as it stood just before a person approved its lesson."""
    with db.connect() as conn:
        db.lock(conn)
        if not conn.execute("SELECT 1 FROM demo_admin.copies WHERE schema = %s", (schema,)).fetchone():
            _room(conn, client)
            conn.execute("INSERT INTO demo_admin.copies (schema, client) VALUES (%s, %s)", (schema, client))
        _fresh(conn, schema)
        for table in TABLES:
            keep = sql.SQL("true") if approved else {
                "approvals": sql.SQL("false"), "meko_learnings": sql.SQL("false"), "lesson_reports": sql.SQL("false"), "lesson_status": sql.SQL("false"),
                "meko_memories": sql.SQL("kind <> 'lesson'"),
                "decisions": sql.SQL("created_at < (SELECT min(approved_at) FROM {}.approvals)").format(
                    sql.Identifier(START)),
            }.get(table, sql.SQL("true"))
            conn.execute(sql.SQL("INSERT INTO {t} OVERRIDING SYSTEM VALUE SELECT * FROM {s}.{t} WHERE {k}").format(
                t=sql.Identifier(table), s=sql.Identifier(START), k=keep))
        _sequences(conn)


def approve(lesson_id: str) -> list[dict]:
    """The visitor's approval. The lesson was published and reviewed once, in the recorded run; the evidence that
    review gathered is used again, and the policy decides from it now."""
    with db.connect() as conn:
        db.lock(conn)
        view = service.lesson_view(conn, lesson_id)
        if view["status"] != "draft":
            raise service.Refused("This lesson is already approved.")
        if view["incident_count"] < view["incidents_needed"]:
            raise service.Refused("A lesson needs two confirmed cases from separate incidents.")
        start = {"s": sql.Identifier(START)}
        recorded = conn.execute(sql.SQL("SELECT id, approved_at FROM {s}.approvals WHERE lesson_id = %s").format(**start),
                                (lesson_id,)).fetchone()
        if not recorded:
            raise service.Refused("This lesson was not approved in the recorded run, so it cannot be here.")
        # With the recorded id, because the saved evidence names the approval by it.
        conn.execute("INSERT INTO approvals (id, lesson_id, approved_by) OVERRIDING SYSTEM VALUE VALUES (%s, %s, %s)",
                     (recorded["id"], lesson_id, auth.DEMO_VISITOR))
        conn.execute(sql.SQL("INSERT INTO meko_memories SELECT * FROM {s}.meko_memories WHERE kind = 'lesson' AND "
                             "subject_id = %s").format(**start), (lesson_id,))
        conn.execute(sql.SQL("INSERT INTO lesson_reports OVERRIDING SYSTEM VALUE SELECT * FROM {s}.lesson_reports "
                             "WHERE lesson_id = %s").format(**start), (lesson_id,))
        off, retired = store.disabled_ids(conn), store.retired_ids(conn)
        made = []
        for case in store.cases(conn, "open"):
            saved = conn.execute(sql.SQL(
                "SELECT inputs, memory_ids, conversation_id FROM {s}.decisions WHERE case_id = %s AND inputs IS NOT "
                "NULL AND created_at > %s ORDER BY id LIMIT 1").format(**start),
                (case["id"], recorded["approved_at"])).fetchone()
            if saved:
                decision, playbook = frozen.decide(saved["inputs"], off, retired)
                made.append(store.add_decision(conn, case["id"], decision, APPROVED, inputs=saved["inputs"],
                                               memory_ids=saved["memory_ids"], playbook=playbook,
                                               conversation_id=saved["conversation_id"]))
        return made


def full(schema: str) -> bool:
    with db.connect() as conn:
        n = conn.execute(sql.SQL("SELECT count(*) AS n FROM {}.decisions").format(sql.Identifier(schema)))
        return n.fetchone()["n"] >= MAX_DECISIONS
