// Cooperative worktree transfers (lib/morse/transfer.mjs, plugin/lib/worktree-owner.mjs compareAndLock; docs/MORSE.md
// "Transfers") on a real repository and worktree: the predecessor releases, the lock moves only from the one expected,
// the successor acknowledges the snapshot before it owns the worktree, and every uncertain step leaves the ticket pending.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { runManagedSession } from '../lib/morse/codex-client.mjs';
import { enroll } from '../lib/morse/broker.mjs';
import { recordQualification } from '../lib/morse/capabilities.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { keepCredential } from '../lib/morse/session.mjs';
import { setupMorse } from '../lib/morse/settings.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { abortTransfer, acknowledgeTransfer, judgeWriters, releaseTransfer, requestTransfer, snapshotOf, TRANSFER_PREFIX } from '../lib/morse/transfer.mjs';
import { alive, compareAndLock, listTrees, owner, reserve, treeAt } from '../plugin/lib/worktree-owner.mjs';
import { main as morseMain } from '../ops/morse.mjs';

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' }).trim();

/** A repository with one worktree locked to the predecessor's Claude session, both sessions enrolled, a transfer grant. */
function fixture(t, { transfer = true, probe = true, lockedBy = 'pred-session' } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-transfer-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'repo'), wt = join(base, 'wt'), dir = join(base, 'morse'), home = join(base, 'home');
  execFileSync('git', ['init', '-q', main]); hermeticGit(main);
  writeFileSync(join(main, 'a.txt'), 'a\n');
  git(main, 'add', '.'); git(main, 'commit', '-q', '-m', 'root');
  git(main, 'worktree', 'add', '-q', '-b', 'feat', wt);
  git(main, 'worktree', 'lock', '--reason', `orbit:session=${lockedBy}@999999`, wt);
  transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: main, transfer }) }));
  if (probe) recordQualification({ harness: 'claude', mode: 'interactive', capability: 'pause', version: '9.9.9', evidence: 'fixture', home });
  const pred = enroll(dir, { project: main, provider: 'claude', native: 'pred-session', mode: 'interactive', version: '9.9.9' });
  const succ = enroll(dir, { project: main, provider: 'claude', native: 'succ-session', mode: 'interactive', version: '9.9.9' });
  const lock = () => treeAt(listTrees(main), wt).locked;
  return { main, wt, dir, home, pred, succ, lock };
}
const quiet = () => [];

function processTable(group = 20) {
  const cwd = '/repo';
  return [
    [10, 1, 10, 'zsh'],
    [15, 10, 15, 'node probe.mjs'],
    [20, 15, group, '/bin/claude --resume'],
    [30, 20, 30, 'zsh -c'],
    [31, 30, 30, 'node pause-check'],
    [40, 20, group, '/bin/node /servers/mcp.mjs secret'],
    [41, 20, group, '/usr/bin/caffeinate -i -t 300'],
    [42, 20, group, 'npm exec'],
    [43, 42, group, 'node /servers/nested.mjs'],
    [50, 20, 50, '/bin/zsh -c secret'],
    [51, 50, 50, 'node /app/server.mjs'],
    [60, 10, group, 'editor /texts/draft'],
    [61, 10, 61, 'claude --resume'],
  ].map(([pid, ppid, pgid, command]) => ({ pid, ppid, pgid, command, cwd }));
}

test('the writer check sets aside the client helpers and still counts a background writer', () => {
  for (const group of [20, 15]) {
    const { writers, helpers } = judgeWriters('/repo', processTable(group), 31);
    const names = (rows) => rows.map(({ pid, command }) => [pid, command]);
    assert.deepEqual(names(writers), [[50, 'zsh -c'], [51, 'node server.mjs'], [60, 'editor draft'], [61, 'claude --resume']]);
    assert.deepEqual(names(helpers), [[40, 'node mcp.mjs'], [41, 'caffeinate -i'], [42, 'npm exec'], [43, 'node nested.mjs']]);
  }
  const long = 'x'.repeat(80);
  const { writers } = judgeWriters('/repo', [{ pid: 70, cwd: '/repo', command: `/bin/node /app/${long} marker` }], 31);
  assert.equal(writers[0].command, 'node ' + long.slice(0, 55));
});

