// Pure program reducers. Filesystem/process/resource observations are supplied by program.mjs.
import { agentAllowance, surface, containsSurface } from './plan-check.mjs';
import { DEFAULT_HARNESS, HARNESS_IDS, engineMetering } from './harnesses.mjs';
import { runIsLive, usageTotals, summarise } from './run.mjs';
import { questionDeadline, unresolvedQuestions } from './messages.mjs';
export { questionDeadline } from './messages.mjs';
import { judgeHeadroom, thresholdsFrom } from './headroom.mjs';
import { respond as defaultRespond } from './playbook.mjs';
import { intakeReviewTasks, verifiedBlockers, blockerStages } from './program-intake-model.mjs';

const uniq = xs => [...new Set(xs)];
const last = (xs, predicate) => xs.filter(predicate).at(-1);
const iso = n => new Date(n).toISOString();
const finite = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const laneIs = (e, s, l) => e.stage === s && e.lane === l;
export const logicalStage = (snapshot, id) => {
  const s = snapshot.stages.find(s => s.id === id);
  return s?.replaces ? logicalStage(snapshot, s.replaces) : id;
};
export function attemptCounts(snapshot, entries) {
  const counts = {};
  const seen = new Set();
  for (const e of entries) if (e.event === 'replan' && e.outcome === 'attempted') {
    for (const id of e.stages) {
      const logical = logicalStage(snapshot, id), key = `${e.attempt}:${logical}`;
      if (!seen.has(key)) counts[logical] = (counts[logical] ?? 0) + 1;
      seen.add(key);
    }
  }
  return counts;
}
/** A hold stands until `released`; a `claim` freeze also ends with the intake decision on its claiming task. */
export function activeHolds(entries) {
  return entries.filter((e, i) => e.event === 'held' && !entries.slice(i + 1).some(r => (r.event === 'released' && r.held_id === e.id)
    || (e.reason === 'claim' && r.event === 'intake-decision' && r.task === e.task)));
}
/** The lane freeze a blocks claim wrote (section 8.1) for this lane, if one stands. */
export const claimFreeze = (entries, stage, lane) => activeHolds(entries).find(h => h.scope === 'lane' && h.reason === 'claim' && laneIs(h, stage, lane));
/** A found-only unit-end: its discoveries wait for the stage-end session (section 8.1). */
export const foundOnly = end => !!end.found?.length && !end.routed?.length && !end.minted?.length;
export const discoveryDeferred = (entries, run_id, unit) => entries.some(e => e.event === 'discovery-deferred' && e.run_id === run_id && e.unit === unit);
// Rechecks update state without repeating a log event. Match its position so a newer admission
// (including one written by the CLI) always supersedes the saved observation. Old logs work as-is.
export function admissionObservations(ctx) {
  return ctx.entries.flatMap((e, i) => {
    if (e.event !== 'admission') return [];
    const check = ctx.state.admission_checks?.[`${e.stage}:${e.lane}`];
    if (check?.log_index !== i) return [e];
    const { log_index, ...fields } = check;
    return [{ ...e, ...fields }];
  });
}
/** Older briefs may include shared files in outside; preserve the raw log and filter at every consumer. */
export function outsideShared(files, shared = []) {
  const predicted = shared.map(s => surface(s));
  return files.filter(file => {
    try { const s = surface(file); return s.module || !predicted.some(p => containsSurface(p, s)); }
    catch { return true; } // Invalid observations must not earn a clean reading.
  });
}
export function stageClean(ctx, stage) {
  const events = ctx.entries.filter(e => e.stage === stage);
  return ctx.state.snapshot.stages.find(s => s.id === stage).lanes.every((_, lane) =>
    events.findLast(e => e.event === 'run-ended' && e.lane === lane)?.reason === 'plan-complete')
    && !events.some(e => (e.event === 'run-ended' && e.throttled > 0) || (e.event === 'admission' && e.decision === 'hold')
      || (e.event === 'health' && typeof e.code === 'string' && e.code.includes('conflict'))
      || (e.event === 'surface-check' && outsideShared(e.outside, ctx.state.snapshot.shared).length));
}
export function laneLimit(entries, max, shared = []) {
  let limit = 1;
  const signals = new Set(), ended = new Set(), peaks = new Map(), parked = new Set();
  for (const e of entries) {
    if (e.event === 'admission') peaks.set(e.stage, Math.max(peaks.get(e.stage) ?? 0, e.occupied_after));
    const kinds = [];
    if (e.event === 'run-ended' && e.throttled > 0) kinds.push('throttled');
    if (e.event === 'run-ended' && e.reason.split(':')[0] === 'usage-limit') { kinds.push('usage-limit'); parked.add(e.stage); }
    if (e.event === 'admission' && e.decision === 'hold') for (const code of ['headroom-quota', 'headroom-ci']) if (e.codes.includes(code)) kinds.push(code);
    if (e.event === 'surface-check' && outsideShared(e.outside, shared).length) kinds.push('surface');
    if (e.event === 'health' && typeof e.code === 'string' && e.code.includes('conflict')) kinds.push('conflict');
    for (const kind of kinds) if (!signals.has(`${e.stage}:${kind}`)) { limit = Math.max(1, Math.floor(limit / 2)); signals.add(`${e.stage}:${kind}`); }
    if (parked.has(e.stage)) limit = 1;
    if (e.event === 'stage-end' && !ended.has(e.stage)) {
      if (!parked.has(e.stage) && e.clean && (peaks.get(e.stage) ?? 0) >= limit / 2) limit = Math.min(max, limit + 1);
      ended.add(e.stage); parked.delete(e.stage);
    }
  }
  return Math.min(max, limit);
}
export function unitObservations(runs) {
  return runs.flatMap(r => r.entries.filter(e => e.event === 'unit-end').map(e => ({ ...e, stage: r.stage, identity: `${r.run_id}:${e.session_id}:${e.unit}` })));
}
export function openQuestions(runs) {
  return runs.flatMap(r => unresolvedQuestions(r.entries).map(q => ({ ...q, run_id: r.run_id, deadline: iso(questionDeadline(q)) })));
}

