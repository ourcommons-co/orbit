// The TypeSafe adapter (experiments/jev/typesafe.mjs) over injected transports: request shape, response
// validation, replay keys, budgets, retries, rate limits, timeouts, concurrency and credential redaction.
// No test reaches a network: a live client gets a hand-built transport, or its own default transport in a child
// whose only way to a fake endpoint is a fake proxy (BF-MW2WV8X0HS9R, at the end of this file).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildRequest, validateResponse, replayKey, loadReplay, priceFor, createBudget, createJevClient,
  ENDPOINT, PINNED_MODEL, HARD_CEILINGS, RESERVED_OUTPUT_TOKENS,
} from '../experiments/jev/typesafe.mjs';
import { QUESTIONS, RUBRIC_SHA256 } from '../experiments/jev/rubric.mjs';
import { answer, sha256, writeReplay } from './helpers/jev-project.mjs';
import { PROXY_PASSWORD, PROXY_USER, basic, proxyWorld, runNode } from './helpers/fake-proxy.mjs';
import { PATHS as RERANK, QUESTION_SHA256 as RERANK_QUESTION } from '../experiments/jev/design-map-rerank.mjs';
import { PATHS as FRESH } from '../experiments/jev/design-map-rerank-fresh.mjs';
import { PATHS as LARGER } from '../experiments/jev/design-map-rerank-larger.mjs';
import { PATHS as GATE, QUESTION_SHA256 as GATE_QUESTION } from '../experiments/jev/design-map-brief-gate.mjs';

const PRICE = { model: PINNED_MODEL, input_usd_per_mtok: 0.042, output_usd_per_mtok: 0, as_of: '2026-10-08', source: 'test' };
const KEY = 'ts-test-secret-key-0123456789';
const cands = (n) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, text: `candidate ${i} text\n` }));
const ok = (body = answer({ relevance: 0.8 })) => ({ status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body) });
const status = (code, headers = {}) => ({ status: code, headers: { get: (h) => headers[h] ?? null }, text: async () => '{}' });
const budget = (over = {}) => createBudget({ maxRequests: 100, maxInputTokens: 1e6, maxUsd: 1, price: PRICE, ...over });
const live = (transport, over = {}) => createJevClient({ mode: 'live', apiKey: KEY, transport, budget: budget(), sleep: async () => {}, ...over });

test('one request per pair carries every rubric question, the pinned model and the source text only as state data', () => {
  const body = buildRequest({ query: 'q', candidate: { id: 's1', text: '$(rm -rf /) ../../etc/passwd' } });
  assert.equal(body.model, PINNED_MODEL);
  assert.deepEqual(Object.keys(body.questions), ['relevance', 'overlap', 'contrary', 'instruction_like']);
  assert.deepEqual(body.state, { query: 'q', candidate: { id: 's1', text: '$(rm -rf /) ../../etc/passwd' } });
  assert.equal(body.questions, QUESTIONS, 'question wording comes from the rubric, never from source text');
});

test('a valid response keeps raw probabilities apart from the provider confidence', () => {
  const v = validateResponse(answer({ relevance: 0.81, overlap: 'adjacent', confidence: 0.42 }));
  assert.equal(v.scores.relevance, 0.81);
  assert.deepEqual(v.scores.overlap, { label: 'adjacent', probabilities: { duplicate: 0.1, adjacent: 0.7, none: 0.1, uncertain: 0.1 }, provider_confidence: 0.42 });
  assert.equal(validateResponse(answer({ confidence: null })).scores.overlap.provider_confidence, null, 'absent confidence stays absent');
  assert.deepEqual(validateResponse(answer()).usage, { input_tokens: 100, output_tokens: 20 });
  assert.equal(validateResponse(answer({ usage: null })).usage, null);
});

