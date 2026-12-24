# Final test protocol (amended for the global set; freeze tag `frozen-final`)

Status: protocol. Nothing has been scored. Phase 0 stays recorded as FAIL (`docs/phase0-results.md`).
The 33 Phase 0 chats are development data.

## Amendment: the global set replaces the held-out set

- Chats are `data/global/chats` (66 chats, en, es, fr, zh). Memory is all 80 cases in `data/global/past`.
  `data/final` is retired and was never scored.
- The v2 decision code was committed (`dc93e1a`) before any held-out data existed (`247ba64`, then the global
  set `0319e4b`). The global set is the same cases rewritten in new languages. The session that wrote them could
  see `CLAUDE.md`, including the design. So the set is not blind to the design.
- Two text fixes were made before the run: `c40` "je suis passée" became "je suis passé", and `c46`
  "Simón." became "Sí.". The global leak check was rerun and passes (`eval/global_leak_check_output.txt`).
- "All cases" means all 80 past cases. The best simple rule from the global leak check (20 of 20 coached caught,
  10 of 40 innocent flagged) is reported as a reference, not a baseline to beat.
- 3 variant chats and 3 unseen-scam chats are reported separately and are never in any score.
- The pass rule, prompts, summarizer, order rule and top 3 are unchanged from `frozen-v2`.

## What is frozen

| Part | Choice |
|---|---|
| Model | `gemini-2.5-flash`, temperature 0, for every Gemini call |
| Summarizer | the existing prompt in `src/nextcall/summarize.py`, applied to every case |
| Past memory | all 80 cases in `data/global/past`: English summary + outcome + resolution note, one Meko memory each, in a FRESH datapack. If `datapack_create` fails the run stops; the default datapack is not used |
| Retrieval | top 3 only. Meko `memory_search`, and BM25 keyword search over the same texts. Query = the open case's summary |
| Decision (v2) | Gemini returns `same_reason` and `why` for each retrieved past summary (`src/nextcall/compare.py`, version 2, outcomes hidden). Code checks event order from raw events (`src/nextcall/order.py`: keep sim_change, device_registered, password_reset, limit_increase, payee_added, oldest first; all of the past case's kept events must appear in the open case in that sequence; extra events allowed; fewer than 3 kept events never matches). Code flags only if a confirmed past case matches on reason and order |
| Run script | `scripts/12_final.py`. Each chat is saved when it finishes so a crash can resume. Chat labels are read only after all 66 outputs are saved |

File fingerprints (first 16 hex of SHA-256 of the working-copy bytes). Compared with `frozen-v2`: `summarize.py`,
`compare.py`, `order.py`, `gemini.py` and the BM25 library still match. `casetext.py` changed (Spanish, French
and Chinese added to `LANG`). `12_final.py` is new.

| File | SHA-256 (16) |
|---|---|
| `src/nextcall/summarize.py` | `c8f4d29c0731f493` |
| `src/nextcall/compare.py` | `0ceba72739eed7b8` |
| `src/nextcall/order.py` | `ccfe8dca8f00fba8` |
| `src/nextcall/gemini.py` | `661fd933e79b79e6` |
| `src/nextcall/casetext.py` | `bdc256cd4757d111` |
| `scripts/04_run_phase0_lib.py` | `6c13eb2e8dfb01c9` |
| `scripts/12_final.py` | `82e158de36e6854b` |

## Versions compared, all on the same 66 chats

| | What it gets | Used for pass? |
|---|---|---|
| No memory | the OLD no-memory prompt (`gemini.SYSTEM`, `gemini.user_prompt` with no past cases) on the full open-case text | yes |
| Keyword | summary of the open case, BM25 top 3 past summaries, v2 decision | yes |
| Meko | summary of the open case, Meko top 3 past summaries, v2 decision | yes (the system under test) |
| All cases | summary of the open case, all 80 past summaries, v2 decision | reported, not a pass rule |

Report prompt and output tokens for each version (decision step only). Report summarizer tokens once,
separately, because Keyword, Meko and All cases share the same summaries. No memory does not use summaries.

## Pass rule (unchanged)

Score = coached caught minus innocent flagged, over the 20 coached and 40 innocent (ordinary + lookalike) chats.

PASS only if Meko:
- catches at least 16 of 20 coached,
- flags at most 4 of 40 innocent,
- scores at least 6 above No memory,
- scores above Keyword.

All cases is compared but is not part of the pass rule. If Meko fails, stop and report.

## Rules for the run

- Run once. No change to any prompt, rule, threshold, file above or chat after seeing any score.
- Mechanics are tested only on the 4 debug chats in `data/phase0/debug`, against the existing development datapack.
- Meko needs 66 searches (under the 100 limit). Raw outputs, Meko top 3 ids and scores, and call counts are saved.
- Report: pass or fail for each rule; the full table with tokens; results per language; how often the right
  scam reached the top 3, same-language and cross-language; every miss and false alarm and whether retrieval,
  reason or order caused it; all deviations and limits.

## Known limits, stated before the test

- The order rule was chosen after seeing v1 on the 33 development chats.
- A past case with fewer than 3 kept events can never match, so lessons from such cases are unusable.
- The global set is a rewrite of the same cases in new languages, written by a session that could see the design.
  A pass shows the pipeline survives new languages and wording. It does not show it survives new scams.
