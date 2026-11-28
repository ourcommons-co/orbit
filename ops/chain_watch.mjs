#!/usr/bin/env node
// chain_watch.mjs: chain runs at a glance (docs/OPS-MENU.md, "Chain watch" and "PROGRAMS: live chain run tiles").
//
// A batch orchestrator run does its work in headless sessions nobody watches, so its run log
// (.orbit/chain/<run>/log.jsonl, written only through chain/run.mjs) is the one quick view of
// where it stands. Two views of it. Read-only: they read run logs, run.json, authorisation.md, Claude Code's
// session registry and the project's merge lock (its adapter's readMergeLock), and write nothing but the count
// file they are given.
//
//   node chain_watch.mjs [--runs <dir>] [<run-id>]   every event of one run, one line each (default: the
//                                                    live run, else the newest); `wt chain`
//   node chain_watch.mjs --tiles [--runs <dir>] [--width N] [--count-file F]
//                                                    the Ops PROGRAMS panel: a tile per shown run (up to four as
//                                                    a 2x2 grid, the rest one line each), nothing at all when
//                                                    none is shown; F gets "<live> <needs you>" for the row
//   node chain_watch.mjs --changed --runs <dir> --stamp <file>
//                                                    Run history's tick (change_probe.mjs): the fzf action that
//                                                    reloads the rows and preview when a run's log.jsonl or
//                                                    run.json changed since the stamp, else nothing
//
// A line is the hand-built watch's jq filter: the event's local time (HH:MM), the event, "unit N" (or the next
// unit, or -), then "PR #N", the merge SHA's first 9 characters, "closed N", "routed N", "ctx N%" and the
// reason, two spaces apart, each only when the event carries it. Every field read is one the run-log contract
// (run.mjs EVENTS) promises a watcher. A run is live by run.mjs's shared supervisor PID and program-log check,
// and that start must also be no older than the run's wall clock plus an hour.
//
// A tile is one run: its state (runState), units done of planned (progress), the current unit and its PR,
// a lock badge while one of its agents holds the project's merge lock (lockHeldByRun) and the last event's
// age. The panel shows every live run, then runs that ended in the last RECENT_HOURS, newest start first.
//
// --runs defaults to $CHAIN_RUNS_DIR, else <$ORBIT_MAIN or the cwd>/.orbit/chain. The lock is read from
// $ORBIT_STATE_DIR, else <$ORBIT_MAIN or the cwd>/.orbit (the state dir the adapter's readMergeLock reads), and
// the supervisor's status from $OPS_CLAUDE_SESSIONS, else ~/.claude/sessions (tab_status.mjs's source).
// A project with no merge queue (no adapter, or one without readMergeLock) never shows a lock badge.
import { paint as stylePaint } from './style.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { fingerprint, probe, reloadAction, runFiles } from './change_probe.mjs';

const SELF = fileURLToPath(import.meta.url);
const isMain = (() => { try { return Boolean(process.argv[1]) && SELF === realpathSync(process.argv[1]); } catch { return false; } })();

/** `--changed --runs <dir> --stamp <file>`: Run history's tick. It writes only the stamp. */
function changedMain(args) {
  try {
    const { values: v } = parseArgs({ args, options: { changed: { type: 'boolean' }, runs: { type: 'string' }, stamp: { type: 'string' } } });
    if (!v.runs || !v.stamp) throw new Error('--changed needs --runs and --stamp');
    const runs = resolve(v.runs), action = probe(v.stamp, fingerprint(runFiles(runs)), reloadAction([process.execPath, SELF, '--runs', runs]));
    if (action) writeSync(1, `${action}\n`);
    return 0;
  } catch (e) { process.stderr.write(`chain_watch: ${e.message}\n`); return 2; }
}

// The tick answers before the views' modules load: under 50 ms besides node's own start.
if (isMain && process.argv.includes('--changed')) process.exit(changedMain(process.argv.slice(2)));

const [{ readRunProgramLog, runIsLive, unitsEnded }, { fit, visibleWidth }, { ensureProjectEnv, loadAdapter }, { claudeStatus }] = await Promise.all([
  import('../chain/run.mjs'), import('./clean_view.mjs'), import('./project.mjs'), import('./tab_status.mjs')]);

