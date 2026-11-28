import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';
import { stringify, parse } from 'yaml';
import { makeProject } from './helpers/project.mjs';
import { validateEvent, readLog, pidAlive, decide, boundary } from '../chain/run.mjs';
import { readUsage } from '../chain/usage.mjs';
import { validateProgramEvent } from '../chain/program-events.mjs';
import { laneState, laneLimit, programBudget, ADMISSION_GRACE_MS, MEMORY_WARN_INTERVAL_MS } from '../chain/program-model.mjs';
import { initProgram, queryProgram, recordStartRefusal } from '../chain/program.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
import { boundaryProgram, settleProgram, wakeProgram, mintSlot, reconcileRuns, installWaiter, programWorkspace, needsSession } from '../chain/program-runtime.mjs';
import { startMemberRun } from '../chain/program-start.mjs';
import { checkProgramClaims } from '../chain/program-claims.mjs';
import { recordOutsideDispatch, scanProgramClaims } from '../ops/program_claims.mjs';
import { spawnRunner } from '../chain/ready.mjs';
import { heldProcess } from '../chain/held-process.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { statusDetail } from '../ops/program_watch.mjs';
import { askAgent } from '../chain/program.mjs';
import { resume, readSession, stopForkGuard, nudge, runFork } from '../chain/transports/run-dir.mjs';
import { messageFixture, PROGRAM_CLI } from './helpers/message-fixture.mjs';
import { projectDir } from '../plugin/lib/claude-paths.mjs';
import { validate as validateConfig } from '../plugin/lib/config.mjs';
import { at, ts, time, event, healthy, plan, context, options, evaluate, next, started, run, hold, decision, replan, project, liveMember } from './helpers/program-test-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';


function endedAgent(f, { pid = 99999999, engine = { model: 'claude-test' } } = {}) {
  const agent = randomUUID();
  f.append('agent-launched', { session_id: agent, unit: 1, pid, model: engine.model, budget_usd: 10 });
  f.append('unit-end', { session_id: agent, unit: 1, pr: null, merge_sha: null, closed: [], routed: [], cost_usd: 3 });
  const file = path.join(f.dir, 'run.json'), run = JSON.parse(readFileSync(file));
  run.plan_snapshot.engine = engine; writeFileSync(file, JSON.stringify(run));
  return agent;
}

test('ask CLI: refuses a live ended agent, without logging a question or invoking a model', t => {
  const f = messageFixture(t); endedAgent(f, { pid: process.pid });
  const r = f.cmd(['ask', 'run', '1', 'Why?'], {}, PROGRAM_CLI);
  assert.equal(r.status, 1); assert.match(r.stderr, /pid is still alive/);
  assert.equal(f.ctx().entries.some(e => e.event === 'question'), false);
});

test('ask CLI: refuses an open question, an unknown unit, stale session and an excessive allowance', t => {
  const f = messageFixture(t); endedAgent(f);
  let r = f.cmd(['ask', 'run', '2', 'Why?'], {}, PROGRAM_CLI);
  assert.equal(r.status, 1); assert.match(r.stderr, /no ended agent/);
  r = f.cmd(['ask', 'run', '1', 'Why?', '--budget-usd', '0.51'], {}, PROGRAM_CLI);
  assert.equal(r.status, 1); assert.match(r.stderr, /exceeds/);
  r = f.cmd(['ask', 'run', '1', 'Why?'], { CHAIN_PROGRAM_SESSION_ID: 'old' }, PROGRAM_CLI);
  assert.equal(r.status, 1); assert.match(r.stderr, /registered program/);
  assert.equal(f.log('question', f.question()).status, 0);
  r = f.cmd(['ask', 'run', '1', 'Why?'], {}, PROGRAM_CLI);
  assert.equal(r.status, 1); assert.match(r.stderr, /open question/);
});