/**
 * A boundary lease's `since` and its `boundary-launched` ts are the boundary call's clock, read before its lock,
 * readings and worktree, so the session's process starts after them by the launch's latency (2.4 s and about 60 s
 * seen, T-MVMHTTHM2JNQ), where an agent's record follows its spawn. A pid whose process started more than ten
 * minutes after, or before (less the agent's 2 s of slack, which also covers ps dropping the fraction of a second),
 * is another process's.
 */
export const BOUNDARY_START = Object.freeze({ before: 2000, after: 10 * 60_000 });
export const boundaryAlive = (isAlive, pid, since) => isAlive(pid, since, undefined, BOUNDARY_START);

/** Per-invocation reservations, never substituting zero for missing telemetry. */
export function programBudget(ctx, { at, isAlive, ownAttempt = null }) {
  const limits = ctx.state.snapshot.limits, invocations = [];
  const add = (kind, id, allowance, settled, observed, stage = null) => invocations.push({ kind, id, stage, settled, cost_usd: settled && finite(observed) ? observed : allowance, cost_unknown: settled && !finite(observed) });
  for (const r of ctx.runs) {
    const started = ctx.entries.find(e => e.event === 'run-started' && e.run_id === r.run_id);
    const ended = ctx.entries.find(e => e.event === 'run-ended' && e.run_id === r.run_id);
    const stage = r.stage ?? started?.stage;
    const launches = new Map(r.entries.filter(e => e.event === 'agent-launched').map(e => [e.session_id, e]));
    for (const [session, launch] of launches) {
      const sessionEntries = r.entries.filter(e => e.session_id === session);
      const endIndex = sessionEntries.findLastIndex(e => e.event === 'unit-end');
      const terminalIndex = sessionEntries.findLastIndex(e => ['handover-ready', 'stop'].includes(e.event));
      const finalIndex = sessionEntries.findLastIndex(e => e.event === 'agent-usage');
      const terminal = terminalIndex >= 0;
      const settled = finalIndex >= 0 || terminal || !isAlive(launch.pid, launch.ts);
      const provider = launch.provider ?? r.plan.engine?.provider;
      const model_provider = launch.model_provider ?? r.plan.engine?.model_provider ?? null;
      const how = engineMetering({ provider, model_provider });
      if (how === 'tokens') {
        invocations.push({ kind: 'agent', id: `${r.run_id}:${session}`, stage, settled, provider, metering: how, cost_usd: 0, cost_unknown: false, token_only: true });
        continue;
      }
      if (how === 'metered-dollars') {
        // The unit's dollars are capped at its provider and unknown here: no allowance is reserved, and neither a
        // live nor a settled figure is zero (docs/BATCH.md, "Unit providers"; docs/PROGRAM.md, section 11).
        invocations.push({ kind: 'agent', id: `${r.run_id}:${session}`, stage, settled, provider, model_provider, metering: how, cost_usd: 0, cost_unknown: true });
        continue;
      }
      const observed = finalIndex > endIndex ? sessionEntries[finalIndex].cost_usd
        : terminalIndex > endIndex && endIndex >= 0 ? sessionEntries[endIndex].cost_usd : null;
      add('agent', `${r.run_id}:${session}`, launch.budget_usd ?? r.plan.limits.budget_usd_per_agent, settled, observed, stage);
    }
    if (started) {
      const stopped = last(r.entries, e => e.event === 'supervisor-stop');
      add('supervisor', r.run_id, limits.supervisor_usd, !!stopped || !!ended, stopped?.cost_usd, stage);
    }
    for (const q of r.entries.filter(e => e.event === 'question' && e.to === 'agent')) {
      const answer = r.entries.find(e => e.event === 'answer' && e.question_id === q.id);
      add('ask', q.id, limits.ask_usd_per_question, !!answer || questionDeadline(q) <= at, answer?.cost_usd, stage);
    }
  }
  for (const b of ctx.entries.filter(e => e.event === 'boundary-launched')) {
    const end = ctx.entries.find(e => e.event === 'boundary-ended' && e.lease === b.lease);
    add('boundary', b.lease, b.budget_usd ?? limits.boundary_usd, !!end || !boundaryAlive(isAlive, b.pid, b.ts), end?.cost_usd);
  }
  for (const a of ctx.entries.filter(e => e.event === 'run-starting' && e.attempt !== ownAttempt)) {
    if (ctx.entries.some(e => ['run-started', 'start-refused'].includes(e.event) && e.attempt === a.attempt)) continue;
    const lane = ctx.state.snapshot.stages.find(s => s.id === a.stage)?.lanes[a.lane];
    if (lane) add('attempt', a.attempt, limits.supervisor_usd + agentAllowance(lane.plan_snapshot), false, null, a.stage);
  }
  const sum = settled => invocations.filter(i => i.settled === settled).reduce((n, i) => n + i.cost_usd, 0);
  const settled = sum(true), outstanding = sum(false);
  return { settled, outstanding, remaining: limits.budget_usd - settled - outstanding, cost_unknown: invocations.some(i => i.cost_unknown), uncovered_launches: invocations.filter(i => i.kind === 'agent' && i.cost_unknown).length, invocations };
}

