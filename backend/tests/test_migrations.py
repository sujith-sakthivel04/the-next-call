"""An app database from the previous step must upgrade cleanly."""
from app import db


def test_upgrading_a_database_that_already_has_datapacks(database):
    with db.connect() as conn:
        conn.execute("DROP SCHEMA public CASCADE")
        conn.execute("CREATE SCHEMA public")
        conn.execute("CREATE TABLE schema_migrations (name text PRIMARY KEY)")
        for name in ("001_init.sql", "002_agents.sql"):
            conn.execute((db.MIGRATIONS / name).read_text(encoding="utf-8"))
            conn.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (name,))
        conn.execute("INSERT INTO meko_datapacks (role, datapack_id, name) VALUES ('confirmed', 'old', 'old')")
    with db.connect() as conn:
        db.migrate(conn)
        assert conn.execute("SELECT count(*) AS n FROM meko_datapacks").fetchone()["n"] == 0
