import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lanes } from './helpers/yolo.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { compareAndUnlock, ended, listTrees, releaseEnded, SWEEP_WAIT_MS, treeAt, withTransition } from '../plugin/lib/worktree-owner.mjs';

const HOOK = join(import.meta.dirname, '../plugin/hooks/worktree-release.mjs');
const CLAIM = join(import.meta.dirname, '../plugin/hooks/worktree-claim.mjs');
const git = (cwd, ...args) => spawnExited('git', ['-C', cwd, ...args], { encoding: 'utf8' });
const held = (l, cwd) => treeAt(listTrees(l.main), cwd).locked;
const record = cwd => join(git(cwd, 'rev-parse', '--absolute-git-dir').stdout.trim(), 'orbit-last-session');
const endedPid = () => spawnExited(process.execPath, ['-e', '0']).pid;

function runner(t) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-release-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: home, XDG_CONFIG_HOME: join(home, 'config') });
  return (payload, extraEnv = {}, hook = HOOK) => {
    const result = spawnExited(hook, [], {
      input: typeof payload === 'string' ? payload : JSON.stringify({
        hook_event_name: 'SessionEnd', session_id: 'S1', reason: 'prompt_input_exit', ...payload,
      }), encoding: 'utf8', env: { ...env, ...extraEnv },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  };
}

test('SessionEnd releases the lock of the worktree the session ends in', t => {
  const l = lanes(t), run = runner(t);
  const other = l.add('also-mine', `orbit:session=S1@${process.pid}`);
  run({ hook_event_name: 'SessionStart', cwd: l.free }, {}, CLAIM);
  assert.equal(held(l, l.free), `orbit:session=S1@${process.pid}`);
  const sub = join(l.free, 'sub'); mkdirSync(sub);
  assert.equal(run({ cwd: sub }), `Orbit released session lock: ${l.free}\n`);
  assert.equal(held(l, l.free), null);
  assert.equal(readFileSync(record(l.free), 'utf8').trim(), `orbit:session=S1@${process.pid}`);
  assert.equal(held(l, other), `orbit:session=S1@${process.pid}`);
  assert.equal(run({ cwd: sub }), '', 'repeated SessionEnd is a no-op');
  const dead = endedPid(), orphan = l.add('ended', `orbit:session=S1@${dead}`);
  assert.equal(run({ cwd: orphan }), `Orbit released session lock: ${orphan}\n`);
  assert.equal(held(l, orphan), null);
  assert.equal(readFileSync(record(orphan), 'utf8').trim(), `orbit:session=S1@${dead}`);
});

test('SessionEnd leaves every other lock in place', t => {
  const l = lanes(t), run = runner(t);
  const reasons = [
    `orbit:session=other@${endedPid()}`, 'orbit:session=S1@1', 'orbit:session=S1',
    'orbit:session=S1@2147483648', 'orbit:session=S1@99999999999999999999',
    `orbit:launch=${Date.now()}`, 'orbit:launch=1', 'orbit:brainstorm=topic', 'orbit:transfer=ticket',
    'orbit:session=codex:123', 'orbit:session=mirror:123', 'operator hold', '',
  ];
  for (const [i, reason] of reasons.entries()) {
    const cwd = l.add(`held-${i}`, reason);
    if (!reason) assert.equal(git(cwd, 'worktree', 'lock', cwd).status, 0);
    assert.equal(run({ cwd }), '', reason);
    assert.equal(held(l, cwd), reason);
    assert.equal(existsSync(record(cwd)), false);
  }
  const own = l.add('active', `orbit:session=S1@${process.pid}`);
  for (const payload of [
    { reason: 'clear' }, { reason: 'resume' }, { agent_id: 'subagent' },
    { hook_event_name: 'SessionStart' }, { session_id: null }, { session_id: {} }, { cwd: null },
  ]) {
    assert.equal(run({ cwd: own, ...payload }), '');
    assert.equal(held(l, own), `orbit:session=S1@${process.pid}`);
  }
  for (const input of ['', '{bad json', 'null', '[]']) assert.equal(run(input), '');
  assert.equal(held(l, own), `orbit:session=S1@${process.pid}`);
  assert.equal(run({ cwd: l.main }), '');
  rmSync(join(l.main, '.orbit/config.json'));
  assert.equal(run({ cwd: own }), '');
  assert.equal(held(l, own), `orbit:session=S1@${process.pid}`);
  assert.equal(existsSync(record(own)), false);
});

test('a released worktree can be removed, a held one is refused', t => {
  const l = lanes(t), run = runner(t), cwd = l.add('remove', `orbit:session=S1@${process.pid}`);
  const before = git(l.main, 'worktree', 'remove', cwd);
  assert.notEqual(before.status, 0);
  assert.match(before.stderr, /locked/);
  run({ cwd });
  const after = git(l.main, 'worktree', 'remove', cwd);
  assert.equal(after.status, 0, after.stderr);
  assert.equal(existsSync(cwd), false);
});

test('failed resume record writes and busy transitions keep the session lock without blocking exit', t => {
  const l = lanes(t), run = runner(t), cwd = l.add('failure', `orbit:session=S1@${process.pid}`);
  mkdirSync(record(cwd));
  assert.equal(run({ cwd }), '');
  assert.equal(held(l, cwd), `orbit:session=S1@${process.pid}`);
  rmSync(record(cwd), { recursive: true });
  withTransition(cwd, () => {
    assert.equal(run({ cwd }, { ORBIT_OWNER_WAIT: '0' }), '');
    assert.equal(held(l, cwd), `orbit:session=S1@${process.pid}`);
    assert.equal(existsSync(record(cwd)), false);
  });
});

test('a changed lock cannot be released or overwrite resume evidence from a stale snapshot', t => {
  const l = lanes(t), cwd = l.add('replaced', `orbit:session=S1@${endedPid()}`);
  const stale = treeAt(listTrees(l.main), cwd), expected = stale.locked;
  assert.equal(git(cwd, 'worktree', 'unlock', cwd).status, 0);
  assert.equal(git(cwd, 'worktree', 'lock', '--reason', `orbit:session=S1@${process.pid}`, cwd).status, 0);
  assert.equal(compareAndUnlock(stale, expected, { rememberSession: true }), false);
  assert.equal(held(l, cwd), `orbit:session=S1@${process.pid}`);
  assert.equal(existsSync(record(cwd)), false);
});

// BF-MWTFMEIHMRWH: a Claude session that crashes never runs SessionEnd, so its lock outlives it and Agent View's
// row removal (git worktree remove) is refused until wt clean. The worktree probe's sweep releases such a lock.
function sweeper(t) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-sweep-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: home, XDG_CONFIG_HOME: join(home, 'config') });
  return (dir, extraEnv = {}) => spawnExited(HOOK, ['--sweep', dir], { encoding: 'utf8', env: { ...env, ...extraEnv } });
}
// A Claude stand-in that claims a worktree through the real SessionStart hook, then exits without SessionEnd.
function crash(l, cwd, extraEnv = {}) {
  const env = hermeticEnv({ HOME: l.main, XDG_CONFIG_HOME: join(l.main, '.config'), ...extraEnv });
  const r = spawnExited(process.execPath, ['-e', `require('child_process').execFileSync(${JSON.stringify(CLAIM)}, {
    input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'S1', cwd: ${JSON.stringify(cwd)} }) });
    process.stdout.write(String(process.pid))`], { encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^[1-9]\d*$/, 'the PID protocol is plain digits, even with forced color');
  return Number(r.stdout.trim());
}

for (const [suffix, extraEnv] of [
  ['', {}],
  [' with FORCE_COLOR=1 and NO_COLOR=1', { FORCE_COLOR: '1', NO_COLOR: '1' }],
]) {
  test(`R1: the probe sweep releases a crashed Claude session lock, so its worktree can be removed${suffix}`, t => {
    const l = lanes(t), sweep = sweeper(t), cwd = l.add('crashed');
    const pid = crash(l, cwd, extraEnv), reason = `orbit:session=S1@${pid}`;
    assert.equal(held(l, cwd), reason, 'the crashed session still holds the worktree');
    const before = git(l.main, 'worktree', 'remove', cwd);
    assert.notEqual(before.status, 0);
    assert.match(before.stderr, /locked/);
    const r = sweep(l.main);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, `Orbit released session lock: ${cwd}\n`);
    assert.equal(held(l, cwd), null);
    assert.equal(readFileSync(record(cwd), 'utf8'), `${reason}\n`, 'the exact released reason is the resume evidence');
    const after = git(l.main, 'worktree', 'remove', cwd);
    assert.equal(after.status, 0, after.stderr);
    assert.equal(existsSync(cwd), false);
  });
}

