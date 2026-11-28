// The batch orchestrator's run driver: a two-unit plan must go through the launcher's dry
// run end to end, and the supervisor's and agents' decisions (next, boundary) and the
// run-log contract must hold on their own. Hermetic: temp run dirs, the stub agent, no
// model, no checkout check, no network.
import { pgrepFixture } from './helpers/pgrep-fixture.mjs';
import { probe } from './helpers/probe.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { spawnExited } from "./helpers/child-status.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stringify } from 'yaml';
import { chainEnv, PROJECT } from "./helpers/chain-project.mjs";
import { makeProject } from './helpers/project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { endPids } from './helpers/owned-processes.mjs';
import { checkPlan, parsePlan, REPO_ROOT, STANDARD_STOP_CODES } from "../chain/plan-check.mjs";
import { boundary, launchBoundary, decide, observeQueue, pidAlive, readLog, renderHandover, runIsLive, summarise, validateEvent } from "../chain/run.mjs";
import { holdPath, NOT_A_HIT, readHold, resetTime, USAGE_LIMIT_PATTERNS, usageLimitIn, writeHold } from "../chain/usage-limit.mjs";
import { programFixture } from './helpers/program-fixture.mjs';
import { project as programProject } from './helpers/program-test-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';

const CHAIN = fileURLToPath(new URL("../chain/", import.meta.url));
const RUN = path.join(CHAIN, "run.mjs");
const LAUNCHER = path.join(CHAIN, "launch-agent.sh");
const FIXTURE = "plans/two-unit/PLAN.md";

const orphanStart = { event: 'supervisor-start', run_id: 'orphan', session_id: 'sup', pid: 4242, ts: '2026-10-08T00:00:00Z' };

test('agent-launched cli_version is optional for old logs and must be a nonempty string when present', () => {
  const launch = { ts: '2026-10-23T00:00:00Z', event: 'agent-launched', session_id: 's',
    unit: 1, pid: 1, model: 'm', budget_usd: 1 };
  assert.deepEqual(validateEvent(launch), [], 'old logs have an unknown CLI version');
  assert.deepEqual(validateEvent({ ...launch, cli_version: '2.1.285 (Claude Code)' }), []);
  for (const cli_version of ['', null, 0, {}, []]) {
    assert.ok(validateEvent({ ...launch, cli_version }).some(error => error.startsWith('cli_version:')));
  }
});

test('unit-end lesson is an optional nonempty name or none; invalid values are rejected', () => {
  const end = { ts: '2026-10-08T00:00:00Z', event: 'unit-end', session_id: 'agent', unit: 1,
    pr: null, merge_sha: null, closed: [], routed: [] };
  assert.deepEqual(validateEvent(end), [], 'older writers leave the lesson unknown');
  for (const lesson of ['Check uncertain assumptions', 'none']) assert.deepEqual(validateEvent({ ...end, lesson }), []);
  for (const lesson of ['', null, 1, [], {}]) {
    assert.ok(validateEvent({ ...end, lesson }).some(error => error.startsWith('lesson:')), JSON.stringify(lesson));
  }
});
const orphanHandover = [orphanStart, { event: 'handover-ready', unit: 2, next_unit: 3, ts: '2026-10-08T02:38:00Z' }];

test('EN-MVHRENGU7JFE: agent-launched and agent-usage may carry model_provider, a nonempty string', () => {
  const usage = { input: 1, cache_creation: 0, cache_read: 0, output: 1 };
  const launched = { ts: '2026-10-21T17:00:00Z', event: 'agent-launched', session_id: 's', unit: 1, pid: 1, model: 'm', budget_usd: null, provider: 'codex' };
  const used = { ts: '2026-10-21T17:00:00Z', event: 'agent-usage', session_id: 's', unit: 1, provider: 'codex', usage, cost_usd: null };
  for (const e of [launched, used]) {
    assert.deepEqual(validateEvent(e), [], 'absent: the harness\'s own account');
    assert.deepEqual(validateEvent({ ...e, model_provider: 'openweight' }), []);
    for (const bad of ['', null, 1, {}]) assert.ok(validateEvent({ ...e, model_provider: bad }).some(x => x.startsWith('model_provider:')), JSON.stringify(bad));
  }
});


test('BF-MUZ3K8GI8I0Z: handover-ready without supervisor-stop is not live after the supervisor dies', () => {
  assert.equal(runIsLive(orphanHandover, { isAlive: () => false }), false);
});

test('run liveness probes the live supervisor PID and start time, from the start event or run.json', () => {
  const seen = [];
  const isAlive = (...args) => { seen.push(args); return true; };
  assert.equal(runIsLive(orphanHandover, { isAlive }), true);
  const { pid, ...start } = orphanStart;
  assert.equal(runIsLive([start], { run: { supervisor_pid: pid, supervisor_started_at: start.ts }, isAlive }), true);
  assert.deepEqual(seen, [[pid, start.ts], [pid, start.ts]]);
});

test('run liveness: supervisor-stop wins over a live PID, and a new start probes its own PID', () => {
  const stopped = [...orphanHandover, { event: 'supervisor-stop' }];
  assert.equal(runIsLive(stopped, { isAlive: () => assert.fail('stopped runs need no probe') }), false);
  assert.equal(runIsLive([...stopped, { ...orphanStart, pid: 4343 }], { isAlive: pid => pid === 4242 }), false);
});

test('run liveness: program run-ended wins, and the matching run-started supplies legacy supervisor identity', () => {
  const { pid, ...start } = orphanStart;
  const programEntries = [{ event: 'run-started', run_id: 'orphan', supervisor_session_id: 'sup', supervisor_pid: pid, ts: start.ts }];
  const opts = { programEntries, isAlive: (p, ts) => p === pid && ts === start.ts };
  assert.equal(runIsLive([start], opts), true);
  assert.equal(runIsLive([start], { ...opts, isAlive: () => false }), false);
  assert.equal(runIsLive([start], { ...opts, programEntries: [...programEntries, { event: 'run-ended', run_id: 'other' }] }), true);
  programEntries.push({ event: 'run-ended', run_id: 'orphan' });
  assert.equal(runIsLive([start], opts), false);
});

test('run liveness refuses missing or invalid supervisor identity and detects PID reuse', () => {
  for (const pid of [undefined, null, 0, -1, '4242']) {
    assert.equal(runIsLive([{ ...orphanStart, pid, session_id: null }], { isAlive: () => assert.fail('invalid PID must not be probed') }), false);
  }
  assert.equal(runIsLive([{ ...orphanStart, ts: 'invalid' }], { isAlive: () => assert.fail('invalid time must not be probed') }), false);
  const ts = new Date().toISOString();
  assert.equal(runIsLive([{ ...orphanStart, pid: process.pid, ts }]), true);
  assert.equal(runIsLive([{ ...orphanStart, pid: process.pid, ts: '2000-01-01T00:00:00Z' }]), false);
});

test('run liveness: legacy standalone supervisors use only their matching live session registry record', (t) => {
  const sessions = mkdtempSync(path.join(tmpdir(), 'run-supervisor-'));
  t.after(() => rmSync(sessions, { recursive: true, force: true }));
  const { pid, ...start } = orphanStart;
  writeFileSync(path.join(sessions, 'broken.json'), '{');
  writeFileSync(path.join(sessions, 'other.json'), JSON.stringify({ sessionId: 'other', pid: 4343 }));
  assert.equal(runIsLive([start], { sessions, isAlive: () => true }), false);
  writeFileSync(path.join(sessions, 'supervisor.json'), JSON.stringify({ sessionId: 'sup', pid }));
  assert.equal(runIsLive([start], { sessions, isAlive: (p, ts) => p === pid && ts === start.ts }), true);
  assert.equal(runIsLive([start], { sessions, isAlive: () => false }), false);
});

/** A process env for one temp runs dir, with no chain variables leaking in from a real run. */
const runsEnv = (runsDir, extra = {}) => chainEnv({ CHAIN_RUNS_DIR: runsDir, ...extra });

function newRun(runId, { authorise = true, initArgs = [], env = {}, runsDir = mkdtempSync(path.join(tmpdir(), "chain-runs-")) } = {}) {
  const res = spawnExited("node", [RUN, "init", FIXTURE, runId, ...initArgs], { cwd: REPO_ROOT, encoding: "utf8", env: runsEnv(runsDir, env) });
  assert.equal(res.status, 0, res.stderr);
  const dir = path.join(runsDir, runId);
  if (authorise) writeFileSync(path.join(dir, "authorisation.md"), "# Run authorisation\n\nGranted for the test by the test.\n");
  return { runsDir, dir };
}

const node = (runsDir, args, env = {}) => spawnExited("node", [RUN, ...args], { cwd: REPO_ROOT, encoding: "utf8", env: runsEnv(runsDir, env) });
const supervise = (runsDir, runId, env = {}) => node(runsDir, ["supervise", runId, "--dry-run", "--ack-timeout-seconds", "20", "--timeout-seconds", "90"], env);
const events = (entries, name) => entries.filter((e) => e.event === name);

function assertContract(entries, stopCodes = [...STANDARD_STOP_CODES]) {
  for (const e of entries) assert.deepEqual(validateEvent(e, { stopCodes }), [], `line breaks the contract: ${JSON.stringify(e)}`);
}

test("two-unit dry run: handover written, successor launched, summary event logged", () => {
  const { runsDir, dir } = newRun("dry-two");
  const res = supervise(runsDir, "dry-two");
  assert.equal(res.status, 0, res.stderr);
  const log = readLog(dir);
  assertContract(log);

  // Unit 1's agent handed over: it wrote handover-2.md through run.mjs and said so.
  const handover = readFileSync(path.join(dir, "handover-2.md"), "utf8");
  assert.match(handover, /^# Handover: run dry-two, unit 2$/m);
  assert.match(handover, /plan unit `second`/);
  assert.match(handover, new RegExp(`Read, in order: \`${FIXTURE}\``));
  assert.match(handover, /briefs\/AGENT-BRIEF\.md/);
  assert.match(handover, /orbit chain run ack dry-two --goal/);
  const ready = events(log, "handover-ready");
  assert.equal(ready.length, 1);
  assert.deepEqual([ready[0].unit, ready[0].next_unit], [1, 2]);

  // The supervisor launched the successor, after the handover, and completed both handshakes.
  const launched = events(log, "agent-launched");
  assert.deepEqual(launched.map((e) => e.unit), [1, 2]);
  assert.ok(launched.every((e) => e.dry_run === true && e.model === "claude-opus-5-5[1m]" && e.budget_usd === 1));
  assert.ok(log.indexOf(ready[0]) < log.indexOf(launched[1]), "the successor launches only after handover-ready");
  assert.equal(launched[0].session_id, ready[0].session_id, "unit 1's own agent handed over");
  assert.deepEqual(events(log, "handover-complete").map((e) => [e.unit, e.agent_session_id]), launched.map((e) => [e.unit, e.session_id]));
  for (const unit of [1, 2]) {
    const ack = JSON.parse(readFileSync(path.join(dir, `ack-${unit}.json`), "utf8"));
    assert.equal(ack.session_id, launched[unit - 1].session_id);
  }

  // Unit 2's agent stopped at the end of the plan and logged the run's summary.
  const summary = events(log, "summary");
  assert.equal(summary.length, 1);
  assert.equal(summary[0].session_id, launched[1].session_id);
  assert.deepEqual(summary[0].units_done, [1, 2]);
  assert.equal(summary[0].stop_reason, "plan-complete");
  assert.deepEqual(events(log, "unit-start").map((e) => e.plan_unit), ["first", "second"]);
  assert.equal(events(log, "supervisor-stop").at(-1).reason, "plan-complete");
  assert.equal(log[0].event, "run-init");
  assert.equal(log.at(-1).event, "supervisor-stop");
  assert.deepEqual(JSON.parse(node(runsDir, ["next", "dry-two"]).stdout), { action: "end", reason: "plan-complete", unit: 2 });
});

test("dry run: a crashed agent gets one recovery agent, which finishes the unit", () => {
  const { runsDir, dir } = newRun("dry-crash");
  const res = supervise(runsDir, "dry-crash", { CHAIN_DRY_CRASH: "1" });
  assert.equal(res.status, 0, res.stderr);
  const log = readLog(dir);
  assertContract(log);
  const launched = events(log, "agent-launched");
  assert.deepEqual(launched.map((e) => e.unit), [1, 1, 2]);
  const recovery = events(log, "recovery-launched");
  assert.equal(recovery.length, 1);
  assert.equal(recovery[0].agent_session_id, launched[1].session_id);
  assert.deepEqual(events(log, "summary")[0].units_done, [1, 2]);
});

test("dry run: STOP ends the run before any launch, and a missing authorisation blocks the start", () => {
  const stopped = newRun("dry-stop");
  writeFileSync(path.join(stopped.dir, "STOP"), "");
  assert.equal(supervise(stopped.runsDir, "dry-stop").status, 0);
  const log = readLog(stopped.dir);
  assert.equal(events(log, "agent-launched").length, 0);
  assert.equal(events(log, "supervisor-stop")[0].reason, "stop-file");

  const unauthorised = newRun("dry-noauth", { authorise: false });
  const res = supervise(unauthorised.runsDir, "dry-noauth");
  assert.equal(res.status, 1);
  assert.match(res.stderr, /authorisation-missing/);
  assert.deepEqual(readLog(unauthorised.dir).map((e) => e.event), ["run-init"]);
});

test("launcher: refuses a run with no run.json, and exits 3 when STOP is present", () => {
  const runsDir = mkdtempSync(path.join(tmpdir(), "chain-runs-"));
  mkdirSync(path.join(runsDir, "legacy"));
  writeFileSync(path.join(runsDir, "legacy", "handover-1.md"), "a legacy handover\n");
  const legacy = spawnExited("bash", [LAUNCHER, "legacy", "1", "--dry-run"], { encoding: "utf8", env: runsEnv(runsDir) });
  assert.equal(legacy.status, 1);
  assert.match(legacy.stderr, /no run\.json.*orbit chain run init/s);

  const { runsDir: rd, dir } = newRun("launch-stop");
  writeFileSync(path.join(dir, "STOP"), "");
  const stopped = spawnExited("bash", [LAUNCHER, "launch-stop", "1", "--dry-run"], { encoding: "utf8", env: runsEnv(rd) });
  assert.equal(stopped.status, 3);
  assert.equal(events(readLog(dir), "agent-launched").length, 0);
  assert.ok(!readdirSync(dir).some((f) => f.startsWith("agent-")), "no agent log: nothing was started");
});

test('member successor launch accepts the ended unit itself before publication throughout a dry program', t => {
  const p = programProject(t), trace = path.join(p.env.HOME, 'launch-trace.jsonl');
  const preload = path.join(p.env.HOME, 'trace.cjs');
  writeFileSync(preload, `const fs = require('node:fs'), append = fs.appendFileSync;
    fs.appendFileSync = (file, data, ...args) => {
      const e = JSON.parse(String(data));
      if (['unit-accepted', 'agent-launched'].includes(e.event)) {
        append(${JSON.stringify(trace)}, JSON.stringify({ file, e, argv: process.argv.slice(2) }) + '\\n');
      }
      return append(file, data, ...args);
    };
    require('node:module').syncBuiltinESMExports();`);
  // Run with tracing and a handover at every unit; no supervisor boundary command is supplied.
  const traced = spawnExited(process.execPath, [path.join(CHAIN, 'program.mjs'), 'supervise', p.file, '--dry-run', '--timeout-seconds', '60'], {
    cwd: p.root, env: { ...p.env, CHAIN_DRY_PCT: '100', NODE_OPTIONS: `--require=${preload}` }, encoding: 'utf8', timeout: 65_000,
  });
  assert.equal(traced.status, 0, traced.stderr || traced.stdout);
  const program = JSON.parse(traced.stdout), sequence = readFileSync(trace, 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(program.reason, 'program-complete');
  assert.equal(events(program.entries, 'unit-accepted').length, 4);
  let successors = 0;
  for (const run of program.runs) for (const ready of events(run.entries, 'handover-ready')) {
    const launched = events(run.entries, 'agent-launched').find(e => e.unit === ready.next_unit);
    assert.ok(launched, 'every handover has its successor');
    const publication = sequence.findIndex(x => x.e.event === 'agent-launched' && x.e.session_id === launched.session_id);
    const acceptance = sequence.findIndex(x => x.e.event === 'unit-accepted' && x.e.run_id === run.run_id && x.e.unit === ready.unit);
    assert.ok(acceptance >= 0 && acceptance < publication, 'ended unit accepted before successor publication');
    assert.deepEqual(sequence[acceptance].argv.slice(0, 3), [run.run_id, String(ready.next_unit), '--dry-run']);
    assert.ok(sequence[acceptance].argv[3].endsWith('/launch-agent.sh'), 'the launch wrapper owns acceptance');
    successors++;
  }
  assert.equal(successors, 2);
});

async function successorLaunchFixture(t, { live = false } = {}) {
  const f = await programFixture(t), r = f.member();
  f.log('stage-start', { stage: 'engine' });
  f.log('run-starting', { attempt: '11111111-2222-3333-4444-555555555555', stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1 });
  f.log('run-started', { attempt: '11111111-2222-3333-4444-555555555555', stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1,
    plan: r.ctx().run.plan, supervisor_pid: process.pid, supervisor_session_id: 'supervisor' });
  r.append('supervisor-start', { session_id: 'supervisor', pid: process.pid, run_id: r.runId, first_unit: 1 });
  r.append('agent-launched', { unit: 1, pid: live ? process.pid : 99999999, budget_usd: 1, model: 'fixture' });
  r.append('unit-end', { unit: 1, pr: null, merge_sha: null, closed: [], routed: [], dry_run: true });
  r.append('handover-ready', { unit: 1, next_unit: 2 });
  assert.equal(f.cli(['handover', r.runId, '2'], 'run.mjs').status, 0);
  const launch = (extra = {}) => spawnExited('bash', [LAUNCHER, r.runId, '2', '--dry-run'], {
    cwd: f.root, env: { ...f.env, ...extra }, encoding: 'utf8', timeout: 30_000,
  });
  return { ...f, r, launch };
}

test('member launch boundary failure propagates its message without launching an agent', async t => {
  const f = await successorLaunchFixture(t), preload = path.join(f.home, 'fail-boundary.cjs');
  writeFileSync(preload, `const fs = require('node:fs'), append = fs.appendFileSync;
    fs.appendFileSync = (file, data, ...args) => {
      if (String(data).includes('"event":"unit-accepted"')) throw new Error('fixture boundary write refused');
      return append(file, data, ...args);
    };
    require('node:module').syncBuiltinESMExports();`);
  const result = f.launch({ NODE_OPTIONS: `--require=${preload}` });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /fixture boundary write refused/);
  assert.equal(events(readLog(f.r.dir), 'agent-launched').length, 1);
});

test('member successor launch waits for the ended agent and retains STOP and HOLD exits', async t => {
  const f = await successorLaunchFixture(t, { live: true });
  assert.equal(JSON.parse(f.cli(['next', f.r.runId], 'run.mjs').stdout).action, 'wait');
  const result = f.launch();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /agent.*still alive/);
  assert.equal(events(readLog(f.r.dir), 'agent-launched').length, 1);
  writeFileSync(path.join(f.r.dir, 'STOP'), 'operator');
  assert.equal(f.launch().status, 3);
  rmSync(path.join(f.r.dir, 'STOP'));
  writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until: null, reason: 'fixture quota' }));
  assert.equal(f.launch().status, 4);
  assert.equal(events(f.entries(), 'unit-accepted').length, 0);
});

