"""Final test run, built from the frozen code (summarize, compare v2, order, gemini, casetext, BM25).
  --debug : mechanics only, on the 4 debug chats, against the existing development datapack. Nothing scored.
  --run   : the final test on data/global. Summarize 80 past + 66 chats, load 80 into a FRESH Meko datapack
            (stops if datapack_create fails; never uses the default one), then per chat: no-memory, keyword top 3,
            Meko top 3, all 80. Each chat is saved when it finishes so a crash can resume. Labels are never read here.
Refuses to start again once the DONE marker exists."""
import asyncio, json, sys, time
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src")); sys.path.insert(0, str(Path(__file__).resolve().parent))
import importlib
from nextcall import meko, casetext, gemini, summarize, compare, order
lib = importlib.import_module("04_run_phase0_lib")

R = meko.ROOT; H = {"Authorization": f"Bearer {meko.KEY}"}
DEBUG = "--debug" in sys.argv
if "--run" not in sys.argv and not DEBUG: sys.exit("use --debug or --run")
CH = R / ("data/phase0/debug" if DEBUG else "data/global/chats")
PA = R / ("data/phase0/past" if DEBUG else "data/global/past")
OUT = R / ("data/global/runs_debug" if DEBUG else "data/global/runs"); (OUT / "chats").mkdir(parents=True, exist_ok=True)
DONE = OUT / "DONE.txt"
if DONE.exists(): sys.exit("Already completed once. Not running again.")
parse = lib.parse if hasattr(lib, "parse") else None

def jload(p): return json.loads(Path(p).read_text(encoding="utf-8"))
def jsave(p, o): Path(p).write_text(json.dumps(o, ensure_ascii=False, indent=1), encoding="utf-8")
def mparse(r):
    t = "".join(c.text for c in r.content if getattr(c, "text", None))
    try: return json.loads(t)
    except Exception: return t

def past_text(d, summ):
    oc = "confirmed account takeover" if d["outcome"] == "confirmed_takeover" else "cleared, not a takeover"
    return f"Past case {d['case_id']}. Summary: {summ} Outcome: {oc}. Resolution: {d['resolution_note']}"

past = {p.stem: jload(p) for p in sorted(PA.glob("*.json"))}
chats = {p.stem: jload(p) for p in sorted(CH.glob("*.json"))}
outcomes = {k: d["outcome"] for k, d in past.items()}


def summaries():
    f = OUT / "summaries.json"; S = jload(f) if f.exists() else {}
    if DEBUG and not S:
        S = {k: v for k, v in jload(R / "data/phase0/retrieval/summaries_raw.json")["summaries"].items() if k in past}   # cached development summaries
    for k, d in {**past, **chats}.items():
        if k in S: continue
        S[k] = summarize.summarize(d); jsave(f, S); print("summarized", k, flush=True)
    return S


async def datapack(s, cid0, PT):
    f = OUT / "datapack.json"
    if DEBUG: return jload(R / "data/phase0/retrieval/meko_datapack_summaries.json")["datapack_id"]
    st = jload(f) if f.exists() else {}
    if "datapack_id" not in st:
        dp = mparse(await meko.call(s, "datapack_create", {"name": f"nextcall-final-global-{int(time.time())}", "conversation_id": cid0, "description": "Final test: 80 English summaries of past cases."}))
        did = dp.get("id") or dp.get("datapack_id") if isinstance(dp, dict) else None
        if not did: sys.exit(f"datapack_create failed ({dp}). Stopping; the default datapack is not used.")
        st = {"datapack_id": did, "loaded": {}}; jsave(f, st); print("fresh datapack", did)
    did = st["datapack_id"]
    cid = mparse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_loader", "title": "final load", "datapack_id": did}))["id"]
    for k in sorted(PT):
        if k in st["loaded"]: continue
        r = mparse(await meko.call(s, "memory_add", {"text": PT[k], "conversation_id": cid, "agent_id": "nextcall_loader", "datapack_id": did}))
        ev = [x.get("event") for x in (r.get("results", []) if isinstance(r, dict) else [])]
        st["loaded"][k] = ev; jsave(f, st)
        if ev != ["ADD"]: print("memory_add unexpected", k, ev)
    ma = mparse(await meko.call(s, "memory_get_all", {"conversation_id": cid, "datapack_id": did, "page_size": 100}))
    have = {k for k in PT for m in ma.get("memories", []) if f"Past case {k}." in m.get("data", "")}
    st["verified_total"] = ma.get("total"); st["verified_distinct"] = len(have); jsave(f, st)
    print(f"get_all total={ma.get('total')} distinct past ids={len(have)}")
    if ma.get("total") != len(PT) or len(have) != len(PT): sys.exit("Not all past cases are in the datapack. Stopping before any search.")
    if "waited" not in st: time.sleep(15); st["waited"] = True; jsave(f, st)
    return did


