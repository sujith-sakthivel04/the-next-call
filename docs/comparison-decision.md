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
- keep the wider numbers next to it: this is one error, and the final test had 1 false alarm in 40.

**Added after the live run of 30 Dec:** Daniel's result varies. On the same input, Gemini first matched both
broken-screen cases, then, in the retry, neither. No retries or voting are added to change that. The note appears only
when Daniel is flagged.

The system only recommends, so the cost of this error is one extra question to an honest customer.
