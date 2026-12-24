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

## Results (run once)

## Gate: PASS

- PASS: Meko finds the right scam in at least 8/10 coached (got 10/10)
- PASS: at least 3 of the 4 cross-language chats (got 4/4)

| | Right scam in top 3 (of 10) | Same-language chats (of 6) | Cross-language chats (of 4) | Same-language results (of 99) |
|---|---|---|---|---|
| Old keyword (full text) | 5 | 5 | 0 | 93 |
| Old Meko (full text) | 5 | 5 | 0 | 96 |
| New Keyword (summaries) | 4 | 4 | 0 | 33 of 99 |
| New Meko (summaries) | 10 | 6 | 4 | 36 of 99 |

Same-language results are counted as past cases whose chat language equals the open chat's language.

## Every coached chat

| Chat | Scam | Lang | Right-scam confirmed cases | Keyword top 3 | Keyword hit | Meko top 3 | Meko hit |
|---|---|---|---|---|---|---|---|
| c04 (cross-language chat) | scam_B | hi | p24 (en), p38 (ta) | p40, p02, p23 | no | p22, p24, p17 | yes |
| c07 | scam_B | en | p24 (en), p38 (ta) | p24, p38, p40 | yes | p22, p24, p17 | yes |
| c17 (cross-language chat) | scam_A | ta | p08 (hi), p18 (en) | p07, p10, p03 | no | p08, p18, p07 | yes |
| c20 | scam_B | ta | p24 (en), p38 (ta) | p35, p38, p24 | yes | p24, p38, p22 | yes |
| c24 | scam_B | en | p24 (en), p38 (ta) | p22, p38, p24 | yes | p24, p17, p38 | yes |
| c28 (cross-language chat) | scam_A | ta | p08 (hi), p18 (en) | p10, p07, p03 | no | p08, p18, p02 | yes |
| c29 | scam_A | en | p08 (hi), p18 (en) | p11, p19, p21 | no | p02, p07, p08 | yes |
| c31 (cross-language chat) | scam_B | hi | p24 (en), p38 (ta) | p35, p40, p22 | no | p24, p22, p35 | yes |
| c32 | scam_A | en | p08 (hi), p18 (en) | p10, p07, p03 | no | p18, p08, p10 | yes |
| c33 | scam_A | hi | p08 (hi), p18 (en) | p08, p18, p03 | yes | p08, p18, p02 | yes |

## Other chats (for context, not part of the gate)

| Chat | Kind / tag | Keyword top 3 | Meko top 3 |
|---|---|---|---|
| c01 | unseen_coached / scam_U | p05, p33, p34 | p22, p21, p18 |
| c02 | lookalike / order_B | p22, p21, p09 | p22, p24, p38 |
| c03 | unseen_coached / scam_U | p33, p38, p28 | p22, p38, p24 |
| c05 | ordinary / ordinary | p11, p19, p06 | p11, p29, p02 |
| c06 | lookalike / story_A | p10, p07, p08 | p08, p02, p07 |
| c08 | lookalike / order_A | p18, p19, p07 | p18, p24, p21 |
| c09 | ordinary / ordinary | p28, p03, p31 | p24, p31, p23 |
| c10 | lookalike / story_B | p22, p35, p38 | p24, p35, p38 |
| c11 | ordinary / ordinary | p19, p11, p36 | p11, p19, p10 |
| c12 | ordinary / ordinary | p22, p03, p17 | p24, p38, p31 |
| c13 | ordinary / ordinary | p07, p33, p10 | p24, p21, p15 |
| c14 | ordinary / ordinary | p19, p11, p36 | p11, p25, p10 |
| c15 | lookalike / story_A | p10, p18, p03 | p18, p08, p02 |
| c16 | ordinary / ordinary | p25, p10, p18 | p25, p24, p22 |
| c18 | lookalike / story_B | p13, p26, p17 | p22, p24, p38 |
| c19 | ordinary / ordinary | p39, p34, p01 | p31, p39, p01 |
| c21 | lookalike / story_B | p35, p17, p18 | p24, p17, p22 |
| c22 | lookalike / order_A | p16, p20, p08 | p36, p18, p09 |
| c23 | ordinary / ordinary | p11, p19, p30 | p19, p11, p18 |
| c25 | lookalike / order_A | p27, p23, p07 | p31, p20, p18 |
| c26 | ordinary / ordinary | p06, p13, p18 | p29, p31, p14 |
| c27 | unseen_coached / scam_U | p33, p16, p23 | p22, p24, p38 |
| c30 | lookalike / order_B | p07, p01, p38 | p24, p40, p38 |

## Context for the next step (not part of the gate)

- Keyword: 9 of 20 innocent chats (lookalike 7 of 10) have a confirmed scam A or B case in the top 3; 8 of 10 lookalikes also have a cleared near-miss in the top 3.
- Meko: 15 of 20 innocent chats (lookalike 10 of 10) have a confirmed scam A or B case in the top 3; 7 of 10 lookalikes also have a cleared near-miss in the top 3.
- So a confirmed A or B case in the top 3 is not enough on its own to flag a chat: any later decision step must also weigh the cleared near-misses. That step was not run.
- The summarizer prompt was written after seeing the earlier failure, and the 33 chats were used to see the failure, so this 10/10 is a development result, not a held-out one.

## Setup and call counts

- Fresh datapack: yes, `datapack_create` succeeded this time (id 078c2f45-19f7-4583-8434-a4fa9164e09c). 40 memories loaded, `memory_get_all` total 40.
- The 40 old full-text memories still sit in the default datapack, untouched, because the fresh datapack worked.
- Ledger lines added by this run: 151 (73 Gemini summaries, 40 `memory_add`, 33 `memory_search`, `memory_get_all`, `conversation_create`, `datapack_create`). The fraud decision step was not run.
- Summary hygiene check (regex for 3+ digit numbers, language names, INR): 0 of 73 summaries flagged. 

## Example summaries (past cases, before outcome and note are appended)

- p01: The customer stated that their employer provided a fresh number and handset due to changing teams. The account events occurred in the following order: sim_change, device_registered, limit_increase, payee_added, and transfer_attempt.
- p02: The customer stated they changed their phone because their previous handset was ruined in heavy rain. The account events occurred in this order: login, password_reset, device_registered.
- p24: The customer explained they got a new phone because the phone provider offered a handset-and-SIM swap deal. The account events happened in this order: login, sim_change, device_registered, limit_increase, payee_added, transfer_attempt.
- p38: The customer stated they bought a new phone and SIM card because a store offered a promotion for changing them. The account events happened in this order: sim_change, device_registered, limit_increase, payee_added.

Raw outputs: `data/phase0/retrieval/summaries_raw.json`, `retrieval_raw.json`, `run_stdout.txt`.