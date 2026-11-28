// The Ops menu's PTY fixture (tests/helpers/ops-menu-pty.mjs onTty) must end every process its PTY session started
// before it deletes scratch, including a writer that a real fzf preview starts in another process group, whether the
// script returns, the driver's own deadline kills the PTY leader's group, or the caller's timeout kills the driver
// (BF-MVOOB8PGIOLP). The writer publishes its identity to a control folder outside scratch, waits for the test's
// teardown release, then recreates scratch until it is killed; an unrelated sentinel must survive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onTty } from './helpers/ops-menu-pty.mjs';
import { exited } from './helpers/probe.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const onPath = (bin) => spawnSync('sh', ['-c', `command -v ${bin}`]).status === 0;
const NO_PTY = !onPath('zsh') ? 'zsh is not installed here' : !onPath('python3') ? 'python3 is not installed here' : false;
const NO_FZF = onPath('fzf') ? false : 'fzf is not installed here (the CI runner)';
const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
const running = (pid) => alive(pid) && !exited(pid);

test('Ops menu PTY cumulative latency: fresh acknowledged keys and shell exit each progress within their own wait', { skip: NO_PTY }, t => {
  // Fourteen 3 s prompt waits cross both the old 25 s driver and 40 s caller bounds.
  // Repeat the prompt to require the fresh-output cursor; key-N proves the whole input was queued.
  const letters = [...'abcdefghijklmn'];
  const { out, base } = onTty(t, `
zmodload zsh/datetime
begun=$EPOCHREALTIME
stty -icanon -echo
for i in {0..13}; do
  printf 'WAIT=%s elapsed=%.3f\\n' "$i" "$((EPOCHREALTIME - begun))"
  # clock-allow: inject latency across fresh prompts to exhaust the former shared deadline; READY and key-N gate input.
  command sleep 3
  [[ ! -f $TMPDIR/key-$i ]] || { print PREMATURE_KEY=$i; exit 91; }
  print READY
  gate_deadline=$(( SECONDS + 120 ))
  while [[ ! -f $TMPDIR/key-$i ]]; do
    [[ -d $TMPDIR ]] && (( SECONDS < gate_deadline )) || exit 1
    command sleep 0.01
  done
  [[ -d $TMPDIR ]] || exit 1
  read -s -k 1 key
  printf 'STEP=%s elapsed=%.3f key=%s\\n' "$i" "$((EPOCHREALTIME - begun))" "$key"
  extra=''
  if read -s -t 0 -k 1 extra; then print EXTRA_KEY=$extra; exit 92; fi
done
# clock-allow: inject exit latency after 42 s of acknowledged progress to exercise the final bounded wait.
command sleep 3
print EXIT_READY
`, letters.map(key => [0, key, 'READY']));
  const steps = [...out.matchAll(/STEP=(\d+) elapsed=([\d.]+) key=(\w)/g)];
  assert.deepEqual(steps.map(m => [Number(m[1]), m[3]]), letters.map((key, i) => [i, key]), 'every listed key arrives exactly once');
  assert.ok(Number(steps.at(-1)[2]) >= 42, 'controlled progress exceeds both former shared bounds');
  for (let i = 0; i < letters.length; i++) assert.ok(existsSync(join(base, `key-${i}`)), `key-${i} acknowledged`);
  assert.equal(existsSync(join(base, `key-${letters.length}`)), false);
  assert.match(out, /EXIT_READY/);
});

// The preview starts one writer: it leaves the preview's pipe, ignores hangup, stays in the preview's process group
// (fzf runs each preview in its own group) and the PTY session, and writes into scratch only once released.
const WRITER = `import json, os, pathlib, signal, sys, time
control, scratch = pathlib.Path(os.environ['CONTROL']), pathlib.Path(os.environ['TMPDIR']) / 'scratch'
try: os.close(os.open(control / 'claim', os.O_CREAT | os.O_EXCL | os.O_WRONLY))
except FileExistsError: print('WRITER_STARTED'); sys.exit(0)
if os.fork() == 0:
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    devnull = os.open(os.devnull, os.O_RDWR)
    for stdio in (0, 1, 2): os.dup2(devnull, stdio)
    identity = {'pid': os.getpid(), 'pgid': os.getpgid(0), 'sid': os.getsid(0), 'base': os.environ['TMPDIR']}
    (control / 'writer.new').write_text(json.dumps(identity))
    (control / 'writer.new').replace(control / 'writer')
    while not (control / 'release').exists(): time.sleep(0.01)
    while True:
        scratch.mkdir(parents=True, exist_ok=True)
        (scratch / 'publication').write_text('owned writer')
        time.sleep(0.02)
print('WRITER_STARTED')
`;
const PICKER = `stty cols 100 rows 30
print -l alpha beta > "$TMPDIR/rows"
sel=$(ops_fzf --title teardown --preview='python3 "$CONTROL/writer.py"' -- --no-sort < "$TMPDIR/rows")
print -r -- "RESULT=$sel"
`;

