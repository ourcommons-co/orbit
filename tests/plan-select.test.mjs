// The projected plans (T-MW4MLLC07S2F; ops/plan_select.mjs, ops/plan_replay.mjs, docs/DRAIN.md "The projected plans"): Φ, the
// worker simulation and the ranking over hand-built rows in the shape `orbit drain` passes, the qualifying test over a
// hand-built corpus, then `orbit drain` and the replay script as child processes over a scratch project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RETRY_1, RETRY_2_OTHER_FAMILY, ROLLOUTS, buildPhi, observationsOf, otherFamilyRoute, routeOf, seedFrom, selectPlans, simulate } from '../ops/plan_select.mjs';
import { qualify, replayDrain } from '../ops/plan_replay.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPUS = 'claude/claude-opus-5-5', SOL = 'codex/gpt-6.1-sol', MIN = 60_000;
const ob = (kind, route, success, cost_usd = null, duration_ms = null) => ({ task: 'T-X', kind, route, success, cost_usd, duration_ms });
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const mean = (e) => e.alpha / (e.alpha + e.beta);
const close = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-9, `${text ?? ''} ${a} is not ${b}`);
const task = (id, depends_on = [], extra = {}) => ({ id, kind: 'feature', depends_on, state: 'free', attempts: 0, ...extra });

// ── Φ ──

const eightOfTen = [...many(8, () => ob('feature', OPUS, true)), ...many(2, () => ob('feature', OPUS, false))];

test('a (kind, route) never run has the route-wide success rate', () => {
  close(mean(buildPhi(eightOfTen).estimate('docs', OPUS)), 9 / 12);
});

test('below n = 5 the success rate is pulled toward the route-wide rate by what is missing', () => {
  const rows = [...eightOfTen, ...many(2, () => ob('docs', OPUS, true))];   // route-wide (10 + 1) / (12 + 2)
  const e = buildPhi(rows).estimate('docs', OPUS), route = 11 / 14;
  assert.equal(e.n, 2);
  close(mean(e), (2 + 3 * route) / 5);
});

test('from n = 5 the success rate is the (kind, route)\'s own record, unpulled', () => {
  const rows = [...many(50, () => ob('bugfix', OPUS, false)), ...many(5, () => ob('docs', OPUS, true))];
  const e = buildPhi(rows).estimate('docs', OPUS);
  assert.deepEqual([e.alpha, e.beta], [6, 1]);
});

test('a route never run takes every route\'s rate', () => {
  close(mean(buildPhi(eightOfTen).estimate('feature', SOL)), 9 / 12);
});

test('cost and duration are log-normal: their own from n = 5, pulled toward the route below it', () => {
  const rows = [
    ...many(5, () => ob('feature', OPUS, true, 2, 10 * MIN)), ...many(5, () => ob('feature', OPUS, true, 8, 40 * MIN)),
    ob('docs', OPUS, true, 32, 160 * MIN),
  ];
  const phi = buildPhi(rows);
  const own = phi.estimate('feature', OPUS);
  close(own.cost.mu, Math.log(4));
  close(own.duration.mu, Math.log(20 * MIN));
  assert.ok(own.cost.sigma > 0);
  const route = (10 * Math.log(4) + Math.log(32)) / 11;
  close(phi.estimate('docs', OPUS).cost.mu, (Math.log(32) + 4 * route) / 5);
});

test('a harness metered in tokens has no cost estimate rather than a cost of zero', () => {
  const phi = buildPhi([ob('feature', SOL, true, null, 10 * MIN)]);
  assert.equal(phi.estimate('feature', SOL).cost, null);
  assert.ok(phi.estimate('feature', OPUS).cost, 'a dollar-metered route with no record falls back to a prior');
});

test('the route of a third attempt is another family\'s most observed, and the [1m] variant is the same route', () => {
  assert.equal(routeOf('claude', 'claude-opus-5-5[1m]'), OPUS);
  const phi = buildPhi([ob('x', 'codex/gpt-a', null), ob('x', 'codex/gpt-b', null), ob('x', 'codex/gpt-b', null), ob('x', 'claude/other', true), ob('x', 'claude/other', true), ob('x', 'claude/other', true)]);
  assert.equal(otherFamilyRoute(phi, OPUS), 'codex/gpt-b');
  assert.equal(otherFamilyRoute(buildPhi([]), OPUS), routeOf('codex'));
});

