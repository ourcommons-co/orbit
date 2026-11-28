import './helpers/no-chain-env.mjs';
import { pgrepFixture, markedProcess } from './helpers/pgrep-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import { stringify, parse } from 'yaml';
import { checkProgram } from '../chain/program-check.mjs';
import { recordProgram, programIntake } from '../chain/program-records.mjs';
import { programBrief } from '../chain/program_brief.mjs';
import { validateEvent, readLog, pidAlive, boundary, decide, launchBoundary } from '../chain/run.mjs';
import { validateProgramEvent } from '../chain/program-events.mjs';
import { evaluateProgram, programBudget } from '../chain/program-model.mjs';
import { initProgram, rebaseProgram, loadProgram, logProgram, queryProgram, stopProgram, dryRunTimeoutMs, DRY_RUN_FLOOR_MS, programStatus } from '../chain/program.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
import { boundaryProgram, wakeProgram, needsSession, settleProgram } from '../chain/program-runtime.mjs';
import { queueProgram, chainTick, resumeQueue } from '../chain/program-chain.mjs';
import { readQueue, readQueueLog, queueRecommendation, stopScope } from '../chain/program-queue.mjs';
import { heldProcess } from '../chain/held-process.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { resume, runFork, stopForkGuard } from '../chain/transports/run-dir.mjs';
import { messageFixture } from './helpers/message-fixture.mjs';
import { programState } from '../ops/program_watch.mjs';
import { checkBlockingEvidence } from '../chain/program-intake.mjs';
import { at, ts, time, event, healthy, plan, context, options, evaluate, next, started, run, hold, decision, replan, project, recordWorktree, liveMember } from './helpers/program-test-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

// Whole programs over real stub run processes. All state and the ledger belong to this fixture HOME.
function dryFixture(t, { tasks = false, ready = false, landed = true } = {}) {
  const p = project(t);
  p.env.CHAIN_DRY_PCT = '0'; // Exercise two cumulative unit costs in one session.
  p.env.CLAUDE_CONFIG_DIR = path.join(p.env.HOME, '.claude');
  for (const key of Object.keys(p.env)) if (/^(GH_|GITHUB_|CLAUDE_)/.test(key) && key !== 'CLAUDE_CONFIG_DIR') delete p.env[key];
  writeFileSync(path.join(p.root, '.git/info/exclude'), '/test-home/\n/runs/\n/programs/\n/dry-clock\n/readings.json\n');
  const taskIds = ['T-AAAAAAAAAAAA', 'T-BBBBBBBBBBBB', 'T-CCCCCCCCCCCC', 'T-DDDDDDDDDDDD'];
  if (tasks) {
    mkdirSync(path.join(p.root, 'backlog'), { recursive: true });
    for (const [i, id] of taskIds.entries()) writeFileSync(path.join(p.root, 'backlog', `${id}.md`), `---\n${stringify({ id, title: `Fixture ${i}`, type: 'T', status: 'TODO', owner: 'agent', depends_on: i ? [taskIds[i - 1]] : [] })}---\nFixture task\n`);
    for (const [i, name] of ['two-unit', 'two-unit-b'].entries()) {
      const file = path.join(p.root, 'plans', name, 'PLAN.md'), text = readFileSync(file, 'utf8'), plan = parse(text.split('---')[1]);
      plan.units.forEach((u, j) => { u.scope = { tasks: [taskIds[i * 2 + j]] }; });
      writeFileSync(file, `---\n${stringify(plan)}---${text.split('---').slice(2).join('---')}`);
    }
  }
  if (ready) {
    writeFileSync(path.join(p.root, 'plans/two-unit/authorisation.md'), 'Fixture plan grant\n');
    p.git('remote', 'add', 'origin', p.root); // Fetches are local; no network.
  }
  if (tasks || ready) { p.git('add', 'plans', 'backlog'); p.git('commit', '-qm', 'fixture program inputs'); if (landed) p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD'); }
  const cli = (...args) => spawnExited(process.execPath, [path.resolve('chain/program.mjs'), ...args], { cwd: p.root, env: p.env, encoding: 'utf8', timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  const dry = (knobs = {}, seconds = 45) => {
    Object.assign(p.env, knobs);
    const before = p.git('status', '--porcelain');
    const r = cli('supervise', p.file, '--dry-run', '--timeout-seconds', String(seconds));
    assert.equal(r.error, undefined, r.error?.message);
    assert.ok(r.stdout.trim(), r.stderr);
    const result = JSON.parse(r.stdout);
    assert.equal(r.status, result.code, r.stderr);
    assert.equal(p.git('status', '--porcelain'), before, 'dry runs never change the checkout or ledger');
    assert.equal(existsSync(p.dir), false, 'the real program is never initialised');
    for (const e of result.entries) assert.deepEqual(validateProgramEvent(e), [], JSON.stringify(e));
    return result;
  };
  const clock = () => { const file = path.join(p.root, 'dry-clock'); writeFileSync(file, ts); p.env.CHAIN_DRY_PROGRAM_CLOCK = file; return file; };
  const readings = values => { const file = path.join(p.root, 'readings.json'); writeFileSync(file, JSON.stringify(values)); p.env.CHAIN_DRY_PROGRAM_READINGS = file; };
  return { ...p, cli, dry, clock, readings, taskIds };
}
const events = (result, name) => result.entries.filter(e => e.event === name);

for (const failure of ['workspace', 'launch', 'start']) test(`BF-MVGHVB6CKJTP: a fired waiter logs a ${failure} error and retries without an operator hold`, async t => {
  const f = await programFixture(t), until = new Date(f.opts.at + 1000).toISOString();
  if (failure === 'start') f.log('stage-start', { stage: 'engine' });
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until, reason: 'fixture wait', run_id: 'other' }));
  await boundaryProgram(f.id, f.opts);
  const first = f.state().waiter; assert.ok(first);
  rmSync(path.join(f.runRoot, 'HOLD'));
  let at = Date.parse(until), attempts = 0;
  const error = new Error(failure === 'workspace' ? 'program worktree is reserved by another launch' : `${failure} failed`);
  const opts = () => ({ ...f.opts, at, [failure]: () => { attempts++; throw error; } });
  await assert.rejects(wakeProgram(f.id, { ...opts(), fire: first.generation }), e => e === error);
  const health = f.entries().filter(e => e.event === 'health');
  assert.equal(health.length, 1, 'the ignored stderr must have a durable replacement');
  assert.deepEqual(validateProgramEvent(health[0]), []);
  assert.match(health[0].detail, new RegExp(error.message));
  assert.equal(health[0].response, 'retry');
  assert.equal(f.entries().some(e => e.event === 'held'), false);
  const retry = f.state().waiter; assert.ok(retry, 'a transient error keeps an automatic retry');
  if (failure === 'start') assert.equal(f.waiters.length, 2, 'keep the waiter already installed by the mechanical boundary');
  assert.notEqual(retry.generation, first.generation);
  assert.ok(Date.parse(retry.at) > at, 'the retry must not spin');
  assert.equal(attempts, 1);
  assert.equal((await wakeProgram(f.id, { ...opts(), fire: first.generation })).action, 'stale');
  assert.equal(attempts, 1, 'a stale fire cannot retry the failed operation');
  at = Date.parse(retry.at);
  const next = await wakeProgram(f.id, { ...f.opts, at, fire: retry.generation,
    ...(failure === 'start' ? { start: async () => { attempts++; return { fired: false }; } } : {}) });
  assert.equal(next.action, failure === 'start' ? 'start-refused' : 'boundary-launched');
  assert.equal(f.entries().filter(e => e.event === 'held').length, 0, 'the retry needs no operator release');
});

test('BF-MVGHVB6CKJTP: retry spawn failure leaves a visible hold and preserves the original error', async t => {
  const f = await programFixture(t), until = new Date(f.opts.at + 1000).toISOString();
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until, reason: 'fixture wait', run_id: 'other' }));
  await boundaryProgram(f.id, f.opts);
  const first = f.state().waiter; rmSync(path.join(f.runRoot, 'HOLD'));
  const error = new Error('boundary launch failed'), at = Date.parse(until);
  await assert.rejects(wakeProgram(f.id, { ...f.opts, at, fire: first.generation,
    launch: () => { throw error; }, spawnWaiter: () => { throw new Error('waiter failed to spawn'); } }), e => e === error);
  assert.equal(f.state().waiter, null);
  const held = f.entries().find(e => e.event === 'held'); assert.ok(held);
  assert.deepEqual(validateProgramEvent(held), []);
  assert.match(held.detail, /waiter failed to spawn/); assert.match(held.detail, /boundary launch failed/);
  const shown = await queryProgram(f.id, { ...f.opts, at });
  assert.equal(shown.holds[0].id, held.id); assert.equal(shown.decision.action, 'wait');
  assert.equal((await wakeProgram(f.id, { ...f.opts, at, release: held.id })).action, 'boundary-launched');
});

for (const terminal of [false, true]) test(`BF-MVGHVB6CKJTP: error recovery preserves ${terminal ? 'a terminal program' : 'a concurrent replacement waiter'}`, async t => {
  const f = await programFixture(t), until = new Date(f.opts.at + 1000).toISOString();
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until, reason: 'fixture wait', run_id: 'other' }));
  await boundaryProgram(f.id, f.opts);
  const first = f.state().waiter; rmSync(path.join(f.runRoot, 'HOLD'));
  const replacement = { pid: 7000, at: new Date(f.opts.at + 60000).toISOString(), generation: first.generation + 10 };
  const error = new Error('start failed after another entry');
  f.log('stage-start', { stage: 'engine' });
  await assert.rejects(wakeProgram(f.id, { ...f.opts, at: Date.parse(until), fire: first.generation,
    start: async () => {
      // Mechanical starts run outside the program lock; another entry can publish here.
      f.edit(s => {
        s.waiter = terminal ? null : replacement; s.waiter_generation = replacement.generation;
        if (terminal) s.terminal = { reason: 'operator', at: until };
      });
      throw error;
    } }), e => e === error);
  assert.deepEqual(f.state().waiter, terminal ? null : replacement);
  assert.equal(f.waiters.length, 2, 'recovery must not spawn over the newer entry');
  const health = f.entries().find(e => e.event === 'health'); assert.ok(health);
  assert.deepEqual(validateProgramEvent(health), []);
  assert.equal(health.response, terminal ? 'report' : 'retry');
  assert.equal(f.entries().some(e => e.event === 'held'), false);
});

for (const failure of ['release', 'null-wake', 'null-retry']) test(`BF-MVGHVB6CKJTP: ${failure} failure leaves a waiter or visible hold`, async t => {
  const f = await programFixture(t), until = new Date(f.opts.at + 1000).toISOString();
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until, reason: 'fixture wait', run_id: 'other' }));
  await boundaryProgram(f.id, f.opts);
  const first = f.state().waiter; rmSync(path.join(f.runRoot, 'HOLD'));
  const error = failure === 'null-wake' ? null : new Error(`${failure} failed`);
  let cancelled = false;
  const launch = failure === 'release' ? () => ({ pid: 99999, release() { throw error; }, cancel() { cancelled = true; } })
    : () => { throw error; };
  await assert.rejects(wakeProgram(f.id, { ...f.opts, at: Date.parse(until), fire: first.generation, launch,
    ...(failure === 'null-retry' ? { spawnWaiter: () => { throw undefined; } } : {}) }), e => e === error);
  const health = f.entries().find(e => e.event === 'health'); assert.ok(health);
  assert.deepEqual(validateProgramEvent(health), []);
  if (failure === 'null-retry') {
    const held = f.entries().find(e => e.event === 'held'); assert.ok(held);
    assert.match(held.detail, /undefined/); assert.match(held.detail, /null-retry failed/);
    assert.equal(f.state().waiter, null);
  } else {
    assert.ok(f.state().waiter, 'even an advanced empty registration must be re-armed');
    assert.equal((await wakeProgram(f.id, { ...f.opts, at: Date.parse(f.state().waiter.at), fire: f.state().waiter.generation })).action, 'boundary-launched');
  }
  if (failure === 'release') assert.equal(cancelled, true);
});

test('a small one-stage, one-lane program clears readiness and completes its member run', t => {
  const p = dryFixture(t, { tasks: true, ready: true });
  p.change(program => { program.stages = program.stages.slice(0, 1); });
  const ready = programReady(p); assert.equal(ready.status, 0, ready.stderr || ready.stdout);
  const facts = JSON.parse(ready.stdout).facts;
  assert.equal(facts.plans.length, 1); assert.equal(facts.dryRun.detail, 'program-complete');
  const result = p.dry();
  assert.equal(result.reason, 'program-complete'); assert.equal(result.code, 0);
  assert.equal(events(result, 'stage-start').length, 1);
  assert.equal(events(result, 'run-started').length, 1);
  assert.equal(events(result, 'unit-accepted').length, 2);
  assert.equal(events(result, 'stage-end')[0].clean, true);
  assert.equal(events(result, 'program-stop').length, 1);
});

