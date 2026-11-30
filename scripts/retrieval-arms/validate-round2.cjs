// Retrieval plan section 11, step R2: acceptance check for a round 2 comparison fixture
// (version 4). It runs the round 1 coverage checks unchanged, then checks every evidence
// condition's `checks`. Run only against a proposed fixture after the round 2 freeze.
//   node scripts/retrieval-arms/validate-round2.cjs <reviewed-fixture.json>
const fs = require('node:fs');
const { validateCoverage } = require('./validate-comparison.cjs');
const { validateChecks } = require('./fact-check.cjs');

// The checks of every evidence condition version, keyed by trigger text (the ledger the
// arm sees carries the trigger, not the fixture reference). Returns { checksFor, problems }.
function checksFromFixture(fixture) {
  const byTrigger = new Map(), problems = [];
  const add = (where, trigger, checks) => {
    if (checks === undefined) { problems.push(`${where}: evidence condition needs checks`); return; }
    for (const problem of validateChecks(checks)) problems.push(`${where}: ${problem}`);
    const earlier = byTrigger.get(trigger);
    if (earlier && JSON.stringify(earlier) !== JSON.stringify(checks)) problems.push(`${where}: the same trigger has different checks elsewhere`);
    byTrigger.set(trigger, checks);
  };
  for (const timeline of fixture.timelines) {
    const conditions = new Map();
    for (const step of timeline.steps) {
      const where = `${timeline.id}/${step.id}`;
      if (step.type === 'decision') for (const condition of step.draft.conditions) {
        const ref = `${step.decision}/${condition.ref}`;
        conditions.set(ref, { kind: condition.kind, trigger: condition.trigger, checks: condition.checks });
        if (condition.kind === 'evidence') add(`${where} ${ref}`, condition.trigger, condition.checks);
        else if (condition.checks !== undefined) problems.push(`${where} ${ref}: only evidence conditions have checks`);
      }
      if (step.type === 'edit-condition') {
        const ref = `${step.decision}/${step.condition}`, current = conditions.get(ref);
        if (!current || current.kind !== 'evidence') continue;
        const changes = step.changes || {};
        if (changes.trigger !== undefined && changes.trigger !== current.trigger && changes.checks === undefined) problems.push(`${where} ${ref}: a changed trigger needs new checks`);
        if (changes.checks !== undefined && (changes.trigger === undefined || changes.trigger === current.trigger)) problems.push(`${where} ${ref}: new checks need a changed trigger`);
        const next = { ...current, trigger: changes.trigger ?? current.trigger, checks: changes.checks ?? current.checks };
        conditions.set(ref, next);
        if (changes.checks !== undefined) add(`${where} ${ref}`, next.trigger, next.checks);
      }
    }
  }
  return { checksFor: condition => byTrigger.get(condition.trigger), problems, count: byTrigger.size };
}

function validateRound2(fixture) {
  if (fixture.version !== 4) throw Error('Expected round 2 comparison fixture version 4.');
  const { problems, count } = checksFromFixture(fixture);
  if (problems.length) throw Error(problems.join('\n'));
  return { ...validateCoverage(fixture), checkedConditions: count };
}

if (require.main === module) {
  try { console.log(JSON.stringify(validateRound2(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { validateRound2, checksFromFixture };
