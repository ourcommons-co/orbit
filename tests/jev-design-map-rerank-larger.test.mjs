// Jev 1.14 on the larger fresh design-map set (T-MVSRHPC595QM): the registered size and power, the set rules, the
// session-clustered test and the decision rule, and, once committed, the frozen set and windows, the Jev results and
// replay, the pooled judgments and every report figure, recomputed without network, map or model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from '../experiments/jev/corpus.mjs';
import { KEY_ENV, QUESTION_SHA256 } from '../experiments/jev/design-map-rerank.mjs';
import { OPENROUTER_MODEL, OPENROUTER_SNAPSHOT } from '../experiments/jev/typesafe.mjs';
import { CEILINGS, PATHS, loadInputs, recompute } from '../experiments/jev/design-map-rerank-larger.mjs';
import { mcnemarExact, normalize } from '../docs/research/design-map-retrieval-fresh/metrics.mjs';
import { SIZE, FLOOR, SINCE, DEADLINE, PRIOR_SET, freeze, sessionHash } from '../docs/research/design-map-jev-rerank-larger/set.mjs';
import { DESIGN_MAP_HASH, WINDOW } from '../docs/research/design-map-jev-rerank-larger/candidates.mjs';
import { pools } from '../docs/research/design-map-jev-rerank-larger/judge.mjs';
import { ALPHA, ASSUMED, PATHS as STUDY_PATHS, TARGET_POWER, clusteredSignFlip, decide, power, renderTables, summarize } from '../docs/research/design-map-jev-rerank-larger/metrics.mjs';
import { scanText } from '../plugin/lib/generality.mjs';