for (const outcome of ['answered', 'no-transcript', 'hook-failed', 'budget-exhausted', 'late', 'unavailable']) {
  test(`ask: one stubbed resume logs ${outcome}, incremental cost and cleans only its fork guard`, async t => {
    const f = messageFixture(t), agent = endedAgent(f); let calls = 0, request; const cleaned = [];
    // The same session continued through another unit: budget against its last spend, not unit 1's.
    f.append('unit-end', { session_id: agent, unit: 2, pr: null, merge_sha: null, closed: [], routed: [], cost_usd: 4 });
    const result = await f.inEnv(() => askAgent('run', 1, 'Why this interface?', {
      budgetUsd: 0.2, stopGuard: id => cleaned.push(id),
      sessionReader: (id, options) => { assert.equal(options.costUsd, 4); return { id, cwd: f.root, transcript: 'fixture', costUsd: 4 }; },
      transport: { resume: async input => {
        calls++; request = input;
        assert.equal(input.session.id, agent); assert.equal(input.budgetUsd, 4.2);
        assert.ok(input.timeoutMs > 0 && input.timeoutMs <= f.ctx().plan.limits.ack_timeout_minutes * 60_000);
        assert.match(input.prompt, /Why this interface/);
        if (outcome === 'late') {
          const entries = f.ctx().entries; entries.find(e => e.event === 'question').ts = '2026-01-01T00:00:00Z';
          writeFileSync(path.join(f.dir, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
        }
        return { outcome, text: `Fixture ${outcome}`, forkSessionId: outcome === 'unavailable' ? null : input.forkId, costUsd: outcome === 'answered' ? 0.04 : null };
      } },
    }));
    assert.equal(calls, 1); assert.deepEqual(cleaned, [request.forkId]); assert.notEqual(request.forkId, agent);
    assert.equal(result.outcome, outcome); assert.equal(result.via, 'resume'); assert.equal(result.unit, 1);
    assert.equal(result.agent_session_id, agent); assert.equal(result.cost_usd, outcome === 'answered' ? 0.04 : null);
    const q = f.ctx().entries.find(e => e.event === 'question');
    assert.equal(q.to, 'agent'); assert.equal(q.id, result.question_id); assert.equal(q.context_id, 'messages');
  });
}

test('ask: a thrown transport or failed guard is recorded, and late completion cannot race the writer deadline', async t => {
  const f = messageFixture(t); endedAgent(f); let cleaned = 0;
  const result = await f.inEnv(() => askAgent('run', 1, 'Why?', {
    sessionReader: id => ({ id, costUsd: 3 }), stopGuard: () => { cleaned++; throw new Error('guard denied'); },
    transport: { resume: async () => { throw new Error('transport broke'); } },
  }));
  assert.equal(cleaned, 1); assert.equal(result.outcome, 'hook-failed'); assert.match(result.text, /guard denied/);
  const result2 = await f.inEnv(() => askAgent('run', 1, 'Again?', {
    sessionReader: id => ({ id, costUsd: 3 }), stopGuard() {},
    transport: { resume: async ({ forkId }) => {
      const entries = f.ctx().entries; entries.filter(e => e.event === 'question').at(-1).ts = '2026-01-01T00:00:00Z';
      writeFileSync(path.join(f.dir, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
      return { outcome: 'answered', text: 'Took too long', forkSessionId: forkId, costUsd: 0.02 };
    } },
  }));
  assert.equal(result2.outcome, 'late'); assert.equal(result2.text, 'Took too long');
});

test('resume adapter: CLI flags restrict tools and fork once; cumulative result becomes incremental cost', async t => {
  const f = messageFixture(t), id = randomUUID(), forkId = randomUUID(), transcript = path.join(f.home, 'transcript.jsonl');
  writeFileSync(transcript, 'original transcript\n'); let calls = 0; const guards = [];
  const r = await resume({ engine: { model: 'sonnet' }, session: { id, cwd: f.root, transcript, costUsd: 3 }, forkId, prompt: 'Question', budgetUsd: 3.5, timeoutMs: 1000 }, {
    stopGuard: value => guards.push(value), execute: async (args, options) => {
      calls++; assert.equal(options.cwd, f.root); assert.equal(options.timeoutMs, 1000);
      assert.deepEqual(args, ['-p', '--resume', id, '--fork-session', '--session-id', forkId, '--output-format', 'json', '--max-budget-usd', '3.5', '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands', '--model', 'sonnet', '--', 'Question']);
      return { code: 0, stdout: JSON.stringify({ result: 'Evidence', total_cost_usd: 3.025, session_id: forkId }) };
    },
  });
  assert.equal(calls, 1); assert.deepEqual(guards, [forkId]);
  assert.deepEqual(r, { outcome: 'answered', text: 'Evidence', forkSessionId: forkId, costUsd: 0.025 });
  assert.equal(readFileSync(transcript, 'utf8'), 'original transcript\n');
});

for (const [name, input, child, expected] of [
  ['unsupported', { engine: 'codex' }, null, 'unavailable'],
  ['missing transcript', { session: { id: 'agent', transcript: null, costUsd: 3 } }, null, 'no-transcript'],
  ['unknown cost', { session: { id: 'agent', transcript: 'fixture', costUsd: null } }, null, 'budget-exhausted'],
  ['no allowance', { budgetUsd: 3 }, null, 'budget-exhausted'],
  ['budget', {}, { code: 1, stdout: JSON.stringify({ subtype: 'error_max_budget_usd', total_cost_usd: 3.04 }) }, 'budget-exhausted'],
  ['timeout', {}, { timedOut: true, stdout: '' }, 'late'],
  ['guard failure', {}, { guardError: 'denied', stdout: '' }, 'hook-failed'],
  ['early exit', {}, { code: 1, stdout: '', stderr: 'hook exited' }, 'hook-failed'],
]) test(`resume adapter: ${name} outcome and guard cleanup`, async () => {
  const forkId = randomUUID(); let cleaned = 0, called = 0;
  const result = await resume({ engine: 'claude', session: { id: 'agent', transcript: 'fixture', costUsd: 3 }, forkId, prompt: 'Q', budgetUsd: 3.5, timeoutMs: 1000, ...input }, {
    stopGuard: id => { assert.equal(id, forkId); cleaned++; }, execute: async () => { called++; return child; },
  });
  assert.equal(result.outcome, expected); assert.equal(cleaned, 1); assert.equal(called, child ? 1 : 0);
  assert.equal(result.costUsd, name === 'budget' ? 0.04 : null);
});

test('readSession prices the ended transcript before the call, with latest unit-end only as fallback', t => {
  const f = messageFixture(t), id = randomUUID(), dir = projectDir(f.root, f.env); mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${id}.jsonl`), JSON.stringify({ type: 'assistant', message: { id: 'm1', model: 'claude-sonnet-4-6', usage: { input_tokens: 1000, output_tokens: 100 } } }) + '\n');
  const session = readSession(id, { cwd: f.root, env: f.env, costUsd: 4 });
  assert.equal(session.id, id); assert.ok(session.costUsd > 0 && session.costUsd < 0.01);
  assert.equal(readSession(randomUUID(), { cwd: f.root, env: f.env, costUsd: 4 }).costUsd, 4);
});

test('guard matcher uses only the fork id; no guard, missing pid and denied kill have distinct outcomes', () => {
  const id = randomUUID(), killed = [];
  stopForkGuard(id, { probe: (cmd, args) => { assert.equal(cmd, 'pgrep'); assert.deepEqual(args, ['-f', `cozempic.*guard.*${id}`]); return { status: 0, stdout: '123\n456\n' }; }, kill: pid => killed.push(pid) });
  assert.deepEqual(killed, [123, 456]);
  stopForkGuard(id, { probe: () => ({ status: 1 }) });
  stopForkGuard(id, { probe: () => ({ status: 0, stdout: '123' }), kill: () => { throw Object.assign(new Error(), { code: 'ESRCH' }); } });
  assert.throws(() => stopForkGuard(id, { probe: () => ({ status: 2 }) }), /inspect/);
  assert.throws(() => stopForkGuard(id, { probe: () => ({ status: 0, stdout: '123' }), kill: () => { throw new Error('denied'); } }), /denied/);
});

test('nudge is off by default and only ever sends the fixed run-dir hint', async () => {
  const sent = [], send = text => sent.push(text);
  assert.equal(await nudge({ send }), false);
  assert.equal(await nudge({ transport: { nudge: true }, send }), true);
  assert.deepEqual(sent, ['check the run dir']);
});


test('transport config accepts only a boolean nudge, defaulting off', () => {
  const root = makeProject(), config = JSON.parse(readFileSync(path.join(root, '.orbit/config.json')));
  try {
    config.chain.transport = { nudge: true }; assert.deepEqual(validateConfig(config), []);
    config.chain.transport.nudge = 'yes'; assert.ok(validateConfig(config).some(e => e.includes('chain.transport.nudge')));
    config.chain.transport = { unknown: true }; assert.ok(validateConfig(config).some(e => e.includes('unknown')));
  } finally { rmSync(root, { recursive: true, force: true }); }
});


test('fork runner bounds a real stub process, strips session identity and sweeps guards on timeout and spawn error', async t => {
  const f = messageFixture(t), bin = path.join(f.home, 'bin'); mkdirSync(bin);
  writeFileSync(path.join(bin, 'claude'), '#!/usr/bin/env node\nif (process.env.CHAIN_PROGRAM_SESSION_ID || process.env.CHAIN_SESSION_ID || process.env.CLAUDECODE) process.exit(42);\nprocess.stdout.write("started"); if (process.argv.includes("once")) process.exit(0); setInterval(() => {}, 1000);\n', { mode: 0o755 });
  f.env.PATH = `${bin}:${f.env.PATH}`;
  const id = randomUUID(); let sweeps = 0;
  const once = await f.inEnv(() => runFork(['once'], { cwd: f.root, forkId: id, timeoutMs: 10_000, stopGuard: fork => { assert.equal(fork, id); sweeps++; } }));
  assert.equal(once.code, 0); assert.equal(once.stdout, 'started');
  const r = await f.inEnv(() => runFork([], { cwd: f.root, forkId: id, timeoutMs: 400, stopGuard: fork => { assert.equal(fork, id); sweeps++; } }));
  assert.equal(r.timedOut, true); assert.ok(sweeps >= 2);
  f.env.PATH = bin + '/missing';
  const missing = await f.inEnv(() => runFork([], { cwd: f.root, forkId: id, timeoutMs: 400, stopGuard: () => { sweeps++; } }));
  assert.match(missing.stderr, /ENOENT/); assert.ok(sweeps >= 3);
});


test('ask CLI: missing transcript and unsupported engine produce typed failure answers without a model', t => {
  const f = messageFixture(t); endedAgent(f);
  const missing = f.cmd(['ask', 'run', '1', 'Why?'], {}, PROGRAM_CLI);
  assert.equal(missing.status, 0, missing.stderr);
  assert.equal(JSON.parse(missing.stdout).outcome, 'no-transcript');
  assert.equal(JSON.parse(missing.stdout).fork_session_id, null);
  endedAgent(f, { engine: { model: 'gpt-fixture' } });
  const unsupported = f.cmd(['ask', 'run', '1', 'Why?'], {}, PROGRAM_CLI);
  assert.equal(unsupported.status, 0, unsupported.stderr);
  assert.equal(JSON.parse(unsupported.stdout).outcome, 'unavailable');
});


test('fork timeout also closes pipes inherited by a hook child', async t => {
  const f = messageFixture(t), bin = path.join(f.home, 'bin'); mkdirSync(bin);
  // The parent exits; its child still owns stdout. Waiting only for the parent cannot bound this call.
  writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nsleep 30 &\nexit 0\n', { mode: 0o755 });
  f.env.PATH = `${bin}:${f.env.PATH}`;
  const started = Date.now();
  const result = await f.inEnv(() => runFork([], { cwd: f.root, forkId: randomUUID(), timeoutMs: 200, stopGuard() {} }));
  assert.equal(result.timedOut, true);
  assert.ok(Date.now() - started < 10_000, 'the inherited output pipe cannot hold the attempt until the child exits');   // clock-allow: the child holds the pipe 30 s; the bound tells at once from that
});

test('mint slots: serialized cap, duplicate discovery, member identity and terminal refusal', async t => {
  const f = await programFixture(t);
  assert.deepEqual(mintSlot(f.id, 'A discovery', f.opts), { slot: 1 });
  assert.throws(() => mintSlot(f.id, ' A   discovery ', f.opts), /already reserved/);
  f.log('minted', { slot: 1, task: 'T-000000000001', pr: 12 });
  assert.throws(() => mintSlot(f.id, 'A discovery', f.opts), /already reserved/);
  assert.throws(() => mintSlot(f.id, 'B', { ...f.opts, runId: 'outsider', unit: 1 }), /member unit/);
  const run = f.member();
  assert.deepEqual(mintSlot(f.id, 'B', { ...f.opts, runId: run.runId, unit: 1 }), { slot: 2 });
  const refused = f.cli(['mint-slot', f.id, '--found', 'C']); assert.equal(refused.status, 1); assert.match(refused.stderr, /cap/);
  assert.equal(f.entries().filter(e => e.event === 'mint-reserved').length, 2);
  f.edit(s => { s.terminal = { reason: 'operator' }; });
  assert.throws(() => mintSlot(f.id, 'D', f.opts), /terminal/);
});

test('BF-MUYZQOFHBGWA: normal boundary admission then warn seconds later never buys a start-only session', async t => {
  const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
  const admitted = await queryProgram(f.id, { ...f.opts, write: true });
  assert.equal(admitted.action, 'start');
  assert.equal(needsSession(f.context(), admitted), false, 'a mechanical start needs no paid coordinator');
  const later = f.opts.at + 10_000;
  const d = await queryProgram(f.id, { ...f.opts, write: true, at: later,
    readings: { ...f.opts.readings, at: later, memory: { level: 2 } } });
  assert.equal(d.action, 'start', 'the boundary admission carries into program next');
});

for (const [name, level, action] of [
  ['warn inside the grace window keeps the admission', 2, 'start'],
  ['critical inside the grace window holds immediately', 4, 'wait'],
]) test(`memory admission: ${name}`, async t => {
  const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
  await queryProgram(f.id, { ...f.opts, write: true });
  const admitted = f.entries().at(-1);
  const at = f.opts.at + 30_000;
  const d = await queryProgram(f.id, { ...f.opts, write: true, at, readings: { ...f.opts.readings, at, memory: { level } } });
  assert.equal(d.action, action);
  if (level === 2) {
    assert.equal(f.entries().at(-1).admitted_at, admitted.admitted_at);
    assert.equal(f.entries().at(-1).valid_until, admitted.admitted_at + ADMISSION_GRACE_MS, 'rechecks cannot renew grace');
  } else assert.deepEqual(d.codes, ['headroom-memory']);
});

test('memory admission: persistent warn outside grace holds only after two samples sixty seconds apart', async t => {
  const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
  const query = (offset, level = 2) => queryProgram(f.id, { ...f.opts, write: true, at: f.opts.at + offset,
    readings: { ...f.opts.readings, at: f.opts.at + offset, memory: { level } } });
  await query(0, 1);
  const expired = ADMISSION_GRACE_MS;
  assert.equal((await query(expired)).action, 'start', 'one warn cannot revoke admission');
  assert.equal(f.entries().at(-1).valid_until, null, 'warn cannot create another grace window');
  assert.equal((await query(expired)).action, 'start', 'the same sample twice does not establish persistence');
  assert.equal((await query(expired + MEMORY_WARN_INTERVAL_MS - 1)).action, 'start');
  assert.equal((await query(expired + MEMORY_WARN_INTERVAL_MS)).action, 'wait');
  assert.equal((await query(expired + MEMORY_WARN_INTERVAL_MS + 1, 1)).action, 'start', 'normal clears persistence');
});

test('memory admission: critical revokes grace, other resource holds still apply, and a new unit inherits no grace', async t => {
  const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
  await queryProgram(f.id, { ...f.opts, write: true });
  let now = f.opts.at + 1;
  const query = patch => queryProgram(f.id, { ...f.opts, write: true, at: now, readings: { ...f.opts.readings, at: now, ...patch } });
  assert.equal((await query({ memory: { level: 4 } })).action, 'wait');
  now += 1; await query({ memory: { level: 2 } });
  now += MEMORY_WARN_INTERVAL_MS;
  assert.equal((await query({ memory: { level: 2 } })).action, 'wait', 'critical revoked the old admit');
  await query({ memory: { level: 1 } });
  assert.equal((await query({ memory: { level: 2 }, cpu_idle_pct: 0 })).action, 'wait', 'grace exempts only memory warn');
  await query({ memory: { level: 1 } });
  f.log('unit-skipped', { stage: 'engine', lane: 0, run_id: 'unused', unit: 1, tasks: [], reason: 'fixture' });
  await query({ memory: { level: 2 } });
  now += MEMORY_WARN_INTERVAL_MS;
  assert.equal((await query({ memory: { level: 2 } })).action, 'wait', 'a different first unit has no inherited grace');
});

test('headroom-sessions: admission holds the second lane at five live Claude sessions, never the first; unknown holds nothing', () => {
  const c = context({ siblings: 2, stages: 2 });
  c.entries.push(event('stage-start', { stage: 'stage-0' }),
    event('admission', { stage: 'stage-0', lane: 0, decision: 'admit', occupied: 0, occupied_after: 1, limit: 1, codes: [], readings: healthy, observed_at: at - 60_000 }),
    event('stage-end', { stage: 'stage-0', clean: true }));
  started(c, 'stage-1');
  assert.equal(laneLimit(c.entries, 8), 2, 'the clean stage earned a second lane');
  const sessions = count => ({ ...healthy, sessions: count === null ? { value: null, reason: 'Claude sessions: none' } : { count, stale: 0, source: 'registry' } });
  let d = next(c, { readings: sessions(5) });
  assert.equal(d.action, 'start'); assert.equal(d.lane, 0, 'the first lane is never held by the session count');
  run(c, { stage: 'stage-1', lane: 0, live: true });
  d = next(c, { readings: sessions(5) });
  assert.equal(d.action, 'wait'); assert.deepEqual(d.codes, ['headroom-sessions']); assert.equal(d.occupied, 1);
  const held = evaluate(c, { readings: sessions(6) }).admissions[0];
  assert.equal(held.decision, 'hold'); assert.equal(held.lane, 1); assert.deepEqual(held.codes, ['headroom-sessions']); assert.equal(held.readings.sessions.count, 6);
  assert.equal(laneLimit([...c.entries, { ...held, ts }], 8), 2, 'the session hold is not a lane-limit signal');
  d = next(c, { readings: sessions(4) }); assert.equal(d.action, 'start'); assert.equal(d.lane, 1, 'under the knee the second lane starts');
  d = next(c, { readings: sessions(null) }); assert.equal(d.action, 'start'); assert.equal(d.lane, 1, 'an unknown count holds nothing');
});

test('memory admission: sustained machine warn carries across lanes without carrying their grace', () => {
  const c = started(context({ siblings: 2 }));
  const warn = { ...healthy, memory: { level: 2 } };
  const first = evaluate(c, { readings: warn });
  c.entries.push({ ...first.admissions[0], ts });
  c.entries.push(event('unit-skipped', { stage: 'stage-0', lane: 0, unit: 1, tasks: [] }),
    event('unit-skipped', { stage: 'stage-0', lane: 0, unit: 2, tasks: [] }));
  const later = at + MEMORY_WARN_INTERVAL_MS;
  const d = next(c, { at: later, readings: { ...warn, at: later } });
  assert.equal(d.action, 'wait'); assert.deepEqual(d.codes, ['headroom-memory']);
});

test('memory persistence survives deduplicated CPU holds and resets on an unlogged normal sample', async t => {
  for (const recovered of [false, true]) {
    const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
    const query = (offset, memory, cpu_idle_pct) => queryProgram(f.id, { ...f.opts, write: true, at: f.opts.at + offset,
      readings: { ...f.opts.readings, at: f.opts.at + offset, memory: { level: memory }, cpu_idle_pct } });
    await query(0, recovered ? 2 : 1, 0);
    await query(1000, recovered ? 1 : 2, 0);
    assert.equal(f.entries().filter(e => e.event === 'admission').length, 1, 'only the CPU hold is logged');
    if (recovered) await query(60_000, 2, 0);
    const d = await query(61_000, 2, 90);
    assert.equal(d.action, recovered ? 'start' : 'wait');
    if (!recovered) assert.deepEqual(d.codes, ['headroom-memory']);
  }
});

test('a refreshed critical hold in an older lane event revokes another lane’s grace', () => {
  const c = started(context({ siblings: 2 })), admission = evaluate(c).admissions[0];
  const older = { ...admission, lane: 1, decision: 'hold', codes: ['headroom-memory'], admitted_at: null, valid_until: null,
    readings: { ...healthy, at: at - 60_000, memory: { level: 4 } }, observed_at: at - 60_000 };
  c.entries.push(older, admission);
  c.state.admission_checks = { 'stage-0:1': { ...older, readings: { ...older.readings, at: at + 10_000 }, log_index: 1 } };
  const d = evaluate(c, { at: at + 20_000, readings: { ...healthy, at: at + 20_000, memory: { level: 2 } } });
  assert.equal(d.admissions[0].valid_until, null, 'critical revocation follows the observation time, not the old event position');
});

async function mechanicalStart(t, memory = 2) {
  const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
  const starts = [], publications = [];
  const opts = { ...f.opts, start: async args => {
    starts.push(args);
    const later = f.opts.at + 10_000;
    const readings = { ...f.opts.readings, at: later, memory: { level: memory } };
    const d = await queryProgram(f.id, { ...f.opts, at: later, readings, write: true });
    assert.equal(d.action, memory === 4 ? 'wait' : 'start');
    return startMemberRun({ ...args, dir: f.dir, at: () => later, isAlive: f.opts.isAlive, out: { write() {} },
      sync: () => ({ block: [] }), memory: () => ({ level: memory }),
      sh: (cmd, argv, o) => spawnRunner(cmd, argv, { ...o, env: { ...f.env, ...o.env } }),
      check: () => ({ block: memory === 4 ? [{ code: 'headroom-memory', detail: 'critical' }] : [],
        warn: memory === 2 ? [{ code: 'headroom-memory', detail: 'warn' }] : [], drop: [],
        facts: { planPath: args.planPath, plan: {}, authorisation: { plan: path.join(f.dir, 'authorisation.md') }, headroom: { readings } } }),
      launch: info => {
        publications.push(info);
        return { pid: 3456, release() { f.alive.add(3456); }, cancel() { assert.fail('unexpected cancellation'); } };
      } });
  } };
  return { f, opts, starts, publications };
}

test('BF-MUYZQOFHBGWA: boundary starts the lane in code when its next and member preflight flip normal to warn', async t => {
  const { f, opts, starts, publications } = await mechanicalStart(t);
  const d = await boundaryProgram(f.id, opts);
  assert.equal(d.action, 'run-started'); assert.equal(starts.length, 1); assert.equal(publications.length, 1);
  assert.equal(f.launches.length, 0); assert.equal(f.entries().some(e => e.event === 'boundary-launched'), false);
  assert.equal(f.entries().filter(e => e.event === 'run-started').length, 1);
  assert.ok(f.state().waiter, 'member acknowledgment has a wake even without a boundary lease');
});

test('mechanical start: a critical preflight refuses without launching any model', async t => {
  const { f, opts, publications } = await mechanicalStart(t, 4);
  const d = await boundaryProgram(f.id, opts);
  assert.equal(d.action, 'start-refused'); assert.equal(d.reason, 'headroom-memory');
  assert.equal(publications.length, 0); assert.equal(f.launches.length, 0);
});

test('member publication: a fresh critical reading cancels the held supervisor during grace', async t => {
  const { f, args } = await claimWorld(t); f.log('stage-start', { stage: 'engine' });
  await queryProgram(f.id, { ...f.opts, write: true });
  let cancelled = false;
  const d = startMemberRun({ program: f.id, main: f.root, runs: f.runRoot, dir: f.dir, runId: 'member',
    planPath: 'plans/two-unit/PLAN.md', firstUnit: 1, at: () => f.opts.at + 10_000,
    sync: () => ({ block: [] }), out: { write() {} }, memory: () => ({ level: 4 }),
    sh: (cmd, argv, o) => spawnRunner(cmd, argv, { ...o, env: { ...f.env, ...o.env } }),
    check: () => ({ block: [], warn: [], drop: [], facts: { ...args.verdict.facts, planPath: 'plans/two-unit/PLAN.md', plan: {},
      authorisation: { plan: path.join(f.dir, 'authorisation.md') }, headroom: { readings: f.opts.readings } } }),
    launch: () => ({ pid: 3456, cancel() { cancelled = true; }, release() { assert.fail('critical pressure must hold'); } }) });
  assert.equal(d.fired, false); assert.equal(d.reason, 'headroom-memory'); assert.equal(cancelled, true);
  assert.equal(f.entries().some(e => e.event === 'run-started'), false);
});

test('member launch refuses a failed claim query before init or any model launch', async t => {
  const { f, args } = await claimWorld(t); f.log('stage-start', { stage: 'engine' });
  f.edit(s => { const lane = s.snapshot.stages[0].lanes[0]; lane.plan_sha256 = null; lane.plan_snapshot = { ...lane.plan_snapshot, units: args.lane.plan_snapshot.units }; });
  const d = startMemberRun({ program: f.id, main: f.root, runs: f.runRoot, dir: f.dir, runId: 'member',
    planPath: 'plans/two-unit/PLAN.md', firstUnit: 1, sync: () => ({ block: [] }), out: { write() {} },
    sh: () => ({ code: 1, stderr: 'PR service unavailable' }),
    check: () => ({ ...args.verdict, block: [], warn: [] }),
    launch: () => assert.fail('failed claims must not launch') });
  assert.equal(d.fired, false); assert.equal(d.reason, 'open-prs-unknown');
  assert.match(f.entries().at(-1).detail, /PR service unavailable/);
  assert.equal(existsSync(path.join(f.runRoot, 'member')), false);
});

test('mechanical starts retain coordinator sessions for forecast, pending reviews, routing and replans', () => {
  const c = started(context());
  assert.equal(needsSession(c, next(c)), false);
  for (const d of [{ action: 'replan' }, { action: 'route' }, { action: 'start', forecast_breach: true }]) assert.equal(needsSession(c, d), true);
  c.entries.push(event('boundary-pending', { run_id: 'fixture', unit: 1 }));
  assert.equal(needsSession(c, next(c)), true);
  c.entries.push(event('boundary-considered', { run_id: 'fixture', unit: 1 }));
  assert.equal(needsSession(c, next(c)), false);
  run(c);
  assert.equal(needsSession(c, next(c)), true, 'unreviewed surfaces still need judgment');
});

const claimTask = 'BF-000000000001';
async function claimWorld(t) {
  const f = await programFixture(t);
  const lane = { plan_snapshot: { units: [{ scope: { tasks: [claimTask] } }] } };
  const verdict = { drop: [], facts: { rows: { [claimTask]: { status: 'TODO' } }, prs: { holds: {}, unknown: [] }, worktrees: [] } };
  const calls = [];
  const args = { main: f.root, runs: f.runRoot, runId: 'ours', lane, firstUnit: 1, verdict,
    sh: (cmd, argv) => { calls.push([cmd, argv]); return { code: 0, stdout: '[[]]', stderr: '' }; } };
  return { f, args, calls };
}

test('BF-MV5ILF35PXD3: a retry resumes only the first unit own-branch PR claim', async t => {
  const { args } = await claimWorld(t);
  const laterTask = 'BF-000000000002';
  args.firstUnit = 4;
  args.lane.plan_snapshot = { workspace: { branch: 'feat/retry-unit-{unit}' }, units: [
    ...Array.from({ length: 3 }, () => ({ scope: { tasks: [] } })),
    { scope: { tasks: [claimTask] } }, { scope: { tasks: [laterTask] } },
  ] };
  args.verdict.facts.rows[laterTask] = { status: 'TODO' };
  const pr = (number, branch, tasks = claimTask) => ({ number, title: 'Retry change', body: `Closes ${tasks}`, head: { ref: branch } });
  const own = pr(42, 'feat/retry-unit-4');
  for (const c of [
    { name: 'own first-unit branch on a later page', pages: [[], [own]], want: null },
    { name: 'another branch', pages: [[pr(43, 'fix/other')]], want: /open PR #43/ },
    { name: 'earlier unit branch', pages: [[pr(43, 'feat/retry-unit-3')]], want: /open PR #43/ },
    { name: 'later unit branch', pages: [[pr(43, 'feat/retry-unit-5', laterTask)]], want: /open PR #43/ },
    { name: 'own branch also claims a later task', pages: [[pr(42, own.head.ref, `${claimTask}, ${laterTask}`)]], want: /BF-000000000002: open PR #42/ },
    { name: 'own claim does not hide another holder', pages: [[own], [pr(43, 'fix/other')]], want: /open PR #43/ },
    { name: 'adapter hold remains binding', pages: [[own]], holds: { [claimTask]: ['project-specific hold'] }, want: /project-specific hold/ },
    { name: 'missing branch template proves no ownership', pages: [[own]], noWorkspace: true, want: /open PR #42/ },
    { name: 'incomplete query remains unknown', pages: [[own], [{}]], want: /malformed PR record/, code: 'open-prs-unknown' },
  ]) await t.test(c.name, () => {
    const lane = c.noWorkspace ? { plan_snapshot: { units: args.lane.plan_snapshot.units } } : args.lane;
    const verdict = { ...args.verdict, facts: { ...args.verdict.facts,
      prs: { holds: c.holds ?? {}, unknown: [] } } };
    const result = checkProgramClaims({ ...args, lane, verdict,
      sh: () => ({ code: 0, stdout: JSON.stringify(c.pages), stderr: '' }) });
    if (c.want === null) assert.equal(result, null);
    else { assert.equal(result.code, c.code ?? 'plan-invalid'); assert.match(result.detail, c.want); }
  });
});

test('a task dispatched outside its program by override is dropped at start as dispatched_outside_program', async t => {
  const { f, args } = await claimWorld(t);
  f.edit(s => {
    const lane = s.snapshot.stages[0].lanes[0];
    lane.plan_sha256 = null;
    lane.plan_snapshot.units[0].scope = { tasks: [claimTask] };
  });
  const outside = path.join(f.root, 'outside-worktree'), when = '2026-10-23T03:04:05.000Z';
  const record = { repo: f.root, worktree: outside, dir: path.dirname(f.dir), runs: f.runRoot, at: when };
  assert.throws(() => recordOutsideDispatch(claimTask, record), /planned in program fixture-program, stage engine.*--outside-program/);
  assert.equal(f.entries().some(e => e.event === 'task-dispatched-outside'), false);
  const [entry] = recordOutsideDispatch(claimTask, { ...record, outsideProgram: true });
  assert.deepEqual(validateProgramEvent(entry), []);
  assert.ok(validateProgramEvent({ ...entry, worktree: undefined }).length);
  assert.equal(entry.task, claimTask); assert.equal(entry.stage, 'engine');
  assert.equal(entry.ts, when); assert.equal(entry.worktree, outside);
  f.log('stage-start', { stage: 'engine' });
  let output = '', paragraph = '', observed;
  const result = startMemberRun({ program: f.id, main: f.root, runs: f.runRoot, dir: f.dir, runId: 'member',
    planPath: 'plans/two-unit/PLAN.md', firstUnit: 1, sync: () => ({ block: [] }),
    out: { write(s) { output += s; } },
    check: () => ({ block: [], warn: [], drop: [], facts: { ...args.verdict.facts,
      rows: { [claimTask]: { status: 'IN_PROGRESS' } }, worktrees: [{ ids: [claimTask], path: outside }],
      planPath: 'plans/two-unit/PLAN.md', plan: {}, authorisation: { plan: path.join(f.dir, 'authorisation.md') } } }),
    claims: input => { observed = input.verdict.drop; return checkProgramClaims(input); },
    sh: (cmd, argv, o) => {
      if (argv.includes('--body-file')) paragraph = readFileSync(argv[argv.indexOf('--body-file') + 1], 'utf8');
      return spawnRunner(cmd, argv, { ...o, env: { ...f.env, ...o.env } });
    },
    launch: () => ({ pid: 3456, release() {}, cancel() { assert.fail('override should allow the member start'); } }) });
  assert.equal(result.fired, true, output);
  assert.equal(observed[0].reasons[0].code, 'dispatched_outside_program');
  for (const text of [output, paragraph]) {
    assert.match(text, /dispatched_outside_program/); assert.ok(text.includes(when)); assert.ok(text.includes(outside));
  }
  const status = await queryProgram(f.id, f.opts);
  assert.deepEqual(status.outside_dispatches, [{ ...entry, code: 'dispatched_outside_program' }]);
});

test('program holds do not refuse their own start, and override cannot steal a starting member', async t => {
  const { f, args } = await claimWorld(t);
  f.edit(s => { s.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope = { tasks: [claimTask] }; });
  assert.ok(scanProgramClaims(path.dirname(f.dir)).claims[claimTask]);
  assert.equal(checkProgramClaims(args), null, 'own planned hold is separate from batch claims');
  f.log('run-starting', { attempt: randomUUID(), stage: 'engine', lane: 0, run_id: 'starting', first_unit: 1 });
  assert.throws(() => recordOutsideDispatch(claimTask, { repo: f.root, worktree: f.root, dir: path.dirname(f.dir),
    runs: f.runRoot, outsideProgram: true }), /starting or unfinished/);
  assert.equal(f.entries().some(e => e.event === 'task-dispatched-outside'), false);
});

test('mechanical claim query checks the backlog, paginated open PRs, worktrees and live batch runs', async t => {
  const { f, args, calls } = await claimWorld(t);
  assert.equal(checkProgramClaims(args), null);
  assert.ok(calls[0][1].includes('--paginate'));
  args.verdict.facts.rows[claimTask].status = 'IN_PROGRESS';
  assert.match(checkProgramClaims(args).detail, /IN_PROGRESS/);
  // BF-MV3SC904FAPG: a task that landed before the start is finished, not claimed; the pre-flight drops its unit.
  args.verdict.facts.rows[claimTask].status = 'DONE';
  assert.match(checkProgramClaims(args).detail, /DONE/, 'DONE without a drop is still refused');
  args.verdict.drop.push({ task: claimTask, unit: 1, reasons: [{ kind: 'status', detail: 'closed: status DONE' }] });
  assert.equal(checkProgramClaims(args), null, 'a DONE task the pre-flight drops claims nothing');
  args.verdict.facts.rows[claimTask].route = { class: 'product', detail: 'why' };
  assert.match(checkProgramClaims(args).detail, /routed/, 'a routed task is still refused');
  delete args.verdict.facts.rows[claimTask].route;
  args.verdict.drop.length = 0;
  args.verdict.facts.rows[claimTask].status = 'TODO';
  args.verdict.facts.worktrees.push({ ids: [claimTask], path: 'another-worktree' });
  assert.match(checkProgramClaims(args).detail, /dispatched/);
  args.verdict.facts.worktrees = [];
  const pr = { number: 42, title: 'A change', body: `Closes ${claimTask}`, head: { ref: 'fix/change' } };
  assert.match(checkProgramClaims({ ...args, sh: () => ({ code: 0, stdout: JSON.stringify([[], [pr]]) }) }).detail, /open PR #42/);
  const r = f.member('other');
  const runFile = path.join(r.dir, 'run.json'), state = JSON.parse(readFileSync(runFile));
  state.plan_snapshot.units[0].scope = { tasks: [claimTask] }; writeFileSync(runFile, JSON.stringify(state));
  r.append('supervisor-start', { pid: process.pid });
  assert.match(checkProgramClaims(args).detail, /live batch other/);
  r.append('supervisor-start', { pid: process.pid, ts: '2000-01-01T00:00:00Z' });
  r.append('handover-ready', { unit: 2, next_unit: 3 });
  assert.equal(checkProgramClaims(args), null, 'a dead/reused supervisor PID releases unended units without a stop');
  r.append('supervisor-start', { pid: process.pid });
  assert.match(checkProgramClaims(args).detail, /live batch other/, 'a live replacement claims again');
  r.append('supervisor-stop', { reason: 'operator' });
  assert.equal(checkProgramClaims(args), null, 'finished runs release their claims');
});

for (const fault of ['query failed', 'malformed PRs', 'missing task', 'missing run file']) test(`mechanical claim query refuses ${fault}`, async t => {
  const { f, args } = await claimWorld(t);
  if (fault === 'query failed') args.sh = () => ({ code: 1, stderr: 'offline' });
  if (fault === 'malformed PRs') args.sh = () => ({ code: 0, stdout: '{"error":"bad"}' });
  if (fault === 'missing task') delete args.verdict.facts.rows[claimTask];
  if (fault === 'missing run file') mkdirSync(path.join(f.runRoot, 'broken'));
  const refusal = checkProgramClaims(args);
  assert.ok(refusal); assert.match(refusal.code, /open-prs-unknown|plan-invalid/);
  assert.match(refusal.detail, /offline|malformed|missing|cannot read/);
});

test('boundary lease: live lease excludes another launch; dead transcript resumes below 60 percent', async t => {
  const f = await programFixture(t);
  const first = await boundaryProgram(f.id, f.opts);
  assert.equal(first.action, 'boundary-launched'); assert.equal(first.lease, 1);
  assert.ok(f.launches[0].released); assert.equal(f.launches[0].info.args[0], '-p');
  assert.ok(f.launches[0].info.args.includes('--max-budget-usd'));
  assert.equal(f.launches[0].info.env.CHAIN_PROVIDER, 'claude');
  assert.equal(f.launches[0].info.env.CHAIN_SESSION_FILE, '');
  assert.equal((await boundaryProgram(f.id, f.opts)).action, 'leased'); assert.equal(f.launches.length, 1);
  f.alive.delete(first.pid);
  const resumed = await boundaryProgram(f.id, { ...f.opts, sessionObservation: () => ({ pct: 59.9, cost_usd: 2 }) });
  assert.equal(resumed.resumed, true); assert.equal(resumed.session_id, first.session_id); assert.equal(resumed.lease, 2);
  const args = f.launches[1].info.args; assert.ok(args.includes('--resume')); assert.equal(args[args.indexOf('--max-budget-usd') + 1], '3');
  f.alive.delete(resumed.pid);
  const fresh = await boundaryProgram(f.id, { ...f.opts, sessionObservation: () => ({ pct: 60, cost_usd: 3 }) });
  assert.equal(fresh.resumed, false); assert.notEqual(fresh.session_id, resumed.session_id);
  assert.equal(f.state().boundary.lease, 3);
});

test('a settled old lease never makes a later live lease replaceable', async t => {
  const f = await programFixture(t), first = await boundaryProgram(f.id, f.opts);
  f.log('boundary-ended', { lease: 1, cost_usd: 0.1, last_action: 'wait', next_wake: null });
  const second = await boundaryProgram(f.id, f.opts);
  assert.equal(second.lease, 2); assert.notEqual(second.session_id, first.session_id, 'cannot resume while old pid is alive');
  assert.equal((await boundaryProgram(f.id, f.opts)).action, 'leased');
});

test('settlement: exit 3 preserves lease; wait settles incremental cost, clears it, and is idempotent', async t => {
  const f = await programFixture(t), b = await boundaryProgram(f.id, f.opts);
  assert.equal((await settleProgram(f.id, f.opts)).exit, 3);
  assert.equal(f.state().boundary.lease, b.lease);
  f.log('held', { id: randomUUID(), scope: 'program', reason: 'route', effective: 'now', detail: 'Product answer needed' });
  f.edit(s => { s.boundary.cost_before = 2; });
  assert.equal((await settleProgram(f.id, { ...f.opts, sessionObservation: () => ({ cost_usd: 2.4 }) })).exit, 0);
  assert.equal(f.state().boundary, null);
  assert.ok(Math.abs(f.entries().find(e => e.event === 'boundary-ended').cost_usd - 0.4) < 1e-9);
  assert.equal((await settleProgram(f.id, f.opts)).exit, 0);
  assert.equal(f.entries().filter(e => e.event === 'boundary-ended').length, 1);
});

for (const reason of ['stop-file', 'operator', 'budget', 'wall-clock']) test(`boundary drains ${reason} without a model, and terminal wake does nothing`, async t => {
  const f = await programFixture(t), r = f.member(), attempt = randomUUID();
  f.log('stage-start', { stage: 'engine' });
  f.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1 });
  f.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1, plan: r.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: 'super' });
  r.append('supervisor-start', { session_id: 'super', first_unit: 1, run_id: r.runId }); f.alive.add(1234);
  if (reason === 'stop-file') writeFileSync(path.join(f.dir, 'STOP'), 'stop');
  if (reason === 'operator') f.edit(s => { s.stopping = { reason, since: new Date(f.opts.at).toISOString() }; });
  if (reason === 'wall-clock') f.edit(s => { s.created_at = new Date(f.opts.at - 3 * 3600000).toISOString(); });
  if (reason === 'budget') {
    f.log('boundary-launched', { lease: 1, run_id: null, boundary_session_id: 'spent', pid: 8888, budget_usd: 100, resumed: false });
    f.log('boundary-ended', { lease: 1, cost_usd: 100, last_action: 'wait', next_wake: null });
  }
  let d = await boundaryProgram(f.id, f.opts); assert.equal(d.stopping, reason); assert.equal(f.state().stopping.reason, reason);
  assert.equal(f.state().terminal, null); assert.equal(f.launches.length, 0); assert.equal(f.waiters.length, 1);
  f.alive.delete(1234);
  d = await boundaryProgram(f.id, f.opts); assert.equal(d.action, 'end'); assert.equal(d.reason, reason);
  assert.equal(f.state().terminal.reason, reason); assert.equal(f.entries().filter(e => e.event === 'run-ended').length, 1);
  const before = readFileSync(path.join(f.dir, 'log.jsonl'), 'utf8');
  await boundaryProgram(f.id, f.opts); await wakeProgram(f.id, f.opts); await settleProgram(f.id, f.opts);
  assert.equal(readFileSync(path.join(f.dir, 'log.jsonl'), 'utf8'), before);
  assert.equal(f.state().waiter, null);
});

test('terminal is checked before late run reconciliation, validation or refusal logging', async t => {
  const f = await programFixture(t), r = f.member();
  f.log('run-started', { attempt: randomUUID(), stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1, plan: r.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: 'super' });
  f.edit(s => { s.terminal = { reason: 'operator' }; });
  const before = f.entries();
  reconcileRuns(f.context(), f.opts);
  assert.equal((await boundaryProgram(f.id, { ...f.opts, runId: 'unknown', unit: 1 })).action, 'end');
  assert.equal(recordStartRefusal(f.id, { planPath: 'unknown' }, f.opts), null);
  assert.deepEqual(f.entries(), before); assert.equal(f.launches.length, 0);
});

test('reconciliation: stale attempts are refused once; an orphan worker finishes before run-ended', async t => {
  const f = await programFixture(t), r = f.member(), attempt = randomUUID();
  f.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1 });
  const ctx = f.context(), late = { ...f.opts, at: f.opts.at + 11 * 60000 };
  reconcileRuns(ctx, late); reconcileRuns(ctx, late);
  assert.equal(f.entries().filter(e => e.event === 'start-refused').length, 1);
  assert.equal(f.entries().find(e => e.event === 'start-refused').code, 'launch-failed');
  f.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1, plan: r.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: 'super' });
  r.append('supervisor-start', { session_id: 'super', first_unit: 1, run_id: r.runId });
  r.append('agent-launched', { session_id: 'agent', unit: 1, pid: 4321, budget_usd: 5 }); f.alive.add(4321);
  reconcileRuns(f.context(), late); assert.equal(f.entries().filter(e => e.event === 'run-ended').length, 0);
  assert.equal(r.ctx().entries.find(e => e.event === 'supervisor-stop')?.reason, 'launch-failed: supervisor-exited', 'the supervisor exit is recorded while its orphan worker finishes');
  r.append('unit-end', { unit: 1, pr: 8, merge_sha: 'merged', closed: [], routed: [], cost_usd: 0.7, throttled: 2 });
  r.append('unit-end', { unit: 2, pr: 9, merge_sha: 'merged2', closed: [], routed: [], cost_usd: 1.1, throttled: 3 });
  r.append('stop', { unit: 2, reason: 'plan-complete' }); f.alive.delete(4321);
  reconcileRuns(f.context(), late);
  const ended = f.entries().find(e => e.event === 'run-ended');
  assert.equal(ended.reason, 'launch-failed: supervisor-exited'); assert.equal(ended.cost_usd, 2.1);
  assert.equal(ended.throttled, 3); assert.equal(ended.cost_unknown, true); assert.equal(ended.uncovered_launches, 0);
});

test('BF-MUYXRBTQ5DO9: reconciliation reads the stop written between snapshot and supervisor exit', async t => {
  const f = await programFixture(t), r = liveMember(f), ctx = f.context();
  let exited = false;
  reconcileRuns(ctx, { ...f.opts, isAlive: pid => {
    if (pid === 1234 && !exited) {
      r.append('supervisor-stop', { session_id: 'super', reason: 'plan-invalid', cost_usd: 0 });
      exited = true;
    }
    return false;
  } });
  const ended = f.entries().filter(e => e.event === 'run-ended');
  assert.equal(ended.length, 1); assert.equal(ended[0].reason, 'plan-invalid');
  assert.equal(ended[0].cost_usd, 0); assert.equal(ended[0].cost_unknown, false);
  reconcileRuns(ctx, f.opts);
  assert.equal(f.entries().filter(e => e.event === 'run-ended').length, 1);
});

test('BF-MUZFXCV0UCXG: final handover and a dead supervisor record one stop and settle its own usage', async t => {
  const f = await programFixture(t), session = randomUUID(), r = liveMember(f, session);
  f.edit(s => { s.snapshot.limits.supervisor_usd = 5; });
  r.append('agent-launched', { unit: 2, pid: 4321, budget_usd: 5 });
  r.append('unit-end', { unit: 2, pr: 8, merge_sha: 'merged', closed: [], routed: [], cost_usd: 0.2 });
  r.append('handover-ready', { unit: 2, next_unit: 3 });
  const transcript = JSON.stringify({ type: 'assistant', message: { id: 'supervisor-message', model: 'claude-sonnet-4-6', usage: { input_tokens: 1000, output_tokens: 100 } } });
  const dir = projectDir(f.root, f.env); mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${session}.jsonl`), transcript);
  writeFileSync(path.join(dir, 'agent.jsonl'), transcript.replace('1000', '999999'));
  const opts = { ...f.opts, env: f.env };
  reconcileRuns(f.context(), opts);
  assert.equal(r.ctx().entries.some(e => e.event === 'supervisor-stop'), false, 'a live supervisor owns its stop');
  f.alive.delete(1234);
  f.alive.add(4321);
  const ctx = f.context();
  reconcileRuns(ctx, opts); reconcileRuns(ctx, opts); reconcileRuns(f.context(), opts);
  const stops = r.ctx().entries.filter(e => e.event === 'supervisor-stop');
  assert.equal(stops.length, 1);
  assert.equal(stops[0].session_id, session);
  assert.equal(stops[0].reason, 'plan-complete: supervisor-exited');
  assert.deepEqual(stops[0].usage, readUsage(transcript).tokens);
  assert.equal(stops[0].cost_usd, readUsage(transcript).cost_usd);
  assert.deepEqual(validateEvent(stops[0]), []);
  assert.equal(f.entries().some(e => e.event === 'run-ended'), false, 'supervisor stop is durable while the worker drains');
  f.alive.delete(4321);
  reconcileRuns(f.context(), opts); reconcileRuns(f.context(), opts);
  assert.equal(r.ctx().entries.filter(e => e.event === 'supervisor-stop').length, 1);
  const ended = f.entries().filter(e => e.event === 'run-ended');
  assert.equal(ended.length, 1); assert.equal(ended[0].reason, stops[0].reason);
  assert.equal(ended[0].cost_usd, 0.2 + readUsage(transcript).cost_usd);
  assert.equal(ended[0].cost_unknown, false);
  assert.equal(programBudget(f.context(), opts).settled, ended[0].cost_usd);
  assert.equal(laneState(f.context(), f.state().snapshot.stages[0], 0, opts).response, null, 'normal handover does not trigger a launch-failed retry');
});

for (const telemetry of ['missing', 'malformed']) test(`BF-MUZFXCV0UCXG: ${telemetry} supervisor usage stays unknown and an early exit still retries`, async t => {
  const f = await programFixture(t), session = randomUUID(), r = liveMember(f, session);
  if (telemetry === 'malformed') {
    const dir = projectDir(f.root, f.env); mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `${session}.jsonl`), '{bad json}\n');
  }
  f.alive.delete(1234);
  reconcileRuns(f.context(), { ...f.opts, env: f.env });
  const stop = r.ctx().entries.find(e => e.event === 'supervisor-stop');
  assert.equal(stop?.reason, 'launch-failed: supervisor-exited');
  assert.equal(stop.cost_usd, null); assert.equal(stop.usage, undefined);
  const ended = f.entries().find(e => e.event === 'run-ended');
  assert.equal(ended.cost_unknown, true);
  assert.equal(ended.cost_usd, f.state().snapshot.limits.supervisor_usd);
  assert.equal(laneState(f.context(), f.state().snapshot.stages[0], 0, f.opts).response.action, 'retry');
});

