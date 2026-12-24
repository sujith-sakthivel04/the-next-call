# Phase 0 decision step: development on the 33 chats

Phase 0 stays recorded as FAIL (`docs/phase0-results.md`). The 33 chats are development data, so nothing
here is a final result.

## Design

- Reuse the saved summaries (`data/phase0/retrieval/summaries_raw.json`) and the saved top-3 lists
  (`retrieval_raw.json`). No new Meko calls. Search results for (c) keyword and (d) Meko are the same ones
  as in the retrieval experiment; (e) gives Gemini all 40 past summaries.
- Gemini gets the open case summary and the past case summaries, WITHOUT outcomes or resolution notes. For
  each past case it returns `same_reason`, `same_event_order` and a short `why`. Same reason means the same
  kind of explanation, not the same words. Same order means the main events occur in the same sequence;
  extra events are allowed. The prompt does not mention scams A, B or U or use examples from the data.
- Code decides: flag only if at least one CONFIRMED past case matches on both. The case and matches that
  caused each flag are saved.
- Same model (`gemini-2.5-flash`), prompt and temperature 0 for c, d and e.
- Reference: the old no-memory result, 6/10 caught and 8/20 flagged, used a different prompt.

## Development target (committed before the first run)

Meko (d) catches at least 8/10 coached, flags at most 2/20 innocent, and scores higher than keyword (c).
Score = coached caught minus innocent flagged, over the 30 chats. At most 3 prompt versions. Every version
is committed and reported, not just the best.
