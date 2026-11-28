// admission.mjs: the launch admission Morse and `orbit drain` share (docs/MORSE.md, "Launches"). Both launch through
// `orbit dispatch <id> --headless`, and a launcher that names itself (ORBIT_ADMISSION_BY) is admitted under one lock in
// the project's dispatch folder: a task with a live headless run is refused, and every live headless run in the project,
// whoever launched it, counts against the launcher's ceiling (ORBIT_ADMISSION_CEILING). The run folder written under the
// lock is what the next launcher counts, so two launchers racing for one task start it once. An operator's own dispatch,
// which names no launcher, is admitted as before. A Morse wake of an exited run's Codex session (lib/morse/wake.mjs) is
// a worker too: while its process lives, the run counts as live again. Spec: tests/morse-admission.test.mjs,
// tests/morse-host.test.mjs.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { acquireHeldLock } from '../../plugin/lib/state.mjs';

export const LOCK = '.admission.lock';
/** A wake's record in its run folder: wake.json (the host's, as it starts the wake) and wake-exit.json (the wake's own end). */
export const WAKE = 'wake.json', WAKE_EXIT = 'wake-exit.json';

/**
 * pid's command line, null when no process has it, undefined when ps cannot say for a live pid: the dispatch's own probe
 * (ops/dispatch_headless.mjs commandOf), so a reused pid is not a live run.
 */
export function commandOf(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  const r = spawnSync('ps', ['-ww', '-o', 'args=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8' } });
  if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  try { process.kill(pid, 0); return undefined; } catch (e) { return e.code === 'EPERM' ? undefined : null; }
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
// Whether pid is a process of the run folder `dir`: its command names the folder, or ps cannot read a live pid.
const runsIn = (pid, dir, probe) => { const command = probe(pid); return command === undefined || (typeof command === 'string' && command.includes(dir)); };

/**
 * The headless runs under a dispatch folder that may still be running: [{ id, task, pid, started }]. As the dispatch
 * judges a run (ops/dispatch_headless.mjs runState): over once exit.json or final.md exists, or its pid is gone or runs
 * a command that does not name the run folder; live when ps cannot read it. A run with no pid is a launch whose spawn
 * failed: the admission lock is held until the pid is written, so no other launcher sees one mid-launch. An exited run
 * whose wake is live (liveWake) is live again, with the wake's pid and number (`wake`).
 */
export function liveRuns(root, { probe = commandOf } = {}) {
  let names;
  try { names = readdirSync(root); } catch { return []; }
  return names.flatMap((name) => {
    const dir = join(root, name);
    const run = readJson(join(dir, 'run.json'));
    if (!run || run.id !== name || typeof run.task !== 'string') return [];
    if (existsSync(join(dir, 'exit.json')) || existsSync(join(dir, 'final.md'))) {
      const wake = liveWake(dir, { probe });
      return wake ? [{ id: run.id, task: run.task, pid: wake.pid, started: wake.started ?? null, wake: wake.n }] : [];
    }
    if (!Number.isInteger(run.pid)) return [];
    return runsIn(run.pid, dir, probe) ? [{ id: run.id, task: run.task, pid: run.pid, started: run.started ?? null }] : [];
  });
}

/**
 * A run folder's wake while it may still be running, or null: wake.json names it, no wake-exit.json of the same wake
 * says it ended, and its pid runs a command naming the run folder (live when ps cannot read it), as a run is judged. A
 * wake with no pid is one the host is starting under the admission lock, or whose spawn failed.
 */
export function liveWake(dir, { probe = commandOf } = {}) {
  const wake = readJson(join(dir, WAKE));
  if (!wake || !Number.isInteger(wake.pid) || readJson(join(dir, WAKE_EXIT))?.n === wake.n) return null;
  return runsIn(wake.pid, dir, probe) ? wake : null;
}

/** Why a launch of `task` may not start now, or null. `ceiling` null counts nothing against a cap. */
export function admissionProblem({ task, root, ceiling = null, probe = commandOf }) {
  const live = liveRuns(root, { probe });
  const same = live.find((r) => r.task === task);
  if (same) return `${task} already has a live headless run (${same.id})`;
  if (ceiling !== null && live.length >= ceiling) return `${live.length} headless runs are live in this project: the ceiling is ${ceiling}`;
  return null;
}

/**
 * The admission for one launch from its environment: { release } to hold until the run folder is written, or a throw with
 * the refusal. A launch whose environment names no launcher is not checked, and release does nothing.
 */
export function admit({ task, root, env = process.env, probe = commandOf }) {
  if (!env.ORBIT_ADMISSION_BY) return { release: () => {}, checked: false };
  const ceiling = env.ORBIT_ADMISSION_CEILING ? Number(env.ORBIT_ADMISSION_CEILING) : null;
  if (ceiling !== null && !(Number.isInteger(ceiling) && ceiling > 0)) throw new Error(`ORBIT_ADMISSION_CEILING must be a whole number above 0, not ${env.ORBIT_ADMISSION_CEILING}`);
  const release = acquireHeldLock(join(root, LOCK), { waitMs: 15_000 });
  try {
    const problem = admissionProblem({ task, root, ceiling, probe });
    if (problem) throw new Error(`admission refused for ${env.ORBIT_ADMISSION_BY}: ${problem}`);
  } catch (e) { release(); throw e; }
  let held = true;
  return { release: () => { if (held) { held = false; release(); } }, checked: true };
}
