import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordOf, taskOf, seededOrder, SEED, SIZE } from '../docs/research/design-map-brief-retrieval/sample.mjs';
import { firstSentence, judge, QUERIES, queryOf, summarize, TOP } from '../docs/research/design-map-brief-retrieval/measure.mjs';
import { routeDomains, taskDomains } from '../lib/design-map-routing.mjs';

const DOC = 'docs/research/design-map-brief-retrieval.md';
const doc = () => readFileSync(DOC, 'utf8');
const sample = JSON.parse(readFileSync('docs/research/design-map-brief-retrieval/sample.json', 'utf8'));
const results = JSON.parse(readFileSync('docs/research/design-map-brief-retrieval/results.json', 'utf8'));

test('the PR record keeps code lines with a verdict, and stops at the next section', () => {
  const body = '## Summary\n- X-01-A: applied: no\n## Design map\nDomains: none\n- A-01-B: applied: here\n- PHAB-S1-C: not applicable: why\n- none found (project map): "q"\n## Next\n- D-01-E: applied: later';
  assert.deepEqual(recordOf(body), [{ code: 'A-01-B', verdict: 'applied' }, { code: 'PHAB-S1-C', verdict: 'not-applicable' }]);
  assert.equal(recordOf('## Summary\nnothing'), null);
  assert.equal(taskOf('feat/t-mvqauw6u1fil-remove-x'), 'T-MVQAUW6U1FIL');
  assert.equal(taskOf('chore/mint-something'), null);
});

test('the sample is the seeded order of its tasks, at the registered size', () => {
  assert.equal(sample.seed, SEED);
  assert.equal(sample.tasks.length, Math.min(SIZE, sample.eligible));
  assert.ok(sample.tasks.length >= 20);
  const ids = sample.tasks.map(t => t.id);
  assert.deepEqual(seededOrder(ids), ids);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of sample.tasks) assert.ok(t.record.length > 0 && t.record.every(r => !('reason' in r)), t.id);
});

test('top-3 judging counts only the first three slots against the record', () => {
  const record = [{ code: 'A', verdict: 'applied' }, { code: 'B', verdict: 'not-applicable' }];
  assert.deepEqual(judge(['X', 'B', 'Y', 'A'], record),
    { applied: 1, recorded: 2, applied_hit: false, recorded_hit: true, recorded_slots: 1, applied_found: 0 });
  assert.equal(judge(['A'], record).applied_hit, true);
  assert.equal(TOP, 3);
  assert.equal(queryOf({ title: 't', summary: '', acceptance_criteria: [{ text: 'c' }] }), 't\nc');
});

test('the short query shapes are the title alone and the title with the summary\'s first sentence', () => {
  assert.deepEqual(Object.keys(QUERIES), ['full', 'title', 'lead']);
  assert.equal(QUERIES.full, queryOf);
  const row = { title: 'Fix X', summary: 'Found by A (docs/a.md, "q"), measured.\nMore here. And more.\n\nNext.', acceptance_criteria: [{ text: 'c' }] };
  assert.equal(QUERIES.title(row), 'Fix X');
  assert.equal(QUERIES.lead(row), 'Fix X\nFound by A (docs/a.md, "q"), measured.');
  assert.equal(firstSentence('Run `a.b` in\nCI (see x.md).\nThen y.'), 'Run `a.b` in CI (see x.md).');
  assert.equal(firstSentence('It failed: `a test`. Next.'), 'It failed: `a test`.');
  assert.equal(firstSentence('No stop here\n\nLater. Text.'), 'No stop here');
  assert.equal(QUERIES.lead({ title: 'T', summary: '' }), 'T');
  assert.match(doc(), /built by `QUERIES` in measure\.mjs/);
  assert.match(doc(), /\(`firstSentence`\)/);
});

test('the brief-path routing the doc relies on: docs tasks route no domain, bugfix three', () => {
  assert.deepEqual(routeDomains({ kind: 'docs' }).required, []);
  assert.deepEqual(routeDomains({ kind: 'bugfix' }).required, ['testing-and-verification', 'code-design-and-refactoring', 'reliability-and-operations']);
  assert.deepEqual(taskDomains({ kind: 'docs', tags: ['security', 'ui'] }), ['security']);
  assert.match(doc(), /`taskDomains` in lib\/design-map-routing\.mjs/);
});

test('the results cover the sample, left the maps unchanged and recompute to their summary', () => {
  assert.deepEqual(results.tasks.map(t => t.id), sample.tasks.map(t => t.id));
  for (const t of results.tasks) {
    assert.ok(t.brief_has_section, `${t.id}: brief rendered its section`);
    const frozen = sample.tasks.find(s => s.id === t.id).record;
    assert.deepEqual(t.record.map(({ map, ...r }) => r), frozen);
    for (const key of ['bm25:design', 'bm25:project', 'hybrid:design', 'hybrid:project']) assert.ok(t.arms[key].top.length <= 10);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(summarize(results.tasks))), results.summary);
});

