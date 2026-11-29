// Retrieval plan step 2: shared rules for the evaluation-only retrieval arms. Nothing
// here is used by the app. An arm scores every active evidence condition against one
// capture and can only ADD candidates: pairs the current matcher already produced are
// never rescored, removed or changed.
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { activeConditions } = require('../../app/decisions');
const { paragraphs, normalize } = require('../../app/revisit-match');

// The same rule the app's matcher uses (app/revisit.js `match`): only the latest version
// of an active, unblocked decision, and only its active evidence conditions. Superseded
// or withdrawn decision versions and earlier condition versions are never scored.
function activeEvidenceConditions(ledger) {
  return ledger.flatMap(activeConditions).filter(({ condition }) => condition.kind === 'evidence');
}

// Text files are hashed with LF line endings so a Git line-ending conversion does not
// change a pinned hash.
const sha256File = (file, { text = false } = {}) => {
  const bytes = readFileSync(file);
  return createHash('sha256').update(text ? bytes.toString('utf8').replace(/\r\n/g, '\n') : bytes).digest('hex');
};
function verifyPin(file, expected, options) {
  const actual = sha256File(file, options);
  if (actual !== expected) throw Error(`SHA-256 mismatch for ${file}: expected ${expected}, found ${actual}.`);
}

// Evidence units an arm may score: each paragraph (as the app's matcher splits them) and,
// when a paragraph has more than one sentence, each sentence. Offsets are 1-based lines.
function units(text, { sentences = false } = {}) {
  const found = [];
  for (const paragraph of paragraphs(text)) {
    found.push({ start: paragraph.start, end: paragraph.end, text: paragraph.text });
    if (!sentences) continue;
    const parts = paragraph.text.split(/(?<=[.!?])\s+/).map(part => part.trim()).filter(Boolean);
    if (parts.length > 1) for (const part of parts) found.push({ start: paragraph.start, end: paragraph.end, text: part, sentence: true });
  }
  return found;
}

const pairKey = item => `${item.conditionId}@${item.conditionVersion}`;
// Ranks scored conditions for one capture. A condition is eligible when its score is at
// or above the threshold and the current matcher did not already produce it. Order:
// score descending, then condition ID ascending (plan section 5). The first k eligible
// become candidates; the rest are recorded as top-k exclusions, never silently dropped.
function select(scored, { threshold, k }, existing = new Set()) {
  const eligible = scored.filter(item => item.score >= threshold && !existing.has(pairKey(item)))
    .sort((a, b) => b.score - a.score || (a.conditionId < b.conditionId ? -1 : a.conditionId > b.conditionId ? 1 : 0));
  return { added: eligible.slice(0, k), excluded: eligible.slice(k) };
}

// Exact-content identity for arm candidates (plan section 5): the digest of the
// normalised capture text, independent of method and position.
const contentIdentity = text => createHash('sha256').update(normalize(text)).digest('hex');

module.exports = { activeEvidenceConditions, sha256File, verifyPin, units, select, pairKey, contentIdentity };
