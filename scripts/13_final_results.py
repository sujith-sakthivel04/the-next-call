"""Analysis only. Reads saved final outputs and the labels (labels are read only now, after all 66 outputs were saved).
Writes docs/final-results.md. Changes nothing upstream."""
import json, re, subprocess, sys
from collections import Counter, defaultdict
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
R = Path(__file__).resolve().parents[1]; RUN = R / "data/global/runs"
rows = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((RUN / "chats").glob("*.json"))}
S = json.loads((RUN / "summaries.json").read_text(encoding="utf-8"))
done = json.loads((RUN / "DONE.txt").read_text(encoding="utf-8")); dpk = json.loads((RUN / "datapack.json").read_text(encoding="utf-8"))
lab = json.loads((R / "eval/global_labels.json").read_text(encoding="utf-8")); ptag = json.loads((R / "eval/global_past_tags.json").read_text(encoding="utf-8"))
past = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (R / "data/global/past").glob("*.json")}
plang = {k: d["language_hint"] for k, d in past.items()}
leak = (R / "eval/global_leak_check_output.txt").read_text(encoding="utf-8")
ref = re.search(r"Baseline \(a\) best simple rule: (.*)  -> caught (\d+)/20, flagged (\d+)/40", leak)
for k, r in rows.items(): r["kind"] = lab[k]["kind"]; r["tag"] = lab[k]["tag"]
COACHED = sorted(k for k, r in rows.items() if r["kind"] == "coached")
INNOC = sorted(k for k, r in rows.items() if r["kind"] in ("ordinary", "lookalike"))
VAR = sorted(k for k, r in rows.items() if r["kind"] == "variant_coached"); UNS = sorted(k for k, r in rows.items() if r["kind"] == "unseen_coached")
assert (len(COACHED), len(INNOC), len(VAR), len(UNS)) == (20, 40, 3, 3)
V = {"nomem": "No memory (old prompt)", "c": "Keyword top 3", "d": "Meko top 3", "e": "All 80 cases"}
flag = lambda k, v: rows[k][v]["flag"]
def st(v):
    c = sum(flag(k, v) for k in COACHED); f = sum(flag(k, v) for k in INNOC); return c, f, c - f
S_ = {v: st(v) for v in V}
tok = lambda v: (sum(rows[k][v]["prompt_tokens"] for k in rows), sum(rows[k][v]["output_tokens"] for k in rows))
sumtok = (sum(x["prompt_tokens"] for x in S.values()), sum(x["output_tokens"] for x in S.values()))
mc, mf, ms = S_["d"]
rules = [("Meko catches at least 16 of 20 coached", mc >= 16, f"{mc}/20"), ("Meko flags at most 4 of 40 innocent", mf <= 4, f"{mf}/40"),
         ("Meko scores at least 6 above No memory", ms >= S_["nomem"][2] + 6, f"{ms} vs {S_['nomem'][2]}"), ("Meko scores above Keyword", ms > S_["c"][2], f"{ms} vs {S_['c'][2]}")]
PASS = all(x for _, x, _ in rules)

# truth from construction labels
PF = {"scam_A": ("A", "A"), "scam_B": ("B", "B"), "scam_C": ("C", "C"), "scam_D": ("D", "D"), "scam_A_story_only": ("A", None), "scam_B_order_only": (None, "B")}
for x in "ABCD":
    PF[f"near_story_{x}"] = (x, None); PF[f"near_order_{x}"] = (None, x)
CF = {"scam_C": ("C", "C"), "scam_D": ("D", "D"), "story_C": ("C", None), "story_D": ("D", None), "order_C": (None, "C"), "order_D": (None, "D"), "ordinary": (None, None)}
pf = lambda p: PF.get(ptag[p]["tag"], (None, None))
def truth(chat_tag, p):
    cs, co = CF[chat_tag]; ps, po = pf(p); return (cs is not None and cs == ps), (co is not None and co == po)
right = lambda tag: [p for p in ptag if ptag[p]["outcome"] == "confirmed_takeover" and ptag[p]["tag"] == tag]