test('member successor boundary is idempotent when the old supervisor already accepted it', async t => {
  const f = await successorLaunchFixture(t);
  f.log('unit-accepted', { run_id: f.r.runId, unit: 1, pr: 1, merge_sha: 'dry-run', ci: 'success' });
  const result = f.launch();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /boundary=accepted/);
  assert.equal(events(f.entries(), 'unit-accepted').filter(e => e.unit === 1).length, 1);
});

test('member launch uses the real program boundary and records acceptance or pending review', async t => {
  const { boundaryProgram } = await import('../chain/program-runtime.mjs');
  for (const merged of [true, false]) await t.test(merged ? 'merged' : 'pending', async t => {
    const f = await successorLaunchFixture(t);
    f.alive.add(process.pid);
    f.r.append('unit-end', { unit: 1, pr: 41, merge_sha: merged ? 'merged' : null, closed: [], routed: [], ...(merged ? {} : { found: ['Review the fixture discovery'] }) });
    const sh = (_cmd, args) => {
      if (args[0] === 'pr' && args[1] === 'view') return { code: 0, stdout: JSON.stringify({ state: merged ? 'MERGED' : 'OPEN',
        mergeCommit: merged ? { oid: 'merged' } : null, statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'SUCCESS' }] }) };
      if (args[0] === 'pr' && args[1] === 'diff') return { code: 0, stdout: 'bin/change.mjs\n' };
      // The CI history read (ciRounds): one green test run, then a body-edit design-map run that does not count.
      const api = { 'pulls/41': { number: 41, state: 'closed', head: { ref: 'feat/unit-1', repo: { id: 1 } }, created_at: '2026-10-01T09:00:00Z', merged_at: '2026-10-01T11:00:00Z' },
        'actions/workflows/test.yml/runs?event=pull_request&branch=feat%2Funit-1&per_page=100&page=1': { total_count: 2, workflow_runs: [
          { id: 9, name: 'test', event: 'pull_request', conclusion: 'success', run_attempt: 1, head_branch: 'feat/unit-1', pull_requests: [{ number: 41 }], created_at: '2026-10-01T10:00:00Z' },
          { id: 10, name: 'design-map PR record', event: 'pull_request', conclusion: 'success', run_attempt: 1, head_branch: 'feat/unit-1', pull_requests: [{ number: 41 }], created_at: '2026-10-01T10:05:00Z' }] },
        'actions/runs/9/jobs?filter=all&per_page=100&page=1': { total_count: 1, jobs: [{ name: 'ci-ok', run_attempt: 1, status: 'completed', conclusion: 'success',
          started_at: '2026-10-01T10:01:00Z', steps: [{ started_at: '2026-10-01T10:01:00Z', conclusion: 'success' }] }] } };
      const key = args[0] === 'api' && args[1].replace('repos/{owner}/{repo}/', '');
      if (key in api) return { code: 0, stdout: JSON.stringify(api[key]) };
      assert.fail(`unexpected boundary read: ${args.join(' ')}`);
    };
    const value = await launchBoundary(f.r.ctx(), 2, { notify: (id, options) => {
      assert.equal(id, f.id); assert.deepEqual(options, { runId: f.r.runId, unit: 1 });
      return boundaryProgram(id, { ...f.opts, ...options, sh });
    } });
    assert.equal(value, merged ? 'accepted' : 'pending');
    const recorded = events(f.entries(), merged ? 'unit-accepted' : 'boundary-pending');
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0].unit, 1); assert.equal(recorded[0].run_id, f.r.runId);
    if (merged) { assert.equal(recorded[0].merge_sha, 'merged'); assert.equal(recorded[0].ci_attempts, 1); }
  });
});

test('launch fails with the real boundary refusal detail when its workspace is not available to Orbit', async t => {
  const f = await successorLaunchFixture(t);
  f.alive.add(process.pid);
  f.r.append('unit-end', { unit: 1, pr: null, merge_sha: null, closed: [], routed: [], found: ['Review fixture work'] });
  const { boundaryProgram } = await import('../chain/program-runtime.mjs');
  await assert.rejects(launchBoundary(f.r.ctx(), 2, { notify: (id, options) => boundaryProgram(id, {
    ...f.opts, ...options, workspace: () => { throw Object.assign(new Error('fixture workspace is not Orbit-owned'), { hold: true }); },
  }) }), /workspace-refused: fixture workspace is not Orbit-owned/);
  assert.equal(events(readLog(f.r.dir), 'agent-launched').length, 1);
});

test('launch boundary skips standalone, first launch, crash recovery and same-unit CI handover', async t => {
  const f = await successorLaunchFixture(t), ctx = f.r.ctx();
  const notify = () => assert.fail('recovery or standalone must not notify the program');
  assert.equal(await launchBoundary({ ...ctx, run: { ...ctx.run, program: null } }, 2, { notify }), 'skipped');
  assert.equal(await launchBoundary({ ...ctx, entries: [] }, 1, { notify }), 'skipped');
  assert.equal(await launchBoundary({ ...ctx, entries: ctx.entries.filter(e => e.event !== 'handover-ready') }, 2, { notify }), 'skipped');
  const entries = ctx.entries.map(e => e.event === 'handover-ready' ? { ...e, next_unit: 1 } : e);
  assert.equal(await launchBoundary({ ...ctx, entries }, 1, { notify }), 'skipped');
});

test('dry supervisor reports a boundary exception as launch-failed with no successor publication', async t => {
  const f = await successorLaunchFixture(t), preload = path.join(f.home, 'fail-notify.cjs');
  writeFileSync(preload, `const fs = require('node:fs'), append = fs.appendFileSync;
    fs.appendFileSync = (file, data, ...args) => {
      if (String(data).includes('"event":"unit-accepted"')) throw new Error('boundary acceptance unavailable');
      return append(file, data, ...args);
    };
    require('node:module').syncBuiltinESMExports();`);
  const result = f.cli(['supervise', f.r.runId, '--dry-run', '--timeout-seconds', '20'], 'run.mjs', { NODE_OPTIONS: `--require=${preload}` });
  assert.equal(result.status, 1);
  assert.match(events(readLog(f.r.dir), 'supervisor-stop').at(-1).reason, /launch-failed:.*boundary acceptance unavailable/);
  assert.equal(events(readLog(f.r.dir), 'agent-launched').length, 1);
});

/** One dry-run launch of unit 1, run to the end of the launcher (which outlasts the stub agent). */
function launchDry(runId, env = {}) {
  const { runsDir, dir } = newRun(runId);
  const res = spawnExited("bash", [LAUNCHER, runId, "1", "--dry-run"], { encoding: "utf8", env: runsEnv(runsDir, env) });
  assert.equal(res.status, 0, res.stderr);
  const session = /session=([0-9a-f-]{36})/.exec(res.stdout)?.[1];
  assert.ok(session, res.stdout);
  return { res, session, log: readLog(dir), dir };
}

/**
 * One dry launch of unit 1 whose selected `provider` CLI is a fake answering `--version` by `mode`. `startup` holds
 * the fake that many seconds after it records its call and before it answers, as a CLI slow to start would; the
 * launcher's probe uses the shared bound. Timeout cases shorten it only in the fixture to exercise real process cleanup.
 */
