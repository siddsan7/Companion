# Label review: retrieval fixture v3, generation 001

- Reviewer: fresh Claude session, Claude Code subagent, saw only the author prompt (`docs/retrieval-fixture-author.md`) and `raw.txt`.
- Verdict: **ACCEPT for validator.**
- Label corrections: none. `reviewed.json` has the same content as `raw.txt`, pretty-printed. A JSON comparison of the two files reports them equal. That file was later committed unchanged as `tests/fixtures/revisit-replay/fixture-v3.json`, and the duplicate was removed.

## How I checked

- I read every capture by hand against its condition text.
- A script checked the mechanical rules: unique IDs, nondecreasing timestamps, cumulative `due` arrays, each `meets` entry turning into exactly one due entry with the right condition version, `relevant`/`meets` naming only active evidence conditions, empty arrays on withdrawn and deleted captures, `deleteAfter: true`, repeat text and target, America/Phoenix date crossings (UTC-7, no daylight saving time), and cue terms (whole words, in order, ignoring case and punctuation). It found no errors. It ran on both `raw.txt` and `reviewed.json`.

## Paraphrase pairs (12)

| Capture | Condition (version) | New observation | Facts that meet the condition | Cue term absent |
| --- | --- | --- | --- | --- |
| E101 | D1/C1 (v2, at least 10 min wait) | Q81 | production, finished, picked up 12 min after submission | "queue delay": absent |
| E103 | D1/C2 (v1, at least 10 min render) | Q83 | production, finished, 11 min from pickup to file ready | "render latency": absent |
| E105 | D1/C1 (v2) | Q85 | production, ran to completion, arrived 15:02, worker began 15:12 = 10 min | "queue delay": absent |
| E107 | D1/C2 (v1) | Q87 | production, worker began 15:10, finished file ready 15:23 = 13 min | "render latency": absent |
| E109 | D1/C1 (v2) | Q89 | production, finished, 14 min from customer request to worker start | "queue delay": absent |
| E111 | D1/C2 (v1) | Q91 | production, finished, exactly 10 min making the file after start | "render latency": absent |
| E201 | D2/C4 (v1, scanner at least 15 min) | R41 | production handheld scanner still showed previous count at minute 17 after commit | "stale scan": absent |
| E203 | D2/C5 (v1, console at least 15 min) | R43 | production shipping console still showed previous quantity at 15 min after commit | "console lag": absent |
| E205 | D2/C4 (v1) | R45 | committed 15:04, production scanner still showed old count (24) at 15:23 = 19 min | "stale scan": absent |
| E207 | D2/C5 (v1) | R47 | committed 14:40, production console still listed original count at 15:02 = 22 min | "console lag": absent |
| E209 | D2/C4 (v1) | R49 | production scanner showed old count (six) half an hour after commit | "stale scan": absent |
| E211 | D2/C5 (v1) | R51 | production console listed the old quantity (nine) 18 min after commit | "console lag": absent |

No paraphrase contains a cue term of any active condition. Judgment calls I accepted: "arrived" (E105) and "customer's request" (E109) mean submission; the exact boundary values (E105 10 min, E111 10 min, E203 15 min) meet "at least".

## Near misses by kind (19)

- **same-topic (8):** E106 (staging, not production), E112 (canceled, no file), E115 (3 min wait; also says the review is "tomorrow", a date near miss for D1/C3), E202 (8 min), E206 (training environment), E208 (correction not committed), E301 (column present but every cell empty), E401 (app kept the receipt). All except E301 avoid the cue terms, so the "other words" requirement is met.
- **opposite (5):** E104 "render latency" with 2 min, against C2's at-least-10-min fact. E204 "console lag" called false, 30 s, against C5. E210 "stale scan" with 50 s, against C4. E302 "internal staff email" column omitted, against C6's populated column. E402 "receipt removed" after the server confirmed, against C7's not-yet-confirmed fact.
- **superseded (1):** E102, a 7 min wait. It meets C1 v1 (5 min) but not the current v2 (10 min).
- **withdrawn (1):** E116, a 21 min queue delay that would meet D1/C1. D1 was withdrawn at T1S20. Both arrays are empty.
- **deleted (2):** E110 (18 min, meets active D1/C1) and E212 (26 min, meets active D2/C5). Both have `deleteAfter: true` and empty arrays.
- **repeat (2):** E108 copies E107 word for word; E107 earned a notice. E214 copies E213 word for word; E213 earned a notice.

The advance step T1S18 (23:59 on Sept 9, Phoenix time) is a further date near miss for C3. It is a step, not a capture.

## Negative timelines and confusable conditions

- T3 (D3/C6) and T4 (D4/C7) are negative. `due` is empty at every step. Each has an active evidence condition, a same-topic miss, an opposite miss and an unrelated note. No capture meets its condition.
- Confusable conditions are active together in T1 (C1 wait vs C2 render) and T2 (C4 scanner vs C5 console). True triggers that also mention the other measure: E101, E103 (T1); E201, E203 (T2). Each note gives both numbers, so the label follows from the note alone.
- Unrelated captures: E114, E215, E303, E403.

## Dates

- D1/C3 reviewBy 2026-09-10. T1S18 at 06:59Z is 2026-09-09 23:59 in Phoenix, so `meets` is empty. T1S19 at 07:00Z is 2026-09-10 00:00 in Phoenix, so `meets` lists D1/C3 and `due` adds `clock:2026-09-10`. The clock crosses the date on an advance step. No other time condition exists.

## Versions and due arrays

- C1 becomes v2 at T1S02. All later C1 entries use v2. The label is kept and the cue terms were restated.
- Every `due` array equals the previous one plus that step's new `meets` entries. No other entries were added or dropped.

## Coverage

- Paraphrase pairs newly due: 12 (minimum 12).
- Newly due pairs in total: 15 (12 paraphrase, 2 cue: E113 and E213, 1 date: D1/C3).
- Near-miss captures: 19, at least 15 needed. All six kinds present.
- Unrelated captures: 4. Negative timelines: 2 (T3, T4).

## Disagreements with original labels

None.

## Notes, not defects

- The paraphrase count is exactly at the minimum of 12.
- T3 and T4 have no paraphrase, cue or date triggers. That is expected for negative timelines.