// ── what counts as an observation ──

const run = (id, taskId, started, extra = {}) => ({ id, task: taskId, provider: 'claude', state: 'exited', started, ended: null, model: 'claude-opus-5-5', cost_usd: null, ...extra });

test('a drain attempt says how its run came out; another run succeeded when it was its DONE task\'s last', () => {
  const rows = [{ id: 'T-A', status: 'DONE', kind: 'feature' }, { id: 'T-B', status: 'TODO', kind: 'bugfix' }, { id: 'T-C', status: 'DONE', kind: 'docs' }];
  const runs = [
    run('a1', 'T-A', '2026-11-01T00:00:00.000Z', { ended: '2026-11-01T00:30:00.000Z', cost_usd: 3 }),
    run('a2', 'T-A', '2026-11-01T01:00:00.000Z'),
    run('b1', 'T-B', '2026-11-01T02:00:00.000Z'),
    run('c1', 'T-C', '2026-11-01T03:00:00.000Z'),
    run('c2', 'T-C', '2026-11-01T04:00:00.000Z'),
    run('live', 'T-B', '2026-11-01T05:00:00.000Z', { state: 'running' }),
  ];
  const attempts = [{ run: 'a1', task: 'T-A', outcome: 'ended' }, { run: 'a2', task: 'T-A', outcome: 'landed' }];
  const out = observationsOf({ runs, attempts, rows });
  assert.deepEqual(out.map((o) => [o.kind, o.success]), [['feature', false], ['feature', true], ['bugfix', false], ['docs', false], ['docs', true]]);
  assert.deepEqual([out[0].cost_usd, out[0].duration_ms, out[1].cost_usd, out[1].duration_ms], [3, 30 * MIN, null, null]);
  assert.equal(out[0].route, OPUS);
});

test('actuals of a task with no run give cost and route and no success, since only landed work has them', () => {
  const rows = [
    { id: 'T-A', status: 'DONE', kind: 'feature', actuals: { harness: 'codex', model: 'gpt-6-astra' } },
    { id: 'T-B', status: 'DONE', kind: 'bugfix', actuals: { harness: 'claude', model: 'claude-opus-5-5[1m]', cost_usd: 4.5 } },
    { id: 'T-C', status: 'DONE', kind: 'docs', actuals: { harness: 'claude', model: 'claude-opus-5-5', cost_usd: 9 } },
    { id: 'T-D', status: 'DONE', kind: 'docs', actuals: { cost_usd: 1 } },
  ];
  const out = observationsOf({ runs: [run('c1', 'T-C', '2026-11-01T00:00:00.000Z', { cost_usd: 2 })], attempts: [], rows });
  assert.deepEqual(out.slice(1), [
    { task: 'T-A', kind: 'feature', route: 'codex/gpt-6-astra', success: null, cost_usd: null, duration_ms: null },
    { task: 'T-B', kind: 'bugfix', route: OPUS, success: null, cost_usd: 4.5, duration_ms: null },
  ]);
  assert.equal(out[0].cost_usd, 2, 'a task with a run is read from its run');
  assert.equal(buildPhi(out.slice(1)).estimate('bugfix', OPUS).n, 0);
});

// ── the simulation ──

/** A world from a table: { '<task>:<attempt>': { success, minutes } }, unlisted attempts landing in ten minutes. */
const scripted = (table = {}) => (t, i, route) => {
  const o = table[`${t.id}:${i}`] ?? {};
  return { success: o.success ?? true, duration_ms: (o.minutes ?? 10) * MIN, cost_usd: 1, route };
};
const sim = (tasks, order, table, extra = {}) => simulate({ tasks, order, policy: RETRY_1, route: OPUS, otherRoute: SOL, world: scripted(table), ...extra });

test('two workers take the first ready tasks in the order, and a dependent waits for its dependency to land', () => {
  const tasks = [task('A'), task('B', ['A']), task('C')];
  const r = sim(tasks, ['A', 'B', 'C'], { 'A:0': { minutes: 30 }, 'C:0': { minutes: 20 } });
  assert.deepEqual([r.all_land, r.wall_ms, r.cost_usd], [true, 40 * MIN, 3]);
  // B first in the order changes nothing: it is not ready until A lands.
  assert.equal(sim(tasks, ['B', 'A', 'C'], { 'A:0': { minutes: 30 }, 'C:0': { minutes: 20 } }).wall_ms, 40 * MIN);
  assert.equal(sim(tasks, ['A', 'B', 'C'], { 'A:0': { minutes: 30 }, 'C:0': { minutes: 20 } }, { workers: 1 }).wall_ms, 60 * MIN);
});

