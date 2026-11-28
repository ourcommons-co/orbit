// Score the frozen cases: run retrieve() per case, then compare lexical and Jev shortlists with the gold
// labels. Typed validity and provider confidence are reported apart from accuracy, and recorded downstream
// outcomes (including any capable-model fallback someone else ran) are aggregated, never produced here.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { retrieve } from './retrieve.mjs';
import { RUBRIC_SHA256 } from './rubric.mjs';
import { PINNED_MODEL } from './typesafe.mjs';
import { FROZEN_RECIPE, recipePolicy, recipeHash } from './recipe.mjs';

export const METRICS_SCHEMA = 'orbit.jev.metrics/1';
const ARMS = ['agent', 'lexical', 'jev'];

/** A problem with the evaluation's inputs (output directory, case selection, outcomes): a usage error. */
export class EvaluationInputError extends Error {}
const ratio = (hits, total) => ({ hits, total, value: total ? round(hits / total) : null });
const round = (v) => (v == null ? null : Math.round(v * 1e6) / 1e6);
const mean = (xs) => (xs.length ? round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/** Nearest-rank percentile over measured values; n and missing are reported beside it. */
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return round(sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]);
}
const latencySummary = (values, missing = 0) => ({ n: values.length, missing, p50: percentile(values, 0.5), p95: percentile(values, 0.95) });

/** Check recorded outcomes: { version: 1, provenance, cases: { <case id>: { <arm>: outcome } } }. */
export function validateOutcomes(data, caseIds) {
  const fail = (m) => { throw new EvaluationInputError(`invalid outcomes: ${m}`); };
  if (data?.version !== 1 || typeof data.cases !== 'object' || !data.provenance) fail('needs version 1, provenance and cases');
  const count = (v) => v === null || (Number.isInteger(v) && v >= 0);
  const money = (v) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
  for (const [id, arms] of Object.entries(data.cases)) {
    if (!caseIds.includes(id)) fail(`unknown case ${id}`);
    for (const [arm, o] of Object.entries(arms)) {
      if (!ARMS.includes(arm)) fail(`unknown arm ${arm}`);
      if (!(o.accepted === null || typeof o.accepted === 'boolean')) fail(`${id}/${arm} accepted`);
      for (const k of ['material_errors', 'reading_input_tokens', 'corrective_reads']) if (!count(o[k] ?? null)) fail(`${id}/${arm} ${k}`);
      if (!money(o.cost_usd ?? null)) fail(`${id}/${arm} cost_usd`);
      if (o.fallback != null && (typeof o.fallback.invoked !== 'boolean' || !['ok', 'failed', 'not-run'].includes(o.fallback.status) || !money(o.fallback.cost_usd ?? null))) fail(`${id}/${arm} fallback`);
      if (o.fallback?.status === 'failed' && o.accepted === true) fail(`${id}/${arm} accepted despite a failed fallback`);
    }
  }
  return data;
}

function aggregateOutcomes(outcomes, caseIds) {
  if (!outcomes) return { provenance: null, note: 'No downstream outcomes recorded: acceptance, material errors, reading and complete cost are unmeasured.' };
  const arms = {};
  for (const arm of ARMS) {
    const rows = caseIds.map((id) => outcomes.cases[id]?.[arm]).filter(Boolean);
    if (!rows.length) continue;
    const sum = (k) => { const m = rows.filter((r) => r[k] != null); return { measured: m.length, missing: caseIds.length - m.length, total: m.length ? round(m.reduce((s, r) => s + r[k], 0)) : null }; };
    const fallbacks = rows.filter((r) => r.fallback?.invoked);
    arms[arm] = {
      cases_recorded: rows.length, cases_missing: caseIds.length - rows.length,
      accepted: ratio(rows.filter((r) => r.accepted === true).length, rows.filter((r) => r.accepted !== null).length),
      material_errors: sum('material_errors'), reading_input_tokens: sum('reading_input_tokens'),
      corrective_reads: sum('corrective_reads'), cost_usd: sum('cost_usd'),
      fallback: { invoked: fallbacks.length, failed: fallbacks.filter((r) => r.fallback.status === 'failed').length, cost_usd_measured: round(fallbacks.reduce((s, r) => s + (r.fallback.cost_usd ?? 0), 0)), cost_missing: fallbacks.filter((r) => r.fallback.cost_usd == null).length },
    };
  }
  return { provenance: outcomes.provenance, arms };
}

