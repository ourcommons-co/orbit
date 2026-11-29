// Chain watch (docs/OPS-MENU.md, "Chain watch").
// A supervisor once hand-built a Ghostty tab that tailed a chain run's log.jsonl through jq, one short line
// per event, because the orchestrator's agents run where nobody watches. ops/chain_watch.mjs keeps that view
// (`wt chain`):
//   renders one line per event          the hand-built watch's fields from a fixture log, through the module and
//                                       the command, reading only fields the run-log contract promises
//   derives every chain state           building, pushing, needs you, handing over, finished and stopped from
//                                       fixture logs, run.json and the supervisor's status; pr-opened in the
//                                       contract and docs/BATCH.md
//   progress counts units done of planned
//                                       X/Y and the percentage for capped and uncapped plans
//   lock held by the unit agent         the badge for a held, a foreign-held and a stale lock, and through the
//                                       real process tree
//   renders live runs as a grid         one, two, four and five runs at a wide and a narrow width, the command,
//                                       and the shared tick redrawing a focused pane only on new generations.
// CI's runner has no zsh, so the menu wiring is pinned twice: source-level assertions that always run, and
// the real builder against a throwaway main checkout wherever zsh exists.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ancestorsOf, counts, eventLine, isLive, lockHeldByRun, observe, parseLog, plannedUnits, progress, readRuns, renderPanel, runState, sessionStatus, tile, useMergeLock,
} from '../ops/chain_watch.mjs';
import * as QUIET from '../ops/chain_watch.mjs';
import { fit, visibleWidth } from '../ops/clean_view.mjs';
import * as LOCK from './fixtures/merge-lock-adapter.mjs';
import { EVENTS, validateEvent } from '../chain/run.mjs';
import { scanBatchClaims } from '../ops/batch_claims.mjs';
import { readerClock } from './helpers/reader-clock.mjs';
import { adoptFixture, LOCK_ADAPTER } from './helpers/ops-fixture.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

// The merge lock is the project's (its adapter's): these tests use a stand-in shaped like a merge coordinator's.
const { LOCK_STALE_MS } = LOCK;
useMergeLock(LOCK);

const OPS = fileURLToPath(new URL('../ops/', import.meta.url)).replace(/\/$/, '');
const WATCH = join(OPS, 'chain_watch.mjs');
const VIEW = join(OPS, 'ops_view.sh');
const AGENTS = join(OPS, 'agents.zsh');
const read = (f) => readFileSync(f, 'utf8');
const MENU = read(join(OPS, 'ops_menu.zsh'));
const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner); the source-level tests pin this contract';
const body = (src, name) => src.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`defines ${name}()`);
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

// A run's events in the shapes run.mjs writes, modelled on units-2026-09-29 (times in UTC).
const S = 'f0a3b2c1-0000-4000-8000-000000000001';
const RUN = [
  { ts: '2026-09-29T12:29:05Z', event: 'run-init', session_id: null, run_id: 'units-x', batch: 'units', plan: 'docs/batches/units/PLAN.md', plan_sha256: 'ab', first_unit: 67 },
  { ts: '2026-09-29T12:29:40Z', event: 'supervisor-start', session_id: S, run_id: 'units-x', first_unit: 67 },
  { ts: '2026-09-29T12:30:02Z', event: 'agent-launched', session_id: S, unit: 67, pid: 4242, model: 'opus', budget_usd: 60, guard_stopped: false },
  { ts: '2026-09-29T12:30:30Z', event: 'unit-start', session_id: S, unit: 67, plan_unit: 'u67', tasks: ['T-AAAAAAAAAAAA'] },
  { ts: '2026-09-29T15:02:11Z', event: 'unit-end', session_id: S, unit: 67, pr: 1018, merge_sha: '50931ef71e2d4c0a9b8f7e6d5c4b3a2918273645', closed: ['T-AAAAAAAAAAAA', 'T-BBBBBBBBBBBB'], routed: ['T-CCCCCCCCCCCC'] },
  { ts: '2026-09-29T15:02:40Z', event: 'context', session_id: S, unit: 67, pct: 39.6 },
  { ts: '2026-09-29T15:03:00Z', event: 'handover-ready', session_id: S, unit: 67, next_unit: 68 },
  { ts: '2026-09-29T23:26:09Z', event: 'unit-end', session_id: S, unit: 70, pr: 1025, merge_sha: null, closed: [], routed: ['T-DDDDDDDDDDDD'] },
  { ts: '2026-09-29T23:26:20Z', event: 'stop', session_id: S, unit: 70, reason: 'wall-clock: #1025 is green but blocked on the financial-ratchet lock' },
  { ts: '2026-09-29T23:27:00Z', event: 'supervisor-stop', session_id: S, reason: 'wall-clock: stopped' },
];
const WATCH_LINES = [
  '12:29  run-init  unit -',
  '12:29  supervisor-start  unit -',
  '12:30  agent-launched  unit 67',
  '12:30  unit-start  unit 67',
  '15:02  unit-end  unit 67  PR #1018  50931ef71  closed 2  routed 1',
  '15:02  context  unit 67  ctx 39.6%',
  '15:03  handover-ready  unit 67',
  '23:26  unit-end  unit 70  PR #1025  closed 0  routed 1',
  '23:26  stop  unit 70  wall-clock: #1025 is green but blocked on the financial-ratchet lock',
  '23:27  supervisor-stop  unit -  wall-clock: stopped',
];
const jsonl = (events) => `${events.map((e) => JSON.stringify(e)).join('\n')}\n`;

