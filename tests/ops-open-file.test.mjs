import { test } from 'node:test';
import { checkOpenBinding } from './helpers/open-view-fixture.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readParsed } from './helpers/probe.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';

test('viewer bindings distinguish action names from words in checkout paths', () => {
  checkOpenBinding('--bind=o:transform-header:node /work/accept/abort/become/ops/open_file.mjs --bar');
  checkOpenBinding('--bind=ctrl-o:transform-header:node /work/accept/ops/open_file.mjs --bar');
  for (const action of ['accept', 'accept-non-empty', 'abort', 'become(node viewer)', 'become[viewer]', 'become{viewer}', 'become~viewer~']) {
    assert.throws(() => checkOpenBinding(`--bind=o:${action}`));
    assert.throws(() => checkOpenBinding(`--bind=o:transform-header:node /work/viewer+${action}`));
  }
});

const moduleFile = new URL('../ops/open_file.mjs', import.meta.url);
const load = () => import(moduleFile);
async function waitFor(check) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try { if (check()) return; } catch { /* the detached fixture has not published yet */ }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.fail('detached viewer fixture did not finish publishing');
}

const facts = { file: '/repo/task.md', target: '/repo/task.md', regular: true, roots: [{ path: '/repo', target: '/repo' }] };

test('opener plan chooses the system viewer or one executable without executing it', async () => {
  const { openPlan } = await load();
  assert.deepEqual(openPlan({ ...facts, platform: 'darwin' }), { ok: true, command: 'open', args: ['/repo/task.md'] });
  assert.deepEqual(openPlan({ ...facts, platform: 'linux' }), { ok: true, command: 'xdg-open', args: ['/repo/task.md'] });
  assert.deepEqual(openPlan({ ...facts, platform: 'darwin', opener: '/tools/My Viewer' }), { ok: true, command: '/tools/My Viewer', args: ['/repo/task.md'] });
});

test('opener plan refuses missing files, traversal, control characters and symlink escapes', async () => {
  const { openPlan } = await load();
  for (const changed of [
    { file: '' }, { regular: false }, { file: '/repo/../repo/task.md' }, { file: '/repo/task\n.md' },
    { file: '/repo-other/task.md' }, { target: '/outside/task.md' }, { target: '/ideas/task.md', roots: [...facts.roots, { path: '/ideas', target: '/ideas' }] },
    { opener: 'viewer\ncommand' },
  ]) {
    const result = openPlan({ ...facts, ...changed });
    assert.equal(result.ok, false, JSON.stringify(changed));
    assert.ok(result.reason);
  }
  assert.equal(openPlan({ ...facts, file: '/repo/link.md', target: '/repo/real.md' }).ok, true);
});

function fixture(t, { observeExit = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-viewer-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), wt = join(base, 'wt'), ideas = join(base, 'ideas'), memory = join(base, 'memory');
  for (const d of [main, wt, ideas, memory]) mkdirSync(d);
  const stub = join(base, 'stub viewer'), log = join(base, 'opened.json');
  writeFileSync(stub, `#!${process.execPath}\nrequire('fs').writeFileSync(process.env.OPEN_LOG, JSON.stringify(process.argv.slice(2))); process.exit(Number(process.env.OPEN_EXIT || 0));\n`);
  chmodSync(stub, 0o755);
  const env = { ...withoutOrbitEnv(), HOME: base, ORBIT_MAIN: main, ORBIT_WT: wt, ORBIT_IDEAS: ideas, OPS_MEMORY_DIR: memory, ORBIT_OPENER: stub, OPEN_LOG: log };
  // Exit-result cases control only the CLI's observation clock; the viewer and its exit stay real.
  // Persistent-viewer cases use the ordinary CLI clock below, proving the bounded detach path too.
  const clock = 'data:text/javascript,' + encodeURIComponent("import { mock } from 'node:test'; mock.timers.enable({ apis: ['setTimeout'] });");
  const nodeArgs = observeExit ? ['--import', clock] : [];
  const run = (...args) => spawnExited(process.execPath, [...nodeArgs, moduleFile.pathname, ...args], { cwd: main, env, encoding: 'utf8', timeout: 10000 });
  return { base, main, wt, ideas, memory, stub, log, env, run };
}

