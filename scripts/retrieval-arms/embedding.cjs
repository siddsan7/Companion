// Arm E (retrieval plan section 2): local embedding similarity, evaluation only.
// A small sentence-embedding model runs locally through the WebAssembly build of ONNX
// Runtime; no network is used at match time (the model files are read from disk and
// their hashes checked). Each evidence unit (paragraph, and each sentence of a longer
// paragraph) is embedded and compared with the condition's trigger by cosine similarity.
// A condition whose best unit scores at or above tau becomes a candidate, top k per capture.
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { activeEvidenceConditions, verifyPin, units, select } = require('./common.cjs');

// BERT "uncased" tokenisation, written from the published algorithm (BasicTokenizer then
// WordPiece, as in the model's tokenizer_config.json: lower case, strip accents, split
// punctuation and CJK characters).
const isControl = ch => ch !== '\t' && ch !== '\n' && ch !== '\r' && /[\p{Cc}\p{Cf}]/u.test(ch);
const isWhitespace = ch => /^[ \t\n\r]$/.test(ch) || /\p{Zs}/u.test(ch);
function isPunctuation(ch) {
  const cp = ch.codePointAt(0);
  if ((cp >= 33 && cp <= 47) || (cp >= 58 && cp <= 64) || (cp >= 91 && cp <= 96) || (cp >= 123 && cp <= 126)) return true;
  return /\p{P}/u.test(ch);
}
const isCjk = cp => (cp >= 0x4E00 && cp <= 0x9FFF) || (cp >= 0x3400 && cp <= 0x4DBF) || (cp >= 0x20000 && cp <= 0x2A6DF) || (cp >= 0x2A700 && cp <= 0x2B73F) ||
  (cp >= 0x2B740 && cp <= 0x2B81F) || (cp >= 0x2B820 && cp <= 0x2CEAF) || (cp >= 0xF900 && cp <= 0xFAFF) || (cp >= 0x2F800 && cp <= 0x2FA1F);
function basicTokens(text) {
  let clean = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === 0 || cp === 0xFFFD || isControl(ch)) continue;
    clean += isWhitespace(ch) ? ' ' : isCjk(cp) ? ` ${ch} ` : ch;
  }
  const out = [];
  for (const word of clean.split(' ').filter(Boolean)) {
    const folded = word.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
    let current = '';
    for (const ch of folded) {
      if (isPunctuation(ch)) { if (current) out.push(current); out.push(ch); current = ''; } else current += ch;
    }
    if (current) out.push(current);
  }
  return out;
}
function wordPiece(token, vocab) {
  const chars = [...token];
  if (chars.length > 100) return ['[UNK]'];
  const pieces = [];
  let start = 0;
  while (start < chars.length) {
    let end = chars.length, found = null;
    while (start < end) {
      const piece = (start > 0 ? '##' : '') + chars.slice(start, end).join('');
      if (vocab.has(piece)) { found = piece; break; }
      end--;
    }
    if (found === null) return ['[UNK]'];
    pieces.push(found); start = end;
  }
  return pieces;
}
function createTokenizer(vocabText) {
  const vocab = new Map(vocabText.replace(/\r\n/g, '\n').split('\n').map((token, index) => [token, index]).filter(([token]) => token !== ''));
  const id = token => vocab.get(token) ?? vocab.get('[UNK]');
  return {
    tokens: text => basicTokens(text).flatMap(token => wordPiece(token, vocab)),
    // [CLS] tokens [SEP], cut to maxTokens. Returns ids and whether text was cut.
    encode(text, maxTokens) {
      const pieces = basicTokens(text).flatMap(token => wordPiece(token, vocab));
      const kept = pieces.slice(0, maxTokens - 2);
      return { ids: [id('[CLS]'), ...kept.map(id), id('[SEP]')], truncated: kept.length < pieces.length };
    }
  };
}

const cosine = (a, b) => { let dot = 0; for (let i = 0; i < a.length; i++) dot += a[i] * b[i]; return dot; };

async function createEmbedder(config, { baseDir = path.join(__dirname, '../..') } = {}) {
  const dir = path.resolve(baseDir, config.model.dir), file = name => path.join(dir, name);
  for (const [name, sha256] of Object.entries(config.model.files)) verifyPin(file(name), sha256, { text: name.endsWith('.txt') });
  const ort = require('onnxruntime-web');
  // One thread: the result must not depend on how work is split across threads.
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(readFileSync(file('model.onnx')), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const tokenizer = createTokenizer(readFileSync(file('vocab.txt'), 'utf8'));
  const cache = new Map();
  let truncated = 0;
  // Mean pooling over the tokens, then L2 normalisation (the model's 1_Pooling and
  // 2_Normalize modules). One text per run, so there is no padding.
  async function embed(text) {
    if (cache.has(text)) return cache.get(text);
    const encoded = tokenizer.encode(text, config.maxTokens);
    if (encoded.truncated) truncated++;
    const n = encoded.ids.length, tensor = values => new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, n]);
    const output = await session.run({ input_ids: tensor(encoded.ids), attention_mask: tensor(encoded.ids.map(() => 1)), token_type_ids: tensor(encoded.ids.map(() => 0)) });
    const hidden = output.last_hidden_state, width = hidden.dims[2], data = hidden.data, vector = new Float32Array(width);
    for (let t = 0; t < n; t++) for (let d = 0; d < width; d++) vector[d] += data[t * width + d];
    let norm = 0;
    for (let d = 0; d < width; d++) { vector[d] /= n; norm += vector[d] * vector[d]; }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < width; d++) vector[d] /= norm;
    cache.set(text, vector);
    return vector;
  }
  return { embed, tokenizer, cosine, truncatedCount: () => truncated, release: () => session.release() };
}

async function createEmbeddingArm(config, options = {}) {
  const embedder = options.embedder || await createEmbedder(config, options);
  async function score(ledger, evidenceText) {
    const evidenceUnits = units(evidenceText, { sentences: config.sentences });
    const vectors = [];
    for (const unit of evidenceUnits) vectors.push(await embedder.embed(unit.text));
    const scored = [];
    for (const { decision, condition } of activeEvidenceConditions(ledger)) {
      const trigger = await embedder.embed(condition.trigger);
      let best = { score: -1, unit: null };
      evidenceUnits.forEach((unit, index) => { const value = cosine(trigger, vectors[index]); if (value > best.score) best = { score: value, unit }; });
      scored.push({
        decision: decision.ref ?? decision.decision_id, decisionVersion: decision.version,
        condition: condition.ref ?? condition.id, conditionId: condition.id, conditionVersion: condition.version,
        score: best.score, passage: best.unit, reasons: [`Meaning similarity to the trigger: ${best.score.toFixed(3)}`]
      });
    }
    return scored;
  }
  async function candidates(ledger, evidenceText, existing, overrides = {}) {
    const { tau, k } = { ...config, ...overrides };
    return select(await score(ledger, evidenceText), { threshold: tau, k }, existing);
  }
  return { name: 'E', config, score, candidates, embedder };
}

module.exports = { createEmbedder, createEmbeddingArm, createTokenizer, basicTokens };