function cliVersionLaunch(t, provider, mode, { startup = 0 } = {}) {
  const root = makeProject(), home = mkdtempSync(path.join(tmpdir(), 'chain-cli-version-'));
  const bin = path.join(home, 'bin'); mkdirSync(bin);
  const calls = path.join(home, 'version-calls'), output = path.join(home, 'version-output');
  const childPid = path.join(home, 'version-child');
  t.after(async () => {
    // The fake's sleep is a grandchild read from its pid file, published by rename: endPids ends it and waits until it
    // is gone before home goes.
    const child = readPidFile(childPid);
    if (child !== null) await endPids([child]);
    rmSync(root, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true });
  });
  const version = provider === 'claude' ? '2.1.285 "Claude Code"\nbuild $HOME `literal`' : 'codex-cli 0.119.0 "build"';
  writeFileSync(output, mode === 'blank' ? ' \n\t' : ` \t${version}\n`);
  // sh, not node: a fake that recorded its call only once its interpreter had started was killed unrecorded
  // whenever that start outlasted the probe's deadline (BF-MVLHWQVF83I6). Each argument ends in \037.
  const q = s => `'${s.replaceAll("'", "'\\''")}'`, hang = `trap '' TERM; exec sleep 60`;
  writeFileSync(path.join(bin, provider), `#!/bin/sh
{ printf '%s\\037' "$@"; echo; } >> ${q(calls)}
${startup ? `sleep ${startup}` : ''}
[ "$#" -eq 1 ] && [ "$1" = --version ] || exit 9
${{
  timeout: hang,
  'timeout-child': `sleep 60 &\necho "$!" > ${q(`${childPid}.next`)} && mv ${q(`${childPid}.next`)} ${q(childPid)}\n${hang}`,
  failed: `cat ${q(output)}; exit 1`,
}[mode] ?? `cat ${q(output)}`}
`, { mode: 0o755 });
  const file = path.join(root, FIXTURE), parsed = parsePlan(readFileSync(file, 'utf8'));
  parsed.frontMatter.engine = { provider, model: provider === 'codex' ? 'gpt-fixture' : 'claude-opus-5-5[1m]' };
  writeFileSync(file, `---\n${stringify(parsed.frontMatter)}---\n${parsed.body}`);
  const env = { ...withoutOrbitEnv(chainEnv()), HOME: home, PATH: `${bin}${path.delimiter}${process.env.PATH}`, // path-allow: bash, git, ps and pgrep run and inspect the scratch launcher processes
    CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: path.join(home, 'runs'), CHAIN_DRY_GUARD: mode === 'held' ? '1' : '' };
  if (mode.startsWith('timeout')) {
    // Keep the real killed-process/group assertions without spending the shared 15 s on each never-answering CLI.
    const preload = path.join(home, 'version-bound.cjs');
    writeFileSync(preload, `const cp = require('node:child_process'), run = cp.spawnSync;
cp.spawnSync = (command, args, options) => run(command, args,
  args?.[0] === '--version' ? { ...options, timeout: 2000 } : options);
`);
    env.NODE_OPTIONS = [env.NODE_OPTIONS, '--require=' + JSON.stringify(preload)].filter(Boolean).join(' ');
  }
  const init = spawnExited(process.execPath, [RUN, 'init', FIXTURE, 'cli-version'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const dir = path.join(env.CHAIN_RUNS_DIR, 'cli-version');
  writeFileSync(path.join(dir, 'authorisation.md'), 'test grant\n');
  const launch = spawnExited('bash', [LAUNCHER, 'cli-version', '1', '--dry-run'], {
    cwd: root, env, encoding: 'utf8', timeout: 15_000,
  });
  assert.equal(launch.status, 0, `${launch.error ?? ''} ${launch.stderr}`);
  const log = readLog(dir), launched = events(log, 'agent-launched')[0];
  assert.ok(launched, 'a failed version read still launches the unit');
  assertContract(log);
  return {
    launched, version,
    calls: () => readFileSync(calls, 'utf8').split('\n').slice(0, -1).map(line => line.split('\x1f').slice(0, -1)),
    childAlive: () => {
      assert.ok(existsSync(childPid), 'the fake started its child before the probe deadline');
      return pidAlive(Number(readFileSync(childPid, 'utf8')));
    },
  };
}

for (const provider of ['claude', 'codex']) {
  for (const mode of ['version', 'held', 'failed', 'blank', 'timeout', 'timeout-child']) {
    test(`launcher: ${provider} CLI version probe ${mode} is recorded once or omitted on a dry launch`, t => {
      const { launched, version, calls, childAlive } = cliVersionLaunch(t, provider, mode);
      if (['version', 'held'].includes(mode)) assert.equal(launched.cli_version, version);
      else assert.equal('cli_version' in launched, false, 'unknown versions are absent');
      assert.deepEqual(calls(), [['--version']]);
      if (mode === 'timeout-child') assert.equal(childAlive(), false, 'a timed-out probe leaves no wrapper child');
    });
  }

  // The shared bound now admits a slow start that the former two-second probe killed (BF-MVLHWQVF83I6).
  test(`launcher: ${provider} CLI version probe records a slow CLI start once and keeps its version`, t => {
    const { launched, version, calls } = cliVersionLaunch(t, provider, 'version', { startup: 3 });
    assert.equal(launched.cli_version, version);
    assert.deepEqual(calls(), [['--version']]);
  });
}

function assertGuardExited(session, env = {}) {
  const reading = probe(`cozempic guard ${session}`, { env: hermeticEnv({ ...env }) });
  assert.equal(reading.state, 'dead', `the stand-in guard must have exited; pgrep: ${reading.detail}`);
}

test("launcher: logs agent-launched at spawn, before the agent's first event, even when that log write is slow", () => {
  // Delay the actual event append, including when run.main is called inside the stub process.
  const bin = mkdtempSync(path.join(tmpdir(), "chain-slow-node-"));
  const preload = path.join(bin, 'slow.cjs'), seen = path.join(bin, 'seen');
  writeFileSync(preload, `const fs = require('node:fs'), append = fs.appendFileSync;
    fs.appendFileSync = (file, data, ...args) => {
      if (String(data).includes('"event":"agent-launched"')) {
        fs.writeFileSync(${JSON.stringify(seen)}, 'delayed');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);   // clock-allow: a slow log write; a launcher that spawned before it would be overtaken by an agent starting within the second
      }
      return append(file, data, ...args);
    };
    require('node:module').syncBuiltinESMExports();`);
  const { session, log } = launchDry("launch-order", { NODE_OPTIONS: `--require=${preload}` });
  assert.ok(existsSync(seen), 'the publication append was delayed');
  assertContract(log);
  const mine = log.filter((e) => e.session_id === session);
  assert.deepEqual(mine.slice(0, 2).map((e) => e.event), ["agent-launched", "agent-start"], JSON.stringify(mine.map((e) => e.event)));
  assert.ok(!("guard_stopped" in mine[0]), "logged at spawn, it cannot carry the guard watch's result");
  const checked = mine.findIndex((e) => e.event === "guard-checked");
  assert.ok(checked > 0, "the guard watch's result is logged after the launch, in its own line");
});

test("launcher: reports no guard as none, and a guard it stopped as stopped", (t) => {
  const none = launchDry("guard-none");
  assert.match(none.res.stdout, /^pid=\d+ session=\S+ guard=none log=/m);
  assert.doesNotMatch(none.res.stdout, /guard_stopped/);
  assert.deepEqual(events(none.log, "guard-checked").map((e) => [e.unit, e.guard, e.session_id]), [[1, "none", none.session]]);

  // CHAIN_DRY_GUARD makes the stub start a process that looks like its session's guard.
  const stopped = launchDry("guard-stopped", { CHAIN_DRY_GUARD: "1" });
  t.after(() => spawnSync("pkill", ["-f", `cozempic guard ${stopped.session}`], { env: hermeticEnv({ LC_ALL: 'C' }) }));
  assert.match(stopped.res.stdout, /^pid=\d+ session=\S+ guard=stopped log=/m);
  assert.deepEqual(events(stopped.log, "guard-checked").map((e) => e.guard), ["stopped"]);
  assertGuardExited(stopped.session);
  assert.deepEqual(validateEvent({ ts: at(0), event: "guard-checked", session_id: "s", unit: 1, guard: false }), ["guard: must be \"stopped\" or \"none\""]);
});

test('launcher: guard probes tolerate unrelated non-UTF-8 process arguments', (t) => {
  const bin = mkdtempSync(path.join(tmpdir(), 'guard-pgrep-locale-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  // Native macOS pgrep returns this error when any candidate argv has invalid
  // UTF-8. Replay it per executable, without poisoning other host-wide probes.
  const real = spawnSync('which', ['pgrep'], { encoding: 'utf8' }).stdout.trim();
  const errors = path.join(bin, 'errors');
  writeFileSync(path.join(bin, 'pgrep'), `#!/bin/sh
if [ "\${LC_ALL:-}" != C ]; then
  echo 'probe used a multibyte locale' >> "$GUARD_PROBE_ERRORS"
  echo 'pgrep: Regular expression evaluation error (illegal byte sequence)' >&2
  exit 3
fi
exec "$GUARD_REAL_PGREP" "$@"
`, { mode: 0o755 });
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}`, LC_ALL: 'C.UTF-8', GUARD_REAL_PGREP: real, GUARD_PROBE_ERRORS: errors }; // path-allow: bash, git, ps and pgrep run and inspect the scratch launcher processes
  const stopped = launchDry('guard-invalid-argv', { ...env, CHAIN_DRY_GUARD: '1' });
  t.after(() => spawnSync('pkill', ['-f', `cozempic guard ${stopped.session}`], { env: hermeticEnv({ LC_ALL: 'C' }) }));
  assert.match(stopped.res.stdout, /guard=stopped/, stopped.res.stderr);
  assert.deepEqual(events(stopped.log, 'guard-checked').map(e => e.guard), ['stopped']);
  assertGuardExited(stopped.session, env);
  assert.equal(existsSync(errors), false, 'the readiness, stop and exit probes all use a byte locale');
});

test('launcher fixture: an internal pgrep error never proves the guard exited', (t) => {
  const bin = mkdtempSync(path.join(tmpdir(), 'guard-pgrep-error-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(path.join(bin, 'pgrep'), `#!/bin/sh
echo 'pgrep: Cannot get process list' >&2
exit 3
`, { mode: 0o755 });
  assert.throws(() => assertGuardExited('fixture-session', { PATH: `${bin}${path.delimiter}${process.env.PATH}` }), // path-allow: bash, git, ps and pgrep run and inspect the scratch launcher processes
    error => error.actual === 'unknown' && /Cannot get process list/.test(error.message));
});

test("launcher: caps the agent's subagents and processes from chain.launch, or its defaults, and a dry launch shows them", () => {
  const effectiveCap = (want) => {
    const r = spawnExited("bash", ["-c", 'ulimit -S -u "$1" 2>/dev/null && ulimit -S -u', "_", String(want)], { encoding: "utf8" }); // safety-allow: constant shell probe for host RLIMIT_NPROC ceiling
    return r.status === 0 && /^\d+$/.test(r.stdout.trim()) ? r.stdout.trim() : String(want);
  };
  const caps = (r) => [/ subagents=(\d+) subagent_depth=(\d+) processes=(\d+)$/m.exec(r.res.stdout)?.slice(1),
    /^dry-agent: limits subagents=(\d+) subagent_depth=(\d+) processes=(\d+)$/m.exec(readFileSync(path.join(r.dir, `agent-1-${r.session}.log`), "utf8"))?.slice(1)];
  const def = launchDry("caps-default");
  const defProcs = effectiveCap(2000);
  assert.deepEqual(caps(def), [["5", "1", defProcs], ["5", "1", defProcs]], "the defaults reach the agent: its environment and its own ulimit -u");

  const file = path.join(PROJECT, ".orbit", "config.json");
  const was = readFileSync(file, "utf8");
  try {
    const c = JSON.parse(was);
    // ulimit -u counts every process of the user, so a value below the machine's own count leaves the agent unable to fork.
    // Pick a configured limit below the host's effective cap so smaller hosted macOS VMs still prove lowering.
    const custom = Math.min(1500, Math.max(256, Number(defProcs) - 100));
    c.chain = { ...c.chain, launch: { subagents: 2, subagentDepth: 0, processes: custom } };
    writeFileSync(file, JSON.stringify(c));
    const customProcs = effectiveCap(custom);
    assert.deepEqual(caps(launchDry("caps-set")), [["2", "0", customProcs], ["2", "0", customProcs]], "the project's own values");
  } finally { writeFileSync(file, was); }
});

test("init: snapshots the plan with overrides, and refuses an invalid override or a second init", () => {
  const { runsDir, dir } = newRun("init-flags", { initArgs: ["--unit-cap", "3", "--budget-usd", "7"] });
  const run = JSON.parse(readFileSync(path.join(dir, "run.json"), "utf8"));
  assert.equal(run.plan, FIXTURE);
  assert.equal(run.plan_snapshot.limits.unit_cap, 3);
  assert.equal(run.plan_snapshot.limits.budget_usd_per_agent, 7);
  assert.deepEqual(run.overrides, { "unit-cap": 3, "budget-usd": 7 });
  assert.match(run.plan_sha256, /^[0-9a-f]{64}$/);
  assert.ok(existsSync(path.join(dir, "handover-1.md")));
  assert.equal(node(runsDir, ["init", FIXTURE, "init-flags"]).status, 1, "a second init on the same run is refused");

  const bad = node(runsDir, ["init", FIXTURE, "init-bad", "--handover-pct", "120"]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /handover\.pct/);
  assert.ok(!existsSync(path.join(runsDir, "init-bad")), "a refused init leaves no run dir");
  assert.equal(node(runsDir, ["init", FIXTURE, "init-nobody", "--body-file", path.join(runsDir, "missing.md")]).status, 1);
  assert.ok(!existsSync(path.join(runsDir, "init-nobody")), "an unreadable --body-file leaves no run dir");
  const long = path.join(runsDir, "long.md");
  writeFileSync(long, "a line\n".repeat(70));
  const tooLong = node(runsDir, ["init", FIXTURE, "init-long", "--body-file", long]);
  assert.equal(tooLong.status, 1);
  assert.match(tooLong.stderr, /70 lines; the plan allows 60/);
  assert.ok(!existsSync(path.join(runsDir, "init-long")), "an over-long first handover leaves no run dir");

  const smoke = newRun("init-smoke", { initArgs: ["--smoke"] });
  const smokeRun = JSON.parse(readFileSync(path.join(smoke.dir, "run.json"), "utf8"));
  assert.equal(smokeRun.smoke, true);
  assert.equal(smokeRun.plan_snapshot.handover.pct, 0);
  assert.equal(smokeRun.plan_snapshot.limits.unit_cap, 2);

  mkdirSync(path.join(runsDir, "adopted"));
  writeFileSync(path.join(runsDir, "adopted", "handover-4.md"), "kept\n");
  assert.equal(node(runsDir, ["init", FIXTURE, "adopted"]).status, 1, "an existing run dir needs --adopt");
  assert.equal(node(runsDir, ["init", FIXTURE, "adopted", "--adopt", "--first-unit", "2"]).status, 0);
  assert.ok(existsSync(path.join(runsDir, "adopted", "run.json")));
});

test("init flags a smoke run in the handover header, and a normal run's handover says nothing of it", () => {
  const smoke = newRun("handover-smoke", { initArgs: ["--smoke"] });
  const first = readFileSync(path.join(smoke.dir, "handover-1.md"), "utf8");
  assert.match(first, /^# Handover: run handover-smoke, unit 1 \(SMOKE RUN\)$/m);
  assert.match(first, /\*\*This is a SMOKE run\*\* \(`smoke: true` in run\.json\): do no unit work\. Follow "Smoke mode" in `briefs\/AGENT-BRIEF\.md`/);
  assert.match(first, /stops after 2 unit\(s\) with `smoke-complete`/);
  const plain = readFileSync(path.join(newRun("handover-plain").dir, "handover-1.md"), "utf8");
  assert.doesNotMatch(plain, /smoke/i);
  assert.match(renderHandover(ctxWith([], { smoke: true }), 2), /^# Handover: run synthetic, unit 2 \(SMOKE RUN\)$/m, "every handover of a smoke run says so, not only the first");
});

test("the agent reads before it acks: the handover says read first, then ack with a goal from the plan unit", () => {
  // On 2026-10-02 the first-test-batch agents acked before reading: the header asked for
  // both, and "Your first action is ... ack" read as first.
  const handover = renderHandover(ctxWith([]), 2, "A line of context.");
  assert.doesNotMatch(handover, /first action/i);
  const lines = handover.split("\n");
  const readAt = lines.findIndex((l) => l.startsWith("Read, in order: "));
  const ackAt = lines.findIndex((l) => l.includes("orbit chain run ack synthetic --goal"));
  assert.ok(readAt >= 0 && ackAt > readAt, handover);
  assert.match(lines[ackAt], /^\*\*Read first, then ack\.\*\* /);
  assert.match(lines[ackAt], /before you run anything else\. Only then ack/);
  assert.match(lines[ackAt], /restates plan unit `second`'s goal, from its scope and acceptance in the plan/);

});

test("log: appends a contract-checked line and refuses one that breaks the contract", () => {
  const { runsDir, dir } = newRun("log-check");
  const ok = node(runsDir, ["log", "log-check", "unit-end", "--session", "s-1", "--json", '{"unit":1,"pr":12,"merge_sha":"abc","closed":["T-16XNWQF5DKMR"],"routed":[]}']);
  assert.equal(ok.status, 0, ok.stderr);
  const before = readLog(dir).length;
  for (const bad of [
    '{"unit":1,"pr":12,"merge_sha":"abc","closed":["T-123"],"routed":[]}',
    '{"unit":1,"pr":"12","merge_sha":null,"closed":[],"routed":[]}',
    '{"unit":1}',
  ]) {
    const res = node(runsDir, ["log", "log-check", "unit-end", "--json", bad]);
    assert.equal(res.status, 1, `should refuse ${bad}`);
    assert.match(res.stderr, /does not meet the event contract/);
  }
  assert.equal(node(runsDir, ["log", "log-check", "stop", "--json", '{"unit":1,"reason":"felt-like-it"}']).status, 1, "an unknown stop code is refused");
  assert.equal(node(runsDir, ["log", "log-check", "stop", "--json", '{"unit":1,"reason":"wall-clock: 12 h reached"}']).status, 0);
  assert.equal(node(runsDir, ["log", "log-check", "lock-contention", "--json", '{"anything":true}']).status, 0, "extension events pass");
  assert.equal(node(runsDir, ["log", "log-check", "context", "--json", '{"unit":1,"pct":5,"ts":"x"}']).status, 2, "ts is not the writer's to set");
  assert.equal(readLog(dir).length, before + 2);

  // boundary and stop never guess the unit from CHAIN_UNIT: a continued agent is past it.
  assert.equal(node(runsDir, ["boundary", "log-check"], { CHAIN_UNIT: "1" }).status, 2);
  assert.equal(node(runsDir, ["stop", "log-check", "--reason", "operator"], { CHAIN_UNIT: "1" }).status, 2);
});

// --- decisions, on synthetic logs -------------------------------------------------------

const PLAN = checkPlan(readFileSync(path.join(REPO_ROOT, FIXTURE), "utf8"), { planPath: FIXTURE }).plan;
const T0 = Date.parse("2026-10-01T00:00:00Z");
const at = (min) => new Date(T0 + min * 60_000).toISOString().replace(/\.\d{3}Z$/, "Z");

function ctxWith(entries, { files = ["authorisation.md", "handover-1.md", "handover-2.md"], stopFile = false, plan = PLAN, smoke = false } = {}) {
  // Its own runs dir: decide reads the machine-wide HOLD beside the run dir.
  const dir = path.join(mkdtempSync(path.join(tmpdir(), "chain-ctx-")), "synthetic");
  mkdirSync(dir);
  for (const f of files) writeFileSync(path.join(dir, f), "x\n");
  return { runId: "synthetic", dir, run: { plan: FIXTURE, first_unit: 1, smoke }, plan, entries, stopFile, stopCodes: [...STANDARD_STOP_CODES] };
}
const launched = (unit, session, pid, min = 0) => ({ ts: at(min), event: "agent-launched", session_id: session, unit, pid, model: "m", budget_usd: 1 });
const start = { ts: at(0), event: "supervisor-start", session_id: "sup", run_id: "synthetic", first_unit: 1 };
const alive = (pids) => (pid) => pids.includes(pid);

test("next: launch, wait, successor, recovery, second crash, and the limits", () => {
  assert.deepEqual(decide(ctxWith([], { files: [] })), { action: "blocked", reason: "authorisation-missing" });
  assert.deepEqual(decide(ctxWith([start], { files: ["authorisation.md"] }), { at: T0 }), { action: "blocked", reason: "no-handover", unit: 1 });
  assert.deepEqual(decide(ctxWith([start]), { at: T0 }), { action: "launch", unit: 1 });

  const one = [start, launched(1, "a", 101)];
  assert.equal(decide(ctxWith(one), { at: T0, isAlive: alive([101]) }).action, "wait");
  const handedOver = [...one, { ts: at(5), event: "handover-ready", session_id: "a", unit: 1, next_unit: 2 }];
  assert.equal(decide(ctxWith(handedOver), { at: T0, isAlive: alive([101]) }).quiescing, true, "a live agent that handed over is still waited for");
  assert.deepEqual(decide(ctxWith(handedOver), { at: T0, isAlive: alive([]) }), { action: "launch", unit: 2 });
  assert.deepEqual(decide(ctxWith(handedOver, { files: ["authorisation.md", "handover-1.md"] }), { at: T0, isAlive: alive([]) }), { action: "blocked", reason: "no-handover", unit: 2 });
  assert.deepEqual(decide(ctxWith(handedOver, { stopFile: true }), { at: T0, isAlive: alive([]) }), { action: "end", reason: "stop-file" });
  assert.deepEqual(decide(ctxWith(handedOver), { at: T0 + 61 * 60_000, isAlive: alive([]) }), { action: "end", reason: "wall-clock" });

  assert.deepEqual(decide(ctxWith(one), { at: T0, isAlive: alive([]) }), { action: "recover", unit: 1, handover_exists: true, crashed_session_id: "a" });
  const twice = [...one, launched(1, "b", 102, 10)];
  assert.deepEqual(decide(ctxWith(twice), { at: T0, isAlive: alive([]) }), { action: "end", reason: "second-crash", open_unit: 1 });
  const stopped = [...one, { ts: at(9), event: "stop", session_id: "a", unit: 1, reason: "base-red: run 123" }];
  assert.deepEqual(decide(ctxWith(stopped), { at: T0, isAlive: alive([]) }), { action: "end", reason: "base-red: run 123", unit: 1 });

  // An agent that continued past its launch unit is recovered on the unit it was in, and
  // one that crashed after ending a unit is relaunched on the next unit, which has no
  // handover yet (the supervisor writes it).
  const unitEvent = (event, unit, session = "a") => ({ ts: at(2), event, session_id: session, unit, ...(event === "unit-end" ? { pr: null, merge_sha: null, closed: [], routed: [] } : { plan_unit: "p" }) });
  const continued = [...one, unitEvent("unit-start", 1), unitEvent("unit-end", 1), unitEvent("unit-start", 2)];
  assert.deepEqual(decide(ctxWith(continued, { files: ["authorisation.md", "handover-1.md"] }), { at: T0, isAlive: alive([]) }), { action: "recover", unit: 2, handover_exists: false, crashed_session_id: "a" });
  const betweenUnits = [...one, unitEvent("unit-start", 1), unitEvent("unit-end", 1)];
  assert.equal(decide(ctxWith(betweenUnits), { at: T0, isAlive: alive([]) }).unit, 2);
  const recoveredThenCrashed = [...continued, launched(2, "b", 102, 10), unitEvent("unit-start", 2, "b")];
  assert.deepEqual(decide(ctxWith(recoveredThenCrashed), { at: T0, isAlive: alive([]) }), { action: "end", reason: "second-crash", open_unit: 2 });
  assert.equal(decide(ctxWith(continued), { at: T0, isAlive: alive([101]) }).unit, 2, "wait reports the unit the agent is in");

  const capped = [...handedOver, ...[1, 2, 3, 4, 5].map((u) => ({ ts: at(6), event: "unit-end", session_id: "a", unit: u, pr: null, merge_sha: null, closed: [], routed: [] }))];
  assert.deepEqual(decide(ctxWith(capped), { at: T0, isAlive: alive([]) }), { action: "end", reason: "unit-cap" });
});

// T-MVMHTTQI4RG8: a unit whose every task dropped at refresh is behind the agent, as an ended unit is, but did no work.
test('T-MVMHTTQI4RG8: a dropped unit is recovered past, stepped over and never capped', () => {
  const drop = (unit) => ({ ts: at(2), event: 'unit-dropped', session_id: 'a', unit, plan_unit: 'p', tasks: ['T-AAAAAAAAAAAA'], reason: 'T-AAAAAAAAAAAA is DONE' });
  const ended = (unit) => ({ ts: at(1), event: 'unit-end', session_id: 'a', unit, pr: 7, merge_sha: 'm', closed: [], routed: [] });
  const one = [start, launched(1, 'a', 101)];
  assert.deepEqual(decide(ctxWith([...one, drop(1)], { files: ['authorisation.md', 'handover-1.md'] }), { at: T0, isAlive: alive([]) }),
    { action: 'recover', unit: 2, handover_exists: false, crashed_session_id: 'a' }, 'a crash after the drop recovers the next unit');
  assert.deepEqual(decide(ctxWith([...one, ended(1), drop(2)]), { at: T0, isAlive: alive([]) }), { action: 'end', reason: 'plan-complete' });
  // A queue repair of unit 1 that ends after unit 2 was dropped steps over it.
  assert.deepEqual(boundary(ctxWith([...one, drop(2), ended(1)]), { unit: 1, pct: 10, at: T0 }), { action: 'stop', unit: 1, reason: 'plan-complete' });
  const capOne = { ...PLAN, limits: { ...PLAN.limits, unit_cap: 1 } };
  assert.equal(boundary(ctxWith([...one, drop(1)], { plan: capOne }), { unit: 1, pct: 10, at: T0 }).action, 'continue', 'a drop is no unit done');
  assert.equal(boundary(ctxWith([...one, drop(1)], { plan: capOne }), { unit: 2, at: T0 }).action, 'go');
});

test('BF-MV552KQA5NE6: next recovers one capped Codex CI wait from its fresh same-unit handover', () => {
  const launch = { ...launched(1, 'a', 99999999), provider: 'codex' };
  const pr = { ts: at(2), event: 'pr-opened', session_id: 'a', unit: 1, pr: 12 };
  const handover = { ts: at(3), event: 'handover-written', session_id: 'a', unit: 1 };
  const cap = { ts: at(4), event: 'agent-time-limit', session_id: 'a', unit: 1, minutes: 60 };
  const log = [start, launch, pr, handover, cap];
  const options = { at: T0, isAlive: alive([]) };
  assert.deepEqual(decide(ctxWith(log), options), {
    action: 'recover', unit: 1, handover_exists: true, crashed_session_id: 'a', reason: 'agent-time-limit: prepared CI handover',
  });
  assert.equal(decide(ctxWith(log), { ...options, isAlive: alive([launch.pid]) }).action, 'wait');
  for (const [name, entries, settings] of [
    ['missing handover event', [start, launch, pr, cap]],
    ['missing PR', [start, launch, handover, cap]],
    ['stale handover', [start, handover, launch, pr, cap]],
    ['another session', [start, launch, pr, { ...handover, session_id: 'old' }, cap]],
    ['another unit', [start, launch, pr, { ...handover, unit: 2 }, cap]],
    ['missing handover file', log, { files: ['authorisation.md'] }],
    ['non-Codex worker', [start, { ...launch, provider: 'claude' }, pr, handover, cap]],
    ['prior recovery', [start, { event: 'recovery-launched', unit: 1 }, launch, pr, handover, cap]],
    ['prior same-unit launch', [start, launched(1, 'old', 102), { event: 'handover-ready', session_id: 'old', unit: 1, next_unit: 1 }, launch, pr, handover, cap]],
  ]) {
    assert.deepEqual(decide(ctxWith(entries, settings), options), { action: 'end', reason: 'budget: agent time limit', open_unit: 1 }, name);
  }
  assert.equal(decide(ctxWith(log, { stopFile: true }), options).reason, 'stop-file');
  assert.equal(decide(ctxWith(log), { ...options, at: T0 + 61 * 60_000 }).reason, 'wall-clock');

  // Exercise the command's real run-log reader as well as the decision function.
  const { runsDir, dir } = newRun('time-cap-ci');
  const fresh = log.map(e => ({ ...e, ts: new Date().toISOString() }));
  writeFileSync(path.join(dir, 'log.jsonl'), fresh.map(e => JSON.stringify(e)).join('\n') + '\n');
  const next = () => {
    const result = node(runsDir, ['next', 'time-cap-ci']);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.equal(next().action, 'recover');
  writeFileSync(path.join(dir, 'log.jsonl'), fresh.filter(e => e.event !== 'handover-written').map(e => JSON.stringify(e)).join('\n') + '\n');
  assert.equal(next().reason, 'budget: agent time limit');
});

test('BF-MV552KQA5NE6: a completed predecessor does not spend the next unit recovery', () => {
  const entries = [start, launched(1, 'first', 101),
    { event: 'unit-start', session_id: 'first', unit: 1 },
    { event: 'unit-end', session_id: 'first', unit: 1, pr: 11, merge_sha: 'landed', closed: [], routed: [] },
    { event: 'handover-ready', session_id: 'first', unit: 1, next_unit: 2 },
    { ...launched(2, 'second', 102), provider: 'codex' },
    { event: 'unit-start', session_id: 'second', unit: 2 },
    { event: 'pr-opened', session_id: 'second', unit: 2, pr: 12 },
    { event: 'handover-written', session_id: 'second', unit: 2 },
    { event: 'agent-time-limit', session_id: 'second', unit: 2, minutes: 60 }];
  assert.equal(decide(ctxWith(entries), { at: T0, isAlive: alive([]) }).action, 'recover');
});

test("pidAlive: a live process is alive, a dead pid is not, and a recycled pid is not the agent", () => {
  const launchedNow = new Date(Date.now() + 1000).toISOString();
  assert.equal(pidAlive(process.pid, launchedNow), true);
  assert.equal(pidAlive(process.pid, "2020-01-01T00:00:00Z"), false, "this process started after that launch, so it is not that agent");
  assert.equal(pidAlive(process.pid), true);
  const gone = spawnSync("node", ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
  assert.equal(pidAlive(Number(gone.stdout)), false);
});

test('BF-MUZGL5UNO17J: a zombie reaped between kill(0) and ps must stay exited in waitExit', async t => {
  // First observation: the monitor is a zombie. The assertion's next kill(0) still
  // succeeds, but its ps runs after reaping and returns no row. This used to turn
  // false into true immediately, without exhausting waitExit's polling budget.
  let reaped = false, probes = 0;
  t.mock.method(process, 'kill', (pid, signal) => {
    assert.equal(pid, process.pid); assert.equal(signal, 0);
    if (reaped) throw Object.assign(new Error('process reaped'), { code: 'ESRCH' });
    return true;
  });
  const probe = () => {
    if (++probes === 1) return { status: 0, stdout: 'Z Thu Oct  8 00:00:00 2026\n' };
    reaped = true;
    return { status: 1, stdout: '' };
  };
  await waitExit(process.pid, pid => pidAlive(pid, null, probe));
  assert.equal(probes, 2, 'exercise both the loop observation and its independent assertion');
});

test('pidAlive: failed or missing ps cannot hide a live process', () => {
  for (const result of [{ status: 1, stdout: '' }, { status: null, error: { code: 'ENOENT' } }]) {
    assert.equal(pidAlive(process.pid, null, () => result), true);
  }
});

test('pidAlive: failed ps and EPERM still count as alive', t => {
  t.mock.method(process, 'kill', () => { throw Object.assign(new Error('permission denied'), { code: 'EPERM' }); });
  assert.equal(pidAlive(process.pid, null, () => ({ status: 1, stdout: '' })), true);
});

test("boundary: the agent's go, continue, handover and stop decisions", () => {
  const ended = (units) => units.map((u) => ({ ts: at(1), event: "unit-end", session_id: "a", unit: u, pr: null, merge_sha: null, closed: [], routed: [] }));
  assert.deepEqual(boundary(ctxWith([start]), { unit: 1, at: T0 }), { action: "go", unit: 1, plan_unit: "first" });
  assert.equal(boundary(ctxWith([start]), { unit: 3, at: T0 }).reason, "plan-complete");
  assert.equal(boundary(ctxWith([start], { stopFile: true }), { unit: 1, at: T0 }).reason, "stop-file");
  assert.equal(boundary(ctxWith([start]), { unit: 1, at: T0 + 60 * 60_000 }).reason, "wall-clock");

  const afterOne = ctxWith([start, ...ended([1])]);
  assert.equal(boundary(afterOne, { unit: 1, pct: 40, at: T0 }).action, "continue");
  assert.deepEqual(boundary(afterOne, { unit: 1, pct: 61, at: T0 }), { action: "handover", unit: 1, next_unit: 2, pct: 61, threshold: 60 });
  assert.equal(boundary(ctxWith([start, ...ended([1, 2])]), { unit: 2, pct: 10, at: T0 }).reason, "plan-complete");

  const capOne = { ...PLAN, limits: { ...PLAN.limits, unit_cap: 1 } };
  assert.equal(boundary(ctxWith([start, ...ended([1])], { plan: capOne }), { unit: 1, pct: 10, at: T0 }).reason, "unit-cap");
  assert.equal(boundary(ctxWith([start, ...ended([1])], { plan: capOne, smoke: true }), { unit: 1, pct: 10, at: T0 }).reason, "smoke-complete");
  assert.equal(boundary(ctxWith([start, ...ended([1])], { plan: capOne }), { unit: 1, at: T0 }).action, "go", "a recovery of an ended unit is not capped out");
});

test("T-MVKKONFKTT2K: a plan exactly as long as its unit cap ends plan-complete", () => {
  // Run 2026-10-23-1-bf-ops-0-1 ran all ten units of a ten-unit plan under unit_cap 10 and ended unit-cap.
  const ended = (units) => units.map((u) => ({ ts: at(1), event: "unit-end", session_id: "a", unit: u, pr: null, merge_sha: null, closed: [], routed: [] }));
  const capTwo = { ...PLAN, limits: { ...PLAN.limits, unit_cap: 2 } };
  const longer = { ...capTwo, units: [...PLAN.units, { ...PLAN.units[1], id: "third" }] };
  const both = [start, launched(1, "a", 101), ...ended([1, 2])];
  // The agent's gate after its last unit, and the supervisor's launch of the unit after it.
  const handedOver = [...both, { ts: at(2), event: "handover-ready", session_id: "a", unit: 2, next_unit: 3 }];
  const reasons = (options, when = T0) => [
    boundary(ctxWith(both, options), { unit: 2, pct: 10, at: when }).reason,
    decide(ctxWith(handedOver, { files: ["authorisation.md", "handover-1.md", "handover-2.md", "handover-3.md"], ...options }), { at: when, isAlive: alive([]) }).reason,
  ];
  assert.deepEqual(reasons({ plan: capTwo }), ["plan-complete", "plan-complete"], "two units under unit_cap 2");
  assert.deepEqual(reasons({ plan: longer }), ["unit-cap", "unit-cap"], "three units under unit_cap 2 still stop at the cap");
  assert.deepEqual(reasons({ plan: capTwo, smoke: true }), ["smoke-complete", "smoke-complete"], "a smoke run still ends at its cap");
  assert.deepEqual(reasons({ plan: capTwo }, T0 + 61 * 60_000), ["wall-clock", "wall-clock"], "the wall clock still precedes plan-complete");
});

test("summary is computed from the log: distinct units, PRs, SHAs, closed, routed, minted", () => {
  const log = [
    { event: "unit-end", unit: 1, pr: 10, merge_sha: "s1", closed: ["T-AAAAAAAAAAAA"], routed: [] },
    { event: "task-minted", unit: 1, task: "T-CCCCCCCCCCCC", pr: 11 },
    { event: "unit-end", unit: 2, pr: 12, merge_sha: null, closed: [], routed: ["T-BBBBBBBBBBBB"], found: ["a flaky test"] },
    { event: "unit-end", unit: 2, pr: 12, merge_sha: "s2", closed: ["T-DDDDDDDDDDDD"], routed: [], recovery: true },
  ];
  assert.deepEqual(summarise(log, "unit-cap"), {
    units_done: [1, 2], prs: [10, 12], merge_shas: ["s1", "s2"], closed: ["T-AAAAAAAAAAAA", "T-DDDDDDDDDDDD"],
    routed: ["T-BBBBBBBBBBBB"], minted: ["T-CCCCCCCCCCCC"], stop_reason: "unit-cap", found: ["a flaky test"],
  });
});

test("unit-end may carry the session's usage, cost and throttled count; summary sums each session's last; status says the cost", () => {
  const base = { ts: "2026-10-06T08:00:00Z", event: "unit-end", session_id: "a", unit: 1, pr: null, merge_sha: null, closed: [], routed: [] };
  const usage = (n) => ({ input: n, cache_creation: 10 * n, cache_read: 100 * n, output: 2 * n });
  assert.deepEqual(validateEvent(base), [], "an older agent's unit-end, without the fields, still passes");
  assert.deepEqual(validateEvent({ ...base, usage: usage(1), cost_usd: 0.5, throttled: 0 }), []);
  assert.deepEqual(validateEvent({ ...base, usage: usage(1), cost_usd: null }), [], "an unknown model's cost is null");
  for (const [bad, field] of [[{ usage: { input: 1, cache_creation: 0, cache_read: 0 } }, "usage"], [{ usage: { ...usage(1), output: -1 } }, "usage"],
    [{ usage: { ...usage(1), extra: 1 } }, "usage"], [{ usage: { ...usage(1), input: 1.5 } }, "usage"], [{ cost_usd: "1" }, "cost_usd"],
    [{ throttled: -1 }, "throttled"], [{ throttled: 1.5 }, "throttled"]]) {
    assert.match(validateEvent({ ...base, ...bad }).join("; "), new RegExp(`^${field}: must be`), JSON.stringify(bad));
  }

  // Two sessions; each session's figure is cumulative, so its last unit-end counts.
  const log = [
    { ...base, session_id: "a", unit: 1, usage: usage(1), cost_usd: 0.25 },
    { ...base, session_id: "a", unit: 2, usage: usage(3), cost_usd: 0.75 },
    { ...base, session_id: "b", unit: 3, usage: usage(2), cost_usd: 0.5, throttled: 4 },
  ];
  const s = summarise(log, "unit-cap");
  assert.deepEqual([s.usage, s.cost_usd], [usage(5), 1.25]);
  assert.deepEqual(validateEvent({ ts: base.ts, event: "summary", session_id: "a", ...s }), [], "the summary carries the totals within the contract");
  const unknown = summarise([...log, { ...base, session_id: "c", unit: 4, usage: usage(1), cost_usd: null }], "unit-cap");
  assert.deepEqual([unknown.usage, unknown.cost_usd], [usage(6), null], "one session's unknown cost makes the total unknown");
  const older = summarise([...log, { ...base, session_id: "d", unit: 4 }], "unit-cap");
  assert.deepEqual([older.usage, older.cost_usd], [usage(5), null], "so does a session that logged none");
  assert.ok(!("usage" in summarise([{ ...base, cost_usd: null }], "unit-cap")), "missing Codex tokens are not zero tokens");
  assert.ok(!("usage" in summarise([base], "unit-cap")) && !("cost_usd" in summarise([base], "unit-cap")), "a log with no figures adds no fields");

  // status: the cost so far, when it is known.
  const { runsDir, dir } = newRun("costed");
  const append = (e) => writeFileSync(path.join(dir, "log.jsonl"), `${readFileSync(path.join(dir, "log.jsonl"), "utf8")}${JSON.stringify(e)}\n`);
  assert.doesNotMatch(node(runsDir, ["status", "costed"]).stdout, /cost so far/);
  for (const e of log) append(e);
  const st = node(runsDir, ["status", "costed"]);
  assert.equal(st.status, 0, st.stderr);
  assert.match(st.stdout, /^  cost so far: \$1\.25 \(estimated from chain\/prices\.json; 5 in, 50 cache write, 500 cache read, 10 out\)$/m);
  assert.equal(JSON.parse(node(runsDir, ["status", "costed", "--json"]).stdout).cost_usd, 1.25);
});

test("next --wait blocks while the answer is wait and then says how long the log has been idle; await-ack sees the launched session's ack", async (t) => {
  const { runsDir } = newRun("waits");
  const fast = { CHAIN_WAIT_POLL_MS: "200" };
  assert.deepEqual(JSON.parse(node(runsDir, ["next", "waits", "--wait", "1"], fast).stdout), { action: "launch", unit: 1 }, "anything but wait comes back at once");

  const { spawn } = await import("node:child_process");
  const agent = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "ignore" });
  t.after(() => agent.kill());
  const session = "11111111-2222-3333-4444-555555555555";
  assert.equal(node(runsDir, ["log", "waits", "agent-launched", "--session", session, "--json", JSON.stringify({ unit: 1, pid: agent.pid, model: "m", budget_usd: 1 })]).status, 0);
  const t0 = Date.now();
  const waited = JSON.parse(node(runsDir, ["next", "waits", "--wait", "0.02"], fast).stdout);
  assert.equal(waited.action, "wait");
  assert.ok(Date.now() - t0 >= 1000, "it waited");
  assert.equal(typeof waited.idle_minutes, "number");
  assert.equal("idle_minutes" in JSON.parse(node(runsDir, ["next", "waits"]).stdout), false, "a plain next is unchanged");

  const ack = (s, minutes) => JSON.parse(node(runsDir, ["await-ack", "waits", "1", "--session", s, "--minutes", minutes], fast).stdout).acked;
  assert.equal(ack(session, "0.01"), false);
  assert.equal(node(runsDir, ["ack", "waits", "--unit", "1", "--session", session, "--goal", "the goal"]).status, 0);
  assert.equal(ack(session, "1"), true);
  assert.equal(ack("another", "0.01"), false, "only that session's ack counts");
});

test("the chain machinery names no batch: nothing under chain/ points into a project's audit or batch folders", () => {
  for (const f of readdirSync(CHAIN, { recursive: true })) {
    const file = path.join(CHAIN, f);
    if (!/\.(mjs|sh|md|json)$/.test(f)) continue;
    assert.doesNotMatch(readFileSync(file, "utf8"), /docs\/audits\//, `${f} names an audit path`);
  }
});

test('R13: launch publication failure never releases the held agent', () => {
  const { runsDir, dir } = newRun('log-fail');
  mkdirSync(path.join(dir, 'lock'));
  const r = spawnExited('bash', [LAUNCHER, 'log-fail', '1', '--dry-run'], { encoding: 'utf8', env: runsEnv(runsDir) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /agent was not released/);
  assert.equal(readLog(dir).some(e => e.event === 'unit-start'), false);
  assert.equal(readdirSync(dir).some(f => f.startsWith('.launch-hold')), false);
});

test("usage-limit: the pinned patterns over their fixture lines, and the reset time each names", () => {
  for (const p of USAGE_LIMIT_PATTERNS) for (const line of p.fixtures) assert.equal(usageLimitIn(`launch-agent: started\n${line}\n`).hit, true, line);
  for (const line of NOT_A_HIT) assert.equal(usageLimitIn(line).hit, false, `${line}: the CLI retries it, or it is not a spent allowance`);
  assert.deepEqual(usageLimitIn(""), { hit: false, until: null });
  const ref = Date.parse("2026-10-06T12:00:00Z");
  assert.equal(resetTime("You've hit your session limit · resets 3pm (Europe/London)", ref), "2026-10-06T14:00:00Z", "BST is UTC+1");
  assert.equal(resetTime("You've hit your session limit · resets 11am (UTC)", ref), "2026-10-07T11:00:00Z", "a time already past today is tomorrow's");
  assert.equal(resetTime("You've hit your session limit · resets 12:30am (Asia/Tokyo)", ref), "2026-10-06T15:30:00Z", "the next 00:30 in Tokyo");
  assert.equal(resetTime("You've hit your weekly limit · resets Oct 9, 10:30am (America/New_York)", ref), "2026-10-09T14:30:00Z");
  assert.equal(resetTime("You've hit your Opus limit · progress saved · resets Oct 9, 2027, 9am (UTC)", ref), "2027-10-09T09:00:00Z");
  assert.equal(resetTime("You've hit your monthly spend limit · resets Jan 1, 12am (UTC)", ref), "2027-01-01T00:00:00Z", "a date without a year is the next one");
  assert.equal(resetTime("You've hit your weekly limit · resets 3pm (Not/AZone)", ref), null, "an unknown zone names no time");
  const capped = usageLimitIn("You're out of usage credits. Switch to another model", { ref });
  assert.deepEqual([capped.hit, capped.until, capped.kind], [true, null, "spend-cap"]);
  assert.equal(usageLimitIn("You've hit your weekly limit · resets Oct 9, 10:30am (America/New_York)", { ref }).until, "2026-10-09T14:30:00Z");
});

test("usage-limit: a crashed agent whose log shows a spent allowance ends the run and holds every run until the reset", (t) => {
  const runsDir = mkdtempSync(path.join(tmpdir(), "chain-runs-"));
  t.after(() => rmSync(runsDir, { recursive: true, force: true }));
  const first = newRun("held-a", { runsDir }), second = newRun("held-b", { runsDir });
  const gone = spawnSync(process.execPath, ["-e", ""]).pid; // a pid that has exited
  const session = "11111111-2222-3333-4444-555555555555";
  assert.equal(node(runsDir, ["log", "held-a", "agent-launched", "--session", session, "--json", JSON.stringify({ unit: 1, pid: gone, model: "m", budget_usd: 1 })]).status, 0);
  const agentLog = path.join(first.dir, `agent-1-${session}.log`);
  const reset = new Date(Date.now() + 3 * 86_400_000);
  const day = reset.toLocaleString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  writeFileSync(agentLog, `You've hit your weekly limit · resets ${day}, 10am (UTC)\n`);

  const ended = JSON.parse(node(runsDir, ["next", "held-a"]).stdout);
  assert.equal(ended.action, "end");
  assert.match(ended.reason, /^usage-limit: resets \d{4}-\d\d-\d\dT10:00:00Z$/);
  assert.deepEqual(validateEvent({ ts: at(0), event: "supervisor-stop", session_id: "s", reason: ended.reason }), [], "usage-limit is a standard stop code");
  const hold = JSON.parse(readFileSync(holdPath(runsDir), "utf8"));
  assert.deepEqual([hold.run_id, hold.until, ended.hold_until], ["held-a", ended.reason.slice("usage-limit: resets ".length), hold.until]);
  assert.match(hold.reason, /weekly limit/);

  // Every run on the machine waits, and the launcher cannot start an agent into the spent allowance.
  const waiting = JSON.parse(node(runsDir, ["next", "held-b"]).stdout);
  assert.deepEqual([waiting.action, waiting.hold_until], ["wait", hold.until]);
  const t0 = Date.now();
  assert.equal(JSON.parse(node(runsDir, ["next", "held-b", "--wait", "1"]).stdout).hold_until, hold.until, "--wait does not poll through a hold");
  assert.ok(Date.now() - t0 < 30_000);   // clock-allow: a wait that polled through the hold would last the whole minute; the bound tells at once from a minute
  const pre = node(runsDir, ["preflight", "held-b", "1"]);
  assert.equal(pre.status, 4);
  assert.match(pre.stderr, /allowance is spent until/);

  // An expired hold is removed on the next read, and the run launches as before.
  writeFileSync(holdPath(runsDir), JSON.stringify({ until: "2026-01-01T00:00:00Z", reason: "old", run_id: "held-a" }));
  assert.deepEqual(JSON.parse(node(runsDir, ["next", "held-b"]).stdout), { action: "launch", unit: 1 });
  assert.equal(existsSync(holdPath(runsDir)), false);
  assert.equal(node(runsDir, ["preflight", "held-b", "1"]).status, 0);

  // A spend cap names no reset: it holds until the operator removes HOLD. A damaged HOLD holds too.
  writeFileSync(holdPath(runsDir), JSON.stringify({ until: null, reason: "You're out of usage credits", run_id: "held-a" }));
  assert.equal(readHold(runsDir).until, null);
  assert.equal(node(runsDir, ["preflight", "held-b", "1"]).status, 4);
  writeFileSync(holdPath(runsDir), "{half");
  assert.equal(JSON.parse(node(runsDir, ["next", "held-b"]).stdout).action, "wait");
  rmSync(holdPath(runsDir));
});

test("usage-limit: a crash with no hit in its log recovers as before, and so does one with no log at all", () => {
  const one = [start, launched(1, "a", 101)];
  const ctx = ctxWith(one);
  assert.deepEqual(decide(ctx, { at: T0, isAlive: alive([]) }), { action: "recover", unit: 1, handover_exists: true, crashed_session_id: "a" });
  writeFileSync(path.join(ctx.dir, "agent-1-a.log"), `${NOT_A_HIT.join("\n")}\n`);
  assert.equal(decide(ctx, { at: T0, isAlive: alive([]) }).action, "recover", "a 429 the CLI retried is no hit");
  writeFileSync(path.join(ctx.dir, "agent-1-a.log"), "You've hit your session limit · resets 3pm (UTC)\n");
  const d = decide(ctx, { at: T0, isAlive: alive([]) });
  assert.equal(d.action, "end");
  assert.match(d.reason, /^usage-limit: resets /);
  assert.equal(d.open_unit, 1);
  assert.equal(existsSync(holdPath(path.dirname(ctx.dir))), false, "decide itself writes nothing: next writes the hold");
  const twice = ctxWith([...one, launched(1, "b", 102, 10)]);
  writeFileSync(path.join(twice.dir, "agent-1-b.log"), "You're out of extra usage\n");
  assert.equal(decide(twice, { at: T0, isAlive: alive([]) }).reason, "usage-limit: resets unknown", "a hit outranks second-crash; a spend cap names no reset");
});

// Typed program messages: contract, routing, concurrency and handover delivery.
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { messageFixture, RUN_CLI } from './helpers/message-fixture.mjs';
import { decisionsParagraph, unresolvedQuestions } from '../chain/messages.mjs';
import { main as startMain } from '../chain/start.mjs';

test('message contract: every required field and enum, uuid, nullable and conditional type', () => {
  const common = { ts: '2026-10-07T00:00:00Z', session_id: 'session' };
  const samples = [
    { event: 'question', id: randomUUID(), to: 'supervisor', unit: null, text: 'Question', timeout_minutes: 5, context_id: 'program' },
    { event: 'answer', question_id: randomUUID(), via: 'run-dir', outcome: 'answered', text: 'Answer', unit: null },
    { event: 'answer', question_id: randomUUID(), via: 'resume', outcome: 'answered', text: 'Answer', unit: 1, agent_session_id: 'agent', fork_session_id: null, cost_usd: null },
    { event: 'freeze', id: randomUUID(), reason: 'Need a ruling', context_id: 'program' },
    { event: 'decision', text: 'Proceed', question_id: null, freeze_id: null, context_id: 'program' },
  ];
  for (const sample of samples) {
    assert.deepEqual(validateEvent({ ...common, ...sample }), []);
    for (const key of Object.keys(sample).filter(k => k !== 'event')) {
      const missing = { ...common, ...sample }; delete missing[key];
      assert.ok(validateEvent(missing).some(e => e.startsWith(`${key}:`)), `${sample.event}.${key} required`);
      assert.ok(validateEvent({ ...common, ...sample, [key]: {} }).length, `${sample.event}.${key} type`);
    }
  }
  for (const [field, value] of [['id', 'not-uuid'], ['to', 'everyone'], ['timeout_minutes', 0], ['timeout_minutes', -1], ['timeout_minutes', 1.5]]) {
    assert.ok(validateEvent({ ...common, ...samples[0], [field]: value }).length);
  }
  assert.ok(validateEvent({ ...common, ...samples[0], to: 'agent' }).some(e => e.startsWith('unit:')));
  for (const field of ['via', 'outcome']) assert.ok(validateEvent({ ...common, ...samples[1], [field]: 'invented' }).length);
  for (const outcome of ['answered', 'no-transcript', 'hook-failed', 'budget-exhausted', 'late', 'unavailable']) {
    assert.deepEqual(validateEvent({ ...common, ...samples[2], outcome, fork_session_id: 'fork', cost_usd: 0.02 }), []);
  }
});

for (const event of ['question', 'freeze', 'decision']) test(`log: ${event} requires the current program and matching context`, t => {
  const f = messageFixture(t);
  const fields = event === 'question' ? f.question() : event === 'freeze' ? { id: randomUUID(), reason: 'Wait', context_id: 'messages' } : { text: 'Ruling', question_id: null, freeze_id: null, context_id: 'messages' };
  for (const session of ['agent', 'supervisor', 'old-program', '']) assert.match(f.log(event, fields, session).stderr, /registered program/);
  assert.match(f.log(event, { ...fields, context_id: 'other' }).stderr, /context_id/);
  f.state.session_id = 'program-new'; f.saveProgram();
  assert.match(f.log(event, fields).stderr, /registered program/);
  assert.equal(f.log(event, fields, 'program-new').status, 0);
});

test('log: unknown, duplicate, mistargeted and mismatched run-dir answers are refused', t => {
  const f = messageFixture(t), q = f.question();
  assert.match(f.log('answer', f.answer(q)).stderr, /unknown question/);
  assert.equal(f.log('question', q).status, 0);
  assert.match(f.log('answer', f.answer(q), 'agent').stderr, /registered supervisor/);
  assert.match(f.log('answer', f.answer(q, { unit: 2 })).stderr, /unit differs/);
  assert.match(f.log('answer', f.answer(q, { outcome: 'late' })).stderr, /before the deadline/);
  assert.equal(f.log('supervisor-start', { run_id: 'run', first_unit: 1 }, 'new-supervisor').status, 0);
  assert.match(f.log('answer', f.answer(q)).stderr, /registered supervisor/);
  assert.equal(f.log('answer', f.answer(q), 'new-supervisor').status, 0);
  assert.match(f.log('answer', f.answer(q), 'new-supervisor').stderr, /already has an answer/);
  assert.match(f.log('question', q).stderr, /id already exists/);
});

test('log: deadlines retain late evidence and require a decision before another question', t => {
  const f = messageFixture(t), q = f.question({ timeout_minutes: 1 });
  f.append('question', { ...q, ts: '2026-01-01T00:00:00Z', session_id: 'program-current' });
  assert.match(f.log('answer', f.answer(q)).stderr, /after the deadline/);
  assert.equal(f.log('answer', f.answer(q, { outcome: 'late' })).status, 0);
  assert.equal(unresolvedQuestions(f.ctx().entries).length, 1);
  assert.match(f.log('question', f.question()).stderr, /open question/);
  assert.equal(f.log('decision', { text: 'Resolved from evidence', question_id: q.id, freeze_id: null, context_id: 'messages' }).status, 0);
  assert.equal(f.log('question', f.question()).status, 0);
});

test('log: resume answers require program writer, agent recipient, matching unit and the unit-end session', t => {
  const f = messageFixture(t), q = f.question({ to: 'agent', unit: 1 });
  f.append('unit-end', { unit: 1, pr: null, merge_sha: null, closed: [], routed: [] });
  assert.equal(f.log('question', q).status, 0);
  assert.match(f.log('answer', f.answer(q)).stderr, /not addressed to supervisor/);
  const answer = f.answer(q, { via: 'resume', agent_session_id: 'agent', fork_session_id: 'fork', cost_usd: 0.01 });
  assert.match(f.log('answer', answer, 'agent').stderr, /registered program/);
  assert.match(f.log('answer', { ...answer, unit: 2 }).stderr, /unit differs/);
  assert.match(f.log('answer', { ...answer, agent_session_id: 'another' }).stderr, /did not end/);
  assert.equal(f.log('answer', answer).status, 0);
  const supervisor = f.question(); assert.equal(f.log('question', supervisor).status, 0);
  assert.match(f.log('answer', { ...answer, question_id: supervisor.id, unit: null }).stderr, /not addressed to agent/);
});

test('freeze: STOP persists at boundaries even without its file; releasing never removes STOP', t => {
  const f = messageFixture(t), id = randomUUID();
  assert.equal(f.log('freeze', { id, reason: 'Resolve the interface', context_id: 'messages' }).status, 0);
  assert.equal(existsSync(path.join(f.dir, 'STOP')), true);
  const live = f.ctx(); live.entries.push({ event: 'agent-launched', session_id: 'agent', unit: 1, pid: 123 });
  assert.equal(decide(live, { isAlive: () => true }).action, 'wait', 'no mid-unit pause');
  rmSync(path.join(f.dir, 'STOP'));
  assert.equal(boundary(f.ctx(), { unit: 1 }).reason, 'stop-file');
  assert.equal(decide(f.ctx()).reason, 'stop-file');
  assert.equal(f.cmd(['preflight', 'run', '1']).status, 3);
  assert.match(f.log('decision', { text: 'Bad reference', question_id: null, freeze_id: randomUUID(), context_id: 'messages' }).stderr, /unknown freeze/);
  assert.equal(f.log('decision', { text: 'Resolved', question_id: null, freeze_id: id, context_id: 'messages' }).status, 0);
  assert.equal(boundary(f.ctx(), { unit: 1 }).reason, 'stop-file');
});

function asyncRun(f, args) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [RUN_CLI, ...args], { cwd: f.root, env: f.env });
    let stdout = '', stderr = '';
    child.stdout.on('data', x => { stdout += x; }); child.stderr.on('data', x => { stderr += x; });
    child.on('close', status => resolve({ status, stdout, stderr }));
  });
}

