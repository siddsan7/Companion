const fs = require('node:fs');
const { minParaphrasePairs } = require('./freeze.json').decisionTable;
const replay = require('../../app/revisit-replay');
const { matchCondition } = require('../../app/revisit-match');

// Run only against a proposed comparison fixture after the freeze commit.
function validateComparison(fixture) {
  if (fixture.version !== 3) throw Error('Expected comparison fixture version 3.');
  return validateCoverage(fixture);
}
function validateCoverage(fixture) {
  const counts = replay.validateFixture(fixture);
  const kinds = new Set(), competingTimelines = new Set();
  const problems = [];
  let paraphrases = 0;
  for (const timeline of fixture.timelines) {
    const conditions = new Map(), withdrawn = new Set(), captures = new Map();
    const dueSeen = new Set();
    let negativeExposures = 0;
    for (const { step, added } of replay.labelSteps(timeline)) {
      const fail = message => problems.push(timeline.id + '/' + step.id + ': ' + message);
      if (step.type === 'decision') {
        if (step.draft.state && step.draft.state !== 'active') withdrawn.add(step.decision);
        for (const condition of step.draft.conditions) {
          const ref = step.decision + '/' + condition.ref;
          if (conditions.has(ref)) fail('duplicate condition ' + ref);
          conditions.set(ref, { ...condition, decision: step.decision });
        }
      }
      if (step.type === 'withdraw') withdrawn.add(step.decision);
      if (step.type === 'edit-condition') Object.assign(conditions.get(step.decision + '/' + step.condition), step.changes);
      const isActive = condition => condition && !withdrawn.has(condition.decision) && (!condition.state || condition.state === 'active');
      const due = new Set(step.due.map(replay.key));
      if (due.size !== step.due.length || [...dueSeen].some(id => !due.has(id))) fail('due must keep each earlier pair exactly once');
      for (const id of due) dueSeen.add(id);
      if (step.type === 'advance') {
        for (const item of step.meets || []) {
          const condition = conditions.get(item.condition);
          if (!isActive(condition) || condition.kind !== 'time' || condition.reviewBy !== item.reviewBy) fail('clock label must name the active review date');
        }
        if (added.length) kinds.add('trigger:time');
      }
      if (step.type !== 'evidence') {
        if (step.type !== 'advance' && added.length) fail('only a capture or clock step may add a due pair');
        continue;
      }
      const active = [...conditions.values()].filter(c => isActive(c) && c.kind === 'evidence');
      if (timeline.negative && active.length) negativeExposures++;
      if (active.length > 1 && added.length && active.length > added.length) competingTimelines.add(timeline.id);
      const trigger = ['trigger:paraphrase', 'trigger:cue'].includes(step.kind);
      if (step.kind === 'trigger:time' || trigger !== Boolean(added.length)) fail('trigger kind must agree with newly due pairs');
      if (trigger && step.deleteAfter) fail('a due capture must survive its step');
      if (added.some(pair => pair.evidence !== step.evidence)) fail('newly due evidence must be the current capture');
      kinds.add(step.kind);
      for (const ref of step.relevant) {
        const condition = conditions.get(ref);
        if (!isActive(condition) || condition.kind !== 'evidence') fail('relevant label must name an active evidence condition: ' + ref);
      }
      for (const pair of added) {
        const ref = pair.decision + '/' + pair.condition;
        const condition = conditions.get(ref);
        if (!step.relevant.includes(ref) || !condition) { fail('due pair must be relevant: ' + ref); continue; }
        const cueHit = matchCondition({ ...condition, cue_terms: condition.cueTerms, links: [] }, { text: step.text });
        if (step.kind === 'trigger:cue' && !cueHit) fail('due cue pair has no matching cue: ' + ref);
        if (step.kind === 'trigger:paraphrase') {
          paraphrases++;
          if (cueHit) fail('paraphrase contains a cue for ' + ref);
        }
      }
      if (['near-miss:withdrawn', 'near-miss:deleted', 'unrelated'].includes(step.kind) && step.relevant.length) fail('expected no relevant condition');
      if (step.kind === 'near-miss:deleted' && step.deleteAfter !== true) fail('deleted near miss needs deleteAfter');
      if (step.kind === 'near-miss:repeat') {
        const original = captures.get(step.repeats);
        if (!original?.due || original.text !== step.text) fail('repeat must copy earlier evidence that earned a notice');
      }
      captures.set(step.evidence, { text: step.text, due: added.length > 0 });
    }
    if (timeline.negative && !negativeExposures) problems.push(timeline.id + ': no capture with an active evidence condition');
  }
  if (paraphrases < minParaphrasePairs) problems.push(`At least ${minParaphrasePairs} newly due paraphrase pairs required, found ${paraphrases}`);
  for (const kind of [...replay.triggerKinds, ...replay.nearMissKinds, 'unrelated']) if (!kinds.has(kind)) problems.push('Missing ' + kind);
  if (competingTimelines.size < 2) problems.push('At least two timelines need a true trigger with a different active condition that is not due');
  const audit = replay.score(fixture, fixture.timelines.map(replay.perfectAnswers));
  if (audit.fp || audit.fn) problems.push('Perfect-answer audit disagrees with due labels');
  if (problems.length) throw Error(problems.join('\n'));
  return { ...counts, paraphrases, hash: replay.fixtureHash(fixture) };
}
if (require.main === module) {
  try { console.log(JSON.stringify(validateComparison(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { validateComparison, validateCoverage };
