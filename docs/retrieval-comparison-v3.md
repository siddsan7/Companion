# Retrieval Comparison on Fixture v3 (Step 5)

Status: **held-out result, scored once.** Step 5 of the [retrieval plan](retrieval-improvement-plan.md) (section 4.5). Every number is on these authored fixtures only. The raw outputs are in [`evaluation/retrieval-comparison-v3/`](evaluation/retrieval-comparison-v3/), and `report.json` holds the full results.

## Outcome

**Neither arm is eligible, so the frozen rule ships nothing (decision table row 7).** Both arms retrieve many more paraphrase triggers than the current matcher: C gets 11 of 12, E gets 9 of 12. But both add far more off-target candidates than the frozen budget allows. C adds 17 and E adds 20, against a budget of 5. The notice stage (plan 4.6) was not run. Its check can only make an arm ineligible, never eligible, so running it would not change this result.

## Run record

| Item | Value |
| --- | --- |
| Command | `node scripts/retrieval-arms/score-comparison.cjs tests/fixtures/revisit-replay/fixture-v3.json 4ce8fe7192714429e4b679435ed8057c84266db1b6fbec93195020e39a523660 docs/evaluation/retrieval-comparison-v3` |
| Attempts | 1. It finished in 41 s with no error. |
| Scored commit | `988aa5b` (main after PR #33) |
| Freeze commit | `76e14f3` |
| Fixture commit | `d110d9b`, which descends from the freeze |
| Arm code commit | `1d90f37` |
| Fixture hash | `4ce8fe7192714429e4b679435ed8057c84266db1b6fbec93195020e39a523660`, the approved hash in [the acceptance record](evaluation/retrieval-fixture-v3/generation-001/acceptance.md) |
| Settings | Frozen in [`freeze.json`](../scripts/retrieval-arms/freeze.json): C floor 20, *k* 1; E τ 0.35, *k* 1 |

## Numbers

Terms are as in the [development results](retrieval-arms-development.md). A **pair** is one active evidence condition considered for one capture. A candidate is **off target** when the labels do not say its capture meets its condition. **Added off target** is the arm's off-target count minus the current matcher's. The budget is ⌊23 non-trigger captures / 4⌋ = 5.

| Arm | Paraphrase retrieved | Cue retrieved | Matcher candidates kept | Added | Off target: near miss / unrelated / negative timeline / wrong condition on a true trigger | Added off target (budget) | For the gate per pair (66 pairs) | Most per capture | Top-*k* exclusions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| current matcher | 0 / 12 | 2 / 2 | 10 / 10 | 0 | 4 / 0 / 3 / 0 | 0 (5) | 0.136 | 1 | 0 |
| C | 11 / 12 | 2 / 2 | 10 / 10 | 30 | 16 / 1 / 4 / 3 | **17** (5) | 0.561 | 2 | 21 |
| E | 9 / 12 | 2 / 2 | 10 / 10 | 31 | 16 / 1 / 5 / 5 | **20** (5) | 0.576 | 2 | 21 |

Decision checks from `report.json`, recomputed from the table:

| Check | C | E |
| --- | --- | --- |
| 1. Loses a matcher candidate | no (0 lost) | no (0 lost) |
| 2. Paraphrase gain of at least 3 | yes (+11) | yes (+9) |
| 3. Added off target within 5 | **no (17)** | **no (20)** |
| Eligible | no | no |

## Where the extra candidates went

- **Near misses (12 added off target by each arm, the same 12 captures).**
  - 6 same-topic: E106, E112, E115, E202, E206 and E208. Each note is about the condition's measure but falls short, for example a staging run, a canceled export, a 3-minute wait or an uncommitted correction.
  - 3 opposite: E104, E204 and E210. The current matcher already catches each one through its cue term, and the arm adds the other confusable condition.
  - 2 deleted in the same step: E110 and E212.
  - 1 superseded: E102, which meets only the replaced version of D1/C1.

  Both arms score topic, not whether the threshold or state in the trigger is met. The repeat copies E108 and E214 also get candidates, but those are marked duplicates and are not counted for the gate.
- **Wrong condition on true triggers (C 3, E 5).** These come from the confusable pairs in T1 (queue wait vs render time) and T2 (scanner vs console). Both arms attach the cue triggers E113 and E213 and the paraphrase E203 to the other condition. E also does this with the paraphrases E101 and E105.
- **Paraphrase misses.** C misses E203 (D2/C5): it ranks D2/C4 first, and *k* = 1 then leaves out the right condition. E misses E203 the same way, and also E101 and E105 (D1/C1), where it picks D1/C2.
- **Unrelated and negative timelines.** Both arms add the unrelated note E215 in T2 and the same-topic near miss E401 in the negative timeline T4. E also adds the unrelated note E403 in T4.

## Margins

No check is near its margin. Check 3 fails by 12 (C) and 15 (E), so one disputed label could not change the outcome. Check 2 passes by 8 and 6. If both arms had been eligible, C would have led E by 2 paraphrases, 1 short of the 3 that row 5 needs to prefer E.

## What this cannot show, and what it does not license

- The fixture is small and synthetic, and every case was written by one Codex session.
- Off-target candidates go to the gate, not straight to a notice. This result says the arms would send many more pairs for the gate to reject. It does not measure how many the gate would reject.
- Per the acceptance rules, the freeze, the settings and the fixture are not changed in response to these scores. A changed method would need a new freeze and a new held-out fixture.
