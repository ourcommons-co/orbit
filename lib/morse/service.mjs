// Background launch is owned by Orbit; closing an observer never signals the host or a worker.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { withHeldLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { load } from './store.mjs';
import { grantProblem } from './grant.mjs';
import { stopHost } from './host.mjs';
import { hostHealth, processBirth } from './process.mjs';

const launchPath = dir => join(dir, 'host-launch.json');
const readLaunch = dir => { try { return JSON.parse(readFileSync(launchPath(dir), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
export function authorizedHost(dir, key) { const launch = readLaunch(dir); return Boolean(key && !launch?.cancelled && launch?.key === key && launch.pid === process.pid && processBirth(process.pid) === launch.identity); }

export async function startBackground(main, dir, { env = process.env, launch = spawn, now = Date.now, timeout = 15_000, pause = sleep } = {}) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const attachOrLaunch = () => withHeldLock(join(dir, 'start.lock'), () => {
    const state = load(dir).state;
    const problem = grantProblem(state);
    if (problem) throw new Error(problem);
    const health = hostHealth(dir, state);
    if (state.host.state === 'running' && health.label !== 'Stopped') return { attached: true, pid: state.host.pid, health: health.label, reason: health.reason, ready: health.label === 'Running' };
    const prior = readLaunch(dir);
    if (prior?.identity && processBirth(prior.pid) === prior.identity) {
      if (prior.cancelled || (state.host.state !== 'running' && state.host.pid === prior.pid && state.host.identity === prior.identity)) {
        return { stopped: true, pid: prior.pid, identity: prior.identity };
      }
      return { attached: true, pid: prior.pid, ready: false };
    }
    const key = randomUUID();
    const fd = openSync(join(dir, 'host.log'), 'a', 0o600);
    let child;
    try {
      child = launch(process.execPath, [fileURLToPath(new URL('../../ops/morse.mjs', import.meta.url)), 'run', '--owned-host'],
        { cwd: main, detached: true, env: { ...env, ORBIT_MORSE_DIR: dir, ORBIT_MORSE_HOST_KEY: key }, stdio: ['ignore', fd, fd] });
    } finally { closeSync(fd); }
    if (!child.pid) throw new Error('Morse could not start; inspect host.log and retry');
    const identity = processBirth(child.pid);
    writeAtomic(launchPath(dir), JSON.stringify({ key, pid: child.pid, identity, at: now() }) + '\n');
    child.on('error', () => {});
    child.unref();
    return { attached: false, pid: child.pid };
  });
  const exitDeadline = now() + timeout;
  let receipt = attachOrLaunch();
  while (receipt.stopped) {
    while (processBirth(receipt.pid) === receipt.identity) {
      const remaining = exitDeadline - now();
      if (remaining <= 0) throw new Error(`Stopped Morse host (pid ${receipt.pid}) is still finishing its last tick after the stop. A reasoning turn can take up to five minutes. Start again once it has exited.`);
      await pause(Math.min(100, remaining));
    }
    // Another start may have launched the replacement while we waited outside start.lock.
    receipt = attachOrLaunch();
  }
  if (receipt.attached && receipt.health) return receipt;
  const host = `Morse host (pid ${receipt.pid}) launched by ${receipt.attached ? 'another start' : 'this start'}`;
  const deadline = now() + timeout;
  while (now() < deadline) {
    const state = load(dir).state;
    if (state.host.pid === receipt.pid && hostHealth(dir, state).label === 'Running') return { ...receipt, ready: true, health: 'Running' };
    if (!processBirth(receipt.pid)) throw new Error(`${host} exited before acknowledging readiness. Its output is in host.log. The configuration and grant are saved.`);
    await pause(100);
  }
  throw new Error(`${host} has not acknowledged readiness. Its output is in host.log. The configuration and grant are saved. Start again to attach or retry after it exits.`);
}

export function stopBackground(dir, reason = 'Stopped by the operator') {
  // Order stop against publication: a launch already being spawned cannot publish its key after we return.
  return withHeldLock(join(dir, 'start.lock'), () => {
    const launch = readLaunch(dir);
    // Revoke before taking the journal lock. Registration rechecks under that lock: it either precedes
    // stopHost's fence, or sees the revocation and cannot emit host.started, even if it already passed the CLI check.
    if (launch) writeAtomic(launchPath(dir), JSON.stringify({ ...launch, cancelled: true }) + '\n');
    const result = stopHost(dir, { reason });
    if (launch?.identity && processBirth(launch.pid) === launch.identity) {
      try { process.kill(launch.pid, 'SIGTERM'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
    }
    return result;
  });
}
