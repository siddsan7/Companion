// Retrieval plan step 2: checks that arm E's runtime and model load and run in a given
// process (plain Node, the Electron main process, or a packaged-layout Companion.exe with
// no window, which is how the scheduled worker runs) and measures it. Writes JSON to the
// file named by --out. Usage:
//   node runtime-probe.cjs --out result.json [--model-dir DIR] [--config FILE]
//   electron.exe runtime-probe.cjs --out result.json ...
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');

const started = process.hrtime.bigint();
const arg = name => { const index = process.argv.indexOf(name); return index < 0 ? null : process.argv[index + 1]; };
const ms = since => Number(process.hrtime.bigint() - since) / 1e6;
// Fixed probe texts, unrelated to any fixture.
const texts = [
  'The nightly backup finished in four minutes.',
  'Backups now complete in a few minutes each night.',
  'The bakery on the corner sells rye bread.',
  'Pressing play twice restarts the track from the beginning.'
];

async function probe() {
  const electron = process.versions.electron ? require('electron') : null;
  if (electron?.app) await electron.app.whenReady();
  const configFile = arg('--config') || path.join(__dirname, 'config.json');
  const config = JSON.parse(fs.readFileSync(configFile, 'utf8')).embedding;
  const modelDir = arg('--model-dir');
  const { createEmbedder } = require('./embedding.cjs');
  const rssBeforeLoadMb = Math.round(process.memoryUsage().rss / 1048576);
  const loadStart = process.hrtime.bigint();
  const embedder = await createEmbedder(modelDir ? { ...config, model: { ...config.model, dir: modelDir } } : config, { baseDir: path.join(__dirname, '../..') });
  const loadMs = ms(loadStart);
  const firstStart = process.hrtime.bigint();
  const vectors = [await embedder.embed(texts[0])];
  const firstMs = ms(firstStart);
  const restStart = process.hrtime.bigint();
  for (const text of texts.slice(1)) vectors.push(await embedder.embed(text));
  const perTextMs = ms(restStart) / (texts.length - 1);
  const hash = createHash('sha256');
  for (const vector of vectors) hash.update(Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength));
  const similarity = (a, b) => embedder.cosine(vectors[a], vectors[b]);
  const result = {
    ok: true,
    process: electron ? (electron.app?.isPackaged ? 'electron main, packaged layout' : 'electron main') : 'node',
    versions: { node: process.versions.node, electron: process.versions.electron || null, modules: process.versions.modules },
    totalToFirstVectorMs: Math.round(ms(started)), loadMs: Math.round(loadMs), firstEmbedMs: Math.round(firstMs), perTextMs: Math.round(perTextMs * 10) / 10,
    rssBeforeLoadMb, rssMb: Math.round(process.memoryUsage().rss / 1048576), peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024),
    vectorsSha256: hash.digest('hex'),
    similarities: { paraphrase: similarity(0, 1), unrelated: similarity(0, 2) }
  };
  await embedder.release();
  return result;
}

const out = arg('--out');
probe().then(result => fs.writeFileSync(out, JSON.stringify(result, null, 2)), error => fs.writeFileSync(out, JSON.stringify({ ok: false, error: error.stack || String(error) }, null, 2)))
  .finally(() => { if (process.versions.electron) require('electron').app.exit(0); });
