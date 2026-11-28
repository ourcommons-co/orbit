#!/usr/bin/env node
// Interactive supervisors use the same detached-group protection as headless workers.
import { releaseStartup } from './activation-entry.mjs';
import { spawnFrozen, lifetimeUpdateFreeze } from './run-update-freeze.mjs';
const [reason, command, ...args] = process.argv.slice(2);
if (!reason || !command) throw new Error('usage: run-update-freeze-cli.mjs <reason> <command> [args]');
const freeze = lifetimeUpdateFreeze(reason);
releaseStartup();
try {
  const child = spawnFrozen(command, args, { stdio: 'inherit' }, reason);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => {
    try { process.kill(-child.pid, signal); } catch { /* exited */ }
  });
  process.exitCode = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', code => resolve(code ?? 1));
  });
} finally { freeze.release(); }
