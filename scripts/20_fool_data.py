"""The data behind the "Fool it" page, taken from the saved answers of the final test. No Gemini or Meko calls.

    python scripts/20_fool_data.py

Writes frontend/src/fool.json: six excuses from the 60 main test calls, picked by hand so that they differ, each with the
3 closest finished calls Meko returned for it and Gemini's saved answer about the reason. The page checks the order of
events itself. It stops if the rule does not give the saved result for the order the call really had."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from nextcall.order import kept_sequence, order_matches   # noqa: E402

OUT = ROOT / "frontend/src/fool.json"
EXCUSES = ("c10", "c11", "c15", "c06", "c18", "c62")


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def main():
    said = {(r[0], r[1]): r[2] for r in read("frontend/src/landing/data.json")["replies"]}
    excuses = []
    for i in EXCUSES:
        chat, run = read(f"data/global/chats/{i}.json"), read(f"data/global/runs/chats/{i}.json")
        texts = [m["text"] for m in chat["chat"] if m["speaker"] == "customer"]
        text = next(t for t in texts if (chat["language_hint"], t) in said)
        closest, flagged = [], False
        for past_id in run["meko_top3"]:
            past, answer = read(f"data/global/past/{past_id}.json"), run["d"]["items"][past_id]
            takeover = past["outcome"] == "confirmed_takeover"
            flagged |= takeover and answer["same_reason"] is True and order_matches(chat["events"], past["events"])
            closest.append({"id": past_id, "lang": past["language_hint"], "takeover": takeover,
                            "order": kept_sequence(past["events"]), "same": answer["same_reason"], "why": answer["why"]})
        if flagged != run["d"]["flag"]:
            sys.exit(f"{i}: the rule gives {flagged}, the test saved {run['d']['flag']}. Nothing was written.")
        excuses.append({"id": i, "lang": chat["language_hint"], "text": text, "english": said[chat["language_hint"], text],
                        "order": kept_sequence(chat["events"]), "flagged": flagged, "closest": closest})
    OUT.write_text(json.dumps(excuses, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(excuses)} excuses written to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
