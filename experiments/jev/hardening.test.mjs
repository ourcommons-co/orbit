// Run explicitly: node --test experiments/jev/hardening.test.mjs. All transports are offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { answer } from '../../tests/helpers/jev-project.mjs';
import { main } from './cli.mjs';
import { retrieve } from './retrieve.mjs';
import { FROZEN_RECIPE, HARDENED_RECIPE, recipeHash } from './recipe.mjs';
import { createBudget, createJevClient, validateResponse, JevError } from './typesafe.mjs';
import { checkComparison } from './compare-recipes.mjs';

const recipe = HARDENED_RECIPE;
const query = 'cache report dashboard';
const corpus = {
  manifest: {}, manifestSha256: 'fixture', complete: true, errors: [],
  sections: [['z', 'cache report dashboard'], ['b', 'cache report'], ['a', 'cache']].map(([id, text]) => ({
    id, text, document_id: id, task_id: null, task_state: null, kind: 'document', path: `${id}.md`,
    snapshot: `corpus/${id}.txt`, start_line: 1, end_line: 1, sha256: id,
  })),
};
const scores = (relevance) => validateResponse(answer({ relevance, contrary: 0.9, overlap: 'adjacent' })).scores;
const stub = (values) => ({
  ledger: () => ({ model: 'jev-1.13.0' }),
  score: async (_q, pairs) => new Map(pairs.filter((p) => values[p.id] !== undefined).reverse().map((p) => [p.id, { status: 'ok', scores: scores(values[p.id]) }])),
});
const ids = (rows) => rows.map((c) => c.section_id);
const candidates = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, text: `candidate ${i}` }));
const response = (status = 200, body = answer(), after = null) => ({ status, text: async () => JSON.stringify(body), headers: { get: () => after } });
const budget = (maxRequests = 2000) => createBudget({ maxRequests, maxInputTokens: 100_000_000, maxUsd: 5, price: { input_usd_per_mtok: 0.042, output_usd_per_mtok: 0 } });
const live = (transport, extra = {}) => createJevClient({ mode: 'live', recipe, apiKey: 'offline-test', transport, budget: budget(), concurrency: 1, sleep: async () => {}, ...extra });

test('ties keep lexical rank within an informative ordering, irrespective of response iteration order', async () => {
  const client = stub({ z: 0.2, b: 0.9, a: 0.9 });
  const r = await retrieve({ corpus, query, client, recipe });
  assert.deepEqual(ids(r.lexical.candidates), ['z', 'b', 'a']);
  assert.deepEqual(ids(r.shortlist.items), ['b', 'a', 'z']);
  assert.equal(r.shortlist.source, 'jev');
  const old = await retrieve({ corpus, query, client, recipe: FROZEN_RECIPE });
  assert.deepEqual(ids(old.shortlist.items), ['a', 'b', 'z']);
  assert.equal(r.recipe.sha256, recipeHash(recipe));
});

test('identical high, low and uniform relevance preserves lexical evidence and advisory flags', async () => {
  for (const value of [0, 0.03, 0.5, 0.99, 1]) {
    const r = await retrieve({ corpus, query, client: stub({ z: value, b: value, a: value }), recipe, k: 2 });
    assert.deepEqual(ids(r.shortlist.items), ['z', 'b']);
    assert.equal(r.lexical.candidates.length, 3);
    assert.equal(r.jev.ranking.length, 3, 'valid evidence retained');
    assert.equal(r.jev.status, 'uninformative');
    assert.equal(r.shortlist.fallback_reason, 'no-ranking-information');
    assert.equal(r.shortlist.source, 'lexical');
    assert.equal(r.advisory.possible_contrary.length, 3);
    assert.equal(r.advisory.possible_overlap.length, 3);
    assert.equal(r.absence.claimed, false);
  }
  const near = await retrieve({ corpus, query, client: stub({ z: 0.5, b: 0.5, a: 0.5000000001 }), recipe });
  assert.equal(near.shortlist.source, 'jev', 'no undocumented epsilon/confidence gate');
  assert.deepEqual(ids(near.shortlist.items), ['a', 'z', 'b']);
});

