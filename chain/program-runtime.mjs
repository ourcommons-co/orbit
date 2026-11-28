// Boundary lifecycle. Observations happen before the lock; every publication is synchronous.
import { acquireActivation } from '../lib/update-gate.mjs';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { spawnFrozen as spawn, withUpdatePublicationLock as withLock } from '../lib/run-update-freeze.mjs';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadProject } from '../plugin/lib/config.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { TEMPLATE_POINTER } from '../ops/templates.mjs';
import { reserve, listTrees, treeAt, owner, real } from '../plugin/lib/worktree-owner.mjs';
import { loadProgram, programDir, observations, appendProgramEvent, saveState, freezeProgramIntake, mainCheckout } from './program.mjs';
import { activeHolds, admissionObservations, evaluateProgram, programBudget, claimFreeze, foundOnly, discoveryDeferred, boundaryAlive } from './program-model.mjs';
import { isFoundTask, remainingClaimTargets } from './program-intake-model.mjs';
import { readLog, repoRoot, runsDir, pidAlive, summarise, handoverReason, appendEvent, decide } from './run.mjs';
import { runPath } from '../plugin/lib/paths.mjs';
import { chainConfig, STANDARD_STOP_CODES } from './plan-check.mjs';
import { claudeOnlySeatProblem } from './harnesses.mjs';
import { measure, transcriptCandidates } from './context-pct.mjs';
import { readUsage, claudeSessionUsage } from './usage.mjs';
import { heldProcess } from './held-process.mjs';
import { spawnRunner } from './ready.mjs';
import { surface, containsSurface } from './program-check.mjs';
import { CiIncomplete, githubApi, prCiRounds } from '../ops/backlog_ledger_ci.mjs';
import { STOP_REASONS, stopScope, suspendQueue } from './program-queue.mjs';

const HERE = import.meta.dirname;
// A fired wake that keeps failing retries after 15 s, doubling up to 15 minutes; the eighth failure in a row holds.
const WAKE_RETRY_MS = 15_000, WAKE_RETRY_MAX_MS = 15 * 60_000, WAKE_ATTEMPTS = 8;
const iso = at => new Date(at).toISOString();
const last = (xs, event) => xs.findLast(e => e.event === event);
const optionsFor = async options => {
  const observed = options.readings ? {} : await observations(options.root ?? repoRoot());
  return { at: Date.now(), isAlive: pidAlive, ...observed, ...options };
};
const locked = (id, options, fn) => {
  const dir = options.dir ?? programDir(id);
  if (!existsSync(path.join(dir, 'program.json'))) throw new Error('program is not initialised');
  return withLock(path.join(dir, 'lock'), () => fn(loadProgram(id, { ...options, dir }), options));
};

export function mintSlot(id, found, { runId = null, unit = null, ...options } = {}) {
  if (typeof found !== 'string' || !found.trim()) throw new Error('--found needs discovery text');
  if ((runId === null) !== (unit === null) || (unit !== null && (!Number.isInteger(unit) || unit < 1))) throw new Error('--run and --unit must be supplied together');
  const normal = s => s.trim().replace(/\s+/g, ' ');
  return locked(id, options, ctx => {
    if (ctx.state.terminal || ctx.state.stopping || ctx.stopFile) throw new Error('program is stopping or terminal');
    if (!ctx.authorised) throw new Error('authorisation-missing');
    if (runId !== null && !ctx.runs.some(r => r.run_id === runId && r.plan.units[unit - 1])) throw new Error('mint is not from a member unit');
    const slots = ctx.entries.filter(e => e.event === 'mint-reserved');
    if (slots.some(e => normal(e.found) === normal(found))) throw new Error('discovery already reserved or minted');
    if (slots.length >= ctx.state.snapshot.limits.unattended_mints) throw new Error('unattended mint cap reached');
    const slot = Math.max(0, ...slots.map(e => e.slot)) + 1;
    appendProgramEvent(ctx, 'mint-reserved', { slot, found: found.trim(), run_id: runId, unit });
    return { slot };
  });
}

