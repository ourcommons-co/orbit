// G1 applies to located headings, never arbitrary body-text substring hits.
// Keep outline-preflight/1 unchanged for immutable attempt-1 replay.
import { canonical, sha256 } from './extract.mjs';

export const HEADING_RULE = Object.freeze({
  version: 'canonical-heading-coverage/G1', minimum: 0.95,
  normalization: 'html-numeric-entities-NFKC-casefold-punctuation-whitespace',
  numbering: 'leading-chapter-section-part-arabic-or-roman',
  exclusions: Object.freeze(['cover', 'title page', 'copyright', 'dedication', 'contents',
    'table of contents', 'foreword', 'preface', 'acknowledgments', 'acknowledgements',
    'about the author(s)', 'about the authors', 'about this book', 'index', 'colophon',
    'other books by', 'notes', 'bibliography', 'references', 'glossary']),
  optional_plural: 'about the author(s) also accepts about the author and about the authors',
  part_dividers: 'Part N or roman; independently evidenced zero own body characters',
  aliases: Object.freeze(['equal', 'contains', 'token-jaccard']), jaccard_minimum: 0.80,
  scope: 'same independently located chapter subtree',
  assignment: 'maximum one-to-one; exact then containment then Jaccard; source-order ties',
  fallback: 'printed-contents-first; otherwise independent chapter inventory and monotonic headings',
  unchanged: Object.freeze({ character_minimum: 0.98, blocks: 'zero truncation or unresolved ambiguity',
    sizes: '300-3000 or validated typed exception', repairs: 'v5', packet: 'v5-ten-seeded-sections' }),
});

export function normalizedTitle(value, stripNumber = false) {
  let s = String(value).replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, n) => {
    const cp = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '\ufffd';
  }).replace(/&(?:nbsp|amp|quot|apos|lt|gt);/g, x => ({
    '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>',
  })[x]).normalize('NFKC').toLowerCase().replaceAll('ß', 'ss').replaceAll('ς', 'σ').trim();
  if (stripNumber) {
    const stripped = s.replace(/^(?:(?:chapter|section|part)\s+(?:\d+[a-z]?(?:\.\d+)*|[ivxlcdm]+)\b|\d+[a-z]?(?:\.\d+)*\b)[\s.:–—-]*/u, '');
    if (stripped) s = stripped; // A number-only label must not match everything.
  }
  return s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/gu, ' ');
}

export function aliasMethod(a, b) {
  if (normalizedTitle(a) === normalizedTitle(b) && normalizedTitle(a)) return { method: 'equal', score: 1 };
  const x = normalizedTitle(a, true), y = normalizedTitle(b, true);
  if (!x || !y) return null;
  if (x === y) return { method: 'equal', score: 1 };
  // Containment is title containment, with token boundaries, not a match inside a word.
  if ((' ' + x + ' ').includes(' ' + y + ' ') || (' ' + y + ' ').includes(' ' + x + ' ')) return { method: 'contains', score: 1 };
  const left = new Set(x.split(' ')), right = new Set(y.split(' '));
  const score = [...left].filter(t => right.has(t)).length / new Set([...left, ...right]).size;
  return score >= HEADING_RULE.jaccard_minimum ? { method: 'token-jaccard', score } : null;
}

const excluded = new Set(HEADING_RULE.exclusions.map(x => normalizedTitle(x, true)));
excluded.add('about the author');
function exclusion(ref) {
  if (excluded.has(normalizedTitle(ref.title, true))) return 'frozen-non-content-title';
  if (/^part\s+(?:\d+|[ivxlcdm]+)(?:\b|[.:])/i.test(ref.title.trim()) &&
      ref.own_body_characters === 0 && ref.body_evidence_sha256?.match(/^[a-f0-9]{64}$/)) return 'part-divider-without-own-body';
  return null;
}

function validateHeadings(input) {
  if (input.complete_extraction !== true || !Array.isArray(input.headings)) throw new Error('incomplete heading inventory');
  const ids = new Set(), locators = new Set();
  for (const h of input.headings) {
    if (!h.id || ids.has(h.id) || !h.chapter_id || typeof h.title !== 'string' || !normalizedTitle(h.title) ||
        !Number.isSafeInteger(h.position) || h.position < 0 || !h.locator || !h.evidence_sha256?.match(/^[a-f0-9]{64}$/)) throw new Error('invalid located heading');
    const locator = canonical(h.locator);
    if (locators.has(locator)) throw new Error('duplicate heading location');
    ids.add(h.id); locators.add(locator);
  }
}