// A plan snapshot as run.json holds it: `units` plan units, the unit cap, and the run's first unit.
const runJson = (units, cap, { firstUnit = 1, repeat = false } = {}) => ({
  run_id: 'r', first_unit: firstUnit,
  supervisor_pid: process.pid, supervisor_started_at: new Date().toISOString(),
  plan_snapshot: { units: Array.from({ length: units }, (_, i) => ({ id: `u${i + 1}`, ...(repeat && i === units - 1 ? { repeat: true } : {}) })), limits: { unit_cap: cap, wall_clock_hours: 6 } },
});

// runsDir(t, {run: events}): a .orbit/chain folder with one log per run, its run.json and its grant.
function runsDir(t, runs, { json = runJson(3, 12), authorised = true } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ops-chain-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [run, events] of Object.entries(runs)) {
    mkdirSync(join(dir, run));
    writeFileSync(join(dir, run, 'log.jsonl'), jsonl(events));
    writeFileSync(join(dir, run, 'run.json'), JSON.stringify({ ...json, run_id: run }));
    if (authorised) writeFileSync(join(dir, run, 'authorisation.md'), 'The operator grants this run.\n');
  }
  return dir;
}
const watch = (args, env = {}) => spawnExited(process.execPath, [WATCH, ...args], { encoding: 'utf8', env: hermeticEnv({ TZ: 'UTC', ORBIT_ADAPTER: LOCK_ADAPTER, ORBIT_BASE: 'staging', ...env }) });

// A live run: its supervisor started an hour before `AT` (see the state fixtures below).
const T0 = Date.parse('2026-10-03T00:00:00Z');
const AT = T0 + 60 * 60_000;
const ts = (m) => new Date(T0 + m * 60_000).toISOString().replace(/\.\d+Z$/, 'Z');
const SUP = 'f0a3b2c1-0000-4000-8000-00000000000a', A1 = 'f0a3b2c1-0000-4000-8000-0000000000a1', A2 = 'f0a3b2c1-0000-4000-8000-0000000000a2';
const START = [
  { ts: ts(0), event: 'run-init', session_id: SUP, run_id: 'r', batch: 'b', plan: 'docs/batches/b/PLAN.md', plan_sha256: 'ab', first_unit: 1 },
  { ts: ts(1), event: 'supervisor-start', session_id: SUP, run_id: 'r', first_unit: 1 },
  { ts: ts(2), event: 'agent-launched', session_id: A1, unit: 1, pid: 4242, model: 'opus', budget_usd: 60 },
  { ts: ts(3), event: 'agent-start', session_id: A1, unit: 1 },
  { ts: ts(4), event: 'backlog-refreshed', session_id: A1, unit: 1, closable: 0, unblockable: 0, needs_human: 3 },
];
const ev = {
  launched: (u, pid, m, s) => ({ ts: ts(m), event: 'agent-launched', session_id: s, unit: u, pid, model: 'opus', budget_usd: 60 }),
  agentStart: (u, m, s) => ({ ts: ts(m), event: 'agent-start', session_id: s, unit: u }),
  unitStart: (u, m, s = A1) => ({ ts: ts(m), event: 'unit-start', session_id: s, unit: u, plan_unit: `u${u}`, tasks: ['T-AAAAAAAAAAAA'] }),
  prOpened: (u, pr, m, s = A1) => ({ ts: ts(m), event: 'pr-opened', session_id: s, unit: u, pr }),
  unitEnd: (u, pr, m, s = A1) => ({ ts: ts(m), event: 'unit-end', session_id: s, unit: u, pr, merge_sha: 'abcdef0123456789', closed: ['T-AAAAAAAAAAAA'], routed: [] }),
  context: (u, m, s = A1) => ({ ts: ts(m), event: 'context', session_id: s, unit: u, pct: 41 }),
  handover: (u, m, s = A1) => ({ ts: ts(m), event: 'handover-ready', session_id: s, unit: u, next_unit: u + 1 }),
  stop: (u, reason, m, s = A1) => ({ ts: ts(m), event: 'stop', session_id: s, unit: u, reason }),
  supStop: (reason, m) => ({ ts: ts(m), event: 'supervisor-stop', session_id: SUP, reason }),
};
const state = (events, o = {}) => runState({ events, runJson: runJson(3, 12), at: AT, ...o });
const brief = (s) => ({ state: s.state, unit: s.unit, pr: s.pr, ...(s.reason ? { reason: s.reason } : {}) });

// ── renders one line per event ──

