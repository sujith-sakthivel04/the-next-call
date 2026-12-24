"""Writes eval/review_chats.md: every chat with its label, for human review only."""
import json
from pathlib import Path
R = Path(__file__).resolve().parents[1]
lab = json.loads((R/"eval/phase0_labels.json").read_text(encoding="utf-8"))
out = ["# Phase 0 chats for review (labels shown; agents never see these)\n"]
for kind in ("coached","ordinary","lookalike","unseen_coached"):
    out.append(f"\n## {kind}\n")
    for cid in sorted(k for k,v in lab.items() if v["kind"]==kind):
        d = json.loads((R/f"data/phase0/chats/{cid}.json").read_text(encoding="utf-8"))
        out.append(f"### {cid}  [{lab[cid]['tag']}]  lang={d['language_hint']}")
        out.append("Events (oldest first): " + " > ".join(f"{e['type']}(-{e['minutes_before_chat']}m)" for e in sorted(d["events"], key=lambda e:-e["minutes_before_chat"])))
        for t in d["chat"]: out.append(f"- **{t['speaker']}** (+{t['delay_s']}s): {t['text']}")
        out.append("")
(R/"eval/review_chats.md").write_text("\n".join(out), encoding="utf-8")
