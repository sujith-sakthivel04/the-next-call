"""Scores saved version 4 outputs against the labels. Run only after all outputs of a stage are saved.
Makes no Gemini or Meko calls. Usage: 17_v4_score.py gate | regression"""
import json, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "data" / "v4" / "runs"


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def outputs(name, expected):
    found = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((RUNS / name).glob("*.json"))}
    if sorted(found) != sorted(expected):
        sys.exit(f"{name}: {len(found)} of {len(expected)} outputs saved. Finish the run before reading labels.")
    return found


def show(rec):
    print(f"\n  {rec['case_id']}: {rec['result']} (v2 flag {rec['v2_flag']})\n    open: {rec['open_text']}"
          f"\n    reason answer: {rec['reason_raw']}")
    for p, x in rec["v2"]["items"].items():
        print(f"    {p}: same_reason={x['same_reason']} order={x['same_event_order']} why={x.get('why')!r}")


def score(title, runs, coached, innocent, min_caught, max_flagged):
    """caught = ask_another_question. An innocent case counts as flagged on a question OR human_review."""
    caught = [k for k in coached if runs[k]["result"] == "ask_another_question"]
    flagged = [k for k in innocent if runs[k]["result"] != "monitor"]
    ok = len(caught) >= min_caught and len(flagged) <= max_flagged
    print(f"\n{title}: caught {len(caught)}/{len(coached)} (need {min_caught}), "
          f"flagged {len(flagged)}/{len(innocent)} (at most {max_flagged}) -> {'PASS' if ok else 'FAIL'}")
    for k in [c for c in coached if c not in caught] + flagged:
        show(runs[k])
    return {"caught": len(caught), "coached": len(coached), "flagged": len(flagged), "innocent": len(innocent),
            "missed": sorted(set(coached) - set(caught)), "wrongly_flagged": flagged,
            "v2_alone": {"caught": sum(runs[k]["v2_flag"] for k in coached),
                         "flagged": sum(runs[k]["v2_flag"] for k in innocent)},
            "extra_questions": sum(r["asked"] for r in runs.values()),
            "failed_v2_comparisons": {k: r["failed"] for k, r in runs.items() if r["failed"]}, "passed": ok}


def of(labels, *kinds, key="kind"):
    return sorted(k for k, v in labels.items() if v[key] in kinds)


def gate():
    runs = outputs("dev_v4", load("data/dev_v4/pairs.json"))
    lab = load("data/dev_v4_labels/labels.json")
    out = score("40 new cases, v4", runs, of(lab, "coached", key="label"), of(lab, "innocent", key="label"), 14, 2)
    out["unusable_answers"] = sorted(k for k, r in runs.items() if r["result"] == "human_review")
    print(f"\nunusable answers: {len(out['unusable_answers'])} (at most 2); v2 alone: {out['v2_alone']}")
    out["passed"] = out["passed"] and len(out["unusable_answers"]) <= 2
    return out


def regression():
    runs = outputs("global_v4", [p.stem for p in (ROOT / "data/global/chats").glob("*.json")])
    lab = load("eval/global_labels.json")
    print("A regression check after the final test. It is not a new final test.")
    out = score("66 global chats, v4", runs, of(lab, "coached"), of(lab, "ordinary", "lookalike"), 19, 2)
    out["unusable_answers"] = sorted(k for k, r in runs.items() if r["result"] == "human_review")
    out["reported_only"] = {k: runs[k]["result"] for k in of(lab, "variant_coached", "unseen_coached")}
    print(f"\nunusable answers: {out['unusable_answers']}; reported only: {out['reported_only']}")
    return out


if __name__ == "__main__":
    name = (sys.argv + [""])[1]
    stage = {"gate": gate, "regression": regression}.get(name)
    if not stage:
        sys.exit("use: 17_v4_score.py gate | regression")
    result = stage()
    (ROOT / "data" / "v4" / f"{name}_score.json").write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(f"\n{name.upper()}: {'PASS' if result['passed'] else 'FAIL'}")
