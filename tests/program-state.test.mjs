import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { stringify, parse } from 'yaml';
import { typeOk, validateEvent, readLog } from '../chain/run.mjs';
import { PROGRAM_EVENTS, validateProgramEvent } from '../chain/program-events.mjs';
import { evaluateProgram, laneState, laneLimit, stageClean, programBudget, attemptCounts } from '../chain/program-model.mjs';
import { initProgram, rebaseProgram, loadProgram, logProgram, appendProgramEvent, queryProgram, stopProgram, programDir } from '../chain/program.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
import { wakeProgram } from '../chain/program-runtime.mjs';
import { readCi } from '../chain/headroom.mjs';
import { actualsOf } from '../ops/backlog_cli.mjs';
import { resume } from '../chain/transports/run-dir.mjs';
import { scanText } from '../plugin/lib/generality.mjs';
import { at, ts, time, event, healthy, plan, context, options, evaluate, next, started, run, hold, decision, replan, project, recordWorktree, liveMember } from './helpers/program-test-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

test('rows 1 and 2: authorisation precedes terminal; terminal is idempotent', () => {
  const c = context(); c.authorised = false; c.state.terminal = { reason: 'operator' };
  assert.equal(next(c).action, 'blocked'); c.authorised = true;
  assert.deepEqual(next(c), { action: 'end', reason: 'operator', next_wake: null });
});
for (const reason of ['stop-file', 'budget', 'wall-clock', 'operator']) test(`row 3: ${reason} drains live runs and waits for run-ended`, () => {
  const c = context(); const r = run(c, { live: true });
  if (reason === 'stop-file') c.stopFile = true;
  if (reason === 'budget') { c.state.snapshot.limits.budget_usd = 0.1; c.entries.push(event('boundary-launched', { lease: 1, pid: 999, budget_usd: 1 })); }
  if (reason === 'wall-clock') c.state.created_at = time(-121);
  if (reason === 'operator') c.state.stopping = { reason };
  assert.equal(next(c).stopping, reason);
  r.entries.push(event('supervisor-stop', { reason: 'stop-file' }));
  assert.equal(next(c, { isAlive: () => false }).stopping, reason);
  c.entries.push(event('run-ended', { stage: r.stage, lane: r.lane, run_id: r.run_id, reason: 'stop-file' }));
  assert.equal(next(c, { isAlive: () => false }).reason, reason);
});
test('row 4: expired questions precede HOLD; late answers do not close them, decisions do', () => {
  const c = context(), r = run(c); const id = randomUUID();
  r.entries.push(event('question', { id, to: 'supervisor', timeout_minutes: 1 }, -2));
  c.hold = { until: time(20), reason: 'quota' };
  assert.equal(next(c).action, 'question-timeout'); assert.equal(next(c).next_wake, time(20));
  r.entries.push(event('answer', { question_id: id, outcome: 'late' }));
  assert.equal(next(c).action, 'question-timeout');
  decision(r, { question_id: id }); assert.equal(next(c).hold_until, time(20));
});
test('row 5: timed HOLD expires; untimed HOLD parks with no wake', () => {
  const c = started(context()); c.hold = { until: null, reason: 'spend cap' };
  assert.equal(next(c).hold_until, null); assert.equal(next(c).next_wake, null);
  c.hold.until = time(-1); assert.equal(next(c).action, 'start');
});
test('row 6: injectable playbook responses, latest ending only, append order even with equal timestamps', () => {
  const c = started(context()); const r = run(c, { reason: 'test-failure' });
  const respond = (s, history) => ({ action: 'retry', until: time(2), cap: 1, seen: history.length });
  const d = next(c, { respond }); assert.equal(d.action, 'retry'); assert.equal(d.episode.code, 'test-failure');
  c.entries.push(event('health', { stage: 'stage-0', lane: 0, first_unit: 1, run_id: r.run_id, code: 'test-failure', response: 'retry', count: 1, until: time(2) }, -3));
  assert.equal(next(c, { respond }).until, time(2));
  assert.equal(next(c, { respond, at: at + 3 * 60_000 }).action, 'start');
  run(c, { reason: 'unit-cap' }); assert.equal(next(c).action, 'start');
});
test('row 6: refused attempt later than an ending is a new episode', () => {
  const c = started(context()); const r = run(c);
  c.entries.push(event('start-refused', { stage: r.stage, lane: r.lane, run_id: 'refused', attempt: randomUUID(), code: 'plan-invalid', detail: 'bad' }, 0));
  const d = next(c); assert.equal(d.reason, 'run-fault'); assert.equal(d.override, 'fault');
});
test('row 7: discoveries trigger only at the mint cap and only until reconciled', () => {
  const c = started(context()); run(c, { ends: [{ found: ['new task'] }] });
  assert.equal(next(c).reason, 'found-work-cap');
  c.entries.push(event('found-held', { items: ['new task'], run_id: null, unit: null }));
  assert.equal(next(c).action, 'start');
  c.entries.pop(); c.state.snapshot.limits.unattended_mints = 1; assert.equal(next(c).action, 'start');
  c.entries.push(event('mint-reserved', { slot: 1, found: 'new task', run_id: null, unit: null }));
  assert.equal(next(c).action, 'start');
});
test('row 8: program holds release only by id', () => {
  const c = started(context()); const h = hold({}); c.entries.push(h);
  assert.equal(next(c).held.id, h.id);
  c.entries.push(event('released', { held_id: randomUUID(), detail: 'not this hold' })); assert.equal(next(c).action, 'wait');
  c.entries.push(event('released', { held_id: h.id, detail: 'released' })); assert.equal(next(c).action, 'start');
});
test('row 9: pending acceptance precedes starts and occupied-slot admission', () => {
  const c = started(context({ siblings: 2 })), r = run(c, { ends: [{ merge_sha: null }] });
  assert.equal(next(c).pending.length, 1); assert.equal(evaluate(c).admissions.length, 0);
  c.entries.push(event('unit-accepted', { run_id: r.run_id, unit: 1, pr: 10, merge_sha: 'merge', ci: 'success' }));
  assert.equal(next(c).first_unit, 2);
});
test('row 10: stage-start precedes admission, after-stage hold activates only at a later stage', () => {
  const c = context(); const h = hold({ effective: 'after-stage', stage: 'stage-0' }); c.entries.push(h);
  assert.equal(next(c).action, 'stage-start'); assert.equal(evaluate(c).admissions.length, 0);
  started(c); assert.equal(next(c).action, 'start');
  c.entries.push(event('stage-end', { stage: 'stage-0', clean: false }));
  assert.equal(next(c).held.id, h.id);
  c.entries.push(event('released', { held_id: h.id })); assert.equal(next(c).stage, 'stage-1');
});
test('row 11: deterministic first lane/run id and first open unit after dispositions', () => {
  const c = started(context({ siblings: 2 })); assert.equal(next(c).run_id, 'fixture-program-stage-0-0-1');
  run(c, { ends: [{}] }); assert.equal(next(c).first_unit, 2); assert.equal(next(c).run_id, 'fixture-program-stage-0-0-2');
  c.entries.push(event('unit-skipped', { stage: 'stage-0', lane: 0, unit: 2, tasks: [] }));
  assert.equal(next(c).lane, 1);
});
for (const code of ['stop-file', 'unit-cap', 'wall-clock', 'usage-limit', 'hang', 'operator']) test(`first_unit after ${code} is smallest open unit once response is taken`, () => {
  const c = started(context()), r = run(c, { ends: [{}], reason: code });
  c.entries.push(event('health', { stage: r.stage, lane: 0, first_unit: 2, run_id: r.run_id, code, response: 'report' }));
  assert.equal(next(c).first_unit, 2);
});
test('row 11 runs before live-run wait: a second lane starts with earned capacity', () => {
  const c = started(context({ siblings: 2 }));
  c.entries.unshift(event('admission', { stage: 'earlier', occupied_after: 1, decision: 'admit', codes: [] }), event('stage-end', { stage: 'earlier', clean: true }));
  run(c, { live: true }); assert.equal(next(c).action, 'start'); assert.equal(next(c).lane, 1); assert.equal(evaluate(c).limit, 2);
});
for (const [code, patch] of [
  ['headroom-memory', { memory: { level: 4 } }],
  ['headroom-cpu', { cpu_idle_pct: 0 }], ['headroom-processes', { processes: { count: 60, limit: 100 } }],
  ['headroom-github', { github: { remaining: 1, limit: 100 } }], ['headroom-ci', { ci: { queued: 4, in_progress: 0 } }],
  ['headroom-quota', { claude: { windows: [{ pct: 90, resets_at: time(30) }] } }],
  ['headroom-actions-budget', { actions: { net: 1003, budget: 100, pct: 1003, blocked: true, resets_at: time(30) } }],
]) test(`row 12: ${code} refuses admission and supplies wake`, () => {
  const c = started(context()); const result = evaluate(c, { readings: { ...healthy, ...patch } });
  assert.equal(result.decision.action, 'wait'); assert.ok(result.decision.codes.includes(code));
  assert.ok(result.decision.next_wake); assert.equal(result.admissions[0].occupied_after, 0);
});
test('unreadable headroom allows admission; unrelated provider warnings do not hold a lane', () => {
  const c = started(context()); assert.equal(next(c, { readings: { at } }).action, 'start');
  assert.equal(next(c, { readings: { ...healthy, codex: { windows: [{ pct: 100, resets_at: time(20) }] } } }).action, 'start');
});
test('BF-MVWZRR37RAYF: Actions spend warns without holding a lane; only a blocked budget holds, and actionsBlock false lets it through', () => {
  const c = started(context());
  const spend = (actions, thresholds = {}) => next(c, { readings: { ...healthy, actions }, thresholds }).action;
  assert.equal(spend({ net: 85, budget: 100, pct: 85, blocked: false, resets_at: time(30) }), 'start');
  assert.equal(spend({ net: 150, budget: 100, pct: 150, blocked: false, resets_at: time(30) }), 'start');
  const blocked = { net: 1003, budget: 100, pct: 1003, blocked: true, resets_at: time(30) };
  assert.equal(spend(blocked, { actionsBlock: false }), 'start');
  assert.equal(next(c, { readings: { ...healthy, actions: blocked } }).action, 'wait');
});
test('R1: a busy CI reading cached two hours ago does not hold admission', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'program-ci-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cacheFile = path.join(dir, 'headroom-ci.json');
  writeFileSync(cacheFile, JSON.stringify({ at: at - 2 * 3600_000, reading: { queued: 4, in_progress: 2 } }));
  const ci = await readCi({ cacheFile, main: dir, now: at, cachedOnly: true, sh: () => assert.fail('admission reads the cache only') });
  const d = next(started(context()), { readings: { ...healthy, ci } });
  assert.equal(d.action, 'start'); assert.ok(!(d.codes ?? []).includes('headroom-ci'));
});
test('budget reservations refuse another launch but never drain admitted work', () => {
  const c = started(context({ siblings: 2 })); c.state.snapshot.limits.budget_usd = 2.5;
  run(c, { live: true, worker: true });
  const result = evaluate(c); assert.equal(result.budget.settled, 0); assert.equal(result.budget.outstanding, 2);
  assert.equal(result.decision.action, 'wait'); assert.ok(result.decision.codes.includes('budget')); assert.equal(result.decision.stopping, undefined);
});
test('row 13: live or starting runs wait when there is nothing startable', () => {
  const c = started(context()); run(c, { live: true });
  assert.deepEqual(next(c).runs, ['run-1']); assert.equal(next(c).check_at, time(45));
});
test('BF-MUYXRBTQ5DO9: a dead supervisor cannot bypass its unreconciled ending', () => {
  for (const stopped of [false, true]) for (const completed of [false, true]) {
    const c = started(context()), r = run(c, { live: true, ends: completed ? [{}, {}] : [] });
    if (stopped) r.entries.push(event('supervisor-stop', { reason: 'plan-invalid' }));
    const waiting = evaluate(c, { isAlive: () => false });
    assert.equal(waiting.decision.action, 'wait', 'neither restart nor end the stage before reconciliation');
    assert.deepEqual(waiting.decision.runs, [r.run_id]);
    assert.equal(waiting.admissions.length, 0);
    c.entries.push(event('run-ended', { stage: r.stage, lane: r.lane, run_id: r.run_id, reason: 'plan-invalid' }));
    assert.equal(next(c, { isAlive: () => false }).reason, 'run-fault', 'the final fault still needs its playbook response');
  }
});
test('row 14: retry waits until its deadline and can then resume', () => {
  const c = started(context()), r = run(c, { reason: 'hang' });
  c.entries.push(event('health', { stage: r.stage, lane: 0, run_id: r.run_id, first_unit: 1, code: 'hang', response: 'retry', until: time(2) }));
  assert.equal(next(c).until, time(2)); assert.equal(next(c).next_wake, time(2));
  assert.equal(next(c, { at: at + 120_000 }).action, 'start');
});
test('row 15: lane holds and freezes block only their lane, each released by id', () => {
  const c = started(context({ siblings: 2 })); const h = hold({ scope: 'lane', stage: 'stage-0', lane: 0 }); c.entries.push(h);
  assert.equal(next(c).lane, 1);
  c.entries.push(hold({ scope: 'lane', stage: 'stage-0', lane: 1 })); assert.equal(next(c).held.length, 2);
  const single = started(context()), r = run(single); const f = event('freeze', { id: randomUUID() }); r.entries.push(f);
  assert.equal(next(single).held[0].id, f.id); decision(r, { freeze_id: f.id }); assert.equal(next(single).action, 'start');
});
test('a blocks-claim freeze (held, reason claim) is released by the intake decision on its task, or by released (EN-MVI04PCHPZOI)', () => {
  const c = started(context({ siblings: 2 })), freeze = hold({ scope: 'lane', stage: 'stage-0', lane: 1, reason: 'claim', task: 'T-000000000102', detail: 'blocks claim' });
  c.entries.push(freeze); assert.equal(next(c).lane, 0);
  c.entries.push(hold({ scope: 'lane', stage: 'stage-0', lane: 0 }));
  assert.deepEqual(next(c).held.map(h => h.id).sort(), [freeze.id, c.entries.at(-1).id].sort());
  c.entries.push(event('intake-decision', { task: 'T-000000000999', outcome: 'rejected', reason: 'another task' }));
  assert.equal(next(c).held.length, 2, 'a ruling on another task releases nothing');
  c.entries.push(event('intake-decision', { task: 'T-000000000102', outcome: 'rejected', reason: 'the check passes without it' }));
  assert.equal(next(c).action, 'start'); assert.equal(next(c).lane, 1);
  const d = started(context({ siblings: 2 })), other = hold({ scope: 'lane', stage: 'stage-0', lane: 1, reason: 'claim', task: 'T-000000000102', detail: 'blocks claim' });
  d.entries.push(other, event('released', { held_id: other.id, detail: 'operator' })); assert.equal(next(d).lane, 0); assert.equal(evaluate(d).lanes[1].holds.length, 0);
});
test('a log with no discovery-deferred decides as before; a malformed one is refused (EN-MVI04PCHPZOI AC4)', () => {
  assert.deepEqual(validateProgramEvent(event('discovery-deferred', { run_id: 'run-1', unit: 1, review: 'stage-end' })), []);
  assert.ok(validateProgramEvent(event('discovery-deferred', { run_id: 'run-1', unit: 1, review: 'later' })).length);
  assert.ok(validateProgramEvent(event('discovery-deferred', { run_id: 'run-1', unit: '1', review: 'stage-end' })).length);
  assert.deepEqual(PROGRAM_EVENTS['boundary-deferred'].required, { worktree: 'string', holder_session_id: 'string', pid: 'int', held_since: 'time', lock_token: 'string', rechecks: 'count', parked: 'bool', next_wake: 'time|null' });
});
test('BF-MV4BRR5Z6BIB: next reads the backlog as landed on the base, not the main checkout working tree', async t => {
  const f = await programFixture(t), task = 'BF-000000000001';
  const file = path.join(f.root, 'backlog', 'bf-000000000001.md');
  const text = status => `---\nid: ${task}\ntitle: A landed task\ntype: BF\nstatus: ${status}\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\nblocked_reason: null\ncreated: 2026-10-11\nacceptance_criteria: []\n---\n\nBody.\n`;
  // DONE as landed on origin/staging; TODO in the working tree, which is behind its base (no launch fast-forwarded it)
  writeFileSync(file, text('DONE')); f.git('add', '-A'); f.git('commit', '-q', '-m', 'close the task'); f.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  writeFileSync(file, text('TODO'));
  const { programRecords, landedBacklogDir } = await import('../chain/program-check.mjs');
  const landed = (await programRecords(f.root)).find(r => r.id === task);
  assert.equal(landed.status, 'DONE', 'the landed status, not the working tree');
  assert.equal(landedBacklogDir(f.root, 'backlog', 'origin/no-such-branch'), null, 'an unreadable ref gives no copy');
  const fallback = (await programRecords(f.root, { base: 'origin/no-such-branch' })).find(r => r.id === task);
  assert.equal(fallback.status, 'TODO', 'with no readable base the working tree is read, as before');
  // Row 16 on those records: a stage whose last unit is accepted and whose task landed DONE ends, no tasks-left re-plan.
  const c = started(context());
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = [task];
  run(c, { ends: [{}, {}], reason: 'plan-complete' });
  c.records = await programRecords(f.root, { base: 'origin/no-such-branch' }); assert.equal(next(c).reason, 'tasks-left', 'the stale working tree asks for a re-plan');
  c.records = await programRecords(f.root); assert.equal(next(c).action, 'stage-end', 'the landed backlog ends the stage');
});

