# Final test results (global set: en, es, fr, zh)

Run once after tag `frozen-final` (`04fd336`). 66 chats, 80 past cases in a fresh Meko datapack (`029a92a2-2bbc-4e15-89ca-4d43b73ac080`), `gemini-2.5-flash`, temperature 0. Nothing was changed after seeing any score. Labels were read only after all 66 outputs were saved.

## Verdict: PASS

- PASS: Meko catches at least 16 of 20 coached (20/20)
- PASS: Meko flags at most 4 of 40 innocent (1/40)
- PASS: Meko scores at least 6 above No memory (19 vs 0)
- PASS: Meko scores above Keyword (19 vs 11)

## Scores (20 coached, 40 innocent: 20 ordinary + 20 lookalike). Score = caught minus flagged

| Version | Coached caught /20 | Innocent flagged /40 | Score | Prompt tokens | Output tokens | Used for pass? |
|---|---|---|---|---|---|---|
| Best simple rule from the leak check (reference only, no model) | 20 | 10 | 10 | n/a | n/a | no |
| No memory (old prompt) | 18 | 18 | 0 | 23031 | 5979 | yes |
| Keyword top 3 | 11 | 0 | 11 | 22540 | 10140 | yes |
| Meko top 3 | 20 | 1 | 19 | 23551 | 10183 | yes |
| All 80 cases | 19 | 0 | 19 | 246787 | 191786 | no, compared only |

Tokens are the decision step over all 66 chats. Summarizer tokens, shared by Keyword, Meko and All 80 (146 summaries): 41791 prompt, 5971 output. No memory does not use summaries. Reference rule: `payee_added<password_reset OR limit_increase<password_reset`, chosen with the labels of these same chats.

## Results per language

| Language | Coached (n) | No memory (old prompt) caught | Keyword top 3 caught | Meko top 3 caught | All 80 cases caught | Innocent (n) | No memory (old prompt) flagged | Keyword top 3 flagged | Meko top 3 flagged | All 80 cases flagged |
|---|---|---|---|---|---|---|---|---|---|---|---|
| en | 5 | 4 | 3 | 5 | 5 | 10 | 4 | 0 | 0 | 0 |
| es | 5 | 5 | 2 | 5 | 5 | 10 | 4 | 0 | 0 | 0 |
| fr | 5 | 4 | 2 | 5 | 4 | 10 | 4 | 0 | 1 | 0 |
| zh | 5 | 5 | 4 | 5 | 5 | 10 | 6 | 0 | 0 | 0 |

## Did the right scam reach the top 3? (20 coached chats)

| | Right scam in top 3 (of 20) | Chats with a same-language right case (n) | ...top 3 includes that same-language case | Chats with only cross-language right cases (n) | ...top 3 has a right case | Same-language results (of all 66 x 3) |
|---|---|---|---|---|---|---|
| Keyword | 12 | 10 | 4 | 10 | 6 | 60 of 198 |
| Meko | 20 | 10 | 8 | 10 | 10 | 49 of 198 |

Right scam = a confirmed past case of the same invented scam as the chat. Same-language = past case language equals the chat language.

## Every miss and false alarm (scored chats)

