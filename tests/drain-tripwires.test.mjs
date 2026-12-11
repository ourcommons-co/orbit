// The mid-run tripwires as drain applies them each tick (lib/drain-tripwires.mjs, BF-MXIY5XVM0I19): a protected-path
// escape stops the run and quarantines its task, silence is logged once and never stops, and the quarantine reaches
// drain's judgement (classify), which before this change no runtime path fed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveRunTrips, quarantineMap, tickTripwires } from '../lib/drain-tripwires.mjs';
import { classify } from '../ops/drain.mjs';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const minutesAgo = (m) => new Date(NOW - m * 60_000).toISOString();
const run = (extra = {}) => ({ id: 'r1', state: 'running', pid: 4242, last_activity: minutesAgo(1), ...extra });
const live = (extra = {}) => ({ n: 1, task: 'T-AAAAAAAAAAAA', attempt: 1, run: 'r1', outcome: 'live', worktree: '/wt', branch: 'b', ...extra });
const row = (writes) => ({ id: 'T-AAAAAAAAAAAA', status: 'IN_PROGRESS', depends_on: [], spec: { effects: { writes } } });

function tick(over = {}) {
  const logged = [], said = [], killed = [];
  const state = over.state ?? { fired: {}, quarantined: {} };
  const out = tickTripwires({ attempts: [live()], runs: new Map([['r1', run()]]), rowOf: () => row(['lib/foo.mjs']),
    touchedOf: () => ['lib/foo.mjs'], state, now: NOW, kill: (pid) => killed.push(pid),
    log: (event, fields) => logged.push({ event, ...fields }), say: (l) => said.push(l), ...over });
  return { out, logged, said, killed, state };
}

test('a clean live run trips nothing', () => {
  const { out, logged, killed } = tick();
  assert.deepEqual(out.trips, []);
  assert.equal(out.changed, false);
  assert.deepEqual(logged, []);
  assert.deepEqual(killed, []);
});

test('an edit to a protected path outside the declared writes stops the run and quarantines the task', () => {
  const { out, logged, killed, state } = tick({ touchedOf: () => ['lib/foo.mjs', '.orbit/config.json'] });
  assert.equal(out.changed, true);
  assert.deepEqual(killed, [4242]);
  assert.equal(logged.length, 1);
  assert.equal(logged[0].event, 'tripwire');
  assert.equal(logged[0].code, 'protected_scope_escape');
  assert.equal(logged[0].action, 'stopped');
  assert.match(logged[0].detail, /\.orbit\/config\.json/);
  assert.match(state.quarantined['T-AAAAAAAAAAAA'], /protected_scope_escape/);
});

test('a protected path stops the run even when the task declares no writes', () => {
  const { killed, logged } = tick({ rowOf: () => row([]), touchedOf: () => ['.github/workflows/test.yml'] });
  assert.deepEqual(killed, [4242]);
  assert.equal(logged[0].code, 'protected_scope_escape');
});

test('a protected path the task declares is allowed', () => {
  const { killed, logged } = tick({ rowOf: () => row(['.githooks/pre-commit']), touchedOf: () => ['.githooks/pre-commit'] });
  assert.deepEqual(killed, []);
  assert.deepEqual(logged, []);
});

test('silence past the limit is logged once and never stops the run', () => {
  const runs = new Map([['r1', run({ last_activity: minutesAgo(25) })]]);
  const first = tick({ runs });
  assert.deepEqual(first.killed, []);
  assert.equal(first.logged.length, 1);
  assert.equal(first.logged[0].code, 'silent_or_wedged');
  assert.equal(first.logged[0].action, 'reported');
  assert.deepEqual(first.state.quarantined, {});
  // The next tick, still silent, logs nothing more: one row per run and code.
  const second = tick({ runs, state: first.state });
  assert.deepEqual(second.logged, []);
  assert.equal(second.out.changed, false);
});

test('an ended run, or an attempt that is not live, is not judged', () => {
  const quietEnded = new Map([['r1', run({ state: 'exited', last_activity: minutesAgo(90) })]]);
  assert.deepEqual(tick({ runs: quietEnded }).logged, []);
  assert.deepEqual(tick({ attempts: [live({ outcome: 'ended' })], touchedOf: () => ['.githooks/x'] }).logged, []);
});

test('a worktree that cannot be read skips its scope but still judges silence', () => {
  const runs = new Map([['r1', run({ last_activity: minutesAgo(30) })]]);
  const { logged, killed } = tick({ runs, touchedOf: () => { throw new Error('git status: no such worktree'); } });
  assert.deepEqual(killed, []);
  assert.deepEqual(logged.map((l) => l.code), ['silent_or_wedged']);
});

test('a failed stop is logged without counting as another tripwire', () => {
  const { logged, state } = tick({ touchedOf: () => ['.githooks/pre-commit'], kill: () => { throw new Error('ESRCH'); } });
  assert.deepEqual(logged.map((l) => l.event), ['tripwire', 'run-stop-failed']);
  assert.ok(state.quarantined['T-AAAAAAAAAAAA']);
});

test('liveRunTrips names every protected path once', () => {
  const trips = liveRunTrips({ run: run(), touched: ['plugin/hooks/x.mjs', '.orbit/config.json'], writes: ['lib/foo.mjs'], now: NOW });
  assert.equal(trips.length, 1);
  assert.match(trips[0].detail, /plugin\/hooks\/x\.mjs/);
  assert.match(trips[0].detail, /\.orbit\/config\.json/);
  assert.equal(trips[0].detail.match(/\.orbit\/config\.json/g).length, 1);
});

test("drain's judgement blocks a quarantined task and its dependents, and leaves siblings alone", () => {
  const rows = [
    { id: 'T-AAAAAAAAAAAA', status: 'TODO', depends_on: [] },
    { id: 'T-BBBBBBBBBBBB', status: 'TODO', depends_on: ['T-AAAAAAAAAAAA'] },
    { id: 'T-CCCCCCCCCCCC', status: 'TODO', depends_on: [] },
  ];
  const scope = { members: rows.map((r) => r.id), folded: [], kept: [] };
  const statusOf = (id) => rows.find((r) => r.id === id)?.status ?? null;
  const state = { fired: {}, quarantined: { 'T-AAAAAAAAAAAA': 'tripwire protected_scope_escape: .githooks/pre-commit' } };
  const states = classify({ scope, rows, statusOf, quarantined: quarantineMap(state) });
  assert.equal(states.get('T-AAAAAAAAAAAA').state, 'blocked');
  assert.equal(states.get('T-AAAAAAAAAAAA').reasons[0].code, 'quarantined');
  assert.equal(states.get('T-BBBBBBBBBBBB').state, 'blocked');
  assert.match(states.get('T-BBBBBBBBBBBB').reasons[0].detail, /depends on quarantined task T-AAAAAAAAAAAA/);
  assert.notEqual(states.get('T-CCCCCCCCCCCC').reasons[0]?.code, 'quarantined');
  // No persisted state (a drain started before this change) judges as before.
  const before = classify({ scope, rows, statusOf, quarantined: quarantineMap(undefined) });
  assert.notEqual(before.get('T-AAAAAAAAAAAA').reasons[0]?.code, 'quarantined');
});