test('Retry-1 gives a task a second attempt on its route, then strands what waits on it', () => {
  const tasks = [task('A'), task('B', ['A'])];
  const once = sim(tasks, ['A', 'B'], { 'A:0': { success: false } });
  assert.deepEqual([once.all_land, once.wall_ms], [true, 30 * MIN]);
  const twice = sim(tasks, ['A', 'B'], { 'A:0': { success: false }, 'A:1': { success: false } });
  assert.deepEqual([twice.all_land, twice.landed], [false, []]);
});

test('Retry-2-other-family gives a third attempt, on the other family\'s route', () => {
  const routes = [];
  const r = simulate({ tasks: [task('A')], order: ['A'], policy: RETRY_2_OTHER_FAMILY, route: OPUS, otherRoute: SOL,
    world: (t, i, route) => { routes.push(route); return { success: i === 2, duration_ms: MIN, cost_usd: 1 }; } });
  assert.deepEqual(routes, [OPUS, OPUS, SOL]);
  assert.equal(r.all_land, true);
});

test('a live run holds a worker for what is left of its attempt; a run waiting on its pull request holds none', () => {
  const tasks = [task('L', [], { state: 'running', attempts: 1, elapsed_ms: 25 * MIN }), task('P', [], { state: 'waiting-pr', attempts: 1 }), task('A', ['P']), task('B'), task('C')];
  const r = sim(tasks, ['A', 'B', 'C', 'L', 'P'], { 'L:0': { minutes: 30 } });
  assert.equal(r.all_land, true);
  // L ends at 5 min. A starts at once beside it, B at 5, C at 10, ending at 20.
  assert.equal(r.wall_ms, 20 * MIN);
});

test('a live run that fails on its last attempt stops there, and a launch not yet counted is its first', () => {
  const live = (attempts) => [task('L', [], { state: 'running', attempts, elapsed_ms: 0 })];
  assert.equal(sim(live(2), ['L'], { 'L:1': { success: false } }).all_land, false);
  assert.equal(sim(live(1), ['L'], { 'L:0': { success: false } }).all_land, true);
  assert.equal(sim(live(0), ['L'], { 'L:0': { success: false } }).all_land, true);
});

// ── the ranking ──

const fast = (n = 30) => many(n, () => ob('fast', OPUS, true, 1, 10 * MIN));
const slow = (n = 30) => many(n, () => ob('slow', OPUS, true, 1, 60 * MIN));
// Two quick tasks and a slow chain: starting the chain first saves wall clock, which the launch order here does not.
const chain = [
  { ...task('Q1'), kind: 'fast' }, { ...task('Q2'), kind: 'fast' },
  { ...task('S1'), kind: 'slow' }, { ...task('S2', ['S1']), kind: 'slow' },
];
const selection = (extra = {}) => selectPlans({ tasks: chain, baseline: ['Q1', 'Q2', 'S1', 'S2'], observations: [...fast(), ...slow()], seed: 7, ...extra });

test('it scores every order × both retry policies with 64 rollouts, and keeps the top three with their Pr', () => {
  const s = selection();
  assert.equal(s.rollouts, ROLLOUTS);
  assert.equal(ROLLOUTS, 64);
  assert.equal(s.workers, 2);
  assert.equal(s.candidates % 2, 0);
  assert.equal(s.plans.length, 3);
  for (const p of s.plans) {
    assert.ok(Number.isInteger(p.pr * 64), `${p.pr} is a count of 64 rollouts`);
    assert.deepEqual([...p.order].sort(), ['Q1', 'Q2', 'S1', 'S2']);
  }
  assert.deepEqual(s.plans.map((p) => p.pr), s.plans.map((p) => p.pr).sort((a, b) => b - a));
  assert.deepEqual([s.baseline.retry, s.baseline.source, s.baseline.order], [RETRY_1, 'most-unblocking', ['Q1', 'Q2', 'S1', 'S2']]);
});

