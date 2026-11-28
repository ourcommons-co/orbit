#!/usr/bin/env node
// Jev 1.14 as a design-map reranker arm (T-MVQBNLWO24T9): one pre-registered Noul question per pair over the frozen
// fused top-50 candidates of the 300 development questions, through OpenRouter's Decisions door. With no arguments
// it recomputes every reported figure from the committed results and replay, without network or the map; --live
// sends, and needs the frozen map and OPENROUTER_API_KEY. Research only: production retrieval is unchanged.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { sha256 } from './corpus.mjs';
import { HARDENED_RECIPE } from './recipe.mjs';
import { proxyFetch } from '../../lib/proxy-fetch.mjs';
import {
  createBudget, createJevClient, priceFor, replayKey, validateResponse,
  DOORS, OPENROUTER_MODEL, OPENROUTER_SNAPSHOT,
} from './typesafe.mjs';
import { readMap, mapHash } from '../../ops/design_map.mjs';
import { rerankCandidates } from '../../ops/design_map_rerank.mjs';
import { percentile } from '../../docs/research/design-map-dev/compare-models.mjs';
import { chooseInput } from '../../docs/research/design-map-dev/compare-rerank-inputs.mjs';

const root = new URL('../../', import.meta.url);
export const PATHS = Object.freeze({
  queries: 'docs/research/design-map-dev/queries.json',
  host: 'docs/research/design-map-dev/results-rerank-inputs.json',
  prices: 'experiments/jev/prices.json',
  results: 'experiments/jev/results/design-map-rerank.json',
  replay: 'experiments/jev/replay/design-map-rerank.json',
});
export const KEY_ENV = 'OPENROUTER_API_KEY';
export const CONCURRENCY = 50;
export const CEILINGS = Object.freeze({ requests: 20000, usd: 5 });
/** A token ceiling the USD ceiling already implies at the listed price; the budget needs one of each. */
export const MAX_INPUT_TOKENS = 100_000_000;
export const WINDOW = 50;

// Pre-registered in docs/research/design-map-jev-rerank.md before any run. Changing a word changes the sha256,
// which is part of every replay key: the committed replay then no longer answers.
export const RUBRIC_VERSION = 'design-map-rerank/1';
export const QUESTIONS = Object.freeze({
  relevant: {
    type: 'noul',
    instructions: 'The state holds a developer\'s question and one candidate entry from a catalog of software design guidance. Does this entry give the guidance that answers the question?',
    criteria: {
      true: 'The entry\'s advice directly answers what the question asks, even when it uses different words.',
      false: 'The entry is only on a related topic, answers a different question, or does not bear on the question.',
    },
  },
});
/** The candidate is the five-field passage of the host's current-full arm, joined with newlines. */
export const STATE_SHAPE = '{ query: <question>, candidate: title\\ndirective\\nproblem\\napplies_when\\ndoes_not_apply_when }';
export const QUESTION_SHA256 = sha256(JSON.stringify({ version: RUBRIC_VERSION, questions: QUESTIONS, state: STATE_SHAPE }));
export const DESIGN_MAP_RUBRIC = Object.freeze({
  version: RUBRIC_VERSION, questions: QUESTIONS, sha256: QUESTION_SHA256,
  state: (query, candidate) => ({ query, candidate: candidate.text }),
});

/** The same passage the host's current-full MiniLM arm scores. */
export const passage = (e) => [e.title, e.directive, e.problem, e.applies_when, e.does_not_apply_when].join('\n');

/**
 * Sort one query's window by Noul, descending, with the production rerank sort: ties keep fused order, and an
 * unscored pair sorts below every scored one. A target outside the window keeps its fused rank (or null).
 */
export function rankWindow({ candidates, scores, target, fusedRank }) {
  if (candidates.length !== scores.length) throw new Error('one score per candidate');
  const ranked = rerankCandidates(candidates.map((code) => ({ code })), scores.map((s) => s ?? -1)).map((e) => e.code);
  const at = ranked.indexOf(target);
  return { rank: at >= 0 ? at + 1 : fusedRank, top10: ranked.slice(0, 10) };
}

export const summarize = (rows) => ({
  hit10: rows.filter((q) => q.rank !== null && q.rank <= 10).length / rows.length,
  mrr: rows.reduce((sum, q) => sum + (q.rank === null ? 0 : 1 / q.rank), 0) / rows.length,
});

const latency = (rows) => ({ p50: percentile(rows.map((q) => q.milliseconds), 0.5), p95: percentile(rows.map((q) => q.milliseconds), 0.95) });

/**
 * The registered rule over the host's three measured arms and this one: chooseInput is the host runner's own
 * function. Jev is adopted only when the rule selects it from a complete run.
 */