test('the writer check sets nothing aside when it cannot tell a helper from a tool call', (t) => {
  for (const scenario of ['no client', 'shared group', 'separate group']) {
    const rows = processTable();
    if (scenario === 'no client') rows.find(p => p.pid === 20).command = 'node /tools/claude';
    if (scenario === 'shared group') rows.find(p => p.pid === 30).pgid = 20;
    rows.push({ pid: 32, ppid: 31, pgid: 30, command: 'node holder', cwd: '/repo/sub' },
      { pid: 33, ppid: 31, pgid: 20, command: 'node holder', cwd: '/repo' },
      { pid: 70, cwd: '/repo' }, { pid: 71, cwd: '/repo-other' });
    const { writers, helpers } = judgeWriters('/repo', rows, 31);
    const separate = scenario === 'separate group';
    assert.deepEqual(helpers.map(p => p.pid), separate ? [40, 41, 42, 43] : [], scenario);
    assert.deepEqual(writers.map(p => p.pid), [...(separate ? [] : [40, 41, 42, 43]), 50, 51, 60, 61, 32, 33, 70], scenario);
    assert.deepEqual(writers.at(-1), { pid: 70, cwd: '/repo' }, 'an unidentified live holder still counts');
  }

  const f = fixture(t);
  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  const failed = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main,
    writers: () => { throw new Error('cannot read the process table'); } });
  assert.equal(failed.state, 'pausing');
  assert.match(failed.reason, /the writer check failed: cannot read the process table/);
  assert.equal(f.lock(), ticket.expected);
});

test('the writer check does not count its own lsof', {
  skip: spawnExited('sh', ['-c', 'command -v lsof']).status !== 0 && 'lsof is unavailable',
}, (t) => {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'morse-lsof-')));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q', cwd]); hermeticGit(cwd);
  const module = new URL('../lib/morse/transfer.mjs', import.meta.url).href;
  const script = `import { writersIn } from ${JSON.stringify(module)}; console.log(JSON.stringify(writersIn(process.cwd())));`;
  const rows = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd, env: hermeticEnv() }));
  assert.deepEqual(rows, []);
});

function transferCli(t, f, stage) {
  mkdirSync(join(f.main, '.orbit'), { recursive: true });
  writeFileSync(join(f.main, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true, stage } }));
  let error = '';
  t.mock.method(process.stderr, 'write', (message) => { error += message; return true; });
  return async (args, tty, caller = {}) => {
    error = '';
    const env = hermeticEnv({ HOME: f.home, ORBIT_MORSE_DIR: f.dir, ...caller });
    const code = await morseMain(['transfer', ...args], env, { cwd: f.main, tty });
    return { code, error };
  };
}

test('a --stage above the repository stage transfers nothing', async (t) => {
  const f = fixture(t);
  const run = transferCli(t, f, 'answer');
  for (const worktree of [f.main, f.wt]) {
    const result = await run(['request', worktree, '--successor', f.succ.ref.id, '--stage', 'transfer'], true);
    assert.equal(result.code, 2);
    assert.match(result.error, /exceeds the repository configuration ceiling.*morse\.stage: answer/);
  }
  assert.deepEqual(load(f.dir).state.transfers, {});
  const invalid = await run(['request', f.wt, '--successor', f.succ.ref.id, '--stage', 'unknown'], true);
  assert.equal(invalid.code, 2);
  assert.match(invalid.error, /--stage.*observe.*answer.*coordinate.*transfer/);

  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  for (const [verb, session] of [['release', f.pred], ['ack', f.succ], ['abort', f.pred]]) {
    const caller = { ORBIT_MORSE_TOKEN: session.token };
    const override = await run([verb, ticket.id, '--stage', 'transfer'], false, caller);
    assert.equal(override.code, 2);
    assert.match(override.error, /operator.*--stage|--stage.*operator/);
    const effective = await run([verb, ticket.id], false, caller);
    assert.equal(effective.code, 2);
    assert.match(effective.error, /transfers need morse.stage: transfer/);
  }
  assert.equal(load(f.dir).state.transfers[ticket.id].state, 'pausing');
  assert.equal(f.lock(), ticket.expected);
});

