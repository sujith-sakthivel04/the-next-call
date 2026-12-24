NOTES[1] = [
    "- Version 1 met the development target on its first run, so versions 2 and 3 were not written. Nothing was tuned between runs.",
    "- This is a development result on data that has been seen several times. It is not a pass of Phase 0 and not a held-out result. 2 of 20 flagged is exactly at the limit.",
    "- Keyword search's misses are all retrieval failures (6 of 6): the right scam was never in its top 3, so the decision step could not catch them. Where Meko provided the right case, Gemini matched it every time.",
    "- Both Meko false alarms (c06, c21) are story-only lookalikes where Gemini judged the order as 'the same relative order' although only some events overlap. The prompt says extra events are allowed, and it does not say that all main events of the past case must appear in the open case. That wording gap is the likely cause; this was not tested.",
    "- Giving Gemini all 40 summaries (e) was worse than the top 3 (8/6 against 10/2), used about 5 times the prompt tokens and about 11 times the output tokens, and included a false alarm caused by an unrelated confirmed case.",
    "- The 3 unseen-scam chats were not flagged by Meko, as expected since no past case matches them. Keyword flagged one (c27) through a wrong match.",
    "- No Meko calls were made in this step. Gemini calls: 99 per version (33 chats x c, d, e)."
]