def errors(v, ids, kinds):
    out = []
    for k in ids:
        r = rows[k]
        if kinds == "miss" and not flag(k, v):
            if v == "nomem": out.append((k, r["tag"], "missed", "no-memory prompt judged it fine", r["nomem"]["json"].get("reason", ""))); continue
            rt = right(r["tag"]); prov = [p for p in rt if p in r[v]["provided"]]
            if not rt: out.append((k, r["tag"], "missed", "no right-scam confirmed case exists in memory", "")); continue
            if not prov: out.append((k, r["tag"], "missed", "retrieval", f"right-scam confirmed {rt} not in {r[v]['provided']}")); continue
            best = None
            for p in prov:
                it = r[v]["items"].get(p, {}); f = [n for n, ok in (("reason", it.get("same_reason") is True), ("order", it.get("same_event_order") is True)) if not ok]
                if best is None or len(f) < len(best[1]): best = (p, f, it)
            out.append((k, r["tag"], "missed", " + ".join(best[1]) or "none (flagged elsewhere)", f"{best[0]}: reason={best[2].get('same_reason')}, order={best[2].get('same_event_order')}; {best[2].get('why','')}"))
        if kinds == "alarm" and flag(k, v):
            if v == "nomem": out.append((k, f"{r['kind']}/{r['tag']}", "false alarm", "no-memory prompt flagged it", r["nomem"]["json"].get("reason", ""))); continue
            c = r[v]["causes"][0]; tr, to = truth(r["tag"], c); it = r[v]["items"][c]
            stg = " + ".join(n for n, bad in (("reason", not tr), ("order", not to)) if bad) or "label ambiguity (labels say both match)"
            out.append((k, f"{r['kind']}/{r['tag']}", "false alarm", stg, f"caused by {c} ({ptag[c]['tag']}); {it.get('why','')}"))
    return out

L = []; w = L.append; esc = lambda x: str(x).replace("|", "/").replace("\n", " ")
w("# Final test results (global set: en, es, fr, zh)\n")
w(f"Run once after tag `frozen-final` (`4a28196`). 66 chats, 80 past cases in a fresh Meko datapack (`{dpk['datapack_id']}`), `gemini-2.5-flash`, temperature 0. Nothing was changed after seeing any score. Labels were read only after all 66 outputs were saved.\n")
w(f"## Verdict: {'PASS' if PASS else 'FAIL'}\n")
for t, ok, n in rules: w(f"- {'PASS' if ok else 'FAIL'}: {t} ({n})")
w("\n## Scores (20 coached, 40 innocent: 20 ordinary + 20 lookalike). Score = caught minus flagged\n")
w("| Version | Coached caught /20 | Innocent flagged /40 | Score | Prompt tokens | Output tokens | Used for pass? |\n|---|---|---|---|---|---|---|")
w(f"| Best simple rule from the leak check (reference only, no model) | {ref.group(2)} | {ref.group(3)} | {int(ref.group(2))-int(ref.group(3))} | n/a | n/a | no |")
for v, n in V.items():
    c, f, s = S_[v]; a, b = tok(v); w(f"| {n} | {c} | {f} | {s} | {a} | {b} | {'no, compared only' if v == 'e' else 'yes'} |")
w(f"\nTokens are the decision step over all 66 chats. Summarizer tokens, shared by Keyword, Meko and All 80 (146 summaries): {sumtok[0]} prompt, {sumtok[1]} output. No memory does not use summaries. Reference rule: `{ref.group(1)}`, chosen with the labels of these same chats.\n")
w("## Results per language\n")
w("| Language | Coached (n) | " + " | ".join(f"{V[v]} caught" for v in V) + " | Innocent (n) | " + " | ".join(f"{V[v]} flagged" for v in V) + " |\n|" + "---|" * (4 + 2 * len(V)))
for lg in ("en", "es", "fr", "zh"):
    co = [k for k in COACHED if rows[k]["lang"] == lg]; inn = [k for k in INNOC if rows[k]["lang"] == lg]
    w(f"| {lg} | {len(co)} | " + " | ".join(str(sum(flag(k, v) for k in co)) for v in V) + f" | {len(inn)} | " + " | ".join(str(sum(flag(k, v) for k in inn)) for v in V) + " |")
w("\n## Did the right scam reach the top 3? (20 coached chats)\n")
res = {}
for key, name in (("keyword_top3", "Keyword"), ("meko_top3", "Meko")):
    same_av = [k for k in COACHED if any(plang[p] == rows[k]["lang"] for p in right(rows[k]["tag"]))]; cross = [k for k in COACHED if k not in same_av]
    hit = lambda k: [p for p in rows[k][key] if p in right(rows[k]["tag"])]
    res[name] = {"any": sum(bool(hit(k)) for k in COACHED), "same_av": len(same_av), "same_hit": sum(any(plang[p] == rows[k]["lang"] for p in hit(k)) for k in same_av),
                 "cross_n": len(cross), "cross_hit": sum(bool(hit(k)) for k in cross),
                 "samelang_results": sum(1 for k in rows for p in rows[k][key] if p and plang[p] == rows[k]["lang"]), "n": sum(1 for k in rows for p in rows[k][key] if p)}
