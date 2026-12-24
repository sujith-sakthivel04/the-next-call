"""Phase 0 retrieval-only experiment. No fraud decision step. Run once with --run.
  --check : summarizer mechanics on the 4 debug chats only (no Meko, nothing scored)
  --run   : summarize 40 past + 33 chats, load 40 summaries into Meko, top-3 keyword and Meko, report metrics."""
import asyncio, json, re, sys, time
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from nextcall import meko, summarize
import importlib; run_mod = importlib.import_module("04_run_phase0_lib")  # BM25 helper

R = meko.ROOT; OUTD = R / "data/phase0/retrieval"
H = {"Authorization": f"Bearer {meko.KEY}"}
parse = run_mod.parse

def load(d): return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(d.glob("*.json"))}

def past_text(d, summ):
    outcome = "confirmed account takeover" if d["outcome"] == "confirmed_takeover" else "cleared, not a takeover"
    return f"Past case {d['case_id']}. Summary: {summ} Outcome: {outcome}. Resolution: {d['resolution_note']}"

def open_text(summ): return f"Open case. Summary: {summ}"


async def setup_datapack(s, cid):
    """Try a fresh datapack. If it fails, empty the 40 old memories (by saved id only) and reuse the default."""
    name = f"nextcall-phase0-summaries-{int(time.time())}"
    dp = parse(await meko.call(s, "datapack_create", {"name": name, "conversation_id": cid, "description": "Phase 0 retrieval experiment: 40 English summaries."}))
    print("datapack_create ->", json.dumps(dp)[:200])
    dpid = dp.get("id") or dp.get("datapack_id") if isinstance(dp, dict) else None
    if dpid: return dpid, False, 0
    old = json.loads((R / "data/phase0/meko_datapack.json").read_text(encoding="utf-8"))
    dpid = old["datapack_id"]; ids = [v[0][0] for v in old["add_results"].values()]
    deleted = 0
    for mid in ids:
        r = parse(await meko.call(s, "memory_delete_by_id", {"memory_id": mid, "conversation_id": cid, "agent_id": "nextcall_loader", "datapack_id": dpid}))
        deleted += "deleted" in json.dumps(r).lower()
    a = parse(await meko.call(s, "memory_get_all", {"conversation_id": cid, "datapack_id": dpid, "page_size": 100}))
    b = parse(await meko.call(s, "memory_get_all", {"conversation_id": cid, "datapack_id": dpid, "page_size": 100, "promoted": True}))
    print(f"old memories deleted by saved id: {deleted}/{len(ids)}; empty check total={a.get('total')} promoted={b.get('total')}")
    if a.get("total") != 0 or b.get("total") != 0: sys.exit("Datapack not empty after deleting the 40 old memories. Stopping.")
    return dpid, True, deleted


async def main_run():
    marker = OUTD / "RAN_ONCE.txt"
    if marker.exists(): sys.exit("Retrieval experiment already ran once. Not running again.")
    marker.write_text(time.strftime("%Y-%m-%d %H:%M:%S"), encoding="utf-8")
    past = load(R / "data/phase0/past"); chats = load(R / "data/phase0/chats")
    lab = json.loads((R / "eval/phase0_labels.json").read_text(encoding="utf-8"))
    ptag = json.loads((R / "eval/phase0_past_tags.json").read_text(encoding="utf-8"))
    l0 = sum(1 for _ in open(meko.LEDGER, encoding="utf-8"))
    # 1. summarize all 73 with the same prompt (inputs carry no outcome, note or label)
    summ = {}
    for k, d in {**past, **chats}.items():
        summ[k] = summarize.summarize(d); print("summarized", k, flush=True)
    (OUTD / "summaries_raw.json").write_text(json.dumps({"prompt": summarize.PROMPT, "model": summarize.gemini.MODEL, "summaries": summ}, ensure_ascii=False, indent=1), encoding="utf-8")
    PT = {k: past_text(past[k], summ[k]["text"]) for k in past}
    QT = {k: open_text(summ[k]["text"]) for k in chats}
    bm = run_mod.BM25(PT)
    rows = []
    async with meko.session(H) as s:
        c0 = parse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_loader", "title": "retrieval setup"}))["id"]
        dpid, fallback, deleted = await setup_datapack(s, c0)
        cid = parse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_loader", "title": "retrieval load", "datapack_id": dpid}))["id"]
        for k in sorted(PT):
            r = parse(await meko.call(s, "memory_add", {"text": PT[k], "conversation_id": cid, "agent_id": "nextcall_loader", "datapack_id": dpid}))
            ev = [x.get("event") for x in (r.get("results", []) if isinstance(r, dict) else [])]
            if ev != ["ADD"]: print("memory_add unexpected", k, ev)
        ma = parse(await meko.call(s, "memory_get_all", {"conversation_id": cid, "datapack_id": dpid, "page_size": 100}))
        have = {k for k in PT for m in ma["memories"] if f"Past case {k}." in m.get("data", "")}
        print(f"get_all total={ma['total']} distinct past ids={len(have)}")
        new_ids = {k: [m["id"] for m in ma["memories"] if f"Past case {k}." in m.get("data", "")] for k in PT}
        (OUTD / "meko_datapack_summaries.json").write_text(json.dumps({"datapack_id": dpid, "fallback_to_default": fallback, "old_deleted": deleted, "memory_ids": new_ids, "total": ma["total"]}, indent=1), encoding="utf-8")
        sq = parse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_review", "title": "retrieval search", "datapack_id": dpid}))["id"]
        for k in sorted(chats):
            q = QT[k]; kw = bm.top(q, 3)
            mr = parse(await meko.call(s, "memory_search", {"query": q, "conversation_id": sq, "datapack_id": dpid, "limit": 3, "agent_id": "nextcall_review"}))
            hits = mr.get("results", []) if isinstance(mr, dict) else []
            mk = [next((p for p in PT if f"Past case {p}." in h.get("memory", "")), None) for h in hits]
            rows.append({"case_id": k, "lang": chats[k]["language_hint"], "kind": lab[k]["kind"], "tag": lab[k]["tag"], "keyword_top3": kw, "meko_top3": mk, "meko_scores": [round(h.get("score", 0), 3) for h in hits], "query": q})
            print(k, "kw", kw, "meko", mk, flush=True)
    l1 = sum(1 for _ in open(meko.LEDGER, encoding="utf-8"))
    (OUTD / "retrieval_raw.json").write_text(json.dumps({"rows": rows, "past_texts": PT, "ledger_lines_added": l1 - l0}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("saved retrieval_raw.json")


def main_check():
    deb = load(R / "data/phase0/debug")
    for k, d in deb.items():
        print("---", k); print(summarize.summarize(d)["text"])


if len(sys.argv) > 1 and sys.argv[1] == "--check": main_check()
elif len(sys.argv) > 1 and sys.argv[1] == "--run": asyncio.run(main_run())
else: sys.exit("use --check or --run")
