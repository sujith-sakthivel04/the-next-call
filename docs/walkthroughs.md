# Four decisions, step by step

These are from the recorded live run of 30 December 2026, with live Meko and Gemini. Every score, reason and
quote below was saved by the agents while they worked, and is in `data/demo/run.json`. The app plays the decisions
about Elena and Daniel back under **Decisions**, and the whole run under **Agents**. All people and calls are made up.

In each call the bank asked "Is this your new phone?" and the customer said yes.

## 1. Elena, before any lesson: keep monitoring

- **Known:** new phone signed in, password reset 11 minutes later, new payee 17 minutes after that.
- **Rule:** "No approved lesson about 'Is this your new phone?' has two separate confirmed incidents."
- **Decision:** keep monitoring. Nothing on record yet says that this question has been fooled.

## 2. The lesson: a pattern is found

CASE-3587, a call in Chinese, was confirmed as a takeover. The learning agent searched the finished cases in Meko
for calls like it.

| Meko returned | Score | How it ended | Same reason? (Gemini) | Same order? (code) |
|---|---|---|---|---|
| CASE-3790 | 0.803 | Genuine | Yes, a screen broken in a fall | No |
| **CASE-3105, in French** | 0.800 | Takeover | Yes, a phone dropped and broken | **Yes** |
| g16 | 0.774 | Genuine | No, that phone was lost | No |

- **Counted:** CASE-3105 only. The closest call was a genuine customer, and the order of events ruled it out.
- **Rule:** two separate confirmed takeovers, same reason, same order, and both passed the same question.
- **Result:** LESSON-1 was drafted. Nobody was treated differently until a person approved it on the screen at 20:38 UTC.

## 3. Elena, after the approval: ask another question

Elena wrote in Spanish: "Hola, se me cayó el teléfono y se rompió la pantalla." (I dropped my phone and the screen broke.)

| Meko returned | Score | How it ended | Same reason? (Gemini) | Same order? (code) |
|---|---|---|---|---|
| **CASE-3587, in Chinese** | 0.840 | Takeover | Yes | **Yes** |
| **CASE-3105, in French** | 0.812 | Takeover | Yes | **Yes** |
| CASE-3790, in English | 0.794 | Genuine | Yes | No |

- **Rule:** the two matches are the two cases behind an approved lesson.
- **Playbook:** `context_search` returned 4 passages with 3 questions. None had been passed in a confirmed takeover.
- **Decision:** ask "What model is the new phone, and is it with you now?" This was right: Elena is being robbed.

Turn either past case off, and the lesson has one confirmed case left. Elena goes back to *keep monitoring*.

## 4. Daniel: the same answer, and it is wrong

Daniel wrote: "I treated myself to a new phone this week and the app wants me to sign in again."

| Meko returned | Score | How it ended | Same reason? (Gemini) | Same order? (code) |
|---|---|---|---|---|
| **CASE-3587, in Chinese** | 0.796 | Takeover | **Yes: "Both customers simply stated they purchased or got a new phone."** | **Yes** |
| g03 | 0.782 | Takeover | Yes | No |
| g16 | 0.780 | Genuine | Yes | No |

- **What went wrong:** Gemini treated having a new phone as the reason. CASE-3587 had a broken screen, and Daniel gave
  no such cause. The order of events happened to match, so nothing else stopped it.
- **Decision:** ask the same question. Daniel is a genuine customer, so this is a false alarm. It costs one question;
  the app blocks nobody.
- **What we did about it:** two attempts to fix it missed too many real takeovers and were rejected
  ([why](comparison-decision.md)). The app shows the mistake as it happened.
