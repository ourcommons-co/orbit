import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { programFixture } from './helpers/program-fixture.mjs';
import { queryProgram, stopProgram } from '../chain/program.mjs';
import { boundaryProgram, needsSession, programEnded } from '../chain/program-runtime.mjs';
import { boundary } from '../chain/run.mjs';

test('a recorded program still starts the project-map refresh when it ends, only with the schedule on, logged to program-end.log', async t => {
  const f = await programFixture(t), state = path.join(f.root, 'scratch-state'), spawned = [];
  const spawn = (bin, args, options) => { spawned.push({ args, options }); return { on() {}, unref() {} }; };
  const ctx = { state: { program: 'p1', terminal: { reason: 'program-complete' } } };
  const end = () => programEnded(ctx, { root: f.root, env: { ORBIT_STATE_DIR: state }, spawn });

  await end();
  assert.deepEqual(spawned, [], 'schedule off: nothing starts');

  mkdirSync(path.join(state, 'project-map'), { recursive: true });
  writeFileSync(path.join(state, 'project-map', 'schedule.json'), JSON.stringify({ cadence: 'weekly', label: 'fixture', platform: 'darwin' }));
  await end();
  assert.equal(spawned.length, 1);
  assert.deepEqual(spawned[0].args.slice(1), ['refresh', '--class', 'project', '--scheduled', '--trigger', 'program-end']);
  assert.equal(spawned[0].options.detached, true);
  assert.match(readFileSync(path.join(state, 'project-map', 'program-end.log'), 'utf8'), /program p1 ended \(program-complete\)/);
});

const merged = { state: 'MERGED', mergeCommit: { oid: 'merged-sha' }, statusCheckRollup: [
  { __typename: 'CheckRun', name: 'ci-ok', status: 'COMPLETED', conclusion: 'SUCCESS' },
] };
const ok = value => ({ code: 0, stdout: JSON.stringify(value), stderr: '' });

// GitHub's answers for PR 12's CI history, keyed by `gh api` path: a failed then a green `test` run, so ciRounds
// counts 2, plus the `design-map PR record` run a PR-body edit starts, which never counts.
const RUNS = 'actions/workflows/test.yml/runs?event=pull_request&branch=chore%2Fdry-unit-1&per_page=100&page=1';
const ciJob = (n, conclusion, minute) => ({ name: 'ci-ok', run_attempt: n, status: 'completed', conclusion,
  started_at: `2026-10-01T10:0${minute}:00Z`, steps: [{ started_at: `2026-10-01T10:0${minute}:00Z`, conclusion }] });
const ciRun = (id, name, conclusion, minute) => ({ id, name, event: 'pull_request', status: conclusion ? 'completed' : 'in_progress',
  conclusion, run_attempt: 1, head_branch: 'chore/dry-unit-1', head_repository: { id: 1 }, pull_requests: [{ number: 12 }],
  created_at: `2026-10-01T10:0${minute}:00Z` });
function ciHistory(runs, jobs) {
  return {
    'pulls/12': ok({ number: 12, state: 'closed', head: { ref: 'chore/dry-unit-1', repo: { id: 1 } }, created_at: '2026-10-01T09:00:00Z', merged_at: '2026-10-01T11:00:00Z' }),
    [RUNS]: ok({ total_count: runs.length, workflow_runs: runs }),
    ...Object.fromEntries(Object.entries(jobs).map(([id, list]) => [`actions/runs/${id}/jobs?filter=all&per_page=100&page=1`, ok({ total_count: list.length, jobs: list })])),
  };
}
const defaultCi = ciHistory([ciRun(41, 'test', 'failure', 1), ciRun(42, 'test', 'success', 3), ciRun(43, 'design-map PR record', 'success', 5)],
  { 41: [ciJob(1, 'failure', 1)], 42: [ciJob(1, 'success', 3)] });

