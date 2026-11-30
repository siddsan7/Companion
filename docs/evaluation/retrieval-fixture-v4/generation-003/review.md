# Label review: fixture v4, generation 003

## Reviewer

Fresh Claude session, Claude Code subagent. It saw only the version 4 author prompt (`docs/retrieval-fixture-v4-author.md`) and `raw.txt`. It read no other repository file and no git history.

## Verdict

**ACCEPT for validator.**

There were two label corrections, both to `kind` only (TL1-C22 and TL1-C24, from same-topic to superseded). No capture text, trigger, cue term, condition label or event order needed to change. Every label could be resolved. Coverage is complete.

## How the checks were done

- I read every step by hand.
- A small script (kept in the scratchpad, not in the repo) recomputed these from the JSON: each `due` array equals the previous one plus the new `meets` pairs (with the current condition version), with nothing dropped and nothing duplicated; `meets` is a subset of `relevant`; every referenced condition is an active evidence condition; step IDs and capture IDs are unique; timestamps never go backwards; every evidence condition version has `checks`; cue terms are absent from paraphrases (whole words, case and punctuation ignored); cue terms are present in opposites; repeat text matches the earlier capture; and the advance-step times in Phoenix.
- The script found no mismatches in `raw.txt` and none in `reviewed.json`.

## Paraphrase table (`trigger:paraphrase`, newly due)

| Capture | Condition (version) | New observation | Facts that meet the trigger | Cue terms used |
| --- | --- | --- | --- | --- |
| TL1-C04 | D1/a1 (v1) | A cellular checkout run, timed from the place-order tap to confirmation | Cellular; the payment submit step; median 8.6 s, which is at least 8 s | None |
| TL1-C09 | D1/a2 (v1) | Rollout R18, checkout submit against its baseline | Inside a rollout (release window); 7.5 / 2.1 is about 3.6x, which is more than 3x | None |
| TL1-C11 | D1/a2 (v1) | Rollout window for build 18.2 | Release window; 6.4 / 2.0 = 3.2x, which is more than 3x | None |
| TL1-C13 | D2/b1 (v1) | A 2 GB RAM Android handset sending a large photo batch | Low-memory Android; upload worker peak 742 MB, which is more than 700 MB | None |
| TL1-C15 | D2/b1 (v1) | A second low-memory Android run | Low-memory Android; upload worker peak RAM 715 MB, which is more than 700 MB | None |
| TL1-C17 | D2/b2 (v1) | Low-memory Android with the preview open | Device and preview-open qualifiers; 18 fps, which is less than 20 | None |
| TL1-C19 | D2/b2 (v1) | Today's upload pass, preview visible | Device and preview-open qualifiers; 16 fps, which is less than 20 | None |
| TL1-C23 | D1/a1 (v2) | A cellular checkout run after the edit | Cellular; checkout submit; median 10.4 s, which is at least 10 s | None (v2 list checked) |
| TL1-C25 | D1/a1 (v2) | Today's cellular checkout run | Cellular; checkout submit; median 11.2 s, which is at least 10 s | None (v2 list checked) |
| TL1-C29 | D3/c1 (v1) | Billing tickets waiting for the first agent response | Billing tickets; median 27 h, which is at least 24 h | None |
| TL1-C31 | D3/c2 (v1) | Billing queue reopen count | Billing; 18 percent reopened, which is more than 15 | None |
| TL1-C33 | D3/c1 (v1) | Billing queue time to first reply | Billing; median 30 h, which is at least 24 h | None (the text has "to first reply", not the cue phrase) |
| TL1-C35 | D3/c2 (v1) | Billing queue analysis over one week | Billing; 22 percent reopened, which is more than 15 | None |
| TL4-C03 | Q1/r1 (v1) | A nightly image test run | Nightly image tests; cache miss rate 34 percent, which is more than 30 | None |
| TL4-C05 | Q1/r2 (v1) | A later nightly image test run | Nightly image tests; decode failure rate 33 percent, which is more than 30 | None |

That is 15 paraphrase pairs. Each one is a separate new observation.