test('rows 16,17,18,19: tasks-left, dispositions, explicit stage-end and final drain', () => {
  const c = started(context()); const task = 'T-000000000001';
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = [task]; c.records = [{ id: task, status: 'TODO' }];
  run(c, { ends: [{}, {}], reason: 'plan-complete' }); assert.equal(next(c).reason, 'tasks-left');
  c.records[0].route = { class: 'product' }; assert.equal(next(c).action, 'stage-end');
  c.entries.push(event('stage-end', { stage: 'stage-0', clean: false })); assert.equal(next(c).action, 'stage-start'); assert.equal(next(c).stage, 'stage-1');
  c.entries.push(event('stage-end', { stage: 'stage-1', clean: false })); assert.equal(next(c).reason, 'program-complete');
});
test('skipped/superseded units and transferred tasks finish the stage without changing accepted units', () => {
  const c = started(context()), task = 'T-000000000001'; c.state.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = [task];
  run(c, { ends: [{}] }); c.entries.push(event('task-transferred', { task, from_stage: 'stage-0', to_stage: 'stage-1' }));
  c.entries.push(event('unit-superseded', { stage: 'stage-0', lane: 0, unit: 2, tasks: [] }));
  assert.equal(next(c).action, 'stage-end'); assert.deepEqual(evaluate(c).lanes[0].units.map(u => u.disposition), ['accepted', 'superseded']);
});
test('replan cooldown defers without blocking execution; failed overridden attempts consume the cap', () => {
  const c = started(context()); run(c, { ends: [{ found: ['new task'] }], minutes: -10 });
  const a = replan(c); replan(c, { attempt: a.attempt, outcome: 'failed', override: 'no-producer' });
  assert.equal(next(c).action, 'start'); assert.equal(next(c).replan_deferred.cooldown_left, 1);
  c.state.snapshot.limits.replan_cycles_per_stage = 1;
  assert.equal(next(c).reason, 'cycles-exhausted'); assert.equal(attemptCounts(c.state.snapshot, c.entries)['stage-0'], 1);
});
test('minimum execution shares the logical-stage counter across replacement stages', () => {
  const c = started(context({ stages: 3 })); c.state.snapshot.stages[1].replaces = 'stage-0';
  const a = replan(c, { minutes: -5 }); replan(c, { outcome: 'landed', attempt: a.attempt, minutes: -5 });
  c.entries.push(event('stage-end', { stage: 'stage-0', clean: false })); started(c, 'stage-1');
  run(c, { stage: 'stage-2', ends: [{ found: ['new task'] }], minutes: -3 });
  const d = next(c); assert.equal(d.action, 'start'); assert.equal(d.replan_deferred.execution_left, 1); assert.equal(d.replan_deferred.cooldown_left, 0);
});
test('no-producer and fault overrides obey the attempt cap', () => {
  const c = started(context()); run(c, { ends: [{ found: ['new task'] }, {}] }); replan(c);
  assert.equal(next(c).override, 'no-producer');
  const fault = started(context()); run(fault, { reason: 'plan-invalid' }); replan(fault);
  assert.equal(next(fault).override, 'fault'); fault.state.snapshot.limits.replan_cycles_per_stage = 1;
  assert.equal(next(fault).reason, 'cycles-exhausted');
});
test('all eligibility clauses, own starting attempt exception, and surviving worker', () => {
  const c = started(context()); const r = run(c, { starting: true });
  assert.equal(evaluate(c).lanes[0].startable, false);
  assert.equal(laneState(c, c.state.snapshot.stages[0], 0, { ...options, ownAttempt: c.entries.find(e => e.event === 'run-starting').attempt }).startable, true);
  const worker = started(context()); run(worker, { worker: true }); assert.equal(evaluate(worker).lanes[0].startable, false); assert.equal(next(worker).runs.length, 1);
  assert.equal(evaluate(worker, { isAlive: () => false }).lanes[0].startable, false, 'exit still needs reconciliation');
  worker.entries.push(event('run-ended', { stage: 'stage-0', lane: 0, run_id: 'run-1', reason: 'unit-cap' }));
  assert.equal(evaluate(worker, { isAlive: () => false }).lanes[0].startable, true);
  r.entries.push(event('unit-end', { unit: 1, merge_sha: null })); assert.equal(evaluate(c).lanes[0].pending.length, 1);
});
test('next_wake is the earliest deadline even when a higher-precedence row wins', () => {
  const c = started(context({ siblings: 3 })); const live = run(c, { live: true });
  run(c, { lane: 1, starting: true, minutes: -9 });
  const retry = run(c, { lane: 2, reason: 'hang' });
  c.entries.push(event('health', { stage: retry.stage, lane: 2, first_unit: 1, run_id: retry.run_id, code: 'hang', response: 'retry', until: time(2) }));
  c.hold = { until: time(30), reason: 'quota' }; live.entries.push(event('question', { id: randomUUID(), to: 'supervisor', timeout_minutes: 1 }, -0.5));
  assert.equal(next(c).hold_until, time(30)); assert.equal(next(c).next_wake, time(0.5));
  live.entries.pop(); assert.equal(next(c).next_wake, time(1));
  c.authorised = false; assert.equal(next(c).next_wake, time(1));
});
test('untimed headroom wake is stable across reads, capped rechecks and terminal suppress it', () => {
  const c = started(context()); const a = { event: 'admission', stage: 'stage-0', lane: 0, decision: 'hold', occupied_after: 0, codes: ['headroom-cpu'], readings: healthy, observed_at: at - 5 * 60_000 };
  c.entries.push(a, hold({})); assert.equal(next(c).next_wake, time(10)); assert.equal(next(c).next_wake, time(10));
  a.recheck = 8; assert.equal(next(c).next_wake, null);
  a.recheck = 0; c.entries.push(hold({ reason: 'headroom' })); assert.equal(next(c).next_wake, null);
});
test('controller earns growth, ignores idle/replayed stages and halves once per signal per stage', () => {
  const events = [];
  assert.equal(laneLimit(events, 8), 1);
  events.push(event('stage-end', { stage: 'idle', clean: true })); assert.equal(laneLimit(events, 8), 1);
  for (let i = 0; i < 6; i++) events.push(event('admission', { stage: `s${i}`, occupied_after: 8, codes: [], decision: 'admit' }), event('stage-end', { stage: `s${i}`, clean: true }));
  assert.equal(laneLimit(events, 8), 7);
  events.push(events.at(-1)); assert.equal(laneLimit(events, 8), 7);
  events.push(event('run-ended', { stage: 'bad', reason: 'unit-cap', throttled: 1 })); assert.equal(laneLimit(events, 8), 3);
  events.push(events.at(-1)); assert.equal(laneLimit(events, 8), 3);
  events.push(event('surface-check', { stage: 'bad', outside: ['hub.js'] })); assert.equal(laneLimit(events, 8), 1);
  assert.equal(laneLimit(events, 1), 1);
});
test('a conflict health event halves the lane limit', () => {
  const health = (stage, code, lane = 0) => event('health', { stage, lane, first_unit: 1, run_id: `${stage}-${lane}`, code, response: 'report', count: 1 });
  const clean = stage => [event('admission', { stage, occupied_after: 4, codes: [], decision: 'admit' }), event('stage-end', { stage, clean: true })];
  const events = [...clean('a'), ...clean('b'), ...clean('c')];
  assert.equal(laneLimit(events, 8), 4);
  events.push(health('d', 'merge-conflict', 1)); assert.equal(laneLimit(events, 8), 2, "a health event whose code contains 'conflict' halves the limit");
  events.push(health('d', 'conflict')); assert.equal(laneLimit(events, 8), 2, 'repeated conflict events in one stage halve it once');
  events.push(health('d', 'hang')); assert.equal(laneLimit(events, 8), 2, 'other health codes are not lane-limit signals');
  events.push(event('run-ended', { stage: 'd', reason: 'unit-cap', throttled: 1 })); assert.equal(laneLimit(events, 8), 1, 'a different signal kind in the same stage halves again');
  events.push(event('stage-end', { stage: 'd', clean: false }));
  const next = [...clean('e'), health('f', 'pr-conflict')];
  assert.equal(laneLimit([...events, ...next.slice(0, 2)], 8), 2);
  assert.equal(laneLimit([...events, ...next], 8), 1, 'the next stage contributes its own halving');
  assert.equal(laneLimit([...events, ...next], 1), 1);
});
test('a conflicted stage end keeps the halved lane limit instead of earning growth back', () => {
  const c = context({ siblings: 2 });
  for (const stage of ['stage-0', 'stage-1']) {
    started(c, stage);
    for (const lane of [0, 1]) run(c, { stage, lane, reason: 'plan-complete' });
    c.entries.push(event('admission', { stage, occupied_after: 2, codes: [], decision: 'admit' }));
    if (stage === 'stage-1') {
      c.entries.push(event('health', { stage, lane: 1, first_unit: 1, run_id: 'run-4', code: 'merge-conflict', response: 'report', count: 1 }));
      assert.equal(laneLimit(c.entries, 8), 1, 'the conflict halves the limit earned by stage 0');
    }
    c.entries.push(event('stage-end', { stage, clean: stageClean(c, stage) }));
    assert.equal(laneLimit(c.entries, 8), stage === 'stage-0' ? 2 : 1);
  }
});