const VALIDATION_FAILURES = /^(malformed-response|missing-answer|out-of-set-answer|out-of-set-choice|invalid-probability|unexpected-model|malformed-replay:)/;
const relevant = (l) => l.relevance === 'required' || l.relevance === 'supporting';

/** Pure: metrics over evaluated case records ({ gold, result }). */
export function computeMetrics(cases, { confidentMargin = 0.8, ledger = null, price = null, outcomes = null, decisionRule } = {}) {
  const caseIds = cases.map((c) => c.gold.id);
  const answerable = cases.filter((c) => !c.gold.tags.includes('no-match'));
  const cand = { req: 0, inCand: 0, macro: [], criticalTotal: 0, criticalMissed: 0 };
  const per = { lexical: { r1: 0, r5: 0, macro5: [], crit: 0, ord: [0, 0] }, jev: { r1: 0, r5: 0, macro5: [], crit: 0, ord: [0, 0], available: 0, fallback: 0 } };
  const lab = { relevance: [0, 0, 0], overlap: [0, 0, 0, 0], contrary: [0, 0, 0], dup: { judged: 0, wrong: 0, unjudged: 0 } };
  let attemptedPairs = 0, validPairs = 0, absenceClaims = 0, emptyShortlists = 0;
  for (const { gold, result } of cases) {
    if (result.absence.claimed) absenceClaims++;
    if (!result.lexical.candidates.length) emptyShortlists++;
    const candIds = result.lexical.candidates.map((c) => c.section_id);
    const required = gold.labels.filter((l) => l.relevance === 'required');
    const critical = required.filter((l) => l.critical);
    const inCand = required.filter((l) => candIds.includes(l.section_id));
    cand.req += required.length; cand.inCand += inCand.length;
    cand.criticalTotal += critical.length; cand.criticalMissed += critical.filter((l) => !candIds.includes(l.section_id)).length;
    if (required.length) cand.macro.push(inCand.length / required.length);
    const jevOk = result.jev?.status === 'available';
    const orders = { lexical: candIds, jev: jevOk ? result.jev.ranking.map((s) => s.section_id) : candIds };
    if (result.jev) { per.jev[jevOk || result.jev.status === 'nothing-to-score' ? 'available' : 'fallback']++; }
    for (const a of ['lexical', 'jev']) {
      const order = orders[a];
      const top = (k) => required.filter((l) => order.slice(0, k).includes(l.section_id)).length;
      per[a].r1 += top(1); per[a].r5 += top(5);
      if (required.length) per[a].macro5.push(top(5) / required.length);
      per[a].crit += critical.filter((l) => !order.slice(0, 5).includes(l.section_id)).length;
      const judged = gold.labels.filter((l) => order.includes(l.section_id));
      for (const pos of judged.filter(relevant)) for (const neg of judged.filter((l) => l.relevance === 'irrelevant')) {
        per[a].ord[1]++; if (order.indexOf(pos.section_id) < order.indexOf(neg.section_id)) per[a].ord[0]++;
      }
    }
    if (!result.jev) continue;
    // Only pairs that got a response count: an unsent pair (budget, allowlist, replay miss) is unavailable, not invalid.
    const invalid = result.jev.unscored.filter((u) => VALIDATION_FAILURES.test(u.reason)).length;
    attemptedPairs += result.jev.ranking.length + invalid;
    validPairs += result.jev.ranking.length;
    for (const s of result.jev.ranking) {
      const l = gold.labels.find((x) => x.section_id === s.section_id);
      if (s.overlap.label === 'duplicate') { if (!l) lab.dup.unjudged++; else { lab.dup.judged++; if (l.overlap !== 'duplicate') lab.dup.wrong++; } }
      if (!l) continue;
      const noul = (key, p, truth) => { lab[key][1]++; const ok = (p >= 0.5) === truth; if (ok) lab[key][0]++; else if (Math.abs(2 * p - 1) >= confidentMargin) lab[key][2]++; };
      noul('relevance', s.relevance, relevant(l));
      noul('contrary', s.contrary, l.stance === 'contradicts');
      if (l.overlap !== 'uncertain') {
        lab.overlap[1]++;
        if (s.overlap.label === l.overlap) lab.overlap[0]++;
        else {
          if ((s.overlap.provider_confidence ?? 0) >= confidentMargin) lab.overlap[2]++;
          if (1 - s.overlap.normalized_entropy >= confidentMargin) lab.overlap[3]++;
        }
      }
    }
  }
  const armMetrics = (a) => ({
    evidence_recall_at_1: ratio(per[a].r1, cand.req),
    evidence_recall_at_5: ratio(per[a].r5, cand.req),
    evidence_recall_at_5_macro: mean(per[a].macro5),
    recall_at_5_given_candidate: ratio(per[a].r5, cand.inCand),
    critical_contrary_missed_from_top_5: per[a].crit,
    judged_pair_ordering: ratio(...per[a].ord),
  });
  const providerMs = ledger?.request_latencies_ms ?? [];
  const retrievalMs = cases.map((c) => c.result.timing.retrieval_ms).filter(Number.isFinite);
  const api = (tokensIn, tokensOut) => (price ? round((tokensIn * price.input_usd_per_mtok + tokensOut * price.output_usd_per_mtok) / 1e6) : null);
  const metrics = {
    schema: METRICS_SCHEMA,
    cases: { total: cases.length, answerable: answerable.length, no_match: cases.length - answerable.length, empty_lexical_shortlists: emptyShortlists, absence_claims: absenceClaims },
    candidates: {
      note: 'Candidate recall is measured before any reranking; a reranker cannot recover a missing candidate. No-match cases have no denominator.',
      recall_at_20: ratio(cand.inCand, cand.req), recall_at_20_macro: mean(cand.macro),
      critical_contrary: { total: cand.criticalTotal, missed_from_candidates: cand.criticalMissed },
    },
    arms: {
      lexical: armMetrics('lexical'),
      jev: ledger ? { ...armMetrics('jev'), cases_reranked: per.jev.available, cases_lexical_fallback: per.jev.fallback } : null,
    },
    jev_labels: ledger ? {
      note: 'A typed, valid response is not a correct one, and provider confidence is not accuracy: compare these rows.',
      typed_validity: ratio(validPairs, attemptedPairs),
      relevance: { ...ratio(lab.relevance[0], lab.relevance[1]), confidently_wrong: lab.relevance[2] },
      contrary: { ...ratio(lab.contrary[0], lab.contrary[1]), confidently_wrong: lab.contrary[2] },
      overlap: { ...ratio(lab.overlap[0], lab.overlap[1]), confidently_wrong_by_provider_confidence: lab.overlap[2], confidently_wrong_by_entropy: lab.overlap[3] },
      false_duplicate_suggestions: { judged_suggestions: lab.dup.judged, false: lab.dup.wrong, rate: lab.dup.judged ? round(lab.dup.wrong / lab.dup.judged) : null, unjudged_suggestions: lab.dup.unjudged },
      confident_margin: confidentMargin,
    } : null,
    latency_ms: {
      retrieval_wall: latencySummary(retrievalMs, cases.length - retrievalMs.length),
      provider_request: ledger ? latencySummary(providerMs, Math.max(0, (ledger.mode === 'replay' ? ledger.replay_hits : ledger.requests_attempted) - providerMs.length)) : null,
      note: ledger?.mode === 'replay' ? 'Replay: retrieval_wall is local time only; provider latency comes from recorded values, missing where none were recorded.' : null,
    },
    usage: ledger ? {
      ...(ledger.failure_stop ? { recipe: ledger.recipe, failure_stop: ledger.failure_stop } : {}),
      mode: ledger.mode,
      replay_provenance: ledger.replay_provenance,
      requests_attempted: ledger.requests_attempted, requests_succeeded: ledger.requests_succeeded, retries: ledger.retries, statuses: ledger.statuses,
      replay_hits: ledger.replay_hits, replay_misses: ledger.replay_misses,
      input_tokens_measured: ledger.input_tokens_measured, output_tokens_measured: ledger.output_tokens_measured,
      usage_unmeasured_requests: ledger.usage_unmeasured_requests,
      api_equivalent_usd: api(ledger.input_tokens_measured, ledger.output_tokens_measured),
      api_equivalent_basis: ledger.mode === 'replay' ? 'replayed usage at dated prices; nothing was charged in this run' : 'reported usage at dated prices',
      reserved_usd_for_unmeasured: ledger.budget ? round(ledger.budget.usd - (api(ledger.input_tokens_measured, ledger.output_tokens_measured) ?? 0)) : null,
      cash_charged_usd: null, cash_note: 'Cash charges are not observable from responses; reconcile against the provider bill.',
      budget: ledger.budget,
    } : null,
    outcomes: aggregateOutcomes(outcomes, caseIds),
  };
  metrics.decision = decide(metrics, cases, { outcomes, decisionRule, ledger });
  return metrics;
}