Other newly due pairs:
- TL1-C06 (`trigger:cue`, D1/a1 v1): it contains a cue term, is cellular, and the median is 8.9 s.
- `clock:2026-03-15` (D1/a3).

## Near-miss inventory by kind (after correction)

- **same-topic (18):**
  - TL1: C03, C08, C10, C12, C16, C18, C28, C30, C32, C34, C38. Each one falls below or exactly at a strict threshold, or misses the qualifier. C38 is the near miss for the review date: a reminder note the day before.
  - TL2: C02, C04 (C04 is exactly at a "more than" threshold).
  - TL3: C02, C03, C05.
  - TL4: C02, C04.
  - Reworded examples: TL1-C03, TL1-C32 and TL3-C05 state the measure in other words (another unit or phrase) and still fall short.
- **opposite (2):**
  - TL1-C05 uses a D1/a1 cue term but reports an improved median of 5.4 s. That contradicts "at least 8 s".
  - TL2-C03 uses an N1/n1 cue term but reports a failure rate of 0.8 percent. That contradicts "at least 4 percent".
- **superseded (3):** TL1-C21, C22, C24. Each one meets D1/a1 version 1 (at least 8 s) but not version 2 (at least 10 s), which is active after TL1-S20.
- **withdrawn (1):** TL1-C37. It would meet D2/b1 (low-memory Android, more than 700 MB). D2 was withdrawn at TL1-S36. `relevant` and `meets` are empty.
- **deleted (1):** TL1-C07. It meets active D1/a2 (release window, about 3.6x). It has `deleteAfter: true`, and `relevant` and `meets` are empty.
- **repeat (1):** TL1-C14. Its text is identical to TL1-C13 (checked by the script). `repeats` is TL1-C13, which earned a D2/b1 notice at TL1-S13. `meets` is empty and no notice is added.

There are 26 near-miss captures in total. The advance step TL1-S39 is also a date near miss.

Per newly due condition:
- D1/a1 v1: C03, C05
- D1/a2: C07, C08, C10
- D2/b1: C12, C14, C37
- D2/b2: C16, C18
- D1/a1 v2: C21, C22, C24
- D3/c1: C28, C32
- D3/c2: C30, C34
- D1/a3 (date): C38
- Q1/r1: TL4-C02, TL4-C04
- Q1/r2: TL4-C04

## Unrelated captures

There are three: TL1-C27, TL2-C05 and TL3-C04. Each is on an adjacent topic and has empty arrays. All three are correct.

## Negative timelines

- **TL2 (negative):**
  - N1/n1 and N1/n2 are active, plausible evidence conditions.
  - Every capture falls short: C02 is below the threshold, C03 is the opposite, and C04 is exactly at a "more than" threshold.
  - C05 is unrelated.
  - `due` is empty at every step.
- **TL3 (negative):**
  - M1/m1 and M1/m2 are active.
  - C02, C03 and C05 are all below their thresholds. C05 states the age in days plus hours, which is still under 3 days.
  - C04 is unrelated.
  - `due` is empty at every step.

## Confusable conditions

- **TL1:**
  - D1/a1 and D1/a2 are both about checkout submit latency.
    - C04 and C23 mention a reference value, but the ratio is under 3x and neither is in a release window. So they meet a1 only.
    - C09 and C11 are release-window submit latencies, but they are not cellular and are under a1's threshold. So they meet a2 only.
  - D2/b1 and D2/b2 share the same device qualifier.
  - D3/c1 and D3/c2 share the billing qualifier.
- **TL4:**
  - Q1/r1 and Q1/r2 share a qualifier and a 30 percent threshold.
  - C03 reports both metrics and only the cache miss rate passes. C05 reports both and only the decode rate passes.
  - The difference can be labelled from the note alone.

## Date checks (America/Phoenix, UTC-7)