export const GRACE_HOURS = 1;
export const RECENT_HOURS = 12;   // an ended run keeps its tile this long after its last event
export const IDLE_GRACE_MS = 2 * 60_000;   // a live run's supervisor idle this long is waiting on you

/** Whether a pid is a live process (signal 0; EPERM means alive but not ours). */
export function pidIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// The project's merge lock (docs/ADAPTER.md): readMergeLock(stateDir) -> lock | null, and
// mergeLockTakeoverReason(lock, at, { isAlive }) -> null while the lock is live, else why not. None: no lock.
let mergeLock = { read: () => null, takeoverReason: () => 'no merge lock' };
/** Use the adapter's merge lock (main() loads it; the tests pass their own). */
export function useMergeLock(adapter = {}) {
  mergeLock = adapter.readMergeLock && adapter.mergeLockTakeoverReason
    ? { read: adapter.readMergeLock, takeoverReason: adapter.mergeLockTakeoverReason }
    : { read: () => null, takeoverReason: () => 'no merge lock' };
}
const DEFAULT_WALL_CLOCK_HOURS = 6;

/** The log's events, oldest first; a line that is not JSON is skipped. */
export function parseLog(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e && typeof e === 'object' && typeof e.event === 'string') out.push(e);
    } catch { /* a half-written last line, or noise */ }
  }
  return out;
}

/** An ISO timestamp as local HH:MM (or in timeZone), "--:--" when it does not parse. */
export function clock(ts, timeZone) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '--:--';
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(d);
}

/** One event as the watch's line. */
export function eventLine(e, { timeZone } = {}) {
  const parts = [clock(e.ts, timeZone), e.event, `unit ${e.unit ?? e.next_unit ?? '-'}`];
  if (e.pr != null) parts.push(`PR #${e.pr}`);
  if (e.merge_sha) parts.push(String(e.merge_sha).slice(0, 9));
  if (Array.isArray(e.closed)) parts.push(`closed ${e.closed.length}`);
  if (Array.isArray(e.routed)) parts.push(`routed ${e.routed.length}`);
  if (e.pct != null) parts.push(`ctx ${e.pct}%`);
  if (e.reason) parts.push(String(e.reason));
  return parts.join('  ');
}

/** Whether a run is live at `at` (ms): see the header. */
export function isLive(events, { at = Date.now(), wallClockHours = DEFAULT_WALL_CLOCK_HOURS, ...options } = {}) {
  if (!runIsLive(events, options)) return false;
  const last = events.findLast(e => e.event === 'supervisor-start');
  const started = Date.parse(last.ts);
  return Number.isFinite(started) && at - started <= (wallClockHours + GRACE_HOURS) * 3_600_000;
}

/** The run's wall clock from run.json (run-level overrides are folded into the snapshot), else the default. */
export function wallClockOf(runJson) {
  const w = runJson?.plan_snapshot?.limits?.wall_clock_hours;
  return typeof w === 'number' && w > 0 ? w : DEFAULT_WALL_CLOCK_HOURS;
}

/**
 * A stamp of everything a pass over the run and program records reads: each file's path, size and modification
 * time, two folders down. Equal stamps mean no record was added, removed or written.
 */
export function inputsStamp(roots) {
  const parts = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { parts.push(`${dir}:absent`); return; }
    for (const e of entries.sort((x, y) => x.name.localeCompare(y.name))) {
      const path = join(dir, e.name);
      if (e.isDirectory()) { parts.push(`${path}/`); if (depth < 2) walk(path, depth + 1); continue; }
      try { const st = statSync(path); parts.push(`${path}:${st.size}:${st.mtimeMs}`); } catch { parts.push(`${path}:gone`); }
    }
  };
  for (const root of roots) walk(root, 0);
  return parts.join('\n');
}

/** How long a quiet reading is reused: an idle tile's age is drawn to the minute. */
export const QUIET_REUSE_MS = 60_000;
/** Nothing in this reading can change without a record being written: no live run, and every program ended or unreadable. */
export const quietReading = (tiles, statuses) => !tiles.some(t => t.live) && statuses.every(s => s.error || s.terminal);
/** Whether the kept reading still stands: it was quiet, no record changed since, and it is under a minute old. */
export const reuseReading = (kept, stamp, at) => Boolean(kept?.quiet) && kept.stamp === stamp && at - kept.at >= 0 && at - kept.at < QUIET_REUSE_MS;