/** Stale attempts and orphaned supervisors are reconciled before deciding whether anything can start. */
export function reconcileRuns(ctx, { at, isAlive, root = repoRoot(), env = process.env, acceptanceReadings }, { runId = null, unit = null } = {}) {
  if (ctx.state.terminal) return;
  if (unit !== null) {
    const r = ctx.runs.find(r => r.run_id === runId);
    if (!r) throw new Error('run is not a member of the program');
    const reason = handoverReason({ ...r, runId, run: { ...r.run, program: ctx.state.program }, programContext: ctx }, unit, ctx);
    if (!ctx.state.terminal && reason && !ctx.entries.some(e => e.event === 'boundary-pending' && e.run_id === runId && e.unit === unit)) {
      // The freeze precedes the pending line in the same locked section: a gate that reads the claim as pending reads its lane frozen.
      for (const freeze of claimFreezes(ctx, r, unit)) appendProgramEvent(ctx, 'held', freeze, undefined, iso(at));
      appendProgramEvent(ctx, 'boundary-pending', { run_id: runId, unit, reason }, undefined, iso(at));
    }
  }
  if (!ctx.state.terminal) deferDiscoveries(ctx, at);
  if (!ctx.state.terminal) for (const r of ctx.runs) skipDropped(ctx, r, at);
  if (!ctx.state.terminal) for (const a of ctx.entries.filter(e => e.event === 'run-starting')) {
    const r = ctx.runs.find(r => r.run_id === a.run_id);
    const started = ctx.entries.find(e => e.event === 'run-started' && e.attempt === a.attempt);
    const ack = r?.entries.some(e => e.event === 'supervisor-start' && (!started || e.session_id === started.supervisor_session_id));
    const lane = ctx.state.snapshot.stages.find(s => s.id === a.stage).lanes[a.lane];
    if (!ack && !ctx.entries.some(e => e.event === 'start-refused' && e.attempt === a.attempt) && at >= Date.parse(a.ts) + lane.plan_snapshot.limits.ack_timeout_minutes * 60_000) {
      appendProgramEvent(ctx, 'start-refused', { attempt: a.attempt, stage: a.stage, lane: a.lane, run_id: a.run_id, first_unit: a.first_unit, code: 'launch-failed', detail: 'supervisor acknowledgment window passed' }, undefined, iso(at));
    }
  }
  for (const r of ctx.runs) {
    if (ctx.entries.some(e => e.event === 'run-ended' && e.run_id === r.run_id)) continue;
    const started = ctx.entries.findLast(e => e.event === 'run-started' && e.run_id === r.run_id);
    if (!started) continue; // An initialised, refused launch belongs to the next attempt.
    if (!last(r.entries, 'supervisor-stop') && isAlive(started.supervisor_pid, started.ts)) continue;
    // Observe exit before reading the final log: a supervisor can publish its stop (or a
    // worker) between loadProgram's snapshot and the PID check. A surviving worker still
    // owns the run; after it exits, include its final unit and cost before settling once.
    r.entries = readLog(r.dir);
    const worker = last(r.entries, 'agent-launched');
    let stopped = last(r.entries, 'supervisor-stop');
    if (!stopped) {
      const terminal = r.entries.findLast(e => e.session_id === worker?.session_id && ['handover-ready', 'stop'].includes(e.event));
      const next = terminal?.event === 'stop' ? { action: 'end', reason: terminal.reason }
        : terminal ? decide({ ...r, programContext: ctx }, { at, isAlive }) : null;
      const ending = next?.action === 'end' ? next.reason : 'launch-failed';
      const main = mainCheckout(root);
      const measured = claudeSessionUsage(started.supervisor_session_id, { main, cwd: main, env });
      // Reconciliation owns the program lock and the supervisor is gone. Publish its
      // stop once, under the run writer's lock, even if an orphan worker is still draining.
      r.stopCodes = [...STANDARD_STOP_CODES, ...(r.plan.stop?.extra ?? []).map(s => s.code)];
      stopped = appendEvent(r, 'supervisor-stop', {
        reason: `${ending}${ending.includes(': ') ? ';' : ':'} supervisor-exited`,
        cost_usd: measured?.cost_usd ?? null,
        ...(measured ? { usage: measured.tokens } : {}),
      }, started.supervisor_session_id);
    }
    if (worker) {
      if (isAlive(worker.pid, worker.ts)) continue;
      r.entries = readLog(r.dir);
    }
    // A drop in the final log precedes run-ended, so the lane's ending never reads that unit as open.
    skipDropped(ctx, r, at);
    const reason = stopped.reason;
    const summary = summarise(r.entries, reason);
    // Make the supervisor's settlement visible to the shared accounting reducer before appending.
    const budget = programBudget({ ...ctx, entries: [...ctx.entries, { event: 'run-ended', run_id: r.run_id }] }, { at, isAlive });
    const costs = budget.invocations.filter(i => (i.kind === 'agent' && i.id.startsWith(`${r.run_id}:`)) || (i.kind === 'supervisor' && i.id === r.run_id));
    const sessions = new Map(r.entries.filter(e => e.event === 'unit-end' || e.event === 'agent-usage').map(e => [e.session_id, e]));
    appendProgramEvent(ctx, 'run-ended', { run_id: r.run_id, stage: r.stage, lane: r.lane, reason, units_done: summary.units_done, prs: summary.prs,
      cost_usd: costs.reduce((sum, c) => sum + c.cost_usd, 0), cost_unknown: costs.some(c => c.cost_unknown), uncovered_launches: costs.filter(c => c.kind === 'agent' && c.cost_unknown).length,
      throttled: [...sessions.values()].reduce((sum, e) => sum + (e.throttled ?? 0), 0) }, undefined, iso(at));
  }
  reconcileAcceptances(ctx, { at, acceptanceReadings });
}

/** A unit the run dropped at refresh (every task closed, BLOCKED, operator-owned or not ready) is skipped, once: there
 * is nothing to accept, so no session reviews it. Its tasks stay the plan's (`tasks: []`) for the tasks-left re-plan. */
function skipDropped(ctx, r, at) {
  for (const d of r.entries.filter(e => e.event === 'unit-dropped')) {
    if (ctx.entries.some(e => e.event === 'unit-skipped' && e.run_id === r.run_id && e.unit === d.unit)) continue;
    appendProgramEvent(ctx, 'unit-skipped', { stage: r.stage, lane: r.lane, run_id: r.run_id, unit: d.unit, tasks: [], reason: `dropped: ${d.reason}` }, undefined, iso(at));
  }
}

/** A blocks claim this unit's mint landed (as the backlog stands on the base) freezes each sibling lane of the stage that owns its target. */
function claimFreezes(ctx, r, unit) {
  const ended = r.entries.findLast(e => e.event === 'unit-end' && e.unit === unit), minted = new Set(ended?.minted ?? []);
  const stage = ctx.state.snapshot.stages.find(s => s.id === r.stage);
  if (!minted.size || !stage) return [];
  const frozen = new Set(activeHolds(ctx.entries).filter(h => h.reason === 'claim').map(h => `${h.stage}:${h.lane}:${h.task}`));
  return ctx.records.filter(row => minted.has(row.id) && isFoundTask(ctx, row)).flatMap(row => remainingClaimTargets(ctx, row).flatMap(({ target, ac }) => {
    const lane = stage.lanes.findIndex((l, i) => i !== r.lane && l.plan_snapshot.units.some(u => u.scope.tasks?.includes(target.id)));
    if (lane < 0 || frozen.has(`${stage.id}:${lane}:${row.id}`)) return [];
    frozen.add(`${stage.id}:${lane}:${row.id}`);
    return [{ id: randomUUID(), scope: 'lane', stage: stage.id, lane, reason: 'claim', effective: 'now', task: row.id,
      detail: `blocks claim by ${row.id} on ${target.id}/${ac.id}, from ${r.run_id} unit ${unit}; its intake-decision releases the lane` }];
  }));
}

/** A found-only unit-end waits for the stage-end session: the line is what the gate and needsSession read, so an older log decides as before. */
function deferDiscoveries(ctx, at) {
  for (const r of ctx.runs) {
    const ends = new Map(r.entries.filter(e => e.event === 'unit-end').map(e => [e.unit, e]));
    for (const [unit, end] of ends) {
      if (foundOnly(end) && !discoveryDeferred(ctx.entries, r.run_id, unit) && !ctx.entries.some(c => c.event === 'boundary-considered' && c.run_id === r.run_id && c.unit === unit)) {
        appendProgramEvent(ctx, 'discovery-deferred', { run_id: r.run_id, unit, review: 'stage-end' }, undefined, iso(at));
      }
    }
  }
}

const surfaceChecked = (ctx, run, pr) => ctx.entries.some(e => e.event === 'surface-check' && e.run_id === run
  && (!e.prs || e.prs.includes(pr)));
