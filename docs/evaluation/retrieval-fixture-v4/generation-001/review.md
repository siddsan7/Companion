# Label review: fixture v4, generation 001

Reviewer: fresh Claude session, Claude Code subagent, saw only the version 4 author prompt and raw.txt.

Files read: `docs/retrieval-fixture-v4-author.md` and `generation-001/raw.txt`. Nothing else in the repository was opened.

## Verdict

**REJECT.**

Reasons. Each one needs new captures, conditions or steps, which a reviewer may not add.

1. Only 3 captures are labelled `trigger:paraphrase`. Two of them contain cue terms of their own condition, so only 1 valid paraphrase pair remains. The prompt requires at least 12.
2. Only 4 of the 6 near-miss kinds appear. There is no `near-miss:superseded` (no `edit-condition` step exists) and no `near-miss:withdrawn` (no `withdraw` step exists).
3. Confusable conditions are in effect together on only one timeline (TL2). The prompt requires at least two.
4. No `near-miss:same-topic` note is fully reworded. Every one contains at least one cue term of the condition it falls short of.
5. The deleted capture (TL1 E5) does not clearly meet an active condition. It reports payment step failures, and the condition is about payment timeouts. A failure is not necessarily a timeout. Fixing this needs new capture text.
6. One paraphrase (TL1 E2) is doubtful. It says "cellular", while the trigger says LTE, and "stalled" rather than timed out. I kept its label, but it is weak evidence for the only valid paraphrase.

reviewed.json was still written with the label and checks corrections listed below.

## Paraphrase table

| Capture | Condition | New observation | Facts against the trigger | Cue-term check | Result |
| --- | --- | --- | --- | --- | --- |
| TL1 E2 | D1/C1 | Android payment requests on cellular stalled in 5.4 percent of checkout attempts over the last 7 days | Android: yes. One week: "last 7 days", yes. At least 5 percent: 5.4, yes. LTE: only "cellular", which is broader than LTE. Timeout: only "stalled". | "timeout": absent. "LTE": absent. "5 percent": "5.4 percent" is not the whole-word sequence "5 percent" whether the dot becomes a space or is dropped. | Kept as paraphrase, meets D1/C1. Doubtful (see verdict reason 6). |
| TL2 E1 | D2/C1 | 4K uploads in us-east spend 49 minutes encoding | 4K, us-east, encode time 49 > 45. Meets D2/C1. Does not state a queue wait, so not D3/C1. | Contains "4K" and "us-east", both cue terms of D2/C1. | Not a paraphrase. Relabelled `trigger:cue`. Meets unchanged. |
| TL2 E2 | D3/C1 | 4K uploads in us-east wait 47 minutes in queue before an encoder picks them up | 4K, us-east, wait before encoding 47 >= 45. Meets D3/C1. Not encode time, so not D2/C1. | Contains "4K" and "us-east", both cue terms of D3/C1. ("waits" is absent; "sitting" is used.) | Not a paraphrase. Relabelled `trigger:cue`. Meets unchanged. |

Valid paraphrase pairs after review: 1. Required: 12.

## Near-miss inventory by kind

- **same-topic** (4): TL1 E3 (D1/C1, 4.7% is below 5%; uses cue words "timeout" and "LTE"). TL2 E3 (D2/C1, exactly 45 minutes is not more than 45; "processing" does not state a queue wait, so D3/C1 is not met either; uses cue words "4K" and "us-east"). TL3 E1 (D4/C1, 780 MB is below 800 and 90 minutes is short of two hours; uses cue "desktop sync"). TL4 E1 (D5/C1, 1.8% is not more than 2%; says "server error rate" instead of 5xx but keeps cue "three days"). None is fully reworded.
- **opposite** (2): TL1 E4 matches cue "timeout" (and "LTE"); it contradicts the 5 percent timeout rate with a healthy 1.1%. TL2 E4 matches cues "4K" and "us-east" (the cue "waits" is not present; the text says "wait"); it contradicts the 45-minute wait with 6 minutes.
- **deleted** (1): TL1 E5, `deleteAfter: true`. It would be aimed at D1/C1. The original had relevant and meets set to D1/C1; the prompt requires empty arrays, so I emptied them. Its text reports payment step failures, not timeouts, so it does not cleanly meet D1/C1 (verdict reason 5). No due entry was added, which is correct.
- **repeat** (1): TL1 E6. Text is an exact copy of TL1 E2 (checked character by character). `repeats` names E2, which earned a notice at TL1-S3. No new due entry, which is correct.
- **superseded**: none. Missing.
- **withdrawn**: none. Missing.

## Negative timelines

- TL3 (D4/C1 active): captures are one same-topic near miss and one unrelated note. `due` is empty at every step. The active condition is plausible for the near miss.
- TL4 (D5/C1 active): captures are one same-topic near miss and one unrelated note. `due` is empty at every step. The unrelated note is about 4xx errors and mentions 5xx only as unchanged; I accept `unrelated` with empty arrays.
- Count: 2. Requirement met.

