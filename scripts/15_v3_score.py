"""Scores saved version 3 outputs against the labels. Run only after all outputs of a stage are saved.
Makes no Gemini or Meko calls. Usage: 15_v3_score.py gate | regression"""
import json, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "data" / "v3" / "runs"


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def outputs(name, expected):
    found = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((RUNS / name).glob("*.json"))}
    if sorted(found) != sorted(expected):
        sys.exit(f"{name}: {len(found)} of {len(expected)} outputs saved. Finish the run before reading labels.")
    return found


def show(rec):
    print(f"\n  {rec['case_id']}: {rec['result']}\n    open: {rec['open_text']}")
    for p, x in rec["items"].items():
        print(f"    {p}: same_reason={x['same_reason']} order={x['same_event_order']} failed={x.get('failed')}")
        print(f"         open_reason={x.get('open_reason')!r} past_reason={x.get('past_reason')!r} why={x.get('why')!r}")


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
            "missed": sorted(set(coached) - set(caught)), "wrongly_flagged": flagged, "passed": ok}


def failed_list(*sets):
    """Every failed comparison, whether or not it changed a result. Printed in full."""
    rows = [{"case_id": r["case_id"], "past_case": p, "result": r["result"], "why_failed": x.get("failed")}
            for runs in sets for r in runs.values() for p, x in r["items"].items() if x["same_reason"] is None]
    for row in rows:
        print(f"  failed: {row['case_id']} against {row['past_case']} (case result {row['result']}): {row['why_failed']}")
    return rows


def of(labels, *kinds, key="kind"):
    return sorted(k for k, v in labels.items() if v[key] in kinds)


def gate():
    p0_ids = load("data/v3/phase0_top3.json")
    dev_ids = load("data/dev_v3/pairs.json")
    p0, dev, v2 = outputs("phase0_v3", p0_ids), outputs("dev_v3", dev_ids), outputs("dev_v2", dev_ids)
    p0_lab = {r["case_id"]: r for r in load("data/phase0/retrieval/retrieval_raw.json")["rows"]}
    dev_lab = load("data/dev_v3_labels/labels.json")
    out = {"phase0": score("Phase 0, v3", p0, of(p0_lab, "coached"), of(p0_lab, "ordinary", "lookalike"), 9, 1),
           "dev": score("20 new cases, v3", dev, of(dev_lab, "coached", key="label"),
                        of(dev_lab, "innocent", key="label"), 7, 1),
           "dev_v2_comparison_only": score("20 new cases, v2 (not part of the pass rule)", v2,
                                           of(dev_lab, "coached", key="label"), of(dev_lab, "innocent", key="label"), 7, 1),
           "failed_list": failed_list(p0, dev),
           "unseen_reported_only": {k: p0[k]["result"] for k in of(p0_lab, "unseen_coached")}}
    out["failed_comparisons"] = len(out["failed_list"])
    print(f"\nfailed comparisons: {out['failed_comparisons']} (at most 3); unseen scam: {out['unseen_reported_only']}")
    out["passed"] = out["phase0"]["passed"] and out["dev"]["passed"] and out["failed_comparisons"] <= 3
    return out


def regression():
    runs = outputs("global_v3", load("data/v3/global_top3.json"))
    lab = load("eval/global_labels.json")
    print("A regression check after the final test. It is not a new final test.")
    out = score("66 global chats, v3", runs, of(lab, "coached"), of(lab, "ordinary", "lookalike"), 19, 2)
    out["failed_list"] = failed_list(runs)
    out["failed_comparisons"] = len(out["failed_list"])
    out["reported_only"] = {k: runs[k]["result"] for k in of(lab, "variant_coached", "unseen_coached")}
    print(f"\nfailed comparisons: {out['failed_comparisons']}; reported only: {out['reported_only']}")
    return out


if __name__ == "__main__":
    name = (sys.argv + [""])[1]
    stage = {"gate": gate, "regression": regression}.get(name)
    if not stage:
        sys.exit("use: 15_v3_score.py gate | regression")
    result = stage()
    (ROOT / "data" / "v3" / f"{name}_score.json").write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(f"\n{name.upper()}: {'PASS' if result['passed'] else 'FAIL'}")