test('program dry run completes both stages, accepts units, and uses cumulative session cost', t => {
  const p = dryFixture(t), clock = p.clock();
  const r = p.dry({ CHAIN_DRY_PROGRAM_COST: '0.25' });
  assert.equal(r.reason, 'program-complete'); assert.equal(r.code, 0);
  assert.deepEqual(events(r, 'stage-start').map(e => e.stage), ['engine', 'briefs']);
  assert.deepEqual(events(r, 'stage-end').map(e => [e.stage, e.clean, e.units_done, e.cost_usd]), [['engine', true, 2, 0.5], ['briefs', true, 2, 0.5]]);
  assert.equal(events(r, 'run-starting').length, 2); assert.equal(events(r, 'run-started').length, 2);
  assert.deepEqual(events(r, 'run-ended').map(e => [e.reason, e.cost_usd, e.cost_unknown]), [['plan-complete', 0.5, false], ['plan-complete', 0.5, false]]);
  assert.equal(events(r, 'unit-accepted').length, 4); assert.equal(events(r, 'program-stop').length, 1);
  for (const run of r.runs) {
    assert.deepEqual(run.entries.filter(e => e.event === 'unit-end').map(e => e.cost_usd), [0.25, 0.5]);
    assert.equal(run.entries.find(e => e.event === 'supervisor-stop').reason, 'plan-complete');
    assert.ok(run.entries.some(e => e.event === 'agent-launched'));
  }
  assert.equal(readFileSync(clock, 'utf8'), ts, 'stub completion precedes the injected hang/ack clock');
});
for (const [reason, knobs] of [['stop-file', { CHAIN_DRY_PROGRAM_STOP: 'engine' }], ['budget', { CHAIN_DRY_PROGRAM_COST: '10' }]]) {
  test(`program dry run drains on ${reason}`, t => {
    const r = dryFixture(t).dry(knobs);
    assert.equal(r.reason, reason); assert.equal(r.code, 1);
    assert.equal(events(r, 'run-started').length, 1);
    assert.equal(events(r, 'run-ended').length, 1);
    assert.equal(events(r, 'program-stop')[0].reason, reason);
    assert.ok(r.runs[0].entries.some(e => e.event === 'supervisor-stop'));
  });
}
test('program dry run exchanges a real contract-checked question and supervisor answer', t => {
  const r = dryFixture(t).dry({ CHAIN_DRY_PROGRAM_QUESTION: 'engine' });
  assert.equal(r.reason, 'program-complete');
  const log = r.runs[0].entries, q = log.find(e => e.event === 'question'), a = log.find(e => e.event === 'answer');
  assert.equal(q.to, 'supervisor'); assert.equal(a.question_id, q.id); assert.equal(a.via, 'run-dir'); assert.equal(a.outcome, 'answered');
  assert.equal(a.session_id, log.find(e => e.event === 'supervisor-start').session_id);
  assert.deepEqual(validateEvent(a), []);
});
test('program dry run faults log health and a failed replan without planning', t => {
  const r = dryFixture(t).dry({ CHAIN_DRY_PROGRAM_FAULT: 'engine:plan-invalid' });
  assert.equal(r.reason, 'dry-replan'); assert.equal(events(r, 'health')[0].response, 'replan');
  assert.equal(events(r, 'run-ended')[0].reason, 'plan-invalid');
  assert.deepEqual(events(r, 'replan').map(e => e.outcome), ['attempted', 'failed']);
  assert.equal(events(r, 'program-stop').length, 0);
});
test('program dry readings hold then admit without advancing the clock; the held stage is not clean', t => {
  const p = dryFixture(t); p.readings([{ ...healthy, cpu_idle_pct: 0 }, healthy]);
  const r = p.dry(); assert.equal(r.reason, 'program-complete');
  assert.deepEqual(events(r, 'admission').slice(0, 2).map(e => e.decision), ['hold', 'admit']);
  assert.equal(events(r, 'stage-end')[0].clean, false);
});
test('program dry clock advances through a retry and then completes', t => {
  const p = dryFixture(t), clock = p.clock();
  const r = p.dry({ CHAIN_DRY_PROGRAM_FAULT: 'engine:hang' });
  assert.equal(r.reason, 'program-complete');
  const h = events(r, 'health')[0]; assert.equal(h.response, 'retry'); assert.equal(h.until, time(2));
  assert.equal(readFileSync(clock, 'utf8').trim(), time(2));
  assert.equal(events(r, 'run-started')[1].first_unit, 1);
  assert.equal(events(r, 'run-started')[1].ts, time(2));
});
test('BF-MV6EFCUNNS40: live vendor-capacity park persists HOLD and waits through reload until its deadline', async t => {
  const f = await programFixture(t);
  f.log('stage-start', { stage: 'engine' });
  const episode = { stage: 'engine', lane: 0, first_unit: 1, code: 'vendor-capacity' };
  const refuse = (run_id, at) => {
    const r = f.member(run_id);
    f.log('run-ended', { stage: 'engine', lane: 0, first_unit: 1, run_id,
      reason: 'vendor-capacity: Selected model is at capacity', units_done: [], cost_usd: 0, cost_unknown: false, uncovered_launches: 0, throttled: 0 });
    r.append('supervisor-stop', { reason: 'vendor-capacity: Selected model is at capacity' });
    return evaluateProgram(f.context(), { ...f.opts, at }).decision;
  };
  const retry = refuse('capacity-first', f.opts.at);
  assert.equal(retry.action, 'retry');
  const resumedAt = f.opts.at + 5 * 60_000;
  assert.equal(retry.until, new Date(resumedAt).toISOString());
  f.log('health', { ...episode, run_id: retry.run_id, ending_id: retry.ending_id, response: retry.action, count: retry.count, until: retry.until });
  const park = refuse('capacity-second', resumedAt);
  const deadline = new Date(resumedAt + 15 * 60_000).toISOString();
  assert.equal(park.action, 'park'); assert.equal(park.until, deadline);
  const fields = { ...episode, run_id: park.run_id, ending_id: park.ending_id, response: park.action, count: park.count, until: park.until, detail: park.detail };
  f.log('health', fields);
  const held = loadProgram(f.id, { ...f.opts, at: resumedAt });
  assert.equal(held.hold?.until, deadline, 'live health logging must establish the shared timed HOLD');
  const waiting = evaluateProgram(held, { ...f.opts, at: resumedAt }).decision;
  assert.equal(waiting.action, 'wait'); assert.equal(waiting.hold_until, deadline); assert.equal(waiting.next_wake, deadline);
  // A replay cannot extend the original park.
  f.log('health', { ...fields, until: new Date(resumedAt + 60 * 60_000).toISOString() });
  assert.equal(loadProgram(f.id, { ...f.opts, at: resumedAt }).hold.until, deadline);
  const after = loadProgram(f.id, { ...f.opts, at: Date.parse(deadline) });
  assert.equal(evaluateProgram(after, { ...f.opts, at: Date.parse(deadline) }).decision.action, 'start');
  assert.equal(after.hold, null);
  assert.equal(f.entries().filter(e => e.event === 'held').length, 0, 'no operator-only lane hold');
  for (const [i, until] of [null, new Date(resumedAt + 60 * 60_000).toISOString()].entries()) {
    writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until, reason: 'account quota', run_id: 'quota-run' }));
    f.log('health', { ...fields, ending_id: `run:another-capacity-${i}` });
    assert.equal(loadProgram(f.id, { ...f.opts, at: resumedAt }).hold.until, until, 'a park cannot shorten a longer or indefinite account HOLD');
  }
  assert.throws(() => f.log('health', { ...fields, ending_id: 'run:untimed-capacity', until: null }), /timed deadline/);
});
test('program dry clock reaches the program wall-clock end and drains', t => {
  const p = dryFixture(t); p.clock(); p.change(program => { program.limits.wall_clock_hours = 0.01; });
  const r = p.dry({ CHAIN_DRY_PROGRAM_FAULT: 'engine:hang' });
  assert.equal(r.reason, 'wall-clock'); assert.equal(events(r, 'program-stop')[0].reason, 'wall-clock');
});
test('program dry question timeout logs a program decision then ends for planning', t => {
  const p = dryFixture(t); p.clock();
  const r = p.dry({ CHAIN_DRY_PROGRAM_QUESTION: 'engine', CHAIN_DRY_PROGRAM_FAULT: 'engine:base-red' });
  assert.equal(r.reason, 'dry-replan'); assert.equal(r.detail, 'question-timeout');
  const q = r.runs[0].entries.find(e => e.event === 'question'), d = r.runs[0].entries.find(e => e.event === 'decision');
  assert.equal(d.question_id, q.id); assert.equal(d.context_id, 'fixture-program');
});
for (const fault of ['oom', 'usage-limit', 'unknown-fixture-code']) test(`program dry ${fault} parks or holds without executing recovery`, t => {
  const r = dryFixture(t).dry({ CHAIN_DRY_PROGRAM_FAULT: `engine:${fault}` });
  assert.equal(r.reason, 'dry-held');
  assert.equal(events(r, 'health')[0].response, fault === 'usage-limit' ? 'park' : 'route');
  assert.equal(events(r, 'held').length, fault === 'usage-limit' ? 0 : 1);
});
for (const fault of ['stale-rows', 'operator', 'coordinator-refused']) test(`program dry ${fault} logs its health effects and continues`, t => {
  const p = dryFixture(t);
  if (fault === 'stale-rows') {
    const file = path.join(p.root, '.orbit/config.json'), config = JSON.parse(readFileSync(file));
    config.commands = { refresh: 'must-never-execute' }; writeFileSync(file, JSON.stringify(config));
  }
  const r = p.dry({ CHAIN_DRY_PROGRAM_FAULT: `engine:${fault}` });
  assert.equal(r.reason, 'program-complete');
  assert.equal(events(r, 'health')[0].response, fault === 'stale-rows' ? 'refresh' : fault === 'operator' ? 'report' : 'route');
  assert.equal(events(r, 'unit-skipped').length, fault === 'coordinator-refused' ? 1 : 0);
});
test('program dry single exhausted reading ends held; a clock performs eight bounded admission rechecks', t => {
  const p = dryFixture(t); p.readings({ ...healthy, cpu_idle_pct: 0 });
  assert.equal(p.dry().reason, 'dry-held');
  p.clock(); p.change(program => { program.limits.wall_clock_hours = 4; });
  const r = p.dry(); assert.equal(r.reason, 'dry-held');
  assert.equal(events(r, 'admission').length, 1, 'eight identical rechecks leave one admission event');
  assert.equal(events(r, 'held')[0].reason, 'headroom');
});
test('BF-MV3RNM77OAPH: the dry run default budget scales with stages and units, with a 120 s floor', () => {
  const lane = n => ({ plan_snapshot: { units: Array.from({ length: n }, (_, i) => ({ id: `u${i}` })) } });
  assert.equal(dryRunTimeoutMs({ stages: [{ lanes: [lane(2)] }] }), DRY_RUN_FLOOR_MS);
  assert.equal(dryRunTimeoutMs({ stages: [{ lanes: [lane(2)] }, { lanes: [lane(2)] }] }), DRY_RUN_FLOOR_MS);
  // Program 2026-10-11-3: five stages, 10 + 10 + 10 + 10 + 7 units, which took about 135 s and timed out at the floor.
  const big = { stages: [10, 10, 10, 10, 7].map(n => ({ lanes: [lane(n)] })) };
  assert.equal(dryRunTimeoutMs(big), 30_000 * 5 + 3_000 * 47);
  assert.ok(dryRunTimeoutMs(big) > 135_000);
  assert.equal(dryRunTimeoutMs({ stages: [{ lanes: [{}] }] }), DRY_RUN_FLOOR_MS);
});

test('program dry retry without a clock and elapsed timeout both return dry-timeout', t => {
  const p = dryFixture(t);
  assert.equal(p.dry({ CHAIN_DRY_PROGRAM_FAULT: 'engine:hang' }).reason, 'dry-timeout');
  assert.equal(p.dry({}, 0.001).reason, 'dry-timeout');
});
test('task-based program dry run simulates DONE across the two stages without editing tasks', t => {
  const p = dryFixture(t, { tasks: true }), before = p.git('diff', 'HEAD');
  const r = p.dry(); assert.equal(r.reason, 'program-complete'); assert.equal(events(r, 'unit-accepted').length, 4);
  assert.equal(p.git('diff', 'HEAD'), before);
  for (const id of p.taskIds) assert.match(readFileSync(path.join(p.root, 'backlog', `${id}.md`), 'utf8'), /status: TODO/);
});
test('BF-MVGL13KIYLQA: a dry run reads task records from the working tree, so a draft that mints its members on the branch completes', t => {
  const p = dryFixture(t, { tasks: true, landed: false });
  const r = p.dry(); assert.equal(r.reason, 'program-complete'); assert.equal(events(r, 'unit-accepted').length, 4);
  const check = p.cli('check', p.file, '--json'); // The landed form still refuses the same draft.
  assert.equal(check.status, 1, check.stderr + check.stdout);
  assert.match(check.stdout, /differs from origin\/staging/);
});
test('program supervise refuses non-dry use and malformed timeouts with usage exit 2', t => {
  const p = dryFixture(t);
  for (const args of [[], ['--dry-run', '--timeout-seconds'], ['--dry-run', '--timeout-seconds', 'NaN'], ['--dry-run', '--timeout-seconds', '-1'], ['--dry-run', '--unknown']]) {
    assert.equal(p.cli('supervise', p.file, ...args).status, 2);
  }
  assert.equal(p.cli('ready').status, 2);
});
test('program init refuses a non-completing dry run before publishing state', t => {
  const p = dryFixture(t); p.env.CHAIN_DRY_PROGRAM_FAULT = 'engine:plan-invalid';
  const r = p.cli('init', p.file);
  assert.equal(r.status, 1); assert.match(r.stderr, /dry-run-failed: dry-replan/); assert.equal(existsSync(p.dir), false);
});

