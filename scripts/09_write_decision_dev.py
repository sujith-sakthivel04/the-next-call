"""Analysis only. Builds the results part of docs/phase0-decision-dev.md from every data/phase0/decision/v*_raw.json."""
import json, sys
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
R = Path(__file__).resolve().parents[1]; O = R / "data/phase0/decision"
ptag = json.loads((R / "eval/phase0_past_tags.json").read_text(encoding="utf-8"))
PF = {"scam_A": ("A", "A"), "scam_B": ("B", "B"), "scam_A_story_only": ("A", None), "near_story_A": ("A", None),
      "near_story_B": ("B", None), "scam_B_order_only": (None, "B"), "near_order_A": (None, "A"), "near_order_B": (None, "B")}
CF = {"scam_A": ("A", "A"), "scam_B": ("B", "B"), "scam_U": ("U", "U"), "story_A": ("A", None), "story_B": ("B", None),
      "order_A": (None, "A"), "order_B": (None, "B"), "ordinary": (None, None)}
pf = lambda p: PF.get(ptag[p]["tag"], (None, None))
def truth(chat_tag, p):
    cs, co = CF[chat_tag]; ps, po = pf(p)
    return (cs is not None and cs == ps), (co is not None and co == po)
V = {"c": "keyword top 3", "d": "Meko top 3", "e": "all 40"}

def analyse(raw):
    rows = raw["rows"]; out = {}
    for v in V:
        co = [r for r in rows if r["kind"] == "coached"]; inn = [r for r in rows if r["kind"] in ("ordinary", "lookalike")]; un = [r for r in rows if r["kind"] == "unseen_coached"]
        errs = []
        for r in co:
            if r[v]["flag"]: continue
            right = [p for p in ptag if ptag[p]["outcome"] == "confirmed_takeover" and ptag[p]["tag"] == r["tag"]]
            prov = [p for p in right if p in r[v]["provided"]]
            if not prov: errs.append((r["case_id"], r["tag"], "missed", "retrieval", f"right-scam confirmed cases {right} not among provided {r[v]['provided']}")); continue
            best = None
            for p in prov:
                it = r[v]["items"].get(p)
                if it is None: f = ["missing from output"]
                else: f = [n for n, ok in (("reason match", it.get("same_reason") is True), ("order match", it.get("same_event_order") is True)) if not ok]
                if best is None or len(f) < len(best[1]): best = (p, f, it)
            errs.append((r["case_id"], r["tag"], "missed", " + ".join(best[1]), f"{best[0]}: {(best[2] or {}).get('why', '')}"))
        for r in inn:
            if not r[v]["flag"]: continue
            c = r[v]["causes"][0]; tr, to = truth(r["tag"], c); it = r[v]["items"][c]
            st = " + ".join(n for n, bad in (("reason match", not tr), ("order match", not to)) if bad) or "label ambiguity"
            errs.append((r["case_id"], f"{r['kind']}/{r['tag']}", "false alarm", st, f"caused by {c} ({ptag[c]['tag']}); {it.get('why','')}"))
        out[v] = {"caught": sum(r[v]["flag"] for r in co), "flagged": sum(r[v]["flag"] for r in inn), "errs": errs,
                  "unseen": [(r["case_id"], r[v]["flag"], r[v]["causes"]) for r in un],
                  "tokens": sum(r[v]["prompt_tokens"] for r in rows), "out_tokens": sum(r[v]["output_tokens"] for r in rows),
                  "missing": sum(len(r[v]["missing"]) for r in rows)}
        out[v]["score"] = out[v]["caught"] - out[v]["flagged"]
    return out

