# Retrieval arms (evaluation only)

Two candidate-retrieval methods from step 2 of the [retrieval plan](../../docs/retrieval-improvement-plan.md), run **only in the replay harness**. The app, the MSI, consent, stored candidates and the gate are unchanged; nothing here is required by `app/`.

- **Arm C** (`lexical.cjs`): BM25-style ranking of each active evidence condition (trigger, label, decision choice and reasons) against a capture, with word rarity from the frozen list in `data/` and a fixed length normalisation.
- **Arm E** (`embedding.cjs`): cosine similarity between the condition trigger and each paragraph or sentence of a capture, from the `sentence-transformers/all-MiniLM-L6-v2` model run locally by `onnxruntime-web` (WebAssembly, one thread). No network at match time.

Both arms keep every candidate of the current matcher. Each adds up to *k* pairs at or above its score threshold. Ties break by condition ID. The development sweep reads `config.json`. The held-out comparison reads [freeze.json](freeze.json), which pins both methods, the decision table and the notice-stage policy.

## Frozen comparison

The commit that first adds `freeze.json` fixes the scoring rules. The later commit that adds the accepted fixture must descend from it. Inspect that order with `git log --reverse --oneline -- scripts/retrieval-arms/freeze.json tests/fixtures/revisit-replay/fixture-v3.json`.

In step 4, give a fresh author session the [author prompt](../../docs/retrieval-fixture-author.md). Follow the [acceptance rules](../../docs/retrieval-fixture-acceptance.md) before scoring. In step 5, use the committed fixture, its approved hash and a new output directory:

```powershell
node scripts/retrieval-arms/score-comparison.cjs <fixture.json> <approved-sha256> <new-output-directory>
```

The retrieval choice is provisional until the separate notice comparison is complete. Its spend cap requires approval after the retrieval run.

## Running

```powershell
node scripts/retrieval-arms/fetch-model.cjs
```

```powershell
node scripts/retrieval-arms-dev.cjs record
```

```powershell
node scripts/retrieval-arms-dev.cjs sweep
```

`fetch-model.cjs` downloads the two model files (90.4 MB and 232 KB) from Hugging Face at the pinned revision into the git-ignored `.retrieval-cache/` folder and checks their SHA-256. `record` replays the development fixtures through the desktop app; `sweep` scores both arms offline over the recorded runs. Every number they produce is **development, seen**.

`runtime-probe.cjs` loads arm E's runtime and model in a given process (Node, the Electron main process, or a packaged-layout `Companion.exe` without a window) and reports load time, memory and a hash of the vectors. `packaged-probe.cjs` lays out a temporary folder the way the MSI installs Companion, adds only the runtime files and model arm E needs, runs that probe twice as `Companion.exe` with no window, and deletes the folder.

## Round 2: arm C+F (development only)

Arm C+F is arm C's frozen scoring plus a local fact check (`fact-check.cjs`, `checked.cjs`): a proposed pair is kept only if the note states the condition's required facts and meets its threshold ([plan section 11](../../docs/retrieval-improvement-plan.md#11-round-2-arm-c-with-a-fact-check)). Development checks are in `data/dev-checks.json`. `node scripts/retrieval-arms/fact-check-dev.cjs` sweeps it offline over the recorded runs; see the [development results](../../docs/retrieval-fact-check-development.md). Nothing in round 2 changes a file the step 5 scorer checks.

The round 2 comparison is frozen in [freeze-round2.json](freeze-round2.json): arm C+F at floor 20, *k* 1, the fact check at its code commit, and a decision table that chooses C+F (local-only) or nothing. Fixture v4 follows the [round 2 acceptance rules](../../docs/retrieval-fixture-acceptance.md#round-2-fixture-v4) and is scored once with `score-round2.cjs`.

## Third-party data and licences

- `data/en_50k.txt` is copied unchanged from [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords), commit `525f9b560de45753a5ea01069454e72e9aa541c6`, file `content/2018/en/en_50k.txt` (the 50,000 most frequent words of the OpenSubtitles 2018 English corpus with their counts), by Hermit Dave. The word data is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); this file is distributed under the same licence. The repository's code is MIT-licensed.
- The embedding model `sentence-transformers/all-MiniLM-L6-v2` (revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`) is Apache-2.0. It is downloaded on demand and never committed.
- `onnxruntime-web` 1.31.1 is MIT and is a development dependency only.
