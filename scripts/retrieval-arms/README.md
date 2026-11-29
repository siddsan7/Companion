# Retrieval arms (evaluation only)

Two candidate-retrieval methods from step 2 of the [retrieval plan](../../docs/retrieval-improvement-plan.md), run **only in the replay harness**. The app, the MSI, consent, stored candidates and the gate are unchanged; nothing here is required by `app/`.

- **Arm C** (`lexical.cjs`): BM25-style ranking of each active evidence condition (trigger, label, decision choice and reasons) against a capture, with word rarity from the frozen list in `data/` and a fixed length normalisation.
- **Arm E** (`embedding.cjs`): cosine similarity between the condition trigger and each paragraph or sentence of a capture, from the `sentence-transformers/all-MiniLM-L6-v2` model run locally by `onnxruntime-web` (WebAssembly, one thread). No network at match time.

Both arms keep every candidate of the current matcher and only add candidates (top *k* above a floor or τ, ties by condition ID). Settings live in `config.json`; they are development settings until step 3 freezes them.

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

## Third-party data and licences

- `data/en_50k.txt` is copied unchanged from [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords), commit `525f9b560de45753a5ea01069454e72e9aa541c6`, file `content/2018/en/en_50k.txt` (the 50,000 most frequent words of the OpenSubtitles 2018 English corpus with their counts), by Hermit Dave. The word data is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); this file is distributed under the same licence. The repository's code is MIT-licensed.
- The embedding model `sentence-transformers/all-MiniLM-L6-v2` (revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`) is Apache-2.0. It is downloaded on demand and never committed.
- `onnxruntime-web` 1.31.1 is MIT and is a development dependency only.