test('empty, singleton and incomplete lists stay explicit and keep all lexical candidates', async () => {
  const client = stub({ a: 0.9 });
  const empty = await retrieve({ corpus, query: 'nothing', client, recipe });
  assert.equal(empty.jev.status, 'nothing-to-score');
  assert.deepEqual(empty.shortlist.items, []);
  const partial = await retrieve({ corpus, query, client, recipe });
  assert.equal(partial.jev.status, 'partial');
  assert.deepEqual(ids(partial.shortlist.items), ['z', 'b', 'a']);
  const one = await retrieve({ corpus: { ...corpus, sections: corpus.sections.slice(2) }, query, client, recipe });
  assert.equal(one.shortlist.fallback_reason, 'no-ranking-information');
  assert.deepEqual(ids(one.shortlist.items), ['a']);
});

test('persistent 5xx, network errors, timeouts and malformed responses stop across queries with accounted reservations', async () => {
  for (const [name, transport, trigger] of [
    ['5xx', async () => response(503), 'http-503'],
    ['network', async () => { throw new Error('connection failed'); }, 'network-error'],
    ['timeout', async () => { throw new JevError('timeout'); }, 'timeout'],
    ['malformed-answers', async () => response(200, { model: 'jev-1.13.0' }), 'malformed-response'],
  ]) {
    const client = live(transport, { maxAttempts: 1 });
    for (let i = 0; i < 3; i++) assert.notEqual((await client.score(`query ${i}`, candidates(1))).get('c0').reason, 'consecutive-failures');
    const result = await retrieve({ corpus, query, client, recipe });
    assert.equal(result.shortlist.source, 'lexical');
    assert.deepEqual(ids(result.shortlist.items), ['z', 'b', 'a']);
    assert.ok(result.jev.unscored.every((u) => u.reason === 'consecutive-failures'));
    const after = await client.score('later', candidates(10));
    assert.ok([...after.values()].every((r) => r.reason === 'consecutive-failures' && r.attempts === 0));
    const l = client.ledger();
    assert.equal(l.requests_attempted, 4, name);
    assert.equal(l.budget.requests, 4);
    assert.equal(l.budget.unmeasured_requests, 4);
    assert.ok(l.budget.tokens > 0 && l.budget.usd > 0);
    assert.deepEqual(l.failure_stop, { limit: 4, consecutive: 4, peak: 4, trigger, stopped: 'consecutive-failures' });
  }
});

test('retries count as consecutive attempts; validation success resets the streak', async () => {
  let calls = 0;
  const client = live(async () => { calls++; return calls === 4 ? response() : response(500); });
  await client.score('first query', candidates(4));
  const l = client.ledger();
  assert.equal(calls, 8, 'three failures, one success, four failures');
  assert.equal(l.requests_succeeded, 1);
  assert.equal(l.retries, 4);
  assert.equal(l.failure_stop.stopped, 'consecutive-failures');
  assert.equal(l.budget.measured_requests, 1);
  assert.equal(l.budget.unmeasured_requests, 7);
  assert.equal(l.budget.requests, 8);
});

test('real timeout aborts requests and stops within the two-worker overshoot bound', async () => {
  let aborted = 0;
  const client = live((_url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => { aborted++; reject(new Error('aborted')); });
  }), { concurrency: 2, timeoutMs: 5 });
  const results = await client.score('q', candidates(20));
  assert.equal(results.size, 20);
  const l = client.ledger();
  assert.ok(l.requests_attempted >= 4 && l.requests_attempted <= 5);
  assert.equal(aborted, l.requests_attempted);
  assert.equal(l.failure_stop.trigger, 'timeout');
  assert.equal(l.budget.unmeasured_requests, l.requests_attempted);
});

