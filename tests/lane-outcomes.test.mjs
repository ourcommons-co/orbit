// The lane verdicts (EN-MWEN51OK3GDY; lib/lane-outcomes.mjs, docs/DRAIN.md "Lane outcomes"): the reader over
// hand-built state folders in the shapes the launchers write (ops/dispatch_headless.mjs run.json, exit.json and
// final.json; ops/drain.mjs attempts.jsonl; ops/dispatch_tab.mjs exit records), with the worktree facts, backlog rows
// and open pull requests a caller supplies. The one stand-in is `probe`, the ps boundary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { laneOutcomes } from '../lib/lane-outcomes.mjs';
import { laneDetail, laneResumeTarget } from '../ops/backlog_view.mjs';
import { adoptFixture } from './helpers/ops-fixture.mjs';
import { recordExit } from '../ops/dispatch_tab.mjs';

const A = 'EN-AAAAAAAAAAA1', B = 'BF-BBBBBBBBBBB2', C = 'NF-CCCCCCCCCCC3';
const GONE = () => null;   // no process has the pid

function fixture(t) {
  const state = realpathSync(mkdtempSync(join(tmpdir(), 'lane-outcomes-')));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  adoptFixture(state, { backlog: false, chain: false, adapter: false });
  const wt = (name) => join(state, 'worktrees', name);
  let n = 0;
  /** A headless run folder named as the launch names it; `at` is its start, minutes after noon. */
  const run = (task, at, { exit, final, record, provider = 'claude', worktree = wt(task), pid = 4242, runJson } = {}) => {
    const started = new Date(Date.UTC(2026, 10, 1, 12, at));
    const id = `${task.toLowerCase()}-${started.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${(n++).toString(16).padStart(4, '0')}`;
    const dir = join(state, 'dispatch', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), runJson ?? JSON.stringify({ id, task, provider, worktree, session: 'session-1', started: started.toISOString(), pid }));
    if (exit) writeFileSync(join(dir, 'exit.json'), typeof exit === 'string' ? exit : JSON.stringify({ ended: '2026-11-01T13:00:00.000Z', signal: null, ...exit }));
    if (final) writeFileSync(join(dir, 'final.md'), 'done\n');
    if (record) writeFileSync(join(dir, 'final.json'), JSON.stringify(record));
    return { id, dir };
  };
  const attempts = (drain, lines) => {
    mkdirSync(join(state, 'drain', drain), { recursive: true });
    writeFileSync(join(state, 'drain', drain, 'attempts.jsonl'), lines.map((l) => (typeof l === 'string' ? l : `${JSON.stringify(l)}\n`)).join(''));
  };
  return { state, wt, run, attempts };
}

// A valid state record (lib/state-record.mjs), naming the pull request the agent opened.
const stateRecord = (pr) => ({ facts: ['f'], numbers: {}, uncertainty: [], conclusion: 'c', next_action: null, changed_paths: [], ac_results: {}, pr, decisions: [], left_undone: [], confidence: { value: 80, reason: 'r' } });
const clean = (path, extra = {}) => ({ path, branch: 'feat/x', dirty: 0, unpushed: 0, gone: false, landed: false, ...extra });
const one = (list, task) => { const v = list.filter((x) => x.task === task); assert.equal(v.length, 1, `one verdict for ${task}: ${JSON.stringify(list)}`); return v[0]; };

function digest(dir) {
  const hash = createHash('sha256');
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) { hash.update(`${e.name}\0`); if (e.isDirectory()) walk(join(d, e.name)); else hash.update(readFileSync(join(d, e.name))); } };
  walk(dir);
  return hash.digest('hex');
}

test('running: a run whose monitor still names its folder, silent or not', (t) => {
  const fx = fixture(t);
  const r = fx.run(A, 0);
  const probe = () => `node dispatch_headless.mjs monitor ${r.dir}`;
  const v = one(laneOutcomes({ state: fx.state, probe }), A);
  assert.deepEqual([v.verdict, v.reason, v.needs_operator, v.run, v.source, v.provider, v.worktree], ['running', null, false, r.id, 'headless', 'claude', fx.wt(A)]);
  const quiet = one(laneOutcomes({ state: fx.state, probe, now: Date.now() + 3 * 3_600_000 }), A);
  assert.equal(quiet.verdict, 'running');
  assert.match(quiet.reason, /^nothing logged for \d+m$/);
});