async function world(t, { view = ok(merged), diff = { code: 0, stdout: 'bin/new.mjs\n', stderr: '' }, ci = defaultCi,
  ending = {}, stopped = null } = {}) {
  const f = await programFixture(t), r = f.member(), attempt = randomUUID(), calls = [];
  f.log('stage-start', { stage: 'engine' });
  f.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1 });
  f.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1,
    plan: r.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: 'super' });
  r.append('supervisor-start', { session_id: 'super', first_unit: 1 });
  r.append('unit-end', { unit: 1, pr: 12, merge_sha: null, closed: [], routed: [], found: [], minted: [], ...ending });
  if (stopped) r.append('supervisor-stop', { reason: stopped, cost_usd: 0.1 });
  else f.alive.add(1234);
  const opts = { ...f.opts, sh: (cmd, args, options) => {
    assert.equal(cmd, 'gh'); assert.equal(options.cwd, f.root);
    calls.push(args);
    if (args[0] === 'pr' && args[1] === 'view') return view;
    if (args[0] === 'pr' && args[1] === 'diff') return diff;
    if (args[0] === 'api') {
      const key = args[1].replace('repos/{owner}/{repo}/', '');
      // Another PR's history (a later unit's) is GitHub's not-found: measured as unknown, never guessed.
      return key in ci ? ci[key] : { code: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' };
    }
    assert.fail(`unexpected command: ${args}`);
  } };
  return { f, r, opts, calls, next: () => queryProgram(f.id, { ...opts, write: true }) };
}

test('a merged in-surface pull request is accepted without a session', async t => {
  const w = await world(t), d = await w.next();
  const accepted = w.f.entries().filter(e => e.event === 'unit-accepted');
  assert.equal(accepted.length, 1);
  assert.deepEqual(Object.fromEntries(['run_id', 'unit', 'pr', 'merge_sha', 'ci', 'ci_attempts'].map(k => [k, accepted[0][k]])),
    { run_id: w.r.runId, unit: 1, pr: 12, merge_sha: 'merged-sha', ci: 'success', ci_attempts: 2 });
  const checks = w.f.entries().filter(e => e.event === 'surface-check');
  assert.equal(checks.length, 1); assert.deepEqual(checks[0].outside, []); assert.deepEqual(checks[0].prs, [12]);
  assert.equal(needsSession(w.f.context(), d), false);
  assert.deepEqual(w.calls, [
    ['pr', 'view', '12', '--json', 'state,mergeCommit,statusCheckRollup'],
    ['pr', 'diff', '12', '--name-only'],
    ['api', 'repos/{owner}/{repo}/pulls/12'],
    ['api', `repos/{owner}/{repo}/${RUNS}`],
    ['api', 'repos/{owner}/{repo}/actions/runs/41/jobs?filter=all&per_page=100&page=1'],
    ['api', 'repos/{owner}/{repo}/actions/runs/42/jobs?filter=all&per_page=100&page=1'],
  ]);
  await w.next();
  assert.equal(w.f.entries().filter(e => e.event === 'unit-accepted').length, 1);
  assert.equal(w.f.entries().filter(e => e.event === 'surface-check').length, 1);
  assert.equal((await boundaryProgram(w.f.id, w.opts)).action, 'wait');
  assert.equal(w.f.launches.length, 0);
});

test('body-edit: a design-map PR record run and a rerun after the first green ci-ok leave ci_attempts at 1', async t => {
  // The old count summed `gh run list --branch` over every workflow: 3 here, where ciRounds counts 1.
  const rerun = { ...ciRun(42, 'test', 'success', 3), run_attempt: 2 };
  const ci = ciHistory([rerun, ciRun(43, 'design-map PR record', 'success', 5), ciRun(44, 'design-map PR record', null, 6)],
    { 42: [ciJob(1, 'success', 3), ciJob(2, 'success', 7)] });
  const w = await world(t, { ci });
  await w.next();
  assert.equal(w.f.entries().find(e => e.event === 'unit-accepted').ci_attempts, 1);
});

