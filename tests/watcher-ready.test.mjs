// Watcher fixture readiness has a startup budget, reports dead children and stays bounded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitForWatcherReady } from './helpers/watcher-ready.mjs';

function fixture(t, code) {
  const base = mkdtempSync(join(tmpdir(), 'watcher-ready-'));
  const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', d => { stderr += d; });
  const closed = once(child, 'close');
  t.after(async () => {
    child.kill();
    await closed;
    rmSync(base, { recursive: true, force: true });
  });
  return { child, file: join(base, 'ready'), stderr: () => stderr, closed };
}

for (const alreadyExited of [false, true]) {
  test(`watcher readiness reports ${alreadyExited ? 'an already-exited child' : 'a child exiting during polling'} with its code and stderr`, { timeout: 5000 }, async t => {
    const f = fixture(t, "process.stderr.write('startup failed'); process.exit(7);");
    if (alreadyExited) await f.closed;
    await assert.rejects(waitForWatcherReady(f), /watcher exited before readiness: code=7 signal=none; startup failed/);
  });
}

test('watcher readiness times out when a live child never publishes its marker', async t => {
  const f = fixture(t, 'setInterval(() => {}, 1000);');
  await assert.rejects(waitForWatcherReady({ ...f, timeoutMs: 60 }), /watcher readiness timed out after 60 ms; child still running/);
  assert.equal(f.child.exitCode, null);
  assert.equal(f.child.signalCode, null);
});