test('usage-limit pins admission to one until stage-end', () => {
  const es = [event('admission', { stage: 'a', occupied_after: 1 }), event('stage-end', { stage: 'a', clean: true }), event('run-ended', { stage: 'b', reason: 'usage-limit: resets later', throttled: 0 })];
  assert.equal(laneLimit(es, 8), 1); assert.equal(laneLimit([...es, event('admission', { stage: 'b', occupied_after: 1 }), event('stage-end', { stage: 'b', clean: false })], 8), 1);
});

test('budget counts each session, terminal ordering, crashes, boundary leases, asks and supervisors', () => {
  const c = context(), r = run(c, { live: true });
  r.entries.push(event('agent-launched', { pid: 999, session_id: 'a', budget_usd: 4 }), event('unit-end', { unit: 1, session_id: 'a', cost_usd: 0.5 }), event('handover-ready', { session_id: 'a' }), event('agent-launched', { pid: 123, session_id: 'b', budget_usd: 4 }));
  let b = programBudget(c, options); assert.equal(b.settled, 0.5); assert.equal(b.outstanding, 5); assert.equal(b.cost_unknown, false);
  r.entries.push(event('agent-launched', { pid: 999, session_id: 'crash', budget_usd: 4 }), event('unit-end', { unit: 2, session_id: 'crash', cost_usd: 0.1 }));
  b = programBudget(c, options); assert.equal(b.settled, 4.5); assert.equal(b.uncovered_launches, 1);
  c.entries.push(event('boundary-launched', { lease: 1, pid: 999, budget_usd: 2 }), event('boundary-ended', { lease: 1, cost_usd: 0.2 }));
  c.entries.push(event('boundary-launched', { lease: 2, pid: 123, budget_usd: 2 }));
  r.entries.push(event('question', { id: 'q', to: 'agent', timeout_minutes: 20 }));
  b = programBudget(c, options); assert.equal(b.settled, 4.7); assert.equal(b.outstanding, 7.5);
  r.entries.push(event('answer', { question_id: 'q', outcome: 'late', cost_usd: 0.03 }));
  assert.equal(programBudget(c, options).outstanding, 7);
});
test('settlement with absent/null telemetry uses allowances; no terminal after last snapshot is unknown', () => {
  const c = context(), r = run(c, { live: true });
  for (const [session_id, end] of [['missing', false], ['null', true]]) {
    r.entries.push(event('agent-launched', { pid: 999, session_id, budget_usd: 2 }));
    if (end) r.entries.push(event('unit-end', { unit: 1, session_id, cost_usd: null }));
    r.entries.push(event('stop', { session_id, reason: 'unit-cap' }));
  }
  r.entries.push(event('supervisor-stop', { reason: 'operator' }));
  const b = programBudget(c, options); assert.equal(b.settled, 5); assert.equal(b.cost_unknown, true);
});
test('forecast uses cumulative cost deltas, requires three known accepted units and fires once per stage', () => {
  const c = started(context({ siblings: 2 })); c.state.snapshot.limits.budget_usd = 4;
  const first = run(c, { ends: [{ cost_usd: 4 }, { cost_usd: 9 }] });
  delete first.entries.at(-1).cost_usd; // Legacy logs without observed overhead retain the worker-only forecast.
  assert.equal(evaluate(c).forecast.forecast_usd, null);
  assert.equal(evaluate(c).forecast.interval, null);
  const second = run(c, { lane: 1, ends: [{ cost_usd: 15 }] });
  delete second.entries.at(-1).cost_usd;
  const result = evaluate(c); assert.equal(result.forecast.cost_per_accepted_unit, 5); assert.equal(result.decision.forecast_breach, true);
  assert.equal(result.forecast.overhead_usd, 0); assert.equal(result.forecast.samples, 3);
  c.entries.push(event('forecast', { stage: 'stage-0' })); assert.equal(next(c).forecast_breach, false);
});
test('forecast adds observed supervisor and boundary overhead to the median and reports the unit-delta interval', () => {
  const c = context();
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units.push({ id: 'unit-3', scope: { tasks: [] } });
  const r = run(c, { ends: [{ cost_usd: 4 }, { cost_usd: 10 }, { cost_usd: 20 }] });
  r.entries.at(-1).cost_usd = 2;
  c.entries.push(event('boundary-launched', { lease: 1, pid: 999, budget_usd: 50 }),
    event('boundary-ended', { lease: 1, cost_usd: 1 }));
  const f = evaluate(c).forecast;
  assert.equal(f.cost_per_accepted_unit, 7, 'median 6 plus (supervisor 2 + boundary 1) / 3 accepted');
  assert.equal(f.overhead_usd, 1); assert.deepEqual(f.interval, { low: 6, high: 6 });
  assert.equal(f.samples, 3); assert.equal(f.open_units, 2); assert.equal(f.forecast_usd, 14);
  // Unknown and outstanding overhead must never substitute the allowance for an observation.
  c.entries.push(event('boundary-launched', { lease: 2, pid: 999, budget_usd: 50 }),
    event('boundary-ended', { lease: 2, cost_usd: null }), event('boundary-launched', { lease: 3, pid: 123, budget_usd: 50 }));
  assert.equal(evaluate(c).forecast.overhead_usd, 1);
});
test('forecast interval uses second and second-last sorted deltas and stays unknown when the median is unavailable', () => {
  const c = context();
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units = [1, 2, 3, 4, 5].map(n => ({ id: `unit-${n}`, scope: { tasks: [] } }));
  const r = run(c, { ends: [30, 31, 41, 45, 51].map(cost_usd => ({ cost_usd })) });
  assert.deepEqual(evaluate(c).forecast.interval, { low: 4, high: 10 });
  assert.equal(evaluate(c).forecast.samples, 5);
  r.entries.find(e => e.event === 'unit-end' && e.unit === 5).cost_usd = null;
  const f = evaluate(c).forecast;
  assert.equal(f.interval, null); assert.equal(f.forecast_usd, null); assert.equal(f.unknown, 1);
  const empty = evaluate(context()).forecast;
  assert.equal(empty.interval, null); assert.equal(empty.overhead_usd, null);
});
test('forecast excludes an in-flight unit whose worker allowance is already reserved, but includes a retry after settlement', () => {
  const c = context({ siblings: 2 });
  c.state.snapshot.stages[1].lanes.pop();
  run(c, { ends: [{ cost_usd: 4 }, { cost_usd: 9 }] });
  const r = run(c, { lane: 1, live: true, worker: true, ends: [{ cost_usd: 15 }] });
  r.entries.push(event('unit-start', { unit: 2, session_id: 'agent' }));
  assert.equal(evaluate(c).forecast.open_units, 2, 'only the later stage remains unreserved');
  r.entries.push(event('stop', { reason: 'test-failure', session_id: 'agent' }));
  assert.equal(evaluate(c).forecast.open_units, 3, 'the failed unit will need a fresh invocation');
});
test('forecast excludes the first unit of an outstanding launch attempt only once', () => {
  const c = context({ siblings: 2 });
  c.state.snapshot.stages[1].lanes.pop();
  run(c, { ends: [{ cost_usd: 4 }, { cost_usd: 9 }] });
  run(c, { lane: 1, ends: [{ cost_usd: 15 }] });
  const r = run(c, { stage: 'stage-1', starting: true });
  assert.equal(evaluate(c).forecast.open_units, 2, 'one of the three open units is reserved by the attempt');
  c.entries.push(event('start-refused', { attempt: c.entries.findLast(e => e.run_id === r.run_id).attempt }));
  assert.equal(evaluate(c).forecast.open_units, 3);
});
test('program status JSON exposes the observed overhead, interval and sample count, and the goodput metrics with coverage, from fixture logs', async t => {
  const p = await programFixture(t);
  p.edit(s => s.snapshot.stages[0].lanes[0].plan_snapshot.units.push({ id: 'third', scope: { tasks: [] } }));
  const r = p.member(), attempt = randomUUID();
  const runFile = path.join(r.dir, 'run.json'), state = JSON.parse(readFileSync(runFile, 'utf8'));
  state.plan_snapshot.units.push({ id: 'third', scope: { tasks: [] } });
  writeFileSync(runFile, JSON.stringify(state));
  p.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1 });
  p.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1,
    plan: state.plan, supervisor_pid: 999999, supervisor_session_id: 'super' });
  for (const [unit, cost_usd] of [[1, 4], [2, 10], [3, 20]]) {
    r.append('unit-end', { unit, cost_usd, pr: 40 + unit, merge_sha: 'merged', closed: [], routed: [] });
  }
  r.append('supervisor-stop', { reason: 'plan-complete', cost_usd: 2 });
  p.log('boundary-launched', { lease: 1, pid: 999999, run_id: r.runId, boundary_session_id: 'boundary', budget_usd: 50, resumed: false });
  p.log('boundary-ended', { lease: 1, cost_usd: 1, last_action: 'wait', next_wake: null });
  const result = p.cli(['status', p.id, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const status = JSON.parse(result.stdout);
  assert.deepEqual(status.forecast, { cost_per_accepted_unit: 7, overhead_usd: 1,
    interval: { low: 6, high: 6 }, forecast_usd: 14, open_units: 2, samples: 3, unknown: 0, breach: false });
  // the program window runs from program-init to now; its one settled boundary covers the three accepted units
  const m = status.metrics.program;
  assert.ok(Number.isFinite(m.accepted_units_per_hour) && m.accepted_units_per_hour > 0, JSON.stringify(m.window));
  assert.equal(m.boundary_usd_per_accepted_unit, 1 / 3);
  assert.deepEqual(m.boundary_coverage, { launched: 1, ended: 1, cost_unknown: 0 });
  assert.equal(typeof status.metrics.stages.engine.boundary_coverage, 'object');
});
test('status metrics include cycle time, first pass, retry, route outcomes, churn and usage coverage', () => {
  const c = context(), r = run(c, { ends: [{ cost_usd: 1, routed: ['T-000000000001'], usage: { input: 10, cache_creation: 10, cache_read: 80, output: 5 } }] });
  r.entries.unshift(event('unit-start', { unit: 1 }, -5));
  c.entries.push(event('unit-accepted', { run_id: r.run_id, unit: 1, ci: 'success' }), event('surface-check', { stage: 'stage-0', outside: ['other.js'] }));
  c.records = [{ id: 'T-000000000001', status: 'DONE', route: { class: 'ops' } }];
  const m = evaluate(c).metrics.program;
  assert.equal(m.accepted_units, 1); assert.equal(m.first_pass_share, 1); assert.equal(m.cycle_time[0].seconds, 60); assert.equal(m.cache_rate, 0.8); assert.equal(m.escalations.ops.done, 1); assert.equal(m.surface_mismatches, 1);
});
test('status metrics attribute test-failure to the last started unit instead of the restart position', () => {
  const c = context();
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units.push({ id: 'unit-3', scope: { tasks: [], paths: [] } });
  const r = run(c, { ends: [{ ci_attempts: 1 }, { ci_attempts: 1 }], reason: 'test-failure' });
  r.entries.unshift(event('unit-start', { unit: 1 }, -6), event('unit-start', { unit: 2 }, -5));
  c.entries.push(...[1, 2].map(unit => event('unit-accepted', { run_id: r.run_id, unit, ci: 'success' })),
    event('health', { run_id: r.run_id, stage: 'stage-0', lane: 0, code: 'test-failure', response: 'retry', first_unit: 3 }));
  const m = evaluate(c).metrics;
  assert.deepEqual([m.program, m.stages['stage-0']].map(({ accepted_units, first_pass_share }) => ({ accepted_units, first_pass_share })),
    [{ accepted_units: 2, first_pass_share: 0.5 }, { accepted_units: 2, first_pass_share: 0.5 }]);
});
for (const { name, health, starts = true, missingRun = false, want } of [
  { name: 'health naming the failed unit still excludes it', health: {}, want: 0.5 },
  { name: 'another stage failure leaves accepted units unchanged', health: { stage: 'stage-1' }, want: 1 },
  { name: 'another lane failure leaves accepted units unchanged', health: { lane: 1 }, want: 1 },
  { name: 'a healthy lane keeps its share', want: 1 },
  { name: 'unrelated health leaves first pass unchanged', health: { code: 'budget' }, want: 1 },
  { name: 'missing unit starts retain health position attribution', health: {}, starts: false, want: 0.5 },
  { name: 'a missing member run retains health position attribution', health: {}, missingRun: true, want: 0.5 },
]) test(`status metrics first pass: ${name}`, () => {
  const c = context({ siblings: 2 }), r = run(c, { ends: [{ ci_attempts: 1 }, { ci_attempts: 1 }] });
  c.entries.push(...[1, 2].map(unit => event('unit-accepted', { run_id: r.run_id, unit, ci: 'success' })));
  if (health) {
    const fields = { stage: 'stage-0', lane: 0, code: 'test-failure', response: 'retry', first_unit: 2, ...health };
    const failed = fields.stage === r.stage && fields.lane === r.lane ? r : run(c, { stage: fields.stage, lane: fields.lane, reason: 'test-failure' });
    if (starts) failed.entries.unshift(event('unit-start', { unit: 1 }, -6), event('unit-start', { unit: 2 }, -5));
    c.entries.push(event('health', { ...fields, run_id: missingRun ? 'missing-run' : failed.run_id }));
  }
  const m = evaluate(c).metrics;
  for (const metric of [m.program, m.stages['stage-0']]) {
    assert.equal(metric.accepted_units, 2); assert.equal(metric.first_pass_share, want);
  }
});
for (const first_unit of [2, 3]) test(`status metrics retain earlier plan-unit failures across member runs with health position ${first_unit}`, () => {
  const c = context();
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.units.push({ id: 'unit-3', scope: { tasks: [], paths: [] } });
  const failed = run(c, { ends: [{ unit: 2, merge_sha: null, ci_attempts: 1 }], reason: 'test-failure', minutes: -10 });
  failed.entries.unshift(event('unit-start', { unit: 2 }, -10));
  c.entries.push(event('health', { run_id: failed.run_id, stage: 'stage-0', lane: 0, code: 'test-failure', response: 'retry', first_unit }, -7));
  const accepted = run(c, { ends: [{ ci_attempts: 1 }, { ci_attempts: 1 }, { ci_attempts: 1 }] });
  accepted.entries.unshift(...[1, 2, 3].map(unit => event('unit-start', { unit }, -5)));
  c.entries.push(...[1, 2, 3].map(unit => event('unit-accepted', { run_id: accepted.run_id, unit, ci: 'success' })));
  let m = evaluate(c).metrics;
  for (const metric of [m.program, m.stages['stage-0']]) {
    assert.equal(metric.accepted_units, 3); assert.equal(metric.first_pass_share, 2 / 3);
  }
  // Isolate the later restart unit: the earlier failure belongs only to plan unit 2.
  c.entries.push(event('unit-skipped', { stage: 'stage-0', lane: 0, unit: 2 }));
  m = evaluate(c).metrics;
  for (const metric of [m.program, m.stages['stage-0']]) {
    assert.equal(metric.accepted_units, 2); assert.equal(metric.first_pass_share, 1);
  }
});
// A boundary session launched at `minutes`, ended two minutes later at `cost` (null: unknown; 'dead': never ended).
const boundary = (lease, minutes, cost = 1) => [event('boundary-launched', { lease, run_id: null, boundary_session_id: `boundary-${lease}`, pid: 999, budget_usd: 1, resumed: false }, minutes),
  ...(cost === 'dead' ? [] : [event('boundary-ended', { lease, cost_usd: cost, last_action: 'wait', next_wake: null }, minutes + 2)])];
