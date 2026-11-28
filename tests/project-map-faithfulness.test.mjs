import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { allocate, decide, gradeOf, missVerdict, opaqueId, pick, rank, renderResults, summarize, window, CORE, ENTRY_SAMPLE, GRADES,
  KIND_FLOOR, MISS_SAMPLE, RULE, SEED } from '../docs/research/project-map-faithfulness/audit.mjs';
import { PROJECT_KINDS } from '../ops/design_map_project.mjs';

const sha = s => createHash('sha256').update(s).digest('hex');

const dir = 'docs/research/project-map-faithfulness';
const read = name => readFileSync(`${dir}/${name}.json`, 'utf8');
const sample = JSON.parse(read('sample')), grades = JSON.parse(read('grades'));
const report = readFileSync('docs/research/project-map-faithfulness-audit.md', 'utf8');
const ID = /^PH[0-9A-F]{20}-S[0-9]+#[0-9a-f]{8}$/, SEGMENT = /^PH[0-9A-F]{20}-S[0-9]+$/;

test('allocation gives each stratum its floor, the rest by largest remainder, independent of input order', () => {
  const populations = { a: 100, b: 40, c: 3, d: 57 };
  assert.deepEqual(allocate(populations, 20, 5).map(h => [h.key, h.n]), [['a', 6], ['b', 5], ['c', 3], ['d', 6]]);
  assert.deepEqual(allocate(Object.fromEntries(Object.entries(populations).reverse()), 20, 5), allocate(populations, 20, 5));
  assert.deepEqual(allocate(populations, 20, 0).map(h => h.n), [10, 4, 0, 6]);
  assert.throws(() => allocate(populations, 10, 5), /bounds/);
  assert.throws(() => allocate(populations, 201, 0), /bounds/);
  const items = Array.from({ length: 30 }, (_, i) => `C${i}`);
  assert.deepEqual(pick(items, 4, 'seed', x => x), pick([...items].reverse(), 4, 'seed', x => x));
  assert.notDeepEqual(pick(items, 4, 'seed', x => x).map(p => p.x), pick(items, 4, 'other', x => x).map(p => p.x));
});

test('an opaque id keeps the segment prefix and drops the slug', () => {
  const id = opaqueId('PH3E335246CCCCA2E1F8C6-S1-SOME_SLUG_TEXT');
  assert.match(id, ID);
  assert.ok(!id.includes('SLUG'));
  assert.equal(id, `PH3E335246CCCCA2E1F8C6-S1#${sha('PH3E335246CCCCA2E1F8C6-S1-SOME_SLUG_TEXT').slice(0, 8)}`);
  assert.throws(() => opaqueId('KGLA-07-A_BOOK_CODE'), /project entry code/);
});

test('a window is the cited span with twenty lines either side, clipped to the segment the writer saw', () => {
  const lines = Array.from({ length: 200 }, (_, i) => String(i + 1));
  assert.deepEqual(window(lines, [50, 52], [1, 200]).start, 30);
  assert.deepEqual(window(lines, [50, 52], [1, 200]).end, 72);
  assert.deepEqual([window(lines, [50, 52], [45, 60]).start, window(lines, [50, 52], [45, 60]).end], [45, 60]);
  assert.equal(window(lines, [5, 5], [1, 10]).text, lines.slice(0, 10).join('\n'));
  for (const [cited, segment] of [[[40, 50], [45, 60]], [[50, 70], [45, 60]], [[52, 50], [1, 200]], [[1, 2], [1, 201]]]) assert.throws(() => window(lines, cited, segment), /outside/);
});

test('the grade follows the field verdicts: central claims decide unfaithful, any lapse makes partly faithful', () => {
  assert.deepEqual(Object.keys(CORE).sort(), [...PROJECT_KINDS].sort());
  const ok = { directive: 'supported', rationale: 'supported', 'details.choice': 'supported', 'details.why': 'supported', 'details.alternatives': 'supported' };
  assert.equal(gradeOf('decision', ok), 'faithful');
  assert.equal(gradeOf('decision', { ...ok, 'details.why': 'unsupported' }), 'partly faithful');
  assert.equal(gradeOf('decision', { ...ok, rationale: 'overstated' }), 'partly faithful');
  assert.equal(gradeOf('decision', { ...ok, 'details.choice': 'overstated' }), 'partly faithful');
  assert.equal(gradeOf('decision', { ...ok, 'details.choice': 'unsupported' }), 'unfaithful');
  assert.equal(gradeOf('decision', { ...ok, directive: 'unsupported' }), 'unfaithful');
  assert.equal(gradeOf('decision', { ...ok, 'details.alternatives': 'contradicted' }), 'unfaithful', 'any contradiction');
  assert.equal(gradeOf('incident', { directive: 'supported', 'details.symptom': 'supported', 'details.cause': 'unsupported', 'details.fix': 'supported', 'details.guard': 'supported' }), 'unfaithful');
  assert.equal(gradeOf('incident', { directive: 'supported', 'details.symptom': 'supported', 'details.cause': 'supported', 'details.fix': 'supported', 'details.guard': 'unsupported' }), 'partly faithful');
  assert.throws(() => gradeOf('decision', { ...ok, directive: 'excellent' }), /invalid/);
  assert.throws(() => gradeOf('decision', { rationale: 'supported' }), /directive/);
  assert.throws(() => gradeOf('principle', ok), /kind/);
});

