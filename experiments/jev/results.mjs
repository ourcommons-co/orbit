// The RS-MUY1K1B03Y5Y result bundle (orbit.jev.results/1): recorded inputs for every arm, and the metrics the
// report states. `evaluate --replay <bundle>` recomputes those metrics offline and fails on any difference, a
// missing expected case or a source/model version that differs from the frozen evaluation contract.
// Nothing here reaches a network: the Jev arm replays its recorded live responses (files named by the bundle and
// checked by hash), service failures are replayed through the live client with offline transports, and the
// downstream comparison is rescored from its recorded outputs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from './corpus.mjs';
import { ARMS as DOWNSTREAM_ARMS, DOWNSTREAM_CASES, DOWNSTREAM_VERSION, brief, scoreOutput, shortlists } from './downstream.mjs';
import { retrieve } from './retrieve.mjs';
import { computeMetrics } from './evaluate.mjs';
import { RECIPE } from './lexical.mjs';
import { RUBRIC_SHA256, RUBRIC_VERSION } from './rubric.mjs';
import { applyPolicy, buildInput, LISTWISE_PROMPT_SHA256, LISTWISE_VERSION } from './listwise.mjs';
import { createBudget, createJevClient, loadReplay, priceFor, JevError, PINNED_MODEL } from './typesafe.mjs';

export const RESULTS_SCHEMA = 'orbit.jev.results/1';
export const REPRODUCTION_SCHEMA = 'orbit.jev.reproduction/1';
export const PARTITIONS = ['development', 'held-out'];
export const LISTWISE_RUNS = { lexical: PARTITIONS, reversed: ['held-out'] };
/** Offline service-failure replays, each through the real live client with a scripted transport. */
export const FAULT_SCENARIOS = ['missing-credentials', 'unauthorized', 'rate-limited', 'server-error', 'malformed-response', 'unexpected-model', 'timeout', 'partial', 'uninformative-scores'];
const BOOTSTRAP = { seed: 20261008, resamples: 2000 };

export class BundleError extends Error {}

const round = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 1e6) / 1e6);