const goodput = m => ({ accepted_units_per_hour: m.accepted_units_per_hour, boundary_usd_per_accepted_unit: m.boundary_usd_per_accepted_unit, boundary_coverage: m.boundary_coverage });
test('status metrics carry accepted units per hour and boundary cost per accepted unit, per stage and for the program', () => {
  const c = context();
  c.entries.push(event('program-init', { program: 'fixture-program', file: 'plans/fixture-program/PROGRAM.md', program_sha256: 'p', grant_sha256: 'g', stages: ['stage-0', 'stage-1'] }, -120), event('stage-start', { stage: 'stage-0' }, -120));
  run(c, { ends: [{}, {}], minutes: -100 });
  c.entries.push(...boundary(1, -110, 2), ...boundary(2, -70, 1));
  c.entries.push(event('stage-end', { stage: 'stage-0', units_done: 2, cost_usd: 3, clean: true, report: 'report-stage-0.md' }, -60), event('stage-start', { stage: 'stage-1' }, -60));
  run(c, { stage: 'stage-1', ends: [{}], minutes: -40 });
  c.entries.push(...boundary(3, -30, 0.5));
  let { program, stages } = evaluate(c).metrics;
  // stage-0 ran an hour (stage-start to stage-end) and accepted two units; its two boundaries cost 3.
  assert.deepEqual(goodput(stages['stage-0']), { accepted_units_per_hour: 2, boundary_usd_per_accepted_unit: 1.5, boundary_coverage: { launched: 2, ended: 2, cost_unknown: 0 } });
  assert.deepEqual(stages['stage-0'].window, { start: time(-120), end: time(-60), hours: 1 });
  // stage-1 still runs: its window ends now.
  assert.deepEqual(goodput(stages['stage-1']), { accepted_units_per_hour: 1, boundary_usd_per_accepted_unit: 0.5, boundary_coverage: { launched: 1, ended: 1, cost_unknown: 0 } });
  assert.deepEqual(stages['stage-1'].window, { start: time(-60), end: ts, hours: 1 });
  // the program: program-init to now, two hours, three accepted units, three boundaries.
  assert.deepEqual(goodput(program), { accepted_units_per_hour: 1.5, boundary_usd_per_accepted_unit: 3.5 / 3, boundary_coverage: { launched: 3, ended: 3, cost_unknown: 0 } });
  assert.deepEqual(program.window, { start: time(-120), end: ts, hours: 2 });
  // once stopped, the program window ends at program-stop, not at the last acceptance.
  c.entries.push(event('program-stop', { reason: 'program-complete' }, -10));
  program = evaluate(c).metrics.program;
  assert.ok(Math.abs(program.accepted_units_per_hour - 3 / (110 / 60)) < 1e-9, String(program.accepted_units_per_hour));
  assert.deepEqual(program.window, { start: time(-120), end: time(-10), hours: 110 / 60 });
  // the existing metrics are untouched
  assert.equal(program.accepted_units, 3); assert.equal(stages['stage-0'].cost_per_accepted_unit, 0.05);
});
test('boundary cost per accepted unit is null, never zero, with an unknown cost, a dead boundary or no accepted unit, and coverage says which', () => {
  const unknownCost = started(context()); run(unknownCost, { ends: [{}] });
  unknownCost.entries.push(...boundary(1, -8, null));
  for (const m of [evaluate(unknownCost).metrics.program, evaluate(unknownCost).metrics.stages['stage-0']]) {
    assert.equal(m.boundary_usd_per_accepted_unit, null);
    assert.deepEqual(m.boundary_coverage, { launched: 1, ended: 1, cost_unknown: 1 });
  }
  // the program window opens at program-init (created_at without one): 30 minutes, one accepted unit
  assert.equal(evaluate(unknownCost).metrics.program.accepted_units_per_hour, 2);
  const dead = started(context()); run(dead, { ends: [{}] });
  dead.entries.push(...boundary(1, -8, 'dead'));
  for (const m of [evaluate(dead).metrics.program, evaluate(dead).metrics.stages['stage-0']]) {
    assert.equal(m.boundary_usd_per_accepted_unit, null);
    assert.deepEqual(m.boundary_coverage, { launched: 1, ended: 0, cost_unknown: 0 });
    assert.equal(m.accepted_units_per_hour > 0, true);
  }
  const none = started(context()); run(none);
  none.entries.push(...boundary(1, -8, 1));
  for (const m of [evaluate(none).metrics.program, evaluate(none).metrics.stages['stage-0']]) {
    assert.equal(m.accepted_units, 0);
    assert.equal(m.accepted_units_per_hour, null); assert.equal(m.boundary_usd_per_accepted_unit, null);
    assert.deepEqual(m.boundary_coverage, { launched: 1, ended: 1, cost_unknown: 0 });
  }
  // a stage that has not started has no window: both null, nothing covered
  assert.deepEqual(goodput(evaluate(none).metrics.stages['stage-1']), { accepted_units_per_hour: null, boundary_usd_per_accepted_unit: null, boundary_coverage: { launched: 0, ended: 0, cost_unknown: 0 } });
  assert.deepEqual(evaluate(none).metrics.stages['stage-1'].window, { start: null, end: null, hours: null });
});

test("unit acceptance fills a closed task's actuals: first pass from unit-accepted and the run's test-failure health", t => {
  const base = mkdtempSync(path.join(tmpdir(), 'orbit-actuals-')); t.after(() => rmSync(base, { recursive: true, force: true }));
  const runs = path.join(base, 'runs'), programs = path.join(base, 'programs');
  const lines = (file, entries) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, entries.map(e => `${JSON.stringify(e)}\n`).join('')); };
  const member = (id, unit, { ci_attempts } = {}) => {
    mkdirSync(path.join(runs, id), { recursive: true });
    writeFileSync(path.join(runs, id, 'run.json'), JSON.stringify({ run_id: id, program: 'fixture-program', plan_snapshot: { engine: { provider: 'claude', model: 'claude-test' } } }));
    lines(path.join(runs, id, 'log.jsonl'), [
      event('unit-start', { unit, plan_unit: `u${unit}`, session_id: 'agent' }, -30),
      event('unit-end', { unit, pr: 40 + unit, merge_sha: null, closed: [], routed: [], cost_usd: 1.5, session_id: 'agent', ...(ci_attempts ? { ci_attempts } : {}) }, -10),
    ]);
  };
  const started = (id, lane) => event('run-started', { stage: 'stage-0', lane, run_id: id, attempt: randomUUID(), plan: 'p', first_unit: 1, supervisor_pid: 1, supervisor_session_id: 's' });
  const accepted = (id, unit, ci) => event('unit-accepted', { run_id: id, unit, pr: 40 + unit, merge_sha: 'm', ci });
  const failed = (run_id, lane, unit) => event('health', { code: 'test-failure', response: 'retry', count: 1, stage: 'stage-0', lane, first_unit: unit, run_id });
  for (const id of ['run-a', 'run-b', 'run-c', 'run-d']) member(id, 1);
  member('run-e', 2, { ci_attempts: 3 });
  lines(path.join(programs, 'fixture-program', 'log.jsonl'), [
    ...['run-a', 'run-b', 'run-c', 'run-d', 'run-e'].map((id, lane) => started(id, lane)),
    failed('run-b', 1, 1), failed('run-old', 0, 2),
    { ...accepted('run-a', 1, 'success'), ci_attempts: 1 }, accepted('run-b', 1, 'success'), { ...accepted('run-c', 1, 'unknown'), ci_attempts: 2 }, accepted('run-e', 2, 'success'),
  ]);
  const of = (run, unit) => actualsOf({ runs, programs, run, unit, now: at });
  // landed green with no failed round: first pass; the rest of the unit as the run log has it
  assert.deepEqual(of('run-a', 1), { run: 'run-a', unit: 1, model: 'claude-test', harness: 'claude', pr: 41, cost_usd: 1.5, cycle_minutes: 20, ci_attempts: 1, first_pass: true, outcome: 'accepted', refusals: 0, intake_rejections: 0 },
    'the harness from the plan snapshot, accepted by the program, which refused nothing');
  // a test-failure for this run at this unit: not first pass
  assert.equal(of('run-b', 1).first_pass, false);
  // Recorded attempts can establish a failed first pass even when the rollup is unknown.
  assert.deepEqual([of('run-c', 1).ci_attempts, of('run-c', 1).first_pass], [2, false]);
  assert.equal('first_pass' in of('run-d', 1), false);
  // three CI attempts is not a first pass, whatever the rollup said at the end
  assert.deepEqual([of('run-e', 2).ci_attempts, of('run-e', 2).first_pass], [3, false]);
});

