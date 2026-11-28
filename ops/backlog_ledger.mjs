// backlog_ledger.mjs: the routing ledger and the model evaluation gate (docs/research/routing-evidence.md, "Routing
// ledger" and "Evaluation gate"; docs/CONFIG.md, "The built-in backlog"). The ledger is a derived view, never a
// file: one row per closed task with an `actuals` block, the task's own fields (kind, points at mint, type, who
// minted it) joined to its actuals (harness, model, reason, outcome, first_pass, ci_attempts, refusals,
// cycle_minutes, cost_usd) and to the run log's `unit-end` usage and throttled count when the run folder is on this
// machine. A BATCH unit's cycle is its own `cycle_minutes` (`cycle_source: unit`); a dispatched session's, which
// `done` does not record, runs from the session's first transcript timestamp to the commit that landed its close
// (`cycle_source: landed`). A field the record lacks is null (unknown), never zero. The gate computes the
// research note's stage 2 comparison of a candidate harness/model against the incumbent on the same kinds, every rate
// beside its sample size, and a verdict of `insufficient`, `pass` or `fail`; it decides nothing and writes nothing.
//
// Pure: the caller (ops/backlog_cli.mjs) supplies the rows (the backlog's `list --json` shape, archived rows too),
// the points at mint (from git history), the run log reader and the session start and landing readers, so this
// module reads neither the repository nor another project.
import { isHarness, modelRow } from '../chain/harnesses.mjs';

// The note's stage 2 thresholds and the stage 3 sample, as starting values the note holds; change them there first,
// with the reason, then here. min_units: accepted units before a verdict; roster_units: accepted units before the
// roster review (stage 3); share_tolerance: the first-pass share and the ci_attempts median may trail the incumbent's
// by one unit in five; cycle_factor: the cycle-minutes median may be this many times the incumbent's.
export const GATE = Object.freeze({ min_units: 5, roster_units: 20, share_tolerance: 0.2, cycle_factor: 1.5 });
export const GATE_SOURCE = 'docs/research/routing-evidence.md, "Evaluation gate" (stage 2)';
export const OBSERVATION_DAYS = 14;
export const OUTCOME_LIMITATIONS = 'Objective outcomes test the recorded contract, not whether it solves the right problem. Green checks can miss incomplete requirements, shared test blind spots and unlinked or late defects. No linked defect is not proof of no defect; operator reviews are optional and reported separately.';

const DATE = /^(\d{4}-\d{2}-\d{2})/;
const CLOSED = ['DONE', 'WONTFIX'];
const USAGE_KEYS = ['input', 'cache_creation', 'cache_read', 'output'];
const count = (n) => Number.isInteger(n) && n >= 0;
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const text = (v) => (typeof v === 'string' && v.trim() ? v : null);

/** The run id's leading date (YYYY-MM-DD), or null. */
export const runDate = (run) => DATE.exec(String(run ?? ''))?.[1] ?? null; // safety-allow: regular-expression match, no child process

/**
 * A unit's own usage and throttled count from its run log lines: the unit's last `unit-end` less the session's
 * previous `unit-end` (the figures are session-cumulative), or the `unit-end` itself when it is the session's first.
 * null when the log has no `unit-end` for the unit or the figures do not subtract.
 */
export function unitUsage(lines, unit) {
  const at = lines.findLastIndex((e) => e?.event === 'unit-end' && e.unit === unit);
  if (at < 0) return null;
  const end = lines[at], before = lines.slice(0, at).findLast((e) => e?.event === 'unit-end' && e.session_id === end.session_id);
  const delta = (now, prev) => {
    if (!count(now)) return null;
    if (prev === undefined) return now;
    return count(prev) && now >= prev ? now - prev : null;
  };
  let usage = null;
  if (end.usage && typeof end.usage === 'object') {
    const buckets = USAGE_KEYS.map((k) => [k, delta(end.usage[k], before?.usage?.[k])]);
    usage = buckets.every(([, v]) => v !== null) ? Object.fromEntries(buckets) : null;
  }
  const throttled = delta(end.throttled, before?.throttled);
  return { usage, throttled };
}

