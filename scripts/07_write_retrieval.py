"""Analysis only. Writes the results section of docs/phase0-retrieval.md from retrieval_raw.json."""
import json, re, sys
from collections import Counter
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
R = Path(__file__).resolve().parents[1]; D = R / "data/phase0/retrieval"
raw = json.loads((D / "retrieval_raw.json").read_text(encoding="utf-8")); rows = raw["rows"]
sm = json.loads((D / "summaries_raw.json").read_text(encoding="utf-8"))["summaries"]
dp = json.loads((D / "meko_datapack_summaries.json").read_text(encoding="utf-8"))
ptag = json.loads((R / "eval/phase0_past_tags.json").read_text(encoding="utf-8"))
plang = {p: json.loads((R / f"data/phase0/past/{p}.json").read_text(encoding="utf-8"))["language_hint"] for p in ptag}
cross_ids = ["c04", "c17", "c28", "c31"]
coached = [r for r in rows if r["kind"] == "coached"]
def right(r): return [p for p in ptag if ptag[p]["outcome"] == "confirmed_takeover" and ptag[p]["tag"] == r["tag"]]
def hit(r, key): return [p for p in r[key] if p in right(r)]
res = {}
for key, name in (("keyword_top3", "Keyword"), ("meko_top3", "Meko")):
    same = [r for r in coached if r["case_id"] not in cross_ids]; cross = [r for r in coached if r["case_id"] in cross_ids]
    res[name] = {"all": sum(bool(hit(r, key)) for r in coached), "same6": sum(bool(hit(r, key)) for r in same),
                 "cross4": sum(bool(hit(r, key)) for r in cross),
                 "samelang_results": sum(1 for r in rows for p in r[key] if p and plang[p] == r["lang"]),
                 "n_results": sum(1 for r in rows for p in r[key] if p)}
gate = res["Meko"]["all"] >= 8 and res["Meko"]["cross4"] >= 3
assert all(set(right(r)) and r["lang"] for r in coached)
# summary hygiene: names, digits (amounts), language words
bad = {k: v["text"] for k, v in sm.items() if re.search(r"\d{3,}|tamil|hindi|english|INR|rs\.?\s*\d", v["text"], re.I)}
L = []; w = L.append
w("\n## Results (run once)\n")
w(f"## Gate: {'PASS' if gate else 'FAIL'}\n")
w(f"- {'PASS' if res['Meko']['all']>=8 else 'FAIL'}: Meko finds the right scam in at least 8/10 coached (got {res['Meko']['all']}/10)")
w(f"- {'PASS' if res['Meko']['cross4']>=3 else 'FAIL'}: at least 3 of the 4 cross-language chats (got {res['Meko']['cross4']}/4)\n")
w("| | Right scam in top 3 (of 10) | Same-language chats (of 6) | Cross-language chats (of 4) | Same-language results (of 99) |\n|---|---|---|---|---|")
w("| Old keyword (full text) | 5 | 5 | 0 | 93 |"); w("| Old Meko (full text) | 5 | 5 | 0 | 96 |")
for n in ("Keyword", "Meko"): v = res[n]; w(f"| New {n} (summaries) | {v['all']} | {v['same6']} | {v['cross4']} | {v['samelang_results']} of {v['n_results']} |")
w("\nSame-language results are counted as past cases whose chat language equals the open chat's language.\n")
w("## Every coached chat\n")
w("| Chat | Scam | Lang | Right-scam confirmed cases | Keyword top 3 | Keyword hit | Meko top 3 | Meko hit |\n|---|---|---|---|---|---|---|---|")
for r in sorted(coached, key=lambda x: x["case_id"]):
    rt = right(r); tagx = " (cross-language chat)" if r["case_id"] in cross_ids else ""
    w(f"| {r['case_id']}{tagx} | {r['tag']} | {r['lang']} | {', '.join(f'{p} ({plang[p]})' for p in rt)} | {', '.join(r['keyword_top3'])} | {'yes' if hit(r,'keyword_top3') else 'no'} | {', '.join(map(str,r['meko_top3']))} | {'yes' if hit(r,'meko_top3') else 'no'} |")
w("\n## Other chats (for context, not part of the gate)\n")
w("| Chat | Kind / tag | Keyword top 3 | Meko top 3 |\n|---|---|---|---|")
for r in sorted((x for x in rows if x["kind"] != "coached"), key=lambda x: x["case_id"]):
    w(f"| {r['case_id']} | {r['kind']} / {r['tag']} | {', '.join(r['keyword_top3'])} | {', '.join(map(str,r['meko_top3']))} |")
w("\n## Context for the next step (not part of the gate)\n")
inn = [r for r in rows if r["kind"] in ("ordinary", "lookalike")]
isAB = lambda p: p and ptag[p]["outcome"] == "confirmed_takeover" and ptag[p]["tag"] in ("scam_A", "scam_B")
for key, n in (("keyword_top3", "Keyword"), ("meko_top3", "Meko")):
    a = sum(any(isAB(p) for p in r[key]) for r in inn); l = sum(any(isAB(p) for p in r[key]) for r in inn if r["kind"] == "lookalike")
    cl = sum(any(p and ptag[p]["outcome"] == "cleared" and ptag[p]["tag"].startswith("near_") for p in r[key]) for r in inn if r["kind"] == "lookalike")
    w(f"- {n}: {a} of 20 innocent chats (lookalike {l} of 10) have a confirmed scam A or B case in the top 3; {cl} of 10 lookalikes also have a cleared near-miss in the top 3.")
w("- So a confirmed A or B case in the top 3 is not enough on its own to flag a chat: any later decision step must also weigh the cleared near-misses. That step was not run.")
w("- The summarizer prompt was written after seeing the earlier failure, and the 33 chats were used to see the failure, so this 10/10 is a development result, not a held-out one.")
w("\n## Setup and call counts\n")
w(f"- Fresh datapack: {'no, fell back to the default datapack' if dp['fallback_to_default'] else 'yes, `datapack_create` succeeded this time (id ' + dp['datapack_id'] + ')'}. 40 memories loaded, `memory_get_all` total {dp['total']}.")
w("- The 40 old full-text memories still sit in the default datapack, untouched, because the fresh datapack worked.")
w(f"- Ledger lines added by this run: {raw['ledger_lines_added']} (73 Gemini summaries, 40 `memory_add`, 33 `memory_search`, `memory_get_all`, `conversation_create`, `datapack_create`). The fraud decision step was not run.")
w(f"- Summary hygiene check (regex for 3+ digit numbers, language names, INR): {len(bad)} of {len(sm)} summaries flagged. " + (f"Flagged: {', '.join(bad)}." if bad else ""))
w("\n## Example summaries (past cases, before outcome and note are appended)\n")
for k in ("p01", "p02", "p24", "p38"): w(f"- {k}: {sm[k]['text']}")
w("\nRaw outputs: `data/phase0/retrieval/summaries_raw.json`, `retrieval_raw.json`, `run_stdout.txt`.")
p = R / "docs/phase0-retrieval.md"; s = p.read_text(encoding="utf-8"); s = s.split("\n## Results (run once)")[0]
p.write_text(s + "\n".join(L), encoding="utf-8"); print("\n".join(L[:20])); print(bad)