test('an incomplete CI history accepts the unit without a guessed ci_attempts', async t => {
  const w = await world(t, { ci: { ...defaultCi, [RUNS]: ok({ total_count: 2, workflow_runs: [] }) } });
  await w.next();
  const acceptance = w.f.entries().find(e => e.event === 'unit-accepted');
  assert.equal(acceptance.ci, 'success'); assert.equal(acceptance.ci_attempts, undefined);
});

for (const [name, failure] of [
  ['a failing gh reading leaves the unit pending', { view: { code: 1, stdout: '', stderr: 'network unavailable' } }],
  ['a partial reading leaves the unit pending', { view: ok({ state: 'MERGED', mergeCommit: { oid: 'merged-sha' } }) }],
  ['a rate-limited reading leaves the unit pending', { view: { code: 1, stdout: '', stderr: 'API rate limit exceeded' } }],
  ['invalid JSON leaves the unit pending', { view: { code: 0, stdout: '{', stderr: '' } }],
  ['a null check rollup leaves the unit pending', { view: ok({ ...merged, statusCheckRollup: null }) }],
  ['a partial check entry leaves the unit pending', { view: ok({ ...merged, statusCheckRollup: [{}] }) }],
  ['an empty completed check conclusion leaves the unit pending', { view: ok({ ...merged, statusCheckRollup: [{ status: 'COMPLETED', conclusion: '' }] }) }],
  ['an invalid completed check conclusion leaves the unit pending', { view: ok({ ...merged, statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'OTHER' }] }) }],
  ['a missing merge oid leaves the unit pending', { view: ok({ ...merged, mergeCommit: {} }) }],
  ['an unrecognised PR state leaves the unit pending', { view: ok({ ...merged, state: 'OTHER' }) }],
  ['a failing diff leaves the unit pending', { diff: { code: 1, stdout: '', stderr: 'failed' } }],
  ['an empty diff leaves the unit pending', { diff: { code: 0, stdout: '', stderr: '' } }],
  ['a noncanonical diff leaves the unit pending', { diff: { code: 0, stdout: '../bin/new.mjs\n', stderr: '' } }],
  ['a failing CI history read leaves the unit pending', { ci: { ...defaultCi, [RUNS]: { code: 1, stdout: '', stderr: 'HTTP 403: API rate limit exceeded' } } }],
]) test(name, async t => {
  const w = await world(t, failure), before = w.f.entries(), d = await w.next();
  assert.equal(d.pending[0].unit, 1); assert.equal(d.pending[0].run_id, w.r.runId);
  assert.equal(d.pending[0].reading, 'unknown');
  assert.deepEqual(w.f.entries(), before, 'unknown is neither a clean surface check nor an ejection');
});

test('an outside file still needs the boundary session', async t => {
  const w = await world(t, { diff: { code: 0, stdout: 'binary/new.mjs\n', stderr: '' } }), before = w.f.entries();
  const d = await w.next();
  assert.equal(d.pending[0].reading, 'outside');
  assert.deepEqual(d.pending[0].outside, ['binary/new.mjs']);
  assert.deepEqual(w.f.entries(), before);
  assert.equal(needsSession(w.f.context(), d), true);
});

test('trailing filename whitespace cannot turn an outside file into a predicted hub', async t => {
  const w = await world(t, { diff: { code: 0, stdout: 'bin/new.mjs \n', stderr: '' } });
  w.f.edit(s => { s.snapshot.stages[0].lanes[0].surfaces = ['bin/new.mjs']; });
  const d = await w.next();
  assert.equal(d.pending?.[0].reading, 'outside');
  assert.deepEqual(d.pending[0].outside, ['bin/new.mjs ']);
});

test('a thrown runner leaves the unit pending and logs no evidence', async t => {
  const w = await world(t), before = w.f.entries();
  const d = await queryProgram(w.f.id, { ...w.opts, write: true, sh: () => { throw new Error('network failed'); } });
  assert.equal(d.pending[0].reading, 'unknown'); assert.deepEqual(w.f.entries(), before);
});