def judge_nomem(full_text):
    out = gemini.ask(gemini.user_prompt(full_text, None))
    try: j = json.loads(out["text"])
    except Exception: j = {"recommendation": "monitor", "reason": "UNPARSEABLE"}
    return {"flag": j.get("recommendation") == "ask_another_question", "json": j, "prompt_tokens": out["prompt_tokens"], "output_tokens": out["output_tokens"], "raw": out["text"]}


def decide_with(k, ids, S):
    res = compare.compare(2, S[k], {p: S[p] for p in ids}); items = {}
    for p in ids:
        g = res["items"].get(p, {})
        items[p] = {"same_reason": g.get("same_reason"), "why": g.get("why", ""),
                    "same_event_order": order.order_matches(chats[k]["events"], past[p]["events"])}
    causes = [p for p, x in items.items() if outcomes[p] == "confirmed_takeover" and x["same_reason"] is True and x["same_event_order"]]
    return {"provided": ids, "flag": bool(causes), "causes": causes, "items": items, "raw": res["text"], "prompt_tokens": res["prompt_tokens"],
            "output_tokens": res["output_tokens"], "missing": [p for p in ids if p not in res["items"]]}


async def main():
    l0 = sum(1 for _ in open(meko.LEDGER, encoding="utf-8"))
    S = summaries()
    PT = {k: past_text(past[k], S[k]) for k in past}; bm = lib.BM25(PT)
    async with meko.session(H) as s:
        cid0 = mparse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_loader", "title": "final setup"}))["id"]
        did = await datapack(s, cid0, PT)
        sq = mparse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_review", "title": "final search", "datapack_id": did}))["id"]
        for k in sorted(chats):
            f = OUT / "chats" / f"{k}.json"
            if f.exists(): continue
            q = f"Open case. Summary: {S[k]['text']}"
            kw = bm.top(q, 3)
            hits = (lambda m: m.get("results", []) if isinstance(m, dict) else [])(mparse(await meko.call(s, "memory_search", {"query": q, "conversation_id": sq, "datapack_id": did, "limit": 3, "agent_id": "nextcall_review"})))
            mk = [next((p for p in PT if f"Past case {p}." in h.get("memory", "")), None) for h in hits]
            Ssum = {x: v["text"] for x, v in S.items()}
            rec = {"case_id": k, "lang": chats[k]["language_hint"], "meko_top3": mk, "meko_scores": [round(h.get("score", 0), 3) for h in hits], "keyword_top3": kw,
                   "nomem": judge_nomem(casetext.open_case(chats[k])),
                   "c": decide_with(k, kw, Ssum), "d": decide_with(k, [p for p in mk if p], Ssum), "e": decide_with(k, sorted(past), Ssum)}
            jsave(f, rec); print(k, {v: rec[v]["flag"] for v in "cde"}, "nomem", rec["nomem"]["flag"], flush=True)
    l1 = sum(1 for _ in open(meko.LEDGER, encoding="utf-8"))
    DONE.write_text(json.dumps({"finished": time.strftime("%Y-%m-%d %H:%M:%S"), "ledger_lines_added_this_invocation": l1 - l0, "chats": len(chats), "past": len(past), "datapack_id": did}), encoding="utf-8")
    print("DONE", len(chats), "chats")

asyncio.run(main())