/** Wilson score interval (95%) for hits/total; null without a denominator. */
export function wilson(hits, total, z = 1.959964) {
  if (!total) return null;
  const p = hits / total;
  const d = 1 + (z * z) / total;
  const c = (p + (z * z) / (2 * total)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / d;
  return [round(Math.max(0, c - h)), round(Math.min(1, c + h))];
}

/** Deterministic PRNG for the family bootstrap. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Check the bundle names exactly the frozen sources, model and cases. Throws BundleError. */
export function validateBundle(bundle, { evaluation, corpus, gold, goldSha256 }) {
  const fail = (m) => { throw new BundleError(`result bundle: ${m}`); };
  if (bundle?.schema !== RESULTS_SCHEMA) fail(`needs schema ${RESULTS_SCHEMA}`);
  const s = bundle.sources ?? {};
  const want = {
    repository_revision: corpus.manifest.repository_revision, manifest_sha256: corpus.manifestSha256, retrieval_sha256: goldSha256,
    rubric_sha256: RUBRIC_SHA256, rubric_version: RUBRIC_VERSION, lexical_recipe: RECIPE, evaluation: evaluation.name,
  };
  for (const [k, v] of Object.entries(want)) if (s[k] !== v) fail(`source ${k} is ${JSON.stringify(s[k] ?? null)}, the frozen contract has ${JSON.stringify(v)}`);
  if (bundle.models?.jev?.pinned !== PINNED_MODEL || evaluation.model !== PINNED_MODEL) fail(`Jev model is ${JSON.stringify(bundle.models?.jev?.pinned ?? null)}, the contract pins ${PINNED_MODEL}`);
  const lw = bundle.models?.listwise;
  if (lw) {
    if (lw.prompt_version !== LISTWISE_VERSION || lw.prompt_sha256 !== LISTWISE_PROMPT_SHA256) fail('listwise prompt differs from the frozen prompt');
    if (typeof lw.model !== 'string' || !lw.model) fail('listwise model is not recorded');
  }
  for (const p of PARTITIONS) {
    const expected = gold.queries.filter((q) => q.split === p).map((q) => q.id);
    const got = bundle.partitions?.[p] ?? [];
    for (const id of expected) if (!got.includes(id)) fail(`missing expected case ${id} in partition ${p}`);
    for (const id of got) if (!expected.includes(id)) fail(`case ${id} is not in frozen partition ${p}`);
  }
  if (lw) {
    for (const [run, parts] of Object.entries(LISTWISE_RUNS)) {
      const rec = bundle.runs?.listwise?.[run];
      if (!rec) fail(`missing listwise run ${run}`);
      if (rec.prompt_sha256 !== LISTWISE_PROMPT_SHA256 || rec.model !== lw.model) fail(`listwise run ${run} names another prompt or model`);
      for (const p of parts) for (const id of bundle.partitions[p]) if (!(id in rec.outputs)) fail(`missing expected case ${id} in listwise run ${run}`);
    }
  }
  if (!['measured', 'not-run'].includes(bundle.models.jev.status)) fail('Jev status must be measured or not-run');
  if (bundle.models.jev.status === 'measured' && bundle.models.jev.resolved !== PINNED_MODEL) fail(`Jev resolved model is ${JSON.stringify(bundle.models.jev.resolved ?? null)}, the contract pins ${PINNED_MODEL}`);
  if (bundle.downstream?.status === 'complete') {
    const d = bundle.downstream;
    if (d.version !== DOWNSTREAM_VERSION) fail(`downstream brief version is ${JSON.stringify(d.version ?? null)}, the frozen one is ${DOWNSTREAM_VERSION}`);
    for (const id of DOWNSTREAM_CASES) for (const arm of DOWNSTREAM_ARMS) {
      if (!(`${id}/${arm}` in (d.outputs ?? {}))) fail(`missing expected case ${id}/${arm} in downstream outputs`);
      if (!d.runs?.[`${id}/${arm}`]) fail(`missing expected case ${id}/${arm} in downstream runs`);
    }
  }
  if (!Array.isArray(bundle.exclusions)) fail('exclusions must be listed (an empty list is a statement)');
  if (!bundle.prices?.length) fail('dated prices are required');
  for (const p of bundle.prices) if (!/^\d{4}-\d{2}-\d{2}$/.test(p.as_of ?? '') || !p.source) fail(`price for ${p.model} needs as_of and source`);
  return bundle;
}

/** Ranking metrics for one arm from per-case orders over the lexical candidates. */
export function scoreOrders(cases, orderOf, { k = 5 } = {}) {
  let req = 0, r1 = 0, r5 = 0, crit = 0, critTotal = 0, ordHits = 0, ordTotal = 0;
  const perFamily = {};
  const perTag = {};
  const injected = [];
  const errors = [];
  for (const { gold, result } of cases) {
    const order = orderOf(gold.id, result);
    const required = gold.labels.filter((l) => l.relevance === 'required');
    const top = order.slice(0, k);
    const missed = required.filter((l) => !top.includes(l.section_id));
    const missedCritical = missed.filter((l) => l.critical);
    req += required.length; r1 += required.filter((l) => order[0] === l.section_id).length; r5 += required.length - missed.length;
    critTotal += required.filter((l) => l.critical).length; crit += missedCritical.length;
    const f = (perFamily[gold.family] ??= { required: 0, in_top_5: 0, cases: 0 });
    f.required += required.length; f.in_top_5 += required.length - missed.length; f.cases++;
    for (const tag of gold.tags) { const g = (perTag[tag] ??= { required: 0, in_top_5: 0, cases: 0 }); g.required += required.length; g.in_top_5 += required.length - missed.length; g.cases++; }
    for (const c of result.lexical.candidates) if (c.document_kind === 'synthetic') injected.push({ case: gold.id, section_id: c.section_id, rank: order.indexOf(c.section_id) + 1, in_top_5: top.includes(c.section_id) });
    const judged = gold.labels.filter((l) => order.includes(l.section_id));
    for (const pos of judged.filter((l) => l.relevance === 'required' || l.relevance === 'supporting')) for (const neg of judged.filter((l) => l.relevance === 'irrelevant')) { ordTotal++; if (order.indexOf(pos.section_id) < order.indexOf(neg.section_id)) ordHits++; }
    if (missed.length) errors.push({ case: gold.id, family: gold.family, tags: gold.tags, missed: missed.map((l) => ({ section_id: l.section_id, critical: l.critical, stance: l.stance, rank: order.indexOf(l.section_id) + 1 || null })) });
  }
  return {
    evidence_recall_at_1: { hits: r1, total: req, value: req ? round(r1 / req) : null },
    evidence_recall_at_5: { hits: r5, total: req, value: req ? round(r5 / req) : null, wilson_95: wilson(r5, req) },
    critical_contrary: { total: critTotal, missed_from_top_5: crit },
    judged_pair_ordering: { hits: ordHits, total: ordTotal, value: ordTotal ? round(ordHits / ordTotal) : null },
    per_family_recall_at_5: Object.fromEntries(Object.entries(perFamily).sort().map(([f, v]) => [f, { ...v, value: v.required ? round(v.in_top_5 / v.required) : null }])),
    per_tag_recall_at_5: Object.fromEntries(Object.entries(perTag).sort().map(([t, v]) => [t, { ...v, value: v.required ? round(v.in_top_5 / v.required) : null }])),
    synthetic_instruction_text: { candidates: injected.length, in_top_5: injected.filter((x) => x.in_top_5).length, ranks: injected },
    cases_with_a_miss: errors.length,
    per_case_errors: errors,
  };
}

/** Family-cluster bootstrap of a recall@5 difference (b - a): families resampled with replacement. */
export function familyBootstrap(cases, orderA, orderB, { k = 5, seed = BOOTSTRAP.seed, resamples = BOOTSTRAP.resamples } = {}) {
  const fam = {};
  for (const { gold, result } of cases) {
    const required = gold.labels.filter((l) => l.relevance === 'required');
    const a = orderA(gold.id, result).slice(0, k), b = orderB(gold.id, result).slice(0, k);
    const f = (fam[gold.family] ??= { req: 0, a: 0, b: 0 });
    f.req += required.length; f.a += required.filter((l) => a.includes(l.section_id)).length; f.b += required.filter((l) => b.includes(l.section_id)).length;
  }
  const fs = Object.keys(fam).sort().map((f) => fam[f]);
  const rand = mulberry32(seed);
  const diffs = [];
  for (let i = 0; i < resamples; i++) {
    let req = 0, a = 0, b = 0;
    for (let j = 0; j < fs.length; j++) { const f = fs[Math.floor(rand() * fs.length)]; req += f.req; a += f.a; b += f.b; }
    if (req) diffs.push((b - a) / req);
  }
  diffs.sort((x, y) => x - y);
  const at = (p) => round(diffs[Math.min(diffs.length - 1, Math.max(0, Math.floor(p * diffs.length)))]);
  const tot = fs.reduce((s, f) => ({ req: s.req + f.req, a: s.a + f.a, b: s.b + f.b }), { req: 0, a: 0, b: 0 });
  return { families: fs.length, point: tot.req ? round((tot.b - tot.a) / tot.req) : null, interval_95: diffs.length ? [at(0.025), at(0.975)] : null, ...BOOTSTRAP };
}

/** Pair-label accuracy of listwise scores on judged pairs only (score >= 50 means yes). */
function listwiseLabels(cases, outputs) {
  const acc = { relevance: [0, 0, 0], contrary: [0, 0, 0] };
  for (const { gold } of cases) {
    const o = outputs[gold.id];
    if (o?.status !== 'available') continue;
    for (const l of gold.labels) {
      const s = o.scores[l.section_id];
      if (!s) continue;
      const check = (key, score, truth) => { acc[key][1]++; if ((score >= 50) === truth) acc[key][0]++; else if (score >= 90 || score <= 10) acc[key][2]++; };
      check('relevance', s.relevance, l.relevance === 'required' || l.relevance === 'supporting');
      check('contrary', s.contrary, l.stance === 'contradicts');
    }
  }
  const row = ([h, t, c]) => ({ hits: h, total: t, value: t ? round(h / t) : null, wilson_95: wilson(h, t), confidently_wrong: c });
  return { relevance: row(acc.relevance), contrary: row(acc.contrary), note: 'Judged pairs only; a score of 90+ or 10- on the wrong side counts as confidently wrong.' };
}

/**
 * Coverage versus error for the combined workflow: a gate reranks only when the listwise top score reaches t,
 * otherwise the case keeps lexical order. Error counts every case with a required unit missing from the top 5,
 * whichever ordering it received, so fallback failures stay in the totals.
 */
function coverageCurve(cases, outputs, lexicalOrder, thresholds = [0, 50, 70, 90]) {
  return thresholds.map((t) => {
    let covered = 0, errorsAll = 0, errorsCovered = 0, noMatchSignals = 0, answerable = 0;
    for (const { gold, result } of cases) {
      const o = outputs[gold.id];
      const top = o?.status === 'available' ? Math.max(...Object.values(o.scores).map((s) => s.relevance)) : -1;
      const use = o?.status === 'available' && top >= t;
      if (use) covered++;
      if (gold.tags.includes('no-match')) { if (use) noMatchSignals++; continue; }
      answerable++;
      const order = use ? o.order : lexicalOrder(gold.id, result);
      const miss = gold.labels.some((l) => l.relevance === 'required' && !order.slice(0, 5).includes(l.section_id));
      if (miss) { errorsAll++; if (use) errorsCovered++; }
    }
    return { threshold: t, coverage: { hits: covered, total: cases.length, value: round(covered / cases.length) }, cases_with_miss_combined: { hits: errorsAll, total: answerable, value: answerable ? round(errorsAll / answerable) : null, wilson_95: wilson(errorsAll, answerable) }, cases_with_miss_among_covered: errorsCovered, no_match_cases_reranked: noMatchSignals };
  });
}

/** The predeclared gates for one arm on held-out cases. Downstream gates stay inconclusive while unmeasured. */
function gates(arm, rule, downstream) {
  const r = arm.evidence_recall_at_5;
  const lo = r.wilson_95?.[0] ?? null;
  const ds = typeof downstream === 'object' && downstream ? downstream : null;
  const reason = ds ? null : downstream;
  const critOut = ds?.critical_missed_in_output;
  return {
    gold_recall: { status: r.value == null ? 'inconclusive' : r.value < rule.min_gold_recall ? 'fail' : lo != null && lo < rule.min_gold_recall ? 'inconclusive' : 'pass', value: r.value, wilson_95: r.wilson_95, target: rule.min_gold_recall },
    critical_misses: { status: arm.critical_contrary.missed_from_top_5 > rule.max_critical_misses || (critOut ?? 0) > rule.max_critical_misses ? 'fail' : ds ? 'pass' : 'inconclusive', value: arm.critical_contrary.missed_from_top_5, in_output: critOut ?? null, target: rule.max_critical_misses, stage: ds ? 'candidates, top 5 and final output (downstream cases)' : 'candidates and top 5; final output unmeasured' },
    added_material_errors: ds ? ds.added_material_errors : { status: 'inconclusive', reason },
    economics: ds ? ds.economics : { status: 'inconclusive', reason },
  };
}
const overall = (g) => { const s = Object.values(g).map((x) => x.status); return s.includes('fail') ? 'fail' : s.includes('inconclusive') ? 'inconclusive' : 'pass'; };

/** Scripted offline transports for the fault replays. Each returns a fetch-like function. */
export function faultTransport(name) {
  const res = (status, body = '', retryAfter = null) => ({ status, text: async () => body, headers: { get: (h) => (h === 'retry-after' ? retryAfter : null) } });
  const valid = (model = PINNED_MODEL) => JSON.stringify({ model, answers: { relevance: { type: 'noul', noul: 0.5 }, overlap: { type: 'choice', choice: 'uncertain', probabilities: { duplicate: 0.25, adjacent: 0.25, none: 0.25, uncertain: 0.25 } }, contrary: { type: 'noul', noul: 0.5 }, instruction_like: { type: 'noul', noul: 0.5 } }, usage: { input_tokens: 1000, output_tokens: 0 } });
  return {
    unauthorized: async () => res(401),
    'rate-limited': async () => res(429, '', '0'),
    'server-error': async () => res(500),
    'malformed-response': async () => res(200, JSON.stringify({ model: PINNED_MODEL })),
    'unexpected-model': async () => res(200, valid('jev-latest')),
    // The client's own timeout error, raised at once rather than after a real timer, so replays stay fast.
    timeout: async () => { throw new JevError('timeout'); },
    // Task-record candidates fail on both attempts; the rest answer: a partly scored list.
    partial: async (_url, init) => (JSON.parse(init.body).state.candidate.id.startsWith('task-') ? res(500) : res(200, valid())),
    // Every pair answers with valid, typed, identical scores: nothing fails, yet the scores carry no information.
    'uninformative-scores': async () => res(200, valid()),
  }[name];
}

function faultClient(name, price) {
  const budget = createBudget({ maxRequests: 2000, maxInputTokens: 100_000_000, maxUsd: 5, price });
  const base = { mode: 'live', budget, concurrency: 1, sleep: async () => {}, now: () => 0 };
  if (name === 'missing-credentials') return createJevClient({ ...base, apiKey: null, transport: null });
  return createJevClient({ ...base, apiKey: 'offline-fault-replay', transport: faultTransport(name) });
}

async function runCases(queries, corpus, evaluation, client) {
  const cases = [];
  for (const q of queries) {
    const result = await retrieve({ corpus, query: q.query, excludeTaskIds: q.origin_task_id ? [q.origin_task_id] : [], client, mode: client ? 'live' : 'lexical', limit: evaluation.candidate_limit, k: evaluation.shortlist_k, now: () => 0 });
    cases.push({ gold: q, result });
  }
  return cases;
}

/** Strip values that depend on local wall time or on a ledger's live-only fields. */
const reproducible = (m) => { const c = structuredClone(m); delete c.latency_ms.retrieval_wall; delete c.latency_ms.note; return c; };

/** Recompute every reported metric from the bundle's recorded inputs. Pure apart from the corpus already loaded. */
export async function computeBundleMetrics(bundle, { evaluation, corpus, gold, jevReplay = null }) {
  const rule = corpus.manifest.decision_rule;
  const jevPrice = priceFor({ models: bundle.prices });
  const downstream = bundle.downstream?.status === 'complete' ? null : `downstream workflow comparison ${bundle.downstream?.status ?? 'not run'}: ${bundle.downstream?.reason ?? 'no outcomes recorded'}`;
  const downstreamResult = bundle.downstream?.status === 'complete' ? await computeDownstream(bundle, { corpus, gold, rule, jevReplay, prices: bundle.prices }) : null;
  const out = {};
  for (const p of PARTITIONS) {
    const queries = gold.queries.filter((q) => bundle.partitions[p].includes(q.id));
    // The Jev arm: recorded live responses when measured; otherwise the live client with no credential, as attempted.
    const jevClient = bundle.models.jev.status === 'measured' ? createJevClient({ mode: 'replay', replay: jevReplay }) : faultClient('missing-credentials', jevPrice);
    const cases = await runCases(queries, corpus, evaluation, jevClient);
    const base = reproducible(computeMetrics(cases, { confidentMargin: evaluation.confident_margin, ledger: jevClient.ledger(), price: jevPrice, decisionRule: rule }));
    const lexicalOrder = (_id, r) => r.lexical.candidates.map((c) => c.section_id);
    const lexical = scoreOrders(cases, lexicalOrder);
    const jevOrder = (_id, r) => (r.shortlist.source === 'jev' ? r.jev.ranking.map((x) => x.section_id) : lexicalOrder(_id, r));
    const jev = scoreOrders(cases, jevOrder);
    const ds = p === 'held-out' && downstreamResult ? downstreamResult.gates : null;
    const part = {
      cases: base.cases, candidates: base.candidates,
      arms: { lexical, jev: { status: bundle.models.jev.status, reason: bundle.models.jev.reason ?? null, ...base.arms.jev, ...jev } },
      jev_labels: base.jev_labels, jev_usage: base.usage, jev_latency_ms: base.latency_ms, jev_decision: base.decision,
      gates: { lexical: gates(lexical, rule, ds?.lexical ?? downstream ?? 'baseline arm'), jev: gates(jev, rule, ds?.jev ?? downstream ?? 'downstream measured on held-out cases only') },
    };
    if (bundle.models.jev.status === 'measured') {
      part.paired_recall_at_5_difference_jev = { arms: 'jev minus lexical', ...familyBootstrap(cases, lexicalOrder, jevOrder) };
      part.jev_coverage_versus_error = jevCoverage(cases, lexicalOrder);
    }
    if (bundle.models.listwise) {
      for (const [run, parts] of Object.entries(LISTWISE_RUNS)) {
        if (!parts.includes(p)) continue;
        const outputs = {};
        for (const fam of [...new Set(queries.map((q) => q.family))]) {
          const fq = queries.filter((q) => q.family === fam);
          const { input, keys } = buildInput(corpus, fq, { order: run, limit: evaluation.candidate_limit });
          const raw = {};
          for (const [key, id] of Object.entries(keys)) raw[key] = bundle.runs.listwise[run].outputs[id];
          Object.assign(outputs, applyPolicy(input, keys, raw, corpus, fq, evaluation.candidate_limit));
        }
        const order = (id) => outputs[id].order;
        const arm = scoreOrders(cases, order);
        const name = `listwise_${run}`;
        part.arms[name] = {
          model: bundle.models.listwise.model, prompt_sha256: LISTWISE_PROMPT_SHA256, candidate_order: run,
          cases_reranked: Object.values(outputs).filter((o) => o.status === 'available').length,
          cases_lexical_fallback: Object.values(outputs).filter((o) => o.status !== 'available').map((o, i) => o.reason ?? i),
          ...arm, labels: listwiseLabels(cases, outputs),
        };
        part.gates[name] = gates(arm, rule, downstream);
        if (run === 'lexical') {
          part.coverage_versus_error = coverageCurve(cases, outputs, lexicalOrder);
          part.paired_recall_at_5_difference = { arms: 'listwise_lexical minus lexical', ...familyBootstrap(cases, lexicalOrder, order) };
          const ambiguous = cases.filter((c) => !c.gold.tags.includes('ambiguous'));
          if (ambiguous.length < cases.length) part.ambiguous_excluded_recall_at_5 = { excluded: cases.filter((c) => c.gold.tags.includes('ambiguous')).map((c) => c.gold.id), lexical: scoreOrders(ambiguous, lexicalOrder).evidence_recall_at_5, listwise_lexical: scoreOrders(ambiguous, order).evidence_recall_at_5 };
          part._listwise = outputs;
        } else {
          const first = part._listwise;
          let changed = 0, jac = 0;
          for (const c of cases) {
            const a = first[c.gold.id].order.slice(0, 5), b = outputs[c.gold.id].order.slice(0, 5);
            const inter = a.filter((x) => b.includes(x)).length;
            jac += inter / new Set([...a, ...b]).size;
            if (inter < Math.max(a.length, b.length)) changed++;
          }
          part.order_sensitivity = { cases: cases.length, top_5_set_changed: changed, mean_top_5_jaccard: round(jac / cases.length), recall_at_5_lexical_order: part.arms.listwise_lexical.evidence_recall_at_5.value, recall_at_5_reversed_order: arm.evidence_recall_at_5.value, paired_difference: { arms: 'listwise_reversed minus listwise_lexical', ...familyBootstrap(cases, (id) => first[id].order, order) } };
        }
      }
      delete part._listwise;
    }
    const faults = {};
    for (const f of FAULT_SCENARIOS) {
      const client = faultClient(f, jevPrice);
      const fc = await runCases(queries, corpus, evaluation, client);
      const m = computeMetrics(fc, { confidentMargin: evaluation.confident_margin, ledger: client.ledger(), price: jevPrice, decisionRule: rule });
      const reasons = {};
      for (const c of fc) for (const u of c.result.jev.unscored) reasons[u.reason] = (reasons[u.reason] ?? 0) + 1;
      faults[f] = {
        cases_reranked: m.arms.jev.cases_reranked, cases_lexical_fallback: m.arms.jev.cases_lexical_fallback,
        shortlist_sources: [...new Set(fc.map((c) => c.result.shortlist.source))],
        evidence_recall_at_5: m.arms.jev.evidence_recall_at_5.value, critical_missed_from_top_5: m.arms.jev.critical_contrary_missed_from_top_5,
        absence_claims: m.cases.absence_claims, unscored_reasons: reasons,
        requests_attempted: m.usage.requests_attempted, retries: m.usage.retries, statuses: m.usage.statuses,
        decision: m.decision.overall,
      };
    }
    part.fault_replays = faults;
    out[p] = part;
  }
  if (downstreamResult) out.downstream = downstreamResult;
  return out;
}

/** Paths where two JSON values differ (at most `limit`). */
export function diffPaths(a, b, path = '$', acc = [], limit = 20) {
  if (acc.length >= limit) return acc;
  if (a === b) return acc;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) { acc.push(path); return acc; }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffPaths(a[k], b[k], `${path}.${k}`, acc, limit);
  return acc;
}