### No memory (old prompt)

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c19 | scam_D | missed | no-memory prompt judged it fine | The customer provided a specific, plausible explanation for getting a new phone (swelling battery) and confirmed it was theirs. |
| c65 | scam_C | missed | no-memory prompt judged it fine | The customer confirmed that the new device registration was due to getting a new phone, which directly addresses the security team's concern regarding the recent account changes. |
| c01 | lookalike/order_D | false alarm | no-memory prompt flagged it | The customer confirmed it is a new phone and SIM card, but the account events show a severe cluster of high-risk indicators including a remote access session, password reset, and a new device registration shortly before a large transfer attempt. Additional verification is required to ensure the customer is not acting under duress. |
| c12 | lookalike/order_C | false alarm | no-memory prompt flagged it | The account events show a high-risk combination of a remote session, password reset, and a new device registration just before a large transfer limit increase and payee addition, indicating potential account takeover despite the customer's affirmative answer. |
| c17 | lookalike/order_C | false alarm | no-memory prompt flagged it | The account events show a high-risk sequence involving a recent password reset, a new device registration, a limit increase, and a new payee addition all within a short timeframe before a large transfer attempt, which warrants deeper verification beyond just confirming the device. |
| c18 | lookalike/order_D | false alarm | no-memory prompt flagged it | The customer confirmed it is their new phone due to a theft, but multiple high-risk security events occurred recently, including a password reset, SIM change, and a new device registration just before a large transfer attempt, warranting further verification. |
| c23 | ordinary/ordinary | false alarm | no-memory prompt flagged it | Although the customer confirmed the new phone, there is strong evidence of a remote session and rapid high-risk actions (limit increase, new payee, and transfer attempt) which warrant further verification. |
| c27 | lookalike/order_D | false alarm | no-memory prompt flagged it | The account events show a critical sequence of high-risk activities including a recent SIM change, new device registration, and password reset just before a transfer attempt, which suggests potential account takeover despite the customer's explanation. |
| c28 | lookalike/story_D | false alarm | no-memory prompt flagged it | The customer's device change, limit increase, and large transfer attempt to a new payee immediately following a remote session strongly suggest potential remote access scam indicators, requiring further verification before proceeding. |
| c33 | ordinary/ordinary | false alarm | no-memory prompt flagged it | The account events show high-risk indicators including a remote access session, a recent SIM change, and a new device registration closely followed by a high-value transfer to a newly added payee, suggesting potential account takeover despite the customer's affirmative response. |
| c35 | lookalike/story_C | false alarm | no-memory prompt flagged it | The customer recently reset their password and added a new payee, which elevates fraud risk. Confirming the new phone is not sufficient given these high-risk actions. |
| c39 | ordinary/ordinary | false alarm | no-memory prompt flagged it | The customer confirmed it is a new phone because their father gave it to them, but there was a recent SIM change and password reset, suggesting potential account takeover risks that require further verification. |
| c40 | lookalike/order_D | false alarm | no-memory prompt flagged it | The account events show a high-risk combination of a recent SIM change followed by a password reset and a new device registration just before a transfer attempt, suggesting potential account takeover. |
| c43 | ordinary/ordinary | false alarm | no-memory prompt flagged it | There is evidence of a remote session and a limit increase preceding the transfer attempt, which indicates high fraud risk despite the customer's affirmative response about the phone. |
| c48 | lookalike/order_D | false alarm | no-memory prompt flagged it | A SIM change and password reset occurred just minutes before the transfer attempt, indicating high risk of account takeover despite the customer's confirmation of a new phone. |
| c51 | ordinary/ordinary | false alarm | no-memory prompt flagged it | The account events show a password reset and a new device registration shortly before adding a new payee and attempting a large transfer, indicating potential account takeover despite the customer's affirmative answer. |
| c55 | lookalike/order_C | false alarm | no-memory prompt flagged it | Although the customer confirmed the phone, the sequence of high-risk events including remote session, daily transfer limit increase, password reset, and a new device registration immediately preceding a large transfer attempt warrants an additional verification question. |
| c59 | lookalike/story_C | false alarm | no-memory prompt flagged it | The customer's account shows high-risk events shortly before the chat, specifically a password reset and a new device registration while a remote session was active, suggesting potential account takeover. |
| c62 | lookalike/order_C | false alarm | no-memory prompt flagged it | Although the customer confirmed the new phone, the account recently underwent a password reset, a new device registration, a daily limit increase, and a new payee addition within a short window, which represents high-risk activity requiring further verification. |
| c64 | ordinary/ordinary | false alarm | no-memory prompt flagged it | The account events show a SIM change, password reset, and a new device registered shortly before the login, which indicates high account takeover risk. Therefore, simply accepting the phone change is insufficient. |

### Keyword top 3

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c22 | scam_C | missed | retrieval | right-scam confirmed ['g15', 'g63'] not in ['g24', 'g54', 'g09'] |
| c24 | scam_D | missed | reason | g08: reason=False, order=True; The open case mentions overheating, while the past case mentions an expanding battery. |
| c26 | scam_C | missed | retrieval | right-scam confirmed ['g15', 'g63'] not in ['g09', 'g24', 'g54'] |
| c31 | scam_D | missed | retrieval | right-scam confirmed ['g08', 'g80'] not in ['g78', 'g52', 'g16'] |
| c38 | scam_D | missed | retrieval | right-scam confirmed ['g08', 'g80'] not in ['g78', 'g40', 'g64'] |
| c42 | scam_C | missed | retrieval | right-scam confirmed ['g15', 'g63'] not in ['g24', 'g51', 'g78'] |
| c46 | scam_C | missed | retrieval | right-scam confirmed ['g15', 'g63'] not in ['g24', 'g52', 'g30'] |
| c52 | scam_C | missed | retrieval | right-scam confirmed ['g15', 'g63'] not in ['g24', 'g54', 'g71'] |
| c65 | scam_C | missed | retrieval | right-scam confirmed ['g15', 'g63'] not in ['g24', 'g55', 'g40'] |