test('an executed unit without a PR has an unknown reading', async t => {
  const w = await world(t, { ending: { pr: null } }), d = await w.next();
  assert.equal(d.pending[0].reading, 'unknown'); assert.deepEqual(w.calls, []);
});

test('a complete rollup with no checks records unknown CI rather than success', async t => {
  const w = await world(t, { view: ok({ ...merged, statusCheckRollup: [] }), ci: ciHistory([], {}) });
  await w.next();
  const acceptance = w.f.entries().find(e => e.event === 'unit-accepted');
  assert.equal(acceptance.ci, 'unknown'); assert.equal(acceptance.ci_attempts, undefined);
});

test('a complete legacy status context can prove successful CI', async t => {
  const w = await world(t, { view: ok({ ...merged, statusCheckRollup: [{ __typename: 'StatusContext', context: 'ci', state: 'SUCCESS' }] }) });
  await w.next(); assert.equal(w.f.entries().find(e => e.event === 'unit-accepted').ci, 'success');
});

test('a closed unmerged pull request is known and still needs the boundary session', async t => {
  const w = await world(t, { view: ok({ state: 'CLOSED', mergeCommit: null, statusCheckRollup: [] }) }), before = w.f.entries();
  const d = await w.next();
  assert.equal(d.pending[0].reading, 'closed-unmerged');
  assert.deepEqual(w.f.entries(), before); assert.equal(needsSession(w.f.context(), d), true);
});

test('an open pull request stays pending without acceptance', async t => {
  const w = await world(t, { view: ok({ state: 'OPEN', mergeCommit: null, statusCheckRollup: [] }) });
  const d = await w.next(); assert.equal(d.pending[0].reading, 'open');
  assert.equal(w.f.entries().some(e => e.event === 'unit-accepted' || e.event === 'surface-check'), false);
});

// EN-MVI04PCHPZOI AC1 and AC2: found-only work waits for the stage end; every other trigger launches at once.
test('found-only work defers its review: no session, boundary-pending with discovery-deferred, successor not waiting', async t => {
  const w = await world(t, { ending: { found: ['follow-up'] } });
  const d = await boundaryProgram(w.f.id, { ...w.opts, runId: w.r.runId, unit: 1 });
  assert.equal(d.action, 'wait'); assert.equal(w.f.launches.length, 0);
  const pending = w.f.entries().find(e => e.event === 'boundary-pending'), deferred = w.f.entries().find(e => e.event === 'discovery-deferred');
  assert.equal(pending.reason, 'found'); assert.deepEqual([deferred.run_id, deferred.unit, deferred.review], [w.r.runId, 1, 'stage-end']);
  assert.equal(needsSession(w.f.context(), (await queryProgram(w.f.id, w.opts)).decision), false);
  assert.equal(boundary(w.r.ctx(), { unit: 2 }).action, 'go');
});

for (const [name, reason, ending] of [
  ['routed work', 'routed', { routed: ['T-000000000001'] }],
  ['a minted task', 'minted', { minted: ['T-000000000001'] }],
  ['found work beside a minted task', 'minted', { found: ['follow-up'], minted: ['T-000000000001'] }],
  ['found work beside routed work', 'routed', { found: ['follow-up'], routed: ['T-000000000001'] }],
]) test(`${name} still launches a session at once`, async t => {
  const w = await world(t, { ending });
  const d = await boundaryProgram(w.f.id, { ...w.opts, runId: w.r.runId, unit: 1 });
  assert.equal(d.action, 'boundary-launched'); assert.equal(w.f.launches.length, 1);
  assert.equal(w.f.entries().find(e => e.event === 'boundary-pending').reason, reason);
  assert.equal(w.f.entries().some(e => e.event === 'discovery-deferred'), false);
  assert.equal(needsSession(w.f.context(), (await queryProgram(w.f.id, w.opts)).decision), true);
});