for (const { name, run, unit, health, attempts = 1, want } of [
  { name: 'failed unit before the restart position', run: 'run-failed', unit: 2, health: { run_id: 'run-failed', first_unit: 3 }, want: false },
  { name: 'restart unit in the successor run had no failure', run: 'run-restart', unit: 3, health: { run_id: 'run-failed', first_unit: 3 }, want: true },
  { name: 'earlier run on the same lane does not clear first pass', run: 'run-current', unit: 2, health: { run_id: 'run-old', first_unit: 2 }, want: true },
  { name: 'earlier successful unit of the failed run stays first pass', run: 'run-failed', unit: 1, health: { run_id: 'run-failed', first_unit: 3 }, want: true },
  { name: 'health naming the failed unit still clears first pass', run: 'run-failed', unit: 2, health: { run_id: 'run-failed', first_unit: 2 }, want: false },
  { name: 'unrelated health does not clear first pass', run: 'run-current', unit: 2, health: { run_id: 'run-current', first_unit: 3, code: 'budget' }, want: true },
  { name: 'one attempt without health stays first pass', run: 'run-current', unit: 2, want: true },
  { name: 'multiple attempts without health are not first pass', run: 'run-current', unit: 2, attempts: 2, want: false },
]) test(`actualsOf first_pass: ${name}`, t => {
  const base = mkdtempSync(path.join(tmpdir(), 'orbit-actuals-health-')); t.after(() => rmSync(base, { recursive: true, force: true }));
  const runs = path.join(base, 'runs'), programs = path.join(base, 'programs');
  const lines = (file, entries) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, entries.map(e => `${JSON.stringify(e)}\n`).join('')); };
  mkdirSync(path.join(runs, run), { recursive: true });
  writeFileSync(path.join(runs, run, 'run.json'), JSON.stringify({ run_id: run, program: 'fixture-program' }));
  const ended = n => [
    event('unit-start', { unit: n, plan_unit: `u${n}`, session_id: `agent-${n}` }, -30),
    event('unit-end', { unit: n, pr: 40 + n, merge_sha: 'm', closed: [], routed: [], cost_usd: null, ci_attempts: n === unit ? attempts : 1, session_id: `agent-${n}` }, -10),
  ];
  lines(path.join(runs, run, 'log.jsonl'), run === 'run-restart' ? ended(3) : [...ended(1), ...ended(2)]);
  lines(path.join(programs, 'fixture-program', 'log.jsonl'), [
    event('run-started', { stage: 'stage-0', lane: 0, run_id: run, first_unit: run === 'run-restart' ? 3 : 1 }),
    ...(health ? [event('health', { code: 'test-failure', response: 'retry', count: 1, stage: 'stage-0', lane: 0, ...health })] : []),
  ]);
  assert.deepEqual(actualsOf({ runs, programs, run, unit, now: at }), {
    run, unit, pr: 40 + unit, cycle_minutes: 20, ci_attempts: attempts, first_pass: want, outcome: 'accepted', refusals: 0, intake_rejections: 0,
  });
});
test('status metrics count questions and answers by via and outcome', () => {
  const zero = { questions: 0, answered: 0, failed: 0, timed_out: 0, open: 0, answers: 0, answers_by_via: { 'run-dir': 0, resume: 0 }, answers_by_outcome: { answered: 0, 'no-transcript': 0, 'hook-failed': 0, 'budget-exhausted': 0, late: 0, unavailable: 0 } };
  const c = context({ siblings: 2 }), live = run(c), resumed = run(c, { lane: 1 }), expired = run(c, { stage: 'stage-1' });
  assert.deepEqual(evaluate(c).metrics.program.messages, zero);
  live.entries.push(event('question', { id: 'q-live', to: 'supervisor', unit: null, timeout_minutes: 30 }, -8), event('answer', { question_id: 'q-live', via: 'run-dir', outcome: 'answered', unit: null }, -7));
  resumed.entries.push(event('question', { id: 'q-resume', to: 'agent', unit: 1, timeout_minutes: 30 }, -8), event('answer', { question_id: 'q-resume', via: 'resume', outcome: 'answered', unit: 1, cost_usd: 0.1 }, -6));
  expired.entries.push(event('question', { id: 'q-expired', to: 'supervisor', unit: null, timeout_minutes: 1 }, -8), event('answer', { question_id: 'q-expired', via: 'run-dir', outcome: 'late', unit: null }, -2));
  const { program, stages } = evaluate(c).metrics;
  assert.deepEqual(program.messages, { ...zero, questions: 3, answered: 2, timed_out: 1, answers: 3, answers_by_via: { 'run-dir': 2, resume: 1 }, answers_by_outcome: { ...zero.answers_by_outcome, answered: 2, late: 1 } });
  assert.equal(stages['stage-0'].messages.answered, 2); assert.equal(stages['stage-1'].messages.timed_out, 1);
  resumed.entries.push(event('question', { id: 'q-failed', to: 'agent', unit: 1, timeout_minutes: 30 }, -1), event('answer', { question_id: 'q-failed', via: 'resume', outcome: 'no-transcript', unit: 1, cost_usd: null }, 0));
  live.entries.push(event('question', { id: 'q-open', to: 'supervisor', unit: null, timeout_minutes: 30 }, -1));
  const m = evaluate(c).metrics.program.messages;
  assert.equal(m.failed, 1); assert.equal(m.open, 1); assert.equal(m.questions, 5); assert.equal(m.answers_by_outcome['no-transcript'], 1);
});

const sample = type => {
  if (type.startsWith('enum(')) return type.slice(5, -1).split('|')[0];
  if (type.endsWith('|null')) return null;
  return ({ string: 'fixture', uuid: '00000000-0000-4000-8000-000000000000', number: 1, count: 0, int: 1, 'positive-int': 1, bool: true, strings: ['fixture'], ints: [1], task: 'T-000000000001', tasks: ['T-000000000001'], object: {}, time: ts, 'map(string→int)': { stage: 1 }, 'map(string→string)': { stage: 'replacement' } })[type];
};
for (const [name, spec] of Object.entries(PROGRAM_EVENTS)) test(`event contract: ${name} accepts required fields and rejects each missing field`, () => {
  const e = event(name, Object.fromEntries(Object.entries(spec.required).map(([k, t]) => [k, sample(t)])));
  assert.deepEqual(validateProgramEvent(e), [], JSON.stringify(e));
  for (const key of Object.keys(spec.required)) { const bad = { ...e }; delete bad[key]; assert.ok(validateProgramEvent(bad).some(e => e.includes(key)), key); }
});
test('forecast event accepts legacy records and validates optional observed overhead, interval and samples', () => {
  const base = event('forecast', { stage: 'engine', remaining_usd: 10, forecast_usd: 12, open_units: 2,
    cost_per_accepted_unit: 6, held_id: randomUUID() });
  assert.deepEqual(validateProgramEvent(base), []);
  assert.deepEqual(validateProgramEvent({ ...base, overhead_usd: 1, interval: { low: 3, high: 8 }, samples: 5 }), []);
  assert.deepEqual(validateProgramEvent({ ...base, overhead_usd: null, interval: null }), []);
  for (const fields of [{ overhead_usd: '1' }, { overhead_usd: -1 }, { samples: -1 }, { samples: 1.5 },
    { interval: [] }, { interval: { low: 2 } }, { interval: { low: -1, high: 2 } }, { interval: { low: 3, high: 2 } }]) {
    assert.ok(validateProgramEvent({ ...base, ...fields }).length, JSON.stringify(fields));
  }
});
test('shared validator supports typed maps, enums, uuid, objects, positive integers and conditional fields', () => {
  for (const [value, type] of [[[], 'object'], ['x', 'uuid'], [0, 'positive-int'], [{ a: 1.1 }, 'map(string→int)'], [{ a: 2 }, 'map(string→string)'], ['three', 'enum(one|two)']]) assert.equal(typeOk(value, type), false);
  const events = { answer: { required: { via: 'enum(resume|run-dir)' }, when: [{ is: { via: 'resume' }, required: { cost_usd: 'number|null' } }] } };
  assert.deepEqual(validateEvent(event('answer', { via: 'run-dir' }), { events }), []);
  assert.match(validateEvent(event('answer', { via: 'resume' }), { events }).join(), /cost_usd/);
  assert.deepEqual(validateEvent(event('answer', { via: 'resume', cost_usd: null }), { events }), []);
  assert.deepEqual(validateProgramEvent(event('extension', {})), []);
  for (const e of [{}, [], null]) assert.ok(validateProgramEvent(e).length);
});

