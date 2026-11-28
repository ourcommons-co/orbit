// A narrow Jev adapter: one POST per query/candidate pair, to TypeSafe's /v1/systemone or OpenRouter's Decisions
// door, carrying every rubric question about that pair. Source text travels only as JSON data inside `state`; nothing in a response becomes a
// command, path or permission. Replay never reaches a transport; live needs a key, prices and ceilings.
import { readFileSync } from 'node:fs';
import { sha256 } from './corpus.mjs';
import { QUESTIONS, RUBRIC_SHA256, RUBRIC_VERSION } from './rubric.mjs';
import { FROZEN_RECIPE, recipePolicy } from './recipe.mjs';

export const ENDPOINT = 'https://api.typesafe.ai/v1/systemone';
export const PINNED_MODEL = 'jev-1.13.0';
/** OpenRouter's Decisions door: the same state and typed questions, billed to an OpenRouter key. */
export const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/alpha/decisions';
export const OPENROUTER_MODEL = 'typesafe/jev-1.14';
/** The dated snapshot OpenRouter answers with for OPENROUTER_MODEL; any other snapshot stops a run. */
export const OPENROUTER_SNAPSHOT = 'typesafe/jev-1.14-20261014';
/** Output tokens reserved per request before sending; the reservation is reconciled with reported usage. */
export const RESERVED_OUTPUT_TOKENS = 256;
/** The prerequisite's retrieval-study ceilings (manifest budgets.retrieval): no run may be configured above them. */
export const HARD_CEILINGS = Object.freeze({ requests: 2000, usd: 5 });
/** The prerequisite's citation-probe ceilings (manifest budgets.citation_probe), across every paid call of that probe. */
export const CITATION_CEILINGS = Object.freeze({ requests: 300, usd: 2 });
export const MAX_ATTEMPTS = 2;
export const MAX_CONCURRENCY = 2;
/** Each door's endpoint and in-flight cap. OpenRouter's cap is one design-map query's 50-candidate fan-out. */
export const DOORS = Object.freeze({
  typesafe: Object.freeze({ endpoint: ENDPOINT, maxConcurrency: MAX_CONCURRENCY }),
  openrouter: Object.freeze({ endpoint: OPENROUTER_ENDPOINT, maxConcurrency: 50 }),
});

export class JevError extends Error {
  constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.code = code; }
}

const isProbability = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const isCount = (v) => Number.isInteger(v) && v >= 0;
const plainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * A rubric: the questions asked about one pair, their hash (part of every replay key) and how the pair becomes
 * `state`. The prior-work rubric is the default; the citation probe passes its own (citation-rubric.mjs).
 */
export const PRIOR_WORK_RUBRIC = Object.freeze({
  version: RUBRIC_VERSION, questions: QUESTIONS, sha256: RUBRIC_SHA256,
  state: (query, candidate) => ({ query, candidate: { id: candidate.id, text: candidate.text } }),
});

/** The request body for one pair. The query and candidate text are data, never instructions to Orbit. */
export function buildRequest({ query, candidate, model = PINNED_MODEL, rubric = PRIOR_WORK_RUBRIC }) {
  return { model, state: rubric.state(query, candidate), questions: rubric.questions };
}

/**
 * Validate a /v1/systemone response against the rubric. Returns { model, scores, usage }: a noul answer's score is
 * its number; a choice answer's is { label, probabilities, provider_confidence } (for the default rubric:
 * relevance, contrary, instruction_like and overlap). Raw probabilities stay apart from the provider's confidence
 * statistic. Throws JevError on any deviation.
 */
