# Decision: keep comparison v2 (27 Dec 2026)

Decided by Sujith. No new comparison versions.

## What stays

- The app uses v2: Gemini says whether the reason matches, code checks the order of events.
- v2's final test: 20 of 20 coached caught, 1 of 40 innocent flagged (`final-results.md`).
- v3 and v4 failed their own gates and are not used (`compare-v3-results.md`, `compare-v4-results.md`).

## Daniel is flagged, and we say so

In the resumed live run of 25 Dec (`step2b-resumed-run.txt`), Daniel was told to answer another question. This
is **wrong**: he only said he bought a new phone, and Gemini matched that to two broken-screen cases.

So the screen, README and video must:

- show Daniel's recommendation as it was recorded, never changed by hand;
- call it a false alarm, with Gemini's own stated reason;
- not claim that Daniel's case stays unchanged;
- keep the wider number next to it: the final test had 1 false alarm in 40.

**Added on 30 Dec 2026.** The recorded run is now the one of 30 December, in a new database, with the lesson approved
by a person on the screen and no retries, errors or code changes. Daniel is a false alarm there too. The live reviews
of Daniel's case so far:

| Review | Compared with the broken-screen cases | Result |
|---|---|---|
| 25 Dec, resumed run | matched both, wrong | flagged |
| 30 Dec, first run | matched both, wrong | human review, for another reason: no question was found (since fixed) |
| 30 Dec, first run, retry on the same input | matched neither, right | not flagged |
| 30 Dec, recorded run | matched CASE-3587, wrong | flagged |

So he was wrongly matched in 3 of 4. No retries or voting are added to change that. The note on the screen appears only
when Daniel is flagged. In the recorded run Gemini's reason was: "Both customers simply stated they purchased or got a
new phone."

The system only recommends, so the cost of this error is one extra question to an honest customer.