/** Every run under dir: {run, events, runJson, authorised, wallClockHours, mtime}, newest log first. */
export function readRuns(dir, { root = process.env.ORBIT_MAIN || process.cwd() } = {}) {
  let names;
  try { names = readdirSync(dir); } catch { return []; }
  const runs = [];
  for (const run of names) {
    const file = join(dir, run, 'log.jsonl');
    const jsonFile = join(dir, run, 'run.json');
    if (!existsSync(file) && !existsSync(jsonFile)) continue;
    let runJson = null;
    try { runJson = JSON.parse(readFileSync(join(dir, run, 'run.json'), 'utf8')); } catch { /* no run.json yet */ }
    let programEntries = null;
    try { programEntries = readRunProgramLog(runJson, { root }); } catch { /* an unreadable program cannot prove a member live */ }
    try {
      runs.push({
        run, events: existsSync(file) ? parseLog(readFileSync(file, 'utf8')) : [], runJson, programEntries, authorised: existsSync(join(dir, run, 'authorisation.md')),
        wallClockHours: wallClockOf(runJson), mtime: statSync(existsSync(file) ? file : jsonFile).mtimeMs,
      });
    } catch { /* removed while we looked */ }
  }
  return runs.sort((a, b) => b.mtime - a.mtime || a.run.localeCompare(b.run));
}

// ── The tile's facts ──

/**
 * Y, the units this run can do: the plan snapshot's units from the run's first unit on (unbounded when the last
 * unit repeats), capped by unit_cap, the count of distinct units run.mjs stops at. null without a plan snapshot.
 */
export function plannedUnits(runJson) {
  const plan = runJson?.plan_snapshot;
  if (!Array.isArray(plan?.units) || plan.units.length === 0) return null;
  const first = Number.isInteger(runJson.first_unit) && runJson.first_unit >= 1 ? runJson.first_unit : 1;
  const left = plan.units.at(-1)?.repeat ? Infinity : Math.max(0, plan.units.length - first + 1);
  const cap = Number.isInteger(plan.limits?.unit_cap) && plan.limits.unit_cap > 0 ? plan.limits.unit_cap : Infinity;
  const y = Math.min(left, cap);
  return Number.isFinite(y) ? y : null;
}

/** X/Y: units ended (run.mjs unitsEnded, a recovered unit counted once) of planned, and the percentage. */
export function progress(events, runJson) {
  const done = unitsEnded(events).length;
  const planned = plannedUnits(runJson);
  return { done, planned, pct: planned ? Math.min(100, Math.round((done / planned) * 100)) : null };
}

/**
 * Whether one of the run's agents holds the project's merge lock: the lock is live by the project's own rule
 * (mergeLockTakeoverReason: readable, not expired, its pid alive) and its pid is a pid the run launched
 * (agent-launched) or a descendant of one. `ancestors` is the lock pid's parent chain: the holder is the
 * enqueueing process the agent's shell started, not the agent itself.
 */
export function lockHeldByRun(lock, events, { at = Date.now(), ancestors = [], isAlive = pidIsAlive } = {}) {
  if (!lock || mergeLock.takeoverReason(lock, at, { isAlive }) !== null) return false;
  const launched = new Set(events.filter((e) => e.event === 'agent-launched' && Number.isInteger(e.pid)).map((e) => e.pid));
  return [lock.pid, ...ancestors].some((pid) => launched.has(pid));
}

export const STATES = Object.freeze({
  building: { glyph: '🔨', label: 'building', colour: '33' },
  pushing: { glyph: '🚀', label: 'pushing', colour: '36' },
  'needs-you': { glyph: '✋', label: 'needs you', colour: 'boldInput' },
  'handing-over': { glyph: '🔁', label: 'handing over', colour: '35' },
  finished: { glyph: '✅', label: 'finished', colour: '32' },
  stopped: { glyph: '✗', label: 'stopped', colour: 'fail' },
});

