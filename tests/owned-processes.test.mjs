// R3 (docs/research/test-reliability.md): tests/helpers/owned-processes.mjs ends and reaps every tracked process
// group before it removes the test's folder. Node only, so it runs where the zsh fixtures in tests/ops-ui.test.mjs skip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { endPids, ownedProcesses } from './helpers/owned-processes.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// A writer whose parent exits leaves the test's group behind, reparented to init, still writing into the folder.
const WRITER = `const { spawn } = require('node:child_process');
const c = spawn(process.execPath, ['-e', "const fs = require('fs'); for (let i = 0; ; i++) fs.writeFileSync(process.argv[1] + '/writer.' + i, '')", process.argv[1]], { stdio: 'ignore' });
c.unref();
process.stdout.write(String(c.pid));`;

test('ownedProcesses: a tracked group whose writer outlived its leader is ended, then the folder is removed', async (t) => {
  let base, pid;
  await t.test('a test leaves a writer behind', (st) => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'owned-processes-')));
    const track = ownedProcesses(st, base);
    const r = spawnExited(process.execPath, ['-e', WRITER, base], { encoding: 'utf8', timeout: 10_000, detached: true });
    track(r.pid);
    assert.equal(r.status, 0, r.stderr);
    pid = Number(r.stdout);
    assert.ok(pid > 0, `the writer's pid: ${r.stdout}`);
    const written = () => readdirSync(base).filter((f) => f.startsWith('writer.')).length;
    for (const until = Date.now() + 5000; written() === 0 && Date.now() < until;) nap(20);
    assert.ok(written() > 0, 'the writer is writing when its leader has exited');
  });
  assert.equal(existsSync(base), false, 'the teardown removed the folder');
  for (const until = Date.now() + 5000; alive(pid) && Date.now() < until;) nap(20);   // init reaps it
  assert.equal(alive(pid), false, 'the teardown ended the writer rather than outlasting it');
});

test('ownedProcesses: a fixture\'s own removal runs only once every tracked group is gone', async (t) => {
  let base, child, seen;
  await t.test('a test tracks a live group', (st) => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'owned-processes-')));
    const track = ownedProcesses(st, base, { remove: () => {
      try { process.kill(-child.pid, 0); seen = 'present'; } catch (e) { seen = e.code; }
      spawnSync('rm', ['-rf', base]);
    } });
    child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' });
    track(child.pid);
    track(undefined);   // a spawn that never started has no pid
  });
  assert.ok(['ESRCH', 'EPERM'].includes(seen), `the group was still running when the removal began: ${seen}`);
  assert.equal(existsSync(base), false, 'the fixture\'s removal ran');
});

// A pid read from a file is a grandchild (here: the writer its leader left behind), not a child whose exit this
// process can await: endPids signals it and waits until it is gone, so the removal after it finds no writer.
test('endPids: a signalled grandchild is gone when the wait returns, and a pid already gone is not an error', async () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'owned-processes-')));
  const r = spawnExited(process.execPath, ['-e', WRITER, base], { encoding: 'utf8', timeout: 10_000 });
  assert.equal(r.status, 0, r.stderr);
  const pid = Number(r.stdout);
  assert.ok(pid > 0 && alive(pid), `the writer is running: ${r.stdout}`);
  await endPids([pid]);
  assert.equal(alive(pid), false, 'the writer is gone when the wait returns');
  await assert.doesNotReject(endPids([pid]), 'a pid already reaped');
  spawnSync('rm', ['-rf', base]);
});

test('endPids: a value that is not a pid is refused before anything is signalled', async () => {
  const sent = [];
  for (const bad of [NaN, 0, -42, 1.5, '12']) {
    await assert.rejects(endPids([process.pid, bad], (pid, sig) => sent.push([pid, sig])), { name: 'RangeError', message: /not a pid/ }, String(bad));
  }
  assert.deepEqual(sent, [], 'no signal went out');
});
