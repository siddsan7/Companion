#!/usr/bin/env node
// Retrieval plan step 2: development numbers for the evaluation-only retrieval arms.
//   node scripts/retrieval-arms-dev.cjs record   replay the development fixtures through the
//                                                 real desktop app and save raw outputs
//   node scripts/retrieval-arms-dev.cjs sweep    score arms C and E over the saved outputs
//                                                 for a grid of settings, offline
// Every number this writes is "development, seen": fixtures v1 and v2 were used to
// design the arms (approved exception, plan section 3) and the extra cases are
// development material. None of it is a result. No model is called except the local
// embedding model of arm E; nothing goes over the network.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const replay = require('../app/revisit-replay');
const { createLexicalArm } = require('./retrieval-arms/lexical.cjs');
const { createEmbeddingArm } = require('./retrieval-arms/embedding.cjs');
const { scoreRuns, additions, evaluate } = require('./retrieval-arms/evaluate.cjs');
const config = require('./retrieval-arms/config.json');

const repo = path.join(__dirname, '..');
const outDir = 'docs/evaluation/retrieval-arms';
const datasets = [
  { name: 'v1', fixture: 'tests/fixtures/revisit-replay/fixture-v1.json' },
  { name: 'v2', fixture: 'tests/fixtures/revisit-replay/fixture-v2.json' },
  { name: 'dev', fixture: 'tests/fixtures/revisit-replay/development/retrieval-dev-cases.json' }
];
const readJson = async file => JSON.parse(await fs.readFile(path.join(repo, file), 'utf8'));

