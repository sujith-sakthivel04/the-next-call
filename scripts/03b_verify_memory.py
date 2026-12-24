"""Confirm all 40 past cases are stored and retrievable. Read-only; never re-adds.
(1) memory_get_all lists 40 distinct past ids. (2) Each case's own text, without outcome, finds it in Meko's top 3."""
import asyncio, json, sys
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nextcall import meko, casetext

H = {"Authorization": f"Bearer {meko.KEY}"}
PAST = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((meko.ROOT / "data/phase0/past").glob("*.json"))]
DP = json.loads((meko.ROOT / "data/phase0/meko_datapack.json").read_text(encoding="utf-8"))["datapack_id"]

def parse(r):
    t = "".join(c.text for c in r.content if getattr(c, "text", None))
    try: return json.loads(t)
    except Exception: return t

async def main():
    async with meko.session(H) as s:
        cid = parse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_verifier", "title": "verify", "datapack_id": DP}))["id"]
        ma = parse(await meko.call(s, "memory_get_all", {"conversation_id": cid, "datapack_id": DP, "page_size": 100}))
        texts = [m["data"] for m in ma["memories"]]
        have = {d["case_id"] for d in PAST for t in texts if f"Past case {d['case_id']}." in t}
        print(f"get_all: total={ma['total']} distinct past ids found={len(have)} missing={sorted({d['case_id'] for d in PAST}-have)}")
        found = 0; rows = []
        for d in PAST:
            q = casetext.open_case(d)
            r = parse(await meko.call(s, "memory_search", {"query": q, "conversation_id": cid, "datapack_id": DP, "limit": 3, "agent_id": "nextcall_verifier"}))
            hits = r.get("results", []) if isinstance(r, dict) else []
            ids = [next((x["case_id"] for x in PAST if f"Past case {x['case_id']}." in h.get("memory", "")), "?") for h in hits]
            ok = d["case_id"] in ids; found += ok
            rows.append((d["case_id"], ids, ok))
        for r in rows: print(r)
        print(f"self-retrieval in top 3: {found}/40")
asyncio.run(main())