export function headingCoverage(input) {
  validateHeadings(input);
  if (!['epub-navigation', 'pdf-outline', 'markdown-toc', 'none'].includes(input.reference_method)) throw new Error('unknown heading reference method');
  let refs = input.references, method = input.reference_method;
  if (!Array.isArray(refs)) throw new Error('missing reference inventory');
  if (method === 'none') {
    if (refs.length) throw new Error('unexpected native references');
    if (input.printed_contents_present === true) {
      if (!Array.isArray(input.printed_references) || !input.printed_references.length) throw new Error('printed contents require an inventory');
      refs = input.printed_references; method = 'printed-contents';
    } else if (input.printed_contents_present === false) return chapterFallback(input);
    else throw new Error('printed contents presence not audited');
  }
  const exclusions = [], active = [];
  refs.forEach((ref, ordinal) => {
    if (typeof ref.title !== 'string' || !normalizedTitle(ref.title)) throw new Error('empty reference');
    const reason = exclusion(ref);
    if (reason) exclusions.push({ ordinal, title: ref.title, reason, reference_sha256: sha256(canonical(ref)) });
    else active.push({ ...ref, ordinal });
  });
  const candidates = active.map(ref => input.headings.flatMap((h, index) => {
    if (!ref.chapter_id || h.chapter_id !== ref.chapter_id) return [];
    const alias = aliasMethod(ref.title, h.title);
    return alias ? [{ index, ...alias }] : [];
  }).sort((a, b) => HEADING_RULE.aliases.indexOf(a.method) - HEADING_RULE.aliases.indexOf(b.method) || b.score - a.score ||
    input.headings[a.index].position - input.headings[b.index].position || a.index - b.index));
  // Augmenting paths avoid a broad alias stealing the only heading another entry can use.
  const owners = new Map();
  function assign(i, visited) {
    for (const candidate of candidates[i]) {
      if (visited.has(candidate.index)) continue;
      visited.add(candidate.index);
      if (!owners.has(candidate.index) || assign(owners.get(candidate.index), visited)) {
        owners.set(candidate.index, i); return true;
      }
    }
    return false;
  }
  const order = active.map((_, i) => i).sort((a, b) => candidates[a].length - candidates[b].length || a - b);
  for (const i of order) assign(i, new Set());
  const mappings = [], unmatched = [];
  for (let i = 0; i < active.length; i++) {
    const ref = active[i], chosen = [...owners].find(([, owner]) => owner === i);
    if (!chosen) { unmatched.push({ ordinal: ref.ordinal, title: ref.title, chapter_id: ref.chapter_id ?? null, reason: 'no-unique-heading-in-chapter' }); continue; }
    const h = input.headings[chosen[0]], alias = candidates[i].find(c => c.index === chosen[0]);
    mappings.push({ ordinal: ref.ordinal, title: ref.title, heading_id: h.id, heading_title: h.title,
      chapter_id: h.chapter_id, locator: h.locator, evidence_sha256: h.evidence_sha256, method: alias.method, score: alias.score });
  }
  return report(input, method, active.length, mappings.length, { exclusions, mappings, unmatched });
}

function report(input, method, denominator, matched, details) {
  return { version: HEADING_RULE.version, rule_sha256: sha256(canonical(HEADING_RULE)), inventory_sha256: sha256(canonical(input)),
    assessed: true, method, denominator, matched, coverage: denominator ? matched / denominator : null,
    passed: denominator > 0 && matched / denominator >= HEADING_RULE.minimum, ...details };
}

function chapterFallback(input) {
  if (!Array.isArray(input.chapters) || !input.chapters.length) throw new Error('independent chapter structure required');
  const ids = new Set();
  for (const c of input.chapters) {
    if (!c.id || ids.has(c.id) || !Number.isSafeInteger(c.start) || !Number.isSafeInteger(c.end) || c.start > c.end ||
        !c.evidence_sha256?.match(/^[a-f0-9]{64}$/)) throw new Error('invalid chapter structure');
    ids.add(c.id);
  }
  const monotonic = input.headings.every((h, i, hs) => i === 0 || h.position > hs[i - 1].position);
  const chaptersMonotonic = input.chapters.every((c, i, cs) => i === 0 || c.start > cs[i - 1].end);
  const locatedInChapters = input.headings.every(h => input.chapters.some(c => h.chapter_id === c.id && h.position >= c.start && h.position <= c.end));
  const rows = input.chapters.map(c => ({ chapter_id: c.id, matched: input.headings.some(h => h.chapter_id === c.id && h.position >= c.start && h.position <= c.end) }));
  const result = report(input, 'chapter-structure', rows.length, rows.filter(c => c.matched).length,
    { exclusions: [], mappings: [], unmatched: [], chapters: rows, monotonic, chapters_monotonic: chaptersMonotonic, located_in_chapters: locatedInChapters });
  result.passed = rows.every(c => c.matched) && monotonic && chaptersMonotonic && locatedInChapters;
  return result;
}

// Positions are Unicode code points. Metadata is outside the span map and earns no credit.
export function characterCoverage(extracted, projections, completeExtraction = true) {
  const chars = [...extracted], covered = new Set(); let mutated = false, previous = -1;
  for (const p of projections) {
    if (!Number.isSafeInteger(p.start) || !Number.isSafeInteger(p.end) || p.start < 0 || p.end > chars.length || p.end < p.start || p.start < previous) throw new Error('invalid or reordered source span');
    previous = p.start;
    const original = chars.slice(p.start, p.end).join('');
    if (original !== p.text) mutated = true;
    else for (let i = p.start; i < p.end; i++) if (/\S/u.test(chars[i])) covered.add(i);
  }
  const denominator = chars.filter(c => /\S/u.test(c)).length, represented = covered.size;
  return { denominator, represented, coverage: denominator ? represented / denominator : null,
    mutated, complete_extraction: completeExtraction,
    passed: completeExtraction && !mutated && denominator > 0 && represented / denominator >= 0.98 };
}

export function blockIntegrity(blocks, output) {
  const ids = new Set(), failures = [];
  for (const b of blocks) {
    if (!b.id || ids.has(b.id) || !['code', 'table'].includes(b.type)) throw new Error('invalid block inventory');
    ids.add(b.id);
    const actual = output.filter(o => o.id === b.id);
    if (b.ambiguity || b.complete !== true) failures.push({ id: b.id, reason: b.ambiguity || 'incomplete-input-boundary' });
    else if (actual.length !== 1 || actual[0].payload !== b.payload || canonical(actual[0].cells ?? null) !== canonical(b.cells ?? null)) failures.push({ id: b.id, reason: 'changed-or-truncated-block' });
  }
  if (output.some(b => !ids.has(b.id))) throw new Error('unexpected output block');
  return { assessed: blocks.length, failures, passed: failures.length === 0 };
}
