import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, chmodSync, mkdtempSync, realpathSync, mkdirSync, readFileSync, symlinkSync, writeFileSync, renameSync, rmdirSync, rmSync, watch } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { connect } from 'node:net';
import { BacklogIndex, repositoryIdentity, staleReason } from '../lib/backlog-index.mjs';
import { parseTask, projectRows } from '../lib/backlog-source.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { waitForWatcherReady } from './helpers/watcher-ready.mjs';
import { waitForResidentCleanup } from './helpers/resident-cleanup.mjs';
const ROOT = resolve(import.meta.dirname, '..');
const ID = 'T-AAAAAAAAAAAA', OTHER = 'T-BBBBBBBBBBBB';
function task(id = ID, { done = false, status = 'TODO', depends = [] } = {}) {
  return `---\nid: ${id}\ntitle: Example\nstatus: ${status}\ndepends_on: ${JSON.stringify(depends)}\nacceptance_criteria:\n  - id: one\n    done: ${done}\n---\nExample summary\n`;
}
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-state-test-'))), main = join(root, 'repo'); mkdirSync(main);
  const git = (...args) => execFileSync('git', ['-C', main, ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env: hermeticEnv({ GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }) }).trim();
  git('init', '-b', 'main'); hermeticGit(main); git('config', 'user.email', 'fixture@example.test'); git('config', 'user.name', 'Fixture');
  mkdirSync(join(main, 'backlog')); mkdirSync(join(main, '.orbit'));
  const config = { dir: 'backlog', cli: 'backlog' };
  writeFileSync(join(main, 'backlog-cli'), '#!/bin/sh\n# backlog_cli.mjs\nexit 99\n', { mode: 0o755 }); config.cli = 'backlog-cli';
  writeFileSync(join(main, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] }, backlog: config }));
  const file = join(main, 'backlog/t-aaaaaaaaaaaa.md'); writeFileSync(file, task());
  writeFileSync(join(main, 'backlog/t-bbbbbbbbbbbb.md'), task(OTHER, { depends: [ID] }));
  git('add', '.'); git('commit', '-qm', 'initial'); git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const beforeRemove = [];
  t.after(async () => {
    for (const stop of beforeRemove) await stop();
    rmSync(root, { recursive: true, force: true });
  });
  return { root, main, file, config, git, beforeRemove: fn => beforeRemove.push(fn), desc: async () => ({ main, config, common: await repositoryIdentity(main), base: 'refs/remotes/origin/main' }) };
}
async function stopObserverPid(pid) {
  try { process.kill(pid, 'SIGTERM'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
  await waitForResidentCleanup({ pids: [pid] });
}
test('35 worktrees share parsing; unchanged reconciliation reads no content; one edit parses one record', async t => {
  const f = fixture(t);
  for (let i = 0; i < 34; i++) f.git('worktree', 'add', '-qb', `task-${i}`, join(f.root, `wt-${i}`));
  const index = new BacklogIndex(null), desc = await f.desc();
  const first = await index.reconcile(desc);
  assert.equal(first.worktrees.length, 35); assert.equal(index.stats.parses, 2);
  const stats = { ...index.stats };
  await index.reconcile(desc);
  assert.equal(index.stats.parses, stats.parses); assert.equal(index.stats.reads, stats.reads);
  writeFileSync(join(f.root, 'wt-2/backlog/t-aaaaaaaaaaaa.md'), task(ID, { done: true, status: 'DONE' }));
  const next = await index.reconcile(desc, { paths: new Set([join(f.root, 'wt-2')]) });
  assert.equal(index.stats.parses, stats.parses + 1); assert.equal(index.stats.reads, stats.reads + 1);
  assert.equal(next.observations[0].delivery, 'completed-unlanded');
  assert.ok(!next.ledger.actionable.includes(OTHER));
});
test('atomic saves, malformed writes, archive moves, deletions and conflicting observations retain provenance', async t => {
  const f = fixture(t); f.git('worktree', 'add', '-qb', 'second', join(f.root, 'second'));
  const index = new BacklogIndex(null), desc = await f.desc(); await index.reconcile(desc);
  writeFileSync(`${f.file}.tmp`, task(ID, { done: true })); renameSync(`${f.file}.tmp`, f.file);
  let value = await index.reconcile(desc); const old = value.observations[0];
  writeFileSync(f.file, '---\nid: [');
  value = await index.reconcile(desc);
  assert.equal(value.state, 'stale'); assert.equal(value.observations[0].row.acceptance_criteria[0].done, true);
  assert.equal(value.observations[0].verifiedAt, old.verifiedAt);
  writeFileSync(f.file, task(ID, { status: 'DONE', done: true }));
  writeFileSync(join(f.root, 'second/backlog/t-aaaaaaaaaaaa.md'), task(ID, { status: 'IN_PROGRESS' }));
  mkdirSync(join(f.main, 'backlog/archive')); renameSync(f.file, join(f.main, 'backlog/archive/t-aaaaaaaaaaaa.md'));
  value = await index.reconcile(desc);
  assert.equal(value.state, 'fresh'); assert.equal(value.observations.filter(o => o.task === ID).length, 2);
  assert.equal(value.observations.find(o => o.worktree === f.main).delivery, 'completed-unlanded');
  // An unreadable archive must not erase its records while the active directory remains readable.
  renameSync(join(f.main, 'backlog/archive'), join(f.main, 'backlog/held-archive'));
  writeFileSync(join(f.main, 'backlog/archive'), 'not a directory');
  value = await index.reconcile(desc);
  assert.equal(value.state, 'stale');
  assert.equal(value.observations.find(o => o.task === ID && o.worktree === f.main).row.status, 'DONE');
  rmSync(join(f.main, 'backlog/archive'));
  renameSync(join(f.main, 'backlog/held-archive'), join(f.main, 'backlog/archive'));
  rmSync(join(f.root, 'second/backlog/t-aaaaaaaaaaaa.md'));
  value = await index.reconcile(desc);
  assert.equal(index.sources.get(`${desc.common}\0${join(f.root, 'second')}`).rows.some(r => r.id === ID), false);
});
test('a task minted after a worktree branched is not its local deletion', async t => {
  const f = fixture(t), early = join(f.root, 'early'), later = join(f.root, 'later');
  f.git('worktree', 'add', '-qb', 'early', early);
  const minted = 'T-CCCCCCCCCCCC', file = 'backlog/t-cccccccccccc.md';
  writeFileSync(join(f.main, file), task(minted));
  f.git('add', file); f.git('commit', '-qm', 'mint'); f.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  f.git('worktree', 'add', '-qb', 'later', later);
  rmSync(join(later, file));
  const index = new BacklogIndex(null), desc = await f.desc();
  const snapshot = await index.reconcile(desc);
  assert.equal(snapshot.state, 'fresh');
  assert.deepEqual(snapshot.observations.filter(o => o.task === minted && o.delivery === 'local-deletion').map(o => o.worktree), [later]);

  f.git('-C', early, 'merge', '--ff-only', 'main');
  rmSync(join(early, file));
  const caughtUp = await index.reconcile(desc);
  assert.deepEqual(caughtUp.observations.filter(o => o.task === minted && o.delivery === 'local-deletion').map(o => o.worktree).sort(), [early, later]);
});
test('a failed ancestor tree read is retried, and an unchanged worktree reuses its task history', async t => {
  const f = fixture(t), branch = join(f.root, 'branch'), desc = await f.desc();
  const ancestor = f.git('rev-parse', 'HEAD');
  f.git('worktree', 'add', '-qb', 'branch', branch);
  f.git('-C', branch, 'rm', 'backlog/t-aaaaaaaaaaaa.md');
  f.git('-C', branch, 'commit', '-qm', 'delete inherited task');
  mkdirSync(join(f.main, 'backlog/archive'));
  f.git('mv', 'backlog/t-aaaaaaaaaaaa.md', 'backlog/archive/t-aaaaaaaaaaaa.md');
  f.git('commit', '-qm', 'archive on base'); f.git('update-ref', desc.base, 'HEAD');

  const index = new BacklogIndex(null), command = index.command.bind(index), history = [];
  let fail = true;
  index.command = (common, args, options) => {
    if (args[0] === 'merge-base') history.push(args[0]);
    if (args[0] === 'ls-tree' && args.includes(ancestor)) {
      history.push(args[0]);
      if (fail) throw new Error('cannot read ancestor tree');
    }
    return command(common, args, options);
  };
  const fresh = () => index.reconcile(desc, { verify: true, timeout: 5000 });
  await assert.rejects(fresh(), /cannot read ancestor tree/);
  assert.equal(index.snapshots.size, 0);
  fail = false;
  const deletions = async () => (await fresh()).observations.filter(o => o.delivery === 'local-deletion').map(o => [o.worktree, o.task]);
  assert.deepEqual(await deletions(), [[branch, ID]]);
  assert.deepEqual(history, ['merge-base', 'ls-tree', 'merge-base', 'ls-tree']);
  history.length = 0;
  index.prune();
  assert.deepEqual(await deletions(), [[branch, ID]]);
  assert.deepEqual(history, []);
});
test('only committed launch base completion unblocks dependencies; new local tasks remain unlanded', async t => {
  const f = fixture(t), index = new BacklogIndex(null), desc = await f.desc();
  writeFileSync(f.file, task(ID, { status: 'DONE', done: true }));
  writeFileSync(join(f.main, 'backlog/t-cccccccccccc.md'), task('T-CCCCCCCCCCCC'));
  let value = await index.reconcile(desc);
  assert.equal(value.observations.find(o => o.task === 'T-CCCCCCCCCCCC').delivery, 'unlanded-new');
  assert.ok(!value.ledger.actionable.includes(OTHER));
  f.git('add', '.'); f.git('commit', '-qm', 'completion');
  value = await index.reconcile(desc); assert.ok(!value.ledger.actionable.includes(OTHER));
  f.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  value = await index.reconcile(desc); assert.ok(value.ledger.actionable.includes(OTHER));
  assert.equal(value.observations.length, 0);
});
test('SQLite restart reuses content and publishes complete generations; clones remain separate', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const f = fixture(t), path = join(f.root, 'index.sqlite'), desc = await f.desc();
  f.git('worktree', 'add', '-qb', 'second', join(f.root, 'second'));
  const other = fixture(t), otherDesc = await other.desc();
  assert.notEqual(otherDesc.common, desc.common);
  let db = new DatabaseSync(path), index = new BacklogIndex(db);
  const first = await index.reconcile(desc);
  await index.reconcile(otherDesc);
  const keys = [...index.sources.keys()].sort();
  assert.equal(keys.length, 5, 'two bases and three worktrees have distinct source keys');
  db.close();
  db = new DatabaseSync(path); index = new BacklogIndex(db); t.after(() => db.close());
  assert.deepEqual([...index.sources.keys()].sort(), keys, 'restart preserves complete NUL-separated source keys');
  const second = await index.reconcile(desc);
  await index.reconcile(otherDesc);
  assert.equal(second.generation, first.generation + 1); assert.equal(index.stats.reads, 0); assert.equal(index.stats.parses, 0);
});
test('stored snapshots reference source rows, including deletions, and reload without duplicated task bodies', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const f = fixture(t), desc = await f.desc(), path = join(f.root, 'compact.sqlite');
  writeFileSync(f.file, task(ID, { done: true }));
  rmSync(join(f.main, 'backlog/t-bbbbbbbbbbbb.md'));
  let db = new DatabaseSync(path), index = new BacklogIndex(db);
  const first = await index.reconcile(desc);
  const stored = db.prepare('SELECT body FROM snapshots').get().body;
  assert.ok(!stored.includes('Example summary'), 'snapshots store no task bodies or projected ledger copies');
  assert.equal(JSON.parse(stored).rowReferences, true);
  assert.deepEqual(first.observations.map(o => o.delivery).sort(), ['local-deletion', 'local-progress']);
  db.close(); db = new DatabaseSync(path); t.after(() => db.close());
  index = new BacklogIndex(db);
  assert.deepEqual(index.snapshots.get(desc.common), first, 'restart reconstructs both local rows and deleted landed rows');
  assert.equal((await index.reconcile(desc, { verify: true })).state, 'fresh');
});
// T-MW22UH220H30: a source's rows are compared by their parsed record and stored as file names, never serialised whole.
test('stored sources hold no row text; a restart rebuilds the rows, and reads a source again when a parsed record is gone', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const f = fixture(t), path = join(f.root, 'index.sqlite'), second = join(f.root, 'second'), desc = await f.desc();
  f.git('worktree', 'add', '-qb', 'second', second);
  // Other text, the same row: a comment in the front matter is no observation, as when whole rows were compared.
  writeFileSync(join(second, 'backlog/t-aaaaaaaaaaaa.md'), task().replace('title: Example\n', 'title: Example\n# a comment\n'));
  let db = new DatabaseSync(path), index = new BacklogIndex(db);
  const first = await index.reconcile(desc, { verify: true, timeout: 5000 });
  assert.equal(first.state, 'fresh'); assert.deepEqual(first.observations, []);
  const sources = JSON.stringify([...index.sources.values()]);
  const stored = db.prepare('SELECT body FROM sources').all();
  assert.equal(stored.length, 3);
  for (const { body } of stored) assert.ok(!body.includes('Example summary'), 'a stored source names its rows\' files and holds no row');
  db.close();
  db = new DatabaseSync(path); index = new BacklogIndex(db);
  assert.equal(JSON.stringify([...index.sources.values()]), sources, 'a restart rebuilds each source as it was');
  // An unchanged round keeps each source's changedAt, and a task edited in one worktree moves only that source's.
  const changed = id => index.sources.get(`${desc.common}\0${id}`).changedAt, before = [changed(f.main), changed(second)];
  await index.reconcile(desc);
  assert.deepEqual([changed(f.main), changed(second)], before); assert.equal(index.stats.reads, 0);
  writeFileSync(join(second, 'backlog/t-aaaaaaaaaaaa.md'), task(ID, { done: true, status: 'DONE' }));
  const edited = await index.reconcile(desc);
  assert.equal(changed(f.main), before[0]); assert.ok(changed(second) >= edited.publishedAt - 5000 && changed(second) !== before[1]);
  assert.deepEqual(edited.observations.map(o => [o.worktree, o.task, o.delivery]), [[second, ID, 'completed-unlanded']]);
  // The parsed record of a stored row lost: that source is not loaded half-built, and the next reconcile reads its files.
  const lost = index.sources.get(`${desc.common}\0${f.main}`).entries['backlog/t-bbbbbbbbbbbb.md'].key;
  db.prepare('DELETE FROM parsed WHERE hash = ?').run(lost); db.close();
  db = new DatabaseSync(path); index = new BacklogIndex(db); t.after(() => db.close());
  assert.deepEqual([...index.sources.keys()], [], 'the base and both worktrees held the lost record');
  const again = await index.reconcile(desc, { verify: true, timeout: 5000 });
  assert.equal(again.state, 'fresh'); assert.deepEqual(again.landed.map(r => r.id), [ID, OTHER]);
  assert.equal(index.stats.reads, 1, 'only the edited task needs a worktree read'); assert.equal(index.stats.parses, 1, 'only the lost record is parsed');
});
// A deadline bounds only the named missing event. Readiness and success come from complete JSON lines;
// a watch child exiting (including exit 0 after observer loss) rejects immediately with its own diagnosis.
function watchClient(t, f, env) {
  const child = spawn(process.execPath, [join(ROOT, 'ops/backlog_state.mjs'), 'watch', '--json', '--repo', f.main], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const values = [], waiting = new Set(); let buffer = '', stderr = '', failure;
  const fail = error => { failure = error; for (const waiter of waiting) waiter.reject(error); };
  child.stderr.on('data', b => stderr += b);
  child.on('error', fail);
  child.on('close', (code, signal) => fail(new Error(`backlog observer exited or disconnected: watch child ended (${signal ?? code}) ${stderr}`)));
  child.stdout.on('data', b => {
    buffer += b;
    while (buffer.includes('\n')) {
      const at = buffer.indexOf('\n'), line = buffer.slice(0, at); buffer = buffer.slice(at + 1);
      try {
        const value = JSON.parse(line);
        if (value.error) throw new Error(value.error);
        values.push(value);
        for (const waiter of waiting) if (waiter.matches(value)) waiter.resolve(value);
      } catch (error) { fail(error); }
    }
  });
  const stopped = new Promise(resolve => child.once('close', resolve));
  const stop = async () => { if (child.exitCode === null && child.signalCode === null) child.kill(); await stopped; };
  t.after(stop);
  return { child, stop, stopped, next(matches, what, deadline = 10000) {
    if (failure) return Promise.reject(failure);
    const value = values.find(matches); if (value) return Promise.resolve(value);
    return new Promise((resolve, reject) => {
      const finish = fn => value => { clearTimeout(timer); waiting.delete(waiter); fn(value); };
      const waiter = { matches, resolve: finish(resolve), reject: finish(reject) };
      const timer = setTimeout(() => waiter.reject(new Error(`watch update missing: ${what}`)), deadline);
      waiting.add(waiter);
    });
  } };
}
const editedTask = value => value.observations?.some(o => o.task === ID && o.row.acceptance_criteria[0].done);
function stateCommand(f, env, command) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(ROOT, 'ops/backlog_state.mjs'), command, '--json', '--repo', f.main], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; child.stdout.on('data', b => out += b); child.stderr.on('data', b => err += b);
    child.on('error', reject);
    child.on('close', code => { try { if (code) throw new Error(err); resolve(JSON.parse(out)); } catch (error) { reject(error); } });
  });
}
async function observerLifecycle(t) {
  const { statePaths, request } = await import('../lib/backlog-state.mjs');
  const home = mkdtempSync(join(tmpdir(), 'observer-exit-')), children = [];
  const previous = process.env.HOME;
  process.env.HOME = home;
  const { socket, lock } = statePaths({ prepareSocket: false }), folder = dirname(socket);
  t.after(async () => {
    for (const { child, ended } of children) { child.kill('SIGKILL'); await ended; }
    process.env.HOME = previous;
    rmSync(folder, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  });
  const start = (seam = '', env = {}) => {
    const ready = join(home, `listening-${children.length}`);
    const preload = join(home, `observer-${children.length}.mjs`);
    writeFileSync(preload, `import fs from 'node:fs';
      import net from 'node:net';
      import { syncBuiltinESMExports } from 'node:module';
      const createServer = net.createServer;
      net.createServer = (...args) => createServer(...args).once('listening', () => fs.writeFileSync(${JSON.stringify(ready)}, ''));
      ${seam}
      syncBuiltinESMExports();`);
    const child = spawn(process.execPath, ['--import', preload, join(ROOT, 'ops/backlog_observer.mjs')], {
      env: hermeticEnv({ ...env, HOME: home }), stdio: ['ignore', 'ignore', 'pipe'], timeout: 20000, killSignal: 'SIGKILL',
    });
    let stderr = '';
    child.stderr.on('data', bytes => { stderr += bytes; });
    const ended = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
    children.push({ child, ended });
    const wait = (file = ready) => waitForWatcherReady({ child, file, stderr: () => stderr });
    return { child, ended, wait };
  };
  return { home, folder, lock, start, ping: () => request({ command: 'ping' }) };
}
test('an observer that exits removes its socket folder', async t => {
  for (const mode of ['SIGTERM', 'idle', 'lost lock']) await t.test(mode, async t => {
    const f = await observerLifecycle(t), idle = join(f.home, 'idle');
    const observer = f.start(mode === 'idle' ? `const now = Date.now;
      Date.now = () => now() + (fs.existsSync(${JSON.stringify(idle)}) ? 61000 : 0);` : '');
    await observer.wait();
    assert.equal((await f.ping()).owner.pid, observer.child.pid);
    let replacement;
    if (mode === 'lost lock') {
      renameSync(f.lock, `${f.lock}.old`);
      replacement = f.start();
      await replacement.wait();
    }
    if (mode === 'idle') writeFileSync(idle, '');
    else observer.child.kill('SIGTERM');
    assert.deepEqual(await observer.ended, { code: 0, signal: null });
    if (replacement) {
      assert.equal(JSON.parse(readFileSync(join(f.lock, 'owner.json'))).pid, replacement.child.pid);
      assert.equal((await f.ping()).owner.pid, replacement.child.pid);
    } else {
      assert.equal(existsSync(f.folder), false, `${mode} left the socket folder behind`);
      assert.equal(existsSync(f.lock), false);
      await assert.rejects(f.ping(), { code: 'ENOENT' });
      assert.equal(existsSync(f.folder), false, 'an offline client leaves the folder absent');
    }
  });
});
test('observer cleanup preserves other files in a reused socket folder', async t => {
  const f = await observerLifecycle(t);
  mkdirSync(f.folder, { mode: 0o700 });
  const retained = join(f.folder, 'retained');
  writeFileSync(retained, 'existing');
  const owner = f.start();
  await owner.wait();
  owner.child.kill('SIGTERM');
  assert.deepEqual(await owner.ended, { code: 0, signal: null });
  assert.equal(readFileSync(retained, 'utf8'), 'existing');
  assert.equal(existsSync(f.lock), false);
});
test('an observer that starts while another leaves still listens', async t => {
  const f = await observerLifecycle(t), first = f.start();
  await first.wait();
  const claiming = join(f.home, 'claiming'), release = join(f.home, 'release');
  const next = f.start(`const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (to === ${JSON.stringify(f.lock)}) {
        fs.writeFileSync(${JSON.stringify(claiming)}, '');
        const gate = new Int32Array(new SharedArrayBuffer(4));
        while (!fs.existsSync(${JSON.stringify(release)})) Atomics.wait(gate, 0, 0, 10);
      }
      return rename(from, to);
    };`);
  await next.wait(claiming);
  first.child.kill('SIGTERM');
  assert.deepEqual(await first.ended, { code: 0, signal: null });
  // Model a departing owner that cleans up even when running this test against an older observer.
  if (existsSync(f.folder)) rmdirSync(f.folder);
  writeFileSync(release, '');
  await next.wait();
  assert.equal((await f.ping()).owner.pid, next.child.pid);
});
test('observer concurrent startup and subscribers share a collector; direct writes arrive through watchers', async t => {
  const f = fixture(t), home = join(f.root, 'home'); mkdirSync(home);
  const env = hermeticEnv({ HOME: home });
  const values = await Promise.all([stateCommand(f, env, 'snapshot'), stateCommand(f, env, 'snapshot'), stateCommand(f, env, 'snapshot')]);
  const owner = values[0].owner; f.beforeRemove(() => stopObserverPid(owner.pid));
  assert.ok(values.every(v => v.owner.token === owner.token));
  const client = watchClient(t, f, env);
  await client.next(() => true, 'subscription readiness');
  writeFileSync(f.file, task(ID, { done: true }));
  await client.next(editedTask, `${ID} acceptance criterion edit`);
  const status = await stateCommand(f, env, 'status');
  assert.equal(status.owner.token, owner.token); assert.equal(status.diagnostics.subscribers, 1);
});
test('a reconcile that changed nothing publishes nothing a subscriber must parse', async t => {
  const cleanups = [], f = fixture({ after: cleanup => cleanups.push(cleanup) }), second = join(f.root, 'second');
  f.git('worktree', 'add', '-qb', `task-${ID}`, second);
  const o = await manyObserver(t, f, 'quiet-home'), desc = await f.desc();
  t.after(() => { for (const cleanup of cleanups) cleanup(); });
  const { lineReader, backlogOf } = await import('../lib/backlog-state.mjs');
  const { progressFromSnapshot } = await import('../ops/backlog_view.mjs');
  await o.snapshot(f.main, { fresh: true });
  function subscribe(reply) {
    const socket = connect(o.paths.socket), lines = [], waiting = new Set();
    t.after(() => socket.destroy());
    socket.setEncoding('utf8');
    socket.once('connect', () => socket.write(JSON.stringify({ command: 'watch', descriptor: desc, reply }) + '\n'));
    socket.on('data', lineReader(line => {
      lines.push({ bytes: Buffer.byteLength(line), value: JSON.parse(line) });
      for (const check of waiting) check();
    }));
    return { lines, next: predicate => new Promise((resolve, reject) => {
      const timer = setTimeout(() => { waiting.delete(check); reject(new Error('subscription did not publish expected state')); }, 10000);
      const check = () => {
        const found = lines.find(({ value }) => predicate(value));
        if (found) { clearTimeout(timer); waiting.delete(check); resolve(found.value); }
      };
      waiting.add(check); check();
    }) };
  }
  const full = subscribe(), narrow = subscribe('backlog');
  const first = await full.next(() => true), projected = await narrow.next(() => true);
  // A watcher-registration reconcile can verify again between the two initial requests. Verification clocks
  // may differ; the projections and marks must still contain the same task content.
  const content = value => JSON.parse(JSON.stringify(value, (key, value) => key === 'verifiedAt' ? undefined : value));
  assert.deepEqual(content(projected), content(backlogOf(first)));
  assert.deepEqual(content(progressFromSnapshot(projected)), content(progressFromSnapshot(first)));
  assert.equal(progressFromSnapshot(projected).marks[ID].criteria[0].done, false, 'unchanged held tasks get their marks from landed rows');
  assert.ok(!JSON.stringify(projected.landed).includes('Example summary'), 'landed task bodies never cross the view subscription');
  assert.match(readFileSync(join(ROOT, 'ops/backlog_view.mjs'), 'utf8'), /command: 'watch', reply: 'backlog'/, 'the view requests its projection');
  const before = readFileSync(o.paths.database);
  for (let i = 0; i < 3; i++) {
    const current = await o.snapshot(f.main, { fresh: true });
    assert.equal(current.generation, first.generation);
    assert.equal(current.publishedAt, first.publishedAt);
    assert.equal(current.state, 'fresh');
  }
  assert.deepEqual(readFileSync(o.paths.database), before, 'quiet reconciles do not rewrite the SQLite snapshot or source clocks');
  const late = subscribe('backlog'), initial = await late.next(() => true);
  assert.equal(initial.state, 'fresh'); assert.equal(initial.generation, first.generation);
  assert.deepEqual(initial.ledger, first.ledger, 'a subscriber joining after quiet reconciles still gets a complete first projection');
  writeFileSync(join(second, 'backlog/t-aaaaaaaaaaaa.md'), task(ID, { done: true }));
  const changed = await full.next(editedTask), changedProjection = await narrow.next(editedTask);
  await late.next(editedTask);
  assert.deepEqual(changedProjection, backlogOf(changed));
  assert.deepEqual(progressFromSnapshot(changedProjection), progressFromSnapshot(changed));
  assert.equal(progressFromSnapshot(changedProjection).marks[ID].criteria[0].done, true, 'local observations replace landed criterion marks');
  assert.ok(!JSON.stringify(changedProjection.observations).includes('Example summary'), 'local task bodies are not sent as criterion marks');
  for (const client of [full, narrow]) {
    const quiet = client.lines.filter(({ value }) => value.generation === first.generation).slice(1);
    assert.ok(quiet.every(({ bytes }) => bytes <= 300), `quiet reconciles sent ${quiet.map(l => l.bytes)} bytes`);
    assert.equal(client.lines.filter(({ value }) => value.generation > first.generation).length, 1, 'the edit is delivered once');
  }
  assert.deepEqual(changed.ledger, (await o.snapshot(f.main, { fresh: true })).ledger);
});
async function gatedWatch(t) {
  const f = fixture(t), home = join(f.root, 'home'), control = join(f.root, 'control');
  mkdirSync(home); mkdirSync(control); writeFileSync(join(control, 'events.log'), '');
  const { request } = await import('../lib/backlog-state.mjs');
  const ping = () => {
    // request chooses its socket synchronously; restore HOME before yielding to another test callback.
    const previous = process.env.HOME;
    try { process.env.HOME = home; return request({ command: 'ping' }, { timeout: 10000 }); }
    finally { process.env.HOME = previous; }
  };
  const env = hermeticEnv({ HOME: home, BACKLOG_OBSERVER_FIXTURE: control });
  const observer = spawn(process.execPath, ['--import', join(ROOT, 'tests/helpers/slow-backlog-observer.mjs'), join(ROOT, 'ops/backlog_observer.mjs')], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = ''; observer.stderr.on('data', b => stderr += b);
  const ended = new Promise(resolve => observer.once('close', resolve));
  const gate = join(control, 'gate');
  const stop = async () => {
    rmSync(gate, { force: true });
    if (observer.exitCode === null && observer.signalCode === null) observer.kill();
    await ended;
  };
  f.beforeRemove(stop);
  const trace = () => readFileSync(join(control, 'events.log'), 'utf8').trim().split('\n');
  const until = (matches, what) => new Promise((resolve, reject) => {
    const check = () => { if (matches(trace())) { clearTimeout(timer); events.close(); resolve(); } };
    const events = watch(control, check);
    const timer = setTimeout(() => { events.close(); reject(new Error(`observer event missing: ${what}; ${stderr}; ${trace().join(' | ')}`)); }, 10000);
    check();
  });
  const hold = () => {
    writeFileSync(gate, '');
    writeFileSync(join(control, 'plan.json'), JSON.stringify({ afterReconcile: true, gate }));
  };
  await until(lines => lines.includes('listening'), 'observer listening');
  return { f, env, observer, stop, trace, until, hold, ping, release: () => rmSync(gate, { force: true }) };
}
test('a task edit made at any step of a watch subscription reaches its subscriber', async t => {
  for (const step of ['initial registration', 'rename rearming']) await t.test(step, async t => {
    const o = await gatedWatch(t), { f, env } = o;
    if (step === 'initial registration') o.hold();
    const client = watchClient(t, f, env);
    if (step === 'rename rearming') {
      await client.next(() => true, 'subscription readiness');
      // Creating a sibling generates a real rename event, retiring the backlog directory watcher.
      // Hold any in-flight reconcile as well: under load it may already be reading this source.
      o.hold();
      // FSEvents may coalesce an initial save before native delivery is ready (as in the many-watcher case
      // below). Atomic marker saves, paced by real ping replies, continue until a native rename proves it is.
      const marker = join(f.main, 'backlog/rename-trigger'), deadline = performance.now() + 10000;
      while (!o.trace().some(line => line.startsWith(`event ${join(f.main, 'backlog')} rename`))) {
        writeFileSync(`${marker}.tmp`, ''); renameSync(`${marker}.tmp`, marker);
        await o.ping();
        assert.ok(performance.now() < deadline, 'native rename event missing during watcher readiness');
      }
    }
    await o.until(lines => lines.some(line => line.startsWith('held ')), 'task read before watcher registration');
    const mark = o.trace().length;
    writeFileSync(f.file, task(ID, { done: true }));
    o.release();
    const update = await client.next(editedTask, `${ID} edit during ${step}`).catch(error => {
      t.diagnostic(`${step}: ${o.trace().join(' | ')}`); throw error;
    });
    const values = await Promise.all([stateCommand(f, env, 'snapshot'), stateCommand(f, env, 'snapshot'), stateCommand(f, env, 'status')]);
    assert.ok(values.every(value => value.owner.token === update.owner.token));
    assert.equal(update.owner.pid, o.observer.pid);
    assert.equal(values[2].diagnostics.subscribers, 1);
    assert.ok(o.trace().slice(mark).some(line => line.startsWith('published ')));
    t.diagnostic(`${step}: ${o.trace().join(' | ')}`);
  });
});
test('a watch subscription whose observer exits fails naming it', async t => {
  const o = await gatedWatch(t), client = watchClient(t, o.f, o.env);
  const first = await client.next(() => true, 'subscription readiness');
  assert.equal(first.owner.pid, o.observer.pid);
  assert.ok(!editedTask(first), 'the initial snapshot cannot satisfy the requested edit');
  const update = client.next(editedTask, `${ID} acceptance criterion edit`);
  const failed = assert.rejects(update, /backlog observer exited or disconnected: watch child ended/);
  await o.stop(); await failed; await client.stopped;
  assert.notEqual(o.observer.exitCode ?? o.observer.signalCode, null);
  assert.notEqual(client.child.exitCode ?? client.child.signalCode, null);
  assert.throws(() => process.kill(o.observer.pid, 0), { code: 'ESRCH' });
  assert.throws(() => process.kill(client.child.pid, 0), { code: 'ESRCH' });
});
test('a stalled observer fails naming the requested edit and is cleaned up', async t => {
  const o = await gatedWatch(t), client = watchClient(t, o.f, o.env);
  await client.next(() => true, 'subscription readiness');
  o.hold(); writeFileSync(o.f.file, task(ID, { done: true }));
  await o.until(lines => lines.some(line => line.startsWith('held ')), 'stalled reconcile');
  // This short deadline exercises failure reporting only; successful delivery never depends on a sleep.
  await assert.rejects(client.next(editedTask, `${ID} deliberately stalled edit`, 100), /watch update missing: T-AAAAAAAAAAAA deliberately stalled edit/);
  await client.stop(); await o.stop();
  assert.throws(() => process.kill(o.observer.pid, 0), { code: 'ESRCH' });
  assert.throws(() => process.kill(client.child.pid, 0), { code: 'ESRCH' });
});
async function sharedHarness(t, { freezeClock = false } = {}) {
  const observer = await observerLifecycle(t), f = fixture(t), other = fixture(t);
  const sessions = join(f.root, 'sessions'), projects = join(f.root, 'projects'), project = join(projects, 'fixture');
  mkdirSync(sessions); mkdirSync(project, { recursive: true });
  const procs = join(f.root, 'processes.json'), now = Date.now(), started = Math.floor(now / 1000);
  writeFileSync(procs, JSON.stringify([{ pid: 900001, ppid: 1, started, cwd: f.main, args: 'claude' }, { pid: 900002, ppid: 1, started, cwd: other.main, args: 'mirror exec' }]));
  writeFileSync(join(sessions, '900001.json'), JSON.stringify({ pid: 900001, startedAt: now, sessionId: 'fixture-session', status: 'busy' }));
  writeFileSync(join(project, 'fixture-session.jsonl'), JSON.stringify({ message: { model: 'fixture-model', content: [] } }) + '\n');
  await observer.start(freezeClock ? `Date.now = () => ${now};` : '', {
    OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: projects,
  }).wait();
  const source = `import { harnessSnapshot } from ${JSON.stringify(join(ROOT, 'lib/backlog-state.mjs'))};
    console.log(JSON.stringify(await harnessSnapshot(process.argv[1])));`;
  const snapshot = (repo = f.main) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', source, repo], {
    env: hermeticEnv({ HOME: observer.home }), encoding: 'utf8', timeout: 15000,
  }));
  return { f, other, procs, snapshot };
}
async function waitForHarnessExpiry(sample) {
  assert.equal(sample.state, 'fresh', sample.error);
  const receivedAt = Date.now();
  assert.ok(Number.isFinite(sample.observedAt) && sample.observedAt <= receivedAt);
  // observedAt dates the start of collection. Its reuse window starts at completion, at or before receipt.
  const expiresBy = receivedAt + 2000;
  while (Date.now() < expiresBy) await new Promise(resolve => setTimeout(resolve, 20));
}
test('shared harness requests reuse one collection and isolate repository observations', async t => {
  const { snapshot, other } = await sharedHarness(t, { freezeClock: true });
  const first = snapshot(), second = snapshot(), third = snapshot(other.main);
  for (const reply of [first, second, third]) assert.equal(reply.state, 'fresh', reply.error);
  assert.equal(second.observedAt, first.observedAt);
  assert.equal(second.diagnostics.collections, first.diagnostics.collections);
  assert.equal(third.diagnostics.collections, second.diagnostics.collections + 1);
  assert.equal(third.diagnostics.discoveries, 1);
  assert.equal(first.observations.filter(a => a.harness === 'claude').length, 1);
  assert.equal(first.observations.some(a => a.harness === 'mirror'), false);
  assert.deepEqual(second.observations, first.observations);
  assert.equal(third.observations.some(a => a.harness === 'claude'), false);
  assert.equal(third.observations.find(a => a.harness === 'mirror').activity, 'unknown');
});
test('shared harness requests: a request after the two-second sample window is a refresh, not a reuse failure', async t => {
  const { f, snapshot } = await sharedHarness(t), first = snapshot();
  await waitForHarnessExpiry(first);
  const requestedAt = Date.now(), second = snapshot();
  assert.equal(second.state, 'fresh', second.error);
  assert.ok(second.observedAt >= requestedAt, 'the request collected the expired sample');
  assert.equal(second.diagnostics.collections, first.diagnostics.collections + 1, 'one collection for the request, none on the timer');
  assert.deepEqual(second.observations.map(a => [a.harness, a.repository, a.worktrees]), [['claude', f.main, [f.main]]]);
});
test('shared harness requests: a failed collection is reported unavailable, never as a fresh sample', async t => {
  const { f, procs, snapshot } = await sharedHarness(t), first = snapshot();
  await waitForHarnessExpiry(first);
  rmSync(procs);
  // The public client rejects replies with an error. Read the wire reply to check the retained sample's state.
  const { statePaths } = await import('../lib/backlog-state.mjs');
  const descriptor = await f.desc(), socket = connect(statePaths().socket);
  socket.setEncoding('utf8');
  socket.setTimeout(10000, () => socket.destroy(new Error('missing failed harness collection reply')));
  try {
    socket.write(JSON.stringify({ command: 'harness', descriptor }) + '\n');
    let line = '';
    for await (const chunk of socket) {
      line += chunk;
      if (line.includes('\n')) break;
    }
    assert.ok(line.endsWith('\n'), 'observer disconnected before publishing the failed collection');
    const failed = JSON.parse(line);
    assert.equal(failed.state, 'unavailable');
    assert.match(failed.error, /ENOENT/);
    assert.ok(failed.error.includes(procs), failed.error);
    assert.equal(failed.observedAt, first.observedAt);
    assert.deepEqual(failed.observations, first.observations);
  } finally { socket.destroy(); }
});
test('fresh verification rejects a task changing after its source was read', async t => {
  const f = fixture(t), index = new BacklogIndex(null), desc = await f.desc();
  const original = index.fileSource.bind(index);
  index.fileSource = async (...args) => { const result = await original(...args); writeFileSync(f.file, task(ID, { done: true })); return result; };
  await assert.rejects(index.reconcile(desc, { verify: true, timeout: 5000 }), { message: `task source changed during fresh verification: ${f.file} changed while the backlog was read; run it again` });
  assert.equal(index.snapshots.size, 0, 'no partial generation published');
  index.fileSource = original;
  assert.equal((await index.reconcile(desc, { verify: true, timeout: 5000 })).state, 'fresh', 'run again with nothing writing, it answers');
});
// T-MVZSK9Q8E0YG, part A: every refusal of a fresh read names its cause and a next step that the code makes true.
test('a deadline says to run it again, and the observer\'s index parses nothing twice', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const f = fixture(t), desc = await f.desc(), db = new DatabaseSync(join(f.root, 'index.sqlite')); t.after(() => db.close());
  let clock = 0;
  const index = new BacklogIndex(db, { now: () => clock }), read = index.fileSource.bind(index);
  // The deadline passes once the worktree is read: its tasks are parsed and no generation is published.
  index.fileSource = async (...args) => { const result = await read(...args); clock = 1e6; return result; };
  await assert.rejects(index.reconcile(desc, { verify: true, timeout: 5000 }), { message: 'index deadline exceeded: reading the task files took too long; run it again: the observer kept what it parsed' });
  assert.equal(index.snapshots.size, 0);
  const { parses, reads } = index.stats;
  index.fileSource = read;
  assert.equal((await index.reconcile(desc, { verify: true, timeout: 5000 })).state, 'fresh');
  assert.equal(index.stats.parses, parses, 'the second run parses nothing again'); assert.equal(index.stats.reads, reads, 'the retry reuses both verified base blobs');
  // Without a database nothing outlives the process, and the message claims nothing: here the deadline passes at verification.
  let revisions = 0;
  const direct = new BacklogIndex(null, { now: () => clock }), command = direct.command.bind(direct);
  direct.command = (common, args, options) => { if (args[0] === 'rev-parse' && ++revisions === 2) clock += 1e6; return command(common, args, options); };
  await assert.rejects(direct.reconcile(desc, { verify: true, timeout: 5000 }), { message: 'fresh verification deadline exceeded: checking the task files again took too long; run it again' });
});
test('a path missing at fresh verification is told apart: a change while reading, a task folder gone, a worktree folder gone', async t => {
  const f = fixture(t), second = join(f.root, 'second'), folder = join(second, 'backlog'), desc = await f.desc();
  f.git('worktree', 'add', '-qb', 'second', second);
  const fresh = index => index.reconcile(desc, { verify: true, timeout: 5000 });
  // act runs once every source is read and before any is verified.
  const midRead = act => {
    const index = new BacklogIndex(null), read = index.fileSource.bind(index);
    index.fileSource = async (common, wt, ...rest) => { const result = await read(common, wt, ...rest); if (wt.path === second) act(); return result; };
    return index;
  };
  const changed = (what, path) => ({ message: `${what} changed during fresh verification: ${path} changed while the backlog was read; run it again` });
  const indexed = new BacklogIndex(null);
  assert.equal((await fresh(indexed)).state, 'fresh');
  // One task removed while reading: its folder's stamp moved.
  await assert.rejects(fresh(midRead(() => rmSync(join(folder, 't-bbbbbbbbbbbb.md')))), changed('task directory', folder));
  // The same after the folder's stamp was checked: the first clock read of the verification removes it.
  let armed = false, lists = 0;
  const late = new BacklogIndex(null, { now: () => { if (armed) { armed = false; rmSync(join(folder, 't-aaaaaaaaaaaa.md')); } return Date.now(); } }), command = late.command.bind(late);
  late.command = (common, args, options) => { if (args[0] === 'worktree' && ++lists === 2) armed = true; return command(common, args, options); };
  await assert.rejects(fresh(late), changed('task source', join(folder, 't-aaaaaaaaaaaa.md')));
  assert.equal((await fresh(new BacklogIndex(null))).state, 'fresh', 'run again, the change is read');
  // The task folder removed while reading, then missing for an index that holds its tasks: no second run gets past that.
  await assert.rejects(fresh(midRead(() => rmSync(folder, { recursive: true }))), changed('task directory', folder));
  const lost = { message: `task folder ${folder} of worktree ${second} is gone: restore it, or run \`orbit backlog-state rebuild\` in the main checkout to index the worktree without it` };
  await assert.rejects(fresh(indexed), lost); await assert.rejects(fresh(indexed), lost);
  f.git('-C', second, 'checkout', '--', 'backlog');
  assert.equal((await fresh(indexed)).state, 'fresh', 'restored, it answers');
  // The worktree's folder removed while reading, then missing: Git lists it until it is pruned, and its record stays.
  const prune = { message: `worktree ${second} is registered but its folder is gone: run \`git worktree prune\` in the main checkout` };
  await assert.rejects(fresh(midRead(() => rmSync(second, { recursive: true }))), prune);
  await assert.rejects(fresh(indexed), prune); await assert.rejects(fresh(indexed), prune);
  assert.ok(indexed.snapshots.get(desc.common).worktrees.some(w => w.path === second), 'the last generation keeps the worktree');
  f.git('worktree', 'prune');
  const pruned = await fresh(indexed);
  assert.equal(pruned.state, 'fresh'); assert.deepEqual(pruned.worktrees.map(w => w.path), [f.main]);
});
test('a locked worktree whose folder is gone names the unlock', async t => {
  const f = fixture(t), second = join(f.root, 'second worktree'), desc = await f.desc();
  f.git('worktree', 'add', '-qb', 'second', second);
  const index = new BacklogIndex(null);
  const fresh = () => index.reconcile(desc, { verify: true });
  await fresh();
  f.git('worktree', 'lock', '--reason', 'test lock', second);
  rmSync(second, { recursive: true });
  const refuses = async commands => {
    const error = { message: `worktree ${second} is registered but its folder is gone: run ${commands} in the main checkout` };
    await assert.rejects(fresh(), error);
    await assert.rejects(index.freshAssociations(desc), error);
    await assert.rejects(new BacklogIndex(null).reconcile(desc, { verify: true }), error);
  };
  await refuses(`\`git worktree unlock '${second}'\`, then \`git worktree prune\``);
  f.git('worktree', 'unlock', second);
  await refuses('`git worktree prune`');
  f.git('worktree', 'prune');
  assert.equal((await fresh()).state, 'fresh');
});
test('a stale fresh refusal names its sources and unwatched paths on one line, the first few of many', async t => {
  const { snapshot, statePaths } = await import('../lib/backlog-state.mjs');
  const stale = (n, errors) => ({ id: `/r/.git\0/w/${n}`, worktree: `/w/${n}`, state: 'stale', errors });
  const sources = [{ id: '/r/.git\0base', state: 'unavailable', errors: ['Command failed: git rev-parse\nfatal: Needed a single revision\n'] },
    { id: '/r/.git\0/w/0', worktree: '/w/0', state: 'fresh', errors: [] }, stale(1, ['a', 'b', 'c', 'd']), stale(2, ['e']), stale(3, ['f']), stale(4, ['g'])];
  const named = 'base is unavailable (Command failed: git rev-parse fatal: Needed a single revision); worktree /w/1 is stale (a; b; and 2 more); worktree /w/2 is stale (e); and 2 more: correct what each names, then run it again';
  const unwatched = 'the observer cannot watch /w/1/backlog (EMFILE: too many open files, watch): it tries each watch again on its next read, so run it again';
  const watchErrors = { '/w/1/backlog': 'EMFILE: too many open files, watch' };
  assert.equal(staleReason({ sources }), `fresh backlog state unavailable: ${named}`);
  assert.equal(staleReason({ sources: sources.slice(1, 2), watchErrors }), `fresh backlog state unavailable: ${unwatched}`);
  assert.equal(staleReason({ sources, watchErrors }), `fresh backlog state unavailable: ${named}; ${unwatched}`);
  assert.equal(staleReason({ sources: [{ worktree: '/w/5', state: 'stale' }] }), 'fresh backlog state unavailable: worktree /w/5 is stale: correct what each names, then run it again', 'a source that recorded no error is still named');
  assert.equal(staleReason({ sources: sources.slice(1, 2) }), 'fresh backlog state unavailable', 'nothing to name leaves no dangling colon');
  // The read without an observer refuses the same way, and answers once the named file is corrected.
  const f = fixture(t), home = process.env.HOME; process.env.HOME = join(f.root, 'home');
  const sockets = dirname(statePaths().socket);
  t.after(() => { process.env.HOME = home; rmSync(sockets, { recursive: true, force: true }); });
  const configFile = join(f.main, '.orbit/config.json'), config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.backlog.liveIndex = { enabled: false }; writeFileSync(configFile, JSON.stringify(config));
  const refused = source => e => { assert.match(e.message, new RegExp(`^fresh backlog state unavailable: ${source} \\([^)\\n]+\\): correct what each names, then run it again$`)); return true; };
  writeFileSync(f.file, '---\nid: [');
  await assert.rejects(snapshot(f.main, { fresh: true }), refused(`worktree ${f.main} is unavailable`));
  writeFileSync(f.file, task());
  assert.equal((await snapshot(f.main, { fresh: true })).state, 'fresh');
  // A base that cannot be read is named as the base, with Git's own error on the same line.
  const head = f.git('rev-parse', 'HEAD');
  f.git('update-ref', '-d', 'refs/remotes/origin/main');
  await assert.rejects(snapshot(f.main, { fresh: true }), refused('base is unavailable'));
  f.git('update-ref', 'refs/remotes/origin/main', head);
  assert.equal((await snapshot(f.main, { fresh: true })).state, 'fresh');
});
test('a live worktree that lost its task folder is refused until the index is rebuilt, and keeps its record', async t => {
  const f = fixture(t), home = join(f.root, 'home'), second = join(f.root, 'second'); mkdirSync(home);
  f.git('worktree', 'add', '-qb', 'second', second);
  const { request, snapshot, statePaths } = await import('../lib/backlog-state.mjs');
  const previous = process.env.HOME; process.env.HOME = home;
  const sockets = dirname(statePaths().socket);
  t.after(() => { process.env.HOME = previous; });
  const observer = spawn(process.execPath, [join(ROOT, 'ops/backlog_observer.mjs')], { env: hermeticEnv({ HOME: home }), stdio: 'ignore' });
  t.after(async () => { const ended = new Promise(res => observer.once('exit', res)); observer.kill(); await ended; rmSync(sockets, { recursive: true, force: true }); });
  for (let i = 0; ; i++) {
    try { await request({ command: 'ping' }, { timeout: 500 }); break; }
    catch (e) { if (i >= 250) throw e; await new Promise(res => setTimeout(res, 20)); }
  }
  assert.equal((await snapshot(f.main, { fresh: true })).state, 'fresh');
  rmSync(join(second, 'backlog'), { recursive: true });
  await assert.rejects(snapshot(f.main, { fresh: true }), { message: `task folder ${join(second, 'backlog')} of worktree ${second} is gone: restore it, or run \`orbit backlog-state rebuild\` in the main checkout to index the worktree without it` });
  assert.equal((await snapshot(f.main, { command: 'rebuild' })).state, 'fresh');
  const rebuilt = await snapshot(f.main, { fresh: true, reply: 'associations' });
  assert.equal(rebuilt.state, 'fresh'); assert.equal(rebuilt.owner.pid, observer.pid);
  assert.deepEqual(rebuilt.worktrees.map(w => [w.path, w.branch]), [[f.main, 'main'], [second, 'second']]);
  // The observer names a task it cannot parse, whether new or already indexed, and answers once each is corrected.
  const refused = { message: new RegExp(`^fresh backlog state unavailable: worktree ${f.main} is stale \\(backlog/t-[ac]{12}\\.md: [^)\\n]+\\): correct what each names, then run it again$`) };
  const added = join(f.main, 'backlog/t-cccccccccccc.md');
  writeFileSync(added, '---\nid: [');
  await assert.rejects(snapshot(f.main, { fresh: true }), refused);
  rmSync(added); writeFileSync(f.file, '---\nid: [');
  await assert.rejects(snapshot(f.main, { fresh: true }), refused); await assert.rejects(snapshot(f.main, { fresh: true }), refused);
  writeFileSync(f.file, task());
  assert.equal((await snapshot(f.main, { fresh: true })).state, 'fresh');
});
// BF-MW2WV7YH4M1J: a seedling's sandbox refuses every write under ~/.cache, chmod of the state directory first.
function associations(f, home, nodeArgs = []) {
  return new Promise((res, rej) => {
    const child = spawn(process.execPath, [...nodeArgs, join(ROOT, 'ops/backlog_state.mjs'), 'associations', '--repo', f.main, '--fresh'], { env: hermeticEnv({ HOME: home }), cwd: f.main, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = ''; child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
    child.on('error', rej); child.on('exit', status => res({ status, stdout, stderr }));
  });
}
function assertFreshAssociations(f, r) {
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '');
  assert.ok(r.stdout.split('\n').includes(`WT\t${join(f.root, 'wt-a')}\ttask-a\t`), r.stdout);
  assert.ok(r.stdout.split('\n').includes('BR\ttask-a'), r.stdout);
}
test('R: associations --fresh answers from a fresh read when the cache folder cannot be created', { skip: process.getuid() === 0 }, async t => {
  const f = fixture(t), home = join(f.root, 'home'), cache = join(home, '.cache');
  f.git('worktree', 'add', '-qb', 'task-a', join(f.root, 'wt-a'));
  mkdirSync(cache, { recursive: true }); chmodSync(cache, 0o500);
  try { assertFreshAssociations(f, await associations(f, home)); } finally { chmodSync(cache, 0o700); }
});
test('R: associations --fresh answers from a fresh read when chmod of the cache folder is refused, as in a seedling', async t => {
  const f = fixture(t), home = join(f.root, 'home');
  f.git('worktree', 'add', '-qb', 'task-a', join(f.root, 'wt-a'));
  mkdirSync(join(home, '.cache/orbit/backlog-state'), { recursive: true });
  const refuse = join(f.root, 'refuse-chmod.mjs');
  writeFileSync(refuse, `import fs from 'node:fs';import { syncBuiltinESMExports } from 'node:module';\nfs.chmodSync=path=>{throw Object.assign(new Error("EPERM: operation not permitted, chmod '"+path+"'"),{code:'EPERM'});};syncBuiltinESMExports();\n`);
  assertFreshAssociations(f, await associations(f, home, ['--import', refuse]));
});
test('backlog-state plan answers when its state folder refuses a write', async t => {
  const f = fixture(t), home = join(f.root, 'home');
  mkdirSync(join(home, '.cache/orbit/backlog-state'), { recursive: true });
  const refuse = join(f.root, 'refuse-state.mjs');
  writeFileSync(refuse, `import fs from 'node:fs';import { syncBuiltinESMExports } from 'node:module';
fs.chmodSync=()=>{throw Object.assign(new Error('state write refused'),{code:'EPERM'});};syncBuiltinESMExports();`);
  const run = args => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', refuse, join(ROOT, 'ops/backlog_state.mjs'), ...args, '--json', '--repo', f.main],
      { env: hermeticEnv({ HOME: home, OPS_PROCS: join(f.root, 'procs.json') }), stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
    child.on('error', reject); child.on('exit', status => resolve({ status, stdout, stderr }));
  });
  writeFileSync(join(f.root, 'procs.json'), '[]');
  const r = await run(['plan']);
  assert.equal(r.status, 0, r.stderr);
  const value = JSON.parse(r.stdout);
  assert.equal(value.indexed, false); assert.match(value.monitoring, /bounded on-demand/);
  assert.equal(value.state, 'fresh'); assert.equal(value.plans[0].worktree, f.main);
  assert.equal(value.plans[0].state, 'none');
  const record = value.plans[0].record;
  mkdirSync(join(record, '..'), { recursive: true }); writeFileSync(record, '{', { mode: 0o600 });
  const damaged = await run(['plan']); assert.equal(damaged.status, 0, damaged.stderr);
  assert.equal(JSON.parse(damaged.stdout).state, 'stale');
  assert.equal(JSON.parse(damaged.stdout).plans[0].state, 'unavailable');
  const harness = await run(['snapshot', '--harness']);
  assert.equal(harness.status, 0, harness.stderr);
  assert.equal(JSON.parse(harness.stdout).harness.state, 'fresh');
  assert.equal(JSON.parse(harness.stdout).harness.indexed, false);
  const watch = await run(['plan', '--watch']);
  assert.equal(watch.status, 1); assert.match(watch.stderr, /monitoring unavailable.*unwritable state/);
});
test('a cache folder that is not private is still refused: only a refused write falls back', async t => {
  const f = fixture(t), home = join(f.root, 'home'), elsewhere = join(f.root, 'elsewhere');
  mkdirSync(join(home, '.cache/orbit'), { recursive: true }); mkdirSync(elsewhere);
  symlinkSync(elsewhere, join(home, '.cache/orbit/backlog-state'));
  const r = await associations(f, home);
  assert.equal(r.status, 1); assert.match(r.stderr, /must be owned by this user/);
});
test('damaged derived storage and obsolete ownership recover; notification claims and opt-out are shared', async t => {
  const f = fixture(t), home = join(f.root, 'home'), dir = join(home, '.cache/orbit/backlog-state');
  mkdirSync(join(dir, 'owner'), { recursive: true });
  writeFileSync(join(dir, 'owner/owner.json'), JSON.stringify({ pid: process.pid, start: 'obsolete process identity', token: 'obsolete' }));
  writeFileSync(join(dir, 'index.sqlite'), 'damaged derived state');
  const run = (source, args = []) => new Promise((res, rej) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', source, ...args], { env: hermeticEnv({ HOME: home }), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; child.stdout.on('data', b => out += b); child.stderr.on('data', b => err += b);
    child.on('error', rej); child.on('exit', code => code ? rej(new Error(err)) : res(JSON.parse(out)));
  });
  const prefix = `import { snapshot, request } from ${JSON.stringify(join(ROOT, 'lib/backlog-state.mjs'))};`;
  const value = await run(`${prefix} console.log(JSON.stringify(await snapshot(process.argv[1], { task: '${ID}' })));`, [f.main]);
  f.beforeRemove(() => stopObserverPid(value.owner.pid));
  assert.equal(value.state, 'fresh'); assert.notEqual(value.owner.token, 'obsolete');
  assert.deepEqual(value.landed.map(r => r.id), [ID]);
  assert.equal(readFileSync(join(dir, 'index.sqlite.damaged'), 'utf8'), 'damaged derived state');
  const claims = await run(`${prefix} console.log(JSON.stringify(await Promise.all([request({command:'cue',key:'transition'}),request({command:'cue',key:'transition'})])));`);
  assert.deepEqual(claims.map(c => c.claimed).sort(), [false, true]);
  const configFile = join(f.main, '.orbit/config.json'), config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.backlog.liveIndex = { enabled: false }; writeFileSync(configFile, JSON.stringify(config));
  const direct = await run(`${prefix} console.log(JSON.stringify(await snapshot(process.argv[1])));`, [f.main]);
  assert.equal(direct.indexed, false); assert.match(direct.monitoring, /bounded on-demand/);
});
test('the reply reader splits lines across chunks and searches only the newest chunk, however long the reply', async () => {
  const { lineReader } = await import('../lib/backlog-state.mjs');
  const lines = [], push = lineReader(line => { lines.push(line); });
  for (const chunk of ['one', '-two\nthree\n\nfo', 'ur', '\n', 'unfinished']) push(chunk);
  assert.deepEqual(lines, ['one-two', 'three', '', 'four']);
  const stopped = []; lineReader(line => { stopped.push(line); return false; })('a\nb\n');
  assert.deepEqual(stopped, ['a'], 'a reader that returns false takes nothing more from the chunk');
  // A long reply arrives in thousands of chunks: rescanning what has arrived costs more than a fresh request's deadline.
  const chunk = 'x'.repeat(1024), real = String.prototype.indexOf; let longest = 0, whole = null;
  const big = lineReader(line => { whole = line; });
  String.prototype.indexOf = function (...args) { longest = Math.max(longest, this.length); return real.apply(this, args); };
  try { for (let i = 0; i < 2000; i++) big(chunk); big('\n'); } finally { String.prototype.indexOf = real; }
  assert.equal(whole.length, 2000 * 1024);
  assert.equal(longest, 1024, 'the newline search never looks past the newest chunk');
});
test('a busy observer still answers a fresh request; one that never answers still refuses it', async t => {
  const f = fixture(t), { createServer } = await import('node:net');
  const { snapshot, statePaths } = await import('../lib/backlog-state.mjs');
  const home = process.env.HOME; process.env.HOME = join(f.root, 'home');
  t.after(() => { process.env.HOME = home; });
  const paths = statePaths(), seen = [];
  let server;
  const stop = () => new Promise(res => { server.closeAllConnections?.(); server.close(() => res()); });
  t.after(async () => { await stop(); rmdirSync(dirname(paths.socket)); });
  const observe = delays => new Promise(res => {
    const server = createServer(socket => {
      socket.on('error', () => {});
      socket.once('data', chunk => {
        const m = JSON.parse(String(chunk).split('\n')[0]), delay = delays[m.command]; seen.push(m.command);
        if (delay !== null) setTimeout(() => { if (!socket.destroyed) socket.write(JSON.stringify(m.command === 'ping' ? { owner: {} } : { state: 'fresh', worktrees: [] }) + '\n'); }, delay);
      });
    });
    server.listen(paths.socket, () => res(server));
  });
  // An observer that outlived an update queues pings behind a reconcile: 1.5 s is past the ping's timeout, 6 s past the old fresh deadline.
  server = await observe({ ping: 1500, snapshot: 6000 });
  assert.equal((await snapshot(f.main, { fresh: true })).state, 'fresh');
  assert.deepEqual(seen, ['ping', 'snapshot'], 'a slow ping neither fails the request nor starts a second observer');
  await stop();
  server = await observe({ ping: null, snapshot: null });
  await assert.rejects(snapshot(f.main, { fresh: true }), { code: 'ETIMEDOUT', message: 'backlog-state unavailable: request deadline exceeded: the backlog observer gave no reply within 10 s, so it is busy or stuck; run it again' }, 'silence is never read as a fresh answer');
});
test('a ping is answered during a reconcile and a departed client costs no reconcile', async t => {
  const f = fixture(t), other = fixture(t), home = join(f.root, 'home'), bin = join(f.root, 'bin'); mkdirSync(home); mkdirSync(bin);
  const { connect } = await import('node:net'), { request, statePaths } = await import('../lib/backlog-state.mjs');
  const previous = process.env.HOME; process.env.HOME = home;
  t.after(() => { process.env.HOME = previous; });
  // Every git the observer runs is logged and waits at the gate, so a reconcile holds the queue for as long as the test says.
  const gate = join(f.root, 'gate'), log = join(f.root, 'git.log'), real = execFileSync('which', ['git'], { encoding: 'utf8', env: hermeticEnv() }).trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\ndeadline=$(( $(date +%s) + 70 ))\nwhile [ -e '${gate}' ] && [ -d '${f.root}' ] && [ \"$(date +%s)\" -lt \"$deadline\" ]; do sleep 0.02; done\n[ -d '${f.root}' ] && [ ! -e '${gate}' ] || exit 1\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const observer = spawn(process.execPath, [join(ROOT, 'ops/backlog_observer.mjs')], { env: hermeticEnv({ HOME: home, PATH: `${bin}:/usr/bin:/bin` }), stdio: 'ignore' });
  f.beforeRemove(async () => { rmSync(gate, { force: true }); await stopObserverPid(observer.pid); });
  const gitLog = () => { try { return readFileSync(log, 'utf8'); } catch { return ''; } };
  const pause = ms => new Promise(res => setTimeout(res, ms));
  const until = async (ready, what) => {
    for (let i = 0; i < 500; i++) { try { if (await ready()) return; } catch { /* not yet */ } await pause(20); }
    throw new Error(`timed out waiting for ${what}`);
  };
  await until(() => request({ command: 'ping' }, { timeout: 500 }), 'the observer to start');
  const desc = await f.desc(), otherDesc = await other.desc();
  writeFileSync(gate, '');
  const held = request({ command: 'snapshot', descriptor: desc, fresh: true }, { timeout: 20000 });
  await until(() => gitLog().includes(desc.common), 'the reconcile to hold the queue');
  // The fastest of three: a queued ping never answers while the gate is shut, and a loaded machine can delay one.
  const times = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now(), reply = await request({ command: 'ping' }, { timeout: 2000 });
    times.push(performance.now() - start);
    assert.equal(reply.owner.pid, observer.pid, 'the ping is answered by the process serving requests');
  }
  assert.ok(Math.min(...times) < 100, `ping took ${times.join(', ')} ms during a reconcile`);
  const depart = message => new Promise(res => {
    const socket = connect(statePaths().socket); socket.on('error', () => {});
    socket.on('connect', () => socket.write(JSON.stringify(message) + '\n', () => { socket.destroy(); res(); }));
  });
  await depart({ command: 'snapshot', descriptor: otherDesc, fresh: true });
  await depart({ command: 'cue', key: 'departed' });
  // Round trips through the observer's event loop, not a sleep: it has seen both disconnects before the queue moves.
  for (let i = 0; i < 5; i++) await request({ command: 'ping' }, { timeout: 2000 });
  rmSync(gate);
  assert.equal((await held).state, 'fresh', 'the client that stayed gets its reply');
  // The queue is serial, so this reply means both departed requests have had their turn.
  assert.equal((await request({ command: 'cue', key: 'departed' }, { timeout: 20000 })).claimed, false, 'what a departed client asked to change still changes');
  assert.ok(!gitLog().includes(otherDesc.common), 'a departed client costs no reconcile');
  assert.equal((await request({ command: 'snapshot', descriptor: otherDesc, fresh: true }, { timeout: 20000 })).state, 'fresh');
  assert.ok(gitLog().includes(otherDesc.common), 'the same request from a client still there does reconcile');
});
const associationsOutput = (repo, env) => new Promise((res, rej) => {
  const child = spawn(process.execPath, [join(ROOT, 'ops/backlog_state.mjs'), 'associations', '--fresh', '--repo', repo], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = ''; child.stdout.on('data', b => out += b); child.stderr.on('data', b => err += b);
  child.on('error', rej); child.on('exit', code => code ? rej(new Error(err)) : res(out));
});
test('associations asks the observer for a narrow reply', async t => {
  const f = fixture(t), home = join(f.root, 'home'), bin = join(f.root, 'bin'), second = join(f.root, 'second'); mkdirSync(home); mkdirSync(bin);
  f.git('worktree', 'add', '-qb', 'second', second);
  const { request, snapshot } = await import('../lib/backlog-state.mjs');
  const previous = process.env.HOME; process.env.HOME = home;
  t.after(() => { process.env.HOME = previous; });
  // The history read comes after the sources are read and before they are verified: an armed shim edits a task there, once.
  const armed = join(f.root, 'armed'), real = execFileSync('which', ['git'], { encoding: 'utf8', env: hermeticEnv() }).trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\ncase "$*" in *'log -z --no-renames --name-only --format'*) if [ -e '${armed}' ]; then rm '${armed}'; printf '\\n' >> '${f.file}'; fi ;; esac\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const env = hermeticEnv({ HOME: home, PATH: `${bin}:/usr/bin:/bin` });
  const observer = spawn(process.execPath, [join(ROOT, 'ops/backlog_observer.mjs')], { env, stdio: 'ignore' });
  f.beforeRemove(() => stopObserverPid(observer.pid));
  for (let i = 0; ; i++) {
    try { await request({ command: 'ping' }, { timeout: 500 }); break; }
    catch (e) { if (i >= 250) throw e; await new Promise(res => setTimeout(res, 20)); }
  }
  writeFileSync(armed, '');
  await assert.rejects(snapshot(f.main, { fresh: true }), /changed during fresh verification/, 'a task snapshot keeps task-file verification');
  const narrow = await snapshot(f.main, { fresh: true, reply: 'associations' });
  assert.equal(narrow.state, 'fresh');
  assert.equal(narrow.owner.pid, observer.pid);
  assert.deepEqual(narrow.worktrees.map(w => [w.path, w.branch]), [[f.main, 'main'], [second, 'second']]);
  assert.deepEqual(narrow.branches, ['main', 'second']);
  for (const field of ['landed', 'ledger', 'observations', 'sources', 'harness']) assert.equal(narrow[field], undefined, `${field} stays out of the reply`);
  assert.ok(Array.isArray((await snapshot(f.main, { fresh: true })).landed), 'a request that does not narrow still gets the whole snapshot');
  writeFileSync(join(second, 'backlog/t-aaaaaaaaaaaa.md'), '---\nid: [');
  assert.equal((await snapshot(f.main, { fresh: true, reply: 'associations' })).state, 'fresh', 'malformed task records do not erase Git holds');
  await assert.rejects(snapshot(f.main, { fresh: true }), /fresh backlog state unavailable.*second.*stale/);
  assert.equal(await associationsOutput(f.main, env), `WT\t${second}\tsecond\t\nBR\tmain\nBR\tsecond\n`);
});
// Count actual task-file I/O in the observer, including verification stats, rather than elapsed time.
async function associationObserver(t, f, { count = false, refuseHead = null } = {}) {
  const home = join(f.root, 'association-home'), preload = join(f.root, 'association-seam.mjs'), log = join(f.root, 'task-io.log');
  mkdirSync(home); writeFileSync(log, '');
  writeFileSync(preload, `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    ${count ? `for (const name of ['readFile', 'lstat', 'stat']) {
      const original = fs.promises[name];
      fs.promises[name] = function(path, ...args) {
        if (/\\/backlog\\/(?:archive\\/)?[a-z]{1,3}-[a-z0-9]{12}\\.md$/i.test(String(path))) fs.appendFileSync(${JSON.stringify(log)}, name + ' ' + path + '\\n');
        return original.call(this, path, ...args);
      };
    }` : ''}
    syncBuiltinESMExports();`);
  const extra = {};
  if (refuseHead) {
    const bin = join(f.root, 'association-bin'); mkdirSync(bin);
    const real = execFileSync('which', ['git'], { encoding: 'utf8', env: hermeticEnv() }).trim();
    writeFileSync(join(bin, 'git'), `#!/bin/sh\ncase "$*" in *'${refuseHead}'*) echo 'cannot read git state' >&2; exit 1 ;; esac\nexec '${real}' "$@"\n`, { mode: 0o755 });
    extra.PATH = `${bin}:/usr/bin:/bin`;
  }
  const { request, snapshot } = await import('../lib/backlog-state.mjs');
  const previous = process.env.HOME; process.env.HOME = home;
  t.after(() => { process.env.HOME = previous; });
  let observer;
  const start = async () => {
    observer = spawn(process.execPath, ['--import', preload, join(ROOT, 'ops/backlog_observer.mjs')], { env: hermeticEnv({ HOME: home, ...extra }), stdio: 'ignore' });
    for (let i = 0; ; i++) {
      try { await request({ command: 'ping' }, { timeout: 500 }); break; }
      catch (e) { if (i >= 250) throw e; await new Promise(res => setTimeout(res, 20)); }
    }
  };
  const stop = async () => {
    if (observer.exitCode !== null || observer.signalCode !== null) return;
    const ended = new Promise(res => observer.once('exit', res)); observer.kill(); await ended;
  };
  f.beforeRemove(stop); await start();
  return {
    start, stop,
    fresh: () => snapshot(f.main, { fresh: true, reply: 'associations' }),
    tasks: () => snapshot(f.main, { fresh: true }),
    reads: () => readFileSync(log, 'utf8').split('\n').filter(line => line.startsWith('readFile ')).map(line => line.slice(9)),
    count: () => readFileSync(log, 'utf8').split('\n').filter(Boolean).length,
    reset: () => writeFileSync(log, ''),
  };
}
test('a fresh association request does not grow with worktrees times task files', async t => {
  const f = fixture(t);
  for (let i = 2; i < 40; i++) {
    const id = `T-${String(i).padStart(12, '0')}`;
    writeFileSync(join(f.main, 'backlog', `${id.toLowerCase()}.md`), task(id));
  }
  f.git('add', 'backlog'); f.git('commit', '-qm', 'forty task files'); f.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const expected = [[f.main, 'main', []]];
  const add = i => {
    const path = join(f.root, `association-${i}`), branch = `association-${i}`, id = `T-${String(i).padStart(12, '0')}`;
    f.git('worktree', 'add', '-qb', branch, path);
    f.git('-C', path, 'commit', '--allow-empty', '-qm', `work on ${id}`);
    expected.push([path, branch, [id]]);
  };
  add(1);
  const observer = await associationObserver(t, f, { count: true });
  const check = value => {
    assert.equal(value.state, 'fresh');
    assert.deepEqual(value.worktrees.map(w => [w.path, w.branch, w.tasks]), expected);
    assert.ok(value.worktrees.every(w => /^[a-f0-9]{40}$/.test(w.head)));
  };
  check(await observer.fresh()); const two = observer.count();
  assert.equal(two, 0, 'associations read Git metadata only');
  await observer.stop();
  for (let i = 2; i < 8; i++) add(i);
  observer.reset(); await observer.start(); check(await observer.fresh()); const eight = observer.count();
  assert.equal(eight, two, 'task-file reads and stats must not multiply with worktrees');
  observer.reset(); check(await observer.fresh());
  assert.equal(observer.count(), two, 'a warm observer has the same bound');
});
// T-MW22UH220H30: 48 worktrees of the same 64 large tasks, about 8 MB of task text in each, so serialising every
// worktree's rows costs seconds and reading them does not. Neither test writes to the fixture, so both share it.
const many = { cleanups: [] };
after(() => { for (const cleanup of many.cleanups) cleanup(); });
function manyWorktrees() {
  if (many.fixture) return many.fixture;
  const f = fixture({ after: cleanup => many.cleanups.push(cleanup) });
  const body = 'Run `orbit "check" --path C:\\tmp`, then read\tits table.\n'.repeat(2400);
  f.taskBytes = 0;
  for (let i = 0; i < 64; i++) {
    const id = `T-${String(i).padStart(12, '0')}`, text = `---\nid: ${id}\ntitle: Example ${i}\nstatus: TODO\n---\n${body}`;
    writeFileSync(join(f.main, 'backlog', `${id.toLowerCase()}.md`), text); f.taskBytes += text.length;
  }
  f.git('add', 'backlog'); f.git('commit', '-qm', 'large tasks'); f.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  for (let i = 0; i < 47; i++) f.git('worktree', 'add', '-qb', `many-${i}`, join(f.root, `many-${i}`));
  return many.fixture = f;
}
test("a cold reconcile does not read each worktree's unchanged task files", async t => {
  const f = manyWorktrees(), unstaged = join(f.root, 'many-0'), staged = join(f.root, 'many-1');
  const rel = 'backlog/t-aaaaaaaaaaaa.md';
  t.after(() => {
    f.git('-C', unstaged, 'restore', '--', rel);
    f.git('-C', staged, 'restore', '--staged', '--worktree', '--', rel);
  });
  writeFileSync(join(unstaged, rel), task(ID, { status: 'IN_PROGRESS' }));
  writeFileSync(join(staged, rel), task(ID, { status: 'DONE', done: true }));
  f.git('-C', staged, 'add', rel);
  const observer = await associationObserver(t, f, { count: true });
  try {
    const start = performance.now(), value = await observer.tasks(), calls = observer.count();
    const bound = value.worktrees.length * value.landed.length;
    assert.equal(value.state, 'fresh');
    assert.deepEqual(value.observations.map(o => [o.worktree, o.task, o.row.status]).sort(),
      [[unstaged, ID, 'IN_PROGRESS'], [staged, ID, 'DONE']]);
    assert.deepEqual([...new Set(observer.reads())].sort(), [join(unstaged, rel), join(staged, rel)]);
    assert.equal(bound, 48 * 66);
    t.diagnostic(`cold verification took ${Math.round(performance.now() - start)} ms and ${calls} task-file calls`);
    assert.ok(calls < bound, `${calls} task-file calls for ${bound} worktree files`);
  } finally { await observer.stop(); }
});