// Call the CLI entry with only the machine reader injected; git, gather/judge, grants and both dry runs are real.
function programReady(p, { flags = ['--json'], env = p.env } = {}) {
  return spawnExited(process.execPath, ['--input-type=module', '-e', `import { main } from ${JSON.stringify(path.resolve('chain/program-ready.mjs'))};
    process.exitCode = await main(${JSON.stringify([p.file, ...flags])}, { headroom: async () => (${JSON.stringify(healthy)}) });`],
  { cwd: p.root, env, encoding: 'utf8', timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
}
test('program ready runs first-stage pre-flight and dry runs, keeping cross-stage dependencies', t => {
  const p = dryFixture(t, { tasks: true, ready: true });
  const result = programReady(p); assert.equal(result.status, 0, result.stderr || result.stdout);
  const v = JSON.parse(result.stdout); assert.deepEqual(v.block, []); assert.deepEqual(v.drop, []);
  assert.equal(v.facts.plans.length, 1); assert.equal(v.facts.plans[0].dryRun.ran, true); assert.equal(v.facts.plans[0].dryRun.ok, true);
  assert.equal(v.facts.dryRun.ok, true); assert.equal(v.facts.dryRun.detail, 'program-complete');
  assert.ok(v.warn.some(w => w.code === 'in-plan-dependency'));
});
// BF-MV5XYH2A7U8P: plans/two-unit (merge: none) is outside the fixture's standing grant. With its own grant removed,
// only yolo covers it, and program ready must read it as start does: no authorisation-missing, yolo-limits kept.
test('program ready: yolo covers a plan outside the standing grant, as start does', t => {
  const p = dryFixture(t, { tasks: true, ready: true });
  const land = message => { p.git('add', '-A', 'plans', '.orbit'); p.git('commit', '-qm', message); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD'); };
  rmSync(path.join(p.root, 'plans/two-unit/authorisation.md')); land('no plan grant');
  const verdict = () => { const r = programReady(p); return { status: r.status, ...JSON.parse(r.stdout) }; };
  const off = verdict();
  assert.equal(off.status, 1); assert.deepEqual(off.block.map(b => b.code), ['authorisation-missing'], 'yolo off: the plan has no grant');
  const config = path.join(p.root, '.orbit/config.json');
  writeFileSync(config, `${JSON.stringify({ ...JSON.parse(readFileSync(config, 'utf8')), yolo: { migrations: 'none' } }, null, 2)}\n`); land('allow yolo');
  assert.deepEqual(verdict().block.map(b => b.code), ['authorisation-missing'], 'allowed but not switched on: still off');
  mkdirSync(path.dirname(switchFile(p.env, p.env.HOME)), { recursive: true });
  writeFileSync(switchFile(p.env, p.env.HOME), JSON.stringify({ [p.root]: { since: '2026-10-13T00:00:00.000Z' } }));
  const on = verdict(); assert.equal(on.status, 0, JSON.stringify(on.block)); assert.deepEqual(on.block, []);
  const plan = path.join(p.root, 'plans/two-unit/PLAN.md');
  writeFileSync(plan, readFileSync(plan, 'utf8').replace('unit_cap: 5', 'unit_cap: 9')); land('above the standing limit');
  const limited = verdict();
  assert.equal(limited.status, 1); assert.deepEqual(limited.block.map(b => b.code), ['yolo-limits']);
  assert.match(limited.block[0].detail, /limits\.unit_cap 9 is above 8/); assert.equal(limited.block[0].plan, 'plans/two-unit/PLAN.md');
});
// 2026-10-24: a merged unit's new config key made the installed runtime refuse the config; status and next failed and
// the waiter logged about 2,400 waiter-wake-failed lines until the operator's orbit update.
test('BF-MVNDHDIGBEV5: a config key this Orbit does not know leaves program status, next and a fired wake working', async t => {
  const f = await programFixture(t);
  const file = path.join(f.root, '.orbit', 'config.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), futureFeature: { dir: '~/later' } }));
  for (const args of [['status', f.id, '--json'], ['next', f.id]]) {
    const r = f.cli(args);
    assert.equal(r.status, 0, `${args[0]}: ${r.stderr}`);
    const shown = JSON.parse(r.stdout);
    assert.equal(typeof (shown.decision ?? shown).action, 'string', `${args[0]} prints its normal JSON`);
    assert.match(r.stderr, /futureFeature.*orbit update/, `${args[0]} warns on stderr`);
  }
  const until = new Date(f.opts.at + 1000).toISOString();
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until, reason: 'fixture wait', run_id: 'other' }));
  await boundaryProgram(f.id, f.opts);
  const waiter = f.state().waiter; assert.ok(waiter); rmSync(path.join(f.runRoot, 'HOLD'));
  assert.equal((await wakeProgram(f.id, { ...f.opts, at: Date.parse(until), fire: waiter.generation })).action, 'boundary-launched');
  assert.equal(f.entries().some(e => e.event === 'health' && e.code === 'waiter-wake-failed'), false);
});

// docs/PROGRAM.md section 13: a ticker or a scheduled tick outside a terminal parses `status --json` and `ready`'s
// verdict, so no program command may write an ANSI escape, whether or not stdout is a TTY or NO_COLOR is set.
test('every program subcommand writes plain stdout', t => {
  const escape = /\x1b/;
  for (const colour of [{}, { NO_COLOR: '1' }]) {
    const p = dryFixture(t, { tasks: true, ready: true });
    delete p.env.NO_COLOR; delete p.env.FORCE_COLOR; Object.assign(p.env, colour);
    p.change(program => { program.stages = program.stages.slice(0, 1); });
    const results = {
      check: p.cli('check', p.file),
      ready: programReady(p, { flags: [] }),
      init: p.cli('init', p.file),
      status: p.cli('status', 'fixture-program'),
      'status --json': p.cli('status', 'fixture-program', '--json'),
      next: p.cli('next', 'fixture-program'),
      log: p.cli('log', 'fixture-program', 'stage-start', '--json', '{"stage":"engine"}'),
      'mint-slot': p.cli('mint-slot', 'fixture-program', '--found', 'a plain discovery'),
      intervene: p.cli('intervene', 'fixture-program', '--detail', 'Restarted a supervisor'),
      stop: p.cli('stop', 'fixture-program'),
      wake: p.cli('wake', 'fixture-program'),
    };
    for (const [command, r] of Object.entries(results)) {
      const label = `${command} with NO_COLOR ${colour.NO_COLOR ? 'set' : 'unset'}`;
      assert.equal(r.status, 0, `${label}: ${r.stderr || r.stdout}`);
      assert.ok(!escape.test(r.stdout) && !escape.test(r.stderr), `${label} wrote an ANSI escape`);
    }
    assert.match(results.check.stdout, /^program valid/);
    assert.match(results.ready.stdout, /^pre-flight for run program/);
    const status = JSON.parse(results.status.stdout); assert.equal(status.waiter, null); assert.equal(status.worktree_wait, null);
    assert.equal(typeof status.decision.action, 'string'); // JSON with or without --json: the two parse the same.
    assert.deepEqual(JSON.parse(results['status --json'].stdout).decision, status.decision);
    assert.equal(JSON.parse(results.wake.stdout).action, 'stale');
  }
});
test('program ready blocks an invalid later-stage plan before dry execution', t => {
  const p = dryFixture(t, { tasks: true, ready: true });
  writeFileSync(path.join(p.root, 'plans/two-unit-b/PLAN.md'), 'invalid fixture plan\n');
  p.git('add', 'plans/two-unit-b/PLAN.md'); p.git('commit', '-qm', 'invalid plan'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const result = p.cli('ready', p.file, '--json'); assert.equal(result.status, 1, result.stderr);
  const v = JSON.parse(result.stdout); assert.equal(v.block[0].code, 'program-invalid'); assert.match(v.block[0].detail, /two-unit-b/);
});
test('program ready names its failing dry run reason in a block', t => {
  const p = dryFixture(t, { tasks: true, ready: true }); p.env.CHAIN_DRY_PROGRAM_FAULT = 'engine:plan-invalid';
  const result = programReady(p); assert.equal(result.status, 1, result.stderr);
  const v = JSON.parse(result.stdout); assert.deepEqual(v.block.map(b => b.code), ['dry-run-failed']); assert.match(v.block[0].detail, /dry-replan: run-fault/);
});


test('program dry timeout cleans up an active supervisor and its stub workers', t => {
  const p = dryFixture(t);
  // A fast runner can now finish the whole program within two seconds. Stall an actual published
  // stub before its ack so this remains a cleanup probe, independent of ordinary dry-run speed.
  const preload = path.join(p.env.HOME, 'stall-dry-stub.cjs');
  writeFileSync(preload, `if (process.argv[1]?.endsWith('/dry-agent.mjs')) {
    const fs = require('node:fs'), exists = fs.existsSync;
    fs.existsSync = file => {
      if (/ack-\\d+\\.json$/.test(String(file))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);
      return exists(file);
    };
    require('node:module').syncBuiltinESMExports();
  }`);
  p.env.NODE_OPTIONS = `${p.env.NODE_OPTIONS ?? ''} --require=${preload}`;
  const r = p.dry({}, 2);
  assert.equal(r.reason, 'dry-timeout');
  for (const e of events(r, 'run-started')) assert.equal(pidAlive(e.supervisor_pid), false);
  for (const run of r.runs) for (const e of run.entries.filter(e => e.event === 'agent-launched')) assert.equal(pidAlive(e.pid), false);
});

test('Codex admission uses engine.provider while Claude warns or blocks, and holds when Codex blocks', () => {
  const c = started(context());
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.engine = { provider: 'codex', model: 'gpt-fixture' };
  for (const pct of [90, 100]) {
    const readings = { ...healthy, claude: { windows: [{ label: 'weekly', pct, resets_at: time(60) }] } };
    assert.equal(next(c, { readings }).action, 'start');
    const blocked = evaluate(c, { readings: { ...readings, codex: { windows: [{ label: 'weekly', pct: 100, resets_at: time(60) }] } } });
    assert.equal(blocked.decision.action, 'wait'); assert.ok(blocked.decision.codes.includes('headroom-quota'));
  }
  // Legacy snapshots default to Claude even if an invalid old model string says gpt.
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.engine = { model: 'gpt-old-invalid' };
  assert.equal(next(c, { readings: { ...healthy, claude: { windows: [{ pct: 100, resets_at: time(60) }] } } }).action, 'wait');
});

test('Codex budget excludes live, completed, crashed and pending unit dollar allowances; supervisor stays reserved', () => {
  const c = started(context()); c.state.snapshot.stages[0].lanes[0].plan_snapshot.engine.provider = 'codex';
  c.state.snapshot.limits.budget_usd = 1;
  assert.equal(next(c).action, 'start', 'one dollar covers the Claude supervisor alone');
  const pending = run(c, { starting: true });
  assert.equal(programBudget(c, options).outstanding, 1);
  pending.entries.push(event('agent-launched', { session_id: 'codex', unit: 1, pid: 123, budget_usd: null, provider: 'codex' }));
  let budget = programBudget(c, options); assert.equal(budget.outstanding, 1); assert.equal(budget.cost_unknown, false);
  pending.entries.push(event('unit-end', { session_id: 'codex', unit: 1, cost_usd: null }), event('stop', { session_id: 'codex' }));
  budget = programBudget(c, options); assert.equal(budget.settled, 0); assert.equal(budget.uncovered_launches, 0);
  pending.entries.push(event('agent-launched', { session_id: 'crashed-codex', unit: 2, pid: 999, budget_usd: null }));
  budget = programBudget(c, options); assert.equal(budget.settled, 0); assert.equal(budget.cost_unknown, false);
});

test('EN-MVHRENGU7JFE: a unit launched with a model_provider is metered at the provider: metered-dollars, never token-only, unknown rather than zero', () => {
  const c = started(context()); c.state.snapshot.limits.budget_usd = 3;
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.engine = { provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'openweight' };
  const r = run(c, { live: true });
  r.entries.push(event('agent-launched', { session_id: 'metered', unit: 1, pid: 123, budget_usd: null, provider: 'codex', model_provider: 'openweight' }));
  let budget = programBudget(c, options);
  const agent = budget.invocations.find(i => i.kind === 'agent');
  assert.equal(agent.metering, 'metered-dollars'); assert.equal(agent.model_provider, 'openweight');
  assert.equal('token_only' in agent, false, 'not token-only: the provider bills dollars');
  assert.equal(agent.cost_usd, 0, 'no allowance in Orbit: the cap is at the provider'); assert.equal(agent.cost_unknown, true);
  assert.equal(budget.cost_unknown, true); assert.equal(budget.uncovered_launches, 1);
  assert.equal(budget.outstanding, 1, 'the supervisor allowance alone is reserved');
  r.entries.push(event('unit-end', { session_id: 'metered', unit: 1, pr: 1, merge_sha: 'merged', closed: [], routed: [], cost_usd: null }), event('stop', { session_id: 'metered', reason: 'unit-cap' }));
  budget = programBudget(c, options);
  assert.equal(budget.settled, 0); assert.equal(budget.cost_unknown, true, 'settled at an unknown figure, never zero');
  const result = evaluate(c);
  assert.equal(result.forecast.unknown, 2, 'the accepted unit and the open one are unknown dollars, not samples');
  assert.equal(result.forecast.samples, 0); assert.equal(result.forecast.forecast_usd, null);
  assert.equal(result.forecast.open_units, 2, 'only the dollar-metered Claude lane of stage 1 counts open units');
  // A launch line without the field reads the lane's plan snapshot, as `provider` does.
  r.entries.push(event('agent-launched', { session_id: 'metered-2', unit: 2, pid: 999, budget_usd: null, provider: 'codex' }));
  assert.equal(programBudget(c, options).invocations.filter(i => i.metering === 'metered-dollars').length, 2);
  // The account's own Codex lane is unchanged: token-only, excluded from the forecast.
  const plain = started(context()); plain.state.snapshot.stages[0].lanes[0].plan_snapshot.engine = { provider: 'codex', model: 'gpt-fixture' };
  const pr = run(plain, { live: true });
  pr.entries.push(event('agent-launched', { session_id: 'tokens', unit: 1, pid: 123, budget_usd: null, provider: 'codex' }));
  const tokens = programBudget(plain, options).invocations.find(i => i.kind === 'agent');
  assert.equal(tokens.token_only, true); assert.equal(tokens.metering, 'tokens'); assert.equal(tokens.cost_unknown, false);
  assert.equal(evaluate(plain).forecast.unknown, 0);
});

test('GPU warning remains advisory for program lane admission', () => {
  const r = evaluate(started(context()), { readings: { ...healthy, gpu: { utilization_pct: 100 } } });
  assert.equal(r.decision.action, 'start');
  assert.deepEqual(r.admissions[0].codes, []);
});


test('held program workers remove scoping from both inherited and explicitly merged environments', async t => {
  const f = messageFixture(t); f.env.ORBIT_SESSION_ROLE = 'scoping';
  for (const explicit of [false, true]) {
    const log = path.join(f.home, `held-${explicit}.log`);
    const held = await f.inEnv(() => heldProcess({ command: process.execPath,
      args: ['-e', 'console.log(JSON.stringify({role: process.env.ORBIT_SESSION_ROLE ?? null, ci: process.env.CI}))'],
      cwd: f.root, dir: f.home, log, env: { CI: 'true', ...(explicit ? { ORBIT_SESSION_ROLE: 'scoping' } : {}) } }));
    t.after(() => held.cancel()); held.release();
    for (let i = 0; i < 200 && (!readFileSync(log, 'utf8').trim() || pidAlive(held.pid)); i++) await new Promise(r => setTimeout(r, 25));
    assert.equal(pidAlive(held.pid), false, 'the worker exited');
    assert.deepEqual(JSON.parse(readFileSync(log, 'utf8')), { role: null, ci: 'true' });
  }
});

test('headless resume forks remove inherited scoping before the provider starts', async t => {
  const f = messageFixture(t), bin = path.join(f.home, 'role-bin'); mkdirSync(bin);
  writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nprintf "%s|%s" "${ORBIT_SESSION_ROLE-unset}" "$CI"\n', { mode: 0o755 });
  f.env.PATH = `${bin}:${f.env.PATH}`; f.env.ORBIT_SESSION_ROLE = 'scoping';
  const r = await f.inEnv(() => runFork([], { cwd: f.root, forkId: randomUUID(), timeoutMs: 5000, stopGuard() {} }));
  assert.equal(r.code, 0, r.stderr); assert.equal(r.stdout, 'unset|true');
});

test('fixed scope completes with unplanned READY work still in the backlog', () => {
  const c = started(context({ stages: 1 }));
  c.records = [{ id: 'T-000000000099', title: 'Outside scope', status: 'TODO', depends_on: [] }];
  run(c, { ends: [{}, {}], reason: 'plan-complete' });
  assert.equal(next(c).action, 'stage-end');
  c.entries.push(event('stage-end', { stage: 'stage-0', clean: true }));
  assert.equal(next(c).reason, 'program-complete');
  assert.equal(evaluate(c).lanes.some(l => l.units.some(u => u.tasks.includes('T-000000000099'))), false);
});

test('new programs resolve omitted mint limits from the checked project grant and retain explicit zero', async t => {
  const p = project(t), configFile = path.join(p.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.chain.programGrant = { file: 'plans/fixture-program/authorisation.md', terms: { atMost: { 'limits.unattended_mints': 7 } } };
  writeFileSync(configFile, JSON.stringify(config));
  p.git('add', '.orbit/config.json');
  p.change(x => { delete x.limits.unattended_mints; });
  const state = await initProgram(p.file, { ...p.opts, records: [{ id: 'T-000000000090', title: 'Existing task', status: 'TODO' }] });
  assert.equal(state.snapshot.limits.unattended_mints, 7);
  assert.equal(state.grant_limits.unattended_mints, 7);
  assert.deepEqual(state.intake_baseline, ['T-000000000090']);
  const planning = programBrief(loadProject(p.root), { branch: 'chore/program-demo', worktree: p.root });
  assert.match(planning, /limits\.unattended_mints: 7/);
  p.change(x => { x.limits.unattended_mints = 0; });
  const checked = checkProgram(readFileSync(path.join(p.root, p.file), 'utf8'), {
    root: p.root, readPlan: file => readFileSync(path.join(p.root, file), 'utf8'),
  });
  assert.equal(checked.ok, true, checked.errors.join('\n'));
  assert.equal(checked.program.limits.unattended_mints, 0);
});

test('final stage intake reports evidence-backed categories without admitting or losing discoveries', async t => {
  const f = await programFixture(t), w = recordWorktree(f), r = f.member();
  const ids = ['T-000000000011', 'T-000000000012', 'T-000000000013', 'T-000000000014', 'T-000000000015', 'T-000000000016'];
  const records = ids.map((id, i) => ({
    id, title: ['Agent follow-up', 'Operator follow-up', 'Unproven blocker', 'Critical fault', 'Admitted prerequisite', 'Old operator task'][i],
    status: 'TODO', origin: i === 1 || i === 5 ? { by: 'operator' } : { by: 'agent', program: f.id, run: r.runId, unit: 1 },
  }));
  f.edit(s => { s.intake_baseline = [ids[5]]; s.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = [ids[4]]; });
  f.log('mint-reserved', { slot: 1, found: 'Agent follow-up', run_id: r.runId, unit: 1 });
  f.log('minted', { slot: 1, task: ids[0], pr: 11 });
  r.append('task-minted', { unit: 1, task: ids[0], title: 'Agent follow-up', slot: 1, pr: 11 });
  f.log('found-held', { items: ['Unminted discovery', ' unminted   discovery ', 'Agent follow-up', ids[2] + ' Unproven blocker'], run_id: r.runId, unit: 1 });
  f.log('intake-decision', { task: ids[2], outcome: 'rejected', reason: 'Evidence command passes without the prerequisite' });
  f.log('intake-decision', { task: ids[3], outcome: 'critical', reason: 'Severe fault routed as ops' });
  f.log('intake-decision', { task: ids[4], outcome: 'admitted', reason: 'Confirmed plan blocker' });
  for (const stage of ['engine', 'briefs']) {
    writeFileSync(path.join(f.dir, 'report-' + stage + '.md'), '# ' + stage + '\nOriginal evidence.\n');
    f.log('stage-end', { stage, units_done: 0, cost_usd: 0, clean: true, report: 'report-' + stage + '.md' });
  }
  const before = readFileSync(path.join(f.dir, 'log.jsonl'), 'utf8');
  const result = await recordProgram(f.id, { ...f.opts, worktree: w.worktree, records });
  assert.equal(result.files.length, 3);
  const report = readFileSync(path.join(path.dirname(w.report), 'report-briefs.md'), 'utf8');
  assert.match(report, /## Intake/);
  for (const category of ['critical', 'minted-not-admitted', 'found-held', 'operator-minted', 'claimed-blocking-but-rejected'])
    assert.ok(report.includes('### ' + category), category);
  for (const row of records.slice(0, 4)) assert.ok(report.includes(row.id + ' — ' + row.title), row.title);
  assert.ok(report.includes('Evidence command passes without the prerequisite'));
  assert.ok(report.includes('unminted — Unminted discovery'));
  assert.equal((report.match(/Unminted discovery/g) ?? []).length, 1);
  assert.equal(report.includes(ids[4]), false, 'an admitted prerequisite is not deferred');
  assert.equal(report.includes(ids[5]), false, 'pre-existing unrelated operator work is not intake');
  assert.ok(report.indexOf('### critical') < report.indexOf('### minted-not-admitted'));
  assert.equal(readFileSync(path.join(path.dirname(w.report), 'report-engine.md'), 'utf8'), '# engine\nOriginal evidence.\n');
  assert.equal(readFileSync(path.join(f.dir, 'log.jsonl'), 'utf8'), before, 'reporting never admits work or writes events');
  await recordProgram(f.id, { ...f.opts, worktree: w.worktree, records });
  assert.equal(readFileSync(path.join(path.dirname(w.report), 'report-briefs.md'), 'utf8'), report, 'repeated export is stable');
  assert.ok(readFileSync(w.report, 'utf8').includes('## Intake'));
});

test('stopped legacy programs report intake without guessing operator mint times', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  f.edit(s => { delete s.intake_baseline; });
  f.log('found-held', { items: ['Held without a task'], run_id: null, unit: null });
  stopProgram(f.id, f.opts);
  await recordProgram(f.id, { ...f.opts, worktree: w.worktree, records: [{ id: 'T-000000000022', title: 'Unknown-time operator mint', origin: { by: 'operator' } }] });
  const report = readFileSync(w.report, 'utf8');
  assert.match(report, /unminted — Held without a task/);
  assert.match(report, /baseline unavailable/);
  assert.equal(report.includes('Unknown-time operator mint'), false);
});

test('found-held text referring to a planned task remains a distinct unminted discovery', () => {
  const c = context();
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = ['T-000000000001'];
  c.records = [{ id: 'T-000000000001', title: 'Planned task' }];
  c.entries.push(event('found-held', { items: ['Cache corruption blocks T-000000000001'] }));
  assert.deepEqual(programIntake(c).categories['found-held'], [
    { id: null, title: 'Cache corruption blocks T-000000000001', reason: null },
  ]);
});

test('member mint without an optional slot preserves the program reservation provenance', () => {
  const c = context();
  c.records = [{ id: 'T-000000000002', title: 'Renamed follow-up' }];
  c.entries.push(event('mint-reserved', { slot: 1, found: 'Original discovery' }));
  c.entries.push(event('minted', { slot: 1, task: 'T-000000000002', pr: 12 }));
  c.entries.push(event('found-held', { items: ['Original discovery'] }));
  c.runs.push({ run_id: 'member', entries: [event('task-minted', { task: 'T-000000000002', pr: 12 })] });
  assert.deepEqual(programIntake(c).categories['found-held'], []);
  assert.deepEqual(programIntake(c).categories['minted-not-admitted'], [
    { id: 'T-000000000002', title: 'Renamed follow-up', reason: null },
  ]);
});

test('terminal intake preserves its observed ledger and excludes operator mints from later recovery exports', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  const during = { id: 'T-000000000031', title: 'Minted while running', origin: { by: 'operator' } };
  const after = { id: 'T-000000000032', title: 'Minted after terminal', origin: { by: 'operator' } };
  stopProgram(f.id, { ...f.opts, records: [during] });
  await recordProgram(f.id, { ...f.opts, worktree: w.worktree, records: [during, after] });
  const report = readFileSync(w.report, 'utf8').split('## Intake')[1];
  assert.ok(report.includes(during.id + ' — ' + during.title));
  assert.equal(report.includes(after.id), false);
});

test('critical intake preserves a separate rejected blocking claim and its reason', () => {
  const c = context(), id = 'T-000000000041';
  c.records = [{ id, title: 'Severe but nonblocking fault' }];
  c.entries.push(event('intake-decision', { task: id, outcome: 'rejected', reason: 'Plan check still passes' }));
  c.entries.push(event('intake-decision', { task: id, outcome: 'critical', reason: 'Routed as ops' }));
  const categories = programIntake(c).categories;
  assert.equal(categories.critical[0].id, id);
  assert.deepEqual(categories['claimed-blocking-but-rejected'], [
    { id, title: 'Severe but nonblocking fault', reason: 'Plan check still passes' },
  ]);
});

test('intake-decision refuses an empty or whitespace-only reason', () => {
  for (const reason of ['', '  ']) assert.ok(validateProgramEvent(event('intake-decision', {
    task: 'T-000000000001', outcome: 'rejected', reason,
  })).length);
});


// An arbitrary intake ruling must never add scope; only a re-run of a remaining AC can certify a blocker.
function blockingContext() {
  const c = started(context());
  const target = 'T-000000000101', found = 'T-000000000102';
  c.state.program_sha256 = 'initial-plan';
  c.state.intake_baseline = [target];
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = [target];
  c.records = [
    { id: target, status: 'TODO', depends_on: [found], acceptance_criteria: [{ id: 'AC1', check: { command: 'node check.mjs', expected_exit: 0 } }] },
    { id: found, status: 'TODO', owner: 'agent', origin: { by: 'agent', program: 'fixture-program', run: 'member', unit: 1 }, blocks: [{ task: target, ac: 'AC1', evidence: 'node check.mjs' }] },
  ];
  return { c, target, found };
}

test('found blocking claims ask for boundary review; unrelated operator mints never trigger it', () => {
  const { c, found } = blockingContext();
  assert.deepEqual(next(c).tasks, [found]);
  assert.equal(next(c).action, 'intake-review');
  c.records[1].origin = { by: 'operator' };
  assert.equal(next(c).action, 'start');
});

test('mid-unit found claims wait for a unit boundary before review', () => {
  const { c } = blockingContext();
  run(c, { live: true, worker: true });
  assert.equal(next(c).action, 'wait');
});

async function intakeProject(t, { exit = 1, evidence = 'node check.mjs', critical = false, command = 'node check.mjs', covers } = {}) {
  const p = project(t), target = 'T-000000000101', found = 'T-000000000102';
  const planFile = 'plans/two-unit-b/PLAN.md';
  const text = readFileSync(path.join(p.root, planFile), 'utf8'), fm = parse(text.split('---')[1]);
  fm.units[0].scope = { tasks: [target] };
  writeFileSync(path.join(p.root, planFile), `---\n${stringify(fm)}---\n## Fixture unit\nRun the check.\n`);
  mkdirSync(path.join(p.root, 'backlog'), { recursive: true });
  const records = [
    { id: target, title: 'Planned target', status: 'TODO', owner: 'agent', depends_on: [], acceptance_criteria: [{ id: 'AC1', ...(covers ? { covers } : {}), check: { command, expected_exit: 0 } }] },
    { id: found, title: 'Found prerequisite', status: 'TODO', owner: 'agent', depends_on: [], origin: { by: 'agent', program: 'fixture-program', run: 'member', unit: 1 }, blocks: [{ task: target, ac: 'AC1', evidence }], critical },
  ];
  const put = row => writeFileSync(path.join(p.root, 'backlog', row.id.toLowerCase()+'.md'), `---\n${stringify(row)}---\nFixture task\n`);
  put(records[0]);
  writeFileSync(path.join(p.root, 'check.mjs'), `process.exit(${exit});\n`);
  writeFileSync(path.join(p.root, 'bin/backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(path.resolve('ops/backlog_cli.mjs'))} \"$@\"\n`);
  p.git('add', planFile, 'backlog', 'check.mjs', 'bin/backlog'); p.git('commit', '-qm', 'planned target'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.opts.records = [records[0]];
  await initProgram(p.file, p.opts);
  records[0].depends_on = [found];
  records.forEach(put);
  p.git('add', 'backlog'); p.git('commit', '-qm', 'found work'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const worktree = path.join(p.root, 'boundary');
  p.git('worktree', 'add', '-qb', 'boundary', worktree);
  p.opts.records = records;
  p.opts.worktree = worktree;
  p.opts.env = p.env;
  p.opts.session = 'intake-boundary'; p.env.CHAIN_PROGRAM_SESSION_ID = 'intake-boundary';
  const stateFile = path.join(p.dir, 'program.json'), state = JSON.parse(readFileSync(stateFile, 'utf8'));
  state.session_id = 'intake-boundary'; state.boundary = { lease: 1, session_id: 'intake-boundary', worktree };
  writeFileSync(stateFile, JSON.stringify(state));
  const verify = async () => (await import('../chain/program.mjs')).verifyProgramIntake('fixture-program', found, { ...p.opts, reason: 'The target AC exercises the missing prerequisite' });
  const addToPlan = () => {
    const text = readFileSync(path.join(p.root, planFile), 'utf8'), fm = parse(text.split('---')[1]);
    fm.units.unshift({ id: 'blocker', title: 'Found prerequisite', scope: { tasks: [found] }, acceptance: ['check passes'] });
    writeFileSync(path.join(p.root, planFile), `---\n${stringify(fm)}---\n## Fixture unit\nRun the check.\n`);
    p.git('add', planFile); p.git('commit', '-qm', 'blocker first'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.change(x => { x.stages[1].title = 'Blocker then target'; });
  };
  return { ...p, records, target, found, worktree, verify, addToPlan };
}

test('program blocking evidence rejects malformed expected exits', async t => {
  const p = project(t);
  for (const expected of ['zero', -1, 1.5, 256, null, true]) {
    for (const priorExit of [undefined, 0, 1]) {
      await t.test(`${JSON.stringify(expected)}, prior exit ${priorExit ?? 'none'}`, () => {
        const worktree = path.join(p.root, `invalid-${expected}-${priorExit}`);
        mkdirSync(worktree);
        const { c, target, found } = blockingContext(), row = c.records[1];
        const command = 'touch intake-ran; exit 0';
        c.records[0].acceptance_criteria[0].check = { command, expected_exit: expected };
        row.blocks[0].evidence = command;
        if (priorExit !== undefined) {
          const earlier = 'T-000000000103', earlierCommand = `touch earlier-ran; exit ${priorExit}`;
          c.records.unshift({ id: earlier, status: 'TODO', depends_on: [found], acceptance_criteria: [
            { id: 'AC2', check: { command: earlierCommand, expected_exit: 0 } },
          ] });
          c.state.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks.unshift(earlier);
          row.blocks.unshift({ task: earlier, ac: 'AC2', evidence: earlierCommand });
        }
        const result = checkBlockingEvidence(c, row, { worktree, env: p.env });
        assert.equal(result.confirmed, false, JSON.stringify(result));
        assert.match(result.reason, new RegExp(`${target}/AC1:.*expected_exit.*integer.*0.*255`));
        assert.deepEqual(result.evidence, []);
        assert.equal(existsSync(path.join(worktree, 'intake-ran')), false);
        assert.equal(existsSync(path.join(worktree, 'earlier-ran')), false);
      });
    }
  }
});

test('program blocking evidence preserves valid expected exits', async t => {
  const p = project(t);
  for (const declared of [0, 1, 255, undefined]) {
    const expected = declared ?? 0;
    for (const exit of [expected, expected === 0 ? 1 : 0]) {
      await t.test(`${declared ?? 'omitted'}, actual exit ${exit}`, () => {
        const { c } = blockingContext(), row = c.records[1], command = `exit ${exit}`;
        c.records[0].acceptance_criteria[0].check = { command, ...(declared === undefined ? {} : { expected_exit: declared }) };
        row.blocks[0].evidence = command;
        const result = checkBlockingEvidence(c, row, { worktree: p.root, env: p.env });
        assert.equal(result.confirmed, exit !== expected, result.reason);
        assert.equal(result.evidence.length, 1);
        assert.equal(result.evidence[0].expected_exit, expected);
        assert.equal(result.evidence[0].exit, exit);
      });
    }
  }
});

test('program boundary rejects malformed expected exits instead of admitting blockers', async t => {
  const command = 'touch intake-ran; exit 0';
  const p = await intakeProject(t, { command, evidence: command });
  p.records[0].acceptance_criteria[0].check.expected_exit = 256;
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected', ruling.reason);
  assert.match(ruling.reason, new RegExp(`${p.target}/AC1:.*expected_exit.*integer.*0.*255`));
  assert.deepEqual(ruling.evidence, []);
  assert.equal(existsSync(path.join(p.worktree, 'intake-ran')), false);
  const c = loadProgram('fixture-program', p.opts);
  assert.equal(c.state.intake_verified[p.found].outcome, 'rejected');
  assert.equal(programIntake(c).categories['claimed-blocking-but-rejected'][0].id, p.found);
});

test('verified failed evidence gates rebase and the blocker precedes its target', async t => {
  const p = await intakeProject(t);
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'admitted');
  assert.equal(ruling.evidence[0].exit, 1);
  const n = await queryProgram('fixture-program', p.opts);
  assert.equal(n.decision.reason, 'verified-blocker');
  assert.deepEqual(n.decision.tasks, [p.found]);
  const attempt = p.attempt(); p.addToPlan();
  const landed = await rebaseProgram('fixture-program', attempt, p.opts);
  assert.equal(landed.changed, true);
  const state = loadProgram('fixture-program', p.opts).state;
  assert.deepEqual(state.snapshot.stages[1].lanes[0].plan_snapshot.units.slice(0, 2).flatMap(u => u.scope.tasks), [p.found, p.target]);
});

test('passing evidence is rejected with a reason and never triggers a replan', async t => {
  const p = await intakeProject(t, { exit: 0 });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected'); assert.match(ruling.reason, /passes/);
  const c = loadProgram('fixture-program', p.opts);
  assert.equal(evaluateProgram(c, options).decision.action, 'stage-start');
  assert.equal(programIntake(c).categories['claimed-blocking-but-rejected'][0].id, p.found);
  const attempt = p.attempt(); p.addToPlan();
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /verified blocking claim/);
});

test('a hand-written admitted intake event cannot bypass the evidence gate', async t => {
  const p = await intakeProject(t);
  logProgram('fixture-program', 'intake-decision', { task: p.found, outcome: 'admitted', reason: 'Finder says so' }, p.opts);
  const attempt = p.attempt(); p.addToPlan();
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /verified blocking claim/);
});

test('file:line evidence is read and the referenced acceptance command is re-run', async t => {
  const p = await intakeProject(t, { evidence: 'check.mjs:1' });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'admitted'); assert.match(ruling.evidence[0].source, /process.exit\(1\)/);
});

async function suiteIntakeProject(t, { line = 5, body = 'assert.equal(1, 2);', extra = '', file = 'tests/intake.test.mjs', ...options } = {}) {
  const p = await intakeProject(t, { evidence: `${file}:${line}`, command: 'npm test', covers: 'suite-green', ...options });
  delete p.env.NODE_TEST_CONTEXT; // The boundary is a fresh process, not this test runner's child.
  mkdirSync(path.dirname(path.join(p.worktree, file)), { recursive: true });
  writeFileSync(path.join(p.worktree, file), `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nconst outside = 'not a test';\ntest('referenced test', () => {\n  ${body}\n});\n${extra}`);
  writeFileSync(path.join(p.worktree, 'package.json'), JSON.stringify({ scripts: { test: 'node whole-suite.cjs' } }));
  writeFileSync(path.join(p.worktree, 'whole-suite.cjs'), "require('node:fs').writeFileSync('whole-suite-ran', 'unexpected'); process.exit(127);\n");
  const verify = p.verify;
  p.verify = async () => {
    const ruling = await verify();
    assert.equal(existsSync(path.join(p.worktree, 'whole-suite-ran')), false, 'suite-green evidence must never run the whole suite');
    return ruling;
  };
  return p;
}

test('suite-green intake confirms a failure at the cited assertion without running npm test', async t => {
  const p = await suiteIntakeProject(t);
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'admitted', ruling.reason);
  assert.equal(ruling.evidence[0].exit, 1);
  assert.match(ruling.evidence[0].command, /node.*--test/);
  assert.match(ruling.evidence[0].source, /assert.equal/);
  assert.equal((await queryProgram('fixture-program', p.opts)).decision.reason, 'verified-blocker');
});

test('suite-green intake accepts the failing test declaration as a reference', async t => {
  const p = await suiteIntakeProject(t, { line: 4 });
  assert.equal((await p.verify()).outcome, 'admitted');
});

test('suite-green intake rejects a passing test without retrying', async t => {
  const p = await suiteIntakeProject(t, { body: "assert.equal(1, 1); requireNoRetry();", extra: "function requireNoRetry() { const fs = process.getBuiltinModule('fs'); if (fs.existsSync('test-ran')) throw new Error('retried'); fs.writeFileSync('test-ran', 'once'); }\n" });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /passes/);
  assert.equal(ruling.evidence[0].exit, 0);
});

for (const [label, options] of [
  ['a line outside any test', { line: 3 }],
  ['a passing test when another test fails', { body: 'assert.equal(1, 1);', extra: "test('unrelated failure', () => { assert.fail('unrelated'); });\n" }],
  ['a top-level exception', { line: 7, body: 'assert.equal(1, 1);', extra: "throw new Error('outside a test');\n" }],
]) test(`suite-green intake rejects ${label}`, async t => {
  const p = await suiteIntakeProject(t, options), ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /referenced line.*fail/i);
});

