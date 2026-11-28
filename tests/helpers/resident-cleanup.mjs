import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { spawnExited } from './child-status.mjs';

// A signal or caller exit is not an observation that its descendants are gone.
// Keep a real deadline, independent of request clocks mocked in resident tests.
export async function waitForResidentCleanup({ pids = [], groups = [], timeoutMs = 10_000 }) {
  const targets = [...pids.map(pid => [`PID ${pid}`, pid]), ...groups.map(pid => [`process group ${pid}`, -pid])];
  const deadline = performance.now() + timeoutMs;
  for (;;) {
    const present = targets.filter(([, pid]) => {
      try { process.kill(pid, 0); return true; }
      catch (error) {
        if (error.code === 'ESRCH') return false;
        if (error.code === 'EPERM') return true; // Includes zombie-only groups on macOS.
        throw error;
      }
    });
    if (!present.length) return;
    const remaining = deadline - performance.now();
    assert.ok(remaining > 0, `resident cleanup timed out after ${timeoutMs} ms: ${present.map(([label]) => label).join(', ')} still exists`);
    await sleep(Math.min(10, remaining));
  }
}

async function bounded(promise, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out waiting for ${label}`)), 10_000);
    })]);
  } finally { clearTimeout(timer); }
}

// Python deliberately postpones waitpid. SIGKILL really terminates its child,
// but kill(pid, 0) still sees the zombie until the test releases the reaper.
export async function heldResidentChild(t, { cwd, env }) {
  const reaper = spawn('python3', ['-u', '-c', `
import subprocess, sys
child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'],
    start_new_session=True, stdin=subprocess.DEVNULL,
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    print(child.pid, flush=True)
    sys.stdin.readline()
finally:
    child.kill()
    child.wait()
`], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = once(reaper, 'close');
  let pid, stderr = '';
  reaper.stderr.on('data', data => { stderr += data; });
  const release = () => {
    if (!reaper.stdin.writableEnded) reaper.stdin.end('\n');
  };
  t.after(async () => {
    // Release the reaper even if a group signal fails (macOS reports EPERM for
    // a zombie-only group). Its finally block kills and reaps the owned child.
    try { if (pid) process.kill(-pid, 'SIGKILL'); }
    catch (error) { if (!['ESRCH', 'EPERM'].includes(error.code)) throw error; }
    finally { release(); }
    assert.deepEqual(await bounded(closed, 'fixture reaper teardown'), [0, null], stderr);
    if (pid) {
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
      assert.throws(() => process.kill(-pid, 0), { code: 'ESRCH' });
    }
  });
  const [data] = await bounded(once(reaper.stdout, 'data'), 'fixture child PID');
  pid = Number(String(data).trim());
  assert.ok(Number.isSafeInteger(pid) && pid > 0, stderr);
  return { pid, release };
}

export async function delayedResidentCleanup(t, f) {
  const { pid, release } = await heldResidentChild(t, { cwd: f.root, env: f.env });
  const caller = spawnExited(process.execPath, ['-e', `process.kill(-${pid}, 'SIGKILL')`], {
    cwd: f.root, env: f.env, encoding: 'utf8', timeout: 10_000,
  });
  assert.equal(caller.status, 0, caller.stderr);
  // The caller has exited successfully; neither PID nor group is gone yet.
  assert.equal(process.kill(pid, 0), true);
  try { assert.equal(process.kill(-pid, 0), true); }
  catch (error) { assert.equal(error.code, 'EPERM'); }
  const timer = setTimeout(release, 1200);   // clock-allow: a late release stands in for delayed reaping; the 10 s wait below must outlast it, and load only lengthens the wait it tolerates
  t.after(() => clearTimeout(timer));
  await waitForResidentCleanup({ pids: [pid], groups: [pid] });
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  assert.throws(() => process.kill(-pid, 0), { code: 'ESRCH' });
}
