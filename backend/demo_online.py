"""The public demo for a host that gives one container and no database: it starts a small Postgres beside itself.

    python backend/demo_online.py

With DATABASE_URL set, it is the same as demo_server.py. Nothing is kept: the database holds only the recorded run,
which is loaded again on each start, and visitors' own copies."""
import os
import subprocess
import sys
from pathlib import Path

DATA = Path(os.environ.get("PGDATA", "/srv/pg"))
SETTINGS = ("listen_addresses=''",                    # a socket inside this container, never the network
            "unix_socket_directories=/tmp", "shared_buffers=32MB", "max_connections=60", "max_wal_size=128MB",
            "fsync=off", "synchronous_commit=off", "full_page_writes=off", "autovacuum_naptime=5min", "jit=off")

if __name__ == "__main__":
    if not os.environ.get("DATABASE_URL"):
        (DATA / "postmaster.pid").unlink(missing_ok=True)      # left behind if the host stopped us suddenly
        options = " ".join(f"-c {s}" for s in SETTINGS)
        subprocess.run(["pg_ctl", "-D", str(DATA), "-w", "-t", "120", "-o", options, "start"], check=True)
        os.environ["DATABASE_URL"] = "postgresql://demo@/postgres?host=/tmp"
    server = str(Path(__file__).with_name("demo_server.py"))
    os.execv(sys.executable, [sys.executable, server])         # so the host's stop signal reaches the server
