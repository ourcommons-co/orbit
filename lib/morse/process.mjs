// Process identity follows Orbit's PID + process-birth convention. Progress is the host's journal heartbeat
// (host.mjs heartbeat, recorded at the start of each tick); a running reasoning turn extends it to its own deadline.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const HOST_EXIT = 'host-exit.json';

export function hostExit(dir) {
  try { return JSON.parse(readFileSync(join(dir, HOST_EXIT), 'utf8')); } catch { return null; }
}

export function processBirth(pid) {
  if (!Number.isInteger(pid) || pid < 1) return null;
  const r = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', timeout: 1500, env: { ...process.env, TZ: 'UTC', LC_ALL: 'C' } });
  if (r.error || ![0, 1].includes(r.status)) throw new Error('Could not inspect process identity');
  return r.status === 0 ? r.stdout.trim() || null : null;
}

/** Older hosts recorded only their pid. An inspection failure leaves ownership unknown. */
export function hostProcessAlive(host, birth = processBirth) {
  if (host?.state !== 'running') return false;
  try {
    const current = birth(host.pid);
    return Boolean(current && (!host.identity || current === host.identity));
  } catch { return null; }
}

/** Project a matching exit onto a reader's copy only after the original process is known to have gone. */
export function applyHostExit(state, note, processAlive) {
  const h = state?.host;
  if (h?.state !== 'running' || processAlive !== false || note?.code !== 'version' || note.generation !== h.generation
    || note.pid !== h.pid || note.identity !== h.identity || !Number.isFinite(Date.parse(note.at)) || typeof note.reason !== 'string' || !note.reason) return state;
  return { ...state, host: { ...h, state: 'stopped', stopped: note.at, reason: note.reason, exitCode: note.code } };
}

export function stateWithHostExit(dir, state) {
  const note = state?.host.state === 'running' && hostExit(dir);
  return note ? applyHostExit(state, note, hostProcessAlive(state.host)) : state;
}

export function hostHealth(dir, state, { birth = processBirth, now = Date.now() } = {}) {
  if (!state) return { label: 'Stopped', reason: null };
  const h = state.host;
  if (h.state !== 'running') return { label: 'Stopped', reason: h.reason };
  let identity;
  try { identity = birth(h.pid); } catch { return { label: 'Status unavailable', reason: 'Could not inspect the host process' }; }
  if (!identity || (h.identity && identity !== h.identity)) {
    const stopped = applyHostExit(state, hostExit(dir), false);
    return { label: 'Stopped', reason: stopped.host.reason ?? (identity ? 'The recorded PID belongs to a different process' : 'The recorded host process has exited') };
  }
  if (!h.identity) return { label: 'Status unavailable', reason: 'Legacy foreground host: process ownership is unverified; stop it in its original terminal before restarting' };
  const interval = Number(h.interval) > 0 ? Number(h.interval) : 30;
  const beat = Date.parse(h.beat ?? h.started);
  if (!Number.isFinite(beat)) return { label: 'Status unavailable', reason: 'Host progress could not be read' };
  const active = Object.values(state.turns ?? {}).filter(t => t.state === 'running' && t.generation === h.generation);
  const deadline = Math.max(beat + Math.max(2 * interval * 1000, 15_000), ...active.map(t => Date.parse(t.deadline) + 15_000));
  return { label: now <= deadline ? 'Running' : 'Unresponsive', reason: now <= deadline ? null : 'Host progress is overdue' };
}