async function record() {
  const { runReplay } = require('./revisit-replay.cjs');
  const { _electron: electron } = require('@playwright/test');
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim().length > 0;
  await fs.mkdir(path.join(repo, outDir), { recursive: true });
  const index = {};
  for (const dataset of datasets) {
    const fixture = await readJson(dataset.fixture), started = Date.now();
    const runs = await runReplay(fixture, { electron });
    const rawPath = `${outDir}/${dataset.name}-${commit.slice(0, 12)}.json`;
    await fs.writeFile(path.join(repo, rawPath), JSON.stringify({ fixture: dataset.fixture, sha256: replay.fixtureHash(fixture), commit, dirty, generatedAt: new Date().toISOString(), gate: 'closed', label: 'development, seen', runs }, null, 2) + '\n');
    index[dataset.name] = rawPath;
    console.log(`${dataset.name}: ${rawPath} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
  }
  await fs.writeFile(path.join(repo, outDir, 'runs.json'), JSON.stringify(index, null, 2) + '\n');
}

const lexicalGrid = { fold: ['none', 'plural'], floor: [5, 7.5, 10, 12.5, 15, 17.5, 20, 25, 30, 35, 40], k: [1, 2, 3] };
const embeddingGrid = { sentences: [true, false], tau: [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8], k: [1, 2, 3] };

async function loadData() {
  const index = await readJson(`${outDir}/runs.json`);
  const data = [];
  for (const dataset of datasets) {
    const fixture = await readJson(dataset.fixture), raw = await readJson(index[dataset.name]);
    if (raw.sha256 !== replay.fixtureHash(fixture)) throw Error(`${index[dataset.name]} was recorded from a different ${dataset.fixture}.`);
    data.push({ ...dataset, fixture, runs: raw.runs, rawPath: index[dataset.name] });
  }
  return data;
}

// Non-trigger evidence events: near misses, unrelated captures and negative timelines.
const nonTriggerEvents = v => Object.entries(v.classes).filter(([name]) => name !== 'true trigger').reduce((sum, [, row]) => sum + row.events, 0);
const offTargetOf = v => v.total.offTarget;
function summarise(result, control) {
  const v = result.volume, c = control.volume, cls = name => v.classes[name]?.offTarget || 0;
  return {
    paraphrase: `${result.paraphrase.retrieved} / ${result.paraphrase.of}`, paraphraseRetrieved: result.paraphrase.retrieved, paraphraseOf: result.paraphrase.of,
    cue: `${result.cue.retrieved} / ${result.cue.of}`, matcherKept: `${result.matcherKept} / ${result.matcherCandidates}`,
    added: result.added, addedForGate: result.addedForGate,
    nearMiss: cls('near miss'), unrelated: cls('unrelated'), negative: cls('negative timeline'), wrongCondition: v.wrongCondition,
    offTarget: offTargetOf(v), addedOffTarget: offTargetOf(v) - offTargetOf(c),
    pairs: v.total.pairs, events: v.total.events, perPair: v.total.pairs ? v.total.forGate / v.total.pairs : 0, perEvent: v.total.events ? v.total.forGate / v.total.events : 0,
    maxPerEvent: v.maxPerEvent, excluded: result.excluded, budget: Math.floor(nonTriggerEvents(c) / 4)
  };
}

async function sweepArm(data, build, grid, thresholdName) {
  const rows = [];
  const variants = Object.keys(grid).filter(name => name !== thresholdName && name !== 'k');
  const combos = variants.reduce((list, name) => list.flatMap(item => grid[name].map(value => ({ ...item, [name]: value }))), [{}]);
  for (const variant of combos) {
    const arm = await build(variant);
    const scored = [];
    for (const d of data) scored.push(await scoreRuns(arm, d.fixture, d.runs));
    for (const threshold of grid[thresholdName]) for (const k of grid.k) {
      const row = { ...variant, [thresholdName]: threshold, k, sets: {} };
      data.forEach((d, i) => {
        const control = evaluate(d.fixture, d.runs, null);
        row.sets[d.name] = summarise(evaluate(d.fixture, d.runs, additions(d.fixture, d.runs, scored[i], { threshold, k })), control);
      });
      rows.push(row);
    }
    if (arm.embedder) await arm.embedder.release();
  }
  return rows;
}

// Development choice rules. Keep settings whose added off-target candidates stay within
// the plan's proposed budget (one per four non-trigger evidence events, rounded down per
// set) on every set named; among those, most paraphrase triggers retrieved over those
// sets, then fewest added off-target, then smallest k, then the highest threshold.
// Rule 1 (fixed before the first sweep) uses v1 and v2 only. It cannot separate settings
// on volume, because no v1 or v2 capture offers an arm an off-target pair at a useful
// score, so rule 2 (set after reading the first sweep) also applies the budget and the
// paraphrase count to the development cases.
function choose(rows, thresholdName, sets = ['v1', 'v2']) {
  const within = rows.filter(row => sets.every(name => row.sets[name].addedOffTarget <= row.sets[name].budget));
  const total = (row, field) => sets.reduce((sum, name) => sum + row.sets[name][field], 0);
  return within.sort((a, b) => total(b, 'paraphraseRetrieved') - total(a, 'paraphraseRetrieved') || total(a, 'addedOffTarget') - total(b, 'addedOffTarget') ||
    a.k - b.k || b[thresholdName] - a[thresholdName])[0] || null;
}

const header = '| Setting | Set | Paraphrase retrieved | Cue retrieved | Matcher candidates kept | Added (for gate) | Off target: near miss / unrelated / negative / wrong condition | Added off target (budget) | Pairs | For gate per pair | Max per capture | Top-k excluded |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |';
const line = (label, name, s) => `| ${label} | ${name} | ${s.paraphrase} | ${s.cue} | ${s.matcherKept} | ${s.added} (${s.addedForGate}) | ${s.nearMiss} / ${s.unrelated} / ${s.negative} / ${s.wrongCondition} | ${s.addedOffTarget} (${s.budget}) | ${s.pairs} | ${s.perPair.toFixed(3)} | ${s.maxPerEvent} | ${s.excluded} |`;
const table = (rows, label) => [header, ...rows.flatMap(row => Object.entries(row.sets).map(([name, s]) => line(label(row), name, s)))].join('\n');

async function sweep() {
  const data = await loadData();
  const control = { sets: Object.fromEntries(data.map(d => { const c = evaluate(d.fixture, d.runs, null); return [d.name, summarise(c, c)]; })) };
  const lexicalRows = await sweepArm(data, variant => createLexicalArm({ ...config.lexical, ...variant }), lexicalGrid, 'floor');
  const started = Date.now();
  const embeddingRows = await sweepArm(data, variant => createEmbeddingArm({ ...config.embedding, ...variant }), embeddingGrid, 'tau');
  const embedSeconds = (Date.now() - started) / 1000;
  const firstC = choose(lexicalRows, 'floor'), firstE = choose(embeddingRows, 'tau');
  const bestC = choose(lexicalRows, 'floor', ['v1', 'v2', 'dev']), bestE = choose(embeddingRows, 'tau', ['v1', 'v2', 'dev']);
  const cLabel = row => `C fold=${row.fold} floor=${row.floor} k=${row.k}`, eLabel = row => `E ${row.sentences ? 'sentences' : 'paragraphs'} τ=${row.tau} k=${row.k}`;
  // E's ceiling: the most paraphrases any τ retrieves, ignoring volume (plan section 8 stop rule).
  const ceiling = Math.max(...embeddingRows.map(row => row.sets.v1.paraphraseRetrieved + row.sets.v2.paraphraseRetrieved));
  const markdown = `# Retrieval arms: development sweep

**Development, seen.** Fixtures v1 and v2 were used to design these arms (approved exception, [plan](../../retrieval-improvement-plan.md) section 3), and \`dev\` is the development-only case set. These numbers are not results. Generated by \`node scripts/retrieval-arms-dev.cjs sweep\` from ${data.map(d => `\`${d.rawPath}\``).join(', ')}.

Columns: paraphrase and cue triggers with a candidate at their due step; matcher candidates still present with the arm on; candidates the arm added (and of those, not duplicates); off-target candidates for the gate by kind of capture (current matcher plus arm); added off target versus the current matcher, with the proposed budget of one per four non-trigger events; pairs considered; candidates for the gate per pair; the most candidates for the gate from one capture; above-threshold conditions cut by top-k.

## Current matcher

${table([control], () => 'current matcher')}

## Chosen on development data

Rule 1 (fixed before the first sweep): within the added off-target budget on both v1 and v2, most paraphrase triggers retrieved on v1 + v2, then fewest added off target, then smallest k, then highest threshold. On v1 and v2 an arm can add a candidate only where the current matcher made none, which is the paraphrase captures and a few unrelated ones with low scores, so the budget never binds and the rule picks the loosest setting that reaches every paraphrase:

${firstC ? table([firstC], cLabel) : 'Arm C: no setting stays within the budget.'}

${firstE ? table([firstE], eLabel) : 'Arm E: no setting stays within the budget.'}

Rule 2 (set after reading rule 1's result; these are the proposed settings): the same, with the budget and the paraphrase count applied to v1, v2 **and** the development cases.

${bestC ? table([bestC], cLabel) : 'Arm C: no setting stays within the budget.'}

${bestE ? table([bestE], eLabel) : 'Arm E: no setting stays within the budget.'}

Most v1 + v2 paraphrase triggers any arm E setting retrieves, ignoring volume: ${ceiling} of ${control.sets.v1.paraphraseOf + control.sets.v2.paraphraseOf}. Arm E scoring time for the whole sweep: ${embedSeconds.toFixed(0)} s.

## Arm C, every setting

${table(lexicalRows, cLabel)}

## Arm E, every setting

${table(embeddingRows, eLabel)}
`;
  await fs.writeFile(path.join(repo, outDir, 'development-sweep.md'), markdown);
  const brief = row => row && { setting: Object.fromEntries(Object.entries(row).filter(([name]) => name !== 'sets')), ...Object.fromEntries(Object.entries(row.sets).map(([name, s]) => [name, `paraphrase ${s.paraphrase}, added ${s.added}, added off target ${s.addedOffTarget} (budget ${s.budget}), excluded ${s.excluded}`])) };
  console.log(JSON.stringify({ firstC: brief(firstC), firstE: brief(firstE), bestC: brief(bestC), bestE: brief(bestE), ceiling }, null, 2));
}

const mode = process.argv[2];
if (require.main === module) (mode === 'record' ? record() : mode === 'sweep' ? sweep() : Promise.reject(Error('Usage: retrieval-arms-dev.cjs record|sweep')))
  .catch(error => { console.error(error.stack || error.message); process.exit(1); });
module.exports = { choose, summarise };
