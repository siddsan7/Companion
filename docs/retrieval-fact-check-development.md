# Arm C+F: Development Results (Round 2, Step R1)

Status: **development, seen. Not results.** Step R1 of [retrieval plan section 11](retrieval-improvement-plan.md#11-round-2-arm-c-with-a-fact-check). Fixtures v1 and v2 and the development cases were used to build the arms. Fixture v3 was read after its one scored run (step 5). Every number below is on these authored fixtures only. Nothing is frozen; freezing is step R2.

## What was built

All of it runs only in the replay harness. The app, the MSI, consent, stored candidates, the gate, and every file the step 5 scorer checks against its freeze are unchanged.

- **The fact check** ([`fact-check.cjs`](../scripts/retrieval-arms/fact-check.cjs)). It checks a condition's `checks` against a note using local rules, with no model and no network.
  - `require` facts must appear as whole words and not be negated. Negation means "not", "no", "never", "without", "yet to" or a "-n't" contraction within three words before.
  - A `measure` is tied to the closest quantity in its unit within the same sentence.
  - Quantities it reads:
    - digits and number words
    - "minute 17" and "half an hour"
    - decimals and thousands separators
    - ratios ("140 of 1,900", "four in ten", "690 of them")
    - rates ("14 times a second")
    - day ranges ("from 8 to 14 November", "all of 11 November")
    - differences between clock times
  - A measure without `near` is an observation window ("measured over seven days"), and any quantity in the note counts.
  - Every rejection names the fact that failed.
- **Arm C+F** ([`checked.cjs`](../scripts/retrieval-arms/checked.cjs)). It uses arm C's frozen scoring, but pairs that fail the check are removed before the floor and top-*k* are applied. The current matcher's candidates are never checked or removed.
- **Development checks** ([`dev-checks.json`](../scripts/retrieval-arms/data/dev-checks.json)). These are checks for 28 condition versions across the four sets, keyed by trigger. I wrote each from its trigger alone, as a user would in the editor, with common alternative words. `require` holds the qualifiers a same-topic note could fail (environment, state, device, cause), and `measure` holds the threshold. Five conditions have nothing checkable and pass unchecked.
- **Sweep** ([`fact-check-dev.cjs`](../scripts/retrieval-arms/fact-check-dev.cjs)). It sweeps floor and *k* offline over the runs already recorded through the desktop app: step 2's v1, v2 and development runs, and step 5's v3 run, checked against the approved hash. The full output is in [`evaluation/retrieval-fact-check/development-sweep.md`](evaluation/retrieval-fact-check/development-sweep.md).
- **Tests** ([`retrieval-fact-check.spec.js`](../tests/retrieval-fact-check.spec.js)): quantity parsing, negation, measure binding, malformed checks, check-before-top-*k*, and matcher candidates untouched. They use invented sentences, not fixture text.

## Development numbers (development, seen)

Chosen setting: **floor 20, *k* = 1**, the same as arm C's frozen setting. The rule: stay within the budget on every set, then most paraphrases, then fewest added off target, then smallest *k*, then highest floor. Lower floors add nothing on v1, v2 or v3 and go over budget on the development cases. A larger *k* changes nothing at floor 20.

| Set | Current matcher: paraphrase | Plain C: paraphrase | Plain C: added off target | **C+F: paraphrase** | **C+F: added off target** | Budget |
| --- | --- | --- | --- | --- | --- | --- |
| v1 | 0 / 4 | 2 / 4 | 0 | 1 / 4 | 0 | 4 |
| v2 | 0 / 4 | 4 / 4 | 0 | 3 / 4 | 0 | 5 |
| dev | 0 / 3 | 1 / 3 | 1 | 1 / 3 | 1 | 2 |
| v3 | 0 / 12 | 11 / 12 | 17 | 12 / 12 | 2 | 5 |
| **All** | 0 / 23 | 18 / 23 | 18 | **17 / 23** | **3** | |

Every matcher candidate is kept on every set, and cue triggers are unchanged. The stop rule in plan section 11 is not triggered.

## What the numbers mean

- **v3 looks almost perfect, and that is expected, not evidence.** I wrote v3's checks after reading v3's notes. The words I listed ("picked it up", "submission", "console") match how this one author phrases things. Treat the v3 row as an upper bound.
- **v1 and v2 are the fairer signal, and they show the cost.** Their notes were written to avoid the trigger's words. Two true triggers were removed out of the 6 plain C found on v1 and v2:
  - v1 EC3, "the laptop **lost power** mid-write". The checks list "power loss" and "power cut" but not "lost power".
  - v2 ED5, "had no wireless network **for three days**, so her completed report **stayed** on the tablet". No measure word ("waiting", "stuck", "queued"…) sits next to the quantity.

  Both are wording gaps of the kind plan section 11 predicted. Before the parser additions listed above, v2's indirect measures ("690 of them left", "14 times a second", "140 of 1,900") also failed. Those patterns were added after reading v2's notes.
- **The remaining off-target candidates show the check's limits.**
  - E212 is deleted in its own step. It really does meet the condition, so any method would flag it.
  - v3 E401 ("A driver **lost** cellular service… the server was still **waiting**") passes the receipt-removal check, because "lost" and "waiting" appear in the note, just not about the receipt.
  - dev EN31 passes because its required phrase "mobile data" is also the topic.

  The check matches words, not who or what they are about.

## For step R2

- Freeze C+F at floor 20, *k* = 1, together with the fact-check code and the decision table rows 1–3.
- The author prompt for v4 needs `checks` in the condition schema, written as the user would confirm them. It also needs the sentence from plan section 11 saying that notes may use other words for the same facts. v1 and v2 show that this is where C+F loses true triggers, so v4 should test it rather than hide it.
- The validator needs to check that every evidence condition's `checks` are well formed (`validateChecks`). The label reviewer should confirm that each condition's checks match its trigger.

## Reproduce

```powershell
node scripts/retrieval-arms/fact-check-dev.cjs
```

```powershell
npx playwright test tests/retrieval-fact-check.spec.js
```
