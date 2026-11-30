#!/usr/bin/env node
// Retrieval plan section 11, step R3. Replay one accepted round 2 fixture (version 4)
// once with automatic sending off and score the control, arm C+F and, for reference
// only, plain arm C. All methods share the same recorded ledger.
//   node scripts/retrieval-arms/score-round2.cjs <fixture.json> <approved-sha256> <new-output-directory>
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const replay = require('../../app/revisit-replay');
const { runTimeline } = require('../revisit-replay-runner.cjs');
const { createLexicalArm } = require('./lexical.cjs');
const { createCheckedArm } = require('./checked.cjs');
const { scoreRuns, additions, evaluate } = require('./evaluate.cjs');
const { validateRound2, checksFromFixture } = require('./validate-round2.cjs');

// Rows 1-4 of the round 2 decision table (freeze-round2.json).
function decideRound2(results, table) {
  const { control, CF } = results;
  if (control.paraphrase.of < table.minParaphrasePairs) throw Error('Too few due paraphrase pairs.');
  if (CF.paraphrase.of !== control.paraphrase.of) throw Error('Different due paraphrase pairs across methods.');
  const nonTriggerCaptures = control.volume.total.events - (control.volume.classes['true trigger']?.events || 0);
  const budget = Math.floor(nonTriggerCaptures / table.nonTriggerCapturesPerAddedOffTarget);
  const lost = control.matcherCandidates - CF.matcherKept;
  const gain = CF.paraphrase.retrieved - control.paraphrase.retrieved;
  const addedOffTarget = CF.volume.total.offTarget - control.volume.total.offTarget;
  const failures = [];
  if (lost !== 0) failures.push('lost matcher candidate');
  if (gain < table.minGain) failures.push('paraphrase gain below minimum');
  if (addedOffTarget > budget) failures.push('added off-target budget exceeded');
  const eligible = failures.length === 0;
  return { nonTriggerCaptures, budget, checks: { CF: { lost, gain, addedOffTarget, failures, eligible } }, retrievalChoice: eligible ? 'CF' : null, localOnly: true, noticeStage: 'not run', automaticSendingApproved: false };
}

const repo = path.join(__dirname, '../..');
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const save = (dir, name, data) => fs.writeFile(path.join(dir, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const FREEZE = 'scripts/retrieval-arms/freeze-round2.json';

async function prepare(fixtureFile, expectedHash) {
  const freeze = require('./freeze-round2.json');
  const fixture = JSON.parse(await fs.readFile(fixtureFile, 'utf8'));
  if (replay.fixtureHash(fixture) !== expectedHash) throw Error('Fixture hash differs from the frozen hash.');
  validateRound2(fixture);
  const commit = git('rev-parse', 'HEAD');
  const freezeCommit = git('log', '-1', '--diff-filter=A', '--format=%H', '--', FREEZE);
  if (!freezeCommit) throw Error('Commit the round 2 freeze before running the comparison.');
  const fixturePath = path.relative(repo, path.resolve(fixtureFile)).split(path.sep).join('/');
  const fixtureCommit = git('log', '-1', '--format=%H', '--', fixturePath);
  if (!fixtureCommit || fixtureCommit === freezeCommit || git('diff', '--name-only', 'HEAD', '--', fixturePath)) {
    throw Error('Score the committed fixture from a later commit than the freeze.');
  }
  git('merge-base', '--is-ancestor', freezeCommit, fixtureCommit);
  if (git('ls-tree', '-r', '--name-only', freezeCommit, '--', fixturePath)) throw Error('The fixture path already existed at freeze time.');
  const armFiles = ['checked.cjs', 'fact-check.cjs', 'lexical.cjs', 'common.cjs', 'evaluate.cjs'].map(name => 'scripts/retrieval-arms/' + name);
  const changedArm = git('diff', '--name-only', freeze.codeCommit, '--', ...armFiles, 'package.json', 'package-lock.json');
  const changedHarness = git('diff', '--name-only', freezeCommit, '--', 'app', 'scripts/revisit-replay-runner.cjs',
    'scripts/retrieval-arms/score-round2.cjs', 'scripts/retrieval-arms/validate-round2.cjs', 'scripts/retrieval-arms/validate-comparison.cjs', 'scripts/retrieval-arms/freeze.json', FREEZE);
  if (changedArm || changedHarness) throw Error('Scoring inputs differ from their frozen commits:\n' + [changedArm, changedHarness].filter(Boolean).join('\n'));
  const meta = { commit, freezeCommit, fixtureCommit, armCodeCommit: freeze.codeCommit, fixtureHash: expectedHash, version: fixture.version, scope: 'on these authored fixtures' };
  return { fixture, freeze, meta };
}

async function main(args) {
  const [fixtureFile, expectedHash, output] = args;
  if (args.length !== 3 || !/^[0-9a-f]{64}$/.test(expectedHash)) {
    throw Error('Usage: node scripts/retrieval-arms/score-round2.cjs <fixture.json> <frozen-fixture-sha256> <new-output-directory>');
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
    const params = { threshold: freeze.lexical.floor, k: freeze.lexical.k };
    const results = { control: evaluate(fixture, runs, null) };
    const checked = createCheckedArm(freeze.lexical, checksFromFixture(fixture).checksFor);
    const assessed = await scoreRuns({ score: checked.assess }, fixture, runs);
    const selectedCF = additions(fixture, runs, await scoreRuns(checked, fixture, runs), params);
    results.CF = evaluate(fixture, runs, selectedCF);
    await save(output, 'CF.json', { assessed, selected: selectedCF });
    const plain = createLexicalArm(freeze.lexical);
    const selectedC = additions(fixture, runs, await scoreRuns(plain, fixture, runs), params);
    results.referenceC = evaluate(fixture, runs, selectedC);
    await save(output, 'C-reference.json', { selected: selectedC });
    const decision = decideRound2(results, freeze.decisionTable);
    await save(output, 'report.json', { ...meta, results, decision });
    console.log(JSON.stringify(decision, null, 2));
  } catch (error) {
    await save(output, 'error.json', { status: 'invalid', fixtureFile, expectedHash, message: error.message });
    throw error;
  }
}

module.exports = { decideRound2 };
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
