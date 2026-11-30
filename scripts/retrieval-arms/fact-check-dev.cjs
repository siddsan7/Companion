#!/usr/bin/env node
// Retrieval plan section 11, step R1: development numbers for arm C+F (arm C with the
// fact check), offline over replay runs already recorded through the desktop app.
//   node scripts/retrieval-arms/fact-check-dev.cjs
// Every number is "development, seen": v1, v2 and the development cases were used to
// build the arms, and v3 was read after its one scored run (step 5). None is a result.
const fs = require('node:fs/promises');
const path = require('node:path');
const replay = require('../../app/revisit-replay');
const { createLexicalArm } = require('./lexical.cjs');
const { createCheckedArm } = require('./checked.cjs');
const { validateChecks } = require('./fact-check.cjs');
const { scoreRuns, additions, evaluate } = require('./evaluate.cjs');
const { summarise, choose } = require('../retrieval-arms-dev.cjs');
const freeze = require('./freeze.json');
const devChecks = require('./data/dev-checks.json');

const repo = path.join(__dirname, '../..');
const outDir = 'docs/evaluation/retrieval-fact-check';
const readJson = async file => JSON.parse(await fs.readFile(path.join(repo, file), 'utf8'));
const grid = { floor: [5, 7.5, 10, 12.5, 15, 17.5, 20, 25, 30], k: [1, 2, 3] };

async function loadData() {
  const index = await readJson('docs/evaluation/retrieval-arms/runs.json');
  const sets = [
    { name: 'v1', fixture: 'tests/fixtures/revisit-replay/fixture-v1.json', raw: index.v1 },
    { name: 'v2', fixture: 'tests/fixtures/revisit-replay/fixture-v2.json', raw: index.v2 },
    { name: 'dev', fixture: 'tests/fixtures/revisit-replay/development/retrieval-dev-cases.json', raw: index.dev }
  ];
  const data = [];
  for (const set of sets) {
    const fixture = await readJson(set.fixture), raw = await readJson(set.raw);
    if (raw.sha256 !== replay.fixtureHash(fixture)) throw Error(`${set.raw} was recorded from a different ${set.fixture}.`);
    data.push({ name: set.name, fixture, runs: raw.runs, source: set.raw });
  }
  // v3: the step 5 run's per-timeline outputs, checked against the approved hash.
  const v3Dir = 'docs/evaluation/retrieval-comparison-v3';
  const attempt = await readJson(`${v3Dir}/attempt.json`), fixture = await readJson('tests/fixtures/revisit-replay/fixture-v3.json');
  if (attempt.fixtureHash !== replay.fixtureHash(fixture)) throw Error('fixture-v3.json differs from the fixture scored in step 5.');
  const runs = [];
  for (let i = 1; i <= fixture.timelines.length; i++) { const { timeline, ...run } = await readJson(`${v3Dir}/timeline-${i}.json`); runs.push(run); }
  data.push({ name: 'v3', fixture, runs, source: `${v3Dir}/timeline-*.json` });
  return data;
}

// Every checks entry must be well formed and name a trigger that exists in some set, so
// a typo cannot silently leave a condition unchecked.
function checksLookup(data) {
  const triggers = new Set(data.flatMap(d => d.fixture.timelines.flatMap(t => t.steps.flatMap(s =>
    s.type === 'decision' ? s.draft.conditions.map(c => c.trigger) : s.type === 'edit-condition' && s.changes.trigger ? [s.changes.trigger] : [])))) ;
  for (const [trigger, checks] of Object.entries(devChecks.checks)) {
    if (!triggers.has(trigger)) throw Error(`dev-checks.json names a trigger no fixture has: ${trigger}`);
    const problems = validateChecks(checks);
    if (problems.length) throw Error(`dev-checks.json, ${trigger}: ${problems.join('; ')}`);
  }
  return condition => devChecks.checks[condition.trigger];
}

// What the check removed at one setting: pairs at or above the floor, not already made by
// the current matcher, that failed. Labelled with what the capture actually meets.
function rejections(arm, d, floor) {
  const rows = [];
  d.fixture.timelines.forEach((timeline, t) => timeline.steps.forEach((step, s) => {
    if (step.type !== 'evidence') return;
    const record = d.runs[t].records[s];
    const made = new Set(record.candidates.filter(c => c.evidence === step.evidence).map(c => `${c.decision}/${c.condition}`));
    for (const item of arm.assess(record.ledgerAtCapture, step.text)) {
      const ref = `${item.decision}/${item.condition}`;
      if (item.check.pass || item.score < floor || made.has(ref)) continue;
      rows.push({ set: d.name, capture: step.evidence, kind: step.kind, pair: ref, meets: (step.meets || []).includes(ref), score: item.score, failed: item.check.failed });
    }
  }));
  return rows;
}

const header = '| Setting | Set | Paraphrase retrieved | Cue retrieved | Matcher candidates kept | Added (for gate) | Off target: near miss / unrelated / negative / wrong condition | Added off target (budget) | For gate per pair | Max per capture | Top-k excluded |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |';
const line = (label, name, s) => `| ${label} | ${name} | ${s.paraphrase} | ${s.cue} | ${s.matcherKept} | ${s.added} (${s.addedForGate}) | ${s.nearMiss} / ${s.unrelated} / ${s.negative} / ${s.wrongCondition} | ${s.addedOffTarget} (${s.budget}) | ${s.perPair.toFixed(3)} | ${s.maxPerEvent} | ${s.excluded} |`;
const table = (rows, label) => [header, ...rows.flatMap(row => Object.entries(row.sets).map(([name, s]) => line(label(row), name, s)))].join('\n');