test('chain watch renders one line per event: local time, event, unit, PR, merge SHA, closed and routed counts, context % and reason', (t) => {
  assert.deepEqual(RUN.map((e) => eventLine(e, { timeZone: 'UTC' })), WATCH_LINES);
  assert.equal(eventLine({ ts: '2026-09-29T15:03:00Z', event: 'handover-ready', unit: null, next_unit: 68 }, { timeZone: 'UTC' }), '15:03  handover-ready  unit 68', 'no unit: the next unit');
  assert.equal(eventLine({ ts: 'garbage', event: 'agent-start', unit: 0 }, { timeZone: 'UTC' }), '--:--  agent-start  unit 0', 'unit 0 is a unit');
  assert.equal(eventLine({ ts: '2026-09-29T12:29:05Z', event: 'x' }, { timeZone: 'Australia/Sydney' }), '22:29  x  unit -', 'local time is the reader\'s zone');
  assert.equal(eventLine(ev.prOpened(3, 1141, 0), { timeZone: 'UTC' }), '00:00  pr-opened  unit 3  PR #1141');
  // a half-written last line is skipped, never fatal
  assert.deepEqual(parseLog(`${jsonl(RUN.slice(0, 2))}{"ts":"2026-09-29T`).map((e) => e.event), ['run-init', 'supervisor-start']);
  // the command prints the same lines for a named run, with a heading
  const dir = runsDir(t, { 'units-x': RUN });
  const r = watch(['--runs', dir, 'units-x']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trimEnd().split('\n'), ['chain units-x', ...WATCH_LINES]);
  assert.equal(watch(['--runs', dir, 'nope']).status, 1, 'an unknown run is an error');
  // every field the line reads is one the run-log contract promises a watcher (run.mjs EVENTS)
  const promised = new Set(Object.values(EVENTS).flatMap((s) => [...Object.keys(s.required ?? {}), ...Object.keys(s.optional ?? {})]));
  const src = read(WATCH);
  const lineFn = src.slice(src.indexOf('export function eventLine'), src.indexOf('export function isLive'));
  const read_ = [...new Set([...lineFn.matchAll(/\be\.([a-z_]+)/g)].map((m) => m[1]))].filter((f) => !['ts', 'event'].includes(f));
  assert.deepEqual(read_.sort(), ['closed', 'merge_sha', 'next_unit', 'pct', 'pr', 'reason', 'routed', 'unit']);
  for (const f of read_) assert.ok(promised.has(f), `${f} is in the run-log contract`);
});

test('a run is live while its supervisor runs: a finished or long-dead run is not, a restarted one is again', () => {
  const run = runJson(3, 12);
  assert.equal(isLive(RUN), false, 'its last lifecycle event is supervisor-stop');
  assert.equal(isLive(START, { at: AT, run }), true);
  // a supervisor that died without logging its stop stops counting once the wall clock and an hour have passed
  assert.equal(isLive(START, { at: T0 + 8 * 3_600_000, wallClockHours: 6, run }), false);
  assert.equal(isLive(START, { at: T0 + 8 * 3_600_000, wallClockHours: 8, run }), true);
  assert.equal(isLive([...RUN, { ts: '2026-09-30T01:00:00Z', event: 'supervisor-start', session_id: S, run_id: 'units-x', first_unit: 71 }], { at: Date.parse('2026-09-30T01:30:00Z'), run }), true);
});

test('BF-MUZ3K8GI8I0Z: dead supervisor at handover-ready is stopped at 2/9, unclaimed, and absent from the live count and picker', (t) => {
  const now = new Date().toISOString();
  const events = [...START, ev.unitEnd(1, 101, 10), ev.unitEnd(2, 102, 20), ev.handover(2, 21)].map(e => ({ ...e, ts: now }));
  const json = runJson(9, 9);
  json.plan_snapshot.limits.wall_clock_hours = 24;
  json.plan_snapshot.units.forEach((u, i) => { u.scope = { tasks: [`T-QUEUED00000${i}`] }; });
  const dir = runsDir(t, { orphan: events, successor: events.slice(0, 2) }, { json });
  // This real PID exists, but started long after the recorded supervisor: pidAlive rejects reuse.
  writeFileSync(join(dir, 'orphan', 'run.json'), JSON.stringify({ ...json, run_id: 'orphan', supervisor_started_at: '2000-01-01T00:00:00Z' }));
  const tiles = observe(readRuns(dir), { sessions: join(dir, 'none'), stateDir: join(dir, 'none') });
  const orphan = tiles.find(r => r.run === 'orphan');
  assert.deepEqual([orphan.live, orphan.state, orphan.done, orphan.planned], [false, 'stopped', 2, 9]);
  assert.deepEqual(counts(tiles), { live: 1, needs: 0 });
  assert.ok(Object.values(scanBatchClaims(dir).claims).every(c => c.run === 'successor'));
  const count = join(dir, 'count');
  const panel = watch(['--tiles', '--runs', dir, '--count-file', count]);
  assert.equal(panel.status, 0, panel.stderr);
  assert.equal(read(count), '1 0\n');
  const picker = watch(['--runs', dir]);
  assert.equal(picker.status, 0, picker.stderr);
  assert.match(picker.stdout, /^chain successor \(live\)/);
});