test('the report quotes the measured figures', () => {
  const text = doc(), s = results.summary;
  for (const arm of ['bm25', 'hybrid']) {
    const r = s.relevance[arm];
    for (const map of ['design', 'project']) {
      assert.ok(text.includes(`| ${arm === 'bm25' ? 'R1 BM25' : 'R2 hybrid'} | ${map} | ${r[map].applied_hit}/${r[map].tasks_with_applied} | ${r[map].recorded_hit}/${r[map].tasks_with_recorded} | ${r[map].recorded_slots}/${r[map].slots} |`), `${arm} ${map} row`);
    }
    assert.ok(text.includes(`| ${arm === 'bm25' ? 'R1 BM25' : 'R2 hybrid'} | either | ${r.either.applied_hit}/${r.either.tasks_with_applied} |`), `${arm} either row`);
  }
  for (const [key, label] of [['brief', 'Brief section today'], ['bm25:both', 'R1 added (both maps)'], ['hybrid:both', 'R2 added (both maps)']]) {
    const t = s.timing[key];
    assert.ok(text.includes(`| ${label} | ${t.p50} | ${t.p95} | ${t.max} |`), `${label} row`);
  }
  assert.match(text, /top-3/i);
});

// RS-MVQIICEVFRR7: the short-query passes, written beside the original evidence.
const SHORT = Object.fromEntries(['title', 'lead'].map(shape =>
  [shape, JSON.parse(readFileSync(`docs/research/design-map-brief-retrieval/results-${shape}.json`, 'utf8'))]));
const SHAPE = { title: 'Title', lead: 'Lead' }, ARM = { bm25: 'BM25', hybrid: 'hybrid' };
const shortSection = () => doc().split(/^## Short queries$/m)[1] ?? '';
// The median the report quotes for query length: the upper middle of the sorted values, as for the whole-task query.
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

test('the short-query passes ran on the original maps and sample, and recompute to their summary', () => {
  assert.equal(median(results.tasks.map(t => t.query_chars)), 3690);
  for (const [shape, short] of Object.entries(SHORT)) {
    assert.equal(short.task, 'RS-MVQIICEVFRR7');
    assert.equal(short.query, shape);
    assert.deepEqual(short.map_hash, results.map_hash, `${shape}: the maps of the original run`);
    for (const name of ['design', 'project']) {
      // Only the validation record was rewritten since the original run; every file a search reads is the same.
      const read = files => files.filter(([file]) => file !== 'index-validation.json');
      assert.deepEqual(read(short.index_sha256[name]), read(results.index_sha256[name]), `${shape} ${name} index`);
    }
    assert.deepEqual(short.tasks.map(t => t.id), sample.tasks.map(t => t.id));
    for (const t of short.tasks) {
      const whole = results.tasks.find(r => r.id === t.id);
      assert.ok(t.brief_has_section, `${shape} ${t.id}: brief rendered its section`);
      assert.deepEqual(t.record, whole.record, `${shape} ${t.id}: the same record, located in the same maps`);
      assert.deepEqual(t.domains, whole.domains, `${shape} ${t.id}: the same filter`);
      assert.ok(t.query_chars < whole.query_chars, `${shape} ${t.id}: a shorter query`);
      for (const key of ['bm25:design', 'bm25:project', 'hybrid:design', 'hybrid:project']) assert.ok(t.arms[key].top.length <= 10);
    }
    assert.deepEqual(JSON.parse(JSON.stringify(summarize(short.tasks))), short.summary);
  }
  // The lead query is the title and one more line.
  for (const t of SHORT.lead.tasks) assert.ok(t.query_chars > SHORT.title.tasks.find(s => s.id === t.id).query_chars, t.id);
});

test('the Short queries section quotes the measured figures', () => {
  const text = shortSection(), prose = text.replace(/\s+/g, ' ');
  for (const [shape, short] of Object.entries(SHORT)) {
    const s = short.summary, chars = short.tasks.map(t => t.query_chars);
    assert.ok(prose.includes(`${SHAPE[shape].toLowerCase()} queries are ${Math.min(...chars)} to ${Math.max(...chars)} characters, with a median of ${median(chars)}`), `${shape} query lengths`);
    const b = s.timing.brief;
    assert.ok(text.includes(`| Brief section today (${shape} pass) | ${b.p50} | ${b.p95} | ${b.max} |`), `${shape} brief row`);
    for (const arm of ['bm25', 'hybrid']) {
      const label = `${SHAPE[shape]} ${ARM[arm]}`, r = s.relevance[arm], t = s.timing[`${arm}:both`];
      for (const map of ['design', 'project']) {
        assert.ok(text.includes(`| ${label} | ${map} | ${r[map].applied_hit}/${r[map].tasks_with_applied} | ${r[map].recorded_hit}/${r[map].tasks_with_recorded} | ${r[map].recorded_slots}/${r[map].slots} |`), `${label} ${map} row`);
      }
      assert.ok(text.includes(`| ${label} | either | ${r.either.applied_hit}/${r.either.tasks_with_applied} |`), `${label} either row`);
      assert.ok(text.includes(`| ${label} added (both maps) | ${t.p50} | ${t.p95} | ${t.max} |`), `${label} time row`);
    }
  }
});

test('the Short queries decision applies the registered half-of-tasks rule', () => {
  const text = shortSection(), reopening = [];
  for (const [shape, short] of Object.entries(SHORT)) {
    for (const arm of ['bm25', 'hybrid']) {
      const either = short.summary.relevance[arm].either;
      assert.equal(either.tasks_with_applied, 23, `${shape} ${arm}: the 23 tasks the rule names`);
      if (either.applied_hit * 2 >= either.tasks_with_applied) reopening.push(`${SHAPE[shape]} ${ARM[arm]}`);
    }
  }
  assert.match(text, /at least half the tasks with an\s+applied code: 12 of 23/);
  if (!reopening.length) {
    assert.match(text, /\*\*No short-query arm reopens dispatch-time injection\.\*\*/);
    assert.match(text, /stays closed until retrieval itself improves/);
  } else {
    for (const label of reopening) assert.ok(text.includes(`**${label} reopens dispatch-time injection`), label);
  }
});
