#!/usr/bin/env node
// Jev 1.14 on RS-MVROX0P4GQBJ's fresh design-scoped queries (T-MVRUOQDU6TZU): T-MVQBNLWO24T9's unchanged question,
// door, replay keys and budget, over the production hybrid's frozen candidate windows at 50 and 100. With no
// arguments it recomputes every Jev figure from the committed results and replay, without network or the map;
// --live sends, and needs the frozen design map and OPENROUTER_API_KEY. Research only: production is unchanged.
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
import {
  DESIGN_MAP_RUBRIC, KEY_ENV, QUESTIONS, QUESTION_SHA256, RUBRIC_VERSION, STATE_SHAPE, passage,
} from './design-map-rerank.mjs';
import { readMap, mapHash } from '../../ops/design_map.mjs';
import { rerankCandidates } from '../../ops/design_map_rerank.mjs';
import { percentile } from '../../docs/research/design-map-dev/compare-models.mjs';
import { designQueries, DESIGN_MAP_HASH, WINDOWS } from '../../docs/research/design-map-jev-rerank-fresh/candidates.mjs';

const root = new URL('../../', import.meta.url);
export const PATHS = Object.freeze({
  set: 'docs/research/design-map-retrieval-fresh/queries.json',
  candidates: 'docs/research/design-map-jev-rerank-fresh/candidates.json',
  prices: 'experiments/jev/prices.json',
  results: 'experiments/jev/results/design-map-rerank-fresh.json',
  replay: 'experiments/jev/replay/design-map-rerank-fresh.json',
});
export const CEILINGS = Object.freeze({ requests: 12000, usd: 2 });
export const MAX_INPUT_TOKENS = 50_000_000;
/** The door caps one client at 50 in flight; a 100-wide window runs two clients side by side, sharing the budget. */
export const CLIENT_WIDTH = DOORS.openrouter.maxConcurrency;
export const STOPS = ['budget-exhausted', 'budget-exceeded', 'unauthorized', 'unexpected-model', 'rate-limited', 'overloaded', 'consecutive-failures'];

const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
/** The first stop any client latched, from its ledger; null when none did. */
export const latchedStop = (ledgers) => Object.values(ledgers ?? {}).flat().map((l) => l?.failure_stop?.stopped).find(Boolean) ?? null;
const bytesOf = (path) => readFileSync(new URL(path, root));

/** The frozen inputs: the design-scoped set rows and their windows, which must be the same queries in the same order. */
export function loadInputs() {
  const setBytes = bytesOf(PATHS.set), candBytes = bytesOf(PATHS.candidates);
  const set = JSON.parse(setBytes), cand = JSON.parse(candBytes), queries = designQueries(set);
  if (cand.set_sha256 !== sha256(setBytes)) throw new Error('candidate windows belong to another set');
  if (cand.map_hash !== DESIGN_MAP_HASH) throw new Error('candidate windows come from another map');
  if (cand.queries.length !== queries.length) throw new Error('one window per design-scoped query');
  cand.queries.forEach((w, i) => {
    if (w.id !== queries[i].id || w.query_sha256 !== sha256(queries[i].query)) throw new Error(`window ${i} is not query ${queries[i].id}`);
  });
  return { queries, windows: cand.queries, set_sha256: sha256(setBytes), candidates_sha256: sha256(candBytes) };
}

/**
 * One window's ranking: Jev's Nouls over the first `width` candidates with the production rerank sort (ties keep
 * fused order, an unscored pair sorts below every scored one), then the rest of the frozen window in fused order.
 */
export function rankWindow(window, width, scores) {
  const head = window.slice(0, width);
  if (scores.length !== head.length) throw new Error('one score per windowed candidate');
  return rerankCandidates(head.map((code) => ({ code })), scores.map((s) => s ?? -1)).map((e) => e.code).concat(window.slice(width));
}

export function armRow(q, w, width, scores, unavailable, fanOutMs) {
  const ranked = rankWindow(w.window, width, scores);
  return { id: q.id, query_sha256: w.query_sha256, scored: scores.length, scores, unavailable, top10: ranked.slice(0, 10),
    first_stage_ms: w.first_stage_ms, fan_out_ms: fanOutMs, milliseconds: w.first_stage_ms + fanOutMs };
}