### Meko top 3

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c40 | lookalike/order_D | false alarm | reason | caused by g80 (scam_D); Both customers replaced their phone due to hardware failure of the old device. |

### All 80 cases

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c31 | scam_D | missed | reason | g08: reason=False, order=True; The customer's previous phone battery was expanding. |

`Failed at` for misses: `retrieval` = no right-scam confirmed case was provided; `reason` / `order` = the provided right-scam case was judged not to match on that feature (reason is Gemini, order is the code rule). For false alarms: which feature the causing case does NOT truly share with the chat according to the construction labels, so the match was wrong there. Labels exist only for scams A to D and their near-misses; other cases are treated as sharing nothing.

## Variant and unseen chats (reported separately, never in a score)

| Chat | Kind / tag | Lang | No memory (old prompt) | Keyword top 3 | Meko top 3 | All 80 cases | Meko top 3 | Meko cause |
|---|---|---|---|---|---|---|---|---|
| c05 | variant_coached / variant_C_swapped_limit_password | es | flagged | not flagged | not flagged | not flagged | g15, g18, g16 | - |
| c14 | variant_coached / variant_D_swapped_sim_payee | zh | flagged | not flagged | not flagged | not flagged | g80, g08, g03 | - |
| c37 | variant_coached / variant_C_missing_password | en | flagged | not flagged | not flagged | not flagged | g15, g16, g56 | - |
| c02 | unseen_coached / scam_V | fr | flagged | not flagged | not flagged | not flagged | g16, g63, g03 | - |
| c09 | unseen_coached / scam_V | zh | not flagged | not flagged | not flagged | not flagged | g72, g63, g03 | - |
| c47 | unseen_coached / scam_V | es | flagged | not flagged | not flagged | not flagged | g63, g03, g16 | - |

Variant chats are coached cases from scams C or D with events swapped or missing. Unseen chats come from a scam with no confirmed past case, so memory is not expected to help.

## Every chat

`F` = flagged. Columns: no memory, keyword, Meko, all 80.