export function laneState(ctx, stage, index, { at, isAlive, respond = defaultRespond, canRefresh = false, ownAttempt = null }) {
  const lane = stage.lanes[index], entries = ctx.entries;
  const events = entries.filter(e => laneIs(e, stage.id, index));
  const runs = ctx.runs.filter(r => laneIs(r, stage.id, index));
  const pending = [], units = lane.plan_snapshot.units.map((u, i) => {
    const unit = i + 1;
    const ends = runs.flatMap(r => r.entries.filter(e => e.event === 'unit-end' && e.unit === unit).map(e => ({ ...e, run_id: r.run_id })));
    const end = ends.at(-1);
    const accepted = ends.find(e => e.merge_sha || entries.some(a => a.event === 'unit-accepted' && a.run_id === e.run_id && a.unit === unit));
    const disposition = events.some(e => e.event === 'unit-superseded' && e.unit === unit) ? 'superseded' : events.some(e => e.event === 'unit-skipped' && e.unit === unit) ? 'skipped' : accepted ? 'accepted' : end ? 'executed' : 'open';
    if (disposition === 'executed') pending.push({ stage: stage.id, lane: index, unit, pr: end.pr, run_id: end.run_id });
    return { unit, id: u.id, tasks: u.scope.tasks, disposition, end: accepted ?? end ?? null };
  });
  const first_unit = units.find(u => u.disposition === 'open')?.unit;
  const starting = events.filter(e => e.event === 'run-starting' && e.attempt !== ownAttempt && !events.some(x => x.event === 'start-refused' && x.attempt === e.attempt) && !runs.find(r => r.run_id === e.run_id)?.entries.some(x => x.event === 'supervisor-start') && Date.parse(e.ts) + lane.plan_snapshot.limits.ack_timeout_minutes * 60_000 > at);
  const live = runs.filter(r => {
    const started = events.find(e => e.event === 'run-started' && e.run_id === r.run_id);
    // A PID can exit after the log snapshot. Keep the lane occupied until boundary
    // publishes its final reason, so neither a restart nor stage-end can skip that fault.
    if (started && !events.some(e => e.event === 'run-ended' && e.run_id === r.run_id)) return true;
    const worker = last(r.entries, e => e.event === 'agent-launched');
    const overdue = started && !r.entries.some(e => e.event === 'supervisor-start') && at >= Date.parse(started.ts) + lane.plan_snapshot.limits.ack_timeout_minutes * 60_000;
    return ((runIsLive(r.entries, { run: r.run, runId: r.run_id, programEntries: entries, isAlive }) || overdue) && !!started && !r.entries.some(e => e.event === 'supervisor-stop') && isAlive(started.supervisor_pid, started.ts)) || (!!worker && isAlive(worker.pid, worker.ts));
  });
  const freezes = runs.flatMap(r => r.entries.filter((e, i) => e.event === 'freeze' && !r.entries.slice(i + 1).some(d => d.event === 'decision' && d.freeze_id === e.id)).map(e => ({ ...e, run_id: r.run_id })));
  const holds = activeHolds(entries).filter(e => (e.scope === 'lane' && laneIs(e, stage.id, index)) || (e.scope === 'program' && e.effective === 'now'));
  const ending = last(events, e => ['run-ended', 'start-refused'].includes(e.event));
  let response = null, episode = null, retry = null;
  if (ending) {
    const code = ending.code ?? ending.reason.split(':')[0];
    const endingIndex = entries.indexOf(ending);
    const ending_id = ending.event === 'start-refused' ? `start:${ending.attempt}` : `run:${ending.run_id}`;
    const taken = entries.slice(endingIndex + 1).find(e => e.event === 'health' && laneIs(e, stage.id, index)
      && (e.ending_id ? e.ending_id === ending_id : e.run_id === ending.run_id)
      && (e.source_code ?? e.code) === code);
    // Reconstruct the open unit at the ending, before any later skip/hold/health writes.
    // A session can disappear between recording a disposition and recording health.
    const prior = entries.slice(0, endingIndex + 1);
    const endedRuns = new Set(prior.filter(e => e.event === 'run-ended').map(e => e.run_id));
    const executed = new Set(runs.filter(r => endedRuns.has(r.run_id)).flatMap(r => r.entries.filter(e => e.event === 'unit-end').map(e => e.unit)));
    const atEnding = units.find(u => !executed.has(u.unit) && !prior.some(e => laneIs(e, stage.id, index)
      && ['unit-skipped', 'unit-superseded'].includes(e.event) && e.unit === u.unit))?.unit ?? null;
    const detail = ending.detail ?? ending.reason.slice(code.length).replace(/^: */, '');
    episode = { stage: stage.id, lane: index, first_unit: ending.first_unit ?? taken?.first_unit ?? atEnding, code };
    const history = entries.filter(e => e.event === 'health' && laneIs(e, stage.id, index)
      && (e.source_code ?? e.code) === code && e.first_unit === episode.first_unit);
    if (!taken) {
      const result = respond({ ...episode, run_id: ending.run_id, detail,
        until: code === 'usage-limit' ? ctx.hold?.until ?? null : iso(at), can_refresh: canRefresh }, history);
      if (result.action !== 'continue') response = { ...result, code: result.code ?? code, episode,
        count: history.length + 1, ending_id, run_id: ending.run_id, detail: result.detail || detail || code };
    } else if (taken.response === 'retry' && Date.parse(taken.until) > at) retry = taken;
  }
  const occupied = live.length > 0 || starting.length > 0 || pending.length > 0;
  const startable = first_unit !== undefined && !live.length && !starting.length && !pending.length && !freezes.length && !holds.length && !retry && !response;
  return { stage: stage.id, lane: index, plan: lane.plan, plan_snapshot: lane.plan_snapshot, units, first_unit, pending, live: live.map(r => r.run_id), starting, freezes, holds, retry, response, occupied, startable };
}