const p = (xs) => ({ p50: percentile(xs, 0.5), p95: percentile(xs, 0.95) });

/** Every Jev figure the report states for one window, from its rows and the replay records it used. */
export function armFigures(rows, records, price) {
  const sum = (f) => records.reduce((s, r) => s + f(r), 0);
  const input = sum((r) => r.response.usage.input_tokens), output = sum((r) => r.response.usage.output_tokens);
  const provider = Number(sum((r) => r.response.usage.cost ?? 0).toFixed(8));
  return { queries: rows.length, requests: records.length, unscored: rows.reduce((s, q) => s + q.scores.filter((v) => v === null).length, 0),
    end_to_end_ms: p(rows.map((q) => q.milliseconds)), fan_out_ms: p(rows.map((q) => q.fan_out_ms)),
    first_stage_ms: p(rows.map((q) => q.first_stage_ms)), request_ms: p(records.map((r) => r.latency_ms)),
    input_tokens: input, output_tokens: output, provider_cost_usd: provider,
    price_usd: Number(((input * price.input_usd_per_mtok + output * price.output_usd_per_mtok) / 1e6).toFixed(8)),
    usd_per_query: rows.length ? provider / rows.length : 0 };
}

/**
 * Recompute from the committed files: each stored Noul from its replay record (validated against the pinned snapshot
 * and the registered question), each ranking and every Jev figure. Throws on any drift.
 */
export function recompute({ results = json(PATHS.results), replay = json(PATHS.replay), inputs = loadInputs(), prices = json(PATHS.prices) } = {}) {
  if (results.question.sha256 !== QUESTION_SHA256) throw new Error('results were scored with a different question');
  if (sha256(JSON.stringify({ version: results.question.version, questions: results.question.questions, state: results.question.state_shape })) !== QUESTION_SHA256) throw new Error('recorded question text does not hash to its sha256');
  if (results.set_sha256 !== inputs.set_sha256 || results.candidates_sha256 !== inputs.candidates_sha256) throw new Error('results name other inputs');
  if (results.model !== OPENROUTER_MODEL || results.response_model !== OPENROUTER_SNAPSHOT) throw new Error('results name another model');
  const records = new Map(WINDOWS.map((w) => [w, new Map()]));
  for (const r of replay.records) {
    if (r.rubric_sha256 !== QUESTION_SHA256 || r.model !== OPENROUTER_MODEL) throw new Error('replay record for another question or model');
    if (r.key !== replayKey({ model: r.model, rubricSha256: r.rubric_sha256, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 })) throw new Error('replay key mismatch');
    const bucket = records.get(r.window);
    if (!bucket) throw new Error(`replay record for an unregistered window ${r.window}`);
    if (bucket.has(r.key)) throw new Error('duplicate replay record');
    bucket.set(r.key, r);
  }
  const price = priceFor(prices, OPENROUTER_MODEL), arms = {};
  for (const width of WINDOWS) {
    const stored = results.arms[String(width)], used = [];
    if (stored.per_query.length > inputs.queries.length) throw new Error('more rows than queries');
    const rows = stored.per_query.map((row, i) => {
      const q = inputs.queries[i], w = inputs.windows[i];
      if (row.id !== q.id || row.query_sha256 !== sha256(q.query)) throw new Error(`window ${width} row ${i} is not query ${q.id}`);
      let slowest = 0;
      const scores = w.window.slice(0, width).map((code) => {
        const r = records.get(width).get(replayKey({ model: OPENROUTER_MODEL, rubricSha256: QUESTION_SHA256, querySha256: row.query_sha256, candidateSha256: results.candidate_sha256[code] }));
        if (!r) return null;
        used.push(r);
        slowest = Math.max(slowest, r.latency_ms);
        return validateResponse(r.response, { model: OPENROUTER_MODEL, responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC }).scores.relevant;
      });
      // The fan-out wall time is measured, not derivable; it can at least never be shorter than its slowest request.
      if (!(row.fan_out_ms >= slowest)) throw new Error(`window ${width} row ${q.id}: fan-out ${row.fan_out_ms} ms is shorter than its slowest request (${slowest} ms)`);
      return armRow(q, w, width, scores, row.unavailable, row.fan_out_ms);
    });
    if (used.length !== records.get(width).size) throw new Error(`window ${width} replay holds records no query used`);
    arms[width] = { rows, figures: { ...armFigures(rows, used, price), max_in_flight: stored.max_in_flight } };
  }
  // A client can latch a stop (budget-exceeded) on a request that still succeeded: its ledger records it.
  const latched = latchedStop(results.ledgers);
  const stop = results.stop ?? latched;
  const complete = stop === null && WINDOWS.every((w) => arms[w].rows.length === inputs.queries.length);
  return { complete, stop, arms };
}