test('crashed: the monitor is gone or its pid reused, and there is no exit.json', (t) => {
  const fx = fixture(t);
  fx.run(A, 0);
  fx.run(B, 0);
  const out = laneOutcomes({ state: fx.state, probe: (pid) => (pid === 4242 ? null : 'sleep 60') });
  assert.deepEqual([one(out, A).verdict, one(out, A).exit_code, one(out, A).needs_operator], ['crashed', null, true]);
  assert.equal(one(laneOutcomes({ state: fx.state, probe: () => 'sleep 60' }), B).verdict, 'crashed', 'a command line that names no run folder is a reused pid');
});

test('failed: a non-zero exit code or a signal, and Mirror\'s failure is passed through', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 3 }, final: true });
  fx.run(B, 0, { exit: { code: null, signal: 'SIGTERM' }, final: true });
  fx.run(C, 0, { provider: 'mirror', exit: { code: 1, state: 'failed', failure: { kind: 'credentials', message: 'no key' } }, final: true });
  const out = laneOutcomes({ state: fx.state, probe: GONE });
  assert.deepEqual([one(out, A).verdict, one(out, A).exit_code, one(out, A).ended, one(out, A).needs_operator], ['failed', 3, '2026-11-01T13:00:00.000Z', true]);
  assert.deepEqual([one(out, B).verdict, one(out, B).signal], ['failed', 'SIGTERM']);
  assert.deepEqual([one(out, C).verdict, one(out, C).failure, one(out, C).reason], ['failed', { kind: 'credentials', message: 'no key' }, 'credentials: no key']);
});

test('unlanded: exit 0 with uncommitted or unpushed work and no pull request known', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 0 }, final: true });
  fx.run(B, 0, { exit: { code: 0 }, final: true });
  const out = laneOutcomes({ state: fx.state, probe: GONE, worktrees: [clean(fx.wt(A), { dirty: 2 }), clean(fx.wt(B), { unpushed: 1 })] });
  assert.deepEqual([one(out, A).verdict, one(out, A).dirty, one(out, A).unpushed, one(out, A).pr, one(out, A).needs_operator], ['unlanded', 2, 0, null, true]);
  assert.deepEqual([one(out, B).verdict, one(out, B).dirty, one(out, B).unpushed], ['unlanded', 0, 1]);
});

test('ended: exit 0 on a pushed, clean branch, or with a pull request named by final.json or the open-PR cache', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 0 }, final: true });                               // pushed and clean, no pull request known
  fx.run(B, 0, { exit: { code: 0 }, final: true, record: stateRecord(412) });     // dirty, but its record names the pull request
  fx.run(C, 0, { provider: 'mirror', exit: { code: null, state: 'answered' }, final: true });   // dirty, its pull request in the cache
  const out = laneOutcomes({ state: fx.state, probe: GONE,
    worktrees: [clean(fx.wt(A)), clean(fx.wt(B), { dirty: 1 }), clean(fx.wt(C), { branch: 'feat/c', unpushed: 3 })],
    prs: [{ number: 77, branch: 'feat/c', ids: [] }] });
  assert.deepEqual([one(out, A).verdict, one(out, A).pr, one(out, A).needs_operator], ['ended', null, false]);
  assert.deepEqual([one(out, B).verdict, one(out, B).pr, one(out, B).dirty], ['ended', 412, 1]);
  assert.deepEqual([one(out, C).verdict, one(out, C).pr, one(out, C).unpushed], ['ended', 77, 3]);
});