export function decide(host, jev, { complete }) {
  const arms = [...host.arms.map((a) => ({ id: a.id, overall: summarize(a.per_query), latency_ms: latency(a.per_query) })),
    { id: 'jev', overall: jev.overall, latency_ms: jev.latency_ms }];
  const best = Math.max(...arms.map((a) => a.overall.mrr));
  const selected = chooseInput(arms);
  const verdict = !complete ? 'inconclusive' : selected === 'jev' ? 'adopt' : 'keep MiniLM';
  return { arms, best_mrr: best, best_arm: arms.find((a) => a.overall.mrr === best).id, selected, verdict };
}

const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const bytesOf = (path) => readFileSync(new URL(path, root));

/** Read the committed inputs and check they are the ones the host comparison measured. */
export function loadInputs() {
  const queryBytes = bytesOf(PATHS.queries), set = JSON.parse(queryBytes);
  const hostBytes = bytesOf(PATHS.host), host = JSON.parse(hostBytes);
  if (host.queries_sha256 !== sha256(queryBytes)) throw new Error('host comparison measured a different question set');
  if (host.map_hash !== set.map_hash) throw new Error('host comparison measured a different map');
  const none = host.arms.find((a) => a.id === 'none');
  none.per_query.forEach((q, i) => {
    if (q.id !== set.queries[i].id || q.target !== set.queries[i].target) throw new Error(`host row ${i} is not question ${set.queries[i].id}`);
    if (q.candidates.length !== WINDOW) throw new Error(`host row ${q.id} has no top-${WINDOW} window`);
  });
  return { set, host, none, queries_sha256: sha256(queryBytes), host_sha256: sha256(hostBytes) };
}

/** One query's row from its scores, with the host's first stage added to the measured fan-out. */
export function queryRow(q, hostRow, scores, unavailable, jevMs) {
  const { rank, top10 } = rankWindow({ candidates: hostRow.candidates, scores, target: q.target, fusedRank: hostRow.fused.rank });
  return { id: q.id, target: q.target, query_sha256: sha256(q.question), candidates: hostRow.candidates, scores, unavailable,
    rank, top10, first_stage_ms: hostRow.first_stage_ms, jev_ms: jevMs, milliseconds: hostRow.first_stage_ms + jevMs };
}

const rr = (rank) => (rank === null ? 0 : 1 / rank);
const hit = (rank, k) => rank !== null && rank <= k;

/**
 * Paired against one host arm on the same questions: hit@10 gained and lost, and the mean reciprocal-rank
 * difference with a seeded percentile bootstrap (2,000 resamples). Descriptive: the registered rule decides.
 */
export function paired(rows, hostRows, { resamples = 2000, seed = 20261028 } = {}) {
  const d = rows.map((q, i) => rr(q.rank) - rr(hostRows[i].rank));
  let state = seed;
  const next = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
  const means = Array.from({ length: resamples }, () => {
    let total = 0;
    for (let j = 0; j < d.length; j++) total += d[Math.floor(next() * d.length)];
    return total / d.length;
  }).sort((x, y) => x - y);
  return { hit10_gained: rows.filter((q, i) => hit(q.rank, 10) && !hit(hostRows[i].rank, 10)).length,
    hit10_lost: rows.filter((q, i) => !hit(q.rank, 10) && hit(hostRows[i].rank, 10)).length,
    mrr_difference: d.reduce((x, y) => x + y, 0) / d.length,
    mrr_difference_95: [means[Math.floor(resamples * 0.025)], means[Math.ceil(resamples * 0.975) - 1]] };
}

/** Everything the report states, from per-query rows and the replay records. */
export function figures(rows, records, host, price) {
  const sum = (f) => records.reduce((s, r) => s + f(r), 0);
  const input = sum((r) => r.response.usage.input_tokens), output = sum((r) => r.response.usage.output_tokens);
  const requestMs = records.map((r) => r.latency_ms);
  const jev = { queries: rows.length, overall: summarize(rows), latency_ms: latency(rows),
    fan_out_ms: { p50: percentile(rows.map((q) => q.jev_ms), 0.5), p95: percentile(rows.map((q) => q.jev_ms), 0.95) },
    request_ms: { p50: percentile(requestMs, 0.5), p95: percentile(requestMs, 0.95) },
    scored_pairs: rows.reduce((s, q) => s + q.scores.filter((v) => v !== null).length, 0),
    input_tokens: input, output_tokens: output,
    provider_cost_usd: Number(sum((r) => r.response.usage.cost ?? 0).toFixed(8)),
    price_usd: Number(((input * price.input_usd_per_mtok + output * price.output_usd_per_mtok) / 1e6).toFixed(8)) };
  const window = rows.filter((q) => q.candidates.includes(q.target));
  const shape = { targets_in_window: window.length, hit1: Object.fromEntries([...host.arms.map((a) => [a.id, a.per_query]), ['jev', rows]]
      .map(([id, r]) => [id, r.filter((q) => q.rank === 1).length])),
    target_tied: window.filter((q) => q.scores.filter((v) => v === q.scores[q.candidates.indexOf(q.target)]).length > 1).length,
    distinct_scores: new Set(rows.flatMap((q) => q.scores)).size,
    paired: Object.fromEntries(host.arms.map((a) => [a.id, paired(rows, a.per_query)])) };
  return { fused_recall: host.fused_recall, jev, shape };
}

