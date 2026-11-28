// The Jev design-map reranker arm (T-MVQBNLWO24T9): OpenRouter's door on the Jev client, the arm's ranking and
// decision, and the committed results and replay, recomputed without network against the report's figures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createBudget, createJevClient, validateResponse, priceFor,
  DOORS, OPENROUTER_ENDPOINT, OPENROUTER_MODEL, OPENROUTER_SNAPSHOT,
} from '../experiments/jev/typesafe.mjs';
import { sha256 } from '../experiments/jev/corpus.mjs';
import {
  CEILINGS, CONCURRENCY, DESIGN_MAP_RUBRIC, KEY_ENV, PATHS, QUESTIONS, QUESTION_SHA256,
  decide, loadInputs, rankWindow, recompute,
} from '../experiments/jev/design-map-rerank.mjs';

const ROOT = join(import.meta.dirname, '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const REPORT = 'docs/research/design-map-jev-rerank.md';
const KEY = 'sk-or-v1-test-secret-0123456789';
const PRICE = { model: OPENROUTER_MODEL, input_usd_per_mtok: 0.042, output_usd_per_mtok: 0, as_of: '2026-10-28', source: 'test' };
const answer = (noul, { model = OPENROUTER_SNAPSHOT, cost = 345 * 0.042e-6 } = {}) => ({
  model, answers: { relevant: { type: 'noul', noul } }, usage: { input_tokens: 345, output_tokens: 22, cost }, provider: 'TypeSafe' });
const ok = (body) => ({ status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body) });
const budget = () => createBudget({ maxRequests: 1000, maxInputTokens: 1e7, maxUsd: 1, price: PRICE, hardCeilings: CEILINGS });
const pairs = (n) => Array.from({ length: n }, (_, i) => ({ id: `E${i}`, text: `entry ${i}` }));

test('the OpenRouter door posts the pinned model and typed question with the key only in the bearer header', async () => {
  const seen = [];
  const client = createJevClient({ mode: 'live', apiKey: KEY, budget: budget(), door: 'openrouter', model: OPENROUTER_MODEL,
    responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC, concurrency: CONCURRENCY,
    transport: async (url, init) => { seen.push({ url, init }); return ok(answer(0.9)); } });
  const out = await client.score('How should a form show an error?', pairs(1));
  assert.equal(out.get('E0').scores.relevant, 0.9);
  assert.equal(seen[0].url, OPENROUTER_ENDPOINT);
  assert.equal(seen[0].init.headers.authorization, `Bearer ${KEY}`);
  const body = JSON.parse(seen[0].init.body);
  assert.deepEqual(body, { model: 'typesafe/jev-1.14', state: { query: 'How should a form show an error?', candidate: 'entry 0' }, questions: QUESTIONS });
  assert.ok(!seen[0].init.body.includes(KEY), 'the key is never in the body');
  const ledger = client.ledger();
  assert.equal(ledger.door, 'openrouter');
  assert.equal(ledger.provider_cost_usd, 345 * 0.042e-6, 'the provider-reported cost is kept');
});

test('each door caps its own fan-out: two for TypeSafe, one 50-candidate query for OpenRouter', async () => {
  assert.equal(DOORS.typesafe.maxConcurrency, 2);
  assert.equal(DOORS.openrouter.maxConcurrency, CONCURRENCY);
  for (const [door, expected] of [['typesafe', 2], ['openrouter', 50]]) {
    let inFlight = 0, peak = 0;
    const client = createJevClient({ mode: 'live', apiKey: KEY, budget: budget(), door, model: OPENROUTER_MODEL, responseModel: OPENROUTER_SNAPSHOT,
      rubric: DESIGN_MAP_RUBRIC, concurrency: 500, transport: async () => {
        inFlight++; peak = Math.max(peak, inFlight); await new Promise((r) => setTimeout(r, 5)); inFlight--; return ok(answer(0.5));
      } });
    await client.score('q?', pairs(60));
    assert.equal(peak, expected, door);
  }
  assert.throws(() => createJevClient({ mode: 'live', door: 'elsewhere' }), /invalid-door/);
});

