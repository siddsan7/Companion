// Retrieval plan section 11: the fact check, evaluation only. A local, rule-based filter
// for the pairs an arm proposes. A condition's `checks` name the facts its trigger needs;
// a note passes when it states every required fact (not negated) and, where the
// condition has a measure, a quantity that meets it. No model and no network. Every
// rejection names the fact that failed.

const tokenize = text => (text.toLowerCase().replace(/['’]/g, '').match(/[a-z0-9]+|%/g) || []);

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100
};
// Each unit word maps to a category and a factor to that category's base
// (seconds, percent, MB, fps, times).
const UNITS = {
  s: ['duration', 1], sec: ['duration', 1], secs: ['duration', 1], second: ['duration', 1], seconds: ['duration', 1],
  min: ['duration', 60], mins: ['duration', 60], minute: ['duration', 60], minutes: ['duration', 60],
  h: ['duration', 3600], hr: ['duration', 3600], hrs: ['duration', 3600], hour: ['duration', 3600], hours: ['duration', 3600],
  day: ['duration', 86400], days: ['duration', 86400], week: ['duration', 604800], weeks: ['duration', 604800],
  '%': ['percent', 1], percent: ['percent', 1],
  kb: ['size', 1 / 1024], mb: ['size', 1], gb: ['size', 1024], tb: ['size', 1024 * 1024],
  fps: ['fps', 1],
  time: ['times', 1], times: ['times', 1]
};
const MEASURE_UNITS = {
  seconds: ['duration', 1], minutes: ['duration', 60], hours: ['duration', 3600], days: ['duration', 86400],
  percent: ['percent', 1], MB: ['size', 1], GB: ['size', 1024], fps: ['fps', 1], times: ['times', 1]
};
const MONTHS = new Set(['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec']);
const COMPARE = { atLeast: (a, b) => a >= b, moreThan: (a, b) => a > b, atMost: (a, b) => a <= b, lessThan: (a, b) => a < b };
// Apostrophes are dropped before tokenizing, so "wasn't" arrives as "wasnt".
const NEGATIONS = new Set(['not', 'no', 'never', 'without', 'cannot', 'isnt', 'wasnt', 'werent', 'arent', 'doesnt', 'dont', 'didnt', 'hasnt', 'havent', 'hadnt', 'couldnt', 'wouldnt', 'shouldnt', 'cant', 'wont']);

const numberAt = (tokens, i) => {
  const word = tokens[i];
  if (word === undefined) return null;
  if (/^\d+$/.test(word)) {
    // "1.5" tokenizes as "1", "5"; rejoin a decimal written with a point.
    return { value: Number(word), length: 1 };
  }
  if (word in NUMBER_WORDS) {
    // "twenty five" -> 25
    const next = tokens[i + 1];
    if (NUMBER_WORDS[word] >= 20 && NUMBER_WORDS[word] < 100 && next in NUMBER_WORDS && NUMBER_WORDS[next] < 10) return { value: NUMBER_WORDS[word] + NUMBER_WORDS[next], length: 2 };
    return { value: NUMBER_WORDS[word], length: 1 };
  }
  if (word === 'a' || word === 'an') return { value: 1, length: 1, article: true };
  return null;
};

// Quantities in one sentence's tokens, each with its token position. `raw` is the
// sentence text, used to rejoin decimals ("1.5 seconds").
function sentenceQuantities(tokens, raw) {
  const found = [];
  const decimals = [...raw.matchAll(/(\d+)\.(\d+)/g)].map(m => m[0]);
  for (let i = 0; i < tokens.length; i++) {
    const word = tokens[i];
    if (word === 'twice' || word === 'once' || word === 'thrice') { found.push({ category: 'times', value: { once: 1, twice: 2, thrice: 3 }[word], at: i }); continue; }
    // "half an hour", "a half hour", "half hour"
    if (word === 'half') {
      const j = tokens[i + 1] === 'an' || tokens[i + 1] === 'a' ? i + 2 : i + 1;
      if (tokens[j] === 'hour') { found.push({ category: 'duration', value: 1800, at: i }); continue; }
    }
    // "minute 17", "at minute seventeen"
    if ((word === 'minute' || word === 'hour' || word === 'day') && !numberAt(tokens, i - 1)) {
      const n = numberAt(tokens, i + 1);
      if (n && !n.article) { found.push({ category: 'duration', value: n.value * UNITS[word][1], at: i + 1 }); continue; }
    }
    // A whole day: "all of 11 November", "all day", "the whole day", "the entire day".
    if ((word === 'all' && tokens[i + 1] === 'of' && /^\d+$/.test(tokens[i + 2] || '') && MONTHS.has(tokens[i + 3])) ||
        ((word === 'all' || word === 'whole' || word === 'entire') && tokens[i + 1] === 'day')) { found.push({ category: 'duration', value: 86400, at: i }); continue; }
    // A day range: "from 8 to 14 November", "between 8 and 14 November", "8 to 14 November".
    const range = (/^\d+$/.test(word) && (tokens[i + 1] === 'to' || tokens[i + 1] === 'and' || tokens[i + 1] === 'through') && /^\d+$/.test(tokens[i + 2] || '') && MONTHS.has(tokens[i + 3]));
    if (range) { const days = Number(tokens[i + 2]) - Number(word) + 1; if (days > 0) found.push({ category: 'duration', value: days * 86400, at: i }); i += 3; continue; }
    const n = numberAt(tokens, i);
    if (!n) continue;
    if (!n.article) {
      const after = tokens[i + n.length], denominator = numberAt(tokens, i + n.length + 1);
      // A ratio: "140 of 1900", "four in ten", "3 out of 20" -> percent.
      if ((after === 'of' || after === 'in') && denominator && !denominator.article && denominator.value > 0) { found.push({ category: 'percent', value: 100 * n.value / denominator.value, at: i }); continue; }
      if (after === 'out' && tokens[i + n.length + 1] === 'of') { const d = numberAt(tokens, i + n.length + 2); if (d && !d.article && d.value > 0) { found.push({ category: 'percent', value: 100 * n.value / d.value, at: i }); continue; } }
      // "690 of them": the denominator is the closest earlier number in the sentence.
      if (after === 'of' && ['them', 'those', 'these'].includes(tokens[i + n.length + 1])) {
        for (let j = i - 1; j >= 0; j--) { const d = numberAt(tokens, j); if (d && !d.article && d.value > 0) { found.push({ category: 'percent', value: 100 * n.value / d.value, at: i }); break; } }
        continue;
      }
      // A rate per second: "14 times a second", "20 times per second" -> fps.
      if ((after === 'times' || after === 'frames') && (tokens[i + n.length + 1] === 'a' || tokens[i + n.length + 1] === 'per') && tokens[i + n.length + 2] === 'second') { found.push({ category: 'fps', value: n.value, at: i }); i += n.length + 2; continue; }
    }
    let value = n.value, next = i + n.length;
    if (/^\d+$/.test(word) && /^\d+$/.test(tokens[next] || '') && decimals.includes(`${word}.${tokens[next]}`)) { value = Number(`${word}.${tokens[next]}`); next += 1; }
    if (tokens[next] === 'full') next += 1;
    if (tokens[next] === 'per' && tokens[next + 1] === 'cent') { found.push({ category: 'percent', value, at: i }); i = next + 1; continue; }
    const unit = UNITS[tokens[next]];
    // An article counts as 1 only before a duration word ("a day", "an hour").
    if (!unit || (n.article && unit[0] !== 'duration')) continue;
    if (n.article && !['second', 'minute', 'hour', 'day', 'week'].includes(tokens[next])) continue;
    found.push({ category: unit[0], value: value * unit[1], at: i });
    i = next;
  }
  return found;
}

// Splits a note into sentences, each with its tokens and quantities. The difference
// between consecutive clock times (HH:MM) in the note is added as a duration placed at
// the later time.
function analyse(text) {
  const sentences = String(text).replace(/(\d),(?=\d{3}\b)/g, '$1').split(/\n\s*\n|(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean)
    .map(raw => ({ raw, tokens: tokenize(raw.replace(/\b(\d{1,2}):(\d{2})\b/g, ' clocktime ')) }));
  for (const sentence of sentences) sentence.quantities = sentenceQuantities(sentence.tokens, sentence.raw);
  let previous = null;
  for (const sentence of sentences) {
    const times = [...sentence.raw.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)].map(m => Number(m[1]) * 60 + Number(m[2]));
    const positions = sentence.tokens.flatMap((token, i) => token === 'clocktime' ? [i] : []);
    times.forEach((minutes, index) => {
      if (previous !== null) {
        const diff = minutes >= previous ? minutes - previous : minutes + 1440 - previous;
        sentence.quantities.push({ category: 'duration', value: diff * 60, at: positions[index] ?? 0, clock: true });
      }
      previous = minutes;
    });
  }
  return sentences;
}

const findPhrase = (tokens, phrase) => {
  const words = tokenize(phrase), hits = [];
  if (!words.length) return hits;
  for (let i = 0; i + words.length <= tokens.length; i++) if (words.every((w, j) => tokens[i + j] === w)) hits.push(i);
  return hits;
};
// Negated: "not", "no", "never", "without", "yet to" or a "-n't" contraction within the
// three words before the phrase.
const negated = (tokens, at) => {
  for (let j = Math.max(0, at - 3); j < at; j++) {
    if (NEGATIONS.has(tokens[j])) return true;
    if (tokens[j] === 'yet' && tokens[j + 1] === 'to') return true;
  }
  return false;
};

function checkRequire(sentences, group) {
  for (const sentence of sentences) for (const phrase of group) for (const at of findPhrase(sentence.tokens, phrase)) if (!negated(sentence.tokens, at)) return true;
  return false;
}

function checkMeasure(sentences, measure) {
  const [category, factor] = MEASURE_UNITS[measure.unit] || [];
  if (!category || !COMPARE[measure.compare]) throw Error(`Unknown measure ${measure.compare} ${measure.unit}.`);
  const threshold = measure.value * factor;
  let sawQuantity = false;
  // A measure without `near` is an observation window: any quantity in the note counts.
  if (!measure.near) {
    const all = sentences.flatMap(sentence => sentence.quantities.filter(q => q.category === category));
    if (all.some(q => COMPARE[measure.compare](q.value, threshold))) return { pass: true };
    return { pass: false, reason: all.length ? `measure: no ${measure.unit} quantity ${measure.compare} ${measure.value}` : `measure: no ${measure.unit} quantity` };
  }
  for (const sentence of sentences) {
    const quantities = sentence.quantities.filter(q => q.category === category);
    if (!quantities.length) continue;
    for (const phrase of measure.near) for (const at of findPhrase(sentence.tokens, phrase)) {
      const distance = q => Math.abs(q.at - at);
      const best = Math.min(...quantities.map(distance));
      const closest = quantities.filter(q => distance(q) === best);
      sawQuantity = true;
      if (closest.some(q => COMPARE[measure.compare](q.value, threshold))) return { pass: true };
    }
  }
  return { pass: false, reason: sawQuantity ? `measure: no ${measure.unit} quantity ${measure.compare} ${measure.value}` : `measure: no ${measure.unit} quantity next to a measure word` };
}

// Returns { pass: true } or { pass: false, failed: [reasons] }. A condition without
// checks passes: the fact check can only remove pairs it has a rule for.
function checkFacts(checks, text) {
  if (!checks) return { pass: true, unchecked: true };
  const sentences = analyse(text), failed = [];
  for (const group of checks.require || []) if (!checkRequire(sentences, group)) failed.push(`require: ${group[0]}`);
  for (const measure of [].concat(checks.measure || [])) { const result = checkMeasure(sentences, measure); if (!result.pass) failed.push(result.reason); }
  return failed.length ? { pass: false, failed } : { pass: true };
}

// Shape check for a checks object; returns a list of problems.
function validateChecks(checks) {
  const problems = [];
  if (!checks || typeof checks !== 'object') return ['checks must be an object'];
  for (const group of checks.require || []) if (!Array.isArray(group) || !group.length || group.some(p => typeof p !== 'string' || !tokenize(p).length)) problems.push('each require group is a nonempty list of words or phrases');
  for (const m of [].concat(checks.measure || [])) {
    if (!COMPARE[m.compare]) problems.push(`unknown comparison ${m.compare}`);
    if (!MEASURE_UNITS[m.unit]) problems.push(`unknown unit ${m.unit}`);
    if (typeof m.value !== 'number' || !Number.isFinite(m.value)) problems.push('measure value must be a number');
    if (m.near !== undefined && (!Array.isArray(m.near) || !m.near.length)) problems.push('measure near, when given, must be a nonempty list');
  }
  return problems;
}

module.exports = { checkFacts, validateChecks, analyse, tokenize };
