# Retrieval Arms: Development Results (Step 2)

Status: **development, seen. Not results.** Step 2 of the [retrieval plan](retrieval-improvement-plan.md). Fixtures v1 and v2 were used to design and tune both arms (the exception you approved in plan section 3), and the extra cases are development material. Every number below is on these authored fixtures only. Nothing here is frozen; freezing the configurations and the decision table is step 3, and no fixture v3 exists.

Terms: a **pair** is one active evidence condition considered for one capture. A candidate is **off target** when the labels do not say its capture meets its condition, so the gate would have to reject it. **Added off target** is the off-target count with the arm on minus the count for the current matcher alone. The **budget** is the plan's proposed *B*: one per four non-trigger captures, rounded down per set.

## What was built

Both arms run only in the replay harness ([`scripts/retrieval-arms/`](../scripts/retrieval-arms/README.md)). The app's matcher, stored candidates, consent, the gate and the MSI are unchanged; the only runner change is that it now records, before each capture, the ledger the matcher sees.

- **Arm C, state-aware lexical.** A BM25-style score of each active evidence condition against each paragraph of the capture. The condition's text is its trigger and label plus the decision's choice and reasons. Word rarity comes from a frozen list of 50,000 English word counts (OpenSubtitles 2018, CC BY-SA 4.0), never from the ledger, and the length normalisation uses a fixed average of 40 words. A unit test checks that adding unrelated decisions does not change a score.
- **Arm E, local embeddings.** `sentence-transformers/all-MiniLM-L6-v2` (Apache-2.0) run by `onnxruntime-web` 1.31.1 (WebAssembly, one thread). Each paragraph and each sentence of the capture is compared with the condition trigger by cosine similarity, and the best one counts. The model files are read from disk and checked against pinned SHA-256 hashes; nothing is fetched at match time.
- **Both.** Only the latest version of an active, unblocked decision and its active evidence conditions are scored, using the app's own `activeConditions`. Pairs the current matcher already produced are never rescored, so its cue-term and linked candidates stay as they are; the arm only adds. A condition at or above the floor or τ becomes a candidate, top *k* per capture, ordered by score and then condition ID; the rest are recorded as top-*k* exclusions. An arm candidate whose normalised capture text repeats an earlier candidate for the same condition version is a duplicate and is not counted for the gate.
- **Development cases** ([`retrieval-dev-cases.json`](../tests/fixtures/revisit-replay/development/retrieval-dev-cases.json), plan section 5). 4 timelines, 15 captures: two decisions with confusable size conditions active at once, a ledger that grows by three unrelated decisions before a paraphrase arrives, and two negative timelines that each have a plausible active condition and captures on adjacent topics. 3 paraphrase triggers, 2 cue triggers, 5 near misses, 5 unrelated captures.

## Proposed development settings

| Arm | Setting |
| --- | --- |
| C | floor **20**, *k* = **1**, no plural folding |
| E | τ = **0.35**, *k* = **1**, paragraphs and sentences |

How they were chosen: keep settings whose added off target stays within the budget, then take the most paraphrase triggers retrieved, then the fewest added off target, then the smallest *k*, then the highest threshold. I first applied this to v1 and v2 only (rule 1, fixed before the first sweep). It could not separate settings: on v1 and v2 an arm can add a candidate only where the current matcher made none, and no such capture offers an off-target pair at a useful score, so the budget never binds and rule 1 chose the loosest settings (C floor 7.5; E τ 0.30). Those settings exceed the budget on the development cases (7 and 9 added off target against a budget of 2). I then applied the same rule to v1, v2 **and** the development cases (rule 2). Rule 2 was set **after** I had read rule 1's sweep, so the proposed settings are development choices in the full sense.

## Development numbers (development, seen)

Paraphrase and cue counts are triggers with a candidate at their due step. Off-target columns count every candidate for the gate, the current matcher's included.

