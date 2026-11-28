// Research-only deterministic source anchoring. No network or model calls.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { resolve, parse, relative, sep } from 'node:path';
import { safePath as segmentSafePath, outsideCode } from '../../../ops/design_map_segment.mjs';

export const VERSION = 'heading-lexical/A1';
export const RULE = Object.freeze({ version: VERSION, min_score: 0.35, min_terms: 4,
  conversion: 'structure/A1', heading_detector: 'markdown-only', chapter_scope: 'exact-normalized-subtree',
  ambiguity: 'highest-window-score-or-unresolved-tie', chapter_only: 'whole-chapter-lowest-enclosing-heading',
  max_paragraphs: 3, max_characters: 12000, candidates_per_book: 40,
  stopwords: 'about above after again against also among another before being below between both could does doing down during each either else even every from further have having here into itself just made make many more most much must need only other over same should some such than that their them then there these they this those through under until upon used uses using very want were what when where which while will with within without would your'.split(' ') });
const STOP = new Set(RULE.stopwords);
export const canonical = value => JSON.stringify(sortKeys(value));
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])]));
  return v;
}
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const rank = (seed, purpose, id) => sha256(canonical([seed, 'S1', purpose, id]));
export const seeded = (items, seed, purpose, id = x => x.code) => [...items].sort((a,b) => {
  const x = rank(seed, purpose, id(a)), y = rank(seed, purpose, id(b));
  return x < y ? -1 : x > y ? 1 : id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0;
});
export function safePath(root, path) {
  // Check every ancestor too: the segmenter's check starts at root.
  const base = resolve(root); let cursor = parse(base).root;
  for (const part of relative(cursor, base).split(sep).filter(Boolean)) {
    cursor = resolve(cursor, part);
    if (lstatSync(cursor).isSymbolicLink()) throw new Error('symlink');
  }
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.split(/[\\/]/).includes('..')) throw new Error('path escape');
  return segmentSafePath(base, path);
}
export function readPrivate(root, path) {
  const file = safePath(root, path);
  if (!lstatSync(file).isFile()) throw new Error('regular file required');
  return readFileSync(file);
}
const fold = s => s.normalize('NFKC').toLowerCase().replace(/ß/g, 'ss').replace(/ς/g, 'σ');
export function normalizeHeading(s) {
  return fold(String(s ?? '')).replace(/[#*_`]/g, '').trim()
    .replace(/^(?:chapter|part|section|appendix|topic)\s+(?:\d+[a-z]?|[ivxlcdm]+)\b[\s.:)–—-]*/i, '')
    .replace(/^(?:\d+[a-z]?(?:\.\d+)*\b[\s.:)–—-]*|[ivxlcdm]+[.):]\s+)/i, '')
    .replace(/^[\s.:)–—-]+/, '').replace(/\s+/g, ' ').trim();
}
export function terms(s) {
  return [...new Set((String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(t => t.length >= 4 && !STOP.has(t)).map(t => t.replace(/s$/, '')).filter(t => !STOP.has(t)))].sort();
}
export function headings(text) {
  if (text.includes('\r')) throw new Error('convert to LF before freezing');
  const lines = text.split('\n'), outside = outsideCode(lines), result = [];
  for (let i = 0; i < lines.length; i++) {
    if (!outside[i]) continue;
    const raw = lines[i].trim(), md = raw.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (!md) continue;
    const title = md[2], end = i, level = md[1].length;
    if (!normalizeHeading(title)) continue;
    result.push({ start: i + 1, title_end: end + 1, level, title, normalized: normalizeHeading(title), end: lines.length, path: [] });
    i = end;
  }
  const stack = [];
  for (let i = 0; i < result.length; i++) {
    const h = result[i];
    while (stack.length && stack.at(-1).level >= h.level) stack.pop();
    h.path = [...stack.map(x => x.title), h.title]; stack.push(h);
    h.end = (result.slice(i + 1).find(x => x.level <= h.level)?.start ?? lines.length + 1) - 1;
  }
  return result;
}

// Blocks include blank-line-separated paragraphs, whole lists/tables and whole fences.
export function blocks(text, start = 1, end = text.split('\n').length) {
  const lines = text.split('\n'), result = [];
  const kind = line => /^\s*(`{3,}|~{3,})/.test(line) ? 'fence' :
    /^\s*(?:[-+*]|\d+[.)])\s/.test(line) ? 'list' : /^\s*\|/.test(line) ? 'table' :
      /^\s*#{1,6}\s/.test(line) ? 'heading' : 'paragraph';
  for (let i = start - 1; i < end;) {
    if (!lines[i].trim()) { i++; continue; }
    const a = i, type = kind(lines[i]);
    if (type === 'fence') {
      const marker = lines[i].trim().match(/^(`{3,}|~{3,})/)[1]; i++;
      while (i < end && !new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`).test(lines[i])) i++;
      if (i < end) i++;
    } else if (type === 'heading') i++;
    else {
      i++;
      while (i < end) {
        if (!lines[i].trim()) {
          let next = i + 1; while (next < end && !lines[next].trim()) next++;
          if (['list','table'].includes(type) && next < end && (kind(lines[next]) === type || /^\s{2,}\S/.test(lines[next]))) { i = next + 1; continue; }
          break;
        }
        if (kind(lines[i]) === 'fence' || kind(lines[i]) === 'heading' ||
            (type === 'paragraph' && ['list','table'].includes(kind(lines[i])))) break;
        if (['list','table'].includes(type) && kind(lines[i]) !== type && !/^\s{2,}\S/.test(lines[i])) break;
        i++;
      }
    }
    result.push({ start: a + 1, end: i, type });
  }
  return result;
}
export const spanText = (text, ranges) => ranges.map(([a,b]) => text.split('\n').slice(a - 1,b).join('\n')).join('\n\n');
const chars = s => Array.from(s).length;
export function extractSection(text, heading, window) {
  const lines = text.split('\n');
  const render = ranges => ranges.map(([a,b]) => lines.slice(a - 1,b).join('\n')).join('\n\n');
  const all = blocks(text, heading.start, heading.end);
  const mandatory = all.filter(b => b.start <= window[1] && b.end >= window[0] || b.start <= heading.title_end);
  const selected = new Set(mandatory);
  const ranges = () => {
    const out = [];
    for (const b of [...selected].sort((a,b) => a.start - b.start)) {
      const last = out.at(-1);
      if (last && !lines.slice(last[1], b.start - 1).some(l => l.trim())) last[1] = b.end;
      else out.push([b.start, b.end]);
    }
    return out;
  };
  if (chars(render(ranges())) > RULE.max_characters) return { status: 'oversize', reason: 'oversize', ranges: [], section_sha256: null, text: null };
  const distance = b => b.end < window[0] ? window[0] - b.end : b.start > window[1] ? b.start - window[1] : 0;
  for (const b of all.filter(b => !selected.has(b)).sort((a,b) => distance(a) - distance(b) || a.start - b.start)) {
    selected.add(b); if (chars(render(ranges())) > RULE.max_characters) selected.delete(b);
  }
  const r = ranges(), output = render(r);
  return { status: 'anchored', reason: null, ranges: r, section_sha256: sha256(output), text: output };
}
function bestWindow(text, h, distinctive) {
  const lines = text.split('\n');
  const paragraphs = blocks(text, h.title_end + 1, h.end).filter(b => b.type !== 'heading');
  let best = null;
  for (let a = 0; a < paragraphs.length; a++) for (let n = 1; n <= RULE.max_paragraphs && a + n <= paragraphs.length; n++) {
    const range = [paragraphs[a].start, paragraphs[a + n - 1].end];
    const present = new Set(terms(lines.slice(range[0] - 1, range[1]).join('\n'))), matched = distinctive.filter(t => present.has(t));
    const score = distinctive.length ? matched.length / distinctive.length : 0;
    if (!best || score > best.score) best = { score, matched_terms: matched, window_range: range };
  }
  return best;
}
export function anchor(text, card, citation, inventory = headings(text)) {
  const base = { extractor_version: VERSION, match_method: 'heading-lexical', status: 'unanchored', reason: null,
    heading_path: [], cited_lines: null, score: 0, matched_terms: [], window_range: null, ranges: [], section_sha256: null, text: null };
  const fail = reason => ({ ...base, reason });
  const section = normalizeHeading(card.section || citation.section), chapter = normalizeHeading(citation.chapter);
  const chapters = chapter ? inventory.filter(h => h.normalized === chapter) : [];
  // A supplied but unresolved chapter never licenses a global section match.
  if (chapter && !chapters.length) return fail('missing-heading');
  const scoped = chapter ? inventory.filter(h => chapters.some(c => h.start >= c.start && h.end <= c.end)) : inventory;
  const exact = scoped.filter(h => h.normalized === section);
  const chapterOnly = !!chapter && (!section || section === chapter || !exact.length);
  const matches = chapterOnly ? chapters : exact;
  if (!matches.length) return fail('missing-heading');
  const distinctive = terms(['directive','rationale','check','anti_pattern'].map(k => card[k] ?? '').join(' '));
  const candidates = matches.map(h => ({h, best:bestWindow(text, h, distinctive)}));
  candidates.sort((a,b) => (b.best?.score ?? 0) - (a.best?.score ?? 0));
  if (candidates.length > 1 && (candidates[0].best?.score ?? 0) === (candidates[1].best?.score ?? 0)) return fail('ambiguous-heading');
  let {h, best} = candidates[0];
  if (candidates.length > 1) base.match_method = 'ambiguous-resolved-by-window';
  else if (chapterOnly) base.match_method = 'chapter-window';
  if (chapterOnly && best) {
    // Lowest heading enclosing the entire scored window; never truncate across siblings.
    h = inventory.filter(x => x.start >= h.start && x.end <= h.end && x.start <= best.window_range[0] && x.end >= best.window_range[1])
      .sort((a,b) => b.level - a.level || b.start - a.start)[0] ?? h;
  }
  base.heading_path = h.path;
  if (best) Object.assign(base, best, { cited_lines: best.window_range });
  if (!best || best.score < RULE.min_score || best.matched_terms.length < RULE.min_terms) return { ...base, reason: 'low-overlap' };
  return { ...base, ...extractSection(text, h, best.window_range) };
}
export function probeInventory(text, source_id) {
  return headings(text).map(h => {
    const ranges = [[h.start, h.end]], body = spanText(text, ranges), eligible = chars(body) <= RULE.max_characters;
    return { source_id, section_id: sha256(canonical([source_id,ranges])), heading_path: h.path, ranges,
      section_sha256: sha256(body), eligible, reason: eligible ? null : 'oversize' };
  });
}
