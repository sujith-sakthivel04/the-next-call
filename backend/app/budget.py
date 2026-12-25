"""Call limits for the current step, counted from the ledger (data/ledger.jsonl, written for every call)."""
import json

from nextcall import meko

# Step 2b allows 25 of each on top of what step 2 had already used.
BEFORE_STEP = {"gemini": 15, "meko_searches": 8}
STEP_LIMIT = {"gemini": 25, "meko_searches": 25}
SEARCH_TOOLS = {"memory_search", "knowledgebase_search", "context_search", "datapack_search"}


class LimitReached(Exception):
    pass


def used() -> dict:
    rows = []
    if meko.LEDGER.exists():
        rows = [json.loads(line) for line in meko.LEDGER.read_text(encoding="utf-8").splitlines() if line.strip()]
    return {"gemini": sum(r["tool"] == "gemini_request" for r in rows),
            "meko_searches": sum(r["tool"] in SEARCH_TOOLS for r in rows),
            "meko_calls": sum(not r["tool"].startswith("gemini") for r in rows)}


def start_step(gemini: int, meko_searches: int) -> None:
    """Sets the limits for one run, counted from now."""
    now = used()
    for key, limit in (("gemini", gemini), ("meko_searches", meko_searches)):
        BEFORE_STEP[key], STEP_LIMIT[key] = now[key], limit


def _check(key: str, name: str) -> None:
    if used()[key] >= BEFORE_STEP[key] + STEP_LIMIT[key]:
        raise LimitReached(f"{name} limit of {STEP_LIMIT[key]} for this step reached")


def check_search(tool: str) -> None:
    if tool in SEARCH_TOOLS:
        _check("meko_searches", "Meko search")


def check_gemini() -> None:
    _check("gemini", "Gemini call")
