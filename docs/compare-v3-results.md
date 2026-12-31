# Comparison v3: results

**FAIL.** Run once with the committed code, prompt and cases (`7f9a036`), under `compare-v3-protocol.md`.
All answers came from `gemini-3.5-flash-lite`. v3 was not edited or rerun. No Meko calls.
The regression check, and the Elena and Daniel run, did not happen.

| Set | Coached caught | Needed | Innocent flagged | Allowed | Result |
|---|---|---|---|---|---|
| 33 Phase 0 chats | 7/10 | 9 | 0/20 | 1 | FAIL |
| 20 new cases | 5/8 | 7 | 0/12 | 1 | FAIL |
| 20 new cases, v2 (comparison only) | 8/8 | | 2/12 (d01, d16) | | |

Failed comparisons: 0. Unseen scam (reported only): c01 monitor, c03 monitor, c27 monitor.
Gemini calls: 93 (20 summaries, 33 + 20 v3 comparisons, 20 v2 comparisons).

## The 6 missed cases

In all six the order matched both confirmed cases, but Gemini answered `same_reason: false` for both.

### c07

Reason text sent: "The customer stated they got a new phone and a fresh SIM as part of an upgrade after moving to a new carrier plan."

| Past case | Outcome | Same reason | Order | Past words copied | Gemini's why |
|---|---|---|---|---|---|
| p22 | cleared | False | True | they changed their city | The open case attributes the new phone to a carrier plan change, whereas the past case attributes it to changing cities. |
| p24 | confirmed takeover | False | True | the phone provider offered a handset-and-SIM swap deal | The open case mentions a carrier plan upgrade, while the past case mentions a provider swap deal. |
| p17 | cleared | True | False | they got a new phone through a network provider's upgrade scheme | Both cases state that the new phone was obtained through an upgrade scheme with their network or carrier provider. |

### c31

Reason text sent: "The customer stated that they got a new phone due to a company upgrade offer and changed both their SIM and phone simultaneously."

| Past case | Outcome | Same reason | Order | Past words copied | Gemini's why |
|---|---|---|---|---|---|
| p24 | confirmed takeover | False | True | because the phone provider offered a handset-and-SIM swap deal | The open case mentions a company upgrade offer, while the past case mentions a provider handset-and-SIM swap deal. |
| p22 | cleared | False | True | because they changed their city | The open case cites a company upgrade offer, whereas the past case cites changing cities. |
| p35 | cleared | True | False | under a company upgrade scheme due to getting a new phone | Both cases state that the new phone was obtained due to a company upgrade program. |

### c32

Reason text sent: "The customer stated they got a new phone because their old phone fell in the sink and died."

| Past case | Outcome | Same reason | Order | Past words copied | Gemini's why |
|---|---|---|---|---|---|
| p18 | confirmed takeover | False | True | they dropped the old handset into a lake on a trip | One phone fell in a sink while the other fell into a lake. |
| p08 | confirmed takeover | False | True | their previous one dropped into the water by a lake | One phone fell in a sink while the other fell in the water by a lake. |
| p10 | cleared | True | False | their old one fell into the kitchen sink and stopped working | Both cases state that the phone fell into the sink and stopped working. |

### d02

Reason text sent: "The customer stated they needed a new phone because their previous handset was ruined by a spilled mug of tea."

| Past case | Outcome | Same reason | Order | Past words copied | Gemini's why |
|---|---|---|---|---|---|
| p08 | confirmed takeover | False | True | their previous one dropped into the water by a lake | One case involves liquid damage from tea, while the other involves water damage from a lake. |
| p18 | confirmed takeover | False | True | they dropped the old handset into a lake on a trip | The open case is caused by spilled tea, whereas the past case is caused by dropping the phone into a lake. |
| p21 | cleared | False | True | they gave their previous device to their nephew | The open case reason is accidental liquid damage, while the past case reason is gifting the phone. |

### d19

Reason text sent: "The customer stated that their mobile device was damaged by rain."

| Past case | Outcome | Same reason | Order | Past words copied | Gemini's why |
|---|---|---|---|---|---|
| p08 | confirmed takeover | False | True | dropped into the water by a lake | Water damage from rain is a different cause than dropping a device into a lake. |
| p18 | confirmed takeover | False | True | dropped the old handset into a lake on a trip | Rain damage is not the same kind of cause as dropping a handset into a lake. |
| p21 | cleared | False | True | they gave their previous device to their nephew | Rain damage is not the same kind of cause as giving a device to a nephew. |

### d20

Reason text sent: "The customer stated they got a new phone and replaced their SIM card because store staff told them they could."

| Past case | Outcome | Same reason | Order | Past words copied | Gemini's why |
|---|---|---|---|---|---|
| p24 | confirmed takeover | False | True | the phone provider offered a handset-and-SIM swap deal | The open case cites store staff advice, whereas the past case cites a provider's promotional deal. |
| p38 | confirmed takeover | False | True | a store offered a promotion for changing them | The open case is based on staff instructions, while the past case is based on a store promotion. |
| p40 | cleared | False | True | their phone was lost | The open case states staff advice as the cause, whereas the past case states a lost phone. |

## What the answers show

- v3 treated a cause as "the same kind" only when it was nearly the same event. Tea, rain and a sink did not match
  water by a lake; a company or carrier upgrade did not match a provider's swap deal (c07, c31, c32, d20).
- In c07, c31 and c32 it did match the **cleared** case with almost the same wording (p17, p35, p10).
- It flagged no innocent case. v2 caught all 8 new coached cases but flagged d01 and d16, which give no reason.
- This is a reading of these answers, not a tested explanation.

Raw outputs: `data/v3/runs/`. Scores: `data/v3/gate_score.json`.
