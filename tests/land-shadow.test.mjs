import { spendingGovernor } from '../ops/land.mjs';
// `orbit land --shadow` (ops/land.mjs, docs/LAND.md): the decisions as pure functions over rows in `gh pr list`'s shape,
// then the command as a child process on a scratch project with a bare origin and a fake gh. Git is real throughout, so
// the lease's compare-and-set and the merge-tree builds are the real ones; only GitHub's API is stood in for.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { project } from './helpers/backlog-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { BARRIER_FILES, LEASE_REF, LEASE_TTL_MS, MAX_WAIT_MS, compose, gitIn, landOrder, leaseVerdict, parseLand, pinOf, readLease, renewLease, triage, writeLease } from '../ops/land.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LAND = join(ROOT, 'ops', 'land.mjs');
const STUB = join(ROOT, 'tests', 'fixtures', 'land', 'gh-stub.mjs');
const GREEN = [{ name: 'ci-ok', status: 'COMPLETED', conclusion: 'SUCCESS' }];
const A = 'a'.repeat(40), B = 'b'.repeat(40);
const MINUTE = 60_000;
const ago = (minutes) => new Date(Date.now() - minutes * MINUTE).toISOString();
const pinComment = (sha, at = ago(1), plan) => ({ body: `ready-to-land: ${sha}${plan == null ? '' : ` plan=${plan}`}`, createdAt: at });
const row = (over = {}) => ({ number: 1, headRefOid: A, isDraft: false, statusCheckRollup: GREEN, comments: [pinComment(A)], ...over });

// ── the decisions ──

test('pinOf takes the newest pin, reads its plan position and ignores prose that only mentions one', () => {
  assert.equal(pinOf([{ body: 'waiting for ready-to-land: soon', createdAt: ago(1) }]), null);
  const at = ago(1);
  assert.deepEqual(pinOf([pinComment(A, ago(9), 7), pinComment(B, at, 2), { body: 'looks fine', createdAt: ago(0) }]), { sha: B, plan: 2, at });
});

test('triage drops a pull request whose head moved after its pin, and names both SHAs', () => {
  const { ready, dropped } = triage([row({ headRefOid: B })]);
  assert.deepEqual(ready, []);
  assert.deepEqual(dropped, [{ number: 1, reason: 'head-moved', pinned_sha: A, head_sha: B }]);
});

test('triage keeps only a pinned, non-draft pull request with a green ci-ok', () => {
  const { ready, skipped } = triage([
    row({ number: 1 }),
    row({ number: 2, comments: [] }),
    row({ number: 3, isDraft: true }),
    row({ number: 4, statusCheckRollup: [{ name: 'ci-ok', status: 'COMPLETED', conclusion: 'FAILURE' }] }),
    row({ number: 5, statusCheckRollup: [{ name: 'ci-ok', status: 'IN_PROGRESS', conclusion: '' }] }),
    row({ number: 6, statusCheckRollup: [{ name: 'lint', status: 'COMPLETED', conclusion: 'SUCCESS' }] }),
  ]);
  assert.deepEqual(ready.map((r) => r.number), [1]);
  assert.deepEqual(skipped, [
    { number: 2, reason: 'unpinned' }, { number: 3, reason: 'draft' }, { number: 4, reason: 'ci-ok failure' },
    { number: 5, reason: 'ci-ok pending' }, { number: 6, reason: 'ci-ok missing' },
  ]);
});

test('triage reads a head whose newest ci-ok run passed as ready, although an older run on it failed', () => {
  // The shape of #1233, #1239 and #1243 on 2026-11-10: GitHub keeps the superseded run's failed check in the rollup.
  const run = (id, conclusion, startedAt) => ({ __typename: 'CheckRun', name: 'ci-ok', status: 'COMPLETED', conclusion, startedAt,
    detailsUrl: `https://github.com/example/orbit/actions/runs/${id}/job/${id}1` });
  const { ready, skipped } = triage([
    row({ number: 1, statusCheckRollup: [run(42764789781, 'FAILURE', '2026-11-10T10:04:19Z'), run(42798261611, 'SUCCESS', '2026-11-10T10:33:20Z')] }),
    row({ number: 2, statusCheckRollup: [run(42764789781, 'SUCCESS', '2026-11-10T10:04:19Z'), run(42798261611, 'FAILURE', '2026-11-10T10:33:20Z')] }),
  ]);
  assert.deepEqual(ready.map((r) => r.number), [1]);
  assert.deepEqual(skipped, [{ number: 2, reason: 'ci-ok failure' }]);
});

test('triage refuses output that is not a list of pull requests rather than reading it as an empty queue', () => {
  assert.throws(() => triage({ message: 'Bad credentials' }), /list of pull requests/);
  assert.throws(() => triage([{ number: 'one' }]), /invalid pull request row/);
});

test('landOrder is plan order, then age, with unplanned pull requests after planned ones', () => {
  const ready = [
    { number: 1, plan: null, pinned_at: ago(50) },
    { number: 2, plan: 5, pinned_at: ago(1) },
    { number: 3, plan: 1, pinned_at: ago(2) },
    { number: 4, plan: 5, pinned_at: ago(9) },
    { number: 5, plan: null, pinned_at: ago(60) },
  ];
  assert.deepEqual(landOrder(ready).map((r) => r.number), [3, 4, 2, 5, 1]);
});

const cand = (number, minutes, barrier = false, backlogOnly = false) => ({ number, pinned_at: ago(minutes), barrier, backlogOnly });

test('compose waits under the size until the oldest has waited the maximum, then sends whatever is ready, even one', () => {
  const now = Date.now();
  const waiting = compose([cand(1, 19), cand(2, 1)], { size: 3, now });
  assert.equal(waiting.reason, 'waiting');
  assert.deepEqual(waiting.queue, []);
  assert.ok(waiting.wait_ms > 0 && waiting.wait_ms <= MINUTE + 1000, `wait ${waiting.wait_ms}`);
  const expired = compose([cand(1, 21)], { size: 3, now });
  assert.equal(expired.reason, 'max-wait');
  assert.deepEqual(expired.queue.map((c) => c.number), [1]);
});

test('compose sends a full batch without waiting, and a barrier alone: at once at the head, later when behind', () => {
  assert.deepEqual(compose([cand(1, 1), cand(2, 1), cand(3, 1)], { size: 3 }).queue.map((c) => c.number), [1, 2, 3]);
  const head = compose([cand(1, 1, true), cand(2, 1), cand(3, 1)], { size: 2 });
  assert.deepEqual([head.reason, head.queue.map((c) => c.number)], ['barrier', [1]]);
  const behind = compose([cand(1, 2), cand(2, 1, true), cand(3, 1), cand(4, 1)], { size: 3 });
  assert.deepEqual([behind.reason, behind.queue.map((c) => c.number)], ['full', [1, 3, 4]]);
  // The wait has expired with a barrier behind: what is ready goes, and the barrier still does not join it.
  assert.deepEqual(compose([cand(1, 30), cand(2, 25, true)], { size: 3 }).queue.map((c) => c.number), [1]);
});

