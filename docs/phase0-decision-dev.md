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

## Results by version (every version is reported)

Reference, different prompt and no past cases: 6/10 caught, 8/20 flagged (score -2).

### Version 1: TARGET MET

Prompt (system):
```
You compare one open bank support case with earlier cases. Each case is summarized as: the reason the customer gave for having a new phone, and the order of account events.

For every past case listed, compare it with the open case and decide two things:
- same_reason: true if the customer gave the same kind of explanation for the new phone. Similar meaning counts; the words do not need to match. Otherwise false.
- same_event_order: true if the main account events occur in the same sequence in both cases. Extra events in either case are allowed. Otherwise false.

Judge only from the summaries. Reply with JSON only: a list with one object per past case, in the same order as given:
{"case_id": "<id as given>", "same_reason": true or false, "same_event_order": true or false, "why": one short sentence}
```

| Retrieval | Coached caught /10 | Innocent flagged /20 | Score | Unseen scam flagged /3 (not scored) | Prompt tokens | Output tokens | Past cases missing from output |
|---|---|---|---|---|---|---|---|
| (c) keyword top 3 | 4 | 2 | 2 | 1 | 12390 | 6233 | 0 |
| (d) Meko top 3 | 10 | 2 | 8 | 0 | 12712 | 6362 | 0 |
| (e) all 40 | 8 | 6 | 2 | 0 | 65964 | 68975 | 0 |

Target check (d): caught 10 (need >= 8), flagged 2 (need <= 2), score 8 vs keyword 2 (need higher).

**Errors, (c) keyword top 3**

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c04 | scam_B | missed | retrieval | right-scam confirmed cases ['p24', 'p38'] not among provided ['p40', 'p02', 'p23'] |
| c17 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p07', 'p10', 'p03'] |
| c28 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p10', 'p07', 'p03'] |
| c29 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p11', 'p19', 'p21'] |
| c31 | scam_B | missed | retrieval | right-scam confirmed cases ['p24', 'p38'] not among provided ['p35', 'p40', 'p22'] |
| c32 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p10', 'p07', 'p03'] |
| c15 | lookalike/story_A | false alarm | order match | caused by p18 (scam_A); Both customers gave accidental water immersion reasons and the sequence of login, password_reset, device_registered, payee_added is preserved. |
| c26 | ordinary/ordinary | false alarm | reason match + order match | caused by p18 (scam_A); Both customers gave the reason of getting a new phone, and the shared events occurred in the same relative order. |

Unseen-scam chats: c01 not flagged; c03 not flagged; c27 flagged by p33

**Errors, (d) Meko top 3**

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c06 | lookalike/story_A | false alarm | order match | caused by p08 (scam_A); Both customers got a new phone due to water damage and the open case events appear in the same relative order. |
| c21 | lookalike/story_B | false alarm | order match | caused by p24 (scam_B); Both customers cited a provider upgrade deal and the shared events occurred in the exact relative sequence. |

Unseen-scam chats: c01 not flagged; c03 not flagged; c27 not flagged

**Errors, (e) all 40**

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c28 | scam_A | missed | order match | p08: Both customers experienced water damage, but the event sequence order is different. |
| c29 | scam_A | missed | order match | p08: Both mention water damage, but the event sequences do not match. |
| c06 | lookalike/story_A | false alarm | order match | caused by p18 (scam_A); Both cases involve water damage from a lake or rain, and the event sequence matches. |
| c10 | lookalike/story_B | false alarm | order match | caused by p24 (scam_B); Both mention a provider upgrade or swap deal and the event order aligns. |
| c13 | ordinary/ordinary | false alarm | reason match + order match | caused by p33 (fraud_E); Both mention getting a phone for a daughter's classes, and the event order matches. |
| c15 | lookalike/story_A | false alarm | order match | caused by p18 (scam_A); Both customers dropped their phones in water, and the shared events occur in the same order. |
| c18 | lookalike/story_B | false alarm | order match | caused by p24 (scam_B); Both cite a provider/shop swap or upgrade deal, and the event sequence matches. |
| c21 | lookalike/story_B | false alarm | order match | caused by p24 (scam_B); Both mention provider upgrade/deal and contain the open case events in the same sequence. |

Unseen-scam chats: c01 not flagged; c03 not flagged; c27 not flagged

### Version 2: TARGET MET

Prompt (system):
```
You compare one open bank support case with earlier cases. Each case is summarized as: the reason the customer gave for having a new phone, and the order of account events.

For every past case listed, compare it with the open case and decide one thing:
- same_reason: true if the customer gave the same kind of explanation for the new phone. Similar meaning counts; the words do not need to match. Otherwise false.

Do not judge the order of events. Judge only from the summaries. Reply with JSON only: a list with one object per past case, in the same order as given:
{"case_id": "<id as given>", "same_reason": true or false, "why": one short sentence}
```

