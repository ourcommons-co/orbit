import { test } from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { enroll } from '../lib/morse/broker.mjs';
import { recordQualification } from '../lib/morse/capabilities.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { releaseTransfer, requestTransfer, snapshotOf, TRANSFER_PREFIX, writersIn } from '../lib/morse/transfer.mjs';
import { listTrees, treeAt } from '../plugin/lib/worktree-owner.mjs';

function table(cwd, extra = []) {
  return [
    [10, 1, 10, 'claude --resume'],
    [20, 10, 20, 'zsh -c'],
    [process.pid, 20, 20, 'node checker'],
    [40, 10, 10, 'node /servers/mcp.mjs'],
    ...extra,
  ].map(([pid, ppid, pgid, command]) => ({ pid, ppid, pgid, command, cwd }));
}
const statusLine = [[50, 10, 50, 'bash /tools/status-line'], [51, 50, 50, 'node /tools/usage']];

// Exercise the real ps/lsof reader too, so this regression runs on the parent,
// which has no injectable holder reader yet. No live host process is involved.
function processReads(t, snapshots) {
  let reads = 0, rows;
  t.mock.method(childProcess, 'spawnSync', (command) => {
    if (command === 'ps') {
      rows = snapshots[reads++];
      assert.ok(rows, 'no third process read');
      return { status: 0, stdout: rows.map(r => `${r.pid} ${r.ppid} ${r.pgid} ${r.command}`).join('\n') };
    }
    if (command === 'lsof') return { status: 0, stdout: rows.map(r => `p${r.pid}\nn${r.cwd}`).join('\n') };
    assert.fail(`unexpected process command: ${command}`);
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return () => reads;
}

test('a writer gone on the second read does not refuse the release', (t) => {
  const cwd = '/fixture', waits = [], helpers = [];
  const reads = processReads(t, [table(cwd, statusLine), table(cwd)]);
  assert.deepEqual(writersIn(cwd, { helpers, wait: ms => waits.push(ms) }), []);
  assert.equal(reads(), 2);
  assert.deepEqual(waits, [2000]);
  assert.deepEqual(helpers, [{ pid: 40, cwd, command: 'node mcp.mjs' }]);
});

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-settle-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'repo'), wt = join(base, 'wt'), dir = join(base, 'morse'), home = join(base, 'home');
  const git = (...args) => childProcess.execFileSync('git', ['-C', main, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args]);
  childProcess.execFileSync('git', ['init', '-q', main]); hermeticGit(main);
  writeFileSync(join(main, 'a.txt'), 'a\n');
  git('add', '.'); git('commit', '-q', '-m', 'root');
  git('worktree', 'add', '-q', '-b', 'feat', wt);
  git('worktree', 'lock', '--reason', 'orbit:session=pred-session@999999', wt);
  transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: main, transfer: true }) }));
  recordQualification({ harness: 'claude', mode: 'interactive', capability: 'pause', version: '9.9.9', evidence: 'fixture', home });
  const pred = enroll(dir, { project: main, provider: 'claude', native: 'pred-session', mode: 'interactive', version: '9.9.9' });
  const succ = enroll(dir, { project: main, provider: 'claude', native: 'succ-session', mode: 'interactive', version: '9.9.9' });
  const ticket = requestTransfer(dir, { main, worktree: wt, successor: succ.ref.id, home });
  return { wt, dir, ticket, lock: () => treeAt(listTrees(main), wt).locked,
    release: options => releaseTransfer(dir, { credential: pred.token, ticket: ticket.id, main, ...options }) };
}

function reader(snapshots) {
  let reads = 0;
  const waits = [];
  return {
    readHolders: () => {
      assert.ok(reads < snapshots.length, 'no extra process read');
      const rows = snapshots[reads++];
      if (rows instanceof Error) throw rows;
      return rows;
    },
    wait: ms => waits.push(ms), waits, reads: () => reads,
  };
}

const evidence = rows => rows.map(({ pid, cwd, command }) => ({ pid, cwd, command }));

