const { test, expect, _electron: electron } = require('@playwright/test');
const replay = require('../app/revisit-replay');
const { runReplay, renderReport, cells, missAttribution } = require('../scripts/revisit-replay.cjs');
const { runTimeline } = require('../scripts/revisit-replay-runner.cjs');
const fixture = require('./fixtures/revisit-replay/fixture-v1.json');

// Harness tests (D56-I01): they verify the replay, scoring and attribution code with
// controlled gate replies. They are not evidence about model judgment.
const small = () => ({ ...fixture, timelines: fixture.timelines.filter(timeline => ['B-decoder', 'N1-unrelated', 'N2-no-conditions'].includes(timeline.id)) });
const meta = { fixturePath: 'tests/fixtures/revisit-replay/fixture-v1.json', commit: 'test', dirty: false, rawPath: 'raw.json', generatedAt: 'GENERATED' };

test('Set-F1 and its parts match a hand-computed three-step toy timeline with silence and a repeat', () => {
  const toy = { fixture: 'revisit-replay', version: 0, timelines: [
    { id: 'T', steps: [
      { id: 'T1', at: '1', type: 'decision', decision: 'D', due: [], draft: { conditions: [{ ref: 'C' }] } },
      { id: 'T2', at: '2', type: 'evidence', evidence: 'E1', kind: 'trigger:cue', relevant: ['D/C'], due: [{ decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E1' }] },
      { id: 'T3', at: '3', type: 'evidence', evidence: 'E2', kind: 'near-miss:opposite', relevant: ['D/C'], due: [{ decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E1' }] },
      { id: 'T4', at: '4', type: 'evidence', evidence: 'E3', kind: 'trigger:paraphrase', relevant: ['D/C'], due: [{ decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E1' }, { decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E3' }] }
    ] },
    { id: 'N', negative: true, steps: [{ id: 'N1', at: '1', type: 'evidence', evidence: 'X', kind: 'unrelated', relevant: [], due: [] }] }
  ] };
  const notice = evidence => ({ decision: 'D', condition: 'C', conditionVersion: 1, evidence });
  // Step T2: the due notice (TP). Step T3: a false alarm on the near miss and a repeat of
  // E1 (2 FP). Step T4: E3 is missed (FN). Negative timeline: one false trigger (FP).
  const raised = [[[], [notice('E1')], [notice('E2'), notice('E1')], []], [[notice('X')]]];
  const result = replay.score(toy, raised);
  expect({ tp: result.tp, fp: result.fp, fn: result.fn, repeats: result.repeats }).toEqual({ tp: 1, fp: 3, fn: 1, repeats: 1 });
  expect(result.setF1).toBeCloseTo(2 / (2 + 3 + 1), 10);
  expect(result.precision).toBeCloseTo(1 / 4, 10);
  expect(result.recall).toBeCloseTo(1 / 2, 10);
  expect(result.falseTriggerRate).toBe(1);
  expect(result.byKind['near-miss:opposite']).toEqual({ tp: 0, fp: 1, fn: 0 });
});

test('Stage records: stage at the due step, miss attribution and candidate volume match a hand-computed toy run', () => {
  const toy = { fixture: 'revisit-replay', version: 0, timelines: [
    { id: 'T', steps: [
      { id: 'T1', at: '1', type: 'decision', decision: 'D', due: [], draft: { conditions: [{ ref: 'C' }, { ref: 'C9' }] } },
      { id: 'T2', at: '2', type: 'evidence', evidence: 'E1', kind: 'trigger:cue', relevant: ['D/C'], meets: ['D/C'], due: [{ decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E1' }] },
      { id: 'T3', at: '3', type: 'evidence', evidence: 'E2', kind: 'near-miss:same-topic', relevant: ['D/C'], due: [{ decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E1' }] },
      { id: 'T4', at: '4', type: 'evidence', evidence: 'E3', kind: 'trigger:paraphrase', relevant: ['D/C'], meets: ['D/C'], due: [{ decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E1' }, { decision: 'D', condition: 'C', conditionVersion: 1, evidence: 'E3' }] }
    ] },
    { id: 'N', negative: true, steps: [
      { id: 'N1', at: '1', type: 'decision', decision: 'D2', due: [], draft: { conditions: [{ ref: 'C2' }] } },
      { id: 'N2', at: '2', type: 'evidence', evidence: 'X', kind: 'unrelated', relevant: [], due: [] }
    ] }
  ] };
  const pair = (decision, condition, evidence, extra = {}) => ({ decision, condition, conditionVersion: 1, evidence, ...extra });
  const state = (label, target, status, extra = {}) => ({ candidate: label, ...target, status, outcome: null, attempts: 0, invalidReplies: 0, ...extra });
  const c1 = pair('D', 'C', 'E1'), c2 = pair('D', 'C', 'E2'), c3 = pair('D', 'C9', 'E2'), c4 = pair('D', 'C9', 'E3'), c5 = pair('D2', 'C2', 'X');
  const judged = state('c1', c1, 'does not meet', { outcome: 'does not meet', attempts: 1 });
  // E1's candidate is still pending at the end of its own step and is judged one step
  // later. E2 yields one candidate for the gate and one duplicate. E3 (paraphrase) gets a
  // candidate only for the wrong condition. The negative timeline gets one candidate.
  const runs = [
    { records: [
      { notices: [], candidates: [], events: [], candidateStates: [] },
      { notices: [], candidates: [{ ...c1, status: 'pending' }], events: [{ evidence: 'E1', considered: 2 }], candidateStates: [state('c1', c1, 'pending')] },
      { notices: [], candidates: [{ ...c2, status: 'pending' }, { ...c3, status: 'duplicate' }], events: [{ evidence: 'E2', considered: 2 }], candidateStates: [judged, state('c2', c2, 'pending'), state('c3', c3, 'duplicate')] },
      { notices: [], candidates: [{ ...c4, status: 'pending' }], events: [{ evidence: 'E3', considered: 2 }], candidateStates: [judged, state('c2', c2, 'pending'), state('c3', c3, 'duplicate'), state('c4', c4, 'pending')] }
    ], finalCandidates: [{ ...c1, status: 'does not meet' }, { ...c2, status: 'pending' }, { ...c3, status: 'duplicate' }, { ...c4, status: 'pending' }] },
    { records: [
      { notices: [], candidates: [], events: [], candidateStates: [] },
      { notices: [], candidates: [{ ...c5, status: 'pending' }], events: [{ evidence: 'X', considered: 1 }], candidateStates: [state('c5', c5, 'pending')] }
    ], finalCandidates: [{ ...c5, status: 'pending' }] }
  ];
  expect(replay.stageTrace(toy, runs).map(({ step, kind, stage, notice }) => ({ step, kind, stage, notice }))).toEqual([
    { step: 'T2', kind: 'trigger:cue', stage: 'not sent', notice: false },
    { step: 'T4', kind: 'trigger:paraphrase', stage: 'no candidate', notice: false }
  ]);
  // Attribution uses the state at the due step (T2: not yet sent), not the final state.
  const attribute = missAttribution(runs);
  expect(attribute(c1, 0, 1)).toBe('gate not run');
  expect(attribute(pair('D', 'C', 'E3'), 0, 3)).toBe('retrieval miss');
  // Raw outputs recorded before stage records fall back to the final state.
  const legacy = runs.map(run => ({ ...run, records: run.records.map(({ candidateStates, ...record }) => record) }));
  expect(missAttribution(legacy)(c1, 0, 1)).toBe('gate miss');
  expect(replay.stageTrace(toy, legacy)).toBeNull();
  // A same-step deletion: the stage is judged from the state before the deletion.
  const deleted = structuredClone(runs);
  deleted[0].records[1].candidateStates = [state('c1', c1, 'withdrawn')];
  deleted[0].records[1].atCapture = { evidence: 'E1', notices: [pair('D', 'C', 'E1')], candidateStates: [state('c1', c1, 'meets', { outcome: 'meets', attempts: 1 })] };
  expect(replay.stageTrace(toy, deleted)[0]).toMatchObject({ stage: 'gate: meets', notice: true });
  // Volume counts the deleted capture's candidate as it stood before the deletion.
  deleted[0].records[1].candidates = [{ ...c1, status: 'withdrawn' }];
  expect(replay.retrievalVolume(toy, deleted).classes['true trigger'].forGate).toBe(2);
  expect(replay.retrievalVolume(toy, runs).deletedWithoutSnapshot).toBe(0);
  // A malformed reply returns the candidate to pending; it is not "gate not run".
  const invalid = structuredClone(runs);
  invalid[0].records[1].candidateStates = [state('c1', c1, 'pending', { attempts: 1, invalidReplies: 1 })];
  expect(missAttribution(invalid)(c1, 0, 1)).toBe('invalid gate reply');
  expect(replay.stageTrace(toy, invalid)[0].stage).toBe('sent, invalid reply');
  expect(replay.retrievalVolume(toy, runs)).toEqual({
    classes: {
      'true trigger': { events: 2, pairs: 4, created: 2, forGate: 2, offTarget: 1 },
      'near miss': { events: 1, pairs: 2, created: 2, forGate: 1, offTarget: 1 },
      'negative timeline': { events: 1, pairs: 1, created: 1, forGate: 1, offTarget: 1 }
    },
    total: { events: 4, pairs: 7, created: 5, forGate: 4, offTarget: 3 },
    wrongCondition: 1, maxPerEvent: 1, deletedWithoutSnapshot: 0
  });
});

test('D51-I04: the perfect-answer run scores 100% on the frozen fixture and a corrupted label makes it fail', () => {
  expect(replay.validateFixture(fixture)).toEqual({ triggers: 12, nearMisses: 12, negatives: 2 });
  const perfect = replay.score(fixture, fixture.timelines.map(replay.perfectAnswers));
  expect({ setF1: perfect.setF1, fp: perfect.fp, fn: perfect.fn, updateHitRate: perfect.updateHitRate }).toEqual({ setF1: 1, fp: 0, fn: 0, updateHitRate: 1 });
  const corrupted = structuredClone(fixture);
  corrupted.timelines[1].steps[2].due[0].conditionVersion = 1;
  expect(() => replay.validateFixture(corrupted)).not.toThrow();
  expect(replay.score(corrupted, corrupted.timelines.map(replay.perfectAnswers)).setF1).toBeLessThan(1);
  const invalid = structuredClone(fixture);
  invalid.timelines[0].steps[1].due[0].conditionVersion = 3;
  expect(() => replay.validateFixture(invalid)).toThrow(/before it exists/);
});

test('D53-I02 D56: with the gate closed, the baseline is scored, a superseded near miss is a stale-state error, and gate cells are not run', async () => {
  test.setTimeout(120000);
  const subset = small(), runs = await runReplay(subset, { electron });
  const result = cells(subset, runs, { gateRan: false });
  const stale = result.baseline.score.errors.find(error => error.notice?.evidence === 'EB2');
  expect(stale).toMatchObject({ type: 'stale-state error', kind: 'near-miss:superseded' });
  expect(result.proposed.status).toBe('not run');
  expect(result.labelledGate.status).toBe('not run');
  // The paraphrase trigger shares no cue term with its condition: a retrieval miss.
  expect(result.retrieval.errors).toContainEqual(expect.objectContaining({ type: 'retrieval miss', kind: 'trigger:paraphrase' }));
  // Stage records from the real app: the cue trigger waits unsent behind the closed gate,
  // and the paraphrase trigger never becomes a candidate.
  expect(result.trace).toContainEqual(expect.objectContaining({ kind: 'trigger:cue', stage: 'not sent', notice: false }));
  expect(result.trace).toContainEqual(expect.objectContaining({ kind: 'trigger:paraphrase', stage: 'no candidate', notice: false }));
  // Every true trigger has at least one active condition; the no-conditions timeline has none.
  expect(result.volume.classes['true trigger'].pairs).toBeGreaterThanOrEqual(result.volume.classes['true trigger'].events);
  expect(result.volume.classes['true trigger'].offTarget).toBe(0);
  const report = renderReport(subset, runs, { ...meta, gateRan: false });
  expect(report).toContain('### Proposed system: retrieval volume (model-free)');
  expect(report).toContain('### Proposed system: stage reached at the due step');
  expect(report).toContain('| Retrieved evidence, gate decides (proposed system) | **not run** |');
  expect(report).toContain('| Labelled evidence, gate decides (gate measured alone) | **not run** |');
  expect(report).toMatch(/\| Retrieved evidence, notify on any match \(document-search baseline\) \| passed \| \d\.\d{3} \|/);
  expect(report).toContain('on these authored fixtures only');
});

test('Stage records: a capture deleted in its own step keeps the gate reply and notice recorded before the deletion', async () => {
  test.setTimeout(120000);
  const gate = { chatReady: true, workerIsolation: true, replies: [
    { contains: 'twice this week on desktop', reply: { outcome: 'meets', reason: 'Controlled: met.', quote: 'Users lost edits to sync conflicts twice this week on desktop.' } },
    { reply: { outcome: 'does not meet', reason: 'Controlled: not met.', quote: '' } }
  ] };
  // The decision step and the deleted near miss of fixture v1's D-sync timeline.
  const timeline = fixture.timelines.find(item => item.id === 'D-sync');
  const run = await runTimeline({ ...timeline, steps: timeline.steps.slice(0, 2) }, { electron, gate, automatic: true });
  const deletion = run.records[1];
  expect(deletion.notices).toEqual([]);
  expect(deletion.atCapture.evidence).toBe('ED1');
  expect(deletion.atCapture.notices).toEqual([{ decision: 'DD', condition: 'CD1', conditionVersion: 1, evidence: 'ED1' }]);
  expect(deletion.atCapture.candidateStates).toContainEqual(expect.objectContaining({ evidence: 'ED1', outcome: 'meets', attempts: 1, invalidReplies: 0 }));
  expect(deletion.candidateStates).toContainEqual(expect.objectContaining({ evidence: 'ED1', outcome: 'meets' }));
});

test('D55 determinism: controlled replies attribute a gate miss and a retrieval miss, and two replays give identical reports', async () => {
  test.setTimeout(180000);
  const gate = { chatReady: true, workerIsolation: true, replies: [
    { contains: 'two FLAC files and one Opus file', reply: { outcome: 'does not meet', reason: 'Controlled: deliberately wrong.', quote: '' } },
    { reply: { outcome: 'does not meet', reason: 'Controlled: not met.', quote: '' } }
  ] };
  const subset = small();
  const first = await runReplay(subset, { electron, gate, automatic: true });
  const result = cells(subset, first, { gateRan: true });
  expect(result.proposed.score.tp).toBe(0);
  expect(result.proposed.score.errors).toContainEqual(expect.objectContaining({ type: 'gate miss', kind: 'trigger:cue' }));
  expect(result.proposed.score.errors).toContainEqual(expect.objectContaining({ type: 'retrieval miss', kind: 'trigger:paraphrase' }));
  expect(result.trace).toContainEqual(expect.objectContaining({ kind: 'trigger:cue', stage: 'gate: does not meet', notice: false }));
  const second = await runReplay(subset, { electron, gate, automatic: true });
  expect(renderReport(subset, second, { ...meta, gateRan: true })).toBe(renderReport(subset, first, { ...meta, gateRan: true }));
});

test('Comparison quotas count due pairs once and reject a trigger with missing labels', () => {
  const { validateCoverage } = require('../scripts/retrieval-arms/validate-comparison.cjs');
  const cases = structuredClone(require('./fixtures/revisit-replay/development/retrieval-dev-cases.json'));
  const timeline = cases.timelines[0];
  const capture = timeline.steps.find(step => step.kind === 'trigger:paraphrase');
  const condition = timeline.steps[1].draft.conditions[0];
  const secondDue = { decision: timeline.steps[1].decision, condition: condition.ref, conditionVersion: 1, evidence: capture.evidence };
  capture.due.push(secondDue);
  expect(() => replay.validateFixture(cases)).toThrow(/6 triggers, 5 near misses/);
  capture.due.pop();
  capture.meets = [];
  for (const step of timeline.steps) step.due = step.due.filter(pair => pair.evidence !== capture.evidence);
  expect(replay.validateFixture(cases).triggers).toBe(4);
  expect(replay.score(cases, cases.timelines.map(replay.perfectAnswers)).setF1).toBe(1);
  expect(() => validateCoverage(cases)).toThrow(/trigger kind must agree with newly due pairs/);
  expect(() => validateCoverage(cases)).toThrow(/found 2/);
});

test('Comparison acceptance uses production cue matching and checks negative timeline exposure', () => {
  const { validateCoverage } = require('../scripts/retrieval-arms/validate-comparison.cjs');
  expect(() => validateCoverage(fixture)).toThrow(/N2-no-conditions: no capture with an active evidence condition/);
  const cases = structuredClone(require('./fixtures/revisit-replay/development/retrieval-dev-cases.json'));
  const capture = cases.timelines[0].steps.find(step => step.kind === 'trigger:paraphrase');
  capture.text += ' ARTWORK/CACHE';
  expect(() => validateCoverage(cases)).toThrow(/paraphrase contains a cue/);
});