test('a drain attempt and its headless run are one run, and an attempt with no run folder is read alone', (t) => {
  const fx = fixture(t);
  const r = fx.run(A, 5, { exit: { code: 2 }, final: true });
  fx.attempts('en-drain0000001', [
    { n: 1, task: A, attempt: 1, at: '2026-11-01T12:00:00.000Z', run: 'en-old', run_dir: null, outcome: 'ended', exit_code: 0 },
    { n: 2, task: A, attempt: 2, at: '2026-11-01T12:05:00.000Z', provider: 'claude', run: r.id, run_dir: r.dir, worktree: fx.wt(A), branch: 'feat/a', outcome: 'ended', exit_code: 2 },
    { n: 3, task: B, attempt: 1, at: '2026-11-01T12:06:00.000Z', provider: 'codex', run: null, run_dir: null, worktree: null, branch: null, outcome: 'refused', detail: 'dispatch: the worktree is held', exit_code: 1 },
  ]);
  const out = laneOutcomes({ state: fx.state, probe: GONE });
  const a = one(out, A);
  assert.deepEqual([a.verdict, a.source, a.run, a.attempt, a.drain, a.branch, a.exit_code], ['failed', 'headless', r.id, 2, 'en-drain0000001', 'feat/a', 2]);
  const b = one(out, B);
  assert.deepEqual([b.verdict, b.source, b.attempt, b.provider, b.reason, b.exit_code], ['failed', 'drain', 1, 'codex', 'dispatch: the worktree is held', 1]);
});

test('BF-MX5X08Z9PSOO: a refused relaunch keeps the launched run', t => {
  const fx = fixture(t);
  const run = fx.run(A, 5, { exit: { code: 0 }, final: true, record: stateRecord(158) });
  const older = { task: A, attempt: 1, outcome: 'ended', exit_code: 0, at: '2026-11-01T12:00:00Z',
    run: 'old', worktree: fx.wt('old'), branch: 'feat/old' };
  const launched = { ...older, attempt: 2, at: '2026-11-01T12:05:00Z', run: run.id, worktree: fx.wt(A), branch: 'feat/latest' };
  for (const outcome of ['refused', 'not-launched']) {
    const refusal = { task: A, attempt: 3, at: '2026-11-02T12:00:00Z', run: null, worktree: null, outcome, detail: 'dispatch: recovery-held' };
    fx.attempts('en-drain', [older, launched, refusal, { ...refusal, task: B, attempt: 1 }]);
    const lanes = laneOutcomes({ state: fx.state, probe: GONE, prs: [{ branch: launched.branch, number: 159 }] });
    const lane = one(lanes, A);
    assert.deepEqual([lane.verdict, lane.reason, lane.attempt, lane.run, lane.branch, lane.worktree, lane.pr],
      ['failed', refusal.detail, 3, run.id, launched.branch, launched.worktree, 159]);
    assert.deepEqual(JSON.parse(Buffer.from(laneResumeTarget(A, { lanes }), 'base64url')), { path: launched.worktree });
    assert.ok(laneDetail(A, { lanes }).includes(launched.worktree.replace(process.env.HOME, '~')));
    const first = one(lanes, B);
    assert.deepEqual([first.verdict, first.reason, first.run, first.worktree, first.branch, first.pr],
      ['failed', refusal.detail, null, null, null, null]);
    assert.equal(laneResumeTarget(B, { lanes }), '');
    assert.equal(one(laneOutcomes({ state: fx.state, probe: GONE }), A).pr, 158);
  }
});

test('an interactive exit record is read like a run', (t) => {
  const fx = fixture(t);
  recordExit({ state: fx.state, task: A, worktree: fx.wt(A), provider: 'codex', session: 'thread-9', code: 1, started: Date.UTC(2026, 10, 1, 12) / 1000, shell: 501, now: new Date('2026-11-01T12:30:00Z') });
  recordExit({ state: fx.state, task: B, worktree: fx.wt(B), provider: 'claude', code: 0, started: Date.UTC(2026, 10, 1, 12) / 1000, shell: 502, now: new Date('2026-11-01T12:30:00Z') });
  recordExit({ state: fx.state, task: C, worktree: fx.wt(C), provider: 'claude', code: 130, started: Date.UTC(2026, 10, 1, 12) / 1000, shell: 503 });
  const out = laneOutcomes({ state: fx.state, probe: GONE, worktrees: [clean(fx.wt(B), { dirty: 4 })] });
  const a = one(out, A);
  assert.deepEqual([a.verdict, a.source, a.provider, a.session, a.exit_code, a.ended, a.worktree, a.run], ['failed', 'tab', 'codex', 'thread-9', 1, '2026-11-01T12:30:00.000Z', fx.wt(A), `${A.toLowerCase()}-20261101T120000Z-501`]);
  assert.deepEqual([one(out, B).verdict, one(out, B).dirty], ['unlanded', 4]);
  assert.deepEqual([one(out, C).verdict, one(out, C).signal], ['failed', 'SIGINT'], 'the shell\'s 128 + n names its signal');
});

