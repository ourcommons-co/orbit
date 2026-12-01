import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { exited, readParsed, jsonLines, readPs } from './helpers/probe.mjs';
import { testOwner } from './helpers/test-owner.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const player = join(ROOT, 'tests/fixtures/aristotle-player.mjs');
async function until(read, ms, message) {
  const deadline = performance.now() + ms;
  while (performance.now() < deadline) {
    const value = read();
    if (value) return value;
    await sleep(50);
  }
  assert.fail(message);
}
function waitForExit(child, timeoutMs) {
  // OS disappearance (including zombie state) can precede Node's exit event.
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      child.off('exit', onExit);
      child.off('error', onError);
    };
    const onExit = () => { cleanup(); resolve(); };
    const onError = error => { cleanup(); reject(error); };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`child ${child.pid} did not settle exit within ${timeoutMs} ms (exitCode=${child.exitCode}, signalCode=${child.signalCode})`));
    }, timeoutMs);
    child.once('exit', onExit);
    child.once('error', onError);
  });
}

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-player-leak-')));
  const track = ownedProcesses(t, root);
  const log = join(root, 'playback.jsonl');
  writeFileSync(`${log}.hold`, 'hold');
  return { root, log, track };
}

test('an interrupted held-player test leaves no player or worker', async t => {
  const { root, log, track } = fixture(t);
  const script = join(root, 'held.test.mjs');
  // A real test-file owner is killed alone: signalling its group would kill the
  // player too and conceal the leak. The outer test owns emergency group cleanup.
  writeFileSync(script, `
    import { test } from 'node:test';
    import { SpeechClient } from ${JSON.stringify(pathToFileURL(join(ROOT, 'ops/aristotle_speech.mjs')).href)};
    test('held speech', async t => {
      const speech = new SpeechClient({
        worker: [process.execPath, ${JSON.stringify(join(ROOT, 'tests/fixtures/aristotle-worker.mjs'))}, 'ok'],
        player: [process.execPath, ${JSON.stringify(player)}, ${JSON.stringify(log)}],
        cacheRoot: ${JSON.stringify(root)},
      });
      t.after(() => speech.close());
      await speech.speak('One. Two. Three.');
    });
  `);
  const child = spawn(process.execPath, ['--test', script], { cwd: ROOT, env: hermeticEnv(), detached: true, stdio: 'ignore' });
  track(child.pid);
  const rows = await until(() => readParsed(log, jsonLines), 10_000, 'held player never started');
  const pid = rows[0].pid;
  const reading = readPs([pid], { fields: ['pid', 'ppid'] });
  assert.equal(reading.state, 'alive', reading.detail);
  const owner = Number(reading.rows[0].ppid);
  const children = readPs(null, { fields: ['pid', 'ppid', 'command'] });
  assert.equal(children.state, 'alive', children.detail);
  const workers = children.rows.filter(r => Number(r.ppid) === owner && r.command.includes('aristotle-worker.mjs')).map(r => Number(r.pid));
  assert.equal(workers.length, 1, JSON.stringify(children.rows.filter(r => Number(r.ppid) === owner)));
  process.kill(owner, 'SIGKILL');
  const start = performance.now();
  await until(() => [pid, ...workers].every(p => exited(p)), 10_000, `player ${pid} or worker ${workers} survived the interrupted test`);
  t.diagnostic(`player and worker exited within ${Math.round(performance.now() - start)} ms of SIGKILL`);
});

test('a held player rejects a reused owner PID', async t => {
  const { root, log, track } = fixture(t);
  const wav = join(root, 'test.wav');
  writeFileSync(wav, Buffer.alloc(46));
  const owner = { ...testOwner(), started: 'an earlier process incarnation' };
  const child = spawn(process.execPath, [player, log, wav], {
    env: hermeticEnv({ TEST_ARISTOTLE_PLAYER_OWNER: JSON.stringify(owner) }), detached: true, stdio: 'ignore',
  });
  track(child.pid);
  await waitForExit(child, 3000);
  assert.equal(child.signalCode, null);
  assert.equal(child.exitCode, 0);
});

test('an unreadable owner probe still bounds the held player lifetime', async t => {
  const { root, log, track } = fixture(t);
  const wav = join(root, 'test.wav');
  writeFileSync(wav, Buffer.alloc(46));
  const child = spawn(process.execPath, [player, log, wav], {
    env: hermeticEnv({ TEST_ARISTOTLE_PLAYER_OWNER: JSON.stringify(testOwner()), PATH: root }),
    detached: true, stdio: 'ignore',
  });
  track(child.pid);
  const start = performance.now();
  await until(() => readParsed(log, jsonLines), 3000, 'held player never started with unreadable ps');
  await waitForExit(child, Math.max(1, 10_000 - (performance.now() - start)));
  assert.equal(child.signalCode, null);
  assert.equal(child.exitCode, 0);
});

test('waitForExit waits for Node exit settlement after OS PID disappearance', async t => {
  const { track } = fixture(t);
  const child = spawn(process.execPath, ['-e', 'process.exit(0)'], {
    env: hermeticEnv(), detached: true, stdio: 'ignore',
  });
  track(child.pid);
  // Keep libuv from dispatching exit while the OS ends the real child. This
  // deterministically creates the same gap as the intermittent CI failure.
  const deadline = performance.now() + 3000;
  while (!exited(child.pid)) {
    assert.ok(performance.now() < deadline, `child ${child.pid} never exited at the OS`);
  }
  assert.equal(child.exitCode, null, 'Node has not dispatched exit yet');
  await waitForExit(child, 3000);
  assert.equal(child.signalCode, null);
  assert.equal(child.exitCode, 0);
});

test('waitForExit rejects with timeout details when a child survives', async t => {
  const { track } = fixture(t);
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    env: hermeticEnv(), detached: true, stdio: 'ignore',
  });
  track(child.pid);
  const exitListeners = child.listenerCount('exit');
  const errorListeners = child.listenerCount('error');
  try {
    await assert.rejects(waitForExit(child, 25), {
      message: `child ${child.pid} did not settle exit within 25 ms (exitCode=null, signalCode=null)`,
    });
    assert.equal(child.listenerCount('exit'), exitListeners);
    assert.equal(child.listenerCount('error'), errorListeners);
  } finally {
    child.kill('SIGKILL');
    await waitForExit(child, 3000);
  }
  assert.equal(child.signalCode, 'SIGKILL');
  // Waiting after settlement must not miss the already-dispatched event.
  await waitForExit(child, 25);
});