test('transfer request and an operator abort need a terminal; the predecessor still aborts its own', async (t) => {
  const f = fixture(t);
  const run = transferCli(t, f, 'transfer');
  const missing = await run(['abort', 'tr-missing'], false);
  assert.equal(missing.code, 2);
  assert.match(missing.error, /no terminal on stdin/, 'check the caller before looking up the ticket');

  const request = ['request', f.wt, '--successor', f.succ.ref.id];
  const pred = { ORBIT_MORSE_TOKEN: f.pred.token };
  const dispatched = { ORBIT_DISPATCH_RUN: 'r-fixture' };
  const kept = { CLAUDE_SESSION_ID: f.pred.ref.native };
  keepCredential(f.pred.ref.native, { dir: f.dir, token: f.pred.token, address: f.pred.ref.id }, f.home);
  for (const [tty, caller, reason] of [
    [false, {}, /no terminal on stdin/], [true, dispatched, /dispatched run/],
    [true, pred, /enrolled session/], [true, kept, /this shell belongs to an enrolled session/],
  ]) {
    const refused = await run(request, tty, caller);
    assert.equal(refused.code, 2);
    assert.match(refused.error, reason);
    assert.deepEqual(load(f.dir).state.transfers, {});
  }
  assert.equal((await run(request, true)).code, 0);
  const [ticket] = Object.values(load(f.dir).state.transfers);
  const abort = ['abort', ticket.id];
  for (const [tty, caller, reason] of [
    [false, {}, /no terminal on stdin/], [true, dispatched, /dispatched run/],
    [false, { ORBIT_MORSE_TOKEN: f.succ.token }, /cancelled by its predecessor or the operator/],
  ]) {
    const refused = await run(abort, tty, caller);
    assert.equal(refused.code, 2);
    assert.match(refused.error, reason);
    assert.equal(load(f.dir).state.transfers[ticket.id].state, 'pausing');
    assert.equal(f.lock(), ticket.expected);
  }
  assert.equal((await run(['status', ticket.id], false, dispatched)).code, 0);
  assert.equal((await run(abort, false, kept)).code, 0);
  assert.equal(load(f.dir).state.transfers[ticket.id].state, 'aborted');

  setupMorse(f.main, { dir: f.dir, stage: 'observe' });
  assert.equal((await run(request, true)).code, 2, 'the saved local stage applies');
  assert.equal((await run([...request, '--stage', 'transfer'], true)).code, 0);
  const next = Object.values(load(f.dir).state.transfers).find(t => t.state === 'pausing');
  assert.equal((await run(['abort', next.id, '--stage', 'transfer'], true)).code, 0);
  assert.equal(load(f.dir).state.transfers[next.id].state, 'aborted');
  assert.equal(load(f.dir).state.settings.stage, 'observe', 'the override lasts for one command');
});

test('a transfer: request, release, acknowledge; the lock moves only through the expected one', (t) => {
  const f = fixture(t);
  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  assert.equal(ticket.state, 'pausing');
  assert.equal(ticket.expected, 'orbit:session=pred-session@999999');
  assert.ok(Object.values(load(f.dir).state.messages).some((m) => m.message.to === f.pred.ref.id && /transfer release/.test(m.message.body)), 'the predecessor is asked to pause');
  assert.throws(() => releaseTransfer(f.dir, { credential: f.succ.token, ticket: ticket.id, main: f.main, writers: quiet }), { code: 'not-yours' });
  const released = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main,
    writers: (cwd, { helpers }) => { helpers.push({ pid: 40, cwd, command: 'node /tools/mcp.mjs private-marker' }); return []; } });
  assert.deepEqual(released.writer_stop.helpers, [{ pid: 40, cwd: f.wt, command: 'node mcp.mjs' }]);
  assert.equal(released.state, 'assigned');
  assert.equal(f.lock(), `${TRANSFER_PREFIX}${ticket.id}`);
  assert.equal(owner(treeAt(listTrees(f.main), f.wt)).kind, 'foreign', 'between release and ack nobody\'s hook can claim it');
  const acked = acknowledgeTransfer(f.dir, { credential: f.succ.token, ticket: ticket.id, main: f.main });
  assert.equal(acked.state, 'acknowledged');
  assert.equal(f.lock(), 'orbit:session=succ-session');
  assert.ok(Object.values(load(f.dir).state.messages).some((m) => m.message.to === f.pred.ref.id && /no longer yours/.test(m.message.body)), 'the former owner is told');
});

