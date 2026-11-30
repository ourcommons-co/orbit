import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withSpeechLock } from '../ops/tab_status.mjs';

function lockFixture(t, pid) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-speech-lock-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'speech.lock');
  mkdirSync(dir);
  writeFileSync(join(dir, 'owner'), JSON.stringify({ pid }));
  return dir;
}

test('a speech lock with an unqueryable owner pid is not taken over', async (t) => {
  const dir = lockFixture(t, 2147483648);
  let ran = false;
  await withSpeechLock(dir, () => { ran = true; }, { waitMs: 10, staleMs: 60_000 });
  assert.equal(ran, false);
  assert.equal(existsSync(dir), true);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'owner'), 'utf8')), { pid: 2147483648 });
});

test('a speech lock whose owner has really ended is taken over immediately', async (t) => {
  const child = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
  await once(child, 'exit');
  assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
  const dir = lockFixture(t, child.pid);
  let ran = false;
  await withSpeechLock(dir, () => {
    ran = true;
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'owner'), 'utf8')), { pid: process.pid });
  }, { waitMs: 0, staleMs: 60_000 });
  assert.equal(ran, true);
  assert.equal(existsSync(dir), false);
});
