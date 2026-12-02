// Shared read-only process facts for dispatch status and the lane-outcome reader.
import { spawnSync } from 'node:child_process';

export const SILENT_MINUTES = 20;

/** pid's command line; null when no process has it; undefined when ps cannot say (fails or prints nothing) and the pid lives. */
export function commandOf(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  // In UTF-8, ps prints the run folder's own bytes; in C it escapes a non-ASCII path, which then names no run.
  // macOS has always shipped en_US.UTF-8, and only recent releases C.UTF-8.
  const utf8 = process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8';
  const r = spawnSync('ps', ['-ww', '-o', 'args=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: utf8 } });
  if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  try { process.kill(pid, 0); return undefined; } catch (e) { return e.code === 'EPERM' ? undefined : null; }
}

/**
 * One run's state, from its folder and a probe of its pid (command: pid's command line, null when no process has
 * it, undefined when ps cannot read a live one). Exited once exit.json or final.md exists; crashed when neither does
 * and its pid is gone or now runs a command that does not name the run folder (a reused pid): the monitor died before
 * it recorded an end; unknown while its pid cannot be read; else silent when nothing in the folder changed for
 * silentMs (including native Mirror session activity); else running.
 */
export function runState({ dir, run, files, command, now = Date.now(), silentMs = SILENT_MINUTES * 60_000 }) {
  const exit = files.exit;
  const base = {
    id: run?.id ?? dir.split('/').pop(), task: run?.task ?? null, provider: run?.provider ?? null, worktree: run?.worktree ?? null,
    session: run?.session ?? null, started: run?.started ?? null, pid: run?.pid ?? null, log: dir, exit_code: exit?.code ?? null,
    last_activity: files.last ? new Date(files.last).toISOString() : null,
    ...(run?.brief_digest ? { brief_digest: run.brief_digest } : {}),
    ...(run?.launched ? { launched: run.launched } : {}),
  };
  if (exit || files.final) return { ...base, state: 'exited' };
  if (command === undefined) return { ...base, state: 'unknown' };
  if (!command || !command.includes(dir)) return { ...base, state: 'crashed' };
  const quiet = now - (files.last ?? now);
  if (quiet >= silentMs) return { ...base, state: 'silent', silent_minutes: Math.floor(quiet / 60_000) };
  return { ...base, state: 'running' };
}