test('the decision rule fires only above 10% unfaithful entries or 25% missing sources', () => {
  assert.deepEqual([RULE.unfaithful, RULE.miss], [0.10, 0.25]);
  assert.equal(decide({ unfaithful: 5, entries: 50, misses: 5, sources: 20 }).rerun, false);
  assert.deepEqual(decide({ unfaithful: 6, entries: 50, misses: 0, sources: 20 }), { rerun: true, entry_trigger: true, miss_trigger: false });
  assert.deepEqual(decide({ unfaithful: 0, entries: 50, misses: 6, sources: 20 }), { rerun: true, entry_trigger: false, miss_trigger: true });
  assert.ok(report.includes('more than 10% of sampled entries') && report.includes('more than 25% of the zero-unit'));
  assert.ok(report.includes('6 or more of 50') && report.includes('6 or more of 20'));
});

test('a miss is a complete unit the map lacks; incomplete absences are reported apart', () => {
  const c = (complete, present) => ({ complete, present });
  assert.equal(missVerdict([]), 'none');
  assert.equal(missVerdict([c(true, true), c(false, true)]), 'covered');
  assert.equal(missVerdict([c(true, true), c(false, false)]), 'partial-only');
  assert.equal(missVerdict([c(false, false), c(true, false)]), 'miss');
});

test('the frozen sample matches the pre-registration and carries no entry or source text', () => {
  assert.equal(sample.seed, SEED);
  assert.ok(report.includes(`Seed \`${SEED}\``));
  assert.equal(sample.map.hash, sample.map.files_hash);
  assert.ok(report.includes(sample.map.hash) && report.includes(sample.map.commit.slice(0, 8)));
  assert.deepEqual([sample.map.model, sample.population, sample.map.refused], ['haiku', 16253, 33]);
  assert.equal(sample.entries.length, ENTRY_SAMPLE);
  assert.equal(sample.strata.reduce((n, h) => n + h.population, 0), sample.population);
  assert.deepEqual(sample.strata, allocate(Object.fromEntries(sample.strata.map(h => [h.key, h.population])), ENTRY_SAMPLE, KIND_FLOOR));
  for (const h of sample.strata) {
    assert.equal(sample.entries.filter(e => e.kind === h.key).length, h.n);
    assert.match(report, new RegExp(`\\| ${h.key} \\| ${h.population.toLocaleString('en')} \\| ${h.n} \\|`));
  }
  for (const e of sample.entries) {
    assert.match(e.id, ID);
    assert.ok(e.fields[0] === 'directive' && e.fields.every(f => /^(directive|rationale|details\.[a-z]+)$/.test(f)));
    assert.ok(e.read_range[0] === Math.max(e.segment[0], e.lines[0] - 20) && e.read_range[1] === Math.min(e.segment[1], e.lines[1] + 20));
  }
  const z = sample.zero_units;
  assert.deepEqual(z.counts, { segments: 3206, empty: 225, failed: 11, set_aside_only: 5 });
  assert.equal(z.population, z.counts.empty + z.counts.failed);
  assert.equal(z.sources.length, MISS_SAMPLE);
  assert.deepEqual(z.strata, allocate(Object.fromEntries(z.strata.map(h => [h.key, h.population])), MISS_SAMPLE, 0));
  for (const h of z.strata) assert.match(report, new RegExp(`\\| ${h.key} \\| ${h.population} \\| ${h.n} \\|`));
  for (const r of z.sources) { assert.match(r.id, SEGMENT);assert.equal(r.rank, rank(SEED, r.id)); }
  assert.deepEqual([...sample.review_order].sort(), sample.entries.map(e => e.id).sort());
  // Ids, hashes, enums, counts and short labels only: no key that holds text, no value that reads as a sentence.
  const walk = (value, path) => {
    if (typeof value === 'string') assert.ok(value.split(' ').length <= 4, `${path}: no prose in the committed files`);
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) {
      assert.ok(!['reason', 'match_reason', 'summary', 'title', 'code', 'queries', 'text', 'directive_text'].includes(k), `${path}.${k}: no text field`);
      walk(v, `${path}.${k}`);
    }
  };
  walk(sample, 'sample');walk(grades, 'grades');
});

test('the pre-registration precedes the results, and the results are generated from the committed grades', () => {
  assert.ok(report.indexOf('## Pre-registered') < report.indexOf('## Results'));
  assert.ok(report.indexOf('**The decision rule.**') < report.indexOf('## Results'));
  const generated = report.split('<!-- BEGIN GENERATED RESULTS -->\n')[1].split('\n<!-- END GENERATED RESULTS -->')[0];
  assert.equal(generated, renderResults(sample, grades));
  const s = summarize(sample, grades);
  assert.equal(Object.values(s.by_grade).reduce((a, b) => a + b, 0), ENTRY_SAMPLE);
  for (const g of grades.entries) { assert.match(g.id, ID);assert.ok(GRADES.includes(g.grade));assert.ok(g.review === null || ['confirmed', 'overturned'].includes(g.review)); }
  for (const g of grades.entries) if (g.model_grade === 'unfaithful') assert.notEqual(g.review, null, `${g.id}: every unfaithful grade is reviewed`);
  for (const g of grades.misses) if (g.model_verdict === 'miss') assert.notEqual(g.review, null, `${g.id}: every miss is reviewed`);
  const extra = sample.review_order.filter(id => grades.entries.find(g => g.id === id).model_grade !== 'unfaithful').slice(0, 5);
  for (const id of extra) assert.notEqual(grades.entries.find(g => g.id === id).review, null, `${id}: seeded extra review`);
  assert.ok(grades.cost_usd.entries + grades.cost_usd.misses + grades.cost_usd.discarded <= 10, 'inside the pre-registered cap');
  const mutate = fn => { const g = structuredClone(grades);fn(g);assert.throws(() => summarize(sample, g)); };
  mutate(g => g.entries.pop());
  mutate(g => { g.entries[0].fields.directive = 'contradicted';g.entries[0].model_grade = 'faithful'; });
  mutate(g => g.misses.reverse());
  mutate(g => { g.seed = 'another'; });
});
