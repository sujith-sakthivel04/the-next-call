"""The public demo for a host that gives one container and no database: it runs a small Postgres beside the server.

    python backend/demo_online.py

With DATABASE_URL set, it is the same as demo_server.py. Nothing is kept: the database holds only the recorded run,
which is loaded again on each start, and visitors' own copies. If Postgres stops, it is started again. If that does
not help, or the server stops, this ends with an error so that the host starts a new container."""
import contextlib
import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

DATA = Path(os.environ.get("PGDATA", "/srv/pg"))
SERVER = [sys.executable, str(Path(__file__).with_name("demo_server.py"))]
SETTINGS = ("listen_addresses=",                      # a socket inside this container, never the network
            "unix_socket_directories=/tmp", "shared_buffers=32MB", "max_connections=60", "max_wal_size=128MB",
            "fsync=off", "synchronous_commit=off", "full_page_writes=off", "autovacuum_naptime=5min", "jit=off",
            "restart_after_crash=on")
RUNNING = []                                          # held here, because Python would otherwise collect their exits itself
TRIES, WITHIN = 5, 60                                 # more stops than this in a minute: give up


def run(command: list[str]) -> int:
    RUNNING.append(subprocess.Popen(command))
    return RUNNING[-1].pid


def start() -> int:
    """Starts Postgres and returns its process id. Raises if it does not answer within 30 seconds."""
    pid = run(["postgres", "-D", str(DATA), *(x for s in SETTINGS for x in ("-c", s))])
    for _ in range(150):
        if subprocess.run(["pg_isready", "-q", "-h", "/tmp", "-U", "demo", "-d", "postgres"]).returncode == 0:
            return pid
        if os.waitpid(pid, os.WNOHANG)[0]:
            raise RuntimeError("Postgres stopped while starting.")
        time.sleep(0.2)
    os.kill(pid, signal.SIGQUIT)
    os.waitpid(pid, 0)
    raise RuntimeError("Postgres did not answer.")


def again() -> int:
    """After a sudden stop, its helpers can need a moment to go before a new one may start."""
    for left in range(TRIES, 0, -1):
        try:
            return start()
        except RuntimeError as e:
            print(f"{e} Trying {left - 1} more times.", flush=True)
            time.sleep(1)
    raise SystemExit("Postgres cannot be started again.")


def first() -> int:
    (DATA / "postmaster.pid").unlink(missing_ok=True)       # left behind if the host stopped us suddenly
    try:
        return start()
    except RuntimeError as e:                               # nothing in it is worth saving
        print(f"{e} Making a new database.", flush=True)
        for item in DATA.iterdir():
            shutil.rmtree(item) if item.is_dir() else item.unlink()
        subprocess.run(["initdb", "-D", str(DATA), "-U", "demo", "-A", "trust", "-E", "UTF8", "--locale=C.UTF-8",
                        "--no-sync"], check=True, stdout=subprocess.DEVNULL)
        return start()


def main() -> int:
    postgres = first()
    os.environ["DATABASE_URL"] = "postgresql://demo@/postgres?host=/tmp"
    server = run(SERVER)
    stopping, stops = [], []

    def stop(signum, frame):
        stopping.append(signum)
        os.kill(server, signal.SIGTERM)
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    while True:
        pid, status = os.wait()                             # also collects what other processes leave behind
        if pid == server:
            with contextlib.suppress(ProcessLookupError):
                os.kill(postgres, signal.SIGINT)
            return 0 if stopping else os.waitstatus_to_exitcode(status) or 1
        if pid == postgres and not stopping:
            stops = [t for t in stops if t > time.monotonic() - WITHIN] + [time.monotonic()]
            print("Postgres stopped. Starting it again.", flush=True)
            if len(stops) > TRIES:
                os.kill(server, signal.SIGTERM)
                return 1
            postgres = again()


if __name__ == "__main__":
    if os.environ.get("DATABASE_URL"):
        os.execv(sys.executable, SERVER)
    sys.exit(main())