test('CLI opens only allowed regular files as one literal argument and reports errors', async t => {
  const fx = fixture(t, { observeExit: true });
  for (const root of [fx.main, join(fx.wt, 'branch'), fx.ideas, fx.memory]) {
    mkdirSync(root, { recursive: true });
    const file = join(root, "-task '$() `literal`.md"); writeFileSync(file, '# task');
    rmSync(fx.log, { force: true });
    const r = fx.run(file);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    await waitFor(() => JSON.parse(readFileSync(fx.log, 'utf8')).length === 1);
    assert.deepEqual(JSON.parse(readFileSync(fx.log)), [file]);
    assert.match(r.stdout, /Opened/);
  }
  const outside = join(fx.base, 'private.md'); writeFileSync(outside, '# private');
  const escape = join(fx.main, 'escape.md'); symlinkSync(outside, escape);
  const inner = join(fx.main, 'internal.md'); symlinkSync(join(fx.ideas, "-task '$() `literal`.md"), inner);
  rmSync(fx.log);
  for (const path of [outside, escape, inner, fx.main, join(fx.main, 'missing.md'), join(fx.main, '..', 'private.md')]) {
    const r = fx.run(path);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout + r.stderr, /Cannot open/);
    assert.equal(existsSync(fx.log), false);
  }
  fx.env.ORBIT_OPENER = join(fx.base, 'missing viewer');
  assert.match(fx.run(join(fx.memory, "-task '$() `literal`.md")).stdout, /Cannot open.*missing viewer/);
  fx.env.ORBIT_OPENER = fx.stub; writeFileSync(fx.stub, '#!/bin/sh\nexit 7\n');
  assert.match(fx.run(join(fx.memory, "-task '$() `literal`.md")).stdout, /exit 7/);
});

test('BF-MV8253FXXRAX: a delayed exit 7 is observed before the controlled launch deadline', async t => {
  const fx = fixture(t, { observeExit: true }), file = join(fx.main, "-task '$() `literal`.md");
  writeFileSync(file, '# task');
  // The child keeps real time: its exit occurs after the production observation window.
  writeFileSync(fx.stub, `#!${process.execPath}\nsetTimeout(() => { require('fs').writeFileSync(process.env.OPEN_LOG, JSON.stringify(process.argv.slice(2))); process.exit(7); }, 750);\n`);
  const r = fx.run(file);
  await waitFor(() => existsSync(fx.log));
  assert.equal(r.status, 1, r.stderr + r.stdout);
  assert.match(r.stdout, /Cannot open.*exit 7/);
  assert.deepEqual(JSON.parse(readFileSync(fx.log)), [file]);
});

test('BACKLOG opens the cached ledger file, and a missing row or file has a bar reason', async t => {
  const fx = fixture(t), cache = join(fx.base, 'cache'); mkdirSync(cache);
  const file = join(fx.main, 'selected.md'); writeFileSync(file, '# selected');
  writeFileSync(join(cache, 'ledger.json'), JSON.stringify({ rows: [{ id: 'T-1', file: 'selected.md' }, { id: 'T-2' }] }));
  let r = fx.run('--cache', cache, '--id', 'T-1');
  assert.equal(r.status, 0, r.stdout); await waitFor(() => JSON.parse(readFileSync(fx.log, 'utf8')).length === 1); assert.deepEqual(JSON.parse(readFileSync(fx.log)), [file]);
  rmSync(fx.log);
  for (const id of ['T-2', 'missing']) {
    r = fx.run('--bar', '--cache', cache, '--id', id);
    assert.equal(r.status, 0); assert.match(r.stdout, /no file/i); assert.equal(existsSync(fx.log), false);
  }
  assert.match(fx.run('--bar', '__new__').stdout, /no file/i);
});

