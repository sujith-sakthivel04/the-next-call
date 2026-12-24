"""Phase 0 scoring harness. This is the only script that reads eval/ labels, and only to score.
  --debug : run the pipeline on the 4 throwaway chats (no labels, nothing scored)
  --score : run the 33 chats once. Refuses to run a second time (marker file).
Versions: b = Gemini no past cases, c = Gemini + keyword top 3, d = Gemini + Meko top 3, e = Gemini + all 40."""
import asyncio, json, math, re, subprocess, sys, time
from collections import Counter
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nextcall import meko, casetext, gemini

R = meko.ROOT
H = {"Authorization": f"Bearer {meko.KEY}"}
PAST = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((R / "data/phase0/past").glob("*.json"))]
PAST_TEXT = {d["case_id"]: casetext.past_case(d) for d in PAST}
DP = json.loads((R / "data/phase0/meko_datapack.json").read_text(encoding="utf-8"))["datapack_id"]
TOK = lambda s: re.findall(r"[^\s.,?!।'\"():;|\-]+", s.lower())


class BM25:
    def __init__(self, docs: dict[str, str], k1=1.5, b=0.75):
        self.ids = list(docs); self.tf = [Counter(TOK(docs[i])) for i in self.ids]
        self.len = [sum(t.values()) for t in self.tf]; self.avg = sum(self.len) / len(self.len); self.k1, self.b = k1, b
        df = Counter(w for t in self.tf for w in t); n = len(self.ids)
        self.idf = {w: math.log(1 + (n - c + .5) / (c + .5)) for w, c in df.items()}
    def top(self, q: str, k=3):
        qs = set(TOK(q)); sc = []
        for i, t in enumerate(self.tf):
            s = sum(self.idf.get(w, 0) * t[w] * (self.k1 + 1) / (t[w] + self.k1 * (1 - self.b + self.b * self.len[i] / self.avg)) for w in qs if w in t)
            sc.append((s, self.ids[i]))
        return [i for s, i in sorted(sc, key=lambda x: (-x[0], x[1]))[:k] if s > 0]


def parse(r):
    t = "".join(c.text for c in r.content if getattr(c, "text", None))
    try: return json.loads(t)
    except Exception: return t

def past_id(text): return next((i for i in PAST_TEXT if f"Past case {i}." in text), None)


def judge(case_text, past_ids, past_texts):
    """Run Gemini, parse JSON, validate quote and citations. Decision is kept either way; validity is recorded."""
    out = gemini.ask(gemini.user_prompt(case_text, past_texts))
    try: j = json.loads(out["text"])
    except Exception: j = {"recommendation": "monitor", "reason": "UNPARSEABLE", "cited_past_cases": [], "evidence_quote": ""}
    flag = j.get("recommendation") == "ask_another_question"
    src = " ".join([case_text] + (past_texts or []))
    norm = lambda s: re.sub(r"\s+", " ", s).strip()
    q = j.get("evidence_quote") or ""
    return {"flag": flag, "json": j, "quote_valid": (not q) or norm(q) in norm(src),
            "cited_valid": all(c in (past_ids or []) for c in (j.get("cited_past_cases") or [])),
            "prompt_tokens": out["prompt_tokens"], "output_tokens": out["output_tokens"], "thinking_tokens": out["thinking_tokens"], "raw": out["text"]}


async def run(case_files, outdir, meko_session):
    bm = BM25(PAST_TEXT); cid = None
    rows = []
    async with meko.session(H) as s:
        cid = parse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_review", "title": "phase0 run", "datapack_id": DP}))["id"]
        for f in case_files:
            d = json.loads(f.read_text(encoding="utf-8")); q = casetext.open_case(d)
            kw = bm.top(q, 3)
            mr = parse(await meko.call(s, "memory_search", {"query": q, "conversation_id": cid, "datapack_id": DP, "limit": 3, "agent_id": "nextcall_review"}))
            hits = mr.get("results", []) if isinstance(mr, dict) else []
            mk_ids = [past_id(h.get("memory", "")) for h in hits]; mk_txt = [h.get("memory", "") for h in hits]
            rec = {"case_id": d["case_id"], "lang": d["language_hint"], "keyword_top3": kw, "meko_top3": mk_ids,
                   "meko_scores": [round(h.get("score", 0), 3) for h in hits],
                   "b": judge(q, None, None),
                   "c": judge(q, kw, [PAST_TEXT[i] for i in kw]),
                   "d": judge(q, mk_ids, mk_txt),
                   "e": judge(q, list(PAST_TEXT), list(PAST_TEXT.values()))}
            rows.append(rec)
            print(d["case_id"], {v: rec[v]["flag"] for v in "bcde"}, "kw", kw, "meko", mk_ids, flush=True)
    return rows


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    runs = R / "data/phase0/runs"; runs.mkdir(parents=True, exist_ok=True)
    ledger0 = sum(1 for _ in open(meko.LEDGER, encoding="utf-8"))
    if mode == "--debug":
        rows = asyncio.run(run(sorted((R / "data/phase0/debug").glob("*.json")), None, None))
        (runs / "debug_raw.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
        for r in rows: print(json.dumps({k: r[k] for k in ("case_id", "b", "d")}, ensure_ascii=False)[:900])
        return
    if mode != "--score": sys.exit("use --debug or --score")
    marker = runs / "SCORED_ONCE.txt"
    if marker.exists(): sys.exit("Scoring already ran once. Not running again.")
    marker.write_text(time.strftime("%Y-%m-%d %H:%M:%S"), encoding="utf-8")
    lab = json.loads((R / "eval/phase0_labels.json").read_text(encoding="utf-8"))
    rows = asyncio.run(run(sorted((R / "data/phase0/chats").glob("*.json")), None, None))
    for r in rows: r["kind"] = lab[r["case_id"]]["kind"]; r["tag"] = lab[r["case_id"]]["tag"]
    ledger1 = sum(1 for _ in open(meko.LEDGER, encoding="utf-8"))
    (runs / "score_raw.json").write_text(json.dumps({"rows": rows, "ledger_lines_added": ledger1 - ledger0, "model": gemini.MODEL, "temperature": gemini.TEMPERATURE}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("saved", runs / "score_raw.json")

main()
