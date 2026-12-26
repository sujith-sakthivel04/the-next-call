"""Call limits for the current step, counted from the ledger (data/ledger.jsonl, written for every call)."""
import json
import os

from nextcall import meko

# Counted from start_step(): the start of the API, or of a story or stream run.
BEFORE_STEP = {"gemini": 0, "meko_searches": 0}
STEP_LIMIT = {"gemini": 25, "meko_searches": 25}
SEARCH_TOOLS = {"memory_search", "knowledgebase_search", "context_search", "datapack_search"}


class LimitReached(Exception):
    pass


def used() -> dict:
    rows = []
    if meko.LEDGER.exists():
        for line in meko.LEDGER.read_text(encoding="utf-8", errors="replace").splitlines():
            try:
                rows.append(json.loads(line)["tool"])
            except (ValueError, KeyError, TypeError):
                continue                   # half a line, left by a crash
    return {"gemini": sum(tool == "gemini_request" for tool in rows),
            "meko_searches": sum(tool in SEARCH_TOOLS for tool in rows),
            "meko_calls": sum(not tool.startswith("gemini") for tool in rows)}


def start_step(gemini: int, meko_searches: int) -> None:
    """Sets the limits for one run, counted from now."""
    now = used()
    for key, limit in (("gemini", gemini), ("meko_searches", meko_searches)):
        BEFORE_STEP[key], STEP_LIMIT[key] = now[key], limit


def start_server() -> None:
    """The API's limits, counted from its start."""
    start_step(int(os.environ.get("GEMINI_CALL_LIMIT") or 100), int(os.environ.get("MEKO_SEARCH_LIMIT") or 100))


def _check(key: str, name: str) -> None:
    if used()[key] >= BEFORE_STEP[key] + STEP_LIMIT[key]:
        raise LimitReached(f"{name} limit of {STEP_LIMIT[key]} for this run reached")


def check_search(tool: str) -> None:
    if tool in SEARCH_TOOLS:
        _check("meko_searches", "Meko search")


def check_gemini() -> None:
    _check("gemini", "Gemini call")