test('suite-green intake rejects an incomplete test-file run even after the cited test fails', async t => {
  const p = await suiteIntakeProject(t, { extra: "test('slow test', () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60_000); });\n" });   // a hang: the intake's timeout ends it
  p.opts.timeoutMs = 400;
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /unavailable or incomplete/);
  assert.match(ruling.reason, /ETIMEDOUT/);
});

test('suite-green intake passes shell punctuation in test paths as argument data', async t => {
  const p = await suiteIntakeProject(t, { file: "tests/intake's $(touch injected).test.mjs" });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'admitted', ruling.reason);
  assert.equal(existsSync(path.join(p.worktree, 'injected')), false);
});

test('suite-green intake cannot admit a passing test with a nonzero expected exit', async t => {
  const p = await suiteIntakeProject(t, { body: 'assert.equal(1, 1);' });
  p.records[0].acceptance_criteria[0].check.expected_exit = 1;
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /passes/);
});

test('non-suite intake keeps the target check for test-file references', async t => {
  const p = await suiteIntakeProject(t, { covers: 'behaviour-test', command: 'node check.mjs', body: 'assert.equal(1, 1);' });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'admitted');
  assert.equal(ruling.evidence[0].command, 'node check.mjs');
});

test('suite-green intake cannot use test stdout as a failure event', async t => {
  const p = await suiteIntakeProject(t, { body: "console.log(JSON.stringify({ type: 'test:fail', file: process.argv[1], line: 5, failureType: 'testCodeFailure', stack: 'fabricated' }));",
    extra: "test('unrelated failure', () => { assert.fail('unrelated'); });\n" });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /referenced line.*fail/i);
});