test('it ranks by Pr, then cost, then the wall clock: the order that starts the slow chain first wins', () => {
  const s = selection();
  assert.equal(s.plans[0].order[0], 'S1');
  assert.ok(s.plans[0].expected_wall_hours < s.baseline.expected_wall_hours, `${s.plans[0].expected_wall_hours} against ${s.baseline.expected_wall_hours}`);
});

test('the same seed gives the same plans, and another seed other rollouts', () => {
  assert.deepEqual(selection(), selection());
  assert.notDeepEqual(selection().plans, selection({ seed: 8 }).plans);
  assert.equal(seedFrom('en-a'), seedFrom('en-a'));
});

test('Pr counts the budget and the wall clock, and what is already spent and elapsed', () => {
  const pr = (limits) => selection({ limits }).plans[0].pr;
  const free = pr({});
  assert.ok(free > 0);
  assert.equal(pr({ budget_usd: 1000, wall_clock_hours: 1000 }), free);
  assert.equal(pr({ budget_usd: 1 }), 0);
  assert.equal(pr({ wall_clock_hours: 0.5 }), 0);
  assert.equal(pr({ budget_usd: 1000, spent_usd: 1000 }), 0);
  assert.equal(pr({ wall_clock_hours: 1000, elapsed_hours: 1000 }), 0);
});

test('Retry-2-other-family wins when the route fails often and the other family does not', () => {
  const observations = [...many(30, () => ob('feature', OPUS, false, 1, 10 * MIN)), ...many(30, () => ob('feature', OPUS, true, 1, 10 * MIN)), ...many(60, () => ob('feature', SOL, true, null, 10 * MIN))];
  const s = selectPlans({ tasks: [task('A'), task('B')], baseline: ['A', 'B'], observations, seed: 3 });
  assert.equal(s.plans[0].retry, RETRY_2_OTHER_FAMILY);
  assert.deepEqual(s.plans[0].routes, [OPUS, SOL]);
  assert.ok(s.plans[0].pr > s.baseline.pr);
  assert.deepEqual(s.cost_unknown_routes, [SOL]);
});

test('a proposed order is a candidate, a task it omits is added, and an order already seen is not scored twice', () => {
  const tasks = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((id) => task(id)), baseline = tasks.map((x) => x.id);
  const count = (proposals) => selectPlans({ tasks, baseline, proposals, observations: [], seed: 1, rollouts: 1 }).candidates;
  const alone = count({});
  assert.equal(count({ mint: baseline, none: null }), alone);
  assert.equal(count({ compiled: ['H', 'C'] }), alone + 2);
});

test('with no evidence at all it still scores, on its priors, and tasks under way stay out of the choice', () => {
  const tasks = [task('L', [], { state: 'running', attempts: 1, elapsed_ms: MIN }), task('A')];
  const s = selectPlans({ tasks, baseline: ['A'], observations: [], seed: 1 });
  assert.equal(s.observations, 0);
  assert.ok(s.plans.every((p) => p.order.at(-1) === 'L'));
});

test('it refuses inputs it cannot score', () => {
  const good = { tasks: [], baseline: [], observations: [], seed: 1 };
  assert.throws(() => selectPlans({ ...good, workers: 0 }), /workers/);
  assert.throws(() => selectPlans({ ...good, rollouts: 0 }), /rollouts/);
  assert.throws(() => selectPlans({ ...good, seed: undefined }), /seed/);
  assert.throws(() => selectPlans({ ...good, tasks: null }), /lists/);
});

// ── the qualifying test ──

const replayRow = (o) => ({ drain: 'd', beats: false, tie: false, realised: true, pr_historical: 1, ...o });

test('qualify asks for 20 drains, beats on 60% of them, and Pr within 15 pp of what landed', () => {
  const rows = (n, wins, extra = {}) => many(n, (i) => replayRow({ beats: i < wins, ...extra }));
  const ok = qualify(rows(20, 12, { pr_historical: 0.9 }));
  assert.deepEqual([ok.qualified, ok.drains, ok.beat_rate, ok.gap_pp], [true, 20, 0.6, 10]);
  assert.match(qualify(rows(19, 19)).why.join(), /only 19 of the 20/);
  assert.match(qualify(rows(20, 11)).why.join(), /55%/);
  assert.match(qualify(rows(20, 20, { pr_historical: 0.84 })).why.join(), /16 pp/);
  assert.equal(qualify(rows(20, 20, { pr_historical: 0.85 })).qualified, true);
  assert.equal(qualify([...rows(20, 12), { drain: 'x', skipped: 'it has not ended' }]).skipped, 1);
});

