#!/usr/bin/env node
// Jev 1.14 on T-MVSRHPC595QM's larger fresh design-scoped set, at window 50 only: T-MVRUOQDU6TZU's door, question,
// replay keys and budget, over the production hybrid's frozen windows. With no arguments it recomputes every Jev
// figure from the committed results and replay, without network or the map; --live sends, and needs the frozen design
// map and OPENROUTER_API_KEY. Research only: production is unchanged.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, platform, release } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { sha256 } from './corpus.mjs';
import { HARDENED_RECIPE } from './recipe.mjs';
import { proxyFetch } from '../../lib/proxy-fetch.mjs';
import { createBudget, createJevClient, priceFor, replayKey, validateResponse, DOORS, OPENROUTER_MODEL, OPENROUTER_SNAPSHOT } from './typesafe.mjs';
import { DESIGN_MAP_RUBRIC, KEY_ENV, QUESTIONS, QUESTION_SHA256, RUBRIC_VERSION, STATE_SHAPE, passage } from './design-map-rerank.mjs';
import { CEILINGS, MAX_INPUT_TOKENS, CLIENT_WIDTH, STOPS, latchedStop, armRow, armFigures } from './design-map-rerank-fresh.mjs';
import { readMap, mapHash } from '../../ops/design_map.mjs';
import { percentile } from '../../docs/research/design-map-dev/compare-models.mjs';
import { DESIGN_MAP_HASH, WINDOW } from '../../docs/research/design-map-jev-rerank-larger/candidates.mjs';

export { CEILINGS, MAX_INPUT_TOKENS };
const root = new URL('../../', import.meta.url);
export const PATHS = Object.freeze({
  set: 'docs/research/design-map-jev-rerank-larger/queries.json',
  candidates: 'docs/research/design-map-jev-rerank-larger/candidates.json',
  prices: 'experiments/jev/prices.json',
  results: 'experiments/jev/results/design-map-rerank-larger.json',
  replay: 'experiments/jev/replay/design-map-rerank-larger.json',
});
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const bytesOf = (path) => readFileSync(new URL(path, root));
const load = () => loadavg().map((x) => Number(x.toFixed(2)));
const p = (xs) => ({ p50: percentile(xs, 0.5), p95: percentile(xs, 0.95) });