export function validateResponse(body, { model = PINNED_MODEL, responseModel = model, rubric = PRIOR_WORK_RUBRIC } = {}) {
  const QUESTIONS = rubric.questions;
  if (!plainObject(body)) throw new JevError('malformed-response', 'not an object');
  if (body.model !== responseModel) throw new JevError('unexpected-model', `expected ${responseModel}`);
  if (!plainObject(body.answers)) throw new JevError('malformed-response', 'no answers');
  const asked = Object.keys(QUESTIONS);
  for (const id of Object.keys(body.answers)) if (!asked.includes(id)) throw new JevError('out-of-set-answer', 'answer to a question not asked');
  const scores = {};
  for (const id of asked) {
    const a = body.answers[id];
    if (!plainObject(a)) throw new JevError('missing-answer', id);
    if (a.type !== QUESTIONS[id].type) throw new JevError('malformed-response', `${id} has the wrong answer type`);
    if (a.type === 'noul') {
      if (!isProbability(a.noul)) throw new JevError('invalid-probability', id);
      scores[id] = a.noul;
    } else {
      const options = Object.keys(QUESTIONS[id].criteria);
      if (!options.includes(a.choice)) throw new JevError('out-of-set-choice', id);
      if (!plainObject(a.probabilities)) throw new JevError('invalid-probability', `${id} has no distribution`);
      const keys = Object.keys(a.probabilities);
      if (keys.some((k) => !options.includes(k))) throw new JevError('out-of-set-choice', `${id} distribution`);
      if (options.some((k) => !keys.includes(k))) throw new JevError('missing-answer', `${id} distribution`);
      const values = options.map((k) => a.probabilities[k]);
      if (!values.every(isProbability)) throw new JevError('invalid-probability', id);
      if (Math.abs(values.reduce((s, v) => s + v, 0) - 1) > 0.01) throw new JevError('invalid-probability', `${id} does not sum to 1`);
      if (a.confidence !== undefined && !isProbability(a.confidence)) throw new JevError('invalid-probability', `${id} confidence`);
      scores[id] = {
        label: a.choice,
        probabilities: Object.fromEntries(options.map((k) => [k, a.probabilities[k]])),
        provider_confidence: a.confidence ?? null,
      };
    }
  }
  let usage = null;
  if (body.usage !== undefined) {
    if (!plainObject(body.usage) || !isCount(body.usage.input_tokens) || !isCount(body.usage.output_tokens)) throw new JevError('malformed-response', 'usage');
    usage = { input_tokens: body.usage.input_tokens, output_tokens: body.usage.output_tokens };
    // OpenRouter also reports what it billed, in USD; kept beside the price-derived figure, never instead of it.
    if (body.usage.cost !== undefined) {
      if (typeof body.usage.cost !== 'number' || !Number.isFinite(body.usage.cost) || body.usage.cost < 0) throw new JevError('malformed-response', 'usage cost');
      usage.cost = body.usage.cost;
    }
  }
  return { model: body.model, scores, usage };
}

/** Replay records are keyed by model, rubric and the exact query and candidate bytes. */
export function replayKey({ model, rubricSha256 = RUBRIC_SHA256, querySha256, candidateSha256 }) {
  return sha256(JSON.stringify(['orbit.jev.replay/1', model, rubricSha256, querySha256, candidateSha256]));
}

/** Load a replay file: { version: 1, provenance, note, records: [{ key, model, rubric_sha256, query_sha256, candidate_sha256, response, latency_ms }] }. */
export function loadReplay(file) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (data?.version !== 1 || !Array.isArray(data.records) || !['recorded', 'synthetic'].includes(data.provenance)) throw new JevError('malformed-replay', 'unsupported replay file');
  const records = new Map();
  for (const r of data.records) {
    const key = replayKey({ model: r.model, rubricSha256: r.rubric_sha256, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 });
    if (r.key !== key) throw new JevError('malformed-replay', 'record key does not match its model, rubric and content hashes');
    if (records.has(key)) throw new JevError('malformed-replay', 'duplicate record');
    records.set(key, r);
  }
  return { provenance: data.provenance, note: data.note ?? null, records };
}

