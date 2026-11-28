import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = resolve(import.meta.dirname, '..');
const noZsh = spawnExited('sh', ['-c', 'command -v zsh'], { env: withoutOrbitEnv() }).status !== 0;

function fixture(t, { customRuns = false, skipWaits = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ops-pull-lock-'));
  let finish = async () => {};
  t.after(async () => { try { await finish(); } finally { rmSync(dir, { recursive: true, force: true }); } });
  const home = join(dir, 'home'), main = join(dir, 'main'), remote = join(dir, 'remote');
  mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'),
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
    ORBIT_MAIN: main, OPS_PROGRESS_TTY: join(dir, 'progress'), OPS_RESULT_FILE: join(dir, 'result') };
  function git(cwd, ...args) {
    const r = spawnExited('git', ['-C', cwd, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  }
  git(dir, 'init', '-q', '-b', 'staging', remote); hermeticGit(remote, { env });
  writeFileSync(join(remote, '.gitignore'), '.orbit/\n');
  writeFileSync(join(remote, 'tracked'), 'original\n');
  git(remote, 'add', '.'); git(remote, 'commit', '-qm', 'initial');
  git(dir, 'clone', '-q', '--no-hardlinks', remote, main); hermeticGit(main, { env });
  adoptFixture(main, { backlog: false, adapter: false, chain: false, commands: {} });
  const before = git(main, 'rev-parse', 'HEAD');
  writeFileSync(join(remote, 'incoming'), 'new upstream file\n');
  git(remote, 'add', '.'); git(remote, 'commit', '-qm', 'incoming');
  const target = git(remote, 'rev-parse', 'HEAD');
  const runs = customRuns ? join(dir, 'custom-runs') : join(main, '.orbit', 'chain');
  if (customRuns) env.CHAIN_RUNS_DIR = runs;
  const lock = join(runs, 'launch.lock');
  mkdirSync(lock, { recursive: true });
  writeFileSync(join(lock, 'owner'), 'another launcher\n');

  // Observe the real lock's first wait, without replacing its filesystem or timing behavior.
  // This is a barrier: mutations happen after PULL has reached contention, not after a guessed sleep.
  // With skipWaits, every wait after the first returns at once: the lock still makes all its real attempts,
  // without the two minutes of sleeping between them that ran past the test's timeout on a loaded macOS runner.
  const waiting = join(dir, 'waiting'), preload = join(dir, 'observe-wait.cjs');
  writeFileSync(preload, `const { existsSync, writeFileSync } = require('node:fs');
const wait = Atomics.wait;
Atomics.wait = function (...args) {
  if (!new Error().stack.includes('acquireLaunchLock')) return wait.apply(this, args);
  if (${JSON.stringify(skipWaits)} && existsSync(${JSON.stringify(waiting)})) return 'timed-out';
  writeFileSync(${JSON.stringify(waiting)}, 'waiting');
  return wait.apply(this, args);
};\n`);
  env.NODE_OPTIONS = `${env.NODE_OPTIONS || ''} --require=${preload}`;
  const child = spawn('zsh', ['-f', '-c', 'source "$1/ops/agents.zsh"; _ops_pull', 'pull-test', root],
    { cwd: main, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', ended = false;
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => { ended = true; resolve(code); });
  });
  finish = async () => { release(); await done; };
  function release() { rmSync(lock, { recursive: true, force: true }); }
  async function atLock() {
    const deadline = Date.now() + 15000;
    while (!existsSync(waiting) && !ended && Date.now() < deadline) await delay(20);
    assert.ok(existsSync(waiting), `PULL must wait on launch.lock; output: ${output}`);
    assert.equal(git(main, 'rev-parse', 'HEAD'), before);
    // Bare fetch must finish even though the launch lock is held.
    assert.equal(git(main, 'rev-parse', 'origin/staging'), target);
  }
  return { main, lock, before, target, git, done, release, atLock, output: () => output,
    result: () => readFileSync(env.OPS_RESULT_FILE, 'utf8').trim() };
}

test('PULL fetches without launch.lock, then waits for release before moving HEAD', { skip: noZsh }, async t => {
  const f = fixture(t, { customRuns: true });
  await f.atLock();
  f.release();
  assert.equal(await f.done, 0, f.output());
  assert.equal(f.git(f.main, 'rev-parse', 'HEAD'), f.target);
  assert.equal(f.result(), 'pulled 1 commit(s)');
  assert.ok(!existsSync(f.lock), 'successful PULL releases its lock');
});

for (const change of ['dirty', 'branch', 'local commit']) {
  test(`PULL rechecks ${change} checkout changes made while waiting for launch.lock`, { skip: noZsh }, async t => {
    const f = fixture(t);
    await f.atLock();
    let expected = f.before;
    if (change === 'dirty') writeFileSync(join(f.main, 'tracked'), 'changed while waiting\n');
    else if (change === 'branch') f.git(f.main, 'switch', '-qc', 'feature');
    else {
      f.git(f.main, 'commit', '--allow-empty', '-qm', 'local commit while waiting');
      expected = f.git(f.main, 'rev-parse', 'HEAD');
    }
    f.release();
    assert.equal(await f.done, 1, f.output());
    assert.equal(f.git(f.main, 'rev-parse', 'HEAD'), expected);
    assert.match(f.output(), change === 'dirty' ? /local changes/ : change === 'branch' ? /checkout is not on/ : /1 local commit/);
    assert.ok(!existsSync(f.lock), 'refusal releases the acquired lock');
  });
}

test('PULL reports launch.lock after its bounded wait and never steals it', { skip: noZsh, timeout: 60000 }, async t => {
  const f = fixture(t, { skipWaits: true });
  await f.atLock();
  assert.equal(await f.done, 1, f.output());
  assert.match(f.output(), /state lock busy: .*launch\.lock; inspect the writer/);
  assert.equal(f.git(f.main, 'rev-parse', 'HEAD'), f.before);
  assert.equal(readFileSync(join(f.lock, 'owner'), 'utf8'), 'another launcher\n');
});