| Set | Arm | Paraphrase retrieved | Cue retrieved | Matcher candidates kept | Added | Off target: near miss / unrelated / negative timeline / wrong condition on a true trigger | Added off target (budget) | Pairs | For the gate per pair | Most per capture | Top-*k* exclusions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| v1 | current matcher | 0 / 4 | 4 / 4 | 14 / 14 | 0 | 8 / 0 / 0 / 0 | 0 (4) | 21 | 0.571 | 1 | 0 |
| v1 | C | 2 / 4 | 4 / 4 | 14 / 14 | 2 | 8 / 0 / 0 / 0 | 0 (4) | 21 | 0.667 | 1 | 0 |
| v1 | E | 3 / 4 | 4 / 4 | 14 / 14 | 3 | 8 / 0 / 0 / 0 | 0 (4) | 21 | 0.714 | 1 | 0 |
| v2 | current matcher | 0 / 4 | 6 / 6 | 19 / 19 | 0 | 11 / 0 / 0 / 0 | 0 (5) | 26 | 0.654 | 1 | 0 |
| v2 | C | 4 / 4 | 6 / 6 | 19 / 19 | 4 | 11 / 0 / 0 / 0 | 0 (5) | 26 | 0.808 | 1 | 0 |
| v2 | E | 4 / 4 | 6 / 6 | 19 / 19 | 4 | 11 / 0 / 0 / 0 | 0 (5) | 26 | 0.808 | 1 | 0 |
| dev | current matcher | 0 / 3 | 2 / 2 | 4 / 4 | 0 | 2 / 0 / 0 / 0 | 0 (2) | 36 | 0.111 | 1 | 0 |
| dev | C | 1 / 3 | 2 / 2 | 4 / 4 | 2 | 2 / 0 / 1 / 0 | 1 (2) | 36 | 0.167 | 1 | 0 |
| dev | E | 3 / 3 | 2 / 2 | 4 / 4 | 5 | 4 / 0 / 0 / 0 | 2 (2) | 36 | 0.250 | 2 | 2 |

v1 + v2 together: C retrieves **6 of 8** paraphrase triggers, E **7 of 8**, the current matcher 0. Neither arm adds an off-target candidate on v1 or v2. Every current-matcher candidate is kept in every row; that holds by construction, because an arm's set is the matcher's recorded list plus its additions, and a unit test checks that the recorded list is not modified. It is a bookkeeping check, not a measurement.

What each arm added on the development cases:

- **C** added the paraphrase EX1 (artwork cache, score 21.0) and one false candidate on the negative timeline N3: "The mobile data usage screen now shows megabytes used per day" matched the streaming-bitrate condition (23.8) through the words "mobile data" in the decision's **choice**, not its trigger.
- **E** added all three paraphrases and two near-miss candidates for the play-history condition: the "opposite" near miss EX4 (0.556; same topic, the gate is meant to reject it) and the same-topic near miss EX6 about disk space from podcasts (0.355). Its two top-*k* exclusions are the artwork condition on the play-history paraphrase EX3 (0.435, where *k* = 1 kept the right condition) and on the play-history near miss EX4 (0.429).

## How close the thresholds are

Margins are thin, and step 3 should see them before freezing anything.

- **E at τ = 0.35.** Lowest retrieved paraphrase: 0.353 (v1 EC3). Nearest off-target scores: 0.355 above τ (dev EX6) and 0.349 just below it (dev EN42, negative timeline). The v1 paraphrase E misses is EB4 (lossless tracks, 0.328). At τ = 0.30, the next value tried, the development cases exceed the budget (9 added off target against 2).
- **C at floor 20.** Lowest retrieved paraphrase: 21.0 (dev EX1). Nearest off target: 23.8 above the floor (dev EN31) and 15.4 below it. The four paraphrases C misses score 2.2 to 12.8 (v1 EA3 8.4 and EB4 12.8; dev EX3 8.4 and EY1 2.2).
- One disputed label or one reworded case moves either arm's count by one. With the plan's proposed margin of 3 paraphrases in rows 2 and 5 of the decision table, v1/v2 alone (one case apart, 7 against 6) say nothing about which arm wins.

