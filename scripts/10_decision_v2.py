"""Decision v2, development only. Gemini returns same_reason; CODE checks event order from raw events.
Reuses saved summaries and saved top 3. NO Meko calls. Refuses to rerun (marker)."""
import json, sys, time
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nextcall import compare, order

R = Path(__file__).resolve().parents[1]; D = R / "data/phase0/retrieval"; O = R / "data/phase0/decision"
marker = O / "v2_RAN.txt"
if marker.exists(): sys.exit("Version 2 already ran. Not running again.")
marker.write_text(time.strftime("%Y-%m-%d %H:%M:%S"), encoding="utf-8")
sm = json.loads((D / "summaries_raw.json").read_text(encoding="utf-8"))["summaries"]
rr = json.loads((D / "retrieval_raw.json").read_text(encoding="utf-8"))["rows"]
past = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((R / "data/phase0/past").glob("*.json"))}
chats = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((R / "data/phase0/chats").glob("*.json"))}
outcomes = {p: d["outcome"] for p, d in past.items()}
summ = {k: sm[k]["text"] for k in sm}                    # summaries only: no outcome, no note, no label
out = []
for r in rr:
    k = r["case_id"]; rec = {"case_id": k, "kind": r["kind"], "tag": r["tag"], "lang": r["lang"]}
    sets = {"c": r["keyword_top3"], "d": [p for p in r["meko_top3"] if p], "e": sorted(past)}
    for v, ids in sets.items():
        res = compare.compare(2, summ[k], {p: summ[p] for p in ids})
        items = {}
        for p in ids:
            g = res["items"].get(p, {})
            items[p] = {"same_reason": g.get("same_reason"), "why": g.get("why", ""),
                        "same_event_order": order.order_matches(chats[k]["events"], past[p]["events"]),
                        "open_kept": order.kept_sequence(chats[k]["events"]), "past_kept": order.kept_sequence(past[p]["events"])}
        causes = [p for p, x in items.items() if outcomes[p] == "confirmed_takeover" and x["same_reason"] is True and x["same_event_order"]]
        rec[v] = {"provided": ids, "flag": bool(causes), "causes": causes, "items": items, "raw": res["text"],
                  "prompt_tokens": res["prompt_tokens"], "output_tokens": res["output_tokens"],
                  "missing": [p for p in ids if p not in res["items"]]}
    out.append(rec); print(k, {v: (rec[v]["flag"], rec[v]["causes"]) for v in "cde"}, flush=True)
(O / "v2_raw.json").write_text(json.dumps({"version": 2, "system_prompt": compare.SYSTEM[2], "order_rule": compare.ORDER_RULE[2], "model": compare.gemini.MODEL, "temperature": compare.gemini.TEMPERATURE, "rows": out}, ensure_ascii=False, indent=1), encoding="utf-8")
print("saved")