export function tasksLeft(ctx, stage, lanes) {
  const rows = new Map((ctx.records ?? []).map(r => [r.id, r]));
  const disposed = new Set(ctx.entries.flatMap(e => (['unit-skipped', 'unit-superseded'].includes(e.event) && e.stage === stage.id) ? e.tasks : e.event === 'task-transferred' && e.from_stage === stage.id ? [e.task] : []));
  return uniq(lanes.flatMap(l => l.units.flatMap(u => u.tasks))).filter(t => !disposed.has(t) && rows.get(t)?.status !== 'DONE' && !rows.get(t)?.route);
}

function forecast(ctx, lanes, budget) {
  const costs = [];
  const accepted = new Set(lanes.flatMap(l => l.units.filter(u => u.disposition === 'accepted' && u.end).map(u => `${u.end.run_id}:${u.unit}`)));
  let unknown = 0;
  for (const r of ctx.runs) {
    const how = engineMetering(r.plan.engine);
    if (how === 'tokens') continue;
    const previous = new Map();
    for (const e of r.entries.filter(e => e.event === 'unit-end')) {
      const before = previous.has(e.session_id) ? previous.get(e.session_id) : 0;
      if (accepted.has(`${r.run_id}:${e.unit}`)) {
        // A metered-dollars unit's cost is the provider's figure, which Orbit never sees: unknown, not a sample.
        if (how === 'dollars' && finite(e.cost_usd) && finite(before) && e.cost_usd >= before) costs.push(e.cost_usd - before);
        else unknown++;
      }
      previous.set(e.session_id, e.cost_usd);
    }
  }
  costs.sort((a, b) => a - b);
  const median = costs.length >= 3 && !unknown ? (costs[Math.floor((costs.length - 1) / 2)] + costs[Math.floor(costs.length / 2)]) / 2 : null;
  // Only observed settlements enter the overhead: a missing cost's allowance is not a sample.
  const overhead = budget.invocations.filter(i => ['supervisor', 'boundary'].includes(i.kind) && i.settled && !i.cost_unknown)
    .reduce((n, i) => n + i.cost_usd, 0);
  const overhead_usd = accepted.size ? overhead / accepted.size : null;
  const cost_per_accepted_unit = median === null ? null : median + overhead_usd;
  const interval = median === null ? null : { low: costs[1], high: costs.at(-2) };
  // remaining already excludes outstanding allowances. Forecast only units without that coverage;
  // a settled failed worker's open unit still needs the cost of its next invocation.
  const reserved = new Set();
  for (const i of budget.invocations.filter(i => !i.settled)) {
    if (i.kind === 'agent') {
      const r = ctx.runs.find(r => r.entries.some(e => e.event === 'agent-launched' && i.id === `${r.run_id}:${e.session_id}`));
      if (!r) continue;
      const session = i.id.slice(r.run_id.length + 1);
      const current = last(r.entries, e => e.session_id === session && ['agent-launched', 'unit-start'].includes(e.event));
      if (current) reserved.add(`${r.stage}:${r.lane}:${current.unit}`);
    } else if (i.kind === 'attempt') {
      const start = ctx.entries.find(e => e.event === 'run-starting' && e.attempt === i.id);
      if (start) reserved.add(`${start.stage}:${start.lane}:${start.first_unit}`);
    }
  }
  const openIn = l => l.units.filter(u => u.disposition === 'open' && !reserved.has(`${l.stage}:${l.lane}:${u.unit}`)).length;
  const open_units = lanes.filter(l => engineMetering(l.plan_snapshot.engine) === 'dollars').reduce((n, l) => n + openIn(l), 0);
  // A metered-dollars lane's open units cost dollars no sample prices: they are unknown, never forecast at zero.
  unknown += lanes.filter(l => engineMetering(l.plan_snapshot.engine) === 'metered-dollars').reduce((n, l) => n + openIn(l), 0);
  const forecast_usd = cost_per_accepted_unit === null ? null : cost_per_accepted_unit * open_units;
  return { cost_per_accepted_unit, overhead_usd, interval, forecast_usd, open_units, samples: costs.length, unknown, breach: forecast_usd !== null && forecast_usd > budget.remaining };
}

