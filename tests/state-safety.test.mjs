import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeAtomic, withLock } from '../plugin/lib/state.mjs';
import { create, prepareTaskLock, setStatus, readTasks } from '../ops/backlog_cli.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

function writerFixture(t, writer, { prepared = false } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-writer-signal-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = join(import.meta.dirname, '..', 'ops', `${writer === 'activity' ? 'activity' : 'backlog_cli'}.mjs`);
  const env = { ...withoutOrbitEnv(), ORBIT_BACKLOG_DIR: 'backlog' };
  if (writer === 'activity') {
    const file = join(dir, 'activity');
    writeFileSync(file, 'x'.repeat(2100000));
    return { dir, cli, env, file, lock: `${file}.lock`, args: ['append', file, 'rotate'], input: '\nlatest\n' };
  }
  const git = spawnExited('git', ['init', '-q', dir], { env, encoding: 'utf8' }); hermeticGit(dir);
  assert.equal(git.status, 0, git.stderr);
  const b = { dir: join(dir, 'backlog'), root: dir, rel: 'backlog' };
  const task = create(b, { title: 'Release only the active writer lock' });
  if (prepared) prepareTaskLock(b);
  return { dir, cli, env, b, file: join(dir, task.file), lock: join(b.dir, 'orbit-status-lock'),
    args: ['status', task.id, 'IN_PROGRESS'], input: '' };
}

for (const writer of ['activity', 'backlog']) {
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
    test(`BF-MVGK7CXMIM66: ${writer} CLI releases its held lock on ${signal}`, { timeout: 15000 }, async t => {
      // A resumed seedling has already reserved the legacy lock; fresh writers must reserve it themselves.
      const f = writerFixture(t, writer, { prepared: signal === 'SIGTERM' });
      const ready = join(f.dir, 'ready'), sent = join(f.dir, 'sent'), preload = join(f.dir, 'slow-write.mjs');
      // The writer publishes ready inside its locked write and stays there until the test has sent its signal (sent).
      writeFileSync(preload, `
        import fs from 'node:fs';
        import { syncBuiltinESMExports } from 'node:module';
        const rename = fs.renameSync;
        fs.renameSync = (from, to) => {
          if (to === ${JSON.stringify(f.file)}) {
            fs.writeFileSync(${JSON.stringify(ready)}, '');
            while (!fs.existsSync(${JSON.stringify(sent)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
          }
          return rename(from, to);
        };
        syncBuiltinESMExports();
      `);
      const child = spawn(process.execPath, ['--import', preload, f.cli, ...f.args], { cwd: f.dir, env: f.env, stdio: 'pipe' });
      let stderr = '';
      child.stderr.on('data', b => stderr += b);
      const closed = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolve({ code, signal }));
      });
      child.stdin.end(f.input);
      try {
        for (let n = 0; !existsSync(ready); n++) {
          assert.ok(n < 500 && child.exitCode === null && child.signalCode === null, `writer reached its locked write: ${stderr}`);
          await delay(20);
        }
        assert.ok(existsSync(f.lock), 'signal arrives while the writer holds the lock');
        assert.equal(child.kill(signal), true); writeFileSync(sent, '');
        const result = await closed;
        assert.equal(existsSync(f.lock), false, 'the interrupted writer released its lock');
        assert.deepEqual(result, { code, signal: null }, stderr);
        if (writer === 'activity') {
          assert.equal(readFileSync(f.file).length, 1000000, 'rotation finished before exit');
          assert.match(readFileSync(f.file, 'utf8'), /latest\n$/);
        } else {
          assert.equal(readTasks(f.b)[0].fm.status, 'IN_PROGRESS', 'status write finished before exit');
          const legacy = join(f.b.dir, '.status.lock');
          assert.deepEqual(readdirSync(legacy), ['moved-to-orbit-status-lock']);
          assert.deepEqual(readdirSync(join(legacy, 'moved-to-orbit-status-lock')), []);
          assert.throws(() => withLock(legacy, () => assert.fail('older writer entered'), { retries: 0 }), /state lock busy/);
          setStatus(f.b, readTasks(f.b)[0].fm.id, 'DONE');
          assert.equal(readTasks(f.b)[0].fm.status, 'DONE', 'the next writer can acquire the active lock');
        }
      } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await closed;
      }
    });
  }

  test(`BF-MVGK7CXMIM66: ${writer} CLI refuses another live writer's lock`, t => {
    const f = writerFixture(t, writer), before = readFileSync(f.file, 'utf8');
    withLock(f.lock, () => {
      const owner = join(f.lock, 'owner');
      writeFileSync(owner, String(process.pid));
      const result = spawnExited(process.execPath, [f.cli, ...f.args], { cwd: f.dir, env: f.env, input: f.input, encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /state lock busy: .*inspect the writer before removing an abandoned lock/);
      assert.equal(readFileSync(owner, 'utf8'), String(process.pid), 'the live owner still holds its lock');
      assert.equal(readFileSync(f.file, 'utf8'), before);
    });
  });
}

