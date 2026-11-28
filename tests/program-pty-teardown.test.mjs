import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { programFixture } from './helpers/program-fixture.mjs';
import { NO_SIBLING_PTY, shellQuote as q } from './helpers/sibling-producer-fixture.mjs';
import { spawnExited, exited as childExited } from './helpers/child-status.mjs';

const helpers = new URL('./helpers/', import.meta.url).pathname;
const alive = pid => {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
function sessionProcesses(sid) {
  const r = spawnExited('python3', ['-c', `import os, sys
sys.path.insert(0, sys.argv[2])
from ps_probe import read_ps
reading = read_ps(None, executable='/bin/ps')
assert reading['state'] == 'alive', reading['detail']
for row in reading['rows']:
    try:
        if os.getsid(int(row['pid'])) == int(sys.argv[1]): print(row['pid'])
    except ProcessLookupError: pass
`, String(sid), helpers], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim().split(/\s+/).filter(Boolean).map(Number);
}
function until(predicate, message) {
  const deadline = Date.now() + 5000;
  while (!predicate() && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  assert.ok(predicate(), message);
}

for (const driver of ['refresh', 'scroll']) {
  for (const mode of ['Escape', 'forced timeout', 'caller timeout', ...(driver === 'refresh' ? ['failed ownership query'] : [])]) {
    test(`program ${driver} PTY teardown: contains a separate preview group after ${mode}`, { skip: NO_SIBLING_PTY }, async t => {
      const outerTimeout = mode === 'caller timeout' || mode === 'failed ownership query';
      const control = mkdtempSync(join(tmpdir(), 'program-pty-control-'));
      const identity = join(control, 'identity'), release = join(control, 'release'), writing = join(control, 'writing');
      const trace = join(control, 'trace'), writer = join(control, 'writer.py');
      const hooks = [];
      let p, owned;
      const sentinel = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
      const sentinelClosed = once(sentinel, 'close');
      await once(sentinel, 'spawn');
      t.after(async () => {
        // Contain even the deliberately failing run against the parent revision.
        if (!owned && existsSync(identity)) owned = JSON.parse(readFileSync(identity, 'utf8')); // safety-allow: the writer publishes identity whole by os.replace
        if (owned) for (const pid of sessionProcesses(owned.sid)) {
          try { process.kill(pid, 'SIGKILL'); }
          catch (error) { if (!['ESRCH', 'EPERM'].includes(error.code)) throw error; }
        }
        sentinel.kill();
        await sentinelClosed;
        if (owned) for (let i = 0; i < 100 && alive(owned.pid); i++) await sleep(20);
        if (p) rmSync(p.root, { recursive: true, force: true });
        rmSync(control, { recursive: true, force: true });
      });
      // Use the same owner and driver entry points as ops-program-refresh/watch.
      // Capture its actual after-hook so absence can be asserted at its return.
      p = await programFixture({ after: fn => hooks.push(fn) });
      writeFileSync(writer, `import json, os, signal, sys, time
${outerTimeout ? '# Outlast fzf cancellation too: a preview child with its own group in this session.\nos.setpgid(0, 0)' : ''}
signal.signal(signal.SIGHUP, signal.SIG_IGN)
signal.signal(signal.SIGTERM, ${mode === 'Escape' ? 'lambda *_: sys.exit(0)' : 'signal.SIG_IGN'})
# Direct previews use fzf's group; the caller-timeout child uses its own group.
with open(${JSON.stringify(identity)} + '.next', 'w') as f:
    json.dump({'pid': os.getpid(), 'ppid': os.getppid(), 'pgid': os.getpgrp(), 'sid': os.getsid(0)}, f)
os.replace(${JSON.stringify(identity)} + '.next', ${JSON.stringify(identity)})
with open(${JSON.stringify(trace)}, 'w') as f:
    f.write(json.dumps({'event': 'started', 'generation': 1}) + '\\n')
while not os.path.exists(${JSON.stringify(release)}): time.sleep(0.005)
while True:
    try:
        os.makedirs(sys.argv[1], exist_ok=True)
        with open(os.path.join(sys.argv[1], 'late-write'), 'w') as f: f.write('late preview')
        with open(${JSON.stringify(writing)}, 'w') as f: f.write('writing')
    except FileNotFoundError: pass
    time.sleep(0.002)
`);
      const script = `print INITIAL | command fzf --preview=${q(`python3 ${q(writer)} ${q(p.root)}${outerTimeout ? ' & wait' : ''}`)} ${mode === 'Escape' ? '' : '--bind=esc:ignore'}
        print PICKER_RETURNED`;
      const args = driver === 'refresh' ? [JSON.stringify({ script, scenario: 'tracked-escape', trace, log: join(control, 'churn') })] : [script];
      const r = spawnSync('python3', [join(helpers, `program-${driver}-pty.py`), ...args], {
        cwd: p.root, env: { ...p.env, TERM: 'xterm-256color', SHELL: '/bin/sh',
          FZF_DEFAULT_OPTS: '', FZF_DEFAULT_OPTS_FILE: '', SCROLL_SELECTED: p.id },
        encoding: 'utf8', timeout: outerTimeout ? 3000 : 20_000,
      });
      if (!outerTimeout) childExited(r);
      owned = JSON.parse(readFileSync(identity, 'utf8'));
      assert.notEqual(owned.pgid, owned.sid, 'the real preview escapes killpg(PTY leader)');
      t.diagnostic(`owned identity: ${JSON.stringify(owned)}`);
      if (outerTimeout) {
        assert.equal(r.error?.code, 'ETIMEDOUT', r.stderr);
      } else {
        assert.equal(r.error, undefined, r.stderr);
        if (driver === 'refresh' && mode === 'Escape') {
          assert.equal(r.status, 0, r.stderr);
          assert.ok(JSON.parse(r.stdout).events.includes('terminal restored'));
        } else {
          assert.equal(r.status, 1, r.stderr);
          if (driver === 'refresh') assert.match(r.stderr, /missing generation\/transition: Escape returned/);
          else {
            const diagnostics = r.stderr.split('\n').filter(line => line.startsWith('{')).map(JSON.parse);
            const failure = diagnostics.find(row => row.event === 'wait-timeout');
            assert.equal(failure?.expected.generation, 1, r.stderr);
            assert.equal(failure.expected.first, 0);
            assert.equal(failure.completed, 0);
            assert.ok(failure.wait_elapsed >= 10);
            assert.equal(diagnostics.find(row => row.event === 'pty-cleanup')?.reaped, true, r.stderr);
          }
        }
      }
      // Release a surviving writer exactly when teardown starts, with an ack.
      // The parent revision cannot hide the race behind a fortunate sleep.
      writeFileSync(release, 'go');
      until(() => existsSync(writing) || !alive(owned.pid), 'writer acknowledged teardown');
      if (mode === 'failed ownership query') {
        const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
        assert.equal(python.status, 0, python.stderr);
        writeFileSync(join(control, 'python3'), `#!${python.stdout.trim()}
import sys
sys.path.insert(0, ${JSON.stringify(helpers)})
import open_view_processes as owner
def failed_query():
    raise RuntimeError('controlled ownership query failure')
owner.snapshot = failed_query
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
        const originalPath = process.env.PATH; // path-allow: python3 and ps are needed after restoring PATH to finish fixture ownership cleanup
        try {
          process.env.PATH = `${control}:${originalPath}`;
          assert.throws(() => { for (const cleanup of hooks) cleanup(); }, /controlled ownership query failure/);
          assert.equal(existsSync(p.root), true, 'failed ownership query must preserve the fixture');
          assert.equal(alive(owned.pid), true, 'a failed query cannot certify this live writer absent');
        } finally {
          process.env.PATH = originalPath;
        }
      }
      for (const cleanup of hooks) cleanup();
      assert.equal(alive(sentinel.pid), true, 'unrelated sentinel remains alive');
      assert.equal(alive(owned.pid), false, 'owned writer must be gone when teardown returns');
      assert.deepEqual(sessionProcesses(owned.sid), [], 'all owned PTY groups are absent');
      assert.equal(existsSync(p.root), false, 'fixture removed after the last writer ended');
      await sleep(50);
      assert.equal(existsSync(p.root), false, 'no late preview recreates the fixture');
    });
  }
}
