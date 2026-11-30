# Label review: fixture v4, generation 002

## Reviewer

Fresh Claude session, Claude Code subagent, saw only the version 4 author prompt and raw.txt.

## Verdict

**REJECT.**

Reason: the label for capture C104 cannot be resolved from the note alone. The same wording problem affects the deleted capture C110. The fix needs a capture text change, which a reviewer may not make.

- D2/C1 asks for memory use during a *full reindexing* of a repository over 2 GB.
- C104 says "A full rebuild of a 2.6 GB repo peaked at 4.8 GB of RAM." It never says what was rebuilt. In developer tools, "full rebuild" of a repo usually means a full build (a compile), not rebuilding the search index. The author labelled it a `trigger:paraphrase` that meets D2/C1. A reader who takes it as a build would call it an unrelated note and stay silent. Both readings are reasonable, so a correct system could be marked wrong either way.
- C110 ("Rebuilding a 3.1 GB repository pushed memory to 5.0 GB.") is the T1 `near-miss:deleted` case. A deleted case must meet an active condition. Whether it meets D2/C1 depends on the same unclear word.
- The fix is a text change (for example, stating that the index was rebuilt). Relabelling alone would just pick one of two readings. I did not do that.

Everything else checked out (details below). If C104 and C110 were reworded to state reindexing, I would expect to accept.

## Corrections made in reviewed.json

| Where | Change | Reason |
| --- | --- | --- |
| D2/C1 `checks.require` (T1-S2) | Added a first group: "full reindexing", "full reindex", "complete reindex", "reindex from scratch". | The trigger says "full reindexing". "Full" is a qualifier that a same-topic note could leave out (an incremental reindex). The author checks left it out. Nothing came from captures. |

No other field was changed. C104 and C110 keep their original labels because I could not resolve them (see Verdict). I re-ran my replay script on reviewed.json: due arrays still match.

## How I checked

- I read both files in full.
- I wrote a throwaway replay script (in my scratchpad, not in the repo). It does these things:
  - rebuilds each timeline's ledger from the `meets` labels, the condition versions and the advance steps;
  - compares the result to every `due` array;
  - checks that timestamps never go backwards and that every `meets` entry is also in `relevant`;
  - checks that no `meets` entry points at a withdrawn decision;
  - checks that every evidence condition and every edit carries `checks`;
  - converts each advance time to America/Phoenix (UTC-7, no daylight saving) and checks `advance.meets`;
  - searches each paraphrase, cue, and opposite capture for its condition's cue terms (case and punctuation ignored, whole words in order);
  - confirms that each repeat copies its source text exactly.
- Result: no mismatches in any timeline.
- I judged meaning (topic, qualifiers, numbers) by reading each capture myself.

## Paraphrase table

| Step | Capture | Condition (version) | New observation | Facts that meet the trigger | Cue-term check |
| --- | --- | --- | --- | --- | --- |
| T1-S7 | C104 | D2/C1 (v1) | Memory peak during a full rebuild | Repo 2.6 GB (over 2), RAM 4.8 GB (over 4). **"Rebuild" does not establish reindexing. Unresolved.** | No cue terms (script) |
| T1-S9 | C106 | D3/C1 (v1) | Sync attempts during an offline stretch | Offline 14 min (at least 10), 8 sync attempts (more than 6 retries even if one is the first try) | No cue terms |
| T1-S12 | C108 | D1/C1 (v2) | First launch on a notebook with one screen | Engineer notebook means developer laptop. One screen and no second monitor means no external monitor. First launch means cold start. 158 s is at least 150. | No cue terms |
| T1-S16 | C111 | D2/C1 (v1) | Indexing memory peak on a codebase | Indexing a whole 2.3 GB codebase (over 2). 4.4 GB memory (over 4). I read indexing the whole codebase as a full reindex. | No cue terms |
| T1-S21 | C113 | D4/C1 (v1) | Thumbnail generation for a photo album | Album 2.4 GB (over 2), memory 4.6 GB (over 4) | No cue terms |
| T1-S23 | C115 | D4/C1 (v1) | Thumbnail generation for a different album | Album 2.8 GB (over 2), RAM 4.3 GB (over 4) | No cue terms |
| T2-S6 | C202 | A1/C1 (v1) | Photo send on mobile data | 10 MB photo. Mobile data means cellular. One bar means weak signal. Sending means uploading. 49 s is at least 45. | No cue terms |
| T2-S8 | C204 | A2/C1 (v1) | Media-library scan memory peak | Library 2.5 GB (over 2), RAM 4.7 GB (over 4) | No cue terms |
| T2-S10 | C206 | A3/C1 (v1) | Cache ratio over a week | Served-from-cache ratio means hit rate. 56 percent is under 60. 8 days is at least 7. | No cue terms |
| T2-S13 | C208 | A3/C1 (v2) | Cache ratio over 10 days | 52 percent is under 55. 10 days is at least 7. | No cue terms |
| T2-S15 | C210 | A2/C1 (v1) | Another library scan | Library 2.7 GB (over 2), memory 4.8 GB (over 4) | No cue terms |
| T2-S17 | C212 | A1/C1 (v1) | Upload over LTE | 10 MB photo. LTE means cellular. Weak signal. 46 s is at least 45. | No cue terms |
| T2-S19 | C214 | A4/C1 (v1) | Photo-pack download on Wi-Fi | 10 MB photo pack. Wi-Fi. One bar means weak. 47 s is at least 45. | No cue terms |

