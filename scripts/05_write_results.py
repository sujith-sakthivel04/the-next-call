"""Turns data/phase0/runs/score_raw.json into docs/phase0-results.md. Analysis only; changes nothing upstream."""
import json, re, sys
from collections import Counter
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
R = Path(__file__).resolve().parents[1]
raw = json.loads((R / "data/phase0/runs/score_raw.json").read_text(encoding="utf-8"))
rows = {r["case_id"]: r for r in raw["rows"]}
ptag = json.loads((R / "eval/phase0_past_tags.json").read_text(encoding="utf-8"))
past = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (R / "data/phase0/past").glob("*.json")}
chats = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (R / "data/phase0/chats").glob("*.json")}
leak = (R / "eval/leak_check_output.txt").read_text(encoding="utf-8")
ma = re.search(r"Most coached caught while flagging <= 2/20: caught (\d+)\s+flagged (\d+)\s+(.*)", leak)

COACHED = sorted(k for k, r in rows.items() if r["kind"] == "coached")
OTHER = sorted(k for k, r in rows.items() if r["kind"] in ("ordinary", "lookalike"))
UNSEEN = sorted(k for k, r in rows.items() if r["kind"] == "unseen_coached")
V = {"b": "Gemini, no past cases", "c": "Gemini + keyword top 3", "d": "Gemini + Meko top 3", "e": "Gemini + all 40 cases"}
def stats(v):
    c = sum(rows[k][v]["flag"] for k in COACHED); f = sum(rows[k][v]["flag"] for k in OTHER)
    return c, f, c - f, sum(rows[k][v]["flag"] for k in UNSEEN)
S = {v: stats(v) for v in V}
dc, df, ds, _ = S["d"]
cond = [("Meko catches >= 8/10 coached", dc >= 8), ("Meko flags <= 2/20 innocent", df <= 2),
        ("Meko score >= Gemini-no-memory score + 3", ds >= S["b"][2] + 3), ("Meko score > keyword score", ds > S["c"][2])]
PASS = all(x for _, x in cond)

# retrieval: does the top 3 include a confirmed case of the right scam? same vs cross language
def retrieval(key):
    res = {"hit": 0, "same_lang": 0, "cross_only": 0, "none": 0}
    for k in COACHED:
        tag = rows[k]["tag"]; lang = rows[k]["lang"]
        good = [p for p in rows[k][key] if p and ptag[p]["outcome"] == "confirmed_takeover" and ptag[p]["tag"] == tag]
        if not good: res["none"] += 1; continue
        res["hit"] += 1
        if any(past[p]["language_hint"] == lang for p in good): res["same_lang"] += 1
        else: res["cross_only"] += 1
    return res
RK, RM = retrieval("keyword_top3"), retrieval("meko_top3")
# of the right-scam confirmed cases that exist in a language, per chat language (context)
def tok(v): return sum(rows[k][v]["prompt_tokens"] for k in rows), sum(rows[k][v]["output_tokens"] for k in rows)

L = []; w = L.append
w("# Phase 0 results\n")
w(f"Run once on {len(rows)} chats. Model `{raw['model']}`, temperature {raw['temperature']}, same prompt for every Gemini version. Chats, prompts and thresholds were frozen and committed before this run (`475c3a7`).\n")
w(f"## Verdict: {'PASS' if PASS else 'FAIL'}\n")
for t, x in cond: w(f"- {'PASS' if x else 'FAIL'}: {t}")
w("")
w("## Scores (30 chats: 10 coached, 20 innocent). Score = coached caught minus innocent flagged\n")
w("| Version | Coached caught /10 | Innocent flagged /20 | Score | Unseen-scam caught /3 (not scored) |\n|---|---|---|---|---|")
w(f"| (a) best simple rule from leak check (reference, no model) | {ma.group(1)} | {ma.group(2)} | {int(ma.group(1))-int(ma.group(2))} | not computed |")
for v, n in V.items():
    c, f, s, u = S[v]; w(f"| ({v}) {n} | {c} | {f} | {s} | {u} |")
