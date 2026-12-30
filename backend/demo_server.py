"""The public demo as one web server: the built screen at /, and the part of the API it needs at /api.

    python backend/demo_server.py

Settings: DATABASE_URL (a database of its own), PORT (8080), HOST (127.0.0.1), DEMO_RUN (data/demo/run.json).
It refuses to start if a Meko or Gemini key is set, so a mistake cannot spend anything."""
import json
import os
import re
import sys
from http.cookies import CookieError, SimpleCookie
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEYS = ("MEKO_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY")
if __name__ == "__main__":                          # before anything below can read .env, which never overrides these
    if any(os.environ.get(k) for k in KEYS):
        sys.exit("Refusing to start: a Meko or Gemini key is set. The public demo must have none.")
    os.environ.update({k: "" for k in KEYS}, MEKO_MCP_URL="http://127.0.0.1:9", REVIEWERS="")
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "src")]

from psycopg import OperationalError                 # noqa: E402
from anyio import to_thread                          # noqa: E402
from starlette.applications import Starlette         # noqa: E402
from starlette.responses import JSONResponse         # noqa: E402
from starlette.routing import Mount                  # noqa: E402
from starlette.staticfiles import StaticFiles        # noqa: E402

from app import db, demo, main, models, service      # noqa: E402

READS = re.compile(r"/(health|cases|cases/[\w-]+|decisions/\d+|past-cases|lessons|lessons/[\w-]+|"
                   r"lessons/[\w-]+/report|checks|learnings|runs)")
