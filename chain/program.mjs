#!/usr/bin/env node
// Program state and command boundary; ask delegates its one bounded fork to the transport.
import { releaseStartup } from '../lib/activation-entry.mjs';
import { acquireActivation } from '../lib/update-gate.mjs';
import { existsSync, readFileSync, readdirSync, appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { spawnFrozen as spawn, lifetimeUpdateFreeze, withUpdatePublicationLock } from '../lib/run-update-freeze.mjs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { dryNow } from './dry-clock.mjs';
import { fileURLToPath } from 'node:url';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { containedPath, runPath } from '../plugin/lib/paths.mjs';
import { questionDeadline } from './messages.mjs';
import { resume, readSession, stopForkGuard } from './transports/run-dir.mjs';
import * as paths from './program-paths.mjs';
import { readLog, runsDir, repoRoot, pidAlive, typeOk, loadRun, appendEvent, runProgram } from './run.mjs';
import { readHold, writeHold } from './usage-limit.mjs';
import { readHeadroom, machineReaders } from './headroom.mjs';
import { readConfig } from '../plugin/lib/config.mjs';
import { chainConfig } from './plan-check.mjs';
import { checkProgramFile, landedText, programRecords, programGrantProblems } from './program-check.mjs';
import { validateProgramEvent } from './program-events.mjs';
import { activeHolds, admissionObservations, evaluateProgram, logicalStage, attemptCounts, openQuestions, tasksLeft, unitObservations, stageClean, boundaryAlive } from './program-model.mjs';
import { scopeTasks, verifiedBlockers, remainingClaimTargets } from './program-intake-model.mjs';
import { checkBlockingEvidence } from './program-intake.mjs';
import { reconcileRuns, installWaiter, acceptanceObservations, programEnded } from './program-runtime.mjs';
import { programIntake } from './program-records.mjs';
import { readQueue, suspendQueue } from './program-queue.mjs';
export { verifyProgramIntake } from './program-intake.mjs';
export { evaluateProgram, laneState, laneLimit, programBudget, attemptCounts } from './program-model.mjs';
export { validateProgramEvent, PROGRAM_EVENTS } from './program-events.mjs';

export const sha256 = text => createHash('sha256').update(text).digest('hex');
const now = () => new Date(dryNow()).toISOString();
export const mainCheckout = (root = repoRoot()) => paths.mainCheckout(root);
export const programsDir = (root = repoRoot()) => paths.programsDir(root);
export const programDir = (id, root = programsDir()) => paths.programDir(id, root);
export function loadProgram(id, { dir = programDir(id), runRoot = runsDir(), records = [], at = dryNow(), readOnly = false } = {}) {
  const state = JSON.parse(readFileSync(path.join(dir, 'program.json'), 'utf8'));
  const entries = readLog(dir), ids = new Map();
  for (const e of entries) if (['run-starting', 'run-started', 'run-ended'].includes(e.event)) ids.set(e.run_id, { stage: e.stage, lane: e.lane });
  // Include member runs left between run init and the start transaction's publication.
  if (existsSync(runRoot)) for (const name of readdirSync(runRoot, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const file = path.join(runPath(runRoot, name.name), 'run.json');
    if (!existsSync(file)) continue;
    const run = JSON.parse(readFileSync(file, 'utf8'));
    if (run.program === id && !ids.has(name.name)) {
      const s = state.snapshot.stages.find(s => s.lanes.some(l => l.plan === run.plan));
      if (!s) throw new Error(`member run ${name.name} has no lane in the program snapshot`);
      ids.set(name.name, { stage: s.id, lane: s.lanes.findIndex(l => l.plan === run.plan) });
    }
  }
  const runs = [...ids].map(([run_id, location]) => {
    const runDir = runPath(runRoot, run_id), file = path.join(runDir, 'run.json');
    const run = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    const lane = state.snapshot.stages.find(s => s.id === location.stage)?.lanes[location.lane];
    if (!lane) throw new Error(`run ${run_id} has no snapshot lane`);
    return { run_id, ...location, dir: runDir, run, plan: run.plan_snapshot ?? lane.plan_snapshot, entries: readLog(runDir), stopFile: existsSync(path.join(runDir, 'STOP')) };
  });
  return { dir, state, entries, runs, records, authorised: existsSync(path.join(dir, 'authorisation.md')), stopFile: existsSync(path.join(dir, 'STOP')), hold: readHold(runRoot, at, false, { readOnly }) };
}

/** Caller owns <state dir>/lock. All program log writes, including commands, pass here. */
export function appendProgramEvent(ctx, event, fields = {}, session = ctx.state.session_id, ts = now(), { reportFile, runRoot } = {}) {
  if (ctx.state.session_id && session !== ctx.state.session_id) throw new Error('session is not the registered program session');
  if (reportFile !== undefined) {
    if (event !== 'stage-end') throw new Error('--report-file is only valid for stage-end');
    const report = `report-${fields.stage}.md`;
    if (Object.hasOwn(fields, 'report') && fields.report !== report) throw new Error(`report must be ${report} with --report-file`);
    fields = { ...fields, report };
  }
  const entry = { ...fields, ts, event, session_id: session || null };
  const errors = validateProgramEvent(entry);
  if (errors.length) throw new Error(`${event}: ${errors.join('; ')}`);
  if (entry.stage && !ctx.state.snapshot.stages.some(s => s.id === entry.stage)) throw new Error(`unknown stage ${entry.stage}`);
  if ('lane' in entry && !ctx.state.snapshot.stages.find(s => s.id === entry.stage)?.lanes[entry.lane]) throw new Error('unknown lane');
  // Shared programs derive cleanliness here so older briefs cannot count shared bookkeeping as a mismatch.
  if (event === 'stage-end' && ctx.state.snapshot.shared?.length) entry.clean = stageClean(ctx, entry.stage);
  if (event === 'replan') {
    if (!entry.stages.length || new Set(entry.stages).size !== entry.stages.length) throw new Error('replan needs distinct logical stages');
    if (Object.keys(entry.cycles).some(id => !entry.stages.includes(id))) throw new Error('cycle counts must name only the attempted stages');
    // Observation identities preserve ordering across independent run logs even when timestamps tie.
    entry.units_seen = unitObservations(ctx.runs ?? []).map(e => e.identity);
    const counts = attemptCounts(ctx.state.snapshot, ctx.entries);
    const earlier = ctx.entries.filter(e => e.event === 'replan' && e.attempt === entry.attempt);
    if (entry.outcome === 'attempted') {
      if (earlier.length) throw new Error('replan attempt already recorded');
      for (const id of entry.stages) {
        if (!ctx.state.snapshot.stages.some(s => s.id === id) || logicalStage(ctx.state.snapshot, id) !== id) throw new Error('replan stages must name logical stage ids');
        if ((counts[id] ?? 0) >= ctx.state.snapshot.limits.replan_cycles_per_stage) throw new Error(`${id}: cycles-exhausted`);
        if (entry.cycles[id] !== (counts[id] ?? 0) + 1) throw new Error(`${id}: incorrect cycle count`);
      }
    } else {
      if (!earlier.some(e => e.outcome === 'attempted')) throw new Error('replan outcome needs a recorded attempt');
      for (const id of entry.stages) if (entry.cycles[id] !== counts[id]) throw new Error(`${id}: incorrect cycle count`);
    }
  }
  if (event === 'run-ended' && ctx.entries.some(e => e.event === event && e.run_id === entry.run_id)) return ctx.entries.find(e => e.event === event && e.run_id === entry.run_id);
  if (event === 'health' && entry.ending_id) {
    const taken = ctx.entries.find(e => e.event === 'health' && e.ending_id === entry.ending_id
      && e.stage === entry.stage && e.lane === entry.lane && (e.source_code ?? e.code) === (entry.source_code ?? entry.code));
    if (taken) return taken;
  }
  if (event === 'program-stop' && ctx.entries.some(e => e.event === event)) return ctx.entries.find(e => e.event === event);
  if (event === 'health' && entry.response === 'park' && (entry.source_code ?? entry.code) === 'vendor-capacity' && runRoot !== undefined) {
    // Publish the wait before consuming its ending; replay must not renew the park.
    if (typeof entry.until !== 'string') throw new Error('vendor-capacity park needs a timed deadline');
    writeHold(runRoot, { until: entry.until, reason: entry.detail ?? entry.code, run_id: entry.run_id });
  }
  if (reportFile !== undefined) {
    const text = readFileSync(reportFile, 'utf8');
    if (!text.trim()) throw new Error('report file must not be empty');
    // Validate the event before changing its report; publish the report before its log reference.
    writeAtomic(containedPath(ctx.dir, entry.report), text);
  }
  appendFileSync(path.join(ctx.dir, 'log.jsonl'), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
  ctx.entries.push(entry);
  return entry;
}
/** Freeze only the intake ledger facts at the terminal boundary; later mints belong to the next program. */
export function freezeProgramIntake(ctx) {
  ctx.state.intake_records ??= ctx.records.map(({ id, title, origin }) => ({ id, title, origin }));
}
export const saveState = ctx => writeAtomic(path.join(ctx.dir, 'program.json'), `${JSON.stringify(ctx.state, null, 2)}\n`);
function requireInitialised(dir) {
  if (!existsSync(path.join(dir, 'program.json'))) throw new Error('program is not initialised');
}

/** Resolve authority before creating or changing state. A shared grant cannot renew a program's caps. */
export function resolveProgramGrant(file, { root = repoRoot(), base, program, recorded = null } = {}) {
  const { programGrant, standingGrant } = chainConfig(root);
  const config = { programGrant, standingGrant };
  const outside = programGrantProblems(program, config);
  const adjacent = path.posix.join(path.posix.dirname(file), 'authorisation.md');
  const readGrant = (grantFile, source) => {
    let text;
    try { text = landedText(root, grantFile, base); }
    catch (e) { throw new Error(`authorisation-missing: ${e.message}`); }
    if (!text.trim()) throw new Error('authorisation-missing: empty program grant');
    return { text, sha256: sha256(text), file: grantFile, source, config };
  };
  if (!recorded) return outside.length ? readGrant(adjacent, 'operator') : readGrant(programGrant.file, 'project');

  const { state, text } = recorded;
  if (!text.trim() || sha256(text) !== state.grant_sha256) throw new Error('authorisation-missing: recorded program grant hash does not match');
  const widened = Object.entries(program.limits).filter(([key, value]) => {
    const baseline = state.grant_limits[key];
    return key === 'replan_cooldown_units' ? value < baseline : value > baseline;
  }).map(([key]) => key);
  // Retain the terms used at init as well as checking today's terms. A config edit cannot widen a grant.
  const recordedOutside = programGrantProblems(program, state.grant_config ?? config);
  if (!widened.length && (state.grant_source !== 'project' || (!outside.length && !recordedOutside.length))) {
    return { text, sha256: state.grant_sha256, source: state.grant_source ?? 'operator', config: state.grant_config ?? config };
  }
  let grant;
  try { grant = readGrant(adjacent, 'operator'); }
  catch (e) { throw new Error(`limit widened beyond recorded grant (${[...widened, ...recordedOutside, ...outside].join('; ')}); land a new grant beside ${file}: ${e.message}`); }
  if (grant.sha256 === state.grant_sha256) throw new Error(`${widened.join(', ') || 'program terms'}: limit widened beyond recorded grant; land a new grant beside ${file}`);
  return grant;
}
// Read-only validation shared by the CLI precheck, the queue's step and the state-writing init.
export async function prepareProgramInit(file, { root = repoRoot(), base, grantResolver = resolveProgramGrant, readText = landedText, ...checkOptions } = {}) {
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  const text = readText(root, rel, base);
  const checked = await checkProgramFile(rel, { root, readPlan: f => readText(root, f, base), ...checkOptions });
  if (!checked.ok) throw new Error(checked.errors.join('\n'));
  const grant = grantResolver(rel, { root, base, program: checked.program });
  return { rel, text, checked, grant };
}
export async function initProgram(...args) {
  const release = acquireActivation();
  try { return await initProgramActivated(...args); } finally { release(); releaseStartup(); }
}

async function initProgramActivated(file, { root = repoRoot(), programsRoot = programsDir(root), base, grantResolver = resolveProgramGrant, readText = landedText, ...checkOptions } = {}) {
  const { rel, text, checked, grant } = await prepareProgramInit(file, { root, base, grantResolver, readText, ...checkOptions });
  const records = checkOptions.records ?? await programRecords(root, { base });
  const id = checked.program.program, dir = programDir(id, programsRoot);
  return withLock(path.join(programsRoot, 'lock'), () => {
    for (const entry of readdirSync(programsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'lock') continue;
      const file = path.join(containedPath(programsRoot, entry.name), 'program.json');
      if (!existsSync(file)) throw new Error(`unfinished program state: ${entry.name}`);
      if (!JSON.parse(readFileSync(file, 'utf8')).terminal) throw new Error(`program already active: ${entry.name}`);
    }
    if (existsSync(dir)) throw new Error(`program state already exists: ${id}`);
    mkdirSync(dir, { mode: 0o700 });
    return withLock(path.join(dir, 'lock'), () => {
      const state = { program_version: 1, program: id, file: rel, program_sha256: sha256(text), grant_sha256: grant.sha256, grant_source: grant.source, grant_config: grant.config, created_at: now(), session_id: null, boundary: null, waiter: null, snapshot: checked.program, intake_baseline: [...new Set(records.map(r => r.id))].sort(), grant_limits: { ...checked.program.limits }, stopping: null, terminal: null };
      const ctx = { dir, state, entries: [] };
      writeAtomic(path.join(dir, 'authorisation.md'), grant.text);
      saveState(ctx);
      appendProgramEvent(ctx, 'program-init', { program: id, file: rel, program_sha256: state.program_sha256, grant_sha256: state.grant_sha256, stages: state.snapshot.stages.map(s => s.id) });
      return state;
    });
  });
}

export function logProgram(id, event, fields, { session, reportFile, ...options } = {}) {
  if (reportFile !== undefined && event !== 'stage-end') throw new Error('--report-file is only valid for stage-end');
  const dir = options.dir ?? programDir(id);
  requireInitialised(dir);
  return withLock(path.join(dir, 'lock'), () => {
    const ctx = loadProgram(id, { ...options, dir });
    if (ctx.state.terminal && event !== 'intervention') return null;
    return appendProgramEvent(ctx, event, fields, session ?? ctx.state.session_id, undefined, { reportFile, runRoot: options.runRoot ?? runsDir() });
  });
}

/** A refused member start is durable even when init never created a run directory. */
export function recordStartRefusal(id, { planPath, runId, firstUnit, code, detail }, { root = repoRoot(), dir = programDir(id, programsDir(root)), runRoot = runsDir() } = {}) {
  requireInitialised(dir);
  return withLock(path.join(dir, 'lock'), () => {
    const ctx = loadProgram(id, { dir, runRoot });
    if (ctx.state.terminal) return null;
    const stage = ctx.state.snapshot.stages.find(s => !ctx.entries.some(e => e.event === 'stage-end' && e.stage === s.id));
    const lane = stage?.lanes.findIndex(l => path.resolve(root, l.plan) === path.resolve(root, planPath));
    if (lane === undefined || lane < 0) throw new Error('refused start does not name a lane of the current stage');
    const starting = ctx.entries.findLast(e => e.event === 'run-starting' && e.run_id === runId && e.stage === stage.id && e.lane === lane);
    const previous = starting && ctx.entries.find(e => e.event === 'start-refused' && e.attempt === starting.attempt);
    if (previous) return previous;
    return appendProgramEvent(ctx, 'start-refused', { attempt: starting?.attempt ?? randomUUID(), stage: stage.id, lane,
      run_id: runId, first_unit: firstUnit ?? starting?.first_unit ?? 1, code, detail });
  });
}

export function stopProgram(id, options = {}) {
  const opts = { at: dryNow(), isAlive: pidAlive, ...options };
  const dir = options.dir ?? programDir(id);
  requireInitialised(dir);
  return withUpdatePublicationLock(path.join(dir, 'lock'), () => {
    const ctx = loadProgram(id, { ...options, dir });
    if (ctx.state.terminal) return ctx.state;
    writeAtomic(path.join(dir, 'STOP'), 'operator\n');
    ctx.state.stopping ??= { reason: 'operator', since: now() };
    if (!ctx.entries.some(e => e.event === 'held' && e.reason === 'stopping')) appendProgramEvent(ctx, 'held', { id: randomUUID(), scope: 'program', reason: 'stopping', effective: 'now', detail: 'operator requested program stop' });
    reconcileRuns(ctx, opts);
    const result = evaluateProgram({ ...ctx, authorised: true }, opts);
    if (result.decision.action === 'end') {
      appendProgramEvent(ctx, 'program-stop', { reason: 'operator', scope: 'total' });
      ctx.state.terminal = { reason: 'operator', at: now() };
      if (Object.hasOwn(options, 'records')) freezeProgramIntake(ctx);
      programEnded(ctx);
      // The operator's STOP is total: the queue is suspended here, with its recommendation; only `queue resume` lifts it.
      suspendQueue(path.dirname(dir), ctx, { reason: 'operator', at: opts.at, isAlive: opts.isAlive, root: options.root ?? repoRoot() });
    }
    installWaiter(ctx, ctx.state.terminal ? null : result.decision.next_wake, opts);
    saveState(ctx);
    return ctx.state;
  });
}

export async function rebaseProgram(id, attempt, { root = repoRoot(), dir = programDir(id), base, grantResolver = resolveProgramGrant, ...options } = {}) {
  if (!typeOk(attempt, 'uuid')) throw new Error('--attempt must be a uuid');
  const before = loadProgram(id, { ...options, dir });
  const text = landedText(root, before.state.file, base), hash = sha256(text);
  if (hash === before.state.program_sha256) return { changed: false, program_sha256: hash };
  const checked = await checkProgramFile(before.state.file, { root, readPlan: f => landedText(root, f, base), ...options });
  if (!checked.ok) throw new Error(checked.errors.join('\n'));
  const records = options.records ?? await programRecords(root);
  return withLock(path.join(dir, 'lock'), () => {
    const ctx = loadProgram(id, { ...options, records, dir });
    if (ctx.state.program_sha256 === hash) return { changed: false, program_sha256: hash };
    if (ctx.state.program_sha256 !== before.state.program_sha256) throw new Error('program changed while validating; retry rebase');
    if (ctx.state.terminal || ctx.state.stopping) throw new Error('cannot rebase a stopping or terminal program');
    const old = ctx.state.snapshot, next = checked.program;
    if (next.program !== old.program) throw new Error('cannot rename a program');
    const started = new Set(ctx.entries.filter(e => e.event === 'stage-start').map(e => e.stage));
    for (const s of old.stages) {
      const replacement = next.stages.find(n => n.id === s.id);
      if (started.has(s.id) && JSON.stringify(s) !== JSON.stringify(replacement)) throw new Error(`${s.id}: started stage is frozen`);
      if (!replacement && !next.stages.some(n => n.replaces === s.id)) throw new Error(`${s.id}: unstarted stage renamed without replaces`);
    }
    // Retaining order keeps the logical stage history meaningful and prevents insertion before live work.
    const retained = next.stages.filter(s => old.stages.some(o => o.id === s.id)).map(s => s.id);
    if (JSON.stringify(retained) !== JSON.stringify(old.stages.filter(s => retained.includes(s.id)).map(s => s.id))) throw new Error('cannot reorder existing stages');
    const latestStarted = Math.max(-1, ...next.stages.map((s, i) => started.has(s.id) ? i : -1));
    for (const [i, s] of next.stages.entries()) if (!old.stages.some(o => o.id === s.id) && i < latestStarted) throw new Error('cannot insert before a started stage');
    const grant = grantResolver(before.state.file, { root, base, program: next, recorded: { state: ctx.state, text: readFileSync(path.join(dir, 'authorisation.md'), 'utf8') } });
    const changed = next.stages.filter(s => JSON.stringify(s) !== JSON.stringify(old.stages.find(o => o.id === s.id)));
    const logical = [...new Set(changed.map(s => logicalStage(next, s.id)))];
    const counts = attemptCounts(old, ctx.entries);
    const begun = ctx.entries.find(e => e.event === 'replan' && e.attempt === attempt && e.outcome === 'attempted');
    if (!begun) throw new Error('rebase needs a recorded replan attempt');
    if (ctx.entries.some(e => e.event === 'replan' && e.attempt === attempt && e.outcome !== 'attempted')) throw new Error('replan attempt is already finished');
    // A grant/limit-only rebase still settles the stages of its recorded attempt.
    if (!logical.length) logical.push(...begun.stages);
    for (const l of logical) {
      if (!begun.stages.includes(l)) throw new Error(`${l}: not named by this replan attempt`);
      // The current attempt already consumed its slot, so equality is allowed for its landing.
      if ((counts[l] ?? 0) > old.limits.replan_cycles_per_stage) throw new Error(`${l}: cycles-exhausted`);
    }
    const added = scopeTasks(next).filter(task => !scopeTasks(old).includes(task));
    const verified = new Set(verifiedBlockers(ctx));
    for (const task of added) {
      if (!verified.has(task)) throw new Error(`${task}: scope expansion needs a verified blocking claim`);
      const row = records.find(r => r.id === task);
      if (!remainingClaimTargets(ctx, row).some(t => scopeTasks(next).includes(t.target.id))) throw new Error(`${task}: admission must retain its remaining target`);
      const seen = begun.units_seen;
      const prior = { ...ctx, entries: ctx.entries.slice(0, ctx.entries.indexOf(begun)),
        runs: seen ? ctx.runs.map(r => ({ ...r, entries: r.entries.filter(e => e.event !== 'unit-end' || seen.includes(`${r.run_id}:${e.session_id}:${e.unit}`)) })) : ctx.runs };
      const eligibility = evaluateProgram(prior, { isAlive: pidAlive, ...options }).decision;
      if (eligibility.action !== 'replan' || eligibility.reason !== 'verified-blocker' || !begun.stages.includes(eligibility.logical_stage)) throw new Error(`${task}: blocking admission is outside its stage cap or cooldown`);
      const proof = checkBlockingEvidence(ctx, row, { worktree: options.worktree ?? root, ...options });
      if (!proof.confirmed) {
        appendProgramEvent(ctx, 'intake-decision', { task, outcome: 'rejected', reason: proof.reason, evidence: proof.evidence });
        ctx.state.intake_verified[task] = { fingerprint: ctx.state.intake_verified[task].fingerprint, program_sha256: ctx.state.program_sha256, outcome: 'rejected' };
        saveState(ctx);
        throw new Error(`${task}: verified blocking claim no longer holds: ${proof.reason}`);
      }
    }
    const result = evaluateProgram(ctx, { isAlive: pidAlive, ...options }), supersedes = {}, events = [];
    for (const s of changed.filter(s => s.replaces)) {
      const source = old.stages.find(o => o.id === s.replaces);
      if (!source) throw new Error(`${s.id}: replacement source is not in previous snapshot`);
      const lanes = result.lanes.filter(l => l.stage === source.id);
      if (lanes.some(l => l.live.length || l.starting.length || l.pending.length)) throw new Error(`${source.id}: replacement needs drained, reconciled lanes`);
      const moved = new Set(s.lanes.flatMap(l => l.plan_snapshot.units.flatMap(u => u.scope.tasks)));
      const remaining = tasksLeft(ctx, source, lanes);
      for (const t of remaining) if (!moved.has(t)) throw new Error(`${t}: replacement omits unfinished task`);
      supersedes[source.id] = s.id;
      const openTasks = new Set();
      for (const l of lanes) for (const u of l.units.filter(u => u.disposition === 'open')) {
        u.tasks.forEach(t => openTasks.add(t));
        events.push(['unit-superseded', { stage: source.id, lane: l.lane, unit: u.unit, tasks: u.tasks, by: s.id }]);
      }
      for (const task of remaining.filter(t => !openTasks.has(t))) events.push(['task-transferred', { task, from_stage: source.id, to_stage: s.id }]);
    }
    ctx.state.snapshot = next;
    // A replaced unstarted stage is retained as a frozen historical stage, for its events and counter.
    for (const s of old.stages) if (!next.stages.some(n => n.id === s.id)) throw new Error(`${s.id}: retain the replaced stage as history`);
    ctx.state.program_sha256 = hash;
    if (grant.sha256 !== ctx.state.grant_sha256) {
      ctx.state.grant_sha256 = grant.sha256;
      ctx.state.grant_source = grant.source;
      ctx.state.grant_config = grant.config;
      ctx.state.grant_limits = { ...next.limits };
      writeAtomic(path.join(dir, 'authorisation.md'), grant.text);
    }
    for (const [event, fields] of events) appendProgramEvent(ctx, event, fields);
    appendProgramEvent(ctx, 'replan', { attempt, reason: 'rebase', outcome: 'landed', stages: logical, cycles: Object.fromEntries(logical.map(l => [l, counts[l]])), supersedes, inputs_sha256: sha256(JSON.stringify(records.map(r => ({ id: r.id, depends_on: r.depends_on, status: r.status })).sort((a, b) => a.id.localeCompare(b.id)))), grant_sha256: ctx.state.grant_sha256, program_sha256: hash });
    saveState(ctx);
    return { changed: true, program_sha256: hash, supersedes };
  });
}

export async function observations(root) {
  const main = mainCheckout(root);
  const [records, readings] = await Promise.all([programRecords(main), readHeadroom({ readers: machineReaders({ main, cachedOnly: true }) })]);
  return { records, readings, canRefresh: !!readConfig(main)?.commands?.refresh, thresholds: chainConfig(root).headroom, isAlive: pidAlive };
}
export async function queryProgram(id, { write = false, root = repoRoot(), dir = programDir(id), ...injected } = {}) {
  requireInitialised(dir);
  const options = { isAlive: pidAlive, ...(injected.readings ? injected : { ...await observations(root), ...injected }), root };
  options.at ??= dryNow();
  if (write) options.acceptanceReadings = acceptanceObservations(loadProgram(id, { ...options, dir }), options);
  const computeNext = write ? (await import('./program-runtime.mjs')).computeNext : null;
  const compute = () => {
    // Status observes the machine-wide HOLD without removing an expired one; next (execution) still removes it.
    const ctx = loadProgram(id, { ...options, dir, readOnly: !write });
    if (write) reconcileRuns(ctx, options);
    return write ? computeNext(ctx, options).decision : programStatus(ctx, options);
  };
  return write ? withLock(path.join(dir, 'lock'), compute) : compute();
}

// The legibility facts (docs/research/orchestrator-legibility.md, "Status surface"): derived from the log,
// program.json and the backlog rows the status already reads; no event, writer or schema of their own.
const DECISION_EVENTS = new Set(['boundary-ended', 'health', 'held', 'released', 'replan', 'admission', 'start-refused',
  'run-started', 'unit-accepted', 'unit-skipped', 'intake-decision', 'forecast', 'program-stop']);
const DECISION_FIELDS = ['reason', 'code', 'response', 'detail', 'last_action', 'next_wake', 'decision', 'outcome'];
const decisionOf = e => ({ event: e.event, ts: e.ts, ...Object.fromEntries(DECISION_FIELDS.filter(k => e[k] !== undefined).map(k => [k, e[k]])) });
const carriesCause = e => ['reason', 'code', 'detail'].some(k => typeof e[k] === 'string' && e[k] !== '');

/** The latest decision-bearing log entry with the reason, code, response or detail it carries; null for none. */
export function lastDecision(entries) {
  const e = entries.findLast(x => DECISION_EVENTS.has(x.event));
  return e ? decisionOf(e) : null;
}

/**
 * What has surfaced for the operator, oldest first, each `{ kind, since, why, clears }`: open holds, routed tasks
 * still routed in the backlog, timed-out questions no decision names, a `playbook-unknown` health nothing has
 * followed on its lane, and held discoveries Intake still lists.
 */
export function surfacedItems(ctx, { at }) {
  const id = ctx.state.program ?? ctx.state.snapshot.program, entries = ctx.entries, out = [];
  for (const h of activeHolds(entries)) {
    out.push({ kind: 'held', since: h.ts, why: `${h.reason}${h.detail ? `: ${h.detail}` : ''}`, clears: `orbit chain program wake ${id} --release ${h.id}`, held_id: h.id });
  }
  const rows = new Map((ctx.records ?? []).map(r => [r.id, r])), routed = new Set();
  for (const r of ctx.runs) for (const e of r.entries) if (e.event === 'unit-end' && Array.isArray(e.routed)) for (const task of e.routed) {
    const row = rows.get(task);
    if (routed.has(task) || !row?.route || ['DONE', 'WONTFIX'].includes(row.status)) continue;
    routed.add(task);
    out.push({ kind: 'routed', since: e.ts, why: `${task} routed ${row.route.class}: ${row.route.detail}`, clears: `answer the route, then orbit backlog route ${task} --undo`, task, class: row.route.class, run_id: r.run_id, unit: e.unit });
  }
  for (const q of openQuestions(ctx.runs)) if (Date.parse(q.deadline) <= at) {
    out.push({ kind: 'question-timeout', since: q.deadline, why: q.text, clears: `a decision naming question ${q.id} (orbit chain program wake ${id})`, question_id: q.id, run_id: q.run_id });
  }
  entries.forEach((e, i) => {
    if (e.event !== 'health' || e.code !== 'playbook-unknown') return;
    const followed = entries.slice(i + 1).some(x => (x.event === 'stage-end' && x.stage === e.stage)
      || (['health', 'run-started'].includes(x.event) && x.stage === e.stage && x.lane === e.lane));
    if (!followed) out.push({ kind: 'playbook-unknown', since: e.ts, why: `${e.source_code ?? 'unknown'}${e.detail ? `: ${e.detail}` : ''} has no playbook row`, clears: `the ops task naming the code, then orbit chain program wake ${id}`, stage: e.stage, lane: e.lane });
  });
  const normal = text => text.trim().replace(/\s+/g, ' ').toLowerCase();
  const held = entries.filter(e => e.event === 'found-held');
  for (const item of programIntake(ctx).categories['found-held']) {
    const names = (item.id ? [item.id, item.title, `${item.id} ${item.title}`, `${item.id} — ${item.title}`] : [item.title]).map(normal);
    const source = held.find(e => e.items.some(text => names.includes(normal(text))));
    out.push({ kind: 'found-held', since: source?.ts ?? null, why: item.id ? `${item.id} ${item.title}` : item.title, clears: 'mint or decline it (/unblock)', ...(item.id ? { task: item.id } : {}) });
  }
  return out.sort((a, b) => String(a.since ?? '').localeCompare(String(b.since ?? '')));
}

/**
 * A lane's state word, from the facts laneState returns: running, pending (acceptance), done, frozen, held, retry
 * (a timed retry, or an ending whose playbook response is not yet recorded) or startable.
 */
export function laneWord(l) {
  if (l.live.length || l.starting.length) return 'running';
  if (l.pending.length) return 'pending';
  if (l.first_unit === undefined) return 'done';
  if (l.freezes.length) return 'frozen';
  if (l.holds.length) return 'held';
  if (l.retry || l.response) return 'retry';
  return 'startable';
}

/** What a lane waits on: its retry, playbook response, holds, freezes and pending pull requests. */
export function laneWaits(l) {
  return [
    ...(l.retry ? [{ kind: 'retry', until: l.retry.until ?? null, code: l.retry.source_code ?? l.retry.code }] : []),
    ...(l.response ? [{ kind: 'response', action: l.response.action, code: l.response.code }] : []),
    ...l.holds.map(h => ({ kind: 'hold', reason: h.reason, held_id: h.id })),
    ...l.freezes.map(f => ({ kind: 'freeze', reason: f.reason, freeze_id: f.id, run_id: f.run_id })),
    ...l.pending.map(p => ({ kind: 'pending', pr: p.pr ?? null, unit: p.unit, run_id: p.run_id })),
  ];
}

/** The lane plan snapshot's engine: provider and model, with its reason when the snapshot carries one. */
export const laneEngine = plan => {
  const engine = plan?.engine ?? {};
  return { provider: engine.provider ?? null, model: engine.model ?? null, ...(engine.reason === undefined ? {} : { reason: engine.reason }) };
};

/**
 * When nothing will move the program (not terminal, not stopping, no live run, waiter or boundary): what is gone
 * and the latest logged cause after its registration. A boundary lease is gone when no `boundary-ended` names it;
 * a waiter's registration is the entry whose `next_wake` set it; with neither, the last `boundary-ended`. Else null.
 */
export function goneFacts(ctx, lanes, { boundary_alive, waiter_alive }) {
  const { state, entries } = ctx, boundary = state.boundary, waiter = state.waiter;
  if (state.terminal || state.stopping || waiter_alive || boundary_alive || lanes.some(l => l.live.length || l.starting.length)) return null;
  let gone, from;
  if (boundary && !entries.some(e => e.event === 'boundary-ended' && e.lease === boundary.lease)) {
    from = entries.findLastIndex(e => e.event === 'boundary-launched' && e.lease === boundary.lease);
    gone = { what: 'boundary', pid: boundary.pid ?? null, registered_at: boundary.since ?? entries[from]?.ts ?? null, lease: boundary.lease };
  } else if (waiter) {
    from = entries.findLastIndex(e => e.next_wake === waiter.at);
    gone = { what: 'waiter', pid: waiter.pid ?? null, registered_at: entries[from]?.ts ?? null, generation: waiter.generation ?? null, wake_at: waiter.at ?? null };
  } else {
    from = entries.findLastIndex(e => e.event === 'boundary-ended');
    gone = { what: 'none', pid: null, registered_at: entries[from]?.ts ?? null };
  }
  const cause = entries.slice(from + 1).findLast(carriesCause);
  return { ...gone, cause: cause ? decisionOf(cause) : null };
}

/** Shared snapshot for status and the committed end record. Caller may own the state lock. */
export function programStatus(ctx, options) {
  const result = evaluateProgram(ctx, options);
  const snapshot = ctx.state.snapshot, titles = new Map(ctx.records.map(r => [r.id, r.title]));
  const depends = new Map(ctx.records.map(r => [r.id, Array.isArray(r.depends_on) ? r.depends_on.filter(d => typeof d === 'string' && d) : []]));
  const states = new Map(ctx.records.map(r => [r.id, r.status]));
  const stages = snapshot.stages.map(({ id, title, outcome }) => ({ id, title, ...(outcome === undefined ? {} : { outcome }) }));
  const lanes = result.lanes.map(l => ({ ...l, state: laneWord(l), waits_on: laneWaits(l), engine: laneEngine(l.plan_snapshot), units: l.units.map(u => ({ ...u,
    task_titles: Object.fromEntries(u.tasks.filter(id => typeof titles.get(id) === 'string' && titles.get(id).trim()).map(id => [id, titles.get(id)])),
    task_depends: Object.fromEntries(u.tasks.filter(id => depends.get(id)?.length).map(id => [id, depends.get(id)])),
    task_depend_states: Object.fromEntries(u.tasks.flatMap(id => depends.get(id) ?? []).map(id => [id, states.get(id) ?? null])),
  })) }));
  const held = ctx.state.worktree_wait;
  const worktree_wait = held ? { ...held, held_ms: Math.max(0, options.at - Date.parse(held.held_since)) } : null;
  const stage = ctx.state.snapshot.stages.find(s => !ctx.entries.some(e => e.event === 'stage-end' && e.stage === s.id));
  const latest = new Map(admissionObservations(ctx).map(e => [`${e.stage}:${e.lane}`, e]));
  const admission_holds = ctx.state.terminal ? [] : [...latest.values()].filter(e => e.stage === stage?.id && e.decision === 'hold'
    && result.lanes.some(l => l.stage === e.stage && l.lane === e.lane && !l.occupied && l.first_unit !== undefined && !l.pending.length));
  const deferred_discoveries = ctx.entries.filter(e => e.event === 'discovery-deferred' && !ctx.entries.some(c => c.event === 'boundary-considered' && c.run_id === e.run_id && c.unit === e.unit)).map(({ run_id, unit, ts }) => ({ run_id, unit, ts }));
  const boundary = ctx.state.boundary;
  const boundary_alive = !!boundary && !ctx.entries.some(e => e.event === 'boundary-ended' && e.lease === boundary.lease)
    && boundaryAlive(options.isAlive, boundary.pid, boundary.since);
  const waiter_alive = ctx.state.waiter ? options.isAlive(ctx.state.waiter.pid) : false;
  let queue;
  try { queue = readQueue(path.dirname(ctx.dir)); } catch (e) { queue = { error: e.message }; } // a corrupt queue never hides the status
  return { program: ctx.state.program, title: snapshot.title, ...(snapshot.outcome === undefined ? {} : { outcome: snapshot.outcome }),
    ...result, outside_dispatches: ctx.entries.filter(e => e.event === 'task-dispatched-outside').map(e => ({ ...e, code: 'dispatched_outside_program' })), interventions: ctx.entries.filter(e => e.event === 'intervention'), shared: snapshot.shared ?? [], stages, lanes, admission_holds, deferred_discoveries, boundary, boundary_alive, worktree_wait, waiter: ctx.state.waiter, waiter_alive, stopping: ctx.state.stopping, terminal: ctx.state.terminal, last_event: ctx.entries.at(-1) ?? null,
    last_decision: lastDecision(ctx.entries), surfaced: surfacedItems(ctx, options), gone: goneFacts(ctx, result.lanes, { boundary_alive, waiter_alive }), queue };
}

/** Section 12's driver. Only run init/supervise execute; every planning/health action is recorded.
 * The returned evidence survives removal of the private state dirs, without touching the real ledger.
 */
/** The dry run's default budget: a 120 s floor, plus 30 s a stage and 3 s a unit, since every unit runs as a stub.
 * (A 47-unit, five-stage program takes about 135 s; the floor alone timed it out.) */
export const DRY_RUN_FLOOR_MS = 120_000;
export function dryRunTimeoutMs(snapshot) {
  const stages = snapshot.stages.length;
  const units = snapshot.stages.reduce((n, s) => n + s.lanes.reduce((m, l) => m + (l.plan_snapshot?.units?.length ?? 0), 0), 0);
  return Math.max(DRY_RUN_FLOOR_MS, 30_000 * stages + 3_000 * units);
}

export async function superviseProgramDryRun(file, options = {}) {
  const freeze = lifetimeUpdateFreeze('program supervisor', { env: options.env, home: options.env?.HOME });
  releaseStartup();
  try { return await superviseProgramDryRunProtected(file, options); }
  finally { freeze.release(); }
}
async function superviseProgramDryRunProtected(file, { root = repoRoot(), env = process.env, timeoutMs = null } = {}) {
  const scratch = mkdtempSync(path.join(tmpdir(), 'program-dry-'));
  const runRoot = path.join(scratch, 'runs'), programsRoot = path.join(scratch, 'programs');
  // An explicit timeoutMs is the caller's; otherwise the deadline is re-set from the program's size once it is parsed.
  const session = randomUUID(), children = new Map();
  let deadline = Date.now() + (timeoutMs ?? DRY_RUN_FLOOR_MS);
  const runScript = path.join(import.meta.dirname, 'run.mjs');
  const childEnv = { ...env, CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: runRoot, CHAIN_PROGRAMS_DIR: programsRoot,
    CHAIN_PROGRAM_SESSION_ID: session };
  // A caller's member-run identity must not turn this pre-flight into a real program participant.
  delete childEnv.CHAIN_SESSION_ID;
  delete childEnv.CHAIN_RUN_ID;
  delete childEnv.CHAIN_DRY_PROGRAM_RUN_FAULT;
  const clock = () => dryNow(env), iso = () => new Date(clock()).toISOString();
  const localText = (root, file) => readFileSync(containedPath(root, file), 'utf8');
  let id, dir, recheck = false, readingIndex = 0;
  const command = (args, extra = {}) => {
    const r = spawnSync(process.execPath, [runScript, ...args], { cwd: root, env: { ...childEnv, ...extra }, encoding: 'utf8', timeout: Math.max(1, deadline - Date.now()) });
    if (r.status !== 0) throw new Error(`run ${args[0]}: ${r.stderr || r.stdout || r.error?.message}`);
    return r.stdout;
  };
  const context = () => loadProgram(id, { dir, runRoot, at: clock() });
  const locked = fn => withLock(path.join(dir, 'lock'), () => fn(context()));
  const log = (event, fields) => locked(ctx => appendProgramEvent(ctx, event, { ...fields, dry_run: true }, session, iso()));
  const runLog = (run, event, fields) => command(['log', run, event, '--json', JSON.stringify({ ...fields, dry_run: true }), '--session', session]);
  const finish = (reason, detail = null) => {
    const ctx = context();
    return { dry_run: true, program: id, reason, detail, code: reason === 'program-complete' ? 0 : 1,
      entries: ctx.entries, runs: ctx.runs.map(r => ({ run_id: r.run_id, stage: r.stage, lane: r.lane, entries: r.entries })) };
  };
  const waitForStubs = async () => {
    // Poll only our own children, with a real-time deadline. Never advance the logical clock while a
    // stub still owns a run: doing so could invent an ack timeout or a hung worker on a slow CI host.
    while ([...children.values()].some(c => !c.done) && Date.now() < deadline) await sleep(25);
    return [...children.values()].every(c => c.done);
  };
  try {
    const cost = Number(env.CHAIN_DRY_PROGRAM_COST ?? 0);
    if (!Number.isFinite(cost) || cost < 0) throw new Error('CHAIN_DRY_PROGRAM_COST needs a non-negative number');
    const input = env.CHAIN_DRY_PROGRAM_READINGS ? JSON.parse(readFileSync(env.CHAIN_DRY_PROGRAM_READINGS, 'utf8')) : {};
    const readings = Array.isArray(input) ? input : [input];
    if (!readings.length || readings.some(r => !r || typeof r !== 'object' || Array.isArray(r))) throw new Error('CHAIN_DRY_PROGRAM_READINGS needs an object or a non-empty list of objects');
    const records = await programRecords(root, { local: true }); // The dry run reads plans and records from the working tree.
    const state = await initProgram(file, { root, programsRoot, records, readText: localText,
      grantResolver: () => { const text = "dry run: the pre-flight's own grant\n"; return { text, sha256: sha256(text), source: 'operator' }; } });
    id = state.program; dir = programDir(id, programsRoot);
    if (timeoutMs == null) deadline = Date.now() + dryRunTimeoutMs(state.snapshot);
    locked(ctx => { ctx.state.session_id = session; ctx.state.created_at = iso(); saveState(ctx); });
    const options = () => {
      const ctx = context(), done = new Set(ctx.runs.flatMap(r => r.entries.filter(e => e.event === 'unit-end')
        .flatMap(e => r.plan.units[e.unit - 1]?.scope.tasks ?? [])));
      return { root, dir, runRoot, at: clock(), isAlive: pid => pidAlive(pid), recheck,
        readings: { ...readings[Math.min(readingIndex, readings.length - 1)], at: clock() },
        records: records.map(r => done.has(r.id) ? { ...r, status: 'DONE' } : r),
        thresholds: chainConfig(root).headroom, canRefresh: !!readConfig(root)?.commands?.refresh };
    };
    const { reconcileRuns } = await import('./program-runtime.mjs');
    for (;;) {
      if (Date.now() >= deadline) return finish('dry-timeout');
      const opts = options();
      locked(ctx => reconcileRuns(ctx, opts));
      const d = await queryProgram(id, { ...opts, write: true });
      recheck = false;
      if (d.action === 'blocked') return finish('dry-blocked', d.reason);
      if (d.action === 'stage-start') {
        log('stage-start', { stage: d.stage });
        continue;
      }
      if (d.action === 'start') {
        const attempt = randomUUID(), supervisor = randomUUID();
        const location = { stage: d.stage, lane: d.lane, run_id: d.run_id, first_unit: d.first_unit, attempt };
        const first = !context().entries.some(e => e.event === 'run-started' && e.stage === d.stage);
        log('run-starting', location);
        command(['init', d.plan, d.run_id, '--first-unit', String(d.first_unit), '--program', id]);
        writeAtomic(path.join(runRoot, d.run_id, 'authorisation.md'), "dry run: the pre-flight's own grant\n");
        if (first && env.CHAIN_DRY_PROGRAM_QUESTION === d.stage) runLog(d.run_id, 'question', {
          id: randomUUID(), to: 'supervisor', unit: d.first_unit, text: 'What did the dry unit do?', timeout_minutes: 1, context_id: id,
        });
        const fault = first && env.CHAIN_DRY_PROGRAM_FAULT?.startsWith(`${d.stage}:`) ? env.CHAIN_DRY_PROGRAM_FAULT.slice(d.stage.length + 1) : null;
        const child = spawn(process.execPath, [runScript, 'supervise', d.run_id, '--dry-run', '--timeout-seconds', String(Math.max(0.001, (deadline - Date.now()) / 1000))], {
          cwd: root, env: { ...childEnv, CHAIN_SESSION_ID: supervisor, ...(fault ? { CHAIN_DRY_PROGRAM_RUN_FAULT: fault } : {}) }, stdio: 'ignore', detached: true,
        });
        const record = { child, done: false };
        children.set(d.run_id, record);
        child.on('exit', () => { record.done = true; });
        child.on('error', () => { record.done = true; });
        if (!child.pid) throw new Error('dry supervisor failed to spawn');
        log('run-started', { ...location, plan: d.plan, supervisor_pid: child.pid, supervisor_session_id: supervisor });
        if (env.CHAIN_DRY_PROGRAM_STOP === d.stage) writeAtomic(path.join(dir, 'STOP'), 'dry run\n');
        readingIndex++;
        continue;
      }
      if (d.action === 'wait') {
        if (d.pending?.length) {
          for (const u of d.pending) log('unit-accepted', { run_id: u.run_id, unit: u.unit, pr: u.unit, merge_sha: 'dry-run', ci: 'success' });
          continue;
        }
        if (d.stopping) locked(ctx => { ctx.state.stopping ??= { reason: d.stopping, since: iso() }; saveState(ctx); });
        if ([...children.values()].some(c => !c.done)) {
          if (!await waitForStubs()) return finish('dry-timeout');
          continue;
        }
        // Child completion wins over both the read sequence and the injected clock.
        if (d.runs?.length || d.stopping) { await sleep(25); continue; }
        if (d.codes && readingIndex < readings.length - 1) { readingIndex++; continue; }
        if (!d.next_wake) return finish('dry-held');
        if (!env.CHAIN_DRY_PROGRAM_CLOCK) return finish(d.codes ? 'dry-held' : 'dry-timeout');
        const wake = Date.parse(d.next_wake);
        if (!Number.isFinite(wake) || wake <= clock()) return finish('dry-timeout', 'next_wake did not advance');
        writeAtomic(env.CHAIN_DRY_PROGRAM_CLOCK, `${d.next_wake}\n`);
        recheck = true;
        continue;
      }
      if (d.action === 'stage-end') {
        const ctx = context(), result = evaluateProgram(ctx, opts);
        const clean = stageClean(ctx, d.stage);
        const report = `report-${d.stage}.md`;
        writeAtomic(path.join(dir, report), '');
        log('stage-end', { stage: d.stage, units_done: result.lanes.filter(l => l.stage === d.stage).flatMap(l => l.units).filter(u => u.disposition === 'accepted').length,
          cost_usd: result.budget.invocations.filter(i => i.stage === d.stage && i.settled).reduce((n, i) => n + i.cost_usd, 0), clean, report });
        continue;
      }
      if (['retry', 'refresh', 'report', 'route', 'park', 'replan'].includes(d.action) && d.episode) {
        const { stage, lane, first_unit } = d.episode;
        if (d.skip) {
          const unit = context().state.snapshot.stages.find(s => s.id === stage).lanes[lane].plan_snapshot.units[first_unit - 1];
          log('unit-skipped', { stage, lane, run_id: d.run_id, unit: first_unit, tasks: unit.scope.tasks, reason: d.code });
        }
        if (d.hold) log('held', { id: randomUUID(), scope: 'lane', stage, lane, reason: 'route', effective: 'now', detail: d.detail });
        if (d.action === 'park') writeAtomic(path.join(runRoot, 'HOLD'), `${JSON.stringify({ until: d.until, reason: d.detail, run_id: d.run_id })}\n`);
        log('health', { stage, lane, first_unit, run_id: d.run_id, ending_id: d.ending_id, code: d.code, source_code: d.episode.code,
          response: d.action, count: d.count, detail: d.detail, ...('until' in d ? { until: d.until } : {}) });
        if (d.action !== 'replan') continue;
      }
      if (d.action === 'replan') {
        if (d.reason !== 'cycles-exhausted') {
          const ctx = context(), stage = d.logical_stage ?? logicalStage(ctx.state.snapshot, d.stage);
          const fields = { attempt: randomUUID(), reason: d.reason, stages: [stage], cycles: { [stage]: (attemptCounts(ctx.state.snapshot, ctx.entries)[stage] ?? 0) + 1 }, ...(d.override ? { override: d.override } : {}) };
          log('replan', { ...fields, outcome: 'attempted' });
          log('replan', { ...fields, outcome: 'failed', detail: 'dry run never plans' });
        }
        return finish('dry-replan', d.reason);
      }
      if (d.action === 'question-timeout') {
        runLog(d.question.run_id, 'decision', { question_id: d.question.id, freeze_id: null, context_id: id, text: 'Dry run: question timed out; planning is required.' });
        return finish('dry-replan', 'question-timeout');
      }
      if (d.action === 'end') {
        if (!await waitForStubs()) return finish('dry-timeout');
        locked(ctx => {
          reconcileRuns(ctx, options());
          appendProgramEvent(ctx, 'program-stop', { reason: d.reason, dry_run: true }, session, iso());
          ctx.state.terminal = { reason: d.reason, at: iso() }; freezeProgramIntake(ctx); saveState(ctx);
        });
        return finish(d.reason);
      }
      throw new Error(`unhandled dry program action: ${d.action}`);
    }
  } catch (e) {
    if (dir && Date.now() >= deadline) return finish('dry-timeout', e.message);
    throw e;
  } finally {
    // Stop only processes this private dry run launched, before removing their state.
    if (dir && existsSync(dir)) writeAtomic(path.join(dir, 'STOP'), 'dry driver finished\n');
    // Each supervisor owns a private process group, including a launcher that may not yet have
    // published its agent pid. Killing only the supervisor could orphan that in-flight launch.
    for (const { child } of children.values()) if (child.pid) try { process.kill(-child.pid); } catch { /* group already exited */ }
    await Promise.all([...children.values()].filter(c => !c.done).map(c => new Promise(resolve => c.child.once('exit', resolve))));
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** A single question to the ended unit's own session. No retry or fresh-agent fallback. */
export async function askAgent(runId, unit, text, {
  budgetUsd, session = process.env.CHAIN_PROGRAM_SESSION_ID, transport = { resume },
  sessionReader = readSession, stopGuard = stopForkGuard, isAlive = pidAlive,
} = {}) {
  if (!Number.isInteger(unit) || unit < 1 || typeof text !== 'string' || !text.trim()) throw new Error('ask needs a unit and question text');
  const ctx = loadRun(runId), program = runProgram(ctx);
  const allowance = budgetUsd ?? program.snapshot.limits.ask_usd_per_question;
  if (!Number.isFinite(allowance) || allowance < 0 || allowance > program.snapshot.limits.ask_usd_per_question) throw new Error('--budget-usd exceeds limits.ask_usd_per_question or is invalid');
  let ended;
  const question = appendEvent(ctx, 'question', {
    id: randomUUID(), to: 'agent', unit, text, context_id: ctx.run.program,
    timeout_minutes: ctx.plan.limits.ack_timeout_minutes,
  }, session, { check: fresh => {
    ended = fresh.entries.filter(e => e.event === 'unit-end' && e.unit === unit).at(-1);
    if (!ended?.session_id) throw new Error('unit has no ended agent session');
    const launched = fresh.entries.filter(e => e.event === 'agent-launched' && e.session_id === ended.session_id).at(-1);
    if (!launched) throw new Error('ended agent has no registered launch');
    if (isAlive(launched.pid, launched.ts)) throw new Error('agent session pid is still alive');
  } });
  const forkId = randomUUID();
  let answer = { outcome: 'hook-failed', text: 'resume failed', forkSessionId: null, costUsd: null };
  try {
    // The latest cost of this session may be from a later unit it also completed.
    const last = ctx.entries.filter(e => e.event === 'unit-end' && e.session_id === ended.session_id).at(-1);
    const agent = sessionReader(ended.session_id, { cwd: mainCheckout(), costUsd: last.cost_usd ?? null });
    answer = await transport.resume({ engine: ctx.plan.engine, session: agent, forkId,
      prompt: `Answer this program question from your ended session. Use no tools and do no unit work.\n\n${text}`,
      budgetUsd: (agent.costUsd ?? 0) + allowance, timeoutMs: Math.max(0, questionDeadline(question) - Date.now()),
    });
  } catch (e) { answer.text = e.message; }
  finally {
    try { stopGuard(forkId); } catch (e) { answer = { ...answer, outcome: 'hook-failed', text: `fork SessionStart guard: ${e.message}` }; }
  }
  // The writer rechecks the deadline under its lock, including time spent waiting for it.
  return appendEvent(ctx, 'answer', { question_id: question.id, via: 'resume', unit,
    outcome: answer.outcome, text: answer.text, agent_session_id: ended.session_id,
    fork_session_id: answer.forkSessionId, cost_usd: answer.costUsd,
  }, session, { lateAtDeadline: true });
}

export async function main(argv) {
  if (!['init', 'supervise'].includes(argv[0])) releaseStartup();
  const [command, id, ...args] = argv;
  if (command === 'ready') return (await import('./program-ready.mjs')).main([id, ...args].filter(Boolean));
  if (command === 'supervise') {
    const rest = [...args], dry = rest.shift() === '--dry-run';
    let seconds = 120;
    if (rest[0] === '--timeout-seconds' && rest.length === 2) seconds = Number(rest.splice(0, 2)[1]);
    if (!id || !dry || rest.length || !Number.isFinite(seconds) || seconds <= 0) {
      console.error('usage: orbit chain program supervise <program file> --dry-run [--timeout-seconds S]'); return 2;
    }
    try { const result = await superviseProgramDryRun(id, { timeoutMs: seconds * 1000 }); console.log(JSON.stringify(result)); return result.code; }
    catch (e) { console.error(e.message); return 1; }
  }
  if (['boundary', 'settle', 'wake', 'mint-slot'].includes(command)) return (await import('./program-runtime.mjs')).main(argv);
  if (command === 'check') return (await import('./program-check.mjs')).main([id, ...args].filter(Boolean));
  if (command === 'verify-intake') {
    if (!id || args.length !== 3 || args[1] !== '--reason' || !args[2]?.trim()) { console.error('usage: orbit chain program verify-intake <program> <task> --reason "<boundary judgement>"'); return 2; }
    try { console.log(JSON.stringify(await (await import('./program-intake.mjs')).verifyProgramIntake(id, args[0], { reason: args[2] }))); return 0; }
    catch (e) { console.error(e.message); return 1; }
  }
  if (command === 'ask') {
    const [unit, question, ...flags] = args;
    if (!/^\d+$/.test(unit ?? '') || !question || (flags.length && (flags.length !== 2 || flags[0] !== '--budget-usd'))) { console.error('usage: orbit chain program ask <run> <unit> "<question>" [--budget-usd B]'); return 2; }
    try { console.log(JSON.stringify(await askAgent(id, Number(unit), question, { budgetUsd: flags.length ? Number(flags[1]) : undefined }))); return 0; }
    catch (e) { console.error(e.message); return 1; }
  }
  if (command === 'chain' || command === 'queue') {
    const chain = await import('./program-chain.mjs');
    try {
      if (command === 'chain' && id === '--tick' && !args.length) { const r = await chain.chainTick(); console.log(JSON.stringify(r)); return r.action === 'refused' ? 1 : 0; }
      if (command === 'chain' && id && !id.startsWith('--') && !args.length) { console.log(JSON.stringify(await chain.queueProgram(id))); return 0; }
      if (command === 'queue' && id === undefined) { console.log(JSON.stringify(readQueue(programsDir()))); return 0; }
      if (command === 'queue' && id === 'resume' && !args.length) {
        const r = await chain.resumeQueue();
        if (r.action === 'not-suspended') console.error('queue is not suspended; nothing changed');
        console.log(JSON.stringify(r)); return r.tick?.action === 'refused' ? 1 : 0;
      }
    } catch (e) { console.error(e.message); return 1; }
    console.error(command === 'chain' ? 'usage: orbit chain program chain <program file> | --tick' : 'usage: orbit chain program queue [resume]'); return 2;
  }
  const allowed = { init: [], status: ['--json'], next: ['--json'], report: [], log: ['--json', '--session', '--report-file'], intervene: ['--detail', '--run', '--unit'], rebase: ['--attempt'], stop: [] };
  if (!allowed[command] || !id) { console.error('usage: orbit chain program check|ready|supervise|init|status|next|report|log|intervene|rebase|stop|boundary|settle|wake|mint-slot|verify-intake|ask|chain|queue <program>'); return 2; }
  const flags = {}, rest = [...args];
  const event = command === 'log' ? rest.shift() : null;
  while (rest.length) {
    const key = rest.shift();
    if (!allowed[command].includes(key)) { console.error(`unknown argument: ${key}`); return 2; }
    const value = ['--session', '--attempt', '--detail', '--run', '--unit', '--report-file'].includes(key) || (key === '--json' && command === 'log') ? rest.shift() : true;
    if (value === undefined || (command === 'intervene' && value.startsWith('--'))) { console.error(`missing value: ${key}`); return 2; }
    flags[key] = value;
  }
  try {
    let result;
    if (command === 'init') {
      await prepareProgramInit(id);
      const dry = await superviseProgramDryRun(id);
      if (dry.code) throw new Error(`dry-run-failed: ${dry.reason}${dry.detail ? `: ${dry.detail}` : ''}`);
      result = await initProgram(id);
    }
    if (command === 'status' || command === 'next') result = await queryProgram(id, { write: command === 'next' });
    if (command === 'report') result = await (await import('./program-records.mjs')).recordProgram(id);
    if (command === 'log') result = logProgram(id, event, JSON.parse(flags['--json'] ?? '{}'), { session: flags['--session'], reportFile: flags['--report-file'] });
    if (command === 'intervene') {
      if (!flags['--detail']?.trim()) throw new Error('detail: must be non-empty');
      if ('--run' in flags && !flags['--run'].trim()) throw new Error('run: must be non-empty');
      const unit = Number(flags['--unit']);
      if ('--unit' in flags && (!/^[0-9]+$/.test(flags['--unit']) || !Number.isSafeInteger(unit) || unit < 1)) throw new Error('unit: must be a positive integer');
      result = logProgram(id, 'intervention', { by: 'operator', detail: flags['--detail'],
        ...('--run' in flags ? { run_id: flags['--run'] } : {}), ...('--unit' in flags ? { unit } : {}) });
    }
    if (command === 'rebase') result = await rebaseProgram(id, flags['--attempt']);
    if (command === 'stop') result = stopProgram(id, { records: await programRecords(repoRoot()) });
    console.log(JSON.stringify(result, null, command === 'status' ? 2 : 0));
    return 0;
  } catch (e) { console.error(e.message); return 1; }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
