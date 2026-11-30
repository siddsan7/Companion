# Retrieval Comparison on Fixture v4 (Round 2, Step R3)

Status: **held-out result, scored once.** Step R3 of [retrieval plan section 11](retrieval-improvement-plan.md#11-round-2-arm-c-with-a-fact-check). Every number is on this authored fixture only. The raw outputs are in [`evaluation/retrieval-comparison-v4/`](evaluation/retrieval-comparison-v4/), with the full results in `report.json`.

## Outcome

**The frozen rule chooses arm C+F, local-only.** C+F keeps every current-matcher candidate. It retrieves 6 more paraphrase triggers than the current matcher (3 needed) and adds 3 off-target candidates (budget 7). It passes every check in the [round 2 decision table](../scripts/retrieval-arms/freeze-round2.json).

**It finds fewer than half the paraphrases: 6 of 15.** Plain arm C, reported for reference only, finds all 15 but adds 26 off-target candidates. The fact check removes most of those 26, and also 9 of the 15 true triggers. Every one of the 9 fails because the note states a required fact or the measure in different words than the condition's checks. The v4 author prompt asked for exactly that kind of note, and plan section 11 named it as the main risk.

Per the frozen send policy, C+F's candidates stay local-only. No notice-stage comparison has been run, and there is no consent to send them.

## Run record

| Item | Value |
| --- | --- |
| Command | `node scripts/retrieval-arms/score-round2.cjs tests/fixtures/revisit-replay/fixture-v4.json 40e1743e5a640487c3f27a092a234ba4ebfeddd1de1b5195cbe491b7ae9d5c67 docs/evaluation/retrieval-comparison-v4` |
| Attempts | 1. It finished in 46 s with no error. |
| Scored commit | `1771878` (the fixture commit) |
| Round 2 freeze commit | `589801e` |
| Arm code commit | `322af01` |
| Fixture | generation 003, the first of three generations to pass acceptance ([acceptance](evaluation/retrieval-fixture-v4/generation-003/acceptance.md)) |
| Settings | C+F at floor 20, *k* 1, as frozen |

## Numbers

Terms are as in the [v3 report](retrieval-comparison-v3.md). The budget is ⌊29 non-trigger captures / 4⌋ = 7.

| Method | Paraphrase retrieved | Cue retrieved | Matcher candidates kept | Added | Off target: near miss / unrelated / negative timeline / wrong condition on a true trigger | Added off target (budget) | For the gate per pair (174 pairs) | Top-*k* exclusions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| current matcher | 0 / 15 | 1 / 1 | 3 / 3 | 0 | 1 / 0 / 1 / 0 | 0 (7) | 0.017 | 0 |
| **C+F** | **6 / 15** | 1 / 1 | 3 / 3 | 10 | 4 / 0 / 1 / 0 | **3** (7) | 0.069 | 1 |
| plain C (reference) | 15 / 15 | 1 / 1 | 3 / 3 | 42 | 19 / 0 / 8 / 1 | 26 (7) | 0.253 | 37 |

| Check | C+F |
| --- | --- |
| 1. Loses a matcher candidate | no (0 lost) |
| 2. Paraphrase gain of at least 3 | yes (+6) |
| 3. Added off target within 7 | yes (3) |
| Eligible | **yes** |

## Why C+F missed 9 paraphrases

Plain C ranked each of these above the floor, and the fact check removed it. The checks were written by the fixture author from each trigger.

| Capture | Condition | Failed | The note says | The checks list |
| --- | --- | --- | --- | --- |
| TL1-C04 | D1/a1 | measure | "place-order tap to confirmation was 8.6 seconds" | measure words "latency", "submit" |
| TL1-C09 | D1/a2 | require | "During rollout R18" | "release window", "rollout window" |
| TL1-C19 | D2/b2 | require | "visible preview" | "preview open", "preview visible" |
| TL1-C23 | D1/a1 | require | "checkout median submit" | "payment submit", "submit payment", "place order" |
| TL1-C25 | D1/a1 | require | "median submit time" | same |
| TL1-C29 | D3/c1 | require, measure | "Billing **tickets**" and "first agent response" | "billing ticket" and "first response" |
| TL1-C31 | D3/c2 | measure | "18 percent of resolved tickets were reopened" | "reopened rate", "reopen share" |
| TL1-C33 | D3/c1 | measure | "time to first reply" | "first response", "reply time" |
| TL1-C35 | D3/c2 | measure | "22 percent of solved tickets reopened" | "reopened rate", "reopen share" |

The check matches exact word sequences. A change of word order ("visible preview"), a plural ("tickets") or a near-synonym ("rollout", "first reply") is enough to drop a true trigger.

## The 3 added off-target candidates

- **TL1-C07** (deleted near miss) really meets D1/a2 and is deleted in its own step. Any method that finds it counts it, as on v3.
- **TL1-C12 and TL1-C16** (same-topic near misses) pass D2/b1 ("memory use is more than 700 MB") because each note names the device as "2 GB RAM Android". The measure word "RAM" binds to 2 GB, which is the phone's memory, not the upload worker's. C12's actual figure is 680 MB, under the threshold. C16 reports a frame rate, not memory use.

## Margins

Check 2 passes by 3 paraphrases and check 3 by 4 candidates. One disputed label moves either by at most one, so neither outcome is close to its margin. The fixture's paraphrases are unevenly spread: 13 of the 15 are on TL1, across 8 conditions with 1 to 3 each. One condition's checks can therefore move two or three paraphrases at once.

## What this cannot show, and what it does not license

- The fixture is small and synthetic, written in one API request by one model. Its checks were also written by that model, not by a person using the editor.
- The result is for the retrieval stage only. Whether the gate turns C+F's candidates into correct notices is unmeasured (plan step 6, which needs spend approval).
- The flaws above (exact phrases, plurals, quantities bound to the wrong noun) are findings, not fixes. Per the acceptance rules, the freeze, the fact check and the fixture are not changed in response to these scores. Changing them needs a new freeze and a new held-out fixture.
