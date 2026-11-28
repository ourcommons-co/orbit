// Read-only Router view. Raw launch lines are authoritative; report.json and ledger-rows.json are disposable caches.
import { readEvidence } from '../morse/evidence.mjs';
import { readState as readMorseState } from '../morse/store.mjs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { HARNESSES, MODELS } from '../../chain/harnesses.mjs';
import { readPlanCache, planCacheFile } from '../../ops/plan-limits.mjs';
import { OUTCOME_LIMITATIONS } from '../../ops/backlog_ledger.mjs';
import { readConfig } from '../../plugin/lib/config.mjs';
import { readGates, surfaceGateView, privateRouterDir, routerDir } from './gates.mjs';
import { readStore } from './grants.mjs';
import { AUTOMATIC_GATES, MODES, routerMode } from './modes.mjs';
import { logSignature, OUTCOMES, readLaunches, RECEIPTS } from './launch-log.mjs';
import { cacheWrite, ledgerForReport, mainHead, readCache, HOUR } from './report-cache.mjs';
import { budgetSummary, readBudget } from './budget.mjs';
import { effectiveActivationGates, readActivation } from './activation.mjs';

export function episodeMetrics(rows, ledgerRows = [], reservations = {}) {
  rows = rows.map(row => {
    const paid = reservations[row.id], advice = reservations[row.policy?.advice?.reservation];
    return { ...row, ...(paid?.state === 'settled' ? { paid_usd: paid.spent } : {}),
      ...(advice?.state === 'settled' ? { policy: { ...row.policy, advice: { ...row.policy.advice, paid_usd: advice.spent } } } : {}) };
  });
  const ledger = new Map((ledgerRows ?? []).map(r => [r.id, r]));
  const completed = rows.filter(r => r.attempt_outcome != null);
  const byId = new Map(rows.map(r => [r.id, r]));
  const episodeKey = row => {
    const root = row.site === 'child' ? byId.get(row.run) ?? row : row;
    return root.task ?? (root.site === 'batch' && root.unit != null ? `${root.run}:unit-${root.unit}` : root.run) ?? root.id;
  };
  const completedEpisodes = new Set(completed.filter(r => r.site !== 'child').map(episodeKey)).size;
  const profileKey = c => c ? `${c.harness}/${c.provider ?? 'unknown'}/${c.model ?? 'unknown'}@${c.effort ?? 'unknown'}` : 'unknown';
  const episodes = rows.map(r => ({ id: r.id, task: r.task, run: r.run, recommendation: r.chosen, executed: r.executed,
    observed: r.observed ?? null, receipt: r.receipt, policy: r.policy ?? null, authority: r.qualification ?? r.authority,
    reasons: r.reasons, first_attempt: r.recovery == null, recovery: r.recovery ?? null, outcome: r.attempt_outcome ?? null,
    acceptance: ledger.get(r.task)?.objective_outcome ?? null, later_repairs: ledger.get(r.task)?.objective_outcome?.defects ?? null,
    tokens: r.tokens ?? null, paid_usd: r.paid_usd ?? null, subscription_estimate_usd: r.subscription_estimate_usd ?? null, elapsed_ms: r.elapsed_ms ?? null,
    classification_cost: r.policy?.advice ? { paid_usd: r.policy.advice.paid_usd ?? null, reservation: r.policy.advice.reservation ?? null } : null }));
  const recommendations = completedEpisodes < 10 ? [] : [
    { subject: 'fallbacks', counts: counts(rows.filter(r => r.policy?.fallback), r => r.policy?.source), action: 'Inspect frequently unavailable profiles and incomplete characterization; retain the current policy until explicitly changed.' },
    { subject: 'recovery', counts: counts(rows.filter(r => r.recovery), r => profileKey(r.executed)), action: 'Compare first-attempt and recovery outcomes within the same work class.' },
    { subject: 'resources', profiles: [...new Set(completed.map(r => profileKey(r.executed)))].map(key => {
      const group = completed.filter(r => profileKey(r.executed) === key), costs = group.map(r => r.paid_usd).filter(Number.isFinite);
      return { profile: key, attempts: group.length, paid_usd: costs.length ? costs.reduce((a, b) => a + b, 0) : null, unknown_cost: group.length - costs.length };
    }), action: 'Inspect profiles consuming disproportionate paid spend; unknown cost is not zero.' },
  ];
  return { completed: completedEpisodes, completed_attempts: completed.length, recommendation_due: completedEpisodes >= 10, cadence: 'after ten completions, then daily on report', episodes, recommendations };
}