const CHECK_CONCLUSIONS = ['ACTION_REQUIRED', 'CANCELLED', 'FAILURE', 'NEUTRAL', 'SKIPPED', 'STALE', 'STARTUP_FAILURE', 'SUCCESS', 'TIMED_OUT'];
function completeCheck(c) {
  if (!c || typeof c !== 'object') return false;
  if ('status' in c) return ['QUEUED', 'IN_PROGRESS', 'COMPLETED', 'WAITING', 'PENDING', 'REQUESTED'].includes(c.status)
    && (c.status === 'COMPLETED' ? CHECK_CONCLUSIONS.includes(c.conclusion) : c.conclusion === null || c.conclusion === '');
  return ['SUCCESS', 'FAILURE', 'ERROR', 'PENDING', 'EXPECTED'].includes(c.state);
}

// A failed or incomplete probe carries no evidence. Publish only after the PR, diff and CI reads succeed.
function readAcceptance(r, end, lane, shared, { root, env, sh }) {
  try {
    const read = args => {
      const result = sh('gh', args, { cwd: root, env });
      if (result.code !== 0 || typeof result.stdout !== 'string' || /rate.limit/i.test(result.stderr ?? '')) throw new Error('unreadable GitHub result');
      return result.stdout;
    };
    const pr = JSON.parse(read(['pr', 'view', String(end.pr), '--json', 'state,mergeCommit,statusCheckRollup']));
    if (!['MERGED', 'OPEN', 'CLOSED'].includes(pr?.state) || !Array.isArray(pr.statusCheckRollup)
      || !pr.statusCheckRollup.every(completeCheck)
      || (pr.state === 'MERGED' ? typeof pr.mergeCommit?.oid !== 'string' || !pr.mergeCommit.oid.trim() : pr.mergeCommit !== null)) return { reading: 'unknown' };
    if (pr.state !== 'MERGED') return { reading: pr.state === 'OPEN' ? 'open' : 'closed-unmerged' };
    const files = read(['pr', 'diff', String(end.pr), '--name-only']).replace(/\n$/, '').split('\n');
    if (!files.length || files.some(f => !f || surface(f, root).module)) return { reading: 'unknown' };
    const predicted = [...lane.surfaces, ...shared].map(s => surface(s, root));
    const outside = files.filter(f => !predicted.some(s => containsSurface(s, surface(f, root))));
    if (outside.length) return { reading: 'outside', outside };
    // ci_attempts by the ledger's one definition (ciRounds). Unavailable GitHub retries later; a history that cannot
    // be measured omits the count rather than block acceptance.
    let ci_attempts = null;
    try { ({ ci_attempts } = prCiRounds(end.pr, githubApi({ cwd: root, env, sh }))); }
    catch (error) { if (!(error instanceof CiIncomplete)) throw error; }
    const ci = pr.statusCheckRollup.length && pr.statusCheckRollup.every(c => c.state === 'SUCCESS'
      || c.status === 'COMPLETED' && ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(c.conclusion)) ? 'success' : 'unknown';
    return { reading: 'merged', merge_sha: pr.mergeCommit.oid, ci, ...(ci_attempts ? { ci_attempts } : {}), files };
  } catch { return { reading: 'unknown' }; }
}

function acceptanceCandidates(ctx) {
  const candidates = [];
  for (const r of ctx.runs) {
    const lane = ctx.state.snapshot.stages.find(s => s.id === r.stage)?.lanes[r.lane];
    if (!lane) continue;
    // Only the latest execution of a unit is eligible; an earlier rejected attempt cannot accept its repair.
    const ends = new Map(r.entries.filter(e => e.event === 'unit-end').map(e => [e.unit, e]));
    for (const end of ends.values()) {
      const accepted = ctx.entries.some(e => e.event === 'unit-accepted' && e.run_id === r.run_id && e.unit === end.unit);
      if (accepted && surfaceChecked(ctx, r.run_id, end.pr)) continue;
      candidates.push({ r, lane, end, accepted });
    }
  }
  return candidates;
}

/** Network observations never hold the program lock. Reconciliation rechecks their source snapshot. */
export function acceptanceObservations(ctx, { root = repoRoot(), env = process.env, sh = spawnRunner } = {}) {
  const readings = new Map();
  if (ctx.state.terminal || ctx.state.stopping || ctx.stopFile) return readings;
  for (const { r, lane, end } of acceptanceCandidates(ctx)) {
    const reading = Number.isInteger(end.pr) && end.pr > 0 ? readAcceptance(r, end, lane, ctx.state.snapshot.shared ?? [], { root, env, sh }) : { reading: 'unknown' };
    readings.set(`${r.run_id}:${end.unit}`, { end, surfaces: lane.surfaces, shared: ctx.state.snapshot.shared ?? [], branch: r.plan.workspace?.branch, reading });
  }
  return readings;
}

function reconcileAcceptances(ctx, { at, acceptanceReadings }) {
  ctx.unitReadings = new Map();
  for (const { r, lane, end, accepted } of acceptanceCandidates(ctx)) {
    const sample = acceptanceReadings?.get(`${r.run_id}:${end.unit}`);
    const reading = sample && isDeepStrictEqual(sample.end, end) && isDeepStrictEqual(sample.surfaces, lane.surfaces)
      && isDeepStrictEqual(sample.shared, ctx.state.snapshot.shared ?? [])
      && sample.branch === r.plan.workspace?.branch ? sample.reading : { reading: 'unknown' };
    const { reading: _, files, ...fields } = reading;
    ctx.unitReadings.set(`${r.run_id}:${end.unit}`, { reading: reading.reading, ...fields });
    if (reading.reading !== 'merged' || ctx.state.stopping || ctx.stopFile) continue;
    if (!accepted) appendProgramEvent(ctx, 'unit-accepted', { run_id: r.run_id, unit: end.unit, pr: end.pr, ...fields }, undefined, iso(at));
    // The merged files are recorded once: the queue's recommendation reads them offline when a STOP suspends it.
    if (!surfaceChecked(ctx, r.run_id, end.pr)) appendProgramEvent(ctx, 'surface-check', { run_id: r.run_id, stage: r.stage, lane: r.lane, prs: [end.pr], outside: [], ...(Array.isArray(files) ? { files } : {}) }, undefined, iso(at));
  }
}