test("a release accepts the predecessor's own lock at another pid", (t) => {
  const f = fixture(t);
  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  assert.equal(ticket.expected, 'orbit:session=pred-session@999999');
  git(f.main, 'worktree', 'unlock', f.wt);
  git(f.main, 'worktree', 'lock', '--reason', 'orbit:session=pred-session@111', f.wt);
  const released = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: quiet });
  assert.equal(released.state, 'assigned', released.reason);
  assert.equal(released.expected, 'orbit:session=pred-session@111');
  assert.equal(f.lock(), `${TRANSFER_PREFIX}${ticket.id}`);
  const acked = acknowledgeTransfer(f.dir, { credential: f.succ.token, ticket: ticket.id, main: f.main });
  assert.equal(acked.state, 'acknowledged');
  assert.equal(f.lock(), 'orbit:session=succ-session');
});

for (const expected of ['orbit:session=pred-session@111', 'orbit:session=pred-session']) {
  test(`a resumed predecessor's lock is recorded and restored: ${expected}`, async (t) => {
    for (const outcome of ['acknowledge', 'snapshot failure', 'assigned abort', 'mid-release abort']) {
      await t.test(outcome, (t) => {
        const f = fixture(t);
        const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
        git(f.main, 'worktree', 'unlock', f.wt);
        git(f.main, 'worktree', 'lock', '--reason', expected, f.wt);
        let calls = 0;
        const snapshot = (wt) => {
          if (++calls === 2) {
            assert.equal(f.lock(), `${TRANSFER_PREFIX}${ticket.id}`);
            assert.equal(load(f.dir).state.transfers[ticket.id].expected, expected, 'journaled before the move');
            if (outcome === 'snapshot failure') throw new Error('git status failed');
            if (outcome === 'mid-release abort') abortTransfer(f.dir, { ticket: ticket.id, main: f.main, by: 'operator' });
          }
          return snapshotOf(wt);
        };
        const release = () => releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: quiet, snapshot });
        if (outcome === 'mid-release abort') {
          assert.throws(release, { code: 'moved' });
          assert.equal(load(f.dir).state.transfers[ticket.id].state, 'aborted');
        } else {
          const released = release();
          assert.equal(released.expected, expected);
          if (outcome === 'snapshot failure') {
            assert.equal(released.state, 'pausing');
            assert.match(released.reason, /release failed after the lock moved: git status failed/);
          } else {
            assert.equal(released.state, 'assigned', released.reason);
            if (outcome === 'acknowledge') {
              assert.equal(acknowledgeTransfer(f.dir, { credential: f.succ.token, ticket: ticket.id, main: f.main }).state, 'acknowledged');
            } else {
              assert.equal(abortTransfer(f.dir, { ticket: ticket.id, main: f.main, by: 'operator' }).state, 'aborted');
            }
          }
        }
        assert.equal(f.lock(), outcome === 'acknowledge' ? 'orbit:session=succ-session' : expected);
        assert.equal(load(f.dir).state.transfers[ticket.id].expected, expected);
      });
    }
  });
}

test('a release rejects other ownership changes without moving their locks', async (t) => {
  for (const locked of ['orbit:session=other-session@111', `orbit:launch=${Date.now()}`, 'foreign reason', null]) {
    await t.test(locked ?? 'unlocked', (t) => {
      const f = fixture(t);
      const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
      git(f.main, 'worktree', 'unlock', f.wt);
      if (locked !== null) git(f.main, 'worktree', 'lock', '--reason', locked, f.wt);
      const released = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: quiet });
      assert.equal(released.state, 'aborted');
      assert.equal(released.reason, `the worktree's lock changed (${locked}) since the transfer was requested`);
      assert.equal(released.expected, ticket.expected);
      assert.equal(f.lock(), locked);
    });
  }
});