test('an unreadable worktree index falls back to verifying the task files', async t => {
  const f = fixture(t), desc = await f.desc(), index = new BacklogIndex(null);
  const second = join(f.root, 'second'), file = join(second, 'backlog/t-aaaaaaaaaaaa.md');
  f.git('worktree', 'add', '-qb', 'second', second);
  writeFileSync(f.git('-C', second, 'rev-parse', '--path-format=absolute', '--git-path', 'index'), 'invalid index');
  writeFileSync(file, task(ID, { status: 'IN_PROGRESS' }));
  const fresh = () => index.reconcile(desc, { verify: true, timeout: 5000 });
  const value = await fresh();
  assert.equal(value.state, 'fresh');
  assert.equal(index.stats.reads, 2, 'every task in the affected checkout was read');
  assert.deepEqual(value.observations.map(o => [o.worktree, o.row.status]), [[second, 'IN_PROGRESS']]);
  writeFileSync(file, 'unreadable task');
  await assert.rejects(fresh(), /fresh backlog state unavailable.*no front matter/);
});

test('Git flags and checkout conversions cannot hide different task bytes', async t => {
  const f = fixture(t), desc = await f.desc();
  const file = 'backlog/t-aaaaaaaaaaaa.md', other = 'backlog/t-bbbbbbbbbbbb.md';
  f.git('update-index', '--assume-unchanged', file);
  writeFileSync(f.file, task(ID, { status: 'IN_PROGRESS' }));
  f.git('update-index', '--skip-worktree', other);
  writeFileSync(join(f.main, other), task(OTHER, { status: 'DONE' }));
  const fresh = () => new BacklogIndex(null).reconcile(desc, { verify: true, timeout: 5000 });
  assert.deepEqual((await fresh()).observations.map(o => [o.task, o.row.status]), [[ID, 'IN_PROGRESS'], [OTHER, 'DONE']]);

  f.git('update-index', '--no-assume-unchanged', file);
  f.git('update-index', '--no-skip-worktree', other);
  // A same-size smudge leaves the index clean and the worktree with a different, valid title.
  f.git('config', 'filter.title.smudge', 'sed s/Example/Changed/g');
  writeFileSync(join(f.main, '.gitattributes'), `${file} filter=title\n`);
  rmSync(f.file); f.git('restore', '--worktree', '--', file);
  assert.equal((await fresh()).observations.find(o => o.task === ID).row.title, 'Changed');
});