test('only the newest run of a task counts, whichever source wrote it', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 0 }, final: true });
  recordExit({ state: fx.state, task: A, worktree: fx.wt(A), provider: 'claude', code: 9, started: Date.UTC(2026, 10, 1, 12, 30) / 1000, shell: 7 });
  const a = one(laneOutcomes({ state: fx.state, probe: GONE, worktrees: [clean(fx.wt(A))] }), A);
  assert.deepEqual([a.verdict, a.source, a.exit_code], ['failed', 'tab', 9]);
});

test('a verdict clears', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 1 }, final: true });    // failed, then the task read DONE on the base
  fx.run(B, 0, { exit: { code: 1 }, final: true });    // failed, then a newer run of the task started
  const newer = fx.run(B, 9);
  fx.run(C, 0);                                         // crashed, then its worktree went and its branch landed
  const tasks = [{ id: A, status: 'DONE' }, { id: B, status: 'IN_PROGRESS' }, { id: C, status: 'IN_REVIEW' }];
  const probe = (pid) => (pid === 4242 ? `monitor ${newer.dir}` : null);
  const before = laneOutcomes({ state: fx.state, probe: GONE, tasks: tasks.map((x) => ({ ...x, status: 'IN_PROGRESS' })), worktrees: [clean(fx.wt(C))] });
  assert.deepEqual([A, C].map((id) => one(before, id).needs_operator), [true, true], 'each needs the operator until its cause clears');
  const out = laneOutcomes({ state: fx.state, probe, tasks, worktrees: [clean(fx.wt(C), { gone: true, landed: true })] });
  assert.deepEqual([one(out, A).verdict, one(out, A).needs_operator, one(out, A).cleared], ['failed', false, 'the task is DONE on the base']);
  assert.deepEqual([one(out, B).verdict, one(out, B).run, one(out, B).needs_operator], ['running', newer.id, false], 'the older failure is history');
  // the newest run of C reads crashed here only because the probe names B's folder: its monitor is not C's
  assert.deepEqual([one(out, C).verdict, one(out, C).needs_operator, one(out, C).cleared], ['crashed', false, 'the worktree is gone and its branch landed']);
  const kept = laneOutcomes({ state: fx.state, probe, tasks, worktrees: [clean(fx.wt(C), { gone: true, landed: false })] });
  assert.equal(one(kept, C).needs_operator, true, 'a worktree that is gone with its branch unlanded still needs the operator');
});

test('an exit 0 whose worktree was removed: ended once its branch landed, unknown with the cause until then', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 0 }, final: true });
  fx.run(B, 0, { exit: { code: 0 }, final: true });
  const tasks = [{ id: A, status: 'WONTFIX' }, { id: B, status: 'IN_PROGRESS' }];
  const removed = (id, landed) => ({ path: fx.wt(id), branch: `feat/${id.toLowerCase()}-x`, dirty: null, unpushed: null, gone: true, landed });
  const out = laneOutcomes({ state: fx.state, probe: GONE, tasks, worktrees: [removed(A, true), removed(B, false)] });
  assert.deepEqual([one(out, A).verdict, one(out, A).needs_operator, one(out, A).branch], ['ended', false, `feat/${A.toLowerCase()}-x`]);
  assert.deepEqual([one(out, B).verdict, one(out, B).reason, one(out, B).needs_operator],
    ['unknown', 'the worktree is gone and its branch is not known to have landed', true]);
  // A job the registry still lists for a removed worktree is not a missing launch: there is no folder to launch in.
  const jobs = join(fx.state, 'jobs'), job = join(jobs, 'job-1'); mkdirSync(job, { recursive: true });
  writeFileSync(join(job, 'state.json'), JSON.stringify({ state: 'done', name: `${B} fixture`, cwd: fx.wt(B), started: '2026-11-02T00:00:00.000Z' }));
  const withJobs = laneOutcomes({ state: fx.state, probe: GONE, tasks, jobs, worktrees: [removed(A, true), removed(B, false)] });
  assert.deepEqual([one(withJobs, B).source, one(withJobs, B).reason], ['headless', 'the worktree is gone and its branch is not known to have landed']);
});