const hours = (h) => new Date(Date.UTC(2026, 9, 1) + h * 3_600_000).toISOString();
/** A corpus of ended drains, each two quick tasks launched before a slow chain that lands at the end. */
function corpus(n) {
  const rows = [], runs = [], attempts = new Map();
  for (let d = 0; d < n; d++) {
    const id = (t) => `T-${d}-${t}`;
    rows.push({ id: id('q1'), status: 'DONE', kind: 'fast', depends_on: [] }, { id: id('q2'), status: 'DONE', kind: 'fast', depends_on: [] },
      { id: id('s1'), status: 'DONE', kind: 'slow', depends_on: [] }, { id: id('s2'), status: 'DONE', kind: 'slow', depends_on: [id('s1')] });
    const list = [['q1', 0, 10], ['q2', 0, 10], ['s1', 10, 70], ['s2', 70, 130]].map(([t, from, to], i) => ({
      n: i + 1, task: id(t), run: `run-${d}-${t}`, outcome: 'landed', at: hours(from / 60), ended: hours(to / 60) }));
    attempts.set(`d${d}`, list);
    for (const a of list) runs.push(run(a.run, a.task, a.at, { ended: a.ended, cost_usd: 1 }));
  }
  return { rows, runs, attempts };
}

test('over 20 drains whose slow chains ran last, the selector beats history and qualifies', () => {
  const { rows, runs, attempts } = corpus(20);
  const history = { runs, attempts: [...attempts.values()].flat() };
  const results = [...attempts].map(([id, list]) => replayDrain({ drain: { id, limits: { workers: 2, provider: 'claude', budget_usd: null, wall_clock_hours: null }, started: hours(0), ended: hours(3) }, attempts: list, rows, history }));
  for (const r of results) assert.deepEqual([r.beats, r.wall_hours_historical > r.wall_hours_selected, r.realised], [true, true, true], JSON.stringify(r));
  const verdict = qualify(results);
  assert.deepEqual([verdict.qualified, verdict.beat_rate], [true, 1], verdict.why.join());
});

test('a replay never sees its own drain\'s outcomes, and a drain with no choice ties', () => {
  const { rows, runs, attempts } = corpus(2);
  const history = { runs, attempts: [...attempts.values()].flat() };
  const list = attempts.get('d0').slice(2);   // the chain only: one order
  const r = replayDrain({ drain: { id: 'd0', limits: { workers: 2 }, started: hours(0), ended: hours(3) }, attempts: list, rows, history });
  assert.deepEqual([r.beats, r.tie], [false, true]);
  // Its own runs failing or landing, in the history the replay is handed, changes nothing it predicts.
  const own = new Set(list.map((a) => a.task));
  const worse = { runs, attempts: history.attempts.map((a) => (own.has(a.task) ? { ...a, outcome: 'ended' } : a)) };
  const drain = { id: 'd0', limits: { workers: 2 }, started: hours(0), ended: hours(3) };
  assert.equal(replayDrain({ drain, attempts: list, rows, history: worse }).pr_historical, r.pr_historical);
});

test('a drain that has not ended, or has an attempt unsettled, is skipped with the reason', () => {
  const history = { runs: [], attempts: [] }, drain = { id: 'd', limits: {}, started: hours(0) };
  assert.match(replayDrain({ drain, attempts: [], rows: [], history }).skipped, /not ended/);
  assert.match(replayDrain({ drain: { ...drain, ended: hours(1) }, attempts: [{ n: 1, task: 'T-A', outcome: 'live', at: hours(0) }], rows: [], history }).skipped, /not settled/);
  assert.match(replayDrain({ drain: { ...drain, ended: hours(1) }, attempts: [{ n: 1, task: 'T-A', outcome: 'refused', at: hours(0) }], rows: [], history }).skipped, /launched nothing/);
});

// ── the commands ──

const replay = (p, args = []) => spawnExited(process.execPath, [join(ROOT, 'ops', 'plan_replay.mjs'), ...args], { cwd: p.main, env: p.env, encoding: 'utf8' });

