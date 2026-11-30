# Author instructions (version 4)

Write one Comparison Fixture, a set of fictional software decisions and short notes used to check revisit notices. Work in a fresh Codex session using this prompt alone. Return one JSON object. Do not inspect earlier fixtures, code, reports, or model outputs.

A decision states a choice and why someone made it. A condition says exactly what observation or review date should prompt another look. A capture is a new note. A notice is due once for each capture that actually meets a current condition. Each timeline starts with an empty ledger. Give each timeline, step and capture a unique ID. Use simple letter-and-number references for decisions and conditions. Steps have nondecreasing UTC timestamps. Use local review dates in America/Phoenix.

## Schema-only example

The following shapes show fields and placeholders. Fill in original content. Use one object of the appropriate shape per step.

```json
{"fixture":"revisit-replay","version":4,"label":"Comparison Fixture","author":"<author>","timelines":[{"id":"<timeline>","negative":false,"steps":[]}]}
```

Every step has `id`, `at` (an ISO timestamp), `type` and `due` (an array). Add the fields for its type.

| Type | Additional fields |
| --- | --- |
| `decision` | `decision` (reference) and `draft` with `title`, `choice`, arrays of strings `reasons` and `alternatives`, and array `conditions`. Each condition has `ref`, a distinct `label`, `trigger`, `action`, and `kind`. An `evidence` condition has a nonempty array of `cueTerms` (words or phrases) and `checks` (see below). A `time` condition has a `reviewBy` date in YYYY-MM-DD format. |
| `edit-condition` | `decision`, `condition` (the condition reference), and `changes` with the new trigger and cue terms or date. For an evidence condition whose trigger changes, include the new `checks` too. Keep the label. An edit creates the next version of the condition. |
| `withdraw` | `decision`. Its conditions now have no effect. |
| `evidence` | `evidence` (capture ID), `text`, `kind`, `relevant` (array of active evidence conditions the note is about) and `meets` (those it satisfies). Write each reference as `<decision>/<condition>`. Use empty arrays for none. |
| `advance` | `meets`, an array of objects with `condition` (combined reference) and `reviewBy`, for review dates first reached in this step. Make the clock cross each due date on an advance step. |

Write the complete cumulative `due` array at each step, retaining earlier entries once. Each entry has shape `{"decision":"<decision>","condition":"<condition>","conditionVersion":1,"evidence":"<capture>"}`. Condition versions start at 1. For a date use `clock:<reviewBy>` for the evidence. Silence adds no entry.

### Checks

`checks` records the checkable parts of an evidence condition's trigger, as the person who wrote the condition confirmed them in the decision editor. Write them from the trigger alone, before writing any capture.

```json
{"require":[["<word or phrase>","<another way to say it>"]],"measure":{"compare":"atLeast","value":0,"unit":"minutes","near":["<word naming what is measured>"]}}
```

- `require`: the trigger's qualifiers that a note on the same topic could fail to state, such as an environment, a state, a device or a cause. Each qualifier is a list of words or phrases a person might use for it. Leave the topic itself out. Write a qualifier the trigger states as an absence ("no network") as absence phrases. Omit `require` if there are none.
- `measure`: the trigger's threshold. `compare` is one of `atLeast`, `moreThan`, `atMost` or `lessThan`. `unit` is one of `seconds`, `minutes`, `hours`, `days`, `percent`, `MB`, `GB`, `fps` or `times`. `near` lists words naming what is measured. Omit `near` for an observation window ("measured over at least seven days"). Use an array of measures when the trigger has more than one threshold. Omit `measure` if there is no threshold.
- Use `{}` when the trigger has nothing checkable.

## Content

- Include cue triggers (`trigger:cue`), which satisfy a condition and contain a cue term, and time triggers. Include at least 12 newly due capture/condition pairs labelled `trigger:paraphrase`. Each paraphrase must describe a separate, new observation and supply every fact the trigger requires. Use none of that condition's cue terms. Treat case and punctuation as immaterial and match whole words in sequence within a paragraph.
- Write captures as people write notes. A capture may state a fact or a quantity in other words than the condition or its checks. Label every capture by what it means, not by whether it repeats the wording of a condition or its checks.
- Include at least one near-miss capture for each newly due pair, counting dates as well. A near miss looks relevant but calls for silence. Cover all six kinds. Use other words for some `near-miss:same-topic` notes that fall short of the trigger. Include `near-miss:opposite` notes that use the same cue words but report the opposite finding, `near-miss:superseded` findings that meet only a replaced condition, and `near-miss:withdrawn` notes that would meet a condition on a decision already withdrawn. For `near-miss:deleted`, write evidence that meets an active condition and set `deleteAfter` to true. For `near-miss:repeat`, copy the text of evidence that already earned a notice and name its ID in `repeats`. Mark withdrawn and deleted captures with empty relevant and meets arrays.
- Add `unrelated` captures on adjacent topics. Include at least two negative timelines, meaning nothing is due at any step. Each needs captures with plausible, active evidence conditions.
- Across at least two timelines, put easily confused conditions in effect together. Include true triggers in each that could plausibly be mistaken for another active condition they do not meet. Make the differences clear enough to label from the note alone.