test('the sweep keeps live, pid-less, malformed and non-Claude locks', t => {
  const l = lanes(t), sweep = sweeper(t), dead = endedPid();
  const reasons = [
    `orbit:session=S1@${process.pid}`, 'orbit:session=S1@1', 'orbit:session=S1', 'orbit:session=S1@0123',
    `orbit:session=@${dead}`, 'orbit:session=S1@2147483648', 'orbit:session=S1@99999999999999999999',
    `orbit:launch=${Date.now()}`, 'orbit:launch=1', 'orbit:brainstorm=topic', 'orbit:transfer=ticket',
    'orbit:session=codex:123', `orbit:session=codex:thread@${dead}`, 'orbit:session=mirror:123',
    `orbit:session=mirror:x@${dead}`, `orbit:session=antigravity:1@${dead}`, 'operator hold', `held by S1@${dead}`, '',
  ];
  const trees = reasons.map((reason, i) => {
    const cwd = l.add(`kept-${i}`, reason);
    if (!reason) assert.equal(git(cwd, 'worktree', 'lock', cwd).status, 0);
    return cwd;
  });
  const gone = l.add('gone', `orbit:session=S2@${dead}`);
  const r = sweep(l.free);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `Orbit released session lock: ${gone}\n`, 'only the ended Claude session lock goes');
  for (const [i, cwd] of trees.entries()) {
    assert.equal(held(l, cwd), reasons[i], reasons[i]);
    assert.equal(existsSync(record(cwd)), false, reasons[i]);
  }
  assert.equal(held(l, l.own), 'orbit:session=S1');
  assert.equal(git(l.main, 'worktree', 'remove', trees[0]).status === 0, false, 'a live session keeps its worktree');
  assert.equal(ended(2147483648), false, 'a pid the kernel cannot be asked about is not proof of an ended process');
  assert.equal(ended(1), false, 'EPERM: running, only not ours');
});

