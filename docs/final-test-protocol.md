# Final test protocol (frozen at tag `frozen-v2`)

Status: protocol only. The final test data has NOT been written. Phase 0 stays recorded as FAIL
(`docs/phase0-results.md`). The 33 chats are development data; nothing below is a result.

## What is frozen

| Part | Choice |
|---|---|
| Model | `gemini-2.5-flash`, temperature 0, for every Gemini call |
| Summarizer | the existing prompt in `src/nextcall/summarize.py`, applied to every case |
| Past memory | the existing 40 past cases: English summary + outcome + resolution note, one Meko memory each (datapack `078c2f45-19f7-4583-8434-a4fa9164e09c`) |
| Retrieval | top 3 only. Meko `memory_search`, and BM25 keyword search over the same texts. Query = the open case's summary |
| Decision (v2) | Gemini returns `same_reason` and `why` for each retrieved past summary (`src/nextcall/compare.py`, version 2, outcomes hidden). Code checks event order from raw events (`src/nextcall/order.py`: keep sim_change, device_registered, password_reset, limit_increase, payee_added, oldest first; all of the past case's kept events must appear in the open case in that sequence; extra events allowed; fewer than 3 kept events never matches). Code flags only if a confirmed past case matches on reason and order |

File fingerprints (first 16 hex of SHA-256 of the working-copy bytes at freeze):

| File | SHA-256 (16) |
|---|---|
| `src/nextcall/summarize.py` | `c8f4d29c0731f493` |
| `src/nextcall/compare.py` | `0ceba72739eed7b8` |
| `src/nextcall/order.py` | `ccfe8dca8f00fba8` |
| `src/nextcall/gemini.py` | `661fd933e79b79e6` |
| `src/nextcall/casetext.py` | `7b252a5a1ddb4cc0` |
| `scripts/04_run_phase0_lib.py` (BM25) | `6c13eb2e8dfb01c9` |

## Versions compared, all on the same final chats

| | What it gets | Used for pass? |
|---|---|---|
| No memory | the OLD no-memory prompt (`gemini.SYSTEM`, `gemini.user_prompt` with no past cases) on the full open-case text | yes |
| Keyword | summary of the open case, BM25 top 3 past summaries, v2 decision | yes |
| Meko | summary of the open case, Meko top 3 past summaries, v2 decision | yes (the system under test) |
| All cases | summary of the open case, all 40 past summaries, v2 decision | reported, not a pass rule |

Report prompt and output tokens for each version (decision step only). Report summarizer tokens once,
separately, because Keyword, Meko and All cases share the same summaries. No-memory does not use summaries.

## Pass rule

Score = coached caught minus innocent flagged. Final set: 20 coached and 40 innocent chats.

PASS only if Meko:
- catches at least 16 of 20 coached,
- flags at most 4 of 40 innocent,
- scores at least 6 above No memory,
- scores above Keyword.

All cases is compared but is not part of the pass rule. If Meko fails, stop and report.

## Rules for the run

- Run once. No change to any prompt, rule, threshold, file above or chat after seeing any score.
- Final chats are written after this freeze, labels live only in `eval/`, and the leak check
  (`eval/leak_check.py`) must pass before any scoring. For 20 coached and 40 innocent chats a rule leaks
  if it catches more than 12 of 20 coached while flagging 8 or fewer of 40 innocent (the earlier 6/10 and
  4/20 rule, scaled). Amounts overlap between coached and innocent cases.
- Ask before any run that needs more than 100 Meko searches. This run needs 60.
- Raw outputs, Meko results (top 3 ids and scores) and call counts are saved.
- Chats the pipeline was developed on (the 33) are excluded from the final set.

## Known limits, stated before the test

- The order rule was chosen after seeing v1 on the 33 chats, so v2's results on those chats are
  development results, not evidence.
- A past case with fewer than 3 kept events can never match, so lessons from such cases are unusable.
- Not yet decided, and not frozen here: the scam mix and the share of unseen-scam coached chats in the
  final set. These must be decided and written down before the final chats are written.
