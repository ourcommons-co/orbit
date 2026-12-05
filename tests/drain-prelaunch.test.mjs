// The drain's pre-launch protocol and phase stash (T-MW4MLKGTT0HQ, docs/DRAIN.md): the ordered checks that hold a task
// with the failing step named, the plan each launch creates, and a restart that launches nothing twice whichever phase
// the kill found. The rules run over hand-built rows; the rest runs ops/drain.mjs as a child process over the scratch
// project of tests/helpers/drain-fixture.mjs, and `orbit plan` is the real command under its temporary HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, incompleteFields, planInput, planVerdict } from '../ops/drain.mjs';
import { activationFile } from '../lib/router/activation.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { drainProject, outcomes } from './helpers/drain-fixture.mjs';
import { makeReady } from './fixtures/drain/ready-task.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { readParsed } from './helpers/probe.mjs';
import { endGroups } from './helpers/owned-processes.mjs';
import { waitExit } from './helpers/provider-launch.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const report = (r) => JSON.parse(r.stdout);
const ready = { kind: 'docs', acceptance_criteria: [{ id: 'AC1', covers: 'docs-accurate', text: 'Accurate', check: { command: 'true' } }, { id: 'AC2', covers: 'suite-green', text: 'Green', check: { command: 'true' } }] };
const row = (id, extra = {}) => ({ id, title: `Task ${id}`, status: 'TODO', owner: 'agent', depends_on: [], ...ready, ...extra });
const judge = (rows, opts = {}) => classify({ scope: { members: rows.map((r) => r.id), folded: [] }, rows, statusOf: (id) => rows.find((r) => r.id === id)?.status ?? null, ...opts });
const codes = (reasons) => reasons.map((r) => r.code);
const planCli = (p, dir, ...args) => spawnExited(process.execPath, [join(ROOT, 'ops', 'plan.mjs'), ...args], { cwd: dir, env: p.env, encoding: 'utf8' });
const shownPlan = (p, k) => { const r = planCli(p, p.worktree(k), 'show', '--json'); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).plan; };
const dispatches = (p, k) => p.calls().filter((c) => c.task === p.ids[k]).length;
// The loop's own lines on stderr that name a task's hold, and its clearing.
const said = (r, phrase) => r.stderr.split('\n').filter((l) => l.startsWith('drain ') && l.includes(phrase));
// The task file in its own worktree, changed so the plan's citation no longer matches.
const stale = (p, k) => writeFileSync(join(p.worktree(k), 'backlog', `${p.ids[k].toLowerCase()}.md`), `${readFileSync(join(p.worktree(k), 'backlog', `${p.ids[k].toLowerCase()}.md`), 'utf8')}\nChanged under the plan.\n`);

// ── the rules ──

test('incompleteFields names the field: no criteria, the kind, a required tag, and a check', () => {
  assert.deepEqual(codes(incompleteFields(row('T-A'))), []);
  assert.deepEqual(codes(incompleteFields(row('T-A', { acceptance_criteria: [] }))), ['incomplete(acceptance_criteria)']);
  assert.deepEqual(codes(incompleteFields(row('T-A', { kind: null }))), ['incomplete(kind)']);
  assert.deepEqual(codes(incompleteFields(row('T-A', { kind: 'no-such-kind' }))), ['incomplete(kind)']);
  const uncovered = incompleteFields(row('T-A', { acceptance_criteria: [ready.acceptance_criteria[0]] }));
  assert.deepEqual(codes(uncovered), ['incomplete(covers)']);
  assert.match(uncovered[0].detail, /suite-green/, 'the reason names the tag no criterion covers');
  const blank = incompleteFields(row('T-A', { acceptance_criteria: [ready.acceptance_criteria[0], { id: 'AC2', covers: 'suite-green', check: { command: '  ' } }] }));
  assert.ok(codes(blank).includes('incomplete(check)'));
  assert.match(blank.find((r) => r.code === 'incomplete(check)').detail, /^AC2: /);
});