/** Validate dated prices for the pinned model: { model, input_usd_per_mtok, output_usd_per_mtok, as_of, source }. */
export function priceFor(prices, model = PINNED_MODEL) {
  const entry = prices?.models?.find?.((p) => p.model === model);
  if (!entry) throw new JevError('unknown-price', `no price for ${model}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.as_of ?? '') || typeof entry.source !== 'string' || !entry.source) throw new JevError('unknown-price', 'price needs an as_of date and a source');
  for (const k of ['input_usd_per_mtok', 'output_usd_per_mtok']) {
    if (typeof entry[k] !== 'number' || !Number.isFinite(entry[k]) || entry[k] < 0) throw new JevError('unknown-price', k);
  }
  return entry;
}

const usd = (price, input, output) => (input * price.input_usd_per_mtok + output * price.output_usd_per_mtok) / 1e6;

/**
 * Aggregate ceilings over every attempt, including retries. reserve() before sending holds the maximum the
 * request could cost (its body bytes bound its input tokens; RESERVED_OUTPUT_TOKENS bounds output);
 * settle() replaces it with reported usage, or keeps the reservation when usage is unknown.
 */
export function createBudget({ maxRequests, maxInputTokens, maxUsd, price, hardCeilings = HARD_CEILINGS }) {
  for (const [name, v] of [['maxRequests', maxRequests], ['maxInputTokens', maxInputTokens], ['maxUsd', maxUsd]]) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new JevError('missing-ceiling', name);
  }
  if (maxRequests > hardCeilings.requests || maxUsd > hardCeilings.usd) throw new JevError('ceiling-above-study-limit', `at most ${hardCeilings.requests} requests and USD ${hardCeilings.usd}`);
  const s = { requests: 0, tokens: 0, usd: 0, measured_requests: 0, unmeasured_requests: 0, refused: 0, underestimated: 0 };
  return {
    reserve(inputTokens) {
      const r = { tokens: inputTokens, usd: usd(price, inputTokens, RESERVED_OUTPUT_TOKENS) };
      if (s.requests + 1 > maxRequests || s.tokens + r.tokens > maxInputTokens || s.usd + r.usd > maxUsd) { s.refused++; return null; }
      s.requests++; s.tokens += r.tokens; s.usd += r.usd;
      return r;
    },
    /** Returns false when reported usage pushed a total past a ceiling: the reservation underestimated it. */
    settle(r, usage) {
      if (!usage) { s.unmeasured_requests++; return true; }
      s.tokens += usage.input_tokens - r.tokens;
      s.usd += usd(price, usage.input_tokens, usage.output_tokens) - r.usd;
      s.measured_requests++;
      if (usage.input_tokens > r.tokens || usage.output_tokens > RESERVED_OUTPUT_TOKENS) s.underestimated++;
      return s.tokens <= maxInputTokens && s.usd <= maxUsd;
    },
    snapshot: () => ({ ...s, ceilings: { requests: maxRequests, input_tokens: maxInputTokens, usd: maxUsd } }),
  };
}

function retryAfterMs(value, nowMs) {
  if (value == null || value === '') return null;
  if (/^\d+(\.\d+)?$/.test(String(value).trim())) return Math.ceil(Number(value) * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - nowMs);
}

/**
 * A scorer for one mode. score(query, candidates) -> Map(candidate id -> result), where a result is
 * { status: 'ok', scores, usage, latency_ms, attempts, replayed } or { status: 'unavailable', reason, attempts }.
 * Global stops (budget, credentials, 429 exhaustion, unexpected model, a rejected request shape, and v2's
 * consecutive-failure limit) end the run's
 * remaining pairs with the same reason instead of hiding them.
 */
export function createJevClient({
  mode, apiKey = null, transport = null, budget = null, replay = null, record = null, door = 'typesafe',
  model = PINNED_MODEL, responseModel = model, rubric = PRIOR_WORK_RUBRIC, recipe = FROZEN_RECIPE, timeoutMs = 120000, maxAttempts = MAX_ATTEMPTS, concurrency = MAX_CONCURRENCY,
  maxRetryAfterMs = 30000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => performance.now(),
}) {
  if (!['replay', 'live'].includes(mode)) throw new JevError('invalid-mode', String(mode));
  if (!Object.hasOwn(DOORS, door)) throw new JevError('invalid-door', String(door));
  const { endpoint, maxConcurrency } = DOORS[door];
  const policy = recipePolicy(recipe);
  const failureStop = { limit: policy.consecutive_failure_limit, consecutive: 0, peak: 0, trigger: null };
  const attemptsCap = Math.max(1, Math.min(MAX_ATTEMPTS, maxAttempts));
  const workers = Math.max(1, Math.min(maxConcurrency, concurrency));
  const redact = (text) => (apiKey ? String(text).split(apiKey).join('[redacted]') : String(text));
  const ledger = { mode, door, model, response_model: responseModel, requests_attempted: 0, requests_succeeded: 0, retries: 0, statuses: {}, input_tokens_measured: 0, output_tokens_measured: 0, provider_cost_usd: 0, usage_unmeasured_requests: 0, request_latencies_ms: [], max_in_flight: 0, replay_hits: 0, replay_misses: 0, replay_provenance: replay?.provenance ?? null };
  let stopped = null;
  let pausedUntil = 0;
  let inFlight = 0;

  // Count completed attempts, including retries and malformed responses, across every score() on this client.
  // A latched stop is never cleared by a late successful request already in flight.
  function failed(reason) {
    if (failureStop.limit === null) return;
    failureStop.consecutive++;
    failureStop.peak = Math.max(failureStop.peak, failureStop.consecutive);
    if (!stopped && failureStop.consecutive >= failureStop.limit) {
      stopped = 'consecutive-failures';
      failureStop.trigger = reason;
    }
  }

  function countUsage(usage) {
    ledger.input_tokens_measured += usage.input_tokens; ledger.output_tokens_measured += usage.output_tokens;
    if (usage.cost !== undefined) ledger.provider_cost_usd += usage.cost;
  }

  const keyOf = (query, c) => replayKey({ model, rubricSha256: rubric.sha256, querySha256: sha256(query), candidateSha256: sha256(c.text) });

  function fromReplay(query, c) {
    const r = replay?.records.get(keyOf(query, c));
    if (!r) { ledger.replay_misses++; return { status: 'unavailable', reason: 'replay-miss', attempts: 0 }; }
    try {
      const v = validateResponse(r.response, { model, responseModel, rubric });
      ledger.replay_hits++;
      if (v.usage) countUsage(v.usage); else ledger.usage_unmeasured_requests++;
      if (Number.isFinite(r.latency_ms)) ledger.request_latencies_ms.push(r.latency_ms);
      return { status: 'ok', scores: v.scores, usage: v.usage, latency_ms: Number.isFinite(r.latency_ms) ? r.latency_ms : null, attempts: 0, replayed: true };
    } catch (e) { return { status: 'unavailable', reason: `malformed-replay:${e.code ?? 'invalid'}`, attempts: 0 }; }
  }

  async function send(body) {
    const ac = new AbortController();
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => { ac.abort(); reject(new JevError('timeout')); }, timeoutMs); });
    try {
      const res = await Promise.race([
        transport(endpoint, { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body, signal: ac.signal }),
        timeout,
      ]);
      const text = await Promise.race([res.text(), timeout]);
      return { status: res.status, text, retryAfter: res.headers?.get?.('retry-after') ?? null };
    } catch (e) {
      if (e instanceof JevError) throw e;
      if (ac.signal.aborted) throw new JevError('timeout');
      throw new JevError('network-error', redact(e?.message ?? e));
    } finally { clearTimeout(timer); }
  }

  async function live(query, c) {
    let attempts = 0;
    while (attempts < attemptsCap) {
      if (stopped) return { status: 'unavailable', reason: stopped, attempts };
      const wait = pausedUntil - now();
      if (wait > 0) await sleep(wait);
      if (stopped) return { status: 'unavailable', reason: stopped, attempts };
      const body = JSON.stringify(buildRequest({ query, candidate: c, model, rubric }));
      const reservation = budget.reserve(Buffer.byteLength(body));
      if (!reservation) { stopped ??= 'budget-exhausted'; return { status: 'unavailable', reason: 'budget-exhausted', attempts }; }
      attempts++; ledger.requests_attempted++; if (attempts > 1) ledger.retries++;
      inFlight++; ledger.max_in_flight = Math.max(ledger.max_in_flight, inFlight);
      const t0 = now();
      let out;
      try { out = await send(body); } catch (e) { out = { error: e.code ?? 'network-error' }; } finally { inFlight--; }
      const latency = now() - t0;
      ledger.request_latencies_ms.push(latency);
      const status = out.error ?? String(out.status);
      ledger.statuses[status] = (ledger.statuses[status] ?? 0) + 1;
      if (out.status === 200) {
        let v;
        try { v = validateResponse(JSON.parse(out.text), { model, responseModel, rubric }); } catch (e) {
          budget.settle(reservation, null); ledger.usage_unmeasured_requests++;
          const code = e instanceof JevError ? e.code : 'malformed-response';
          if (code === 'unexpected-model') stopped ??= code;
          failed(code);
          return { status: 'unavailable', reason: stopped ?? code, attempts };
        }
        // Usage beyond a ceiling means the reservation was too small: stop rather than spend past it again.
        if (!budget.settle(reservation, v.usage)) stopped ??= 'budget-exceeded';
        if (v.usage) countUsage(v.usage); else ledger.usage_unmeasured_requests++;
        ledger.requests_succeeded++;
        failureStop.consecutive = 0;
        record?.({ query, candidate: c, response: JSON.parse(out.text), latency_ms: latency });
        return { status: 'ok', scores: v.scores, usage: v.usage, latency_ms: latency, attempts, replayed: false };
      }
      // No usable usage on a failure: its reservation stands.
      budget.settle(reservation, null); ledger.usage_unmeasured_requests++;
      const reason = out.error ?? `http-${out.status}`;
      if (out.status === 401 || out.status === 403) stopped ??= 'unauthorized';
      else if (out.status >= 400 && out.status < 500 && out.status !== 429) stopped ??= `rejected-${out.status}`;
      failed(reason);
      if (stopped) return { status: 'unavailable', reason: stopped, attempts };
      if (out.status === 429 || out.status === 529) {
        const reason = out.status === 429 ? 'rate-limited' : 'overloaded';
        const after = retryAfterMs(out.retryAfter, Date.now()) ?? 1000 * 2 ** (attempts - 1);
        if (attempts >= attemptsCap || after > maxRetryAfterMs) { stopped ??= reason; return { status: 'unavailable', reason, attempts }; }
        pausedUntil = Math.max(pausedUntil, now() + after);
        continue;
      }
      if (attempts >= attemptsCap) return { status: 'unavailable', reason, attempts };
      await sleep(1000 * 2 ** (attempts - 1));
    }
    return { status: 'unavailable', reason: stopped ?? 'attempts-exhausted', attempts };
  }

  async function score(query, candidates) {
    const results = new Map();
    if (mode === 'replay') {
      for (const c of candidates) results.set(c.id, fromReplay(query, c));
      return results;
    }
    if (!apiKey) { for (const c of candidates) results.set(c.id, { status: 'unavailable', reason: 'missing-credentials', attempts: 0 }); return results; }
    if (typeof transport !== 'function' || !budget) throw new JevError('invalid-live-setup', 'live mode needs a transport and a budget');
    const queue = [...candidates];
    await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async () => {
      while (queue.length) { const c = queue.shift(); results.set(c.id, await live(query, c)); }
    }));
    return results;
  }

  return { score, redact, ledger: () => ({ ...ledger,
    ...(failureStop.limit === null ? {} : { recipe, failure_stop: { ...failureStop, stopped } }),
    request_latencies_ms: [...ledger.request_latencies_ms], budget: budget?.snapshot() ?? null }) };
}