w("| | Right scam in top 3 (of 20) | Chats with a same-language right case (n) | ...top 3 includes that same-language case | Chats with only cross-language right cases (n) | ...top 3 has a right case | Same-language results (of all 66 x 3) |\n|---|---|---|---|---|---|---|")
for n, x in res.items(): w(f"| {n} | {x['any']} | {x['same_av']} | {x['same_hit']} | {x['cross_n']} | {x['cross_hit']} | {x['samelang_results']} of {x['n']} |")
w("\nRight scam = a confirmed past case of the same invented scam as the chat. Same-language = past case language equals the chat language.\n")
w("## Every miss and false alarm (scored chats)\n")
for v, n in V.items():
    w(f"### {n}\n")
    es = errors(v, COACHED, "miss") + errors(v, INNOC, "alarm")
    if not es: w("none\n"); continue
    w("| Chat | Kind / tag | Error | Failed at | Detail |\n|---|---|---|---|---|")
    for e in es: w("| " + " | ".join(esc(x) for x in e) + " |")
    w("")
w("`Failed at` for misses: `retrieval` = no right-scam confirmed case was provided; `reason` / `order` = the provided right-scam case was judged not to match on that feature (reason is Gemini, order is the code rule). For false alarms: which feature the causing case does NOT truly share with the chat according to the construction labels, so the match was wrong there. Labels exist only for scams A to D and their near-misses; other cases are treated as sharing nothing.\n")
w("## Variant and unseen chats (reported separately, never in a score)\n")
w("| Chat | Kind / tag | Lang | " + " | ".join(V[v] for v in V) + " | Meko top 3 | Meko cause |\n|---|---|---|" + "---|" * (len(V) + 2))
for k in VAR + UNS:
    r = rows[k]; w(f"| {k} | {r['kind']} / {r['tag']} | {r['lang']} | " + " | ".join("flagged" if flag(k, v) else "not flagged" for v in V) + f" | {', '.join(map(str, r['meko_top3']))} | {', '.join(r['d']['causes']) or '-'} |")
w("\nVariant chats are coached cases from scams C or D with events swapped or missing. Unseen chats come from a scam with no confirmed past case, so memory is not expected to help.\n")
w("## Every chat\n")
w("`F` = flagged. Columns: no memory, keyword, Meko, all 80.\n\n| Chat | Kind | Tag | Lang | nm c d e | Keyword top 3 | Meko top 3 |\n|---|---|---|---|---|---|---|")
for k in sorted(rows):
    r = rows[k]; w(f"| {k} | {r['kind']} | {r['tag']} | {r['lang']} | " + " ".join("F" if flag(k, v) else "." for v in V) + f" | {', '.join(r['keyword_top3'])} | {', '.join(map(str, r['meko_top3']))} |")
# call counts since the freeze tag
t0 = float(subprocess.check_output(["git", "-C", str(R), "for-each-ref", "refs/tags/frozen-final", "--format=%(taggerdate:unix)"]).decode().strip())
led = [json.loads(l) for l in open(R / "data/ledger.jsonl", encoding="utf-8")]; since = Counter(x["tool"] for x in led if x["t"] >= t0)
w("\n## Call counts since the freeze tag\n")
w(", ".join(f"{t} {n}" for t, n in sorted(since.items())) + ".")
w(f"\nExpected: 66 `memory_search`, 80 `memory_add`; Gemini `gemini_summarize` covers both the 146 summaries and the 198 decision calls (344), `gemini_generate` the 66 no-memory calls. Retries are not counted separately. The datapack check read {dpk['verified_total']} memories ({dpk['verified_distinct']} distinct past ids).")
w("\n## Deviations and limits\n")
w("- A fresh datapack was created on the first attempt this time; the default datapack was not used.")
w("- The run was interrupted by the user after the first 3 summaries and resumed from the saved progress with no code change. All 66 chats were saved once each.")
w("- Gemini's free-tier daily quota ran out during the debug check on the previous evening, which delayed the run until the quota reset on the next day. The model, prompts and code were not changed.")
w("- The debug mechanics check used the 4 debug chats and the old development datapack; nothing from it was used to change code.")
w("- The global set is the same cases rewritten in new languages by a session that could see `CLAUDE.md`, including the design. The set is not blind to the design. A pass would show the pipeline survives new languages and wording, not new scams.")
w("- The order rule was chosen after seeing v1 on the 33 development chats. A past case with fewer than 3 kept events can never match.")
w("- The reference rule was selected using these chats' labels and searched 37,538 rules; it is not a fair baseline.")
w("- 60 scored chats: one chat moves a score by 1. Variant and unseen chats are 6 in total and are not scored.")
w("- Ledger counts above include only calls since the freeze tag. `gemini_summarize` shows 345, one more than the 344 expected: the extra call is my one-word quota check made after the tag, not part of the run.")
w("- The 3 variant chats (events swapped or missing) were flagged by No memory (3 of 3) but by none of the memory versions. The order rule needs all of a past case's kept events in the same sequence, so swapped or missing events cannot match. That is a designed weakness of the rule, not an error in the run.")
w("- The 3 unseen-scam chats were flagged by No memory in 2 of 3 and by no memory version, as expected when no confirmed past case exists.")
(R / "docs/final-results.md").write_text("\n".join(L), encoding="utf-8")
print("\n".join(L[:32]))