test('another snapshot stops the run, and a malformed reported cost is refused', async () => {
  let calls = 0;
  const client = createJevClient({ mode: 'live', apiKey: KEY, budget: budget(), door: 'openrouter', model: OPENROUTER_MODEL,
    responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC, concurrency: 1,
    transport: async () => { calls++; return ok(answer(0.5, { model: 'typesafe/jev-1.15-20261201' })); } });
  const out = await client.score('q?', pairs(3));
  assert.equal(calls, 1);
  assert.deepEqual([...out.values()].map((r) => r.reason), ['unexpected-model', 'unexpected-model', 'unexpected-model']);
  const v = (body) => validateResponse(body, { model: OPENROUTER_MODEL, responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC });
  assert.throws(() => v(answer(0.5, { cost: -1 })), /malformed-response/);
  assert.equal(v(answer(0.5)).usage.cost, 345 * 0.042e-6);
});

test('the window sorts by Noul with fused-order ties, unscored pairs last, and a tail target keeps its fused rank', () => {
  const candidates = ['A', 'B', 'C', 'D'];
  assert.deepEqual(rankWindow({ candidates, scores: [0.2, 0.9, 0.9, 0.5], target: 'C', fusedRank: 3 }), { rank: 2, top10: ['B', 'C', 'D', 'A'] });
  assert.deepEqual(rankWindow({ candidates, scores: [null, 0, 0.1, null], target: 'A', fusedRank: 1 }), { rank: 3, top10: ['C', 'B', 'A', 'D'] });
  assert.equal(rankWindow({ candidates, scores: [1, 1, 1, 1], target: 'Z', fusedRank: 73 }).rank, 73);
  assert.equal(rankWindow({ candidates, scores: [1, 1, 1, 1], target: 'Z', fusedRank: null }).rank, null);
});

test('the decision is the host rule: cheapest within 0.02 MRR of the best and strictly under 2 s', () => {
  const { host } = loadInputs();
  const jev = (mrr, p95) => ({ overall: { hit10: 0, mrr }, latency_ms: { p50: p95, p95 } });
  const low = decide(host, jev(0.30, 900), { complete: true });
  assert.equal(low.selected, 'current-stub', 'the host provisional choice reproduces');
  assert.equal(low.verdict, 'keep MiniLM');
  assert.equal(decide(host, jev(0.60, 1999), { complete: true }).verdict, 'adopt');
  assert.equal(decide(host, jev(0.60, 2000), { complete: true }).selected, null, 'a 2,000 ms p95 fails the strict gate');
  assert.equal(decide(host, jev(0.45, 100), { complete: true }).verdict, 'adopt', 'within the margin and fastest');
  assert.equal(decide(host, jev(0.60, 900), { complete: false }).verdict, 'inconclusive');
});

test('the pre-registered question is the one in the report, and its sha256 is checked against every replay record', () => {
  const report = read(REPORT);
  const pre = report.slice(report.indexOf('## Pre-registered'), report.indexOf('## Results'));
  assert.ok(pre.includes(JSON.stringify(QUESTIONS)), 'the report quotes the exact question');
  assert.ok(pre.includes(QUESTION_SHA256));
  assert.equal(QUESTION_SHA256, '5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b');
  const replay = JSON.parse(read(PATHS.replay)), results = JSON.parse(read(PATHS.results));
  assert.ok(replay.records.length > 0);
  assert.ok(replay.records.every((r) => r.rubric_sha256 === QUESTION_SHA256 && r.model === OPENROUTER_MODEL && r.response.model === OPENROUTER_SNAPSHOT));
  assert.throws(() => recompute({ results: { ...results, question: { ...results.question, sha256: '0'.repeat(64) } }, replay }), /different question/);
  const tampered = structuredClone(replay);
  tampered.records[0].rubric_sha256 = '0'.repeat(64);
  assert.throws(() => recompute({ results, replay: tampered }), /another question/);
});

test('the committed results recompute without network: every score, rank, metric, total and the verdict', () => {
  const results = JSON.parse(read(PATHS.results));
  const r = recompute({ results });
  assert.equal(r.rows.length, results.per_query.length);
  for (const [i, row] of r.rows.entries()) {
    const s = results.per_query[i];
    assert.deepEqual([row.scores, row.rank, row.top10, row.milliseconds], [s.scores, s.rank, s.top10, s.milliseconds], row.id);
  }
  assert.equal(r.jev.input_tokens, results.ledger.input_tokens_measured);
  assert.ok(Math.abs(r.jev.provider_cost_usd - results.ledger.provider_cost_usd) < 1e-6, 'the replay totals the ledger\'s reported cost');
  assert.ok(results.ledger.requests_attempted <= CEILINGS.requests && results.ledger.budget.usd <= CEILINGS.usd);
  assert.equal(results.concurrency, CONCURRENCY);
  assert.equal(priceFor(JSON.parse(read(PATHS.prices)), OPENROUTER_MODEL).input_usd_per_mtok, 0.042);
});

