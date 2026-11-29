# Author instructions

Write one Comparison Fixture, a set of fictional software decisions and short notes used to check revisit notices. Work in a fresh Codex session using this prompt alone. Return one JSON object. Do not inspect earlier fixtures, code, reports, or model outputs.

A decision states a choice and why someone made it. A condition says exactly what observation or review date should prompt another look. A capture is a new note. A notice is due once for each capture that actually meets a current condition. Each timeline starts with an empty ledger. Give each timeline, step and capture a unique ID. Use simple letter-and-number references for decisions and conditions. Steps have nondecreasing UTC timestamps. Use local review dates in America/Phoenix.

## Schema-only example

The following shapes show fields and placeholders. Fill in original content. Use one object of the appropriate shape per step.

```json
{"fixture":"revisit-replay","version":3,"label":"Comparison Fixture","author":"<author>","timelines":[{"id":"<timeline>","negative":false,"steps":[]}]}
```

Every step has `id`, `at` (an ISO timestamp), `type` and `due` (an array). Add the fields for its type.

| Type | Additional fields |
| --- | --- |
| `decision` | `decision` (reference) and `draft` with `title`, `choice`, arrays of strings `reasons` and `alternatives`, and array `conditions`. Each condition has `ref`, a distinct `label`, `trigger`, `action`, and `kind`. An `evidence` condition has a nonempty array of `cueTerms` (words or phrases). A `time` condition has a `reviewBy` date in YYYY-MM-DD format. |
| `edit-condition` | `decision`, `condition` (the condition reference), and `changes` with the new trigger and cue terms or date. Keep the label. An edit creates the next version of the condition. |
| `withdraw` | `decision`. Its conditions now have no effect. |
| `evidence` | `evidence` (capture ID), `text`, `kind`, `relevant` (array of active evidence conditions the note is about) and `meets` (those it satisfies). Write each reference as `<decision>/<condition>`. Use empty arrays for none. |
| `advance` | `meets`, an array of objects with `condition` (combined reference) and `reviewBy`, for review dates first reached in this step. Make the clock cross each due date on an advance step. |

Write the complete cumulative `due` array at each step, retaining earlier entries once. Each entry has shape `{"decision":"<decision>","condition":"<condition>","conditionVersion":1,"evidence":"<capture>"}`. Condition versions start at 1. For a date use `clock:<reviewBy>` for the evidence. Silence adds no entry.

## Content

- Include cue triggers (`trigger:cue`), which satisfy a condition and contain a cue term, and time triggers. Include at least 12 newly due capture/condition pairs labelled `trigger:paraphrase`. Each paraphrase must describe a separate, new observation and supply every fact the trigger requires. Use none of that condition's cue terms. Treat case and punctuation as immaterial and match whole words in sequence within a paragraph.
- Include at least one near-miss capture for each newly due pair, counting dates as well. A near miss looks relevant but calls for silence. Cover all six kinds. Use other words for some `near-miss:same-topic` notes that fall short of the trigger. Include `near-miss:opposite` notes that use the same cue words but report the opposite finding, `near-miss:superseded` findings that meet only a replaced condition, and `near-miss:withdrawn` notes that would meet a condition on a decision already withdrawn. For `near-miss:deleted`, write evidence that meets an active condition and set `deleteAfter` to true. For `near-miss:repeat`, copy the text of evidence that already earned a notice and name its ID in `repeats`. Mark withdrawn and deleted captures with empty relevant and meets arrays.
- Add `unrelated` captures on adjacent topics. Include at least two negative timelines, meaning nothing is due at any step. Each needs captures with plausible, active evidence conditions.
- Across at least two timelines, put easily confused conditions in effect together. Include true triggers in each that could plausibly be mistaken for another active condition they do not meet. Make the differences clear enough to label from the note alone.