test('the checks run in order: existence, then the fields, then the dependencies, then the plan', () => {
  const bare = { kind: null };
  const held = judge([row('T-A', bare)], { holds: () => ['open pull request #7 (feat/t-a)'] }).get('T-A');
  assert.equal(held.step, 'existence');
  assert.deepEqual(codes(held.reasons), ['held'], 'an open pull request says nothing about the fields yet');

  const incomplete = judge([row('T-B'), row('T-A', { ...bare, depends_on: ['T-B'] })]).get('T-A');
  assert.equal(incomplete.state, 'blocked', 'a task that can never launch does not wait for its dependency');
  assert.equal(incomplete.step, 'fields');
  assert.deepEqual(codes(incomplete.reasons), ['incomplete(kind)']);

  const waiting = judge([row('T-B'), row('T-A', { depends_on: ['T-B'] })], { planHolds: (id) => (id === 'T-A' ? { code: 'plan_validate', detail: 'blocked' } : null) }).get('T-A');
  assert.equal(waiting.state, 'waiting');
  assert.equal(waiting.step, 'dependencies', 'dependencies come before the plan');

  const outside = judge([row('T-A', { depends_on: ['T-GONE'] })]).get('T-A');
  assert.equal(outside.state, 'blocked');
  assert.deepEqual(codes(outside.reasons), ['unmet_dependencies']);

  const plan = judge([row('T-A')], { planHolds: () => ({ code: 'plan_validate', detail: 'blocked' }) }).get('T-A');
  assert.equal(plan.state, 'blocked');
  assert.equal(plan.step, 'plan');
  assert.equal(judge([row('T-A')]).get('T-A').state, 'free');
});

test('a continuation is held by incomplete fields or the plan, as a first launch is', () => {
  const ended = [{ task: 'T-A', attempt: 1, outcome: 'ended', at: '2026-11-05T00:00:00Z', ended: '2026-11-05T00:10:00Z' }];
  const now = Date.parse('2026-11-05T00:11:00Z');
  assert.equal(judge([row('T-A')], { attempts: ended, now }).get('T-A').state, 'retry');
  assert.deepEqual(codes(judge([row('T-A', { kind: null })], { attempts: ended, now }).get('T-A').reasons), ['incomplete(kind)']);
  const held = judge([row('T-A')], { attempts: ended, now, planHolds: () => ({ code: 'plan_validate', detail: 'blocked' }) }).get('T-A');
  assert.equal(held.state, 'blocked');
  assert.deepEqual(codes(held.reasons), ['plan_validate']);
});

test('planVerdict: current or no plan passes; the first mismatch replans; blocked and a failed check hold', () => {
  const changed = [{ input: 'task_file_sha', cited: 'a', current: 'b' }];
  assert.deepEqual(planVerdict({ code: 0, stdout: JSON.stringify({ state: 'current', changed: [] }) }), {});
  assert.deepEqual(planVerdict({ code: 4, stderr: 'orbit plan: missing: no active plan' }), {}, 'the dispatch creates it');
  assert.deepEqual(planVerdict({ code: 3, stdout: JSON.stringify({ state: 'replan-required', changed }) }), { replan: changed });
  const blocked = planVerdict({ code: 5, stdout: JSON.stringify({ state: 'blocked', changed }) }).hold;
  assert.equal(blocked.code, 'plan_validate');
  assert.match(blocked.detail, /blocked.*task_file_sha/);
  assert.match(planVerdict({ code: 2, stderr: 'orbit plan: invalid: unreadable' }).hold.detail, /exited 2: orbit plan: invalid: unreadable/);
  assert.match(planVerdict({ code: 3, stderr: 'orbit plan: conflict: lock held' }).hold.detail, /exited 3/, 'a writer conflict is not a replan');
});

test('planInput: bound task:<id>, one step per criterion in order, the first current', () => {
  const input = planInput(row('T-A', { acceptance_criteria: [{ id: 'AC1', text: 'One' }, { id: 'AC1', text: 'A repeated id' }, { text: 'No id' }] }), 'en-x');
  assert.deepEqual(input.bindings, [{ kind: 'task', id: 'T-A' }]);
  assert.deepEqual(input.steps.map((s) => [s.id, s.text, s.status]), [['AC1', 'One', 'in_progress'], ['ac-2', 'A repeated id', 'pending'], ['ac-3', 'No id', 'pending']]);
  assert.deepEqual(input.goal.source, { kind: 'task', ref: 'T-A' });
});

// ── refusals, end to end ──

