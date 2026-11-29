#!/usr/bin/env node
// Step 5. Replay one accepted fixture once with automatic sending off. All three
// methods share the same recorded ledger, including condition IDs used to break ties.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const replay = require('../../app/revisit-replay');
const { runTimeline } = require('../revisit-replay-runner.cjs');
const { createLexicalArm } = require('./lexical.cjs');
const { createEmbeddingArm } = require('./embedding.cjs');
const { scoreRuns, additions, evaluate } = require('./evaluate.cjs');

function decide(results, table) {
  const { control, C, E } = results;
  if (control.paraphrase.of < table.minParaphrasePairs) throw Error('Too few due paraphrase pairs.');
  const nonTriggerCaptures = control.volume.total.events - (control.volume.classes['true trigger']?.events || 0);
  const budget = Math.floor(nonTriggerCaptures / table.nonTriggerCapturesPerAddedOffTarget);
  const checks = {};
  for (const arm of ['C', 'E']) {
    const result = results[arm];
    if (result.paraphrase.of !== control.paraphrase.of) throw Error('Different due paraphrase pairs across methods.');
    const lost = control.matcherCandidates - result.matcherKept;
    const gain = result.paraphrase.retrieved - control.paraphrase.retrieved;
    const addedOffTarget = result.volume.total.offTarget - control.volume.total.offTarget;
    const failures = [];
    if (lost !== 0) failures.push('lost matcher candidate');
    if (gain < table.minGain) failures.push('paraphrase gain below minimum');
    if (addedOffTarget > budget) failures.push('added off-target budget exceeded');
    checks[arm] = { lost, gain, addedOffTarget, failures, eligible: failures.length === 0 };
  }
  let choice = null;
  if (checks.C.eligible) choice = 'C';
  if (checks.E.eligible && (!checks.C.eligible || E.paraphrase.retrieved - C.paraphrase.retrieved >= table.minExtraForE)) choice = 'E';
  return { nonTriggerCaptures, budget, checks, retrievalChoice: choice, noticeStage: 'not run', automaticSendingApproved: false };
}

const repo = path.join(__dirname, '../..');
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const save = (dir, name, data) => fs.writeFile(path.join(dir, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });

async function prepare(fixtureFile, expectedHash) {
  const freeze = require('./freeze.json');
  const { validateComparison } = require('./validate-comparison.cjs');
  const fixture = JSON.parse(await fs.readFile(fixtureFile, 'utf8'));
  if (replay.fixtureHash(fixture) !== expectedHash) throw Error('Fixture hash differs from the frozen hash.');
  validateComparison(fixture);
  const commit = git('rev-parse', 'HEAD');
  const freezeCommit = git('log', '-1', '--diff-filter=A', '--format=%H', '--', 'scripts/retrieval-arms/freeze.json');
  if (!freezeCommit) throw Error('Commit the freeze before running the comparison.');
  const fixturePath = path.relative(repo, path.resolve(fixtureFile)).split(path.sep).join('/');
  const fixtureCommit = git('log', '-1', '--format=%H', '--', fixturePath);
  if (!fixtureCommit || fixtureCommit === freezeCommit || git('diff', '--name-only', 'HEAD', '--', fixturePath)) {
    throw Error('Score the committed fixture from a later commit than the freeze.');
  }
  git('merge-base', '--is-ancestor', freezeCommit, fixtureCommit);
  if (git('ls-tree', '-r', '--name-only', freezeCommit, '--', fixturePath)) throw Error('The fixture path already existed at freeze time.');
  const armFiles = ['lexical.cjs', 'embedding.cjs', 'common.cjs', 'evaluate.cjs'].map(name => 'scripts/retrieval-arms/' + name);
  const changedArm = git('diff', '--name-only', freeze.codeCommit, '--', ...armFiles, 'package.json', 'package-lock.json');
  const changedHarness = git('diff', '--name-only', freezeCommit, '--', 'app', 'scripts/revisit-replay-runner.cjs',
    'scripts/retrieval-arms/score-comparison.cjs', 'scripts/retrieval-arms/validate-comparison.cjs', 'scripts/retrieval-arms/freeze.json');
  if (changedArm || changedHarness) throw Error('Scoring inputs differ from their frozen commits:\n' + [changedArm, changedHarness].filter(Boolean).join('\n'));
  const meta = { commit, freezeCommit, fixtureCommit, armCodeCommit: freeze.codeCommit, fixtureHash: expectedHash, version: fixture.version, scope: 'on these authored fixtures' };
  return { fixture, freeze, meta };
}

async function main(args) {
  const [fixtureFile, expectedHash, output] = args;
  if (args.length !== 3 || !/^[0-9a-f]{64}$/.test(expectedHash)) {
    throw Error('Usage: node scripts/retrieval-arms/score-comparison.cjs <fixture.json> <frozen-fixture-sha256> <new-output-directory>');
  }
  // Atomically reserve a new directory. Never overwrite an earlier attempt.
  await fs.mkdir(output);
  try {
    const { fixture, freeze, meta } = await prepare(fixtureFile, expectedHash);
    await save(output, 'attempt.json', meta);
    const { _electron: electron } = require('@playwright/test');
    const runs = [];
    for (const [index, timeline] of fixture.timelines.entries()) {
      const run = await runTimeline(timeline, { electron });
      await save(output, 'timeline-' + (index + 1) + '.json', { timeline: timeline.id, ...run });
      runs.push(run);
    }
    const results = { control: evaluate(fixture, runs, null) };
    for (const [settings, build, threshold] of [[freeze.lexical, createLexicalArm, freeze.lexical.floor], [freeze.embedding, createEmbeddingArm, freeze.embedding.tau]]) {
      const arm = await build(settings);
      try {
        const scores = await scoreRuns(arm, fixture, runs);
        const selected = additions(fixture, runs, scores, { threshold, k: settings.k });
        results[arm.name] = evaluate(fixture, runs, selected);
        await save(output, arm.name + '.json', { scores, selected });
      } finally {
        if (arm.embedder) await arm.embedder.release();
      }
    }
    const decision = decide(results, freeze.decisionTable);
    await save(output, 'report.json', { ...meta, results, decision });
    console.log(JSON.stringify(decision, null, 2));
  } catch (error) {
    await save(output, 'error.json', { status: 'invalid', fixtureFile, expectedHash, message: error.message });
    throw error;
  }
}

module.exports = { decide };
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
