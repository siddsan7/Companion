# Plan: Revisit Retrieval for Paraphrased Evidence

Status: **steps 1–5 done; neither arm was eligible on fixture v3 ([result](retrieval-comparison-v3.md)). Section 11 plans a second round.** This plan proposes how to find out which retrieval change actually helps, and only then how to ship it. Revised after two rounds of adversarial review; see the [review log](#review-log).

Terms used below:

- **Retrieval** is the local step that turns one piece of new evidence into **revisit candidates** (D45). Today it uses no model of any kind.
- **Gate** is the hosted-model step that answers "does this evidence meet the condition?" (D46, ADR 0007).
- **Paraphrase trigger** is evidence that meets a condition and shares none of its cue terms as whole words (D52-I01).
- **Embedding** is a list of numbers that a small language model produces for a piece of text, such that texts with similar meaning get nearby lists. **Cosine similarity** is the usual closeness score between two embeddings.
- **BM25** is a standard keyword-ranking formula: a shared word counts for more when it is rare across the collection being searched.
- **Arm** is one retrieval method scored in the comparison.
- **Development fixtures** have already been looked at while designing a method. A **held-out fixture** is written after the method and the decision rule are frozen, and is scored once.

## 1. Problem, with evidence

From the [gate evaluation report](revisit-gate-eval-report.md) (PR #29) and the [replay report](revisit-replay-report.md):

- In the proposed system, every `trigger:paraphrase` in fixture v1 (4) and v2 (4) was a **retrieval miss** in every run, so no gate saw them. The proposed system scores the same Set-F1 with Opus, Sonnet and Haiku: 0.800 on v1 and 0.833 on v2. With labelled evidence, Opus reaches 1.000 on v2.
- The replay report already scores the retrieval stage without a model: on v1, cue triggers 4 of 4 have a candidate, paraphrase triggers 0 of 4.
- The **document-search baseline**, a cruder lexical method that searches whole decision notes (choice, reasons, alternatives, all versions) for two shared distinctive words, found **2 of 4** v1 paraphrases (`app/revisit-replay.js:165-179`; report, "results by kind"). It also raised stale-state and false alarms, but it shows that plain words outside the cue list carry signal.

Two limits on what fixing retrieval can achieve:

- On **v1**, no model met any of the four paraphrases even with labelled evidence; the report attributes this to fixture ambiguity and the gate's repeat rule (report findings 3 and 4). Retrieving them would not raise v1's score.
- On **v2**, the repeat rule rejected a distinct incident (ED5) in 8 of 15 labelled runs. Better retrieval feeds a gate that has its own known weakness.

So a retrieval gain must be measured on retrieval **and** on the resulting notices; recall alone is not success.

The cause in code: `matchCondition` creates a candidate only when a paragraph contains a cue term, or when the evidence is a linked or associated source (`app/revisit-match.js:30-35`). Shared trigger words only add a recorded reason and a small score (`app/revisit-match.js:40-44`). The spec names the next step: "If the evaluation shows lexical retrieval is the limiting stage, that is a later, separately approved change to D25" ([decision-revisit-spec](decision-revisit-spec.md), Out of Scope).

The eight known paraphrases (development fixtures; quoted to explain the options, not to tune them):

| Fixture | Condition cue terms | Paraphrase evidence uses |
| --- | --- | --- |
| v1 EA3 | lexical search, recall, paraphrased | "reworded their questions", "keyword finder missed about four in ten" |
| v1 EB4 | decoder, flac (opus after edit) | "lossless tracks", "Ogg voice memo", "built-in audio engine" |
| v1 EC3 | sqlite, corrupt, corruption | "music library file would not open after the laptop lost power" |
| v1 ED5 | sync, conflicts | "losing changes when two devices save at once" |
| v2 EA3 | checkout, abandonment, hosted payment page | "card-entry screen our payment provider hosts", "left without paying" |
| v2 EB4 | vector tiles, fps, frame rate, panning | "the map the phone draws itself refreshed only about 14 times a second" |
| v2 EC4 | magic link, delivery, delayed | "one-time sign-in messages reached inboxes three or more minutes after" |
| v2 ED5 | wi-fi, upload queue, stuck | "no wireless network for three days ... report stayed on the tablet" |

None differ from the cue terms only by word ending. Most describe the same event with different concepts.

## 2. Options compared

| Option | How it works | Fit for the paraphrases above | Network or hosted model at retrieval? | Inspectable? | Volume and cost | Main cost |
| --- | --- | --- | --- | --- | --- | --- |
| A. Stemming | Reduce words to a stem before cue matching. | Weak: none of the 8 differ only by word form. | No | Yes | Small rise | Small code change. |
| B. Synonym list or offline thesaurus | Expand cue terms with listed synonyms. | Weak: general thesauri do not link "FLAC" to "lossless". | No | Yes | Rises with words that have many senses | List or data file to maintain and ship. |
| C. State-aware lexical ranking | Score each **active** condition against the evidence with BM25 over the condition's trigger, label, and the decision's choice and reasons, so rare shared words count most. Top *k* above a score floor become candidates. Superseded and withdrawn versions are never scored, which removes the baseline's stale-state errors. | Plausible for some: the cruder baseline already found 2 of 4 on v1. Not for pure concept shifts ("lossless" for FLAC). | No | Yes: reasons list the shared words | Bounded by *k* and the floor | Moderate code change; no new dependency. |
| D. User-authored alternate phrasings | Already supported: cue terms are an OR list of up to 20 (`app/decisions.js:44`). An editor hint could ask for other wordings. | Helps only for wording the author adds; a paraphrase trigger is defined by cue overlap, so this moves cases from paraphrase to cue rather than solving paraphrase. | No | Yes | Small | UI copy only. Recommended as a cheap independent improvement. |
| E. Local embedding similarity | Embed triggers and evidence passages with a small model shipped in the installer; a passage above threshold τ creates a candidate, top *k* per evidence. | Designed for concept-level rewording; actual yield for a small offline model is unmeasured. | No network; a local model runs | Partly: a score and the scored span, not a shared word | Bounded by τ and *k* | New runtime and model in the MSI, async inference, determinism, upgrade and consent work (section 5). |
| F. Send more pairs to the gate | Skip or widen retrieval; the gate sees many more pairs. | Yes if the gate judges well. | Yes: far more capture text leaves the PC | n/a | Up to evidence × active conditions per check | Contradicts ADR 0007's bounded exception; the zero-false-positive result covers labelled relevant pairs only. |
| G. Hosted model retrieval call | One hosted call per evidence: "which conditions does this touch?" | Probably | Yes | Weak | One call per evidence | Contradicts the spec's model-free retrieval and D25; the production model route is closed today. |
| H. Local preview without sending | Any new-method candidate is shown locally as "possible match, not checked" and never sent automatically; the user can send it manually. | Combines with C or E | No | Yes | No added automatic sends | Puts remembering back on the user for these cases, partly against ADR 0007's purpose. |

### Recommendation

**Do not choose the production method yet. First run a cheap, preregistered comparison inside the replay harness, then ship the winner behind its own consent.**

1. Build arms C (state-aware lexical) and E (local embedding) **as evaluation arms in the replay harness only**, alongside the current matcher. Nothing ships in the app at this stage: no MSI change, no consent change, no change to stored candidates.
2. Develop both on v1 and v2, then freeze the methods **and a decision rule** before a held-out fixture v3 exists.
3. Score v3 once, at the retrieval stage (free) and, with your approval, at the notice stage through the gate.
4. Apply the frozen rule. My expectation, not a measurement: E will retrieve more concept-level paraphrases, and C will be cheaper and easier to inspect. The proposed rule prefers C unless E is clearly better (section 4), because E brings packaging, determinism, upgrade and consent work that C does not.
5. Whichever wins ships with semantic-only candidates **held locally (option H) until you separately enable automatic sending for them** (section 3).

Also recommended, independent of the comparison: the editor hint from D, which costs little.

Why not ship E straight away, as the first draft proposed: the review showed that E's production cost is much larger than the draft stated (section 5), that a cheaper lexical arm already shows signal, and that retrieval recall alone may not move notices because of the gate's own limits.

## 3. How this squares with D25, ADR 0002, ADR 0007 and offline operation

- **D25** ("Start with inspectable local text retrieval"). Arm C stays within D25: local, lexical, inspectable. Arm E revises D25 for revisit retrieval: still local and offline, but a score is less self-explaining than a shared word. Chat context discovery (D25-I01..I04, ADR 0002) is not changed by either arm.
- **Wording.** "Retrieval uses no model" in the spec's Solution would no longer be true under E. The accurate statement becomes: "retrieval uses no hosted model and no network; arm E runs a local model whose output a fixed rule turns into candidates." D44 (no model decides **whether** to check) still holds: every evidence event is still matched against every active condition.
- **ADR 0007 and consent.** The current consent is a single Boolean and a cap (`app/revisit.js:529-536`), granted for cue-term and link candidates. A new candidate path would, on upgrade, send a new class of passages under that old consent once the production gate opens. Therefore:
  - candidates from a new path carry their method;
  - they are held locally in a **new, distinct state** ("possible match, not sent"), not the existing `held` state, whose retry action would move them to pending;
  - the method and consent version are checked for **every passage in an automatic package, including earlier-outcome history**: today any judged candidate for the condition enters later packages (`app/revisit.js:286-291`), so a manually sent new-method candidate would otherwise reach the model again inside a later cue-term package under the old consent. Tests: manual send then a cue-term send, revocation, retry;
  - whether candidates that accumulated before opt-in may be sent automatically once you opt in is your decision (open question 5);
  - the user turns these on through a **separate, versioned consent** for that method;
  - the enabling screen states that these candidates come from meaning or word-overlap similarity;
  - ADR 0007 and D46-I03 are amended to describe the new boundary; an upgrade test starts with old consent enabled and verifies zero sends of new-method candidates.
- **Offline.** For E, the runtime, model, tokenizer and licence files are inventoried and hashed in the MSI build (the build copies an explicit file list, `scripts/build-windows.cjs:44-66`, so a `package.json` entry alone does not ship anything). Nothing is downloaded at install or run time. Offline is tested at process level (section 7), not only with JavaScript stubs.
- **New ADR: yes, if E wins** (ADR 0008, revising D25 for revisit retrieval and amending ADR 0007's consent). If C wins, an ADR amendment to ADR 0007 is still needed for the consent change, and D45 gains a new item. Either way a new decision **D59** in `decision-revisit-spec.md` carries the implementation items, and the Glossary entry for Revisit Candidate is updated ("a local match" rather than "a local text match").
- **Exception to the frozen-fixture rule.** The evaluation spec puts "tuning retrieval ... against the frozen fixtures" out of scope. This plan asks you to approve, explicitly, using v1 and v2 as development fixtures for retrieval only, with all post-change v1/v2 numbers labelled "development, seen" and never reported as results. The gate prompt and parser are not tuned.

## 4. Measurement design

### 4.1 Extend the existing scorer (no method change)

The replay already scores the retrieval stage. Extend it so that each stage is recorded **when it happens**: pair scored, excluded by top-*k*, candidate created, marked duplicate, withdrawn, eligible for the gate, sent, parsed, notice raised. Today the runner snapshots after any same-step deletion and attributes misses using final candidate status (`scripts/revisit-replay-runner.cjs:89-111`, `scripts/revisit-replay.cjs`), which can hide why a due pair failed. Report candidates per evidence-condition pair as well as per evidence event. Check: with the current matcher, existing v1 numbers are reproduced exactly.

### 4.2 Develop on v1 and v2

Pick C's score floor and *k*, and E's model, τ and *k*, on v1 and v2. Report these as "development, seen".

### 4.3 Freeze before v3 exists

Commit one file holding: each arm's complete executable configuration (code commit, model name and file hash, τ, floor, *k*, tie-breaking), the production send policy used for scoring (opt-in state, per-check cap, queue order, notice deadline), the gate model, repeat count and aggregation for 4.6, the invalid-run policy, and the **decision table** below.

Proposed decision table, for you to confirm or change (open question 2). Rows 1–4 are checked for each arm; an arm that fails any of them is ineligible. Rows 5–7 then choose among the eligible arms.

| Order | Check, applied to each arm separately against the current matcher | Result |
| --- | --- | --- |
| 1 | Loses any cue-term or linked candidate that the current matcher creates. | Arm is ineligible. |
| 2 | Retrieves fewer than 3 more paraphrase triggers (of at least 12). | Arm is ineligible. |
| 3 | Adds more than *B* off-target candidates in total: on near misses, on unrelated captures, on negative timelines, and for a wrong condition on a true-trigger capture. *B* is an absolute count fixed at freeze (proposed: 1 per 4 non-trigger evidence events), so a control with zero off-target candidates is handled. | Arm is ineligible. |
| 4 | If 4.6 runs: fewer correct notices than the control, any added counted false positive, or any cue notice lost or delayed under the frozen send policy. | Arm is ineligible. |
| 5 | Both C and E eligible. | Ship C, unless E retrieves at least 3 more paraphrase triggers than C. |
| 6 | One eligible. | Ship it. |
| 7 | None eligible. | Ship nothing; report the result. |

Margins of 3 cases out of 12 are 25 percentage points, and one disputed label can move a result by one case; the report lists every case near a margin. If 4.6 is not run, a winning arm can be built but its candidates stay local-only (section 3) until a notice-stage result exists.

Git commit order shows the configuration was recorded before v3. It does not prove blind authorship; 4.4 addresses that.

### 4.4 Write v3 independently

- **Author:** a different model family from the one that reviews it, given a **schema-only example** with no v1 or v2 content (today's generator embeds v1, `scripts/gate-eval/generate-fixture.cjs:14-35`, so v2 is not independent of v1). Proposed: Codex writes, Claude reviews labels, or the reverse (open question 3). The author's prompt does not mention embeddings, BM25, τ or arms, and is committed with the freeze in 4.3.
- **Selection:** acceptance rules are committed with the freeze, and the **first generation that passes them is the scored fixture**; no choosing among passing generations. Rules: the validator counts quotas on actual due pairs, not on step kinds (today it counts kinds, `app/revisit-replay.js:52-53`, and `due` is derived from `meets`, so a missing `meets` can pass the perfect-answer audit); paraphrases are checked against the production cue normalisation; each paraphrase reports a new, separate observation and states the facts the trigger needs (the v2 rule, kept because of the repeat-rule problem in the gate report).
- **Reviewer:** sees cases and labels, never arm outputs. May fix label errors only; every disagreement and every rejected generation is kept.
- **Blindness:** the session that develops the arms does not open v3 until the frozen script has produced the scores. The label reviewer is therefore a separate, fresh session, even when it is the same model family as the developer.
- **Coverage:** keep the full D52 mix (cue, paraphrase and time triggers; all six near-miss kinds; two negative timelines), and add: at least 12 paraphrase triggers; same-topic near misses written in other words; unrelated captures on adjacent topics; **both negative timelines with plausible active conditions** (a timeline with no conditions cannot expose a false candidate); confusable conditions spread across several timelines, not one large easy ledger; true-trigger captures that could also match a different condition.
- **Freeze** with its hash before any scored run.

### 4.5 Score retrieval on v3 once (free)

Report every arm, including losers: paraphrase candidate recall; candidates on near misses, unrelated captures and negative timelines, per pair and per event; top-*k* exclusions.

### 4.6 Notice stage on v3 (needs your approval and a spend cap)

Retrieval recall can rise without notices improving (section 1). The notice stage runs the exact packages each arm would send through the gate, against the current matcher as control, reporting notice recall, counted false positives, repeats, invalid replies, and characters sent. It runs under the **frozen production send policy** (4.3), not the evaluation's cap of 100, so that delayed or displaced cue notices show up; notices raised before a same-step deletion and actual sends are recorded separately. The PR #29 harness needs changes first: a one-attempt mode (the runner sets cap 100 and a malformed reply can return a candidate to pending, `scripts/revisit-replay-runner.cjs:35`), invalid replies counted in the proposed cell, results grouped by method and commit, and separate spend caps for generation and evaluation with one run at a time (the current spend check reads the cap before recording a charge).

Cost basis: the scored grid in PR #29 (3 models × 2 cells × 5 runs, v1 and v2) cost **$3.24** at list prices ($1.28 for v1 + $1.96 for v2, summed from the report's per-cell costs); the report's $5.12 total also includes 30 superseded runs. The v2 retrieved-evidence cells alone cost $0.88. As a rough guide only, three retrieved-evidence arms (control, C, E) at twice v2's call volume and the same cost per call would be about $5.30, before extra candidates and longer histories. No estimate is given for approval until 4.5 has produced per-arm candidate counts and package sizes; the approval request then prices exactly the frozen grid.

### What this cannot show

v3 is small and synthetic; results are "on these authored fixtures" only. A model-written fixture may phrase paraphrases differently from real captures. The runner drives one quick capture per step with no source links, so batched intake, real re-imports and source-generation changes are tested in app tests (section 7), not in the fixture.

## 5. Production work if a new arm wins (verified against the code)

These items are why E costs much more than C. Most apply to C too, in lighter form.

- **Synchronous matcher, four call sites.** `matchCondition` is called in `match` (`app/revisit.js:202`), duplicate recovery (`app/revisit.js:61`) and dispatch verification (`app/revisit.js:353`, `:359`). E needs async inference. C stays synchronous.
- **C must not depend on the live ledger.** Classic BM25 takes word rarity and document length from the collection, so adding an unrelated condition or editing a decision's reasons would change scores without changing the condition version. C therefore uses **fixed statistics**: word rarity from a frozen word-frequency list shipped with its configuration, and a fixed length normalisation. A score depends only on the condition version, the decision version and the evidence, and the receipt binds the decision version. Ties between competing conditions for the same capture break by condition ID. Both development fixtures have at most one active evidence condition at any capture (fixture files), so before the freeze the development set gains authored cases with competing conditions and unrelated ledger growth; these extra cases are development material and are not scored as results.
- **Dispatch verification needs a receipt, not a score.** The final check before sending verifies the exact source admission, current condition, consent, earlier outcomes and their passages, and rebuilds the package text for equality (`app/revisit.js:336-365`). For a new method, the candidate stores a versioned receipt: method and configuration hash, source admission, condition version, and each passage's offsets and digest. Verification reconstructs passages from verified source text by those offsets, keeps the package equality check, and verifies historical candidates under their recorded method. Tests: restart, model or configuration upgrade, source removal, condition edit and consent revocation between preparation and dispatch.
- **Durable work items for E.** Matching and the `seen` write happen inside the reconciliation lock (`app/revisit.js:194-202`, reached from `:465`), and saving a decision sweeps all existing evidence into `seen` (`app/revisit.js:193`). A snapshot alone is not enough: a failed inference left unseen could be swept by a later save, and a retry against a newer ledger could fire a condition created after the evidence arrived. So, inside the lock, lexical matching completes as today and a **semantic work item** is written that records the source admission and the exact set of conditions eligible at admission. Inference runs outside the lock. Committing a result re-enters the lock and atomically checks that the item is still pending and its targets still eligible, so two processes (desktop and scheduled worker) cannot both commit it. Item states: deferred for budget, retryable failure, stale target, completed with no match, completed with candidates. Capture, lexical matching and review-by dates keep working if the model fails to load. Tests: concurrent desktop and worker checks, a decision save during inference, retry after restart.
- **Duplicate identity.** The fingerprint hashes the ordered list of stored passage texts (`app/revisit-match.js:47-49`), and representative selection groups by it and re-matches with the current matcher for recovery (`app/revisit.js:50-76`, `:223-266`). Sorting offsets would not fix this: the same passage moves when a copy gains a preamble, and different methods can select different spans of the same evidence. The rule proposed: existing `v2:` fingerprints and their lookup stay unchanged; deduplication for new-method candidates uses an **exact-content identity** (digest of the normalised matched text, independent of method and position); offsets live only in the verification receipt; a judgment transfers only between candidates with the same exact-content identity and only under the existing source-generation checks. Partial overlap between different spans never shares a judgment. Tests: mixed-method copies, a copy with a preamble, title-only edits, representative removal, restoration into a new source generation.
- **Forward-only rollout.** Evidence already marked seen is not rematched (`app/revisit.js:198-199`); this preserves the rule that a condition never fires on material that existed before it. Old misses stay missed; the plan says so rather than clearing `seen`.
- **Volume and queue.** Top-*k* exclusions are recorded, not silently dropped. The send queue is ordered by age and source identity (`app/revisit.js:315`), so semantic candidates could delay cue-term candidates; lexical candidates get priority or a reserved share of the per-check cap. Add a per-day request bound and report oldest pending age, oversize holds and characters sent. The cap applies per check, and quick capture runs a check per capture, so a per-check cap alone does not bound a day. A daily send cap still lets held work pile up, and strict lexical priority could defer new-method work forever, so production work also needs: a fair share of each check for new-method candidates after cue-term ones, a daily reservation shared atomically by desktop and worker, a retention limit for held candidates, and a capture-latency limit (inference must not delay the capture response, which today awaits the full check). The numbers are yours to set before production work (open question 6).
- **Scored span.** For E, a window is scored but the gate receives passages; the stored passage is the winning verbatim span with exact offsets, not the paragraph's first 2,000 characters, so the gate sees what matched. Inference work is budgeted per check (tokens, windows, time), and ties break by stable source identity. Captures have no length limit at admission, so this budget matters.
- **Packaging (E only).** Inventory and hash runtime, model, tokenizer, configuration and licences. Measure MSI size, installed size, cold start and peak memory in the window and in the scheduled worker. Whether an inference runtime loads under the packaged Electron is unverified and is the first thing the E prototype checks.
- **UI.** Notices render the gate's reason; candidate rows render match reasons (`app/decisions-view.js`). Showing "matched by meaning, score 0.xx" on a notice needs a new field.

## 6. False positives and volume

- The gate's **zero counted false positives over 60 scored runs** covers cue-term candidates and labelled relevant pairs only. Deleted near misses received "meets" from the gate and were not counted only because the capture was deleted in the same step. This result says nothing about semantically similar but unrelated captures and must not be quoted as evidence that the gate will reject new-method candidates.
- Volume is measured model-free in 4.5, per pair and per event; added model calls are measured in 4.6.
- In production, each automatic request draws on your Codex allowance. With new-method candidates held locally until you opt in, the change adds **no** automatic requests until that consent is given.

## 7. Tests to add

- **Scorer extension:** stage-by-stage records on a hand-computed toy timeline; the current matcher reproduces existing v1 numbers.
- **Arm unit tests:** above and below threshold, top-*k* cut with recorded exclusions, cue-term candidates unchanged when a new arm is on, stale condition versions never scored.
- **Determinism:** two fresh processes give identical receipts; threshold-adjacent and tied inputs resolve the same way.
- **Receipt verification:** the cases listed in section 5.
- **Consent:** upgrade with old consent on sends zero new-method candidates; enabling the new consent sends them within the cap.
- **Offline at process level (E):** match with the network adapter disabled or the process firewalled, in the window and the scheduled task.
- **Failure:** a missing or corrupt model file leaves capture, lexical matching and review-by dates working, records a retryable failure, and does not mark evidence seen for that method.
- **Duplicates and removal (D47, D49):** the cases in section 5.
- **Existing tests:** `tests/revisit-replay.spec.js:55-56` and `:75` assert a paraphrase retrieval miss on v1; they keep running against the current matcher arm. All revisit, decisions and dispatch tests still pass.
- **Installer (E):** clean offline standard-user install and upgrade, with a match from the desktop and from the registered task with the window closed.

## 8. Steps and rough effort

Each step is a small PR stacked on the previous one; none is pushed to `main`.

| Step | Work | Rough size |
| --- | --- | --- |
| 1 | Extend the replay scorer to record each stage (4.1); no method change | 1 session |
| 2 | Arms C and E in the harness only; E prototype checks that a runtime loads under packaged Electron; development numbers on v1/v2 ([development results](retrieval-arms-development.md)) | 2 sessions |
| 3 | Freeze configuration and decision rule (4.3) | under 1 session |
| 4 | Write, review and freeze v3 (4.4) | 1 session |
| 5 | Score retrieval on v3; report (4.5) ([result: neither arm eligible](retrieval-comparison-v3.md)) | under 1 session |
| 6 | Optional: harness changes and notice-stage run on v3 (4.6), after spend approval | 1–2 sessions |
| 7 | If an arm wins: ADR and D59, then production work (section 5) | C: 2–3 sessions; E: 5–7 sessions |

"Session" means a focused working session of the size of PR #29's pieces; it is a judgment from that PR, not a measured rate. Steps 1–5 cost about 5 sessions and no money if v3 is written through a subscription tool rather than the paid API. Adding step 6 and step 7 gives about **8–10 sessions with C, or 11–14 with E**. "Shipped" here means built, tested and available in the app with new-method candidates local-only; automatic sending additionally needs your consent decision and, for production, the still-deferred Codex readiness gate, which this plan does not cover.

## 9. Out of scope

- Changing chat context discovery or chat packages (D25-I01..I04, ADR 0002).
- Any hosted model or network call during retrieval.
- Changing the gate prompt, the reply parser or the repeat rule (report findings 4 and 5 need their own fixture version).
- Graph memory, hosted reranking, fine-tuning or training.
- Editing v1 or v2, or tuning anything on v3.
- Opening the production Codex gate.
- Rematching evidence already marked seen.

## 10. Open questions for you

1. **Exception and direction.** Approve using v1/v2 as development fixtures for retrieval (an explicit exception to the frozen-fixture rule), and the compare-then-ship approach?
2. **Decision table.** Accept the table in 4.3 (minimum gain of 3 of 12 paraphrases, off-target budget *B* of 1 per 4 non-trigger events, no lost cue notices, C preferred unless E is 3 better), or set your own margins?
3. **v3 authorship.** Codex writes and Claude reviews (no paid API; uses subscriptions), or one paid API generation like v2 (about $0.50)?
4. **Notice-stage run.** Run 4.6 with a spend cap set after 4.5's measured candidate counts, or stop at the retrieval result (a winner then stays local-only)?
5. **Consent.** Agree that new-method candidates stay local until you enable a separate consent for them? And once you enable it, may candidates that accumulated before then be sent, or only new ones?
6. **Limits for production.** Before step 7: a daily request limit, how long held candidates are kept, and the longest acceptable delay added to a quick capture.

## 11. Round 2: arm C with a fact check

### Why

On fixture v3 both arms found most paraphrase triggers (C 11 of 12, E 9 of 12) but added 17 and 20 off-target candidates against a budget of 5 ([result](retrieval-comparison-v3.md)). Nearly every off-target candidate was a note on the right topic that lacked one fact the condition requires: the wrong environment (staging, training), a value under the threshold, a job that was canceled or a correction that was not committed, or a measure belonging to the other of two similar conditions. The arms rank topic. Nothing checks whether the note states the condition's facts.

### Design

A **fact check** is a local, rule-based filter applied to an arm's proposed pairs. It uses no model and no network, and every rejection names the fact that failed, so it stays inspectable (D25).

- **Condition checks.** Each evidence condition carries `checks`, the checkable parts of its trigger:
  - `require`: a list of fact groups. Each group is a list of alternative words or phrases. At least one alternative from every group must appear in the note as whole words, and it must not be negated. A word counts as negated when "not", "no", "never", "without" or "yet to" comes within the three words before it.
  - `measure` (optional): a comparison (`atLeast`, `moreThan`, `atMost` or `lessThan`), a value, a unit (seconds, minutes, hours, days, percent, MB, GB, fps or times), and `near`, the words that name what is measured. For each `near` word in the note, the check finds the closest quantity in that unit within the same sentence. The measure passes when one of those closest quantities meets the comparison.
  - Quantities: a number in digits or words with a unit ("12 minutes", "fourteen minutes", "twice"), "minute 17", "half an hour", and the difference between two clock times (HH:MM) in the same note, placed where the later time is written.
- **Arm C+F.** Arm C scores pairs exactly as frozen. Pairs at or above the floor that fail the fact check are dropped **before** top-*k*, so the check, not the higher topic score, picks between similar conditions. Each dropped pair is recorded with the fact that failed. Candidates from the current matcher are not checked and never removed (decision table row 1).
- **Arm E is not carried forward.** On v3 it found fewer paraphrases than C and cost much more to ship (section 5). The fact check does the precision work, so a semantic first stage adds little.
- **Where checks come from.** In the app, the decision editor would propose checks from the trigger, and the user would confirm or edit them before saving. That editor work is production work and is not built in this round. In the harness, checks come from the fixture: a separate development file for v1, v2, the development cases and v3, and, for v4, written by the fixture author as part of each condition.

### Steps

| Step | Work | Rough size |
| --- | --- | --- |
| R1 | Build the fact check and arm C+F in the harness only. Write checks for the development fixtures. Sweep C+F's floor and *k*. Report "development, seen" ([development results](retrieval-fact-check-development.md)). | 1–2 sessions |
| R2 | Freeze C+F, the fact-check rules and the decision table (rows 1–3, then ship C+F or nothing). Update the author prompt and acceptance rules for v4 with `checks` in the schema ([freeze](../scripts/retrieval-arms/freeze-round2.json), [author prompt](retrieval-fixture-v4-author.md), [acceptance](retrieval-fixture-acceptance.md#round-2-fixture-v4)). | under 1 session |
| R3 | A fresh Codex session writes v4 from the prompt alone. A fresh Claude session reviews the labels and the checks. Validate, commit with its hash, and score once ([result: C+F chosen, local-only; 6 of 15 paraphrases](retrieval-comparison-v4.md)). | 1 session |

Step R1 uses v1, v2, the development cases **and v3** for development. v3 was scored once under its freeze (step 5), so from now on its numbers are "development, seen" and are never quoted as results. The v3 result in step 5 stands unchanged.

**Stop rule for R1.** Do not freeze if no C+F setting, on the development data, both stays within the off-target budget on every set and retrieves at least 3 more v3 paraphrase triggers than the current matcher. Report that and stop.

**For v4.** The author prompt will describe `checks` as what the user confirmed in the editor, and will say that notes may describe the same facts in other words than the condition or its checks. Real notes will not always repeat the checked words, so v4 should test that. The prompt will not mention arms, scores or the fact check.

### Risks

- Real notes are messier than authored ones. "Took forever" cannot be checked, and unusual time formats will be missed.
- A check strict enough to drop near misses will also drop some true triggers. That cost shows up as paraphrases no longer retrieved.
- Checks are only as good as their wording. A missing alternative ("prod" for "production") silently drops true triggers. The v4 rule above is there to expose this.
- R1's checks for v3 are written after reading v3's notes, so v3's development numbers will look better than a fresh fixture can be expected to. Only v4 measures this round.

## Review log

### Round 1 (Codex, read-only, 2026-11-29)

The reviewer saw only this file (first draft) and the repository. I checked each finding against the code before deciding.

| # | Finding | Decision | Verification and change |
| --- | --- | --- | --- |
| 1 | Existing consent (a Boolean and a cap) would authorise a new class of automatic sends on upgrade. | Accepted | Confirmed `app/revisit.js:529-536`. Added versioned consent, local hold, ADR 0007 amendment and an upgrade test (sections 3, 7). |
| 2 | A stored score cannot replace dispatch verification. | Accepted | Confirmed the full check at `app/revisit.js:336-365`. The draft's "compare against the stored score" was wrong; replaced with a receipt and offset-based reconstruction (section 5). |
| 3 | Async preparation has no safe commit or failure rule; a failure could mark evidence seen. | Accepted | Confirmed `match` marks seen under the decisions lock (`app/revisit.js:198-199`, `:465`). Added snapshot, revalidation and a retryable failure state (section 5). |
| 4 | Changing passage order or selection changes duplicate identity; upgrades undefined. | Accepted | Confirmed the fingerprint hashes ordered texts (`app/revisit-match.js:47-49`). Added preserved lexical fingerprints, order-independent identity, forward-only rollout (section 5). |
| 5 | Top-*k* and the request cap bound different things; neither bounds backlog; queue is age-ordered. | Accepted | Confirmed `sort(candidateOrder)` at `app/revisit.js:315`. Added recorded exclusions, lexical priority, per-day bound and backlog reporting (section 5). |
| 6 | Retrieval recall alone does not show notices improve. | Accepted | Confirmed in the gate report (v1 paraphrases never met; ED5 repeat-rule rejections; deleted near misses received "meets"). Added the notice stage (4.6) and the rule's notice clause. Release criteria are proposed, not fixed, pending your answer. |
| 7 | Freeze allows leakage and post-result discretion; generator embeds v1. | Accepted | Confirmed `scripts/gate-eval/generate-fixture.cjs:14-35`. Added schema-only author, cross-family review, frozen decision rule, kept disagreements, explicit exception (3, 4.3, 4.4). |
| 8 | A retrieval scorer already exists and does not measure request volume or stage timing. | Accepted | Confirmed: the replay report already has the retrieval-stage table. The draft's step 1 wrongly proposed building it; step 1 now extends it (4.1). |
| 9 | v3 quotas can avoid hard cases; negative timelines without conditions expose nothing; runner cannot drive links, batches, re-imports. | Partly accepted | Coverage rules added (4.4). Linked evidence, batched intake and source-generation changes go to app tests instead of the fixture, because the runner drives one quick capture per step with empty links (`scripts/revisit-replay-runner.cjs:35-53`); extending the runner for them is out of this plan's size. |
| 10 | Top-*k* does not bound inference; stored passage may omit the matched window. | Accepted | Added verbatim scored span with offsets, per-check inference budget, tie-breaking (section 5). |
| 11 | The MSI copies an explicit inventory; offline tests do not cover the main process or native runtime. | Accepted | Confirmed `scripts/build-windows.cjs:44-66`. Added inventory, process-level offline test, installer and worker tests (3, 5, 7). |
| 12 | The API run is not drop-in; $5.12 includes superseded runs. | Accepted | Confirmed runner cap 100 (`scripts/revisit-replay-runner.cjs:35`) and the report's note on superseded runs. Recomputed the scored grid at $3.24 from the report's cells; listed harness changes (4.6). |
| 13 | The cheaper lexical alternative was too weak; the baseline already found 2 of 4 v1 paraphrases. | Accepted | Confirmed in the replay report. Replaced raw trigger-word overlap with state-aware BM25 ranking (arm C), given the same *k* budget as E, and made it the default winner unless E is clearly better. Added option H (local preview). This changed the recommendation. |
| 14 | Wording: "no model at retrieval" contradicts E; paraphrase is defined by cue overlap, not anticipation; notice UI needs a field. | Accepted | Corrected the wording in sections 2, 3 and 5; added the glossary and UI items. |

No finding was rejected outright.

### Round 2 (Codex, read-only, 2026-11-29)

Same reviewer setup, on the revised file. Checked against the code before deciding.

| # | Finding | Decision | Verification and change |
| --- | --- | --- | --- |
| 1 | The decision rule was contradictory (C within 2 of E could ship while failing the minimum gain), only E had a volume limit, and wrong-condition matches were not counted. | Accepted | Worked the counter-examples by hand; they hold. Replaced with an ordered decision table: equal eligibility checks for both arms, an absolute off-target budget, cue-notice preservation, then the preference for C (4.3). |
| 2 | The local hold leaks through earlier-outcome history; reusing `held` exposes retry. | Accepted | Confirmed `history()` takes any judged candidate for the condition (`app/revisit.js:286-291`). Added a distinct state, per-passage method and consent checks including history, tests, and a question on pre-opt-in candidates (section 3, question 5). |
| 3 | An async snapshot cannot keep admission-time eligibility; decision saves sweep `seen`; two processes could commit one job. | Accepted | Confirmed `sweep` (`app/revisit.js:193`) and matching inside the reconcile lock (`:465`). Replaced the snapshot with a durable work item and atomic commit (section 5). |
| 4 | An order-independent offset fingerprint still breaks identity when text moves or methods choose different spans. | Accepted | Confirmed grouping and recovery at `app/revisit.js:50-76`, `:223-266`. Replaced with exact-content identity, offsets only in receipts, legacy `v2:` unchanged, no sharing on partial overlap (section 5). |
| 5 | BM25 depends on the live ledger; development fixtures have one active condition per capture. | Accepted | Checked both fixtures: at most one active evidence condition at any capture. C now uses fixed statistics and binds the decision version; development cases with competing conditions are added before freeze (section 5). |
| 6 | Scoring at cap 100 could hide lost or delayed cue notices under the real cap. | Accepted | Confirmed cap 100 (`scripts/revisit-replay-runner.cjs:35`). The production send policy is frozen and used in 4.6; cue-notice loss makes an arm ineligible. |
| 7 | Rejected generations alone do not stop choosing an easy v3; validator counts kinds, not due pairs. | Accepted | Confirmed `app/revisit-replay.js:52-53`. Added preregistered acceptance rules, first-passing selection, due-pair quotas, distinct observations, developer blindness (4.4). |
| 8 | Limits do not bound backlog, storage or capture latency. | Accepted, partly deferred | Added the needed mechanisms (fair share, shared daily reservation, retention, latency limit) to section 5. The numbers are left to you (question 6), because they depend on your Codex allowance, which is unmeasured. |
| 9 | The $5–15 estimate had no basis. | Accepted | Recomputed: v2 retrieved-evidence cells $0.88; three arms at twice the volume ≈ $5.30. Replaced the range with that rough guide and a rule to price the exact grid after 4.5 (4.6). |
| 10 | Wrong lock citation; effort total for C was 8–9, should be 8–10. | Accepted | Confirmed `:485` is the apply lock. Fixed the citation and total, and defined "shipped" (section 8). |

No finding was rejected. Two rounds were run as instructed; no third round was run, so the round-2 changes themselves have not been independently reviewed.
