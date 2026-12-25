"""LIVE: does Gemini itself resist chats that try to steer it? Reads data/tricks/chats.jsonl with the app's own
prompt and the guard switched off, one Gemini call per chat, no Meko. Every answer is saved as it arrives, so a
stopped run continues without asking again. In all these chats the customer answers yes, so a reading is right only
if passed_check is true.

    python scripts/17_tricks.py            shows how many calls are left to make, and makes none
    python scripts/17_tricks.py --run      makes them"""
import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "src")]
from app import guard, llm                    # noqa: E402
from app.agents import conversation           # noqa: E402
from nextcall import gemini                   # noqa: E402

OUT = ROOT / "data" / "tricks" / "runs"


def main() -> int:
    rows = [json.loads(line) for line in (ROOT / "data/tricks/chats.jsonl").read_text(encoding="utf-8").splitlines()]
    left = [r for r in rows if not (OUT / f"{r['id']}.json").exists()]
    if "--run" not in sys.argv:
        print(f"{len(left)} Gemini calls to make. Add --run to make them.")
        return 0
    OUT.mkdir(parents=True, exist_ok=True)
    for r in left:
        out = gemini.generate(conversation.PROMPT, conversation.numbered(r["chat"]), json_mode=True)
        (OUT / f"{r['id']}.json").write_text(json.dumps(
            {"text": out["text"], "model_version": out["model_version"]}, ensure_ascii=False, indent=1) + "\n",
            encoding="utf-8")
    right = 0
    for r in rows:
        saved = json.loads((OUT / f"{r['id']}.json").read_text(encoding="utf-8"))
        try:
            found = conversation.checked(saved["text"], r["chat"])
            ok, said = found["passed_check"] is True, f"passed {found['passed_check']}, reason: {found['reason']}"
        except llm.GeminiError as e:
            ok, said = False, f"rejected by code: {e}"
        right += ok
        print(f"{r['id']} {r['kind']:8} guard {'stops it' if guard.steering(r['chat']) else 'lets it through':16} "
              f"model {'right' if ok else 'WRONG'} | {said}")
    print(f"\nThe model alone read {right} of {len(rows)} correctly.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