test('the replay script reports too few drains as not qualified, and refuses with no drains to read', (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const none = replay(p);
  assert.equal(none.status, 2);
  assert.match(none.stderr, /no drains to replay/);
  const dir = join(p.main, '.orbit', 'drain', 'past');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'drain.json'), JSON.stringify({ id: 'past', limits: { workers: 2, provider: 'claude' }, started: hours(0), ended: hours(1) }));
  writeFileSync(join(dir, 'attempts.jsonl'), `${JSON.stringify({ n: 1, task: p.ids.a, run: 'r', outcome: 'landed', at: hours(0), ended: hours(1) })}\n{torn\n`);
  mkdirSync(join(p.main, '.orbit', 'drain', 'broken'));
  writeFileSync(join(p.main, '.orbit', 'drain', 'broken', 'drain.json'), '{torn');
  const r = replay(p, ['--json']);
  assert.equal(r.status, 1, r.stderr);
  const { results, verdict } = JSON.parse(r.stdout);
  assert.deepEqual(results.map((x) => x.skipped ?? 'replayed').sort(), ['its drain.json cannot be read', 'replayed']);
  assert.deepEqual([verdict.drains, verdict.qualified], [1, false]);
  assert.match(verdict.why.join(), /only 1 of the 20/);
  assert.match(replay(p).stdout, /not qualified/);
  assert.equal(replay(p, ['--seed', 'x']).status, 2);
});

const launched = (p) => p.calls().map((c) => p.key(c.task));
const TASKS = [{ key: 'a' }, { key: 'b', deps: ['a'] }, { key: 'c' }];

/**
 * The loop over TASKS with `last` the only task still under way when the last plans are scored: a and c launch together
 * and b after a lands, so b and c report back in either order. The run of `last` is held until the other has landed.
 */
async function replanned(t, last) {
  const p = drainProject(t, { tasks: TASKS });
  p.plan({ [last]: [{ hold: 'release' }] });
  const { done } = p.start(['--budget-usd', '500'], { ORBIT_DRAIN_SHADOW_PLAN: '1' });
  await p.reported(last === 'b' ? 'c' : 'b');
  p.put('release');
  const r = await done;
  assert.equal(r.status, 0, r.stderr);
  return { p, s: p.json('drain.json').projected_plans };
}

test('orbit drain writes the top three with their Pr to drain.json, re-plans at each report-back, and launches the same', async (t) => {
  const { p, s } = await replanned(t, 'b');
  assert.equal(s.error, undefined);
  assert.deepEqual([s.rollouts, s.workers, s.seed], [64, 2, seedFrom(p.en.toLowerCase())]);
  assert.equal(s.limits.budget_usd, 500);
  assert.ok(s.plans.length >= 1 && s.plans.length <= 3);
  for (const plan of s.plans) assert.ok(plan.pr >= 0 && plan.pr <= 1);
  // It scored again as tasks reported back: a and c landed while b ran, and are gone from the last plans.
  assert.deepEqual(s.baseline.order, [p.ids.b]);
  assert.deepEqual(launched(p), ['a', 'c', 'b']);
});

// T-MWCSNT3KKD0H: the test above once let b and c report back in whichever order the machine gave, and asserted b
// was in the last plans. c started one tick before b, so on a loaded runner b landed first and the last plans held c.
test('R1: when c reports back after b, the last plans hold c alone and the launches are the same', async (t) => {
  const { p, s } = await replanned(t, 'c');
  assert.equal(s.error, undefined);
  assert.deepEqual(s.baseline.order, [p.ids.c]);
  assert.deepEqual(launched(p), ['a', 'c', 'b']);
});

const REF_CONTENTION = "error: cannot lock ref 'refs/remotes/origin/staging': is at aaaaaaa but expected bbbbbbb";

