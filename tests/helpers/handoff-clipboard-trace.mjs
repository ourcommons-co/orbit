// Test-only preload for handoff-save: retain the real clipboard subprocess result
// so a missing copy distinguishes timeout, launch failure and nonzero exit. This
// forwards arguments and options unchanged; it does not control the deadline.
import children from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const original = children.spawnSync;
children.spawnSync = function (command, ...rest) {
  const started = performance.now();
  const result = original.call(this, command, ...rest);
  if (['pbcopy', 'wl-copy', 'xclip'].includes(command)) {
    const [args, options] = rest;
    appendFileSync(process.env.ORBIT_TEST_CLIPBOARD_TRACE, JSON.stringify({
      command, args, pid: process.pid, started_ms: started, elapsed_ms: performance.now() - started,
      timeout: options?.timeout ?? null, status: result.status, signal: result.signal,
      error: result.error?.code ?? null,
    }) + '\n');
  }
  return result;
};
syncBuiltinESMExports();