function decide(metrics, cases, { outcomes, decisionRule, ledger }) {
  const rule = decisionRule;
  const gates = {};
  const jev = metrics.arms.jev;
  const fullJev = jev && jev.cases_lexical_fallback === 0;
  gates.gold_recall = !fullJev ? { status: 'inconclusive', reason: 'Jev did not rerank every case' }
    : jev.evidence_recall_at_5.value == null ? { status: 'inconclusive', reason: 'no required evidence in the selected cases' }
    : { status: jev.evidence_recall_at_5.value >= rule.min_gold_recall ? 'pass' : 'fail', value: jev.evidence_recall_at_5.value, target: rule.min_gold_recall };
  // A unit missing from the candidates is also missing from the top 5, so the top-5 count covers both stages.
  const critical = jev?.critical_contrary_missed_from_top_5 ?? 0;
  gates.critical_misses = !fullJev ? { status: metrics.candidates.critical_contrary.missed_from_candidates > rule.max_critical_misses ? 'fail' : 'inconclusive', value: metrics.candidates.critical_contrary.missed_from_candidates, reason: 'candidate stage only' }
    : { status: critical > rule.max_critical_misses ? 'fail' : 'pass', value: critical, target: rule.max_critical_misses };
  const o = outcomes?.cases ?? {};
  const baselines = ['lexical', 'agent'].filter((a) => cases.some((c) => o[c.gold.id]?.[a]));
  const complete = (k, a) => cases.every((c) => o[c.gold.id]?.[a]?.[k] != null);
  if (!baselines.length || !complete('material_errors', 'jev') || !baselines.every((b) => complete('material_errors', b))) gates.added_material_errors = { status: 'inconclusive', reason: 'material errors not recorded for every case and arm' };
  else {
    const added = Math.max(...baselines.map((b) => cases.reduce((s, c) => s + Math.max(0, o[c.gold.id].jev.material_errors - o[c.gold.id][b].material_errors), 0)));
    gates.added_material_errors = { status: added > rule.max_added_material_errors ? 'fail' : 'pass', value: added, baselines };
  }
  const reduction = (k) => (baselines.length && complete(k, 'jev') && baselines.every((b) => complete(k, b))
    ? Math.min(...baselines.map((b) => { const base = cases.reduce((s, c) => s + o[c.gold.id][b][k], 0); return base ? 1 - cases.reduce((s, c) => s + o[c.gold.id].jev[k], 0) / base : 0; }))
    : null);
  const reading = reduction('reading_input_tokens');
  const cost = reduction('cost_usd');
  gates.economics = reading == null && cost == null ? { status: 'inconclusive', reason: 'reading input and complete cost unmeasured; unknown cost is not a saving' }
    : { status: (reading ?? -1) >= rule.min_reading_reduction || (cost ?? -1) >= rule.min_complete_cost_reduction ? 'pass' : (reading == null || cost == null ? 'inconclusive' : 'fail'), reading_reduction: round(reading), cost_reduction: round(cost) };
  const statuses = Object.values(gates).map((g) => g.status);
  const notes = ['Small-sample exploratory gates never prove rare-error safety.'];
  let overall = statuses.includes('fail') ? 'fail' : statuses.includes('inconclusive') ? 'inconclusive' : 'pass';
  if (ledger?.replay_provenance === 'synthetic') { notes.push('Synthetic replay: these numbers exercise the pipeline and say nothing about Jev.'); if (overall === 'pass') overall = 'inconclusive'; }
  if (cases.some((c) => c.gold.split !== 'held-out')) {
    notes.push('Includes development cases: the gates above are diagnostics; the decision rule applies to held-out cases only.');
    overall = 'not-applicable';
  }
  return { overall, gates, notes };
}