export const DAY = 24 * 60 * 60 * 1000;
const fold = model => model?.replace(/\[[^\]]*\]$/, '') ?? null;
const modelKey = c => `${c?.harness ?? '?'}/${fold(c?.model) ?? '?'}`;
const counts = (rows, key, values = []) => {
  const result = Object.fromEntries(values.map(k => [k, 0]));
  for (const row of rows) { const k = key(row); if (k != null) result[k] = (result[k] ?? 0) + 1; }
  return result;
};
const rate = values => values.length ? values.filter(Boolean).length / values.length : null;
const recent = (rows, days, now) => rows.filter(r => Date.parse(r.at) >= now - days * DAY);
const lower = r => MODES.indexOf(r.mode) < MODES.indexOf(r.main_mode);

export function launchTotals(rows, ledgerRows = []) {
  const ledger = new Map((ledgerRows ?? []).map(r => [r.id, r]));
  return { total: rows.length, by_outcome: counts(rows, r => r.outcome, OUTCOMES), by_site: counts(rows, r => r.site, ['interactive', 'batch', 'headless']),
    by_harness: counts(rows, r => r.fixed.harness, Object.keys(HARNESSES)), model_unknown: rows.filter(r => r.executed && !r.executed.model && !(ledger.get(r.task)?.harness === r.executed.harness && ledger.get(r.task)?.model)).length,
    ran_lower: rows.filter(lower).length, receipts: counts(rows, r => r.receipt, RECEIPTS),
    // Why a launch kept its default: a policy's manual-unrouted, the operator's own model, or nothing said.
    kept_default_by_reason: counts(rows.filter(r => r.outcome === 'kept-default'), r => r.reasons[0] ?? 'unexplained') };
}