## What v1 and v2 cannot show

Each v1 and v2 capture has at most one active evidence condition, and almost every near miss already has a cue-term candidate. An arm therefore has nowhere to put an off-target candidate on v1 or v2, and their off-target columns are flat for every setting in the sweep. Only the development cases measured volume, and they are 15 captures written by the same session that built the arms. Plan section 4.4 already asks v3 for adjacent unrelated captures, negative timelines with plausible conditions and confusable conditions; these results show those cases are where the arms differ.

## Stop rule (plan section 8)

Not triggered. E's paraphrase recall on v1/v2 is far from zero at τ with acceptable volume: 7 of 8 at τ = 0.35 with no added off target on v1 or v2. At its loosest setting it reaches 8 of 8.

## Arm E runtime findings

Measured on this PC (Windows 11, x64), each case run twice in fresh processes. Cold start is from process start to the first embedding; memory is the process's resident memory after four embeddings.

| Process | Loads | Cold start to first vector | Model load | Per short text | Memory before load → after | Vectors identical across processes |
| --- | --- | --- | --- | --- | --- | --- |
| Node 24.14.0 | yes | 1.0–1.2 s | 0.8–0.9 s | 18–25 ms | 57 → 479–501 MB | yes |
| Electron 45.2.3 main process (after `npm run prepare:electron`) | yes | 1.0–1.3 s | 0.8–1.1 s | 20–26 ms | 70 → 475–483 MB | yes |
| Packaged layout: `Companion.exe` with `resources/app`, no window | yes | 0.7–1.6 s (whole process 1.2–2.5 s) | 0.5–0.9 s | 14–16 ms | 67 → 464–478 MB | yes |

- **Determinism.** All six processes, across Node and Electron, produced the same SHA-256 over the four probe vectors (`0e814c6d…`). The test suite also checks bit-identical scores and the same choices, including a tie broken by condition ID, in two fresh processes.
- **Size.** The npm package is 150.6 MB unpacked, but the Node entry point needs only 14.8 MB of it (`ort.node.min.js`, `ort-wasm-simd-threaded.mjs` and `.wasm`, plus `onnxruntime-common`); the packaged probe ran with only those files. The model adds 86.2 MB (`model.onnx` 90.4 MB on disk is 86.2 MiB, plus a 232 KB vocabulary). About 101 MB in total before installer compression.
- **Memory is the main cost.** Loading the model adds about 410–430 MB of resident memory in every process type. In production that would apply to the desktop window's main process and to the scheduled worker while matching.
- **Scheduled worker.** The packaged probe runs as the Electron main process with no window, which is the process type `--intake-worker` uses. It was **not** launched through Windows Task Scheduler (that would register a task on your PC), and no MSI was built or installed.

## Not verified

- The tokeniser is my own implementation of BERT's published algorithm. It is unit-tested on hand-made cases and gives sensible similarities, but it was not compared with a reference implementation, because none is installed here. A mismatch would change E's scores slightly, not its loading or determinism.
- Offline operation was not tested at process level (no network adapter was disabled). The code reads the model from disk and has no network call; the plan's process-level test belongs to production work.
- Condition IDs are random per replay, so a tie between two conditions could break differently in another recording. No tie occurred at the proposed settings.

## Reproduce

```powershell
node scripts/retrieval-arms/fetch-model.cjs
```

```powershell
node scripts/retrieval-arms-dev.cjs record
```

```powershell
node scripts/retrieval-arms-dev.cjs sweep
```

```powershell
node scripts/retrieval-arms/packaged-probe.cjs
```

The recorded runs and the full sweep (every floor, τ and *k* tried) are in [`docs/evaluation/retrieval-arms/`](evaluation/retrieval-arms/development-sweep.md). The current-matcher report is unchanged by this step: replaying v1 and v2 with the runner before and after the change gives byte-identical reports, and v1 also matches the committed step 1 raw output.
