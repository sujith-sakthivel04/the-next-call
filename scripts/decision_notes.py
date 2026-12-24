NOTES[1] = [
    "- Version 1 met the development target on its first run, so versions 2 and 3 were not written. Nothing was tuned between runs.",
    "- This is a development result on data that has been seen several times. It is not a pass of Phase 0 and not a held-out result. 2 of 20 flagged is exactly at the limit.",
    "- Keyword search's misses are all retrieval failures (6 of 6): the right scam was never in its top 3, so the decision step could not catch them. Where Meko provided the right case, Gemini matched it every time.",
    "- Both Meko false alarms (c06, c21) are story-only lookalikes where Gemini judged the order as 'the same relative order' although only some events overlap. The prompt says extra events are allowed, and it does not say that all main events of the past case must appear in the open case. That wording gap is the likely cause; this was not tested.",
    "- Giving Gemini all 40 summaries (e) was worse than the top 3 (8/6 against 10/2), used about 5 times the prompt tokens and about 11 times the output tokens, and included a false alarm caused by an unrelated confirmed case.",
    "- The 3 unseen-scam chats were not flagged by Meko, as expected since no past case matches them. Keyword flagged one (c27) through a wrong match.",
    "- No Meko calls were made in this step. Gemini calls: 99 per version (33 chats x c, d, e)."
]
NOTES[2] = [
    "- Development only, run once. The order rule was chosen after seeing v1, whose two Meko false alarms were order-match errors. The rule fixes exactly that failure, so v2 is not an independent test and a perfect score here is expected, not surprising.",
    "- Meko: 10/10 caught, 0/20 flagged, no errors. All-40 matched it (10 and 0), so on this data retrieval does not raise accuracy over giving Gemini everything; it cuts cost: about 11,500 prompt and 5,100 output tokens against about 64,700 and 54,000.",
    "- Keyword search still misses the same 6 coached chats, all retrieval failures, and has 0 false alarms.",
    "- The order rule needs at least 3 kept events in the past case. That means confirmed past cases with fewer than 3 kept events can never match: here the confirmed cases with 2 or fewer kept events (the D, F and G frauds) can never flag anything, so those lessons are unusable. A real scam whose events are fewer than three would be invisible to this rule.",
    "- The 3 unseen-scam chats were not flagged by any version, as expected.",
    "- The Gemini reason judgement alone was enough to separate the story-only lookalikes' reasons from scam reasons only because the order rule removed the cases where the reason matched but the order did not. Whether Gemini's reason matching is reliable on new wording is not tested here.",
    "- No Meko calls were made. Gemini calls: 99 (33 chats x c, d, e).",
]
