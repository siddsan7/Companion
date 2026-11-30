const { test, expect } = require('@playwright/test');
const { checkFacts, validateChecks, analyse } = require('../scripts/retrieval-arms/fact-check.cjs');
const { createCheckedArm } = require('../scripts/retrieval-arms/checked.cjs');
const { createLexicalArm } = require('../scripts/retrieval-arms/lexical.cjs');
const { additions } = require('../scripts/retrieval-arms/evaluate.cjs');
const freeze = require('../scripts/retrieval-arms/freeze.json');

const durations = text => analyse(text).flatMap(s => s.quantities.filter(q => q.category === 'duration').map(q => q.value));
const percents = text => analyse(text).flatMap(s => s.quantities.filter(q => q.category === 'percent').map(q => Math.round(q.value * 10) / 10));

test('fact check: quantities in digits, words, "minute N", half hours, decimals and clock-time differences', () => {
  expect(durations('The build took 12 minutes.')).toEqual([720]);
  expect(durations('Seventeen minutes passed.')).toEqual([1020]);
  expect(durations('The page still loaded at minute 9.')).toEqual([540]);
  expect(durations('It waited a full half hour.')).toEqual([1800]);
  expect(durations('Rendering took 1.5 seconds.')).toEqual([1.5]);
  expect(durations('It began at 09:05 and ended at 09:47.')).toEqual([2520]);
  expect(durations('Queued at 23:50. Done at 00:10.')).toEqual([1200]);
  expect(durations('Logs from 3 to 9 March were missing.')).toEqual([7 * 86400]);
  expect(durations('Across all of 4 May the job ran.')).toEqual([86400]);
});

test('fact check: ratios, thousands separators and rates', () => {
  expect(percents('Of 1,200 uploads, 300 of them failed.')).toEqual([25]);
  expect(percents('Three in ten readers stopped early.')).toEqual([30]);
  expect(percents('45 out of 900 pages broke.')).toEqual([5]);
  expect(percents('Errors rose to 12% this week.')).toEqual([12]);
  expect(analyse('The chart redrew 18 times a second.')[0].quantities).toEqual([{ category: 'fps', value: 18, at: 3 }]);
});

const waitCheck = {
  require: [['staging'], ['finished', 'completed']],
  measure: { compare: 'atLeast', value: 10, unit: 'minutes', near: ['started', 'picked up', 'picked it up'] }
};
const buildCheck = {
  require: [['staging'], ['finished', 'completed']],
  measure: { compare: 'atLeast', value: 10, unit: 'minutes', near: ['artifact', 'packaged'] }
};

test('fact check: every required fact must appear and not be negated; each failure is named', () => {
  expect(checkFacts(waitCheck, 'Staging job J1 finished. A runner picked up the job 14 minutes after it was queued.')).toEqual({ pass: true });
  expect(checkFacts(waitCheck, 'Job J2 finished. A runner picked up the job 14 minutes after it was queued.')).toEqual({ pass: false, failed: ['require: staging'] });
  expect(checkFacts(waitCheck, 'Staging job J3 has not finished. A runner picked it up 14 minutes in.')).toEqual({ pass: false, failed: ['require: finished'] });
  expect(checkFacts(waitCheck, "Staging job J4 wasn't completed; a runner started 20 minutes late.").failed).toEqual(['require: finished']);
  expect(checkFacts(waitCheck, 'Staging job J5 is yet to be completed.').failed).toContain('require: finished');
  expect(checkFacts(undefined, 'Anything at all.')).toEqual({ pass: true, unchecked: true });
});

test('fact check: a measure binds to the closest quantity of its unit in the same sentence', () => {
  const note = 'Staging job J6 finished. A runner picked it up 12 minutes after queueing and packaged the artifact in 40 seconds.';
  expect(checkFacts(waitCheck, note)).toEqual({ pass: true });
  expect(checkFacts(buildCheck, note)).toEqual({ pass: false, failed: ['measure: no minutes quantity atLeast 10'] });
  expect(checkFacts(waitCheck, 'Staging job J7 finished. A runner started it 3 minutes after queueing.').failed).toEqual(['measure: no minutes quantity atLeast 10']);
  expect(checkFacts(waitCheck, 'Staging job J8 finished after a long wait.').failed).toEqual(['measure: no minutes quantity next to a measure word']);
  // A measure without `near` is an observation window: any quantity in the note counts.
  expect(checkFacts({ measure: { compare: 'atLeast', value: 7, unit: 'days' } }, 'Between 1 and 9 June, uploads slowed.')).toEqual({ pass: true });
});