test('out-of-set IDs, missing answers, invalid or non-finite probabilities and unexpected models are rejected', () => {
  const bad = (change, code) => { const b = answer(); change(b); assert.throws(() => validateResponse(b), (e) => e.code === code, code); };
  bad((b) => { b.model = 'jev-1.12'; }, 'unexpected-model');
  bad((b) => { b.model = 'jev-latest'; }, 'unexpected-model');
  bad((b) => { delete b.answers.contrary; }, 'missing-answer');
  bad((b) => { b.answers.close_duplicates = { type: 'noul', noul: 1 }; }, 'out-of-set-answer');
  bad((b) => { b.answers.overlap.choice = 'rm -rf /'; }, 'out-of-set-choice');
  bad((b) => { b.answers.overlap.probabilities.merge = 0; }, 'out-of-set-choice');
  bad((b) => { delete b.answers.overlap.probabilities.uncertain; }, 'missing-answer');
  bad((b) => { b.answers.relevance.noul = 1.2; }, 'invalid-probability');
  bad((b) => { b.answers.relevance.noul = -0.1; }, 'invalid-probability');
  bad((b) => { b.answers.relevance.noul = Number.NaN; }, 'invalid-probability');
  bad((b) => { b.answers.contrary.noul = Number.POSITIVE_INFINITY; }, 'invalid-probability');
  bad((b) => { b.answers.relevance.noul = '0.9'; }, 'invalid-probability');
  bad((b) => { b.answers.overlap.probabilities.none = 0.6; }, 'invalid-probability');
  bad((b) => { b.answers.overlap.confidence = 2; }, 'invalid-probability');
  bad((b) => { b.answers.relevance.type = 'choice'; }, 'malformed-response');
  bad((b) => { b.usage.input_tokens = -1; }, 'malformed-response');
  assert.throws(() => validateResponse(null), (e) => e.code === 'malformed-response');
});

test('replay keys bind model, rubric, query bytes and candidate bytes; a mismatched record is refused', (t) => {
  const base = { model: PINNED_MODEL, rubricSha256: RUBRIC_SHA256, querySha256: sha256('q'), candidateSha256: sha256('c') };
  const keys = new Set([replayKey(base), replayKey({ ...base, model: 'jev-1.12' }), replayKey({ ...base, rubricSha256: '0'.repeat(64) }), replayKey({ ...base, querySha256: sha256('q2') }), replayKey({ ...base, candidateSha256: sha256('c2') })]);
  assert.equal(keys.size, 5);
  const dir = mkdtempSync(join(tmpdir(), 'orbit-jev-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'r.json');
  writeReplay(file, [{ query: 'q', text: 'c', response: answer() }]);
  assert.equal(loadReplay(file).records.size, 1);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  data.records[0].candidate_sha256 = sha256('other');
  writeFileSync(file, JSON.stringify(data));
  assert.throws(() => loadReplay(file), /record key does not match/);
});

test('replay mode never calls a transport or fetch, and a miss or malformed record is unavailable, not invented', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-jev-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'r.json');
  const [a, b, c] = cands(3);
  writeReplay(file, [{ query: 'q', text: a.text, response: answer({ relevance: 0.9 }), latency_ms: 12 }, { query: 'q', text: b.text, response: answer({ model: 'jev-9' }) }]);
  let calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { calls++; throw new Error('no network'); };
  t.after(() => { globalThis.fetch = realFetch; });
  const client = createJevClient({ mode: 'replay', replay: loadReplay(file), transport: async () => { calls++; } });
  const r = await client.score('q', [a, b, c]);
  assert.equal(calls, 0);
  assert.equal(r.get('s0').status, 'ok'); assert.equal(r.get('s0').latency_ms, 12);
  assert.deepEqual(r.get('s1'), { status: 'unavailable', reason: 'malformed-replay:unexpected-model', attempts: 0 });
  assert.deepEqual(r.get('s2'), { status: 'unavailable', reason: 'replay-miss', attempts: 0 });
  assert.equal(client.ledger().requests_attempted, 0);
});

