import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { startHost, stopHost } from '../lib/morse/host.mjs';
import { processBirth } from '../lib/morse/process.mjs';
import { startBackground, stopBackground } from '../lib/morse/service.mjs';
import { setupMorse } from '../lib/morse/settings.mjs';
import { load } from '../lib/morse/store.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';

function fixture(t) {
  const main = realpathSync(mkdtempSync(join(tmpdir(), 'morse-service-')));
  const track = ownedProcesses(t, main);
  mkdirSync(join(main, 'home'));
  const env = hermeticEnv({ HOME: join(main, 'home') });
  execFileSync('git', ['init', '-q', main], { env }); hermeticGit(main, { env });
  mkdirSync(join(main, '.orbit'));
  writeFileSync(join(main, '.orbit/config.json'), '{}');
  const dir = join(main, '.orbit/morse');
  setupMorse(main, { dir });

  function spawnHost() {
    const script = "process.on('SIGTERM', () => process.stdout.write('signalled')); process.stdin.resume(); process.stdout.write('ready');";
    const child = spawn(process.execPath, ['-e', script], { env, detached: true, stdio: ['pipe', 'pipe', 'ignore'] });
    track(child.pid);
    return child;
  }
  return { main, dir, env, spawnHost, track, launchFile: join(dir, 'host-launch.json') };
}

function recordLaunch(f, pid) {
  const identity = processBirth(pid);
  writeFileSync(f.launchFile, JSON.stringify({ key: 'prior', pid, identity, at: Date.now() }) + '\n');
}

async function stoppedHost(f) {
  const child = f.spawnHost();
  await once(child.stdout, 'data'); // SIGTERM handler installed
  startHost(f.dir, { pid: child.pid });
  recordLaunch(f, child.pid);
  stopBackground(f.dir);
  assert.equal(load(f.dir).state.host.state, 'stopped');
  return child;
}

async function finishTick(child) {
  assert.equal(child.exitCode, null);
  child.ref(); // startBackground unrefs its child. Keep the test alive until it receives the exit event.
  const exit = once(child, 'exit');
  child.stdin.end();
  assert.deepEqual(await exit, [0, null]);
}

test('a start straight after a stop waits for the stopped host to exit and starts a new one', async t => {
  const f = fixture(t);
  const old = await stoppedHost(f);
  let time = 0, launches = 0, next;
  const receipt = await startBackground(f.main, f.dir, {
    env: f.env,
    now: () => time += 1000,
    pause: () => finishTick(old),
    launch() {
      launches++;
      assert.equal(processBirth(old.pid), null);
      next = f.spawnHost();
      startHost(f.dir, { pid: next.pid });
      return next;
    },
  });
  assert.equal(launches, 1);
  assert.deepEqual(receipt, { attached: false, ready: true, pid: next.pid, health: 'Running' });
  const record = JSON.parse(readFileSync(f.launchFile, 'utf8'));
  assert.equal(record.pid, next.pid);
  assert.equal(record.identity, processBirth(next.pid));
});

test('a start refuses, naming the stopped host, when it outlives the wait', async t => {
  const f = fixture(t);
  const old = await stoppedHost(f);
  const before = readFileSync(f.launchFile, 'utf8');
  let time = 0;
  await assert.rejects(startBackground(f.main, f.dir, {
    env: f.env, launch: assert.fail, now: () => time, timeout: 250,
    pause: ms => { time += ms; },
  }), error => {
    assert.match(error.message, new RegExp(`pid ${old.pid}\\b`));
    assert.match(error.message, /still finishing its last tick after the stop/i);
    assert.match(error.message, /reasoning turn.*up to five minutes/i);
    assert.match(error.message, /start again once it has exited/i);
    assert.doesNotMatch(error.message, /stopped during startup|inspect host\.log/i);
    return true;
  });
  assert.equal(time, 250);
  assert.equal(readFileSync(f.launchFile, 'utf8'), before);
});

for (const reusedPid of [false, true]) {
  test(`a live launch awaiting registration is attached to with ${reusedPid ? 'a reused' : 'a new'} pid`, async t => {
    const f = fixture(t);
    const child = f.spawnHost();
    if (reusedPid) {
      startHost(f.dir, { pid: child.pid, identity: 'previous process birth' });
      stopHost(f.dir);
    }
    recordLaunch(f, child.pid);
    const receipt = await startBackground(f.main, f.dir, {
      env: f.env, launch: assert.fail,
      pause: () => startHost(f.dir, { pid: child.pid }),
    });
    assert.deepEqual(receipt, { attached: true, ready: true, pid: child.pid, health: 'Running' });
  });
}

test('a waiting start attaches to a replacement launched by a competing start', async t => {
  const f = fixture(t);
  const old = await stoppedHost(f);
  let replacement;
  const receipt = await startBackground(f.main, f.dir, {
    env: f.env, launch: assert.fail,
    async pause() {
      await finishTick(old);
      replacement = await startBackground(f.main, f.dir, {
        env: f.env,
        launch() {
          const child = f.spawnHost();
          startHost(f.dir, { pid: child.pid });
          return child;
        },
      });
    },
  });
  assert.equal(replacement.attached, false);
  assert.equal(receipt.attached, true);
  assert.equal(receipt.ready, true);
  assert.equal(receipt.pid, replacement.pid);
});