async function main() {
  const data = await loadData();
  const checksFor = checksLookup(data);
  const control = { sets: {} }, plainC = { sets: {} };
  const lexical = createLexicalArm(freeze.lexical);
  for (const d of data) {
    const c = evaluate(d.fixture, d.runs, null);
    control.sets[d.name] = summarise(c, c);
    const scored = await scoreRuns(lexical, d.fixture, d.runs);
    plainC.sets[d.name] = summarise(evaluate(d.fixture, d.runs, additions(d.fixture, d.runs, scored, { threshold: freeze.lexical.floor, k: freeze.lexical.k })), c);
  }
  const arm = createCheckedArm({ ...freeze.lexical }, checksFor);
  const scoredSets = [];
  for (const d of data) scoredSets.push(await scoreRuns(arm, d.fixture, d.runs));
  const rows = [];
  for (const floor of grid.floor) for (const k of grid.k) {
    const row = { floor, k, sets: {} };
    data.forEach((d, i) => {
      const c = evaluate(d.fixture, d.runs, null);
      row.sets[d.name] = summarise(evaluate(d.fixture, d.runs, additions(d.fixture, d.runs, scoredSets[i], { threshold: floor, k })), c);
    });
    rows.push(row);
  }
  const all = data.map(d => d.name);
  const best = choose(rows, 'floor', all);
  const gainV3 = best ? best.sets.v3.paraphraseRetrieved - control.sets.v3.paraphraseRetrieved : null;
  const stop = !best || gainV3 < freeze.decisionTable.minGain;
  const label = row => `C+F floor=${row.floor} k=${row.k}`;
  const removed = best ? data.flatMap(d => rejections(arm, d, best.floor)) : [];
  const removedTrue = removed.filter(r => r.meets);
  const unchecked = new Set(data.flatMap(d => d.fixture.timelines.flatMap(t => t.steps.flatMap(s => s.type === 'decision' ? s.draft.conditions.filter(c => c.kind === 'evidence' && !checksFor(c)).map(c => `${d.name} ${s.decision}/${c.ref}`) : [])))) ;
  const markdown = `# Arm C+F: development sweep

**Development, seen. Not results.** Retrieval plan section 11, step R1. Fixtures v1 and v2 and the development cases were used to build the arms, and fixture v3 was read after its one scored run (step 5). The checks in [\`dev-checks.json\`](../../../scripts/retrieval-arms/data/dev-checks.json) were written from the triggers after v3's notes had been read. Generated by \`node scripts/retrieval-arms/fact-check-dev.cjs\` from ${data.map(d => `\`${d.source}\``).join(', ')}.

Columns are as in the [step 2 sweep](../retrieval-arms/development-sweep.md). The budget is one added off-target candidate per four non-trigger captures, rounded down per set.

## Current matcher and plain arm C (frozen settings)

${table([control], () => 'current matcher')}

${table([plainC], () => `C floor=${freeze.lexical.floor} k=${freeze.lexical.k}`)}

## Chosen on development data

Rule: within the added off-target budget on every set (v1, v2, dev, v3); then most paraphrase triggers retrieved over all sets; then fewest added off target; then smallest k; then highest floor.

${best ? table([best], label) : 'No setting stays within the budget on every set.'}

Stop rule (plan section 11): ${stop ? `**triggered**${best ? `: the chosen setting retrieves ${gainV3} more v3 paraphrase triggers than the current matcher, fewer than ${freeze.decisionTable.minGain}` : ''}. Do not freeze.` : `not triggered: the chosen setting retrieves ${gainV3} more v3 paraphrase triggers than the current matcher (at least ${freeze.decisionTable.minGain} needed) within the budget on every set.`}

## What the check removed at the chosen setting

Pairs at or above the floor, not already made by the current matcher, that failed the check. "Meets" means the labels say the capture meets that condition, so removing it costs a true trigger.

${removed.length ? `| Set | Capture | Kind | Pair | Meets | Score | Failed |\n| --- | --- | --- | --- | --- | --- | --- |\n${removed.map(r => `| ${r.set} | ${r.capture} | ${r.kind} | ${r.pair} | ${r.meets ? '**yes**' : 'no'} | ${r.score.toFixed(1)} | ${r.failed.join('; ')} |`).join('\n')}` : 'Nothing.'}

True triggers removed by the check: ${removedTrue.length}.

Evidence conditions with no checks (pass unchecked): ${unchecked.size ? [...unchecked].join(', ') : 'none'}.

## Every setting

${table(rows, label)}
`;
  await fs.mkdir(path.join(repo, outDir), { recursive: true });
  await fs.writeFile(path.join(repo, outDir, 'development-sweep.md'), markdown);
  const brief = row => row && Object.fromEntries(Object.entries(row.sets).map(([name, s]) => [name, `paraphrase ${s.paraphrase}, added off target ${s.addedOffTarget} (budget ${s.budget})`]));
  console.log(JSON.stringify({ best: best && { floor: best.floor, k: best.k, ...brief(best) }, plainC: brief(plainC), stop, removedTrue: removedTrue.length, removed: removed.length }, null, 2));
}

if (require.main === module) main().catch(error => { console.error(error.stack || error.message); process.exit(1); });
module.exports = { checksLookup };