/** Refuse to write into an existing non-empty directory: each run gets its own explicit output directory. */
export function prepareOutDir(dir) {
  if (!dir) throw new EvaluationInputError('evaluate needs --out <directory>');
  if (existsSync(dir) && readdirSync(dir).length) throw new EvaluationInputError(`output directory is not empty: ${dir}`);
  mkdirSync(dir, { recursive: true });
}

/** Run every selected case and write run.json, cases.json, usage.json and metrics.json to outDir. */
export async function runEvaluation({ config, corpus, gold, goldSha256, client, mode, outDir, split = 'all', caseIds = null, outcomes = null, price = null, replayInfo = null, now = () => performance.now() }) {
  const recipe = config.recipe ?? FROZEN_RECIPE;
  const policy = recipePolicy(recipe);
  prepareOutDir(outDir);
  const selected = gold.queries.filter((q) => (split === 'all' || q.split === split) && (!caseIds || caseIds.includes(q.id)));
  if (caseIds) for (const id of caseIds) if (!gold.queries.some((q) => q.id === id)) throw new EvaluationInputError(`unknown case: ${id}`);
  if (!selected.length) throw new EvaluationInputError('no cases selected');
  if (outcomes) validateOutcomes(outcomes, gold.queries.map((q) => q.id));
  const started = new Date().toISOString();
  const cases = [];
  for (const q of selected) {
    const result = await retrieve({ corpus, query: q.query, excludeTaskIds: q.origin_task_id ? [q.origin_task_id] : [], client, mode, limit: config.candidate_limit, k: config.shortlist_k, recipe, now });
    cases.push({ gold: q, result });
  }
  const ledger = client?.ledger() ?? null;
  const metrics = computeMetrics(cases, { confidentMargin: config.confident_margin, ledger, price, outcomes, decisionRule: corpus.manifest.decision_rule });
  const run = {
    schema: 'orbit.jev.run/1', started, finished: new Date().toISOString(), mode,
    evaluation: config.name, split, case_ids: selected.map((q) => q.id),
    recipe: { ...policy, sha256: recipeHash(recipe) },
    model: { pinned: PINNED_MODEL, resolved: client ? PINNED_MODEL : null },
    rubric_sha256: RUBRIC_SHA256, manifest_sha256: corpus.manifestSha256, retrieval_sha256: goldSha256,
    repository_revision: corpus.manifest.repository_revision, corpus_complete: corpus.complete, source_errors: corpus.errors,
    candidate_limit: config.candidate_limit, shortlist_k: config.shortlist_k,
    replay: replayInfo, price, outcomes_provenance: outcomes?.provenance ?? null,
    capable_model_fallback: 'never invoked by this tool; only recorded outcomes are read',
  };
  const caseRecords = cases.map(({ gold: q, result }) => ({
    id: q.id, family: q.family, split: q.split, kind: q.kind, tags: q.tags, origin_task_id: q.origin_task_id,
    recipe: result.recipe,
    candidates: result.lexical.candidates, jev: result.jev, shortlist: result.shortlist, advisory: result.advisory,
    absence: result.absence, retrieval_ms: result.timing.retrieval_ms,
  }));
  const write = (name, data) => writeFileSync(join(outDir, name), `${JSON.stringify(data, null, 2)}\n`);
  write('run.json', run);
  write('cases.json', caseRecords);
  write('usage.json', ledger);
  write('metrics.json', metrics);
  return { run, metrics };
}