/**
 * Recompute from the committed files: each stored Noul from its replay record (validated against the pinned
 * snapshot and the pre-registered question), each rank, every metric and the verdict. Throws on any drift.
 */
export function recompute({ results = json(PATHS.results), replay = json(PATHS.replay), inputs = loadInputs(), prices = json(PATHS.prices) } = {}) {
  const { set, host, none } = inputs;
  if (results.question.sha256 !== QUESTION_SHA256) throw new Error('results were scored with a different question');
  if (sha256(JSON.stringify({ version: results.question.version, questions: results.question.questions, state: results.question.state_shape })) !== QUESTION_SHA256) throw new Error('recorded question text does not hash to its sha256');
  if (results.queries_sha256 !== inputs.queries_sha256 || results.host_sha256 !== inputs.host_sha256) throw new Error('results name other inputs');
  if (results.model !== OPENROUTER_MODEL || results.response_model !== OPENROUTER_SNAPSHOT) throw new Error('results name another model');
  const records = new Map();
  for (const r of replay.records) {
    if (r.rubric_sha256 !== QUESTION_SHA256 || r.model !== OPENROUTER_MODEL) throw new Error('replay record for another question or model');
    if (r.key !== replayKey({ model: r.model, rubricSha256: r.rubric_sha256, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 })) throw new Error('replay key mismatch');
    if (records.has(r.key)) throw new Error('duplicate replay record');
    records.set(r.key, r);
  }
  const used = [];
  const rows = results.per_query.map((stored, i) => {
    const q = set.queries[i], hostRow = none.per_query[i];
    if (stored.id !== q.id || stored.query_sha256 !== sha256(q.question)) throw new Error(`row ${i} is not question ${q.id}`);
    const scores = hostRow.candidates.map((code) => {
      const key = replayKey({ model: OPENROUTER_MODEL, rubricSha256: QUESTION_SHA256, querySha256: stored.query_sha256, candidateSha256: results.candidate_sha256[code] });
      const r = records.get(key);
      if (!r) return null;
      used.push(r);
      return validateResponse(r.response, { model: OPENROUTER_MODEL, responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC }).scores.relevant;
    });
    return queryRow(q, hostRow, scores, stored.unavailable, stored.jev_ms);
  });
  if (used.length !== records.size) throw new Error('replay holds records no query used');
  const price = priceFor(prices, OPENROUTER_MODEL);
  const out = figures(rows, used, host, price);
  const decision = decide(host, out.jev, { complete: rows.length === set.queries.length && results.stop === null });
  return { rows, ...out, decision };
}

/** With the frozen map at hand, check every recorded candidate hash is that entry's passage. */
export function checkMap(dir, results, set) {
  const map = readMap(dir);
  if (mapHash(map.files) !== set.map_hash) throw new Error('not the frozen map');
  const byCode = new Map(map.entries.map((e) => [e.code, e]));
  for (const [code, digest] of Object.entries(results.candidate_sha256)) if (sha256(passage(byCode.get(code))) !== digest) throw new Error(`candidate ${code} changed`);
}

function writeJson(path, value) {
  const file = fileURLToPath(new URL(path, root));
  writeFileSync(file + '.tmp', JSON.stringify(value) + '\n');
  renameSync(file + '.tmp', file);
}