test('an incomplete task never launches: it is reported blocked with the field named, logged once per change', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'bare', bare: true }, { key: 'live' }] });
  p.plan({ live: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().some((a) => a.outcome === 'live'), 'the other task live');
  await p.ticks();
  const rows = () => p.log('prelaunch').filter((e) => e.task === p.ids.bare);
  assert.equal(rows().length, 1, 'many ticks, one change, one row');
  assert.equal(rows()[0].step, 'fields');
  assert.deepEqual(codes(rows()[0].reasons), ['incomplete(acceptance_criteria)']);
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 1, 'the report names a task that did not land');
  const out = report(r);
  assert.deepEqual(outcomes(p, out), { landed: ['live'], blocked: ['bare'], failed: [], pending: [] });
  assert.deepEqual(codes(out.blocked[0].reasons), ['incomplete(acceptance_criteria)']);
  assert.equal(dispatches(p, 'bare'), 0);
  assert.equal(out.ended_by, 'drained', 'a held task does not keep the loop alive');
  assert.equal(said(r, `${p.ids.bare} held at fields: `).length, 1, 'the hold is printed once');
  assert.deepEqual(said(r, 'no longer held'), [], 'a hold that never clears is never said to have cleared');

  const again = await p.drain(['--json']);
  assert.equal(again.status, 1);
  assert.equal(rows().length, 1, 'a restart logs a change, not the same refusal again');
});

test('a task fixed on the base leaves the hold: the change is logged, and it launches', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'bare', bare: true }, { key: 'live' }] });
  p.plan({ live: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.log('prelaunch').some((e) => e.task === p.ids.bare && e.step === 'fields'), 'the refusal logged');
  makeReady(join(p.b.dir, `${p.ids.bare.toLowerCase()}.md`));
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'fill in the task'); p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  await p.until(() => p.log('prelaunch').some((e) => e.task === p.ids.bare && e.step === null), 'the clearing logged');
  await p.ticks();
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['bare', 'live']);
  assert.deepEqual(p.log('prelaunch').filter((e) => e.task === p.ids.bare).map((e) => e.step), ['fields', null]);
  const lines = r.stderr.split('\n');
  const held = lines.findIndex((l) => l.startsWith(`drain ${p.en.toLowerCase()}: ${p.ids.bare} held at fields: `));
  assert.notEqual(held, -1, r.stderr);
  const cleared = said(r, 'no longer held');
  assert.equal(cleared.length, 1, 'many ticks after the clearing, one line');
  assert.match(cleared[0], new RegExp(`^drain ${p.en.toLowerCase()}: ${p.ids.bare} no longer held: now [a-z-]+$`), 'the line names the task and the state the tick judged');
  assert.ok(lines.indexOf(cleared[0]) > held, 'the clearing follows the hold it ends');
});

test('a task only waiting on a dependency in the drain prints no hold, and no clearing when the dependency lands', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'first' }, { key: 'after', deps: ['first'] }] });
  p.plan({ first: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.log('prelaunch').some((e) => e.task === p.ids.after && e.step === 'dependencies'), 'the wait logged');
  await p.ticks();
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['after', 'first']);
  assert.deepEqual(p.log('prelaunch').filter((e) => e.task === p.ids.after).map((e) => e.step), ['dependencies', null], 'the wait began and ended');
  assert.deepEqual(said(r, 'held'), [], 'a hold that was never shown has no clearing to announce');
});

test('--check names the same hold and writes nothing', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'bare', bare: true }] });
  const r = await p.drain(['--check', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const plan = report(r);
  assert.deepEqual(plan.launch, []);
  assert.deepEqual(codes(plan.tasks[0].reasons), ['incomplete(acceptance_criteria)']);
  assert.equal(existsSync(p.dir), false);
});

// ── the plan ──

test('each launch creates a plan bound task:<id> with the criteria as steps, and a continuation keeps it', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, exit: 1 }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const plan = shownPlan(p, 'a');
  assert.deepEqual(plan.bindings, [{ kind: 'task', id: p.ids.a }]);
  assert.deepEqual(plan.steps.map((s) => [s.id, s.text]), [['AC1', "The fixture's docs are accurate."], ['AC2', "The fixture's suite passes."]]);
  assert.equal(plan.current_step, 'AC1');
  assert.equal(plan.revision, 1, 'the second dispatch found the plan and created none');
  assert.equal(dispatches(p, 'a'), 2);
  assert.ok(p.calls('plan').length >= 1, 'the continuation asked orbit plan validate');
  assert.ok(existsSync(join(p.dir, 'plans', `${p.ids.a.toLowerCase()}-2.json`)), 'the input stays in the state folder');
});