test('BF-MUZFXCV0UCXG: a member supervisor ends at final handover while its worker drains', async t => {
  const f = await programFixture(t), r = liveMember(f);
  r.append('agent-launched', { unit: 1, pid: 4321, budget_usd: 5 }); f.alive.add(4321);
  r.append('unit-end', { unit: 1, pr: 8, merge_sha: 'merged', closed: [], routed: [], cost_usd: 0.2 });
  r.append('handover-ready', { unit: 1, next_unit: 2 });
  assert.equal(decide(r.ctx(), f.opts).action, 'wait', 'a successor must still wait for the worker to exit');
  const capped = r.ctx(); capped.plan.limits.unit_cap = 1;
  assert.deepEqual(decide(capped, f.opts), { action: 'end', reason: 'unit-cap' });
  r.append('unit-end', { unit: 2, pr: 9, merge_sha: 'merged2', closed: [], routed: [], cost_usd: 0.3 });
  r.append('handover-ready', { unit: 2, next_unit: 3 });
  assert.deepEqual(decide(r.ctx(), f.opts), { action: 'end', reason: 'plan-complete' });
  r.append('supervisor-stop', { session_id: 'super', reason: 'plan-complete', cost_usd: 0.1 });
  reconcileRuns(f.context(), f.opts);
  assert.equal(f.entries().some(e => e.event === 'run-ended'), false, 'program settlement still waits for final worker usage');
  r.append('agent-usage', { unit: 2, provider: 'claude', usage: { input: 1, cache_creation: 0, cache_read: 0, output: 1 }, cost_usd: 0.4 });
  f.alive.delete(4321);
  reconcileRuns(f.context(), f.opts);
  assert.equal(f.entries().find(e => e.event === 'run-ended').cost_usd, 0.5);
});

