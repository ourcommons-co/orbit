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
  // A ps probe can see a zombie before Node delivers the child's exit event and records its status.
  await until(() => child.exitCode !== null || child.signalCode !== null, 3000, 'held player accepted a reused owner PID');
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
  await until(() => child.exitCode !== null || child.signalCode !== null, Math.max(1, 10_000 - (performance.now() - start)), 'held player survived its independent deadline');
  assert.equal(child.signalCode, null);
  assert.equal(child.exitCode, 0);
});