function teardownCase(t) {
  const control = mkdtempSync(join(tmpdir(), 'ops-menu-pty-control-'));
  writeFileSync(join(control, 'writer.py'), WRITER);
  const hooks = [];
  const sentinel = spawn('/bin/sleep', ['60'], { stdio: 'ignore' });
  let writer = null;
  t.after(async () => {
    for (const hook of hooks.splice(0)) { try { hook(); } catch { /* the test has already reported its failure */ } }
    if (writer && alive(writer.pid)) process.kill(writer.pid, 'SIGKILL');
    // The sentinel stands for an unrelated process in the runner's own group, so it stays there and is waited for.
    if (sentinel.exitCode === null && sentinel.signalCode === null) {
      const gone = once(sentinel, 'exit');
      sentinel.kill('SIGKILL');
      await gone;
    }
    rmSync(control, { recursive: true, force: true });
  });
  const owner = { after: (fn) => hooks.push(fn) };
  const identity = () => {
    for (const until = Date.now() + 5000; !existsSync(join(control, 'writer')) && Date.now() < until;) wait(10);
    writer = JSON.parse(readFileSync(join(control, 'writer'), 'utf8'));
    assert.notEqual(writer.pgid, writer.sid, `the preview writer left the PTY leader's group: ${JSON.stringify(writer)}`);
    assert.ok(running(writer.pid), 'the writer is live before teardown');
    return writer;
  };
  // Release the writer, run the fixture's teardown, then prove the writer gone, scratch not recreated, the sentinel alive.
  const teardown = (base) => {
    writeFileSync(join(control, 'release'), '');
    for (const until = Date.now() + 5000; !existsSync(join(base, 'scratch', 'publication')) && Date.now() < until;) wait(10);
    assert.ok(existsSync(join(base, 'scratch', 'publication')), 'the released writer is writing into scratch');
    for (const hook of hooks.splice(0)) hook();
    for (const until = Date.now() + 2000; running(writer.pid) && Date.now() < until;) wait(10);
    assert.equal(running(writer.pid), false, `an owned writer survived teardown: ${JSON.stringify(writer)}`);
    wait(200);
    assert.equal(existsSync(base), false, 'no writer recreated the deleted scratch tree');
    assert.equal(sentinel.exitCode, null, 'the unrelated sentinel survived');
    assert.ok(alive(sentinel.pid));
  };
  return { control, hooks, owner, identity, teardown, env: { CONTROL: control } };
}