test('program settlement and unreadable program logs stop member tiles and claims even while the PID is alive', async (t) => {
  const p = await programFixture(t), member = p.member();
  member.append('supervisor-start', { session_id: 'sup', run_id: member.runId, first_unit: 1 });
  member.append('handover-ready', { unit: 2, next_unit: 3 });
  const file = join(member.dir, 'run.json'), json = JSON.parse(read(file));
  json.plan_snapshot.units[0].scope.tasks = ['T-QUEUED000001'];
  writeFileSync(file, JSON.stringify(json));
  p.log('run-started', { attempt: SUP, stage: 'engine', lane: 0, run_id: member.runId, plan: json.plan, first_unit: 1, supervisor_pid: process.pid, supervisor_session_id: 'sup' });
  const tiles = () => observe(readRuns(p.runRoot, { root: p.root }), { sessions: join(p.home, 'none'), stateDir: join(p.root, '.orbit') });
  const claims = () => scanBatchClaims(p.runRoot, { root: p.root });
  assert.equal(tiles()[0].live, true, 'legacy program run takes its PID from run-started');
  assert.ok(claims().claims['T-QUEUED000001']);
  p.log('run-ended', { run_id: member.runId, stage: 'engine', lane: 0, reason: 'launch-failed: supervisor-exited', units_done: [], cost_usd: 0, cost_unknown: false, uncovered_launches: 0, throttled: 0 });
  assert.equal(tiles()[0].live, false, 'program settlement outranks a PID that still answers');
  assert.deepEqual(claims().claims, {});
  const cli = watch(['--tiles', '--runs', p.runRoot], { CHAIN_PROGRAMS_DIR: join(p.root, '.orbit', 'programs') });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(plain(cli.stdout), /^Chain runs {2}none live/);
  writeFileSync(join(p.dir, 'log.jsonl'), '{broken}\n');
  assert.equal(tiles()[0].state, 'stopped');
  assert.match(claims().errors[member.runId], /invalid run log JSON/);
  rmSync(join(p.dir, 'log.jsonl'));
  assert.equal(tiles()[0].live, false);
  assert.match(claims().errors[member.runId], /missing log.jsonl/);
});

// ── derives every chain state (AC2) ──

test('derives every chain state: building, pushing, needs you, handing over, finished and stopped, from fixture logs', () => {
  // building: a unit started and has no PR yet (and before it, the first unit being set up)
  assert.deepEqual(brief(state(START)), { state: 'building', unit: 1, pr: null }, 'the first agent reading and acking');
  const building = [...START, ev.unitStart(1, 5)];
  assert.deepEqual(brief(state(building)), { state: 'building', unit: 1, pr: null });
  assert.equal(state(building).planUnit, 'u1');
  // pushing: the unit logged pr-opened, or one of the run's agents holds the merge-coordinator lock
  const pushing = [...building, ev.prOpened(1, 1141, 20)];
  assert.deepEqual(brief(state(pushing)), { state: 'pushing', unit: 1, pr: 1141 });
  assert.deepEqual(brief(state(building, { lockHeld: true, lockPr: 1150 })), { state: 'pushing', unit: 1, pr: 1150 }, 'the lock alone: its PR');
  // handing over: unit-end or handover-ready, until the next unit-start
  const ended = [...pushing, ev.unitEnd(1, 1141, 40)];
  assert.deepEqual(brief(state(ended)), { state: 'handing-over', unit: 1, pr: 1141 });
  assert.equal(state(ended).nextUnit, 2);
  assert.equal(state(ended, { lockHeld: true, lockPr: 1160 }).state, 'handing-over', 'pushing lasts until unit-end');
  const relaunched = [...ended, ev.context(1, 41), ev.handover(1, 42), ev.launched(2, 4343, 43, A2), ev.agentStart(2, 44, A2)];
  assert.deepEqual(brief(state(relaunched)), { state: 'handing-over', unit: 1, pr: 1141 }, 'the successor acking');
  const next = [...relaunched, ev.unitStart(2, 46, A2)];
  assert.deepEqual(brief(state(next)), { state: 'building', unit: 2, pr: null }, 'the next unit-start');
  // a continuing agent: unit-end, then its own next unit-start, with no handover
  assert.deepEqual(brief(state([...ended, ev.context(1, 41), ev.unitStart(2, 42)])), { state: 'building', unit: 2, pr: null });
  // needs you: the supervisor waits on a permission prompt or question, or the run is blocked on a human
  assert.deepEqual(brief(state(building, { supervisor: 'waiting' })), { state: 'needs-you', unit: 1, pr: null, reason: 'the supervisor is asking you' });
  assert.match(state(pushing, { authorised: false }).reason, /no authorisation\.md/, 'run.mjs next: blocked, authorisation-missing');
  for (const supervisor of ['working', null]) assert.equal(state(building, { supervisor }).state, 'building', `a ${supervisor} supervisor is not waiting on you`);
  // a supervisor that asked in prose ended its turn: idle past the grace, nothing but you wake it
  assert.equal(state(building, { supervisor: 'idle', supervisorSince: AT - 30_000 }).state, 'building', 'idle for a moment, between turns');
  assert.deepEqual(brief(state(building, { supervisor: 'idle', supervisorSince: AT - 5 * 60_000 })), { state: 'needs-you', unit: 1, pr: null, reason: 'the supervisor is idle, waiting on you' });
  assert.equal(state(building, { supervisor: 'idle' }).state, 'needs-you', 'idle since an unknown time');
  // finished: every planned unit done, while the supervisor reports and after it stopped
  const all = [...next, ev.unitEnd(2, 1142, 60, A2), ev.unitStart(3, 61, A2), ev.unitEnd(3, 1143, 62, A2), ev.stop(3, 'plan-complete', 63, A2)];
  assert.equal(state(all).state, 'finished');
  const allDone = state([...all, ev.supStop('plan-complete', 64)]);
  assert.deepEqual([allDone.state, allDone.live], ['finished', false]);
  assert.equal(state(all, { supervisor: 'waiting' }).state, 'needs-you', 'a question outranks the rest');
  // stopped: ended any other way, with its reason; first the agent's stop, then the supervisor's
  const stopped = [...ended, ev.stop(1, 'base-red: observe timed out', 41)];
  assert.deepEqual(brief(state(stopped)), { state: 'stopped', unit: 1, pr: 1141, reason: 'base-red: observe timed out' });
  const over = state([...stopped, ev.supStop('base-red: stopped after unit 1', 42)]);
  assert.deepEqual([over.state, over.live, over.reason], ['stopped', false, 'base-red: stopped after unit 1']);
  assert.match(state(building, { at: T0 + 8 * 3_600_000 }).reason, /without supervisor-stop/, 'a supervisor that died');
  // logs from before 2026-10-03 logged agent-launched after a short agent's own stop: still that agent's stop
  const late = [...START.slice(0, 2), ev.agentStart(1, 2, A1), ev.unitStart(1, 3), ev.stop(1, 'external: billing', 4), ev.launched(1, 4242, 5, A1)];
  assert.equal(state(late).state, 'stopped');
  assert.equal(state([...stopped, ev.launched(2, 4343, 50, A2)]).state, 'handing-over', 'another agent launched after the stop: the run goes on');

  // pr-opened is a contract event, and every fixture line meets the contract
  assert.deepEqual(EVENTS['pr-opened'], { required: { unit: 'int', pr: 'int' } });
  for (const e of [...all, ...stopped, ev.supStop('plan-complete', 64)]) assert.deepEqual(validateEvent(e), [], JSON.stringify(e));
  assert.notDeepEqual(validateEvent({ ...ev.prOpened(1, 1141, 0), pr: null }), [], 'pr-opened names its PR');
  // and the contract says so: docs/BATCH.md lists it as the agent's event
  assert.match(read(fileURLToPath(new URL('../docs/BATCH.md', import.meta.url))), /^\| `pr-opened` \| agent \| `unit`, `pr`/m);
});