// Where the chain stands, from the agents' own events: the current unit and its PR.
function position(events, { lockHeld, lockPr, runJson }) {
  const phase = events.findLast((e) => ['unit-start', 'unit-end', 'handover-ready'].includes(e.event) && Number.isInteger(e.unit));
  const planUnit = (unit) => events.findLast((e) => e.event === 'unit-start' && e.unit === unit)?.plan_unit ?? null;
  if (phase?.event === 'unit-start') {
    const opened = events.findLast((e) => e.event === 'pr-opened' && e.unit === phase.unit);
    return { phase: opened || lockHeld ? 'pushing' : 'building', unit: phase.unit, planUnit: planUnit(phase.unit), pr: opened?.pr ?? (lockHeld ? lockPr : null) };
  }
  if (phase) {
    const end = events.findLast((e) => e.event === 'unit-end' && e.unit === phase.unit);
    return { phase: 'handing-over', unit: phase.unit, planUnit: planUnit(phase.unit), pr: end?.pr ?? null, nextUnit: phase.next_unit ?? phase.unit + 1 };
  }
  // No unit has started yet: the first agent is reading, acking and refreshing the backlog.
  const launch = events.findLast((e) => e.event === 'agent-launched');
  return { phase: lockHeld ? 'pushing' : 'building', unit: launch?.unit ?? runJson?.first_unit ?? null, planUnit: null, pr: lockHeld ? lockPr : null };
}

/**
 * A run's state (docs/OPS-MENU.md, "PROGRAMS: live chain run tiles"), from its log, run.json, whether its
 * grant (authorisation.md) is recorded, the supervisor session's status (claudeStatus: working, waiting, idle or
 * null, and since when) and whether one of its agents holds the merge-coordinator lock. The first rule that
 * holds wins:
 *   ended         finished when every planned unit is done, else stopped, with the supervisor's stop reason
 *   needs you     the supervisor waits on a permission prompt or question (waiting), or has ended its turn and
 *                 sat idle for IDLE_GRACE_MS (it asked in prose, as when a launch is refused: nothing but you
 *                 wakes it; its background waiter reads as shell, not idle), or the run is blocked on a human
 *                 (no authorisation.md: run.mjs next says blocked, authorisation-missing)
 *   finished      every planned unit is done
 *   stopped       the agent logged stop and no other agent was launched after it, with its reason
 *   handing over  the latest unit-start / unit-end / handover-ready is a unit-end or handover-ready
 *   pushing       the current unit logged pr-opened, or one of the run's agents holds the lock
 *   building      a unit started (or the first is being set up) and has no PR yet
 * Returns {state, reason, live, unit, planUnit, pr, nextUnit}.
 */
export function runState({ events, runJson = null, authorised = true, supervisor = null, supervisorSince = null, lockHeld = false,
  lockPr = null, at = Date.now(), wallClockHours = wallClockOf(runJson), programEntries, isAlive, sessions }) {
  const live = isLive(events, { at, wallClockHours, run: runJson, programEntries, isAlive, sessions });
  const { done, planned } = progress(events, runJson);
  const pos = position(events, { lockHeld, lockPr, runJson });
  const out = (state, reason = null) => ({
    state, reason, live, unit: pos.unit, planUnit: pos.planUnit, pr: pos.pr, nextUnit: state === 'handing-over' ? pos.nextUnit : null,
  });
  const allDone = planned !== null && done >= planned;
  const stopAt = events.findLastIndex((e) => e.event === 'stop');
  const agentStop = stopAt >= 0 && !events.slice(stopAt + 1).some((e) => e.event === 'agent-launched' && e.session_id !== events[stopAt].session_id)
    ? events[stopAt] : null;
  if (!live) {
    if (allDone) return out('finished');
    const last = events.findLast((e) => e.event === 'supervisor-start' || e.event === 'supervisor-stop');
    if (!last) return out('stopped', 'never started');
    return out('stopped', last.event === 'supervisor-stop' ? String(last.reason ?? 'supervisor-stop')
      : agentStop?.reason ?? 'the supervisor stopped logging without supervisor-stop');
  }
  if (supervisor === 'waiting') return out('needs-you', 'the supervisor is asking you');
  if (supervisor === 'idle' && !(at - supervisorSince < IDLE_GRACE_MS)) return out('needs-you', 'the supervisor is idle, waiting on you');
  if (!authorised) return out('needs-you', 'no authorisation.md: record your grant');
  if (allDone) return out('finished');
  if (agentStop) return out('stopped', String(agentStop.reason ?? 'stop'));
  return out(pos.phase);
}

