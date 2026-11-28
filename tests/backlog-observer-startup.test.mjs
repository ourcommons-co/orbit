import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ensureObserver, request, statePaths } from '../lib/backlog-state.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';

const observer = `
  import { readPs } from ${JSON.stringify(import.meta.resolve('./helpers/probe.mjs'))};
  import { mkdirSync, writeFileSync } from 'node:fs';
  import { createServer } from 'node:net';
  import { join } from 'node:path';
  const [mode, lock, socket] = process.argv.slice(1);
  if (mode === 'exit') process.exit(17);
  if (mode === 'signal') process.kill(process.pid, 'SIGTERM');
  else {
    const reading = readPs(process.pid, { fields: ['lstart'] });
    if (reading.state !== 'alive') throw new Error(reading.detail);
    mkdirSync(lock);
    writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, start: reading.rows[0].lstart }));
    process.on('message', () => {
      createServer(conn => conn.once('data', bytes => {
        if (mode === 'exit-on-ping') process.exit(23);
        conn.end(JSON.stringify({ command: JSON.parse(bytes).command, pid: process.pid }) + '\\n');
      })).listen(socket, () => process.send('listening'));
    });
    process.send('claimed');
  }
`;

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'observer-start-'));
  const track = ownedProcesses(t, home);
  const previous = process.env.HOME;
  process.env.HOME = home;
  t.after(() => { process.env.HOME = previous; });
  const { lock, socket } = statePaths();
  t.after(() => rmSync(dirname(socket), { recursive: true, force: true }));

  function standIn(mode = 'owner') {
    let child, claimed;
    return {
      spawn() {
        const claimsLock = mode === 'owner' || mode === 'exit-on-ping';
        child = spawn(process.execPath, ['--input-type=module', '-e', observer, mode, lock, socket], {
          env: hermeticEnv({ HOME: home, LC_ALL: 'C' }), detached: true,
          stdio: claimsLock ? ['ignore', 'ignore', 'inherit', 'ipc'] : 'ignore',
        });
        track(child.pid);
        if (claimsLock) claimed = once(child, 'message', { signal: AbortSignal.timeout(15000) });
        return child;
      },
      get pid() { return child.pid; },
      async claimed() { assert.equal((await claimed)[0], 'claimed'); },
      async listen() {
        const listening = once(child, 'message', { signal: AbortSignal.timeout(15000) });
        child.send('listen');
        assert.equal((await listening)[0], 'listening');
      },
    };
  }
  return { standIn, lock };
}

test('a client waits for an observer that is still starting', async t => {
  const owner = fixture(t).standIn();
  let elapsed = 0;
  await ensureObserver({
    spawn: owner.spawn,
    now: () => elapsed,
    pause: async ms => {
      await owner.claimed();
      elapsed += ms;
      if (elapsed === 3000) await owner.listen();
    },
  });
  assert.equal(elapsed, 3000);
  assert.deepEqual(await request({ command: 'status' }), { command: 'status', pid: owner.pid });
});

test('a client reports an observer that exited before it answered', async t => {
  const child = fixture(t).standIn('exit');
  // Only the exit event can wake this wait.
  await assert.rejects(ensureObserver({ spawn: child.spawn, now: () => 0, pause: () => new Promise(() => {}) }),
    /observer exited with code 17 before answering/);
});

test('a child exiting during its first ping reports its exit code', async t => {
  const owner = fixture(t).standIn('exit-on-ping');
  let elapsed = 0;
  await assert.rejects(ensureObserver({
    spawn: owner.spawn,
    now: () => elapsed,
    pause: async ms => {
      await owner.claimed();
      elapsed += ms;
      if (elapsed === ms) await owner.listen();
    },
  }), /observer exited with code 23 before answering/);
});

test('a client gives up on an owner that never answers', async t => {
  const owner = fixture(t).standIn();
  let elapsed = 0;
  await assert.rejects(ensureObserver({
    spawn: owner.spawn,
    now: () => elapsed,
    pause: async ms => { await owner.claimed(); elapsed += ms; },
  }), error => {
    assert.match(error.message, new RegExp(`owner pid ${owner.pid} did not answer within 5 s`));
    return true;
  });
  assert.equal(elapsed, 5000);
});

test('a contender can exit while the winning owner is starting', async t => {
  const { standIn } = fixture(t);
  const owner = standIn(), contender = standIn('exit');
  owner.spawn();
  await owner.claimed();
  let elapsed = 0, exited;
  await ensureObserver({
    spawn() {
      const child = contender.spawn();
      exited = once(child, 'exit');
      return child;
    },
    now: () => elapsed,
    pause: async ms => {
      await exited;
      elapsed += ms;
      if (elapsed === 150) await owner.listen();
    },
  });
  assert.deepEqual(await request({ command: 'ping' }), { command: 'ping', pid: owner.pid });
});

test('a stale start identity cannot mask a signal exit', async t => {
  const { standIn, lock } = fixture(t);
  mkdirSync(lock);
  writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, start: 'Thu Jan  1 00:00:00 1970' }));
  const child = standIn('signal');
  await assert.rejects(ensureObserver({ spawn: child.spawn, now: () => 0, pause: () => new Promise(() => {}) }),
    /observer exited with signal SIGTERM before answering/);
});
