# Phase 0 retrieval-only experiment

Phase 0 stays recorded as FAIL (`docs/phase0-results.md`). The 33 chats are now development data.
This experiment tests retrieval only. It does not run the fraud decision step.

## Protocol (frozen and committed before the run)

1. One summarizer prompt (`src/nextcall/summarize.py`), Gemini `gemini-2.5-flash`, temperature 0.
   Input: one case's events and chat. Output: 2 to 4 short English sentences with the reason given
   for the new phone and the order of events. It leaves out names, amounts and language. It does not
   mention scams or give example stories, and it never sees labels, outcomes or resolution notes.
2. Summarize all 40 past cases and 33 chats with that same prompt. Then append each past case's
   outcome and resolution note (already English).
3. Try a fresh Meko datapack. If that still fails, delete only the 40 old memories by their saved
   ids, confirm the datapack is empty, and load the 40 summaries.
4. Keyword search (BM25) and Meko, top 3 each, over the same summary texts. Query = the chat's summary.
5. For the 10 coached chats: how often the top 3 include a confirmed case from the right scam,
   split into the 6 chats that have a same-language right-scam case and the 4 that do not
   (c04, c17, c28, c31). Old result for comparison: 5/10 for both methods.
   Also: how many of the 99 results are same-language (old: Meko 96, keyword 93).

## Gate

Meko finds the right scam in at least 8 of 10 coached chats, including at least 3 of the 4
cross-language chats. Run once, whether it passes or not.
