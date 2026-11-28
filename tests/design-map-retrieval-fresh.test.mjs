import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSet, scopeOf, ndcg, dcg, hit, mcnemarExact, poolOf, decide, summarize, renderTables, sha, MIN_QUERIES }
  from '../docs/research/design-map-retrieval-fresh/metrics.mjs';
import { shuffled, judgePrompt, readGrades, RUBRIC, ISOLATION } from '../docs/research/design-map-retrieval-fresh/judge.mjs';
import { ARMS, keep } from '../docs/research/design-map-retrieval-fresh/rank.mjs';
import { ARMS as COMBINED_ARMS } from '../docs/research/design-map-combined/measure.mjs';

const dir = new URL('../docs/research/design-map-retrieval-fresh/', import.meta.url);
const report = readFileSync(new URL('../docs/research/design-map-retrieval-fresh.md', import.meta.url), 'utf8');
const json = name => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
const row = (session, query, { parameters = {}, ...rest } = {}) => ({ session_id: session, tool: 'cli-search', query, parameters: { query, ...parameters }, ...rest });

test('the set keeps successful searches, drops map-work and repeat-only sessions whole, and keeps first occurrences', () => {
  const rows = [
    row('a', 'Prefer bounded waits over sleeps', { parameters: { domain: ['testing-and-verification'] } }),
    row('a', 'why was the picker cache chosen', { parameters: { map: 'project' } }),
    row('b', 'what broke when the design-map index changed', { parameters: { map: 'project' } }),
    row('b', 'an innocent query in a map-work session'),
    row('c', 'prefer   BOUNDED waits over sleeps'),
    row('d', 'Fail on a missing executable', { error: 'parse fault' }),
    { session_id: 'd', tool: 'get', parameters: { code: 'X' } },
    { session_id: 'e', tool: 'search', query: 'Keep readiness explicit', parameters: { query: 'Keep readiness explicit', domain: 'reliability-and-operations' } },
    row('e', 'One more real need'),
  ];
  const set = buildSet(rows);
  assert.deepEqual(set.queries.map(q => q.query), ['Prefer bounded waits over sleeps', 'why was the picker cache chosen', 'Keep readiness explicit', 'One more real need']);
  assert.deepEqual(set.counts.excluded_sessions, { 'map-work': 1, 'repeat-only': 1 });
  assert.equal(set.counts.failed_searches, 1);
  assert.deepEqual(set.queries.map(q => q.scope), ['design', 'project', 'all', 'design']);
  assert.deepEqual(set.queries[2].domain, ['reliability-and-operations'], 'an MCP domain string becomes a list');
  assert.equal(set.enough, false);
  assert.throws(() => scopeOf(row('x', 'q', { parameters: { map: 'elsewhere' } })), /unknown scope/);
});

test('nDCG@5 uses exponential gain and the pooled ideal; hit@5 needs a useful entry in the top five', () => {
  const labels = new Map([['a', 2], ['b', 0], ['c', 1], ['d', 0], ['e', 0], ['f', 2]]);
  assert.equal(ndcg(['f', 'a', 'c', 'b', 'd'], labels), 1);
  assert.equal(ndcg(['b', 'd', 'e', 'c', 'a'], labels), dcg([0, 0, 0, 1, 2]) / dcg([2, 2, 1]));
  assert.equal(ndcg(['b', 'd'], new Map([['b', 0], ['d', 0]])), 0, 'nothing relevant in the pool scores zero');
  assert.equal(hit(['b', 'c', 'd', 'e', 'a', 'f'], labels), true);
  assert.equal(hit(['b', 'c', 'd', 'e', 'x', 'a'], new Map([...labels, ['x', 0]])), false, 'rank six is outside the cutoff');
  assert.equal(hit(['b', 'c'], labels, 1), true, 'the lenient diagnostic counts a related entry');
  assert.throws(() => ndcg(['zz'], labels), /unjudged/);
});

test('the exact McNemar test is the two-sided binomial tail on discordant pairs', () => {
  assert.equal(mcnemarExact(0, 0), 1);
  assert.ok(Math.abs(mcnemarExact(8, 1) - 20 / 512) < 1e-12);
  assert.ok(Math.abs(mcnemarExact(1, 8) - 20 / 512) < 1e-12);
  assert.ok(Math.abs(mcnemarExact(6, 0) - 2 / 64) < 1e-12);
  assert.equal(mcnemarExact(3, 3), 1);
});

const rule = (overall, project) => ({ overall: { mcnemar_p: .01, ...overall }, byScope: { project } });
const side = (ndcg5, hit5) => ({ ndcg5, hit5 });
test('the decision adopts only when all four registered conditions hold', () => {
  const good = () => rule({ baseline: side(.4, 30), combined: side(.5, 40) }, { baseline: side(.3, 10), combined: side(.3, 10) });
  assert.equal(decide(good()).adopt, true);
  for (const change of [s => s.overall.combined.ndcg5 = .4, s => s.overall.combined.hit5 = 30, s => s.overall.mcnemar_p = .05,
    s => s.byScope.project.combined.ndcg5 = .29, s => s.byScope.project.combined.hit5 = 9]) {
    const s = good(); change(s); assert.equal(decide(s).adopt, false);
  }
});