test('fact check: malformed checks are reported', () => {
  expect(validateChecks(waitCheck)).toEqual([]);
  expect(validateChecks({ require: [[]], measure: { compare: 'about', value: 'ten', unit: 'furlongs', near: [] } })).toEqual([
    'each require group is a nonempty list of words or phrases', 'unknown comparison about', 'unknown unit furlongs', 'measure value must be a number', 'measure near, when given, must be a nonempty list'
  ]);
});

// Two confusable conditions on one decision, as the app's ledger stores them.
const condition = (n, trigger) => ({ ref: `C${n}`, id: `00000000-0000-4000-8000-00000000000${n}`, version: 1, state: 'active', kind: 'evidence', label: `Label ${n}`, trigger, cue_terms: ['unused'] });
const waitTrigger = 'A finished staging job waited at least 10 minutes before a runner picked it up.';
const buildTrigger = 'A finished staging job took at least 10 minutes to package its artifact after a runner picked it up.';
const ledger = [{ id: 'd', blocked: false, latest: { ref: 'D1', decision_id: 'd', version: 1, state: 'active', choice: 'Keep one staging runner pool for finished job packaging.', reasons: [], conditions: [condition(1, waitTrigger), condition(2, buildTrigger)] } }];
const checksFor = c => ({ [waitTrigger]: waitCheck, [buildTrigger]: buildCheck })[c.trigger];

test('arm C+F removes failing pairs before top-k, so the check chooses between similar conditions', () => {
  const plain = createLexicalArm({ ...freeze.lexical, floor: 0 }), checked = createCheckedArm({ ...freeze.lexical, floor: 0 }, checksFor);
  const note = 'Staging job J9 finished. A runner picked it up 2 minutes after queueing, then took 25 minutes to package the artifact.';
  const plainTop = plain.candidates(ledger, note, new Set(), { k: 1 }).added.map(item => item.condition);
  const assessed = checked.assess(ledger, note);
  expect(assessed.map(item => [item.condition, item.check.pass])).toEqual([['C1', false], ['C2', true]]);
  expect(assessed[0].check.failed).toEqual(['measure: no minutes quantity atLeast 10']);
  expect(checked.score(ledger, note).map(item => item.condition)).toEqual(['C2']);
  // Whatever plain C ranks first, the checked arm can only propose C2.
  expect(['C1', 'C2']).toContain(plainTop[0]);
});

test('arm C+F never removes or changes a candidate of the current matcher', async () => {
  const checked = createCheckedArm({ ...freeze.lexical, floor: 0 }, checksFor);
  const note = 'Job J10 finished. A runner picked it up 30 minutes after queueing.';
  const fixture = { timelines: [{ id: 'T', steps: [{ id: 'S1', type: 'evidence', evidence: 'E1', text: note, kind: 'near-miss:same-topic', relevant: [], meets: [], due: [] }] }] };
  const matcherCandidate = { decision: 'D1', condition: 'C1', conditionVersion: 1, evidence: 'E1', status: 'pending', reasons: ['Cue terms matched: unused'] };
  const runs = [{ records: [{ candidates: [matcherCandidate], ledgerAtCapture: ledger }] }];
  const scored = [[checked.score(ledger, note)]];
  const added = additions(fixture, runs, scored, { threshold: 0, k: 3 });
  // Both conditions fail the check (no "staging"), so nothing is added; the matcher's
  // own candidate for C1 is untouched in the recorded run.
  expect(added[0][0].added).toEqual([]);
  expect(runs[0].records[0].candidates).toEqual([matcherCandidate]);
});

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { validateRound2, checksFromFixture } = require('../scripts/retrieval-arms/validate-round2.cjs');
const { decideRound2 } = require('../scripts/retrieval-arms/score-round2.cjs');
const round2 = require('../scripts/retrieval-arms/freeze-round2.json');

