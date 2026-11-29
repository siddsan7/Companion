const { test, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { createLexicalArm } = require('../scripts/retrieval-arms/lexical.cjs');
const { createEmbeddingArm, createTokenizer } = require('../scripts/retrieval-arms/embedding.cjs');
const { select } = require('../scripts/retrieval-arms/common.cjs');
const { additions, evaluate, scoreRuns } = require('../scripts/retrieval-arms/evaluate.cjs');
const config = require('../scripts/retrieval-arms/config.json');

// Retrieval plan step 2: unit tests for the evaluation-only retrieval arms. The arms run
// in the replay harness only; nothing here touches the app's matcher or stored state.
const condition = (id, extra = {}) => ({ ref: `C${id}`, id: `00000000-0000-4000-8000-00000000000${id}`, version: 1, state: 'active', kind: 'evidence', label: 'Label', trigger: 'Trigger', cue_terms: ['cue'], ...extra });
const decision = (ref, conditions, extra = {}) => ({ id: `id-${ref}`, blocked: false, latest: { ref, decision_id: `id-${ref}`, version: 1, state: 'active', choice: 'Choice', reasons: [], conditions, ...extra } });
const lexical = (overrides = {}) => createLexicalArm({ ...config.lexical, floor: 1, k: 3, ...overrides });

test('arm C: a condition sharing a rare word scores above the floor, and the same capture is cut by a floor just above its score', () => {
  const ledger = [decision('D1', [condition(1, { trigger: 'A capture reports the sqlite library file failing to open.' })])];
  const arm = lexical();
  const [scored] = arm.score(ledger, 'The sqlite file would not open after a crash.');
  expect(scored.score).toBeGreaterThan(0);
  expect(scored.reasons[0]).toContain('sqlite');
  expect(arm.candidates(ledger, 'The sqlite file would not open after a crash.', new Set(), { floor: scored.score }).added.map(item => item.condition)).toEqual(['C1']);
  expect(arm.candidates(ledger, 'The sqlite file would not open after a crash.', new Set(), { floor: scored.score + 1e-9 }).added).toEqual([]);
  // Common words alone carry little weight next to one rare shared word.
  expect(arm.score(ledger, 'The a to of.')[0].score).toBeLessThan(scored.score / 4);
});

test('arm C: top-k keeps the k best and records the rest as exclusions; ties break by condition ID', () => {
  const trigger = 'Playback stutters on the bluetooth headset.';
  const ledger = [decision('D1', [condition(3, { trigger }), condition(1, { trigger }), condition(2, { trigger: 'Bluetooth pairing fails.' })])];
  const arm = lexical({ floor: 0.1 });
  const { added, excluded } = arm.candidates(ledger, 'Playback stutters on my bluetooth headset again.', new Set(), { k: 1 });
  expect(added.map(item => item.condition)).toEqual(['C1']); // C1 and C3 tie; C1 has the lower ID
  expect(excluded.map(item => item.condition)).toEqual(['C3', 'C2']);
});

test('arm C uses fixed statistics: unrelated ledger growth does not change a condition score', () => {
  const target = decision('D1', [condition(1, { trigger: 'The lossless decoder crashes on long tracks.' })]);
  const grown = [target, ...[2, 3, 4, 5].map(n => decision(`G${n}`, [condition(n, { trigger: `Lossless decoder crashes reported in region ${n}.` })]))];
  const text = 'Our lossless decoder crashes on long tracks.';
  const arm = lexical();
  expect(arm.score(grown, text).find(item => item.condition === 'C1').score).toBe(arm.score([target], text)[0].score);
});

test('both arms never score stale condition versions: withdrawn, superseded or blocked decisions and inactive conditions are skipped', async () => {
  const trigger = 'The sync queue loses edits when two devices save at once.';
  const ledger = [
    decision('Active', [condition(1, { trigger, version: 3 }), condition(2, { trigger, state: 'withdrawn' }), condition(3, { trigger, state: 'met' }), condition(4, { trigger, kind: 'time' })]),
    decision('Superseded', [condition(5, { trigger })], { state: 'superseded' }),
    decision('Withdrawn', [condition(6, { trigger })], { state: 'withdrawn' }),
    { ...decision('Blocked', [condition(7, { trigger })]), blocked: true }
  ];
  const text = 'Edits vanish when two devices save at once through the sync queue.';
  expect(lexical().score(ledger, text).map(item => [item.condition, item.conditionVersion])).toEqual([['C1', 3]]);
  const stub = { embed: async value => Float32Array.from([1, value.length % 7]), cosine: () => 0.9 };
  const arm = await createEmbeddingArm({ ...config.embedding, tau: 0.5, k: 3 }, { embedder: stub });
  expect((await arm.score(ledger, text)).map(item => [item.condition, item.conditionVersion])).toEqual([['C1', 3]]);
});

test('arm E: at or above tau is a candidate, below is not; top-k and ties as for C (stub embedder)', async () => {
  // Unit vectors: the capture is [1, 0]; a trigger at angle a scores cos(a).
  const at = value => Float32Array.from([value, Math.sqrt(1 - value * value)]);
  const vectors = new Map([['capture text.', at(1)], ['High.', at(0.8)], ['Tie.', at(0.6)], ['Low.', at(0.3)]]);
  const stub = { embed: async text => vectors.get(text), cosine: (a, b) => a[0] * b[0] + a[1] * b[1] };
  const ledger = [decision('D1', [condition(4, { trigger: 'Low.' }), condition(3, { trigger: 'Tie.' }), condition(2, { trigger: 'Tie.' }), condition(1, { trigger: 'High.' })])];
  const arm = await createEmbeddingArm({ ...config.embedding, sentences: false, tau: 0.6, k: 2 }, { embedder: stub });
  const { added, excluded } = await arm.candidates(ledger, 'capture text.', new Set());
  expect(added.map(item => item.condition)).toEqual(['C1', 'C2']);
  expect(excluded.map(item => item.condition)).toEqual(['C3']); // at tau, cut by k; C4 is below tau
  expect((await arm.candidates(ledger, 'capture text.', new Set(), { tau: 0.6000001 })).added.map(item => item.condition)).toEqual(['C1']);
});

test('select never re-adds a pair the current matcher already produced', () => {
  const scored = [{ condition: 'C1', conditionId: 'a', conditionVersion: 1, score: 9 }, { condition: 'C2', conditionId: 'b', conditionVersion: 1, score: 5 }];
  expect(select(scored, { threshold: 1, k: 5 }, new Set(['a@1'])).added.map(item => item.condition)).toEqual(['C2']);
});

test('with an arm on, every cue-term and linked candidate of the current matcher is kept unchanged and the arm only adds', async () => {
  const toy = { fixture: 'revisit-replay', version: 0, timelines: [{ id: 'T', steps: [
    { id: 'T1', at: '1', type: 'decision', decision: 'D', due: [], draft: { conditions: [{ ref: 'CA' }, { ref: 'CB' }] } },
    { id: 'T2', at: '2', type: 'evidence', evidence: 'E1', kind: 'trigger:cue', text: 'The cue word fired and the lossless decoder crashed.', relevant: ['D/CA'], meets: ['D/CA'], due: [{ decision: 'D', condition: 'CA', conditionVersion: 1, evidence: 'E1' }] },
    { id: 'T3', at: '3', type: 'evidence', evidence: 'E2', kind: 'trigger:paraphrase', text: 'Lossless decoder crashed on two long tracks.', relevant: ['D/CB'], meets: ['D/CB'], due: [{ decision: 'D', condition: 'CA', conditionVersion: 1, evidence: 'E1' }, { decision: 'D', condition: 'CB', conditionVersion: 1, evidence: 'E2' }] }
  ] }] };
  const ledger = [decision('D', [condition(1, { ref: 'CA', trigger: 'The lossless decoder crashes.' }), condition(2, { ref: 'CB', trigger: 'The lossless decoder crashes on long tracks.' })])];
  const cueCandidate = { decision: 'D', condition: 'CA', conditionVersion: 1, evidence: 'E1', status: 'pending', reasons: ['Cue terms matched: cue'] };
  const runs = [{ records: [
    { notices: [], candidates: [], events: [] },
    { notices: [], candidates: [cueCandidate], events: [{ evidence: 'E1', considered: 2 }], ledgerAtCapture: ledger },
    { notices: [], candidates: [], events: [{ evidence: 'E2', considered: 2 }], ledgerAtCapture: ledger }
  ] }];
  const snapshot = structuredClone(runs);
  const arm = lexical({ floor: 0.1 });
  const added = additions(toy, runs, await scoreRuns(arm, toy, runs), { threshold: 0.1, k: 3 });
  // E1: CA is the matcher's; the arm may add only CB. E2: the arm adds the paraphrase.
  expect(added[0][1].added.map(item => item.condition)).toEqual(['CB']);
  expect(added[0][2].added.map(item => item.condition)).toContain('CB');
  const result = evaluate(toy, runs, added);
  expect(result.matcherKept).toBe(result.matcherCandidates);
  expect(result.cue).toEqual({ retrieved: 1, of: 1 });
  expect(result.paraphrase).toEqual({ retrieved: 1, of: 1 });
  expect(runs).toEqual(snapshot); // the recorded matcher output is not modified
  // Control (current matcher alone) on the same run.
  expect(evaluate(toy, runs, null).paraphrase).toEqual({ retrieved: 0, of: 1 });
});

test('arm candidates on repeated capture text for the same condition version are duplicates, not sent', async () => {
  const text = 'Lossless decoder crashed on two long tracks.';
  const toy = { fixture: 'revisit-replay', version: 0, timelines: [{ id: 'T', steps: [
    { id: 'T1', at: '1', type: 'decision', decision: 'D', due: [], draft: { conditions: [{ ref: 'CB' }] } },
    { id: 'T2', at: '2', type: 'evidence', evidence: 'E1', kind: 'trigger:paraphrase', text, relevant: ['D/CB'], meets: ['D/CB'], due: [{ decision: 'D', condition: 'CB', conditionVersion: 1, evidence: 'E1' }] },
    { id: 'T3', at: '3', type: 'evidence', evidence: 'E2', kind: 'near-miss:repeat', repeats: 'E1', text, relevant: ['D/CB'], due: [{ decision: 'D', condition: 'CB', conditionVersion: 1, evidence: 'E1' }] }
  ] }] };
  const ledger = [decision('D', [condition(2, { ref: 'CB', trigger: 'The lossless decoder crashes on long tracks.' })])];
  const runs = [{ records: [{ candidates: [], events: [] }, { candidates: [], events: [{ evidence: 'E1', considered: 1 }], ledgerAtCapture: ledger }, { candidates: [], events: [{ evidence: 'E2', considered: 1 }], ledgerAtCapture: ledger }] }];
  const added = additions(toy, runs, await scoreRuns(lexical({ floor: 0.1 }), toy, runs), { threshold: 0.1, k: 1 });
  expect([added[0][1].added[0].status, added[0][2].added[0].status]).toEqual(['pending', 'duplicate']);
});

test('the BERT tokeniser lower-cases, strips accents and splits punctuation and word pieces', () => {
  const tokenizer = createTokenizer(['[PAD]', '[UNK]', '[CLS]', '[SEP]', 'cafe', 'flac', 'deco', '##der', ',', '!', '##s'].join('\n'));
  expect(tokenizer.tokens('Café, FLAC decoders!')).toEqual(['cafe', ',', 'flac', 'deco', '##der', '##s', '!']);
  expect(tokenizer.encode('zzz', 256)).toEqual({ ids: [2, 1, 3], truncated: false });
  expect(tokenizer.encode('cafe cafe cafe', 4)).toEqual({ ids: [2, 4, 4, 3], truncated: true });
});

// Determinism (plan section 7): two fresh processes give identical scores, including
// threshold-adjacent and tied inputs. Arm C always; arm E when its model files are present.
const modelPresent = Object.keys(config.embedding.model.files).every(name => fs.existsSync(path.join(__dirname, '..', config.embedding.model.dir, name)));
function inFreshProcess(arm) {
  const script = `
    const config = require(${JSON.stringify(path.join(__dirname, '../scripts/retrieval-arms/config.json'))});
    const { createLexicalArm } = require(${JSON.stringify(path.join(__dirname, '../scripts/retrieval-arms/lexical.cjs'))});
    const { createEmbeddingArm } = require(${JSON.stringify(path.join(__dirname, '../scripts/retrieval-arms/embedding.cjs'))});
    const c = (id, trigger) => ({ ref: 'C' + id, id: 'id-' + id, version: 1, state: 'active', kind: 'evidence', label: 'L', trigger, cue_terms: ['x'] });
    const ledger = [{ blocked: false, latest: { ref: 'D', version: 1, state: 'active', choice: 'Use a local database for play history.', reasons: ['Works offline.'],
      conditions: [c(2, 'The history file grows past 500 MB.'), c(1, 'The history file grows past 500 MB.'), c(3, 'Users skip the release notes banner.')] } }];
    (async () => {
      const arm = ${arm === 'C' ? "createLexicalArm({ ...config.lexical, floor: 0.1, k: 2 })" : "await createEmbeddingArm({ ...config.embedding, tau: 0.1, k: 2 })"};
      const text = 'The play log file has grown to 700 megabytes. It was 90 megabytes last year.';
      const scored = await arm.score(ledger, text);
      const picked = await arm.candidates(ledger, text, new Set());
      process.stdout.write(JSON.stringify({ scores: scored.map(s => [s.condition, s.score]), added: picked.added.map(s => s.condition), excluded: picked.excluded.map(s => s.condition) }));
      if (arm.embedder) await arm.embedder.release();
    })();`;
  const result = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', cwd: os.tmpdir(), timeout: 60000 });
  if (result.status !== 0) throw Error(result.stderr);
  return JSON.parse(result.stdout);
}
test('determinism: arm C gives identical scores and choices in two fresh processes', () => {
  const [a, b] = [inFreshProcess('C'), inFreshProcess('C')];
  expect(a).toEqual(b);
  expect(a.added).toEqual(['C1', 'C2']); // equal scores: lower condition ID first
});
test('determinism: arm E gives bit-identical scores and the same choices in two fresh processes', () => {
  test.skip(!modelPresent, 'Arm E model files are not present; see scripts/retrieval-arms/README.md.');
  test.setTimeout(120000);
  const [a, b] = [inFreshProcess('E'), inFreshProcess('E')];
  expect(a).toEqual(b);
  expect(a.added).toEqual(['C1', 'C2']);
  expect(a.scores.find(item => item[0] === 'C1')[1]).toBe(a.scores.find(item => item[0] === 'C2')[1]);
});

test('frozen retrieval decisions apply each eligibility check before preferring C', () => {
  const { decide } = require('../scripts/retrieval-arms/score-comparison.cjs');
  const { decisionTable } = require('../scripts/retrieval-arms/freeze.json');
  // Aggregate counters only. Nine non-trigger captures permit two added off-target pairs.
  const result = (retrieved, offTarget = 0, kept = 8, of = 12) => ({
    matcherCandidates: 8, matcherKept: kept, paraphrase: { of, retrieved },
    volume: { total: { events: 21, offTarget }, classes: { 'true trigger': { events: 12 } } }
  });
  const control = result(1);
  const score = (C, E) => decide({ control, C, E }, decisionTable);
  expect(score(result(4, 2), result(6)).retrievalChoice).toBe('C');
  expect(score(result(4, 2), result(7)).retrievalChoice).toBe('E');
  expect(score(result(3), result(5)).retrievalChoice).toBe('E');
  expect(score(result(4), result(10, 3)).retrievalChoice).toBe('C');
  expect(score(result(4, 0, 7), result(3)).retrievalChoice).toBeNull();
  expect(score(result(4, 3, 7), result(3)).checks.C.failures).toEqual(['lost matcher candidate', 'added off-target budget exceeded']);
  expect(score(result(4, 2), result(6)).budget).toBe(2);
  expect(() => decide({ control: result(0, 0, 8, 11) }, decisionTable)).toThrow('Too few');
  expect(() => score(result(4, 0, 8, 13), result(6))).toThrow('Different due paraphrase');
});

test('a failed fixture hash check preserves the attempted input and gives no decision', ({}, testInfo) => {
  const fixture = path.join(__dirname, 'fixtures/revisit-replay/fixture-v1.json');
  const output = testInfo.outputPath('failed-comparison');
  const expectedHash = '0'.repeat(64);
  const run = spawnSync(process.execPath, [require.resolve('../scripts/retrieval-arms/score-comparison.cjs'), fixture, expectedHash, output]);
  expect(run.status).toBe(1);
  const failure = JSON.parse(fs.readFileSync(path.join(output, 'error.json'), 'utf8'));
  expect(failure).toMatchObject({ status: 'invalid', fixtureFile: fixture, expectedHash, message: 'Fixture hash differs from the frozen hash.' });
  expect(fs.existsSync(path.join(output, 'report.json'))).toBe(false);
});