test('log lock: concurrent questions and answers each have exactly one winner', async t => {
  const f = messageFixture(t);
  const ask = q => asyncRun(f, ['log', 'run', 'question', '--json', JSON.stringify(q)]);
  const results = await Promise.all([ask(f.question()), ask(f.question())]);
  assert.deepEqual(results.map(r => r.status).sort(), [0, 1]);
  const q = f.ctx().entries.find(e => e.event === 'question');
  const answer = () => asyncRun(f, ['log', 'run', 'answer', '--json', JSON.stringify(f.answer(q))]);
  assert.deepEqual((await Promise.all([answer(), answer()])).map(r => r.status).sort(), [0, 1]);
});

test('next --wait: a supervisor question interrupts the poll, before wait; expired/agent questions do not', async t => {
  const f = messageFixture(t);
  f.append('agent-launched', { unit: 1, pid: process.pid, model: 'fixture', budget_usd: 1 });
  const waiting = asyncRun(f, ['next', 'run', '--wait', '0.05']);
  const q = f.question(); assert.equal(f.log('question', q).status, 0);
  const result = await waiting; assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).action, 'answer');
  assert.equal(JSON.parse(result.stdout).question.id, q.id);
  const c = f.ctx(), at = Date.parse(c.entries.find(e => e.id === q.id).ts);
  assert.equal(decide(c, { at: at + 300_000, isAlive: () => true }).action, 'wait');
  c.entries.find(e => e.id === q.id).to = 'agent';
  assert.equal(decide(c, { at, isAlive: () => true }).action, 'wait');
});