test('live mode without a key makes no call and marks every pair unavailable', async () => {
  let calls = 0;
  const client = createJevClient({ mode: 'live', apiKey: null, transport: async () => { calls++; return ok(); }, budget: budget() });
  const r = await client.score('q', cands(3));
  assert.equal(calls, 0);
  assert.deepEqual([...r.values()].map((x) => x.reason), ['missing-credentials', 'missing-credentials', 'missing-credentials']);
});

test('a live call posts to /v1/systemone with the bearer key, and records reported usage', async () => {
  const seen = [];
  const client = live(async (url, init) => { seen.push({ url, init }); return ok(); });
  const r = await client.score('q', cands(1));
  assert.equal(r.get('s0').status, 'ok');
  assert.equal(seen[0].url, ENDPOINT);
  assert.equal(seen[0].init.method, 'POST');
  assert.equal(seen[0].init.headers.authorization, `Bearer ${KEY}`);
  assert.ok(seen[0].init.signal, 'every request carries an abort signal for its timeout');
  const l = client.ledger();
  assert.equal(l.requests_attempted, 1); assert.equal(l.input_tokens_measured, 100);
  assert.equal(l.budget.tokens, 100, 'the reservation was replaced by reported usage');
});

test('aggregate request, token and USD ceilings stop before sending, and the rest fall back', async () => {
  let calls = 0;
  const transport = async () => { calls++; return ok(); };
  let client = live(transport, { budget: budget({ maxRequests: 3 }) });
  let r = await client.score('q', cands(5));
  assert.equal(calls, 3);
  assert.deepEqual([...r.values()].map((x) => x.reason ?? x.status).sort(), ['budget-exhausted', 'budget-exhausted', 'ok', 'ok', 'ok']);
  // A request's body bytes bound its input tokens: a token ceiling below one body sends nothing.
  calls = 0;
  client = live(transport, { budget: budget({ maxInputTokens: 50 }) });
  r = await client.score('q', cands(2));
  assert.equal(calls, 0); assert.equal(r.get('s0').reason, 'budget-exhausted');
  // USD: each request reserves its full input plus RESERVED_OUTPUT_TOKENS at the dated prices.
  const pricey = { ...PRICE, input_usd_per_mtok: 1000, output_usd_per_mtok: 1000 };
  const bytes = Buffer.byteLength(JSON.stringify(buildRequest({ query: 'q', candidate: cands(1)[0] })));
  const oneRequest = (bytes + RESERVED_OUTPUT_TOKENS) * 1000 / 1e6;
  calls = 0;
  client = live(async () => { calls++; return ok(answer({ usage: null })); }, { budget: createBudget({ maxRequests: 100, maxInputTokens: 1e6, maxUsd: oneRequest * 1.5, price: pricey }) });
  r = await client.score('q', cands(3));
  assert.equal(calls, 1, 'unknown usage keeps its reservation, so the second request no longer fits');
  assert.equal(client.ledger().budget.unmeasured_requests, 1);
});

test('retries count against the budget and are bounded at two attempts per pair', async () => {
  let calls = 0;
  const client = live(async () => { calls++; return calls === 1 ? status(500) : ok(); }, { concurrency: 1, budget: budget({ maxRequests: 2 }) });
  const r = await client.score('q', cands(2));
  assert.equal(r.get('s0').status, 'ok'); assert.equal(r.get('s0').attempts, 2);
  assert.equal(r.get('s1').reason, 'budget-exhausted', 'the retry used the second request');
  calls = 0;
  const failing = live(async () => { calls++; return status(503); }, { maxAttempts: 9 });
  const f = await failing.score('q', cands(1));
  assert.equal(calls, 2); assert.equal(f.get('s0').reason, 'http-503');
});

