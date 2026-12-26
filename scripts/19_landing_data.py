"""The data behind the landing page, taken from the saved answers of the final test. No Gemini or Meko calls.

    python scripts/19_landing_data.py

Writes frontend/src/landing/data.json and stops if any count differs from docs/final-results.md.
replies: [language, what they said, in English, robbed, then flagged by: no memory, keyword search, Meko, then the scam]
clues: [robbed, flagged by order alone, by reason alone, by both], worked out after the results were known."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from nextcall.order import order_matches   # noqa: E402

OUT = ROOT / "frontend/src/landing/data.json"
KINDS = ("coached", "ordinary", "lookalike")   # the 60 main chats; the 6 new or changed scams are told in words
QUESTION = ("new phone", "nouveau téléphone", "teléfono nuevo", "nuevo teléfono", "新手机")

# Translated for the page only. The test never saw these.
ENGLISH = {
    "c01": "Yes, my son brought it back from Singapore. I changed the SIM card too while I was at it.",
    "c03": "Yes. The other one stopped getting updates and the bank app wouldn’t even open.",
    "c06": "Yes, my daughter sent it to me from abroad.",
    "c07": "Yes. The battery on the last one swelled up, the cover was even coming off.",
    "c08": "Yes. I dropped the old one and the screen was smashed to bits, so I got a OnePlus.",
    "c12": "Yes, my company gave one to everybody for its anniversary.",
    "c13": "Yes, the old one’s battery was swelling dangerously, so I threw it out.",
    "c15": "Yes, I took advantage of Black Friday.",
    "c18": "Yes. My phone was stolen on the train and I had to get a new SIM and handset again.",
    "c19": "Yes. The other one’s battery had swollen and the back was lifting. So I got a Redmi.",
    "c22": "Yes. My last phone was so old that the apps no longer worked.",
    "c23": "Yes, I’ve had it about fifteen days, I got it on offer online.",
    "c24": "Yes, it’s new. The other one got as hot as a griddle whenever I charged it, it scared me.",
    "c25": "Yes, the other was five years old and no longer compatible with anything, so I changed.",
    "c26": "Yes. The old one was really dated, nothing would install on it any more.",
    "c28": "Yes, the last one kept overheating and shutting down, so I replaced it.",
    "c29": "Yes. Updates had stopped on the old one and the bank app refused to open, so I changed.",
    "c31": "Yes, it’s new. The last one got so hot you couldn’t hold it any more.",
    "c33": "Yes, the old phone ran out of storage, it was all photos.",
    "c34": "Yes. The old one got frighteningly hot when charging and the battery bulged, so I replaced it to be safe.",
    "c35": "Yes, the old phone’s system was too outdated, your new version just wouldn’t install.",
    "c36": "Yes. The last one got so hot in my pocket that I gave up.",
    "c39": "Yes, my dad passed me his.",
    "c40": "Yes, the old one kept crashing, so I moved to an Oppo with a trade-in.",
    "c41": "Yes. The old phone’s battery bulged, so I switched to an OPPO.",
    "c42": "Yes, it’s new. The one before was a very old model, no app would run on it.",
    "c45": "Yes, I got a raise at work so I bought a new one.",
    "c46": "Yes. The last one was very behind, the apps even dropped support for it.",
    "c49": "Yes. The old one stopped getting system updates, so I just switched to a vivo.",
    "c50": "Yes, my sister made me buy it.",
    "c51": "Yes, I got it in the end-of-year sales.",
    "c52": "Yes. The last one was too old, it said mobile banking was no longer supported. My son took me to the shop.",
    "c54": "Yes, my old Android was stuck on a version your app no longer accepted, so I finally decided.",
    "c55": "Mm, my daughter bought it for me with her first pay.",
    "c57": "Yes, I’ve used it for two months, the last one’s camera was bad.",
    "c59": "Yes, the old model could never update the app, so I got a new one.",
    "c60": "Yes. The last one got terribly hot and the battery bulged. My nephew bought me another at the market.",
    "c62": "Yes, I lost the old one somewhere on the bus.",
    "c64": "Yes, for fifteen days now, a present from my brother.",
    "c66": "Yes, the other one’s battery swelled and everything lifted, now I have a Samsung.",
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


LABELS = read(ROOT / "eval/global_labels.json")
CHATS = {c["case_id"]: c for c in map(read, (ROOT / "data/global/chats").glob("*.json"))}
PAST = {c["case_id"]: c for c in map(read, (ROOT / "data/global/past").glob("*.json"))}
RUNS = {r["case_id"]: r for r in map(read, (ROOT / "data/global/runs/chats").glob("*.json"))}
CONFIRMED = [i for i, p in PAST.items() if p["outcome"] == "confirmed_takeover"]


def reply(i):
    """What the customer said right after being asked about the new phone, or None if nobody asked."""
    chat = CHATS[i]["chat"]
    for n, message in enumerate(chat):
        if message["speaker"] == "agent" and any(q in message["text"].lower() for q in QUESTION):
            return chat[n + 1]["text"]
    return None


def scam(i):
    """Which group a line is drawn in. c40 is the one innocent customer Meko flagged, for scam D."""
    if LABELS[i]["tag"] == "scam_C":
        return 1
    return 2 if LABELS[i]["tag"] == "scam_D" or i == "c40" else 0


def totals(rows, robbed, columns):
    return [(sum(r[c] for r in rows if r[robbed]), sum(r[c] for r in rows if not r[robbed])) for c in columns]


def check(name, got, want):
    if got != want:
        sys.exit(f"{name}: got {got}, expected {want}. Nothing was written.")


def main():
    main_chats = [i for i in sorted(CHATS) if LABELS[i]["kind"] in KINDS]
    replies, clues = [], []
    for i in main_chats:
        robbed = int(LABELS[i]["kind"] == "coached")
        flags = [int(RUNS[i][method]["flag"]) for method in ("nomem", "c", "d")]
        said = reply(i)
        if said is None:
            check(f"{i} was never asked, so nothing should flag it", flags, [0, 0, 0])
        else:
            language = CHATS[i]["language_hint"]
            check(f"{i} has a translation", i in ENGLISH, language != "en")
            replies.append([language, said, ENGLISH.get(i, ""), robbed, *flags, scam(i)])
        items = RUNS[i]["d"]["items"]
        order = any(order_matches(CHATS[i]["events"], PAST[p]["events"]) for p in CONFIRMED)
        reason = any(answer["same_reason"] is True and p in CONFIRMED for p, answer in items.items())
        clues.append([robbed, int(order), int(reason), flags[2]])

    check("replies", len(replies), 54)
    check("caught and wrongly flagged", totals(replies, 3, (4, 5, 6)), [(18, 18), (11, 0), (20, 1)])
    check("order, reason, both", totals(clues, 0, (1, 2, 3)), [(20, 14), (20, 11), (20, 1)])

    lines = lambda rows: ",\n".join("    " + json.dumps(r, ensure_ascii=False) for r in rows)   # noqa: E731
    OUT.write_text(f'{{\n  "replies": [\n{lines(replies)}\n  ],\n  "clues": [\n{lines(clues)}\n  ]\n}}\n', encoding="utf-8")
    print(f"{len(replies)} replies and {len(clues)} calls written to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