test('the injected holder reader settles before release snapshots and records only the second helpers', (t) => {
  const f = fixture(t), r = reader([table(f.wt, statusLine), table(f.wt).filter(row => row.pid !== 40)]);
  const secondHelper = { pid: 41, ppid: 10, pgid: 10, command: 'caffeinate -i', cwd: f.wt };
  const read = r.readHolders;
  r.readHolders = () => { const rows = read(); return r.reads() === 2 ? [...rows, secondHelper] : rows; };
  let snapshots = 0;
  const released = f.release({ writers: (wt, options) => writersIn(wt, { ...options, ...r }), snapshot: wt => {
    assert.equal(r.reads(), 2);
    assert.deepEqual(r.waits, [2000]);
    assert.equal(f.lock(), ++snapshots === 1 ? f.ticket.expected : `${TRANSFER_PREFIX}${f.ticket.id}`);
    return snapshotOf(wt);
  } });
  assert.equal(released.state, 'assigned', released.reason);
  assert.equal(snapshots, 2);
  assert.deepEqual(released.writer_stop.helpers, evidence([secondHelper]));
  assert.equal(f.lock(), `${TRANSFER_PREFIX}${f.ticket.id}`);
});

test('a first read without writers returns its helpers without waiting or reading again', () => {
  const cwd = '/fixture', r = reader([table(cwd)]), helpers = [];
  assert.deepEqual(writersIn(cwd, { ...r, helpers }), []);
  assert.equal(r.reads(), 1);
  assert.deepEqual(r.waits, []);
  assert.deepEqual(helpers, [{ pid: 40, cwd, command: 'node mcp.mjs' }]);
});

test('a writer still there on the second read is counted', (t) => {
  const f = fixture(t);
  const writers = [[60, 20, 60, 'zsh background'], [61, 1, 61, 'editor draft'], [62, 1, 62, 'claude --resume']];
  const r = reader([table(f.wt, writers), table(f.wt, writers.map(row => row[0] === 60 ? [60, 20, 60, 'zsh still-running'] : row))]);
  const released = f.release({ writers: (wt, options) => writersIn(wt, { ...options, ...r }) });
  assert.equal(released.state, 'pausing');
  for (const name of ['60 zsh still-running', '61 editor draft', '62 claude --resume']) assert.ok(released.reason.includes(name), released.reason);
  assert.doesNotMatch(released.reason, /zsh background/);
  assert.equal(r.reads(), 2);
  assert.deepEqual(r.waits, [2000]);
  assert.equal(f.lock(), f.ticket.expected);
  assert.equal(load(f.dir).state.transfers[f.ticket.id].state, 'pausing');
});

test('a writer appearing only in the second read also keeps the release pending', (t) => {
  const f = fixture(t), r = reader([table(f.wt, statusLine), table(f.wt, [[60, 1, 60, 'editor draft']])]);
  const released = f.release({ writers: (wt, options) => writersIn(wt, { ...options, ...r }) });
  assert.equal(released.state, 'pausing');
  assert.match(released.reason, /1 other process.*60 editor draft/);
  assert.doesNotMatch(released.reason, /status-line|usage/);
  assert.equal(f.lock(), f.ticket.expected);
  assert.deepEqual(r.waits, [2000]);
});

for (const failAt of [1, 2]) {
  test(`a failed process read ${failAt} fails the writer check without releasing`, (t) => {
    const f = fixture(t), error = new Error('cannot read the process table');
    const snapshots = failAt === 1 ? [error] : [table(f.wt, statusLine), error];
    assert.throws(() => writersIn(f.wt, reader(snapshots)), error);
    const r = reader(snapshots);
    const released = f.release({ writers: (wt, options) => writersIn(wt, { ...options, ...r }) });
    assert.equal(released.state, 'pausing');
    assert.match(released.reason, /the writer check failed: cannot read the process table/);
    assert.equal(f.lock(), f.ticket.expected);
    assert.equal(r.reads(), failAt);
    assert.deepEqual(r.waits, failAt === 1 ? [] : [2000]);
  });
}

test('an injected writers function is called once without waiting', (t) => {
  const f = fixture(t);
  t.mock.method(Atomics, 'wait', () => assert.fail('injected writers must not wait'));
  for (const holders of [[{ pid: 60, cwd: f.wt, command: 'editor draft' }], []]) {
    let calls = 0;
    const released = f.release({ writers: (wt, { helpers }) => {
      calls++;
      assert.equal(wt, f.wt);
      assert.deepEqual(helpers, []);
      return holders;
    } });
    assert.equal(calls, 1);
    assert.equal(released.state, holders.length ? 'pausing' : 'assigned');
  }
});
