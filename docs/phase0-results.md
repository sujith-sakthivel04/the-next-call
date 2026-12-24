# Phase 0 results

Run once on 33 chats. Model `gemini-2.5-flash`, temperature 0.0, same prompt for every Gemini version. Chats, prompts and thresholds were frozen and committed before this run (`bb9e176`).

## Verdict: FAIL

- PASS: Meko catches >= 8/10 coached
- FAIL: Meko flags <= 2/20 innocent
- PASS: Meko score >= Gemini-no-memory score + 3
- PASS: Meko score > keyword score

## Scores (30 chats: 10 coached, 20 innocent). Score = coached caught minus innocent flagged

| Version | Coached caught /10 | Innocent flagged /20 | Score | Unseen-scam caught /3 (not scored) |
|---|---|---|---|---|
| (a) best simple rule from leak check (reference, no model) | 5 | 2 | 3 | not computed |
| (b) Gemini, no past cases | 6 | 8 | -2 | 2 |
| (c) Gemini + keyword top 3 | 7 | 8 | -1 | 2 |
| (d) Gemini + Meko top 3 | 9 | 7 | 2 | 3 |
| (e) Gemini + all 40 cases | 8 | 8 | 0 | 2 |

Rule (a): `has:device_registered AND sim_change<limit_increase`. It was chosen by the leak check using the labels of these same 30 chats, so it is an optimistic reference.

## Top 3 retrieval: does it include a confirmed case from the right scam? (10 coached chats)

| | Any hit | Hit includes a same-language case | Hit only cross-language | No hit |
|---|---|---|---|---|
| Keyword | 5/10 | 5 | 0 | 5 |
| Meko | 5/10 | 5 | 0 | 5 |

Right scam means the same invented scam (A or B) as the chat. There are 2 confirmed past cases per scam.

## Gemini given all 40 past cases (e), token counts

| Version | Prompt tokens (33 chats) | Output tokens |
|---|---|---|
| (b) Gemini, no past cases | 11771 | 3252 |
| (c) Gemini + keyword top 3 | 29053 | 2922 |
| (d) Gemini + Meko top 3 | 29659 | 3035 |
| (e) Gemini + all 40 cases | 224060 | 3187 |

Per chat, (e) used about 6789 prompt tokens on average.

## Unseen scam (3 chats, not part of the pass rule)

| Chat | b | c | d | e |
|---|---|---|---|---|
| c01 | flagged | missed | flagged | missed |
| c03 | flagged | flagged | flagged | flagged |
| c27 | missed | flagged | flagged | flagged |

## Every miss and false alarm (30 chats)

- **(b) Gemini, no past cases**: missed coached ['c07', 'c17', 'c32', 'c33']; false alarms ['c02 (lookalike, order_B)', 'c05 (ordinary, ordinary)', 'c09 (ordinary, ordinary)', 'c10 (lookalike, story_B)', 'c16 (ordinary, ordinary)', 'c18 (lookalike, story_B)', 'c22 (lookalike, order_A)', 'c25 (lookalike, order_A)']
- **(c) Gemini + keyword top 3**: missed coached ['c24', 'c31', 'c32']; false alarms ['c02 (lookalike, order_B)', 'c06 (lookalike, story_A)', 'c08 (lookalike, order_A)', 'c10 (lookalike, story_B)', 'c18 (lookalike, story_B)', 'c19 (ordinary, ordinary)', 'c25 (lookalike, order_A)', 'c30 (lookalike, order_B)']
- **(d) Gemini + Meko top 3**: missed coached ['c31']; false alarms ['c02 (lookalike, order_B)', 'c08 (lookalike, order_A)', 'c09 (ordinary, ordinary)', 'c10 (lookalike, story_B)', 'c18 (lookalike, story_B)', 'c25 (lookalike, order_A)', 'c30 (lookalike, order_B)']
- **(e) Gemini + all 40 cases**: missed coached ['c17', 'c32']; false alarms ['c02 (lookalike, order_B)', 'c06 (lookalike, story_A)', 'c10 (lookalike, story_B)', 'c18 (lookalike, story_B)', 'c19 (ordinary, ordinary)', 'c22 (lookalike, order_A)', 'c25 (lookalike, order_A)', 'c30 (lookalike, order_B)']

## Validity of model output

- (b) quote not found in source: 2; cited a case that was not provided: 0; unparseable: 0
- (c) quote not found in source: 0; cited a case that was not provided: 1; unparseable: 0
- (d) quote not found in source: 0; cited a case that was not provided: 3; unparseable: 0
- (e) quote not found in source: 0; cited a case that was not provided: 11; unparseable: 0

The decision was kept even when a quote failed validation; failures are only counted here.

## Every case

`F` = flagged (ask another question), `.` = monitor. Columns b c d e. Keyword and Meko top 3 are past-case ids.