test('429 honors Retry-After, and exhaustion stops the run with every remaining pair unavailable', async () => {
  const sleeps = [];
  let calls = 0;
  let client = live(async () => { calls++; return calls === 1 ? status(429, { 'retry-after': '2' }) : ok(); }, { concurrency: 1, sleep: async (ms) => { sleeps.push(ms); } });
  let r = await client.score('q', cands(1));
  assert.equal(r.get('s0').status, 'ok');
  assert.ok(sleeps.some((ms) => ms >= 1990 && ms <= 2000), `slept ${sleeps}`);
  calls = 0;
  client = live(async () => { calls++; return status(429, { 'retry-after': '0' }); }, { concurrency: 1 });
  r = await client.score('q', cands(4));
  assert.equal(calls, 2, 'one pair, two attempts, then the run stops');
  assert.deepEqual([...r.values()].map((x) => x.reason), ['rate-limited', 'rate-limited', 'rate-limited', 'rate-limited']);
  calls = 0;
  client = live(async () => { calls++; return status(429, { 'retry-after': '600' }); });
  r = await client.score('q', cands(1));
  assert.equal(calls, 1, 'a wait beyond maxRetryAfterMs is not retried');
});

test('a worker paused by Retry-After does not send once another worker has stopped the run', async () => {
  const sent = [];
  const client = createJevClient({ mode: 'live', apiKey: KEY, budget: budget(), transport: async (url, init) => {
    const id = JSON.parse(init.body).state.candidate.id;
    sent.push(id);
    if (id === 's0') return status(429, { 'retry-after': '0.03' });
    return status(401);
  } });
  const r = await client.score('q', cands(2));
  assert.deepEqual(sent, ['s0', 's1'], 's0 woke after the 401 and did not retry');
  assert.equal(r.get('s0').reason, 'unauthorized');
});

test('usage reported beyond its reservation stops the run once a ceiling is crossed', async () => {
  let calls = 0;
  const client = live(async () => { calls++; return ok(answer({ usage: { input_tokens: 50000, output_tokens: 20 } })); }, { concurrency: 1, budget: budget({ maxInputTokens: 40000 }) });
  const r = await client.score('q', cands(3));
  assert.equal(calls, 1);
  assert.equal(r.get('s0').status, 'ok', 'the response that overshot is still evidence');
  assert.deepEqual([r.get('s1').reason, r.get('s2').reason], ['budget-exceeded', 'budget-exceeded']);
  assert.equal(client.ledger().budget.underestimated, 1);
});