test('suite-green intake cannot attribute an error-message location to a passing test', async t => {
  const p = await suiteIntakeProject(t, { body: 'assert.equal(1, 1);',
    extra: "test('unrelated failure', () => { throw new Error(process.argv[1] + ':5: only a message'); });\n" });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /referenced line.*fail/i);
});

for (const exit of [1, 2]) test(`suite-green intake rejects an aborted file after the cited failure (exit ${exit})`, async t => {
  const p = await suiteIntakeProject(t, { extra: `test('aborted', async () => { await new Promise(resolve => setTimeout(resolve, 100)); process.exit(${exit}); });\n` });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /unavailable or incomplete/);
});

test('suite-green intake rejects cancelled tests after the cited failure', async t => {
  const p = await suiteIntakeProject(t, { extra: "test('cancelled', { timeout: 50 }, async () => { await new Promise(resolve => setTimeout(resolve, 150)); });\n" });
  const ruling = await p.verify();
  assert.equal(ruling.outcome, 'rejected');
  assert.match(ruling.reason, /unavailable or incomplete/);
});

test('critical found work routes as ops in the boundary worktree and execution continues', async t => {
  const p = await intakeProject(t, { critical: true, exit: 0 });
  const result = await p.verify(); assert.equal(result.outcome, 'critical');
  const fm = parse(readFileSync(path.join(p.worktree, 'backlog', p.found.toLowerCase()+'.md'), 'utf8').split('---')[1]);
  assert.equal(fm.route.class, 'ops'); assert.equal(fm.owner, 'operator'); assert.equal(fm.stream, 'needs_operator');
  const c = loadProgram('fixture-program', p.opts);
  assert.equal(programIntake(c).categories.critical[0].id, p.found);
  assert.equal(evaluateProgram(c, options).decision.action, 'stage-start');
  assert.equal(readFileSync(path.join(p.root, 'backlog', p.found.toLowerCase()+'.md'), 'utf8').includes('route:'), false);
});


test('verified blockers obey the target stage cap and shared cooldown without a no-producer override', async t => {
  const p = await intakeProject(t); await p.verify();
  const c = loadProgram('fixture-program', p.opts);
  assert.equal(evaluateProgram(c, options).decision.logical_stage, 'briefs');
  c.entries.push(event('replan', { attempt: randomUUID(), outcome: 'attempted', reason: 'tasks-left', stages: ['engine'], cycles: { engine: 1 }, units_seen: [] }));
  const deferred = evaluateProgram(c, options).decision;
  assert.equal(deferred.action, 'stage-start'); assert.equal(deferred.replan_deferred.cooldown_left, 1);
  c.state.snapshot.limits.replan_cycles_per_stage = 0;
  assert.equal(evaluateProgram(c, options).decision.reason, 'cycles-exhausted');
});

test('changed claim facts invalidate verification and stale passing evidence refuses admission', async t => {
  const p = await intakeProject(t); await p.verify();
  p.records[1].blocks[0].ac = 'AC99';
  assert.equal((await queryProgram('fixture-program', p.opts)).decision.action, 'intake-review');
  p.records[1].blocks[0].ac = 'AC1';
  const attempt = p.attempt(); p.addToPlan();
  writeFileSync(path.join(p.worktree, 'check.mjs'), 'process.exit(0);\n');
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /no longer holds.*passes/);
});

for (const [label, evidence, exit, pattern] of [
  ['unrelated command', 'echo fabricated >&2; exit 1', 1, /must match/],
  ['missing reference', 'missing.mjs:1', 1, /ENOENT/],
  ['absent line', 'check.mjs:99', 1, /line is absent/],
  ['escaping reference', '../check.mjs:1', 1, /canonical|relative|outside|escape|traversal/],
  ['unavailable check', 'node check.mjs', 127, /unavailable/],
]) test(`intake rejects ${label} rather than treating it as proof`, async t => {
  const p = await intakeProject(t, { evidence, exit });
  const ruling = await p.verify(); assert.equal(ruling.outcome, 'rejected'); assert.match(ruling.reason, pattern);
});

test('operator minted tasks cannot be verified even when their command fails', async t => {
  const p = await intakeProject(t); p.records[1].origin = { by: 'operator' };
  await assert.rejects(p.verify(), /never an operator mint/);
});


test('scope admission cannot use a replan attempt made during the cooldown', async t => {
  const p = await intakeProject(t); await p.verify();
  logProgram('fixture-program', 'replan', { attempt: randomUUID(), reason: 'tasks-left', outcome: 'attempted', stages: ['engine'], cycles: { engine: 1 } }, p.opts);
  const attempt = p.attempt(); p.addToPlan();
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /cooldown/);
});

test('an admitted blocker cannot replace away the target it claims to unblock', async t => {
  const p = await intakeProject(t); await p.verify();
  const attempt = p.attempt(); p.addToPlan();
  const file = 'plans/two-unit-b/PLAN.md', text = readFileSync(path.join(p.root, file), 'utf8'), fm = parse(text.split('---')[1]);
  fm.units = fm.units.filter(u => !u.scope.tasks?.includes(p.target));
  writeFileSync(path.join(p.root, file), `---\n${stringify(fm)}---\n## Unit\nRun checks.\n`);
  p.git('add', file); p.git('commit', '-qm', 'omit target'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /remaining target/);
});

test('verify-intake CLI runs against a linked boundary worktree with a private HOME', async t => {
  const p = await intakeProject(t);
  const result = spawnExited(process.execPath, [path.resolve('chain/program.mjs'), 'verify-intake', 'fixture-program', p.found, '--reason', 'Target needs this prerequisite'], { cwd: p.worktree, env: p.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).outcome, 'admitted');
  assert.equal(readLog(p.dir).at(-1).event, 'intake-decision');
});


test('an unrelated rebase requests fresh review instead of stranding a verified blocker', async t => {
  const p = await intakeProject(t); await p.verify();
  const file = path.join(p.dir, 'program.json'), state = JSON.parse(readFileSync(file, 'utf8'));
  state.program_sha256 = 'a-new-snapshot'; writeFileSync(file, JSON.stringify(state));
  assert.equal((await queryProgram('fixture-program', p.opts)).decision.action, 'intake-review');
});

test('passing admission-time evidence records rejection and stops repeated blocker replans', async t => {
  const p = await intakeProject(t); await p.verify();
  const attempt = p.attempt(); p.addToPlan();
  writeFileSync(path.join(p.worktree, 'check.mjs'), 'process.exit(0);\n');
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /no longer holds/);
  const c = loadProgram('fixture-program', p.opts);
  const rejected = programIntake(c).categories['claimed-blocking-but-rejected'];
  assert.equal(rejected[0].id, p.found); assert.match(rejected[0].reason, /passes/);
  assert.equal(evaluateProgram(c, options).decision.replan_deferred, undefined);
  assert.notEqual(evaluateProgram(c, options).decision.reason, 'verified-blocker');
});

test('critical custom backlog uses its configured route command', async t => {
  const p = await intakeProject(t, { critical: true, exit: 0 });
  const cli = path.join(p.worktree, 'bin/backlog');
  writeFileSync(cli, '#!/bin/sh\nprintf "%s\n" "$@" > route-arguments.txt\n');
  const ruling = await p.verify(); assert.equal(ruling.outcome, 'critical');
  const args = readFileSync(path.join(p.worktree, 'route-arguments.txt'), 'utf8').trim().split('\n');
  assert.deepEqual(args.slice(0, 4), ['route', p.found, 'ops', '--detail']);
});

test('a leased intake verifier requires the caller session and the leased boundary worktree', async t => {
  const p = await intakeProject(t), file = path.join(p.dir, 'program.json'), state = JSON.parse(readFileSync(file, 'utf8'));
  state.session_id = 'registered-boundary'; state.boundary = { lease: 1, session_id: 'registered-boundary', worktree: p.worktree };
  delete p.opts.session;
  writeFileSync(file, JSON.stringify(state));
  await assert.rejects(p.verify(), /registered program session/);
  const program = await import('../chain/program.mjs');
  const other = path.join(p.root, 'other-worktree'); p.git('worktree', 'add', '-qb', 'other', other);
  await assert.rejects(program.verifyProgramIntake('fixture-program', p.found, { ...p.opts, worktree: other, session: 'registered-boundary', reason: 'A target check' }), /leased boundary worktree/);
  assert.equal((await program.verifyProgramIntake('fixture-program', p.found, { ...p.opts, session: 'registered-boundary', reason: 'The target needs the prerequisite' })).outcome, 'admitted');
});


test('intake verification cannot certify finder work before any boundary lease exists', async t => {
  const p = await intakeProject(t), file = path.join(p.dir, 'program.json'), state = JSON.parse(readFileSync(file, 'utf8'));
  state.session_id = null; state.boundary = null; writeFileSync(file, JSON.stringify(state));
  await assert.rejects(p.verify(), /leased boundary session/);
  assert.equal(readLog(p.dir).some(e => e.event === 'intake-decision'), false);
});


