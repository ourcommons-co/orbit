import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { openViewFixture } from './helpers/open-view-fixture.mjs';
import { worktreeRefreshPicker } from './helpers/worktree-refresh-fixture.mjs';
import { NO_SIBLING_PTY, shellQuote as q } from './helpers/sibling-producer-fixture.mjs';
import { spawnExited, exited as childExited } from './helpers/child-status.mjs';

const NO_PTY = ['zsh', 'python3'].some(command => spawnSync('sh', ['-c', `command -v ${command}`]).status !== 0);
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
`, String(sid), new URL('./helpers/', import.meta.url).pathname], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim().split(/\s+/).filter(Boolean).map(Number);
}
function until(predicate, message) {
  const deadline = Date.now() + 5000;
  while (!predicate() && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  assert.ok(predicate(), message);
}

for (const mode of ['returned', 'timeout', 'suppressed publication']) {
  test(`openViewFixture teardown: ends a delayed writer in another process group after ${mode}`, { skip: mode === 'suppressed publication' ? NO_SIBLING_PTY : NO_PTY }, async t => {
    const control = mkdtempSync(join(tmpdir(), 'open-view-control-'));
    const identity = join(control, 'identity'), release = join(control, 'release'), writing = join(control, 'writing');
    const writer = join(control, 'writer.py');
    let fx, owned;
    // This sentinel shares the test runner's group, never the fixture's PTY session.
    const sentinel = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    const sentinelClosed = once(sentinel, 'close');
    await once(sentinel, 'spawn');
    t.after(async () => {
      // Also contain the deliberately failing parent-revision run.
      if (!owned && existsSync(identity)) owned = JSON.parse(readFileSync(identity, 'utf8')); // safety-allow: the writer publishes identity whole by os.replace
      if (owned) for (const pid of sessionProcesses(owned.sid)) {
        try { process.kill(pid, 'SIGKILL'); }
        catch (error) { if (!['ESRCH', 'EPERM'].includes(error.code)) throw error; }
      }
      sentinel.kill();
      await sentinelClosed;
      if (owned) for (let i = 0; i < 100 && alive(owned.pid); i++) await sleep(20);
      if (fx) rmSync(fx.base, { recursive: true, force: true });
      rmSync(control, { recursive: true, force: true });
    });
    writeFileSync(writer, `import json, os, signal, sys, time
# fzf reloads use a separate group within the terminal's session.
os.setpgid(0, 0)
signal.signal(signal.SIGHUP, signal.SIG_IGN)
signal.signal(signal.SIGTERM, signal.SIG_IGN)
with open(${JSON.stringify(identity)} + '.next', 'w') as f:
    json.dump({'pid': os.getpid(), 'pgid': os.getpgrp(), 'sid': os.getsid(0)}, f)
os.replace(${JSON.stringify(identity)} + '.next', ${JSON.stringify(identity)})
while not os.path.exists(${JSON.stringify(release)}): time.sleep(0.005)
while True:
    try:
        os.makedirs(sys.argv[1], exist_ok=True)
        with open(os.path.join(sys.argv[1], 'late-write'), 'w') as f: f.write('late publication')
        with open(${JSON.stringify(writing)}, 'w') as f: f.write('writing')
    except FileNotFoundError: pass
    time.sleep(0.002)