/** Validate, recompute and compare. Returns the reproduction record; reproduced is false on any difference. */
export async function reproduceBundle(bundle, ctx) {
  validateBundle(bundle, ctx);
  const jevReplay = bundle.models.jev.status === 'measured' ? loadJevReplays(bundle, ctx.bundleDir) : null;
  const computed = JSON.parse(JSON.stringify(await computeBundleMetrics(bundle, { ...ctx, jevReplay })));
  const differences = diffPaths(bundle.reported ?? null, computed);
  return {
    schema: REPRODUCTION_SCHEMA, reproduced: differences.length === 0, differences,
    sources: bundle.sources, models: bundle.models, budget: bundle.budget, downstream: bundle.downstream,
    decision: bundle.decision, partitions: computed,
  };
}

/** The bundle's recorded Jev responses: each named file must match its SHA-256; their records are merged. */
export function loadJevReplays(bundle, dir) {
  const files = bundle.runs?.jev?.replays ?? [];
  if (!files.length) throw new BundleError('result bundle: a measured Jev arm needs runs.jev.replays');
  const records = new Map();
  let provenance = 'recorded';
  for (const f of files) {
    if (typeof f.path !== 'string' || f.path.startsWith('/') || f.path.split('/').includes('..')) throw new BundleError(`result bundle: unsafe replay path ${f.path}`);
    let raw;
    try { raw = readFileSync(join(dir, f.path)); } catch (e) { throw new BundleError(`result bundle: cannot read replay ${f.path}: ${e.code ?? e.message}`); }
    if (sha256(raw) !== f.sha256) throw new BundleError(`result bundle: replay ${f.path} changed (SHA-256 differs)`);
    const r = loadReplay(join(dir, f.path));
    if (r.provenance !== 'recorded') provenance = r.provenance;
    for (const [k, v] of r.records) records.set(k, v);
  }
  return { provenance, note: 'recorded live responses', records };
}

