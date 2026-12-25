"""Call limits for this step, counted from the ledger (data/ledger.jsonl, written for every call)."""
import json

from nextcall import meko

GEMINI_LIMIT = 30
SEARCH_LIMIT = 40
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


def check_search(tool: str) -> None:
    if tool in SEARCH_TOOLS and used()["meko_searches"] >= SEARCH_LIMIT:
        raise LimitReached(f"Meko search limit of {SEARCH_LIMIT} reached")


def check_gemini() -> None:
    if used()["gemini"] >= GEMINI_LIMIT:
        raise LimitReached(f"Gemini call limit of {GEMINI_LIMIT} reached")