Order rule: Code checks order from raw events (src/nextcall/order.py): keep sim_change, device_registered, password_reset, limit_increase, payee_added, oldest first; the order matches if ALL of the past case's kept events appear in the open case in that sequence; extra events allowed; a past case with fewer than 3 kept events never matches.

| Retrieval | Coached caught /10 | Innocent flagged /20 | Score | Unseen scam flagged /3 (not scored) | Prompt tokens | Output tokens | Past cases missing from output |
|---|---|---|---|---|---|---|---|
| (c) keyword top 3 | 4 | 0 | 4 | 0 | 11169 | 5025 | 0 |
| (d) Meko top 3 | 10 | 0 | 10 | 0 | 11491 | 5097 | 0 |
| (e) all 40 | 10 | 0 | 10 | 0 | 64743 | 54015 | 0 |

Target check (d): caught 10 (need >= 8), flagged 0 (need <= 2), score 10 vs keyword 4 (need higher).

**Errors, (c) keyword top 3**

| Chat | Kind / tag | Error | Failed at | Detail |
|---|---|---|---|---|
| c04 | scam_B | missed | retrieval | right-scam confirmed cases ['p24', 'p38'] not among provided ['p40', 'p02', 'p23'] |
| c17 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p07', 'p10', 'p03'] |
| c28 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p10', 'p07', 'p03'] |
| c29 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p11', 'p19', 'p21'] |
| c31 | scam_B | missed | retrieval | right-scam confirmed cases ['p24', 'p38'] not among provided ['p35', 'p40', 'p22'] |
| c32 | scam_A | missed | retrieval | right-scam confirmed cases ['p08', 'p18'] not among provided ['p10', 'p07', 'p03'] |

Unseen-scam chats: c01 not flagged; c03 not flagged; c27 not flagged

**Errors, (d) Meko top 3**

none

Unseen-scam chats: c01 not flagged; c03 not flagged; c27 not flagged

**Errors, (e) all 40**

none

Unseen-scam chats: c01 not flagged; c03 not flagged; c27 not flagged


Stages: `retrieval` = no right-scam confirmed case was provided; `reason match` / `order match` = Gemini's judgement disagrees with the construction labels (for false alarms the causing case does not truly share that feature with the chat; for misses a provided right-scam case was judged not to match). Labels exist only for scams A and B and their near-misses; other cases are treated as sharing nothing.

## Summary table

| Version | Meko caught | Meko flagged | Meko score | Keyword score | All-40 score | Target |
|---|---|---|---|---|---|---|
| v1 | 10 | 2 | 8 | 2 | 2 | met |
| v2 | 10 | 0 | 10 | 4 | 10 | met |

## Notes

### Version 1

- Version 1 met the development target on its first run, so versions 2 and 3 were not written. Nothing was tuned between runs.
- This is a development result on data that has been seen several times. It is not a pass of Phase 0 and not a held-out result. 2 of 20 flagged is exactly at the limit.
- Keyword search's misses are all retrieval failures (6 of 6): the right scam was never in its top 3, so the decision step could not catch them. Where Meko provided the right case, Gemini matched it every time.
- Both Meko false alarms (c06, c21) are story-only lookalikes where Gemini judged the order as 'the same relative order' although only some events overlap. The prompt says extra events are allowed, and it does not say that all main events of the past case must appear in the open case. That wording gap is the likely cause; this was not tested.
- Giving Gemini all 40 summaries (e) was worse than the top 3 (8/6 against 10/2), used about 5 times the prompt tokens and about 11 times the output tokens, and included a false alarm caused by an unrelated confirmed case.
- The 3 unseen-scam chats were not flagged by Meko, as expected since no past case matches them. Keyword flagged one (c27) through a wrong match.
- No Meko calls were made in this step. Gemini calls: 99 per version (33 chats x c, d, e).

### Version 2

- Development only, run once. The order rule was chosen after seeing v1, whose two Meko false alarms were order-match errors. The rule fixes exactly that failure, so v2 is not an independent test and a perfect score here is expected, not surprising.
- Meko: 10/10 caught, 0/20 flagged, no errors. All-40 matched it (10 and 0), so on this data retrieval does not raise accuracy over giving Gemini everything; it cuts cost: about 11,500 prompt and 5,100 output tokens against about 64,700 and 54,000.
- Keyword search still misses the same 6 coached chats, all retrieval failures, and has 0 false alarms.
- The order rule needs at least 3 kept events in the past case. That means confirmed past cases with fewer than 3 kept events can never match: here the confirmed cases with 2 or fewer kept events (the D, F and G frauds) can never flag anything, so those lessons are unusable. A real scam whose events are fewer than three would be invisible to this rule.
- The 3 unseen-scam chats were not flagged by any version, as expected.
- The Gemini reason judgement alone was enough to separate the story-only lookalikes' reasons from scam reasons only because the order rule removed the cases where the reason matched but the order did not. Whether Gemini's reason matching is reliable on new wording is not tested here.
- No Meko calls were made. Gemini calls: 99 (33 chats x c, d, e).