// Real state/CLI tests use the fixture checkout and a private HOME, never the operator's state.
test('init, status, next, log and stop CLI work in a scratch repository', async t => {
  const p = project(t); const init = p.cli('init', p.file); assert.equal(init.status, 0, init.stderr);
  const state = JSON.parse(init.stdout); assert.equal(state.session_id, null); assert.equal(state.boundary, null); assert.equal(state.waiter, null); assert.equal(state.stopping, null); assert.equal(state.terminal, null); assert.equal('lane_limit' in state, false);
  assert.equal(p.cli('init', p.file).status, 1);
  assert.equal(p.cli('log', 'fixture-program', 'stage-start', '--json', '{"stage":"engine"}').status, 0);
  assert.equal(p.cli('log', 'fixture-program', 'stage-start', '--json', '{}').status, 1);
  const before = Object.fromEntries(readdirSync(p.dir).map(f => [f, readFileSync(path.join(p.dir, f), 'utf8')]));
  const status = await queryProgram('fixture-program', p.opts); assert.equal(status.decision.action, 'start');
  assert.deepEqual(Object.fromEntries(readdirSync(p.dir).map(f => [f, readFileSync(path.join(p.dir, f), 'utf8')])), before);
  const n = await queryProgram('fixture-program', { ...p.opts, write: true }); assert.equal(n.action, 'start');
  assert.equal(readLog(p.dir).at(-1).event, 'admission');
  const stop = p.cli('stop', 'fixture-program'); assert.equal(stop.status, 0, stop.stderr); assert.equal(JSON.parse(stop.stdout).terminal.reason, 'operator');
  p.cli('stop', 'fixture-program'); assert.equal(readLog(p.dir).filter(e => e.event === 'program-stop').length, 1);
  assert.equal(p.cli('status').status, 2); assert.equal(p.cli('next', '../bad').status, 1); assert.equal(p.cli('status', 'fixture-program', '--wat').status, 2);
});
test('status carries each unit\'s task titles and dependencies from the backlog records', async t => {
  const f = await programFixture(t);
  f.edit(s => s.snapshot.stages[0].lanes[0].plan_snapshot.units.forEach((u, i) => { u.scope.tasks = [`EN-${i + 1}A`, `EN-${i + 1}B`]; }));
  const records = [{ id: 'EN-1A', title: 'First', status: 'DONE' }, { id: 'EN-1B', title: ' ', depends_on: [] },
    { id: 'EN-2A', title: 'Second', depends_on: ['EN-1A', 'OUT-9'] }, { id: 'EN-2B', depends_on: 'EN-1B' }];
  const [first, second] = (await queryProgram(f.id, { ...f.opts, records })).lanes[0].units;
  assert.deepEqual([first.task_titles, first.task_depends], [{ 'EN-1A': 'First' }, {}]);
  assert.deepEqual([second.task_titles, second.task_depends], [{ 'EN-2A': 'Second' }, { 'EN-2A': ['EN-1A', 'OUT-9'] }], 'a malformed depends_on is no edge');
});
test('init requires a landed nonempty grant and refuses every other nonterminal state', async t => {
  const p = project(t); rmSync(path.join(p.root, 'plans/fixture-program/authorisation.md'));
  await assert.rejects(initProgram(p.file, p.opts), /ENOENT|authorisation/);
  p.git('restore', 'plans/fixture-program/authorisation.md');
  await initProgram(p.file, p.opts);
  const other = path.join(p.root, 'programs', 'other'); mkdirSync(other); writeFileSync(path.join(other, 'program.json'), JSON.stringify({ terminal: null }));
  stopProgram('fixture-program', p.opts); await assert.rejects(initProgram(p.file, p.opts), /already active: other/);
});
test('stop with a dead lease and no waiter drains in code', async t => {
  const f = await programFixture(t), r = f.member(), dead = 2147483647;
  f.log('run-started', { attempt: randomUUID(), stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1, plan: r.ctx().run.plan, supervisor_pid: dead, supervisor_session_id: 'super' });
  r.append('supervisor-start', { session_id: 'super', first_unit: 1 });
  f.log('boundary-launched', { lease: 1, run_id: null, boundary_session_id: 'boundary', pid: dead, budget_usd: 1, resumed: false });
  f.edit(s => { s.boundary = { lease: 1, session_id: 'boundary', pid: dead, since: new Date(f.opts.at).toISOString() }; });
  assert.equal(f.state().waiter, null);
  const stop = f.cli(['stop', f.id]); assert.equal(stop.status, 0, stop.stderr);
  const state = JSON.parse(stop.stdout);
  assert.equal(state.stopping.reason, 'operator'); assert.equal(state.terminal?.reason, 'operator');
  assert.equal(r.ctx().entries.find(e => e.event === 'supervisor-stop')?.reason, 'launch-failed: supervisor-exited');
  assert.equal(f.entries().filter(e => e.event === 'run-ended').length, 1);
  assert.equal(f.entries().filter(e => e.event === 'program-stop').length, 1);
  const status = f.cli(['status', f.id]); assert.equal(status.status, 0, status.stderr);
  assert.equal(JSON.parse(status.stdout).boundary_alive, false);
  assert.equal(f.state().waiter, null);
  assert.equal(f.cli(['stop', f.id]).status, 0);
  assert.equal(f.entries().filter(e => e.event === 'program-stop').length, 1);
});
for (const survivor of ['supervisor', 'worker']) test(`stop re-arms a dead lease while its ${survivor} drains`, async t => {
  const f = await programFixture(t), r = liveMember(f);
  if (survivor === 'worker') {
    f.alive.delete(1234);
    r.append('agent-launched', { session_id: 'agent', unit: 1, pid: 4321, budget_usd: 1 }); f.alive.add(4321);
  }
  f.edit(s => { s.boundary = { lease: 1, session_id: 'boundary', pid: 9999, since: new Date(f.opts.at).toISOString() }; });
  const state = stopProgram(f.id, f.opts);
  assert.equal(state.terminal, null); assert.ok(f.alive.has(state.waiter?.pid));
  assert.equal(f.entries().some(e => e.event === 'run-ended'), false);
  const waiter = f.state().waiter;
  stopProgram(f.id, f.opts); assert.deepEqual(f.state().waiter, waiter, 'repeated stop keeps the live waiter');
  f.alive.delete(survivor === 'worker' ? 4321 : 1234);
  const result = await wakeProgram(f.id, { ...f.opts, at: Date.parse(waiter.at), fire: waiter.generation });
  assert.equal(result.action, 'end'); assert.equal(f.state().terminal.reason, 'operator');
  assert.equal(f.state().waiter, null); assert.equal(f.launches.length, 0);
  assert.equal(f.entries().filter(e => e.event === 'run-ended').length, 1);
});
test('stop refuses a malformed member log without declaring the program drained', async t => {
  const f = await programFixture(t), r = liveMember(f);
  writeFileSync(path.join(r.dir, 'log.jsonl'), '{bad json}\n');
  const stop = f.cli(['stop', f.id]);
  assert.equal(stop.status, 1); assert.match(stop.stderr, /invalid run log JSON/);
  assert.equal(f.state().terminal, null);
  assert.equal(f.entries().some(e => e.event === 'program-stop'), false);
});
test('stop preserves a live boundary lease and repairs a dead waiter during drain', async t => {
  const f = await programFixture(t); liveMember(f);
  const lease = { lease: 2, session_id: 'boundary', pid: 9876, since: new Date(f.opts.at).toISOString() };
  f.alive.add(9876);
  f.edit(s => { s.boundary = lease; s.waiter = { pid: 9999, at: new Date(f.opts.at).toISOString(), generation: 1 }; s.waiter_generation = 1; });
  const state = stopProgram(f.id, f.opts);
  assert.equal(state.terminal, null); assert.deepEqual(state.boundary, lease);
  assert.ok(f.alive.has(state.waiter.pid)); assert.equal(state.waiter.generation, 2);
  assert.equal((await queryProgram(f.id, f.opts)).boundary_alive, true);
  assert.equal(f.launches.length, 0);
  assert.equal(f.entries().some(e => e.event === 'boundary-ended'), false);
  const waiter = state.waiter;
  const waiting = await wakeProgram(f.id, { ...f.opts, at: Date.parse(waiter.at), fire: waiter.generation });
  assert.equal(waiting.action, 'leased'); assert.deepEqual(f.state().boundary, lease);
  const rearmed = f.state().waiter;
  assert.ok(f.alive.has(rearmed?.pid), 'a leased boundary cannot consume the drain wake');
  f.alive.delete(9876); f.alive.delete(1234);
  assert.equal((await wakeProgram(f.id, { ...f.opts, at: Date.parse(rearmed.at), fire: rearmed.generation })).action, 'end');
  assert.equal(f.state().terminal.reason, 'operator'); assert.equal(f.state().waiter, null);
});
// Every file under a fixture root, by path, with its content's digest: a status query must leave it unchanged.
const treeDigest = (root, dir = root, out = {}) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) treeDigest(root, file, out); else out[path.relative(root, file)] = createHash('sha256').update(readFileSync(file)).digest('hex');
  }
  return out;
};
test('program status leaves an expired HOLD and the fixture tree unchanged; active and malformed HOLDs still hold; execution still removes an expired one', async t => {
  const p = await programFixture(t), hold = path.join(p.runRoot, 'HOLD');
  const expired = JSON.stringify({ until: new Date(Date.now() - 60_000).toISOString(), reason: 'old reset', run_id: 'other' });
  for (const [text, held] of [[expired, false], [JSON.stringify({ until: null, reason: 'spend cap', run_id: 'other' }), true], ['{half', true]]) {
    writeFileSync(hold, text);
    const before = treeDigest(p.root);
    const result = p.cli(['status', p.id, '--json']);
    assert.equal(result.status, 0, result.stderr);
    const { decision } = JSON.parse(result.stdout);
    assert.equal('hold_until' in decision, held, JSON.stringify(decision));
    assert.equal(existsSync(hold) && readFileSync(hold, 'utf8'), text, 'program status leaves HOLD in place');
    assert.deepEqual(treeDigest(p.root), before, `program status writes nothing over ${text}`);
  }
  writeFileSync(hold, expired);
  assert.equal(loadProgram(p.id, { dir: p.dir, runRoot: p.runRoot }).hold, null);
  assert.equal(existsSync(hold), false, 'the execution reader keeps its expired-hold cleanup');
});
test('program status reports boundary liveness for the current unsettled lease', async t => {
  const f = await programFixture(t);
  assert.equal((await queryProgram(f.id, f.opts)).boundary_alive, false);
  f.edit(s => { s.boundary = { lease: 2, session_id: 'boundary', pid: 9876, since: new Date(f.opts.at).toISOString() }; });
  assert.equal((await queryProgram(f.id, f.opts)).boundary_alive, false);
  f.alive.add(9876);
  f.log('boundary-ended', { lease: 1, cost_usd: 0, last_action: 'wait', next_wake: null });
  assert.equal((await queryProgram(f.id, f.opts)).boundary_alive, true, 'an older settlement does not end the current lease');
  f.log('boundary-ended', { lease: 2, cost_usd: 0, last_action: 'wait', next_wake: null });
  assert.equal((await queryProgram(f.id, f.opts)).boundary_alive, false);
});
test('readLog tolerates only a partial tail; query uses hand-written member logs', async t => {
  const p = project(t); await initProgram(p.file, p.opts);
  logProgram('fixture-program', 'stage-start', { stage: 'engine' }, p.opts);
  const rd = path.join(p.opts.runRoot, 'fixture-run'); mkdirSync(rd, { recursive: true });
  writeFileSync(path.join(rd, 'run.json'), JSON.stringify({ program: 'fixture-program', plan: 'plans/two-unit/PLAN.md' }));
  writeFileSync(path.join(rd, 'log.jsonl'), JSON.stringify(event('unit-end', { unit: 1, pr: 12, merge_sha: null })) + '\n{"event":');
  assert.equal((await queryProgram('fixture-program', p.opts)).decision.pending[0].pr, 12);
  writeFileSync(path.join(rd, 'log.jsonl'), '{bad}\n{}\n');
  assert.throws(() => loadProgram('fixture-program', p.opts), /invalid run log/);
});
test('rebase lands unstarted stage changes once and carries attempt counters', async t => {
  const p = project(t); await initProgram(p.file, p.opts); const attempt = p.attempt();
  p.change(x => { x.stages[1].title = 'Changed boundary plan'; });
  const r = await rebaseProgram('fixture-program', attempt, p.opts); assert.equal(r.changed, true);
  assert.equal((await rebaseProgram('fixture-program', attempt, p.opts)).changed, false);
  const log = readLog(p.dir), landed = log.filter(e => e.event === 'replan' && e.outcome === 'landed'); assert.equal(landed.length, 1); assert.equal(landed[0].cycles.briefs, 1);
  for (const field of ['inputs_sha256', 'grant_sha256', 'program_sha256']) assert.match(landed[0][field], /^[0-9a-f]{64}$/);
});
for (const [label, mutate, setup, pattern] of [
  ['started stage changed', p => { p.stages[0].title = 'Changed'; }, p => logProgram('fixture-program', 'stage-start', { stage: 'engine' }, p.opts), /frozen/],
  ['renamed unstarted stage', p => { p.stages[1].id = 'renamed'; }, () => {}, /renamed without replaces/],
  ['widened budget', p => { p.limits.budget_usd++; }, () => {}, /widened/],
  ['lowered cooldown', p => { p.limits.replan_cooldown_units = 0; }, () => {}, /widened/],
]) test(`rebase refuses ${label}`, async t => {
  const p = project(t); await initProgram(p.file, p.opts); setup(p); const attempt = p.attempt();
  const before = readFileSync(path.join(p.dir, 'program.json'), 'utf8'); p.change(mutate);
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), pattern);
  assert.equal(readFileSync(path.join(p.dir, 'program.json'), 'utf8'), before);
});
test('failed attempts exhaust cap; a different uuid cannot bypass it', async t => {
  const p = project(t); await initProgram(p.file, p.opts); const attempt = p.attempt();
  logProgram('fixture-program', 'replan', { attempt, reason: 'tasks-left', outcome: 'failed', stages: ['briefs'], cycles: { briefs: 1 } }, p.opts);
  assert.throws(() => p.attempt(), /cycles-exhausted/);
  p.change(x => { x.stages[1].title = 'Changed'; });
  await assert.rejects(rebaseProgram('fixture-program', randomUUID(), p.opts), /recorded replan attempt/);
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /already finished/);
});
test('a busy state lock is reported, never stolen', async t => {
  const p = project(t); await initProgram(p.file, p.opts); mkdirSync(path.join(p.dir, 'lock'));
  assert.throws(() => logProgram('fixture-program', 'stage-start', { stage: 'engine' }, p.opts), /state lock busy/);
  assert.equal(existsSync(path.join(p.dir, 'lock')), true);
});
test('state directory rejects traversal', () => { for (const id of ['../x', '.', '/tmp/x']) assert.throws(() => programDir(id, '/tmp/programs')); });


