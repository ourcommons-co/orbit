// A detached process whose pid becomes the CLI's pid only after the publication commits.
import { launchContext } from '../lib/router/launch-log.mjs';
import { spawnFrozen as spawn } from '../lib/run-update-freeze.mjs';
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function heldProcess({ command = 'claude', args, cwd, env = {}, dir, log }) {
  const workerEnv = { ...process.env, ...env };
  delete workerEnv.ORBIT_SESSION_ROLE;
  const context = launchContext(cwd);
  if (command === 'claude' && context.mode !== 'fixed' && context.config.router?.policy) {
    const index = args.indexOf('--model');
    const input = { dir: cwd, run: workerEnv.CHAIN_SESSION_ID, role: 'coordinate', readOnly: false,
      fixed: { harness: command, model: index < 0 ? null : args[index + 1], effort: null }, args,
      ownModel: args.includes('--resume'), summary: 'Authorized unattended program coordination', scope: [cwd] };
    command = process.execPath;
    args = [path.join(import.meta.dirname, '../lib/router/unattended.mjs'), 'launch', JSON.stringify(input)];
  }
  const folder = mkdtempSync(path.join(dir, '.launch-'));
  const hold = path.join(folder, 'hold');
  writeFileSync(hold, 'held\n');
  const fd = openSync(log, 'a', 0o600);
  let child;
  try {
    child = spawn('bash', ['-c', 'for ((i=0;i<300;i++)); do [ -e "$1" ] || { shift; exec "$@"; }; sleep 0.1; done; exit 1', 'held-process', hold, command, ...args], {
      cwd, env: workerEnv, detached: true, stdio: ['ignore', fd, fd],
    });
  } finally { closeSync(fd); }
  // Avoid an unhandled asynchronous spawn error after a caller has published a failed pid.
  child.on('error', () => {});
  if (!child.pid) { rmSync(folder, { recursive: true, force: true }); throw new Error('held process failed to spawn'); }
  child.unref();
  return { pid: child.pid,
    release() { rmSync(folder, { recursive: true, force: true }); },
    cancel() {
      // Kill the held shell and its sleep child before removing the hold file.
      try { process.kill(-child.pid, 'SIGKILL'); } catch {}
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