test('late in-flight success preserves its evidence but cannot reopen a latched stop', async () => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const client = live(async () => { calls++; return calls === 2 ? pending : response(500); }, { concurrency: 2, maxAttempts: 1 });
  const scoring = client.score('q', candidates(20));
  // A turn of the event loop lets the unblocked worker hit the failure limit.
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(client.ledger().failure_stop.stopped, 'consecutive-failures');
  assert.equal(calls, 5);
  release(response());
  const results = await scoring;
  assert.equal(results.get('c1').status, 'ok');
  assert.equal(client.ledger().requests_succeeded, 1);
  await client.score('later', candidates(3));
  assert.equal(calls, 5);
  assert.equal(client.ledger().failure_stop.trigger, 'http-500');
  assert.equal(client.ledger().failure_stop.stopped, 'consecutive-failures');
});

test('a sleeping retry cannot send after another worker trips the stop', async () => {
  let wake;
  const paused = new Promise((resolve) => { wake = resolve; });
  let sleeps = 0;
  const client = live(async () => response(500), { concurrency: 2, sleep: async () => { if (++sleeps === 1) await paused; } });
  const scoring = client.score('q', candidates(20));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(client.ledger().failure_stop.stopped, 'consecutive-failures');
  const calls = client.ledger().requests_attempted;
  wake();
  await scoring;
  assert.equal(client.ledger().requests_attempted, calls);
});

test('existing credentials, rate-limit, model and budget stops remain stricter than the new limit', async () => {
  for (const [transport, extra, reason, requests] of [
    [async () => response(401), {}, 'unauthorized', 1],
    [async () => response(422), {}, 'rejected-422', 1],
    [async () => response(429, {}, '0'), {}, 'rate-limited', 2],
    [async () => response(529, {}, '0'), {}, 'overloaded', 2],
    [async () => response(200, answer({ model: 'different-model' })), {}, 'unexpected-model', 1],
    [async () => response(500), { budget: budget(2) }, 'budget-exhausted', 2],
    [async () => { assert.fail('must not send'); }, { apiKey: null }, 'missing-credentials', 0],
  ]) {
    const client = live(transport, extra);
    const result = await client.score('q', candidates(5));
    assert.equal(result.get('c4').reason, reason);
    assert.equal(client.ledger().requests_attempted, requests);
  }
});

async function cli(args, io = {}) {
  let stdout = '', stderr = '';
  const status = await main(args, { env: {}, stdout: (s) => { stdout += s; }, stderr: (s) => { stderr += s; }, transport: async () => { assert.fail('network forbidden'); }, ...io });
  return { status, stdout, stderr };
}

