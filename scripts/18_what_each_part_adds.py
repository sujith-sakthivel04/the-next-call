"""What each part adds, worked out from the saved answers of the final test. No Gemini or Meko calls.

    python scripts/18_what_each_part_adds.py

These numbers were made after the results were known. They explain the final test; they are not a new test."""
import json
import sys
from math import sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from nextcall.order import kept_sequence, order_matches   # noqa: E402


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


LABELS = read(ROOT / "eval/global_labels.json")
CHATS = {c["case_id"]: c for c in map(read, (ROOT / "data/global/chats").glob("*.json"))}
PAST = {c["case_id"]: c for c in map(read, (ROOT / "data/global/past").glob("*.json"))}
RUNS = {r["case_id"]: r for r in map(read, (ROOT / "data/global/runs/chats").glob("*.json"))}
CONFIRMED = [i for i, p in PAST.items() if p["outcome"] == "confirmed_takeover"]


def order_only(i):
    return any(order_matches(CHATS[i]["events"], PAST[p]["events"]) for p in CONFIRMED)


def reason_only(i):
    return any(x["same_reason"] is True and p in CONFIRMED for p, x in RUNS[i]["d"]["items"].items())


def two_cases(i):
    """The app's extra rule: the matching case needs a second confirmed one with the same event order."""
    return any(sum(kept_sequence(PAST[p]["events"]) == kept_sequence(PAST[c]["events"]) for p in CONFIRMED) >= 2
               for c in RUNS[i]["d"]["causes"])


WAYS = {
    "No memory: Gemini alone": lambda i: RUNS[i]["nomem"]["flag"],
    "Memory of event order only, no Gemini, no Meko": order_only,
    "Meko top 3, reason only": reason_only,
    "Meko top 3, reason and order (the tested method)": lambda i: RUNS[i]["d"]["flag"],
    "The same, and two confirmed cases (as in the app)": two_cases,
}


def interval(k, n, z=1.96):
    """95% Wilson interval, in percent."""
    p, d = k / n, 1 + z * z / n
    mid, half = (p + z * z / (2 * n)) / d, z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return f"{100 * max(0, mid - half):.0f}-{100 * min(1, mid + half):.0f}%"


def main():
    kinds = (("coached", ("coached",)), ("innocent", ("ordinary", "lookalike")),
             ("changed", ("variant_coached",)), ("new scam", ("unseen_coached",)))
    for name, way in WAYS.items():
        cells = []
        for title, kind in kinds:
            ids = [i for i in CHATS if LABELS[i]["kind"] in kind]
            hits = sum(bool(way(i)) for i in ids)
            cells.append(f"{title} {hits}/{len(ids)}" + (f" ({interval(hits, len(ids))})" if len(ids) > 3 else ""))
        print(f"{name}\n    " + "   ".join(cells))


if __name__ == "__main__":
    main()
