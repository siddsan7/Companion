// Arm C (retrieval plan section 2): state-aware lexical ranking, evaluation only.
// A BM25-style score of each active evidence condition against one capture. The
// condition's "document" is its trigger and label plus the decision's choice and reasons.
// Statistics are fixed: word rarity comes from a frozen word-frequency list shipped with
// the configuration, never from the live ledger, and the length normalisation uses a fixed
// average length. A score therefore depends only on the condition version, the decision
// version and the capture text.
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { activeEvidenceConditions, verifyPin, units, select } = require('./common.cjs');

const tokens = value => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
// Optional plural folding: "tracks" -> "track", "libraries" -> "library". Nothing else.
const foldPlural = word => word.length > 4 && word.endsWith('ies') ? `${word.slice(0, -3)}y`
  : word.length > 3 && word.endsWith('s') && !/(?:ss|us|is)$/.test(word) ? word.slice(0, -1) : word;

// Loads the frozen word list ("word count" per line) once per configuration.
function loadRarity(config, baseDir = __dirname) {
  const file = path.resolve(baseDir, config.wordList.file);
  verifyPin(file, config.wordList.sha256, { text: true });
  const counts = new Map();
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const [word, count] = line.trim().split(/\s+/);
    if (!word || !/^\d+$/.test(count || '')) continue;
    for (const token of tokens(word)) {
      const key = config.fold === 'plural' ? foldPlural(token) : token;
      counts.set(key, (counts.get(key) || 0) + Number(count));
    }
  }
  const top = Math.max(...counts.values());
  // Rarity weight: ln((top + 1) / (count + 1)). The most frequent word scores about 0; a
  // word missing from the list gets the maximum, ln(top + 1).
  const idf = word => Math.max(0, Math.log((top + 1) / ((counts.get(word) || 0) + 1)));
  return { idf, size: counts.size, top };
}

function createLexicalArm(config, { baseDir } = {}) {
  const rarity = loadRarity(config, baseDir);
  const terms = text => tokens(text).filter(word => !(config.ignoreNumbers && /^\p{N}+$/u.test(word)))
    .map(word => config.fold === 'plural' ? foldPlural(word) : word);
  const documentOf = (decision, condition) => [condition.trigger, condition.label, decision.choice, ...(decision.reasons || [])].join('\n');

  // Scores one condition document against one evidence unit.
  function scoreUnit(docTerms, unitText) {
    const tf = new Map();
    for (const word of docTerms) tf.set(word, (tf.get(word) || 0) + 1);
    const norm = config.k1 * (1 - config.b + config.b * docTerms.length / config.averageLength);
    const shared = [...new Set(terms(unitText))].filter(word => tf.has(word))
      .map(word => ({ word, weight: rarity.idf(word) * tf.get(word) * (config.k1 + 1) / (tf.get(word) + norm) }))
      .sort((a, b) => b.weight - a.weight || (a.word < b.word ? -1 : 1));
    return { score: shared.reduce((sum, item) => sum + item.weight, 0), shared };
  }

  // Every active evidence condition, scored against the best evidence unit.
  function score(ledger, evidenceText) {
    const evidenceUnits = units(evidenceText, { sentences: false });
    return activeEvidenceConditions(ledger).map(({ decision, condition }) => {
      const docTerms = terms(documentOf(decision, condition));
      let best = { score: 0, shared: [], unit: evidenceUnits[0] || null };
      for (const unit of evidenceUnits) { const found = scoreUnit(docTerms, unit.text); if (found.score > best.score) best = { ...found, unit }; }
      return {
        decision: decision.ref ?? decision.decision_id, decisionVersion: decision.version,
        condition: condition.ref ?? condition.id, conditionId: condition.id, conditionVersion: condition.version,
        score: best.score, passage: best.unit,
        reasons: best.shared.length ? [`Shared words (rarity-weighted): ${best.shared.map(item => `${item.word} ${item.weight.toFixed(2)}`).join(', ')}`] : []
      };
    });
  }
  // Candidates this arm adds for one capture, given the pairs the current matcher made.
  function candidates(ledger, evidenceText, existing, overrides = {}) {
    const { floor, k } = { ...config, ...overrides };
    return select(score(ledger, evidenceText), { threshold: floor, k }, existing);
  }
  return { name: 'C', config, score, candidates, rarity };
}

module.exports = { createLexicalArm, tokens, foldPlural };