test('opener plan refuses control characters in a resolved symlink target', async () => {
  const { openPlan } = await load();
  assert.equal(openPlan({ ...facts, target: '/repo/hidden\nfile.md' }).ok, false);
});

function alive(pid) {
  if (pid === null || pid === undefined || !(pid > 0)) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

async function withPersistentViewer(t, pauseAfterOpen, inspect) {
  const fx = fixture(t), file = join(fx.main, 'task.md');
  const ready = join(fx.base, 'ready'), release = join(fx.base, 'release'), finished = join(fx.base, 'finished');
  writeFileSync(file, '# task');
  writeFileSync(fx.stub, `#!${process.execPath}
const fs = require('fs');
const base = ${JSON.stringify(fx.base)}, release = ${JSON.stringify(release)};
// A late startup after failed-test cleanup must not leave a live viewer.
if (!fs.existsSync(base)) process.exit(0);
fs.writeFileSync(${JSON.stringify(ready + '.tmp')}, String(process.pid));
fs.renameSync(${JSON.stringify(ready + '.tmp')}, ${JSON.stringify(ready)});
fs.writeFileSync(process.env.OPEN_LOG, JSON.stringify(process.argv.slice(2)));
const timer = setInterval(() => {
  if (!fs.existsSync(base)) { clearInterval(timer); return; }
  if (!fs.existsSync(release)) return;
  clearInterval(timer);
  process.once('exit', () => fs.writeFileSync(${JSON.stringify(finished)}, 'finished'));
}, 25);
`);
  let pid, exited = false;
  try {
    const r = fx.run(file);
    // Pause only this parent after the real CLI has returned; neither child clock changes.
    if (pauseAfterOpen) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, pauseAfterOpen);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    await waitFor(() => existsSync(ready));
    pid = readPidFile(ready);
    const waitForExit = async () => {
      await waitFor(() => readFileSync(finished, 'utf8') === 'finished' && !alive(pid));
      exited = true;
    };
    await inspect({ fx, file, r, pid, release, finished, waitForExit });
  } finally {
    // Release even if readiness/assertions fail; stop a known survivor before removing its files.
    writeFileSync(release, 'release');
    if (pid === undefined || pid === null) pid = readPidFile(ready) ?? undefined; // the stub publishes ready by rename
    if (pid !== undefined && pid !== null && pid > 0 && !exited) {
      try { process.kill(pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
      await waitFor(() => !alive(pid));
    }
  }
}

for (const pauseAfterOpen of [0, 2500]) {
  test(`a persistent viewer outlives the opener CLI without blocking the view${pauseAfterOpen ? ' across a 2500-ms parent scheduling pause' : ''}`, async t => {
    await withPersistentViewer(t, pauseAfterOpen, async ({ fx, file, r, pid, release, finished, waitForExit }) => {
      await waitFor(() => JSON.parse(readFileSync(fx.log, 'utf8')).length === 1);
      assert.equal(existsSync(finished), false, 'the CLI returns while the viewer is still running');
      assert.equal(alive(pid), true, 'the detached viewer is alive after the CLI returns');
      assert.deepEqual(JSON.parse(readFileSync(fx.log)), [file]);
      assert.match(r.stdout, /Opened/);
      writeFileSync(release, 'release');
      await waitForExit();
      assert.equal(readFileSync(finished, 'utf8'), 'finished', 'the detached viewer survives and exits naturally');
    });
  });
}

test('persistent viewer cleanup stops the detached child when an assertion fails before release', async t => {
  let pid;
  await assert.rejects(withPersistentViewer(t, 0, async viewer => {
    pid = viewer.pid;
    assert.equal(alive(pid), true);
    assert.equal(existsSync(viewer.release), false);
    assert.fail('injected viewer assertion failure');
  }), { code: 'ERR_ASSERTION', message: 'injected viewer assertion failure' });
  assert.equal(alive(pid), false, 'failure cleanup waits for the detached viewer to exit');
});
