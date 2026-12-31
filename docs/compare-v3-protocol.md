# Comparison v3: protocol

Written and committed before any Gemini call of version 3. Versions 1 and 2 and all earlier results are unchanged.

## What v3 does

1. **Input.** Code removes from each saved summary every sentence that contains one of that case's own event
   type names (`compare.reason_only`). Only what is left goes to Gemini. Nothing left = failed comparison.
2. **Prompt.** `compare.SYSTEM[3]`, temperature 0, model from `GEMINI_MODEL` (default `gemini-3.5-flash-lite`).
3. **Code checks** (`compare.check_v3`). A comparison fails if the answer is missing, incomplete or repeated,
   if copied words are not in the text they came from, or if `same_reason` is not true or false.
   Copied words are compared ignoring capital letters, repeated spaces, curly versus straight quotes and
   apostrophes, and punctuation at the very start or end (`compare.copied_from`). The words themselves must all
   match, whole and in the same order. A `case_id` returned with its square brackets is accepted.
   If either copied reason is null, `same_reason` is false whatever Gemini says.
4. **Order** is checked by the same code as before (`order.order_matches`).
5. **Decision** (`compare.decide_v3`). `ask_another_question` if a confirmed past case matches on reason and
   order. Otherwise `human_review` if a failed comparison could change that: its past case is confirmed and its
   event order matches. Otherwise `monitor`. No past case at all: `human_review`.

The run script and, later, the app call the same function, `compare.judge_v3`.

## Changes made before any v3 call

The first committed version (`7ec14f4`) wanted an exact copy of the words and the exact `case_id`, and sent a
case to `human_review` on any failed comparison. Both rules above replaced those before any Gemini or Meko
call of v3 was made. Nothing had been run or scored.

## How cases are counted

- A coached case is **caught** only on `ask_another_question`. `human_review` is not a catch.
- An innocent case is **flagged** on `ask_another_question` or on `human_review`.
- A **failed comparison** is one open case against one past case. Every one is counted and listed, whether or
  not it changed a result.

## Cases and past cases (fixed)

- The 33 Phase 0 chats with their saved summaries and saved Meko top 3 (`data/v3/phase0_top3.json`).
  The 3 unseen-scam chats are reported, not counted.
- 20 new cases in `data/dev_v3` (5 each in English, Spanish, French, Chinese; 8 coached, 12 innocent).
  Their past cases are fixed in `data/dev_v3/pairs.json`: both confirmed cases of the scam and one cleared
  case with the same event order. Labels are in `data/dev_v3_labels`, read only by the scoring script.
- Their summaries use the tested summary prompt, unchanged.
- These 20 cases were written by the same author as the prompt, after the earlier failures were known.
  They are development cases, not an independent test.
- In the 20 new chats, coached customers sound urgent and vague about the payment while innocent ones name a
  purpose. Gemini compares only the reason text, so this should not help it here, but **these 20 chats must
  not be used to test the whole app.**

## Pass rule (all must pass)

- Phase 0: at least 9 of 10 coached caught and at most 1 of 20 innocent flagged.
- 20 new cases: at least 7 of 8 coached caught and at most 1 of 12 innocent flagged.
- At most 3 failed comparisons in total across those two sets.

v2 also runs on the 20 new cases, for comparison only.

## Order of work

1. `14_v3_run.py gate`, then `15_v3_score.py gate`.
2. If it passes: tag `frozen-v3`, then `14_v3_run.py regression` and `15_v3_score.py regression`. This is
   **a regression check after the final test**, not a new final test. It uses the saved summaries and saved
   top 3 of the 66 global chats and must catch at least 19 of 20 and flag at most 2 of 40.
3. Only after that: `14_v3_run.py demo` (Elena and Daniel, saved summaries and saved top 3).

If any gate fails: stop and show every wrong case. The prompt is not edited and nothing is rerun.
A run stopped by quota continues from the saved answers; a saved answer is never asked again.

## Expected calls

| Step | Gemini calls |
|---|---|
| Summaries of the 20 new cases | 20 |
| v3 on Phase 0 | 33 |
| v3 on the new cases | 20 |
| v2 on the new cases | 20 |
| Regression check (only if the gate passes) | 66 |
| Elena and Daniel (only if that passes) | 2 |
| **Total** | **161** (93 up to the gate) |

No Meko calls.