test('round 2 decisions: C+F is chosen only when it keeps every matcher candidate, gains enough paraphrases and stays within budget', () => {
  // Aggregate counters only. Nine non-trigger captures permit two added off-target pairs.
  const result = (retrieved, offTarget = 0, kept = 8, of = 12) => ({
    matcherCandidates: 8, matcherKept: kept, paraphrase: { of, retrieved },
    volume: { total: { events: 21, offTarget }, classes: { 'true trigger': { events: 12 } } }
  });
  const decide = CF => decideRound2({ control: result(1), CF }, round2.decisionTable);
  expect(decide(result(4, 2))).toMatchObject({ retrievalChoice: 'CF', budget: 2, localOnly: true, automaticSendingApproved: false });
  expect(decide(result(3, 0)).checks.CF.failures).toEqual(['paraphrase gain below minimum']);
  expect(decide(result(4, 3)).checks.CF.failures).toEqual(['added off-target budget exceeded']);
  expect(decide(result(4, 0, 7)).retrievalChoice).toBeNull();
  expect(() => decideRound2({ control: result(0, 0, 8, 11), CF: result(4, 0, 8, 11) }, round2.decisionTable)).toThrow('Too few');
  expect(() => decide(result(4, 0, 8, 13))).toThrow('Different due paraphrase');
});

// A version 4 copy of fixture v3 with its development checks, used only to exercise the
// validator; it is not a comparison fixture.
const devChecks = require('../scripts/retrieval-arms/data/dev-checks.json').checks;
function v4Copy() {
  const fixture = structuredClone(require('./fixtures/revisit-replay/fixture-v3.json'));
  fixture.version = 4;
  for (const timeline of fixture.timelines) for (const step of timeline.steps) {
    if (step.type === 'decision') for (const c of step.draft.conditions) if (c.kind === 'evidence') c.checks = devChecks[c.trigger] || {};
    if (step.type === 'edit-condition' && step.changes.trigger) step.changes.checks = devChecks[step.changes.trigger];
  }
  return fixture;
}

test('round 2 validator: every evidence condition version needs well-formed checks, keyed by its trigger', () => {
  const fixture = v4Copy();
  expect(validateRound2(fixture)).toMatchObject({ paraphrases: 12, checkedConditions: 7 });
  const { checksFor } = checksFromFixture(fixture);
  const edited = fixture.timelines[0].steps.find(step => step.type === 'edit-condition');
  expect(checksFor({ trigger: edited.changes.trigger }).measure.value).toBe(10);
  expect(() => validateRound2({ ...fixture, version: 3 })).toThrow('version 4');

  const missing = v4Copy();
  delete missing.timelines[0].steps[0].draft.conditions[0].checks;
  expect(() => validateRound2(missing)).toThrow('evidence condition needs checks');
  const noNewChecks = v4Copy();
  delete noNewChecks.timelines[0].steps.find(step => step.type === 'edit-condition').changes.checks;
  expect(() => validateRound2(noNewChecks)).toThrow('a changed trigger needs new checks');
  const malformed = v4Copy();
  malformed.timelines[0].steps[0].draft.conditions[0].checks = { measure: { compare: 'about', value: 5, unit: 'minutes' } };
  expect(() => validateRound2(malformed)).toThrow('unknown comparison about');
  const onTime = v4Copy();
  onTime.timelines[0].steps[0].draft.conditions.find(c => c.kind === 'time').checks = {};
  expect(() => validateRound2(onTime)).toThrow('only evidence conditions have checks');
});

test('a failed round 2 fixture hash check preserves the attempted input and gives no decision', ({}, testInfo) => {
  const fixture = path.join(__dirname, 'fixtures/revisit-replay/fixture-v3.json');
  const output = testInfo.outputPath('failed-round2');
  const expectedHash = '0'.repeat(64);
  const run = spawnSync(process.execPath, [require.resolve('../scripts/retrieval-arms/score-round2.cjs'), fixture, expectedHash, output]);
  expect(run.status).toBe(1);
  const failure = JSON.parse(fs.readFileSync(path.join(output, 'error.json'), 'utf8'));
  expect(failure).toMatchObject({ status: 'invalid', fixtureFile: fixture, expectedHash, message: 'Fixture hash differs from the frozen hash.' });
  expect(fs.existsSync(path.join(output, 'report.json'))).toBe(false);
});
