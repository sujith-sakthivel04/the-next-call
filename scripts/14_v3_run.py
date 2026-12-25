"""Version 3 run. Makes Gemini calls only, NO Meko calls, and never reads a label file.
  gate        summarize the 20 new cases; v3 on the 33 Phase 0 chats and the 20 new cases; v2 on the 20 new cases
  regression  v3 on the 66 global chats (only with tag frozen-v3 and a passed gate)
  demo        v3 on Elena and Daniel (only after the regression check passed)
Every answer is saved as it arrives, so a stopped run (for example on quota) continues without asking again."""
import hashlib, json, subprocess, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from nextcall import compare, order, summarize

DATA, OUT = ROOT / "data", ROOT / "data" / "v3" / "runs"
FROZEN = ["src/nextcall", "scripts/14_v3_run.py", "scripts/15_v3_score.py", "docs/compare-v3-protocol.md",
          "data/dev_v3", "data/v3/phase0_top3.json", "data/v3/global_top3.json", "data/v3/demo_inputs.json"]


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def folder(name):
    return {p.stem: load(p) for p in sorted((DATA / name).glob("*.json"))}


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)


def judge(version, case, summary, past_ids, past, past_summaries):
    """One open case against its fixed past cases. Returns the record that is saved."""
    if version == 3:
        open_text = compare.reason_only(summary, case["events"])
        texts = {p: compare.reason_only(past_summaries[p], past[p]["events"]) for p in past_ids}
        res = compare.compare_v3(open_text, texts)
    else:
        open_text, texts = summary, {p: past_summaries[p] for p in past_ids}
        res = compare.compare(2, open_text, texts)
    items = {}
    for p in past_ids:
        got = res["items"].get(p, {})
        items[p] = {**got, "same_reason": got.get("same_reason"),
                    "same_event_order": order.order_matches(case["events"], past[p]["events"])}
    outcomes = {p: past[p]["outcome"] for p in past_ids}
    if version == 3:
        result, causes = compare.decide_v3(items, outcomes)
    else:
        flag, causes = compare.decide(items, outcomes)
        result = "ask_another_question" if flag else "monitor"
    return {"version": version, "provided": past_ids, "open_text": open_text, "past_texts": texts,
            "items": items, "result": result, "causes": causes, "raw": res["text"],
            "model_version": res.get("model_version"),
            "prompt_sha256": hashlib.sha256(compare.SYSTEM[version].encode()).hexdigest()}


def run_set(name, version, cases, summaries, pairs, past, past_summaries):
    for k in sorted(cases):
        f = OUT / name / f"{k}.json"
        if f.exists():
            continue
        ids = [p for p in pairs[k] if p]
        rec = {"case_id": k, **judge(version, cases[k], summaries[k], ids, past, past_summaries)}
        save(f, rec)
        print(name, k, rec["result"], rec["causes"], flush=True)


def gate():
    dev = folder("dev_v3/cases")
    f = OUT / "dev_summaries.json"
    dev_sum = load(f) if f.exists() else {}
    for k, case in dev.items():
        if k not in dev_sum:
            chat = [{**m} for m in case["chat"]]
            dev_sum[k] = summarize.summarize({**case, "chat": chat})
            save(f, dev_sum)
            print("summarized", k, flush=True)
    past = folder("phase0/past")
    saved = load(DATA / "phase0/retrieval/summaries_raw.json")["summaries"]
    text = {k: v["text"] for k, v in saved.items()}
    dev_text = {k: v["text"] for k, v in dev_sum.items()}
    run_set("phase0_v3", 3, folder("phase0/chats"), text, load(DATA / "v3/phase0_top3.json"), past, text)
    run_set("dev_v3", 3, dev, dev_text, load(DATA / "dev_v3/pairs.json"), past, text)
    run_set("dev_v2", 2, dev, dev_text, load(DATA / "dev_v3/pairs.json"), past, text)


def passed(stage):
    f = ROOT / "data" / "v3" / f"{stage}_score.json"
    return f.exists() and load(f)["passed"]


def regression():
    if not passed("gate"):
        sys.exit("The gate has not passed. Not running.")
    if git("rev-parse", "frozen-v3").returncode or git("diff", "--quiet", "frozen-v3", "--", "src/nextcall").returncode:
        sys.exit("Tag frozen-v3 is missing or the code has changed since it. Not running.")
    past = folder("global/past")
    saved = {k: v["text"] for k, v in load(DATA / "global/runs/summaries.json").items()}
    run_set("global_v3", 3, folder("global/chats"), saved, load(DATA / "v3/global_top3.json"), past, saved)


def demo():
    if not passed("regression"):
        sys.exit("The regression check has not passed. Not running.")
    d = load(DATA / "v3/demo_inputs.json")
    cases = d["cases"]
    for k, top in d["top3"].items():
        run_set("demo_v3", 3, {k: cases[k]}, {k: cases[k]["summary"]}, {k: top},
                {p: cases[p] for p in top}, {p: cases[p]["summary"] for p in top})


if __name__ == "__main__":
    stage = {"gate": gate, "regression": regression, "demo": demo}.get((sys.argv + [""])[1])
    if not stage:
        sys.exit("use: 14_v3_run.py gate | regression | demo")
    if git("status", "--porcelain", "--", *FROZEN).stdout.strip():
        sys.exit("Code, cases or protocol are not committed. Commit before any call.")
    stage()