test('BF-MVGK7CXMIM66: activity append can be cancelled while its producer keeps stdin open', { timeout: 15000 }, async t => {
  const f = writerFixture(t, 'activity'), ready = join(f.dir, 'reading'), preload = join(f.dir, 'slow-input.mjs');
  writeFileSync(preload, `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    const read = fs.readFileSync;
    fs.readFileSync = (file, ...args) => {
      if (file === 0) fs.writeFileSync(${JSON.stringify(ready)}, '');
      return read(file, ...args);
    };
    syncBuiltinESMExports();
  `);
  const child = spawn(process.execPath, ['--import', preload, f.cli, ...f.args], { cwd: f.dir, env: f.env, stdio: 'pipe' });
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  try {
    for (let n = 0; !existsSync(ready); n++) {
      assert.ok(n < 500 && child.exitCode === null && child.signalCode === null, 'writer reached its stdin read');
      await delay(20);
    }
    assert.equal(existsSync(f.lock), false, 'input is read before acquiring the writer lock');
    child.kill('SIGTERM');
    let stall;
    const stalled = new Promise((_, reject) => { stall = setTimeout(() => reject(new Error('cancellation still waits for the producer to close stdin')), 10_000); });
    const result = await Promise.race([closed, stalled]).finally(() => clearTimeout(stall));
    assert.deepEqual(result, { code: null, signal: 'SIGTERM' }, 'cancellation does not wait for the producer to close stdin');
    assert.equal(existsSync(f.lock), false);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await closed;
  }
});

test('R5: atomic writes ignore planted legacy temp links and refuse busy locks', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-state-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'settings'), victim = join(dir, 'victim');
  writeFileSync(victim, 'safe');
  symlinkSync(victim, `${file}.orbit-tmp-${process.pid}`);
  writeAtomic(file, 'new');
  assert.equal(readFileSync(victim, 'utf8'), 'safe');
  assert.equal(readFileSync(file, 'utf8'), 'new');
  assert.throws(() => writeAtomic(file, 'overwrite', { exclusive: true }), /EEXIST/);
  withLock(join(dir, 'lock'), () => assert.throws(() => withLock(join(dir, 'lock'), () => assert.fail(), { retries: 0 }), /lock busy/));
  assert.throws(() => withLock(join(dir, 'lock'), () => { throw new Error('failed'); }), /failed/);
  withLock(join(dir, 'lock'), () => {});
});

test('R5: reopening an archived task refuses an occupied open path without losing either file', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-status-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const b = { dir, root: dir, rel: '.' };
  const task = create(b, { title: 'Keep me' });
  // An older close moved it under archive/ (frozen history); a close today leaves the file where it is.
  const open = readTasks(b)[0];
  mkdirSync(join(dir, 'archive'));
  writeFileSync(join(dir, 'archive', open.name), readFileSync(open.path, 'utf8').replace('status: TODO', 'status: DONE'));
  rmSync(open.path);
  assert.equal(setStatus(b, task.id, 'DONE').file, join('archive', open.name), 'a close keeps the archived file in place');
  // Something the CLI cannot read as a task at the open path: the reopen, the one move left, refuses.
  writeFileSync(open.path, 'no front matter\n');
  assert.throws(() => setStatus(b, task.id, 'TODO'), /already exists beside its archive\/ copy/);
  assert.equal(readTasks(b).length, 2);
  assert.equal(readFileSync(open.path, 'utf8'), 'no front matter\n');
  assert.match(readFileSync(join(dir, 'archive', open.name), 'utf8'), /^status: DONE$/m);
});

test('backlog status refuses current and legacy busy locks', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-backlog-lock-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const b = { dir, root: dir, rel: '.' };
  const task = create(b, { title: 'Keep the writer lock' });
  for (const name of ['.status.lock', 'orbit-status-lock']) {
    const lock = join(dir, name);
    mkdirSync(lock);
    assert.throws(() => setStatus(b, task.id, 'IN_PROGRESS'), /state lock busy/);
    rmSync(lock, { recursive: true });
  }
  assert.equal(readTasks(b)[0].fm.status, 'TODO');
  setStatus(b, task.id, 'IN_PROGRESS');
  assert.equal(readTasks(b)[0].fm.status, 'IN_PROGRESS');
});

test('backlog lock cutover keeps older writers excluded after a new writer finishes', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-lock-cutover-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const b = { dir, root: dir, rel: '.' };
  const task = create(b, { title: 'One lock protocol' });
  setStatus(b, task.id, 'IN_PROGRESS');
  assert.throws(() => withLock(join(dir, '.status.lock'), () => assert.fail('older writer entered'), { retries: 0 }), /state lock busy/);
  setStatus(b, task.id, 'DONE');
  assert.equal(readTasks(b)[0].fm.status, 'DONE');
});

test('R5: concurrent registry writers keep every project', async t => {
  const { spawn } = await import('node:child_process');
  const { mkdirSync } = await import('node:fs');
  const { projects } = await import('../plugin/lib/config.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'orbit-register-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const module = new URL('../plugin/lib/config.mjs', import.meta.url).href;
  const mains = Array.from({ length: 8 }, (_, i) => join(dir, `project-${i}`));
  for (const main of mains) mkdirSync(main);
  await Promise.all(mains.map(main => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', `import { register } from ${JSON.stringify(module)}; register(process.argv[1], { env: {}, home: process.argv[2] });`, main, dir]);
    let stderr = ''; child.stderr.on('data', data => { stderr += data; });
    child.on('error', reject); child.on('exit', code => code === 0 ? resolve() : reject(new Error(stderr)));
  })));
  assert.deepEqual(projects({}, dir).sort(), mains.sort());
});