// ── progress counts units done of planned (AC3) ──

test('progress counts units done of planned: X units ended of the plan snapshot\'s units capped by unit_cap', () => {
  const twoEnded = [...START, ev.unitStart(1, 5), ev.unitEnd(1, 1141, 10), ev.unitStart(2, 11), ev.unitEnd(2, 1142, 20), ev.unitEnd(2, 1142, 21)];
  // uncapped: 4 units under a cap of 12; a recovered unit that logged unit-end twice counts once
  assert.deepEqual(progress(twoEnded, runJson(4, 12)), { done: 2, planned: 4, pct: 50 });
  // capped: 12 units, cap 5
  assert.equal(plannedUnits(runJson(12, 5)), 5);
  assert.deepEqual(progress(twoEnded, runJson(12, 5)), { done: 2, planned: 5, pct: 40 });
  // a run that starts at unit 2 can reach only the units from there on; a repeating last unit runs to the cap
  assert.equal(plannedUnits(runJson(12, 12, { firstUnit: 2 })), 11);
  assert.deepEqual(progress(twoEnded.slice(0, 7), runJson(12, 12, { firstUnit: 2 })), { done: 1, planned: 11, pct: 9 });
  assert.equal(plannedUnits(runJson(3, 6, { repeat: true })), 6);
  // no plan snapshot (a run from before run.json): units done, no total
  assert.deepEqual(progress(twoEnded, null), { done: 2, planned: null, pct: null });
  assert.deepEqual(progress(twoEnded, runJson(1, 12)), { done: 2, planned: 1, pct: 100 }, 'never above 100%');
  // the tile reads X/Y and the percentage
  const t = tile({ run: 'r', events: twoEnded, runJson: runJson(12, 5), authorised: true, wallClockHours: 6 }, { at: AT });
  assert.match(plain(renderPanel([t], { width: 60, at: AT })), /█+░+ 2\/5 {2}40%/);
});

// ── lock held by the unit agent (AC4) ──

