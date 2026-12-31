"""Writes frontend/src/stream.json for the 2,000 events page. No Meko or Gemini calls.

    python scripts/21_stream_page.py                       the events only
    python scripts/21_stream_page.py data/stream/runs      with the finished live run in that folder

The answers (which calls were takeovers) are written only together with a finished run, never on their own.
"""
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "frontend" / "src" / "stream.json"


def read(path: str) -> list[dict]:
    return [json.loads(line) for line in (ROOT / path).read_text(encoding="utf-8").splitlines()]


def page(run: Path | None) -> dict:
    events, contacts = read("data/stream/events.jsonl"), read("data/stream/contacts.jsonl")
    first = datetime.fromisoformat(events[0]["occurred_at"]).replace(hour=0, minute=0, second=0)

    def minute(text: str) -> int:
        return int((datetime.fromisoformat(text) - first).total_seconds() // 60)

    data = {"from": first.isoformat(), "events": [minute(e["occurred_at"]) for e in events],
            "calls": [{"id": c["id"], "at": minute(c["contacted_at"]), "lang": c["language"]} for c in contacts],
            "result": None}
    if run is None:
        return data
    record = json.loads((run / "live.json").read_text(encoding="utf-8"))
    score = json.loads((run / "live-score.json").read_text(encoding="utf-8"))
    if record["done"] != 2 * len(contacts) or {r["case_id"] for r in score["rows"]} != {c["id"] for c in contacts}:
        raise SystemExit("This run is not finished, so its results are not shown. Nothing was written.")
    at = {e["id"]: e["occurred_at"] for e in events}
    money = {w["case_id"]: w["money_left_event"] for w in read("eval/stream/world.jsonl")}
    asked, end = {}, data["events"][-1] + 1
    for flag in record["flags"]:
        asked.setdefault(flag["case_id"], flag)
    # A lesson is about the scam of the cases behind it. The first one drew on two older cases outside the stream.
    scam = {r["case_id"]: r["scam"] for r in score["rows"] if r["takeover"]}
    learned = {}
    for lesson in record["lessons"]:
        for kind in {scam[c] for c in lesson["supports"] if c in scam}:
            learned[kind] = min(learned.get(kind, end), minute(lesson["at"]))
    called = {c["id"]: c["at"] for c in data["calls"]}
    known = [r for r in score["rows"] if r["takeover"] and called[r["case_id"]] > learned.get(r["scam"], end)]
    data["result"] = {
        "known": len(known), "known_caught": sum(r["flagged_before_money_left"] for r in known),
        "cases": {r["case_id"]: {
            "takeover": r["takeover"], "caught": r["flagged_before_money_left"], "early": r["minutes_early"],
            "asked": minute(asked[r["case_id"]]["at"]) if r["flagged"] else None,
            "money": minute(at[money[r["case_id"]]]) if money[r["case_id"]] else None} for r in score["rows"]},
        "lessons": [{"id": x["id"], "at": minute(x["at"])} for x in record["lessons"]],
        "median_early": score["median_minutes_early"],
        "order_only": {k: score["event_order_only"][k] for k in ("caught", "innocent_asked")}}
    return data


if __name__ == "__main__":
    out = page(Path(sys.argv[1]) if len(sys.argv) > 1 else None)
    TARGET.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{TARGET.relative_to(ROOT)}: {len(out['events'])} events, {len(out['calls'])} calls, "
          f"{'with the live run' if out['result'] else 'no results yet'}")