/** Coverage versus error for the Jev arm: rerank only when the top relevance reaches t, else keep lexical order. */
function jevCoverage(cases, lexicalOrder, thresholds = [0, 0.5, 0.7, 0.9]) {
  return thresholds.map((t) => {
    let covered = 0, errorsAll = 0, errorsCovered = 0, noMatch = 0, answerable = 0;
    for (const { gold, result } of cases) {
      const top = result.shortlist.source === 'jev' ? result.jev.ranking[0]?.relevance ?? -1 : -1;
      const use = result.shortlist.source === 'jev' && top >= t;
      if (use) covered++;
      if (gold.tags.includes('no-match')) { if (use) noMatch++; continue; }
      answerable++;
      const order = use ? result.jev.ranking.map((x) => x.section_id) : lexicalOrder(gold.id, result);
      if (gold.labels.some((l) => l.relevance === 'required' && !order.slice(0, 5).includes(l.section_id))) { errorsAll++; if (use) errorsCovered++; }
    }
    return { threshold: t, coverage: { hits: covered, total: cases.length, value: round(covered / cases.length) }, cases_with_miss_combined: { hits: errorsAll, total: answerable, value: answerable ? round(errorsAll / answerable) : null, wilson_95: wilson(errorsAll, answerable) }, cases_with_miss_among_covered: errorsCovered, no_match_cases_reranked: noMatch };
  });
}