/** One run's tile: its state, X/Y, the last event and the lock badge. */
export function tile(r, { at = Date.now(), supervisor = null, supervisorSince = null, lockHeld = false, lockPr = null, isAlive, sessions } = {}) {
  const last = r.events.at(-1);
  return {
    run: r.run,
    ...runState({ events: r.events, runJson: r.runJson, programEntries: r.programEntries, authorised: r.authorised, supervisor, supervisorSince, lockHeld, lockPr, at, wallClockHours: r.wallClockHours, isAlive, sessions }),
    ...progress(r.events, r.runJson),
    lock: lockHeld,
    lastEvent: last?.event ?? null,
    lastAt: Date.parse(last?.ts),
  };
}

const startOf = (r) => Date.parse(r.events.findLast((e) => e.event === 'supervisor-start')?.ts) || 0;

/** The runs the panel shows: the live ones, then those that ended within RECENT_HOURS; newest start first. */
export function shownRuns(runs, { at = Date.now(), isAlive, sessions } = {}) {
  const live = [], ended = [];
  for (const r of runs) {
    if (!startOf(r)) continue;   // never started
    if (isLive(r.events, { at, wallClockHours: r.wallClockHours, run: r.runJson, runId: r.run, programEntries: r.programEntries, isAlive, sessions })) live.push(r);
    else if (at - (Date.parse(r.events.at(-1)?.ts) || 0) <= RECENT_HOURS * 3_600_000) ended.push(r);
  }
  const newest = (a, b) => startOf(b) - startOf(a) || a.run.localeCompare(b.run);
  return [...live.sort(newest), ...ended.sort(newest)];
}

/** pid -> parent pid for every process (ps), or an empty map when ps fails. */
export function parentMap() {
  const map = new Map();
  const r = spawnSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' });
  for (const line of (r.stdout ?? '').split('\n')) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (Number.isInteger(pid) && pid > 0) map.set(pid, ppid);
  }
  return map;
}

/** A pid's parent chain, nearest first, up to (not including) init. */
export function ancestorsOf(pid, parents) {
  const out = [];
  for (let p = parents.get(pid); Number.isInteger(p) && p > 1 && !out.includes(p) && out.length < 64; p = parents.get(p)) out.push(p);
  return out;
}

/** A session's status from Claude Code's registry (<pid>.json): its live process's {status, since}, the status
 * working, waiting or idle (claudeStatus) and since its statusUpdatedAt (ms); null when it has no live record. */
export function sessionStatus(session, dir) {
  if (!session) return null;
  let names;
  try { names = readdirSync(dir); } catch { return null; }
  for (const f of names) {
    if (!f.endsWith('.json')) continue;
    let text, rec;
    try { text = readFileSync(join(dir, f), 'utf8'); rec = JSON.parse(text); } catch { continue; }
    if (rec?.sessionId === session && pidIsAlive(rec.pid)) {
      return { status: claudeStatus(text), since: Number.isFinite(rec.statusUpdatedAt) ? rec.statusUpdatedAt : null };
    }
  }
  return null;
}

/** The shown runs' tiles, with the supervisor statuses and the lock read now. */
export function observe(runs, { at = Date.now(), sessions = defaultSessionsDir(), stateDir = defaultStateDir(), parents = parentMap, all = false, isAlive } = {}) {
  const shown = all ? runs : shownRuns(runs, { at, isAlive, sessions });
  if (!shown.length) return [];
  const lock = mergeLock.read(stateDir);
  const ancestors = lock && mergeLock.takeoverReason(lock, at, { isAlive: pidIsAlive }) === null ? ancestorsOf(lock.pid, parents()) : [];
  return shown.map((r) => {
    const live = isLive(r.events, { at, wallClockHours: r.wallClockHours, run: r.runJson, runId: r.run, programEntries: r.programEntries, isAlive, sessions });
    const sup = live ? sessionStatus(r.events.findLast((e) => e.event === 'supervisor-start')?.session_id, sessions) : null;
    const lockHeld = live && lockHeldByRun(lock, r.events, { at, ancestors });
    return tile(r, { at, supervisor: sup?.status ?? null, supervisorSince: sup?.since ?? null, lockHeld, lockPr: Number.isInteger(lock?.pr) ? lock.pr : null, isAlive, sessions });
  });
}