test('a verified blocker can precede the remaining consumer in a started-stage replacement', async t => {
  const p = await intakeProject(t); await p.verify();
  logProgram('fixture-program', 'stage-end', { stage: 'engine', units_done: 0, cost_usd: 0, clean: true, report: 'report-engine.md' }, p.opts);
  logProgram('fixture-program', 'stage-start', { stage: 'briefs' }, p.opts);
  const attempt = p.attempt(), source = 'plans/two-unit-b/PLAN.md', replacement = 'plans/found-remainder/PLAN.md';
  const sourceText = readFileSync(path.join(p.root, source), 'utf8'), fm = parse(sourceText.split('---')[1]);
  fm.batch = 'found-remainder'; fm.cursor.path = 'plans/found-remainder/CURSOR.md';
  fm.workspace = { branch: 'chore/found-remainder-{unit}', worktree: '.worktrees/found-remainder-{unit}' };
  fm.units.unshift({ id: 'blocker', title: 'Found blocker', scope: { tasks: [p.found] }, acceptance: ['Checks pass'] });
  mkdirSync(path.dirname(path.join(p.root, replacement)), { recursive: true });
  writeFileSync(path.join(p.root, replacement), `---\n${stringify(fm)}---\n## Unit\nRun checks.\n`);
  p.git('add', replacement); p.git('commit', '-qm', 'replacement plan'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.change(next => next.stages.push({ id: 'briefs-remainder', title: 'Complete the remaining work', replaces: 'briefs', lanes: [{ plan: replacement, surfaces: ['briefs/**'] }] }));
  const result = await rebaseProgram('fixture-program', attempt, p.opts);
  assert.equal(result.supersedes.briefs, 'briefs-remainder');
  assert.equal(readFileSync(path.join(p.root, source), 'utf8'), sourceText, 'started plan remains frozen');
  const state = loadProgram('fixture-program', p.opts).state;
  assert.deepEqual(state.snapshot.stages[2].lanes[0].plan_snapshot.units.slice(0, 2).flatMap(u => u.scope.tasks), [p.found, p.target]);
  const invalid = checkProgram(readFileSync(path.join(p.root, p.file), 'utf8'), { root: p.root, records: p.records, readPlan: file => {
    const text = readFileSync(path.join(p.root, file), 'utf8');
    if (file !== replacement) return text;
    const plan = parse(text.split('---')[1]); [plan.units[0], plan.units[1]] = [plan.units[1], plan.units[0]];
    return `---\n${stringify(plan)}---\n## Unit\nRun checks.\n`;
  } });
  assert.equal(invalid.ok, false, 'historical locations cannot prove order for unfinished replacement work');
  assert.match(invalid.errors.join('\n'), /open dependency/);
});


test('a surface-check inside shared surfaces leaves the stage clean', async () => {
  const { stageClean } = await import('../chain/program-model.mjs');
  assert.equal(typeof stageClean, 'function');
  const c = started(context()); c.state.snapshot.shared = ['backlog/**', 'routes.json'];
  run(c, { ends: [{}, {}], reason: 'plan-complete' });
  c.entries.push(event('admission', { stage: 'stage-0', occupied_after: 1, decision: 'admit', codes: [] }),
    event('surface-check', { stage: 'stage-0', outside: ['backlog/archive/task.md', 'routes.json'] }));
  assert.equal(stageClean(c, 'stage-0'), true);
  c.entries.push(event('stage-end', { stage: 'stage-0', clean: stageClean(c, 'stage-0') }));
  c.entries.push(event('surface-check', { stage: 'stage-0', outside: ['backlog/task.md', 'routes.json'] }));
  assert.equal(evaluate(c).limit, 2);
  assert.equal(evaluate(c).metrics.program.surface_mismatches, 0);
  for (const outside of [['backlogger/task.md'], ['routes.json/child'], ['backlog/task.md', 'other.js'], ['./backlog/task.md']]) {
    const dirty = structuredClone(c);
    dirty.entries.push(event('surface-check', { stage: 'stage-0', outside }));
    assert.equal(stageClean(dirty, 'stage-0'), false, outside.join());
    assert.equal(evaluate(dirty).limit, 1, outside.join());
    assert.equal(evaluate(dirty).metrics.program.surface_mismatches, 1);
  }
  for (const extra of [event('admission', { stage: 'stage-0', decision: 'hold', occupied_after: 0, codes: [] }),
    event('run-ended', { stage: 'stage-0', lane: 0, reason: 'plan-complete', throttled: 1 })]) {
    const dirty = structuredClone(c); dirty.entries.push(extra);
    assert.equal(stageClean(dirty, 'stage-0'), false);
  }
});

for (const code of ['conflict', 'merge-conflict', 'pr-conflict']) test(`a ${code} health event leaves successful lanes unclean`, async () => {
  const { stageClean } = await import('../chain/program-model.mjs');
  const c = started(context({ siblings: 2 }));
  for (const lane of [0, 1]) run(c, { lane, reason: 'plan-complete' });
  assert.equal(stageClean(c, 'stage-0'), true);
  c.entries.push(event('health', { stage: 'stage-0', lane: 1, first_unit: 1, run_id: 'run-2', code, response: 'report', count: 1 }));
  assert.equal(stageClean(c, 'stage-0'), false);
  assert.equal(evaluate(c).metrics.program.conflicts, 1);
});

test('unrelated health events and another stage\'s conflict leave successful lanes clean', async () => {
  const { stageClean } = await import('../chain/program-model.mjs');
  const c = started(context());
  run(c, { reason: 'plan-complete' });
  for (const code of ['hang', 'test-failure']) {
    c.entries.push(event('health', { stage: 'stage-0', lane: 0, first_unit: 1, run_id: 'run-1', code, response: 'report', count: 1 }));
  }
  c.entries.push(event('health', { stage: 'stage-1', lane: 0, first_unit: 1, run_id: 'other-run', code: 'merge-conflict', response: 'report', count: 1 }));
  assert.equal(stageClean(c, 'stage-0'), true);
});

test('T-MVKKONFKTT2K: a lane whose plan is exactly as long as its unit cap ends plan-complete and leaves its stage clean', async t => {
  const { stageClean } = await import('../chain/program-model.mjs');
  const p = dryFixture(t);
  p.change(program => { program.stages = program.stages.slice(0, 1); });
  const file = path.join(p.root, 'plans/two-unit/PLAN.md'), text = readFileSync(file, 'utf8'), plan = parse(text.split('---')[1]);
  plan.limits.unit_cap = plan.units.length;
  writeFileSync(file, `---\n${stringify(plan)}---${text.split('---').slice(2).join('---')}`);
  p.git('add', 'plans'); p.git('commit', '-qm', 'cap the plan at its length'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const result = p.dry();
  // The run-ended reason comes from the dry agent's own boundary, the supervisor and the program's reconciliation.
  assert.deepEqual(events(result, 'run-ended').map(e => [e.reason, e.units_done, e.throttled]), [['plan-complete', [1, 2], 0]]);
  assert.equal(events(result, 'admission').some(e => e.decision === 'hold'), false);
  const ctx = { state: { snapshot: { stages: [{ id: 'engine', lanes: [{}] }], shared: [] } }, entries: result.entries };
  assert.equal(stageClean(ctx, 'engine'), true);
  assert.equal(events(result, 'stage-end')[0].clean, true);
});

test('shared surfaces survive init, status CLI and rebase', async t => {
  const p = project(t); p.change(x => { x.shared = ['backlog/**']; });
  const state = await initProgram(p.file, p.opts);
  assert.deepEqual(state.snapshot.shared, ['backlog/**']);
  assert.deepEqual(JSON.parse(p.cli('status', 'fixture-program', '--json').stdout).shared, ['backlog/**']);
  const attempt = p.attempt(); p.change(x => { x.shared.push('routes.json'); });
  await rebaseProgram('fixture-program', attempt, p.opts);
  assert.deepEqual((await queryProgram('fixture-program', p.opts)).shared, ['backlog/**', 'routes.json']);
});

test('production stage-end corrects an older brief cleanliness reading for shared surfaces', async t => {
  for (const [outside, supplied, expected, limit] of [
    [['backlog/task.md'], false, true, 2],
    [['backlog/task.md', 'other.js'], true, false, 1],
  ]) {
    const f = await programFixture(t);
    f.edit(s => { s.snapshot.shared = ['backlog/**']; s.snapshot.limits.lanes = 2; });
    f.log('stage-start', { stage: 'engine' });
    await queryProgram(f.id, { ...f.opts, write: true });
    f.log('run-ended', { stage: 'engine', lane: 0, run_id: 'old-brief', reason: 'plan-complete', units_done: [],
      cost_usd: 0, cost_unknown: false, uncovered_launches: 0, throttled: 0 });
    f.log('surface-check', { stage: 'engine', lane: 0, run_id: 'old-brief', outside });
    const ended = f.log('stage-end', { stage: 'engine', units_done: 0, cost_usd: 0, clean: supplied, report: 'report-engine.md' });
    assert.equal(ended.clean, expected);
    assert.deepEqual(f.entries().find(e => e.event === 'surface-check').outside, outside, 'raw observations stay intact');
    assert.equal((await queryProgram(f.id, f.opts)).limit, limit);
  }
});

test('old logs report zero recorded interventions and an empty status list', async t => {
  const f = await programFixture(t);
  const before = f.cli(['status', f.id]); assert.equal(before.status, 0, before.stderr);
  const empty = JSON.parse(before.stdout);
  assert.equal(empty.metrics.program.interventions_recorded, 0);
  assert.deepEqual(empty.interventions, []);
  assert.equal(evaluateProgram(f.context(), f.opts).metrics.program.interventions_recorded, 0);
});

test('intervention command records operator actions and status lists their time and detail', async t => {
  const f = await programFixture(t);
  f.edit(s => { s.session_id = 'registered-boundary'; });
  const first = f.cli(['intervene', f.id, '--detail', 'Restarted the stalled supervisor', '--run', 'member', '--unit', '2']);
  assert.equal(first.status, 0, first.stderr);
  const entry = JSON.parse(first.stdout);
  assert.equal(entry.event, 'intervention'); assert.equal(entry.by, 'operator');
  assert.equal(entry.detail, 'Restarted the stalled supervisor');
  assert.equal(entry.run_id, 'member'); assert.equal(entry.unit, 2);
  assert.equal(entry.session_id, 'registered-boundary'); assert.ok(Number.isFinite(Date.parse(entry.ts)));
  assert.deepEqual(f.entries().at(-1), entry);
  const second = f.cli(['intervene', f.id, '--detail', 'Released the program hold']);
  assert.equal(second.status, 0, second.stderr);
  const unscoped = JSON.parse(second.stdout);
  assert.equal(Object.hasOwn(unscoped, 'run_id'), false); assert.equal(Object.hasOwn(unscoped, 'unit'), false);
  const result = f.cli(['status', f.id, '--json']); assert.equal(result.status, 0, result.stderr);
  const status = JSON.parse(result.stdout);
  assert.equal(status.metrics.program.interventions_recorded, 2);
  assert.deepEqual(status.interventions, [entry, unscoped]);
  assert.equal(evaluateProgram(f.context(), f.opts).metrics.program.interventions_recorded, 2);
});

test('intervention command rejects empty details and malformed options without appending', async t => {
  const f = await programFixture(t), before = f.entries();
  for (const args of [[], ['--detail', ''], ['--detail', '   '], ['--detail'],
    ['--detail', 'Restarted', '--unit', 'no'], ['--detail', 'Restarted', '--unit', '1.5'],
    ['--detail', 'Restarted', '--unit', '0'], ['--detail', 'Restarted', '--unit', '-1'],
    ['--detail', 'Restarted', '--run'], ['--detail', 'Restarted', '--run', ''],
    ['--detail', 'Restarted', '--run', '--unit'], ['--detail', '--run'],
    ['--detail', 'Restarted', '--unit', '9007199254740993'], ['--detail', 'Restarted', '--wat']]) {
    const result = f.cli(['intervene', f.id, ...args]);
    assert.notEqual(result.status, 0, JSON.stringify(args)); assert.ok(result.stderr.trim());
    assert.deepEqual(f.entries(), before, JSON.stringify(args));
  }
});

test('intervention contract rejects invalid authors, empty detail and incorrectly typed optional context', () => {
  const valid = { by: 'operator', detail: 'Restarted the supervisor' };
  assert.deepEqual(validateProgramEvent(event('intervention', valid)), []);
  for (const fields of [{ ...valid, by: 'agent' }, { ...valid, detail: '' }, { ...valid, detail: '  ' },
    { ...valid, detail: null }, { ...valid, run_id: 5 }, { ...valid, unit: '2' }]) {
    assert.ok(validateProgramEvent(event('intervention', fields)).length, JSON.stringify(fields));
  }
});

test('stage intervention metrics count actions linked to member runs without guessing unscoped actions', () => {
  const c = started(context()), r = run(c);
  c.entries.push(event('intervention', { by: 'operator', detail: 'Restarted the member', run_id: r.run_id, unit: 1 }),
    event('intervention', { by: 'operator', detail: 'Reviewed the whole program' }));
  const { program, stages } = evaluate(c).metrics;
  assert.equal(program.interventions_recorded, 2);
  assert.equal(stages['stage-0'].interventions_recorded, 1);
  assert.equal(stages['stage-1'].interventions_recorded, 0);
});

test('intervention command records retrospective actions without reopening a terminal program', async t => {
  const f = await programFixture(t);
  const stopped = f.cli(['stop', f.id]); assert.equal(stopped.status, 0, stopped.stderr);
  const terminal = f.state().terminal, before = f.entries();
  const result = f.cli(['intervene', f.id, '--detail', 'Recovered the stopped program logs']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.entries().length, before.length + 1);
  assert.equal(JSON.parse(result.stdout).event, 'intervention');
  assert.deepEqual(f.state().terminal, terminal);
  const status = JSON.parse(f.cli(['status', f.id]).stdout);
  assert.equal(status.metrics.program.interventions_recorded, 1);
  assert.equal(status.interventions[0].detail, 'Recovered the stopped program logs');
  assert.equal(status.decision.action, 'end');
  f.log('stage-start', { stage: 'engine' });
  assert.equal(f.entries().length, before.length + 1, 'scheduling events still cannot change a terminal program');
});

// The legibility facts (docs/research/orchestrator-legibility.md, "Status surface"): pure over the fixture context.
test('program status last_decision follows decision-bearing events and surfaced gains and loses each kind', () => {
  const c = started(context()), status = () => programStatus(c, options);
  const kinds = s => s.surfaced.map(x => x.kind);
  assert.equal(programStatus(context(), options).last_decision, null, 'an empty log has no decision');
  assert.equal(status().last_decision, null, 'stage-start is not a decision');
  assert.deepEqual(status().surfaced, []);

  const h = hold({ reason: 'route', detail: 'update Orbit before briefs' }); c.entries.push(h);
  let s = status();
  assert.deepEqual(s.last_decision, { event: 'held', ts: h.ts, reason: 'route', detail: 'update Orbit before briefs' });
  assert.deepEqual(kinds(s), ['held']);
  assert.deepEqual(s.surfaced[0], { kind: 'held', since: h.ts, why: 'route: update Orbit before briefs', clears: `orbit chain program wake fixture-program --release ${h.id}`, held_id: h.id });
  c.entries.push(event('released', { held_id: h.id, detail: 'operator wake --release' }, -9));
  s = status();
  assert.equal(s.last_decision.event, 'released'); assert.deepEqual(kinds(s), []);

  c.entries.push(event('found-held', { items: ['A held discovery'], run_id: null, unit: null }, -8));
  s = status();
  assert.equal(s.last_decision.event, 'released', 'found-held is not a decision');
  assert.deepEqual(kinds(s), ['found-held']); assert.equal(s.surfaced[0].why, 'A held discovery');
  c.records = [{ id: 'T-000000000009', title: 'A held discovery', status: 'TODO', depends_on: [] }];
  c.entries.push(event('minted', { task: 'T-000000000009' }, -7));
  assert.deepEqual(kinds(status()), [], 'a minted discovery is no longer held');

  const r = run(c, { ends: [{ routed: ['T-000000000010'] }] });
  c.records.push({ id: 'T-000000000010', title: 'Routed', status: 'TODO', depends_on: [], route: { class: 'ops', detail: 'access: a token' } });
  s = status();
  assert.equal(s.last_decision.event, 'run-started');
  assert.deepEqual(kinds(s), ['routed']);
  assert.equal(s.surfaced[0].why, 'T-000000000010 routed ops: access: a token'); assert.equal(s.surfaced[0].class, 'ops');
  c.records.at(-1).route = null;
  assert.deepEqual(kinds(status()), [], 'an answered route is no longer surfaced');

  const q = { id: randomUUID(), to: 'supervisor', unit: null, text: 'Which base?', timeout_minutes: 1, context_id: 'fixture-program' };
  r.entries.push(event('question', q, -3));
  s = status();
  assert.deepEqual(kinds(s), ['question-timeout']); assert.equal(s.surfaced[0].why, 'Which base?'); assert.equal(s.surfaced[0].since, time(-2));
  decision(r, { question_id: q.id });
  assert.deepEqual(kinds(status()), [], 'a decision naming the question resolves it');

  c.entries.push(event('health', { stage: 'stage-0', lane: 0, code: 'playbook-unknown', source_code: 'odd-code', response: 'route', count: 1, first_unit: 2, run_id: r.run_id, detail: 'no row' }, -2));
  s = status();
  assert.deepEqual(s.last_decision, { event: 'health', ts: time(-2), code: 'playbook-unknown', response: 'route', detail: 'no row' });
  assert.deepEqual(kinds(s), ['playbook-unknown']); assert.match(s.surfaced[0].why, /^odd-code: no row/);
  c.entries.push(event('health', { stage: 'stage-0', lane: 0, code: 'odd-code', response: 'skip', count: 2, first_unit: 2, run_id: r.run_id }, -1));
  assert.deepEqual(kinds(status()), [], 'a later health on the lane follows it');
});

test('program status lanes carry a state word, what each waits on and the engine', () => {
  const c = started(context({ siblings: 7, stages: 1 })), lanes = c.state.snapshot.stages[0].lanes;
  lanes[6].plan_snapshot.engine = { provider: 'codex', model: 'gpt-test', reason: 'fixture routing' };
  run(c, { lane: 0, live: true });
  const retried = run(c, { lane: 2, reason: 'test-failure' });
  c.entries.push(event('health', { stage: 'stage-0', lane: 2, code: 'test-failure', response: 'retry', count: 1, until: time(5), first_unit: 1, run_id: retried.run_id }, -1));
  const laneHold = hold({ scope: 'lane', stage: 'stage-0', lane: 3, reason: 'workspace', detail: 'dirty checkout' }); c.entries.push(laneHold);
  const frozen = run(c, { lane: 4, starting: false, live: false });
  frozen.entries.push(event('freeze', { id: randomUUID(), reason: 'Discuss the schema', context_id: 'fixture-program' }, -1));
  run(c, { lane: 5, ends: [{ merge_sha: null }] });
  run(c, { lane: 6, ends: [{}, {}] });
  const s = programStatus(c, options);
  assert.deepEqual(s.lanes.map(l => l.state), ['running', 'startable', 'retry', 'held', 'frozen', 'pending', 'done']);
  assert.deepEqual(s.lanes[1].waits_on, []);
  assert.deepEqual(s.lanes[2].waits_on, [{ kind: 'retry', until: time(5), code: 'test-failure' }]);
  assert.deepEqual(s.lanes[3].waits_on, [{ kind: 'hold', reason: 'workspace', held_id: laneHold.id }]);
  assert.equal(s.lanes[4].waits_on[0].kind, 'freeze'); assert.equal(s.lanes[4].waits_on[0].reason, 'Discuss the schema');
  assert.deepEqual(s.lanes[5].waits_on, [{ kind: 'pending', pr: 10, unit: 1, run_id: 'run-4' }]);
  assert.deepEqual(s.lanes[0].engine, { provider: null, model: 'claude-test' });
  assert.deepEqual(s.lanes[6].engine, { provider: 'codex', model: 'gpt-test', reason: 'fixture routing' });
  assert.equal(s.gone, null, 'a live run moves the program');
});

test('program status names what is gone and its logged cause when nothing will move the program', () => {
  const c = started(context()), status = (extra = {}) => programStatus(c, { ...options, ...extra });
  const ended = event('boundary-ended', { lease: 1, cost_usd: 0, last_action: 'wait', next_wake: time(5) }, -5);
  c.entries.push(event('boundary-launched', { lease: 1, pid: 990, run_id: null, boundary_session_id: 'b1', budget_usd: 1, resumed: false }, -6), ended);
  // BF-MVGHVB6CKJTP's case: a wake cleared the waiter and threw, logging nothing.
  c.state.waiter = null;
  assert.deepEqual(status().gone, { what: 'none', pid: null, registered_at: ended.ts, cause: null });
  c.state.waiter = { pid: 999, at: time(5), generation: 2 };
  assert.deepEqual(status().gone, { what: 'waiter', pid: 999, registered_at: ended.ts, generation: 2, wake_at: time(5), cause: null });
  const refused = event('start-refused', { attempt: randomUUID(), stage: 'stage-0', lane: 0, run_id: 'run-x', first_unit: 1, code: 'workspace', detail: 'dirty checkout' }, -4);
  c.entries.push(refused);
  assert.deepEqual(status().gone.cause, { event: 'start-refused', ts: refused.ts, code: 'workspace', detail: 'dirty checkout' });
  c.state.boundary = { pid: 998, lease: 2, since: time(-3) };
  c.entries.push(event('boundary-launched', { lease: 2, pid: 998, run_id: null, boundary_session_id: 'b2', budget_usd: 1, resumed: false }, -3));
  assert.deepEqual(status().gone, { what: 'boundary', pid: 998, registered_at: time(-3), lease: 2, cause: null });
  const health = event('health', { stage: 'stage-0', lane: 0, code: 'test-failure', response: 'park', count: 1, first_unit: 1, run_id: null, detail: 'red base' }, -2);
  c.entries.push(health);
  assert.equal(status().gone.cause.event, 'health');
  assert.equal(status({ isAlive: pid => pid === 998 }).gone, null, 'a live boundary moves it');
  c.state.boundary = null; c.state.waiter = { pid: 123, at: time(5), generation: 3 };
  assert.equal(status().gone, null, 'a live waiter moves it');
  c.state.waiter = null; c.state.terminal = { reason: 'operator' };
  assert.equal(status().gone, null, 'a terminal program has nothing gone');
});

// A ps probe for this process that dates its start `ms` after `since`, in ps's whole seconds.
const startedAfter = (since, ms) => () => {
  const [day, month, date, year, clock] = new Date(Date.parse(since) + ms).toString().split(' ');
  return { status: 0, stdout: `S ${day} ${month} ${date} ${clock} ${year}\n` };
};

test('T-MVMHTTHM2JNQ: boundary_alive tolerates the launch latency between lease and process start', () => {
  // A lease's `since` is the boundary call's clock, read before its lock, readings and worktree: its session's
  // process started 2.4 s later in program 2026-10-23-1's lease 24, and about 60 s later in the panel's case.
  // That lease's fraction of a second (.636) keeps ps's truncation from rounding 2.4 s down to 2 s.
  const c = started(context()), since = new Date(Date.parse(time(-3)) + 636).toISOString();
  c.state.boundary = { pid: 998, lease: 1, since };
  c.entries.push(event('boundary-launched', { lease: 1, pid: 998, run_id: null, boundary_session_id: 'b1', budget_usd: 1, resumed: false }, -3));
  // This process stands in for the session's.
  const status = ms => programStatus(c, { ...options, isAlive: (pid, at, probe, bound) => pid === 998 && pidAlive(process.pid, at, startedAfter(since, ms), bound) });
  for (const ms of [200, 2_400, 60_000]) {
    const s = status(ms);
    assert.equal(s.boundary_alive, true, `a session started ${ms} ms after its lease is live`);
    assert.equal(s.gone, null);
    assert.match(programState(s).text, /^working: boundary session · lease 1/);
    assert.equal(s.budget.invocations.find(i => i.kind === 'boundary').settled, false, 'its allowance stays reserved');
  }
  for (const ms of [-60_000, 60 * 60_000]) {
    const s = status(ms);
    assert.equal(s.boundary_alive, false, `a recycled pid whose process started ${ms} ms from the lease is not the session`);
    assert.match(programState(s).text, /^stalled: boundary gone \(lease 1\)/);
  }
  assert.equal(pidAlive(process.pid, since, startedAfter(since, 2_400)), false, 'an agent keeps its 2 s bound');
});

test('T-MVMHTTHM2JNQ: the boundary call keeps a lease whose session started after the launch latency', async t => {
  const f = await programFixture(t), first = await boundaryProgram(f.id, f.opts), since = f.state().boundary.since;
  const startedAt = ms => ({ ...f.opts, isAlive: (pid, at, probe, bound) => f.alive.has(pid) && pidAlive(process.pid, at, startedAfter(since, ms), bound) });
  assert.equal(first.action, 'boundary-launched');
  assert.equal((await boundaryProgram(f.id, startedAt(60_000))).action, 'leased', 'a session started 60 s after its lease holds it');
  assert.equal(f.launches.length, 1);
  const next = await boundaryProgram(f.id, startedAt(60 * 60_000));
  assert.equal(next.action, 'boundary-launched', 'a recycled pid does not hold the lease');
  assert.equal(next.lease, 2);
});

// Every file under a fixture root, by path, with its content's digest.
const treeDigest = (root, dir = root, out = {}) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) treeDigest(root, file, out); else out[path.relative(root, file)] = createHash('sha256').update(readFileSync(file)).digest('hex');
  }
  return out;
};

