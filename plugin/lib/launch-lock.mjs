#!/usr/bin/env node
// Shared by the chain and Ops: never steal a lock, including after a launcher crash.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireActivation } from '../../lib/update-gate.mjs';
import { acquireStateLock } from './state.mjs';

export function acquireLaunchLock(runs, options = {}) {
  const activation = acquireActivation();
  try {
    const release = acquireStateLock(path.join(runs, 'launch.lock'), { retries: 4800, delayMs: 25, ...options });
    return () => { try { release(); } finally { activation(); } };
  } catch (e) { activation(); throw e; }
}

// fd 3 lets a launcher release at publication, before its guard watch. An ordinary command
// holds the lock until exit. The command cannot outlive the lock on a failed spawn.
export async function lockedCommand(runs, command, args, { published = () => {} } = {}) {
  const release = acquireLaunchLock(runs);
  let released = false;
  const done = () => { if (!released) { released = true; release(); published(); } };
  try {
    const child = spawn(command, args, { stdio: ['inherit', 'inherit', 'inherit', 'pipe'] });
    child.stdio[3].once('data', done);
    return await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', code => resolve(code ?? 1));
    });
  } finally { done(); }
}

async function main() {
  try {
    const [runs, mode, ...args] = process.argv.slice(2);
    if (mode === '--sync') {
      const { syncMain } = await import('../../chain/start.mjs');
      const release = acquireLaunchLock(runs);
      try {
        const result = syncMain({ main: args[0], base: args[1] });
        if (result.block.length) { console.error(result.block.map(b => b.code === 'main-dirty' ? `the main checkout has uncommitted changes (${b.detail})` : b.detail).join('; ')); process.exitCode = 1; }
        else if (result.fastForwarded) console.log(`pulled ${result.behind} commit(s) into the main checkout first`);
      } finally { release(); }
    } else if (mode === '--' && args.length) process.exitCode = await lockedCommand(runs, args[0], args.slice(1));
    else { console.error('usage: launch-lock.mjs <runs> -- <command> [args] | --sync <main> <base>'); process.exitCode = 2; }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