test('an unreadable record is unknown, never fine', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 0 }, final: true });
  fx.run(A, 5, { runJson: '{"id": "torn' });                       // the newest run of A: its run.json cannot be read
  const vanishing = fx.run(B, 0);                                   // B's folder goes while it is being read
  fx.run(C, 0, { exit: { code: 0 }, final: true });
  fx.attempts('en-drain0000001', [
    { n: 1, task: C, attempt: 1, at: '2026-11-01T12:00:00.000Z', run: null, outcome: 'refused', detail: 'held', exit_code: 1 },
    `{"n":2,"task":"${C}","attempt":2,"at":"2026-11-01T12:`,       // a torn last line: the append was in flight
  ]);
  const D = 'CH-DDDDDDDDDDD4', E = 'DO-EEEEEEEEEEE5';
  fx.run(D, 0, { exit: '{"code": 0', final: true });                // exit.json cut short
  fx.run(E, 0, { exit: { code: 0 }, final: true });                 // exit 0, but nobody supplied its worktree's state
  const worktrees = [clean(fx.wt(A)), clean(fx.wt(C)), clean(fx.wt(D))];
  const before = digest(fx.state);
  const settled = laneOutcomes({ state: fx.state, probe: GONE, worktrees });
  assert.equal(digest(fx.state), before, 'the reader writes nothing');
  const out = laneOutcomes({ state: fx.state, worktrees, probe: () => { rmSync(vanishing.dir, { recursive: true }); return null; } });
  assert.equal(one(settled, B).verdict, 'crashed', 'B is read while its folder stands');
  const reasons = Object.fromEntries([A, B, C, D, E].map((id) => [id, [one(out, id).verdict, one(out, id).reason, one(out, id).needs_operator]]));
  assert.deepEqual(reasons, {
    [A]: ['unknown', 'run.json is unreadable (not valid JSON)', true],
    [B]: ['unknown', 'the run folder vanished during the read', true],
    [C]: ['unknown', 'a torn line in attempts.jsonl', true],
    [D]: ['unknown', 'exit.json is unreadable (not valid JSON)', true],
    [E]: ['unknown', "the worktree's state was not supplied", true],
  });
  assert.equal(one(out, C).attempt, null, 'the torn row is the newest of its task, though its fields are lost');
});

test('a task the backlog rows do not hold is still listed, marked orphaned', (t) => {
  const fx = fixture(t);
  fx.run(A, 0, { exit: { code: 4 }, final: true });
  fx.run(B, 0, { exit: { code: 4 }, final: true });
  const out = laneOutcomes({ state: fx.state, probe: GONE, tasks: [{ id: B, status: 'TODO' }] });
  assert.deepEqual([one(out, A).verdict, one(out, A).orphaned, one(out, B).orphaned], ['failed', true, false]);
  assert.equal(one(laneOutcomes({ state: fx.state, probe: GONE }), A).orphaned, null, 'with no rows read, nothing says');
});

test('the scan is bounded: a task\'s old run folders are passed over, and unnamed folders are read up to the limit', (t) => {
  const fx = fixture(t);
  for (let i = 0; i < 40; i++) fx.run(A, i, { runJson: 'not json' });      // forty old runs, none readable
  fx.run(A, 50, { exit: { code: 6 }, final: true });
  for (const name of ['manual-1', 'manual-2', 'manual-3']) {
    mkdirSync(join(fx.state, 'dispatch', name), { recursive: true });
    writeFileSync(join(fx.state, 'dispatch', name, 'run.json'), JSON.stringify({ id: name, task: `T-${name.toUpperCase()}`, provider: 'claude', worktree: fx.wt(name), started: '2026-11-01T12:00:00.000Z', pid: 1 }));
  }
  const out = laneOutcomes({ state: fx.state, probe: GONE, limit: 2 });
  assert.deepEqual(out.map((v) => [v.task, v.verdict]), [[A, 'failed'], ['T-MANUAL-2', 'crashed'], ['T-MANUAL-3', 'crashed']]);
});

test('an empty or missing state folder has no verdicts', (t) => {
  const fx = fixture(t);
  assert.deepEqual(laneOutcomes({ state: fx.state }), []);
  assert.deepEqual(laneOutcomes({ state: join(fx.state, 'absent') }), []);
});