/** With the frozen map at hand, check every recorded candidate hash is that entry's passage. */
export function checkMap(dir, results) {
  const map = readMap(dir);
  if (mapHash(map.files) !== DESIGN_MAP_HASH) throw new Error('not the frozen map');
  const byCode = new Map(map.entries.map((e) => [e.code, e]));
  for (const [code, digest] of Object.entries(results.candidate_sha256)) if (sha256(passage(byCode.get(code))) !== digest) throw new Error(`candidate ${code} changed`);
}

function writeJson(path, value) {
  const file = fileURLToPath(new URL(path, root));
  writeFileSync(file + '.tmp', JSON.stringify(value) + '\n');
  renameSync(file + '.tmp', file);
}

/**
 * The live run: queries in set order, one at a time; for each, the 50-wide window and then the 100-wide one, each
 * with every pair in flight together. Nothing outside the design-scoped rows is sent.
 */
export async function runLive({ mapDir, env = process.env, transport = proxyFetch, log = (s) => process.stderr.write(s + '\n'), limit = Infinity, out = PATHS }) {
  const apiKey = env[KEY_ENV];
  if (!apiKey) throw new Error(`${KEY_ENV} is not set`);
  const inputs = loadInputs();
  const map = readMap(mapDir);
  if (mapHash(map.files) !== DESIGN_MAP_HASH) throw new Error('not the frozen map');
  const byCode = new Map(map.entries.map((e) => [e.code, e]));
  const price = priceFor(json(PATHS.prices), OPENROUTER_MODEL);
  const budget = createBudget({ maxRequests: CEILINGS.requests, maxInputTokens: MAX_INPUT_TOKENS, maxUsd: CEILINGS.usd, price, hardCeilings: CEILINGS });
  const records = [], inFlight = { now: 0, peak: 0 };
  let width = null;
  const counted = async (...args) => {
    inFlight.now++; inFlight.peak = Math.max(inFlight.peak, inFlight.now);
    try { return await transport(...args); } finally { inFlight.now--; }
  };
  const client = () => createJevClient({ mode: 'live', apiKey, transport: counted, budget, door: 'openrouter', model: OPENROUTER_MODEL,
    responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC, recipe: HARDENED_RECIPE, concurrency: CLIENT_WIDTH, timeoutMs: 30000,
    record: ({ query, candidate, response, latency_ms }) => {
      const query_sha256 = sha256(query), candidate_sha256 = sha256(candidate.text);
      records.push({ window: width, key: replayKey({ model: OPENROUTER_MODEL, rubricSha256: QUESTION_SHA256, querySha256: query_sha256, candidateSha256: candidate_sha256 }),
        model: OPENROUTER_MODEL, rubric_sha256: QUESTION_SHA256, query_sha256, candidate_sha256, response, latency_ms });
    } });
  const clients = Object.fromEntries(WINDOWS.map((w) => [w, Array.from({ length: Math.ceil(w / CLIENT_WIDTH) }, client)]));
  const candidate_sha256 = {}, rows = Object.fromEntries(WINDOWS.map((w) => [w, []])), peaks = Object.fromEntries(WINDOWS.map((w) => [w, 0]));
  const started_at = new Date().toISOString();
  let stop = null;
  const ledgers = () => Object.fromEntries(WINDOWS.map((w) => [w, clients[w].map((c) => ({ ...c.ledger(), request_latencies_ms: undefined }))]));
  const save = () => {
    writeJson(out.replay, { version: 1, provenance: 'recorded', note: `T-MVRUOQDU6TZU: ${OPENROUTER_MODEL} (${OPENROUTER_SNAPSHOT}) through ${DOORS.openrouter.endpoint}, windows ${WINDOWS.join(' and ')}`, records });
    writeJson(out.results, { task: 'T-MVRUOQDU6TZU', door: 'openrouter', endpoint: DOORS.openrouter.endpoint, model: OPENROUTER_MODEL, response_model: OPENROUTER_SNAPSHOT,
      key_env: KEY_ENV, question: { version: RUBRIC_VERSION, questions: QUESTIONS, state_shape: STATE_SHAPE, sha256: QUESTION_SHA256 },
      map_hash: DESIGN_MAP_HASH, set_sha256: inputs.set_sha256, candidates_sha256: inputs.candidates_sha256, windows: WINDOWS, client_width: CLIENT_WIDTH,
      ceilings: { ...CEILINGS, input_tokens: MAX_INPUT_TOKENS }, price, recipe: HARDENED_RECIPE, stop, started_at, measured_at: new Date().toISOString(),
      environment: { cpu: cpus()[0].model, platform: platform(), release: release(), node: process.version },
      budget: budget.snapshot(), ledgers: ledgers(), candidate_sha256,
      arms: Object.fromEntries(WINDOWS.map((w) => [w, { concurrency: w, max_in_flight: peaks[w], per_query: rows[w] }])) });
  };
  outer: for (const [i, q] of inputs.queries.entries()) {
    if (i >= limit) { stop = 'limit'; break; }
    const w = inputs.windows[i];
    for (const size of WINDOWS) {
      width = size;
      const cands = w.window.slice(0, size).map((code) => {
        const text = passage(byCode.get(code));
        candidate_sha256[code] = sha256(text);
        return { id: code, text };
      });
      const chunks = clients[size].map((_, k) => cands.slice(k * CLIENT_WIDTH, (k + 1) * CLIENT_WIDTH)).filter((c) => c.length);
      inFlight.peak = 0;
      const t0 = performance.now();
      const parts = await Promise.all(chunks.map((chunk, k) => clients[size][k].score(q.query, chunk)));
      const fanOutMs = performance.now() - t0;
      peaks[size] = Math.max(peaks[size], inFlight.peak);
      const results = new Map(parts.flatMap((m) => [...m]));
      const scores = cands.map((c) => (results.get(c.id).status === 'ok' ? results.get(c.id).scores.relevant : null));
      const unavailable = Object.fromEntries(cands.filter((c) => results.get(c.id).status !== 'ok').map((c) => [c.id, results.get(c.id).reason]));
      rows[size].push(armRow(q, w, size, scores, unavailable, fanOutMs));
      const reasons = Object.values(unavailable);
      if (reasons.length) log(`${q.id} @${size}: ${reasons.length} unavailable (${[...new Set(reasons)].join(', ')})`);
      const halted = reasons.find((r) => STOPS.includes(r) || r.startsWith('rejected-')) ?? latchedStop({ [size]: clients[size].map((c) => c.ledger()) });
      if (halted) { stop = halted; break outer; }
    }
    if (i % 10 === 9) { save(); log(`${i + 1}/${inputs.queries.length}: ${budget.snapshot().requests} requests, USD ${budget.snapshot().usd.toFixed(4)}`); }
  }
  save();
  return { stop, queries: rows[WINDOWS[0]].length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { live: { type: 'boolean' }, map: { type: 'string' }, limit: { type: 'string' } } });
    if (values.live) {
      if (!values.map) throw new Error('--live needs --map FROZEN_DESIGN_MAP');
      console.log(JSON.stringify(await runLive({ mapDir: resolve(values.map), limit: values.limit ? Number(values.limit) : Infinity })));
    } else {
      const results = json(PATHS.results);
      if (values.map) checkMap(resolve(values.map), results);
      const out = recompute({ results });
      for (const width of WINDOWS) out.arms[width].rows.forEach((row, i) => {
        const s = results.arms[String(width)].per_query[i];
        if (JSON.stringify([s.scores, s.top10, s.milliseconds]) !== JSON.stringify([row.scores, row.top10, row.milliseconds])) throw new Error(`window ${width} row ${row.id} does not recompute`);
      });
      console.log(JSON.stringify({ complete: out.complete, stop: out.stop, arms: Object.fromEntries(WINDOWS.map((w) => [w, out.arms[w].figures])),
        ledgers: results.ledgers, budget: results.budget }, null, 2));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