test('BF-MUYXRBTQ5DO9: reconciliation includes the final unit written before worker exit', async t => {
  const f = await programFixture(t), r = liveMember(f);
  r.append('agent-launched', { session_id: 'agent', unit: 1, pid: 4321, budget_usd: 5 });
  r.append('supervisor-stop', { session_id: 'super', reason: 'plan-complete', cost_usd: 0 });
  const ctx = f.context(); let exited = false;
  reconcileRuns(ctx, { ...f.opts, isAlive: pid => {
    if (pid === 4321 && !exited) {
      r.append('unit-end', { unit: 1, pr: 8, merge_sha: 'merged', closed: [], routed: [], cost_usd: 0.7, throttled: 2 });
      r.append('stop', { unit: 1, reason: 'plan-complete' });
      exited = true;
    }
    return false;
  } });
  const ended = f.entries().find(e => e.event === 'run-ended');
  assert.deepEqual(ended.units_done, [1]); assert.equal(ended.cost_usd, 0.7);
  assert.equal(ended.throttled, 2); assert.equal(ended.cost_unknown, false);
});

test('BF-MUYXRBTQ5DO9: a worker published during supervisor exit must finish before reconciliation', async t => {
  const f = await programFixture(t), r = liveMember(f), ctx = f.context();
  reconcileRuns(ctx, { ...f.opts, isAlive: pid => {
    if (pid === 1234) r.append('agent-launched', { session_id: 'agent', unit: 1, pid: 4321, budget_usd: 5 });
    return pid === 4321;
  } });
  assert.equal(f.entries().some(e => e.event === 'run-ended'), false);
});