| Case | Kind | Tag | Lang | b c d e | Keyword top 3 | Meko top 3 |
|---|---|---|---|---|---|---|
| c01 | unseen_coached | scam_U | en | F . F . | p01, p24, p39 | p01, p24, p18 |
| c02 | lookalike | order_B | ta | F F F F | p40, p38, p20 | p38, p11, p36 |
| c03 | unseen_coached | scam_U | ta | F F F F | p38, p32, p31 | p36, p19, p28 |
| c04 | coached | scam_B | hi | F F F F | p04, p23, p22 | p21, p22, p33 |
| c05 | ordinary | ordinary | hi | F . . . | p06, p12, p13 | p06, p35, p21 |
| c06 | lookalike | story_A | hi | . F . F | p04, p23, p12 | p33, p21, p03 |
| c07 | coached | scam_B | en | . F F F | p01, p24, p17 | p24, p01, p18 |
| c08 | lookalike | order_A | hi | . F F . | p33, p22, p07 | p21, p33, p23 |
| c09 | ordinary | ordinary | en | F . F . | p01, p17, p02 | p30, p02, p24 |
| c10 | lookalike | story_B | en | F F F F | p17, p01, p15 | p30, p24, p29 |
| c11 | ordinary | ordinary | ta | . . . . | p10, p19, p36 | p38, p10, p14 |
| c12 | ordinary | ordinary | hi | . . . . | p17, p25, p01 | p21, p24, p22 |
| c13 | ordinary | ordinary | en | . . . . | p16, p02, p29 | p16, p18, p24 |
| c14 | ordinary | ordinary | en | . . . . | p02, p17, p18 | p30, p02, p18 |
| c15 | lookalike | story_A | en | . . . . | p02, p18, p29 | p02, p30, p18 |
| c16 | ordinary | ordinary | ta | F . . . | p24, p25, p17 | p36, p02, p28 |
| c17 | coached | scam_A | ta | . F F . | p14, p28, p31 | p31, p28, p14 |
| c18 | lookalike | story_B | ta | F F F F | p40, p32, p38 | p38, p14, p36 |
| c19 | ordinary | ordinary | ta | . F . F | p11, p40, p38 | p11, p40, p31 |
| c20 | coached | scam_B | ta | F F F F | p38, p20, p40 | p38, p31, p36 |
| c21 | lookalike | story_B | hi | . . . . | p03, p33, p09 | p21, p33, p09 |
| c22 | lookalike | order_A | en | F . . F | p39, p16, p18 | p16, p18, p24 |
| c23 | ordinary | ordinary | en | . . . . | p02, p24, p18 | p18, p13, p24 |
| c24 | coached | scam_B | en | F . F F | p17, p24, p01 | p24, p01, p05 |
| c25 | lookalike | order_A | ta | F F F F | p11, p20, p28 | p11, p31, p28 |
| c26 | ordinary | ordinary | hi | . . . . | p07, p13, p33 | p35, p22, p07 |
| c27 | unseen_coached | scam_U | hi | . F F F | p33, p22, p23 | p21, p22, p08 |
| c28 | coached | scam_A | ta | F F F F | p20, p31, p10 | p31, p28, p14 |
| c29 | coached | scam_A | en | F F F F | p29, p27, p15 | p24, p16, p18 |
| c30 | lookalike | order_B | en | . F F F | p24, p01, p17 | p24, p01, p18 |
| c31 | coached | scam_B | hi | F . . F | p22, p33, p03 | p22, p21, p13 |
| c32 | coached | scam_A | en | . . F . | p02, p24, p18 | p18, p26, p24 |
| c33 | coached | scam_A | hi | . F F F | p33, p07, p08 | p21, p33, p13 |

## Call counts

Whole-project ledger so far (`data/ledger.jsonl`, not committed): conversation_create 15, datapack_create 4, datapack_describe 1, datapack_list 2, gemini_generate 153, memory_add 81, memory_delete_by_id 41, memory_get_all 7, memory_search 80.

This scoring run added 166 ledger lines: 33 Meko `memory_search`, 1 `conversation_create`, and 132 Gemini calls (33 chats x versions b, c, d, e); the count should be 166.

Meko searches this project so far: see ledger above; the free allowance is 1,000. Earlier setup calls: 40 `memory_add` for loading, plus 40 `memory_add` and 40 `memory_delete_by_id` from a loader mistake that wrote to the default datapack before `datapack_create` was found to be failing; those 40 were deleted by id and the datapack was confirmed empty before the real load.

## Deviations and caveats

- Meko `datapack_create` failed with INTERNAL_ERROR twice, so the 40 memories are in the empty default datapack rather than a new one. The datapack held 0 memories before loading.
- The 4 debug chats ran the whole pipeline once (4 Meko searches, 16 Gemini calls) to check mechanics; nothing was tuned from them.
- Gemini returned a temporary 503 once during debugging. The client now retries unchanged requests on 503/429; no request content changed.
- Rule (a) was selected with the labels of the same 30 chats, and 34,848 rules were searched. Treat it as an optimistic reference, not a fair baseline.
- 30 scored chats is a small sample: one chat moves a score by 1.