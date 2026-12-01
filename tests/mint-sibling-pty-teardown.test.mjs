// The MINT callers of siblingPicker must own every group in its PTY session past the Python driver's end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { zshFixture, removeAfterScans } from './helpers/backlog-zsh-fixture.mjs';
import { NO_SIBLING_PTY, shellQuote as q } from './helpers/sibling-producer-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { exited, readParsed } from './helpers/probe.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const helpers = new URL('./helpers/', import.meta.url).pathname;
const picker = new URL('./helpers/sibling-producer-fixture.mjs', import.meta.url).href;
const NO_PTY = NO_SIBLING_PTY || spawnSync('python3', ['--version']).status !== 0;
async function until(predicate, message) {
  for (const deadline = Date.now() + 10000; !predicate() && Date.now() < deadline;) await sleep(10);
  assert.ok(predicate(), message);
}

// The writer stays in the actual MINT PTY session, but leaves the leader's group and terminal descriptors.
// Its argv names only control, so removeAfterScans cannot accidentally stand in for session ownership.
const WRITER = `import json, os, pathlib, signal, time
control, scratch = pathlib.Path(os.environ['CONTROL']), pathlib.Path(os.environ['SCRATCH'])
if os.fork() == 0:
    os.setpgid(0, 0)
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    devnull = os.open(os.devnull, os.O_RDWR)
    for fd in (0, 1, 2): os.dup2(devnull, fd)
    identity = {'pid': os.getpid(), 'pgid': os.getpgrp(), 'sid': os.getsid(0)}
    (control / 'writer.next').write_text(json.dumps(identity))
    (control / 'writer.next').replace(control / 'writer')
    while not (control / 'release').exists(): time.sleep(0.01)
    while True:
        try:
            scratch.mkdir(parents=True, exist_ok=True)
            (scratch / 'publication').write_text('owned writer')
            (control / 'writing').touch()
        except FileNotFoundError: pass
        time.sleep(0.01)
`;

