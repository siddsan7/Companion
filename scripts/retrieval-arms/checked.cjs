// Arm C+F (retrieval plan section 11): arm C's frozen ranking with the fact check.
// Evaluation only. Pairs that fail the fact check are removed before the floor and top-k
// are applied, so the check, not the higher topic score, chooses between similar
// conditions. Candidates of the current matcher are never scored or removed (common.cjs).
const { createLexicalArm } = require('./lexical.cjs');
const { activeEvidenceConditions } = require('./common.cjs');
const { checkFacts } = require('./fact-check.cjs');

// `checksFor(condition)` returns the condition's checks or undefined (passes unchecked).
function createCheckedArm(lexicalConfig, checksFor, options) {
  const base = createLexicalArm(lexicalConfig, options);
  // Every scored pair with its fact-check result, in the same order as arm C.
  function assess(ledger, evidenceText) {
    const conditions = activeEvidenceConditions(ledger);
    return base.score(ledger, evidenceText).map((item, i) => ({ ...item, check: checkFacts(checksFor(conditions[i].condition), evidenceText) }));
  }
  const score = (ledger, evidenceText) => assess(ledger, evidenceText).filter(item => item.check.pass);
  return { name: 'CF', config: lexicalConfig, assess, score };
}

module.exports = { createCheckedArm };