Paraphrase pairs as authored: 13. Pairs I accept without doubt: 12 (C104 excluded).

Other newly due pairs:

- C102, `trigger:cue`, meets D1/C1 v1. It contains a cue term, 126 s is at least 120, and it states all qualifiers.
- clock:2027-02-15 for D1/C2.

## Near-miss inventory

| Kind | Captures | What makes silence correct |
| --- | --- | --- |
| same-topic | C101, C105, C112 (T1). C201, C205, C211 (T2). C301, C303 (T3). C401, C403 (T4). | Each falls short of one stated threshold: 108 s under 120. 5 retries, not more than 6. 3.9 GB, not over 4. 40 s under 45. 4 days under 7. 43 s under 45. 1.8 s, not over 2. Exactly 1, not more than 1. 4 reruns, not over 5. 11 min under 12. All use other words; none contains a cue term. |
| opposite | C103 (D2/C1). C203 (A2/C1). C213 (A4/C1). C302 (N1/C1). C402 (M2/C1). | The script confirmed the matching cue term in each. Each reports a value on the wrong side of the threshold: 3.2 GB against more than 4. 3.6 GB against more than 4. 32 s against at least 45. 1.1 s against more than 2. 8 min against at least 12. |
| superseded | C107 (D1/C1). C207 (A3/C1). | C107: 130 s meets v1 (120) but not v2 (150). It comes after the T1-S10 edit. C207: 57 percent for 9 days meets v1 (under 60) but not v2 (under 55). It comes after the T2-S11 edit. |
| withdrawn | C109 | It would meet D3/C1: offline 20 min, 12 attempts. D3 was withdrawn at T1-S13, before this capture. Relevant and meets are empty. |
| deleted | C110 (T1). C209 (T2). | Both have `deleteAfter: true` and empty arrays. C209 clearly meets active A2/C1 (2.8 GB library, 4.9 GB RAM). **C110 is valid only if "rebuilding a repository" means reindexing (unresolved).** |
| repeat | C114 (repeats C113). C215 (repeats C204). | The text is an exact copy (script). Each source earned a notice. Meets is empty. |

Dates: T1-S17 is an advance step one hour before the review date (Phoenix 2027-02-14 23:30). It correctly adds nothing.

Reworded same-topic misses: C101, C105, C201, C205, C211, C301, C403. Cue-term-free wording was confirmed by reading.

Adjacent unrelated captures: C116 (T1), C216 (T2), C304 (T3), C404 (T4). Each is on an adjacent product or engineering area and matches no condition.

## Negative timelines

- **T3** (`negative: true`). Active evidence conditions are N1/C1 and N2/C1. Its captures are C301, C302 and C303, which are on topic and plausible, plus the unrelated C304. Nothing is ever due (script).
- **T4** (`negative: true`). Active evidence conditions are M1/C1 and M2/C1. Its captures are C401, C402 and C403, which are on topic and plausible, plus the unrelated C404. Nothing is ever due (script).

## Confusable conditions