const ROOT = join(import.meta.dirname, '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const REPORT = 'docs/research/design-map-jev-rerank-larger.md';
const section = (name) => { const r = read(REPORT), at = r.indexOf(`## ${name}`), end = r.indexOf('\n## ', at + 3); return r.slice(at, end === -1 ? undefined : end); };

test('the registration states the size, floor, deadline, alpha, map, question and excluded set the scripts use', () => {
  const pre = section('Pre-registered');
  assert.equal(QUESTION_SHA256, '5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b');
  for (const value of [QUESTION_SHA256, DESIGN_MAP_HASH, sha256(readFileSync(join(ROOT, PRIOR_SET))), '**160**', '**floor is 153**',
    '2026-11-05T00:00:00Z', '2026-10-27T00:00:00Z', '**alpha 0.05**', '**concurrency 50**', '**12,000 requests**', '**USD 2**', '**USD 8**']) {
    assert.ok(pre.includes(value), value);
  }
  assert.deepEqual([SIZE, FLOOR, WINDOW, ALPHA, TARGET_POWER], [160, 153, 50, 0.05, 0.8]);
  assert.deepEqual([SINCE, DEADLINE], ['2026-10-27T00:00:00.000Z', '2026-11-05T00:00:00.000Z']);
  assert.deepEqual(ASSUMED, { gained: 11, lost: 4, per: 60 });
});

test('the size is the registered power calculation: 80% at alpha 0.05 first at 153 queries, and the table as stated', () => {
  assert.ok(power(FLOOR) >= TARGET_POWER && power(FLOOR - 1) < TARGET_POWER, 'the floor is the smallest size with 80% power');
  const pre = section('Pre-registered');
  for (const n of [60, 120, 152, 153, 160]) assert.ok(pre.includes(`| ${power(n).toFixed(3)} `) || pre.includes(`| ${power(n).toFixed(3)} |`), `${n}: ${power(n).toFixed(3)}`);
  assert.equal(power(120).toFixed(2), '0.68', 'the task: 120 gives only 68%');
  assert.equal(power(60, { alpha: 0.025 }).toFixed(2), '0.25', 'T-MVRUOQDU6TZU: about 25% at its 0.025 threshold');
});

test('the session-clustered sign-flip test is the exact McNemar test when every session has one query', () => {
  for (const [g, l] of [[11, 4], [13, 5], [7, 0], [0, 0], [3, 9], [30, 12]]) {
    const singletons = [...Array(g).fill(1), ...Array(l).fill(-1), 0, 0];
    assert.ok(Math.abs(clusteredSignFlip(singletons) - mcnemarExact(g, l)) < 1e-12, `${g}/${l}`);
  }
  assert.equal(clusteredSignFlip([3, -3]), 1);
  assert.equal(clusteredSignFlip([3, 2, 1, -1, 0, 2]), 3 / 16, 'sums of 7 or more in either direction: 6 of 32 patterns');
  assert.ok(clusteredSignFlip([4, 4, 3]) > mcnemarExact(11, 0), 'the same net gain in three sessions is weaker evidence than in eleven');
});

/** A synthetic log: one map-work session, one session repeating the prior set, a project query and design queries. */
function syntheticLog(designCount, { ts = '2026-10-28T01:00:00.000Z' } = {}) {
  const row = (session, query, parameters = { map: 'design', domain: 'testing-and-verification' }, at = ts) => ({ version: 1, ts: at, session_id: session,
    request_id: `${session}-${query}`, tool: 'cli-search', query, parameters: { query, ...parameters }, top10: [] });
  const prior = JSON.parse(read(PRIOR_SET)).queries.find((q) => q.scope === 'design').query;
  return [
    row('old', 'logged before the cutoff', undefined, '2026-10-26T23:00:00.000Z'),
    row('mapwork', 'why does the design map rerank stub fail'), row('mapwork', 'an ordinary query in a map-work session'),
    row('prior', prior), row('proj', 'what broke when the menu cache changed', { map: 'project' }),
    row('scan', `Prefer paths like /${'Users'}/kim/project over relative ones`),
    ...Array.from({ length: designCount }, (_, i) => row(`s${i % 7}`, `Prefer design query number ${i} over the alternative`)),
  ];
}

test('the set keeps only new, design-scoped, non-map-work queries in log order, with a salted session hash and no identifier', () => {
  const rows = syntheticLog(170), r = freeze(rows, { now: '2026-10-30T00:00:00.000Z' });
  assert.equal(r.state, 'full');
  assert.equal(r.runs, true);
  assert.equal(r.queries.length, SIZE);
  assert.equal(r.counts.eligible, 170);
  assert.deepEqual(r.counts.dropped, { other_scope: 1, in_prior_set: 1, generality: 1 });
  assert.equal(r.counts.rows_before_since, 1);
  assert.deepEqual(r.queries.slice(0, 2).map((q) => [q.id, q.query]), [['L001', 'Prefer design query number 0 over the alternative'], ['L002', 'Prefer design query number 1 over the alternative']]);
  assert.ok(r.queries.every((q) => q.scope === 'design' && /^[0-9a-f]{16}$/.test(q.session)));
  assert.equal(r.queries[0].session, sessionHash('s0'));
  assert.equal(r.counts.set_sessions, 7);
  assert.ok(!JSON.stringify(r).includes('"s0"') && !JSON.stringify(r).includes('mapwork'), 'no session identifier in the set');
  assert.ok(!r.queries.some((q) => /map-work/.test(q.query)), 'every query of a map-work session goes');
});

test('the set waits below the size, freezes at the deadline with at least the floor, and stops below it', () => {
  assert.equal(freeze(syntheticLog(100), { now: '2026-10-30T00:00:00.000Z' }).state, 'waiting');
  const late = freeze(syntheticLog(FLOOR), { now: DEADLINE });
  assert.deepEqual([late.state, late.runs, late.queries.length], ['deadline', true, FLOOR]);
  const short = freeze(syntheticLog(FLOOR - 1), { now: DEADLINE });
  assert.deepEqual([short.state, short.runs], ['below-floor', false]);
  const prior = new Set(JSON.parse(read(PRIOR_SET)).queries.map((q) => normalize(q.query)));
  assert.ok(freeze(syntheticLog(SIZE)).queries.every((q) => !prior.has(normalize(q.query))));
});

test('the rule: Jev must beat the baseline on hit@5 at p < 0.05 and on nDCG@5, under 2 s, with every pair scored', () => {
  const summary = ({ hit = 40, p = 0.01, ndcg = 0.5, ms = 1500, unscored = 0 } = {}) => ({ complete: true,
    arms: { baseline: { hit5: 30, ndcg5: 0.4 }, jev: { hit5: hit, ndcg5: ndcg } }, vs_baseline: { mcnemar_p: p },
    jev: { end_to_end_ms: { p95: ms }, unscored } });
  assert.equal(decide(summary()).verdict, 'adopt jev-50');
  assert.equal(decide(summary({ p: 0.05 })).verdict, 'keep MiniLM', 'p must be below 0.05');
  assert.equal(decide(summary({ hit: 30 })).verdict, 'keep MiniLM');
  assert.equal(decide(summary({ ndcg: 0.4 })).verdict, 'keep MiniLM');
  assert.equal(decide(summary({ ms: 2000 })).verdict, 'keep MiniLM', 'a 2,000 ms p95 fails the strict gate');
  assert.equal(decide(summary({ unscored: 1 })).verdict, 'keep MiniLM');
  assert.equal(decide({ complete: false, stop: 'rate-limited' }).verdict, 'inconclusive');
});

test('no credential is committed, and the key comes from one named variable', () => {
  for (const path of [REPORT, 'experiments/jev/design-map-rerank-larger.mjs', 'experiments/jev/results/design-map-rerank-larger.json',
    'experiments/jev/replay/design-map-rerank-larger.json'].filter((p) => existsSync(join(ROOT, p)))) {
    const text = read(path);
    assert.ok(!/sk-or-[A-Za-z0-9-]{8,}/.test(text), 'no OpenRouter key');
    assert.ok(!/Bearer [A-Za-z0-9_-]{8,}/.test(text), 'no bearer token');
  }
  assert.ok(read(REPORT).includes('`OPENROUTER_API_KEY`'));
});


test('the frozen set is named in the registration, shares no query with RS-MVROX0P4GQBJ, and keeps only salted session hashes', () => {
  const pre = section('Pre-registered'), set = json(PATHS.set);
  assert.ok(pre.includes(sha256(readFileSync(join(ROOT, PATHS.set)))), 'set hash');
  assert.deepEqual([set.state, set.runs, set.queries.length, set.since, set.size, set.floor], ['full', true, SIZE, SINCE, SIZE, FLOOR]);
  assert.equal(set.prior_set_sha256, sha256(readFileSync(join(ROOT, PRIOR_SET))));
  const prior = new Set(json(PRIOR_SET).queries.map((q) => normalize(q.query)));
  set.queries.forEach((q, i) => {
    assert.equal(q.id, `L${String(i + 1).padStart(3, '0')}`);
    assert.equal(q.scope, 'design', q.id);
    assert.ok(!prior.has(normalize(q.query)), `${q.id} is in RS-MVROX0P4GQBJ's set`);
    assert.match(q.session, /^[0-9a-f]{16}$/, q.id);
    assert.deepEqual(scanText(q.query), [], q.id);
    assert.deepEqual(Object.keys(q).filter((k) => !['id', 'query', 'scope', 'domain', 'tool', 'logged_hybrid', 'session'].includes(k)), [], q.id);
  });
  assert.equal(new Set(set.queries.map((q) => normalize(q.query))).size, SIZE, 'no duplicate query');
  assert.equal(new Set(set.queries.map((q) => q.session)).size, set.counts.set_sessions);
  assert.ok(!/session_id|request_id|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.test(read(PATHS.set)), 'no session or request identifier');
});

test('the frozen windows are production\'s: full, from the frozen map, at parity with the shipped searcher on every query', () => {
  const pre = section('Pre-registered'), cand = json(PATHS.candidates), set = json(PATHS.set);
  assert.ok(pre.includes(sha256(readFileSync(join(ROOT, PATHS.candidates)))), 'windows hash');
  assert.ok(pre.includes(cand.runtime_sha256), 'runtime manifest copy hash');
  assert.equal(cand.set_sha256, sha256(readFileSync(join(ROOT, PATHS.set))));
  assert.deepEqual([cand.map_hash, cand.window], [DESIGN_MAP_HASH, WINDOW]);
  assert.deepEqual(cand.parity, { checked: SIZE, window_equal: SIZE, baseline_equal: SIZE });
  for (const [i, w] of cand.queries.entries()) {
    assert.deepEqual([w.id, w.query_sha256], [set.queries[i].id, sha256(set.queries[i].query)]);
    assert.equal(new Set(w.window).size, WINDOW, w.id);
    assert.equal(w.baseline.length, 10, w.id);
    assert.ok(w.baseline.every((code) => w.window.includes(code)), `${w.id}: the MiniLM top ten reranks the window`);
    assert.ok(w.filtered >= WINDOW && w.first_stage_ms > 0 && typeof w.load1 === 'number', w.id);
  }
  loadInputs();
});

test('every replay record carries the registered question and snapshot, and only frozen-set queries were sent', () => {
  const replay = json(PATHS.replay), results = json(PATHS.results), inputs = loadInputs();
  const sent = new Set(inputs.queries.map((q) => sha256(q.query)));
  assert.equal(replay.records.length, SIZE * WINDOW);
  for (const r of replay.records) {
    assert.equal(r.rubric_sha256, QUESTION_SHA256);
    assert.deepEqual([r.model, r.response.model, r.window], [OPENROUTER_MODEL, OPENROUTER_SNAPSHOT, WINDOW]);
    assert.ok(sent.has(r.query_sha256), 'a frozen-set query');
  }
  assert.throws(() => recompute({ results: { ...results, question: { ...results.question, sha256: '0'.repeat(64) } }, replay }), /different question/);
  const tampered = structuredClone(replay);
  tampered.records[0].rubric_sha256 = '0'.repeat(64);
  assert.throws(() => recompute({ results, replay: tampered }), /another question/);
});

test('the committed results recompute without network, inside the ceilings, at concurrency 50', () => {
  const results = json(PATHS.results), r = recompute({ results });
  assert.equal(r.complete, true);
  assert.deepEqual([results.arm.concurrency, results.arm.max_in_flight, r.rows.length], [WINDOW, WINDOW, SIZE]);
  r.rows.forEach((row, i) => assert.deepEqual([row.scores, row.top10, row.milliseconds],
    [results.arm.per_query[i].scores, results.arm.per_query[i].top10, results.arm.per_query[i].milliseconds], row.id));
  const segments = results.segments;
  assert.ok(segments.reduce((s, x) => s + x.budget.requests, 0) <= CEILINGS.requests && segments.reduce((s, x) => s + x.budget.usd, 0) <= CEILINGS.usd);
  assert.equal(r.figures.requests_sent, segments.reduce((s, x) => s + x.budget.requests, 0));
  // Both segments' ledgers account for every scored pair in the replay plus the stopped query's set-aside records.
  const ledgers = [...Object.values(segments[0].ledgers), ...Object.values(results.ledgers)].flat();
  const setAside = segments[0].dropped_records.reduce((s, x) => s + x.response.usage.cost, 0);
  assert.ok(Math.abs(ledgers.reduce((s, l) => s + l.provider_cost_usd, 0) - r.figures.provider_cost_usd - setAside) < 1e-6, 'the ledgers total the replay');
  assert.equal(results.key_env, KEY_ENV);
});

test('Amendment 1: one resume, after a provider stop, re-sending the stopped query whole and carrying the rest unchanged', () => {
  const results = json(PATHS.results), replay = json(PATHS.replay), [first, second] = results.segments, sets = loadInputs();
  assert.deepEqual([results.segments.length, first.stop, first.stopped_at, first.carried, second.stop, results.stop], [2, 'consecutive-failures', 'L086', 85, null, null]);
  assert.deepEqual(Object.keys(first.ledgers[String(WINDOW)][0].statuses).sort(), ['200', '429'], 'the first segment stopped on the provider\'s 429s');
  const stopped = sets.queries[first.carried];
  assert.equal(stopped.id, first.stopped_at);
  assert.ok(first.dropped_records.length > 0 && first.dropped_records.every((x) => x.query_sha256 === sha256(stopped.query)), 'only the stopped query\'s records are set aside');
  assert.equal(replay.records.filter((x) => x.query_sha256 === sha256(stopped.query)).length, WINDOW, 'and it was sent again whole');
  assert.ok(Date.parse(second.started_at) - Date.parse(first.measured_at) >= 10 * 60e3, 'after the registered pause');
  assert.ok(section('Pre-registered').includes('**Amendment 1, 2026-10-29, before any scoring'));
  assert.throws(() => recompute({ results: { ...results, segments: [...results.segments, second] }, replay }), /at most one resume/);
  assert.throws(() => recompute({ results: { ...results, segments: [{ ...first, stop: null }, second] }, replay }), /at most one resume/);
});

test('every entry either arm shows is judged, each query\'s pool in one blind turn in the registered order', () => {
  const judgments = json(STUDY_PATHS.judgments), inputs = loadInputs(), jev = recompute();
  assert.deepEqual([judgments.judge_model, judgments.rubric_sha256], ['claude-sonnet-5-5', json('docs/research/design-map-retrieval-fresh/judgments.json').rubric_sha256]);
  const turns = new Map(judgments.queries.map((j) => [j.id, j]));
  for (const p of pools(inputs, jev)) {
    const j = turns.get(p.id);
    assert.ok(j, `a turn for ${p.id}`);
    assert.deepEqual(j.grades.map((g) => g.code), p.codes, `${p.id}: the whole pool, in hash order`);
    assert.ok([...p.arms.baseline, ...p.arms.jev].every((code) => p.codes.includes(code)), p.id);
  }
  assert.ok(judgments.all_attempts_cost_usd < 8);
  const s = summarize();
  assert.equal(s.complete, true);
  assert.equal(s.grades.reduce((a, b) => a + b, 0), s.pooled_entries);
});

test('the report states the recomputed tables, counts and verdict', () => {
  const s = summarize(), d = decide(s), results = section('Results');
  for (const line of renderTables(s, d).split('\n').filter(Boolean)) assert.ok(results.includes(line), line);
  assert.ok(section('Decision').includes(d.verdict === 'keep MiniLM' ? 'Keep MiniLM' : d.verdict === 'adopt jev-50' ? 'Adopt Jev' : 'Inconclusive'));
});

test('tampered judgments are refused, a missing turn or a latched stop is inconclusive, and a short fan-out is refused', () => {
  const judgments = json(STUDY_PATHS.judgments), results = json(PATHS.results), replay = json(PATHS.replay);
  for (const k of ['judge_model', 'rubric_sha256', 'set_sha256', 'candidates_sha256', 'jev_results_sha256']) {
    assert.throws(() => summarize({ judgments: { ...judgments, [k]: 'other' } }), new RegExp(k), k);
  }
  const reordered = structuredClone(judgments);
  reordered.queries[0].grades.reverse();
  assert.throws(() => summarize({ judgments: reordered }), /registered order/);
  const short = summarize({ judgments: { ...judgments, queries: judgments.queries.slice(1) } });
  assert.deepEqual([short.complete, decide(short).verdict], [false, 'inconclusive']);
  const latched = structuredClone(results);
  latched.ledgers[String(WINDOW)][0].failure_stop.stopped = 'budget-exceeded';
  const r = recompute({ results: latched, replay });
  assert.deepEqual([r.complete, r.stop, decide(summarize({ jev: r })).verdict], [false, 'budget-exceeded', 'inconclusive']);
  const fast = structuredClone(results);
  fast.arm.per_query[0].fan_out_ms = 1;
  assert.throws(() => recompute({ results: fast, replay }), /shorter than its slowest request/);
});