test("a sibling's mint still launches a session at once", async t => {
  const w = await world(t);
  w.r.append('agent-launched', { pid: 4567, unit: 1, budget_usd: 1 });
  w.f.member('sibling').append('task-minted', { unit: 1, task: 'T-000000000001', pr: 5, slot: 1 });
  assert.equal((await boundaryProgram(w.f.id, { ...w.opts, runId: w.r.runId, unit: 1 })).action, 'boundary-launched');
  assert.equal(w.f.entries().find(e => e.event === 'boundary-pending').reason, 'sibling-mint');
});

test('a blocks claim still launches a session at once, and freezes its target lane', async t => {
  const target = 'T-000000000101', found = 'T-000000000102';
  const w = await world(t, { ending: { minted: [found] } });
  w.f.edit(s => {
    s.snapshot.limits.lanes = 2; s.intake_baseline = [target];
    const lane = structuredClone(s.snapshot.stages[0].lanes[0]);
    lane.plan = 'plans/two-unit-b/PLAN.md'; lane.surfaces = ['briefs/**']; lane.plan_snapshot.units[0].scope = { tasks: [target] };
    s.snapshot.stages[0].lanes.push(lane);
  });
  w.opts.records = [
    { id: target, title: 'Planned target', status: 'TODO', owner: 'agent', depends_on: [found], acceptance_criteria: [{ id: 'AC1', check: { command: 'node check.mjs', expected_exit: 0 } }] },
    { id: found, title: 'Found prerequisite', status: 'TODO', owner: 'agent', depends_on: [], origin: { by: 'agent', program: w.f.id, run: w.r.runId, unit: 1 }, blocks: [{ task: target, ac: 'AC1', evidence: 'node check.mjs' }] },
  ];
  assert.equal((await boundaryProgram(w.f.id, { ...w.opts, runId: w.r.runId, unit: 1 })).action, 'boundary-launched');
  const d = await queryProgram(w.f.id, w.opts);
  assert.equal(d.decision.action, 'intake-review'); assert.equal(needsSession(w.f.context(), d.decision), true);
  assert.equal(d.lanes[1].holds[0].reason, 'claim'); assert.equal(d.lanes[1].holds[0].task, found);
});

test('a closed unmerged pull request still launches a session at once', async t => {
  const w = await world(t, { view: ok({ state: 'CLOSED', mergeCommit: null, statusCheckRollup: [] }) });
  assert.equal((await boundaryProgram(w.f.id, w.opts)).action, 'boundary-launched');
});

test('an outside-surface pull request still launches a session at once', async t => {
  const w = await world(t, { diff: { code: 0, stdout: 'binary/new.mjs\n', stderr: '' } });
  assert.equal((await boundaryProgram(w.f.id, w.opts)).action, 'boundary-launched');
});

test('an abnormal run end still launches a session at once', async t => {
  const w = await world(t, { stopped: 'test-failure' });
  assert.equal((await boundaryProgram(w.f.id, w.opts)).action, 'boundary-launched');
});

test('a health episode still needs a session, even with found-only work deferred', async t => {
  const w = await world(t, { stopped: 'second-crash: two crashed agents', ending: { found: ['follow-up'] } });
  const d = await w.next(); assert.equal(d.action, 'route');
  assert.equal(needsSession(w.f.context(), d), true);
  assert.equal(w.f.entries().some(e => e.event === 'discovery-deferred'), true);
});

test('a forecast breach still needs a session', async t => {
  const w = await world(t);
  assert.equal(needsSession(w.f.context(), { action: 'start', forecast_breach: true }), true);
  assert.equal(needsSession(w.f.context(), { action: 'start', forecast_breach: false }), false);
});

test('stage-end still needs the boundary session after mechanical acceptance', async t => {
  const w = await world(t, { stopped: 'unit-cap' });
  w.r.append('unit-end', { unit: 2, pr: 13, merge_sha: null, closed: [], routed: [] });
  const d = await w.next(); assert.equal(d.action, 'stage-end');
  assert.equal(needsSession(w.f.context(), d), true);
  assert.equal(w.f.entries().filter(e => e.event === 'unit-accepted').length, 2);
});

