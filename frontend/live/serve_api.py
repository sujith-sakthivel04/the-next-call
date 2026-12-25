"""Starts the backend read-only-ish for the "Recorded live run" view.

It changes no backend code. It refuses any database but the copy, blanks the Meko and Gemini keys
before the app can load them from .env (load_dotenv never overrides a variable that is already set),
and blocks approve, recheck and reset. Only the memory switches write, and only to the copy.

Run it with the app worktree's Python:  python serve_api.py [path to the app worktree]
"""
import os
import sys
from pathlib import Path

PORT = 8011
COPY = "nextcall_ui"

app_root = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parents[3] / "TheNextCall-app")
url = os.environ.get("NEXTCALL_UI_DATABASE_URL",
                     f"postgresql://nextcall:nextcall_local_dev@127.0.0.1:5434/{COPY}")
if not url.split("?")[0].endswith("/" + COPY):
    sys.exit(f"Refusing to start: the database must be the copy, {COPY}.")

os.environ["DATABASE_URL"] = url
os.environ["MEKO_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ.pop("GOOGLE_API_KEY", None)
os.environ["MEKO_MCP_URL"] = "http://127.0.0.1:9"      # a dead address, in case anything tries
sys.dont_write_bytecode = True                          # leave the app worktree untouched
sys.path[:0] = [str(app_root / "backend"), str(app_root / "src")]

import uvicorn                                          # noqa: E402
from fastapi.responses import JSONResponse              # noqa: E402
from nextcall import gemini, meko                       # noqa: E402
from app import main                                    # noqa: E402

if meko.KEY or os.environ["GEMINI_API_KEY"] or gemini._client is not None:
    sys.exit("Refusing to start: a Meko or Gemini key is still set.")


def switched_off(*args, **kwargs):
    raise RuntimeError("Meko and Gemini are switched off in this server")


main.services.open_meko = switched_off
main.services.model = None
gemini.client = switched_off


@main.app.middleware("http")
async def only_reads_and_switches(request, call_next):
    switch = request.method == "PUT" and request.url.path.startswith("/memories/")
    if request.method != "GET" and not switch:
        return JSONResponse(status_code=405, content={"detail": "Blocked: approve, recheck and reset are off."})
    return await call_next(request)


print(f"Database copy: {COPY}. Meko key: empty. Gemini key: empty. Approve, recheck, reset: blocked.")
uvicorn.run(main.app, host="127.0.0.1", port=PORT)