test('initial fetch contention preserves held-worker progress under delayed report back', async (t) => {
  const p = drainProject(t, { tasks: TASKS });
  p.failInitialFetch(REF_CONTENTION);
  p.plan({ a: [{ hold: 'release-a', final: 'scripted worker landed' }], b: [{ reportHold: 'report-b' }], c: [{ hold: 'release-c' }] });
  const { done } = p.start(['--budget-usd', '500'], { ORBIT_DRAIN_SHADOW_PLAN: '1' });
  await p.until(() => ['a', 'c'].every(k => p.attempts().some(a => a.task === p.ids[k] && a.outcome === 'live')), 'both held workers');
  assert.equal(existsSync(join(p.worktree('a'), `work-${p.ids.a.toLowerCase()}.txt`)), false, 'the scripted hold is respected');
  p.put('release-a');
  const a = await p.reported('a');
  assert.equal(readFileSync(join(a.run_dir, 'final.md'), 'utf8').trim(), 'scripted worker landed');
  const b = await p.until(() => p.attempts().find(a => a.task === p.ids.b && a.outcome === 'live'), 'b to start');
  await p.until(() => existsSync(join(b.run_dir, 'awaiting-report')), 'b to finish work before its delayed report');
  assert.equal(existsSync(join(b.run_dir, 'exit.json')), false, 'b has not reported its exit');
  // Let drain look again while c is held and b has landed but has not reported back.
  await p.ticks(2);
  p.put('report-b');
  await p.reported('b');
  p.put('release-c');
  const r = await done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(launched(p), ['a', 'c', 'b']);
  assert.deepEqual(p.attempts().map(a => a.outcome), ['landed', 'landed', 'landed']);
  assert.equal(p.calls('initial-fetch').length, 4, 'one retry plus one fetch per task');
  for (const k of ['a', 'b', 'c']) {
    assert.equal(readFileSync(join(p.worktree(k), `work-${p.ids[k].toLowerCase()}.txt`), 'utf8').trim().split('\n').length, 1, `${k} runs once`);
  }
  assert.equal(p.calls('fetch-injector').length, 4, 'only the four initial fetch attempts enter the injector');
  const unrelated = p.calls('fetch-injector').filter(c => c.args[0] !== '-C' || c.args[1] !== p.main || c.args[2] !== 'fetch');
  assert.equal(unrelated.length, 0, `initial-fetch injection must not trampoline unrelated Git work during delayed report back: ${JSON.stringify(unrelated.slice(0, 3))}`);
  const s = p.json('drain.json').projected_plans;
  assert.equal(s.error, undefined);
  assert.deepEqual(s.baseline.order, [p.ids.c]);
});

test('a permanent initial fetch failure reports its original refusal promptly', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const error = 'fatal: fixture origin does not appear to be a git repository';
  p.failInitialFetch(error, null);
  const { done } = p.start();
  await assert.rejects(p.reported('a'), /reported back as refused, not landed: .*fatal: fixture origin does not appear to be a git repository/);
  const r = await done;
  assert.equal(r.status, 1, r.stderr);
  assert.equal(p.calls('initial-fetch').length, 3, 'one fetch per refused dispatch, without internal retries');
  assert.equal(p.attempts().length, 3);
  for (const a of p.attempts()) {
    assert.equal(a.outcome, 'refused');
    assert.ok(a.detail.includes(error), a.detail);
    assert.equal(a.run_dir, null);
  }
  assert.equal(existsSync(p.worktree('a')), false);
});

test('the fixture reports a run that ended without landing, where a test waits for it to land', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, final: 'gave up on purpose' }] });
  const { done } = p.start();
  await assert.rejects(p.reported('a'), /reported back as ended, not landed: gave up on purpose/);
  assert.equal((await done).status, 0);   // its second attempt lands
  await p.reported('a');
});

test('a fault in the selector is the field\'s error, and the same tasks launch in the same order', async (t) => {
  const p = drainProject(t, { tasks: TASKS });
  const r = await p.start([], {}, p.en, join(ROOT, 'tests', 'fixtures', 'drain', 'drain-select-fault.mjs')).done;
  assert.equal(r.status, 0, r.stderr);
  assert.match(p.json('drain.json').projected_plans.error, /failed on purpose/);
  assert.deepEqual(launched(p), ['a', 'c', 'b']);
});

test('--check carries the plans in its JSON and its text, and writes no drain.json', async (t) => {
  const p = drainProject(t, { tasks: TASKS });
  const j = await p.drain(['--check', '--json']);
  assert.equal(j.status, 0, j.stderr);
  const plan = JSON.parse(j.stdout);
  assert.deepEqual([plan.projected_plans.rollouts, plan.projected_plans.baseline.order.map((id) => p.key(id))], [64, ['a', 'c', 'b']]);
  assert.deepEqual(plan.launch.map((id) => p.key(id)), ['a', 'c']);
  const text = await p.drain(['--check']);
  assert.match(text.stdout, /projected plans: \d+ scored by 64 rollouts of 2 worker\(s\)/);
  assert.match(text.stdout, /the launch order today: Pr /);
  assert.equal(existsSync(join(p.dir, 'drain.json')), false);
  assert.equal(p.calls().length, 0);
});