test('stage-end with a report file copies the report into the state dir and logs it', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  const text = '# Engine stage\nCompleted the stage; CI passed.\n';
  writeFileSync(path.join(w.worktree, 'stage report.md'), text);
  const result = spawnExited(process.execPath, [path.join(import.meta.dirname, '../chain/program.mjs'),
    'log', f.id, 'stage-end', '--json', JSON.stringify({ stage: 'engine', units_done: 2, cost_usd: 1.5, clean: true }),
    '--report-file', 'stage report.md'], { cwd: w.worktree, env: f.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const entry = JSON.parse(result.stdout);
  assert.equal(entry.report, 'report-engine.md');
  assert.equal(entry.stage, 'engine'); assert.equal(entry.units_done, 2);
  assert.deepEqual(f.entries().at(-1), entry);
  assert.equal(readFileSync(path.join(f.dir, 'report-engine.md'), 'utf8'), text);
  assert.equal(readFileSync(path.join(w.worktree, 'stage report.md'), 'utf8'), text);
});

test('stage-end with a missing report file logs nothing', async t => {
  const f = await programFixture(t), before = f.entries();
  const result = f.cli(['log', f.id, 'stage-end', '--json', JSON.stringify({ stage: 'engine', units_done: 0, cost_usd: 0, clean: true }),
    '--report-file', 'missing-report.md']);
  assert.equal(result.status, 1); assert.match(result.stderr, /ENOENT.*missing-report\.md/);
  assert.deepEqual(f.entries(), before);
  assert.equal(existsSync(path.join(f.dir, 'report-engine.md')), false);
});

for (const [name, event, fields, source, error] of [
  ['empty report', 'stage-end', {}, '', /report file.*empty/],
  ['blank report', 'stage-end', {}, ' \n\t', /report file.*empty/],
  ['another event', 'stage-start', {}, '# Report\n', /--report-file.*stage-end/],
  ['conflicting report name', 'stage-end', { report: 'elsewhere.md' }, '# Report\n', /report.*report-engine\.md/],
  ['unknown stage', 'stage-end', { stage: 'unknown' }, '# Report\n', /unknown stage/],
  ['invalid event fields', 'stage-end', { clean: 'yes' }, '# Report\n', /clean/],
]) test(`stage-end report file refuses ${name} without changing reports or the log`, async t => {
  const f = await programFixture(t), before = f.entries();
  writeFileSync(path.join(f.root, 'source.md'), source);
  writeFileSync(path.join(f.dir, 'report-engine.md'), 'Previous report\n');
  const result = f.cli(['log', f.id, event, '--json', JSON.stringify({ stage: 'engine', units_done: 0, cost_usd: 0, clean: true, ...fields }),
    '--report-file', 'source.md']);
  assert.equal(result.status, 1); assert.match(result.stderr, error);
  assert.deepEqual(f.entries(), before);
  assert.equal(readFileSync(path.join(f.dir, 'report-engine.md'), 'utf8'), 'Previous report\n');
  assert.equal(existsSync(path.join(f.dir, 'report-unknown.md')), false);
});

test('stage-end report file respects the state lock and registered session', async t => {
  const f = await programFixture(t), before = f.entries();
  writeFileSync(path.join(f.root, 'source.md'), '# Report\n');
  const args = ['log', f.id, 'stage-end', '--json', JSON.stringify({ stage: 'engine', units_done: 0, cost_usd: 0, clean: true }),
    '--report-file', 'source.md'];
  mkdirSync(path.join(f.dir, 'lock'));
  const busy = f.cli(args); assert.equal(busy.status, 1); assert.match(busy.stderr, /state lock busy/);
  assert.equal(existsSync(path.join(f.dir, 'report-engine.md')), false); assert.deepEqual(f.entries(), before);
  rmSync(path.join(f.dir, 'lock'), { recursive: true });
  f.edit(s => { s.session_id = 'registered'; });
  const stale = f.cli([...args, '--session', 'stale']);
  assert.equal(stale.status, 1); assert.match(stale.stderr, /not the registered program session/);
  assert.equal(existsSync(path.join(f.dir, 'report-engine.md')), false); assert.deepEqual(f.entries(), before);
});

test('stage-end report file requires an option value and logs nothing on a failed copy', async t => {
  const f = await programFixture(t), before = f.entries();
  const args = ['log', f.id, 'stage-end', '--json', JSON.stringify({ stage: 'engine', units_done: 0, cost_usd: 0, clean: true }), '--report-file'];
  const missing = f.cli(args); assert.equal(missing.status, 2); assert.match(missing.stderr, /missing value: --report-file/);
  writeFileSync(path.join(f.root, 'source.md'), '# Report\n');
  mkdirSync(path.join(f.dir, 'report-engine.md'));
  const failed = f.cli([...args, 'source.md']); assert.equal(failed.status, 1);
  assert.deepEqual(f.entries(), before);
});

test('program report preserves status metrics and stage reports in the boundary worktree before settlement', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  const r = f.member();
  r.append('agent-launched', { unit: 1, pid: 999999, budget_usd: 2 });
  r.append('unit-start', { unit: 1, ts: new Date(f.opts.at - 60000).toISOString() });
  r.append('unit-end', { unit: 1, pr: 41, merge_sha: 'merged', closed: [], routed: [], found: [], cost_usd: 1.5,
    usage: { input: 10, cache_creation: 10, cache_read: 80, output: 5 } });
  r.append('handover-ready', { unit: 1, next_unit: 2 });
  f.log('unit-accepted', { run_id: r.runId, unit: 1, pr: 41, merge_sha: 'merged', ci: 'success' });
  for (const stage of ['engine', 'briefs']) {
    const reportFile = path.join(w.worktree, `report-${stage}.md`);
    writeFileSync(reportFile, `# ${stage}\nPR #41; CI passed; found: none.\n`);
    const logged = f.cli(['log', f.id, 'stage-end', '--json', JSON.stringify({ stage, units_done: 0, cost_usd: 0, clean: true, report: `report-${stage}.md` }),
      '--report-file', reportFile]);
    assert.equal(logged.status, 0, logged.stderr);
  }
  // Match boundaryProgram: lease and launch share the clock captured before spawn.
  // Dating the launch after readiness can misidentify this live child as an older pid.
  const since = new Date(Date.now()).toISOString();
  const reporter = spawn(process.execPath, ['-e', "process.stdin.resume(); process.stdout.write('ready\\n');", 'reporter-boundary'],
    { env: f.env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = once(reporter, 'close');
  t.after(async () => { reporter.kill(); await closed; });
  const [ready] = await once(reporter.stdout, 'data');
  assert.equal(String(ready), 'ready\n');
  appendProgramEvent(f.context(), 'boundary-launched', { lease: 1, run_id: null, boundary_session_id: 'reporter', pid: reporter.pid, budget_usd: 1, resumed: false }, null, since);
  f.edit(s => { s.boundary = { lease: 1, session_id: 'reporter', pid: reporter.pid, since }; });
  const before = { state: f.state(), entries: f.entries() };
  const status = JSON.parse(f.cli(['status', f.id, '--json']).stdout);
  assert.equal(status.decision.action, 'end'); assert.equal(f.state().terminal, null);
  const result = w.cli(); assert.equal(result.status, 0, result.stderr);
  const report = readFileSync(w.report, 'utf8');
  const saved = JSON.parse(report.match(/```json\n([\s\S]*?)\n```/)[1]);
  // The program has not stopped, so its goodput window ends at each reading; the ended stages' windows are fixed.
  const running = m => ({ ...m, program: { ...m.program, window: { ...m.program.window, end: 'now', hours: 'running' }, accepted_units_per_hour: 'running' } });
  assert.deepEqual(running(saved.metrics), running(status.metrics)); assert.deepEqual(saved.budget, status.budget);
  assert.equal(saved.metrics.program.window.start, status.metrics.program.window.start); assert.ok(saved.metrics.program.accepted_units_per_hour > 0);
  assert.deepEqual(saved.metrics.program.boundary_coverage, { launched: 1, ended: 0, cost_unknown: 0 }); assert.equal(saved.metrics.program.boundary_usd_per_accepted_unit, null);
  assert.equal(saved.program, f.id); assert.equal(saved.decision.reason, 'program-complete');
  assert.equal(saved.metrics.program.accepted_units, 1); assert.equal(saved.metrics.program.cache_rate, 0.8);
  assert.equal(saved.metrics.program.first_pass_share, 1); assert.equal(saved.metrics.program.cost_per_accepted_unit, 1.5);
  assert.equal(saved.metrics.program.cycle_time[0].seconds, 60);
  assert.equal(saved.budget.outstanding, 1); assert.equal(saved.boundary.session_id, 'reporter');
  assert.equal(saved.boundary_alive, true); assert.equal(status.boundary_alive, true);
  assert.equal(saved.budget.settled, 1.5); assert.equal(saved.budget.cost_unknown, false);
  assert.deepEqual(saved.budget.invocations.find(i => i.kind === 'boundary'),
    { kind: 'boundary', id: 1, stage: null, settled: false, cost_usd: 1, cost_unknown: false });
  assert.deepEqual({ state: f.state(), entries: f.entries() }, before, 'status and report leave the boundary unsettled');
  for (const stage of ['engine', 'briefs']) {
    const file = `report-${stage}.md`;
    const exported = readFileSync(path.join(path.dirname(w.report), file), 'utf8');
    assert.ok(exported.startsWith(`# ${stage}\nPR #41; CI passed; found: none.\n`));
    assert.equal(exported.includes('## Intake'), stage === 'briefs');
    assert.ok(report.includes(`](${file})`));
  }
  assert.equal(existsSync(path.join(f.root, 'plans/fixture-program/REPORT.md')), false);
  assert.equal(f.state().terminal, null, 'export does not settle the boundary');
  f.git('-C', w.worktree, 'add', 'plans/fixture-program/REPORT.md', 'plans/fixture-program/report-engine.md', 'plans/fixture-program/report-briefs.md');
  f.git('-C', w.worktree, 'commit', '-m', 'Record program outcome');
  rmSync(path.join(f.root, '.orbit'), { recursive: true, force: true });
  assert.match(f.git('show', 'program-records:plans/fixture-program/REPORT.md'), /"metrics"/);
  assert.match(f.git('show', 'program-records:plans/fixture-program/report-engine.md'), /PR #41/);
});

test('program report makes nested local paths portable without changing live status or state', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  const trees = path.join(f.home, 'Users', 'report-author', 'worktrees');
  const configFile = path.join(f.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.paths = { ...config.paths, worktrees: trees };
  writeFileSync(configFile, JSON.stringify(config));
  const boundary = path.join(trees, 'program-fixture-boundary');
  const held = f.root;
  f.edit(s => {
    s.boundary = { lease: 1, session_id: 'reporter', pid: 999999, since: new Date(f.opts.at).toISOString(), worktree: boundary };
    s.worktree_wait = { worktree: held, pid: 999999, held_since: new Date(f.opts.at).toISOString() };
    s.snapshot.stages[0].lanes[0].plan_snapshot.workspace.worktree = path.join(w.worktree, 'unit-{unit}');
    s.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.paths = [path.join(f.root, 'src/**'), 'docs/**'];
    s.snapshot.stages[1].lanes[0].plan_snapshot.workspace.worktree = path.join(f.root + '-other', 'unit-{unit}');
  });
  stopProgram(f.id, f.opts);
  const before = readFileSync(path.join(f.dir, 'program.json'), 'utf8');
  const events = readFileSync(path.join(f.dir, 'log.jsonl'), 'utf8');
  const result = w.cli(); assert.equal(result.status, 0, result.stderr);
  const report = readFileSync(w.report, 'utf8');
  assert.equal(report.includes(f.root), false, 'no repository or temporary HOME root is committed');
  assert.deepEqual(scanText(report), [], 'the generated report passes the repository scanner');
  const saved = JSON.parse(report.match(/```json\n([\s\S]*?)\n```/)[1]);
  assert.equal(saved.boundary.worktree, '<worktrees>/program-fixture-boundary');
  assert.equal(saved.worktree_wait.worktree, '<repo>');
  assert.equal(saved.lanes[0].plan_snapshot.workspace.worktree, '<repo>/unit-{unit}');
  assert.deepEqual(saved.lanes[0].plan_snapshot.units[0].scope.paths, ['<repo>/src/**', 'docs/**']);
  assert.equal(saved.lanes[1].plan_snapshot.workspace.worktree, '<local>/unit-{unit}', 'a sibling prefix is outside the configured root');
  const assertPortable = value => {
    if (typeof value === 'string') assert.equal(path.isAbsolute(value), false, value);
    else if (value && typeof value === 'object') Object.values(value).forEach(assertPortable);
  };
  assertPortable(saved);
  const live = JSON.parse(f.cli(['status', f.id, '--json']).stdout);
  assert.equal(live.boundary.worktree, boundary); assert.equal(live.worktree_wait.worktree, held);
  assert.deepEqual(saved.metrics, live.metrics); assert.deepEqual(saved.budget, live.budget);
  assert.equal(readFileSync(path.join(f.dir, 'program.json'), 'utf8'), before);
  assert.equal(readFileSync(path.join(f.dir, 'log.jsonl'), 'utf8'), events);
});

for (const [name, boundaryPath, expected] of [
  ['outside configured roots', (f) => path.join(f.home, 'previous-worktrees', 'program-fixture-boundary'), '<worktrees>/program-fixture-boundary'],
  ['at the report worktree', (f, w) => w.worktree, '<worktrees>/records-worktree'],
  ['nested under the configured root', (f, w, trees) => path.join(trees, 'nested', 'program-fixture-boundary'), '<worktrees>/program-fixture-boundary'],
]) test(`program report uses the worktree folder name for a boundary ${name}`, async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  const trees = path.join(f.home, 'worktrees');
  const configFile = path.join(f.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.paths = { ...config.paths, worktrees: trees };
  writeFileSync(configFile, JSON.stringify(config));
  const boundary = boundaryPath(f, w, trees);
  f.edit(s => {
    s.boundary = { lease: 1, session_id: 'reporter', pid: 999999, since: new Date(f.opts.at).toISOString(), worktree: boundary };
  });
  stopProgram(f.id, f.opts);
  const before = readFileSync(path.join(f.dir, 'program.json'), 'utf8');
  const result = w.cli(); assert.equal(result.status, 0, result.stderr);
  const report = readFileSync(w.report, 'utf8');
  const saved = JSON.parse(report.match(/```json\n([\s\S]*?)\n```/)[1]);
  assert.equal(saved.boundary.worktree, expected);
  assert.equal(report.includes(f.home), false);
  assert.deepEqual(scanText(report), []);
  assert.equal(readFileSync(path.join(f.dir, 'program.json'), 'utf8'), before);
  assert.equal(JSON.parse(f.cli(['status', f.id, '--json']).stdout).boundary.worktree, boundary);
});

test('program report preserves slash-prefixed titles and outcomes as report evidence', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  f.edit(s => {
    s.snapshot.title = '/api/users returns 500';
    s.snapshot.outcome = '/api/users responds successfully';
    s.snapshot.stages[0].title = '/health route';
  });
  stopProgram(f.id, f.opts);
  const result = w.cli(); assert.equal(result.status, 0, result.stderr);
  const saved = JSON.parse(readFileSync(w.report, 'utf8').match(/```json\n([\s\S]*?)\n```/)[1]);
  assert.equal(saved.title, '/api/users returns 500');
  assert.equal(saved.outcome, '/api/users responds successfully');
  assert.equal(saved.stages[0].title, '/health route');
});

test('program report refuses active programs without writing an end record', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  const result = w.cli(); assert.equal(result.status, 1); assert.match(result.stderr, /program has not ended/);
  assert.equal(existsSync(w.report), false);
});

test('program report refuses a missing stage report before writing any records', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  writeFileSync(path.join(f.dir, 'report-engine.md'), 'Engine evidence\n');
  for (const stage of ['engine', 'briefs']) f.log('stage-end', { stage, units_done: 0, cost_usd: 0, clean: true, report: `report-${stage}.md` });
  const result = w.cli(); assert.equal(result.status, 1); assert.match(result.stderr, /report-briefs.md/);
  assert.equal(existsSync(w.report), false);
  assert.equal(existsSync(path.join(path.dirname(w.report), 'report-engine.md')), false);
});