/**
 * A row's cycle: the unit's own `cycle_minutes`, else, for a dispatched session, whole minutes from `start` to
 * `end` (epoch milliseconds; null when unknown). Unknown, or a start after the end, is null, never zero.
 */
function cycleOf(a, start = () => null, end = () => null) {
  if (finite(a.cycle_minutes)) return { cycle_minutes: a.cycle_minutes, cycle_source: 'unit' };
  const from = text(a.session) ? start() : null, to = finite(from) ? end() : null;
  return finite(to) && from <= to ? { cycle_minutes: Math.round((to - from) / 60000), cycle_source: 'landed' } : { cycle_minutes: null, cycle_source: null };
}

/** Only a dispatched close with neither recorded value can inherit a PR's landing outcome. */
function outcomeOf(a, landing) {
  const pr = count(a.pr) ? a.pr : null, outcome = text(a.outcome);
  if (pr !== null || outcome !== null) return { pr, outcome, outcome_source: 'unit' };
  const landed = text(a.session) && !a.run ? landing() : null;
  return landed?.pr > 0 ? { pr: landed.pr, outcome: null, outcome_source: 'landed' }
    : { pr: null, outcome: null, outcome_source: null };
}

/** Complete test-workflow histories with all-attempt jobs, as returned by GitHub's runs/jobs APIs.
 * Missing attempts or no successful ci-ok leave the measurement unknown, never a guessed first pass.
 */
export function ciRounds(runs) {
  const unknown = { ci_attempts: null, first_pass: null }, attempts = [];
  for (const run of runs.filter(r => r.name === 'test' && r.event === 'pull_request')) {
    if (!Number.isInteger(run.run_attempt) || run.run_attempt < 1 || !Array.isArray(run.jobs)) return unknown;
    for (let n = 1; n <= run.run_attempt; n++) {
      const jobs = run.jobs.filter(j => j.run_attempt === n);
      if (jobs.some(j => j.conclusion === 'cancelled') || (n === run.run_attempt && run.conclusion === 'cancelled')) continue;
      if (!jobs.length || jobs.some(j => !Array.isArray(j.steps))) return unknown;
      // Billing/spending-limit refusals have no steps, even when a job has a started_at timestamp.
      if (!jobs.some(j => j.steps.some(s => s.started_at && s.conclusion !== 'skipped'))) continue;
      const gate = jobs.find(j => j.name === 'ci-ok');
      if (jobs.some(j => j.status !== 'completed') || !gate || !gate.conclusion) return unknown;
      const at = Math.max(...jobs.map(j => Date.parse(j.started_at)).filter(Number.isFinite));
      if (!Number.isFinite(at)) return unknown;
      attempts.push({ at, success: gate.conclusion === 'success' });
    }
  }
  attempts.sort((a, b) => a.at - b.at);
  const firstGreen = attempts.findIndex(a => a.success);
  return firstGreen < 0 ? unknown : { ci_attempts: firstGreen + 1, first_pass: firstGreen === 0 };
}

/**
 * The ledger rows. `rows` are the backlog's rows (open and archived); `mintPoints(id)` gives the task's points at
 * mint or null; `unitEnd(run, unit)` gives `unitUsage` for the run folder on this machine, or null without one;
 * `sessionStart(id, actuals)` gives when the row's dispatched session began (epoch ms); `landing(row)` gives
 * { at: epoch ms, pr: number|null } for its archive move, or null; `since` keeps rows whose run date is on or after it (a
 * row with no dated run id is kept).
 */