test('lock held by the unit agent: a badge while one of the run\'s agents holds a live lock, none for a foreign holder or a stale lock', async (t) => {
  const events = [...START, ev.unitStart(1, 5)];
  const alive = () => true;
  const lock = (o) => ({ pid: 4242, pr: 1141, startedAt: new Date(AT - 60_000).toISOString(), tookOverStale: null, ...o });
  // held: the lock's pid is the agent the run launched, or the prepare process under it (its parent chain)
  assert.equal(lockHeldByRun(lock(), events, { at: AT, isAlive: alive }), true);
  assert.equal(lockHeldByRun(lock({ pid: 5555 }), events, { at: AT, isAlive: alive, ancestors: [5000, 4242] }), true);
  // a foreign holder: another lane's prepare
  assert.equal(lockHeldByRun(lock({ pid: 7777 }), events, { at: AT, isAlive: alive, ancestors: [7000, 300] }), false);
  // stale per merge-coordinator.mjs: expired, its holder dead, or unreadable
  assert.equal(lockHeldByRun(lock({ startedAt: new Date(AT - LOCK_STALE_MS - 1000).toISOString() }), events, { at: AT, isAlive: alive }), false);
  assert.equal(lockHeldByRun(lock(), events, { at: AT, isAlive: () => false }), false);
  assert.equal(lockHeldByRun(null, events, { at: AT, isAlive: alive }), false);
  assert.deepEqual(ancestorsOf(5555, new Map([[5555, 5000], [5000, 4242], [4242, 1], [1, 0]])), [5000, 4242]);
  // the badge
  const r = { run: 'r', events, runJson: runJson(3, 12), authorised: true, wallClockHours: 6 };
  assert.match(plain(renderPanel([tile(r, { at: AT, lockHeld: true, lockPr: 1141 })], { width: 60, at: AT })), /🚀 pushing +🔒 lock │/);
  assert.doesNotMatch(plain(renderPanel([tile(r, { at: AT })], { width: 60, at: AT })), /🔒/);

  // Through the real process tree and lock file: an "agent" shell whose child holds the lock, then a foreign holder.
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-chain-lock-')));
  // The agent shell and the sleep it starts share one group, which the teardown ends and reaps before base goes.
  const agent = spawn('sh', ['-c', 'sleep 30 & echo $!; wait'], { stdio: ['ignore', 'pipe', 'ignore'], detached: true });
  ownedProcesses(t, base)(agent.pid);
  const holder = Number(await new Promise((done) => agent.stdout.once('data', (d) => done(String(d).trim()))));
  const now = Date.now();
  const live = [{ ...START[0], ts: new Date(now - 120_000).toISOString().replace(/\.\d+Z$/, 'Z') },
    { ...START[1], ts: new Date(now - 60_000).toISOString().replace(/\.\d+Z$/, 'Z') }, { ...START[2], pid: agent.pid }, ev.unitStart(1, 5)];
  const writeLock = (pid) => writeFileSync(join(base, 'merge-coordinator.lock'), `${JSON.stringify({ pid, pr: 1141, startedAt: new Date().toISOString() })}\n`);
  const badge = () => observe([{ run: 'r', events: live, runJson: runJson(3, 12), authorised: true, wallClockHours: 6 }], { stateDir: base, sessions: base })[0];
  writeLock(holder);
  assert.deepEqual([badge().lock, badge().state, badge().pr], [true, 'pushing', 1141], 'the agent\'s child holds it');
  writeLock(process.pid);
  assert.equal(badge().lock, false, 'the test runner holds it: a foreign holder');
  // the supervisor's status comes from its live registry record, with the time it took that status
  writeFileSync(join(base, `${process.pid}.json`), JSON.stringify({ pid: process.pid, sessionId: SUP, status: 'idle', statusUpdatedAt: 1700000000000 }));
  assert.deepEqual(sessionStatus(SUP, base), { status: 'idle', since: 1700000000000 });
  assert.equal(sessionStatus('another-session', base), null);
  assert.equal(badge().state, 'needs-you', 'an idle supervisor on a live run');
});

// ── renders live runs as a grid (AC5) ──

test('renders live runs as a grid: up to four tiles, two per row when they fit, one per row when narrow, the rest one line each', (t) => {
  const run = (i) => ({ run: `run-${i}`, events: [...START, ev.unitStart(1, 5), ev.prOpened(1, 1140 + i, 6)], runJson: runJson(3, 12), authorised: true, wallClockHours: 6 });
  const tiles = (n) => Array.from({ length: n }, (_, i) => tile(run(i + 1), { at: AT, lockHeld: i === 0, lockPr: 1141 }));
  const tops = (lines) => lines.filter((l) => l.includes('╭')).map((l) => (l.match(/╭/g) ?? []).length);
  for (const [width, cols] of [[100, 2], [50, 1]]) {
    for (const n of [1, 2, 4, 5]) {
      const lines = plain(renderPanel(tiles(n), { width, at: AT })).split('\n');
      const boxed = Math.min(n, 4);
      assert.equal(lines.length, 1 + 6 * Math.ceil(boxed / cols) + Math.max(0, n - 4), `${n} run(s) at ${width}: ${lines.join('\n')}`);
      assert.match(lines[0], new RegExp(`^Chain runs {2}${n} live$`));
      const perRow = cols === 2 ? Array.from({ length: Math.ceil(boxed / 2) }, (_, i) => Math.min(2, boxed - 2 * i)) : Array(boxed).fill(1);
      assert.deepEqual(tops(lines), perRow, `tiles per row, ${n} run(s) at ${width}`);
      for (const l of lines) assert.ok(visibleWidth(l) <= width, `${visibleWidth(l)} > ${width}: ${l}`);
      for (let i = 1; i <= boxed; i++) assert.ok(lines.some((l) => l.includes(`run-${i}`)), `run-${i} has a tile`);
      const fifth = '🚀 pushing  run-5  0/3   0%  54m ago  unit 1 · PR #1145 · u1';
      if (n === 5) assert.equal(lines.at(-1), plain(fit(fifth, width)), 'the fifth run: one line, no box, cut to the pane');
      if (n === 5 && width === 100) assert.equal(lines.at(-1), fifth);
    }
  }
  // a tile: state, X/Y with a percentage bar, the current unit and its PR, the lock badge, the last event's age
  const one = plain(renderPanel(tiles(1), { width: 60, at: AT })).split('\n');
  assert.deepEqual(one.slice(1).map((l) => visibleWidth(l)), Array(6).fill(60), 'every tile line is the tile\'s width');
  assert.match(one[1], /^╭─ run-1 ─+╮$/);
  assert.match(one[2], /^│ 🚀 pushing +🔒 lock │$/);
  assert.match(one[3], /^│ ░+ 0\/3 {3}0% │$/);
  assert.match(one[4], /^│ unit 1 · PR #1141 · u1 +│$/);
  assert.match(one[5], /^│ pr-opened · 54m ago +│$/);
  assert.equal(renderPanel([], { width: 100, at: AT }), '', 'no runs: nothing');
  // a needs-you run is flagged in the heading
  assert.match(plain(renderPanel([tile(run(1), { at: AT, supervisor: 'waiting' })], { width: 100, at: AT })).split('\n')[0], /^Chain runs {2}1 live {2}✋ 1 needs you$/);

  // the command: the panel and "<live> <needs you>" for the row, and nothing (with "0 0") when no run is shown
  const now = Date.now();
  const recent = (events) => events.map((e, i) => ({ ...e, ts: new Date(now - (events.length - i) * 60_000).toISOString().replace(/\.\d+Z$/, 'Z') }));
  const dir = runsDir(t, { 'live-run': recent([...START, ev.unitStart(1, 5)]), 'units-x': RUN });
  const env = { OPS_CLAUDE_SESSIONS: join(dir, 'none'), ORBIT_STATE_DIR: join(dir, 'none') };
  const count = join(dir, 'count');
  const r = watch(['--tiles', '--runs', dir, '--width', '100', '--count-file', count], env);
  assert.equal(r.stderr, '');
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /^Chain runs {2}1 live\n╭─ live-run ─+╮\n│ 🔨 building +│\n/);
  assert.ok(!r.stdout.includes('units-x'), 'a run that ended days ago has no tile');
  assert.equal(read(count), '1 0\n');
  const none = runsDir(t, { 'units-x': RUN });
  assert.equal(watch(['--tiles', '--runs', none, '--count-file', count], env).stdout, '', 'no run shown: nothing');
  assert.equal(read(count), '0 0\n');
  // a run that ended in the last few hours keeps its tile, as finished or stopped
  const ended = runsDir(t, { 'done-run': recent([...START, ev.unitStart(1, 5), ev.unitEnd(1, 1141, 6), ev.stop(1, 'base-red: red tip', 7), ev.supStop('base-red: red tip', 8)]) });
  assert.match(plain(watch(['--tiles', '--runs', ended, '--width', '100', '--count-file', count], env).stdout), /^Chain runs {2}none live\n[\s\S]*✗ stopped · base-red: red tip/);
  assert.equal(read(count), '0 0\n');
  assert.ok(readRuns(ended)[0].authorised, 'readRuns reads the grant');
});