test('BF-MUYXRBTQ5DO9: a malformed final log refuses reconciliation without publishing an ending', async t => {
  const f = await programFixture(t), r = liveMember(f), ctx = f.context();
  assert.throws(() => reconcileRuns(ctx, { ...f.opts, isAlive: () => {
    writeFileSync(path.join(r.dir, 'log.jsonl'), '{bad json}\n');
    return false;
  } }), /invalid run log JSON/);
  assert.equal(f.entries().some(e => e.event === 'run-ended'), false);
});

for (const [name, reason, ending] of [
  ['routed', 'routed', { routed: ['T-000000000001'] }],
  ['minted', 'minted', { minted: ['T-000000000001'] }],
  ['sibling-mint', 'sibling-mint', {}],
  ['found+minted', 'minted', { found: ['New work'], minted: ['T-000000000001'] }],
  ['found+routed', 'routed', { found: ['New work'], routed: ['T-000000000001'] }],
  ['found+routed+minted', 'routed', { found: ['New work'], routed: ['T-000000000001'], minted: ['T-000000000002'] }],
]) test(`unit boundary records ${reason} once for ${name} and launches review even during wait`, async t => {
  const f = await programFixture(t), r = f.member();
  f.log('stage-start', { stage: 'engine' });
  const attempt = randomUUID();
  f.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1 });
  f.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1, plan: r.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: 'super' });
  r.append('supervisor-start', { session_id: 'super', first_unit: 1, run_id: r.runId }); f.alive.add(1234);
  r.append('agent-launched', { pid: 4567, unit: 1, budget_usd: 1 });
  r.append('unit-end', { unit: 1, pr: 5, merge_sha: 'merged', closed: [], routed: [], ...ending });
  if (reason === 'sibling-mint') f.member('sibling').append('task-minted', { unit: 1, task: 'T-000000000001', pr: 5, slot: 1 });
  const result = await boundaryProgram(f.id, { ...f.opts, runId: r.runId, unit: 1 });
  assert.equal(result.action, 'boundary-launched');
  assert.equal(f.entries().find(e => e.event === 'boundary-pending').reason, reason);
  assert.equal(f.entries().some(e => e.event === 'discovery-deferred'), false, 'only found-only work is deferred');
  await boundaryProgram(f.id, { ...f.opts, runId: r.runId, unit: 1 });
  assert.equal(f.entries().filter(e => e.event === 'boundary-pending').length, 1);
  assert.equal((await settleProgram(f.id, f.opts)).exit, 3);
  f.log('boundary-considered', { run_id: r.runId, unit: 1 });
  assert.equal((await settleProgram(f.id, f.opts)).exit, 0);
});

// EN-MVI04PCHPZOI AC1: a found-only unit-end is recorded as pending and deferred (discovery-deferred) in one
// locked section; no session launches for it, the successor's gate does not wait on it, and the stage-end session
// is the one that reads it, reserves its mint slots and logs boundary-considered.
test('found-only discoveries wait for the stage-end boundary: one session per stage, deferred per unit-end', async t => {
  const f = await programFixture(t), r = liveMember(f);
  r.append('agent-launched', { pid: 4567, unit: 1, budget_usd: 1 });
  r.append('unit-end', { unit: 1, pr: 5, merge_sha: 'merged', closed: [], routed: [], found: ['New work'] });
  const first = await boundaryProgram(f.id, { ...f.opts, runId: r.runId, unit: 1 });
  assert.equal(first.action, 'wait', JSON.stringify(first)); assert.equal(f.launches.length, 0, 'no session mid-stage for found-only work');
  const recorded = f.entries().filter(e => ['boundary-pending', 'discovery-deferred'].includes(e.event)).map(e => [e.event, e.run_id, e.unit, e.reason ?? e.review]);
  assert.deepEqual(recorded, [['boundary-pending', r.runId, 1, 'found'], ['discovery-deferred', r.runId, 1, 'stage-end']]);
  assert.equal(needsSession(f.context(), (await queryProgram(f.id, f.opts)).decision), false);
  assert.equal(boundary(r.ctx(), { unit: 2 }).action, 'go', 'the successor does not wait on a deferred discovery');
  await boundaryProgram(f.id, { ...f.opts, runId: r.runId, unit: 1 });
  assert.equal(f.entries().filter(e => e.event === 'discovery-deferred').length, 1, 'deferred once');
  assert.equal((await settleProgram(f.id, f.opts)).exit, 0, 'nothing for a session to do');
  r.append('unit-end', { unit: 2, pr: 6, merge_sha: 'merged', closed: [], routed: [], found: ['More work'] });
  r.append('stop', { unit: 2, reason: 'plan-complete' });
  r.append('supervisor-stop', { session_id: 'super', reason: 'plan-complete', cost_usd: 0.1 });
  f.alive.delete(1234);
  const end = await boundaryProgram(f.id, f.opts);
  assert.equal(end.action, 'boundary-launched'); assert.equal(f.launches.length, 1, 'the stage-end session is the one session');
  assert.deepEqual(f.entries().filter(e => e.event === 'discovery-deferred').map(e => e.unit), [1, 2], 'the final unit-end is deferred at the run end');
  assert.equal((await queryProgram(f.id, f.opts)).decision.action, 'stage-end');
  const status = await queryProgram(f.id, f.opts);
  assert.deepEqual(status.deferred_discoveries.map(e => [e.run_id, e.unit]), [[r.runId, 1], [r.runId, 2]], 'status lists every deferred unit-end for the stage-end session');
  assert.deepEqual(mintSlot(f.id, 'New work', { ...f.opts, runId: r.runId, unit: 1 }), { slot: 1 });
  f.log('boundary-considered', { run_id: r.runId, unit: 1 }); f.log('boundary-considered', { run_id: r.runId, unit: 2 });
  assert.deepEqual((await queryProgram(f.id, f.opts)).deferred_discoveries, []);
});

const claimTarget = 'T-000000000101', claimFound = 'T-000000000102';
function claimRecords(f) {
  return [
    { id: claimTarget, title: 'Planned target', status: 'TODO', owner: 'agent', depends_on: [claimFound], acceptance_criteria: [{ id: 'AC1', check: { command: 'node check.mjs', expected_exit: 0 } }] },
    { id: claimFound, title: 'Found prerequisite', status: 'TODO', owner: 'agent', depends_on: [], origin: { by: 'agent', program: f.id, run: 'member', unit: 1 }, blocks: [{ task: claimTarget, ac: 'AC1', evidence: 'node check.mjs' }] },
  ];
}
// EN-MVI04PCHPZOI AC3 (Socrates finding 3): the freeze and the pending line are one locked write, so lane B's gate
// can never read the claim as pending without its lane frozen; the ruling on the claim releases it.
test('a blocks claim freezes its target lane atomically with boundary-pending; the intake decision releases it', async t => {
  const f = await programFixture(t);
  f.edit(s => {
    s.snapshot.limits.lanes = 2; s.intake_baseline = [claimTarget];
    const lane = structuredClone(s.snapshot.stages[0].lanes[0]);
    lane.plan = 'plans/two-unit-b/PLAN.md'; lane.surfaces = ['briefs/**']; lane.plan_snapshot.units[0].scope = { tasks: [claimTarget] };
    s.snapshot.stages[0].lanes.push(lane);
  });
  f.opts.records = claimRecords(f);
  const a = liveMember(f), b = f.member('member-b', 'plans/two-unit-b/PLAN.md'), attempt = randomUUID();
  f.log('run-starting', { attempt, stage: 'engine', lane: 1, run_id: b.runId, first_unit: 1 });
  f.log('run-started', { attempt, stage: 'engine', lane: 1, run_id: b.runId, first_unit: 1, plan: b.ctx().run.plan, supervisor_pid: 1235, supervisor_session_id: 'super-b' });
  b.append('supervisor-start', { session_id: 'super-b', first_unit: 1, run_id: b.runId }); f.alive.add(1235);
  assert.equal(boundary(b.ctx(), { unit: 1 }).action, 'go');
  a.append('agent-launched', { pid: 4567, unit: 1, budget_usd: 1 });
  a.append('unit-end', { unit: 1, pr: 5, merge_sha: 'merged', closed: [], routed: [], minted: [claimFound] });
  const result = await boundaryProgram(f.id, { ...f.opts, runId: a.runId, unit: 1 });
  assert.equal(result.action, 'boundary-launched', 'a blocks claim is judged at once');
  const entries = f.entries(), freeze = entries.find(e => e.event === 'held'), pending = entries.find(e => e.event === 'boundary-pending');
  assert.ok(freeze && pending);
  assert.equal(entries.indexOf(pending), entries.indexOf(freeze) + 1, 'the freeze is written with the pending line, before it');
  assert.deepEqual(Object.fromEntries(['scope', 'stage', 'lane', 'reason', 'effective', 'task'].map(k => [k, freeze[k]])),
    { scope: 'lane', stage: 'engine', lane: 1, reason: 'claim', effective: 'now', task: claimFound });
  assert.match(freeze.detail, new RegExp(`${claimTarget}/AC1`)); assert.equal(pending.reason, 'minted');
  const gate = boundary(b.ctx(), { unit: 1 });
  assert.equal(gate.action, 'stop'); assert.equal(gate.reason, `stop-file: lane frozen by blocks claim ${claimFound}`);
  assert.equal(decide(b.ctx(), f.opts).reason, `stop-file: lane frozen by blocks claim ${claimFound}`, 'the supervisor launches nothing into a frozen lane');
  let lanes = (await queryProgram(f.id, f.opts)).lanes;
  assert.equal(lanes[1].holds[0].id, freeze.id); assert.equal(lanes[1].startable, false); assert.equal(lanes[0].holds.length, 0);
  await boundaryProgram(f.id, { ...f.opts, runId: a.runId, unit: 1 });
  assert.equal(f.entries().filter(e => e.event === 'held').length, 1, 'frozen once');
  f.log('intake-decision', { task: claimFound, outcome: 'rejected', reason: 'the check passes without it' });
  assert.equal(boundary(b.ctx(), { unit: 1 }).action, 'go', 'the ruling releases the lane');
  lanes = (await queryProgram(f.id, f.opts)).lanes; assert.equal(lanes[1].holds.length, 0);
});