test('a host that exits before readiness is named in the start failure', async t => {
  const f = fixture(t);
  let child;
  const launched = startBackground(f.main, f.dir, {
    env: f.env,
    launch() { child = f.spawnHost(); return child; },
    pause: () => once(child, 'exit'),
  });
  const attached = startBackground(f.main, f.dir, {
    env: f.env, launch: assert.fail, pause: () => once(child, 'exit'),
  });
  const results = Promise.allSettled([launched, attached]);
  await finishTick(child);
  const failures = await results;
  for (const [index, start] of ['this start', 'another start'].entries()) {
    const failure = failures[index];
    assert.equal(failure.status, 'rejected');
    assert.match(failure.reason.message, new RegExp(`pid ${child.pid}\\b`));
    assert.ok(failure.reason.message.includes(`launched by ${start}`));
    assert.match(failure.reason.message, /exited before acknowledging readiness/i);
    assert.match(failure.reason.message, /output is in host\.log/i);
    assert.match(failure.reason.message, /configuration and grant are saved/i);
  }
});

for (const boundary of ['before ownership check', 'at registration']) {
  test(`stop cancels an owned host before it registers: ${boundary}`, { timeout: 10_000 }, async t => {
    const f = fixture(t);
    if (boundary === 'at registration') {
      startHost(f.dir); // The journal still names an earlier foreground generation.
      stopHost(f.dir);
    }
    const script = `
      import { authorizedHost } from ${JSON.stringify(new URL('../lib/morse/service.mjs', import.meta.url).href)};
      import { startHost, tick } from ${JSON.stringify(new URL('../lib/morse/host.mjs', import.meta.url).href)};
      const dir = process.env.ORBIT_MORSE_DIR;
      const authorized = () => authorizedHost(dir, 'prior');
      // Keep SIGTERM from hiding a missing durable fence once runCommand has installed its handlers.
      process.on('SIGTERM', () => {});
      process.on('message', async message => {
        if (message === 'check') { process.send({ authorized: authorized() }); return; }
        try {
          if (${JSON.stringify(boundary)} === 'before ownership check' && !authorized()) process.exit(0);
          const { generation } = startHost(dir, { authorize: authorized });
          await tick(dir, { generation });
          process.exit(0);
        } catch (e) { process.exit(e.code === 'superseded' ? 0 : 1); }
      });
      process.send('registration gate');
    `;
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...f.env, ORBIT_MORSE_DIR: f.dir }, detached: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });
    f.track(child.pid);
    const exit = once(child, 'exit');
    assert.deepEqual(await once(child, 'message'), ['registration gate', undefined]);
    recordLaunch(f, child.pid);
    if (boundary === 'at registration') {
      const checked = once(child, 'message');
      child.send('check');
      assert.deepEqual(await checked, [{ authorized: true }, undefined]);
    }
    const before = load(f.dir).state.host.generation;
    const seq = load(f.dir).state.seq;
    assert.deepEqual(stopBackground(f.dir), { returned: [] });
    child.send('register');
    assert.deepEqual(await exit, [0, null]);
    const state = load(f.dir).state;
    assert.equal(state.host.generation, before, 'cancelled launch must not register a generation');
    assert.notEqual(state.host.state, 'running');
    assert.equal(state.activity.some(e => Number(e.id) > seq && ['host.started', 'host.heartbeat'].includes(e.type)), false);
    // The cancelled launch must not prevent a later explicit start.
    const receipt = await startBackground(f.main, f.dir, {
      env: f.env,
      launch() { const next = f.spawnHost(); startHost(f.dir, { pid: next.pid }); return next; },
    });
    assert.equal(receipt.ready, true);
    assert.equal(load(f.dir).state.host.generation, before + 1);
  });
}

test('stop never signals a launch whose birth identity does not match the live process', async t => {
  const f = fixture(t);
  const child = f.spawnHost();
  await once(child.stdout, 'data');
  const identity = processBirth(child.pid);
  startHost(f.dir, { pid: child.pid });
  writeFileSync(f.launchFile, JSON.stringify({ key: 'prior', pid: child.pid, identity: 'different birth' }));
  let signalled = false;
  child.stdout.on('data', () => { signalled = true; });
  stopBackground(f.dir);
  // This process ignores SIGTERM, so use its explicit signal receipt as well as its continued life.
  assert.equal(processBirth(child.pid), identity);
  await finishTick(child);
  assert.equal(signalled, false);
});

test('stop leaves foreground-host and worker processes alive without an owned launch', async t => {
  const f = fixture(t);
  const foreground = f.spawnHost(), worker = f.spawnHost();
  await Promise.all([once(foreground.stdout, 'data'), once(worker.stdout, 'data')]);
  startHost(f.dir, { pid: foreground.pid });
  let signalled = false;
  for (const child of [foreground, worker]) child.stdout.on('data', () => { signalled = true; });
  stopBackground(f.dir);
  assert.equal(load(f.dir).state.host.state, 'stopped');
  await Promise.all([finishTick(foreground), finishTick(worker)]);
  assert.equal(signalled, false);
});