const ANSWER_VIA = ['run-dir', 'resume'], ANSWER_OUTCOMES = ['answered', 'no-transcript', 'hook-failed', 'budget-exhausted', 'late', 'unavailable'];
/** Section 7 usage: each question is answered, failed (an answer of another outcome), timed out or open; late answers close nothing. */
export function messageCounts(runs, at) {
  const counts = { questions: 0, answered: 0, failed: 0, timed_out: 0, open: 0, answers: 0, answers_by_via: Object.fromEntries(ANSWER_VIA.map(v => [v, 0])), answers_by_outcome: Object.fromEntries(ANSWER_OUTCOMES.map(o => [o, 0])) };
  for (const r of runs) for (const e of r.entries) {
    if (e.event === 'answer') {
      counts.answers++;
      counts.answers_by_via[e.via] = (counts.answers_by_via[e.via] ?? 0) + 1;
      counts.answers_by_outcome[e.outcome] = (counts.answers_by_outcome[e.outcome] ?? 0) + 1;
    }
    if (e.event !== 'question') continue;
    counts.questions++;
    const answer = r.entries.find(a => a.event === 'answer' && a.question_id === e.id && a.outcome !== 'late');
    counts[answer ? (answer.outcome === 'answered' ? 'answered' : 'failed') : questionDeadline(e) <= at ? 'timed_out' : 'open']++;
  }
  return counts;
}

/** Goodput over a window: a stage's `stage-start` to its `stage-end`, the program's `program-init` to `program-stop`,
 * or to `at` while it runs. Boundary cost per accepted unit is null, never zero, until every boundary launched in
 * the window has ended with a known cost; the coverage object says which is missing. */
function goodput(ctx, accepted, at, stage) {
  const first = (name, match = () => true) => ctx.entries.find(e => e.event === name && match(e));
  const start = stage === null ? first('program-init') ?? (ctx.state.created_at ? { ts: ctx.state.created_at } : null) : first('stage-start', e => e.stage === stage);
  const end = stage === null ? first('program-stop') : first('stage-end', e => e.stage === stage);
  const from = start ? Date.parse(start.ts) : NaN, to = end ? Date.parse(end.ts) : at;
  const hours = Number.isFinite(from) && to > from ? (to - from) / 3_600_000 : null;
  const launched = hours === null ? [] : ctx.entries.filter(e => e.event === 'boundary-launched' && Date.parse(e.ts) >= from && Date.parse(e.ts) <= to);
  const ended = launched.map(b => first('boundary-ended', e => e.lease === b.lease)).filter(Boolean);
  const boundary_coverage = { launched: launched.length, ended: ended.length, cost_unknown: ended.filter(e => !finite(e.cost_usd)).length };
  const covered = accepted > 0 && boundary_coverage.launched === boundary_coverage.ended && !boundary_coverage.cost_unknown;
  return { window: { start: Number.isFinite(from) ? iso(from) : null, end: hours === null ? null : iso(to), hours },
    accepted_units_per_hour: accepted > 0 && hours !== null ? accepted / hours : null,
    boundary_usd_per_accepted_unit: covered ? ended.reduce((n, e) => n + e.cost_usd, 0) / accepted : null, boundary_coverage };
}

function metrics(ctx, lanes, budget, at, stage = null) {
  const units = lanes.flatMap(l => l.units), accepted = units.filter(u => u.disposition === 'accepted');
  const runs = ctx.runs.filter(r => stage === null || r.stage === stage);
  const events = ctx.entries.filter(e => stage === null || e.stage === stage || e.stages?.includes(stage));
  const testFailures = events.filter(e => e.event === 'health' && e.code === 'test-failure').map(e => {
    const run = runs.find(r => r.run_id === e.run_id && laneIs(r, e.stage, e.lane));
    // Health names the next open position; failure belongs to the last unit this run started.
    // Keep failures across member runs: these metrics count plan units, not individual attempts.
    return { stage: e.stage, lane: e.lane, unit: run?.entries.findLast(e => e.event === 'unit-start')?.unit ?? e.first_unit };
  });
  const cycles = [];
  let firstPass = 0;
  for (const l of lanes) for (const u of l.units) {
    if (!u.end) continue;
    const run = runs.find(r => r.run_id === u.end.run_id);
    const start = run?.entries.find(e => e.event === 'unit-start' && e.unit === u.unit);
    if (start) cycles.push({ stage: l.stage, lane: l.lane, unit: u.unit, seconds: (Date.parse(u.end.ts) - Date.parse(start.ts)) / 1000 });
    if (u.disposition === 'accepted' && !testFailures.some(e => laneIs(e, l.stage, l.lane) && e.unit === u.unit) && ctx.entries.some(e => e.event === 'unit-accepted' && e.run_id === u.end.run_id && e.unit === u.unit && e.ci === 'success')) firstPass++;
  }
  const totals = runs.map(r => usageTotals(r.entries)), input = totals.reduce((n, t) => n + (t.usage?.input ?? 0) + (t.usage?.cache_creation ?? 0) + (t.usage?.cache_read ?? 0), 0);
  const cache = totals.reduce((n, t) => n + (t.usage?.cache_read ?? 0), 0);
  const routes = uniq(runs.flatMap(r => summarise(r.entries, '').routed));
  const escalations = {};
  for (const id of routes) {
    const row = ctx.records?.find(r => r.id === id), key = row?.route?.class ?? 'product';
    const outcomes = escalations[key] ??= { total: 0, done: 0, wont_fix: 0, open: 0 };
    outcomes.total++;
    outcomes[row?.status === 'DONE' ? 'done' : ['WONTFIX', "WON'T-FIX", 'WONT-FIX'].includes(row?.status) ? 'wont_fix' : 'open']++;
  }
  const settled = stage === null ? budget.settled : budget.invocations.filter(i => i.stage === stage && i.settled).reduce((n, i) => n + i.cost_usd, 0);
  const interventions_recorded = ctx.entries.filter(e => e.event === 'intervention' && (stage === null || runs.some(r => r.run_id === e.run_id))).length;
  return { accepted_units: accepted.length, interventions_recorded, messages: messageCounts(runs, at), cost_per_accepted_unit: accepted.length ? settled / accepted.length : null, ...goodput(ctx, accepted.length, at, stage), cycle_time: cycles, first_pass_share: accepted.length ? firstPass / accepted.length : null, retries: events.filter(e => e.event === 'health' && e.response === 'retry').length, skipped_units: units.filter(u => u.disposition === 'skipped').length, surface_mismatches: events.filter(e => e.event === 'surface-check' && outsideShared(e.outside, ctx.state.snapshot.shared).length).length, conflicts: events.filter(e => e.event === 'health' && /conflict/.test(e.code)).length, escalations, plan_churn: Object.fromEntries(['attempted', 'landed', 'failed'].map(o => [o, events.filter(e => e.event === 'replan' && e.outcome === o).length])), cache_rate: input ? cache / input : null, usage_coverage: { covered_runs: totals.filter(t => t.usage).length, runs: runs.length, covered_launches: runs.reduce((n, r) => n + new Set(r.entries.filter(e => e.event === 'unit-end' && e.usage).map(e => e.session_id)).size, 0), launches: runs.reduce((n, r) => n + r.entries.filter(e => e.event === 'agent-launched').length, 0) } };
}