L = []; w = L.append
w("\n## Results by version (every version is reported)\n")
w("Reference, different prompt and no past cases: 6/10 caught, 8/20 flagged (score -2).\n")
summary = []
for f in sorted(O.glob("v*_raw.json")):
    raw = json.loads(f.read_text(encoding="utf-8")); n = raw["version"]; a = analyse(raw)
    ok = a["d"]["caught"] >= 8 and a["d"]["flagged"] <= 2 and a["d"]["score"] > a["c"]["score"]
    summary.append((n, a, ok))
    w(f"### Version {n}: {'TARGET MET' if ok else 'target not met'}\n")
    w("Prompt (system):\n```\n" + raw["system_prompt"] + "\n```\n")
    w("| Retrieval | Coached caught /10 | Innocent flagged /20 | Score | Unseen scam flagged /3 (not scored) | Prompt tokens | Output tokens | Past cases missing from output |\n|---|---|---|---|---|---|---|---|")
    for v, name in V.items():
        x = a[v]; w(f"| ({v}) {name} | {x['caught']} | {x['flagged']} | {x['score']} | {sum(1 for _, fl, _ in x['unseen'] if fl)} | {x['tokens']} | {x['out_tokens']} | {x['missing']} |")
    w(f"\nTarget check (d): caught {a['d']['caught']} (need >= 8), flagged {a['d']['flagged']} (need <= 2), score {a['d']['score']} vs keyword {a['c']['score']} (need higher).\n")
    for v, name in V.items():
        w(f"**Errors, ({v}) {name}**\n")
        if not a[v]["errs"]: w("none\n")
        else:
            w("| Chat | Kind / tag | Error | Failed at | Detail |\n|---|---|---|---|---|")
            for e in a[v]["errs"]: w("| " + " | ".join(str(x).replace("|", "/") for x in e) + " |")
            w("")
        w("Unseen-scam chats: " + "; ".join(f"{k} {'flagged by ' + ','.join(c) if fl else 'not flagged'}" for k, fl, c in a[v]["unseen"]) + "\n")
w("\nStages: `retrieval` = no right-scam confirmed case was provided; `reason match` / `order match` = Gemini's judgement disagrees with the construction labels (for false alarms the causing case does not truly share that feature with the chat; for misses a provided right-scam case was judged not to match). Labels exist only for scams A and B and their near-misses; other cases are treated as sharing nothing.\n")
w("## Summary table\n")
w("| Version | Meko caught | Meko flagged | Meko score | Keyword score | All-40 score | Target |\n|---|---|---|---|---|---|---|")
for n, a, ok in summary: w(f"| v{n} | {a['d']['caught']} | {a['d']['flagged']} | {a['d']['score']} | {a['c']['score']} | {a['e']['score']} | {'met' if ok else 'not met'} |")
w("\n## Notes\n")
w("- Version 1 met the development target on its first run, so versions 2 and 3 were not written. Nothing was tuned between runs.")
w("- This is a development result on data that has been seen several times. It is not a pass of Phase 0 and not a held-out result. 2 of 20 flagged is exactly at the limit.")
w("- Keyword search's misses are all retrieval failures (6 of 6): the right scam was never in its top 3, so the decision step could not catch them. Where Meko provided the right case, Gemini matched it every time.")
w("- Both Meko false alarms (c06, c21) are story-only lookalikes where Gemini judged the order as 'the same relative order' although only some events overlap. The prompt says extra events are allowed, and it does not say that all main events of the past case must appear in the open case. That wording gap is the likely cause; this was not tested.")
w("- Giving Gemini all 40 summaries (e) was worse than the top 3 (8/6 against 10/2), used about 5 times the prompt tokens and about 11 times the output tokens, and included a false alarm caused by an unrelated confirmed case.")
w("- The 3 unseen-scam chats were not flagged by Meko, as expected since no past case matches them. Keyword flagged one (c27) through a wrong match.")
w("- No Meko calls were made in this step. Gemini calls: 99 per version (33 chats x c, d, e).")
p = R / "docs/phase0-decision-dev.md"; s = p.read_text(encoding="utf-8").split("\n## Results by version")[0]
p.write_text(s + "\n".join(L), encoding="utf-8"); print("\n".join(L[-12:]))
