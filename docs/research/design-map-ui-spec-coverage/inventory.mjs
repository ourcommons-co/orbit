// Read-only census. Explicit lexical coverage, not a claim of exhaustive semantic recall.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMap, mapHash, DOMAINS } from '../../../ops/design_map.mjs';
import { sha } from '../design-map-rfc-value/evaluate.mjs';

export const rules = {
  ui: '\\b(user[- ]interfaces?|user experience|interaction design|usability|accessibility|wcag|screen readers?|keyboard navigation|ui|ux)\\b',
  'spec-driven': '\\b(spec[- ]driven|specification[- ]by[- ]example|behavio[u]?r[- ]driven|bdd|gherkin|executable specifications?|acceptance[- ]criteria|acceptance[- ]tests?|spec[- ]first|living documentation|given[- ]when[- ]then)\\b',
};
export function topics(entry) {
  if (entry.status === 'deprecated') return [];
  const text = [entry.title, entry.directive, entry.applies_when, ...(entry.tags ?? [])].join(' ');
  return Object.entries(rules).filter(([, rule]) => new RegExp(rule, 'i').test(text)).map(([topic]) => topic);
}
const tally = values => Object.fromEntries([...new Set(values)].sort().map(v => [v, values.filter(x => x === v).length]));
export function summarize(rows) {
  return Object.fromEntries(Object.keys(rules).map(topic => {
    const selected = rows.filter(row => row.topics.includes(topic));
    return [topic, { total: selected.length, domains: tally(selected.map(r => r.domain)),
      tags: tally(selected.flatMap(r => [...new Set(r.tags)])),
      sources: tally(selected.flatMap(r => [...new Set(r.sources)])) }];
  }));
}
export function assets(dir) {
  return Object.fromEntries(['map.json', 'index.json', 'index-terms.json', 'index-embeddings.json', 'index-vectors.f32']
    .filter(file => existsSync(join(dir, file))).map(file => [file, sha(readFileSync(join(dir, file)))]));
}
export function inventory(dir) {
  const map = readMap(dir), before = assets(dir), hash = mapHash(map.files);
  const files = new Map(map.files.map(f => [f.path, sha(f.bytes)]));
  const rows = map.entries.filter(e => topics(e).length).map(e => ({ code: e.code, path: e.path,
    sha256: files.get(e.path), title: e.title, directive: e.directive, applies_when: e.applies_when,
    domain: e.domain, tags: e.tags, topics: topics(e), sources: [...new Set(e.citations.map(c => c.book))].sort() }));
  const special = Object.fromEntries(['ui', 'spec-driven', 'accessibility', 'bdd', 'spec-first'].map(tag =>
    [tag, map.entries.filter(e => e.status !== 'deprecated' && e.tags?.includes(tag)).length]));
  const uxai = map.entries.filter(e => e.citations?.some(c => c.book === 'ux-for-ai'));
  assert.deepEqual(assets(dir), before, 'assets changed during inventory');
  assert.equal(mapHash(readMap(dir).files), hash, 'entries changed during inventory');
  return { captured_at: new Date().toISOString(), corpus_count: map.entries.length, map_hash: hash,
    asset_hashes: before, map_faults: map.faults, domains: DOMAINS, rules,
    exact_tags: special, source_totals: tally(map.entries.flatMap(e => [...new Set(e.citations.map(c => c.book))])),
    uxai: { total: uxai.length, code_prefix_total: map.entries.filter(e => e.code.startsWith('UXAI-')).length,
      domains: tally(uxai.map(e => e.domain)) },
    overlap: rows.filter(r => r.topics.length > 1).length, summary: summarize(rows), rows };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, output] = process.argv.slice(2);
  assert.ok(dir && output, 'usage: inventory.mjs LIVE_MAP NEW_OUTPUT');
  assert.ok(!existsSync(output), 'refusing to overwrite inventory');
  writeFileSync(output, JSON.stringify(inventory(dir), null, 2) + '\n');
}