test('a clean earlier unit cannot cover a later unreadable or outside diff', async t => {
  const w = await world(t, { stopped: 'unit-cap' }); await w.next();
  w.r.append('unit-end', { unit: 2, pr: 13, merge_sha: 'merged-later', closed: [], routed: [] });
  const d = await queryProgram(w.f.id, { ...w.opts, write: true, sh: () => ({ code: 1, stdout: '', stderr: 'unavailable' }) });
  assert.equal(needsSession(w.f.context(), d), true);
  assert.equal(w.f.entries().filter(e => e.event === 'surface-check').length, 1);
});

test('status stays read-only and does not probe GitHub', async t => {
  const w = await world(t); const d = await queryProgram(w.f.id, w.opts);
  assert.equal(d.decision.pending.length, 1); assert.deepEqual(w.calls, []);
});

for (const entry of ['next', 'boundary']) test(`${entry} observes GitHub without holding the program lock`, async t => {
  const w = await world(t), sh = w.opts.sh, locked = [];
  const opts = { ...w.opts, sh: (...args) => { locked.push(existsSync(path.join(w.f.dir, 'lock'))); return sh(...args); } };
  if (entry === 'next') await queryProgram(w.f.id, { ...opts, write: true });
  else await boundaryProgram(w.f.id, opts);
  assert.deepEqual(locked, Array(6).fill(false), 'PR view, diff and the four CI history reads');
  assert.equal(w.f.entries().filter(e => e.event === 'unit-accepted').length, 1);
});

test('a surface change during a GitHub probe discards the stale reading', async t => {
  const w = await world(t), sh = w.opts.sh;
  const d = await queryProgram(w.f.id, { ...w.opts, write: true, sh: (...args) => {
    w.f.edit(s => { s.snapshot.stages[0].lanes[0].surfaces = ['elsewhere/**']; });
    return sh(...args);
  } });
  assert.equal(d.pending[0].reading, 'unknown');
  assert.equal(w.f.entries().some(e => ['unit-accepted', 'surface-check'].includes(e.event)), false);
});

test('a new unit execution during a GitHub probe discards the old reading', async t => {
  const w = await world(t), sh = w.opts.sh;
  let changed = false;
  const d = await queryProgram(w.f.id, { ...w.opts, write: true, sh: (...args) => {
    if (!changed) { changed = true; w.r.append('unit-end', { unit: 1, pr: 13, merge_sha: null, closed: [], routed: [] }); }
    return sh(...args);
  } });
  assert.equal(d.pending[0].pr, 13); assert.equal(d.pending[0].reading, 'unknown');
  assert.equal(w.f.entries().some(e => ['unit-accepted', 'surface-check'].includes(e.event)), false);
});

test('STOP does not wait for GitHub acceptance probes', async t => {
  const w = await world(t); stopProgram(w.f.id, w.opts);
  assert.deepEqual(w.calls, []);
});


test('GitHub acceptance includes shared surfaces beside lane surfaces', async t => {
  const w = await world(t, { diff: { code: 0, stdout: 'bin/new.mjs\nbacklog/archive/task.md\nroutes.json\n', stderr: '' } });
  w.f.edit(s => { s.snapshot.shared = ['backlog/**', 'routes.json']; });
  const d = await w.next();
  assert.equal(w.f.entries().filter(e => e.event === 'unit-accepted').length, 1);
  assert.deepEqual(w.f.entries().find(e => e.event === 'surface-check').outside, []);
  assert.equal(needsSession(w.f.context(), d), false);
});

test('a shared surface change during a GitHub probe discards the stale reading', async t => {
  const w = await world(t), sh = w.opts.sh;
  w.f.edit(s => { s.snapshot.shared = ['backlog/**']; });
  const d = await queryProgram(w.f.id, { ...w.opts, write: true, sh: (...args) => {
    w.f.edit(s => { s.snapshot.shared = []; });
    return sh(...args);
  } });
  assert.equal(d.pending[0].reading, 'unknown');
  assert.equal(w.f.entries().some(e => ['unit-accepted', 'surface-check'].includes(e.event)), false);
});