test('program status with the legibility facts writes nothing, over an expired HOLD, and keeps every existing key', async t => {
  const p = await programFixture(t);
  p.log('stage-start', { stage: 'engine' });
  p.log('held', { id: randomUUID(), scope: 'program', reason: 'route', effective: 'now', detail: 'fixture hold' });
  p.log('found-held', { items: ['A held discovery'], run_id: null, unit: null });
  writeFileSync(path.join(p.runRoot, 'HOLD'), JSON.stringify({ until: new Date(Date.now() - 60_000).toISOString(), reason: 'old reset', run_id: 'other' }));
  const before = treeDigest(p.root);
  const result = p.cli(['status', p.id, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(treeDigest(p.root), before, 'status writes nothing in the fixture tree');
  const status = JSON.parse(result.stdout);
  for (const key of ['program', 'title', 'decision', 'admissions', 'lanes', 'budget', 'forecast', 'limit', 'holds', 'next_wake', 'metrics',
    'interventions', 'shared', 'stages', 'admission_holds', 'deferred_discoveries', 'boundary', 'boundary_alive', 'worktree_wait',
    'waiter', 'waiter_alive', 'stopping', 'terminal', 'last_event']) assert.ok(key in status, `${key} kept`);
  assert.equal(status.last_decision.event, 'held');
  assert.deepEqual(status.surfaced.map(x => x.kind).sort(), ['found-held', 'held']);
  assert.ok(status.lanes.every(l => typeof l.state === 'string' && Array.isArray(l.waits_on) && 'model' in l.engine));
  assert.equal(status.gone.what, 'none');
});

test('fork guard tolerates non-UTF-8 argv and stops only its real guard', async t => {
  const f = pgrepFixture(t), id = randomUUID(), other = randomUUID();
  const live = await markedProcess(t, `cozempic guard ${id}`);
  const unrelated = await markedProcess(t, `cozempic guard ${other}`);
  await f.inEnv(async () => {
    stopForkGuard(id);
    await onceGuardExit(live.child);
    assert.equal(live.child.signalCode, 'SIGTERM', 'the matching guard was terminated');
    stopForkGuard(id);
    assert.equal(unrelated.child.exitCode, null);
    assert.equal(unrelated.child.signalCode, null);
  });
});

async function onceGuardExit(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise(resolve => child.once('close', resolve));
}

test('fork guard preserves persistent inspection errors', async t => {
  const f = pgrepFixture(t, { error: true });
  await f.inEnv(() => assert.throws(() => stopForkGuard(randomUUID()), /Cannot get process list/));
});

// T-MVMHTTQI4RG8: program 2026-10-23-1's ops-features unit 2 had one task, DONE before the program began. Its agent
// logged `unit-start` with no tasks and `unit-end` with no PR, which next read as an executed, unaccepted unit: the
// lane waited on it and a boundary session was launched only to log `unit-skipped`. A unit emptied at refresh now
// logs `unit-dropped`; the run moves past it and the program reads it as skipped, with no session.
test('T-MVMHTTQI4RG8: a unit whose every task drops is resolved without a boundary', async t => {
  const f = await programFixture(t), r = liveMember(f);
  r.append('agent-launched', { unit: 1, pid: 4567, budget_usd: 1 }); f.alive.add(4567);
  r.append('agent-start', { unit: 1 });
  const log = (event, fields) => f.cli(['log', r.runId, event, '--json', JSON.stringify(fields)], 'run.mjs', { CHAIN_SESSION_ID: 'agent' });
  const old = log('unit-start', { unit: 1, plan_unit: 'first', tasks: [] });
  assert.notEqual(old.status, 0, 'an emptied unit is not started');
  assert.match(old.stderr, /unit-dropped/);
  const dropped = log('unit-dropped', { unit: 1, plan_unit: 'first', tasks: ['T-000000000001'], reason: 'T-000000000001 is DONE' });
  assert.equal(dropped.status, 0, dropped.stderr);
  assert.notEqual(log('unit-dropped', { unit: 1, plan_unit: 'first', tasks: ['T-000000000001'], reason: 'again' }).status, 0, 'one drop per unit');
  assert.equal(r.ctx().entries.some(e => ['unit-start', 'unit-end'].includes(e.event)), false);
  assert.deepEqual(boundary(r.ctx(), { unit: 1, pct: 10, isAlive: f.opts.isAlive }), { action: 'continue', unit: 1, next_unit: 2, pct: 10, threshold: 60 });
  r.append('handover-ready', { unit: 1, next_unit: 2 }); f.alive.delete(4567);
  writeFileSync(path.join(r.dir, 'handover-2.md'), 'Fixture handover\n');
  assert.deepEqual(decide(r.ctx(), f.opts), { action: 'launch', unit: 2 });
  // The supervisor's notification before it launches unit 2: the boundary at which next used to hold unit 1.
  await launchBoundary(r.ctx(), 2, { isAlive: f.opts.isAlive, notify: (id, o) => boundaryProgram(id, { ...f.opts, ...o }) });
  assert.equal(f.launches.length, 0, 'no boundary session for a dropped unit');
  const skips = f.entries().filter(e => e.event === 'unit-skipped');
  assert.deepEqual(skips.map(({ stage, lane, run_id, unit, tasks, reason }) => ({ stage, lane, run_id, unit, tasks, reason })),
    [{ stage: 'engine', lane: 0, run_id: r.runId, unit: 1, tasks: [], reason: 'dropped: T-000000000001 is DONE' }]);
  for (const e of skips) assert.deepEqual(validateProgramEvent(e), []);
  const lane = evaluateProgram(f.context(), f.opts).lanes[0];
  assert.equal(lane.units[0].disposition, 'skipped');
  assert.equal(lane.first_unit, 2, 'the lane moves to its next unit');
  assert.deepEqual(lane.pending, []);
  const decision = await queryProgram(f.id, { ...f.opts, write: true });
  assert.equal(decision.pending, undefined, JSON.stringify(decision));
  assert.equal(needsSession(f.context(), decision), false);
  await boundaryProgram(f.id, { ...f.opts, runId: r.runId, unit: 1 });
  assert.equal(f.entries().filter(e => e.event === 'unit-skipped').length, 1, 'mirrored once');
  assert.equal(f.launches.length, 0);
});

// NF-MV5XYNR84HIN: durable chaining. A second program file landed on the fixture base, with its own grant, its id
// and the surfaces the test chooses; the queue entry records them for the STOP recommendation.
function nextProgramFile(f, { id = 'next-program', surfaces = ['docs/**', 'plans/**'] } = {}) {
  const dir = path.join(f.root, 'plans', id); mkdirSync(dir, { recursive: true });
  const program = parse(readFileSync(path.join(f.root, 'plans/fixture-program/PROGRAM.md'), 'utf8').split('---')[1]);
  program.program = id; program.title = `Queued program ${id}`;
  program.stages.forEach((s, i) => { s.lanes[0].surfaces = [surfaces[i % surfaces.length]]; });
  writeFileSync(path.join(dir, 'PROGRAM.md'), `---\n${stringify(program)}---\n# Queued program\n`);
  writeFileSync(path.join(dir, 'authorisation.md'), 'Queued program grant\n');
  f.git('add', 'plans'); f.git('commit', '-qm', `queued program ${id}`); f.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  return `plans/${id}/PROGRAM.md`;
}
// The chain step with the fixture's injected observations, its stub waiter and the real dry run over stub runs.
const chainOpts = f => ({ ...f.opts, env: f.env });
const programJson = (f, id) => JSON.parse(readFileSync(path.join(f.opts.programsRoot, id, 'program.json'), 'utf8'));
const completeStages = (f, id = f.id, dir = f.dir) => {
  for (const stage of ['engine', 'briefs']) {
    logProgram(id, 'stage-start', { stage }, { ...f.opts, dir });
    logProgram(id, 'stage-end', { stage, units_done: 2, cost_usd: 0, clean: true, report: 'done' }, { ...f.opts, dir });
  }
};

test('program chain: queues, then inits the next program when this one ends', async t => {
  for (const reason of ['program-complete', 'budget', 'wall-clock']) {
    const f = await programFixture(t), file = nextProgramFile(f);
    const queued = await queueProgram(file, f.opts);
    assert.equal(queued.action, 'queued'); assert.equal(queued.position, 1);
    assert.equal((await queueProgram(file, f.opts)).action, 'already-queued', 'one entry per file');
    assert.deepEqual(readQueue(f.opts.programsRoot).programs.map(p => [p.file, p.program, p.surfaces]), [[file, 'next-program', ['docs/**', 'plans/**']]]);
    await assert.rejects(queueProgram('plans/missing/PROGRAM.md', f.opts), /ENOENT|missing/, 'a file that fails program check is refused');
    assert.equal(readQueue(f.opts.programsRoot).programs.length, 1);
    if (reason === 'program-complete') completeStages(f);
    if (reason === 'budget') f.edit(s => { s.snapshot.limits.budget_usd = 0; });
    if (reason === 'wall-clock') f.edit(s => { s.created_at = new Date(f.opts.at - 3 * 3_600_000).toISOString(); });
    const before = Date.parse(f.state().created_at);
    const d = await boundaryProgram(f.id, chainOpts(f));
    assert.equal(d.action, 'end'); assert.equal(d.reason, reason);
    assert.equal(f.state().terminal.reason, reason);
    assert.equal(d.chain.action, 'init', JSON.stringify(d.chain));
    const next = programJson(f, 'next-program');
    assert.equal(next.terminal, null); assert.equal(next.file, file); assert.equal(next.grant_source, 'operator');
    assert.ok(Date.parse(next.created_at) >= before, 'a fresh created_at: budget and wall clock start afresh');
    assert.equal(readLog(path.join(f.opts.programsRoot, 'next-program'))[0].event, 'program-init');
    assert.ok(next.waiter && f.waiters.some(w => w.id === 'next-program' && w.generation === next.waiter.generation), 'a waiter is armed for its first boundary');
    assert.deepEqual(readQueue(f.opts.programsRoot).programs, [], 'the head left the queue');
    assert.equal(readQueue(f.opts.programsRoot).suspended, null);
    assert.deepEqual(readQueueLog(f.opts.programsRoot).map(e => e.event), ['queue-added', 'queue-init']);
    const status = await queryProgram('next-program', { ...f.opts, dir: path.join(f.opts.programsRoot, 'next-program') });
    assert.deepEqual(status.queue, { queue_version: 1, programs: [], suspended: null }, 'status --json lists the queue');
  }
  // A head whose dry run fails is refused, stays queued with the error recorded and logged, and the tick says so.
  const f = await programFixture(t), file = nextProgramFile(f);
  await queueProgram(file, f.opts); completeStages(f);
  const d = await boundaryProgram(f.id, { ...chainOpts(f), env: { ...f.env, CHAIN_DRY_PROGRAM_FAULT: 'engine:plan-invalid' } });
  assert.equal(d.chain.action, 'refused'); assert.match(d.chain.error, /dry-run-failed: dry-replan/);
  assert.equal(existsSync(path.join(f.opts.programsRoot, 'next-program')), false, 'no state for a refused head');
  const queue = readQueue(f.opts.programsRoot);
  assert.equal(queue.programs[0].file, file); assert.match(queue.programs[0].refused.error, /dry-run-failed/);
  assert.equal(readQueueLog(f.opts.programsRoot).at(-1).event, 'queue-refused');
  // Dependency gating stays mechanical: a head whose tasks depend on unfinished work fails program check as today.
  const g = await programFixture(t);
  mkdirSync(path.join(g.root, 'backlog'), { recursive: true });
  writeFileSync(path.join(g.root, 'backlog/T-QUEUEDTASK01.md'), `---\n${stringify({ id: 'T-QUEUEDTASK01', title: 'Queued', type: 'T', status: 'TODO', owner: 'agent', depends_on: ['T-UNFINISHED01'] })}---\nQueued task\n`);
  writeFileSync(path.join(g.root, 'backlog/T-UNFINISHED01.md'), `---\n${stringify({ id: 'T-UNFINISHED01', title: 'Unfinished', type: 'T', status: 'TODO', owner: 'agent', depends_on: [] })}---\nUnfinished task\n`);
  const planFile = path.join(g.root, 'plans/two-unit/PLAN.md'), planText = readFileSync(planFile, 'utf8'), plan = parse(planText.split('---')[1]);
  plan.units[0].scope = { tasks: ['T-QUEUEDTASK01'] };
  writeFileSync(planFile, `---\n${stringify(plan)}---${planText.split('---').slice(2).join('---')}`);
  g.git('add', 'backlog', 'plans'); g.git('commit', '-qm', 'dependent task');
  const dependent = nextProgramFile(g);
  const records = await (await import('../chain/program-check.mjs')).programRecords(g.root, { base: 'origin/staging' });
  await assert.rejects(queueProgram(dependent, { ...g.opts, records }), /T-UNFINISHED01/, 'refused as program check refuses it today');
  assert.deepEqual(readQueue(g.opts.programsRoot).programs, []);
});

test('program chain --tick is idempotent', async t => {
  const f = await programFixture(t);
  assert.deepEqual(await chainTick(chainOpts(f)), { action: 'idle', queued: 0 }, 'an empty queue starts nothing');
  const file = nextProgramFile(f);
  await queueProgram(file, f.opts);
  assert.equal((await chainTick(chainOpts(f))).action, 'active', 'an active program starts nothing');
  assert.equal(existsSync(path.join(f.opts.programsRoot, 'next-program')), false);
  const p = dryFixture(t), next = nextProgramFile(p);
  let r = p.cli('chain', '--tick');
  assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).action, 'idle', 'an empty queue exits 0 and starts nothing');
  r = p.cli('chain', next); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).action, 'queued');
  r = p.cli('chain', next); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).action, 'already-queued');
  assert.equal(readQueue(path.join(p.root, 'programs')).programs.length, 1, 'deduplicated');
  r = p.cli('chain', 'plans/missing/PROGRAM.md'); assert.equal(r.status, 1); assert.match(r.stderr, /missing|ENOENT/);
  r = p.cli('chain'); assert.equal(r.status, 2); assert.match(r.stderr, /usage: orbit chain program chain/);
  r = p.cli('init', p.file); assert.equal(r.status, 0, r.stderr);
  r = p.cli('chain', '--tick'); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).action, 'active');
  r = p.cli('stop', 'fixture-program'); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).terminal.reason, 'operator');
  for (let i = 0; i < 2; i++) {
    r = p.cli('chain', '--tick'); assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).action, 'suspended', 'a suspended queue exits 0 and starts nothing, tick after tick');
  }
  assert.equal(existsSync(path.join(p.root, 'programs', 'next-program')), false);
  r = p.cli('queue'); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).suspended.program, 'fixture-program');
  // The ticker's refusal: a resumed queue whose head fails its dry run exits 1, prints the error and keeps the head.
  p.env.CHAIN_DRY_PROGRAM_FAULT = 'engine:plan-invalid';
  r = p.cli('queue', 'resume'); assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, /refused, kept queued: dry-run-failed/);
  assert.equal(JSON.parse(r.stdout).tick.action, 'refused');
  assert.equal(readQueue(path.join(p.root, 'programs')).programs[0].file, next);
  assert.ok(!/\x1b/.test(r.stdout) && !/\x1b/.test(r.stderr), 'plain stdout and stderr');
});