test('uncertain ownership, an unqualified pause or no transfer grant refuses the request', (t) => {
  const unknown = fixture(t, { lockedBy: 'someone-else' });
  assert.throws(() => requestTransfer(unknown.dir, { main: unknown.main, worktree: unknown.wt, successor: unknown.succ.ref.id, home: unknown.home }), { code: 'uncertain' });
  const unprobed = fixture(t, { probe: false });
  assert.throws(() => requestTransfer(unprobed.dir, { main: unprobed.main, worktree: unprobed.wt, successor: unprobed.succ.ref.id, home: unprobed.home }), { code: 'capability' });
  const ungranted = fixture(t, { transfer: false });
  assert.throws(() => requestTransfer(ungranted.dir, { main: ungranted.main, worktree: ungranted.wt, successor: ungranted.succ.ref.id, home: ungranted.home }), { code: 'authority' });
});

test('a live writer, a failed check or a changed lock leaves the transfer pending or aborted, never overlapping', (t) => {
  const f = fixture(t);
  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  const live = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: () => [{ pid: 4321, cwd: f.wt }] });
  assert.deepEqual([live.state, /4321/.test(live.reason)], ['pausing', true]);
  const named = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main,
    writers: () => [{ pid: 4321, cwd: f.wt, command: 'node /app/server.mjs private-marker' }] });
  assert.match(named.reason, /\(4321 node server\.mjs\)/);
  assert.doesNotMatch(named.reason, /private-marker/);
  const failed = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: () => { throw new Error('lsof missing'); } });
  assert.match(failed.reason, /writer check failed: lsof missing/);
  assert.equal(f.lock(), ticket.expected, 'the owner keeps it');
  git(f.main, 'worktree', 'unlock', f.wt);
  git(f.main, 'worktree', 'lock', '--reason', 'orbit:session=other-session@111', f.wt);
  const changed = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: quiet });
  assert.equal(changed.state, 'aborted');
  assert.equal(f.lock(), 'orbit:session=other-session@111', 'a lock that changed is left as it is');
});

test('a worktree that changes after release is not acknowledged; abort restores the predecessor\'s lock', (t) => {
  const f = fixture(t);
  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: quiet });
  writeFileSync(join(f.wt, 'late.txt'), 'a stale predecessor wrote this\n');
  const stale = acknowledgeTransfer(f.dir, { credential: f.succ.token, ticket: ticket.id, main: f.main });
  assert.deepEqual([stale.state, /no longer matches/.test(stale.reason)], ['assigned', true]);
  assert.equal(f.lock(), `${TRANSFER_PREFIX}${ticket.id}`, 'the successor does not own it');
  const aborted = abortTransfer(f.dir, { ticket: ticket.id, main: f.main, by: 'operator', reason: 'the operator decides' });
  assert.equal(aborted.state, 'aborted');
  assert.equal(f.lock(), ticket.expected);
});

test('a failure after the lock moved puts it back, and an abort racing a release wins cleanly', (t) => {
  const f = fixture(t);
  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  let calls = 0;
  const flaky = (wt) => { if (++calls === 2) throw new Error('git status failed'); return snapshotOf(wt); };
  const failed = releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: quiet, snapshot: flaky });
  assert.deepEqual([failed.state, /release failed after the lock moved: git status failed/.test(failed.reason)], ['pausing', true]);
  assert.equal(f.lock(), ticket.expected, 'the predecessor keeps its lock');
  // The operator aborts while the release is between moving the lock and recording it.
  let n = 0;
  const racing = (wt) => { if (++n === 2) abortTransfer(f.dir, { ticket: ticket.id, main: f.main, by: 'operator', reason: 'changed my mind' }); return snapshotOf(wt); };
  assert.throws(() => releaseTransfer(f.dir, { credential: f.pred.token, ticket: ticket.id, main: f.main, writers: quiet, snapshot: racing }), { code: 'moved' });
  assert.equal(load(f.dir).state.transfers[ticket.id].state, 'aborted');
  assert.equal(f.lock(), ticket.expected, 'nobody is left holding a transfer lock');
});

