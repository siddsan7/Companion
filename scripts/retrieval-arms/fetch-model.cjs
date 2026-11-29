#!/usr/bin/env node
// Downloads arm E's model files at the pinned revision into the git-ignored cache and
// checks each file against the SHA-256 pinned in config.json. Evaluation only: the model
// is never part of the app or the MSI. Files already present with the right hash are kept.
const fs = require('node:fs');
const path = require('node:path');
const { sha256File } = require('./common.cjs');
const { model } = require('./config.json').embedding;

(async () => {
  const dir = path.join(__dirname, '../..', model.dir);
  fs.mkdirSync(dir, { recursive: true });
  const remote = { 'model.onnx': 'onnx/model.onnx', 'vocab.txt': 'vocab.txt' };
  for (const [name, sha256] of Object.entries(model.files)) {
    const file = path.join(dir, name), text = name.endsWith('.txt');
    if (fs.existsSync(file) && sha256File(file, { text }) === sha256) { console.log(`${name}: present`); continue; }
    const url = `https://huggingface.co/${model.name}/resolve/${model.revision}/${remote[name]}`;
    const response = await fetch(url);
    if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
    fs.writeFileSync(`${file}.part`, Buffer.from(await response.arrayBuffer()));
    if (sha256File(`${file}.part`, { text }) !== sha256) { fs.rmSync(`${file}.part`); throw Error(`${name}: downloaded file does not match the pinned SHA-256.`); }
    fs.renameSync(`${file}.part`, file);
    console.log(`${name}: downloaded and verified`);
  }
})().catch(error => { console.error(error.message); process.exit(1); });