test('program report records a stopped program without a boundary lease and identifies stages without end reports', async t => {
  const f = await programFixture(t), w = recordWorktree(f);
  stopProgram(f.id, f.opts);
  assert.equal(f.state().boundary, null);
  const result = w.cli(); assert.equal(result.status, 0, result.stderr);
  const report = readFileSync(w.report, 'utf8');
  const saved = JSON.parse(report.match(/```json\n([\s\S]*?)\n```/)[1]);
  assert.equal(saved.boundary, null);
  assert.match(report, /"reason": "operator"/);
  assert.match(report, /engine: no end-stage report/); assert.match(report, /briefs: no end-stage report/);
  assert.equal(existsSync(path.join(path.dirname(w.report), 'report-engine.md')), false);
});

test('program report refuses the main checkout and unrelated worktrees', async t => {
  const f = await programFixture(t); stopProgram(f.id, f.opts);
  let result = f.cli(['report', f.id]); assert.equal(result.status, 1); assert.match(result.stderr, /linked worktree/);
  const other = await programFixture(t), w = recordWorktree(other);
  result = spawnExited(process.execPath, [path.join(import.meta.dirname, '../chain/program.mjs'), 'report', f.id],
    { cwd: w.worktree, env: f.env, encoding: 'utf8' });
  assert.equal(result.status, 1); assert.match(result.stderr, /same repository/);
  assert.equal(existsSync(w.report), false);
});

test('rebase replacement supersedes open units, transfers accepted leftovers and preserves logical cycles', async t => {
  const p = project(t), taskA = 'T-000000000001', taskB = 'T-000000000002';
  const file = path.join(p.root, 'plans/two-unit/PLAN.md');
  const raw = readFileSync(file, 'utf8'), plan = parse(raw.split('---')[1]);
  plan.units[0].scope = { tasks: [taskA] }; plan.units[1].scope = { tasks: [taskB] };
  writeFileSync(file, `---\n${stringify(plan)}---\n## Unit brief\nWork.\n`);
  p.git('add', 'plans/two-unit/PLAN.md'); p.git('commit', '-qm', 'task plan'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const records = [taskA, taskB].map(id => ({ id, status: 'TODO', depends_on: [] })); const opts = { ...p.opts, records };
  await initProgram(p.file, opts); logProgram('fixture-program', 'stage-start', { stage: 'engine' }, opts);
  const rd = path.join(p.opts.runRoot, 'old-run'); mkdirSync(rd, { recursive: true });
  writeFileSync(path.join(rd, 'run.json'), JSON.stringify({ program: 'fixture-program', plan: 'plans/two-unit/PLAN.md' }));
  writeFileSync(path.join(rd, 'log.jsonl'), JSON.stringify(event('unit-end', { unit: 1, pr: 1, merge_sha: 'merge', closed: [], routed: [] })) + '\n');
  const attempt = randomUUID();
  logProgram('fixture-program', 'replan', { attempt, reason: 'tasks-left', outcome: 'attempted', stages: ['engine'], cycles: { engine: 1 } }, opts);
  const dir = path.join(p.root, 'plans/remainder'); mkdirSync(dir);
  plan.batch = 'remainder'; plan.cursor.path = 'plans/remainder/CURSOR.md';
  writeFileSync(path.join(dir, 'PLAN.md'), `---\n${stringify(plan)}---\n## Unit brief\nWork.\n`);
  p.git('add', 'plans/remainder/PLAN.md');
  p.change(x => x.stages.splice(1, 0, { id: 'engine-remainder', title: 'Finish engine', replaces: 'engine', lanes: [{ plan: 'plans/remainder/PLAN.md', surfaces: ['bin/**'] }] }));
  const before = loadProgram('fixture-program', opts).state.snapshot.stages[0];
  const r = await rebaseProgram('fixture-program', attempt, opts); assert.equal(r.supersedes.engine, 'engine-remainder');
  const ctx = loadProgram('fixture-program', opts); assert.deepEqual(ctx.state.snapshot.stages[0], before);
  assert.deepEqual(ctx.entries.filter(e => e.event === 'unit-superseded').map(e => e.unit), [2]);
  assert.equal(ctx.entries.find(e => e.event === 'task-transferred').task, taskA);
  assert.equal(evaluateProgram(ctx, { ...opts, at: Date.now() }).decision.action, 'stage-end');
  assert.equal(attemptCounts(ctx.state.snapshot, ctx.entries).engine, 1);
  const second = randomUUID();
  assert.throws(() => logProgram('fixture-program', 'replan', { attempt: second, reason: 'tasks-left', outcome: 'attempted', stages: ['engine'], cycles: { engine: 2 } }, opts), /cycles-exhausted/);
});
test('rebase also freezes a started plan body and allows limits only with a newly landed grant', async t => {
  const p = project(t); await initProgram(p.file, p.opts); logProgram('fixture-program', 'stage-start', { stage: 'engine' }, p.opts);
  const attempt = p.attempt();
  const planFile = path.join(p.root, 'plans/two-unit/PLAN.md'); writeFileSync(planFile, readFileSync(planFile, 'utf8') + '\nAltered instructions\n');
  p.git('add', 'plans/two-unit/PLAN.md'); p.change(x => { x.stages[1].title = 'Changed'; });
  await assert.rejects(rebaseProgram('fixture-program', attempt, p.opts), /frozen/);
  p.git('show', 'HEAD~1:plans/two-unit/PLAN.md');
  writeFileSync(planFile, p.git('show', 'HEAD~1:plans/two-unit/PLAN.md')); p.git('add', 'plans/two-unit/PLAN.md');
  const auth = 'plans/fixture-program/authorisation.md'; writeFileSync(path.join(p.root, auth), '# Updated fixture grant\nBudget raised to 11.\n'); p.git('add', auth);
  p.change(x => { x.limits.budget_usd = 11; });
  assert.equal((await rebaseProgram('fixture-program', attempt, p.opts)).changed, true);
  assert.equal(loadProgram('fixture-program', p.opts).state.grant_limits.budget_usd, 11);
});
test('program session writer is checked under the lock and stop drains without a grant copy', async t => {
  const p = project(t); await initProgram(p.file, p.opts);
  const file = path.join(p.dir, 'program.json'), state = JSON.parse(readFileSync(file, 'utf8')); state.session_id = 'registered'; writeFileSync(file, JSON.stringify(state));
  assert.throws(() => logProgram('fixture-program', 'stage-start', { stage: 'engine' }, { ...p.opts, session: 'other' }), /registered program session/);
  logProgram('fixture-program', 'stage-start', { stage: 'engine' }, { ...p.opts, session: 'registered' });
  rmSync(path.join(p.dir, 'authorisation.md')); assert.equal(stopProgram('fixture-program', p.opts).terminal.reason, 'operator');
});
test('concurrent program init takes one project lock and only one caller succeeds', async t => {
  const p = project(t);
  const { spawn } = await import('node:child_process');
  const call = () => new Promise(resolve => { const child = spawn(process.execPath, [path.resolve('chain/program.mjs'), 'init', p.file], { cwd: p.root, env: p.env, stdio: 'ignore' }); child.on('exit', resolve); });
  const codes = await Promise.all([call(), call()]); assert.deepEqual(codes.sort(), [0, 1]);
  assert.equal(readLog(p.dir).filter(e => e.event === 'program-init').length, 1);
});

test('admission retries preserve an earlier outstanding resource deadline', () => {
  const c = started(context());
  c.entries.push(event('admission', { stage: 'stage-0', lane: 0, decision: 'hold', occupied_after: 0, codes: ['headroom-cpu'], readings: healthy, observed_at: at - 5 * 60_000 }));
  const d = next(c, { readings: { ...healthy, cpu_idle_pct: 0 } });
  assert.equal(d.next_wake, time(10));
});
test('replan observation identities distinguish execution with equal timestamps', () => {
  const c = started(context()), r = run(c, { ends: [{ found: ['new task'] }] });
  const e = replan(c); e.units_seen = [`${r.run_id}:agent:1`];
  r.entries.push(event('unit-end', { unit: 2, session_id: 'agent', pr: 2, merge_sha: 'merge', closed: [], routed: [] }, -1));
  assert.equal(next(c).reason, 'found-work-cap'); assert.equal(next(c).replan_deferred, undefined);
});
test('admission tries a cheaper eligible lane after refusing the first on budget', () => {
  const c = started(context({ siblings: 2 })); c.state.snapshot.limits.budget_usd = 3;
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.limits.budget_usd_per_agent = 4;
  const r = evaluate(c); assert.equal(r.decision.lane, 1); assert.deepEqual(r.admissions.map(a => a.decision), ['hold', 'admit']);
});

test('replan cannot avoid counters with an empty stage list', async t => {
  const p = project(t); await initProgram(p.file, p.opts);
  assert.throws(() => logProgram('fixture-program', 'replan', { attempt: randomUUID(), reason: 'tasks-left', outcome: 'attempted', stages: [], cycles: {} }, p.opts), /distinct logical stages/);
});
test('a linked worktree resolves the main checkout program state', async t => {
  const p = project(t), linked = path.join(p.root, 'linked');
  p.git('worktree', 'add', '-qb', 'fixture-linked', linked);
  const env = { ...p.env }; delete env.CHAIN_PROGRAMS_DIR; delete env.CHAIN_REPO_ROOT;
  const call = (cwd, ...args) => spawnExited(process.execPath, [path.resolve('chain/program.mjs'), ...args], { cwd, env, encoding: 'utf8' });
  // In-process init takes the CLI's default programs directory: this process has no CHAIN_PROGRAMS_DIR either.
  await initProgram(p.file, { root: p.root, base: p.opts.base });
  const status = call(linked, 'status', 'fixture-program', '--json'); assert.equal(status.status, 0, status.stderr);
  assert.equal(JSON.parse(status.stdout).program, 'fixture-program');
  assert.equal(existsSync(path.join(p.root, '.orbit/programs/fixture-program/program.json')), true);
  assert.equal(existsSync(path.join(linked, '.orbit/programs')), false);
});

test('commands for an uninitialised program never create a state directory', async t => {
  const p = project(t);
  await assert.rejects(queryProgram('fixture-program', { ...p.opts, write: true }), /not initialised/);
  assert.throws(() => logProgram('fixture-program', 'stage-start', { stage: 'engine' }, p.opts), /not initialised/);
  assert.throws(() => stopProgram('fixture-program', p.opts), /not initialised/);
  assert.equal(existsSync(p.dir), false);
});