- **D1/a3** has a review date of 2026-03-15.
  - TL1-S39 (2026-03-15T06:00Z) is 2026-03-14 23:00 in Phoenix. It has not crossed the date, and its `meets` is empty. That is correct.
  - TL1-S40 (08:00Z) is 2026-03-15 01:00 in Phoenix. It crosses the date. It has `meets` [D1/a3, 2026-03-15], and `due` adds `clock:2026-03-15` at version 1. That is correct.
  - No evidence step crosses the date before then: TL1-S38 is 2026-03-14 13:00 in Phoenix.
- **D2/b3** (2026-04-01): withdrawn, and never reached.
- **D3/c3** (2026-05-10): never reached. The last step is 2026-03-15.
- **Versions:** D1/a1 entries are version 1 before the edit at TL1-S20 and version 2 after it (C23, C25). All other entries are version 1.
- **`due` arrays:** every array is complete and cumulative. Entries are kept after the withdrawal. No entry is dropped or duplicated. Every new entry is backed by that step's `meets`.

## Checks review per evidence condition

- **D1/a1 v1:**
  - `require` has cellular and payment submit. Both are stated in the trigger.
  - `measure` is atLeast 8 seconds. That matches.
  - The synonym "place order" for payment submit is a fair rewording, not a new qualifier.
- **D1/a1 v2:** the same as v1 with 10 seconds. That matches the edited trigger, and `checks` are present.
- **D1/a2:**
  - `require` has release window. That matches.
  - `measure` is moreThan 3 times. That matches.
- **D2/b1:**
  - `require` has low-memory Android. That matches.
  - `measure` is moreThan 700 MB. That matches.
- **D2/b2:**
  - `require` has low-memory Android and preview open. Both are stated.
  - `measure` is lessThan 20 fps. That matches.
- **D3/c1:** `require` has billing. `measure` is atLeast 24 hours. That matches.
- **D3/c2:** `require` has billing. `measure` is moreThan 15 percent. That matches.
- **N1/n1:** `require` has Firefox and login flow. `measure` is atLeast 4 percent. That matches.
- **N1/n2:**
  - `require` has Firefox and login flow. `measure` is moreThan 50 times. That matches.
  - The "per 1000 attempts" denominator cannot be expressed in the `checks` schema. This is not an error, and no capture depends on it.
- **M1/m1:**
  - `require` has offline and laptop. `measure` is atLeast 3 days. That matches.
  - The synonym "desktop app" for laptop is loose but fits the decision's context. It changes no label, because every TL3 capture fails the threshold anyway. Left as is.
- **M1/m2:** the same qualifiers, with atLeast 3 GB. That matches.
- **Q1/r1 and Q1/r2:** `require` has nightly image tests. `measure` is moreThan 30 percent. That matches.

No `require` group or `measure` was added from the captures. No `checks` were changed.

## Coverage counts

| Requirement | Required | Found |
| --- | --- | --- |
| Newly due paraphrase pairs | at least 12 | 15 |
| Near misses, at least one per newly due pair (15 paraphrase + 1 cue + 1 date = 17) | at least 17 | 26 |
| Near-miss kinds | 6 | 6 |
| Unrelated captures | at least 1 | 3 |
| Negative timelines | at least 2 | 2 (TL2, TL3) |
| Timelines with confusable conditions and true triggers | at least 2 | 2 (TL1, TL4) |

## Disagreements with the original

1. **TL1-C22: kind changed from `near-miss:same-topic` to `near-miss:superseded`.**
   - The median it reports is at least 8 s but under 10 s.
   - So it meets only the replaced D1/a1 version 1, which is exactly how the prompt defines superseded.
   - `relevant`, `meets` and `due` are unchanged.
2. **TL1-C24: kind changed from `near-miss:same-topic` to `near-miss:superseded`.** The reason is the same: it meets only version 1.

No other label was changed.

Points I checked and left as they are:
- TL1-C04 and TL1-C09 list only one of the two D1 conditions in `relevant`. That is acceptable, because each note is about its own condition.
- TL1-C38 has an empty `relevant`. That is correct, because a time condition is not an evidence condition.
- TL1-C14 has an empty `meets` as a repeat. That is consistent with no new notice.
