"""Connection and plain-SQL migrations. The only setting is DATABASE_URL."""
import os
from contextvars import ContextVar
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
WRITE_LOCK = 4417
# The public demo gives each visitor a separate schema (demo.py). None: the database's own, as everywhere else.
SCHEMA: ContextVar[str | None] = ContextVar("schema", default=None)


def database_url() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set. See .env.example.")
    return url


def connect() -> psycopg.Connection:
    """Used as `with connect() as conn:`; commits on success, rolls back on error."""
    conn = psycopg.connect(database_url(), row_factory=dict_row, connect_timeout=5)
    if schema := SCHEMA.get():
        conn.execute("SELECT set_config('search_path', %s, false)", (schema,))
        conn.commit()
    return conn


def lock(conn) -> None:
    """One writer at a time, so a recheck never mixes old and new evidence."""
    conn.execute("SELECT pg_advisory_xact_lock(%s)", (WRITE_LOCK,))


def migrate(conn) -> None:
    lock(conn)
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)")
    done = {r["name"] for r in conn.execute("SELECT name FROM schema_migrations")}
    for path in sorted(MIGRATIONS.glob("*.sql")):
        if path.name not in done:
            conn.execute(path.read_text(encoding="utf-8"))
            conn.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (path.name,))
