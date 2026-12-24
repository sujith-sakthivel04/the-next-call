"""Decision-step development run on the 33 chats. Reuses saved summaries and saved top-3 lists. NO Meko calls.
Usage: 08_decision_dev.py <version>. Refuses to rerun a version (marker). Gemini only compares; code decides."""
import json, sys, time
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nextcall import compare

R = Path(__file__).resolve().parents[1]; D = R / "data/phase0/retrieval"; O = R / "data/phase0/decision"
ver = int(sys.argv[1]); marker = O / f"v{ver}_RAN.txt"
if marker.exists(): sys.exit(f"Version {ver} already ran. Not running again.")
marker.write_text(time.strftime("%Y-%m-%d %H:%M:%S"), encoding="utf-8")
sm = json.loads((D / "summaries_raw.json").read_text(encoding="utf-8"))["summaries"]
rr = json.loads((D / "retrieval_raw.json").read_text(encoding="utf-8"))["rows"]
past_ids = sorted(k for k in sm if k.startswith("p"))
outcomes = {p: json.loads((R / f"data/phase0/past/{p}.json").read_text(encoding="utf-8"))["outcome"] for p in past_ids}
summ = {k: sm[k]["text"] for k in sm}                       # summaries only: no outcome, no note, no label
out = []
for r in rr:
    k = r["case_id"]; rec = {"case_id": k, "kind": r["kind"], "tag": r["tag"], "lang": r["lang"]}
    sets = {"c": r["keyword_top3"], "d": [p for p in r["meko_top3"] if p], "e": past_ids}
    for v, ids in sets.items():
        res = compare.compare(ver, summ[k], {p: summ[p] for p in ids})
        flag, causes = compare.decide(res["items"], outcomes)
        rec[v] = {"provided": ids, "flag": flag, "causes": causes, "items": res["items"], "raw": res["text"],
                  "prompt_tokens": res["prompt_tokens"], "output_tokens": res["output_tokens"],
                  "missing": [p for p in ids if p not in res["items"]]}
    out.append(rec); print(k, {v: (rec[v]["flag"], rec[v]["causes"]) for v in "cde"}, flush=True)
(O / f"v{ver}_raw.json").write_text(json.dumps({"version": ver, "system_prompt": compare.SYSTEM[ver], "model": compare.gemini.MODEL, "temperature": compare.gemini.TEMPERATURE, "rows": out}, ensure_ascii=False, indent=1), encoding="utf-8")
print("saved")