for (const failAfterSession of [false, true]) test(`the real launch creates the plan before its session, gives the session the binding, and refuses a plan bound elsewhere${failAfterSession ? ' (following assertion fails)' : ''}`, async (t) => {
  const removals = [], monitors = [];
  let cleanupPromise;
  const cleanup = () => cleanupPromise ??= (async () => {
    try {
      writeFileSync(join(p.base, 'release-provider'), '');
      for (const { pid, dir } of monitors) {
        await p.until(() => existsSync(join(dir, 'exit.json')), `completion ${dir}/exit.json (pid=${pid})`);
        await waitExit(pid);
      }
    } finally {
      await endGroups(monitors.map(({ pid }) => pid));
      for (const remove of removals) await remove();
    }
  })();
  t.after(cleanup);
  // The backlog fixture registers base removal immediately; defer it until our launched monitors settle.
  const p = drainProject({ after: (hook) => removals.push(hook) }, { tasks: [{ key: 'a' }, { key: 'b' }] });
  const bin = join(p.base, 'claude-bin'), seen = join(p.base, 'session.json');
  mkdirSync(bin);
  // Reads the plan as the session would, at its own start.
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const { spawnSync } = require('child_process');
const show = spawnSync(process.execPath, [${JSON.stringify(join(ROOT, 'ops', 'plan.mjs'))}, 'show', '--json'], { encoding: 'utf8' });
require('fs').writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ binding: process.env.ORBIT_PLAN_BINDING ?? null, input: process.env.ORBIT_DRAIN_PLAN ?? null, plan: show.status === 0 ? JSON.parse(show.stdout).plan : null }));
const timer = setInterval(() => {
  if (!require('fs').existsSync(${JSON.stringify(join(p.base, 'release-provider'))})) return;
  clearInterval(timer);
  console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'done' }));
}, 25);
`);
  chmodSync(join(bin, 'claude'), 0o755);
  const worktree = join(p.base, 'wt');
  p.git('-C', p.main, 'worktree', 'add', '-q', worktree, '-b', 'feat/wt', 'HEAD');
  const state = join(p.base, 'state'), input = join(p.base, 'plan.json');
  const row = (id) => ({ id, title: 'Fixture', ...ready });
  const launch = (task) => {
    const result = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', task, '--provider', 'claude', '--dir', worktree, '--state', state],
      { cwd: worktree, encoding: 'utf8', input: 'the brief', env: { ...p.env, PATH: `${bin}${delimiter}${p.env.PATH}`, ORBIT_DRAIN_PLAN: input } });
    const match = /pid=(\d+) log=(.+)$/m.exec(result.stdout);
    if (match) monitors.push({ pid: Number(match[1]), dir: match[2] });
    return result;
  };

  writeFileSync(input, JSON.stringify(planInput(row(p.ids.a), 'en-x')));
  const first = launch(p.ids.a);
  assert.equal(first.status, 0, first.stderr);
  const session = await p.until(() => readParsed(seen), 'the session to start');
  assert.equal(existsSync(join(monitors[0].dir, 'exit.json')), false, 'session readiness precedes writer completion');
  if (failAfterSession) {
    await assert.rejects(async () => {
      try { assert.fail('following assertion fails'); } finally { await cleanup(); }
    }, /following assertion fails/);
    assert.equal(existsSync(p.base), false, 'completion was checked before the backlog fixture removed base');
    return;
  }
  assert.equal(session.binding, `task:${p.ids.a}`);
  assert.equal(session.input, null, "the drain's hand-off is not the session's");
  assert.deepEqual(session.plan.steps.map((s) => s.id), ['AC1', 'AC2']);

  writeFileSync(input, JSON.stringify(planInput(row(p.ids.b), 'en-x')));
  const before = readdirSync(join(state, 'dispatch')).length;
  const refused = launch(p.ids.b);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, new RegExp(`bound to task:${p.ids.a}, not task:${p.ids.b}`));
  assert.equal(readdirSync(join(state, 'dispatch')).length, before, 'a refusal leaves no run folder, so the drain counts no attempt');
});

test('load and headroom come before orbit plan validate: a held launch moves no mismatch count', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().some((a) => a.outcome === 'live'), 'the first run live');
  assert.equal(p.calls('plan').length, 0, 'no worktree yet at the first launch: nothing to validate');
  p.put('load.json', JSON.stringify({ verdict: 'refuse', refusals: [{ resource: 'memory', reason: 'critical' }], unreadable: [] }));
  p.put('release');
  await p.until(() => p.log('hold').length, 'the hold');
  await p.ticks();
  assert.equal(p.calls('plan').length, 0, 'the load refused first');
  p.put('load.json', JSON.stringify({ verdict: 'fit', refusals: [], unreadable: [] }));
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.equal(p.calls('plan').length, 2, 'preview and consume once the load fits');
  assert.equal(dispatches(p, 'a'), 2);
});

test('a first mismatch launches the continuation with the changed inputs named; the agent replans', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, reportHold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().some((a) => a.outcome === 'live'), 'the first run live');
  await p.until(() => p.attempts().some(a => a.run_dir && existsSync(join(a.run_dir, 'awaiting-report'))), 'the first worker committed its work');
  stale(p, 'a');
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr + p.diagnostics());
  assert.equal(dispatches(p, 'a'), 2);
  const note = p.calls().at(-1).note;
  assert.match(note, /citing inputs that have changed: task_file_sha/);
  assert.match(note, /"replan": true/);
  assert.doesNotMatch(p.calls()[0].note, /citing inputs/);
  const launched = p.log().filter((e) => e.event === 'launched');
  assert.deepEqual(launched.map((e) => e.replan), [undefined, ['task_file_sha']], 'the log says which launch was replan-required (Einstein counts it)');
});

test('a refused continuation spends no strike before the next dispatch launches with replan inputs', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, reportHold: 'release' }, { refuse: 'transient admission refusal' }, { hold: 'finish' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().some(a => a.outcome === 'live'), 'the first run live');
  await p.until(() => p.attempts().some(a => a.run_dir && existsSync(join(a.run_dir, 'awaiting-report'))), 'the first worker committed its work');
  stale(p, 'a');
  p.put('release');
  await p.until(() => p.log('refused').length, 'the refused continuation');
  // On broken code the drain ends blocked instead of ever starting this worker.
  await p.until(() => p.log('launched').length === 2 || p.log('prelaunch').some(e => e.step === 'plan'), 'the continuation or a plan hold');
  const launched = p.log('launched');
  assert.equal(launched.length, 2);
  assert.deepEqual(launched[1].replan, ['task_file_sha']);
  const shown = planCli(p, p.worktree('a'), 'show', '--json');
  assert.equal(shown.status, 0, shown.stderr);
  const count = join(dirname(JSON.parse(shown.stdout).record), 'fence-state.json');
  await p.until(() => existsSync(count), 'the launched attempt to consume its strike');
  assert.equal(JSON.parse(readFileSync(count, 'utf8')).consecutive, 1);
  p.put('finish');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.equal(dispatches(p, 'a'), 3);
  assert.equal(p.log('prelaunch').filter(e => e.step === 'plan').length, 0);
});

test('a plan past its first mismatch holds the task blocked with the step named, and it is never launched', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ land: false, reportHold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().some((a) => a.outcome === 'live'), 'the first run live');
  await p.until(() => p.attempts().some(a => a.run_dir && existsSync(join(a.run_dir, 'awaiting-report'))), 'the first worker committed its work');
  stale(p, 'a');
  assert.equal(planCli(p, p.worktree('a'), 'validate', '--json').status, 3, 'the first mismatch is spent before the loop asks');
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 1);
  assert.equal(dispatches(p, 'a'), 1);
  const out = report(r);
  assert.deepEqual(codes(out.blocked[0].reasons), ['plan_validate']);
  assert.match(out.blocked[0].reasons[0].detail, /task_file_sha/);
  const logged = p.log('prelaunch').filter((e) => e.step === 'plan');
  assert.equal(logged.length, 1);
  assert.deepEqual(codes(logged[0].reasons), ['plan_validate']);
});

// ── the phase stash: kill the loop at each phase and resume ──

const attemptsFile = (p) => join(p.dir, 'attempts.jsonl');
const editAttempts = (p, change) => writeFileSync(attemptsFile(p), p.attempts().map((a) => `${JSON.stringify(change(a))}\n`).join(''));

for (const [phase, after] of [
  ['prelaunch', (p) => {
    assert.deepEqual(p.attempts(), [], 'no attempt yet');
    assert.equal(dispatches(p, 'a'), 0);
  }],
  ['launching', (p) => {
    assert.equal(p.json('drain.json').phases[p.ids.a].phase, 'launching');
    assert.equal(dispatches(p, 'a'), 0, 'killed before the dispatch started');
    // Past the grace a launching row waits out: it was not launched, and the task may go.
    editAttempts(p, (a) => ({ ...a, at: new Date(Date.now() - 11 * 60_000).toISOString() }));
  }],
  ['dispatched-awaiting-report', (p) => {
    const stash = p.json('drain.json').phases[p.ids.a];
    assert.equal(stash.phase, 'dispatched-awaiting-report');
    assert.ok(stash.run.startsWith(p.ids.a.toLowerCase()));
    assert.equal(p.attempts()[0].outcome, 'launching', 'the stash moved first');
    assert.equal(dispatches(p, 'a'), 1);
  }],
  ['live', (p) => {
    assert.equal(p.json('drain.json').phases[p.ids.a].phase, 'dispatched-awaiting-report');
    assert.equal(p.attempts()[0].outcome, 'live');
  }],
  ['reported', (p) => {
    assert.deepEqual(p.json('drain.json').phases, {}, 'the report settled the stash');
    assert.equal(p.attempts()[0].outcome, 'landed');
  }],
]) {
  test(`killed at ${phase}: the restart launches nothing twice`, async (t) => {
    const p = drainProject(t, { tasks: [{ key: 'a' }] });
    const killed = await p.killedAt(phase, ['--json']).done;
    assert.equal(killed.signal, 'SIGKILL', killed.stderr);
    after(p);
    const r = await p.drain(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(outcomes(p, report(r)).landed, ['a']);
    assert.equal(dispatches(p, 'a'), 1, 'one launch across the kill');
    assert.deepEqual(p.json('drain.json').phases, {});
  });
}

test('killed while the dispatch runs: the restart finds the run and launches nothing twice', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ killDrain: true, hold: 'release' }] });
  const killed = await p.start(['--json']).done;
  assert.equal(killed.signal, 'SIGKILL');
  assert.equal(p.json('drain.json').phases[p.ids.a].phase, 'launching');
  const loop = p.start(['--json']);
  await p.until(() => p.attempts()[0]?.outcome === 'live', 'the run found');
  assert.equal(p.json('drain.json').phases[p.ids.a].phase, 'dispatched-awaiting-report');
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.equal(dispatches(p, 'a'), 1);
});

test('the stash names the run when nothing else can: a restart resumes it, it does not launch again', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  await p.killedAt('dispatched-awaiting-report', ['--json']).done;
  const { run } = p.json('drain.json').phases[p.ids.a];
  // A row dated after its run (a clock that moved): the search for the run folder cannot match it.
  editAttempts(p, (a) => ({ ...a, at: new Date(Date.now() + 3_600_000).toISOString() }));
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(dispatches(p, 'a'), 1);
  assert.equal(p.attempts()[0].run, run);
  assert.equal(p.attempts()[0].outcome, 'landed');
});

test("a launch's own refusal is the reason reported, not the shell's closing line", async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [1, 2, 3].map(() => ({ refuse: 'x', stderr: ['dispatch: the active plan is bound to task:T-OTHER'] })) });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 1);
  const [blocked] = report(r).blocked;
  assert.deepEqual(codes(blocked.reasons), ['dispatch_refused']);
  assert.match(blocked.reasons[0].detail, /dispatch: the active plan is bound to task:T-OTHER/);
});

test('requireSpec holds both a new drain task and its continuation until the block is present', () => {
  const task = row('T-A', { kind: 'feature', acceptance_criteria: ['behaviour-test', 'docs-updated', 'suite-green'].map((covers, i) => ({ id: `AC${i + 1}`, covers, check: { command: 'npm test' } })) });
  for (const attempts of [[], [{ task: 'T-A', outcome: 'ended', ended: '2026-11-05T00:10:00Z' }]]) {
    const held = judge([task], { requireSpec: true, attempts }).get(task.id);
    assert.equal(held.state, 'blocked');
    assert.equal(held.step, 'fields');
    assert.deepEqual(codes(held.reasons), ['incomplete(spec_missing)']);
  }
  assert.equal(judge([task], { requireSpec: false }).get(task.id).state, 'free');
  task.spec = { outputs: [{ kind: 'path', ref: 'x.mjs', ac: ['AC1', 'AC2'] }] };
  assert.equal(judge([task], { requireSpec: true }).get(task.id).state, 'free');
});

test('a Gemini drain refuses to start, naming the reason, when its profile is not ready', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const cfgPath = join(p.main, '.orbit', 'config.json');
  writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), router: { mode: 'automatic', policy: POLICY_VERSION }, yolo: { migrations: 'none' } }, null, 2));
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-qm', 'enable router');
  p.git('-C', p.main, 'push', '-q', 'origin', 'HEAD');
  const act = fixtureActivation(p.main, p.env.HOME, { google: true });
  const env = { ...act.env, PATH: `${join(p.base, 'stub-bin')}${delimiter}${act.env.PATH}` };
  // 1. Yolo off refuses start and --check before creating any state folder.
  const noYolo = await p.drain(['--provider', 'antigravity', '--profile', 'carbon-medium'], env);
  assert.equal(noYolo.status, 2);
  assert.match(noYolo.stderr, /yolo/i);
  assert.equal(existsSync(p.dir), false);
  assert.deepEqual(p.calls(), []);
  const checkNoYolo = await p.drain(['--check', '--provider', 'antigravity', '--profile', 'carbon-medium'], env);
  assert.equal(checkNoYolo.status, 2);
  assert.match(checkNoYolo.stderr, /yolo/i);
  assert.equal(existsSync(p.dir), false);

  // Enable yolo, then remove carbon-medium from activation: still refuses exit 2, writes nothing.
  const yolo = switchFile(act.env);
  mkdirSync(dirname(yolo), { recursive: true });
  writeFileSync(yolo, JSON.stringify({ [p.main]: { since: '2026-11-28' } }));
  const actFile = activationFile(p.main, act.env), saved = JSON.parse(readFileSync(actFile, 'utf8'));
  writeFileSync(actFile, JSON.stringify({ ...saved, profiles: saved.profiles.filter((x) => x !== 'carbon-medium') }));
  const notAct = await p.drain(['--provider', 'antigravity', '--profile', 'carbon-medium'], env);
  assert.equal(notAct.status, 2);
  assert.match(notAct.stderr, /carbon-medium is not activated.*orbit router activate/);
  assert.equal(existsSync(p.dir), false);

  // Restore activation: ready starts and lands.
  writeFileSync(actFile, JSON.stringify(saved));
  const ok = await p.drain(['--provider', 'antigravity', '--profile', 'carbon-medium', '--json'], env);
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(outcomes(p, report(ok)).landed, ['a']);
});

test('a drain with --provider auto leaves each launch to the Router and records what launched', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }] });
  const check = await p.drain(['--check', '--provider', 'auto', '--json']);
  assert.equal(check.status, 0, check.stderr);
  const plan = report(check);
  assert.equal(plan.provider, 'auto');
  assert.deepEqual(plan.harnesses, ['claude', 'codex'], 'default auto routing restricts to the 2-harness contract');
  const expCheck = await p.drain(['--check', '--provider', 'auto', '--json'], { ORBIT_EXPERIMENTAL_HARNESSES: '1' });
  assert.equal(expCheck.status, 0, expCheck.stderr);
  const expPlan = report(expCheck);
  assert.ok(Array.isArray(expPlan.harnesses) && expPlan.harnesses.includes('antigravity') && expPlan.harnesses.includes('codex'));
  p.plan({ a: [{ launched: 'claude' }], b: [{ launched: 'antigravity' }] });
  const r = await p.drain(['--provider', 'auto', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(p.calls().map((c) => c.provider), ['auto', 'auto']);
  const byKey = Object.fromEntries(p.attempts().map((a) => [p.key(a.task), a.provider]));
  assert.deepEqual(byKey, { a: 'claude', b: 'antigravity' });
  const logged = Object.fromEntries(p.log('launched').map((e) => [p.key(e.task), e.provider]));
  assert.deepEqual(logged, { a: 'claude', b: 'antigravity' });
});