test('compareAndLock moves a lock only from the expected one', (t) => {
  const f = fixture(t);
  const tree = treeAt(listTrees(f.main), f.wt);
  assert.equal(compareAndLock(tree, 'orbit:session=nobody', 'orbit:session=x'), false);
  assert.equal(tree.locked, 'orbit:session=pred-session@999999');
  assert.equal(compareAndLock(tree, 'orbit:session=pred-session@999999', 'orbit:session=x'), true);
  assert.equal(f.lock(), 'orbit:session=x');
});

test('compareAndLock rejects a second lock change after the resumed lock was read', (t) => {
  const f = fixture(t), expected = 'orbit:session=pred-session@111';
  git(f.main, 'worktree', 'unlock', f.wt);
  git(f.main, 'worktree', 'lock', '--reason', expected, f.wt);
  const tree = treeAt(listTrees(f.main), f.wt);
  git(f.main, 'worktree', 'unlock', f.wt);
  git(f.main, 'worktree', 'lock', '--reason', 'orbit:session=pred-session@222', f.wt);
  assert.equal(compareAndLock(tree, expected, `${TRANSFER_PREFIX}stale-read`), false);
  assert.equal(tree.locked, 'orbit:session=pred-session@222');
  assert.equal(f.lock(), tree.locked);
});

const FIXTURE = fileURLToPath(new URL('./fixtures/morse-codex-server.mjs', import.meta.url));
const BUILD = 'codex-cli 0.169.0';
const until = async (what, ok) => { for (let i = 0; i < 400; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 20)); } throw new Error(`timed out waiting for ${what}`); };

/**
 * A worktree reserved for a headless Codex launch (orbit:session=codex:<ms>), its app-server session enrolled and
 * running under the managed client with the brief's turn in progress, a Claude session enrolled beside it, and a
 * transfer grant. `writers` stands in for lsof at the process boundary: it reports the fixture app-server, by its real
 * pid, while that process lives, so a release that checked before the child exited would see it.
 */
