"""Connection and plain-SQL migrations. The only setting is DATABASE_URL."""
import os
from contextvars import ContextVar
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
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


class OlderRun(Exception):
    pass


def refuse_older(conn) -> None:
    """A run saved by an earlier version is evidence, so its tables are never changed in place."""
    if not conn.execute("SELECT to_regclass('meko_datapacks') AS t").fetchone()["t"]:
        return
    done = {r["name"] for r in conn.execute("SELECT name FROM schema_migrations")}
    if conn.execute("SELECT 1 FROM meko_datapacks").fetchone() and any(
            p.name not in done for p in MIGRATIONS.glob("*.sql")):
        raise OlderRun("this database holds a run made by an earlier version. Use a copy of it, or another database.")


def create(url: str) -> None:
    """Makes the database that the address names. Refuses if it is already there, whatever it holds."""
    name = conninfo_to_dict(url).get("dbname", "")
    with psycopg.connect(make_conninfo(url, dbname="postgres"), autocommit=True, connect_timeout=5) as conn:
        try:
            conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        except psycopg.errors.DuplicateDatabase:
            raise OlderRun(f"the database {name} is already there. Give DATABASE_URL a new name, or leave out "
                           "--new-database if an earlier try stopped before it loaded anything.") from None


def migrate(conn) -> None:
    lock(conn)
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)")
    done = {r["name"] for r in conn.execute("SELECT name FROM schema_migrations")}
    for path in sorted(MIGRATIONS.glob("*.sql")):
        if path.name not in done:
            conn.execute(path.read_text(encoding="utf-8"))
            conn.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (path.name,))