/** Every outstanding deadline contributes, regardless of the winning decision row. */
function wakeTime(ctx, lanes, questions, options, admissions) {
  const { at } = options, times = [];
  const add = value => { const n = typeof value === 'number' ? value : Date.parse(value); if (Number.isFinite(n)) times.push(Math.max(at, n)); };
  if (ctx.hold?.until && Date.parse(ctx.hold.until) > at) add(ctx.hold.until);
  for (const l of lanes) {
    if (l.retry) add(l.retry.until);
    for (const s of l.starting) add(Date.parse(s.ts) + l.plan_snapshot.limits.ack_timeout_minutes * 60_000);
    if (l.live.length) add(at + l.plan_snapshot.limits.hang_minutes * 60_000);
  }
  for (const q of questions) if (questionDeadline(q) > at) add(q.deadline);
  // Use current admissions for the lanes just observed and the latest logged holds elsewhere.
  const observations = new Map();
  for (const e of [...admissionObservations(ctx), ...admissions]) {
    const key = `${e.stage}:${e.lane}`;
    if (e.decision === 'admit') observations.delete(key);
    else {
      const previous = observations.get(key) ?? [];
      observations.set(key, [...previous.filter(p => p.observed_at + 15 * 60_000 > at), e]);
    }
  }
  for (const es of observations.values()) for (const e of es) {
    if (e.decision !== 'hold' || ctx.entries.some(x => x.event === 'stage-end' && x.stage === e.stage)) continue;
    const holds = activeHolds(ctx.entries);
    if (holds.some(h => h.scope === 'program' && h.effective === 'now' && h.reason === 'headroom')) continue;
    const resets = [];
    if (e.codes.includes('headroom-quota')) for (const provider of HARNESS_IDS) for (const w of e.readings[provider]?.windows ?? []) if (Date.parse(w.resets_at) > at) resets.push(w.resets_at);
    if (e.codes.includes('headroom-github') && Date.parse(e.readings.github?.reset) > at) resets.push(e.readings.github.reset);
    resets.forEach(add);
    if (e.codes.some(c => c.startsWith('headroom-') && c !== 'headroom-unknown') && !resets.length && (e.recheck ?? 0) < 8) add(e.observed_at + 15 * 60_000);
  }
  return times.length ? iso(Math.min(...times)) : null;
}

// An admission belongs to one plan and open unit; warn observations never renew its grace.
export const ADMISSION_GRACE_MS = 120_000;
export const MEMORY_WARN_INTERVAL_MS = 60_000;
export function laneHeadroom(ctx, lane, { at, readings, thresholds = {}, occupied = 0 }) {
  const samples = admissionObservations(ctx);
  let index = 0;
  const entries = ctx.entries.map(e => e.event === 'admission' ? samples[index++] : e);
  const events = entries.filter(e => laneIs(e, lane.stage, lane.lane) || e.event === 'replan' && e.outcome === 'landed');
  const reset = events.findLastIndex(e => e.event === 'run-started' || e.event === 'replan');
  const previous = events.slice(reset + 1).findLast(e => e.event === 'admission');
  const plan_sha256 = ctx.state.snapshot.stages.find(s => s.id === lane.stage).lanes[lane.lane].plan_sha256 ?? null;
  const prior = previous?.first_unit === lane.first_unit && previous.plan_sha256 === plan_sha256 ? previous : null;
  const observed_at = readings.at ?? at, level = readings.memory?.level;
  // A deduplicated hold can have a newer reading than a later log entry in another lane.
  const sampleTime = e => e?.readings?.at ?? e?.observed_at ?? -Infinity;
  const memory = samples.reduce((latest, e) => sampleTime(e) >= sampleTime(latest) ? e : latest, null);
  const critical = prior && samples.some(e => e.readings?.memory?.level === 4 && sampleTime(e) >= prior.admitted_at);
  const grace = prior?.decision === 'admit' && prior.valid_until > at && prior.admitted_at <= at && !critical;
  // Pressure is machine-wide: switching lanes or units must not erase a sustained warn.
  const memory_warn_since = level === 2 ? (memory?.readings?.memory?.level === 2 ? memory.memory_warn_since ?? sampleTime(memory) : observed_at) : null;
  const persistent = level === 2 && observed_at - memory_warn_since >= MEMORY_WARN_INTERVAL_MS;
  const verdict = judgeHeadroom(readings, thresholdsFrom(thresholds), { provider: lane.plan_snapshot.engine?.provider ?? DEFAULT_HARNESS, occupied });
  // Spend nearing its budget warns the operator without holding a lane; only a budget that has stopped CI holds.
  const codes = uniq([...verdict.block, ...verdict.warn.filter(v => v.code !== 'headroom-actions-budget')].filter(v => !['headroom-unknown', 'headroom-gpu'].includes(v.code)
    && !(v.code === 'headroom-memory' && level === 2 && (grace || !persistent))).map(v => v.code));
  const admitted_at = codes.length ? null : grace ? prior.admitted_at : level !== 2 && observed_at <= at ? observed_at : null;
  return { codes, observed_at, first_unit: lane.first_unit, plan_sha256, memory_warn_since,
    admitted_at, valid_until: admitted_at === null ? null : admitted_at + ADMISSION_GRACE_MS };
}

