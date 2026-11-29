// Retrieval plan step 2: applies an evaluation-only arm to recorded replay runs and
// scores the result with the step 1 scorer. The current matcher's candidates come from
// the run unchanged; the arm only adds candidates for pairs the matcher did not produce.
const replay = require('../../app/revisit-replay');
const { select, contentIdentity } = require('./common.cjs');

const open = candidate => !['duplicate', 'withdrawn'].includes(candidate.status);
const only = (fixture, keep) => ({ ...fixture, timelines: fixture.timelines.map(timeline => ({ ...timeline, steps: timeline.steps.map(step => ({ ...step, due: step.due.filter(keep) })) })) });

// Scores every active condition for every recorded capture once (scores do not depend on
// the threshold or k, so a sweep reuses them).
async function scoreRuns(arm, fixture, runs) {
  const scored = [];
  for (const [t, timeline] of fixture.timelines.entries()) {
    scored.push([]);
    for (const [s, step] of timeline.steps.entries()) {
      const record = runs[t].records[s];
      if (step.type !== 'evidence') { scored[t].push(null); continue; }
      if (!record.ledgerAtCapture) throw Error(`${step.id}: this raw output has no ledger snapshot; record it again with the current runner.`);
      scored[t].push(await arm.score(record.ledgerAtCapture, step.text));
    }
  }
  return scored;
}

// The candidates an arm adds at each evidence step, with the plan's exact-content
// identity: an arm candidate is a duplicate (not for the gate) when an earlier candidate in
// the same timeline, from the matcher or the arm, targets the same condition version with
// the same normalised capture text.
function additions(fixture, runs, scored, params) {
  return fixture.timelines.map((timeline, t) => {
    const earlier = new Set(), textOf = new Map(timeline.steps.filter(step => step.type === 'evidence').map(step => [step.evidence, step.text]));
    const identity = (decision, condition, version, text) => `${decision}/${condition}@${version}#${contentIdentity(text)}`;
    return timeline.steps.map((step, s) => {
      const record = runs[t].records[s];
      if (step.type !== 'evidence') { for (const c of record.candidates) earlier.add(identity(c.decision, c.condition, c.conditionVersion, textOf.get(c.evidence) || '')); return { added: [], excluded: [] }; }
      const mine = record.candidates.filter(candidate => candidate.evidence === step.evidence);
      const idOf = new Map(scored[t][s].map(item => [`${item.decision}/${item.condition}@${item.conditionVersion}`, `${item.conditionId}@${item.conditionVersion}`]));
      const existing = new Set(mine.map(c => idOf.get(`${c.decision}/${c.condition}@${c.conditionVersion}`)).filter(Boolean));
      const { added, excluded } = select(scored[t][s], params, existing);
      const result = added.map(item => {
        const key = identity(item.decision, item.condition, item.conditionVersion, step.text);
        return { decision: item.decision, condition: item.condition, conditionVersion: item.conditionVersion, evidence: step.evidence, score: item.score, status: earlier.has(key) ? 'duplicate' : 'pending', reasons: item.reasons };
      });
      for (const c of [...record.candidates, ...result]) earlier.add(identity(c.decision, c.condition, c.conditionVersion, textOf.get(c.evidence) || ''));
      return { added: result, excluded: excluded.map(item => ({ decision: item.decision, condition: item.condition, evidence: step.evidence, score: item.score })) };
    });
  });
}

// Development numbers for one arm setting on one fixture. `control` is the current
// matcher alone (params null).
function evaluate(fixture, runs, added) {
  const per = (t, s) => added ? added[t][s].added : [];
  // The retrieval-stage cell of the replay report: candidates created in a step and not
  // already duplicate or withdrawn. Like the matcher's own candidates on a capture deleted
  // in its step (withdrawn by the deletion), arm candidates on such a capture are left out
  // here and counted in the volume table instead.
  const stepCandidates = fixture.timelines.map((timeline, t) => timeline.steps.map((step, s) => [
    ...runs[t].records[s].candidates.filter(open),
    ...(step.deleteAfter ? [] : per(t, s).filter(open))
  ]));
  const retrieval = replay.score(only(fixture, entry => !entry.evidence.startsWith('clock:')), stepCandidates);
  const volume = replay.retrievalVolume(fixture, runs, { added: per });
  const kind = name => { const k = retrieval.byKind[name] || { tp: 0, fp: 0, fn: 0 }; return { retrieved: k.tp, of: k.tp + k.fn }; };
  // Every candidate the matcher created is still in the arm's set. This holds by
  // construction (the arm's set is the matcher's list plus additions); it is reported as
  // a bookkeeping check, not as a measurement.
  const matcher = runs.flatMap(run => run.records.flatMap(record => record.candidates));
  const kept = fixture.timelines.flatMap((timeline, t) => timeline.steps.flatMap((step, s) => runs[t].records[s].candidates.filter(candidate =>
    [...runs[t].records[s].candidates, ...per(t, s)].includes(candidate))));
  const excluded = added ? added.flat().reduce((sum, step) => sum + step.excluded.length, 0) : 0;
  const armAdded = added ? added.flat().flatMap(step => step.added) : [];
  return {
    paraphrase: kind('trigger:paraphrase'), cue: kind('trigger:cue'),
    matcherCandidates: matcher.length, matcherKept: kept.length,
    volume, excluded, added: armAdded.length, addedForGate: armAdded.filter(open).length,
    retrieval
  };
}

module.exports = { scoreRuns, additions, evaluate };