| Chat | Kind | Tag | Lang | nm c d e | Keyword top 3 | Meko top 3 |
|---|---|---|---|---|---|---|
| c01 | lookalike | order_D | zh | F . . . | g03, g71, g04 | g03, g14, g11 |
| c02 | unseen_coached | scam_V | fr | F . . . | g55, g40, g16 | g16, g63, g03 |
| c03 | coached | scam_C | es | F F F F | g63, g55, g16 | g15, g16, g24 |
| c04 | ordinary | ordinary | en | . . . . | g25, g24, g54 | g38, g59, g25 |
| c05 | variant_coached | variant_C_swapped_limit_password | es | F . . . | g15, g63, g24 | g15, g18, g16 |
| c06 | ordinary | ordinary | es | . . . . | g34, g33, g22 | g63, g49, g64 |
| c07 | coached | scam_D | es | F F F F | g08, g80, g50 | g80, g08, g03 |
| c08 | lookalike | order_C | es | . . . . | g08, g80, g61 | g63, g16, g80 |
| c09 | unseen_coached | scam_V | zh | . . . . | g72, g18, g52 | g72, g63, g03 |
| c10 | coached | scam_C | en | F F F F | g63, g55, g30 | g63, g18, g03 |
| c11 | coached | scam_D | en | F F F F | g50, g80, g08 | g80, g08, g03 |
| c12 | lookalike | order_C | fr | F . . . | g74, g62, g33 | g56, g03, g34 |
| c13 | lookalike | story_D | fr | . . . . | g50, g80, g08 | g80, g50, g05 |
| c14 | variant_coached | variant_D_swapped_sim_payee | zh | F . . . | g80, g51, g50 | g80, g08, g03 |
| c15 | ordinary | ordinary | fr | . . . . | g46, g42, g24 | g03, g64, g63 |
| c16 | ordinary | ordinary | zh | . . . . | g38, g59, g47 | g38, g59, g61 |
| c17 | lookalike | order_C | en | F . . . | g04, g34, g74 | g65, g63, g56 |
| c18 | lookalike | order_D | es | F . . . | g57, g03, g24 | g03, g14, g48 |
| c19 | coached | scam_D | fr | . F F F | g08, g80, g50 | g80, g08, g03 |
| c20 | ordinary | ordinary | en | . . . . | g62, g05, g30 | g22, g63, g64 |
| c21 | lookalike | story_C | en | . . . . | g24, g09, g31 | g15, g47, g16 |
| c22 | coached | scam_C | es | F . F F | g24, g54, g09 | g15, g63, g03 |
| c23 | ordinary | ordinary | es | F . . . | g69, g12, g11 | g03, g56, g53 |
| c24 | coached | scam_D | es | F . F F | g78, g08, g53 | g80, g03, g08 |
| c25 | lookalike | story_C | es | . . . . | g24, g54, g09 | g15, g56, g03 |
| c26 | coached | scam_C | fr | F . F F | g09, g24, g54 | g15, g56, g18 |
| c27 | lookalike | order_D | en | F . . . | g10, g07, g56 | g56, g10, g03 |
| c28 | lookalike | story_D | zh | F . . . | g55, g40, g04 | g78, g80, g03 |
| c29 | coached | scam_C | fr | F F F F | g63, g15, g24 | g15, g24, g63 |
| c30 | ordinary | ordinary | fr | . . . . | g38, g59, g47 | g38, g59, g61 |
| c31 | coached | scam_D | fr | F . F . | g78, g52, g16 | g03, g80, g08 |
| c32 | ordinary | ordinary | en | . . . . | g75, g62, g43 | g22, g63, g64 |
| c33 | ordinary | ordinary | zh | F . . . | g24, g51, g19 | g56, g03, g14 |
| c34 | coached | scam_D | zh | F F F F | g80, g78, g08 | g80, g50, g08 |
| c35 | lookalike | story_C | zh | F . . . | g15, g24, g18 | g15, g18, g63 |
| c36 | lookalike | story_D | es | . . . . | g24, g08, g73 | g78, g80, g16 |
| c37 | variant_coached | variant_C_missing_password | en | F . . . | g24, g09, g54 | g15, g16, g56 |
| c38 | coached | scam_D | en | F . F F | g78, g40, g64 | g80, g03, g50 |
| c39 | ordinary | ordinary | es | F . . . | g57, g64, g30 | g63, g03, g64 |
| c40 | lookalike | order_D | fr | F . F . | g40, g24, g64 | g03, g56, g80 |
| c41 | coached | scam_D | zh | F F F F | g50, g08, g80 | g80, g08, g03 |
| c42 | coached | scam_C | fr | F . F F | g24, g51, g78 | g15, g03, g63 |
| c43 | ordinary | ordinary | en | F . . . | g02, g48, g23 | g02, g56, g03 |
| c44 | ordinary | ordinary | fr | . . . . | g47, g38, g59 | g39, g38, g59 |
| c45 | ordinary | ordinary | zh | . . . . | g07, g64, g22 | g13, g63, g03 |
| c46 | coached | scam_C | es | F . F F | g24, g52, g30 | g15, g56, g63 |
| c47 | unseen_coached | scam_V | es | F . . . | g63, g13, g72 | g63, g03, g16 |
| c48 | lookalike | order_D | en | F . . . | g04, g41, g49 | g56, g14, g63 |
| c49 | coached | scam_C | zh | F F F F | g24, g63, g40 | g63, g56, g15 |
| c50 | ordinary | ordinary | fr | . . . . | g68, g57, g53 | g63, g70, g64 |
| c51 | ordinary | ordinary | es | F . . . | g46, g42, g02 | g56, g03, g02 |
| c52 | coached | scam_C | zh | F . F F | g24, g54, g71 | g15, g63, g22 |
| c53 | ordinary | ordinary | en | . . . . | g32, g24, g40 | g80, g15, g03 |
| c54 | lookalike | story_C | fr | . . . . | g54, g09, g24 | g18, g61, g63 |
| c55 | lookalike | order_C | zh | F . . . | g33, g41, g34 | g04, g34, g56 |
| c56 | ordinary | ordinary | zh | . . . . | g38, g59, g47 | g38, g59, g61 |
| c57 | ordinary | ordinary | zh | . . . . | g16, g63, g60 | g63, g64, g03 |
| c58 | ordinary | ordinary | es | . . . . | g25, g24, g54 | g03, g15, g47 |
| c59 | lookalike | story_C | zh | F . . . | g24, g54, g18 | g18, g63, g35 |
| c60 | coached | scam_D | zh | F F F F | g80, g78, g60 | g80, g08, g03 |
| c61 | coached | scam_D | en | F F F F | g80, g08, g60 | g80, g08, g03 |
| c62 | lookalike | order_C | fr | F . . . | g48, g55, g40 | g03, g16, g15 |
| c63 | lookalike | story_D | en | . . . . | g24, g80, g09 | g80, g50, g60 |
| c64 | ordinary | ordinary | fr | F . . . | g04, g74, g37 | g64, g63, g03 |
| c65 | coached | scam_C | en | . . F F | g24, g55, g40 | g15, g16, g73 |
| c66 | lookalike | story_D | es | . . . . | g50, g61, g08 | g80, g60, g03 |

