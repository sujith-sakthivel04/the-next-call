"""Version 4 run. Makes Gemini calls only, NO Meko calls, and never reads a label file.
  gate        summarize the 40 new cases; v2 on each; the extra question only where v2 flags
  regression  the extra question on the saved v2 answers of the 66 global chats (needs tag frozen-v4)
  demo        Elena and Daniel (only after the regression check passed)
Every answer is saved as it arrives, so a stopped run (for example on quota) continues without asking again."""
import hashlib, json, subprocess, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from nextcall import compare, summarize

DATA, OUT = ROOT / "data", ROOT / "data" / "v4" / "runs"
FROZEN = ["src/nextcall", "scripts/16_v4_run.py", "scripts/17_v4_score.py", "docs/compare-v4-protocol.md",
          "data/dev_v4", "data/v3/demo_inputs.json", "data/global"]


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def folder(name):
    return {p.stem: load(p) for p in sorted((DATA / name).glob("*.json"))}


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)


def chosen(ids, past, summaries):
    return {p: {"summary": summaries[p], "events": past[p]["events"], "outcome": past[p]["outcome"]} for p in ids}


def run_case(name, k, events, summary, past, saved_v2=None):
    """The v2 answer is saved before the extra question is asked."""
    f = OUT / name / f"{k}.json"
    if f.exists():
        return
    first = OUT / f"{name}_v2" / f"{k}.json"
    v2 = saved_v2 or (load(first) if first.exists() else None)
    if v2 is None:
        v2 = compare.compare_v2_case(events, summary, past)
        save(first, v2)
    rec = {"case_id": k, "provided": list(past), **compare.judge_v4(events, summary, past, v2=v2),
           "prompt_sha256": hashlib.sha256(compare.REASON_PROMPT_V4.encode()).hexdigest()}
    save(f, rec)
    print(name, k, "v2 flag" if rec["v2_flag"] else "v2 no flag", "->", rec["result"], rec["reason_words"] or "", flush=True)


def gate():
    cases = folder("dev_v4/cases")
    pairs = load(DATA / "dev_v4/pairs.json")
    f = OUT / "dev_summaries.json"
    mine = load(f) if f.exists() else {}
    for k, case in cases.items():
        if k not in mine:
            mine[k] = summarize.summarize(case)
            save(f, mine)
            print("summarized", k, flush=True)
    past = folder("phase0/past")
    text = {k: v["text"] for k, v in load(DATA / "phase0/retrieval/summaries_raw.json")["summaries"].items()}
    for k, case in cases.items():
        run_case("dev_v4", k, case["events"], mine[k]["text"], chosen(pairs[k], past, text))


def passed(stage):
    f = ROOT / "data" / "v4" / f"{stage}_score.json"
    return f.exists() and load(f)["passed"]


def regression():
    if not passed("gate"):
        sys.exit("The gate has not passed. Not running.")
    if git("rev-parse", "frozen-v4").returncode or git("diff", "--quiet", "frozen-v4", "--", "src/nextcall").returncode:
        sys.exit("Tag frozen-v4 is missing or the code has changed since it. Not running.")
    past = folder("global/past")
    text = {k: v["text"] for k, v in load(DATA / "global/runs/summaries.json").items()}
    for k, case in folder("global/chats").items():
        old = load(DATA / f"global/runs/chats/{k}.json")["d"]           # v2 on Meko's top 3, as saved
        past3 = chosen(old["provided"], past, text)
        v2 = {"items": old["items"], "raw": old["raw"], "model_version": None}
        flag, _ = compare.decide(old["items"], {p: x["outcome"] for p, x in past3.items()})
        if flag != old["flag"]:
            sys.exit(f"{k}: the saved v2 answer does not give its saved flag. Stopping.")
        run_case("global_v4", k, case["events"], text[k], past3, saved_v2=v2)


def demo():
    if not passed("regression"):
        sys.exit("The regression check has not passed. Not running.")
    d = load(DATA / "v3/demo_inputs.json")
    cases = d["cases"]
    for k, top in d["top3"].items():
        past3 = {p: {f: cases[p][f] for f in ("summary", "events", "outcome")} for p in top}
        run_case("demo_v4", k, cases[k]["events"], cases[k]["summary"], past3)


if __name__ == "__main__":
    stage = {"gate": gate, "regression": regression, "demo": demo}.get((sys.argv + [""])[1])
    if not stage:
        sys.exit("use: 16_v4_run.py gate | regression | demo")
    if git("status", "--porcelain", "--", *FROZEN).stdout.strip():
        sys.exit("Code, cases or protocol are not committed. Commit before any call.")
    stage()