/** {live, needs}: live runs, and live runs that need you (the PROGRAMS row's flag). */
export function counts(tiles) {
  const live = tiles.filter((t) => t.live);
  return { live: live.length, needs: live.filter((t) => t.state === 'needs-you').length };
}

// ── Drawing ──

export const TILE_MIN = 33;   // narrower than two of these side by side, and the grid is one column (a 120-column
                              // terminal's 68-column preview fits two)
export const TILE_MAX = 60;
export const GAP = 2;
export const paint = (code, s) => (s ? stylePaint(code, s) : '');
export const pad = (s, width) => s + ' '.repeat(Math.max(0, width - visibleWidth(s)));
/** The tiles' bar, `width` cells: █ for `pct` (null draws none), ░ for the rest. Program status draws it too. */
export function bar(pct, width) {
  const filled = pct === null ? 0 : Math.round((width * Math.min(100, Math.max(0, pct))) / 100);
  return `${paint('32', '█'.repeat(filled))}${paint('dim', '░'.repeat(width - filled))}`;
}

/** "just now" under a minute, then minutes, hours and days. */
export function age(ms) {
  if (!Number.isFinite(ms)) return 'no time';
  if (ms < 60_000) return 'just now';
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60);
  if (h === 0) return `${m}m ago`;
  return h < 24 ? `${h}h ${m % 60}m ago` : `${Math.floor(h / 24)}d ago`;
}

const stateText = (t) => paint(STATES[t.state].colour, `${STATES[t.state].glyph} ${STATES[t.state].label}`);
const progressText = (t) => (t.planned ? `${t.done}/${t.planned} ${String(t.pct).padStart(3)}%` : `${t.done}/? units`);

function unitText(t) {
  if (t.unit == null) return 'no unit yet';
  const pr = t.pr != null ? ` · PR #${t.pr}` : '';
  if (t.state === 'handing-over') return `unit ${t.unit} ended${pr} → unit ${t.nextUnit}`;
  return `unit ${t.unit}${pr}${t.planUnit ? ` · ${t.planUnit}` : ''}`;
}

/** A tile, `width` cells wide: six lines, every one exactly that wide. */
export function renderTile(t, width, { at = Date.now() } = {}) {
  const w = Math.max(12, width - 4);   // inside "│ " and " │"
  width = w + 4;
  const edge = t.state === 'needs-you' ? 'boldInput' : 'dim';
  const title = ` ${paint('1', fit(t.run, w - 2))} `;
  const row = (s) => `${paint(edge, '│')} ${pad(fit(s, w), w)} ${paint(edge, '│')}`;
  const head = `${stateText(t)}${t.reason ? paint('dim', ` · ${t.reason}`) : ''}`;
  const badge = t.lock ? paint('1;33', '🔒 lock') : '';
  const label = progressText(t);
  const barWidth = Math.max(4, w - label.length - 1);
  return [
    `${paint(edge, '╭─')}${title}${paint(edge, `${'─'.repeat(Math.max(1, width - 3 - visibleWidth(title)))}╮`)}`,
    row(badge ? `${pad(fit(head, w - visibleWidth(badge) - 1), w - visibleWidth(badge))}${badge}` : head),
    row(`${bar(t.planned ? t.pct : null, barWidth)} ${label}`),
    row(unitText(t)),
    row(paint('dim', `${t.lastEvent ?? 'no events'} · ${age(at - t.lastAt)}`)),
    paint(edge, `╰${'─'.repeat(width - 2)}╯`),
  ];
}

/** A run beyond the first four, on one line; the unit last, as a narrow pane cuts it first. */
export function runLine(t, { at = Date.now() } = {}) {
  return [stateText(t), paint('1', t.run), progressText(t), t.lock ? paint('1;33', '🔒 lock') : '', paint('dim', age(at - t.lastAt)), unitText(t)]
    .filter(Boolean).join('  ');
}

/**
 * The PROGRAMS panel: a heading, then up to four tiles, two per row when two TILE_MIN tiles fit `width` (the
 * preview's), one per row otherwise, then any further runs one line each. '' when there are no tiles.
 */