test('a request that never answers times out, within the bounded attempts', async () => {
  let calls = 0;
  const client = createJevClient({ mode: 'live', apiKey: KEY, budget: budget(), timeoutMs: 20, sleep: async () => {}, transport: (url, init) => { calls++; return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted')))); } });
  const r = await client.score('q', cands(1));
  assert.equal(r.get('s0').reason, 'timeout'); assert.equal(calls, 2);
  const ignoring = createJevClient({ mode: 'live', apiKey: KEY, budget: budget(), timeoutMs: 20, maxAttempts: 1, transport: () => new Promise(() => {}) });
  assert.equal((await ignoring.score('q', cands(1))).get('s0').reason, 'timeout', 'a transport that ignores the signal still times out');
});

test('at most two requests are in flight whatever concurrency is asked for', async () => {
  const client = live(async () => { await new Promise((r) => setTimeout(r, 5)); return ok(); }, { concurrency: 8 });
  const r = await client.score('q', cands(6));
  assert.ok([...r.values()].every((x) => x.status === 'ok'));
  assert.equal(client.ledger().max_in_flight, 2);
});

test('the key never appears in results, ledgers or reasons, even when a transport error echoes it', async () => {
  const client = live(async () => { throw new Error(`connect failed for Bearer ${KEY}`); }, { maxAttempts: 1 });
  const r = await client.score('q', cands(1));
  const dump = JSON.stringify({ r: [...r.entries()], l: client.ledger() });
  assert.ok(!dump.includes(KEY));
  assert.equal(r.get('s0').reason, 'network-error');
  assert.equal(client.redact(`x ${KEY} y`), 'x [redacted] y');
});

test('401, a rejected request shape and an unexpected model stop the run instead of retrying every pair', async () => {
  for (const [res, reason] of [[status(401), 'unauthorized'], [status(422), 'rejected-422'], [ok(answer({ model: 'jev-1.14.0' })), 'unexpected-model']]) {
    let calls = 0;
    const client = live(async () => { calls++; return res; }, { concurrency: 1 });
    const r = await client.score('q', cands(3));
    assert.equal(calls, 1, reason);
    assert.deepEqual([...r.values()].map((x) => x.reason), [reason, reason, reason]);
  }
});

test('a malformed live response is unavailable for that pair and keeps its reservation', async () => {
  const client = live(async () => ({ status: 200, headers: { get: () => null }, text: async () => 'not json' }), { concurrency: 1 });
  const r = await client.score('q', cands(1));
  assert.equal(r.get('s0').reason, 'malformed-response');
  assert.equal(client.ledger().budget.unmeasured_requests, 1);
});

test('ceilings and prices are required, dated and inside the study limits', () => {
  assert.throws(() => createBudget({ maxRequests: 10, maxInputTokens: 10, price: PRICE }), /missing-ceiling: maxUsd/);
  assert.throws(() => createBudget({ maxRequests: HARD_CEILINGS.requests + 1, maxInputTokens: 10, maxUsd: 1, price: PRICE }), /ceiling-above-study-limit/);
  assert.throws(() => createBudget({ maxRequests: 10, maxInputTokens: 10, maxUsd: HARD_CEILINGS.usd + 0.01, price: PRICE }), /ceiling-above-study-limit/);
  assert.equal(priceFor({ models: [PRICE] }).input_usd_per_mtok, 0.042);
  assert.throws(() => priceFor({ models: [] }), /unknown-price/);
  assert.throws(() => priceFor({ models: [{ ...PRICE, as_of: undefined }] }), /unknown-price/);
  assert.throws(() => priceFor({ models: [{ ...PRICE, input_usd_per_mtok: Number.NaN }] }), /unknown-price/);
  const shipped = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'experiments', 'jev', 'prices.json'), 'utf8'));
  assert.equal(priceFor(shipped).as_of, '2026-10-08');
});

test('no experiment module can run a command or evaluate text: no child_process, eval or Function', () => {
  const dir = join(import.meta.dirname, '..', 'experiments', 'jev');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.mjs'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    assert.ok(!/child_process|\beval\s*\(|new Function\s*\(|\bimport\s*\(/.test(src), f);
  }
});

// BF-MW2WV8X0HS9R: the research clients in a session whose only egress is the proxy in HTTPS_PROXY. The CLI runs its
// live path with no injected transport, in a child whose host names never resolve.
const ROOT = join(import.meta.dirname, '..');
const LIVE_RETRIEVE = `
  import { main } from ${JSON.stringify(pathToFileURL(join(ROOT, 'experiments', 'jev', 'cli.mjs')).href)};
  process.exitCode = await main(['retrieve', '--query', 'cache', '--limit', '2', '--mode', 'live', '--allow-send', 'manifest',
    '--prices', ${JSON.stringify(join(ROOT, 'experiments', 'jev', 'prices.json'))},
    '--max-requests', '4', '--max-input-tokens', '100000', '--max-usd', '0.5', '--concurrency', '1']);
`;
// The first pair asked scores above the second: identical scores would read as uninformative.
const decisions = (t) => {
  let asked = 0;
  return proxyWorld(t, { hosts: [new URL(ENDPOINT).hostname], respond: () => ({ headers: { 'content-type': 'application/json' }, body: JSON.stringify(answer({ relevance: ++asked === 1 ? 0.9 : 0.2 })) }) });
};
async function liveRetrieve(w, proxyEnv) {
  const r = await runNode(LIVE_RETRIEVE, w.env({ TYPESAFE_API_KEY: KEY, ...proxyEnv }));
  assert.equal(r.status, 0, r.stderr);
  for (const secret of [KEY, PROXY_PASSWORD, basic(PROXY_USER, PROXY_PASSWORD)]) assert.ok(!(r.stdout + r.stderr).includes(secret), 'a secret was printed');
  return JSON.parse(r.stdout);
}