/** The live run: queries in manifest order, one at a time, each query's 50 pairs in flight together. */
export async function runLive({ mapDir, env = process.env, transport = proxyFetch, log = (s) => process.stderr.write(s + '\n'), limit = Infinity, out = PATHS }) {
  const apiKey = env[KEY_ENV];
  if (!apiKey) throw new Error(`${KEY_ENV} is not set`);
  const inputs = loadInputs(), { set, host, none } = inputs;
  const map = readMap(mapDir);
  if (mapHash(map.files) !== set.map_hash) throw new Error('not the frozen map');
  const byCode = new Map(map.entries.map((e) => [e.code, e]));
  const price = priceFor(json(PATHS.prices), OPENROUTER_MODEL);
  const budget = createBudget({ maxRequests: CEILINGS.requests, maxInputTokens: MAX_INPUT_TOKENS, maxUsd: CEILINGS.usd, price, hardCeilings: CEILINGS });
  const records = [];
  const client = createJevClient({ mode: 'live', apiKey, transport, budget, door: 'openrouter', model: OPENROUTER_MODEL,
    responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC, recipe: HARDENED_RECIPE, concurrency: CONCURRENCY, timeoutMs: 30000,
    record: ({ query, candidate, response, latency_ms }) => {
      const query_sha256 = sha256(query), candidate_sha256 = sha256(candidate.text);
      records.push({ key: replayKey({ model: OPENROUTER_MODEL, rubricSha256: QUESTION_SHA256, querySha256: query_sha256, candidateSha256: candidate_sha256 }),
        model: OPENROUTER_MODEL, rubric_sha256: QUESTION_SHA256, query_sha256, candidate_sha256, response, latency_ms });
    } });
  const candidate_sha256 = {};
  const started_at = new Date().toISOString(), rows = [];
  let stop = null;
  const save = () => {
    const ledger = client.ledger();
    writeJson(out.replay, { version: 1, provenance: 'recorded', note: `T-MVQBNLWO24T9: ${OPENROUTER_MODEL} (${OPENROUTER_SNAPSHOT}) through ${DOORS.openrouter.endpoint}`, records });
    writeJson(out.results, { task: 'T-MVQBNLWO24T9', door: 'openrouter', endpoint: DOORS.openrouter.endpoint, model: OPENROUTER_MODEL, response_model: OPENROUTER_SNAPSHOT,
      key_env: KEY_ENV, question: { version: RUBRIC_VERSION, questions: QUESTIONS, state_shape: STATE_SHAPE, sha256: QUESTION_SHA256 },
      map_hash: set.map_hash, queries_sha256: inputs.queries_sha256, host_sha256: inputs.host_sha256, concurrency: CONCURRENCY,
      ceilings: { ...CEILINGS, input_tokens: MAX_INPUT_TOKENS }, price, recipe: HARDENED_RECIPE, stop, started_at, measured_at: new Date().toISOString(),
      environment: { cpu: cpus()[0].model, platform: platform(), release: release(), node: process.version },
      ledger: { ...ledger, request_latencies_ms: undefined }, candidate_sha256, per_query: rows });
  };
  for (const [i, q] of set.queries.entries()) {
    if (i >= limit) { stop = 'limit'; break; }
    const hostRow = none.per_query[i];
    const cands = hostRow.candidates.map((code) => {
      const text = passage(byCode.get(code));
      candidate_sha256[code] = sha256(text);
      return { id: code, text };
    });
    const t0 = performance.now();
    const results = await client.score(q.question, cands);
    const jevMs = performance.now() - t0;
    const scores = cands.map((c) => (results.get(c.id).status === 'ok' ? results.get(c.id).scores.relevant : null));
    const unavailable = Object.fromEntries(cands.filter((c) => results.get(c.id).status !== 'ok').map((c) => [c.id, results.get(c.id).reason]));
    rows.push(queryRow(q, hostRow, scores, unavailable, jevMs));
    const reasons = Object.values(unavailable);
    if (reasons.length) log(`${q.id}: ${reasons.length} unavailable (${[...new Set(reasons)].join(', ')})`);
    const ledger = client.ledger();
    const global = ['budget-exhausted', 'budget-exceeded', 'unauthorized', 'unexpected-model', 'rate-limited', 'overloaded', 'consecutive-failures'];
    const halted = reasons.find((r) => global.includes(r) || r.startsWith('rejected-'));
    if (halted) { stop = halted; break; }
    if (i % 25 === 24) { save(); log(`${i + 1}/${set.queries.length}: ${ledger.requests_attempted} requests, ${ledger.input_tokens_measured} input tokens, USD ${ledger.provider_cost_usd.toFixed(4)}`); }
  }
  save();
  return { stop, queries: rows.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { live: { type: 'boolean' }, map: { type: 'string' }, limit: { type: 'string' } } });
    if (values.live) {
      if (!values.map) throw new Error('--live needs --map FROZEN_MAP_DIR');
      console.log(JSON.stringify(await runLive({ mapDir: resolve(values.map), limit: values.limit ? Number(values.limit) : Infinity })));
    } else {
      const results = json(PATHS.results);
      if (values.map) checkMap(resolve(values.map), results, loadInputs().set);
      const { rows, ...out } = recompute({ results });
      for (const [i, row] of rows.entries()) {
        const s = results.per_query[i];
        if (JSON.stringify([s.scores, s.rank, s.top10, s.milliseconds]) !== JSON.stringify([row.scores, row.rank, row.top10, row.milliseconds])) throw new Error(`row ${row.id} does not recompute`);
      }
      console.log(JSON.stringify({ stop: results.stop, ...out, ledger: { requests_attempted: results.ledger.requests_attempted, retries: results.ledger.retries,
        statuses: results.ledger.statuses, provider_cost_usd: results.ledger.provider_cost_usd, max_in_flight: results.ledger.max_in_flight } }, null, 2));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