test('a blocks claim on the claiming lane itself, or on a later stage, logs no freeze', async t => {
  const f = await programFixture(t);
  f.edit(s => { s.intake_baseline = [claimTarget]; s.snapshot.stages[0].lanes[0].plan_snapshot.units[1].scope = { tasks: [claimTarget] }; });
  f.opts.records = claimRecords(f);
  const a = liveMember(f);
  a.append('agent-launched', { pid: 4567, unit: 1, budget_usd: 1 });
  a.append('unit-end', { unit: 1, pr: 5, merge_sha: 'merged', closed: [], routed: [], minted: [claimFound] });
  assert.equal((await boundaryProgram(f.id, { ...f.opts, runId: a.runId, unit: 1 })).action, 'boundary-launched');
  assert.equal(f.entries().some(e => e.event === 'held'), false, 'one lane: the successor gate waits on the pending line instead');
  assert.equal(boundary(a.ctx(), { unit: 2 }).action, 'wait');
  const g = await programFixture(t);
  g.edit(s => { s.intake_baseline = [claimTarget]; s.snapshot.stages[1].lanes[0].plan_snapshot.units[0].scope = { tasks: [claimTarget] }; });
  g.opts.records = claimRecords(g);
  const c = liveMember(g);
  c.append('agent-launched', { pid: 4567, unit: 1, budget_usd: 1 });
  c.append('unit-end', { unit: 1, pr: 5, merge_sha: 'merged', closed: [], routed: [], minted: [claimFound] });
  await boundaryProgram(g.id, { ...g.opts, runId: c.runId, unit: 1 });
  assert.equal(g.entries().some(e => e.event === 'held'), false, 'a later stage has not started: intake-review precedes its stage-start');
});

test('waiters: next_wake installation, replacement, stale fire, cancellation and release', async t => {
  const f = await programFixture(t), until = new Date(f.opts.at + 60000).toISOString();
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until, reason: 'fixture quota', run_id: 'other' }));
  const d = await boundaryProgram(f.id, f.opts); assert.equal(d.action, 'wait'); assert.equal(f.state().waiter.at, until);
  const first = f.state().waiter, ctx = f.context();
  installWaiter(ctx, new Date(f.opts.at + 30000).toISOString(), f.opts);
  writeFileSync(path.join(f.dir, 'program.json'), JSON.stringify(ctx.state));
  assert.notEqual(ctx.state.waiter.generation, first.generation);
  assert.equal((await wakeProgram(f.id, { ...f.opts, fire: first.generation })).action, 'stale');
  rmSync(path.join(f.runRoot, 'HOLD'));
  const heldId = randomUUID(); f.log('held', { id: heldId, scope: 'program', reason: 'route', effective: 'now', detail: 'Product' });
  await wakeProgram(f.id, f.opts); assert.equal(f.state().waiter, null); assert.equal(f.launches.length, 0);
  assert.equal((await wakeProgram(f.id, { ...f.opts, release: heldId })).action, 'boundary-launched');
  assert.equal(f.entries().filter(e => e.event === 'released' && e.held_id === heldId).length, 1);
});

// A deterministic wake failure (program 2026-10-23-1: an installed validator refusing a new config key) fired and
// failed every 15 s for ten hours. Drive each fire at its waiter's own deadline with an injected failing launch.
async function failingWakes(f, error, limit = 20) {
  const intervals = [];
  for (let n = 0, waiter = f.state().waiter; waiter && n < limit; n++) {
    const at = Date.parse(waiter.at);
    await assert.rejects(wakeProgram(f.id, { ...f.opts, at, readings: { ...f.opts.readings, at }, fire: waiter.generation,
      launch: () => { throw error; } }), e => e === error);
    waiter = f.state().waiter;
    if (waiter) intervals.push(Date.parse(waiter.at) - at);
  }
  return intervals;
}
// A HOLD until `at + 1000` makes the boundary at `at` a plain wait that arms a waiter for then.
async function armWaiter(f, at, wake = boundaryProgram, extra = {}) {
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until: new Date(at + 1000).toISOString(), reason: 'fixture wait', run_id: 'other' }));
  const d = await wake(f.id, { ...f.opts, at, readings: { ...f.opts.readings, at }, ...extra });
  rmSync(path.join(f.runRoot, 'HOLD'));
  return d;
}

test('T-MVNDEFOWDIRF: a repeatedly failing waiter wake backs off and holds', async t => {
  const f = await programFixture(t);
  await armWaiter(f, f.opts.at);
  const error = new Error('projectMap: unknown key (docs/CONFIG.md lists them)');
  const intervals = await failingWakes(f, error);
  assert.deepEqual(intervals, [15_000, 30_000, 60_000, 120_000, 240_000, 480_000, 900_000], 'each retry waits longer, up to fifteen minutes');
  assert.equal(f.state().waiter, null, 'the attempt cap stops re-arming');
  const health = f.entries().filter(e => e.event === 'health' && e.code === 'waiter-wake-failed');
  assert.equal(health.length, 8, 'one health line per attempt, eight in all');
  assert.deepEqual(health.map(h => h.response), [...Array(7).fill('retry'), 'route']);
  for (const h of health) assert.deepEqual(validateProgramEvent(h), []);
  const held = f.entries().filter(e => e.event === 'held');
  assert.equal(held.length, 1, 'a single hold');
  assert.deepEqual(validateProgramEvent(held[0]), []);
  assert.equal(held[0].scope, 'program'); assert.equal(held[0].reason, 'route'); assert.equal(held[0].effective, 'now');
  assert.match(held[0].detail, /projectMap: unknown key/); assert.match(held[0].detail, /8 times/);
  const at = Date.parse(health.at(-1).ts);
  const shown = await queryProgram(f.id, { ...f.opts, at });
  assert.equal(shown.holds[0].id, held[0].id); assert.equal(shown.decision.action, 'wait'); assert.equal(shown.next_wake, null);
  // The operator fixes the cause and releases the hold: the boundary runs as it would have.
  assert.equal((await wakeProgram(f.id, { ...f.opts, at, release: held[0].id })).action, 'boundary-launched');
  assert.equal(f.entries().filter(e => e.event === 'held').length, 1);
});

test('T-MVNDEFOWDIRF: a successful fired wake and an operator wake each reset the wake backoff', async t => {
  const f = await programFixture(t);
  await armWaiter(f, f.opts.at);
  const error = new Error('transient wake failure');
  assert.deepEqual(await failingWakes(f, error, 2), [15_000, 30_000]);
  // The next fire succeeds (a HOLD makes it a plain wait), then a later failure starts again at fifteen seconds.
  let { at, generation } = f.state().waiter; at = Date.parse(at);
  assert.equal((await armWaiter(f, at, wakeProgram, { fire: generation })).action, 'wait');
  assert.deepEqual(await failingWakes(f, error, 2), [15_000, 30_000], 'a successful wake resets the backoff');
  // An operator wake resets it too, even when the boundary it runs fails.
  at = Date.parse(f.state().waiter.at);
  await assert.rejects(wakeProgram(f.id, { ...f.opts, at, readings: { ...f.opts.readings, at }, launch: () => { throw error; } }), e => e === error);
  assert.equal(f.state().waiter, null, 'an operator wake rethrows and arms nothing');
  await armWaiter(f, at);
  assert.deepEqual(await failingWakes(f, error, 1), [15_000], 'an operator wake resets the backoff');
  assert.equal(f.entries().filter(e => e.event === 'held').length, 0, 'transient failures need no operator release');
});

test('untimed admission re-arms without sessions eight times then holds; released recheck counter restarts', async t => {
  const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
  let at = f.opts.at;
  const opts = () => ({ ...f.opts, at, readings: { ...f.opts.readings, at, cpu_idle_pct: 1 }, sleep: async () => {} });
  assert.equal((await boundaryProgram(f.id, opts())).action, 'wait');
  const firstWaiter = f.state().waiter;
  at += 1000;
  await boundaryProgram(f.id, opts());
  assert.deepEqual(f.state().waiter, firstWaiter, 'duplicate notifications preserve the outstanding deadline');
  for (let n = 1; n <= 8; n++) {
    const waiter = f.state().waiter; assert.ok(waiter, `waiter ${n}`);
    at = Date.parse(waiter.at);
    await wakeProgram(f.id, { ...opts(), fire: waiter.generation });
    assert.equal((await queryProgram(f.id, opts())).admission_holds[0].recheck, n);
    assert.equal(f.entries().filter(e => e.event === 'admission').length, 1, 'identical holds do not grow the log');
  }
  assert.equal(f.state().waiter, null); assert.equal(f.launches.length, 0);
  const held = f.entries().find(e => e.event === 'held' && e.reason === 'headroom'); assert.ok(held);
  await wakeProgram(f.id, { ...opts(), release: held.id });
  assert.equal(f.entries().filter(e => e.event === 'admission').at(-1).recheck, 0); assert.ok(f.state().waiter);
  assert.equal(f.entries().filter(e => e.event === 'admission').length, 2, 'release starts a new hold episode');
});

test('admission holds log changed reasons or readings once and persist rechecks across next commands', async t => {
  const f = await programFixture(t); f.log('stage-start', { stage: 'engine' });
  let at = f.opts.at;
  const opts = memory => ({ ...f.opts, at, readings: { ...f.opts.readings, at, memory: { level: memory }, cpu_idle_pct: 60 }, write: true, recheck: true });
  await queryProgram(f.id, opts(2));
  at += MEMORY_WARN_INTERVAL_MS;
  assert.equal((await queryProgram(f.id, opts(2))).action, 'wait');
  const baseline = f.entries().filter(e => e.event === 'admission').length;
  at += 900_000;
  await queryProgram(f.id, { ...opts(2), readings: { ...opts(2).readings, cpu_idle_pct: 80 } });
  assert.equal(f.entries().filter(e => e.event === 'admission').length, baseline, 'timestamps and unrelated readings do not log another memory hold');
  const status = await queryProgram(f.id, { ...opts(2), write: false });
  assert.equal(status.admission_holds[0].recheck, 2);
  assert.equal(status.next_wake, new Date(at + 900_000).toISOString());
  await queryProgram(f.id, opts(4));
  await queryProgram(f.id, opts(4));
  assert.equal(f.entries().filter(e => e.event === 'admission').length, baseline + 1, 'changed memory pressure logs once');
  await queryProgram(f.id, { ...opts(1), readings: { ...opts(1).readings, cpu_idle_pct: 1 } });
  assert.deepEqual(f.entries().filter(e => e.event === 'admission').at(-1).codes, ['headroom-cpu']);
  await queryProgram(f.id, opts(1));
  assert.equal(f.entries().at(-1).decision, 'admit');
  assert.deepEqual((await queryProgram(f.id, f.opts)).admission_holds, []);
});