test('program chain: STOP suspends the queue on terminal and on tick', async t => {
  const cases = [['program stop', f => { stopProgram(f.id, f.opts); return 'operator'; }], ['an empty raw STOP', f => { writeFileSync(path.join(f.dir, 'STOP'), ''); return 'stop-file'; }],
    ['a raw STOP with other content', f => { writeFileSync(path.join(f.dir, 'STOP'), 'halt everything now\n'); return 'stop-file'; }]];
  for (const [name, stop] of cases) {
    const f = await programFixture(t), file = nextProgramFile(f);
    await queueProgram(file, f.opts);
    const reason = stop(f);
    if (reason === 'stop-file') { const d = await boundaryProgram(f.id, chainOpts(f)); assert.equal(d.reason, 'stop-file'); assert.equal(d.chain.action, 'suspended'); }
    assert.equal(f.state().terminal.reason, reason, name);
    const stopEvent = f.entries().find(e => e.event === 'program-stop');
    assert.deepEqual(validateProgramEvent(stopEvent), []); assert.equal(stopEvent.scope, 'total', name);
    const { suspended } = readQueue(f.opts.programsRoot);
    assert.deepEqual([suspended.program, suspended.reason, suspended.scope], [f.id, reason, 'total'], name);
    assert.ok(Number.isFinite(Date.parse(suspended.at)));
    assert.equal(readQueueLog(f.opts.programsRoot).at(-1).event, 'queue-suspended');
    for (let i = 0; i < 2; i++) assert.equal((await chainTick(chainOpts(f))).action, 'suspended', `${name}: the tick starts nothing while the suspension stands`);
    assert.equal(existsSync(path.join(f.opts.programsRoot, 'next-program')), false, `${name}: no successor`);
    if (name !== 'program stop') continue;
    // A later ending of a hand-started program, of any reason, does not lift it.
    const other = nextProgramFile(f, { id: 'hand-started' }), dir = path.join(f.opts.programsRoot, 'hand-started');
    await initProgram(other, f.opts); completeStages(f, 'hand-started', dir);
    const d = await boundaryProgram('hand-started', { ...chainOpts(f), dir });
    assert.equal(d.reason, 'program-complete'); assert.equal(d.chain.action, 'suspended');
    assert.equal(readQueue(f.opts.programsRoot).suspended.program, f.id, 'the earlier suspension stands');
    assert.equal(existsSync(path.join(f.opts.programsRoot, 'next-program')), false);
  }
  // A STOP written after the program is already terminal for another reason suspends nothing.
  const f = await programFixture(t);
  completeStages(f);
  assert.equal((await boundaryProgram(f.id, chainOpts(f))).reason, 'program-complete');
  writeFileSync(path.join(f.dir, 'STOP'), 'dry driver finished\n');
  assert.equal((await boundaryProgram(f.id, chainOpts(f))).action, 'end');
  assert.equal(readQueue(f.opts.programsRoot).suspended, null);
  assert.equal((await chainTick(chainOpts(f))).action, 'idle');
});

test('program chain: a STOP scoped to program lets the queue continue', async t => {
  const f = await programFixture(t), file = nextProgramFile(f);
  await queueProgram(file, f.opts);
  writeFileSync(path.join(f.dir, 'STOP'), '  program\n');
  assert.equal(stopScope(f.dir, 'stop-file'), 'program');
  const d = await boundaryProgram(f.id, chainOpts(f));
  assert.equal(d.action, 'end'); assert.equal(d.reason, 'stop-file'); assert.equal(f.state().terminal.reason, 'stop-file');
  const stopEvent = f.entries().find(e => e.event === 'program-stop');
  assert.deepEqual(validateProgramEvent(stopEvent), []); assert.equal(stopEvent.scope, 'program');
  assert.equal(readQueue(f.opts.programsRoot).suspended, null, 'the queue is not suspended');
  assert.equal(d.chain.action, 'init', JSON.stringify(d.chain));
  const next = programJson(f, 'next-program');
  assert.equal(next.terminal, null); assert.equal(next.grant_source, 'operator');
  assert.ok(f.waiters.some(w => w.id === 'next-program'), 'the head starts under the same grant and caps as init, with its waiter');
  for (const content of ['Program', 'programme', 'program now']) {
    const g = await programFixture(t); await queueProgram(nextProgramFile(g), g.opts);
    writeFileSync(path.join(g.dir, 'STOP'), `${content}\n`);
    assert.equal(stopScope(g.dir, 'stop-file'), 'total', content);
    const e = await boundaryProgram(g.id, chainOpts(g));
    assert.equal(e.chain.action, 'suspended', content);
    assert.equal(readQueue(g.opts.programsRoot).suspended.scope, 'total', `${content} is total`);
    assert.equal(g.entries().find(x => x.event === 'program-stop').scope, 'total');
  }
});

test('program chain: a suspended queue carries a recommendation and only the operator resumes it', async t => {
  // Dependent: the head's lane surface overlaps the stopped program's engine lane (bin/**), whose units never landed.
  const d = await programFixture(t);
  await queueProgram(nextProgramFile(d, { surfaces: ['bin/**', 'plans/**'] }), d.opts);
  stopProgram(d.id, d.opts);
  const dependent = readQueue(d.opts.programsRoot).suspended.recommendation;
  assert.equal(dependent.verdict, 'dependent');
  assert.match(dependent.text, /^depends on surface bin\/\*\* overlaps bin\/\*\* touched by fixture-program, keep suspended$/);
  assert.deepEqual(dependent.overlaps, ['surface bin/** overlaps bin/** touched by fixture-program']);
  // Independent: nothing the head touches or depends on was touched or left unfinished.
  const f = await programFixture(t), file = nextProgramFile(f);
  await queueProgram(file, f.opts);
  stopProgram(f.id, f.opts);
  const { suspended } = readQueue(f.opts.programsRoot);
  assert.deepEqual(suspended.recommendation, { verdict: 'independent', text: 'looks independent, safe to resume', overlaps: [], head: file });
  const status = await queryProgram(f.id, f.opts);
  assert.deepEqual(status.queue.suspended.recommendation, suspended.recommendation, 'status --json shows it in queue');
  assert.equal(readQueueLog(f.opts.programsRoot).at(-1).recommendation.verdict, 'independent');
  // No code path but queue resume clears it, independent verdict or not.
  const other = nextProgramFile(f, { id: 'hand-started' }), dir = path.join(f.opts.programsRoot, 'hand-started');
  assert.equal((await boundaryProgram(f.id, chainOpts(f))).action, 'end');
  assert.equal((await settleProgram(f.id, chainOpts(f))).action, 'end');
  assert.equal((await wakeProgram(f.id, chainOpts(f))).action, 'stale');
  await initProgram(other, f.opts);
  assert.equal((await chainTick(chainOpts(f))).action, 'suspended');
  stopProgram('hand-started', { ...f.opts, dir });
  assert.equal((await chainTick(chainOpts(f))).action, 'suspended');
  assert.deepEqual(readQueue(f.opts.programsRoot).suspended, suspended, 'the suspension stands unchanged');
  assert.equal(existsSync(path.join(f.opts.programsRoot, 'next-program')), false);
  // The pure comparison over hand-built inputs: a head task not accepted, one routed, one with health, and a depends_on.
  const ctx = context(); ctx.state.program = 'stopped';
  ctx.state.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = ['T-OPEN00000001'];
  ctx.state.snapshot.stages[0].lanes[0].plan_snapshot.units[1].scope.tasks = ['T-HEALTH000001'];
  ctx.entries.push(event('health', { code: 'hang', response: 'retry', count: 1, stage: 'stage-0', lane: 0, first_unit: 2, run_id: null }));
  ctx.runs.push({ run_id: 'r1', stage: 'stage-0', lane: 0, plan: plan(), entries: [event('unit-end', { unit: 1, routed: ['T-ROUTED000001'] })] });
  ctx.records = [{ id: 'T-NEXT00000001', depends_on: ['T-OPEN00000001'] }];
  const rec = queueRecommendation(ctx, { file: 'plans/next/PROGRAM.md', tasks: ['T-NEXT00000001', 'T-ROUTED000001', 'T-HEALTH000001'], surfaces: ['elsewhere/**'] }, { at, root: f.root });
  assert.equal(rec.verdict, 'dependent');
  assert.deepEqual(rec.overlaps, ['task T-ROUTED000001 routed by stopped', 'task T-HEALTH000001 not accepted by stopped', 'task T-NEXT00000001 depends on T-OPEN00000001 not accepted by stopped']);
  ctx.entries.push(event('unit-accepted', { run_id: 'r1', unit: 2, pr: 12, merge_sha: 'merged', ci: 'success' }));
  ctx.runs[0].entries.push(event('unit-end', { unit: 2, pr: 12, closed: [], routed: [] }));
  assert.ok(queueRecommendation(ctx, { file: 'plans/next/PROGRAM.md', tasks: ['T-HEALTH000001'], surfaces: [] }, { at, root: f.root }).overlaps.includes('task T-HEALTH000001 had health hang in stopped'), 'an accepted unit with a health event is still a failure the head would inherit');
  assert.equal(rec.text, `depends on ${rec.overlaps.join('; ')}, keep suspended`);
  assert.equal(queueRecommendation(ctx, { file: 'plans/next/PROGRAM.md', tasks: ['T-ELSEWHERE001'], surfaces: ['elsewhere/**'] }, { at, root: f.root }).verdict, 'independent');
  assert.equal(queueRecommendation(ctx, null, { at }).head, null, 'an empty queue is independent');
});

test('program queue resume clears a STOP suspension and starts the head', async t => {
  const f = await programFixture(t), file = nextProgramFile(f);
  await queueProgram(file, f.opts);
  stopProgram(f.id, f.opts);
  const { suspended } = readQueue(f.opts.programsRoot); assert.ok(suspended);
  const r = await resumeQueue(chainOpts(f));
  assert.equal(r.action, 'resumed'); assert.deepEqual(r.replaced, suspended);
  assert.equal(r.tick.action, 'init', JSON.stringify(r.tick)); assert.equal(r.tick.program, 'next-program');
  assert.equal(readQueue(f.opts.programsRoot).suspended, null);
  assert.deepEqual(readQueue(f.opts.programsRoot).programs, []);
  const resumed = readQueueLog(f.opts.programsRoot).find(e => e.event === 'queue-resumed');
  assert.deepEqual(resumed.recommendation, suspended.recommendation, 'logged with the recommendation it replaced');
  assert.equal(programJson(f, 'next-program').terminal, null);
  assert.ok(f.waiters.some(w => w.id === 'next-program'));
  assert.deepEqual(await resumeQueue(chainOpts(f)), { action: 'not-suspended', queued: 0 }, 'without a suspension it changes nothing');
  const cli = f.cli(['queue', 'resume']); assert.equal(cli.status, 0, cli.stderr); assert.match(cli.stderr, /not suspended/);
  assert.equal(JSON.parse(cli.stdout).action, 'not-suspended');
  for (const args of [['queue', 'bogus'], ['queue', 'resume', '--now'], ['chain', '--tick', 'extra']]) {
    const bad = f.cli(args); assert.equal(bad.status, 2, args.join(' ')); assert.match(bad.stderr, /^usage: orbit chain program (queue|chain)/);
  }
});
