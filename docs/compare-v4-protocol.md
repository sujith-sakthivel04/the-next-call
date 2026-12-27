# Comparison v4: protocol

Written and committed before any Gemini call of version 4.

**v4 was designed after seeing the v3 results** (`compare-v3-results.md`), and after v2's two false flags on the
v3 development cases (d01, d16) and Daniel's false flag. It is not an independent design.

## What v4 does

1. **v2 exactly as it is**: same prompt (`compare.SYSTEM[2]`), full summaries, order checked in code. A v2
   comparison with no answer does not flag, as before; it is listed.
2. **One extra question, only when v2 would flag**, about the open case's `reason_only` text:

```
You read a short text about a bank customer and a new phone.

Copy the exact words from the text that state why the customer needed or got the new phone. Having, using or buying a new phone is not itself a reason. If the text states no reason, return null. Judge only what is written; never add a reason that is not stated.

Reply with JSON only: {"reason": "<words copied exactly from the text>"} or {"reason": null}

TEXT
<reason_only text>
```

3. The copied words are checked with `compare.copied_from`.
   - `null`, or no reason text left: `monitor`
   - valid copied words: `ask_another_question`
   - unusable answer (not JSON, no `reason` field, or words that are not in the text): `human_review`

The run script and, later, the app call the same function, `compare.judge_v4`. The app is not changed yet.
Temperature 0, model from `GEMINI_MODEL` (default `gemini-3.5-flash-lite`).

## The 40 new cases (`data/dev_v4`)

10 each in English, Spanish, French and Chinese: 16 coached, 12 innocent with no reason and a matching event
order, 8 innocent with a different reason and a matching order, 4 innocent with a similar reason and a
different order. Past cases are fixed in `data/dev_v4/pairs.json` (both confirmed cases of the story and one
cleared case). Labels are in `data/dev_v4_labels`, read only by the scoring script. Ids are shuffled.
Coached and innocent openings all name what the payment is for; half of each are urgent; half put the payment
first; half have a transfer attempt and half a login.

## Pass rule

**40 new cases:** at least 14 of 16 coached caught, at most 2 of 24 innocent flagged (`human_review` counts as
flagged), at most 2 unusable answers.

**Then:** tag `frozen-v4` and run a regression check after the final test on the 66 global chats, adding only
the extra question to the saved v2 answers: at least 19 of 20 caught, at most 2 of 40 flagged.

**Then:** run Elena and Daniel (saved summaries and saved top 3, with v2 run again) and report them whatever
the result.

If a stage fails, stop: no prompt edits, no reruns. A run stopped by quota continues from the saved answers.

## Limits of these checks

- The 40 cases were written by the same author as the prompt, who had seen the earlier failures. They are
  development cases, not an independent test.
- v4 can only remove v2's flags or turn them into `human_review`. On the global chats v2 flagged 1 of 40
  innocent, so the flag limit cannot be exceeded there:
  the regression check really only tests that no coached case is lost.
- The 4 similar-reason cases are settled by the code's order check before Gemini's answer matters.

## Expected Gemini calls (no Meko calls)

| Step | Calls |
|---|---|
| Summaries of the 40 new cases | 40 |
| v2 on the 40 | 40 |
| Extra question, only where v2 flags | about 22, at most 36 (v2 cannot flag the 4 different-order cases) |
| Regression check: saved v2 flags 21 of 66 chats | 21 |
| Elena and Daniel | 4 (2 v2, up to 2 extra) |
| **Total** | **about 127, at most 141** (about 102, at most 116, up to the gate) |
