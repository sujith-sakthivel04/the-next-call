"""The screen on a live run, on this computer only. Approving here is real: the lesson goes to Meko, and the open
cases are reviewed again with Meko and Gemini.

    python backend/live_server.py --name "Your Name"

DATABASE_URL names the run's database (story.py --stop-at-draft made it). Both keys come from .env. Whatever you
change is recorded under your name. The browser never gets a token or a key."""
import argparse
import os
import re
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "src")]

from starlette.applications import Starlette         # noqa: E402
from starlette.responses import JSONResponse         # noqa: E402
from starlette.routing import Mount                  # noqa: E402
from starlette.staticfiles import StaticFiles        # noqa: E402

from app import budget, db, main, store        # noqa: E402
from demo_server import READS, SafeHeaders           # noqa: E402

CHANGES = {"PUT": re.compile(r"/memories/[\w-]+"), "POST": re.compile(r"/lessons/[\w-]+/approve")}
HERE = re.compile(rb"(127\.0\.0\.1|localhost)(:\d+)?")


class OneReviewer:
    """Lets through reading, the memory switches and the approval, and signs the changes with the reviewer's name."""

    def __init__(self, api, name: str, token: str):
        self.api, self.name, self.token = api, name, token

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return
        path, method = scope["path"].removeprefix(scope.get("root_path", "")), scope["method"]
        headers = dict(scope["headers"])
        if not HERE.fullmatch(headers.get(b"host", b"")):       # a web page that points its own name at this computer
            return await JSONResponse({"detail": "Open this on this computer."}, 403)(scope, receive, send)
        if method == "GET" and path == "/demo":
            return await JSONResponse({"changed": False, "reviewer": self.name})(scope, receive, send)
        if method == "GET" and READS.fullmatch(path):
            return await self.api(scope, receive, send)
        if not (method in CHANGES and CHANGES[method].fullmatch(path)):
            return await JSONResponse({"detail": "This screen cannot do that."}, 403)(scope, receive, send)
        # A browser sends no such request from another site without asking first, and nothing here allows it.
        if headers.get(b"content-type", b"").split(b";")[0] != b"application/json":
            return await JSONResponse({"detail": "Send JSON."}, 415)(scope, receive, send)
        signed = [(k, v) for k, v in scope["headers"] if k != b"authorization"]
        await self.api({**scope, "headers": [*signed, (b"authorization", f"Bearer {self.token}".encode())]},
                       receive, send)


def build(name: str, screen: Path | None):
    if not name.strip() or re.search(r"[=;]", name):
        raise ValueError("Give your name, without = or ;")
    with db.connect() as conn:
        db.refuse_older(conn)
        db.migrate(conn)
        if not store.datapacks(conn):
            raise ValueError("This database holds no live run. Make one with story.py --stop-at-draft.")
    token = secrets.token_urlsafe(32)
    os.environ["REVIEWERS"] = f"{name.strip()}={token}"
    budget.start_server()
    routes = [Mount("/api", OneReviewer(main.app, name.strip(), token))]
    if screen:
        routes.append(Mount("/", StaticFiles(directory=screen, html=True)))
    return SafeHeaders(Starlette(routes=routes))


if __name__ == "__main__":
    import uvicorn

    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--name", required=True, help="your name: approvals are recorded under it")
    args.add_argument("--port", type=int, default=8090)
    options = args.parse_args()
    dist = ROOT / "frontend" / "dist"
    if not dist.exists():
        sys.exit("The screen is not built. Run: npm ci and npm run build, in frontend.")
    try:
        app = build(options.name, dist)
    except (ValueError, db.OlderRun) as e:
        sys.exit(f"STOPPED: {e}")
    print(f"Open http://localhost:{options.port}/app/ and approve as {options.name}. This is live. Ctrl+C stops it.")
    uvicorn.run(app, host="127.0.0.1", port=options.port, proxy_headers=False, server_header=False)