// Only the blocking resources define a hold: timestamps and unrelated sensor noise do not.
function admissionIdentity(a) {
  const r = a.readings;
  const readings = { 'headroom-memory': r.memory?.level, 'headroom-cpu': r.cpu_idle_pct,
    'headroom-processes': r.processes, 'headroom-sessions': r.sessions, 'headroom-github': r.github, 'headroom-actions-budget': r.actions?.blocked,
    'headroom-quota': [r.claude?.windows, r.codex?.windows], 'headroom-ci': r.ci };
  return { decision: a.decision, codes: [...a.codes].sort(), occupied: a.occupied, limit: a.limit,
    readings: Object.fromEntries([...a.codes].sort().map(code => [code, readings[code]])) };
}

export function computeNext(ctx, options) {
  let result = evaluateProgram(ctx, options);
  if (ctx.state.terminal) return result;
  for (const { event, ...fields } of result.admissions) {
    const reset = ctx.entries.findLastIndex(e => e.event === 'released' && ctx.entries.some(h => h.event === 'held' && h.id === e.held_id && h.reason === 'headroom'));
    const index = ctx.entries.findLastIndex(e => e.event === 'admission' && e.stage === fields.stage && e.lane === fields.lane);
    const previous = index > reset ? admissionObservations(ctx).findLast(e => e.stage === fields.stage && e.lane === fields.lane) : null;
    const resets = [...['claude', 'codex'].flatMap(p => fields.codes.includes('headroom-quota') ? (fields.readings[p]?.windows ?? []).map(w => w.resets_at) : []),
      ...(fields.codes.includes('headroom-github') ? [fields.readings.github?.reset] : [])];
    const untimed = fields.codes.some(c => c.startsWith('headroom-') && c !== 'headroom-unknown') && !resets.some(t => Date.parse(t) > options.at);
    const recheck = fields.decision === 'admit' || !untimed ? 0 : (previous?.recheck ?? 0) + (options.recheck ? 1 : 0);
    const identical = previous?.decision === 'hold' && isDeepStrictEqual(admissionIdentity(previous), admissionIdentity(fields));
    if (!identical) appendProgramEvent(ctx, event, { ...fields, recheck }, undefined, iso(options.at));
    ctx.state.admission_checks ??= {};
    const observed_at = identical && !options.recheck && previous.observed_at + 900_000 > options.at ? previous.observed_at : fields.observed_at;
    ctx.state.admission_checks[`${fields.stage}:${fields.lane}`] = { ...fields, observed_at, recheck, log_index: identical ? index : ctx.entries.length - 1 };
    if (recheck >= 8 && fields.codes.some(c => c.startsWith('headroom-')) && !ctx.entries.some(e => e.event === 'held' && e.reason === 'headroom' && !ctx.entries.some(r => r.event === 'released' && r.held_id === e.id))) {
      appendProgramEvent(ctx, 'held', { id: randomUUID(), scope: 'program', reason: 'headroom', effective: 'now', detail: 'eight untimed admission rechecks; use program wake --release after resolving headroom' }, undefined, iso(options.at));
    }
  }
  // Include the updated recheck count in next_wake, without recording another observation.
  if (result.admissions.length) { saveState(ctx); result = evaluateProgram(ctx, options); }
  if (result.decision.pending) result.decision.pending = result.decision.pending.map(u => {
    const reading = ctx.unitReadings?.get(`${u.run_id}:${u.unit}`);
    return reading ? { ...u, ...reading } : u;
  });
  return result;
}

export function needsSession(ctx, decision) {
  if (ctx.state.terminal || decision.stopping || decision.action === 'end' || 'hold_until' in decision || decision.reason === 'authorisation-missing') return false;
  const considered = (run_id, unit) => ctx.entries.some(c => c.event === 'boundary-considered' && c.run_id === run_id && c.unit === unit);
  // A deferred found-only review is the stage-end session's; every other pending review launches one now.
  const reviews = !!decision.pending?.length || ctx.entries.some(e => e.event === 'boundary-pending' && !considered(e.run_id, e.unit) && !discoveryDeferred(ctx.entries, e.run_id, e.unit))
    || ctx.runs.some(r => r.entries.some(e => e.event === 'unit-end' && ['found', 'routed', 'minted'].some(k => e[k]?.length)
      && !considered(r.run_id, e.unit) && !(foundOnly(e) && discoveryDeferred(ctx.entries, r.run_id, e.unit))))
    || ctx.entries.some(e => e.event === 'run-ended' && (!ctx.entries.some(c => c.event === 'surface-check' && c.run_id === e.run_id)
      || ctx.runs.find(r => r.run_id === e.run_id)?.entries.some(u => u.event === 'unit-end' && u.pr && !surfaceChecked(ctx, e.run_id, u.pr))));
  if (reviews) return true;
  return decision.action !== 'wait' && (decision.action !== 'start' || !!decision.forecast_breach);
}

/** The drain's end, under the lock. Returns true when this call set `terminal`: the caller then runs the queue's
 * step outside the lock (chain/program-chain.mjs). A STOP ending (`operator`, or `stop-file` without the word
 * `program` in STOP) suspends the queue here, in the same locked section, with its recommendation. */
function stopIfDrained(ctx, decision, at, options = {}) {
  if (ctx.state.terminal) return false;
  if (decision.stopping) ctx.state.stopping ??= { reason: decision.stopping, since: iso(at) };
  if (decision.action !== 'end') return false;
  const scope = STOP_REASONS.includes(decision.reason) ? stopScope(ctx.dir, decision.reason) : undefined;
  appendProgramEvent(ctx, 'program-stop', { reason: decision.reason, ...(scope ? { scope } : {}) }, undefined, iso(at));
  ctx.state.terminal = { reason: decision.reason, at: iso(at) };
  freezeProgramIntake(ctx);
  programEnded(ctx);
  if (scope === 'total') suspendQueue(path.dirname(ctx.dir), ctx, { reason: decision.reason, at, isAlive: options.isAlive, root: options.root ?? repoRoot() });
  return true;
}
/** After a terminal transition, outside the lock: the queue's idempotent step (a suspended queue starts nothing). */
async function chainAfterEnd(options) {
  const { chainTick } = await import('./program-chain.mjs');
  try { return await chainTick(options); }
  catch (error) { console.error(`program chain: ${error?.message ?? String(error)}`); return { action: 'error', error: error?.message ?? String(error) }; }
}
/** The project map's scheduled refresh starts when a program ends (docs/DESIGN-MAP.md); it never holds the end up.
 * The refresh module loads here, not at import, so the chain runtime's own module graph stays as it was. */