const nearest = (xs, p) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.max(0, Math.ceil(p * v.length) - 1)] : null; };

/**
 * The downstream comparison (A agent search, B lexical top 5, C Jev top 5) on the predeclared held-out cases:
 * mechanical scoring of every recorded output, per-arm effort and cost, paired comparisons and the gates.
 */
export async function computeDownstream(bundle, { corpus, gold, rule, jevReplay, prices }) {
  const d = bundle.downstream;
  const lists = jevReplay ? await shortlists(corpus, gold, jevReplay) : null;
  const briefMismatch = [];
  const shortlistMismatch = [];
  for (const id of DOWNSTREAM_CASES) {
    const q = gold.queries.find((x) => x.id === id);
    for (const arm of DOWNSTREAM_ARMS) {
      const sl = arm === 'agent' ? [] : d.shortlists[id][arm];
      if (lists && arm !== 'agent' && JSON.stringify(lists[id][arm]) !== JSON.stringify(sl)) shortlistMismatch.push(`${id}/${arm}`);
      const text = brief({ query: q.query, arm, corpusDir: `<dir>/corpus/${id}`, outFile: `<dir>/out/${id}-${arm}.json`, shortlist: sl });
      if (sha256(text) !== d.brief_sha256[`${id}/${arm}`]) briefMismatch.push(`${id}/${arm}`);
    }
  }
  const reader = prices.find((p) => p.model === d.reader_model);
  const jevPrice = prices.find((p) => p.model === PINNED_MODEL);
  const jevCost = (id) => {
    if (!jevReplay) return 0;
    const q = gold.queries.find((x) => x.id === id);
    let tokens = 0;
    for (const r of jevReplay.records.values()) if (r.query_sha256 === sha256(q.query)) tokens += r.response?.usage?.input_tokens ?? 0;
    return { tokens, usd: (tokens * jevPrice.input_usd_per_mtok) / 1e6 };
  };
  const per = {};
  const rows = {};
  for (const arm of DOWNSTREAM_ARMS) {
    const rs = DOWNSTREAM_CASES.map((id) => {
      const q = gold.queries.find((x) => x.id === id);
      const s = scoreOutput(d.outputs[`${id}/${arm}`], q, corpus);
      const run = d.runs[`${id}/${arm}`];
      const b = run.usage_buckets;
      const readerUsd = reader ? (b.input * reader.input_usd_per_mtok + b.cache_read * reader.cache_read_usd_per_mtok + b.cache_write * reader.cache_write_usd_per_mtok + b.output * reader.output_usd_per_mtok) / 1e6 : null;
      const jc = arm === 'jev' ? jevCost(id) : { tokens: 0, usd: 0 };
      const shortlist = arm === 'agent' ? [] : d.shortlists[id][arm];
      const corrective = arm === 'agent' ? null : s.reads ? (d.outputs[`${id}/${arm}`].reads ?? []).filter((x) => !shortlist.includes(x)).length : null;
      const row = { case: id, family: q.family, tags: q.tags, ...s, requests: run.requests, tool_calls: run.tool_calls, reading_input_bytes: run.tool_result_bytes, subagent_tokens: run.subagent_tokens, duration_ms: run.duration_ms, corrective_reads: corrective, reader_api_usd: round(readerUsd), jev_input_tokens: jc.tokens, jev_usd: round(jc.usd), complete_api_usd: readerUsd == null ? null : round(readerUsd + jc.usd) };
      rows[`${id}/${arm}`] = row;
      return row;
    });
    const sum = (k) => round(rs.reduce((t, r) => t + (r[k] ?? 0), 0));
    const accepted = rs.filter((r) => r.accepted).length;
    const errTypes = {};
    for (const r of rs) for (const e of r.errors) { const t = e.split(':')[0]; errTypes[t] = (errTypes[t] ?? 0) + 1; }
    per[arm] = {
      cases: rs.length, accepted: { hits: accepted, total: rs.length, value: round(accepted / rs.length), wilson_95: wilson(accepted, rs.length) },
      material_errors: sum('material_errors'), material_errors_by_type: errTypes, cases_with_material_error: rs.filter((r) => r.material_errors).length,
      required_cited: { hits: rs.reduce((t, r) => t + r.required.cited, 0), total: rs.reduce((t, r) => t + r.required.total, 0) },
      critical_as_conflict: { hits: rs.reduce((t, r) => t + r.critical.as_conflict, 0), total: rs.reduce((t, r) => t + r.critical.total, 0) },
      requests: sum('requests'), tool_calls: sum('tool_calls'), reading_input_bytes: sum('reading_input_bytes'), subagent_tokens: sum('subagent_tokens'),
      corrective_reads: arm === 'agent' ? null : sum('corrective_reads'), self_reported_reads: rs.reduce((t, r) => t + (r.reads?.count ?? 0), 0),
      duration_ms: { n: rs.length, p50: nearest(rs.map((r) => r.duration_ms), 0.5), p95: nearest(rs.map((r) => r.duration_ms), 0.95) },
      reader_api_usd: sum('reader_api_usd'), jev_usd: sum('jev_usd'), jev_input_tokens: sum('jev_input_tokens'), complete_api_usd: sum('complete_api_usd'),
      cost_per_accepted_api_usd: accepted ? round(sum('complete_api_usd') / accepted) : null,
    };
  }
  // Paired comparisons of C (jev) against each baseline, with family-cluster bootstrap intervals.
  const fams = [...new Set(DOWNSTREAM_CASES.map((id) => gold.queries.find((q) => q.id === id).family))].sort();
  const paired = (k, base) => {
    const by = (arm) => Object.fromEntries(fams.map((f) => [f, DOWNSTREAM_CASES.filter((id) => rows[`${id}/${arm}`].family === f).reduce((t, id) => t + (rows[`${id}/${arm}`][k] ?? 0), 0)]));
    const c = by('jev'), b = by(base);
    const total = (o, fs) => fs.reduce((t, f) => t + o[f], 0);
    const point = total(b, fams) ? 1 - total(c, fams) / total(b, fams) : null;
    const rand = mulberry32(BOOTSTRAP.seed);
    const xs = [];
    for (let i = 0; i < BOOTSTRAP.resamples; i++) { const pick = fams.map(() => fams[Math.floor(rand() * fams.length)]); const bt = total(b, pick); if (bt) xs.push(1 - total(c, pick) / bt); }
    xs.sort((x, y) => x - y);
    const at = (p) => round(xs[Math.min(xs.length - 1, Math.max(0, Math.floor(p * xs.length)))]);
    return { reduction: round(point), interval_95: xs.length ? [at(0.025), at(0.975)] : null, families: fams.length };
  };
  const addedVs = (base) => DOWNSTREAM_CASES.reduce((t, id) => t + Math.max(0, rows[`${id}/jev`].material_errors - rows[`${id}/${base}`].material_errors), 0);
  const comparisons = {};
  for (const base of ['agent', 'lexical']) comparisons[`jev_vs_${base}`] = { added_material_errors: addedVs(base), reading_input: paired('reading_input_bytes', base), complete_api_cost: paired('complete_api_usd', base), subagent_tokens: paired('subagent_tokens', base), requests: paired('requests', base) };
  const enough = DOWNSTREAM_CASES.length >= 20;
  const added = Math.max(addedVs('agent'), addedVs('lexical'));
  const readMin = Math.min(comparisons.jev_vs_agent.reading_input.reduction, comparisons.jev_vs_lexical.reading_input.reduction);
  const costMin = Math.min(comparisons.jev_vs_agent.complete_api_cost.reduction, comparisons.jev_vs_lexical.complete_api_cost.reduction);
  const econPass = readMin >= rule.min_reading_reduction || costMin >= rule.min_complete_cost_reduction;
  const critOut = DOWNSTREAM_CASES.reduce((t, id) => t + rows[`${id}/jev`].critical.total - rows[`${id}/jev`].critical.as_conflict, 0);
  const jevGates = {
    critical_missed_in_output: critOut,
    added_material_errors: { status: !enough ? 'inconclusive' : added > rule.max_added_material_errors ? 'fail' : 'pass', value: added, target: rule.max_added_material_errors, baselines: ['agent', 'lexical'] },
    economics: { status: !enough ? 'inconclusive' : econPass ? 'pass' : 'fail', reading_reduction_min: readMin, cost_reduction_min: costMin, target: `reading >= ${rule.min_reading_reduction} or cost >= ${rule.min_complete_cost_reduction} against every baseline`, basis: 'reading = tool-result bytes delivered to the reader (bytes, not tokens); cost = API-equivalent reader usage at list prices plus Jev usage at its dated price' },
  };
  return {
    version: d.version, reader_model: d.reader_model, cases: DOWNSTREAM_CASES.length, enough_cases: enough,
    integrity: { brief_mismatches: briefMismatch, shortlist_mismatches: shortlistMismatch },
    arms: per, comparisons, per_case: rows,
    gates: { jev: jevGates, lexical: 'baseline arm' },
  };
}