export function ledgerRows(rows, { mintPoints = () => null, unitEnd = () => null, sessionStart = () => null, landing = () => null, since = null } = {}) {
  if (since !== null && !/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error(`--since ${JSON.stringify(since)} is not a date (YYYY-MM-DD)`);
  const out = [];
  for (const r of rows) {
    const a = r.actuals;
    if (!CLOSED.includes(r.status) || !a || typeof a !== 'object') continue;
    const date = runDate(a.run);
    if (since !== null && date !== null && date < since) continue;
    const model = text(a.model), registry = model ? modelRow(model) : null;
    const recorded = text(a.harness);
    const end = unitEnd(a.run, a.unit);
    out.push({
      id: r.id, title: r.title, type: r.type ?? null, kind: r.kind ?? null, points_mint: mintPoints(r.id),
      origin_by: text(r.origin?.by), run: a.run ?? null, run_date: date, unit: a.unit ?? null,
      harness: recorded ?? registry?.harness ?? null, harness_inferred: recorded === null && registry !== null,
      model, reason: text(a.reason), ...outcomeOf(a, () => landing(r)),
      first_pass: typeof a.first_pass === 'boolean' ? a.first_pass : null,
      ci_attempts: count(a.ci_attempts) ? a.ci_attempts : null, refusals: count(a.refusals) ? a.refusals : null, intake_rejections: count(a.intake_rejections) ? a.intake_rejections : null,
      ...cycleOf(a, () => sessionStart(r.id, a), () => landing(r)?.at), cost_usd: finite(a.cost_usd) ? a.cost_usd : null,
      usage: a.usage ?? end?.usage ?? null, throttled: end?.throttled ?? null,
    });
  }
  return out;
}

const groupKey = (r) => `${r.harness ?? '?'}/${r.model ?? '?'}`;
const q = (v) => (v === null || v === undefined ? '?' : String(v));

/** The ledger as a table, grouped by harness and model. */
export function ledgerText(rows) {
  if (!rows.length) return '(no closed tasks with actuals)';
  const groups = new Map();
  for (const r of rows) groups.set(groupKey(r), [...(groups.get(groupKey(r)) ?? []), r]);
  const header = ['ID', 'KIND', 'PTS', 'TYPE', 'BY', 'RUN', 'UNIT', 'PR', 'REASON', 'OUTCOME', 'FIRST', 'CI', 'REF', 'MIN', 'COST', 'TOKENS', 'THR', 'REVIEW'];
  const cell = (r) => [r.id, q(r.kind), q(r.points_mint), q(r.type), q(r.origin_by), q(r.run), q(r.unit), q(r.pr), q(r.reason), q(r.outcome),
    r.first_pass === null ? '?' : r.first_pass ? 'yes' : 'no', q(r.ci_attempts), q(r.refusals), q(r.cycle_minutes), q(r.cost_usd),
    r.usage ? USAGE_KEYS.map((k) => q(r.usage[k])).join('/') : '?', q(r.throttled),
    r.operator_review ? `${r.operator_review.accepted} accepted/${r.operator_review.refused} refused` : '?'];
  const cells = rows.map(cell);
  const widths = header.map((h, i) => Math.max(h.length, ...cells.map((c) => c[i].length)));
  const line = (c) => c.map((v, i) => v.padEnd(widths[i])).join('  ').trimEnd();
  const lines = [`LEDGER ${rows.length} rows (${rows.filter((r) => r.usage).length} with usage)`];
  for (const key of [...groups.keys()].sort()) {
    const g = groups.get(key), inferred = g.filter((r) => r.harness_inferred).length;
    lines.push('', `## ${key} (${g.length} row${g.length === 1 ? '' : 's'}${inferred ? `; harness inferred from the registry for ${inferred}` : ''})`, line(header), ...g.map((r) => line(cell(r))));
  }
  return lines.join('\n');
}

/** `<harness>/<model>` as the gate names a candidate or incumbent. The model may be a host slug with one "/", such as
 * reflection/beam-1.0-501b-a23b. */
export function parseModelRef(ref, what = '--gate') {
  const m = /^([a-z][a-z0-9-]*)\/([A-Za-z0-9.\-[\]]+(?:\/[A-Za-z0-9.\-[\]]+)?)$/.exec(String(ref ?? '')); // safety-allow: regular-expression match, no child process
  if (!m || !isHarness(m[1])) throw new Error(`${what} takes <harness>/<model>, the harness a registry id (chain/harnesses.mjs), such as codex/gpt-6.1-sol`);
  return { harness: m[1], model: m[2] };
}

const median = (values) => {
  const v = values.filter(finite).sort((a, b) => a - b);
  return v.length ? (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2 : null;
};
const share = (rows, key) => { const known = rows.filter((r) => typeof r[key] === 'boolean'); return { share: known.length ? known.filter((r) => r[key]).length / known.length : null, n: known.length }; };
const cycles = (rows, source) => rows.filter(r => finite(r.cycle_minutes) && (source === 'landed' ? r.cycle_source === 'landed' : r.cycle_source !== 'landed'));
const metrics = (rows, cycleSource) => {
  const refusals = rows.filter((r) => r.refusals !== null), cycle = cycles(rows, cycleSource), ci = rows.filter((r) => r.ci_attempts !== null);
  const total = refusals.reduce((n, r) => n + r.refusals, 0);
  return {
    units: rows.length, accepted: rows.filter((r) => r.outcome === 'accepted').length, first_pass: share(rows, 'first_pass'),
    objective: { accepted: rows.filter(r => r.objective_outcome?.status === 'accepted').length,
      refused: rows.filter(r => r.objective_outcome?.status === 'refused').length,
      unknown: rows.filter(r => r.objective_outcome?.status === 'unknown').length },
    operator_review: { accepted: rows.reduce((n, r) => n + (r.operator_review?.accepted ?? 0), 0),
      refused: rows.reduce((n, r) => n + (r.operator_review?.refused ?? 0), 0) },
    refusals: { total, rate: refusals.length ? total / refusals.length : null, n: refusals.length, accepted_observed: refusals.filter((r) => r.outcome === 'accepted').length, intake_rejections: rows.reduce((n, r) => n + (r.intake_rejections ?? 0), 0) },
    cycle_minutes: { median: median(cycle.map((r) => r.cycle_minutes)), n: cycle.length },
    ci_attempts: { median: median(ci.map((r) => r.ci_attempts)), n: ci.length },
  };
};
const same = (a, b) => a.harness === b.harness && a.model === b.model;

/**
 * The evaluation gate over ledger rows: the candidate (`<harness>/<model>`) against the incumbent (`incumbent`, else
 * the other harness/model with the most rows on the candidate's kinds), on the candidate's kinds only.
 */
export function gateReport(rows, candidateRef, { incumbent: incumbentRef = null } = {}) {
  const candidate = parseModelRef(candidateRef), chosen = incumbentRef === null ? null : parseModelRef(incumbentRef, '--incumbent');
  const own = rows.filter((r) => same(r, candidate));
  const kinds = [...new Set(own.map((r) => r.kind ?? '?'))].sort();
  const onKinds = rows.filter((r) => kinds.includes(r.kind ?? '?') && !same(r, candidate));
  let incumbent = chosen;
  if (incumbent === null && onKinds.length) {
    const tally = new Map();
    for (const r of onKinds) tally.set(groupKey(r), (tally.get(groupKey(r)) ?? 0) + 1);
    const [best] = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const r = onKinds.find((x) => groupKey(x) === best);
    incumbent = { harness: r.harness, model: r.model };
  }
  const theirs = incumbent ? onKinds.filter((r) => same(r, incumbent)) : [];
  const cycleSource = cycles(own, 'unit').length && cycles(theirs, 'unit').length ? 'unit' : 'landed';
  const c = metrics(own, cycleSource), i = metrics(theirs, cycleSource);
  const check = (name, pass, detail) => ({ name, pass, detail });
  const pct = (x) => `${Math.round(x * 100)}%`;
  const checks = [
    check('refusals', c.objective.refused ? false : c.objective.unknown ? null : c.accepted && c.refusals.accepted_observed === c.accepted ? c.refusals.total === 0 : null, `refusals ${c.refusals.total} in ${c.refusals.n} units (${c.refusals.n ? pct(c.refusals.rate) : '?'}), observed on ${c.refusals.accepted_observed} of ${c.accepted} accepted; intake rejections ${c.refusals.intake_rejections} (reported, not gated) vs ${i.refusals.total} in ${i.refusals.n} (${i.refusals.n ? pct(i.refusals.rate) : '?'}): none allowed, every accepted unit observed`),
    check('first_pass', c.first_pass.n && i.first_pass.n ? c.first_pass.share >= i.first_pass.share - GATE.share_tolerance : null,
      `first-pass ${Math.round(c.first_pass.share * c.first_pass.n)}/${c.first_pass.n} (${c.first_pass.n ? pct(c.first_pass.share) : '?'}) vs ${Math.round(i.first_pass.share * i.first_pass.n)}/${i.first_pass.n} (${i.first_pass.n ? pct(i.first_pass.share) : '?'}): at least the incumbent's share less ${pct(GATE.share_tolerance)}`),
    check('ci_attempts', c.ci_attempts.n && i.ci_attempts.n ? c.ci_attempts.median <= i.ci_attempts.median + GATE.share_tolerance : null,
      `ci attempts median ${q(c.ci_attempts.median)} (n ${c.ci_attempts.n}) vs ${q(i.ci_attempts.median)} (n ${i.ci_attempts.n}): at most the incumbent's plus ${GATE.share_tolerance}`),
    check('cycle_minutes', c.cycle_minutes.n && i.cycle_minutes.n ? c.cycle_minutes.median <= i.cycle_minutes.median * GATE.cycle_factor : null,
      `cycle minutes (${cycleSource}) median ${q(c.cycle_minutes.median)} (n ${c.cycle_minutes.n}) vs ${q(i.cycle_minutes.median)} (n ${i.cycle_minutes.n}), within ${GATE.cycle_factor}×`),
  ];
  const byKind = kinds.map((kind) => {
    const of = (list) => { const k = list.filter((r) => (r.kind ?? '?') === kind); return { units: k.length, first_pass: share(k, 'first_pass') }; };
    return { kind, candidate: of(own), incumbent: of(theirs) };
  });
  let verdict, reason;
  if (!own.length) [verdict, reason] = ['insufficient', `no ledger row for ${candidate.harness}/${candidate.model}`];
  else if (c.objective.refused) [verdict, reason] = ['fail', `${c.objective.refused} unit(s) refused by objective outcomes`];
  else if (c.objective.unknown) [verdict, reason] = ['insufficient', `${c.objective.unknown} dispatched unit(s) with unknown objective outcomes`];
  else if (c.accepted < GATE.min_units) [verdict, reason] = ['insufficient', `${c.accepted} accepted unit${c.accepted === 1 ? '' : 's'} of the ${GATE.min_units} the note asks for`];
  else if (!theirs.length) [verdict, reason] = ['insufficient', `no incumbent rows on ${kinds.join(', ')}`];
  else if (checks.some((x) => x.pass === null)) [verdict, reason] = ['insufficient', `${checks.filter((x) => x.pass === null).map((x) => x.name).join(', ')} unknown on one side${checks[0].pass === null ? ` (observed on ${c.refusals.accepted_observed} of ${c.accepted} accepted)` : ''}`];
  else [verdict, reason] = checks.every((x) => x.pass) ? ['pass', 'every check within the note\'s thresholds'] : ['fail', `${checks.filter((x) => !x.pass).map((x) => x.name).join(', ')} outside the note\'s thresholds`];
  return { candidate, incumbent, kinds, thresholds: { ...GATE }, candidate_metrics: c, incumbent_metrics: theirs.length ? i : null,
    by_kind: byKind, checks, verdict, reason, roster_ready: c.accepted >= GATE.roster_units, source: GATE_SOURCE,
    limitations: OUTCOME_LIMITATIONS };
}

/** The gate as text: the verdict line, each check with its samples, the per-kind breakdown, the source of the thresholds. */
export function gateText(g) {
  const name = (m) => (m ? `${m.harness}/${m.model}` : '(no incumbent)');
  const lines = [`GATE ${name(g.candidate)} vs ${name(g.incumbent)} on ${g.kinds.join(', ') || '(no kinds)'}: ${g.verdict} (${g.reason})`];
  const c = g.candidate_metrics, i = g.incumbent_metrics;
  lines.push(`  units ${c.units} (${c.accepted} accepted) vs ${i ? `${i.units} (${i.accepted} accepted)` : '?'}; roster review after ${g.thresholds.roster_units} accepted${g.roster_ready ? ': reached' : ''}`);
  for (const x of g.checks) lines.push(`  ${x.detail}: ${x.pass === null ? 'unknown' : x.pass ? 'pass' : 'fail'}`);
  lines.push(`  objective outcomes: ${c.objective.accepted} accepted, ${c.objective.refused} refused, ${c.objective.unknown} unknown`);
  lines.push(`  operator reviews (not gated): ${c.operator_review.accepted} accepted, ${c.operator_review.refused} refused`);
  lines.push(`  limitations: ${g.limitations}`);
  const fp = (m) => (m.first_pass.n ? `${Math.round(m.first_pass.share * m.first_pass.n)}/${m.first_pass.n}` : '?');
  for (const k of g.by_kind) lines.push(`  ${k.kind}: candidate ${k.candidate.units} units, first-pass ${fp(k.candidate)}; incumbent ${k.incumbent.units} units, first-pass ${fp(k.incumbent)}`);
  lines.push(`  thresholds: ${g.source}; the gate computes and never decides`);
  return lines.join('\n');
}

/**
 * The operator review seat's observations for dispatched rows (ops/dispatch_review.mjs; dispatched-refusal-evidence.md,
 * "Evidence contract"). `reviewsFor(pr)` gives the review log's lines for a pull request; `sessionOf(id)` the row's
 * authoring session. Reviews are optional annotations, never objective acceptance or refusal evidence.
 */
export function applyReviews(rows, { reviewsFor = () => [], sessionOf = () => null } = {}) {
  return rows.map((r) => {
    const base = { ...r, refusal_source: r.refusal_source ?? (r.run && count(r.refusals) ? 'program' : null), operator_review: null };
    const session = sessionOf(r.id);
    if (r.run || !session || !count(r.pr)) return base;
    const lines = reviewsFor(r.pr).filter((l) => l && l.pr === r.pr && l.seat === 'operator' && l.session !== session);
    if (!lines.length) return base;
    return { ...base, operator_review: { accepted: lines.filter(l => l.decision === 'accepted' && l.merged === true).length,
      refused: lines.filter(l => l.decision === 'refused').length } };
  });
}

const sha = v => typeof v === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(v);
const timestamp = v => typeof v === 'string' && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(v) ? Date.parse(v) : NaN;

/** Later tasks carry explicit causal links, not title/keyword guesses. Used by lint and the evidence join. */
export function defectErrors(defects) {
  if (!Array.isArray(defects)) return ['defects: a list of { task, pr, head, observed_at, evidence }'];
  return defects.flatMap(d => d && /^[A-Z]{1,3}-[0-9A-Z]{12}$/.test(d.task) && Number.isInteger(d.pr) && d.pr > 0
    && sha(d.head) && Number.isFinite(timestamp(d.observed_at)) && text(d.evidence) ? []
    : ['defects: each link needs task, positive pr, full head SHA, observed_at timestamp and evidence']);
}

/** Join recorded trial snapshots to dispatched rows. tasks is the backlog list shape (open and archived).
 * Snapshots are collected independently; no commands from a task or evidence file are executed here.
 * Last snapshot wins, including malformed snapshots: never fall back to an earlier green observation.
 */
export function applyOutcomes(rows, { records = [], tasks = [], now = Date.now() } = {}) {
  return rows.map(r => {
    const task = tasks.find(t => t.id === r.id);
    if (r.run || !task?.actuals?.session) return r;
    const e = records.findLast(e => e?.task === r.id && e.pr === r.pr);
    const result = { status: 'unknown', required_check: null, acceptance_checks: null, window_complete: false,
      defects: [], outside_window: [], problems: [] };
    const finish = () => ({ ...r, outcome: result.status === 'unknown' ? null : result.status,
      refusals: result.status === 'unknown' ? null : result.status === 'refused' ? 1 : 0,
      refusal_source: result.status === 'unknown' ? null : 'objective', objective_outcome: result });
    const start = timestamp(e?.landed_at), through = timestamp(e?.observed_through);
    if (!e || e.version !== 1 || !sha(e.head) || !text(e.source) || !text(e.session)
      || e.session === task.actuals.session || !Number.isFinite(start) || start > now) {
      result.problems.push('missing or invalid independent final-head snapshot'); return finish();
    }
    const end = start + OBSERVATION_DAYS * 86400000;
    result.head = e.head;
    result.window_end = new Date(end).toISOString();
    result.window_complete = Number.isFinite(through) && through >= end && through <= now;
    const required = e.required_check;
    if (required?.name === 'ci-ok' && required.head === e.head && text(required.evidence)
      && ['success', 'failure', 'timed_out', 'action_required', 'startup_failure'].includes(required.conclusion)) result.required_check = required.conclusion === 'success';
    const acs = task.acceptance_criteria ?? [];
    const checks = Array.isArray(e.acceptance_checks) ? e.acceptance_checks : [];
    const results = acs.map(ac => {
      if (!ac || !text(ac.id)) return null;
      const c = checks.findLast(c => c?.id === ac.id);
      const expected = ac.check?.expected_exit ?? 0;
      return ac.check && text(ac.check.command) && c?.head === e.head && c.command === ac.check.command
        && text(c.session) && c.session !== task.actuals.session && text(c.evidence)
        && Number.isInteger(expected) && expected >= 0 && expected <= 255
        && Number.isInteger(c.exit_code) && c.exit_code >= 0 && c.exit_code <= 255
        ? c.exit_code === expected : null;
    });
    result.acceptance_checks = results.includes(false) ? false : results.length && results.every(v => v === true) ? true : null;
    for (const later of tasks) for (const d of Array.isArray(later.defects) ? later.defects : []) {
      if (defectErrors([d]).length || later.id === r.id || d.task !== r.id || d.pr !== r.pr || d.head !== e.head) continue;
      const at = timestamp(d.observed_at), created = Date.parse(later.created);
      if (!Number.isFinite(created) || created < Date.parse(e.landed_at.slice(0, 10)) || at < start || at > now) continue;
      (at <= end ? result.defects : result.outside_window).push(later.id);
    }
    result.defects = [...new Set(result.defects)];
    result.outside_window = [...new Set(result.outside_window)];
    if (result.required_check === false || result.acceptance_checks === false || result.defects.length) result.status = 'refused';
    else if (result.required_check && result.acceptance_checks && result.window_complete) result.status = 'accepted';
    if (result.required_check === null) result.problems.push('final-head required check unknown');
    if (result.acceptance_checks === null) result.problems.push('independent acceptance checks incomplete');
    if (!result.window_complete) result.problems.push('observation window incomplete');
    return finish();
  });
}