test('a Mirror tab dispatch is read from its launch record', (t) => {
  const fx = fixture(t), worktree = fx.wt(A);
  mkdirSync(worktree, { recursive: true });
  const name = `${A}-${createHash('sha1').update(worktree).digest('hex').slice(0, 8)}`;
  const dir = join(fx.state, 'mirror', name), file = join(dir, 'record.json');
  mkdirSync(dir, { recursive: true });
  const record = { harness: 'mirror', task: A, worktree, provider: 'reflection', prepared: '2026-11-01T12:05:00.000Z', started: '2026-11-01T12:06:00.000Z', phase: 'exec', pid: 4242, session: 'conversation-1', exec: null, ended: null };
  const write = extra => writeFileSync(file, JSON.stringify({ ...record, ...extra }));
  const read = (extra = {}) => one(laneOutcomes({ state: fx.state, worktrees: [clean(worktree)], probe: GONE, ...extra }), A);
  fx.run(A, 0, { exit: { code: 9 } }); // the newer Mirror launch replaces this older failure
  write({});
  assert.deepEqual([read({ probe: () => 'python3 /bin/mirror exec -' }).verdict, read({ probe: () => 'mirror exec -' }).source], ['running', 'mirror']);
  assert.match(read({ probe: () => undefined }).reason, /ps cannot read/);
  assert.equal(read({ probe: () => 'sleep 60' }).verdict, 'unknown', 'a reused pid cannot prove a live Mirror turn');
  const failure = { kind: 'credentials', message: 'missing key' };
  for (const state of ['failed', 'interrupted']) {
    write({ phase: 'ended', pid: null, ended: '2026-11-01T13:00:00.000Z', exec: { state, failure, exit: { code: 1 } } });
    assert.deepEqual([read().verdict, read().failure, read().reason, read().ended], ['failed', failure, 'credentials: missing key', '2026-11-01T13:00:00.000Z']);
  }
  write({ phase: 'ended', pid: null, ended: '2026-11-01T13:00:00.000Z', exec: { state: 'answered', failure: null, exit: { code: 0 } } });
  assert.equal(read().verdict, 'ended');
  assert.equal(read({ worktrees: [clean(worktree, { unpushed: 2 })] }).verdict, 'unlanded');
  assert.equal(read({ worktrees: [clean(worktree, { dirty: 1 })], prs: [{ number: 42, ids: [A] }] }).pr, 42);
  // A failed exec is still running while its later interactive view is alive.
  write({ phase: 'interactive', exec: { state: 'interrupted', failure } });
  assert.equal(read({ probe: () => 'mirror --conversation-id conversation-1' }).verdict, 'running');
  fx.run(A, 10, { exit: { code: 9 } });
  write({ prepared: '2026-11-01T12:15:00.000Z', phase: 'ended', pid: null, exec: { state: 'answered' } });
  assert.equal(read().verdict, 'ended', 'a newer prepared resume sorts after another source even when its original start is older');
});

test('a missing or cut-short Mirror launch record is unknown with its reason', (t) => {
  const fx = fixture(t), worktree = fx.wt(A);
  const dir = join(fx.state, 'mirror', `${A}-${createHash('sha1').update(worktree).digest('hex').slice(0, 8)}`);
  mkdirSync(dir, { recursive: true });
  fx.run(A, 0, { exit: { code: 0 } }); // unreadable newer Mirror evidence must not reveal an older success
  const read = () => one(laneOutcomes({ state: fx.state, worktrees: [clean(worktree, { branch: `feat/${A.toLowerCase()}-fixture` })], probe: GONE }), A);
  assert.deepEqual([read().verdict, read().reason], ['unknown', 'the Mirror launch record is missing']);
  writeFileSync(join(dir, 'record.json'), '{"phase":"ended"');
  assert.deepEqual([read().verdict, read().reason], ['unknown', 'the Mirror launch record is unreadable (not valid JSON)']);
});