test('the report states the recomputed figures', () => {
  const report = read(REPORT);
  const results = report.slice(report.indexOf('## Results'));
  const r = recompute();
  const f4 = (v) => v.toFixed(4), ms = (v) => v.toFixed(2);
  for (const k of ['recall@50', 'recall@100', 'recall@200']) assert.ok(results.includes(`| ${k} | ${f4(r.fused_recall[k])} |`), k);
  for (const a of r.decision.arms) {
    assert.ok(results.includes(`| ${a.id} | ${f4(a.overall.hit10)} | ${f4(a.overall.mrr)} | ${ms(a.latency_ms.p50)} | ${ms(a.latency_ms.p95)} |`), a.id);
  }
  assert.ok(results.includes(`Verdict: **${r.decision.verdict}**`));
  assert.ok(results.includes(`${r.jev.input_tokens.toLocaleString('en-US')} input tokens`));
  assert.ok(results.includes(`USD ${r.jev.provider_cost_usd.toFixed(4)}`));
  const full = r.shape.paired['current-full'], stub = r.shape.paired['current-stub'];
  assert.ok(results.includes(`gains\n${full.hit10_gained} top-ten hits and loses ${full.hit10_lost}`) || results.includes(`gains ${full.hit10_gained} top-ten hits and loses ${full.hit10_lost}`));
  assert.ok(results.includes(`by ${f4(full.mrr_difference)}, with a 95% interval of ${f4(full.mrr_difference_95[0])} to ${f4(full.mrr_difference_95[1])}`));
  assert.ok(results.includes(`gains ${stub.hit10_gained} and loses ${stub.hit10_lost}`));
  assert.ok(results.includes(`(+${f4(stub.mrr_difference)}, ${f4(stub.mrr_difference_95[0])} to ${f4(stub.mrr_difference_95[1])})`));
  assert.ok(results.includes(`${Math.round(r.jev.overall.hit10 * r.jev.queries)} of the ${r.shape.targets_in_window} in-window targets`));
  assert.ok(results.includes(`In ${r.shape.target_tied} questions the target shares its`));
  assert.ok(results.includes(`p50 ${ms(r.jev.fan_out_ms.p50)} ms and p95 ${ms(r.jev.fan_out_ms.p95)} ms`));
  assert.ok(results.includes(`p50 ${ms(r.jev.request_ms.p50)} ms and p95 ${ms(r.jev.request_ms.p95)} ms`));
  for (const a of r.decision.arms) assert.ok(results.includes(`| ${r.shape.hit1[a.id]} |`), `${a.id} hit@1`);
});

test('no credential is committed, the key comes from one named variable, and the held-out forty are untouched', () => {
  const files = [REPORT, PATHS.results, PATHS.replay, 'experiments/jev/design-map-rerank.mjs'].map(read);
  for (const text of files) {
    assert.ok(!/sk-or-[A-Za-z0-9-]{8,}/.test(text), 'no OpenRouter key');
    assert.ok(!/Bearer [A-Za-z0-9_-]{8,}/.test(text), 'no bearer token');
  }
  assert.equal(KEY_ENV, 'OPENROUTER_API_KEY');
  assert.equal(JSON.parse(read(PATHS.results)).key_env, KEY_ENV);
  assert.ok(read(REPORT).includes('`OPENROUTER_API_KEY`'));
  assert.ok(!read('experiments/jev/design-map-rerank.mjs').includes('design-map-retrieval'), 'the runner never names the held-out set');
  const dev = JSON.parse(read(PATHS.queries)).queries, heldOut = JSON.parse(read('docs/research/design-map-retrieval/queries.json'));
  const heldOutQuestions = new Set((heldOut.queries ?? heldOut).map((q) => sha256(q.question ?? q.query)));
  const devHashes = new Set(dev.map((q) => sha256(q.question)));
  for (const r of JSON.parse(read(PATHS.replay)).records) {
    assert.ok(devHashes.has(r.query_sha256), 'every replayed query is a development question');
    assert.ok(!heldOutQuestions.has(r.query_sha256), 'no held-out question was sent');
  }
});