test('the base source yields to the event loop while it parses', async t => {
  const f = fixture(t), index = new BacklogIndex(null), desc = await f.desc();
  for (let i = 2; i < 300; i++) {
    const id = `T-${String(i).padStart(12, '0')}`;
    writeFileSync(join(f.main, 'backlog', `${id.toLowerCase()}.md`), task(id));
  }
  f.git('add', 'backlog'); f.git('commit', '-qm', '300 base tasks');
  let ticks = 0, timer;
  const tick = () => {
    if (index.stats.parses > 0 && index.stats.parses < 300) ticks++;
    timer = setImmediate(tick);
  };
  const start = performance.now();
  tick();
  try {
    const base = await index.baseSource(desc.common, 'HEAD', f.config, Date.now() + 5000);
    assert.equal(base.rows.length, 300);
    t.diagnostic(`base read and parse took ${Math.round(performance.now() - start)} ms with ${ticks} event-loop turns during parsing`);
    assert.ok(ticks > 0, 'setImmediate ran between parsed tasks');
  } finally { clearImmediate(timer); }
});

// The real observer on an empty index, in its own home. serialised() is the length of every JSON text it has written.
async function manyObserver(t, f, name, { traceWatchers = false, closeLatency = 0, watchFault = null, refuseWatch = null } = {}) {
  const home = join(f.root, name), preload = join(home, 'serialised-seam.mjs'), log = join(home, 'serialised.log');
  mkdirSync(home); writeFileSync(log, '0');
  const trace = join(home, 'watchers.jsonl'); writeFileSync(trace, '');
  writeFileSync(preload, `import fs, { writeFileSync } from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    ${traceWatchers ? `const record = value => fs.appendFileSync(${JSON.stringify(trace)}, JSON.stringify(value) + '\\n');
      const watch = fs.watch;
      fs.watch = function(path, ...args) {
        record({ event: 'attempt', path: String(path) });
        if (path === ${JSON.stringify(refuseWatch)}) throw Object.assign(new Error('EMFILE: fixture watch limit'), { code: 'EMFILE' });
        const watcher = watch.call(this, path, ...args), close = watcher.close;
        const fault = ${JSON.stringify(watchFault)};
        if (fault && String(path) === fault.path) {
          const timer = setInterval(() => {
            if (!fs.existsSync(fault.trigger)) return;
            clearInterval(timer); fs.rmSync(fault.trigger);
            record({ event: 'error', path: String(path) });
            watcher.emit('error', Object.assign(new Error('fixture: watch path is gone'), { code: 'ENOENT' }));
          }, 10);
          watcher.once('close', () => clearInterval(timer));
        }
        record({ event: 'open', path: String(path) });
        watcher.close = function() {
          record({ event: 'closing', path: String(path) });
          const start = performance.now(), result = close.call(this);
          const nativeMs = performance.now() - start;
          // clock-allow: model the reported synchronous FSEvents close cost, not readiness or scheduling.
          if (${closeLatency} > nativeMs) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${closeLatency} - nativeMs);
          record({ event: 'closed', path: String(path), nativeMs, ms: performance.now() - start });
          return result;
        };
        return watcher;
      };
      syncBuiltinESMExports();` : ''}
    const stringify = JSON.stringify; let length = 0;
    JSON.stringify = function(...args) {
      const text = stringify.apply(this, args);
      if (typeof text === 'string') writeFileSync(${JSON.stringify(log)}, String(length += text.length));
      return text;
    };`);
  const { request, snapshot, statePaths } = await import('../lib/backlog-state.mjs');
  const previous = process.env.HOME; process.env.HOME = home;
  const sockets = dirname(statePaths().socket);
  const observer = spawn(process.execPath, ['--import', preload, join(ROOT, 'ops/backlog_observer.mjs')], { env: hermeticEnv({ HOME: home }), stdio: 'ignore' });
  t.after(async () => {
    try {
      if (observer.exitCode === null && observer.signalCode === null) {
        const ended = new Promise(res => observer.once('exit', (code, signal) => res({ code, signal })));
        const kill = setTimeout(() => observer.kill('SIGKILL'), 5000);
        observer.kill('SIGTERM'); const exit = await ended; clearTimeout(kill);
        assert.deepEqual(exit, { code: 0, signal: null }, 'the observer must stop gracefully within 5000 ms');
      }
    } finally { process.env.HOME = previous; rmSync(sockets, { recursive: true, force: true }); }
  });
  for (let i = 0; ; i++) {
    try { await request({ command: 'ping' }, { timeout: 500 }); break; }
    catch (e) { if (i >= 250) throw e; await new Promise(res => setTimeout(res, 20)); }
  }
  return { observer, request, snapshot, paths: statePaths(), trace: () => readFileSync(trace, 'utf8').split('\n').slice(0, -1).filter(Boolean).map(JSON.parse), serialised: () => Number(readFileSync(log, 'utf8')) };
}
test('manyObserver trace reader ignores an unterminated trailing JSONL fragment', async t => {
  const cleanups = [], f = fixture({ after: cleanup => cleanups.push(cleanup) });
  const name = 'partial-trace-home', o = await manyObserver(t, f, name);
  t.after(() => { for (const cleanup of cleanups) cleanup(); });
  const trace = join(f.root, name, 'watchers.jsonl');
  assert.deepEqual(o.trace(), []);
  writeFileSync(trace, '{"event":"op');
  assert.deepEqual(o.trace(), []);
  writeFileSync(trace, '{"event":"open"}\n\n{"event":"clo');
  assert.deepEqual(o.trace(), [{ event: 'open' }]);
  writeFileSync(trace, '{"event":"open"}\n\n{"event":"closed"}');
  assert.deepEqual(o.trace(), [{ event: 'open' }], 'even valid JSON waits for its terminating newline');
  writeFileSync(trace, '{"event":"open"}\n\n{"event":"closed"}\n');
  assert.deepEqual(o.trace(), [{ event: 'open' }, { event: 'closed' }]);
  writeFileSync(trace, '{"event":}\n');
  assert.throws(() => o.trace(), SyntaxError, 'malformed complete lines must still fail');
});
test('a fresh reconcile on many worktrees stays inside its deadline', async t => {
  const f = manyWorktrees(), o = await manyObserver(t, f, 'deadline-home');
  const start = performance.now(), value = await o.snapshot(f.main, { fresh: true }), elapsed = performance.now() - start;
  assert.equal(value.state, 'fresh'); assert.equal(value.owner.pid, o.observer.pid);
  assert.equal(value.worktrees.length, 48); assert.equal(value.landed.length, 66); assert.deepEqual(value.observations, []);
  // What keeps it inside five seconds on any machine: it serialises the tasks a few times over (the generation it
  // stores, the parsed records, this reply), never once for each worktree. The bound is a quarter of the worktrees.
  const serialised = o.serialised();
  t.diagnostic(`fresh reconcile of 48 worktrees from an empty index: ${Math.round(elapsed)} ms, serialising ${(serialised / f.taskBytes).toFixed(1)} times one worktree's task text`);
  assert.ok(serialised < 12 * f.taskBytes, `the observer serialised ${serialised} characters, ${(serialised / f.taskBytes).toFixed(1)} times one worktree's ${f.taskBytes} of task text`);
});
test('a ping stays quick during a fresh reconcile on many worktrees', async t => {
  const f = manyWorktrees(), o = await manyObserver(t, f, 'ping-home');
  // One task of the reply, so this process has nothing to parse while it times the pings.
  let settled = false;
  const reconcile = o.snapshot(f.main, { fresh: true, task: ID }).finally(() => { settled = true; });
  reconcile.catch(() => {});
  const times = [];
  while (!settled) {
    const start = performance.now(), reply = await o.request({ command: 'ping' }, { timeout: 20000 });
    times.push(performance.now() - start);
    assert.equal(reply.owner.pid, o.observer.pid);
    await new Promise(res => setTimeout(res, 10));
  }
  assert.equal((await reconcile).state, 'fresh');
  // A stall is one synchronous step of the reconcile: it lasted seconds when that step serialised every worktree's
  // rows, and lasts as long as storing one generation otherwise. The bound is three times what a loaded machine measured.
  const slowest = Math.max(...times);
  t.diagnostic(`${times.length} pings during a fresh reconcile of 48 worktrees: slowest ${Math.round(slowest)} ms`);
  assert.ok(slowest < 1500, `a ping took ${Math.round(slowest)} ms during a fresh reconcile (${times.length} pings)`);
});
// The native backend case can pass before the fix on Linux and on unloaded/newer macOS runtimes.
// Also model the reported 400 ms synchronous backend cost, while retaining real fs.watch handles and events.
test('the observer leaves promptly however many watchers it holds', async t => {
  for (const closeLatency of [0, 400]) await t.test(`close latency ${closeLatency} ms`, async t => {
    const f = manyWorktrees(), o = await manyObserver(t, f, `watcher-home-${closeLatency}`, { traceWatchers: true, closeLatency });
    const value = await o.snapshot(f.main, { fresh: true, task: ID });
    assert.equal(value.state, 'fresh'); assert.equal(value.worktrees.length, 48);
    // Atomic task saves replace eight real watchers together without changing task records or their contents.
    const paths = Array.from({ length: 8 }, (_, i) => join(f.root, `many-${i}`, 'backlog'));
    const save = path => {
      const file = join(path, 't-aaaaaaaaaaaa.md'); writeFileSync(`${file}.tmp`, readFileSync(file)); renameSync(`${file}.tmp`, file);
    };
    const deadline = performance.now() + 15000, times = [];
    // Retry the atomic save until each backend has delivered a rename; FSEvents can coalesce its initial batch.
    while (!paths.every(path => o.trace().filter(e => e.event === 'open' && e.path === path).length >= 2)) {
      for (const path of paths) if (!o.trace().some(e => e.event === 'closing' && e.path === path)) save(path);
      const start = performance.now(), reply = await o.request({ command: 'ping' }, { timeout: 20000 });
      times.push(performance.now() - start); assert.equal(reply.owner.pid, o.observer.pid);
      assert.ok(performance.now() < deadline, 'renamed watchers were not replaced');
      await new Promise(res => setTimeout(res, 10));
    }
    const closeTimes = o.trace().filter(e => e.event === 'closed').map(e => Math.round(e.nativeMs));
    const exitBound = 5000, start = performance.now();
    const ended = new Promise(res => o.observer.once('exit', (code, signal) => res({ code, signal })));
    const kill = setTimeout(() => o.observer.kill('SIGKILL'), exitBound);
    o.observer.kill('SIGTERM');
    const exit = await ended, elapsed = performance.now() - start; clearTimeout(kill);
    t.diagnostic(`48 worktrees: slowest rename ping ${Math.round(Math.max(...times))} ms; native close() alone [${closeTimes}] ms (modeled minimum ${closeLatency} ms); SIGTERM exit ${Math.round(elapsed)} ms`);
    assert.deepEqual(exit, { code: 0, signal: null }, `SIGTERM must finish within ${exitBound} ms`);
    assert.ok(elapsed < exitBound, `SIGTERM took ${Math.round(elapsed)} ms (bound ${exitBound} ms)`);
    assert.equal(existsSync(o.paths.socket), false, 'shutdown removes the socket');
    assert.equal(existsSync(o.paths.lock), false, 'shutdown releases the owner lock');
    assert.ok(Math.max(...times) < 1500, `a ping during watcher replacement took ${Math.round(Math.max(...times))} ms (bound 1500 ms)`);
  });
});
test('a lost watcher path is retried, reports its error, and recovers when restored', async t => {
  const cleanups = [], f = fixture({ after: cleanup => cleanups.push(cleanup) }), second = join(f.root, 'second');
  f.git('worktree', 'add', '-qb', 'second', second);
  const path = join(second, '.orbit'), held = `${path}-held`, trigger = join(second, 'watch-fault');
  const o = await manyObserver(t, f, 'missing-watcher-home', { traceWatchers: true, watchFault: { path, trigger } });
  t.after(() => { for (const cleanup of cleanups) cleanup(); });
  assert.equal((await o.snapshot(f.main, { fresh: true, task: ID })).state, 'fresh');
  // A native error after the watched directory disappears; retries of the real watch fail with ENOENT.
  renameSync(path, held); writeFileSync(trigger, 'fail');
  const deadline = performance.now() + 10000;
  while (!o.trace().some(e => e.event === 'error' && e.path === path)) {
    assert.ok(performance.now() < deadline, 'the watcher error was not delivered');
    await new Promise(res => setTimeout(res, 10));
  }
  let value;
  do {
    value = await o.snapshot(f.main, { task: ID });
    if (value.state === 'stale' && value.watchErrors[path]) break;
    assert.ok(performance.now() < deadline, 'the watcher error was not published');
    await new Promise(res => setTimeout(res, 10));
  } while (true);
  assert.equal(value.watchErrors[path], 'fixture: watch path is gone');
  const attempts = () => o.trace().filter(e => e.event === 'attempt' && e.path === path).length;
  const before = attempts();
  await assert.rejects(o.snapshot(f.main, { fresh: true, task: ID }), /cannot watch.*fixture: watch path is gone/);
  assert.ok(attempts() > before, 'a missing path must still be retried');
  renameSync(held, path);
  const recovered = await o.snapshot(f.main, { fresh: true, task: ID });
  assert.equal(recovered.state, 'fresh'); assert.equal(recovered.watchErrors[path], undefined);
  assert.ok(o.trace().filter(e => e.event === 'open' && e.path === path).length >= 2, 'the restored path is watched again');
});
test('a watch error for a path no longer watched is dropped', async t => {
  const cleanups = [], f = fixture({ after: cleanup => cleanups.push(cleanup) }), second = join(f.root, 'second');
  f.git('worktree', 'add', '-qb', 'second', second);
  const path = join(second, 'backlog');
  const o = await manyObserver(t, f, 'watch-error-home', { traceWatchers: true, refuseWatch: path });
  t.after(() => { for (const cleanup of cleanups) cleanup(); });
  const fresh = () => o.snapshot(f.main, { fresh: true });
  const status = () => o.snapshot(f.main, { command: 'status' });
  await assert.rejects(fresh(), e => e.message.includes(`cannot watch ${path} (EMFILE: fixture watch limit)`));
  assert.equal((await status()).watchErrors[path], 'EMFILE: fixture watch limit');
  f.git('worktree', 'remove', second);
  const value = await fresh();
  assert.equal(value.state, 'fresh');
  assert.equal(value.owner.pid, o.observer.pid);
  assert.deepEqual((await status()).watchErrors, {});
});
test('a fresh association request still refuses when a worktree cannot be read', async t => {
  const f = fixture(t), second = join(f.root, 'unreadable');
  f.git('worktree', 'add', '-qb', 'second', second);
  f.git('-C', second, 'commit', '--allow-empty', '-qm', `work on ${ID}`);
  const head = f.git('-C', second, 'rev-parse', 'HEAD');
  const observer = await associationObserver(t, f, { refuseHead: head });
  await assert.rejects(observer.fresh(), error => {
    assert.ok(error.message.includes(second), `refusal must name the worktree: ${error.message}`);
    assert.match(error.message, /cannot read git state/);
    return true;
  });
});
test('fresh associations refuse damaged Git metadata even after caching the holds', async t => {
  const f = fixture(t), second = join(f.root, 'second'), index = new BacklogIndex(null), desc = await f.desc();
  f.git('worktree', 'add', '-qb', 'second', second);
  f.git('-C', second, 'commit', '--allow-empty', '-qm', `work on ${ID}`);
  f.git('-C', second, 'checkout', '--detach');
  assert.deepEqual((await index.freshAssociations(desc)).worktrees.find(w => w.path === second).tasks, [ID]);
  const dotgit = join(second, '.git'), original = readFileSync(dotgit, 'utf8');
  writeFileSync(dotgit, 'broken metadata');
  await assert.rejects(index.freshAssociations(desc), e => e.message.includes(second) && /invalid .git file/.test(e.message));
  writeFileSync(dotgit, original);
  const head = join(original.trim().slice(8), 'HEAD'), revision = readFileSync(head, 'utf8');
  writeFileSync(head, '0'.repeat(40) + '\n');
  await assert.rejects(index.freshAssociations(desc), e => e.message.includes(second) && /cannot read Git state/.test(e.message));
  writeFileSync(head, revision);
  assert.deepEqual((await index.freshAssociations(desc)).worktrees.find(w => w.path === second).tasks, [ID]);
  assert.equal(index.snapshots.size, 0, 'Git verification never publishes a verified task snapshot');
});
test('fresh associations refuse Git state changing during collection and bound Git work', async t => {
  const f = fixture(t), second = join(f.root, 'second'), desc = await f.desc();
  f.git('worktree', 'add', '-qb', 'second', second);
  const index = new BacklogIndex(null), command = index.command.bind(index);
  index.command = async (common, args, options) => {
    const result = await command(common, args, options);
    if (args[0] === 'for-each-ref') f.git('-C', second, 'commit', '--allow-empty', '-qm', `work on ${ID}`);
    return result;
  };
  await assert.rejects(index.freshAssociations(desc), /Git source changed during fresh verification/);
  let clock = 0;
  const bounded = new BacklogIndex(null, { now: () => clock }), run = bounded.command.bind(bounded);
  bounded.command = async (...args) => { const result = await run(...args); clock += 6000; return result; };
  await assert.rejects(bounded.freshAssociations(desc), /fresh association deadline exceeded/);
});
test('associations still reads an observer from before the narrow reply', async t => {
  const f = fixture(t), home = join(f.root, 'home'); mkdirSync(home);
  const { createServer } = await import('node:net'), { statePaths } = await import('../lib/backlog-state.mjs');
  const previous = process.env.HOME; process.env.HOME = home;
  t.after(() => { process.env.HOME = previous; });
  const seen = [], server = createServer(socket => {
    socket.on('error', () => {});
    socket.once('data', chunk => {
      const m = JSON.parse(String(chunk).split('\n')[0]); seen.push(m);
      // Such an observer ignores a field it does not know and sends everything.
      socket.write(JSON.stringify(m.command === 'ping' ? { owner: {} } : { state: 'fresh', landed: [{ id: ID }], ledger: { rows: [] }, observations: [], worktrees: [{ path: f.main, branch: 'main', tasks: [] }, { path: '/elsewhere/wt', branch: 'task', tasks: [ID] }], branches: ['main', 'task'] }) + '\n');
    });
  });
  const { socket } = statePaths();
  await new Promise(res => server.listen(socket, res));
  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise(res => server.close(res));
    rmdirSync(dirname(socket));
  });
  assert.equal(await associationsOutput(f.main, hermeticEnv({ HOME: home })), `WT\t/elsewhere/wt\ttask\t${ID}\nBR\tmain\nBR\ttask\n`);
  assert.equal(seen.at(-1).reply, 'associations');
});