export function renderPanel(tiles, { width = 80, at = Date.now() } = {}) {
  if (!tiles.length) return '';
  const { live, needs } = counts(tiles);
  const out = [fit(`${paint('1', 'Chain runs')}  ${paint('dim', live ? `${live} live` : 'none live')}${needs ? `  ${paint('boldInput', `✋ ${needs} needs you`)}` : ''}`, width)];
  const cols = width >= 2 * TILE_MIN + GAP ? 2 : 1;
  const tileWidth = Math.min(TILE_MAX, cols === 2 ? Math.floor((width - GAP) / 2) : width);
  const boxes = tiles.slice(0, 4).map((t) => renderTile(t, tileWidth, { at }));
  for (let i = 0; i < boxes.length; i += cols) {
    const row = boxes.slice(i, i + cols);
    for (let l = 0; l < row[0].length; l++) out.push(row.map((b) => b[l]).join(' '.repeat(GAP)));
  }
  for (const t of tiles.slice(4)) out.push(fit(runLine(t, { at }), width));
  return out.join('\n');
}

const defaultRunsDir = (env = process.env) => env.CHAIN_RUNS_DIR || join(env.ORBIT_MAIN || process.cwd(), '.orbit', 'chain');
const defaultStateDir = (env = process.env) => env.ORBIT_STATE_DIR || join(env.ORBIT_MAIN || process.cwd(), '.orbit');
const defaultSessionsDir = (env = process.env) => env.OPS_CLAUDE_SESSIONS || join(homedir(), '.claude', 'sessions');

export function browserRows(runs, options = {}) {
  return observe(runs, { ...options, all: true }).map(t => `${t.run}\t${runLine(t, options)}`).join('\n') || '__empty__\tNo chain run has been initialised yet.';
}

export function browserDetail(runs, id, options = {}) {
  const run = runs.find(r => r.run === id);
  if (!run) return id === '__empty__' ? 'No chain run has been initialised yet.' : `Run ${id} is no longer available. Refresh to select another run.`;
  const state = observe([run], { ...options, all: true })[0];
  return [runLine(state, options), '', ...run.events.map(e => eventLine(e))].join('\n');
}

if (isMain) {
  let v, positionals;
  try {
    ({ values: v, positionals } = parseArgs({ allowPositionals: true, options: {
      runs: { type: 'string' }, tiles: { type: 'boolean' }, width: { type: 'string' }, 'count-file': { type: 'string' },
      rows: { type: 'boolean' }, detail: { type: 'string' },
    } }));
  } catch (e) {
    process.stderr.write(`chain_watch: ${e.message}\nusage: chain_watch.mjs [--runs <dir>] [<run-id>] | --tiles [--width N] [--count-file F]\n`);
    process.exit(2);
  }
  ensureProjectEnv(process.env.ORBIT_MAIN);
  try { useMergeLock(await loadAdapter()); } catch { useMergeLock(); }   // an unloadable adapter: no lock badge
  const runs = readRuns(v.runs ?? defaultRunsDir());
  if (v.rows || v.detail) {
    console.log(v.rows ? browserRows(runs) : browserDetail(runs, v.detail));
    process.exit(0);
  }
  if (v.tiles) {
    const at = Date.now();
    const tiles = observe(runs, { at, sessions: defaultSessionsDir(), stateDir: defaultStateDir() });
    if (v['count-file']) {
      const { live, needs } = counts(tiles);
      writeFileSync(v['count-file'], `${live} ${needs}\n`);
    }
    const panel = renderPanel(tiles, { width: Math.max(20, Number(v.width) || Number(process.env.FZF_PREVIEW_COLUMNS) || 80), at });
    if (panel) process.stdout.write(`${panel}\n\n`);
    process.exit(0);
  }
  const run = positionals[0] ? runs.find((r) => r.run === positionals[0])
    : runs.find((r) => isLive(r.events, { wallClockHours: r.wallClockHours, run: r.runJson, runId: r.run, programEntries: r.programEntries })) ?? runs[0];
  if (!run) {
    process.stderr.write(positionals[0] ? `chain_watch: no run ${positionals[0]}\n` : 'chain_watch: no chain run has been initialised yet\n');
    process.exit(1);
  }
  process.stdout.write(`chain ${run.run}${isLive(run.events, { wallClockHours: run.wallClockHours, run: run.runJson, runId: run.run, programEntries: run.programEntries }) ? ' (live)' : ''}\n`);
  for (const e of run.events) process.stdout.write(`${eventLine(e)}\n`);
}