test('handover: every decision since the previous write, same timestamps and replacement preserved', t => {
  const f = messageFixture(t);
  const ruling = text => f.log('decision', { text, question_id: null, freeze_id: null, context_id: 'messages' });
  assert.equal(ruling('First ruling').status, 0);
  assert.equal(f.cmd(['handover', 'run', '1', '--replace']).status, 0);
  assert.equal(ruling('Second ruling').status, 0);
  assert.equal(f.cmd(['handover', 'run', '2']).status, 0);
  let text = readFileSync(path.join(f.dir, 'handover-2.md'), 'utf8');
  assert.match(text, /Decisions from the program[\s\S]*Second ruling/); assert.doesNotMatch(text, /First ruling/);
  assert.equal(f.cmd(['handover', 'run', '2', '--replace']).status, 0);
  text = readFileSync(path.join(f.dir, 'handover-2.md'), 'utf8'); assert.match(text, /Second ruling/);
  assert.equal(decisionsParagraph(f.ctx().entries), '');
});

test('member init --first-unit carries previous lane decisions and freezes into the replacement handover', async t => {
  const f = messageFixture(t);
  assert.equal(f.log('decision', { text: 'Already delivered', question_id: null, freeze_id: null, context_id: 'messages' }).status, 0);
  assert.equal(f.cmd(['handover', 'run', '1', '--replace']).status, 0);
  assert.equal(f.log('decision', { text: 'Carry this ruling', question_id: null, freeze_id: null, context_id: 'messages' }).status, 0);
  assert.equal(f.log('freeze', { id: randomUUID(), reason: 'Discuss before continuing', context_id: 'messages' }).status, 0);
  // Initialisation is not dispatch: start's eligibility gate separately refuses an open freeze.
  const result = f.cmd(['init', FIXTURE, 'replacement', '--program', 'messages', '--first-unit', '2']);
  assert.equal(result.status, 0, result.stderr);
  const text = readFileSync(path.join(f.runs, 'replacement/handover-2.md'), 'utf8');
  assert.match(text, /Decisions from the program[\s\S]*Carry this ruling[\s\S]*Discuss before continuing/);
  assert.doesNotMatch(text, /Already delivered/);
  assert.equal(JSON.parse(readFileSync(path.join(f.runs, 'replacement/run.json'))).program, 'messages');
  assert.equal(f.cmd(['handover', 'replacement', '2', '--replace']).status, 0);
  assert.match(readFileSync(path.join(f.runs, 'replacement/handover-2.md'), 'utf8'), /Carry this ruling[\s\S]*Discuss before continuing/);
});