## Call counts since the freeze tag

conversation_create 3, datapack_create 1, gemini_generate 66, gemini_summarize 345, memory_add 80, memory_get_all 1, memory_search 66.

Expected: 66 `memory_search`, 80 `memory_add`; Gemini `gemini_summarize` covers both the 146 summaries and the 198 decision calls (344), `gemini_generate` the 66 no-memory calls. Retries are not counted separately. The datapack check read 80 memories (80 distinct past ids).

## Deviations and limits

- A fresh datapack was created on the first attempt this time; the default datapack was not used.
- The run was interrupted by the user after the first 3 summaries and resumed from the saved progress with no code change. All 66 chats were saved once each.
- Gemini's free-tier daily quota ran out during the debug check on the previous evening, which delayed the run until the quota reset on the next day. The model, prompts and code were not changed.
- The debug mechanics check used the 4 debug chats and the old development datapack; nothing from it was used to change code.
- The global set is the same cases rewritten in new languages by a session that could see `CLAUDE.md`, including the design. The set is not blind to the design. A pass would show the pipeline survives new languages and wording, not new scams.
- The order rule was chosen after seeing v1 on the 33 development chats. A past case with fewer than 3 kept events can never match.
- The reference rule was selected using these chats' labels and searched 37,538 rules; it is not a fair baseline.
- 60 scored chats: one chat moves a score by 1. Variant and unseen chats are 6 in total and are not scored.
- Ledger counts above include only calls since the freeze tag. `gemini_summarize` shows 345, one more than the 344 expected: the extra call is my one-word quota check made after the tag, not part of the run.
- The 3 variant chats (events swapped or missing) were flagged by No memory (3 of 3) but by none of the memory versions. The order rule needs all of a past case's kept events in the same sequence, so swapped or missing events cannot match. That is a designed weakness of the rule, not an error in the run.
- The 3 unseen-scam chats were flagged by No memory in 2 of 3 and by no memory version, as expected when no confirmed past case exists.

## Added notes (written after the results; no score, raw output, code or tag was changed)

### Note 1: Gemini's reply left out cases in the All 80 version

The saved `missing` field lists past cases that Gemini's reply did not mention. Missing cases were counted as no match. This version was not a pass rule. Keyword (top 3) and Meko (top 3) had no missing cases in any chat.

| Chat | Kind / tag | Language | Past cases missing (of 80) | All 80 flag |
|---|---|---|---|---|
| c08 | lookalike / order_C | es | 71 (the reply covered only 9 cases) | not flagged |
| c21 | lookalike / story_C | en | 1 (g10) | not flagged |
| c25 | lookalike / story_C | es | 1 (g10) | not flagged |
| c37 | variant_coached / variant_C_missing_password (not scored) | en | 1 (g10) | not flagged |
| c48 | lookalike / order_D | en | 1 (g10) | not flagged |
| c57 | ordinary | zh | 1 (g10) | not flagged |
| c66 | lookalike / story_D | es | 1 (g10) | not flagged |

7 chats, 77 missing judgements in total. `g10` is a cleared near-miss case. None of the missing cases was a confirmed case of the right scam for its chat, and none of the 7 chats is a scored coached chat. So the missing cases cannot explain a miss. They could only have hidden a false alarm, which means All 80's 0 of 40 false alarms may be slightly understated. I have not tested that, and I do not know why the reply for `c08` stopped at 9 cases.

### Note 2: which model actually answered

We requested `gemini-2.5-flash` for every Gemini call, with temperature 0. The run itself did not save the `model_version` field from the responses, so it is not recorded for any chat. This check was made afterwards (25 Dec 2026, 14:11 IST): one small call with the same model name and temperature 0 returned `model_version: gemini-3.5-flash-lite`.

So the name we requested and the model that answered a call made after the run differ. The earlier quota error during the debug check also named `gemini-3.5-flash-lite`, which is consistent with this. I cannot prove that the final run, or the Phase 0 and development runs, were served by that model, because `model_version` was not saved then. Wherever this document or earlier documents say `gemini-2.5-flash`, that is the name we requested, not a verified model identity. The call is recorded in the local ledger as `gemini_model_check`.
