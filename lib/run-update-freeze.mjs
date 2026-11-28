// Lifetime protection is distinct from the short activation/publication lock.
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { acquireActivation } from './update-gate.mjs';
import { groupHolder, liftFreeze, processHolder, setFreeze } from './freeze.mjs';
import { withLock } from '../plugin/lib/state.mjs';

// Program state transitions can publish held workers and waiters. Take activation
// before that state lock, never from inside it with another starter waiting on state.
export function withUpdatePublicationLock(file, fn) {
  const release = acquireActivation();
  try { return withLock(file, fn); } finally { release(); }
}

export function holdUpdateFreeze(reason, { home = homedir(), env = process.env, pid = process.pid, group = false } = {}) {
  const release = acquireActivation({ home, env });
  try {
    const observed = processHolder(pid);
    if (observed.state !== 'alive' && !(group && observed.state === 'dead')) throw new Error('cannot protect unreadable or dead worker');
    const holder = { pid, started_at: observed.started_at ?? new Date().toISOString(), ...(group ? { pgid: pid } : {}) };
    const record = setFreeze({ home, env, scope: 'update', owner: 'agent', reason, holder, holder_bound: true });
    return { record,
      // Only the owning live process can explicitly release. Worker records lapse by group death.
      release() { return liftFreeze({ home, id: record.id, owner: 'agent', holder }); },
    };
  } finally { release(); }
}

/** Spawn and register as one activation transaction. A killed publisher leaves the activation
 * lock abandoned, so an unpublished child never becomes invisible to UPDATE. */
export function spawnFrozen(command, args, options = {}, reason = 'run worker') {
  const { activationEnv = options.env ?? process.env, ...spawnOptions } = options;
  const env = spawnOptions.env ?? process.env, home = activationEnv.HOME ?? homedir();
  // A monitor deliberately clears its inherited token to wait for publication. Its publisher
  // still nests under this process's lease; do not overwrite the child's chosen environment.
  const gateEnv = { ...activationEnv };
  const release = acquireActivation({ home, env: gateEnv });
  let child;
  try {
    const childEnv = { ...env, ...(env.ORBIT_ACTIVATION_TOKEN === '' ? {} : { ORBIT_ACTIVATION_TOKEN: gateEnv.ORBIT_ACTIVATION_TOKEN }) };
    child = spawn(command, args, { ...spawnOptions, env: childEnv, detached: true });
    if (child.pid) {
      const observed = processHolder(child.pid);
      // A short command may already have exited; its orphan group still requires protection.
      if (observed.state !== 'alive') {
        if (observed.state !== 'dead') throw new Error('cannot identify worker group for update freeze');
        if (groupHolder({ pid: child.pid, pgid: child.pid, started_at: new Date().toISOString() }).state !== 'dead') {
          holdUpdateFreeze(reason, { home, env: gateEnv, pid: child.pid, group: true });
        }
      } else holdUpdateFreeze(reason, { home, env: gateEnv, pid: child.pid, group: true });
    }
    return child;
  } catch (e) {
    if (child?.pid) try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
    throw e;
  } finally { release(); }
}

/** Drain policy may call boundary only after its workers settle. The callback must finish
 * before any new work starts; reacquisition uses the same activation gate as UPDATE. */
export function lifetimeUpdateFreeze(reason, options = {}) {
  let held = holdUpdateFreeze(reason, options);
  return {
    release() { if (held) { held.release(); held = null; } },
    async boundary(callback) {
      this.release();
      try { return await callback(); }
      finally { held = holdUpdateFreeze(reason, options); }
    },
  };
}
