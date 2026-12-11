// drain-tripwires.mjs: the mid-run tripwires (lib/tripwires.mjs) as drain applies them to its live runs, once a tick
// (BF-MXIY5XVM0I19). Before this module nothing at runtime called evaluateTripwires, so the drain view, PM snapshot and
// health scorecard counted tripwire fires and quarantined tasks that could never happen.
//
// What is evaluated, from signals drain already has each tick:
//   - silent_or_wedged: the run's last activity (listRuns' last_activity) is older than the silence limit. Reported once
//     per run, never stopped: a long tool call writes nothing until it returns.
//   - protected_scope_escape: the run's worktree (its branch's commits and uncommitted changes) touches a protected path
//     outside the task's declared effects.writes: the high-severity globs (lib/task-readiness.mjs) and the paths no
//     unattended worker may change (lib/safety-wrapper.mjs PROTECTED_WORKER_PATHS, .orbit/config.json among them).
//     The run is sent SIGTERM and its task quarantined, so neither a continuation nor a dependent launches on it.
// Not evaluated, because no live signal reaches drain yet: repeated_failure, high_churn_no_progress and
// token_velocity_exceeded. docs/DRAIN.md, "Tripwires", says so.
import { evaluateTripwires, DEFAULT_TRIPWIRE_CONFIG } from './tripwires.mjs';
import { guardProtectedPaths } from './safety-wrapper.mjs';

/** Trips that stop the run and quarantine its task; any other trip is reported only. */
export const STOP_CODES = Object.freeze(new Set(['protected_scope_escape']));

/**
 * The trips for one live run. `touched` is what the worktree actually changed (never the declared writes), `writes` the
 * task's declared effects.writes. Returns [{ code, detail }], at most one per code.
 */
export function liveRunTrips({ run, touched = [], writes = [], now = Date.now(), silenceMs = DEFAULT_TRIPWIRE_CONFIG.silenceMs } = {}) {
  const declared = Array.isArray(writes) ? writes : [];
  const { trips } = evaluateTripwires({
    touchedFiles: touched, declaredWrites: declared, lastEventAt: run?.last_activity ?? null, pidAlive: true, now,
    config: { silenceMs },
  });
  // The worker-protected paths stop a run even where the task declares no writes, which evaluateTripwires' own scope
  // check needs before it can judge anything.
  const guard = guardProtectedPaths(touched, { allowed: declared });
  const escaped = trips.find((t) => t.code === 'protected_scope_escape');
  const extra = guard.blocked.filter((f) => !escaped || !escaped.detail.includes(f));
  if (extra.length) {
    if (escaped) escaped.detail += `, ${extra.join(', ')}`;
    else trips.push({ code: 'protected_scope_escape', detail: `unauthorized edit to protected path(s): ${extra.join(', ')}` });
  }
  return trips;
}

/**
 * One tick over every live attempt. `state` is the drain's persisted `{ fired: { [run]: [code] }, quarantined: { [task]: reason } }`
 * and is updated in place; a code is logged once per run. Seams: `touchedOf(attempt)` returns the worktree's changed
 * paths (or throws: that run's scope is skipped this tick, silence is still judged), `rowOf(task)` the task's backlog
 * row, `kill(pid)` stops a run. Returns `{ changed, trips: [{ task, run, code, detail, action }] }`.
 */
export function tickTripwires({ attempts = [], runs = new Map(), rowOf = () => null, touchedOf = () => [], state, now = Date.now(),
  silenceMs, kill = () => {}, log = () => {}, say = () => {} } = {}) {
  state.fired ??= {};
  state.quarantined ??= {};
  const out = [];
  let changed = false;
  for (const a of attempts) {
    if (a.outcome !== 'live' || !a.run) continue;
    const run = runs.get(a.run);
    if (!run || run.state === 'exited' || run.state === 'crashed') continue;
    const row = rowOf(a.task);
    let touched = [];
    try { touched = a.worktree ? touchedOf(a) : []; } catch { touched = []; }
    const writes = row?.spec?.effects?.writes ?? [];
    const trips = liveRunTrips({ run, touched, writes, now, ...(silenceMs ? { silenceMs } : {}) });
    const seen = new Set(state.fired[a.run] ?? []);
    for (const t of trips) {
      if (seen.has(t.code)) continue;
      const stop = STOP_CODES.has(t.code);
      const action = stop ? 'stopped' : 'reported';
      log('tripwire', { task: a.task, run: a.run, attempt: a.attempt ?? null, code: t.code, detail: t.detail, action });
      say(`tripwire ${t.code} on ${a.task} (${a.run}): ${t.detail}${stop ? '; run stopped, task quarantined' : ''}`);
      if (stop) {
        state.quarantined[a.task] = `tripwire ${t.code}: ${t.detail}`;
        if (Number.isInteger(run.pid) && run.pid > 0) {
          try { kill(run.pid); } catch (e) { log('run-stop-failed', { task: a.task, run: a.run, detail: e.message }); }
        }
      }
      seen.add(t.code);
      state.fired[a.run] = [...seen];
      out.push({ task: a.task, run: a.run, code: t.code, detail: t.detail, action });
      changed = true;
    }
  }
  return { changed, trips: out };
}

/** The quarantine map classify() takes, from the persisted state. */
export const quarantineMap = (state) => new Map(Object.entries(state?.quarantined ?? {}));

