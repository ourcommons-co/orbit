// T-MVTFIWA2UGEM: job control gives a background writer its own group inside the PTY session.
// Its control files live outside scratch, so a released survivor can recreate scratch after deletion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exited, readParsed } from './helpers/probe.mjs';
import { endPids } from './helpers/owned-processes.mjs';
import { ptyRunFixture } from './helpers/pty-run.mjs';
import { exited as childExited, spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

const NO_PTY = spawnSync('zsh', ['--version']).status !== 0 || spawnSync('python3', ['--version']).status !== 0;
const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const WRITER = `import json, os, pathlib, signal, time
signal.signal(signal.SIGHUP, signal.SIG_IGN)
control, scratch = pathlib.Path(os.environ['CONTROL']), pathlib.Path(os.environ['SCRATCH'])
identity = {'pid': os.getpid(), 'pgid': os.getpgid(0), 'sid': os.getsid(0)}
(control / 'writer.new').write_text(json.dumps(identity))
(control / 'writer.new').replace(control / 'writer')
while not (control / 'release').exists(): time.sleep(0.01)
while True:
    scratch.mkdir(parents=True, exist_ok=True)
    (scratch / 'publication').write_text('owned writer')
    time.sleep(0.02)
`;
const SCRIPT = `python3 "$CONTROL/writer.py" </dev/null >/dev/null 2>&1 &
gate_deadline=$(( SECONDS + 120 ))
while [[ ! -f "$CONTROL/writer" ]]; do
  [[ -d "$CONTROL" ]] && (( SECONDS < gate_deadline )) || exit 1
  sleep 0.01
done
[[ -d "$CONTROL" ]] || exit 1
print WRITER_READY
read -r reply
print -r -- "REPLY=$reply"
exit 0`;

function fixture(t) {
  const control = mkdtempSync(join(tmpdir(), 'pty-run-control-'));
  const base = mkdtempSync(join(tmpdir(), 'pty-run-scratch-'));
  let writer;
  const pty = ptyRunFixture(base, { remove: dir => {
    if (writer) assert.equal(exited(writer.pid), true, `owned writer must end before scratch removal: ${JSON.stringify(writer)}`);
    rmSync(dir, { recursive: true, force: true });
  } });
  const sentinel = spawn('/bin/sleep', ['60'], { stdio: 'ignore' });
  writeFileSync(join(control, 'writer.py'), WRITER);
  const cleanup = pty.cleanup;
  t.after(async () => {
    try { cleanup(); } catch { /* the case already reports cleanup failures */ }
    writer ??= readParsed(join(control, 'writer'));
    if (writer) await endPids([writer.pid]);
    if (sentinel.exitCode === null && sentinel.signalCode === null) {
      const gone = once(sentinel, 'exit');
      sentinel.kill('SIGKILL');
      await gone;
    }
    rmSync(base, { recursive: true, force: true });
    rmSync(control, { recursive: true, force: true });
  });
  const run = ({ mode = 'ordinary exit', script = SCRIPT } = {}) => {
    const r = pty.run([
      mode === 'ordinary exit' ? 'WRITER_READY' : 'NO_REPLY', 'done\\n', 'zsh', '-f', '-i', '-c', script], {
      encoding: 'utf8', timeout: mode === 'caller kill' ? 3000 : 12000, killSignal: 'SIGKILL',
      env: hermeticEnv({ HOME: control, ZDOTDIR: control, CONTROL: control, SCRATCH: base, TERM: 'xterm',
        OPS_PTY_TIMEOUT: mode === 'OPS_PTY_TIMEOUT' ? '3' : '30' }),
    });
    return mode === 'caller kill' ? r : childExited(r);
  };
  const identity = () => {
    for (const until = Date.now() + 5000; !writer && Date.now() < until;) {
      writer = readParsed(join(control, 'writer'));
      if (!writer) pause(10);
    }
    assert.ok(writer, 'the job published its identity before the driver ended');
    assert.notEqual(writer.pgid, writer.sid, 'interactive zsh placed the job outside the PTY leader group');
    assert.equal(exited(writer.pid), false, 'the writer survived the driver');
    return writer;
  };
  const teardown = () => {
    writeFileSync(join(control, 'release'), '');
    for (const until = Date.now() + 5000; !existsSync(join(base, 'publication')) && Date.now() < until;) pause(10);
    assert.ok(existsSync(join(base, 'publication')), 'the released writer is writing into scratch');
    cleanup();
    assert.equal(exited(writer.pid), true, `owned writer survived teardown: ${JSON.stringify(writer)}`);
    pause(200);
    assert.equal(existsSync(base), false, 'no writer recreated scratch');
    assert.equal(exited(sentinel.pid), false, 'an unrelated sentinel survived');
  };
  return { base, control, run, cleanup, identity, teardown };
}

for (const mode of ['ordinary exit', 'OPS_PTY_TIMEOUT', 'caller kill']) {
  test(`pty-run teardown: a job in its own group ends before scratch deletion after ${mode}`, { skip: NO_PTY }, t => {
    const c = fixture(t), r = c.run({ mode });
    if (mode === 'caller kill') {
      assert.equal(r.error?.code, 'ETIMEDOUT');
      assert.equal(r.signal, 'SIGKILL');
    } else {
      assert.equal(r.status, mode === 'OPS_PTY_TIMEOUT' ? 124 : 0, r.stderr);
      assert.match(r.stdout, /WRITER_READY/);
      if (mode === 'ordinary exit') assert.match(r.stdout, /REPLY=done/);
    }
    c.identity();
    c.teardown();
  });
}

test('pty-run teardown: a command exiting before any job leaves nothing to reap', { skip: NO_PTY }, t => {
  const c = fixture(t), r = c.run({ script: 'print BEFORE_JOB; exit 0' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /BEFORE_JOB/);
  c.cleanup();
  assert.equal(existsSync(c.base), false);
});

test('pty-run teardown: a failed ownership query preserves scratch until a later proof', { skip: NO_PTY }, t => {
  const c = fixture(t), r = c.run();
  assert.equal(r.status, 0, r.stderr);
  c.identity();
  const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
  assert.equal(python.status, 0, python.stderr);
  writeFileSync(join(c.control, 'python3'), `#!${python.stdout.trim()}
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(sys.argv[1]))
import open_view_processes as owner
original = subprocess.Popen
def unreadable(*args, **kwargs):
    return original(['/bin/sh', '-c', 'echo "controlled ownership query failure" >&2; exit 7'], **kwargs)
owner.subprocess.Popen = unreadable
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
  assert.throws(() => c.cleanup({ env: { PATH: c.control } }), /controlled ownership query failure|exit status 7/);
  assert.equal(existsSync(c.base), true, 'scratch stays when ownership cannot be read');
  c.teardown();
});
