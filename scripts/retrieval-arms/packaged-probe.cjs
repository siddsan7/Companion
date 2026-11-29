#!/usr/bin/env node
// Retrieval plan step 2: does arm E's runtime load under the packaged app? Lays out a
// temporary folder the way the MSI installs Companion (Companion.exe, the same Electron
// runtime files, resources/app with the tracked app files and yaml), adds only the
// runtime files arm E would need plus the model, and runs runtime-probe.cjs as the main
// process with no window, which is the process type the scheduled intake worker uses.
// Runs it twice in fresh processes and prints both results. Nothing is installed or
// registered; the folder is deleted afterwards. Usage: node packaged-probe.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const config = require('./config.json').embedding;

const root = path.join(__dirname, '../..');
const runtime = path.join(root, 'node_modules/electron/dist');
// The runtime file list of scripts/build-windows.cjs.
const runtimeFiles = ['electron.exe', 'LICENSE', 'LICENSES.chromium.html', 'icudtl.dat', 'version', 'chrome_100_percent.pak', 'chrome_200_percent.pak', 'resources.pak',
  'd3dcompiler_47.dll', 'dxcompiler.dll', 'electron_wer.dll', 'ffmpeg.dll', 'snapshot_blob.bin', 'v8_context_snapshot.bin', 'vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll'];
// The smallest onnxruntime-web file set the Node entry point loads (checked by this probe).
const ortFiles = ['package.json', 'dist/ort.node.min.js', 'dist/ort-wasm-simd-threaded.mjs', 'dist/ort-wasm-simd-threaded.wasm'];
const armFiles = ['runtime-probe.cjs', 'embedding.cjs', 'common.cjs', 'config.json'];

const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); return fs.statSync(to).size; };
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'companion-packaged-probe-'));
try {
  for (const name of runtimeFiles) copy(path.join(runtime, name), path.join(folder, name === 'electron.exe' ? 'Companion.exe' : name));
  for (const name of fs.readdirSync(path.join(runtime, 'locales'))) copy(path.join(runtime, 'locales', name), path.join(folder, 'locales', name));
  const app = path.join(folder, 'resources/app');
  for (const file of execFileSync('git', ['ls-files', '-z', '--', 'app'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)) copy(path.join(root, file), path.join(app, file));
  fs.cpSync(path.join(root, 'node_modules/yaml'), path.join(app, 'node_modules/yaml'), { recursive: true });
  let added = 0;
  for (const file of ortFiles) added += copy(path.join(root, 'node_modules/onnxruntime-web', file), path.join(app, 'node_modules/onnxruntime-web', file));
  fs.cpSync(path.join(root, 'node_modules/onnxruntime-common'), path.join(app, 'node_modules/onnxruntime-common'), { recursive: true });
  const common = fs.readdirSync(path.join(app, 'node_modules/onnxruntime-common'), { recursive: true }).map(file => path.join(app, 'node_modules/onnxruntime-common', file)).filter(file => fs.statSync(file).isFile());
  added += common.reduce((sum, file) => sum + fs.statSync(file).size, 0);
  const runtimeAdded = added;
  for (const file of armFiles) added += copy(path.join(__dirname, file), path.join(app, 'scripts/retrieval-arms', file));
  for (const name of Object.keys(config.model.files)) added += copy(path.join(root, config.model.dir, name), path.join(app, config.model.dir, name));
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'companion', version: '0.0.0-probe', main: 'scripts/retrieval-arms/runtime-probe.cjs' }));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const results = [1, 2].map(n => {
    const out = path.join(folder, `result-${n}.json`), started = Date.now();
    const run = spawnSync(path.join(folder, 'Companion.exe'), ['--out', out], { env, windowsHide: true, timeout: 120000 });
    const wallMs = Date.now() - started;
    if (!fs.existsSync(out)) return { ok: false, exit: run.status, error: run.error?.message || String(run.stderr) };
    return { ...JSON.parse(fs.readFileSync(out, 'utf8')), exit: run.status, processWallMs: wallMs };
  });
  console.log(JSON.stringify({ addedMb: +(added / 1048576).toFixed(1), runtimeAddedMb: +(runtimeAdded / 1048576).toFixed(1), modelAndArmMb: +((added - runtimeAdded) / 1048576).toFixed(1), results }, null, 2));
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}
