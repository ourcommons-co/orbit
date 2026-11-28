// Jev 1.14 on the fresh design-map queries (T-MVRUOQDU6TZU): the frozen windows, the committed results and replay,
// the supplementary judgments and every report figure, recomputed without network, map or model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from '../experiments/jev/corpus.mjs';
import { OPENROUTER_MODEL, OPENROUTER_SNAPSHOT } from '../experiments/jev/typesafe.mjs';
import { KEY_ENV, QUESTION_SHA256 } from '../experiments/jev/design-map-rerank.mjs';
import { CEILINGS, PATHS, loadInputs, rankWindow, recompute } from '../experiments/jev/design-map-rerank-fresh.mjs';
import { DESIGN_MAP_HASH, WINDOWS, designQueries } from '../docs/research/design-map-jev-rerank-fresh/candidates.mjs';
import { ALPHA, decide, renderTables, summarize } from '../docs/research/design-map-jev-rerank-fresh/metrics.mjs';

const ROOT = join(import.meta.dirname, '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const REPORT = 'docs/research/design-map-jev-rerank-fresh.md';
const section = (name) => { const r = read(REPORT), at = r.indexOf(`## ${name}`); return r.slice(at, r.indexOf('\n## ', at + 3) === -1 ? undefined : r.indexOf('\n## ', at + 3)); };

test('the registration names the frozen set, pool, map, windows and question it was run with', () => {
  const pre = section('Pre-registered');
  for (const path of ['docs/research/design-map-retrieval-fresh/queries.json', 'docs/research/design-map-retrieval-fresh/judgments.json',
    'docs/research/design-map-retrieval-fresh/rankings.json', PATHS.candidates]) assert.ok(pre.includes(sha256(readFileSync(join(ROOT, path)))), path);
  assert.ok(pre.includes(DESIGN_MAP_HASH));
  assert.equal(QUESTION_SHA256, '5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b');
  assert.ok(pre.includes(QUESTION_SHA256));
  assert.deepEqual(WINDOWS, [50, 100]);
  assert.equal(ALPHA, 0.025);
});

test('the frozen windows are production\'s: full, and the MiniLM top ten equals the committed baseline on every query', () => {
  const cand = json(PATHS.candidates), rankings = json('docs/research/design-map-retrieval-fresh/rankings.json');
  const queries = designQueries(json(PATHS.set)), committed = new Map(rankings.queries.map((q) => [q.id, q.arms.baseline]));
  assert.equal(queries.length, 60);
  assert.deepEqual(cand.parity, { checked: 60, equal: 60 });
  assert.equal(cand.map_hash, DESIGN_MAP_HASH);
  for (const [i, w] of cand.queries.entries()) {
    assert.equal(w.id, queries[i].id);
    assert.equal(w.window.length, 100, w.id);
    assert.equal(new Set(w.window).size, 100, w.id);
    assert.deepEqual(w.baseline, committed.get(w.id), w.id);
  }
});

test('the window ranks by Noul with fused-order ties and unscored pairs last, then the rest of the window in fused order', () => {
  const window = ['A', 'B', 'C', 'D', 'E'];
  assert.deepEqual(rankWindow(window, 3, [0.2, 0.9, 0.9]), ['B', 'C', 'A', 'D', 'E']);
  assert.deepEqual(rankWindow(window, 4, [null, 0, 0.1, null]), ['C', 'B', 'A', 'D', 'E']);
  assert.throws(() => rankWindow(window, 3, [1, 1]), /one score per windowed candidate/);
});

test('every replay record carries the registered question and snapshot, and only design-scoped fresh queries were sent', () => {
  const replay = json(PATHS.replay), results = json(PATHS.results), set = json(PATHS.set);
  assert.ok(replay.records.length > 0);
  assert.ok(replay.records.every((r) => r.rubric_sha256 === QUESTION_SHA256 && r.model === OPENROUTER_MODEL && r.response.model === OPENROUTER_SNAPSHOT));
  const design = new Set(designQueries(set).map((q) => sha256(q.query))), heldOut = json('docs/research/design-map-retrieval/queries.json');
  const elsewhere = new Set([...set.queries.filter((q) => q.scope !== 'design').map((q) => q.query),
    ...json('docs/research/design-map-dev/queries.json').queries.map((q) => q.question),
    ...(heldOut.queries ?? heldOut).map((q) => q.question ?? q.query)].map(sha256));
  for (const r of replay.records) {
    assert.ok(design.has(r.query_sha256), 'a design-scoped fresh query');
    assert.ok(!elsewhere.has(r.query_sha256), 'no project-scoped, development or held-out question');
  }
  assert.throws(() => recompute({ results: { ...results, question: { ...results.question, sha256: '0'.repeat(64) } }, replay }), /different question/);
  const tampered = structuredClone(replay);
  tampered.records[0].rubric_sha256 = '0'.repeat(64);
  assert.throws(() => recompute({ results, replay: tampered }), /another question/);
});

test('the committed results recompute without network, inside the ceilings and at the registered fan-out', () => {
  const results = json(PATHS.results), r = recompute({ results });
  assert.equal(r.complete, true);
  for (const w of WINDOWS) {
    const stored = results.arms[w];
    assert.equal(stored.concurrency, w);
    assert.equal(stored.max_in_flight, w, `all ${w} pairs in flight together`);
    assert.equal(r.arms[w].rows.length, 60);
    r.arms[w].rows.forEach((row, i) => assert.deepEqual([row.scores, row.top10, row.milliseconds],
      [stored.per_query[i].scores, stored.per_query[i].top10, stored.per_query[i].milliseconds], `${w} ${row.id}`));
  }
  assert.ok(results.budget.requests <= CEILINGS.requests && results.budget.usd <= CEILINGS.usd);
  const ledgerCost = Object.values(results.ledgers).flat().reduce((s, l) => s + l.provider_cost_usd, 0);
  const replayCost = WINDOWS.reduce((s, w) => s + r.arms[w].figures.provider_cost_usd, 0);
  assert.ok(Math.abs(ledgerCost - replayCost) < 1e-6, 'the replay totals the ledgers\' reported cost');
  assert.equal(results.key_env, KEY_ENV);
  loadInputs();
});

test('every entry a Jev arm put in its top five is judged, blind, among the original pool', () => {
  const s = summarize();
  assert.equal(s.complete, true);
  assert.equal(s.unjudged.grades.reduce((a, b) => a + b, 0), s.unjudged.entries);
  assert.equal(s.baseline_original.hit5, 23, 'RS-MVROX0P4GQBJ design-scope hit@5 reproduces');
  assert.equal(s.baseline_original.ndcg5.toFixed(3), '0.469', 'RS-MVROX0P4GQBJ design-scope nDCG@5 reproduces');
  const supplementary = json('docs/research/design-map-jev-rerank-fresh/judgments-jev.json');
  assert.equal(supplementary.judge_model, 'claude-sonnet-5-5');
  assert.equal(supplementary.rubric_sha256, json('docs/research/design-map-retrieval-fresh/judgments.json').rubric_sha256, 'the same rubric');
  assert.ok(supplementary.all_attempts_cost_usd < 5);
});

test('the report states the recomputed tables, counts and verdict', () => {
  const s = summarize(), d = decide(s), results = section('Results');
  for (const line of renderTables(s, d).split('\n').filter(Boolean)) assert.ok(results.includes(line), line);
  assert.ok(section('Decision').includes(d.verdict === 'keep MiniLM' ? 'Keep MiniLM' : d.verdict));
});

test('a stop a client latched on a successful request makes the run incomplete, and a fan-out shorter than its slowest request is refused', () => {
  const results = json(PATHS.results), replay = json(PATHS.replay);
  const latched = structuredClone(results);
  latched.ledgers['100'][1].failure_stop.stopped = 'budget-exceeded';
  const r = recompute({ results: latched, replay });
  assert.deepEqual([r.complete, r.stop], [false, 'budget-exceeded']);
  assert.equal(decide(summarize({ jev: r })).verdict, 'inconclusive');
  const fast = structuredClone(results);
  fast.arms['50'].per_query[0].fan_out_ms = 1;
  assert.throws(() => recompute({ results: fast, replay }), /shorter than its slowest request/);
});

test('supplementary judgments must name the committed inputs, and a missing turn is inconclusive, not an error', () => {
  const supplementary = json('docs/research/design-map-jev-rerank-fresh/judgments-jev.json');
  for (const k of ['judge_model', 'rubric_sha256', 'set_sha256', 'rankings_sha256', 'judgments_sha256', 'jev_results_sha256']) {
    assert.throws(() => summarize({ supplementary: { ...supplementary, [k]: 'other' } }), new RegExp(k), k);
  }
  const short = { ...supplementary, queries: supplementary.queries.slice(1) };
  const s = summarize({ supplementary: short });
  assert.equal(s.complete, false);
  assert.match(s.stop, new RegExp(`incomplete judgments: no turn for ${supplementary.queries[0].id}`));
  assert.equal(decide(s).verdict, 'inconclusive');
});

test('the rule: each window must beat the baseline on hit@5 at p < 0.025 and nDCG@5, under 2 s, with every pair scored', () => {
  const arms = (h50, h100) => ({ baseline: { hit5: 20, ndcg5: 0.4 }, 'jev-50': { hit5: h50, ndcg5: 0.5 }, 'jev-100': { hit5: h100, ndcg5: 0.5 } });
  const summary = (h50, h100, p50 = 0.001, p100 = 0.001, ms = 1500) => ({ complete: true, arms: arms(h50, h100),
    vs_baseline: { 50: { mcnemar_p: p50 }, 100: { mcnemar_p: p100 } },
    jev: { 50: { end_to_end_ms: { p95: ms }, unscored: 0 }, 100: { end_to_end_ms: { p95: ms }, unscored: 0 } } });
  assert.equal(decide(summary(30, 30)).verdict, 'adopt jev-50', 'both qualify, equal hits: the shallower window');
  assert.equal(decide(summary(30, 31)).verdict, 'adopt jev-100');
  assert.equal(decide(summary(30, 31, 0.001, 0.03)).verdict, 'adopt jev-50', 'p 0.03 fails the corrected level');
  assert.equal(decide(summary(30, 31, 0.001, 0.001, 2000)).verdict, 'keep MiniLM', 'a 2,000 ms p95 fails the strict gate');
  assert.equal(decide(summary(20, 19)).verdict, 'keep MiniLM');
  assert.equal(decide({ complete: false, stop: 'rate-limited' }).verdict, 'inconclusive');
});

test('no credential is committed, and the key comes from one named variable', () => {
  for (const path of [REPORT, PATHS.results, PATHS.replay, 'experiments/jev/design-map-rerank-fresh.mjs']) {
    const text = read(path);
    assert.ok(!/sk-or-[A-Za-z0-9-]{8,}/.test(text), 'no OpenRouter key');
    assert.ok(!/Bearer [A-Za-z0-9_-]{8,}/.test(text), 'no bearer token');
  }
  assert.ok(read(REPORT).includes('`OPENROUTER_API_KEY`'));
});
