"""The 80 synthetic library cases of the final test, with the summaries saved then. Read only."""
import json
from functools import lru_cache

from nextcall import meko

PAST = meko.ROOT / "data" / "global" / "past"
SUMMARIES = meko.ROOT / "data" / "global" / "runs" / "summaries.json"


def cases() -> list[dict]:
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(PAST.glob("*.json"))]


@lru_cache
def summaries() -> dict[str, str]:
    saved = json.loads(SUMMARIES.read_text(encoding="utf-8"))
    return {case["case_id"]: saved[case["case_id"]]["text"] for case in cases()}