test('ops tick refreshes a focused pane once per new generation and leaves other rows alone', (t) => {
  assert.match(MENU, /--bind="every\(\$_OPS_TICK\):bg-transform:sh \$\{\(q\)OPS_DIR\}\/ops_view\.sh tick \$\{\(q\)_OPS_CACHE\} \{1\} \{\*f\}"/, 'the tick knows the focused row');

  // the tick refreshes the focused row's pane once per new generation of it, and leaves other rows alone
  const c = mkdtempSync(join(tmpdir(), 'ops-chain-tick-'));
  t.after(() => rmSync(c, { recursive: true, force: true }));
  const view = (...a) => spawnSync('sh', [VIEW, ...a], { encoding: 'utf8' }).stdout;
  writeFileSync(join(c, 'menu.gen'), '1\n'); writeFileSync(join(c, 'menu.seen'), '1\n');
  writeFileSync(join(c, 'pane.__mq__'), 'QUEUE v1\n'); writeFileSync(join(c, 'gen.__mq__'), '1\n');
  assert.equal(view('tick', c, '__mq__').trim(), 'refresh-preview', 'a pane built since it was last shown');
  assert.equal(view('pane', c, '__mq__'), 'QUEUE v1\n');
  assert.equal(view('tick', c, '__mq__'), '', 'shown: nothing to do');
  writeFileSync(join(c, 'pane.__mq__'), 'QUEUE v2\n'); writeFileSync(join(c, 'gen.__mq__'), '2\n');
  assert.equal(view('tick', c, '__pull__'), '', 'another row is focused: no redraw');
  assert.equal(view('tick', c, '__mq__').trim(), 'refresh-preview');
  assert.equal(view('pane', c, '__mq__'), 'QUEUE v2\n');
  assert.equal(view('tick', c, '__mq__'), '');
  assert.equal(view('tick', c), '', 'no key (an older menu): as before');
});

test('renders live runs as a grid: the pane is as wide as fzf draws the preview, so no tile line wraps', { skip: NO_ZSH }, () => {
  // FZF_PREVIEW_COLUMNS in the shared wide layout, measured with fzf 0.74.4 through ops_fzf --size wide (a side
  // pane down to 69 columns; at 68 the pane drops under the list); no terminal (COLUMNS 0) reads as 120
  const widths = spawnSync('zsh', ['-f', '-c', `source ${JSON.stringify(AGENTS)}; for c in 0 68 69 75 80 100 120 150 200; do COLUMNS=$c _ops_pane_width; done`], { encoding: 'utf8' });
  assert.deepEqual(widths.stdout.trim().split('\n').map(Number), [68, 64, 37, 41, 44, 56, 68, 87, 118]);
  // a 120-column terminal's preview holds the 2x2 grid; a 100-column one gets one column
  const run = { run: 'r', events: [...START, ev.unitStart(1, 5)], runJson: runJson(3, 12), authorised: true, wallClockHours: 6 };
  const tops = (w) => plain(renderPanel([tile(run, { at: AT }), tile({ ...run, run: 's' }, { at: AT })], { width: w, at: AT })).split('\n')[1].match(/╭/g).length;
  assert.deepEqual([tops(68), tops(56)], [2, 1]);
});

import { browserRows, browserDetail } from '../ops/chain_watch.mjs';
import { spawnExited } from './helpers/child-status.mjs';