async function codexFixture(t, { scenario = 'hold', graceMs = 1500, others = () => [] } = {}) {
  const f = fixture(t, { lockedBy: 'unused' });
  git(f.main, 'worktree', 'unlock', f.wt);
  assert.equal(reserve(f.wt, { codex: true }).ok, true);
  assert.match(f.lock(), /^orbit:session=codex:\d+$/);
  recordQualification({ harness: 'codex', mode: 'app-server', capability: 'pause', version: BUILD, evidence: 'fixture', home: f.home });
  const codex = enroll(f.dir, { project: f.main, provider: 'codex', native: 'run-7', mode: 'app-server', version: BUILD });
  const pidFile = join(f.dir, 'app-server.pid'), outFile = join(f.dir, 'server-got.jsonl');
  let pid = null;
  const writers = (wt) => [...(pid && alive(pid) ? [{ pid, cwd: wt }] : []), ...others(wt)];
  const running = runManagedSession({ dir: f.dir, credential: codex.token, cwd: f.wt, brief: 'implement the importer', main: f.main, adopt: true, home: f.home, writers, graceMs, pumpMs: 20,
    codex: process.execPath, args: [FIXTURE, 'app-server'], env: hermeticEnv({ FIXTURE_SCENARIO: scenario, FIXTURE_PID: pidFile, FIXTURE_OUT: outFile }) });
  await until('the brief\'s turn', () => existsSync(outFile) && readFileSync(outFile, 'utf8').includes('"turn/start"'));
  pid = Number(readFileSync(pidFile, 'utf8'));   // written before the fixture read its first line, so complete by now
  assert.ok(pid > 0 && alive(pid));
  const got = () => readFileSync(outFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  return { ...f, codex, running, got, held: 'orbit:session=codex:run-7' };
}

test('a codex session hands over and takes a worktree', async (t) => {
  // Codex to Claude: the launcher locked the reservation under the enrolled id, so the request finds the owner. It
  // interrupts the running turn, stops the app-server and sees it exit, and only then releases on the session's behalf.
  const f = await codexFixture(t);
  assert.equal(f.lock(), f.held, 'the reservation is the enrolled session\'s lock');
  const ticket = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  assert.deepEqual([ticket.predecessor, ticket.expected], [f.codex.ref.id, f.held]);
  const r = await f.running;
  assert.deepEqual([r.status, r.transfer.state, r.exit], ['released', 'assigned', { code: 0, signal: null }]);
  assert.ok(f.got().some((m) => m.method === 'turn/interrupt' && m.params.turnId === 'turn_1'));
  const evidence = load(f.dir).state.transfers[ticket.id].writer_stop;
  assert.deepEqual(evidence.pause, { by: 'launcher', boundary: 'interrupted', turn: 'turn_1', interrupt: 'acknowledged', turn_status: 'interrupted', child_exit: { code: 0, signal: null } });
  assert.deepEqual([evidence.attested_by, evidence.others], [f.codex.ref.id, 0]);
  assert.equal(f.lock(), `${TRANSFER_PREFIX}${ticket.id}`);
  assert.equal(acknowledgeTransfer(f.dir, { credential: f.succ.token, ticket: ticket.id, main: f.main }).state, 'acknowledged');
  assert.equal(f.lock(), 'orbit:session=succ-session');

  // Claude to Codex: the Claude owner releases with its own writer check, and the Codex session's ack locks the
  // worktree under its enrolled id, where the next request would find it.
  const back = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.codex.ref.id, home: f.home });
  assert.equal(releaseTransfer(f.dir, { credential: f.succ.token, ticket: back.id, main: f.main, writers: quiet }).state, 'assigned');
  assert.equal(acknowledgeTransfer(f.dir, { credential: f.codex.token, ticket: back.id, main: f.main }).state, 'acknowledged');
  assert.equal(f.lock(), f.held);

  // The app-server session cannot release itself (its shell's `orbit morse transfer release`): only its launcher's proof does.
  const again = requestTransfer(f.dir, { main: f.main, worktree: f.wt, successor: f.succ.ref.id, home: f.home });
  assert.equal(again.predecessor, f.codex.ref.id);
  assert.throws(() => releaseTransfer(f.dir, { credential: f.codex.token, ticket: again.id, main: f.main, writers: quiet }), { code: 'capability' });
  assert.equal(f.lock(), f.held);

  // A live writer after the child exited: the release stays pending and the lock with the owner.
  const busy = await codexFixture(t, { others: () => [{ pid: 4321, cwd: 'x' }] });
  const b = requestTransfer(busy.dir, { main: busy.main, worktree: busy.wt, successor: busy.succ.ref.id, home: busy.home });
  const br = await busy.running;
  assert.deepEqual([br.status, br.transfer.state, /4321/.test(br.transfer.reason)], ['interrupted', 'pausing', true]);
  assert.equal(load(busy.dir).state.transfers[b.id].state, 'pausing');
  assert.equal(busy.lock(), busy.held);

  // A child that outlives SIGTERM: no release; the lock stays, and the ticket says why.
  const stuck = await codexFixture(t, { scenario: 'stubborn', graceMs: 400 });
  const s = requestTransfer(stuck.dir, { main: stuck.main, worktree: stuck.wt, successor: stuck.succ.ref.id, home: stuck.home });
  const sr = await stuck.running;
  assert.equal(sr.status, 'interrupted');
  assert.match(load(stuck.dir).state.transfers[s.id].reason, /the pause was not proved: the app-server child \(pid \d+\) did not exit after SIGTERM/);
  assert.equal(sr.exit.signal, 'SIGKILL', 'stopped for good afterwards, without a release');
  assert.equal(stuck.lock(), stuck.held);

  // An abort while the launcher releases wins: the lock goes back to the owner.
  let aborting = null;
  const raced = await codexFixture(t, { others: () => { if (aborting) { abortTransfer(raced.dir, { ticket: aborting, main: raced.main, by: 'operator', reason: 'kept' }); aborting = null; } return []; } });
  aborting = requestTransfer(raced.dir, { main: raced.main, worktree: raced.wt, successor: raced.succ.ref.id, home: raced.home }).id;
  const ar = await raced.running;
  assert.equal(ar.status, 'interrupted');
  assert.equal(Object.values(load(raced.dir).state.transfers)[0].state, 'aborted');
  assert.equal(raced.lock(), raced.held);
});