test('compose builds backlog-only pull requests at once, alone when the others would wait, and with the rest when a batch goes anyway', () => {
  const nums = (r) => [r.reason, r.queue.map((c) => c.number)];
  const now = Date.now();
  // Every one is backlog-only: a batch now, though under the size and young, and more than the size still all offered.
  assert.deepEqual(nums(compose([cand(1, 1, false, true)], { size: 3, now })), ['backlog-only', [1]]);
  assert.deepEqual(nums(compose([1, 2, 3, 4].map((n) => cand(n, 1, false, true)), { size: 3, now })), ['backlog-only', [1, 2, 3, 4]]);
  // A mix that would wait: the backlog-only ones go alone, in order, and the runtime one keeps waiting.
  // A mix that builds now is one batch: full, or the oldest at the maximum wait.
  assert.deepEqual(nums(compose([cand(1, 2), cand(2, 1, false, true)], { size: 3, now })), ['backlog-only', [2]]);
  assert.deepEqual(nums(compose([cand(1, 2), cand(2, 1, false, true), cand(3, 1), cand(4, 1)], { size: 3, now })), ['full', [1, 2, 3, 4]]);
  assert.deepEqual(nums(compose([cand(1, 21), cand(2, 1, false, true)], { size: 3, now })), ['max-wait', [1, 2]]);
  // A barrier at the head still goes alone; behind a backlog-only one it never joins.
  assert.deepEqual(nums(compose([cand(1, 1, true), cand(2, 1, false, true)], { size: 3, now })), ['barrier', [1]]);
  assert.deepEqual(nums(compose([cand(1, 2, false, true), cand(2, 1, true)], { size: 3, now })), ['backlog-only', [1]]);
});

test('compose with direct never waits: one alone goes direct, unless backlog-only; two or more go at once under the barrier rule', () => {
  const nums = (r) => [r.reason, r.queue.map((c) => c.number)];
  const now = Date.now(), direct = true;
  assert.deepEqual(nums(compose([cand(1, 1)], { size: 3, now, direct })), ['direct', [1]]);
  assert.deepEqual(nums(compose([cand(1, 1, true)], { size: 3, now, direct })), ['direct', [1]], 'a lone barrier has nothing to fight');
  assert.deepEqual(nums(compose([cand(1, 1, false, true)], { size: 3, now, direct })), ['backlog-only', [1]]);
  assert.deepEqual(nums(compose([cand(1, 2), cand(2, 1)], { size: 3, now, direct })), ['queue', [1, 2]]);
  assert.deepEqual(nums(compose([cand(1, 2), cand(2, 1, false, true)], { size: 3, now, direct })), ['queue', [1, 2]]);
  assert.deepEqual(nums(compose([cand(1, 1), cand(2, 1), cand(3, 1)], { size: 3, now, direct })), ['full', [1, 2, 3]]);
  assert.deepEqual(nums(compose([cand(1, 2, true), cand(2, 1)], { size: 3, now, direct })), ['barrier', [1]]);
  assert.deepEqual(nums(compose([cand(1, 2), cand(2, 1, true)], { size: 3, now, direct })), ['queue', [1]]);
  // Off, the same queue waits as before.
  assert.equal(compose([cand(1, 2), cand(2, 1)], { size: 3, now }).reason, 'waiting');
});

test('leaseVerdict is free with no ref, held until its expiry, and held when unreadable so nothing steals it', () => {
  const now = Date.now();
  assert.equal(leaseVerdict({ sha: null, body: null }, now), 'free');
  assert.equal(leaseVerdict({ sha: A, body: { expires: new Date(now + 1).toISOString() } }, now), 'held');
  assert.equal(leaseVerdict({ sha: A, body: { expires: new Date(now).toISOString() } }, now), 'expired');
  assert.equal(leaseVerdict({ sha: A, body: null }, now), 'held');
});

test('parseLand refuses a size outside the bounds, and starts at 3', () => {
  assert.equal(parseLand([]).shadow, false);
  assert.equal(parseLand(['--shadow']).shadow, true);
  assert.equal(parseLand(['--shadow']).size, 3);
  assert.equal(parseLand(['--shadow', '--size', '1']).size, 1);
  assert.equal(parseLand(['--shadow', '--size', '6']).size, 6);
  for (const size of ['0', '7', '2.5', 'three']) assert.match(parseLand(['--shadow', '--size', size]).error, /whole number from 1 to 6/);
});

// ── the command, on a scratch repository ──

/** A scratch project with a bare origin and a fake gh. `pr(...)` pushes a branch, makes refs/pull/<n>/head and lists it. */
function landProject(t) {
  const p = project(t);
  const stub = join(p.base, 'land-stub'), bin = join(stub, 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(STUB)} "$@"\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  const trunk = p.config.branches.base;
  const origin = join(p.base, 'origin.git');
  const state = join(p.base, 'state');
  const env = { ...withoutOrbitEnv(p.env), PATH: `${bin}${delimiter}${p.env.PATH}`, LAND_STUB: stub, ORBIT_STATE_DIR: state };
  const rows = [];
  const save = () => writeFileSync(join(stub, 'prs.json'), JSON.stringify(rows));
  const originRefs = () => spawnExited('git', ['-C', origin, 'for-each-ref', '--format=%(refname) %(objectname)'], { env: p.env, encoding: 'utf8' }).stdout.trim().split('\n').sort();
  const landing = join(state, 'land');
  return { ...p, stub, trunk, origin, env, state, landing, originRefs,
    /** Commit files on a new branch from the trunk's tip, push it, and list it as a labelled, pinned, green pull request. */
    pr(number, files, over = {}) {
      const branch = `pr-${number}`;
      p.git('-C', p.main, 'switch', '-q', '-c', branch, trunk);
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(join(p.main, name, '..'), { recursive: true });
        writeFileSync(join(p.main, name), text);
        p.git('-C', p.main, 'add', name);
      }
      p.git('-C', p.main, 'commit', '-q', '-m', `change ${number}`);
      const sha = spawnExited('git', ['-C', p.main, 'rev-parse', 'HEAD'], { env: p.env, encoding: 'utf8' }).stdout.trim();
      p.git('-C', p.main, 'push', '-q', 'origin', `${branch}:refs/pull/${number}/head`);
      p.git('-C', p.main, 'switch', '-q', trunk);
      p.git('-C', p.main, 'branch', '-q', '-D', branch);
      rows.push({ number, baseRefName: trunk, labels: ['ready-to-land'], headRefOid: sha, isDraft: false, statusCheckRollup: GREEN, comments: [pinComment(sha, over.at ?? ago(1), over.plan)], ...over.row });
      save();
      return sha;
    },
    head: () => spawnExited('git', ['-C', origin, 'rev-parse', `refs/heads/${trunk}`], { env: p.env, encoding: 'utf8' }).stdout.trim(),
    land: (args = [], extra = {}, cwd = p.main) => spawnExited(process.execPath, [LAND, '--shadow', ...args], { cwd, env: { ...env, ...extra }, encoding: 'utf8', timeout: 60_000 }),
    start(args = [], extra = {}) {
      const child = spawn(process.execPath, [LAND, '--shadow', ...args], { cwd: p.main, env: { ...env, ORBIT_LAND_TICK_SECONDS: '0.1', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      child.stdout.on('data', (d) => { stdout += d; });
      child.stderr.on('data', (d) => { stderr += d; });
      const late = setTimeout(() => child.kill('SIGKILL'), 60_000);
      const done = new Promise((resolve) => child.on('close', (status, signal) => { clearTimeout(late); resolve({ status, signal, stdout, stderr }); }));
      return { child, done };
    },
    records() {
      let names;
      try { names = readdirSync(landing); } catch { return []; }
      return names.filter((f) => /^b-.*\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(landing, f), 'utf8')));
    },
    log(event) {
      let text;
      try { text = readFileSync(join(landing, 'log.jsonl'), 'utf8'); } catch { return []; }
      return text.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => !event || e.event === event);
    },
    /** One file at a commit. */
    show: (sha, file) => spawnExited('git', ['-C', p.main, 'show', `${sha}:${file}`], { env: p.env, encoding: 'utf8' }),
    gitRun: (...args) => spawnExited('git', ['-C', p.main, ...args], { env: p.env, encoding: 'utf8' }),
  };
}