`);
    await t.test('real fixture run and after-hook', st => {
      // Register before the fixture hook: the writer is demonstrably active when
      // removal begins on the parent revision, without betting on a short sleep.
      st.after(() => {
        if (!owned && existsSync(identity)) owned = JSON.parse(readFileSync(identity, 'utf8')); // safety-allow: the writer publishes identity whole by os.replace
        if (!owned) return;
        writeFileSync(release, 'go');
        until(() => existsSync(writing) || !alive(owned.pid), 'writer acknowledged teardown');
      });
      if (mode === 'suppressed publication') {
        const picker = worktreeRefreshPicker(st, { suppressReload: true });
        fx = picker.fx;
        const instrument = join(fx.base, 'git-delay.cjs');
        writeFileSync(instrument, readFileSync(instrument, 'utf8').replace(
          "trace('suppressed'); process.exit(7);",
          `trace('suppressed'); spawnSync('python3', [${JSON.stringify(writer)}, ${JSON.stringify(fx.base)}], { stdio: 'ignore' }); process.exit(7);`));
        assert.throws(() => picker.run(), /PTY deadline before all keys were sent; awaiting 'WT_GENERATION_2'/);
        assert.ok(picker.trace().some(row => row.event === 'suppressed'));
      } else {
        fx = openViewFixture(st);
        const r = fx.run(`python3 ${q(writer)} ${q(fx.base)} </dev/null >/dev/null 2>&1 &!
          gate_deadline=$(( SECONDS + 120 ))
          while [[ ! -s ${q(identity)} ]]; do
            [[ -d ${q(dirname(identity))} ]] && (( SECONDS < gate_deadline )) || exit 1
            sleep 0.01
          done
          [[ -d ${q(dirname(identity))} ]] || exit 1
          ${mode === 'timeout' ? 'sleep 60' : ':'}`);
        if (mode !== 'timeout') childExited(r);
        if (mode === 'timeout') assert.equal(r.error?.code, 'ETIMEDOUT');
        else assert.equal(r.status, 0, r.stderr + r.stdout);
      }
      owned = JSON.parse(readFileSync(identity, 'utf8'));
      assert.equal(owned.pid, owned.pgid);
      assert.notEqual(owned.pgid, owned.sid, 'the writer escapes killpg(PTY leader)');
      st.diagnostic(`owned identity: ${JSON.stringify(owned)}`);
    });
    assert.equal(alive(sentinel.pid), true, 'unrelated sentinel remains alive');
    assert.equal(alive(owned.pid), false, 'owned writer must be gone when teardown returns');
    assert.deepEqual(sessionProcesses(owned.sid), [], 'no owned PTY process survives teardown');
    assert.equal(existsSync(fx.base), false, 'fixture removed after the last writer ended');
    await sleep(50);
    assert.equal(existsSync(fx.base), false, 'no late publication recreates the removed fixture');
  });
}

test('openViewFixture teardown: an already exited session still removes its fixture', { skip: NO_PTY }, async t => {
  let fx;
  await t.test('ordinary return', st => {
    fx = openViewFixture(st);
    assert.equal(childExited(fx.run('print done')).status, 0);
  });
  assert.equal(existsSync(fx.base), false);
});

test('openViewFixture teardown: a parent exiting after ps cannot hide its new child', { skip: NO_PTY }, () => {
  const r = spawnExited('python3', ['-c', `
import os, pathlib, signal, subprocess, sys, tempfile, time
sys.path.insert(0, sys.argv[1])
import open_view_processes as owner
with tempfile.TemporaryDirectory(prefix='open-view-handoff-') as directory:
    release = pathlib.Path(directory) / 'release'
    child_file = pathlib.Path(directory) / 'child'
    registry = pathlib.Path(directory) / 'sessions'
    script = '''import os, pathlib, sys, time
release, child_file = map(pathlib.Path, sys.argv[1:])
while not release.exists(): time.sleep(0.005)
if os.fork(): os._exit(0)
child_file.with_suffix('.new').write_text(str(os.getpid()))
child_file.with_suffix('.new').replace(child_file)
while True: time.sleep(60)
'''
    parent = subprocess.Popen([sys.executable, '-c', script, str(release), str(child_file)],
                              start_new_session=True, stdin=subprocess.DEVNULL,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    registry.write_text(str(parent.pid) + '\\n')
    original = owner.snapshot
    first = True
    def snapshot_then_handoff(**options):
        global first
        snapshot = original(**options)
        if first:
            first = False
            release.touch()
            parent.wait(timeout=5)
            deadline = time.monotonic() + 5
            while not child_file.exists() and time.monotonic() < deadline: time.sleep(0.005)
            assert child_file.exists(), 'child handoff did not finish'
            assert os.getsid(int(child_file.read_text())) == parent.pid
        return snapshot
    owner.snapshot = snapshot_then_handoff
    try:
        owner.end_sessions(registry)
        child = int(child_file.read_text())
        try: os.kill(child, 0)
        except ProcessLookupError: pass
        else: raise AssertionError('the empty snapshot hid a live owned child')
    finally:
        if child_file.exists():
            try: os.kill(int(child_file.read_text()), signal.SIGKILL)
            except ProcessLookupError: pass
        if parent.poll() is None: parent.kill()
        parent.wait(timeout=5)
`, new URL('./helpers/', import.meta.url).pathname], { encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 0, r.error?.message || r.stderr);
});