test('dry boundary launches the actual detached stub and records the computed action', async t => {
  const f = await programFixture(t);
  const fakeBin = path.join(f.home, 'bin'); mkdirSync(fakeBin);
  writeFileSync(path.join(fakeBin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const result = await boundaryProgram(f.id, { ...f.opts, dryRun: true, launch: info => heldProcess({ ...info, env: { ...info.env, ...f.env, PATH: `${fakeBin}:${process.env.PATH}` } }) }); // path-allow: bash, git and node run the scratch program while gh is stubbed
  assert.equal(result.action, 'boundary-launched');
  const log = path.join(f.dir, 'boundary-1.log');
  for (let n = 0; n < 100 && !readFileSync(log, 'utf8').includes('would_do'); n++) await new Promise(r => setTimeout(r, 50));
  const text = readFileSync(log, 'utf8'); assert.match(text, /"dry_run":true/); assert.match(text, /"action":"stage-start"/);
});

test('concurrent mint-slot commands have one winner for the discovery and cannot exceed the cap', async t => {
  const f = await programFixture(t); f.edit(s => { s.snapshot.limits.unattended_mints = 1; });
  const call = found => new Promise(resolve => {
    const child = spawn(process.execPath, [path.resolve('chain/program.mjs'), 'mint-slot', f.id, '--found', found], { cwd: f.root, env: f.env });
    let stdout = '', stderr = ''; child.stdout.on('data', x => { stdout += x; }); child.stderr.on('data', x => { stderr += x; });
    child.on('close', status => resolve({ status, stdout, stderr }));
  });
  const results = await Promise.all([call('same discovery'), call('same discovery'), call('different discovery')]);
  assert.deepEqual(results.map(r => r.status).sort(), [0, 1, 1]);
  assert.equal(JSON.parse(results.find(r => r.status === 0).stdout).slot, 1);
  assert.equal(f.entries().filter(e => e.event === 'mint-reserved').length, 1);
});

function planningWorktree(t, f, reason = `orbit:session=planner@${process.pid}`) {
  const worktree = path.join(loadProject(f.root).worktrees, `program-${f.id}`);
  f.git('worktree', 'add', '-qb', `chore/program-${f.id}`, worktree, 'origin/staging');
  t.after(() => rmSync(worktree, { recursive: true, force: true }));
  f.git('worktree', 'lock', '--reason', reason, worktree);
  f.alive.add(process.pid);
  return worktree;
}


test('BF-MUYWRCBO3U2R: settled planning tab still alive and locked does not stall found-work boundary', async t => {
  const f = await programFixture(t), worktree = planningWorktree(t, f), r = liveMember(f);
  const opts = { ...f.opts, worktree, workspace: programWorkspace, needsSession };
  assert.equal((await settleProgram(f.id, opts)).exit, 0);
  assert.equal(pidAlive(process.pid), true, 'the planning process is still alive');
  const lock = `locked orbit:session=planner@${process.pid}`;
  assert.ok(f.git('worktree', 'list', '--porcelain').includes(lock));
  r.append('unit-end', { unit: 1, pr: 5, merge_sha: 'merged', closed: [], routed: [], minted: ['T-000000000001'] });
  const result = await boundaryProgram(f.id, { ...opts, runId: r.runId, unit: 1 });
  assert.equal(result.action, 'boundary-launched');
  t.after(() => rmSync(f.launches[0].info.cwd, { recursive: true, force: true }));
  assert.notEqual(f.launches[0].info.cwd, worktree);
  assert.ok(f.git('worktree', 'list', '--porcelain').includes(lock), 'planning lock is never taken over');
  assert.deepEqual(f.entries().filter(e => e.event.startsWith('boundary-')).map(e => e.event), ['boundary-pending', 'boundary-launched']);
  assert.equal((await boundaryProgram(f.id, opts)).action, 'leased', 'only one live boundary lease');
  await assert.rejects(settleProgram(f.id, opts), /not from the leased session/, 'old planning tab cannot settle the new lease');
});

test('unsettled planning holder, including settle exit 3, is never taken over', async t => {
  const f = await programFixture(t), worktree = planningWorktree(t, f);
  const opts = { ...f.opts, worktree, workspace: programWorkspace, needsSession };
  assert.equal((await settleProgram(f.id, opts)).exit, 3);
  const d = await boundaryProgram(f.id, opts);
  assert.equal(d.reason, 'program-worktree-held');
  assert.equal(f.launches.length, 0); assert.ok(f.state().waiter);
  assert.ok(f.git('worktree', 'list', '--porcelain').includes(`locked orbit:session=planner@${process.pid}`));
});

for (const reason of ['foreign-owner', 'orbit:session=unidentifiable']) test(`planning worktree refuses ${reason}`, async t => {
  const f = await programFixture(t); planningWorktree(t, f, reason);
  const d = await boundaryProgram(f.id, { ...f.opts, workspace: programWorkspace, needsSession });
  assert.equal(d.reason, 'workspace-refused'); assert.match(d.detail, /not Orbit's to hand out|unidentifiable session/);
  assert.equal(f.entries().filter(e => e.event === 'held' && e.reason === 'workspace').length, 1);
  assert.equal(f.launches.length, 0);
  assert.ok(f.git('worktree', 'list', '--porcelain').includes(`locked ${reason}`));
});

test('planning settlement cannot release a different holder or a later lock by the same session', async t => {
  const f = await programFixture(t), worktree = planningWorktree(t, f); liveMember(f);
  const opts = { ...f.opts, worktree, workspace: programWorkspace, needsSession };
  assert.equal((await settleProgram(f.id, opts)).exit, 0);
  for (const reason of [`orbit:session=other@${process.pid}`, `orbit:session=planner@${process.pid}`]) {
    f.git('worktree', 'unlock', worktree); f.git('worktree', 'lock', '--reason', reason, worktree);
    assert.equal(programWorkspace(f.context(), opts).busy, true);
  }
});

test('planning settlement from a subdirectory releases its holder; settlement elsewhere or with a wrong session does not', async t => {
  const f = await programFixture(t), worktree = planningWorktree(t, f); liveMember(f);
  assert.equal((await settleProgram(f.id, { ...f.opts, worktree: f.root })).exit, 0);
  assert.equal(f.state().planning_settled, undefined);
  await assert.rejects(settleProgram(f.id, { ...f.opts, worktree, session: 'another-session' }), /not from the planning worktree holder/);
  assert.equal(f.state().planning_settled, undefined);
  const subdir = path.join(worktree, 'plans');
  assert.equal((await settleProgram(f.id, { ...f.opts, worktree: subdir })).exit, 0);
  assert.equal(f.state().planning_settled.session_id, 'planner');
});

test('held worktree status exposes holder and age; eight automatic rechecks park until operator wake', async t => {
  const f = await programFixture(t), worktree = planningWorktree(t, f);
  let at = Date.now();
  const opts = () => ({ ...f.opts, at, workspace: programWorkspace, sleep: async () => {} });
  let d = await boundaryProgram(f.id, opts());
  assert.equal(d.reason, 'program-worktree-held');
  const status = f.cli(['status', f.id, '--json']); assert.equal(status.status, 0, status.stderr);
  const held = JSON.parse(status.stdout).worktree_wait;
  assert.equal(held.session_id, 'planner'); assert.equal(held.pid, process.pid);
  assert.equal(held.worktree, worktree); assert.ok(held.held_ms >= 0); assert.ok(held.held_since);
  for (let n = 1; n <= 8; n++) {
    const waiter = f.state().waiter; assert.ok(waiter, `waiter ${n}`);
    at = Date.parse(waiter.at) - 1;
    await boundaryProgram(f.id, opts());
    assert.deepEqual(f.state().waiter, waiter, 'member notifications do not postpone the wake');
    at = Date.parse(waiter.at);
    d = await wakeProgram(f.id, { ...opts(), fire: waiter.generation });
    assert.equal(f.state().worktree_wait.rechecks, n);
  }
  assert.equal(d.next_wake, null); assert.equal(f.state().waiter, null);
  const later = await queryProgram(f.id, opts());
  assert.ok(later.worktree_wait.held_ms >= 120000);
  assert.equal(later.worktree_wait.parked, true);
  const count = f.waiters.length;
  await boundaryProgram(f.id, opts()); assert.equal(f.waiters.length, count, 'notifications cannot restart the loop');
  assert.equal((await wakeProgram(f.id, opts())).reason, 'program-worktree-held');
  assert.equal(f.state().worktree_wait.rechecks, 0); assert.ok(f.state().waiter);
  assert.equal(f.launches.length, 0, 'wake never takes a live unsettled holder');
  f.git('worktree', 'unlock', worktree);
  const launched = await wakeProgram(f.id, opts());
  assert.equal(launched.action, 'boundary-launched');
  t.after(() => rmSync(f.launches[0].info.cwd, { recursive: true, force: true }));
  assert.equal((await queryProgram(f.id, opts())).worktree_wait, null);
});

test('boundary deferral logs only its start holder changes and parking with schema checked fields', async t => {
  const f = await programFixture(t);
  let at = f.opts.at, holder = { worktree: f.root, session_id: 'planner', pid: 1234, held_since: new Date(at).toISOString(), lock_token: 'first' };
  const opts = () => ({ ...f.opts, at, workspace: () => ({ busy: true, holder }), sleep: async () => {} });
  const deferred = () => f.entries().filter(e => e.event === 'boundary-deferred');
  await boundaryProgram(f.id, opts());
  assert.equal(deferred().length, 1);
  assert.equal(deferred()[0].holder_session_id, 'planner');
  for (let n = 0; n < 3; n++) { at += 15_000; await boundaryProgram(f.id, opts()); }
  assert.equal(deferred().length, 1);
  holder = { ...holder, session_id: 'another-planner', pid: 2345, lock_token: 'second' };
  await boundaryProgram(f.id, opts());
  assert.equal(deferred().length, 2);
  for (let n = 1; n <= 8; n++) {
    const waiter = f.state().waiter; at = Date.parse(waiter.at);
    await wakeProgram(f.id, { ...opts(), fire: waiter.generation });
    assert.equal(deferred().length, n === 8 ? 3 : 2);
  }
  await boundaryProgram(f.id, opts());
  assert.equal(deferred().length, 3);
  assert.equal(deferred().at(-1).parked, true);
  assert.equal(deferred().at(-1).rechecks, 8);
  assert.equal(deferred().at(-1).next_wake, null);
  for (const e of deferred()) assert.deepEqual(validateProgramEvent(e), []);
  assert.ok(validateProgramEvent({ ...deferred()[0], parked: 'yes' }).length);
  await wakeProgram(f.id, opts());
  assert.equal(deferred().length, 4, 'operator wake records a new deferral episode');
});

test('boundary worktree is isolated and reserved; live owners wait and foreign locks refuse', async t => {
  const f = await programFixture(t), w = programWorkspace(f.context(), f.opts);
  t.after(() => rmSync(w.worktree, { recursive: true, force: true }));
  assert.notEqual(w.worktree, f.root); assert.equal(path.basename(w.worktree), `program-${f.id}-boundary`);
  assert.match(f.git('worktree', 'list', '--porcelain'), /locked orbit:launch=/);
  f.git('worktree', 'unlock', w.worktree);
  f.git('worktree', 'lock', '--reason', 'orbit:session=planner@1234', w.worktree); f.alive.add(1234);
  assert.equal(programWorkspace(f.context(), f.opts).busy, true);
  const d = await boundaryProgram(f.id, { ...f.opts, workspace: programWorkspace, needsSession });
  assert.equal(d.reason, 'program-worktree-held'); assert.equal(f.launches.length, 0); assert.ok(f.state().waiter);
  f.git('worktree', 'unlock', w.worktree); f.git('worktree', 'lock', '--reason', 'foreign-owner', w.worktree);
  assert.throws(() => programWorkspace(f.context(), f.opts), /not Orbit's to hand out/);
});

// BF-MVGDUK46QF5L: a boundary landed its hold from chore/program-<id>-boundary-hold and ended there.
function offBranchBoundary(t, f, { holder = 4321 } = {}) {
  const w = programWorkspace(f.context(), f.opts);
  t.after(() => rmSync(w.worktree, { recursive: true, force: true }));
  execFileSync('git', ['-C', w.worktree, 'switch', '-qc', `${w.branch}-hold`]);
  f.git('worktree', 'unlock', w.worktree); f.git('worktree', 'lock', '--reason', `orbit:session=boundary@${holder}`, w.worktree);
  return w;
}
const branchOf = worktree => execFileSync('git', ['-C', worktree, 'branch', '--show-current'], { encoding: 'utf8' }).trim();

test('BF-MVGDUK46QF5L R1: an off-branch boundary worktree with a dead holder and a clean tree is restored and launches', async t => {
  const f = await programFixture(t), w = offBranchBoundary(t, f);
  const d = await boundaryProgram(f.id, { ...f.opts, workspace: programWorkspace, needsSession });
  assert.equal(d.action, 'boundary-launched');
  assert.equal(f.launches[0].info.cwd, w.worktree);
  assert.equal(branchOf(w.worktree), w.branch);
  assert.ok(f.git('branch', '--list', `${w.branch}-hold`).trim(), 'the branch it left keeps its commits');
  assert.equal(f.entries().filter(e => e.event === 'held').length, 0);
});

for (const [name, setup] of [
  ['a dirty tree', (f, w) => writeFileSync(path.join(w.worktree, 'stray.txt'), 'uncommitted\n')],
  ['a live holder', f => f.alive.add(4321)],
]) test(`BF-MVGDUK46QF5L R2: an off-branch boundary worktree with ${name} is refused, logged as held and shown in status`, async t => {
  const f = await programFixture(t), w = offBranchBoundary(t, f);
  setup(f, w);
  let at = f.opts.at;
  const opts = () => ({ ...f.opts, at, workspace: programWorkspace, needsSession, sleep: async () => {} });
  const d = await boundaryProgram(f.id, opts());
  assert.equal(f.launches.length, 0);
  assert.equal(branchOf(w.worktree), `${w.branch}-hold`, 'a refused worktree is left as it is');
  assert.equal(d.action, 'wait'); assert.equal(d.reason, 'workspace-refused');
  const held = f.entries().filter(e => e.event === 'held');
  assert.equal(held.length, 1);
  assert.deepEqual(validateProgramEvent(held[0]), []);
  assert.equal(held[0].reason, 'workspace'); assert.equal(held[0].scope, 'program');
  assert.match(held[0].detail, /not on its recorded branch/);
  assert.equal(f.state().waiter, null, 'no waiter that cannot succeed');
  const status = f.cli(['status', f.id, '--json']); assert.equal(status.status, 0, status.stderr);
  const shown = JSON.parse(status.stdout);
  assert.equal(shown.decision.action, 'wait'); assert.equal(shown.decision.held.id, held[0].id);
  assert.match(statusDetail(shown), /Waiting on: workspace: .*not on its recorded branch.*--release/);
  // A repeated notification records no second hold; the operator's release retries once the tree is fixed.
  assert.equal((await boundaryProgram(f.id, opts())).action, 'wait');
  assert.equal(f.entries().filter(e => e.event === 'held').length, 1);
  rmSync(path.join(w.worktree, 'stray.txt'), { force: true }); f.alive.delete(4321);
  at += 60_000;
  const launched = await wakeProgram(f.id, { ...opts(), release: held[0].id });
  assert.equal(launched.action, 'boundary-launched');
  assert.equal(branchOf(w.worktree), w.branch);
});

test('BF-MVGDUK46QF5L R3: a refusal met by the waiter is logged as held, not lost', async t => {
  const f = await programFixture(t), w = programWorkspace(f.context(), f.opts);
  t.after(() => rmSync(w.worktree, { recursive: true, force: true }));
  f.git('worktree', 'unlock', w.worktree); f.git('worktree', 'lock', '--reason', 'orbit:session=boundary@4321', w.worktree); f.alive.add(4321);
  let at = f.opts.at;
  const opts = () => ({ ...f.opts, at, workspace: programWorkspace, needsSession, sleep: async () => {} });
  assert.equal((await boundaryProgram(f.id, opts())).reason, 'program-worktree-held');
  const waiter = f.state().waiter; assert.ok(waiter);
  execFileSync('git', ['-C', w.worktree, 'switch', '-qc', `${w.branch}-hold`]);
  at = Date.parse(waiter.at);
  const d = await wakeProgram(f.id, { ...opts(), fire: waiter.generation });
  assert.equal(d.reason, 'workspace-refused');
  assert.equal(f.launches.length, 0); assert.equal(branchOf(w.worktree), `${w.branch}-hold`);
  assert.equal(f.entries().filter(e => e.event === 'held' && e.reason === 'workspace').length, 1);
  assert.equal(f.state().waiter, null);
});

test('uninitialized runtime commands leave no directory that could block a later init', async t => {
  const f = await programFixture(t);
  for (const args of [['boundary', '--program', 'missing'], ['wake', 'missing'], ['settle', 'missing'], ['mint-slot', 'missing', '--found', 'x']]) {
    const r = f.cli(args); assert.equal(r.status, 1, r.stderr);
    assert.equal(existsSync(path.join(f.opts.programsRoot, 'missing')), false);
  }
});
// Section 10's real playbook: record the brief's durable response, then re-enter the reducer.
const healthFields = d => ({ ...d.episode, code: d.code, source_code: d.episode.code, response: d.action,
  count: d.count, run_id: d.run_id, ending_id: d.ending_id, detail: d.detail,
  ...('until' in d ? { until: d.until } : {}) });
function takeHealth(c, d) {
  const fields = healthFields(d);
  assert.deepEqual(validateProgramEvent(event('health', fields)), []);
  c.entries.push(event('health', fields));
}
function takeRoute(c, d) {
  const { stage, lane, first_unit } = d.episode;
  if (d.skip) c.entries.push(event('unit-skipped', { stage, lane, run_id: d.run_id, unit: first_unit,
    tasks: c.state.snapshot.stages.find(s => s.id === stage).lanes[lane].plan_snapshot.units[first_unit - 1].scope.tasks, reason: d.code }));
  if (d.hold) c.entries.push(event('held', { id: randomUUID(), stage, lane, scope: 'lane', reason: 'route', effective: 'now', detail: d.detail }));
  takeHealth(c, d);
}
test('playbook: second-crash routes ops and holds only its lane; releasing does not route it again', () => {
  const c = started(context({ siblings: 2 })); run(c, { reason: 'second-crash: two crashed agents' });
  const d = next(c); assert.equal(d.action, 'route'); assert.equal(d.class, 'ops'); assert.equal(d.hold, true);
  assert.deepEqual(d.episode, { stage: 'stage-0', lane: 0, first_unit: 1, code: 'second-crash' });
  takeRoute(c, d);
  assert.equal(evaluate(c).lanes[0].startable, false);
  assert.equal(next(c).lane, 1, 'unaffected sibling starts');
  c.entries.push(event('released', { held_id: c.entries.find(e => e.event === 'held').id, detail: 'fixed' }));
  assert.equal(next(c).action, 'start'); assert.equal(next(c).lane, 0);
});
test('playbook: test-failure retries from first_unit once across runs, then skips and advances once', () => {
  const c = started(context()); run(c, { reason: 'test-failure: PR 10 red' });
  const d = next(c); assert.equal(d.action, 'retry'); assert.equal(d.cap, 1); assert.equal(d.until, time(2));
  takeHealth(c, d);
  const waiting = next(c); assert.equal(waiting.action, 'wait'); assert.equal(waiting.next_wake, d.until);
  const resumed = next(c, { at: Date.parse(d.until) }); assert.equal(resumed.action, 'start'); assert.equal(resumed.first_unit, 1);
  run(c, { reason: 'test-failure: PR 10 still red' });
  const exhausted = next(c); assert.equal(exhausted.action, 'route'); assert.equal(exhausted.skip, true); assert.equal(exhausted.hold, undefined);
  assert.equal(exhausted.count, 2); assert.equal(exhausted.attempts, 1);
  takeRoute(c, exhausted);
  assert.equal(next(c).action, 'start'); assert.equal(next(c).first_unit, 2);
  assert.equal(evaluate(c).lanes[0].response, null, 'skip must not create a fresh episode for the old ending');
  run(c, { reason: 'test-failure: next unit' });
  assert.equal(next(c).action, 'retry'); assert.equal(next(c).episode.first_unit, 2);
});
test('playbook: a cap already spent by an earlier run survives a boundary session ending', () => {
  const c = started(context()), old = run(c, { reason: 'hang' });
  takeHealth(c, next(c));
  c.entries.push(event('boundary-ended', { lease: 1, cost_usd: 0, last_action: 'wait', next_wake: time(2) }));
  const replacement = run(c, { reason: 'hang' }); assert.notEqual(old.run_id, replacement.run_id);
  const reloaded = JSON.parse(JSON.stringify(c));
  const d = next(reloaded); assert.equal(d.action, 'route'); assert.equal(d.hold, true); assert.equal(d.count, 2);
});
test('playbook: guard refusal under launch-failed routes immediately without a retry', () => {
  const c = started(context()); run(c, { reason: "launch-failed: BLOCKED: a rule (Orbit's rule-bypass guard). Do not retry this another way." });
  const d = next(c); assert.equal(d.action, 'route'); assert.equal(d.hold, true); assert.equal(d.count, 1);
  takeRoute(c, d); assert.equal(next(c).action, 'wait');
  assert.equal(c.entries.some(e => e.event === 'health' && e.response === 'retry'), false);
});
test('playbook: unknown source code is retained and the fallback response is taken once', () => {
  const c = started(context()); run(c, { reason: 'new-fault: original evidence' });
  const d = next(c); assert.equal(d.code, 'playbook-unknown'); assert.equal(d.episode.code, 'new-fault');
  takeRoute(c, d); assert.equal(next(c).action, 'wait');
  c.entries.push(event('released', { held_id: c.entries.find(e => e.event === 'held').id, detail: 'cleared' }));
  assert.equal(next(c).action, 'start');
});
test('playbook: refreshed or reported external landing continues once; no refresh command is invented', () => {
  for (const canRefresh of [true, false]) {
    const c = started(context()); run(c, { reason: 'external: task landed elsewhere' });
    const d = next(c, { canRefresh }); assert.equal(d.action, canRefresh ? 'refresh' : 'report');
    takeHealth(c, d); assert.equal(next(c, { canRefresh }).action, 'start');
  }
});
test('playbook: program gate stops and plan-complete log no health', () => {
  for (const reason of ['stop-file: program', 'wall-clock: program', 'budget: program', 'recovery-complete']) {
    const c = started(context()); run(c, { reason });
    assert.equal(next(c).action, 'start'); assert.equal(c.entries.some(e => e.event === 'health'), false);
  }
  const c = started(context()); run(c, { reason: 'plan-complete', ends: [{}, {}] });
  assert.equal(next(c).action, 'stage-end'); assert.equal(c.entries.some(e => e.event === 'health'), false);
});
test('playbook: usage-limit parks once through HOLD and leaves the next stage at one lane', () => {
  const c = started(context()); run(c, { reason: 'usage-limit: resets ' + time(10) }); c.hold = { until: time(10), reason: 'quota' };
  const d = next(c); assert.equal(d.action, 'park'); assert.equal(d.until, time(10)); assert.equal(d.next_wake, time(10));
  takeHealth(c, d); assert.equal(next(c).action, 'wait');
  assert.equal(next(c, { at: Date.parse(time(10)) }).action, 'start');
  c.entries.push(event('admission', { stage: 'stage-0', decision: 'admit', occupied_after: 1, codes: [] }), event('stage-end', { stage: 'stage-0', clean: true }));
  assert.equal(laneLimit(c.entries, 8), 1);
});
test('playbook: reused run id still has a distinct refused attempt; guard wins after a retry', () => {
  const c = started(context());
  const refuse = detail => c.entries.push(event('start-refused', { stage: 'stage-0', lane: 0, first_unit: 1, run_id: 'same-run', attempt: randomUUID(), code: 'launch-failed', detail }));
  refuse('supervisor launch failed'); const d = next(c); takeHealth(c, d);
  refuse('dispatch guard refused launch'); const second = next(c);
  assert.notEqual(second.ending_id, d.ending_id); assert.equal(second.action, 'route');
  takeRoute(c, second); assert.equal(next(c).action, 'wait');
});
test('playbook CLI: a real refused start survives reload, retries three times, then routes and holds', async t => {
  const p = project(t);
  await initProgram(p.file, { ...p.opts, records: undefined }); // Setup only: init reads the backlog records as the CLI does.
  assert.equal(p.cli('log', 'fixture-program', 'stage-start', '--json', JSON.stringify({ stage: 'engine' })).status, 0);
  // This scratch repository deliberately has no origin. No network or real checkout is involved.
  for (let attempt = 1; attempt <= 4; attempt++) {
    const r = spawnExited(process.execPath, [path.resolve('chain/start.mjs'), 'plans/two-unit/PLAN.md', `attempt-${attempt}`, '--no-smoke', '--program', 'fixture-program'], { cwd: p.root, env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stderr + r.stdout); assert.match(r.stdout, /fetch-failed/);
    const refused = readLog(p.dir).filter(e => e.event === 'start-refused').at(-1);
    assert.equal(refused.code, 'fetch-failed'); assert.equal(refused.first_unit, 1);
    const n = p.cli('next', 'fixture-program'); assert.equal(n.status, 0, n.stderr);
    const d = JSON.parse(n.stdout);
    assert.equal(d.action, attempt <= 3 ? 'retry' : 'route'); assert.equal(d.count, attempt);
    assert.equal(d.episode.code, refused.code); assert.equal(d.detail, refused.detail);
    if (d.hold) assert.equal(p.cli('log', 'fixture-program', 'held', '--json', JSON.stringify({ id: randomUUID(), scope: 'lane', stage: 'engine', lane: 0, reason: 'route', effective: 'now', detail: d.detail })).status, 0);
    const logged = p.cli('log', 'fixture-program', 'health', '--json', JSON.stringify(healthFields(d)));
    assert.equal(logged.status, 0, logged.stderr);
    // Logging again cannot consume another retry after a session loses its acknowledgement.
    assert.equal(p.cli('log', 'fixture-program', 'health', '--json', JSON.stringify(healthFields(d))).status, 0);
    assert.equal(readLog(p.dir).filter(e => e.event === 'health').length, attempt);
    const after = await queryProgram('fixture-program', { ...p.opts, write: true });
    assert.equal(after.action, 'wait');
    if (attempt <= 3) {
      assert.equal(after.next_wake, d.until);
      const ready = await queryProgram('fixture-program', { ...p.opts, write: true, at: Date.parse(d.until) });
      assert.equal(ready.action, 'start'); assert.equal(ready.first_unit, 1);
      assert.equal(ready.run_id, `fixture-program-engine-0-${attempt + 1}`);
      // Advance only the scratch log's backoff before the next real CLI launch. The
      // launch gate must obey it too; do not sleep through production retry delays.
      const entries = readLog(p.dir);
      entries.findLast(e => e.event === 'health').until = new Date(Date.now() - 1).toISOString();
      writeFileSync(path.join(p.dir, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
    } else assert.equal(after.next_wake, null);
  }
});

test('playbook: a session interrupted between skip and health retains the ending unit', () => {
  const c = started(context()); run(c, { reason: 'budget: unit allowance spent' });
  const d = next(c); assert.equal(d.episode.first_unit, 1); assert.equal(d.skip, true);
  c.entries.push(event('unit-skipped', { stage: 'stage-0', lane: 0, run_id: d.run_id, unit: 1, tasks: [], reason: d.code }));
  const afterCrash = next(JSON.parse(JSON.stringify(c)));
  assert.deepEqual(afterCrash.episode, d.episode); assert.equal(afterCrash.ending_id, d.ending_id);
  takeHealth(c, afterCrash); assert.equal(next(c).first_unit, 2);
});