export function evaluateProgram(ctx, { at = Date.now(), isAlive = () => false, respond = defaultRespond, readings = { at }, thresholds = {}, canRefresh = false, ownAttempt = null } = {}) {
  const options = { at, isAlive, respond, canRefresh, ownAttempt }, { state, entries } = ctx, p = state.snapshot;
  const lanes = p.stages.flatMap(s => s.lanes.map((_, i) => laneState(ctx, s, i, options)));
  const stage = p.stages.find(s => !entries.some(e => e.event === 'stage-end' && e.stage === s.id));
  const current = lanes.filter(l => l.stage === stage?.id), holds = activeHolds(entries), questions = openQuestions(ctx.runs);
  const budget = programBudget(ctx, options), prediction = forecast(ctx, lanes, budget), limit = laneLimit(entries, p.limits.lanes, p.shared);
  const admissions = [], occupied = current.filter(l => l.occupied).length;
  let deferred = null;
  const finish = decision => {
    const next_wake = state.terminal ? null : wakeTime(ctx, lanes, questions, options, admissions);
    return { decision: { ...decision, ...(deferred ? { replan_deferred: deferred } : {}), next_wake }, admissions, lanes, budget, forecast: prediction, limit, holds, next_wake, metrics: { program: metrics(ctx, lanes, budget, at), stages: Object.fromEntries(p.stages.map(s => [s.id, metrics(ctx, lanes.filter(l => l.stage === s.id), budget, at, s.id)])) } };
  };
  const draining = reason => {
    const unfinished = entries.filter(e => e.event === 'run-started' && !entries.some(x => x.event === 'run-ended' && x.run_id === e.run_id)).map(e => e.run_id);
    const runs = uniq([...unfinished, ...lanes.flatMap(l => [...l.live, ...l.starting.map(s => s.run_id)])]);
    return finish(runs.length ? { action: 'wait', stopping: reason, runs } : { action: 'end', reason });
  };
  const gateReplan = (trigger, targetStage = stage) => {
    if (!targetStage) return null;
    const logical = logicalStage(p, targetStage.id), counts = attemptCounts(p, entries);
    if ((counts[logical] ?? 0) >= p.limits.replan_cycles_per_stage) return { ...trigger, action: 'replan', reason: 'cycles-exhausted', stage: targetStage.id, logical_stage: logical, cycles: counts[logical] ?? 0 };
    const replans = entries.filter(e => e.event === 'replan'), latest = replans.at(-1), landed = last(replans, e => e.outcome === 'landed' && e.stages.includes(logical));
    const ended = unitObservations(ctx.runs);
    const since = (e, baseline) => baseline.units_seen ? !baseline.units_seen.includes(e.identity) : Date.parse(e.ts) > Date.parse(baseline.ts);
    const cooldown = latest ? Math.max(0, p.limits.replan_cooldown_units - ended.filter(e => since(e, latest)).length) : 0;
    const execution = landed && lanes.filter(l => l.stage === targetStage.id).some(l => l.units.some(u => u.disposition === 'open')) ? Math.max(0, p.limits.replan_cooldown_units - ended.filter(e => logicalStage(p, e.stage) === logical && since(e, landed)).length) : 0;
    const answer = { action: 'replan', ...trigger, stage: targetStage.id, logical_stage: logical };
    if (trigger.reason === 'run-fault') return { ...answer, override: 'fault' };
    if (cooldown || execution) { deferred = { ...answer, cooldown_left: cooldown, execution_left: execution }; return null; }
    return answer;
  };
  if (!ctx.authorised) return finish({ action: 'blocked', reason: 'authorisation-missing' });
  if (state.terminal) return finish({ action: 'end', reason: state.terminal.reason });
  const reason = state.stopping?.reason ?? (ctx.stopFile ? 'stop-file' : budget.settled >= p.limits.budget_usd ? 'budget' : at >= Date.parse(state.created_at) + p.limits.wall_clock_hours * 3_600_000 ? 'wall-clock' : null);
  if (reason) return draining(reason);
  const timedOut = questions.find(q => questionDeadline(q) <= at);
  if (timedOut) return finish({ action: 'question-timeout', question: timedOut });
  const park = current.find(l => l.response?.action === 'park');
  if (park) return finish(park.response);
  if (ctx.hold && (ctx.hold.until === null || Date.parse(ctx.hold.until) > at)) return finish({ action: 'wait', hold_until: ctx.hold.until, hold_reason: ctx.hold.reason });
  for (const l of current) if (l.response) {
    const response = l.response.action === 'replan' ? gateReplan({ ...l.response, reason: 'run-fault' }) : l.response;
    if (response) return finish(response);
  }
  const midUnit = ctx.runs.some(r => r.entries.some(e => e.event === 'agent-launched' && isAlive(e.pid, e.ts)
    && !r.entries.some(end => ['unit-end', 'stop', 'handover-ready'].includes(end.event) && end.session_id === e.session_id && (end.unit ?? e.unit) === e.unit)));
  if (!midUnit) {
    const review = intakeReviewTasks(ctx);
    if (review.length) return finish({ action: 'intake-review', tasks: review });
    const blockers = verifiedBlockers(ctx);
    if (blockers.length) {
      const response = gateReplan({ reason: 'verified-blocker', tasks: blockers }, blockerStages(ctx, blockers)[0]);
      if (response) return finish(response);
    }
  }
  const reserved = entries.filter(e => e.event === 'mint-reserved');
  const reconciled = new Set([...reserved.map(e => e.found), ...entries.filter(e => e.event === 'found-held').flatMap(e => e.items)]);
  const discoveries = uniq(ctx.runs.flatMap(r => summarise(r.entries, '').found ?? [])).filter(f => !reconciled.has(f));
  if (new Set(reserved.map(e => e.slot)).size >= p.limits.unattended_mints && discoveries.length) {
    const response = gateReplan({ reason: 'found-work-cap', discoveries });
    if (response) return finish(response);
  }
  const nowHold = holds.find(h => h.scope === 'program' && h.effective === 'now');
  if (nowHold) return finish({ action: 'wait', held: nowHold });
  const pending = current.flatMap(l => l.pending);
  if (pending.length) return finish({ action: 'wait', pending });
  if (!stage) return draining('program-complete');
  if (!entries.some(e => e.event === 'stage-start' && e.stage === stage.id)) {
    const afterHold = holds.find(h => h.scope === 'program' && h.effective === 'after-stage' && p.stages.findIndex(s => s.id === h.stage) < p.stages.indexOf(stage));
    return finish(afterHold ? { action: 'wait', held: afterHold } : { action: 'stage-start', stage: stage.id });
  }
  const codes = [];
  for (const l of current.filter(l => l.startable)) {
    const headroom = laneHeadroom(ctx, l, { at, readings, thresholds, occupied });
    const reasons = [...headroom.codes];
    if (occupied >= limit) reasons.push('lanes');
    if (budget.remaining < p.limits.supervisor_usd + agentAllowance(l.plan_snapshot)) reasons.push('budget');
    const observation = { event: 'admission', decision: reasons.length ? 'hold' : 'admit', stage: stage.id, lane: l.lane, occupied, occupied_after: occupied + (reasons.length ? 0 : 1), limit, ...headroom, codes: reasons, readings, ...(reasons.length ? { admitted_at: null, valid_until: null } : {}) };
    admissions.push(observation);
    if (!reasons.length) {
      const n = new Set(entries.filter(e => ['run-starting', 'start-refused'].includes(e.event) && laneIs(e, stage.id, l.lane)).map(e => e.attempt)).size + 1;
      const unused = ctx.runs.find(r => r.stage === stage.id && r.lane === l.lane && r.run?.program === p.program && r.run.first_unit === l.first_unit && !r.stopFile && r.entries.some(e => e.event === 'run-init') && !r.entries.some(e => ['supervisor-start', 'agent-launched', 'freeze'].includes(e.event)) && !entries.some(e => e.event === 'run-started' && e.run_id === r.run_id));
      return finish({ action: 'start', stage: stage.id, lane: l.lane, plan: l.plan, run_id: unused?.run_id ?? `${p.program}-${stage.id}-${l.lane}-${n}`, first_unit: l.first_unit, forecast_breach: prediction.breach && !entries.some(e => e.event === 'forecast' && e.stage === stage.id) });
    }
    codes.push(...reasons);
  }
  if (admissions.length) return finish({ action: 'wait', codes: uniq(codes), limit, occupied });
  const live = uniq(current.flatMap(l => [...l.live, ...l.starting.map(s => s.run_id)]));
  if (live.length) return finish({ action: 'wait', runs: live, check_at: iso(at + Math.max(...current.filter(l => l.live.length || l.starting.length).map(l => l.plan_snapshot.limits.hang_minutes)) * 60_000) });
  const retries = current.map(l => l.retry?.until).filter(Boolean).sort();
  if (retries.length) return finish({ action: 'wait', until: retries[0] });
  const held = current.flatMap(l => [...l.holds, ...l.freezes]);
  if (held.length) return finish({ action: 'wait', held });
  if (deferred?.reason === 'verified-blocker') return finish({ action: 'wait', reason: 'intake-cooldown' });
  if (deferred) return finish({ ...deferred, override: 'no-producer' });
  if (current.every(l => l.units.every(u => ['accepted', 'skipped', 'superseded'].includes(u.disposition)))) {
    const tasks = tasksLeft(ctx, stage, current);
    if (tasks.length) {
      const answer = gateReplan({ reason: 'tasks-left', tasks });
      return finish(answer ?? { ...deferred, override: 'no-producer' });
    }
    return finish({ action: 'stage-end', stage: stage.id });
  }
  // A stale launch must be reconciled by boundary before another attempt can own it.
  return finish({ action: 'blocked', reason: 'boundary-reconciliation' });
}