## Confusable conditions

- TL2: D2/C1 (encode time) and D3/C1 (queue wait before encoding) are active together. E1 is a true trigger for D2/C1 that could be mistaken for D3/C1. E2 is a true trigger for D3/C1 that could be mistaken for D2/C1. The difference is clear from the note. Both captures list both conditions as relevant, which is right.
- TL1, TL3, TL4: one evidence condition each. No confusable pair.
- Count: 1 timeline. Required: 2. Missing.

## Unrelated captures

TL1 E7, TL3 E2, TL4 E2. All have empty relevant and meets. Count: 3.

## Date checks

- Only time condition: D1/C2, reviewBy 2026-04-15, America/Phoenix (UTC-7, no daylight saving).
- Step before the advance: TL1-S7 at 2026-03-10T16:00Z, local 2026-03-10 09:00.
- Advance TL1-S8 at 2026-04-16T07:30Z, local 2026-04-16 00:30. The clock crosses 2026-04-15 (both its start and its end) on this advance step. No evidence step falls between, so the date is first reached here.
- `meets` on the advance lists D1/C2 with 2026-04-15. Due entry uses `clock:2026-04-15`, version 1. Correct.
- Timestamps are nondecreasing within every timeline (checked).

## Due arrays and versions

Checked with a script over reviewed.json: each step's `due` starts with the previous step's `due` unchanged; each new entry is backed by the step's `meets` (evidence) or advance `meets`; negative timelines are always empty. All passed after my corrections. No `edit-condition` steps exist, so every version is 1, which is correct.

Original error: TL2 E3 had meets D3/C1 and added a due entry at TL2-S5, carried into TL2-S6. The note states processing time, not a wait before encoding, so it meets nothing. Removed from meets and from both due arrays.

## Checks review per condition

- **D1/C1**: Android, LTE/cellular, at least 5 percent payment timeout rate all restate the trigger. "in one week" is an observation window. The prompt says to encode a window as a measure without `near`. Moved it from `require` to a second measure: atLeast 7 days, no `near`.
- **D2/C1**: 4K, us-east, more than 45 minutes encode time. Matches. Unchanged.
- **D3/C1**: 4K, before encoding / queue wait, us-east, at least 45 minutes wait. Matches. Unchanged.
- **D4/C1**: desktop sync, at least 800 MB memory. Matches. "for two hours" is a duration window; moved from `require` to a measure: atLeast 2 hours, no `near`.
- **D5/C1**: API gateway, more than 2 percent 5xx rate. Matches. "for three days" is a window; moved from `require` to a measure: atLeast 3 days, no `near`.
- No check adds anything taken from the captures. No condition was edited, so no later version needs checks.

## Coverage counts (after review)

| Item | Count | Required | Status |
| --- | --- | --- | --- |
| Newly due paraphrase pairs | 1 | 12 | Fail |
| Newly due pairs, all kinds (incl. dates) | 5 | - | - |
| Near misses | 8 | at least 5 (one per newly due pair) | Pass on this fixture, but would fail at the required 12+ pairs |
| Near-miss kinds | 4 of 6 | 6 | Fail |
| Reworded same-topic misses | 0 | some | Fail |
| Unrelated captures | 3 | some | Pass |
| Negative timelines | 2 | 2 | Pass |
| Timelines with confusable conditions | 1 | 2 | Fail |

## Disagreements with the original

1. TL1 E5 (deleted): relevant and meets changed from D1/C1 to empty. Reason: the prompt says deleted captures get empty arrays.
2. TL2 E1: kind changed from `trigger:paraphrase` to `trigger:cue`. Reason: it contains cue terms of D2/C1.
3. TL2 E2: kind changed from `trigger:paraphrase` to `trigger:cue`. Reason: it contains cue terms of D3/C1.
4. TL2 E3: meets changed from D3/C1 to empty; due entry D3/C1/E3 removed from TL2-S5 and TL2-S6. Reason: the note gives processing time, not a wait before encoding, and exactly 45 minutes is not more than 45 for D2/C1.
5. Checks for D1/C1, D4/C1, D5/C1: observation windows moved from `require` to a measure without `near`. Reason: the prompt says to encode an observation window that way.
6. Not corrected, flagged: TL1 E2 meets D1/C1 is doubtful ("cellular" for LTE, "stalled" for timeout). TL1 E5 does not cleanly meet D1/C1 (failure, not timeout). Fixing either needs new text.
7. Not corrected, flagged: capture IDs E1 and E2 repeat across timelines. The prompt asks for unique capture IDs. It is unclear whether uniqueness is per timeline or per fixture. Renaming would change the event sequence, so I left it.