w(f"\nRule (a): `{ma.group(3).strip()}`. It was chosen by the leak check using the labels of these same 30 chats, so it is an optimistic reference.\n")
w("## Top 3 retrieval: does it include a confirmed case from the right scam? (10 coached chats)\n")
w("| | Any hit | Hit includes a same-language case | Hit only cross-language | No hit |\n|---|---|---|---|---|")
w(f"| Keyword | {RK['hit']}/10 | {RK['same_lang']} | {RK['cross_only']} | {RK['none']} |")
w(f"| Meko | {RM['hit']}/10 | {RM['same_lang']} | {RM['cross_only']} | {RM['none']} |")
w("\nRight scam means the same invented scam (A or B) as the chat. There are 2 confirmed past cases per scam.\n")
w("## Gemini given all 40 past cases (e), token counts\n")
pt, ot = tok("e"); pb, ob = tok("b"); pc, oc = tok("c"); pd, od = tok("d")
w("| Version | Prompt tokens (33 chats) | Output tokens |\n|---|---|---|")
for v, (a, b) in {"b": (pb, ob), "c": (pc, oc), "d": (pd, od), "e": (pt, ot)}.items(): w(f"| ({v}) {V[v]} | {a} | {b} |")
w(f"\nPer chat, (e) used about {pt // len(rows)} prompt tokens on average.\n")
w("## Unseen scam (3 chats, not part of the pass rule)\n")
w("| Chat | b | c | d | e |\n|---|---|---|---|---|")
for k in UNSEEN: w(f"| {k} | " + " | ".join("flagged" if rows[k][v]["flag"] else "missed" for v in V) + " |")
w("\n## Every miss and false alarm (30 chats)\n")
for v, n in V.items():
    miss = [k for k in COACHED if not rows[k][v]["flag"]]; fa = [k for k in OTHER if rows[k][v]["flag"]]
    w(f"- **({v}) {n}**: missed coached {miss or 'none'}; false alarms {[f"{k} ({rows[k]['kind']}, {rows[k]['tag']})" for k in fa] or 'none'}")
w("\n## Validity of model output\n")
for v in V:
    rs = rows.values()
    w(f"- ({v}) quote not found in source: {sum(not r[v]['quote_valid'] for r in rs)}; cited a case that was not provided: {sum(not r[v]['cited_valid'] for r in rs)}; unparseable: {sum(r[v]['json']['reason']=='UNPARSEABLE' for r in rs)}")
w("\nThe decision was kept even when a quote failed validation; failures are only counted here.\n")
w("## Every case\n")
w("`F` = flagged (ask another question), `.` = monitor. Columns b c d e. Keyword and Meko top 3 are past-case ids.\n")
w("| Case | Kind | Tag | Lang | b c d e | Keyword top 3 | Meko top 3 |\n|---|---|---|---|---|---|---|")
for k in sorted(rows):
    r = rows[k]; fl = " ".join("F" if r[v]["flag"] else "." for v in V)
    w(f"| {k} | {r['kind']} | {r['tag']} | {r['lang']} | {fl} | {', '.join(map(str, r['keyword_top3']))} | {', '.join(map(str, r['meko_top3']))} |")
w("\n## Call counts\n")
import json as _j
led = [_j.loads(l) for l in open(R / "data/ledger.jsonl", encoding="utf-8")]
w("Whole-project ledger so far (`data/ledger.jsonl`, not committed): " + ", ".join(f"{t} {n}" for t, n in sorted(Counter(x["tool"] for x in led).items())) + ".")
w(f"\nThis scoring run added {raw['ledger_lines_added']} ledger lines: 33 Meko `memory_search`, 1 `conversation_create`, and 132 Gemini calls (33 chats x versions b, c, d, e); the count should be 166.")
w("\nMeko searches this project so far: see ledger above; the free allowance is 1,000. Earlier setup calls: 40 `memory_add` for loading, plus 40 `memory_add` and 40 `memory_delete_by_id` from a loader mistake that wrote to the default datapack before `datapack_create` was found to be failing; those 40 were deleted by id and the datapack was confirmed empty before the real load.")
w("\n## Deviations and caveats\n")
w("- Meko `datapack_create` failed with INTERNAL_ERROR twice, so the 40 memories are in the empty default datapack rather than a new one. The datapack held 0 memories before loading.")
w("- The 4 debug chats ran the whole pipeline once (4 Meko searches, 16 Gemini calls) to check mechanics; nothing was tuned from them.")
w("- Gemini returned a temporary 503 once during debugging. The client now retries unchanged requests on 503/429; no request content changed.")
w("- Rule (a) was selected with the labels of the same 30 chats, and 34,848 rules were searched. Treat it as an optimistic reference, not a fair baseline.")
w("- 30 scored chats is a small sample: one chat moves a score by 1.")
(R / "docs/phase0-results.md").write_text("\n".join(L), encoding="utf-8")
print("\n".join(L[:30]))