test('the run browser includes old runs beyond six and selected detail tracks changed events', () => {
  const runs = Array.from({ length: 8 }, (_, i) => ({ run: `run-${i}`, events: [{ event: 'supervisor-stop', ts: '2020-01-01T00:00:00Z', reason: 'operator' }], runJson: null, authorised: true, wallClockHours: 1 }));
  assert.equal(browserRows(runs).split('\n').length, 8);
  assert.match(browserDetail(runs, 'run-7'), /run-7[\s\S]*operator/);
  runs[7].events.push({ event: 'pr-opened', ts: '2020-01-01T00:01:00Z', unit: 2, pr: 77 });
  assert.match(browserDetail(runs, 'run-7'), /PR #77/);
  assert.match(browserDetail(runs.slice(0, 7), 'run-7'), /no longer available/);
  assert.match(browserRows([]), /No chain run/);
  assert.equal(browserRows(runs.slice(0, 1)).split('\n').length, 1);
});

// Every file under dir with its contents and mtime: what a read-only view must leave as it found it.
const treeState = (dir) => readdirSync(dir, { recursive: true }).sort().map((f) => {
  const s = statSync(join(dir, f));
  return s.isFile() ? `${f} ${s.mtimeMs} ${readFileSync(join(dir, f), 'utf8')}` : f;
});

test('run history change probe prints a reload only when a run changed', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'run-probe-')), runs = join(tmp, 'runs'), stamp = join(tmp, 'stamp');
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  mkdirSync(join(runs, 'old'), { recursive: true });
  writeFileSync(join(runs, 'old', 'run.json'), '{}');
  writeFileSync(join(runs, 'old', 'log.jsonl'), `${JSON.stringify(RUN[0])}\n`);
  const tick = () => {
    const before = treeState(runs);
    const r = spawnExited(process.execPath, [WATCH, '--changed', '--runs', runs, '--stamp', stamp], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(treeState(runs), before, 'the probe writes only its stamp');
    return r.stdout;
  };
  const reload = tick();
  assert.equal(reload, `unbind(every(3))+unbind(ctrl-r)+bg-cancel+reload-sync('${process.execPath}' '${WATCH}' '--runs' '${runs}' --rows)+refresh-preview\n`);
  assert.equal(tick(), '', 'nothing changed: nothing');
  appendFileSync(join(runs, 'old', 'log.jsonl'), `${JSON.stringify(RUN[1])}\n`);
  assert.equal(tick(), reload, 'an event: reload');
  assert.equal(tick(), '');
  mkdirSync(join(runs, 'new')); writeFileSync(join(runs, 'new', 'run.json'), '{}');
  assert.equal(tick(), reload, 'a new run: reload');
  assert.equal(tick(), '');
  const bad = spawnExited(process.execPath, [WATCH, '--changed', '--runs', runs], { encoding: 'utf8' });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /--changed needs --runs and --stamp/);
});

test('a quiet reading of the run and program records is reused until a record changes, a run goes live or a minute passes', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'chain-quiet-'))); t.after(() => rmSync(base, { recursive: true, force: true }));
  const runs = join(base, 'chain'), programs = join(base, 'programs'), log = join(runs, 'ended', 'log.jsonl');
  mkdirSync(join(runs, 'ended'), { recursive: true }); mkdirSync(join(programs, 'p1', 'lanes'), { recursive: true });
  writeFileSync(log, '{"event":"supervisor-start"}\n'); writeFileSync(join(programs, 'p1', 'program.json'), '{}');
  const stamp = () => QUIET.inputsStamp([runs, programs]), first = stamp();
  assert.equal(stamp(), first, 'reading changes nothing');
  appendFileSync(log, '{"event":"supervisor-stop"}\n'); const appended = stamp(); assert.notEqual(appended, first, 'an appended log line');
  mkdirSync(join(runs, 'new-run')); const added = stamp(); assert.notEqual(added, appended, 'a new run folder');
  writeFileSync(join(programs, 'p1', 'lanes', 'a.json'), '{}'); const deep = stamp(); assert.notEqual(deep, added, 'a file two folders down');
  rmSync(join(programs, 'p1', 'program.json')); assert.notEqual(stamp(), deep, 'a removed record');
  assert.notEqual(QUIET.inputsStamp([join(base, 'absent')]), QUIET.inputsStamp([]), 'a missing root is told from none');
  // Quiet: no live run, and every program ended or unreadable.
  assert.equal(QUIET.quietReading([{ live: false }], [{ terminal: true }, { error: 'unreadable' }]), true);
  assert.equal(QUIET.quietReading([{ live: true }], [{ terminal: true }]), false, 'a live run is read every pass');
  assert.equal(QUIET.quietReading([], [{ terminal: false, lanes: [] }]), false, 'a program still open is read every pass');
  const kept = { at: 1000, stamp: 's', quiet: true };
  assert.equal(QUIET.reuseReading(kept, 's', 1000 + QUIET.QUIET_REUSE_MS - 1), true);
  assert.equal(QUIET.reuseReading(kept, 's', 1000 + QUIET.QUIET_REUSE_MS), false, 'an idle tile\'s age moves on each minute');
  assert.equal(QUIET.reuseReading(kept, 'changed', 2000), false);
  assert.equal(QUIET.reuseReading({ ...kept, quiet: false }, 's', 2000), false);
  assert.equal(QUIET.reuseReading(null, 's', 2000), false); assert.equal(QUIET.reuseReading(kept, 's', 999), false, 'a clock that stepped back');
});