test('Ops menu PTY stalled-step: incidental output cannot renew the deadline, diagnostics and session cleanup survive', { skip: NO_PTY }, t => {
  const c = teardownCase(t);
  let failure;
  assert.throws(() => onTty(c.owner, `
print $$ > "$CONTROL/shell"
print FIRST_READY
gate_deadline=$(( SECONDS + 120 ))
while [[ ! -f $TMPDIR/key-0 ]]; do
  [[ -d $TMPDIR ]] && (( SECONDS < gate_deadline )) || exit 1
  command sleep 0.01
done
[[ -d $TMPDIR ]] || exit 1
read -s -k 1 key
print RECEIVED=$key
python3 -u - <<'PY'
import os, pathlib, signal, time
os.setpgid(0, 0)
signal.signal(signal.SIGHUP, signal.SIG_IGN)
exec((pathlib.Path(os.environ['CONTROL']) / 'writer.py').read_text())
(control / 'stalled').write_text(str(os.getpid()))
while True:
    try: print('INCIDENTAL', flush=True)
    except OSError: pass
    time.sleep(0.05)
PY
print STALLED_RETURNED
`, [[0, 'a', 'FIRST_READY'], [0, 'b', 'NEVER_READY']], c.env, { timeout: 3 }), error => {
    failure = error.message;
    return /PTY deadline exceeded/.test(failure);
  });
  assert.match(failure, /RECEIVED=a/);
  assert.match(failure, /INCIDENTAL/);
  const diagnostic = JSON.parse(failure.match(/^\{"event":"pty-failure".*$/m)?.[0] || 'null');
  assert.ok(diagnostic, `missing step diagnostic: ${failure}`);
  assert.equal(diagnostic.key_index, 1);
  assert.deepEqual(diagnostic.expected, [0, 'b', 'NEVER_READY']);
  assert.ok(diagnostic.step_elapsed >= 3, JSON.stringify(diagnostic));
  assert.ok(diagnostic.elapsed >= diagnostic.step_elapsed, JSON.stringify(diagnostic));
  assert.equal(diagnostic.last_progress.key_index, 0);
  assert.equal(diagnostic.last_progress.prompt, 'FIRST_READY');
  assert.ok(diagnostic.last_progress.elapsed < diagnostic.elapsed);
  const writer = c.identity();
  assert.ok(existsSync(join(writer.base, 'key-0')));
  assert.equal(existsSync(join(writer.base, 'key-1')), false, 'no retry or input without readiness');
  const shell = readPidFile(join(c.control, 'shell'));
  const stalled = readPidFile(join(c.control, 'stalled'));
  assert.ok(shell && stalled, 'both process identities were published');
  assert.equal(running(shell), false, 'the driver reaped its PTY shell');
  c.teardown(writer.base);
  assert.equal(running(stalled), false, 'session teardown ended the stalled process in its own group');
  assert.equal(running(shell), false);
});

test('Ops menu PTY teardown: a preview writer in its own group is ended before scratch deletion after an ordinary return', { skip: NO_PTY || NO_FZF }, t => {
  const c = teardownCase(t);
  const r = onTty(c.owner, PICKER, [[0.1, '\r', 'WRITER_STARTED']], c.env);
  assert.match(r.out, /RESULT=alpha/, 'ordinary key handling is unchanged');
  c.identity();
  c.teardown(r.base);
});

test('Ops menu PTY teardown: a preview writer in its own group is ended before scratch deletion after the driver deadline', { skip: NO_PTY || NO_FZF }, t => {
  const c = teardownCase(t);
  assert.throws(() => onTty(c.owner, PICKER, [], c.env, { timeout: 3 }), /PTY deadline exceeded/, 'the deadline diagnostic is unchanged');
  c.teardown(c.identity().base);
});

test('Ops menu PTY teardown: a preview writer in its own group is ended before scratch deletion after the caller kills the driver', { skip: NO_PTY || NO_FZF }, t => {
  const c = teardownCase(t);
  assert.throws(() => onTty(c.owner, PICKER, [], c.env, { timeout: 25, callerTimeout: 3000, readyFile: join(c.control, 'writer') }), { name: 'AssertionError' });
  c.teardown(c.identity().base);
});

test('Ops menu PTY teardown: missing-writer readiness fails with a startup diagnostic', { skip: NO_PTY || NO_FZF }, t => {
  const c = teardownCase(t);
  const previous = process.env.OPS_UI_TEST_START_DELAY;
  process.env.OPS_UI_TEST_START_DELAY = '10';
  t.after(() => {
    if (previous === undefined) delete process.env.OPS_UI_TEST_START_DELAY;
    else process.env.OPS_UI_TEST_START_DELAY = previous;
  });
  assert.throws(() => onTty(c.owner, PICKER, [], c.env, { timeout: 25, callerTimeout: 3000, readyFile: join(c.control, 'writer'), startupTimeout: 1000 }), /PTY startup failed: preview writer not ready/);
});

test('Ops menu PTY teardown: a failed ownership query refuses to delete scratch, and a later proof permits it', { skip: NO_PTY || NO_FZF }, t => {
  const c = teardownCase(t);
  const r = onTty(c.owner, PICKER, [[0.1, '\r', 'WRITER_STARTED']], c.env);
  c.identity();
  const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
  assert.equal(python.status, 0, python.stderr);
  const bin = mkdtempSync(join(tmpdir(), 'ops-menu-pty-bin-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, 'python3'), `#!${python.stdout.trim()}
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(sys.argv[1]))
import open_view_processes as owner
original = subprocess.Popen
def unreadable(*args, **kwargs):
    return original(['/bin/sh', '-c', 'echo "controlled process table failure" >&2; exit 7'], **kwargs)
owner.subprocess.Popen = unreadable
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
  const hooks = c.hooks.splice(0);
  const originalPath = process.env.PATH; // path-allow: python3 and ps are needed after restoring PATH to finish fixture ownership cleanup
  try {
    process.env.PATH = `${bin}:${originalPath}`;
    assert.throws(() => hooks.forEach(hook => hook()), /controlled process table failure|exit status 7/);
  } finally {
    process.env.PATH = originalPath;
  }
  assert.equal(existsSync(r.base), true, 'an unreadable ownership query must preserve scratch');
  c.hooks.push(...hooks);
  c.teardown(r.base);
});