test('the arms are exactly the production baseline and the combined arm of RS-MVNG4HEFDNUH', () => {
  const pick = ({ lexical, weight, k, input }) => ({ lexical, weight, k, input });
  assert.deepEqual(ARMS.map(a => a.id), ['baseline', 'combined']);
  assert.deepEqual(ARMS.map(pick), ['baseline', 'combined'].map(id => pick(COMBINED_ARMS.find(a => a.id === id))));
  assert.equal(keep({ domain: 'performance' }, ['performance']), true);
  assert.equal(keep({ domain: 'performance' }, ['testing-and-verification']), false);
  assert.equal(keep({ domain: 'performance', status: 'deprecated' }, undefined), false);
});

test('the judge sees no arm or rank: hash order, no arm names, one grade per item', () => {
  const pool = ['B-2', 'A-1', 'C-3', 'D-4'];
  assert.deepEqual(shuffled('F001', pool), shuffled('F001', [...pool].reverse()), 'order independent of rank');
  const prompt = judgePrompt('a query', ['Title: x', 'Title: y']);
  assert.doesNotMatch(prompt, /baseline|combined|rank/i);
  assert.match(RUBRIC, /order of the entries means nothing/);
  assert.deepEqual(readGrades({ grades: [{ item: 2, grade: 0 }, { item: 1, grade: 2 }] }, ['a', 'b']), [{ code: 'a', grade: 2 }, { code: 'b', grade: 0 }]);
  assert.throws(() => readGrades({ grades: [{ item: 1, grade: 2 }] }, ['a', 'b']), /one grade per item/);
  assert.throws(() => readGrades({ grades: [{ item: 1, grade: 2 }, { item: 1, grade: 0 }] }, ['a', 'b']), /duplicate/);
  assert.throws(() => readGrades({ grades: [{ item: 1, grade: 3 }, { item: 2, grade: 0 }] }, ['a', 'b']), /invalid grade/);
  assert.equal(ISOLATION[ISOLATION.indexOf('--tools') + 1], 'StructuredOutput', 'an empty tool list drops the schema payload');
});

test('the committed query set matches its registration and carries no identifiers', () => {
  const bytes = readFileSync(new URL('queries.json', dir)), set = JSON.parse(bytes);
  assert.ok(report.includes(sha(bytes)), 'the report names the set hash');
  assert.ok(report.includes(set.log_snapshot_sha256), 'the report names the log snapshot hash');
  assert.equal(set.queries.length, 93); assert.ok(set.queries.length >= MIN_QUERIES && set.enough);
  assert.equal(set.queries.filter(q => q.scope === 'project').length, 33);
  assert.equal(set.queries.filter(q => q.scope === 'design').length, 60);
  assert.deepEqual(set.counts.excluded_sessions, { 'map-work': 9, 'repeat-only': 0 });
  const keys = new Set(set.queries.flatMap(Object.keys));
  assert.deepEqual([...keys].sort(), ['domain', 'id', 'logged_hybrid', 'query', 'scope', 'tool']);
  assert.doesNotMatch(bytes.toString(), /session_id|request_id|\/Users\/|\/home\//);
  assert.ok(set.queries.every(q => !/design[-_ ]?map|project[-_ ]?map/i.test(q.query)), 'no map-work query survives');
});

test('the committed rankings and judgments are complete, and the report tables recompute from them', () => {
  const set = json('queries.json'), rankings = json('rankings.json'), judgments = json('judgments.json');
  assert.equal(rankings.set_sha256, sha(readFileSync(new URL('queries.json', dir))));
  assert.equal(judgments.rankings_sha256, sha(readFileSync(new URL('rankings.json', dir))));
  assert.deepEqual(rankings.parity, { checked: 93, equal: 93 });
  for (const label of ['design', 'project']) assert.ok(report.includes(rankings.maps[label].hash), `${label} map hash registered`);
  for (const q of rankings.queries) for (const id of ['baseline', 'combined']) assert.equal(q.arms[id].length, 10, `${q.id} ${id} top ten`);
  for (const q of judgments.queries) assert.deepEqual(q.grades.map(g => g.code).sort(), poolOf(rankings.queries.find(r => r.id === q.id)).sort());
  assert.ok(judgments.all_attempts_cost_usd < 10, 'within the registered cap');
  const summary = summarize(set, rankings, judgments);
  assert.ok(report.includes(renderTables(summary, decide(summary))), 'the report holds the recomputed tables verbatim');
});