async function fixture(t, mode, { job = true } = {}) {
  const control = mkdtempSync(join(tmpdir(), 'mint-sibling-control-'));
  const hooks = [];
  const sentinel = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', env: hermeticEnv() });
  const sentinelClosed = once(sentinel, 'close');
  let runner, runnerClosed, fx, removed = 0;
  const identity = () => readParsed(join(control, 'writer'));
  t.after(async () => {
    // Also contain the deliberately red parent run: the emergency registry is outside scratch.
    const session = readParsed(join(control, 'session'));
    if (runner && runner.exitCode === null && runner.signalCode === null) {
      if (session && !exited(session.driver)) process.kill(session.driver, 'SIGKILL');
      runner.kill('SIGKILL');
      await runnerClosed;
    }
    if (session) {
      const registry = join(control, 'emergency-sessions');
      writeFileSync(registry, `${session.sid}\n`);
      const r = spawnExited('python3', [join(helpers, 'open_view_processes.py'), registry], { encoding: 'utf8', timeout: 10000, env: hermeticEnv() });
      assert.equal(r.status, 0, r.error?.message || r.stderr);
    }
    sentinel.kill('SIGKILL');
    await sentinelClosed;
    if (fx) rmSync(fx.base, { recursive: true, force: true });
    rmSync(control, { recursive: true, force: true });
  });
  fx = zshFixture({ after: fn => hooks.push(fn) }, { remove(base) {
    removed++;
    const writer = identity();
    if (job) assert.ok(writer && exited(writer.pid), `owned writer still running at removal: ${JSON.stringify(writer)}`);
    assert.equal(exited(sentinel.pid), false, 'unrelated sentinel survives at removal');
    removeAfterScans(base);
  } });
  writeFileSync(join(control, 'writer.py'), WRITER);
  const setup = `export CONTROL=${q(control)} SCRATCH=${q(join(fx.base, 'scratch'))}
    python3 -c 'import json, pathlib, sys; p=pathlib.Path(sys.argv[1]); p.with_suffix(".next").write_text(json.dumps({"sid": int(sys.argv[2]), "driver": int(sys.argv[3])})); p.with_suffix(".next").replace(p)' ${q(join(control, 'session'))} $$ $PPID
    ${job ? `python3 ${q(join(control, 'writer.py'))}` : ''}
    ORBIT_CMD_MINT='node ops/backlog_mint.mjs'
    _wt_mint_desc() { REPLY='Fixture description'; }
    _ops_preview() { print fixture; }`;
  const keys = [{ after: 'bug fix', send: mode === 'ordinary-return' ? '\x1b' : '',
    ...(job ? { afterFile: join(control, 'writer') } : {}), sentFile: join(control, 'ready') }];
  if (mode !== 'ordinary-return') keys.push({ after: 'NEVER_READY', send: '\x1b' });
  runner = spawn(process.execPath, ['--input-type=module', '-e', `
    import { siblingPicker } from ${JSON.stringify(picker)};
    try { console.log(JSON.stringify(siblingPicker(JSON.parse(process.argv[1]), JSON.parse(process.argv[2])))); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  `, JSON.stringify({ base: fx.base, main: fx.main, env: fx.env }),
  JSON.stringify({ producer: 'backlog_mint.mjs', command: '_wt_mint', setup, keys })], {
    cwd: fx.main, env: hermeticEnv(), stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '', stderr = '';
  runner.stdout.on('data', data => { stdout += data; });
  runner.stderr.on('data', data => { stderr += data; });
  runnerClosed = once(runner, 'close');
  await until(() => existsSync(join(control, 'ready')) || runner.exitCode !== null, 'MINT work-type rows and the controlled writer are ready');
  assert.ok(existsSync(join(control, 'ready')), stderr + stdout);
  if (mode === 'caller-kill') {
    const session = readParsed(join(control, 'session'));
    assert.ok(Number.isSafeInteger(session.driver) && session.driver > 1, 'valid driver pid');
    process.kill(session.driver, 'SIGKILL');
  }
  await runnerClosed;
  if (mode === 'ordinary-return') {
    assert.equal(runner.exitCode, 0, stderr);
    assert.ok(JSON.parse(stdout).events.includes('terminal-restored'));
  } else {
    assert.equal(runner.exitCode, 1, stderr);
    if (mode === 'driver-deadline') assert.match(stderr, /PTY deadline before all keys were sent; awaiting 'NEVER_READY'/);
  }
  if (job) {
    const writer = identity(), session = readParsed(join(control, 'session'));
    assert.equal(writer.sid, session.sid, 'writer belongs to the actual MINT PTY');
    assert.notEqual(writer.pgid, writer.sid, 'writer escaped the PTY leader group');
    assert.equal(exited(writer.pid), false, 'writer survives the driver and awaits its fixture owner');
    const registered = fx.env.OPEN_VIEW_SESSIONS && existsSync(fx.env.OPEN_VIEW_SESSIONS)
      ? readFileSync(fx.env.OPEN_VIEW_SESSIONS, 'utf8').trim() : '(no registry)';
    t.diagnostic(`writer ${JSON.stringify(writer)}; registry: ${registered}`);
    writeFileSync(join(control, 'release'), 'go');
    await until(() => existsSync(join(control, 'writing')), 'released writer acknowledged scratch publication');
  }
  const cleanup = async () => { for (const hook of hooks) await hook(); };
  const verify = async () => {
    await cleanup();
    assert.equal(removed, 1, 'fixture removal ran once');
    assert.equal(existsSync(fx.base), false);
    // clock-allow: observe the forbidden late recreation after cleanup has proved the writer ended.
    await sleep(100);
    assert.equal(existsSync(fx.base), false, 'scratch stays absent after removal');
    assert.equal(exited(sentinel.pid), false, 'unrelated sentinel survives cleanup');
  };
  return { fx, control, identity, cleanup, verify, removals: () => removed };
}

for (const mode of ['ordinary-return', 'driver-deadline', 'caller-kill']) {
  test(`MINT sibling PTY teardown: ${mode} ends the separate group before scratch removal`, { skip: NO_PTY }, async t => {
    const c = await fixture(t, mode);
    await c.verify();
  });
}

test('MINT sibling PTY teardown: a driver returning without starting a job cleans up', { skip: NO_PTY }, async t => {
  const c = await fixture(t, 'ordinary-return', { job: false });
  await c.verify();
});

test('MINT sibling PTY teardown: failed ownership query retains scratch until a valid query', { skip: NO_PTY }, async t => {
  const c = await fixture(t, 'ordinary-return');
  const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8', env: hermeticEnv() });
  assert.equal(python.status, 0, python.stderr);
  writeFileSync(join(c.control, 'python3'), `#!${python.stdout.trim()}
import sys
sys.path.insert(0, ${JSON.stringify(helpers)})
import open_view_processes as owner
def failed_query(*, deadline=None):
    raise RuntimeError('controlled ownership query failure')
owner.snapshot = failed_query
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
  const originalPath = process.env.PATH; // path-allow: restore real Python and ps for the later valid ownership query
  try {
    process.env.PATH = `${c.control}:${originalPath}`;
    await assert.rejects(c.cleanup, /controlled ownership query failure/);
    assert.equal(c.removals(), 0, 'an unknown reading cannot reach removal');
    assert.equal(existsSync(c.fx.base), true, 'failed query preserves scratch');
    assert.equal(exited(c.identity().pid), false, 'writer is still owned, not declared absent');
  } finally {
    process.env.PATH = originalPath;
  }
  await c.verify();
});