for (const reason of ['STOP', 'stopping', 'terminal', 'budget', 'wall-clock', 'HOLD']) test(`member gates enforce ${reason} at both unit boundaries and before launch/recovery`, async t => {
  const f = await programFixture(t), r = f.member();
  if (reason === 'STOP') writeFileSync(path.join(f.dir, 'STOP'), 'operator');
  if (reason === 'stopping') f.edit(s => { s.stopping = { reason: 'budget' }; });
  if (reason === 'terminal') f.edit(s => { s.terminal = { reason: 'program-complete' }; });
  if (reason === 'budget') f.edit(s => { s.snapshot.limits.budget_usd = 0; });
  if (reason === 'wall-clock') f.edit(s => { s.created_at = new Date(f.opts.at - 3 * 3600000).toISOString(); });
  if (reason === 'HOLD') writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until: null, reason: 'quota' }));
  const expected = ({ STOP: 'stop-file: program', stopping: 'budget: program', terminal: 'stop-file: program', budget: 'budget: program', 'wall-clock': 'wall-clock: program', HOLD: 'usage-limit: resets unknown' })[reason];
  for (const pct of [null, 1]) assert.equal(boundary(r.ctx(), { unit: 1, pct, at: f.opts.at }).reason, expected);
  assert.equal(decide(r.ctx(), { at: f.opts.at, isAlive: () => false }).reason, expected);
  r.append('agent-launched', { unit: 1, pid: 99999, budget_usd: 1 });
  const d = decide(r.ctx(), { at: f.opts.at, isAlive: () => false }); assert.equal(d.action, 'end'); assert.equal(d.reason, expected);
  assert.equal(f.cli(['preflight', r.runId, '1'], 'run.mjs').status, reason === 'HOLD' ? 4 : 3);
});

// Every file under a fixture root, by path, with its content's digest: a status query must leave it unchanged.
const treeDigest = (root, dir = root, out = {}) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) treeDigest(root, file, out); else out[path.relative(root, file)] = createHash('sha256').update(readFileSync(file)).digest('hex');
  }
  return out;
};

test('run status leaves an expired HOLD and the fixture tree unchanged; active and malformed HOLDs still hold; next still removes an expired one', async t => {
  const f = await programFixture(t), r = f.member(), hold = holdPath(f.runRoot);
  const expired = JSON.stringify({ until: new Date(Date.now() - 60_000).toISOString(), reason: 'old reset', run_id: 'other' });
  for (const [text, held] of [[expired, false], [JSON.stringify({ until: null, reason: 'spend cap', run_id: 'other' }), true], ['{half', true]]) {
    writeFileSync(hold, text);
    const before = treeDigest(f.root);
    const status = f.cli(['status', r.runId, '--json'], 'run.mjs');
    assert.equal(status.status, 0, status.stderr);
    const next = JSON.parse(status.stdout).next;
    assert.equal(next.action === 'end' && next.reason.startsWith('usage-limit'), held, JSON.stringify(next));
    assert.equal(existsSync(hold) && readFileSync(hold, 'utf8'), text, 'run status leaves HOLD in place');
    assert.deepEqual(treeDigest(f.root), before, `run status writes nothing over ${text}`);
  }
  writeFileSync(hold, expired);
  const next = f.cli(['next', r.runId], 'run.mjs');
  assert.equal(next.status, 0, next.stderr);
  assert.equal(existsSync(hold), false, 'execution keeps its expired-hold cleanup');
});

for (const reason of ['found', 'routed', 'minted', 'sibling-mint']) test(`member end gate forces a ${reason} handover below the context threshold`, async t => {
  const f = await programFixture(t), r = f.member();
  r.append('agent-launched', { unit: 1, pid: 99999, budget_usd: 1 });
  r.append('unit-end', { unit: 1, pr: 1, merge_sha: 'merged', closed: [], routed: [], ...(reason === 'sibling-mint' ? {} : { [reason]: [reason === 'found' ? 'New work' : 'T-000000000001'] }) });
  if (reason === 'sibling-mint') f.member('sibling').append('task-minted', { unit: 1, task: 'T-000000000001', pr: 2, slot: 1 });
  const d = boundary(r.ctx(), { unit: 1, pct: 1, at: f.opts.at }); assert.equal(d.action, 'handover'); assert.equal(d.reason, reason);
  const standalone = r.ctx(); delete standalone.run.program;
  assert.equal(boundary(standalone, { unit: 1, pct: 1 }).action, 'continue');
});

test('member start gate delivers decisions once per session and open freeze reasons with STOP', async t => {
  const f = await programFixture(t), r = f.member();
  r.append('decision', { text: 'Use the new interface', question_id: null, freeze_id: null, context_id: f.id });
  const read = session => {
    const result = f.cli(['boundary', r.runId, '--unit', '1', '--session', session], 'run.mjs');
    assert.equal(result.status, 0, result.stderr); return JSON.parse(result.stdout);
  };
  assert.equal(read('agent-a').directives[0].text, 'Use the new interface');
  assert.equal(read('agent-a').directives.length, 0);
  assert.equal(read('agent-b').directives.length, 1);
  assert.ok(existsSync(path.join(r.dir, 'directives-read-agent-a.json')));
  r.append('freeze', { id: 'freeze', reason: 'Surface conflict', context_id: f.id });
  const stop = read('agent-a'); assert.equal(stop.action, 'stop'); assert.equal(stop.directives[0].reason, 'Surface conflict');
});

test('member pending boundary waits only for the preceding unit, expires after fifteen minutes, and --wait polls to consideration', async t => {
  const f = await programFixture(t), r = f.member();
  f.log('boundary-pending', { run_id: r.runId, unit: 1, reason: 'found' });
  const pending = f.entries().find(e => e.event === 'boundary-pending');
  const d = boundary(r.ctx(), { unit: 2, at: Date.parse(pending.ts) });
  assert.equal(d.action, 'wait'); assert.equal(d.pending_boundary, 1); assert.equal(Date.parse(d.until), Date.parse(pending.ts) + 15 * 60000);
  assert.equal(boundary(r.ctx(), { unit: 1 }).action, 'go');
  assert.equal(boundary(r.ctx(), { unit: 2, at: Date.parse(d.until) }).action, 'go');
  const child = asyncRun({ env: { ...f.env, CHAIN_SESSION_ID: 'successor' }, root: f.root }, ['boundary', r.runId, '--unit', '2', '--wait', '0.1']);
  await new Promise(resolve => setTimeout(resolve, 100));
  r.append('decision', { text: 'Review complete', question_id: null, freeze_id: null, context_id: f.id });
  f.log('boundary-considered', { run_id: r.runId, unit: 1 });
  const result = await child; assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).action, 'go'); assert.equal(JSON.parse(result.stdout).directives[0].text, 'Review complete');
  assert.equal(f.cli(['boundary', r.runId, '--unit', '2', '--wait', '16'], 'run.mjs').status, 2);
});

test('member boundary still reports a local STOP when program state is unavailable', async t => {
  const f = await programFixture(t), r = f.member();
  writeFileSync(path.join(r.dir, 'STOP'), 'operator');
  rmSync(path.join(f.dir, 'program.json'));
  const result = f.cli(['boundary', r.runId, '--unit', '1', '--session', 'successor'], 'run.mjs');
  assert.equal(result.status, 0, result.stderr);
  const gate = JSON.parse(result.stdout);
  assert.equal(gate.action, 'stop');
  assert.equal(gate.reason, 'stop-file');
});

test('member boundary delivers the ruling when consideration is appended after its member log read', async t => {
  const f = await programFixture(t), r = f.member();
  f.log('boundary-pending', { run_id: r.runId, unit: 1, reason: 'found' });
  const preload = path.join(f.root, 'boundary-interleave.cjs'), marker = path.join(f.root, 'interleaved');
  const decision = { event: 'decision', ts: new Date().toISOString(), session_id: 'program',
    text: 'Review complete', question_id: null, freeze_id: null, context_id: f.id };
  const considered = { event: 'boundary-considered', ts: decision.ts, session_id: 'program', run_id: r.runId, unit: 1 };
  // Force the reported ordering after a successful member-log read under the gate's lock.
  // Keep the real reads and polling; only schedule the two fixture appends deterministically.
  writeFileSync(preload, `const fs = require('node:fs');
const read = fs.readFileSync;
let appended = false;
fs.readFileSync = function(file, ...args) {
  const value = read.call(this, file, ...args);
  if (!appended && file === ${JSON.stringify(path.join(r.dir, 'log.jsonl'))} && fs.existsSync(${JSON.stringify(path.join(r.dir, 'lock'))})) {
    appended = true;
    fs.appendFileSync(file, ${JSON.stringify(JSON.stringify(decision) + '\n')});
    fs.appendFileSync(${JSON.stringify(path.join(f.dir, 'log.jsonl'))}, ${JSON.stringify(JSON.stringify(considered) + '\n')});
    fs.writeFileSync(${JSON.stringify(marker)}, 'appended');
  }
  return value;
};
require('node:module').syncBuiltinESMExports();
`);
  const result = f.cli(['boundary', r.runId, '--unit', '2', '--wait', '0.1', '--session', 'successor'], 'run.mjs',
    { NODE_OPTIONS: `--require=${preload}` });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(marker), 'the ruling and consideration were appended between the reads');
  const gate = JSON.parse(result.stdout);
  assert.equal(gate.action, 'go');
  assert.deepEqual(gate.directives.map(e => e.text), ['Review complete']);
  const again = f.cli(['boundary', r.runId, '--unit', '2', '--session', 'successor'], 'run.mjs');
  assert.equal(again.status, 0, again.stderr);
  assert.equal(JSON.parse(again.stdout).action, 'go');
  assert.deepEqual(JSON.parse(again.stdout).directives, [], 'the ruling is delivered once per session');
});

test('HOLD is preserved by logged usage stops, never shortened, and null is only written when absent', async t => {
  const f = await programFixture(t), r = f.member(), later = new Date(Date.now() + 3600000).toISOString(), sooner = new Date(Date.now() + 1800000).toISOString();
  writeHold(f.runRoot, { until: later, reason: 'long reset', run_id: 'other' });
  writeHold(f.runRoot, { until: sooner, reason: 'short reset', run_id: r.runId }); assert.equal(readHold(f.runRoot).until, later);
  writeHold(f.runRoot, { until: null, reason: 'cap', run_id: r.runId }); assert.equal(readHold(f.runRoot).until, later);
  r.append('agent-launched', { unit: 1, pid: 99999999, budget_usd: 1 });
  r.append('stop', { unit: 1, reason: `usage-limit: resets ${sooner}` });
  const next = f.cli(['next', r.runId], 'run.mjs'); assert.equal(next.status, 0, next.stderr); assert.equal(readHold(f.runRoot).until, later);
  rmSync(path.join(f.runRoot, 'HOLD'));
  writeHold(f.runRoot, { until: null, reason: 'cap', run_id: r.runId }); assert.equal(readHold(f.runRoot).until, null);
  writeHold(f.runRoot, { until: later, reason: 'reset', run_id: r.runId }); assert.equal(readHold(f.runRoot).until, null);
});

test('run contract validates optional member mint slot and supervisor cost', () => {
  const common = { ts: new Date().toISOString(), session_id: 'fixture' };
  const mint = { ...common, event: 'task-minted', unit: 1, task: 'T-000000000001', pr: null, slot: 1 };
  assert.deepEqual(validateEvent(mint), []); assert.ok(validateEvent({ ...mint, slot: 0 }).length);
  const stop = { ...common, event: 'supervisor-stop', reason: 'plan-complete', cost_usd: 0.3 };
  assert.deepEqual(validateEvent(stop), []); assert.ok(validateEvent({ ...stop, cost_usd: 'unknown' }).length);
});

import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';

test('Codex launcher: actual thread id, same environment/checkout/caps, ack order, and token-only unit-end', async t => {
  const f = providerLaunch(t, 'codex'); await waitExit(f.pid);
  await waitExit(f.argv.pid);
  const { args, cwd, env, limit } = f.argv;
  assert.deepEqual(args.slice(0, -1), ['exec', '--json', '-s', 'danger-full-access', '-c', 'approval_policy="never"', '--model', 'gpt-fixture', '-c', 'model_reasoning_effort="high"', ...CODEX_CONTRACT]);
  assert.equal(args.at(-1), readFileSync(path.join(f.dir, 'handover-1.md'), 'utf8'));
  assert.equal(cwd, f.root); assert.equal(env.ORBIT_HEADLESS, '1'); assert.equal(env.CI, 'true');
  assert.equal(env.CHAIN_RUN_ID, 'provider-run'); assert.equal(env.CHAIN_UNIT, '1'); assert.equal(env.CHAIN_PLAN, FIXTURE);
  assert.equal(env.CHAIN_PROVIDER, 'codex'); assert.ok(Number(limit) > 0 && Number(limit) <= 2000);
  const log = readLog(f.dir); assertContract(log);
  const launch = events(log, 'agent-launched')[0], end = events(log, 'unit-end')[0];
  assert.equal(launch.cli_version, 'codex-cli 0.119.0', 'the real Codex monitor publishes the launch probe');
  assert.equal(launch.session_id, '0199a213-81c0-7800-8aa1-bbab2a035a53'); assert.equal(launch.provider, 'codex');
  assert.equal(launch.budget_usd, null); assert.equal(launch.pid, f.pid);
  assert.match(f.launched.stdout, new RegExp(`pid=${f.pid} session=${launch.session_id} guard=none log=`));
  const transcript = readFileSync(path.join(f.dir, `agent-1-${launch.session_id}.log`), 'utf8');
  assert.match(transcript, /thread.started/); assert.match(transcript, /fake Codex startup diagnostic/);
  assert.match(transcript, /turn.completed/);
  assert.ok(log.indexOf(launch) < log.indexOf(events(log, 'agent-start')[0]));
  assert.match(args.at(-1), /CHAIN_SESSION_FILE/);
  assert.equal(JSON.parse(readFileSync(path.join(f.dir, 'run.json'), 'utf8')).plan_snapshot.engine.provider, 'codex');
  assert.equal(end.session_id, launch.session_id); assert.equal(end.cost_usd, null);
  assert.deepEqual(end.usage, { input: 20, cache_creation: 0, cache_read: 80, output: 10 });
  const status = JSON.parse(f.cli('status', 'provider-run', '--json').stdout);
  assert.equal(status.agent.alive, false); assert.equal(status.cost_usd, null); assert.deepEqual(status.usage, end.usage);
  assert.match(f.cli('status', 'provider-run').stdout, /tokens so far:.*dollar cost unavailable/);
});

test('Claude launcher retains its exact command line and session environment', t => {
  const f = providerLaunch(t, 'claude');
  const id = /session=([^ ]+)/.exec(f.launched.stdout)[1];
  assert.deepEqual(f.argv.args, ['-p', '--session-id', id, '--model', 'claude-opus-5-5[1m]', '--dangerously-skip-permissions', '--max-budget-usd', '1', readFileSync(path.join(f.dir, 'handover-1.md'), 'utf8').trimEnd()]);
  assert.equal(f.argv.env.CHAIN_SESSION_ID, id);
  assert.equal(events(readLog(f.dir), 'agent-launched')[0].cli_version, '2.1.285 (Claude Code)');
});

test('Codex time cap stops a live unit and ends with budget, without crash recovery', async t => {
  const f = providerLaunch(t, 'codex', 'timeout');
  const live = JSON.parse(f.cli('status', 'provider-run', '--json').stdout);
  assert.equal(live.agent.alive, true); assert.equal(live.next.action, 'wait');
  await waitExit(f.pid);
  await waitExit(f.argv.pid);
  assert.equal(JSON.parse(f.cli('next', 'provider-run').stdout).reason, 'budget: agent time limit');
  assert.equal(readFileSync(path.join(f.home, 'helper.term'), 'utf8'), 'ignored', 'the descendant received and ignored SIGTERM');
  await waitExit(Number(readFileSync(path.join(f.home, 'helper.pid'), 'utf8')));
});

test('Codex quota exit is a usage-limit with a HOLD, never a crash recovery', async t => {
  const f = providerLaunch(t, 'codex', 'quota'); await waitExit(f.pid);
  const result = JSON.parse(f.cli('next', 'provider-run').stdout);
  assert.match(result.reason, /^usage-limit: resets /); assert.ok(result.hold_until);
  assert.equal(readHold(f.env.CHAIN_RUNS_DIR).until, result.hold_until);
});

test('BF-MV6EFCUNNS40: Codex capacity and exhausted 503 exits end next without recovery or HOLD', t => {
  const capacity = 'Selected model is at capacity. Please try a different model.';
  const fixtures = [
    [{ type: 'turn.failed', error: { message: capacity } }],
    [{ type: 'error', message: capacity }],
    [1, 2, 3].map(n => ({ type: 'error', message: `Reconnecting... ${n}/3 (503 Service Unavailable)` }))
      .concat({ type: 'turn.failed', error: { message: capacity } }),
    [{ type: 'turn.failed', error: { message: 'exceeded retry limit, last status: 503 Service Unavailable' } }],
    [{ type: 'error', message: 'exceeded retry limit, last status: 503 Service Unavailable' }],
    [{ type: 'turn.failed', error: { message: '503 Service Unavailable' } }],
  ];
  for (const [i, fixture] of fixtures.entries()) {
    const id = `capacity-${i}`, f = newRun(id);
    t.after(() => rmSync(f.runsDir, { recursive: true, force: true }));
    const gone = spawnSync(process.execPath, ['-e', '']).pid;
    // An already attempted recovery must not turn a vendor refusal into second-crash either.
    for (const session of ['first', 'recovery']) {
      const logged = node(f.runsDir, ['log', id, 'agent-launched', '--session', session, '--json',
        JSON.stringify({ unit: 1, pid: gone, provider: 'codex', model: 'gpt-fixture', budget_usd: null })]);
      assert.equal(logged.status, 0, logged.stderr);
      writeFileSync(path.join(f.dir, `agent-1-${session}.log`), fixture.map(e => JSON.stringify(e)).join('\n') + '\n');
      const next = node(f.runsDir, ['next', id]);
      assert.equal(next.status, 0, next.stderr);
      const result = JSON.parse(next.stdout);
      assert.equal(result.action, 'end');
      assert.match(result.reason, /^vendor-capacity: /, `${i}: ${session}`);
      assert.equal(result.open_unit, 1);
      assert.equal(Object.hasOwn(result, 'hold_until'), false);
      assert.equal(existsSync(holdPath(f.runsDir)), false, 'capacity is not a spent account allowance');
      assert.deepEqual(validateEvent({ ts: at(0), event: 'supervisor-stop', session_id: 'sup', reason: result.reason }), []);
    }
  }
});