/** Correct holds/refusals are not failures to route. Keep one item per diagnostic code and launch. */
export function launchProblems(rows, now) {
  const items = rows.flatMap(r => {
    const codes = new Set();
    if (r.outcome === 'error') for (const code of r.reasons.length ? r.reasons : ['launch-site-error']) codes.add(code);
    if (r.mode === 'automatic') for (const c of r.reasons) {
      if (['gate-store-unreadable', 'automatic-unavailable', 'site-harness', 'worker-home-required'].includes(c) || (c === 'no-decision' && r.task)) codes.add(c);
    }
    if (MODES.indexOf(r.mode) > MODES.indexOf(r.main_mode) || r.reasons.includes('mode-raise-refused')) codes.add('mode-raise-refused');
    if (r.receipt === 'mismatch') codes.add('receipt-mismatch');
    return [...codes].map(code => ({ at: r.at, site: r.site, task: r.task, code }));
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { last_24h: recent(items, 1, now).length, last_7d: recent(items, 7, now).length, items };
}

export function shadowTotals(rows) {
  const shadow = rows.filter(r => r.shadow);
  if (!shadow.length) return null;
  return { recorded: shadow.length, would_differ: shadow.filter(r => r.shadow.disagrees === true).length,
    would_refuse: shadow.filter(r => r.reasons.includes('decision-refused')).length,
    unknown: shadow.filter(r => r.shadow.disagrees == null).length };
}

/** Join once per task per model. An unknown executed model can be supplied by that task's ledger row. */
export function modelMetrics(rows, ledgerRows, { hasLog = true } = {}) {
  const ledger = new Map((ledgerRows ?? []).map(r => [r.id, r]));
  const groups = new Map(MODELS.map(m => [modelKey({ harness: m.harness, model: m.id }), { harness: m.harness, model: m.id, label: m.id, rows: [], tasks: new Map() }]));
  for (const row of rows) {
    const task = ledger.get(row.task), executed = row.executed ?? (task?.model ? { harness: task.harness, model: task.model } : null);
    if (!executed) continue;
    const c = { harness: executed.harness, model: executed.model ?? (task?.harness === executed.harness ? task.model : null) };
    if (!c.model) continue;
    const key = modelKey(c);
    if (!groups.has(key)) groups.set(key, { ...c, label: `${c.model} (not on roster)`, rows: [], tasks: new Map() });
    const group = groups.get(key); group.rows.push(row);
    // An outcome belongs to the configuration named by the ledger, not every model that attempted the task.
    if (task && modelKey(task) === key) group.tasks.set(task.id, task);
  }
  return [...groups.values()].map(g => {
    const tasks = [...g.tasks.values()], fp = tasks.map(t => t.first_pass).filter(v => typeof v === 'boolean');
    const rework = tasks.map(t => {
      if (t.ci_attempts > 1 || t.refusals > 0 || t.objective_outcome?.defects?.length > 0) return true;
      return typeof t.first_pass === 'boolean' || Number.isFinite(t.ci_attempts) ? false : null;
    }).filter(v => v !== null);
    const costs = tasks.map(t => t.cost_usd).filter(Number.isFinite);
    return { harness: g.harness, model: g.model, label: g.label, launches: hasLog ? g.rows.length : null,
      by_outcome: hasLog ? counts(g.rows, r => r.outcome, OUTCOMES) : null, receipts: hasLog ? counts(g.rows, r => r.receipt, RECEIPTS) : null,
      share: hasLog && rows.length ? g.rows.length / rows.length : null, first_pass: rate(fp), rework: rate(rework),
      cost_per_task: costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : null,
      n: { launches: hasLog ? g.rows.length : null, ledger: ledgerRows === null ? null : tasks.length, cost: ledgerRows === null ? null : costs.length, first_pass: fp.length, rework: rework.length } };
  });
}

function storesForReport(main) {
  const coverage = {}, records = {};
  for (const name of ['qualifications', 'incumbents']) {
    if (!existsSync(join(routerDir(main), `${name}.json`))) { records[name] = []; coverage[name] = { status: 'none-recorded', why: null }; continue; }
    try { records[name] = readStore(main, name); coverage[name] = { status: 'read', why: null }; }
    catch (e) { records[name] = null; coverage[name] = { status: 'unknown', why: e.message }; }
  }
  // Exclusions have no writer until the pane controls task. Missing means no exclusions, malformed means unknown.
  const file = join(routerDir(main), 'excluded.json');
  const excluded = existsSync(file) ? readCache(file) : [];
  records.excluded = Array.isArray(excluded) ? excluded : null;
  coverage.excluded = { status: records.excluded ? 'read' : 'unknown', why: records.excluded ? null : 'excluded.json is not a list' };
  return { coverage, records };
}

function modelStatus(model, stores, availability, now) {
  const matches = r => modelKey(r) === modelKey(model);
  const exclusion = stores.excluded?.find(matches) ?? null;
  const qualifications = stores.qualifications?.filter(matches), current = qualifications?.filter(q => Date.parse(q.expires_at) > now) ?? [];
  const grant = current.find(q => q.authority === 'evidence') ?? current[0];
  const incumbents = stores.incumbents?.filter(r => r.harness === model.harness);
  const incumbent = incumbents?.length ? incumbents.some(matches) : fold(HARNESSES[model.harness]?.default_model) === fold(model.model);
  const unknown = stores.excluded === null || stores.qualifications === null || stores.incumbents === null;
  const status = exclusion ? 'off' : unknown ? null : grant ? (grant.authority === 'operator-exception' ? 'granted' : 'proven') : incumbent ? 'default' : qualifications?.length ? 'expired' : 'unproven';
  const quota = availability[model.harness]?.state;
  return { status, available: unknown ? null : !grant || exclusion || !['claude', 'codex'].includes(model.harness) ? false : quota === 'available' ? true : quota === 'exhausted' ? false : null,
    authority: grant?.authority ?? null, expires_at: grant?.expires_at ?? qualifications?.at(-1)?.expires_at ?? null, exclusion };
}

function gateStatus({ current, record }, surface, now) {
  if (current) return record.verdict;
  if (!record || (record.surface && record.surface !== surface)) return 'missing';
  if (Date.parse(record.expires_at) <= now) return 'expired';
  return record.verdict === 'fail' ? 'withdrawn' : record.verdict;
}

function gatesForReport(main, now, activation) {
  const surfaces = {}, gates = [], why = [];
  for (const surface of Object.keys(HARNESSES)) {
    try {
      const stored = readGates(main, { surface });
      const records = effectiveActivationGates(stored.gates, surface, activation, now);
      const view = surfaceGateView(records, { surface, now });
      const required = view.gates.filter(g => AUTOMATIC_GATES.includes(g.gate));
      const expiry = required.filter(g => g.current).sort((a, b) => Date.parse(a.record.expires_at) - Date.parse(b.record.expires_at))[0];
      surfaces[surface] = { pass: required.filter(g => g.current && g.record.verdict === 'pass').length, excepted: required.filter(g => g.current && g.record.verdict === 'excepted').length,
        of: 4, gaps: view.automatic_gaps, next_expiry: expiry ? { gate: expiry.gate, at: expiry.record.expires_at } : null, automatic: view.automatic_gaps.length === 0 };
      gates.push(...view.gates.map(g => ({ gate: g.gate, surface, status: gateStatus(g, surface, now), verdict: g.record?.verdict ?? null, current: g.current, evidence: g.record?.evidence ?? g.record?.reference ?? null, expires_at: g.record?.expires_at ?? null })));
      if (stored.unreadable) why.push(`gate-store-unreadable: line ${stored.unreadable}`);
    } catch (e) { surfaces[surface] = { pass: null, excepted: null, of: 4, gaps: null, next_expiry: null, automatic: null }; why.push(e.message); }
  }
  return { surfaces, gates, why };
}

/** Read only TOKENS' account cache: no provider probes and no transcript walk. */
function cachedAvailability(env, now) {
  return Object.fromEntries(['claude', 'codex'].map(h => {
    const reading = readPlanCache(planCacheFile(join(env.HOME || homedir(), '.cache', 'orbit'), h));
    const windows = reading?.windows.filter(w => w.resets_at != null && w.resets_at > now) ?? [];
    return [h, { state: windows.length ? windows.some(w => w.pct >= 100) ? 'exhausted' : 'available' : 'unknown', as_of: reading?.at ?? null }];
  }));
}

/** The pane and EINSTEIN read report.json directly; only this command may request a ledger refresh. */
export function routerReport(main, { since = 7, fresh = false, env = process.env, now = Date.now(), availability = null } = {}) {
  availability ??= cachedAvailability(env, now);
  const dir = privateRouterDir(main), cache = readCache(join(dir, 'report.json'));
  let ledger;
  try { ledger = ledgerForReport(main, { fresh, env, now }); }
  catch (e) { ledger = { rows: null, as_of: null, why: e.message }; }
  const ledgerRows = Array.isArray(ledger.rows) ? ledger.rows : null;
  const signature = logSignature(main), key = createHash('sha256').update(JSON.stringify([signature, ledger, since])).digest('hex');
  let data;
  if (cache?._cache?.key === key && now < cache._cache.valid_until) data = cache._cache.data;
  else {
    const log = readLaunches(main), rows = log.rows, selected = since === null ? rows : recent(rows, since, now), hasLog = rows.length > 0;
    const deadlines = rows.flatMap(r => [1, 7, ...(since === null ? [] : [since])].map(d => Date.parse(r.at) + d * DAY + 1)).filter(t => t > now);
    const grains = Object.fromEntries([['7d', recent(rows, 7, now)], ['all', rows]].map(([name, list]) => [name, { models: modelMetrics(list, ledgerRows, { hasLog }), shadow: shadowTotals(list) }]));
    data = { grains, launches: hasLog ? { '7d': launchTotals(recent(rows, 7, now), ledgerRows), all: launchTotals(rows, ledgerRows) } : null,
      models: modelMetrics(selected, ledgerRows, { hasLog }), shadow: shadowTotals(selected), problems: hasLog ? launchProblems(rows, now) : null,
      log: log.files.length ? 'read' : 'no data', unreadable: log.unreadable, valid_until: deadlines.length ? deadlines.reduce((a, b) => Math.min(a, b), Infinity) : now + DAY };
  }
  const config = readConfig(main) ?? {}, mode = routerMode(config), stores = storesForReport(main);
  let activation = null, activationError;
  try { activation = readActivation(main, { env, now }); } catch (e) { activationError = e.message; }
  const gate = gatesForReport(main, now, config.router?.policy ? activation : null);
  const stateWhy = [];
  if (mode === 'automatic') {
    if (config.router?.policy && activationError) stateWhy.push('activation unreadable');
    if (Object.values(gate.surfaces).every(s => s.automatic === false)) stateWhy.push('automatic unavailable on every routed surface');
    if (data.problems?.last_24h >= 3) stateWhy.push(`${data.problems.last_24h} problems in the last 24 hours`);
  }
  const report = { v: 1, generated_at: new Date(now).toISOString(), mode: { main: mode, source: 'main' },
    state: mode === 'fixed' ? 'off' : mode === 'shadow' ? 'watching' : stateWhy.length ? 'failing' : 'on', state_why: stateWhy,
    surfaces: gate.surfaces, gates: gate.gates, models: data.models.map(m => ({ ...m, ...modelStatus(m, stores.records, availability, now) })).sort((a, b) => (b.share ?? 0) - (a.share ?? 0)),
    launches: data.launches, shadow: data.shadow, problems: data.problems,
    coverage: { cache: cache?._cache?.key === key && now < cache._cache.valid_until ? 'hit' : 'rebuilt', log: data.log, unreadable_lines: data.unreadable.length, unreadable: data.unreadable,
      ledger: { status: ledgerRows === null ? 'unknown' : ledger.head !== mainHead(main, env) || now - Date.parse(ledger.as_of) >= HOUR ? 'stale' : 'read', as_of: ledger.as_of ?? null, why: ledger.why ?? null },
      availability: Object.fromEntries(Object.keys(HARNESSES).map(h => [h, availability[h] ?? { state: 'unknown', as_of: null }])), stores: { ...stores.coverage, gates: { status: gate.why.length ? 'unknown' : 'read', why: gate.why } } },
    limitations: OUTCOME_LIMITATIONS };
  let reservations = {};
  try {
    const state = readBudget({ env }); reservations = state.reservations;
    report.paid_budget = budgetSummary({ env, now, state });
  } catch (e) { report.paid_budget = { status: 'unknown', reason: e.message }; }
  try {
    const morseDir = join(main, '.orbit', 'morse');
    const pending = readMorseState(morseDir);
    if (pending.error) throw new Error(pending.error);
    const events = Object.values({ ...readEvidence(morseDir).events, ...(pending.state?.evidence ?? {}) });
    report.morse = { status: 'read', events, limitations: ['Delivery is not correctness', 'An override is disagreement evidence', 'Unknown costs and outcomes remain unknown'] };
  } catch (e) { report.morse = { status: 'unavailable', reason: e.message }; }
  report.episodes = episodeMetrics(readLaunches(main).rows, ledgerRows, reservations);
  report.activation = activationError ? { status: 'unknown', reason: activationError } : activation ? { policy: activation.policy, authority: 'operator-exception', expires_at: activation.expires_at } : null;
  cacheWrite(join(dir, 'report.json'), { ...report, _cache: { key, valid_until: data.valid_until, data } });
  return report;
}

export function reportText(report) {
  const value = n => n == null ? '—' : typeof n === 'number' && !Number.isInteger(n) ? n.toFixed(3) : String(n);
  return [`Router ${report.mode.main}: ${report.state}${report.state_why.length ? ` (${report.state_why.join('; ')})` : ''}`,
    ...Object.entries(report.surfaces).map(([surface, summary]) => {
      const entries = report.gates.filter(g => g.surface === surface && (AUTOMATIC_GATES.includes(g.gate) || g.gate === 'G5'));
      const gates = entries.map(g => `${g.gate} ${g.status}`);
      return `${surface}: automatic ${summary.automatic === null ? 'unknown' : summary.automatic ? summary.excepted ? 'available by exception' : 'available' : 'unavailable'} (${gates.join(', ')})`;
    }),
    report.launches ? `Launches: 7d ${report.launches['7d'].total}; all ${report.launches.all.total}` : 'Launches: no data',
    ...(report.morse ? [`Morse evidence: ${report.morse.status}${report.morse.events ? ` · ${report.morse.events.length} events` : ` · ${report.morse.reason}`}`] : []),
    'harness/model  launches  share  first-pass  rework  cost/task',
    ...report.models.flatMap(m => [`${m.harness}/${m.model}  ${[m.launches, m.share, m.first_pass, m.rework, m.cost_per_task].map(value).join('  ')}`,
      ...(m.launches ? [`  outcomes ${JSON.stringify(m.by_outcome)}; receipts ${JSON.stringify(m.receipts)}`] : [])]),
    ...(report.launches ? [`Sites (all): ${JSON.stringify(report.launches.all.by_site)}`, `Outcomes (all): ${JSON.stringify(report.launches.all.by_outcome)}`, `Kept default (all): ${JSON.stringify(report.launches.all.kept_default_by_reason)}`, `Receipts (all): ${JSON.stringify(report.launches.all.receipts)}`] : []),
    ...(report.shadow ? [`Shadow: ${JSON.stringify(report.shadow)}`] : []),
    ...(report.paid_budget ? [`Paid unattended budget: ${JSON.stringify(report.paid_budget)}`] : []),
    ...(report.episodes ? [`Completed episodes: ${report.episodes.completed} (${report.episodes.completed_attempts} attempts); recommendations ${report.episodes.recommendation_due ? 'available (policy unchanged)' : 'pending ten completions'}`,
      ...report.episodes.recommendations.map(r => `${r.subject}: ${r.action} ${JSON.stringify(r.counts ?? r.profiles)}`)] : []),
    `Ledger: ${report.coverage.ledger.status}; as of ${report.coverage.ledger.as_of ?? 'unknown'}${report.coverage.ledger.why ? `; ${report.coverage.ledger.why}` : ''}`,
    `Unreadable launch lines: ${report.coverage.unreadable_lines}`, ...report.coverage.unreadable.map(r => `${r.file}:${r.line ?? '?'}: ${r.why}`),
    report.problems ? `Problems: ${report.problems.items.length}` : 'Problems: no data',
    ...(report.problems?.items ?? []).map(p => `${p.at} ${p.site} ${p.task ?? '—'} ${p.code}`)].join('\n') + '\n';
}