export function programEnded(ctx, { root = repoRoot(), env = process.env, spawn: start } = {}) {
  const { program } = ctx.state, reason = ctx.state.terminal?.reason;
  return import('../ops/design_map_refresh.mjs').then(m => m.refreshAfterProgram(mainCheckout(root), { program, reason, env }, { spawn: start }))
    .catch(error => console.error(`program end: project-map refresh not started: ${error.message}`));
}

export function spawnWaiter({ id, generation, env }) {
  const child = spawn(process.execPath, [path.join(HERE, 'program.mjs'), 'wake', id, '--fire', String(generation)], { env: { ...process.env, ...env }, detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  if (!child.pid) throw new Error('waiter failed to spawn');
  child.unref();
  return child.pid;
}

export function installWaiter(ctx, at, options) {
  const old = ctx.state.waiter;
  if (old && old.at === at && options.isAlive(old.pid)) return old;
  ctx.state.waiter = null;
  ctx.state.waiter_generation = (ctx.state.waiter_generation ?? 0) + 1;
  if (at && !ctx.state.terminal) {
    const generation = ctx.state.waiter_generation;
    // The child takes this same state lock before reading its registration.
    const pid = (options.spawnWaiter ?? spawnWaiter)({ id: ctx.state.program, generation, at,
      env: { CHAIN_REPO_ROOT: options.root ?? repoRoot(), CHAIN_PROGRAMS_DIR: path.dirname(ctx.dir), CHAIN_RUNS_DIR: options.runRoot ?? runsDir() } });
    ctx.state.waiter = { pid, at, generation };
  }
  return ctx.state.waiter;
}

export function sessionObservation(session, { cwd, main } = {}) {
  if (!session) return { pct: null, cost_usd: null };
  const file = transcriptCandidates(session, { cwd, main }).find(existsSync);
  if (!file) return { pct: null, cost_usd: null };
  const text = readFileSync(file, 'utf8');
  return { pct: measure(text)?.pct ?? null, cost_usd: readUsage(text)?.cost_usd ?? null };
}

// A workspace refusal only the operator can clear: boundaryProgram logs it as a program hold.
const refusal = message => Object.assign(new Error(message), { hold: true });

function inspectWorkspace(p, name) {
  const worktree = path.join(p.worktrees, name), branch = `chore/${name}`;
  if (!existsSync(worktree)) return null;
  const tree = treeAt(listTrees(p.main), worktree), heldBy = owner(tree);
  if (tree?.path !== real(worktree) || tree.branch !== branch) throw refusal(`program worktree is not on its recorded branch: ${worktree} is on ${tree?.path !== real(worktree) ? 'no worktree of its own' : tree.branch ?? 'a detached HEAD'}, not ${branch}`);
  if (heldBy.kind === 'foreign') throw refusal(`${worktree} is locked (${heldBy.reason}): not Orbit's to hand out`);
  if (heldBy.kind === 'session' && !heldBy.pid) throw refusal('program worktree is held by an unidentifiable session');
  let holder = null;
  if (heldBy.kind === 'session') {
    const r = spawnSync('git', ['-C', worktree, 'rev-parse', '--git-path', 'locked'], { encoding: 'utf8' });
    if (r.status !== 0) throw refusal(`program worktree lock: ${r.stderr.trim()}`);
    const stat = statSync(path.resolve(worktree, r.stdout.trim()), { bigint: true });
    holder = { worktree, session_id: heldBy.id, pid: heldBy.pid, held_since: iso(Number(stat.mtimeMs)), lock_token: `${stat.ino}:${stat.mtimeNs}` };
  }
  return { worktree, branch, main: p.main, heldBy, holder };
}

// A boundary session can land its records from a branch of its own and end there (BF-MVGDUK46QF5L). Put a clean
// worktree whose holder has ended back on its recorded branch; the branch it left keeps its commits. A detached
// HEAD, uncommitted changes or a live holder stay for inspectWorkspace and the operator.
function restoreBranch(p, name, isAlive) {
  const worktree = path.join(p.worktrees, name), branch = `chore/${name}`;
  const tree = treeAt(listTrees(p.main), worktree);
  if (tree?.path !== real(worktree) || tree.branch === branch || !tree.branch) return;
  const heldBy = owner(tree), off = `program worktree is not on its recorded branch: ${worktree} is on ${tree.branch}, not ${branch}`;
  if (heldBy.kind !== 'unlocked' && !(heldBy.kind === 'session' && heldBy.pid && !isAlive(heldBy.pid))) throw refusal(`${off}, and it is held`);
  const status = spawnSync('git', ['-C', worktree, 'status', '--porcelain'], { encoding: 'utf8' });
  if (status.status !== 0) throw refusal(`${off}: ${status.stderr.trim()}`);
  if (status.stdout.trim()) throw refusal(`${off}, and it has uncommitted changes`);
  const exists = spawnSync('git', ['-C', worktree, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).status === 0;
  const r = spawnSync('git', ['-C', worktree, 'switch', '-q', ...(exists ? [branch] : ['--no-track', '-c', branch, `origin/${p.base}`])], { encoding: 'utf8' });
  if (r.status !== 0) throw refusal(`${off}: ${r.stderr.trim()}`);
}

const sameHolder = (a, b) => !!a && !!b && ['worktree', 'session_id', 'pid', 'lock_token'].every(k => a[k] === b[k]);

function settlingPlanner(ctx, options) {
  const p = loadProject(options.root ?? repoRoot()), name = `program-${ctx.state.program}`;
  // Only settlement from the planning worktree can release its exact holder. Running settle elsewhere
  // (or for a boundary lease) cannot attest that the interactive planner has finished.
  const cwd = real(options.worktree ?? process.cwd()), planning = real(path.join(p.worktrees, name));
  if (cwd !== planning && !cwd.startsWith(planning + path.sep)) return null;
  return inspectWorkspace(p, name)?.holder ?? null;
}

function planningWorkspace(ctx, options) {
  const p = loadProject(options.root ?? repoRoot());
  const planning = inspectWorkspace(p, `program-${ctx.state.program}`);
  if (planning?.heldBy.kind === 'launch') throw new Error('program worktree is reserved by another launch');
  return planning?.holder && options.isAlive(planning.holder.pid) && !sameHolder(planning.holder, ctx.state.planning_settled)
    ? { ...planning, busy: true } : { busy: false };
}

export function programWorkspace(ctx, options) {
  const p = loadProject(options.root ?? repoRoot()), name = `program-${ctx.state.program}`;
  const planning = inspectWorkspace(p, name);
  const isAlive = options.isAlive ?? pidAlive;
  if (planning?.heldBy.kind === 'launch') throw new Error('program worktree is reserved by another launch');
  if (planning?.holder && isAlive(planning.holder.pid) && !sameHolder(planning.holder, ctx.state.planning_settled)) return { ...planning, busy: true };

  // Never hand the planner's files or lock to a boundary, even after settlement. The tab can stay open.
  const worktree = path.join(p.worktrees, `${name}-boundary`), branch = `chore/${name}-boundary`;
  if (!existsSync(worktree)) {
    const r = spawnSync('git', ['-C', p.main, 'worktree', 'add', '--no-track', '-b', branch, worktree, `origin/${p.base}`], { encoding: 'utf8' });
    if (r.status !== 0) throw refusal(`program worktree: ${r.stderr.trim()}`);
  }
  restoreBranch(p, `${name}-boundary`, isAlive);
  const workspace = inspectWorkspace(p, `${name}-boundary`), { heldBy } = workspace;
  const previous = last(ctx.entries, 'boundary-launched');
  if (heldBy.kind === 'session' && isAlive(heldBy.pid)) return { ...workspace, busy: true };
  if (heldBy.kind === 'launch' && (!previous || boundaryAlive(isAlive, previous.pid, previous.ts))) throw new Error('program worktree is reserved by another launch');
  const reserved = reserve(worktree, { takeover: true });
  if (!reserved.ok) throw refusal(reserved.message);
  return { worktree, branch, main: p.main };
}

// A refused workspace waits on the operator. Log it as a program hold, which status shows with its release command,
// rather than leave a next action and a waiter that cannot succeed (BF-MVGDUK46QF5L).
function holdRefusal(ctx, detail, opts) {
  ctx.state.worktree_wait = null;
  if (!activeHolds(ctx.entries).some(h => h.reason === 'workspace')) {
    appendProgramEvent(ctx, 'held', { id: randomUUID(), scope: 'program', reason: 'workspace', effective: 'now', detail: `boundary launch refused: ${detail}` }, undefined, iso(opts.at));
  }
  const d = computeNext(ctx, opts).decision;
  installWaiter(ctx, ctx.state.terminal ? null : d.next_wake, opts); saveState(ctx);
  return { ...d, reason: 'workspace-refused', detail };
}

export async function boundaryProgram(id, options = {}) {
  const opts = await optionsFor(options);
  opts.acceptanceReadings = acceptanceObservations(loadProgram(id, opts), opts);
  let ended = false;
  const decision = locked(id, opts, ctx => {
    if (ctx.state.terminal) return { action: 'end', reason: ctx.state.terminal.reason };
    reconcileRuns(ctx, opts, opts);
    let result = computeNext(ctx, opts), d = result.decision;
    ended = stopIfDrained(ctx, d, opts.at, opts);
    const previous = ctx.state.boundary;
    if (previous && !ctx.entries.some(e => e.event === 'boundary-ended' && e.lease === previous.lease) && boundaryAlive(opts.isAlive, previous.pid, previous.since)) {
      ctx.state.worktree_wait = null;
      // A firing waiter has consumed its registration; keep the drain armed even while leased.
      if (d.stopping || ctx.state.terminal) installWaiter(ctx, ctx.state.terminal ? null : d.next_wake, opts);
      saveState(ctx); return { action: 'leased', lease: previous.lease };
    }
    const mechanical = d.action === 'start' && !needsSession(ctx, d) && !opts.dryRun;
    if (!needsSession(ctx, d) && !mechanical && !(opts.dryRun && d.action === 'start')) {
      ctx.state.worktree_wait = null;
      installWaiter(ctx, ctx.state.terminal ? null : d.next_wake, opts); saveState(ctx); return d;
    }
    const allowance = Math.min(ctx.state.snapshot.limits.boundary_usd, result.budget.remaining);
    if (!mechanical && allowance <= 0) { installWaiter(ctx, d.next_wake, opts); saveState(ctx); return { action: 'wait', codes: ['budget'], next_wake: d.next_wake }; }
    if (ctx.state.worktree_wait?.parked) {
      installWaiter(ctx, null, opts); saveState(ctx);
      return { action: 'wait', reason: 'program-worktree-held', next_wake: null };
    }
    let workspace;
    try { workspace = (opts.workspace ?? (mechanical ? planningWorkspace : programWorkspace))(ctx, opts); }
    catch (e) { if (!e.hold) throw e; return holdRefusal(ctx, e.message, opts); }
    if (workspace.busy) {
      const old = ctx.state.worktree_wait;
      const same = sameHolder(old, workspace.holder);
      const due = same && (opts.recheck || Date.parse(old.next_wake) <= opts.at);
      const rechecks = same ? old.rechecks + (due ? 1 : 0) : 0;
      const parked = rechecks >= 8;
      // Repeated member notifications cannot postpone the deadline or evade the retry cap.
      const next_wake = parked ? null : same && !due ? old.next_wake : iso(opts.at + 15000);
      ctx.state.worktree_wait = { ...workspace.holder, rechecks, parked, next_wake };
      if (!same || old.parked !== parked) {
        const { session_id: holder_session_id, ...holder } = workspace.holder;
        appendProgramEvent(ctx, 'boundary-deferred', { ...holder, holder_session_id, rechecks, parked, next_wake }, undefined, iso(opts.at));
      }
      installWaiter(ctx, next_wake, opts); saveState(ctx);
      return { action: 'wait', reason: 'program-worktree-held', next_wake };
    }
    ctx.state.worktree_wait = null;
    if (mechanical) { installWaiter(ctx, iso(opts.at + 15 * 60_000), opts); saveState(ctx); return d; }
    const config = chainConfig(opts.root ?? repoRoot());
    const oldLaunch = last(ctx.entries, 'boundary-launched');
    const observation = (opts.sessionObservation ?? sessionObservation)(ctx.state.session_id, { cwd: workspace.worktree, main: workspace.main });
    const resumed = !!ctx.state.session_id && !!oldLaunch && !boundaryAlive(opts.isAlive, oldLaunch.pid, oldLaunch.ts) && observation.pct !== null && observation.pct < 60 && observation.cost_usd !== null;
    const session = resumed ? ctx.state.session_id : randomUUID();
    const lease = Math.max(0, ...ctx.entries.filter(e => e.event === 'boundary-launched').map(e => e.lease)) + 1;
    const baseline = resumed ? observation.cost_usd : 0;
    const project = loadProject(opts.root ?? repoRoot());
    const templates = builtinBacklog(project.main, project.backlog) ? `\n${TEMPLATE_POINTER}` : '';
    const brief = config.briefs.program ?? path.join(HERE, 'briefs', 'PROGRAM.md');
    const args = ['-p', ...(resumed ? ['--resume', session] : ['--session-id', session]), '--model', config.programModel,
      '--dangerously-skip-permissions', '--max-budget-usd', String(baseline + allowance), `Read ${brief} and follow it. Orbit's reference specification is ${path.join(HERE, '..', 'docs', 'PROGRAM.md')}. You are at a boundary of program ${id}; run orbit chain program status ${id} --json for current facts. Work only in ${workspace.worktree}.${templates}`];
    let held;
    try {
      // The boundary seat is Claude-only: another harness's model is refused before launch, never passed to claude.
      const seat = claudeOnlySeatProblem(config.programModel);
      if (seat) throw new Error(`chain.programModel ${seat}`);
      held = (opts.launch ?? heldProcess)({ command: opts.dryRun ? process.execPath : 'claude', args: opts.dryRun ? [path.join(HERE, 'dry-program.mjs'), id] : args,
        cwd: workspace.worktree, dir: ctx.dir, log: path.join(ctx.dir, `boundary-${lease}.log`),
        env: { CI: 'true', ORBIT_HEADLESS: '1', CHAIN_PROVIDER: 'claude', CHAIN_SESSION_FILE: '', CHAIN_PROGRAM_SESSION_ID: session, CHAIN_SESSION_ID: session,
          CHAIN_PROGRAM_LEASE: String(lease), CHAIN_REPO_ROOT: opts.root ?? repoRoot(), CHAIN_RUNS_DIR: opts.runRoot ?? runsDir(),
          CHAIN_PROGRAMS_DIR: path.dirname(ctx.dir), ORBIT_HOME: path.dirname(HERE), PATH: `${path.join(HERE, '..', 'bin')}${path.delimiter}${process.env.PATH}` } });
      ctx.state.session_id = session;
      ctx.state.boundary = { lease, session_id: session, pid: held.pid, since: iso(opts.at), cost_before: baseline, worktree: workspace.worktree };
      appendProgramEvent(ctx, 'boundary-launched', { lease, run_id: opts.runId ?? null, boundary_session_id: session, pid: held.pid, budget_usd: allowance, resumed }, session, iso(opts.at));
      installWaiter(ctx, d.next_wake, opts);
      saveState(ctx);
      held.release();
      return { action: 'boundary-launched', lease, session_id: session, pid: held.pid, resumed };
    } catch (e) { held?.cancel(); throw e; }
  });
  if (ended) decision.chain = await chainAfterEnd(opts);
  if (decision.action !== 'start') return decision;
  // start owns the launch lock and reserves the lane under the program lock. Do not nest those locks.
  const releaseActivation = acquireActivation();
  let launched;
  try {
  const { startRun } = await import('./start.mjs');
  launched = await (opts.start ?? startRun)({ program: id, planPath: decision.plan, runId: decision.run_id,
    firstUnit: decision.first_unit, yesDrops: true, main: mainCheckout(opts.root ?? repoRoot()), runs: opts.runRoot ?? runsDir(),
    out: process.stderr, member: { dir: opts.dir ?? programDir(id), isAlive: opts.isAlive } });
  } finally { releaseActivation(); }
  const after = await optionsFor(options);
  const settled = locked(id, after, ctx => {
    const d = computeNext(ctx, after).decision;
    ended = stopIfDrained(ctx, d, after.at, after);
    // A further start is staggered. A refusal needing judgment gets its ordinary boundary on the next wake.
    const wake = d.action === 'start' || needsSession(ctx, d)
      ? iso(Math.min(after.at + 5000, d.next_wake ? Date.parse(d.next_wake) : Infinity)) : d.next_wake;
    installWaiter(ctx, ctx.state.terminal ? null : wake, after); saveState(ctx);
    return { ...decision, action: launched.fired ? 'run-started' : 'start-refused', ...launched, next_wake: wake };
  });
  if (ended) settled.chain = await chainAfterEnd(after);
  return settled;
}

export async function settleProgram(id, options = {}) {
  const opts = await optionsFor(options);
  opts.acceptanceReadings = acceptanceObservations(loadProgram(id, opts), opts);
  let ended = false;
  const settled = locked(id, opts, ctx => {
    if (ctx.state.terminal) return { exit: 0, action: 'end', reason: ctx.state.terminal.reason };
    const lease = ctx.state.boundary;
    const planner = settlingPlanner(ctx, opts);
    const session = opts.session ?? process.env.CHAIN_PROGRAM_SESSION_ID ?? planner?.session_id;
    if (planner && session !== planner.session_id) throw new Error('settlement is not from the planning worktree holder');
    if (session && lease && session !== lease.session_id) throw new Error('settlement is not from the leased session');
    const leaseId = opts.lease ?? process.env.CHAIN_PROGRAM_LEASE;
    if (leaseId && lease && Number(leaseId) !== lease.lease) throw new Error('stale boundary lease');
    reconcileRuns(ctx, opts);
    const result = computeNext(ctx, opts), d = result.decision;
    if (d.action === 'start' || needsSession(ctx, d)) return { exit: 3, ...d };
    if (planner) {
      ctx.state.planning_settled = { ...planner, settled_at: iso(opts.at) };
      if (sameHolder(ctx.state.worktree_wait, planner)) ctx.state.worktree_wait = null;
    }
    if (lease && !ctx.entries.some(e => e.event === 'boundary-ended' && e.lease === lease.lease)) {
      const observed = (opts.sessionObservation ?? sessionObservation)(lease.session_id, { cwd: opts.worktree ?? process.cwd(), main: opts.root ?? repoRoot() });
      const cost = observed.cost_usd === null ? null : Math.max(0, observed.cost_usd - (lease.cost_before ?? 0));
      appendProgramEvent(ctx, 'boundary-ended', { lease: lease.lease, cost_usd: cost, last_action: d.action, next_wake: d.next_wake }, undefined, iso(opts.at));
    }
    ended = stopIfDrained(ctx, d, opts.at, opts);
    ctx.state.boundary = null;
    installWaiter(ctx, ctx.state.terminal ? null : d.next_wake, opts);
    saveState(ctx);
    return { exit: 0, ...d };
  });
  if (ended) settled.chain = await chainAfterEnd(opts);
  return settled;
}

export async function wakeProgram(id, { release = null, fire = null, ...options } = {}) {
  // A waiter sleeps without observations or model calls. Re-read under the lock at its deadline.
  if (fire !== null) {
    const state = locked(id, options, ctx => ctx.state);
    if (state.terminal || state.waiter?.generation !== fire) return { action: 'stale' };
    const ms = Date.parse(state.waiter.at) - (options.at ?? Date.now());
    if (ms > 0) await (options.sleep ?? sleep)(ms);
  }
  let failed = null;
  const go = locked(id, options, ctx => {
    if (ctx.state.terminal || (fire !== null && ctx.state.waiter?.generation !== fire)) return false;
    if (release) {
      if (!ctx.entries.some(e => e.event === 'held' && e.id === release)) throw new Error('unknown held id');
      if (!ctx.entries.some(e => e.event === 'released' && e.held_id === release)) appendProgramEvent(ctx, 'released', { held_id: release, detail: 'operator wake --release' });
    }
    if (fire === null) ctx.state.worktree_wait = null; // Operator wake resets the bounded worktree wait.
    // The failed-wake backoff is carried only from one fired wake to the next: success or an operator wake resets it.
    if (fire !== null) failed = ctx.state.wake_failures ?? null;
    delete ctx.state.wake_failures;
    ctx.state.waiter = null; ctx.state.waiter_generation = (ctx.state.waiter_generation ?? 0) + 1;
    saveState(ctx); return true;
  });
  if (!go) return { action: 'stale' };
  try { return await boundaryProgram(id, { ...options, recheck: fire !== null }); }
  catch (error) {
    if (fire === null) throw error;
    const at = options.at ?? Date.now(), message = error?.message ?? String(error);
    locked(id, options, ctx => {
      // A failure that repeats is not transient: back off, then hold for the operator rather than retry for good.
      const count = (failed?.count ?? 0) + 1, capped = count >= WAKE_ATTEMPTS;
      const hold = capped && !ctx.state.terminal && !activeHolds(ctx.entries).some(h => h.id === failed?.held_id);
      // Preserve a replacement, but an advanced generation alone does not mean a waiter was installed.
      const rearm = !ctx.state.terminal && !ctx.state.waiter && !capped;
      const until = capped ? null : ctx.state.waiter?.at ?? (rearm ? iso(at + Math.min(WAKE_RETRY_MS * 2 ** (count - 1), WAKE_RETRY_MAX_MS)) : null);
      const stage = last(ctx.entries, 'stage-start')?.stage ?? ctx.state.snapshot.stages[0].id;
      appendProgramEvent(ctx, 'health', { code: 'waiter-wake-failed', response: hold ? 'route' : until ? 'retry' : 'report',
        count: ctx.entries.filter(e => e.event === 'health' && e.code === 'waiter-wake-failed').length + 1,
        stage, lane: 0, first_unit: null, run_id: null, detail: `fired waiter ${fire}: ${message}`, until }, undefined, iso(at));
      const held_id = hold ? randomUUID() : failed?.held_id ?? null;
      if (hold) appendProgramEvent(ctx, 'held', { id: held_id, scope: 'program', reason: 'route', effective: 'now',
        detail: `fired waiter wake failed ${count} times in a row, retries stopped: ${message}; use program wake --release after fixing it` }, undefined, iso(at));
      ctx.state.wake_failures = { count, held_id };
      if (rearm) {
        try { installWaiter(ctx, until, { isAlive: pidAlive, ...options }); }
        catch (retryError) {
          appendProgramEvent(ctx, 'held', { id: randomUUID(), scope: 'program', reason: 'route', effective: 'now',
            detail: `waiter retry failed: ${retryError?.message ?? String(retryError)}; wake failed: ${error?.message ?? String(error)}` }, undefined, iso(at));
        }
      }
      saveState(ctx);
    });
    throw error;
  }
}

export async function main(argv) {
  const [command, ...args] = argv;
  const flags = {}, positional = [];
  const allowed = { boundary: ['program', 'unit', 'dry-run'], settle: [], wake: ['release', 'fire'], 'mint-slot': ['found', 'run', 'unit'] }[command];
  try {
    for (let i = 0; i < args.length; i++) {
      if (!args[i].startsWith('--')) { positional.push(args[i]); continue; }
      const key = args[i].slice(2);
      if (!allowed.includes(key)) throw new Error(`unknown argument: --${key}`);
      flags[key] = key === 'dry-run' ? true : args[++i];
      if (flags[key] === undefined) throw new Error(`missing --${key} value`);
    }
    let id = positional[0], result;
    if (positional.length > 1) throw new Error('too many arguments');
    if (command === 'boundary') {
      if (!!id === !!flags.program || (flags.unit && !id)) throw new Error('boundary needs <run> [--unit N] or --program <id>');
      const runId = id ?? null;
      if (runId) id = JSON.parse(readFileSync(path.join(runPath(runsDir(), runId), 'run.json'), 'utf8')).program;
      else id = flags.program;
      if (!id) throw new Error('run is not a program member');
      const unit = flags.unit === undefined ? null : Number(flags.unit);
      if (unit !== null && (!Number.isInteger(unit) || unit < 1)) throw new Error('--unit must be positive');
      result = await boundaryProgram(id, { runId, unit, dryRun: flags['dry-run'] });
    } else {
      if (!id) throw new Error('program id required');
      if (command === 'settle') result = await settleProgram(id);
      if (command === 'wake') {
        const fire = flags.fire === undefined ? null : Number(flags.fire);
        if (fire !== null && (!Number.isInteger(fire) || fire < 1)) throw new Error('--fire must be a positive generation');
        result = await wakeProgram(id, { release: flags.release, fire });
      }
      if (command === 'mint-slot') result = mintSlot(id, flags.found, { runId: flags.run, unit: flags.unit === undefined ? null : Number(flags.unit) });
    }
    console.log(JSON.stringify(result)); return result.exit ?? 0;
  } catch (e) { console.error(e.message); return 1; }
}