test('a background Claude dispatch has a verdict', (t) => {
  const fx = fixture(t), jobs = join(fx.state, 'jobs');
  const id = `${A.toLowerCase()}-20261101T120500Z-abcd`, dir = join(fx.state, 'dispatch-bg'), worktree = fx.wt(A);
  mkdirSync(dir, { recursive: true }); mkdirSync(join(jobs, 'job-1'), { recursive: true });
  const file = join(dir, `${id}.json`), jobfile = join(jobs, 'job-1', 'state.json');
  const record = { id, task: A, worktree, provider: 'claude', started: '2026-11-01T12:05:00.000Z', ended: null, launch_exit_code: 0, job_id: 'job-1', job: { state: 'working', sessionId: 'session-1' } };
  writeFileSync(file, JSON.stringify(record));
  const job = extra => writeFileSync(jobfile, JSON.stringify({ sessionId: 'session-1', state: 'working', ...extra }));
  const read = (extra = {}) => one(laneOutcomes({ state: fx.state, jobs, probe: GONE, worktrees: [clean(worktree)], ...extra }), A);
  fx.run(A, 0, { exit: { code: 9 } });
  job({});
  assert.deepEqual([read().verdict, read().source, read().session, read().job_id], ['running', 'background', 'session-1', 'job-1']);
  job({ state: 'done', ended: '2026-11-01T13:00:00.000Z' });
  assert.deepEqual([read().verdict, read().ended], ['ended', '2026-11-01T13:00:00.000Z']);
  assert.equal(read({ worktrees: [clean(worktree, { dirty: 1 })] }).verdict, 'unlanded');
  for (const state of ['failed', 'stopped', 'cancelled']) {
    const failure = { kind: 'subprocess', message: 'worker stopped' };
    job({ state, failure });
    assert.deepEqual([read().verdict, read().failure, read().reason], ['failed', failure, 'subprocess: worker stopped']);
  }
  job({ state: 'done', sessionId: 'another-session' });
  assert.deepEqual([read().verdict, read().reason], ['unknown', 'the Claude job id now names another session']);
  writeFileSync(file, JSON.stringify({ ...record, job: { state: 'done', sessionId: 'session-1' }, ended: '2026-11-01T13:00:00.000Z' }));
  rmSync(jobfile);
  assert.equal(read().verdict, 'ended', 'the launch retains its terminal evidence after Claude prunes the job');
  writeFileSync(join(dir, `${id.replace(/abcd$/, 'eeee')}.json`), JSON.stringify({ ...record,
    started: '2026-11-01T12:05:00.500Z', job: { state: 'failed', sessionId: 'session-1', failure: 'newer failure' } }));
  assert.deepEqual([read().verdict, read().failure], ['failed', 'newer failure'], 'launches in the same second are ordered by their recorded millisecond starts');
});

test('a missing or cut-short background record or job is unknown with its reason', (t) => {
  const fx = fixture(t), jobs = join(fx.state, 'jobs'), worktree = fx.wt(A);
  mkdirSync(join(jobs, 'job-1'), { recursive: true });
  const jobfile = join(jobs, 'job-1', 'state.json');
  writeFileSync(jobfile, JSON.stringify({ name: `${A} fixture`, cwd: worktree, state: 'done', sessionId: 'session-1' }));
  fx.run(A, 0, { exit: { code: 0 } }); // missing newer launch evidence must never expose an older success
  const read = () => one(laneOutcomes({ state: fx.state, jobs, probe: GONE, worktrees: [clean(worktree, { branch: `feat/${A.toLowerCase()}-fixture` })] }), A);
  assert.deepEqual([read().verdict, read().reason], ['unknown', 'the background launch record is missing']);
  const dir = join(fx.state, 'dispatch-bg'); mkdirSync(dir, { recursive: true });
  const file = join(dir, `${A.toLowerCase()}-20261101T120500Z-abcd.json`);
  writeFileSync(file, '{"job_id":"job-1"');
  assert.deepEqual([read().verdict, read().reason], ['unknown', 'the background launch record is unreadable (not valid JSON)']);
  writeFileSync(file, JSON.stringify({ task: A, worktree, job_id: 'job-1', launch_exit_code: 0 }));
  writeFileSync(jobfile, '{"state":"done"');
  assert.deepEqual([read().verdict, read().reason], ['unknown', 'the Claude job entry is unreadable (not valid JSON)']);
  rmSync(jobfile);
  assert.deepEqual([read().verdict, read().reason], ['unknown', 'the Claude job entry is missing and no terminal state was recorded']);
});