/** The frozen inputs: the set and its windows, which must be the same queries in the same order. */
export function loadInputs({ setBytes = bytesOf(PATHS.set), candBytes = bytesOf(PATHS.candidates) } = {}) {
  const set = JSON.parse(setBytes), cand = JSON.parse(candBytes);
  if (!set.runs) throw new Error(`the frozen set does not run (${set.state})`);
  if (cand.set_sha256 !== sha256(setBytes)) throw new Error('candidate windows belong to another set');
  if (cand.map_hash !== DESIGN_MAP_HASH) throw new Error('candidate windows come from another map');
  if (cand.window !== WINDOW || cand.queries.length !== set.queries.length) throw new Error('one 50-wide window per query');
  cand.queries.forEach((w, i) => {
    if (w.id !== set.queries[i].id || w.query_sha256 !== sha256(set.queries[i].query)) throw new Error(`window ${i} is not query ${set.queries[i].id}`);
    if (w.window.length !== WINDOW) throw new Error(`window ${w.id} is not full`);
  });
  return { queries: set.queries, windows: cand.queries, set_sha256: sha256(setBytes), candidates_sha256: sha256(candBytes) };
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
  const records = new Map();
  for (const r of replay.records) {
    if (r.rubric_sha256 !== QUESTION_SHA256 || r.model !== OPENROUTER_MODEL) throw new Error('replay record for another question or model');
    if (r.key !== replayKey({ model: r.model, rubricSha256: r.rubric_sha256, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 })) throw new Error('replay key mismatch');
    if (r.window !== WINDOW) throw new Error(`replay record for an unregistered window ${r.window}`);
    if (records.has(r.key)) throw new Error('duplicate replay record');
    records.set(r.key, r);
  }
  const price = priceFor(prices, OPENROUTER_MODEL), stored = results.arm, used = [];
  if (stored.per_query.length > inputs.queries.length) throw new Error('more rows than queries');
  const rows = stored.per_query.map((row, i) => {
    const q = inputs.queries[i], w = inputs.windows[i];
    if (row.id !== q.id || row.query_sha256 !== sha256(q.query)) throw new Error(`row ${i} is not query ${q.id}`);
    let slowest = 0;
    const scores = w.window.map((code) => {
      const r = records.get(replayKey({ model: OPENROUTER_MODEL, rubricSha256: QUESTION_SHA256, querySha256: row.query_sha256, candidateSha256: results.candidate_sha256[code] }));
      if (!r) return null;
      used.push(r);
      slowest = Math.max(slowest, r.latency_ms);
      return validateResponse(r.response, { model: OPENROUTER_MODEL, responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC }).scores.relevant;
    });
    // The fan-out wall time is measured, not derivable; it can at least never be shorter than its slowest request.
    if (!(row.fan_out_ms >= slowest)) throw new Error(`row ${q.id}: fan-out ${row.fan_out_ms} ms is shorter than its slowest request (${slowest} ms)`);
    return armRow(q, w, WINDOW, scores, row.unavailable, row.fan_out_ms);
  });
  if (used.length !== records.size) throw new Error('replay holds records no query used');
  // The amendment's one resume: only after a stopped first segment, both segments inside the registered ceilings.
  const segments = results.segments ?? [];
  if (segments.length && (segments.length !== 2 || !segments[0].stop || segments[0].carried < 1 || segments[1].stop !== results.stop)) throw new Error('at most one resume, after a stopped segment');
  const spent = (k) => (segments.length ? segments.reduce((s, x) => s + x.budget[k], 0) : results.budget[k]);
  if (spent('requests') > CEILINGS.requests || spent('tokens') > MAX_INPUT_TOKENS || spent('usd') > CEILINGS.usd) throw new Error('the run passes a registered ceiling');
  // A client can latch a stop (budget-exceeded) on a request that still succeeded: its ledger records it.
  const stop = results.stop ?? latchedStop(results.ledgers);
  const cut = segments[0]?.carried ?? rows.length;
  return { complete: stop === null && rows.length === inputs.queries.length, stop, rows,
    figures: { ...armFigures(rows, used, price), max_in_flight: stored.max_in_flight, requests_sent: spent('requests'),
      segments: segments.length ? [rows.slice(0, cut), rows.slice(cut)].map((part) => ({ queries: part.length, fan_out_ms: p(part.map((q) => q.fan_out_ms)) })) : null } };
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

/** The live run: queries in set order, one at a time, each with its whole 50-wide window in flight together. */
/**
 * The amendment's one resume of a stopped pass: the queries before the stopped one keep their rows and replay records,
 * the stopped query is sent again whole, and its first records are kept in the results, not the replay. The second
 * segment's budget is what the first left of the registered ceilings.
 */
export function carryOver(first, firstReplay, inputs) {
  if (!first.stop || first.segments) throw new Error('only a stopped, never-resumed pass resumes');
  if (first.set_sha256 !== inputs.set_sha256 || first.candidates_sha256 !== inputs.candidates_sha256 || first.question.sha256 !== QUESTION_SHA256) throw new Error('the stopped pass names other inputs');
  const carried = first.arm.per_query.slice(0, first.arm.per_query.findIndex((r) => Object.keys(r.unavailable).length));
  if (!carried.length || carried.some((r, i) => r.id !== inputs.queries[i].id)) throw new Error('nothing to carry over');
  const kept = new Set(carried.map((r) => r.query_sha256));
  return { rows: carried, records: firstReplay.records.filter((r) => kept.has(r.query_sha256)), peak: first.arm.max_in_flight,
    candidate_sha256: first.candidate_sha256, segment: { started_at: first.started_at, measured_at: first.measured_at, stop: first.stop, carried: carried.length,
      stopped_at: first.arm.per_query[carried.length]?.id ?? null, environment: first.environment, budget: first.budget, ledgers: first.ledgers,
      dropped_records: firstReplay.records.filter((r) => !kept.has(r.query_sha256)) } };
}

export async function runLive({ mapDir, env = process.env, transport = proxyFetch, log = (s) => process.stderr.write(s + '\n'), limit = Infinity, out = PATHS, inputs = loadInputs(), resume = null }) {
  const apiKey = env[KEY_ENV];
  if (!apiKey) throw new Error(`${KEY_ENV} is not set`);
  const map = readMap(mapDir);
  if (mapHash(map.files) !== DESIGN_MAP_HASH) throw new Error('not the frozen map');
  const byCode = new Map(map.entries.map((e) => [e.code, e]));
  const price = priceFor(json(PATHS.prices), OPENROUTER_MODEL);
  const carry = resume ? carryOver(resume.results, resume.replay, inputs) : null, before = carry?.segment.budget;
  const budget = createBudget({ maxRequests: CEILINGS.requests - (before?.requests ?? 0), maxInputTokens: MAX_INPUT_TOKENS - (before?.tokens ?? 0),
    maxUsd: CEILINGS.usd - (before?.usd ?? 0), price, hardCeilings: CEILINGS });
  const records = [...(carry?.records ?? [])], inFlight = { now: 0, peak: 0 };
  const counted = async (...args) => {
    inFlight.now++; inFlight.peak = Math.max(inFlight.peak, inFlight.now);
    try { return await transport(...args); } finally { inFlight.now--; }
  };
  const client = createJevClient({ mode: 'live', apiKey, transport: counted, budget, door: 'openrouter', model: OPENROUTER_MODEL,
    responseModel: OPENROUTER_SNAPSHOT, rubric: DESIGN_MAP_RUBRIC, recipe: HARDENED_RECIPE, concurrency: CLIENT_WIDTH, timeoutMs: 30000,
    record: ({ query, candidate, response, latency_ms }) => {
      const query_sha256 = sha256(query), candidate_sha256 = sha256(candidate.text);
      records.push({ window: WINDOW, key: replayKey({ model: OPENROUTER_MODEL, rubricSha256: QUESTION_SHA256, querySha256: query_sha256, candidateSha256: candidate_sha256 }),
        model: OPENROUTER_MODEL, rubric_sha256: QUESTION_SHA256, query_sha256, candidate_sha256, response, latency_ms });
    } });
  const candidate_sha256 = { ...carry?.candidate_sha256 }, rows = [...(carry?.rows ?? [])], started_at = new Date().toISOString(), load_at_start = load();
  let stop = null, peak = carry?.peak ?? 0;
  const save = () => {
    writeJson(out.replay, { version: 1, provenance: 'recorded', note: `T-MVSRHPC595QM: ${OPENROUTER_MODEL} (${OPENROUTER_SNAPSHOT}) through ${DOORS.openrouter.endpoint}, window ${WINDOW}`, records });
    writeJson(out.results, { task: 'T-MVSRHPC595QM', door: 'openrouter', endpoint: DOORS.openrouter.endpoint, model: OPENROUTER_MODEL, response_model: OPENROUTER_SNAPSHOT,
      key_env: KEY_ENV, question: { version: RUBRIC_VERSION, questions: QUESTIONS, state_shape: STATE_SHAPE, sha256: QUESTION_SHA256 },
      map_hash: DESIGN_MAP_HASH, set_sha256: inputs.set_sha256, candidates_sha256: inputs.candidates_sha256, window: WINDOW, client_width: CLIENT_WIDTH,
      ceilings: { ...CEILINGS, input_tokens: MAX_INPUT_TOKENS }, price, recipe: HARDENED_RECIPE, stop, started_at, measured_at: new Date().toISOString(),
      environment: { cpu: cpus()[0].model, platform: platform(), release: release(), node: process.version, load_at_start, load_at_end: load() },
      budget: budget.snapshot(), ledgers: { [WINDOW]: [{ ...client.ledger(), request_latencies_ms: undefined }] }, candidate_sha256,
      arm: { concurrency: WINDOW, max_in_flight: peak, per_query: rows },
      ...(carry ? { segments: [carry.segment, { started_at, measured_at: new Date().toISOString(), stop, carried: 0, budget: budget.snapshot() }] } : {}) });
  };
  for (const [i, q] of inputs.queries.entries()) {
    if (i < (carry?.rows.length ?? 0)) continue;
    if (i >= limit) { stop = 'limit'; break; }
    const w = inputs.windows[i];
    const cands = w.window.map((code) => {
      const text = passage(byCode.get(code));
      candidate_sha256[code] = sha256(text);
      return { id: code, text };
    });
    const load1 = Number(loadavg()[0].toFixed(2));
    inFlight.peak = 0;
    const t0 = performance.now();
    const results = await client.score(q.query, cands);
    const fanOutMs = performance.now() - t0;
    peak = Math.max(peak, inFlight.peak);
    const scores = cands.map((c) => (results.get(c.id).status === 'ok' ? results.get(c.id).scores.relevant : null));
    const unavailable = Object.fromEntries(cands.filter((c) => results.get(c.id).status !== 'ok').map((c) => [c.id, results.get(c.id).reason]));
    rows.push({ ...armRow(q, w, WINDOW, scores, unavailable, fanOutMs), load1 });
    const reasons = Object.values(unavailable);
    if (reasons.length) log(`${q.id}: ${reasons.length} unavailable (${[...new Set(reasons)].join(', ')})`);
    const halted = reasons.find((r) => STOPS.includes(r) || r.startsWith('rejected-')) ?? latchedStop({ [WINDOW]: [client.ledger()] });
    if (halted) { stop = halted; break; }
    if (i % 20 === 19) { save(); log(`${i + 1}/${inputs.queries.length}: ${budget.snapshot().requests} requests, USD ${budget.snapshot().usd.toFixed(4)}`); }
  }
  save();
  return { stop, queries: rows.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { live: { type: 'boolean' }, resume: { type: 'boolean' }, map: { type: 'string' }, limit: { type: 'string' } } });
    if (values.live) {
      if (!values.map) throw new Error('--live needs --map FROZEN_DESIGN_MAP');
      const resume = values.resume ? { results: json(PATHS.results), replay: json(PATHS.replay) } : null;
      console.log(JSON.stringify(await runLive({ mapDir: resolve(values.map), limit: values.limit ? Number(values.limit) : Infinity, resume })));
    } else {
      const results = json(PATHS.results);
      if (values.map) checkMap(resolve(values.map), results);
      const out = recompute({ results });
      out.rows.forEach((row, i) => {
        const s = results.arm.per_query[i];
        if (JSON.stringify([s.scores, s.top10, s.milliseconds]) !== JSON.stringify([row.scores, row.top10, row.milliseconds])) throw new Error(`row ${row.id} does not recompute`);
      });
      console.log(JSON.stringify({ complete: out.complete, stop: out.stop, figures: out.figures, ledgers: results.ledgers, budget: results.budget }, null, 2));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