test('BF-MV6EFCUNNS40: quoted capacity, unfinished reconnects and later success do not mask a crash', t => {
  const capacity = 'Selected model is at capacity. Please try a different model.';
  const refusal = { type: 'turn.failed', error: { message: capacity } };
  const fixtures = [
    [{ type: 'item.completed', item: { type: 'command_execution', aggregated_output: capacity } }],
    [{ type: 'item.completed', item: { type: 'agent_message', text: capacity } }],
    [{ type: 'error', message: 'Reconnecting... 1/3 (503 Service Unavailable)' }],
    [{ type: 'turn.failed', error: { message: 'Service Unavailable' } }],
    [{ type: 'turn.failed', error: { message: '503 unrelated failure' } }],
    [refusal, { type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } }],
    [refusal, { type: 'turn.started' }],
    [refusal, { type: 'error', message: 'unrelated failure' }],
    [{ type: 'turn.failed', error: { message: { malformed: capacity } } }],
  ];
  for (const fixture of fixtures) {
    const ctx = ctxWith([start, { ...launched(1, 'a', 101), provider: 'codex' }]);
    t.after(() => rmSync(path.dirname(ctx.dir), { recursive: true, force: true }));
    writeFileSync(path.join(ctx.dir, 'agent-1-a.log'), fixture.map(e => JSON.stringify(e)).join('\n'));
    assert.equal(decide(ctx, { at: T0, isAlive: alive([]) }).action, 'recover');
  }
  const claude = ctxWith([start, launched(1, 'a', 101)]);
  t.after(() => rmSync(path.dirname(claude.dir), { recursive: true, force: true }));
  writeFileSync(path.join(claude.dir, 'agent-1-a.log'), JSON.stringify(refusal));
  assert.equal(decide(claude, { at: T0, isAlive: alive([]) }).action, 'recover', 'classification is Codex-only');
});

test('Codex usage-limit parsing ignores retry errors and quoted limit text in tool output', () => {
  assert.equal(usageLimitIn(JSON.stringify({ type: 'item.completed', item: { type: 'command_execution', aggregated_output: "You've hit your session limit · resets 3pm (UTC)" } }), { provider: 'codex' }).hit, false, 'a Codex tool reading Claude fixtures must not hold the account');
  const msg = "You've hit your usage limit. Try again in 2 hours 5 minutes.";
  const hit = usageLimitIn(JSON.stringify({ type: 'turn.failed', error: { message: msg } }), { ref: Date.parse('2026-10-08T00:00:00Z') });
  assert.equal(hit.until, '2026-10-08T02:05:00Z');
  for (const e of [{ type: 'error', message: '429 Too Many Requests; reconnecting' }, { type: 'item.completed', item: { text: msg } }]) assert.equal(usageLimitIn(JSON.stringify(e)).hit, false);
  assert.equal(usageLimitIn(JSON.stringify({ type: 'error', message: 'You exceeded your current quota, please check your plan and billing details.' })).until, null);
});


test('Codex boundary always hands over to keep one capped invocation per unit', () => {
  const ctx = ctxWith([]); ctx.plan.engine = { provider: 'codex', model: 'gpt-fixture' };
  const result = boundary(ctx, { unit: 1, pct: 1 });
  assert.equal(result.action, 'handover'); assert.equal(result.reason, 'codex-unit');
});


test('Codex startup without thread.started fails instead of inventing a session ID', t => {
  providerLaunch(t, 'codex', 'no-thread');
});


test("chain launcher removes inherited scoping from the headless worker environment", t => {
  const bin = mkdtempSync(path.join(tmpdir(), "chain-role-")), seen = path.join(bin, "worker-env");
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(path.join(bin, "node"), `#!/usr/bin/env bash
for argument in "$@"; do case "$argument" in */dry-agent.mjs) printf '%s|%s' "\${ORBIT_SESSION_ROLE-unset}" "$ORBIT_HEADLESS" > "$ROLE_SEEN" ;; esac; done
exec ${JSON.stringify(process.execPath)} "$@"
`, { mode: 0o755 });
  const r = launchDry("scoping-inheritance", { PATH: `${bin}${path.delimiter}${process.env.PATH}`, ORBIT_SESSION_ROLE: "scoping", ROLE_SEEN: seen }); // path-allow: bash, git, ps and pgrep run and inspect the scratch launcher processes
  assert.equal(r.res.status, 0, r.res.stderr);
  assert.equal(readFileSync(seen, "utf8"), "unset|1");
});


test('unit-end found is a list of discovery strings, retained distinctly by the run summary', () => {
  const end = { ts: '2026-10-12T00:00:00Z', event: 'unit-end', session_id: 'agent', unit: 1,
    pr: null, merge_sha: null, closed: [], routed: [] };
  assert.deepEqual(validateEvent({ ...end, found: [] }), []);
  assert.deepEqual(validateEvent({ ...end, found: ['Retain work'] }), []);
  for (const found of ['Retain work', [123], [{ text: 'Retain work' }]]) assert.ok(validateEvent({ ...end, found }).some(e => e.startsWith('found:')));
  assert.deepEqual(summarise([{ ...end, found: ['Retain work'] }, { ...end, unit: 2, found: ['Retain work', 'Other work'] }], 'unit-cap').found,
    ['Retain work', 'Other work']);
});


async function queuedMember(t, { paths = ['bin/second.mjs'], depends = [] } = {}) {
  const f = await programFixture(t), r = f.member();
  const meta = JSON.parse(readFileSync(path.join(r.dir, 'run.json'), 'utf8'));
  meta.plan_snapshot.units[1].scope.paths = paths;
  meta.plan_snapshot.units[1].scope.tasks = ['T-000000000002'];
  writeFileSync(path.join(r.dir, 'run.json'), JSON.stringify(meta));
  writeFileSync(path.join(r.dir, 'handover-2.md'), 'Successor\n');
  r.append('agent-launched', { unit: 1, pid: 99999, budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 1, plan_unit: 'one' });
  r.append('unit-end', { unit: 1, pr: 41, merge_sha: null, closed: ['T-000000000001'], routed: [], queued_files: ['bin/first.mjs', 'backlog/archive/done.md'] });
  r.append('handover-ready', { unit: 1, next_unit: 2 });
  const ctx = () => ({ ...r.ctx(), records: r.ctx().plan.units[1].scope.tasks.map(id => ({ id, depends_on: depends })) });
  const options = { at: f.opts.at, isAlive: () => false };
  return { f, r, ctx, options };
}

test('two independent units: the second launches while the first pull request is queued', async t => {
  const { r, ctx, options } = await queuedMember(t);
  assert.deepEqual(decide(ctx(), options), { action: 'launch', unit: 2 });
  assert.equal(boundary(ctx(), { unit: 1, pct: 1, at: options.at }).reason, 'queued-pr');
  r.append('agent-launched', { unit: 2, pid: 99998, session_id: 'second', budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 2, plan_unit: 'two', session_id: 'second' });
  const entries = readLog(r.dir);
  assert.ok(entries.findIndex(e => e.event === 'unit-start' && e.unit === 2) > entries.findIndex(e => e.event === 'unit-end' && e.unit === 1));
  assert.equal(entries.some(e => e.event === 'pr-landed'), false);
});

test('an overlapping successor waits for the queued pull request', async t => {
  const { f, r, ctx, options } = await queuedMember(t, { paths: ['bin/**'] });
  const d = decide(ctx(), options);
  assert.equal(d.action, 'wait'); assert.equal(d.pr, 41); assert.equal(d.path, 'bin/first.mjs');
  assert.equal(boundary(ctx(), { unit: 2, at: options.at }).action, 'wait');
  f.log('unit-accepted', { run_id: r.runId, unit: 1, pr: 41, merge_sha: 'landed', ci: 'success' });
  assert.equal(decide(ctx(), options).action, 'launch');
});

test('BF-MV552KQA5NE6: a cap during the queued unit MERGED wait recovers that unit', async t => {
  const { f, r, ctx, options } = await queuedMember(t, { paths: ['bin/**'] });
  const entries = readLog(r.dir).filter(e => e.event !== 'handover-ready');
  entries.find(e => e.event === 'agent-launched').provider = 'codex';
  writeFileSync(path.join(r.dir, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
  r.append('pr-opened', { unit: 1, pr: 41 });
  r.append('handover-written', { unit: 1 });
  r.append('agent-time-limit', { unit: 1, minutes: 60 });
  f.log('boundary-considered', { run_id: r.runId, unit: 1 });
  const d = decide(ctx(), options);
  assert.equal(d.action, 'recover'); assert.equal(d.unit, 1);
  assert.equal(d.reason, 'agent-time-limit: prepared CI handover');
});

test('a dependent successor waits for the queued pull request', async t => {
  const { r, ctx, options } = await queuedMember(t, { depends: ['T-000000000001'] });
  const d = decide(ctx(), options);
  assert.equal(d.action, 'wait'); assert.equal(d.pr, 41); assert.equal(d.dependency, 'T-000000000001');
  r.append('pr-landed', { unit: 1, pr: 41, merge_sha: 'landed' });
  assert.equal(decide(ctx(), options).action, 'launch');
});

test('a queue ejection recovers the earlier unit before any successor', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'new-head' });
  const d = decide(ctx(), options);
  assert.equal(d.action, 'recover'); assert.equal(d.unit, 1); assert.match(d.reason, /checks failed/);
  assert.equal(d.next_unit, 2);
});

test('an ejection that widens the queued pull request holds a successor that now overlaps', async t => {
  const { r, ctx, options } = await queuedMember(t);
  assert.equal(decide(ctx(), options).action, 'launch');
  r.append('agent-launched', { unit: 2, pid: 99998, session_id: 'second', budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 2, plan_unit: 'two', session_id: 'second' });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'wider-head' });
  const calls = [];
  const runner = (cmd, args) => { calls.push([cmd, ...args]); return { status: 0, stdout: 'bin/first.mjs\nbin/second.mjs\n' }; };
  const d = decide(ctx(), { ...options, isAlive: pid => pid === 99998, runner });
  assert.deepEqual(calls, [['gh', 'pr', 'diff', '41', '--name-only']]);
  assert.equal(d.action, 'wait'); assert.equal(d.unit, 2); assert.equal(d.pr, 41); assert.equal(d.path, 'bin/second.mjs');
  assert.equal(d.held, true);
  const holds = readLog(r.dir).filter(e => e.event === 'successor-held');
  assert.equal(holds.length, 1); assert.equal(holds[0].unit, 2); assert.equal(holds[0].path, 'bin/second.mjs');
  assertContract(readLog(r.dir));
  assert.equal(boundary(ctx(), { unit: 2, at: options.at }).held, true);
  r.append('pr-landed', { unit: 1, pr: 41, merge_sha: 'landed' });
  assert.equal(decide(ctx(), { ...options, isAlive: pid => pid === 99998 }).held, undefined);
});


test('queue observations record landing or ejection, never confuse pending checks or a failed read with a landing', async t => {
  const { r, ctx } = await queuedMember(t);
  const observe = data => observeQueue(ctx(), { runner: (cmd, args) => {
    assert.equal(cmd, 'gh');
    if (args[0] === 'api') return { status: 0, stdout: JSON.stringify({ data: { repository: { pullRequest: { id: 'PR41', state: data.state, headRefOid: data.headRefOid, isInMergeQueue: false, autoMergeRequest: null } } } }) };
    assert.deepEqual(args.slice(0, 3), ['pr', 'view', '41']);
    assert.match(args.at(-1), /autoMergeRequest/);
    return { status: 0, stdout: JSON.stringify(data) };
  } });
  const open = { state: 'OPEN', mergeCommit: null, autoMergeRequest: { enabledAt: 'now' }, mergeStateStatus: 'BLOCKED', headRefOid: 'head' };
  assert.deepEqual(observe(open), []);
  assert.throws(() => observeQueue(ctx(), { runner: () => ({ status: 1, stderr: 'offline' }) }), /offline/);
  assert.throws(() => observe({ state: 'MERGED', mergeCommit: null }), /incomplete/);
  assert.equal(observe({ ...open, autoMergeRequest: null })[0].event, 'pr-ejected');
  assert.deepEqual(observe({ ...open, autoMergeRequest: null }), [], 'one ejection per unchanged head/reason');
  assert.equal(observe({ ...open, headRefOid: 'fix', mergeStateStatus: 'UNSTABLE' })[0].event, 'pr-ejected');
  assert.equal(observe({ state: 'MERGED', mergeCommit: { oid: 'merged' } })[0].merge_sha, 'merged');
  assert.deepEqual(observe({ state: 'MERGED', mergeCommit: { oid: 'merged' } }), []);
  assert.equal(readLog(r.dir).filter(e => e.event === 'pr-landed').length, 1);
});

test('ejection revalidation is once per new head, holds all overlapping started successors and leaves an independent worker running', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('agent-launched', { unit: 2, pid: 99998, session_id: 'second', budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 2, plan_unit: 'two', session_id: 'second' });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'one' });
  let reads = 0;
  const runner = () => ({ status: 0, stdout: ++reads === 1 ? 'bin/first.mjs\n' : 'bin/first.mjs\nbin/second.mjs\n' });
  const opts = { ...options, runner, isAlive: pid => pid === 99998 };
  assert.equal(decide(ctx(), opts).held, undefined);
  assert.equal(decide(ctx(), opts).held, undefined); assert.equal(reads, 1);
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'two' });
  assert.equal(decide(ctx(), opts).held, true); assert.equal(reads, 2);
  assert.equal(decide(ctx(), opts).held, true); assert.equal(readLog(r.dir).filter(e => e.event === 'successor-held').length, 1);
});

test('ejection diff failures hold the lane and a queue recovery cannot be launched beside a live successor', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('agent-launched', { unit: 2, pid: 99998, session_id: 'second', budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 2, plan_unit: 'two', session_id: 'second' });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'one' });
  const bad = decide(ctx(), { ...options, runner: () => ({ status: 1, stderr: 'offline' }) });
  assert.equal(bad.action, 'wait'); assert.match(bad.reason, /offline/);
  const runner = () => ({ status: 0, stdout: 'bin/first.mjs\n' });
  assert.equal(decide(ctx(), { ...options, runner, isAlive: pid => pid === 99998 }).action, 'wait');
  r.append('handover-ready', { unit: 2, next_unit: 3, session_id: 'second' });
  const d = decide(ctx(), { ...options, runner });
  assert.equal(d.action, 'recover'); assert.equal(d.unit, 1); assert.equal(d.next_unit, 3);
});

test('queued successor uses lane surfaces only without scope.paths and refuses missing dependency facts', async t => {
  const { ctx, options } = await queuedMember(t, { paths: [] });
  assert.equal(decide(ctx(), options).path, 'bin/first.mjs');
  const missing = ctx(); missing.plan.units[1].scope.paths = ['other/**']; missing.records = [];
  assert.equal(decide(missing, options).dependency, '(unknown task dependencies)');
});

test('queued_files contract requires a queued PR and canonical literal changed files; old null-merge writers stay compatible', () => {
  const end = { event: 'unit-end', ts: '2026-10-15T00:00:00Z', session_id: 'agent', unit: 1, pr: 41, merge_sha: null, closed: [], routed: [] };
  assert.deepEqual(validateEvent(end), []);
  assert.deepEqual(validateEvent({ ...end, queued_files: ['src/new.mjs'] }), []);
  for (const fields of [{ queued_files: [] }, { queued_files: ['../outside'] }, { queued_files: ['src/**'] }, { queued_files: ['src/new.mjs'], pr: null }, { queued_files: ['src/new.mjs'], merge_sha: 'landed' }]) {
    assert.ok(validateEvent({ ...end, ...fields }).some(e => e.startsWith('queued_files:')));
  }
});

test('a held successor already queued has auto-merge disabled before its hold is recorded', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('agent-launched', { unit: 2, pid: 99998, session_id: 'second', budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 2, plan_unit: 'two', session_id: 'second' });
  r.append('unit-end', { unit: 2, pr: 42, merge_sha: null, closed: [], routed: [], queued_files: ['bin/second.mjs'] });
  r.append('handover-ready', { unit: 2, next_unit: 3, session_id: 'second' });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'wider-head' });
  const calls = []; let autoEnabled = true;
  const runner = (cmd, args) => {
    calls.push(args);
    if (args[1] === 'diff') return { status: 0, stdout: 'bin/first.mjs\nbin/second.mjs\n' };
    assert.equal(readLog(r.dir).some(e => e.event === 'successor-held'), false);
    if (args[0] === 'api') return { status: 0, stdout: JSON.stringify({ data: { repository: { pullRequest: { id: 'PR42', state: 'OPEN', headRefOid: 'second', isInMergeQueue: false, autoMergeRequest: autoEnabled ? { enabledAt: 'now' } : null } } } }) };
    autoEnabled = false; return { status: 0, stdout: '' };
  };
  assert.equal(decide(ctx(), { ...options, runner }).action, 'recover');
  assert.deepEqual(calls[0], ['pr', 'diff', '41', '--name-only']);
  assert.deepEqual(calls[1].slice(0, 2), ['api', 'graphql']);
  assert.deepEqual(calls[2], ['pr', 'merge', '42', '--disable-auto']);
  assert.deepEqual(calls[3].slice(0, 2), ['api', 'graphql']);
});

test('a queue recovery that crashes cannot be recovered twice and an explicit stop still ends the run', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
  r.append('agent-launched', { unit: 1, pid: 99997, session_id: 'repair', budget_usd: 1, model: 'fixture' });
  r.append('recovery-launched', { unit: 1, agent_session_id: 'repair', pid: 99997, reason: 'queue-ejected: checks failed' });
  const d = decide(ctx(), options);
  assert.equal(d.action, 'end'); assert.equal(d.reason, 'second-crash');
  r.append('stop', { unit: 1, reason: 'operator: stop here', session_id: 'repair' });
  assert.equal(decide(ctx(), options).reason, 'operator: stop here');
});