test('CLI selects and records the new recipe, rejects old live runs and changed recipe contracts before sending', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-jev-hardening-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const config = join(import.meta.dirname, 'evaluation-v2.json');
  let r = await cli(['retrieve', '--query', query]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).recipe.version, recipe);
  for (const args of [
    ['retrieve', '--query', query, '--recipe', FROZEN_RECIPE, '--mode', 'live'],
    ['evaluate', '--mode', 'live'],
  ]) {
    r = await cli(args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /live retrieval requires/);
  }
  r = await cli(['retrieve', '--query', query, '--recipe', 'unknown']);
  assert.equal(r.status, 2); assert.match(r.stderr, /unknown retrieval recipe/);
  const changed = JSON.parse(readFileSync(config, 'utf8'));
  changed.recipe_sha256 = 'wrong';
  writeFileSync(join(dir, 'changed.json'), JSON.stringify(changed));
  r = await cli(['evaluate', '--evaluation', join(dir, 'changed.json'), '--mode', 'live']);
  assert.equal(r.status, 2); assert.match(r.stderr, /recipe changed/);
  // The actual recorded responses exercise the new ranking and metadata.
  r = await cli(['evaluate', '--evaluation', config, '--replay', join(import.meta.dirname, 'results/jev/held-out.json'), '--split', 'held-out', '--out', join(dir, 'run')]);
  assert.equal(r.status, 0, r.stderr);
  const run = JSON.parse(readFileSync(join(dir, 'run/run.json'), 'utf8'));
  assert.equal(run.evaluation, 'prior-work-retrieval/2');
  assert.equal(run.recipe.sha256, recipeHash(recipe));
  const usage = JSON.parse(readFileSync(join(dir, 'run/usage.json'), 'utf8'));
  assert.equal(usage.requests_attempted, 0);
  assert.equal(usage.replay_misses, 0);
  // A completely valid flat replay counts as fallback, not a successful Jev rerank or invalid response.
  const records = JSON.parse(readFileSync(join(import.meta.dirname, 'results/jev/held-out.json'), 'utf8'));
  for (const record of records.records) record.response = answer({ relevance: 0.5 });
  writeFileSync(join(dir, 'flat.json'), JSON.stringify(records));
  r = await cli(['evaluate', '--evaluation', config, '--replay', join(dir, 'flat.json'), '--split', 'held-out', '--out', join(dir, 'flat')]);
  assert.equal(r.status, 0, r.stderr);
  const metric = JSON.parse(readFileSync(join(dir, 'flat/metrics.json'), 'utf8'));
  assert.equal(metric.arms.jev.cases_reranked, 0);
  assert.equal(metric.arms.jev.cases_lexical_fallback, 40);
  assert.deepEqual(metric.arms.jev.evidence_recall_at_5, metric.arms.lexical.evidence_recall_at_5);
  assert.equal(metric.jev_labels.typed_validity.value, 1);
  assert.equal(metric.decision.gates.gold_recall.status, 'inconclusive');
});

test('live CLI wires the default v2 stop into the scorer using an offline failing transport', async () => {
  let calls = 0;
  const r = await cli(['retrieve', '--query', query, '--mode', 'live', '--allow-send', 'manifest',
    '--prices', join(import.meta.dirname, 'prices.json'), '--max-requests', '2000', '--max-input-tokens', '100000000', '--max-usd', '5'], {
    env: { TYPESAFE_API_KEY: 'offline-cli-test' }, transport: async () => { calls++; return response(500); },
  });
  assert.equal(r.status, 0, r.stderr);
  const result = JSON.parse(r.stdout);
  assert.equal(result.recipe.version, recipe);
  assert.equal(result.usage.failure_stop.stopped, 'consecutive-failures');
  assert.ok(calls >= 4 && calls <= 5);
  assert.equal(result.usage.budget.requests, calls);
  assert.equal(result.shortlist.source, 'lexical');
  assert.deepEqual(ids(result.shortlist.items), ids(result.lexical.candidates).slice(0, 5));
});

test('new comparison and original bundle reproduce; hardened held-out faults preserve recall within the request bound', async () => {
  assert.deepEqual(await checkComparison(), { comparison_reproduced: true, historical_bundle_reproduced: true, live_requests: 0 });
  const held = JSON.parse(readFileSync(join(import.meta.dirname, 'results/hardening.json'), 'utf8')).partitions['held-out'].recipes;
  assert.equal(held[FROZEN_RECIPE]['uninformative-scores/workers-1'].evidence_recall_at_5.hits, 3);
  assert.equal(held[FROZEN_RECIPE]['server-error/workers-1'].requests_attempted, 1550);
  for (const n of [1, 2]) {
    for (const scenario of ['uninformative-scores', 'server-error', 'timeout', 'malformed-response']) {
      const row = held[recipe][`${scenario}/workers-${n}`];
      assert.equal(row.evidence_recall_at_5.hits, 34);
      assert.equal(row.evidence_recall_at_5.total, 40);
      assert.equal(row.lexical_order_preserved, 40);
      assert.equal(row.cases_reranked, 0);
      assert.equal(row.absence_claims, 0);
      if (scenario !== 'uninformative-scores') assert.ok(row.requests_attempted <= 4 + n - 1);
    }
  }
});