- **T1: D2/C1 and D4/C1.** Both are in effect from T1-S19 on, with the same size and memory thresholds. True triggers C113 and C115 could plausibly be sent to D2/C1, but they clearly name albums and thumbnails. The note alone separates them.
- **T2: A1/C1 and A4/C1.** Both are in effect together, with the same size, signal and time thresholds. C202 and C212 (upload or send on cellular) could be sent to A4/C1. C214 (download on Wi-Fi) could be sent to A1/C1. Direction and network type separate them.
- **T2: A2/C1.** It shares the size and memory shape with the T1 pair, but it is not paired inside T2.

## Date checks

- D1/C2: reviewBy is 2027-02-15.
  - T1-S17 at 2027-02-15T06:30Z is Phoenix 2027-02-14 23:30. Not reached yet, so `meets` is empty. Correct.
  - T1-S18 at 2027-02-15T07:30Z is Phoenix 2027-02-15 00:30. This is the first step on or after the date, so `meets` holds D1/C2 and the `due` array adds `clock:2027-02-15`, version 1. Correct.
- The clock crosses the date on an advance step. There are no other time conditions.
- Timestamps never go backwards in any timeline (script).

## Due arrays and versions

- Every `due` array is complete and cumulative. It keeps earlier entries once and matches my replay at every step (script).
- Version 2 is used correctly for C108 (D1/C1 after the T1-S10 edit) and C208 (A3/C1 after the T2-S11 edit). Earlier entries keep version 1.
- Every due pair is backed by a `meets` label on its capture or by an advance-step `meets`.

## Checks review per condition

| Condition | Verdict |
| --- | --- |
| D1/C1 v1 and v2 | Fine. The require groups (developer laptop, no external monitor) are stated qualifiers. The measure is at least 120 s (v1) or at least 150 s (v2). The edit carries new checks. |
| D2/C1 | **Corrected.** The "full" reindexing qualifier was missing. Size qualifier and more-than-4 GB measure are fine. |
| D3/C1 | Fine. The no-network qualifier is written as absence phrases. Two measures: more than 6 times and at least 10 min. |
| D4/C1 | Fine. Size qualifier, more than 4 GB. |
| A1/C1 | Fine. Photo size, cellular and weak signal qualifiers. At least 45 s. |
| A2/C1 | Fine. Size qualifier, more than 4 GB. |
| A3/C1 v1 and v2 | Fine. Under 60 (v1) or under 55 (v2) percent. The at-least-7-days window has no `near`, as the spec asks. The edit carries new checks. |
| A4/C1 | Fine. Photo-pack size, Wi-Fi and weak signal qualifiers. At least 45 s. |
| N1/C1 | Fine. Region qualifier. More than 2 s and at least 3 days. |
| N2/C1 | Fine. After-retries qualifier. More than 1 time. |
| M1/C1 | Fine. Linux arm qualifier. More than 5 times. |
| M2/C1 | Fine. Release-build qualifier. At least 12 min. |

Some synonyms in the checks also appear in captures (for example, the laptop synonym in D1/C1 and the codebase synonym in D2/C1). They are natural synonyms of the trigger wording. I found no qualifier or threshold that the triggers do not state. Labels were judged by meaning, not by matching words in the checks.

## Coverage counts

| Item | Required | Found |
| --- | --- | --- |
| Newly due paraphrase pairs | at least 12 | 13 authored, 12 undisputed |
| Newly due pairs in total, including cue and date | none set | 15 authored (T1 8, T2 7) |
| Near-miss captures | at least one per newly due pair | 22 (T1 8, T2 8, T3 3, T4 3) |
| Near-miss kinds | all six | all six (deleted relies on C209 if C110 is set aside) |
| Unrelated captures | some | 4 |
| Negative timelines | at least 2 | 2 (T3, T4) |
| Timelines with confusable conditions | at least 2 | 2 (T1, T2) |

## Disagreements with the original

1. **C104 (T1-S7), label unresolved.** It is authored as `trigger:paraphrase`, meeting D2/C1. "Full rebuild of a repo" does not establish reindexing, so the label could be either a trigger or unrelated. The fix needs a text change. This is a rejection reason.
2. **C110 (T1-S15), deleted case unresolved.** For the same reason, it is unclear that the capture meets an active condition. This is a rejection reason for this capture. Kind coverage alone is still met by C209.
3. **D2/C1 checks, corrected.** The "full" qualifier was added to `require`.
4. **C111 (T1-S16), accepted with a note.** The capture says "indexing" rather than "full reindexing". I read indexing a whole codebase as a full index pass and kept the label. A stricter reviewer might ask for the wording to state a full reindex.