test('BF-MV6EFCUNNS40: queue-ejection repair capacity exits precede second-crash', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
  r.append('agent-launched', { unit: 1, pid: 99997, session_id: 'repair', budget_usd: null, provider: 'codex', model: 'gpt-fixture' });
  writeFileSync(path.join(r.dir, 'agent-1-repair.log'), JSON.stringify({ type: 'turn.failed', error: { message: 'Selected model is at capacity. Please try a different model.' } }));
  for (const recovered of [false, true]) {
    if (recovered) r.append('recovery-launched', { unit: 1, agent_session_id: 'repair', pid: 99997, reason: 'queue-ejected: checks failed' });
    const result = decide(ctx(), options);
    assert.equal(result.action, 'end');
    assert.match(result.reason, /^vendor-capacity: /);
    assert.equal(result.open_unit, 1);
    assert.equal(existsSync(holdPath(path.dirname(r.dir))), false);
  }
  r.append('stop', { unit: 1, reason: 'operator: stop here', session_id: 'repair' });
  assert.equal(decide(ctx(), options).reason, 'operator: stop here');
});

test('T-MVKWCNE3KLOQ: queue-ejection repair usage limits precede second-crash', async t => {
  const endings = {
    codex: JSON.stringify({ type: 'turn.failed', error: { message: "You've hit your usage limit. Try again in 2 hours 5 minutes." } }),
    claude: "You've hit your session limit · resets 3pm (UTC)",
  };
  for (const [provider, ending] of Object.entries(endings)) {
    const { r, ctx, options } = await queuedMember(t);
    r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
    r.append('agent-launched', { unit: 1, pid: 99997, session_id: 'repair', budget_usd: null, provider, model: 'fixture' });
    writeFileSync(path.join(r.dir, 'agent-1-repair.log'), `${ending}\n`);
    for (const recovered of [false, true]) {
      if (recovered) r.append('recovery-launched', { unit: 1, agent_session_id: 'repair', pid: 99997, reason: 'queue-ejected: checks failed' });
      const result = decide(ctx(), options), label = `${provider}, recovered ${recovered}`;
      assert.equal(result.action, 'end', label);
      assert.match(result.reason, /^usage-limit: resets \d{4}-\d\d-\d\dT/, label);
      assert.equal(result.open_unit, 1, label);
      // The supervisor writes the account hold from these, as for the ordinary crash path.
      assert.equal(result.reason, `usage-limit: resets ${result.hold_until}`, label);
      assert.match(result.hold_reason, /hit your (usage|session) limit/, label);
      assert.equal(existsSync(holdPath(path.dirname(r.dir))), false, 'decide itself writes nothing: next writes the hold');
    }
    r.append('stop', { unit: 1, reason: 'operator: stop here', session_id: 'repair' });
    assert.equal(decide(ctx(), options).reason, 'operator: stop here');
  }
  // A repair log with neither a limit nor a capacity refusal in it is still a crash.
  for (const provider of Object.keys(endings)) {
    const { r, ctx, options } = await queuedMember(t);
    r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
    r.append('agent-launched', { unit: 1, pid: 99997, session_id: 'repair', budget_usd: null, provider, model: 'fixture' });
    writeFileSync(path.join(r.dir, 'agent-1-repair.log'), `${NOT_A_HIT.join('\n')}\n`);
    assert.equal(decide(ctx(), options).reason, 'second-crash', provider);
  }
});

test('a repaired earlier unit hands back to the first unfinished successor', async t => {
  const { r, ctx, options } = await queuedMember(t);
  const c = ctx();
  c.plan.units.push({ ...c.plan.units[1], id: 'third' });
  c.entries.push({ event: 'unit-end', unit: 2, pr: 42, merge_sha: 'second-merged', closed: [], routed: [] });
  c.entries.push({ event: 'unit-end', unit: 1, pr: 41, merge_sha: 'first-repaired', closed: [], routed: [] });
  assert.equal(boundary(c, { unit: 1, pct: 100, at: options.at }).next_unit, 3);
});

test('a requeued repair head revalidates its widened files before allowing successors', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('agent-launched', { unit: 2, pid: 99998, session_id: 'second', budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 2, plan_unit: 'two', session_id: 'second' });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'old-head' });
  decide(ctx(), { ...options, isAlive: () => true, runner: () => ({ status: 0, stdout: 'bin/first.mjs\n' }) });
  observeQueue(ctx(), { runner: () => ({ status: 0, stdout: JSON.stringify({ state: 'OPEN', autoMergeRequest: { enabledAt: 'now' }, mergeStateStatus: 'BLOCKED', headRefOid: 'repair-head' }) }) });
  const d = decide(ctx(), { ...options, isAlive: () => true, runner: () => ({ status: 0, stdout: 'bin/first.mjs\nbin/second.mjs\n' }) });
  assert.equal(d.held, true); assert.equal(d.path, 'bin/second.mjs');
});

test('multiple ejections retain their log indices after revalidation appends', async t => {
  const { r, ctx, options } = await queuedMember(t);
  const meta = JSON.parse(readFileSync(path.join(r.dir, 'run.json'), 'utf8'));
  meta.plan_snapshot.units.push({ ...meta.plan_snapshot.units[1], id: 'third', scope: { tasks: ['T-000000000003'], paths: ['third/**'] } });
  writeFileSync(path.join(r.dir, 'run.json'), JSON.stringify(meta));
  r.append('unit-start', { unit: 2, plan_unit: 'two' });
  r.append('unit-end', { unit: 2, pr: 42, merge_sha: null, closed: [], routed: [], queued_files: ['bin/second.mjs'] });
  r.append('unit-start', { unit: 3, plan_unit: 'third' });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'one' });
  r.append('pr-ejected', { unit: 2, pr: 42, reason: 'checks failed', head_sha: 'two' });
  let reads = 0;
  const runner = () => { reads++; return { status: 0, stdout: 'unrelated.mjs\n' }; };
  decide(ctx(), { ...options, runner });
  const indices = readLog(r.dir).filter(e => e.event === 'queue-revalidated').map(e => e.ejection_index);
  assert.equal(indices.length, 2); assert.ok(indices.every(i => i >= 0)); assert.notEqual(indices[0], indices[1]);
  decide(ctx(), { ...options, runner }); assert.equal(reads, 2);
});

test('queued next CLI honors local STOP without program or dependency reads', async t => {
  const { f, r } = await queuedMember(t);
  writeFileSync(path.join(r.dir, 'STOP'), 'operator');
  rmSync(path.join(f.dir, 'program.json'));
  const result = f.cli(['next', r.runId], 'run.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { action: 'end', reason: 'stop-file' });
});

test('queued next CLI reads dependency facts before launching an independent successor', async t => {
  const { f, r } = await queuedMember(t);
  writeFileSync(path.join(f.root, 'backlog', 'queued-successor.md'), '---\nid: T-000000000002\ntitle: Fixture successor\nstatus: TODO\nowner: agent\ndepends_on: []\n---\nFixture\n');
  f.git('add', 'backlog/queued-successor.md'); f.git('commit', '-m', 'Fixture successor dependency facts');
  f.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const result = f.cli(['next', r.runId], 'run.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { action: 'launch', unit: 2 });
  const gate = f.cli(['boundary', r.runId, '--unit', '2', '--session', 'second'], 'run.mjs');
  assert.equal(gate.status, 0, gate.stderr); assert.equal(JSON.parse(gate.stdout).action, 'go');
});

test('queued unit final stop waits for landing and still permits its one ejection recovery at the unit cap', async t => {
  const { r, ctx, options } = await queuedMember(t);
  const c = ctx(); c.plan.limits.unit_cap = 1;
  r.append('stop', { unit: 1, reason: 'unit-cap' });
  c.entries = readLog(r.dir);
  assert.equal(decide(c, options).action, 'wait');
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
  c.entries = readLog(r.dir);
  assert.equal(decide(c, options).action, 'recover');
  r.append('pr-landed', { unit: 1, pr: 41, merge_sha: 'merged' });
  c.entries = readLog(r.dir);
  assert.equal(decide(c, options).reason, 'unit-cap');
});

test('read-only queue decisions do not refresh diffs or mutate queued successors', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('unit-start', { unit: 2, plan_unit: 'two' });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
  let reads = 0;
  decide(ctx(), { ...options, revalidate: false, runner: () => { reads++; return { status: 0, stdout: 'bin/first.mjs\n' }; } });
  assert.equal(reads, 0);
  assert.equal(readLog(r.dir).some(e => e.event === 'queue-revalidated'), false);
});

test('an explicit queued-unit stop still waits for the stopping worker to quiesce', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('stop', { unit: 1, reason: 'operator: stop here' });
  const d = decide(ctx(), { ...options, isAlive: () => true });
  assert.equal(d.action, 'wait'); assert.equal(d.quiescing, true);
});

test('native merge-queue membership keeps a PR queued when autoMergeRequest is null', async t => {
  const { ctx } = await queuedMember(t);
  const calls = [];
  const runner = (cmd, args) => {
    calls.push(args);
    return { status: 0, stdout: JSON.stringify(args[0] === 'pr'
      ? { state: 'OPEN', mergeCommit: null, autoMergeRequest: null, mergeStateStatus: 'BLOCKED', headRefOid: 'head' }
      : { data: { repository: { pullRequest: { id: 'PR41', isInMergeQueue: true, headRefOid: 'head', state: 'OPEN', autoMergeRequest: null } } } }) };
  };
  assert.deepEqual(observeQueue(ctx(), { runner }), []);
  assert.equal(calls.length, 2); assert.match(calls[1].join(' '), /isInMergeQueue/);
});

test('a held native-queued successor is dequeued rather than relying on disable-auto', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('unit-start', { unit: 2, plan_unit: 'two' });
  r.append('unit-end', { unit: 2, pr: 42, merge_sha: null, closed: [], routed: [], queued_files: ['bin/second.mjs'] });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
  const calls = []; let nativeQueued = true;
  const runner = (cmd, args) => {
    calls.push(args);
    if (args[1] === 'diff') return { status: 0, stdout: 'bin/first.mjs\nbin/second.mjs\n' };
    const mutation = args.some(x => x.includes('dequeuePullRequest'));
    if (mutation) nativeQueued = false;
    return { status: 0, stdout: JSON.stringify(mutation
      ? { data: { dequeuePullRequest: { mergeQueueEntry: { id: 'entry' } } } }
      : { data: { repository: { pullRequest: { id: 'PR42', isInMergeQueue: nativeQueued, autoMergeRequest: null, state: 'OPEN', headRefOid: 'second' } } } }) };
  };
  decide(ctx(), { ...options, runner });
  assert.ok(calls.some(args => args.some(x => x.includes('dequeuePullRequest'))));
  assert.equal(calls.some(args => args.includes('--disable-auto')), false);
  assert.equal(readLog(r.dir).filter(e => e.event === 'successor-held').length, 1);
});

test('a successor that lands during a hold request is recorded as landed, not held', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('unit-start', { unit: 2, plan_unit: 'two' });
  r.append('unit-end', { unit: 2, pr: 42, merge_sha: null, closed: [], routed: [], queued_files: ['bin/second.mjs'] });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'head' });
  let reads = 0;
  const runner = (cmd, args) => {
    if (args[1] === 'diff') return { status: 0, stdout: 'bin/second.mjs\n' };
    if (args[0] === 'pr') return { status: 0, stdout: '' };
    const landed = ++reads > 1;
    return { status: 0, stdout: JSON.stringify({ data: { repository: { pullRequest: { id: 'PR42', state: landed ? 'MERGED' : 'OPEN', headRefOid: 'second', isInMergeQueue: false, autoMergeRequest: landed ? null : {}, mergeCommit: landed ? { oid: 'landed-during-hold' } : null } } } }) };
  };
  decide(ctx(), { ...options, runner });
  assert.equal(readLog(r.dir).some(e => e.event === 'successor-held'), false);
  assert.equal(readLog(r.dir).find(e => e.event === 'pr-landed' && e.unit === 2)?.merge_sha, 'landed-during-hold');
});

test('a requeued repair close-out cannot erase ejection evidence before widened-file revalidation', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('unit-start', { unit: 2, plan_unit: 'two' });
  r.append('unit-end', { unit: 2, pr: 42, merge_sha: null, closed: [], routed: [], queued_files: ['bin/second.mjs'] });
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'checks failed', head_sha: 'old' });
  decide(ctx(), { ...options, runner: () => ({ status: 0, stdout: 'bin/first.mjs\n' }) });
  r.append('agent-launched', { unit: 1, pid: 99997, session_id: 'repair', budget_usd: 1, model: 'fixture' });
  r.append('unit-start', { unit: 1, plan_unit: 'one', session_id: 'repair' });
  r.append('unit-end', { unit: 1, pr: 41, merge_sha: null, closed: [], routed: [], queued_files: ['bin/first.mjs', 'bin/second.mjs'], session_id: 'repair' });
  r.append('handover-ready', { unit: 1, next_unit: 3, session_id: 'repair' });
  let reads = 0, auto = true;
  const runner = (cmd, args) => {
    if (args[1] === 'diff') { reads++; return { status: 0, stdout: 'bin/first.mjs\nbin/second.mjs\n' }; }
    if (args[0] === 'pr') { auto = false; return { status: 0, stdout: '' }; }
    return { status: 0, stdout: JSON.stringify({ data: { repository: { pullRequest: { id: 'PR42', state: 'OPEN', headRefOid: 'second', isInMergeQueue: false, autoMergeRequest: auto ? {} : null } } } }) };
  };
  const d = decide(ctx(), { ...options, runner });
  assert.equal(reads, 1); assert.equal(auto, false);
  assert.equal(readLog(r.dir).some(e => e.event === 'successor-held' && e.unit === 2), true);
  assert.notEqual(d.action, 'recover', 'the repaired earlier unit must not be recovered again merely for re-queuing');
});

test('an intentionally held queued successor is not treated as ejected until its earlier PR lands', async t => {
  const { r, ctx } = await queuedMember(t);
  r.append('unit-end', { unit: 2, pr: 42, merge_sha: null, closed: [], routed: [], queued_files: ['bin/second.mjs'] });
  r.append('successor-held', { unit: 2, queued_unit: 1, pr: 41, path: 'bin/second.mjs' });
  const runner = (cmd, args) => {
    if (args[0] === 'api') return { status: 0, stdout: JSON.stringify({ data: { repository: { pullRequest: { id: 'PR42', state: 'OPEN', headRefOid: 'second', isInMergeQueue: false, autoMergeRequest: null } } } }) };
    return { status: 0, stdout: JSON.stringify({ state: 'OPEN', headRefOid: args[2] === '41' ? 'first' : 'second', mergeCommit: null, mergeStateStatus: 'BLOCKED', autoMergeRequest: args[2] === '41' ? {} : null }) };
  };
  assert.deepEqual(observeQueue(ctx(), { runner }), []);
  r.append('pr-landed', { unit: 1, pr: 41, merge_sha: 'landed' });
  assert.equal(observeQueue(ctx(), { runner })[0].unit, 2);
});

test('a repair requeued at the same head can be observed ejected again', async t => {
  const { r, ctx, options } = await queuedMember(t);
  r.append('pr-ejected', { unit: 1, pr: 41, reason: 'auto-merge disabled or queue ejected', head_sha: 'head' });
  r.append('unit-end', { unit: 1, pr: 41, merge_sha: null, closed: [], routed: [], queued_files: ['bin/first.mjs'] });
  const runner = (cmd, args) => ({ status: 0, stdout: JSON.stringify(args[0] === 'pr'
    ? { state: 'OPEN', headRefOid: 'head', autoMergeRequest: null, mergeStateStatus: 'BLOCKED' }
    : { data: { repository: { pullRequest: { id: 'PR41', state: 'OPEN', headRefOid: 'head', isInMergeQueue: false, autoMergeRequest: null } } } }) });
  assert.equal(observeQueue(ctx(), { runner }).length, 1);
  assert.equal(decide(ctx(), options).action, 'recover');
});

test('launcher stop_guards refuses persistent inspection errors instead of guard=none', async t => {
  const f = pgrepFixture(t), guardsFile = path.join(f.root, 'guards');
  // Let the dry agent's readiness probe see its real guard. Fail the launcher's
  // regex probe only after that guard exists, so teardown cannot race its spawn.
  writeFileSync(path.join(f.root, 'pgrep'), `#!/bin/sh
case "$2" in
  'cozempic.*guard.*'*)
    session=\${2#'cozempic.*guard.*'}
    for i in $(seq 1 100); do
      if guards=$("$PGREP_REAL" -f "setTimeout.*cozempic guard $session"); then
        printf '%s\\n' "$guards" > "$PGREP_GUARDS_FILE"
        echo 'pgrep: Cannot get process list' >&2
        exit 3
      fi
      sleep 0.05
    done
    echo 'guard did not become ready' >&2
    exit 3
    ;;
esac
exec "$PGREP_REAL" "$@"
`, { mode: 0o755 });
  const { runsDir, dir } = newRun('guard-inspection-error');
  const res = spawnExited('bash', [LAUNCHER, 'guard-inspection-error', '1', '--dry-run'], {
    encoding: 'utf8', timeout: 20000,
    env: runsEnv(runsDir, { ...f.env, PGREP_GUARDS_FILE: guardsFile, CHAIN_DRY_GUARD: '1' }),
  });
  const launched = events(readLog(dir), 'agent-launched')[0];
  const guards = existsSync(guardsFile) ? readFileSync(guardsFile, 'utf8').trim().split(/\s+/).map(Number) : [];
  const pids = [launched?.pid, ...guards].filter(Boolean);
  t.after(async () => {
    for (const pid of pids) {
      try { process.kill(pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
    }
    for (let i = 0; i < 100 && pids.some(pid => pidAlive(pid)); i++) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(pids.every(pid => !pidAlive(pid)), 'the stub and its ready guard were cleaned up');
  });
  assert.notEqual(res.status, 0, res.stderr);
  assert.match(res.stderr, /Cannot get process list/);
  assert.doesNotMatch(res.stdout, /guard=none/);
  assert.deepEqual(events(readLog(dir), 'guard-checked'), []);
  assert.ok(guards.length > 0 && guards.every(pid => pidAlive(pid)), 'inspection failure did not prove the real guard absent');
});