const pushNothing = (p, before) => {
  assert.deepEqual(p.originRefs(), before, 'origin has the same refs and SHAs as before: nothing pushed, the lease released');
  assert.equal(existsSync(join(p.stub, 'gh-writes')), false, 'no comment, label or other write through gh');
};

test('a run builds a batch tip on the base in plan order then age, writes its record and pushes nothing', (t) => {
  const p = landProject(t);
  const later = p.pr(1, { 'a.txt': 'a\n' }, { at: ago(5) });
  const earlier = p.pr(2, { 'b.txt': 'b\n' }, { at: ago(9) });
  const planned = p.pr(3, { 'c.txt': 'c\n' }, { at: ago(1), plan: 1 });
  const tipBefore = p.head(), refsBefore = p.originRefs(), statusBefore = p.gitRun('status', '--porcelain').stdout;

  const r = p.land(['--once', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const [record] = p.records();
  assert.equal(p.records().length, 1);
  assert.deepEqual(record.prs.map((x) => [x.number, x.head_sha]), [[3, planned], [2, earlier], [1, later]]);
  assert.equal(record.base_sha, tipBefore);
  assert.equal(record.mode, 'shadow');
  assert.equal(record.reason, 'full');
  assert.deepEqual(record.handed_back, []);
  assert.deepEqual(JSON.parse(r.stdout).prs, [3, 2, 1]);
  assert.equal(JSON.parse(r.stdout).batch, record.id);
  assert.ok(existsSync(join(p.landing, `${record.id}.json`)));

  // The tip is real: the base's descendant, each merge on the one before, holding every pull request's change.
  assert.equal(p.gitRun('merge-base', '--is-ancestor', tipBefore, record.tip_sha).status, 0);
  for (const [file, text] of [['a.txt', 'a\n'], ['b.txt', 'b\n'], ['c.txt', 'c\n']]) assert.equal(p.show(record.tip_sha, file).stdout, text);
  assert.equal(p.gitRun('rev-parse', `${record.tip_sha}^2`).stdout.trim(), later, 'the last merge is the last in order');
  pushNothing(p, refsBefore);
  // Its checkout and its shared fetch state were left alone.
  assert.equal(existsSync(join(p.main, '.git', 'FETCH_HEAD')), false);
  assert.equal(p.gitRun('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim(), p.trunk);
  assert.equal(p.gitRun('status', '--porcelain').stdout, statusBefore);
});

test('an unchanged queue is one batch: a second tick builds the same SHA and keeps the first record', (t) => {
  const p = landProject(t);
  p.pr(1, { 'a.txt': 'a\n' }, { at: ago(30) });
  const one = JSON.parse(p.land(['--once', '--json']).stdout);
  const [first] = p.records();
  const two = JSON.parse(p.land(['--once', '--json']).stdout);
  assert.equal(two.tip_sha, one.tip_sha);
  assert.deepEqual(p.records(), [first]);
});

test('a conflicting pull request is handed back with the exact tip SHA, and the rest of the batch goes on', (t) => {
  const p = landProject(t);
  const one = p.pr(1, { 'same.txt': 'one\n' }, { at: ago(9) });
  const two = p.pr(2, { 'same.txt': 'two\n' }, { at: ago(8) });
  const three = p.pr(3, { 'c.txt': 'c\n' }, { at: ago(7) });
  const before = p.originRefs();

  const r = p.land(['--once', '--size', '2']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /handed back #2/);
  const [record] = p.records();
  assert.deepEqual(record.prs.map((x) => x.head_sha), [one, three]);
  assert.equal(record.handed_back.length, 1);
  const [back] = record.handed_back;
  assert.deepEqual([back.number, back.head_sha, back.files], [2, two, ['same.txt']]);
  // The exact tip: the merge of #1 on the base, the one #2 would not merge on; merging there really does conflict.
  assert.equal(p.gitRun('rev-parse', `${back.tip_sha}^2`).stdout.trim(), one);
  assert.equal(p.gitRun('rev-parse', `${back.tip_sha}^1`).stdout.trim(), record.base_sha);
  assert.equal(p.gitRun('merge-tree', '--write-tree', back.tip_sha, two).status, 1);
  assert.notEqual(record.tip_sha, back.tip_sha, 'the batch went on past the conflict');
  pushNothing(p, before);
});

test('a pull request that conflicts with the base itself is handed back at the base, in a record with no batch', (t) => {
  const p = landProject(t);
  const two = p.pr(2, { 'same.txt': 'two\n' }, { at: ago(30) });
  p.git('-C', p.main, 'switch', '-q', p.trunk);
  writeFileSync(join(p.main, 'same.txt'), 'base\n');
  p.git('-C', p.main, 'add', 'same.txt'); p.git('-C', p.main, 'commit', '-q', '-m', 'the base moves'); p.git('-C', p.main, 'push', '-q', 'origin', p.trunk);
  assert.equal(p.land(['--once']).status, 0);
  const [record] = p.records();
  assert.deepEqual(record.prs, []);
  assert.equal(record.tip_sha, record.base_sha);
  assert.deepEqual(record.handed_back.map((b) => [b.number, b.head_sha, b.tip_sha]), [[2, two, record.base_sha]]);
});

test('a pull request whose head moved is dropped, and no batch forms around it', (t) => {
  const p = landProject(t);
  const moved = p.pr(1, { 'a.txt': 'a\n' }, { at: ago(40), row: { headRefOid: B } });
  const r = p.land(['--once', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const tick = JSON.parse(r.stdout);
  assert.deepEqual(tick.dropped, [{ number: 1, reason: 'head-moved', pinned_sha: moved, head_sha: B }]);
  assert.deepEqual(p.records(), []);
});

test('a dropped or skipped pull request is named on the record of the batch that went without it', (t) => {
  const p = landProject(t);
  p.pr(1, { 'a.txt': 'a\n' }, { at: ago(40) });
  const moved = p.pr(2, { 'b.txt': 'b\n' }, { at: ago(40), row: { headRefOid: B } });
  p.pr(3, { 'c.txt': 'c\n' }, { at: ago(40), row: { statusCheckRollup: [{ name: 'ci-ok', status: 'COMPLETED', conclusion: 'FAILURE' }] } });
  assert.equal(p.land(['--once']).status, 0);
  const [record] = p.records();
  assert.deepEqual(record.prs.map((x) => x.number), [1]);
  assert.deepEqual(record.dropped, [{ number: 2, reason: 'head-moved', pinned_sha: moved, head_sha: B }]);
  assert.deepEqual(record.skipped, [{ number: 3, reason: 'ci-ok failure' }]);
});

test('under the size, a run waits and records nothing until twenty minutes have passed, then sends what is ready', (t) => {
  const p = landProject(t);
  p.pr(1, { 'a.txt': 'a\n' }, { at: ago(5) });
  const r = p.land(['--once', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const tick = JSON.parse(r.stdout);
  assert.equal(tick.reason, 'waiting');
  assert.ok(tick.wait_ms > 14 * MINUTE && tick.wait_ms <= 15 * MINUTE, `wait ${tick.wait_ms}`);
  assert.deepEqual(p.records(), []);

  const q = landProject(t);
  q.pr(1, { 'a.txt': 'a\n' }, { at: ago(21) });
  assert.equal(q.land(['--once']).status, 0);
  const [record] = q.records();
  assert.equal(record.reason, 'max-wait');
  assert.deepEqual(record.prs.map((x) => x.number), [1]);
});

test('the batch stops at its size, and what did not fit is named for the next one', (t) => {
  const p = landProject(t);
  for (let n = 1; n <= 8; n++) p.pr(n, { [`f${n}.txt`]: `${n}\n` }, { at: ago(20 - n) });
  assert.equal(p.land(['--once']).status, 0);
  const [start] = p.records();
  assert.deepEqual(start.prs.map((x) => x.number), [1, 2, 3], 'it starts at 3');
  assert.deepEqual(start.left, [4, 5, 6, 7, 8]);
  assert.equal(p.land(['--once', '--size', '6']).status, 0);
  const wide = p.records().find((r) => r.id !== start.id);
  assert.deepEqual(wide.prs.map((x) => x.number), [1, 2, 3, 4, 5, 6]);
  assert.equal(p.land(['--once', '--size', '7']).status, 2, 'over the bound is refused');
});

test('a barrier file batches alone, and a later barrier keeps its place for its own batch', (t) => {
  const p = landProject(t);
  p.pr(1, { [BARRIER_FILES[0]]: 'one\n' }, { at: ago(9) });
  p.pr(2, { 'a.txt': 'a\n' }, { at: ago(8) });
  p.pr(3, { 'b.txt': 'b\n' }, { at: ago(7) });
  assert.equal(p.land(['--once', '--size', '2']).status, 0);
  const [alone] = p.records();
  assert.equal(alone.reason, 'barrier');
  assert.deepEqual(alone.prs.map((x) => [x.number, x.barrier]), [[1, true]]);
  assert.deepEqual(alone.left, [2, 3]);

  const q = landProject(t);
  q.pr(1, { 'a.txt': 'a\n' }, { at: ago(9) });
  q.pr(2, { [BARRIER_FILES[0]]: 'two\n' }, { at: ago(8) });
  q.pr(3, { 'b.txt': 'b\n' }, { at: ago(7) });
  assert.equal(q.land(['--once', '--size', '2']).status, 0);
  const [plain] = q.records();
  assert.deepEqual(plain.prs.map((x) => x.number), [1, 3]);
  assert.deepEqual(plain.left, [2]);
});

test('review inventory changes share a batch, and a same-point conflict hands the second one back', (t) => {
  const REVIEW = 'docs/REVIEW.md', MAP = 'tests/fixtures/review-coverage.json';
  const [CHANGELOG] = BARRIER_FILES;
  assert.deepEqual(BARRIER_FILES, [CHANGELOG], 'one barrier file');
  const review = (rows) => `# Review\n\n| Path | Test |\n|---|---|\n${rows.map((r) => `| ${r} | t |\n`).join('')}`;
  const map = (keys) => `{\n${keys.map((k) => `  "${k}": "tests/${k}.test.mjs"`).join(',\n')}\n}\n`;
  const BASE = ['ops/a.mjs', 'ops/m.mjs', 'ops/z.mjs'];
  // The base carries both files, so each pull request below inserts rows into them as the real ones do.
  const seeded = (files) => {
    const p = landProject(t);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(join(p.main, name, '..'), { recursive: true });
      writeFileSync(join(p.main, name), text);
      p.git('-C', p.main, 'add', name);
    }
    p.git('-C', p.main, 'commit', '-q', '-m', 'the inventory'); p.git('-C', p.main, 'push', '-q', 'origin', p.trunk);
    return p;
  };
  const inventory = { [REVIEW]: review(BASE), [MAP]: map(BASE) };
  const insert = (list, at, key) => [...list.slice(0, at), key, ...list.slice(at)];

  // Rows inserted at different places in both files: one batch, no barrier, and both rows on its tip.
  const p = seeded(inventory);
  p.pr(1, { [REVIEW]: review(insert(BASE, 1, 'ops/b.mjs')), [MAP]: map(insert(BASE, 1, 'ops/b.mjs')) }, { at: ago(9) });
  p.pr(2, { [REVIEW]: review(insert(BASE, 3, 'ops/zz.mjs')), [MAP]: map(insert(BASE, 3, 'ops/zz.mjs')) }, { at: ago(8) });
  assert.equal(p.land(['--once', '--size', '2']).status, 0);
  const [shared] = p.records();
  assert.equal(shared.reason, 'full');
  assert.deepEqual(shared.prs.map((x) => [x.number, x.barrier]), [[1, false], [2, false]]);
  assert.deepEqual(shared.handed_back, []);
  const both = ['ops/a.mjs', 'ops/b.mjs', 'ops/m.mjs', 'ops/z.mjs', 'ops/zz.mjs'];
  assert.equal(p.show(shared.tip_sha, REVIEW).stdout, review(both));
  assert.deepEqual(Object.keys(JSON.parse(p.show(shared.tip_sha, MAP).stdout)), both);

  // Two rows appended at the end of the map: the first goes on, the second is handed back with the map named and the
  // tip it would not merge on, and a barrier change behind them still waits for a batch of its own.
  const q = seeded(inventory);
  const first = q.pr(1, { [MAP]: map([...BASE, 'ops/one.mjs']) }, { at: ago(9) });
  const second = q.pr(2, { [MAP]: map([...BASE, 'ops/two.mjs']) }, { at: ago(8) });
  q.pr(3, { [CHANGELOG]: 'changed\n' }, { at: ago(7) });
  assert.equal(q.land(['--once', '--size', '2']).status, 0);
  const [clash] = q.records();
  assert.deepEqual(clash.prs.map((x) => [x.number, x.head_sha, x.barrier]), [[1, first, false]]);
  assert.deepEqual(clash.handed_back.map((b) => [b.number, b.head_sha, b.files]), [[2, second, [MAP]]]);
  assert.equal(clash.handed_back[0].tip_sha, clash.tip_sha, 'the tip holding #1, the one #2 would not merge on');
  assert.equal(q.gitRun('rev-parse', `${clash.tip_sha}^2`).stdout.trim(), first);
  assert.deepEqual(clash.left, [3]);

  // At the head, the barrier change goes alone.
  const c = seeded(inventory);
  c.pr(1, { [CHANGELOG]: 'changed\n' }, { at: ago(9) });
  c.pr(2, { [MAP]: map([...BASE, 'ops/one.mjs']) }, { at: ago(8) });
  assert.equal(c.land(['--once', '--size', '2']).status, 0);
  const [alone] = c.records();
  assert.equal(alone.reason, 'barrier');
  assert.deepEqual(alone.prs.map((x) => [x.number, x.barrier]), [[1, true]]);
  assert.deepEqual(alone.left, [2]);
});

test('a lone pull request that conflicts in the map is handed back at the base, and an unchanged queue is not retried', (t) => {
  const MAP = 'tests/fixtures/review-coverage.json';
  const p = landProject(t);
  const map = (keys) => `{\n${keys.map((k) => `  "${k}": "tests/x.test.mjs"`).join(',\n')}\n}\n`;
  mkdirSync(join(p.main, 'tests', 'fixtures'), { recursive: true });
  writeFileSync(join(p.main, MAP), map(['ops/a.mjs']));
  p.git('-C', p.main, 'add', MAP); p.git('-C', p.main, 'commit', '-q', '-m', 'the map'); p.git('-C', p.main, 'push', '-q', 'origin', p.trunk);
  const late = p.pr(2, { [MAP]: map(['ops/a.mjs', 'ops/two.mjs']) }, { at: ago(30) });
  // Another row has landed at the same point since #2 was cut.
  writeFileSync(join(p.main, MAP), map(['ops/a.mjs', 'ops/one.mjs']));
  p.git('-C', p.main, 'add', MAP); p.git('-C', p.main, 'commit', '-q', '-m', 'a row lands'); p.git('-C', p.main, 'push', '-q', 'origin', p.trunk);

  const one = p.land(['--once', '--json']);
  assert.equal(one.status, 0, one.stderr);
  const [record] = p.records();
  assert.equal(record.reason, 'max-wait', 'not a barrier: it went as an ordinary pull request');
  assert.deepEqual(record.prs, []);
  assert.deepEqual(record.handed_back.map((b) => [b.number, b.head_sha, b.tip_sha, b.files]), [[2, late, record.base_sha, [MAP]]]);
  const two = p.land(['--once', '--json']);
  assert.equal(two.status, 0, two.stderr);
  assert.deepEqual(p.records(), [record], 'the second tick is the same batch, not a new attempt');
});

test('a run builds a backlog-only pull request at once, alone beside a runtime one that waits, and not one a suite test names', (t) => {
  const task = (n) => ({ [`backlog/t-${n}.md`]: `task ${n}\n` });
  const p = landProject(t);
  p.pr(1, task('aaaaaaaaaaaa'), { at: ago(1) });
  p.pr(2, task('bbbbbbbbbbbb'), { at: ago(1) });
  assert.equal(p.land(['--once']).status, 0);
  const [alone] = p.records();
  assert.equal(alone.reason, 'backlog-only');
  assert.deepEqual(alone.prs.map((x) => x.number), [1, 2]);

  const q = landProject(t);
  q.pr(1, { 'a.txt': 'a\n' }, { at: ago(2) });
  q.pr(2, task('cccccccccccc'), { at: ago(1) });
  assert.equal(q.land(['--once']).status, 0);
  const [mixed] = q.records();
  assert.equal(mixed.reason, 'backlog-only');
  assert.deepEqual(mixed.prs.map((x) => x.number), [2]);
  assert.deepEqual(mixed.left, [1]);

  // A task file a test at the head names is suite input: that pull request waits like any runtime one.
  const named = landProject(t);
  named.pr(1, { 'tests/reader.test.mjs': '// reads t-dddddddddddd\n', ...task('dddddddddddd') }, { at: ago(1) });
  const r = named.land(['--once', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).reason, 'waiting');
  assert.deepEqual(named.records(), []);
});

const seedLease = (p, body) => {
  const tree = p.gitRun('hash-object', '-t', 'tree', '-w', '/dev/null').stdout.trim();
  const sha = spawnExited('git', ['-C', p.main, 'commit-tree', tree, '-m', body], { env: p.env, encoding: 'utf8' }).stdout.trim();
  p.git('-C', p.main, 'push', '-q', 'origin', `${sha}:${LEASE_REF}`);
  return sha;
};

test('a lease renewed while it is read is still read as held by its holder', (t) => {
  const p = landProject(t);
  const other = join(p.base, 'other');
  p.git('clone', '-q', '--no-hardlinks', p.origin, other); hermeticGit(other);
  const writer = gitIn(p.main, p.env), reader = gitIn(other, p.env);
  const now = Date.now(), holder = 'other-mac:1:cafe';
  const first = writeLease(writer, null, { holder, now });
  assert.equal(first.ok, true, first.detail);
  let next;
  const racing = (args, opts) => {
    const result = reader(args, opts);
    if (args[0] === 'ls-remote' && !next) {
      assert.match(result.stdout, new RegExp(first.sha));
      next = writeLease(writer, first.sha, { holder, now: now + 1000 });
      assert.equal(next.ok, true, next.detail);
    }
    return result;
  };
  const found = readLease(racing);
  assert.equal(reader(['cat-file', '-e', first.sha]).code, 1, 'the fetched parentless renewal does not bring the old commit');
  assert.deepEqual(found.body, { holder, at: new Date(now + 1000).toISOString(), expires: new Date(now + 1000 + LEASE_TTL_MS).toISOString() });
  assert.equal(found.sha, next.sha, 'the sha and body describe the same renewal');
  assert.equal(leaseVerdict(found, now), 'held');
  assert.equal(existsSync(join(other, '.git', 'FETCH_HEAD')), false);
});

test('continuous lease movement bounds the read and reports an unverified renewal, not a lost lease', (t) => {
  const p = landProject(t);
  const other = join(p.base, 'other');
  p.git('clone', '-q', '--no-hardlinks', p.origin, other); hermeticGit(other);
  const writer = gitIn(p.main, p.env), reader = gitIn(other, p.env);
  const now = Date.now(), holder = 'holder';
  let current = writeLease(writer, null, { holder, now }), reads = 0, renewals = 0;
  assert.equal(current.ok, true, current.detail);
  const advance = () => {
    current = writeLease(writer, current.sha, { holder, now: now + ++renewals * 1000 });
    assert.equal(current.ok, true, current.detail);
  };
  const racing = (args, opts) => {
    if (args[0] === 'push') return { code: 1, stdout: '', stderr: 'push refused' };
    // Move past the object fetched on the previous attempt, then move again before this fetch.
    if (args[0] === 'ls-remote') { reads++; advance(); }
    const result = reader(args, opts);
    if (args[0] === 'ls-remote') advance();
    return result;
  };
  assert.throws(() => readLease(racing), /read the lease:/);
  assert.equal(reads, 3, 'a continually moving ref cannot keep the read running');
  const lease = { sha: current.sha, holder };
  const before = lease.sha;
  const result = renewLease(racing, lease, now + 10_000);
  assert.match(result.problem, /renew the lease: read the lease:/);
  assert.equal(result.lost, undefined);
  assert.equal(lease.sha, before, 'an unverified renewal preserves the last confirmed value');
  assert.equal(reads, 6);
  assert.equal(readLease(reader).sha, current.sha, 'origin still holds the actual holder');
});

test('a live lease held by another lander refuses the run, which then writes nothing', (t) => {
  const p = landProject(t);
  p.pr(1, { 'a.txt': 'a\n' }, { at: ago(30) });
  const expires = new Date(Date.now() + LEASE_TTL_MS).toISOString();
  const sha = seedLease(p, JSON.stringify({ holder: 'other-mac:1:cafe', expires }));
  const before = p.originRefs();
  const r = p.land(['--once']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /other-mac:1:cafe holds refs\/orbit\/land-lease until/);
  assert.deepEqual(p.records(), []);
  assert.deepEqual(p.originRefs(), before);
  assert.ok(before.some((l) => l === `${LEASE_REF} ${sha}`));
});

test('an expired lease is taken over, and an unreadable one is refused and left for the operator', (t) => {
  const p = landProject(t);
  p.pr(1, { 'a.txt': 'a\n' }, { at: ago(30) });
  seedLease(p, JSON.stringify({ holder: 'crashed:1:cafe', expires: ago(1) }));
  const taken = p.land(['--once']);
  assert.equal(taken.status, 0, taken.stderr);
  assert.equal(p.records().length, 1);
  assert.equal(p.log('lease-taken')[0].expired.holder, 'crashed:1:cafe');

  const q = landProject(t);
  const sha = seedLease(q, 'not a lease');
  const refused = q.land(['--once']);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /unreadable/);
  assert.ok(q.originRefs().includes(`${LEASE_REF} ${sha}`));
});

test('the lease is a compare-and-set: a write from a stale value is refused and origin keeps the winner', (t) => {
  const p = landProject(t);
  const git = gitIn(p.main, p.env);
  const first = writeLease(git, null, { holder: 'one' });
  assert.equal(first.ok, true, first.detail);
  assert.equal(readLease(git).body.holder, 'one');
  assert.equal(writeLease(git, null, { holder: 'two', now: Date.now() + 1000 }).ok, false, 'creating over a held ref is refused');
  const second = writeLease(git, first.sha, { holder: 'three', now: Date.now() + 2000 });
  assert.equal(second.ok, true, second.detail);
  assert.equal(writeLease(git, first.sha, { holder: 'four', now: Date.now() + 3000 }).ok, false, 'a stale value is refused');
  const now = readLease(git);
  assert.deepEqual([now.sha, now.body.holder], [second.sha, 'three']);
  assert.equal(Date.parse(now.body.expires) - Date.parse(now.body.at), 10 * MINUTE);
});

test('a renewal that origin did not answer reports a problem; one the ref moved under reports who has it', (t) => {
  const p = landProject(t);
  const git = gitIn(p.main, p.env);
  const lease = { sha: writeLease(git, null, { holder: 'me' }).sha, holder: 'me' };
  const before = lease.sha;
  assert.deepEqual(renewLease(git, lease, Date.now() + 1000), {});
  assert.notEqual(lease.sha, before, 'a renewal moves the ref');
  const held = lease.sha;
  const unreachable = (args, opts) => (args[0] === 'push' || args[0] === 'ls-remote' ? { code: 128, stdout: '', stderr: 'fatal: unable to access origin' } : git(args, opts));
  assert.match(renewLease(unreachable, lease, Date.now() + 2000).problem, /unable to access origin/);
  assert.equal(lease.sha, held, 'still the last value origin was seen to hold');
  const winner = writeLease(git, held, { holder: 'winner', now: Date.now() + 3000 });
  assert.equal(renewLease(git, lease, Date.now() + 4000).lost.body.holder, 'winner');
  assert.equal(readLease(git).sha, winner.sha);
});

test('the loop renews its lease every tick, a second machine is refused, the local lock refuses a second run, and STOP releases', async (t) => {
  const p = landProject(t);
  const running = p.start();
  const leaseSha = () => p.originRefs().find((l) => l.startsWith(LEASE_REF))?.split(' ')[1];
  const until = async (fn, what) => { for (const end = Date.now() + 30_000; Date.now() < end; await sleep(50)) if (fn()) return; assert.fail(`timed out waiting for ${what}`); };
  await until(leaseSha, 'the lease');
  const first = leaseSha();
  await until(() => leaseSha() && leaseSha() !== first, 'a renewal');

  const local = p.land(['--once']);
  assert.equal(local.status, 2);
  assert.match(local.stderr, /already running here \(pid \d+\)/);

  // Another machine: its own clone and state folder, the same origin.
  const other = join(p.base, 'other');
  p.git('clone', '-q', '--no-hardlinks', p.origin, other); hermeticGit(other);
  const remote = p.land(['--once'], { ORBIT_STATE_DIR: join(p.base, 'other-state') }, other);
  assert.equal(remote.status, 2);
  const holder = JSON.parse(readFileSync(join(p.landing, 'lander.json'), 'utf8')).holder;
  assert.ok(remote.stderr.includes(`${holder} holds ${LEASE_REF} until `), remote.stderr);

  writeFileSync(join(p.landing, 'STOP'), '');
  const end = await running.done;
  assert.equal(end.status, 0, end.stderr);
  assert.equal(leaseSha(), undefined, 'a clean end deletes the lease');
  assert.equal(JSON.parse(readFileSync(join(p.landing, 'lander.json'), 'utf8')).pid, null);
  assert.equal(p.log('end').at(-1).ended_by, 'stop');
});

const LAND_STUB = join(ROOT, 'tests', 'fixtures', 'land', 'gh-land-stub.mjs');
const OLD = ago(30);

/**
 * landProject with landing on: landing.authority: lander in the config origin holds, and the landing path's fake of gh
 * (pull requests, runs, comments). `pr` is past its settle tick and its maximum wait, so the next tick takes it; `run`
 * sets a batch branch's newest run; `loop` runs the command's own loop, without --shadow.
 */
function landingProject(t) {
  const p = landProject(t);
  writeFileSync(join(p.stub, 'bin', 'gh'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(LAND_STUB)} "$@"\n`);
  const file = join(p.main, '.orbit', 'config.json');
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), landing: { authority: 'lander' } }, null, 2)}\n`);
  p.git('-C', p.main, 'add', '-A');
  p.git('-C', p.main, 'commit', '-q', '-m', 'lander config');
  p.git('-C', p.main, 'push', '-q', 'origin', p.trunk);
  const env = { ...p.env, LAND_STUB_ORIGIN: p.origin, ORBIT_LAND_TICK_SECONDS: '0.1' };
  const command = (args) => {
    const r = spawnExited(process.execPath, [LAND, ...args], { cwd: p.main, env, encoding: 'utf8', timeout: 60_000 });
    return { ...r, json: args.includes('--json') && r.stdout.trim() ? JSON.parse(r.stdout.trim().split('\n').pop()) : null };
  };
  const self = { ...p, env, command,
    pr(number, files) {
      const sha = p.pr(number, files, { at: OLD, row: { headRefName: `pr-${number}`, isCrossRepository: false } });
      const rows = JSON.parse(readFileSync(join(p.stub, 'prs.json'), 'utf8'));
      rows.find((r) => r.number === number).comments[0].authorAssociation = 'MEMBER';
      writeFileSync(join(p.stub, 'prs.json'), JSON.stringify(rows));
      mkdirSync(p.landing, { recursive: true });
      const seen = join(p.landing, 'seen.json');
      let all = {};
      try { all = JSON.parse(readFileSync(seen, 'utf8')); } catch { /* the first sight */ }
      writeFileSync(seen, JSON.stringify({ ...all, [number]: { head_sha: sha, at: OLD } }));
      return sha;
    },
    run(id, run) {
      writeFileSync(join(p.stub, 'runs.json'), JSON.stringify({ [`land/${id}`]: [{ status: 'completed', attempt: 1, jobs: [], ...run }] }));
    },
    loop() {
      const child = spawn(process.execPath, [LAND, 'start', '--json'], { cwd: p.main, env, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '', stderr = '', ended = false;
      child.stdout.on('data', (d) => { stdout += d; });
      child.stderr.on('data', (d) => { stderr += d; });
      const late = setTimeout(() => child.kill('SIGKILL'), 120_000);
      t.after(() => { if (!ended) child.kill('SIGKILL'); });
      const done = new Promise((resolve) => child.on('close', (status, signal) => { ended = true; clearTimeout(late); resolve({ status, signal, stdout, stderr }); }));
      return { done, ended: () => ended };
    },
    meta: () => JSON.parse(readFileSync(join(p.landing, 'lander.json'), 'utf8')),
    testing: () => p.records().find((r) => r.state === 'testing'),
    record: (id) => p.records().find((r) => r.id === id),
    hasRef: (ref) => p.originRefs().some((l) => l.startsWith(`${ref} `)),
    comments() {
      let text = '';
      try { text = readFileSync(join(p.stub, 'writes.jsonl'), 'utf8'); } catch { /* nothing written yet */ }
      return text.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((w) => w.op === 'comment');
    },
  };
  return self;
}

const until = async (fn, what) => {
  for (const end = Date.now() + 60_000; Date.now() < end; await sleep(50)) { const found = fn(); if (found) return found; }
  return assert.fail(`timed out waiting for ${what}`);
};

test('stop lets the batch under test finish, and --now abandons it by name', async (t) => {
  const p = landingProject(t);
  // A STOP written while the lander is idle ends it at once: there is nothing to drain.
  const idle = p.loop();
  await until(() => p.log('tick').length, 'an idle tick');
  assert.deepEqual(p.command(['stop', '--json']).json, { stop_requested: true, now: false, running: true, draining: null, abandoned: null });
  const idled = await idle.done;
  assert.equal(idled.status, 0, idled.stderr);
  assert.equal(p.log('end').at(-1).ended_by, 'stop');
  assert.deepEqual(p.records(), []);

  // The drain. #1 is under test in a pending run when the stop comes, and #2 is ready behind it.
  p.pr(1, { 'one.txt': '1\n' });
  const draining = p.loop();
  const first = await until(p.testing, 'a batch under test');
  p.run(first.id, { databaseId: 41, headSha: first.tip_sha, status: 'in_progress', conclusion: null });
  await until(() => p.testing()?.run_id === 41, 'the run to be read');
  p.pr(2, { 'two.txt': '2\n' });
  const stop = p.command(['stop']);
  assert.equal(stop.status, 0, stop.stderr);
  assert.match(stop.stdout, new RegExp(`nothing new starts, and the lander ends once batch ${first.id}, under test in run 41, has its verdict`));
  assert.match(stop.stdout, /orbit land stop --now/);
  // The loop goes on over the pending run, and starts nothing new.
  const ticks = p.meta().ticks;
  await until(() => p.meta().ticks >= ticks + 3, 'three more ticks');
  assert.equal(draining.ended(), false, 'still ticking the batch under test');
  assert.deepEqual(p.records().map((r) => [r.id, r.state]), [[first.id, 'testing']], 'no batch for #2');
  assert.equal(p.log('draining').at(-1).batch, first.id);
  // The verdict: it lands, and the lander ends.
  p.run(first.id, { databaseId: 41, headSha: first.tip_sha, conclusion: 'success' });
  const drained = await draining.done;
  assert.equal(drained.status, 0, drained.stderr);
  assert.equal(p.head(), first.tip_sha, 'the batch under test landed');
  assert.deepEqual(p.records().map((r) => [r.id, r.state]), [[first.id, 'landed']], 'and #2 was not started');
  assert.deepEqual(p.log('end').at(-1), { at: p.log('end').at(-1).at, event: 'end', ended_by: 'stop' });
  assert.equal(p.hasRef(LEASE_REF), false, 'a clean end deletes the lease');

  // --now: start takes the STOP away and puts #2 under test; the stop names the batch it abandons, and the loop ends.
  const abandoning = p.loop();
  const second = await until(p.testing, 'the second batch under test');
  p.run(second.id, { databaseId: 42, headSha: second.tip_sha, status: 'in_progress', conclusion: null });
  await until(() => p.testing()?.run_id === 42, 'the second run to be read');
  const now = p.command(['stop', '--now']);
  assert.match(now.stdout, new RegExp(`It abandons batch ${second.id}, under test in run 42: orbit land start`));
  const abandoned = await abandoning.done;
  assert.equal(abandoned.status, 0, abandoned.stderr);
  assert.equal(p.log('end').at(-1).abandoned, second.id);
  assert.equal(p.record(second.id).state, 'testing', 'left as it was');
  assert.equal(p.hasRef(`refs/heads/land/${second.id}`), true);
  assert.equal(p.head(), first.tip_sha);

  // The restart. The run ended red long ago and the base has moved since, so the tip cannot land: the record is rebuilt
  // and its branch deleted, with no oracle and no hold, and the queue is built again on the new base.
  p.run(second.id, { databaseId: 42, headSha: second.tip_sha, conclusion: 'failure' });
  p.git('-C', p.main, 'pull', '-q', '--ff-only', 'origin', p.trunk);
  writeFileSync(join(p.main, 'outside.txt'), 'x\n');
  p.git('-C', p.main, 'add', 'outside.txt');
  p.git('-C', p.main, 'commit', '-q', '-m', 'merged by hand');
  p.git('-C', p.main, 'push', '-q', 'origin', p.trunk);
  const moved = p.head();
  const restarted = p.loop();
  const rebuilt = await until(() => { const r = p.record(second.id); return r.state === 'testing' ? null : r; }, 'the old record to leave testing');
  assert.deepEqual([rebuilt.state, rebuilt.rebuild_reason], ['rebuild', 'base-moved']);
  const third = await until(p.testing, 'a batch on the new base');
  assert.deepEqual([third.base_sha, third.prs.map((x) => x.number)], [moved, [2]]);
  assert.equal(p.hasRef(`refs/heads/land/${second.id}`), false, 'the stale branch is gone');
  assert.deepEqual(p.log('stale').map((e) => [e.batch, e.run, e.reason]), [[second.id, 42, 'base-moved']]);
  assert.deepEqual(p.comments().filter((c) => c.number === 2), [], 'nobody was told of a hold or an eviction');
  p.command(['stop', '--now']);
  const last = await restarted.done;
  assert.equal(last.status, 0, last.stderr);
  assert.equal(p.head(), moved, 'nothing landed from the stale tip');
});

test('a signal ends the loop, releasing the lease', async (t) => {
  const p = landProject(t);
  const running = p.start();
  for (const end = Date.now() + 30_000; Date.now() < end && !p.log('tick').length; await sleep(50));
  assert.ok(p.log('tick').length, 'it ticked');
  running.child.kill('SIGTERM');
  const end = await running.done;
  assert.equal(end.status, 0, end.stderr);
  assert.equal(p.originRefs().some((l) => l.startsWith(LEASE_REF)), false);
  assert.equal(p.log('end').at(-1).ended_by, 'signal');
});

test('a closed terminal (SIGHUP) ends the lander, releasing the lease', async (t) => {
  const p = landProject(t);
  const running = p.start();
  for (const end = Date.now() + 30_000; Date.now() < end && !p.log('tick').length; await sleep(50));
  assert.ok(p.log('tick').length, 'it ticked');
  running.child.kill('SIGHUP');
  const end = await running.done;
  assert.equal(end.status, 0, end.stderr);
  assert.equal(p.originRefs().some((l) => l.startsWith(LEASE_REF)), false);
  assert.equal(p.log('end').at(-1).ended_by, 'signal');
});

test('losing the lease mid-run stops the lander with a refusal, and it does not delete the winner', async (t) => {
  const p = landProject(t);
  const running = p.start();
  const leaseLine = () => p.originRefs().find((l) => l.startsWith(LEASE_REF));
  for (const end = Date.now() + 30_000; Date.now() < end && !leaseLine(); await sleep(50));
  assert.ok(leaseLine(), 'it took the lease');
  const tree = p.gitRun('hash-object', '-t', 'tree', '-w', '/dev/null').stdout.trim();
  const winner = spawnExited('git', ['-C', p.main, 'commit-tree', tree, '-m', JSON.stringify({ holder: 'winner:1:cafe', expires: new Date(Date.now() + LEASE_TTL_MS).toISOString() })], { env: p.env, encoding: 'utf8' }).stdout.trim();
  p.git('-C', p.main, 'push', '-q', '--force', 'origin', `${winner}:${LEASE_REF}`);
  const end = await running.done;
  assert.equal(end.status, 2);
  assert.match(end.stderr, /lost refs\/orbit\/land-lease to winner:1:cafe/);
  assert.equal(leaseLine(), `${LEASE_REF} ${winner}`);
  assert.equal(p.log('end').at(-1).ended_by, 'lease-lost');
});

test('a dead lander in lander.json does not hold the lock', (t) => {
  const p = landProject(t);
  const dead = spawnExited(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout;
  mkdirSync(p.landing, { recursive: true });
  writeFileSync(join(p.landing, 'lander.json'), JSON.stringify({ pid: Number(dead) }));
  const r = p.land(['--once']);
  assert.equal(r.status, 0, r.stderr);
});

test('a failed gh, or output that is not JSON, is reported with exit 1 and no record, and the lease is released', (t) => {
  const p = landProject(t);
  p.pr(1, { 'a.txt': 'a\n' }, { at: ago(30) });
  for (const [file, why] of [['gh-fail', /not logged in/], ['gh-garbage', /no JSON/]]) {
    writeFileSync(join(p.stub, file), '');
    const r = p.land(['--once']);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, why);
    assert.deepEqual(p.records(), []);
    assert.equal(p.originRefs().some((l) => l.startsWith(LEASE_REF)), false);
    rmSync(join(p.stub, file));
  }
});

test('a pull request ref origin cannot serve is a problem for the tick, not a handed-back pull request', (t) => {
  const p = landProject(t);
  p.pr(1, { 'a.txt': 'a\n' }, { at: ago(30) });
  p.git('-C', p.origin, 'update-ref', '-d', 'refs/pull/1/head');
  const r = p.land(['--once']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /fetch the pull requests/);
  assert.deepEqual(p.records(), []);
});

test('the orbit command runs the lander, and its help names it', (t) => {
  const p = landProject(t);
  const orbit = join(ROOT, 'bin', 'orbit');
  const run = spawnExited(orbit, ['land', '--shadow', '--once'], { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /land: nothing ready/);
  const help = spawnExited(orbit, ['help'], { env: p.env, encoding: 'utf8' });
  assert.match(help.stdout, /orbit land \[start\|status\|stop\|costs\] \[--shadow\] \[--size n\] \[--once\] \[--json\]/);
  const family = spawnExited(orbit, ['land', '--help'], { env: p.env, encoding: 'utf8' });
  assert.match(family.stdout, /Reference: docs\/LAND\.md/);
});

test('a run outside an adopted project, without --shadow or with no origin refuses with exit 2', (t) => {
  const p = landProject(t);
  const bare = spawnExited(process.execPath, [LAND], { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.equal(bare.status, 2);
  assert.match(bare.stderr, /landing is off/);
  const daemon = spawnExited(process.execPath, [LAND, '--daemon', '--json'], { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.equal(daemon.status, 0, daemon.stderr);
  assert.equal(JSON.parse(daemon.stdout).mode, 'disabled');
  const envDaemon = spawnExited(process.execPath, [LAND], { cwd: p.main, env: { ...p.env, ORBIT_LAND_DAEMON: '1' }, encoding: 'utf8' });
  assert.equal(envDaemon.status, 0, envDaemon.stderr);
  const outside = join(p.base, 'outside');
  mkdirSync(outside);
  const away = p.land(['--once'], {}, outside);
  assert.equal(away.status, 2);
  assert.match(away.stderr, /adopted with/);
  p.git('-C', p.main, 'remote', 'remove', 'origin');
  const lost = p.land(['--once']);
  assert.equal(lost.status, 2);
  assert.match(lost.stderr, /read the lease/);
});


test('spending governor uses the exact allocation, keeps unknown visible, and only stops above 95%', () => {
  assert.equal(spendingGovernor(null).state, 'unknown');
  assert.equal(spendingGovernor({ net: 0, budget: 0 }).pct, null);
  assert.equal(spendingGovernor({ net: 80.01, budget: 100 }).size, 3, 'the size is the configured one at any reading');
  assert.equal(spendingGovernor({ net: 90, budget: 100 }, 6).size, 6);
  assert.equal(spendingGovernor({ net: 95, budget: 100 }).held, false);
  assert.equal(spendingGovernor({ net: 95.01, budget: 100 }).held, true);
  assert.equal(spendingGovernor({ blocked: true }).held, true);
  const governor = spendingGovernor({ net: 90, budget: 100 });
  const ready = [{ number: 1, pinned_at: new Date(0).toISOString() }];
  assert.equal(compose(ready, { size: governor.size, now: MAX_WAIT_MS }).reason, 'max-wait');
});