SWITCH = re.compile(r"/memories/[\w-]+")
APPROVE = re.compile(r"/lessons/([\w-]+)/approve")
COOKIE = "visitor"
MAX_BODY = 1000
HEADERS = [(b"x-content-type-options", b"nosniff"), (b"referrer-policy", b"no-referrer"),
           (b"x-frame-options", b"DENY"),
           (b"content-security-policy", b"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                                        b"font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'")]


def refuse(status: int, why: str) -> JSONResponse:
    return JSONResponse({"detail": why}, status)


class Demo:
    """Lets through reading, the memory switches and the approval. Each visitor's changes go to their own copy."""

    def __init__(self, api):
        self.api = api
        self.start = {}                    # answers about the start, which never changes: path -> messages

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return
        try:
            await self._answer_to(scope, receive, send)
        except OperationalError:            # raised before anything was sent: main.py answers its own
            await refuse(503, "The database cannot be reached. Try again soon.")(scope, receive, send)

    async def _answer_to(self, scope, receive, send):
        path, method = scope["path"].removeprefix(scope.get("root_path", "")), scope["method"]
        headers = dict(scope["headers"])
        visitor = self._visitor(headers)
        mine = await to_thread.run_sync(demo.known, visitor)
        if method == "GET" and path == "/demo":
            return await JSONResponse({"changed": mine})(scope, receive, send)
        if method == "GET" and READS.fullmatch(path):
            if mine:
                return await self._pass(visitor, scope, receive, send)
            return await self._from_start(path, scope, receive, send)
        approve = APPROVE.fullmatch(path)
        if not (method == "PUT" and SWITCH.fullmatch(path)
                or method == "POST" and (approve or path in ("/demo/withdraw", "/demo/restart"))):
            return await refuse(403, "The public demo cannot do this.")(scope, receive, send)
        # A browser sends no such request from another site without asking first, and nothing here allows it.
        if headers.get(b"content-type", b"").split(b";")[0] != b"application/json":
            return await refuse(415, "Send JSON.")(scope, receive, send)
        length = headers.get(b"content-length", b"")
        if not length.isdigit() or int(length) > MAX_BODY:
            return await refuse(413, "The request is too large, or has no length.")(scope, receive, send)
        try:
            if path == "/demo/restart":
                if mine:
                    await to_thread.run_sync(self._drop, visitor)
                return await JSONResponse({"changed": False})(scope, receive, send)
            if not mine:
                visitor = demo.new_visitor()
            elif await to_thread.run_sync(demo.full, visitor):
                raise demo.Busy("This copy has reached its limit of changes. Start again to go on.")
            if path == "/demo/withdraw":
                await to_thread.run_sync(demo.make_copy, visitor, False)
                return await self._answer({"changed": True}, visitor, scope, receive, send)
            if not mine:
                await to_thread.run_sync(demo.make_copy, visitor)
        except demo.Busy as e:
            return await refuse(503, str(e))(scope, receive, send)
        if approve:
            return await self._approve(approve[1], visitor, scope, receive, send)
        await self._pass(visitor, scope, receive, self._with_cookie(send, visitor, scope))

    async def _approve(self, lesson_id, visitor, scope, receive, send):
        def work():
            token = db.SCHEMA.set(visitor)
            try:
                decisions = demo.approve(lesson_id)
                with db.connect() as conn:
                    result = {"lesson": service.lesson_view(conn, lesson_id), "decisions": decisions}
                return 200, json.loads(models.LessonResult(**result).model_dump_json())
            except service.NotFound as e:
                return 404, {"detail": str(e)}
            except service.Refused as e:
                return 409, {"detail": str(e)}
            finally:
                db.SCHEMA.reset(token)
        status, body = await to_thread.run_sync(work)
        await JSONResponse(body, status)(scope, receive, self._with_cookie(send, visitor, scope))

    async def _answer(self, body, visitor, scope, receive, send):
        await JSONResponse(body)(scope, receive, self._with_cookie(send, visitor, scope))

    async def _from_start(self, path, scope, receive, send):
        """Most visitors only look, and they all see the same. So each page is read from the database once."""
        if path == "/health":
            return await self._pass(demo.START, scope, receive, send)
        if path not in self.start:
            messages = []

            async def keep(message):
                messages.append(message)
            await self._pass(demo.START, {**scope, "query_string": b""}, receive, keep)
            if messages[0]["status"] != 200:        # an unknown id: answered, but never kept
                for message in messages:
                    await send(message)
                return
            self.start[path] = messages
        for message in self.start[path]:
            await send(dict(message))

    async def _pass(self, schema, scope, receive, send):
        token = db.SCHEMA.set(schema)
        try:
            await self.api(scope, receive, send)
        finally:
            db.SCHEMA.reset(token)

    @staticmethod
    def _drop(visitor):
        with db.connect() as conn:
            db.lock(conn)
            demo.drop(conn, visitor)

    @staticmethod
    def _visitor(headers) -> str | None:
        try:
            found = SimpleCookie(headers.get(b"cookie", b"").decode("latin-1")).get(COOKIE)
        except CookieError:
            return None
        return found and found.value

    @staticmethod
    def _with_cookie(send, visitor, scope):
        secure = scope.get("scheme") == "https" or dict(scope["headers"]).get(b"x-forwarded-proto") == b"https"
        value = f"{COOKIE}={visitor}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=86400" + ("; Secure" if secure else "")

        async def wrapped(message):
            if message["type"] == "http.response.start":
                message = {**message, "headers": [*message["headers"], (b"set-cookie", value.encode())]}
            await send(message)
        return wrapped


class SafeHeaders:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        async def wrapped(message):
            if message["type"] == "http.response.start":
                extra = HEADERS + ([(b"cache-control", b"no-store")] if scope["path"].startswith("/api") else [])
                message = {**message, "headers": [*message["headers"], *extra]}
            await send(message)
        await self.app(scope, receive, wrapped if scope["type"] == "http" else send)


def build(run: Path, screen: Path | None):
    """run: the recorded run (demo_run.py). screen: the built frontend."""
    demo.load_file(run)
    routes = [Mount("/api", Demo(main.app))]
    if screen:
        routes.append(Mount("/", StaticFiles(directory=screen, html=True)))
    return SafeHeaders(Starlette(routes=routes))


def off(*args, **kwargs):
    raise RuntimeError("Meko and Gemini are switched off in the public demo")


if __name__ == "__main__":
    import uvicorn

    main.services.open_meko, main.services.model = off, None
    recorded, screen = Path(os.environ.get("DEMO_RUN") or ROOT / "data" / "demo" / "run.json"), ROOT / "frontend" / "dist"
    if not recorded.exists():
        sys.exit(f"There is no recorded run at {recorded}. Make one with backend/demo_run.py.")
    if not screen.exists():
        sys.exit("The screen is not built. Run: npm ci and npm run build, in frontend.")
    app = build(recorded, screen)
    print("Public demo: a recorded run. Meko key: none. Gemini key: none.")
    uvicorn.run(app, host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "8080")),
                proxy_headers=False, server_header=False)