test('the sweep reports a failed worktree read or record write and keeps those locks', t => {
  const l = lanes(t), sweep = sweeper(t), dead = endedPid();
  const unwritable = l.add('unwritable', `orbit:session=S1@${dead}`), next = l.add('next', `orbit:session=S2@${dead}`);
  mkdirSync(record(unwritable));
  const r = sweep(l.main);
  assert.equal(r.status, 1);
  assert.equal(r.stdout, `Orbit released session lock: ${next}\n`, 'one failure does not stop the sweep');
  assert.match(r.stderr, new RegExp(`^Orbit kept session lock: ${unwritable}: `));
  assert.equal(held(l, unwritable), `orbit:session=S1@${dead}`, 'no resume evidence, no unlock');
  rmSync(record(unwritable), { recursive: true });

  const bin = mkdtempSync(join(tmpdir(), 'orbit-sweep-git-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  const real = spawnExited('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\ncase "$*" in *"worktree list"*) echo "fatal: unreadable" >&2; exit 128 ;; esac\nexec ${real} "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  const failed = sweep(l.main, { PATH: `${bin}:${process.env.PATH}` });   // path-allow: the stub git shadows the real one
  assert.equal(failed.status, 1);
  assert.equal(failed.stdout, '');
  assert.match(failed.stderr, /^Orbit kept session locks: git worktree list failed/);
  assert.equal(held(l, unwritable), `orbit:session=S1@${dead}`);
  assert.equal(existsSync(record(unwritable)), false);

  const outside = mkdtempSync(join(tmpdir(), 'orbit-sweep-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  for (const [args, status] of [[[outside], 0], [[], 2], [[l.main, 'extra'], 2]]) {
    assert.equal(spawnExited(HOOK, ['--sweep', ...args], { encoding: 'utf8', env: hermeticEnv({ HOME: outside }) }).status, status, args.join(' '));
  }
  rmSync(join(l.main, '.orbit/config.json'));
  const unadopted = sweep(l.main);
  assert.equal(unadopted.status, 0);
  assert.equal(held(l, unwritable), `orbit:session=S1@${dead}`, 'an unadopted repository is not swept');
});

test(`a busy transition ends the sweep within its bound (${SWEEP_WAIT_MS} ms) and keeps every lock`, t => {
  const l = lanes(t), sweep = sweeper(t), dead = endedPid();
  const cwd = l.add('busy', `orbit:session=S1@${dead}`);
  withTransition(cwd, () => {
    const started = Date.now(), r = sweep(l.main), took = Date.now() - started;
    assert.equal(r.status, 75, r.stderr);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /lock busy/);
    assert.ok(took >= SWEEP_WAIT_MS && took < SWEEP_WAIT_MS + 4000, `returned after ${took} ms`);
  });
  assert.equal(held(l, cwd), `orbit:session=S1@${dead}`);
  assert.equal(existsSync(record(cwd)), false);
});

test('a lock replaced after the sweep read it wins over the sweep', t => {
  const l = lanes(t), cwd = l.add('replaced', `orbit:session=S1@${endedPid()}`);
  const stale = listTrees(l.main);
  assert.equal(git(cwd, 'worktree', 'unlock', cwd).status, 0);
  assert.equal(git(cwd, 'worktree', 'lock', '--reason', `orbit:session=S2@${process.pid}`, cwd).status, 0);
  assert.deepEqual(releaseEnded(l.main, { trees: stale }), { released: [], kept: [], busy: false });
  assert.equal(held(l, cwd), `orbit:session=S2@${process.pid}`);
  assert.equal(existsSync(record(cwd)), false);
});