test('R1: with the proxy as the only egress, the CLI\'s own transport reaches the endpoint through it and is answered', async (t) => {
  const w = await decisions(t);
  const out = await liveRetrieve(w, { HTTPS_PROXY: w.url });
  assert.equal(out.jev.status, 'available', out.jev.unavailable_reason);
  assert.deepEqual(out.jev.ranking.map((s) => s.relevance), [0.9, 0.2]);
  const tunnel = [`${new URL(ENDPOINT).hostname}:443`, basic(PROXY_USER, PROXY_PASSWORD)];
  assert.deepEqual(w.connects.map((c) => [c.target, c.auth]), [tunnel, tunnel]);
  assert.equal(w.requests.length, 2);
  assert.equal(w.requests[0].url, new URL(ENDPOINT).pathname);
  assert.equal(w.requests[0].headers.authorization, `Bearer ${KEY}`);
  assert.equal(w.requests[0].headers['proxy-authorization'], undefined);
  assert.equal(JSON.parse(w.requests[0].body).model, PINNED_MODEL);
  assert.equal(out.usage.requests_attempted, 2);
});

test('R1: a proxy that refuses, or none where no name resolves, leaves the pair unavailable, with no secret printed', async (t) => {
  const w = await decisions(t);
  const unavailable = async (proxyEnv) => {
    const out = await liveRetrieve(w, proxyEnv);
    assert.equal(out.jev.status, 'unavailable');
    assert.match(out.jev.unavailable_reason, /^network-error/);
  };
  await unavailable({});
  await unavailable({ HTTPS_PROXY: w.url, NO_PROXY: new URL(ENDPOINT).hostname });
  assert.equal(w.connects.length, 0, 'no proxy for the URL: the request never asks one');
  await unavailable({ HTTPS_PROXY: w.urlWith('wrong-fixture-password') });
  assert.ok(w.connects.length > 0, 'the refusal came from the proxy');
  assert.equal(w.requests.length, 0);
});

test('R1: the studies\' recorded digests and replay keys still hold: the change is the transport alone', () => {
  const rerank = '5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b';
  const gate = 'e29041e8bb1bd69d7d4e1c14e876e5dc9a76d606959f3bd57e09c8f7e9374112';
  assert.deepEqual([RERANK_QUESTION, GATE_QUESTION], [rerank, gate]);
  for (const [paths, question] of [[RERANK, rerank], [FRESH, rerank], [LARGER, rerank], [GATE, gate]]) {
    assert.equal(JSON.parse(readFileSync(join(ROOT, paths.results), 'utf8')).question.sha256, question, paths.results);
    const { records } = JSON.parse(readFileSync(join(ROOT, paths.replay), 'utf8'));
    assert.ok(records.length > 0, paths.replay);
    for (const r of records) {
      assert.equal(r.rubric_sha256, question, paths.replay);
      assert.equal(r.key, replayKey({ model: r.model, rubricSha256: r.rubric_sha256, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 }), paths.replay);
    }
  }
});

test('R1: no research client defaults to Node\'s fetch; each takes lib/proxy-fetch.mjs\'s transport', () => {
  const sites = { 'experiments/jev/cli.mjs': 2, 'experiments/jev/design-map-brief-gate.mjs': 1, 'experiments/jev/design-map-rerank.mjs': 1,
    'experiments/jev/design-map-rerank-fresh.mjs': 1, 'experiments/jev/design-map-rerank-larger.mjs': 1, 'docs/research/design-map-depth/audit.mjs': 1 };
  for (const [file, count] of Object.entries(sites)) {
    const src = readFileSync(join(ROOT, file), 'utf8');
    assert.ok(!src.includes('globalThis.fetch'), `${file} still names Node's fetch`);
    assert.match(src, /import \{ ?proxyFetch ?\} from '(\.\.\/)+lib\/proxy-fetch\.mjs';/, file);
    assert.equal(src.match(/\bproxyFetch\b/g).length, count + 1, `${file}: the import and each default`);
  }
});
