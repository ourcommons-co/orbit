// BATCH workers and headless dispatch on the native Mirror adapter (EN-MVOJ0ATHSDVY): the real chain launcher
// (chain/launch-agent.sh, chain/mirror-agent.mjs), plan-check, the run log, the program budget and headroom, the
// backlog ledger, and `orbit dispatch --headless --provider mirror` through the real shell entry, each against a
// fixture `mirror` executable that reproduces what mirror 0.1.1 prints and records (tests/helpers/mirror-fixture.mjs
// names the provenance), on scratch projects with a temporary HOME. Stub `claude` and `codex` on the same PATH only
// log, and the Mirror launches assert they never ran. No model is called and no account is used: none of this is
// real-model qualification.
import './helpers/no-chain-env.mjs'; // before chain/run.mjs: a session's CHAIN_* must not reach it
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path, { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { jsonLines, readParsed } from './helpers/probe.mjs';
import { makeProject } from './helpers/project.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
import { A1_A2_TOKENS, BEAM_MODEL, agentStore, entry, recordScript } from './helpers/mirror-fixture.mjs';
import { FIXTURE, LAUNCHER, MIRROR_SESSION, MIRROR_VERSION, providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { context, event, healthy, options, run as programRun, started, time } from './helpers/program-test-fixture.mjs';
import { DEFAULT_HARNESS, HARNESSES, MODELS, acceptsModel, claudeOnlySeatProblem, engineMetering, harness, metering, modelRow, modelProviders } from '../chain/harnesses.mjs';
import { agentAllowance, checkPlanObject, parsePlan } from '../chain/plan-check.mjs';
import { boundary, decide, pidAlive, readLog, validateEvent } from '../chain/run.mjs';
import { mirrorSessionUsage, hostOf } from '../chain/mirror.mjs';
import { programBudget } from '../chain/program-model.mjs';
import { boundaryProgram } from '../chain/program-runtime.mjs';
import { startMemberRun } from '../chain/program-start.mjs';
import { ledgerRows } from '../ops/backlog_ledger.mjs';
import { dispatchedActuals } from '../ops/task_actuals.mjs';
import { DEFAULT_THRESHOLDS, headroomLine, judgeHeadroom, meteredCaveat, modelAdvice } from '../chain/headroom.mjs';
import { executionPolicy } from '../ops/design_map_execution.mjs';
import { actualsOf } from '../ops/backlog_cli.mjs';
import { PROVIDERS, providerArgs } from '../ops/dispatch_headless.mjs';
import { CAPABILITIES, HOSTED_PROVIDERS } from '../lib/mirror-adapter.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ORBIT = join(ROOT, 'bin', 'orbit');
const NO_ZSH = spawnSync('zsh', ['-c', 'true']).status !== 0 && 'zsh is not installed';
const ENDPOINT = HOSTED_PROVIDERS.openrouter.endpoint;
const EXEC_ARGV = (mode, effort = null) => ['--no-update', '--api', 'openrouter', '--model', BEAM_MODEL, '--approval-mode', mode, ...(effort ? ['--reasoning-effort', effort] : []), 'exec', '-'];
const events = (log, name) => log.filter(e => e.event === name);
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const waitFor = (test, ms = 30_000) => { for (const end = Date.now() + ms; !test(); nap(100)) assert.ok(Date.now() < end, 'waited for a condition that never held'); };

// The fixture plan's front matter and body, for plan-check with the engine replaced.
function fixturePlan(t) {
  const root = makeProject();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { frontMatter, body } = parsePlan(readFileSync(path.join(root, FIXTURE), 'utf8'));
  return { frontMatter, body, root };
}
const checkEngine = (plan, engine) => checkPlanObject({ ...plan.frontMatter, engine }, plan.body, { root: plan.root, files: false });

// ---- AC1: validate and launch through the shared adapter --------------------------------------------------------

test('Reflection worker: a plan with its explicit host and model launches --api reflection and records the endpoint', async t => {
  const engine = { provider: 'mirror', model: 'Beam-1.0-501B-A23B', model_provider: 'reflection', reasoning_effort: 'high' };
  const plan = fixturePlan(t);
  const checked = checkEngine(plan, engine);
  assert.deepEqual(checked.errors, []);
  assert.deepEqual(checked.plan.engine, engine);
  const f = providerLaunch(t, 'mirror', 'complete', { engine });
  await waitExit(f.pid); await waitExit(f.argv.pid);
  assert.deepEqual(f.argv.args, ['--no-update', '--api', 'reflection', '--model', 'Beam-1.0-501B-A23B', '--approval-mode', 'auto', '--reasoning-effort', 'high', 'exec', '-']);
  assert.equal(f.argv.key_set, true);
  const launch = events(readLog(f.dir), 'agent-launched')[0];
  assert.equal(launch.model_provider, 'reflection'); assert.equal(launch.model, 'Beam-1.0-501B-A23B');
  assert.equal(launch.host, 'https://api.reflection.ai/openai/v1');
  assert.deepEqual(f.otherCalls(), []);
  // A corrupted snapshot must still refuse at the launcher, before Mirror or another harness starts.
  const file = join(f.dir, 'run.json'), snapshot = JSON.parse(readFileSync(file, 'utf8'));
  snapshot.plan_snapshot.engine.model_provider = 'unknown-host';
  writeFileSync(file, JSON.stringify(snapshot));
  rmSync(join(f.home, 'argv.json'));
  const refused = f.relaunch();
  assert.equal(refused.status, 1, refused.stdout + refused.stderr);
  assert.match(refused.stderr + refused.stdout, /unsupported provider "unknown-host"/);
  assert.ok(!existsSync(join(f.home, 'argv.json')));
  assert.deepEqual(f.otherCalls(), []);
});

test('Reflection worker: plan-check refuses an unknown model_provider before a run can start', t => {
  const checked = checkEngine(fixturePlan(t), { provider: 'mirror', model: 'Beam-1.0-501B-A23B', model_provider: 'unknown-host' });
  assert.equal(checked.ok, false);
  assert.match(checked.errors.join('\n'), /engine.model_provider.*must be "reflection"/);
});

test('AC1: a plan selecting mirror with the selectable OpenRouter Beam pair validates, snapshots the time cap, and refuses unknown or unsupported combinations', t => {
  const plan = fixturePlan(t);
  const ok = checkEngine(plan, { provider: 'mirror', model: BEAM_MODEL, model_provider: 'openrouter', reasoning_effort: 'high', reason: 'capability: hosted Beam' });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.plan.engine, { provider: 'mirror', model: BEAM_MODEL, model_provider: 'openrouter', reasoning_effort: 'high', reason: 'capability: hosted Beam' });
  assert.equal(ok.plan.limits.agent_minutes, 60, 'a Mirror unit runs under the time cap, like Codex');
  const named = checkEngine(plan, { provider: 'mirror', model_provider: 'openrouter' });
  assert.deepEqual(named.errors, []);
  assert.equal(named.plan.engine.model, BEAM_MODEL, 'the default model is the Beam row');
  // The refusals, each before any launch: the pair is explicit or the plan is not a plan.
  const refused = (engine, field, why) => { const r = checkEngine(plan, engine); assert.equal(r.ok, false, why); assert.match(r.errors.join('\n'), new RegExp(field.replace('.', '\\.')), why); };
  refused({ provider: 'mirror' }, 'engine.model_provider', 'a Mirror plan names its hosted provider explicitly: the model enters only by its row');
  refused({ provider: 'mirror', model: BEAM_MODEL }, 'engine.model_provider', 'the model alone is not the pair');
  refused({ provider: 'mirror', model: BEAM_MODEL, model_provider: 'reflection' }, 'engine.model_provider', 'the OpenRouter slug cannot select the Reflection host');
  refused({ provider: 'mirror', model: BEAM_MODEL, model_provider: 'openai' }, 'engine.model_provider', 'no OpenAI route for Mirror');
  refused({ provider: 'mirror', model: 'gpt-6.1-sol', model_provider: 'openrouter' }, 'engine.model', 'a Codex model never enters a Mirror plan');
  refused({ provider: 'mirror', model: 'claude-opus-5-5[1m]', model_provider: 'openrouter' }, 'engine.model', 'a Claude model never enters a Mirror plan');
  refused({ provider: 'mirror', model: 'reflection/other-model', model_provider: 'openrouter' }, 'engine.model', 'an unrowed slug has no qualified route');
  refused({ provider: 'mirror', model: BEAM_MODEL, model_provider: 'openrouter', reasoning_effort: 'ultra' }, 'engine.reasoning_effort', 'Codex\'s ultra is not a Mirror effort');
  refused({ provider: 'mirror', model: BEAM_MODEL, model_provider: 'openrouter', reasoning_effort: 'minimal' }, 'engine.reasoning_effort', 'Codex\'s minimal is not a Mirror effort');
  refused({ provider: 'beam' }, 'engine.provider', 'the model is not a harness');
});

test('AC1: the Mirror model identity coexists with the Codex Beam row: lookups by harness, the Codex plan and the defaults unchanged', t => {
  const plan = fixturePlan(t);
  assert.deepEqual(modelRow(BEAM_MODEL, MODELS, 'mirror'), { id: BEAM_MODEL, harness: 'mirror', provider: 'openrouter' });
  assert.deepEqual(modelRow(BEAM_MODEL, MODELS, 'codex'), { id: BEAM_MODEL, harness: 'codex', provider: 'openrouter' });
  assert.equal(modelRow(BEAM_MODEL).harness, 'codex', 'a lookup without a harness still finds the first row, as before');
  assert.equal(modelRow(BEAM_MODEL, MODELS, 'claude'), null);
  assert.ok(acceptsModel('mirror', BEAM_MODEL) && acceptsModel('codex', BEAM_MODEL) && !acceptsModel('claude', BEAM_MODEL));
  assert.ok(!acceptsModel('mirror', 'gpt-6.1-sol') && !acceptsModel('mirror', 'claude-opus-5-5[1m]') && !acceptsModel('mirror', 'anything'), 'the Mirror pattern matches nothing: rows only');
  assert.deepEqual(modelProviders('mirror'), ['openrouter', 'reflection']);
  assert.deepEqual(modelProviders('codex'), ['openai', 'deepseek', 'openrouter'], 'DeepSeek joins the existing provider routes');
  const codex = checkEngine(plan, { provider: 'codex', model: BEAM_MODEL, model_provider: 'openrouter' });
  assert.deepEqual(codex.errors, []);
  assert.deepEqual(codex.plan.engine, { provider: 'codex', model: BEAM_MODEL, model_provider: 'openrouter' }, 'the open-weight door still opens for Codex');
  assert.deepEqual(checkEngine(plan, undefined).plan.engine, { provider: 'claude', model: 'claude-opus-5-5[1m]' }, 'the default engine is unchanged');
  assert.deepEqual(checkEngine(plan, { provider: 'codex' }).plan.engine, { provider: 'codex', model: 'gpt-6.1-sol' }, 'the Codex default is unchanged');
  assert.equal(HARNESSES.mirror.default_model, BEAM_MODEL);
  assert.equal(DEFAULT_HARNESS, 'claude'); assert.equal(harness('mirror'), HARNESSES.mirror); assert.equal(harness(undefined), HARNESSES.claude);
  assert.ok(Object.isFrozen(HARNESSES.mirror));
  assert.deepEqual(HARNESSES.mirror.effort_values, ['none', 'low', 'medium', 'high', 'xhigh', 'max'], 'Mirror\'s own --reasoning-effort choices');
  assert.equal(HARNESSES.mirror.resume, false); assert.equal(HARNESSES.mirror.sandbox, null); assert.equal(HARNESSES.mirror.headroom, null); assert.equal(HARNESSES.mirror.time_limited, true);
  assert.ok(HARNESSES.mirror.session_id.test(MIRROR_SESSION) && !HARNESSES.codex.session_id.test(MIRROR_SESSION));
});

test('AC1 and AC2: the launcher runs a Mirror unit through the shared adapter with exact argv, the handover on stdin, in the main checkout; the launch, usage and exit records keep the native session, model, host and CLI version; no Claude or Codex', async t => {
  const f = providerLaunch(t, 'mirror'); await waitExit(f.pid); await waitExit(f.argv.pid);
  const { args, cwd, env, stdin, key_set, limit } = f.argv;
  assert.deepEqual(args, EXEC_ARGV('auto', 'high'), 'the adapter\'s launch, every tool call approved, the plan\'s effort');
  assert.equal(stdin, readFileSync(path.join(f.dir, 'handover-1.md'), 'utf8'), 'the handover reaches mirror byte for byte on stdin');
  assert.match(stdin, /Mirror unit: this handover runs as one unattended Mirror turn/);
  assert.match(stdin, /CHAIN_SESSION_FILE/);
  assert.equal(cwd, realpathSync(f.root), 'the main checkout, as for Claude and Codex: the unit cuts its own worktree');
  assert.equal(env.ORBIT_HEADLESS, '1'); assert.equal(env.CI, 'true'); assert.equal(env.CHAIN_PROVIDER, 'mirror');
  assert.equal(env.CHAIN_RUN_ID, 'provider-run'); assert.equal(env.CHAIN_UNIT, '1'); assert.equal(env.CHAIN_PLAN, FIXTURE);
  assert.equal(env.CHAIN_SESSION_ID, undefined, 'the launcher\'s placeholder id never reaches Mirror'); assert.equal(env.MIRROR_SKIP_UPDATE, '1');
  assert.equal(key_set, true, 'the key reaches Mirror from the launcher\'s environment'); assert.ok(Number(limit) > 0 && Number(limit) <= 2000);
  assert.ok(!stdin.includes('fixture-key-not-real') && !f.launched.stdout.includes('fixture-key-not-real'), 'the key is in no brief or receipt');
  const log = readLog(f.dir);
  for (const e of log) assert.deepEqual(validateEvent(e), [], e.event);
  const launch = events(log, 'agent-launched')[0], end = events(log, 'unit-end')[0], exited = events(log, 'agent-exited')[0], used = events(log, 'agent-usage')[0];
  assert.equal(launch.session_id, MIRROR_SESSION, 'the session is the conversation id Mirror printed');
  assert.equal(launch.provider, 'mirror'); assert.equal(launch.model, BEAM_MODEL); assert.equal(launch.model_provider, 'openrouter'); assert.equal(launch.host, ENDPOINT);
  assert.equal(launch.cli_version, MIRROR_VERSION, 'the launch probe records the CLI version'); assert.equal(launch.budget_usd, null); assert.equal(launch.agent_minutes, 60); assert.equal(launch.pid, f.pid);
  assert.ok(log.indexOf(launch) < log.indexOf(events(log, 'agent-start')[0]), 'agent-launched precedes the agent\'s first event');
  assert.match(f.launched.stdout, new RegExp(`pid=${f.pid} session=${MIRROR_SESSION} guard=none log=`));
  assert.ok(existsSync(path.join(f.dir, `agent-1-${MIRROR_SESSION}.log`)), 'the agent log is renamed to the native session');
  assert.match(readFileSync(path.join(f.dir, `agent-1-${MIRROR_SESSION}.log`), 'utf8'), /mirror: session c3334ad2c1634cf0ba526ac94e72190c/);
  assert.equal(end.session_id, MIRROR_SESSION); assert.equal(end.cost_usd, null, 'the agent\'s 99 is replaced: no dollar cost is known for hosted inference');
  assert.deepEqual(end.usage, A1_A2_TOKENS, 'unit-end reads Mirror\'s own records, once per entry');
  assert.deepEqual({ ...exited, ts: null }, { unit: 1, provider: 'mirror', model: BEAM_MODEL, cli_version: MIRROR_VERSION, model_provider: 'openrouter', host: ENDPOINT, state: 'answered', exit_code: 0, ts: null, event: 'agent-exited', session_id: MIRROR_SESSION });
  assert.deepEqual(used.usage, A1_A2_TOKENS); assert.equal(used.cost_usd, null); assert.equal(used.provider, 'mirror'); assert.equal(used.host, ENDPOINT);
  assert.equal(used.model, BEAM_MODEL); assert.equal(used.cli_version, MIRROR_VERSION);
  assert.ok(log.indexOf(exited) > log.indexOf(events(log, 'stop')[0]) && log.indexOf(used) > log.indexOf(exited), 'the exit and final usage are published after the CLI exits');
  assert.equal(JSON.parse(readFileSync(path.join(f.dir, 'run.json'), 'utf8')).plan_snapshot.engine.provider, 'mirror');
  const status = JSON.parse(f.cli('status', 'provider-run', '--json').stdout);
  assert.equal(status.agent.alive, false); assert.equal(status.cost_usd, null); assert.deepEqual(status.usage, A1_A2_TOKENS);
  assert.match(f.cli('status', 'provider-run').stdout, /tokens so far:.*dollar cost unavailable/);
  assert.deepEqual(f.otherCalls(), [], 'neither claude nor codex ran');
  // `orbit chain usage --provider mirror` reads the same records; context is unavailable by design.
  const usage = spawnExited(process.execPath, [join(ROOT, 'chain', 'usage.mjs'), '--provider', 'mirror', '--session', MIRROR_SESSION, '--json'], { env: f.env, encoding: 'utf8' });
  assert.equal(usage.status, 0, usage.stderr); assert.deepEqual(JSON.parse(usage.stdout).tokens, A1_A2_TOKENS); assert.equal(JSON.parse(usage.stdout).cost_usd, null);
  const context = spawnExited(process.execPath, [join(ROOT, 'chain', 'context-pct.mjs'), '--provider', 'mirror', '--session', MIRROR_SESSION], { env: f.env, encoding: 'utf8' });
  assert.equal(context.status, 1); assert.match(context.stderr, /mirror has no context reader.*boundary --pct 100/);
});

test('AC1: an untrusted main checkout or a missing key refuses the unit before spawn, with the reason, and launches no harness', t => {
  const untrusted = providerLaunch(t, 'mirror', 'complete', { mirror: { trust: false } });
  assert.equal(untrusted.launched.status, 1);
  assert.match(untrusted.launched.stderr, /launch-agent: Mirror cannot launch unit 1 in .*:\n.*is not a trusted directory: open mirror interactively there once/);
  assert.equal(untrusted.argv, null, 'mirror never ran'); assert.deepEqual(untrusted.otherCalls(), [], 'no fallback to claude or codex');
  assert.deepEqual(events(readLog(untrusted.dir), 'agent-launched'), [], 'nothing is logged');
  assert.deepEqual(readdirSync(untrusted.dir).filter(n => n.startsWith('.launch-hold') || n.startsWith('.session-')), [], 'nothing is held');
  const keyless = providerLaunch(t, 'mirror', 'complete', { mirror: { key: false } });
  assert.equal(keyless.launched.status, 1);
  assert.match(keyless.launched.stderr, /OPENROUTER_API_KEY is not set in the launch environment/);
  assert.equal(keyless.argv, null); assert.deepEqual(keyless.otherCalls(), []);
});

// ---- AC2: endings, malformed records, silence, process exit, caps ----------------------------------------------

test('AC2: a native-error ending (an approval exec cannot grant) is recorded as a failed exit with no invented usage, the unit stays open, and recovery relaunches Mirror, never another harness', async t => {
  const f = providerLaunch(t, 'mirror', 'approval'); await waitExit(f.pid); await waitExit(f.argv.pid);
  const log = readLog(f.dir);
  const exited = events(log, 'agent-exited')[0];
  assert.equal(exited.state, 'failed'); assert.equal(exited.exit_code, 1); assert.match(exited.failure, /^approval: tool approval required/);
  assert.deepEqual(events(log, 'agent-usage'), [], 'no usage record, no usage event: unknown is not zero');
  assert.deepEqual(events(log, 'unit-end'), [], 'the turn closed nothing');
  assert.equal(f.launched.status, 0, 'the launch itself succeeded: Mirror printed its session before failing');
  const next = JSON.parse(f.cli('next', 'provider-run').stdout);
  assert.equal(next.action, 'recover'); assert.equal(next.unit, 1);
  // The recovery goes through the same launcher on the same snapshot: Mirror again, with its own session.
  writeFileSync(path.join(f.home, 'argv.json'), '{}');
  const again = f.relaunch();
  assert.equal(again.status, 0, again.stderr);
  const relaunch = JSON.parse(readFileSync(path.join(f.home, 'argv.json'), 'utf8'));
  assert.deepEqual(relaunch.args, EXEC_ARGV('auto', 'high'));
  await waitExit(Number(/pid=(\d+)/.exec(again.stdout)[1]));
  assert.equal(events(readLog(f.dir), 'agent-launched').length, 2); assert.deepEqual(f.otherCalls(), [], 'never claude or codex');
});

test('AC2: a partial or malformed usage record leaves the measurements unknown: unit-end carries no usage, no agent-usage is logged, status says unavailable', async t => {
  const f = providerLaunch(t, 'mirror', 'malformed-store'); await waitExit(f.pid); await waitExit(f.argv.pid);
  const log = readLog(f.dir);
  const end = events(log, 'unit-end')[0];
  assert.equal(end.cost_usd, null); assert.equal('usage' in end, false, 'a truncated record beside a good one is not a partial total');
  assert.deepEqual(events(log, 'agent-usage'), []);
  assert.equal(events(log, 'agent-exited')[0].state, 'answered');
  assert.equal(mirrorSessionUsage(MIRROR_SESSION, { env: f.env }), null);
  const status = JSON.parse(f.cli('status', 'provider-run', '--json').stdout);
  assert.equal(status.cost_usd, null); assert.equal(status.usage ?? null, null);
});

test('AC2: a Mirror that exits without printing a session publishes no launch; the launcher reports it and the unit is not started', t => {
  const f = providerLaunch(t, 'mirror', 'silent-exit');
  assert.equal(f.launched.status, 1);
  assert.match(f.launched.stderr, /Mirror did not publish a session id; see /);
  assert.deepEqual(events(readLog(f.dir), 'agent-launched'), []);
  assert.ok(f.argv, 'mirror ran'); assert.deepEqual(f.otherCalls(), []);
  const agentLog = readdirSync(f.dir).find(n => /^agent-1-.*\.log$/.test(n));
  assert.match(readFileSync(path.join(f.dir, agentLog), 'utf8'), /launch-agent: mirror ended unknown before printing a session \(unknown: exit 0 without an answer\)/);
});

test('AC2 and AC3: the time cap ends a live Mirror unit and its SIGTERM-ignoring descendant within the bound, logs agent-time-limit, and next ends with budget, not a crash recovery', async t => {
  const f = providerLaunch(t, 'mirror', 'timeout');
  const live = JSON.parse(f.cli('status', 'provider-run', '--json').stdout);
  assert.equal(live.agent.alive, true); assert.equal(live.next.action, 'wait');
  await waitExit(f.pid); await waitExit(f.argv.pid);
  const log = readLog(f.dir);
  assert.deepEqual(events(log, 'agent-time-limit').map(e => [e.unit, e.minutes, e.session_id]), [[1, 0.1, MIRROR_SESSION]]);
  assert.equal(events(log, 'agent-exited')[0].state, 'interrupted');
  assert.equal(JSON.parse(f.cli('next', 'provider-run').stdout).reason, 'budget: agent time limit');
  assert.equal(readFileSync(path.join(f.home, 'helper.term'), 'utf8'), 'ignored', 'the descendant received and ignored SIGTERM');
  await waitExit(Number(readFileSync(path.join(f.home, 'helper.pid'), 'utf8')));
  assert.deepEqual(f.otherCalls(), [], 'no retry through another harness');
});

test('AC2: a session notice split across process writes is published once as the native identity', async t => {
  const f = providerLaunch(t, 'mirror', 'fragmented-session'); await waitExit(f.pid); await waitExit(f.argv.pid);
  const log = readLog(f.dir);
  assert.deepEqual(events(log, 'agent-launched').map(e => e.session_id), [MIRROR_SESSION]);
  assert.equal(events(log, 'unit-end')[0].session_id, MIRROR_SESSION);
  assert.equal(events(log, 'agent-exited')[0].state, 'answered');
});

test('AC2: a malformed native session notice cannot publish a worker even with a successful CLI exit', async t => {
  const f = providerLaunch(t, 'mirror', 'malformed-session');
  assert.equal(f.launched.status, 1); assert.match(f.launched.stderr, /Mirror did not publish a session id/);
  await waitExit(f.argv.pid);
  assert.deepEqual(events(readLog(f.dir), 'agent-launched'), []);
  assert.deepEqual(events(readLog(f.dir), 'unit-end'), []);
  assert.deepEqual(f.otherCalls(), []);
});

test('AC2: a completely silent native process is cancelled by the time cap before a launch can be published', async t => {
  const f = providerLaunch(t, 'mirror', 'silent-timeout');
  assert.equal(f.launched.status, 1); assert.match(f.launched.stderr, /Mirror did not publish a session id/);
  await waitExit(f.argv.pid);
  const logs = readdirSync(f.dir).filter(name => /^agent-1-.*\.log$/.test(name));
  assert.equal(logs.length, 1);
  assert.match(readFileSync(path.join(f.dir, logs[0]), 'utf8'), /agent time limit of 0\.1 minutes reached/,
    'the configured cap, rather than the startup deadline, ends the silent native process');
  assert.deepEqual(events(readLog(f.dir), 'agent-launched'), []);
  assert.deepEqual(f.otherCalls(), []);
});

test('AC2: native CLI success alone never closes a unit: an answered turn without unit-end leaves the unit open, and the supervisor treats the gone agent as a crash', async t => {
  const f = providerLaunch(t, 'mirror', 'answer-only'); await waitExit(f.pid); await waitExit(f.argv.pid);
  const log = readLog(f.dir);
  assert.equal(events(log, 'agent-exited')[0].state, 'answered');
  assert.deepEqual(events(log, 'unit-end'), []); assert.deepEqual(events(log, 'agent-start'), [], 'no ack either: the turn did none of the chain duties');
  assert.deepEqual(events(log, 'agent-usage')[0].usage, A1_A2_TOKENS, 'what it used is still recorded');
  const status = JSON.parse(f.cli('status', 'provider-run', '--json').stdout);
  assert.deepEqual(status.units_done, []);
  assert.equal(JSON.parse(f.cli('next', 'provider-run').stdout).action, 'recover');
});

test('AC2: a Mirror boundary always hands over, so each unit gets a fresh time allowance; a CI handover prepared before the cap is recovered', t => {
  const plan = fixturePlan(t);
  const ctx = { entries: [], plan: checkEngine(plan, { provider: 'mirror', model_provider: 'openrouter' }).plan, run: { first_unit: 1, program: null, smoke: false }, dir: plan.root, runId: 'r', stopFile: false };
  const result = boundary(ctx, { unit: 1, pct: 1, session: MIRROR_SESSION, at: Date.now() });
  assert.equal(result.action, 'handover'); assert.equal(result.reason, 'mirror-unit');
  const codex = { ...ctx, plan: checkEngine(plan, { provider: 'codex' }).plan };
  assert.equal(boundary(codex, { unit: 1, pct: 1, session: '0199a213-81c0-7800-8aa1-bbab2a035a53', at: Date.now() }).reason, 'codex-unit', 'unchanged for Codex');
});

// ---- AC3: metered hosted inference, not a subscription allowance -----------------------------------------------

test('AC3: the program budget meters a Mirror lane at its hosted provider: no allowance, cost unknown and never zero, not token-only; the forecast counts it unknown', () => {
  assert.equal(metering('mirror'), 'metered-dollars'); assert.equal(engineMetering({ provider: 'mirror', model_provider: 'openrouter' }), 'metered-dollars');
  assert.equal(engineMetering({ provider: 'mirror' }), 'metered-dollars', 'the harness itself is hosted-metered');
  assert.equal(agentAllowance({ engine: { provider: 'mirror', model_provider: 'openrouter' }, limits: { budget_usd_per_agent: 25 } }), 0, 'no dollar allowance is reserved from the program');
  assert.equal(agentAllowance({ engine: { provider: 'codex' }, limits: { budget_usd_per_agent: 25 } }), 0); assert.equal(agentAllowance({ engine: { provider: 'claude' }, limits: { budget_usd_per_agent: 25 } }), 25);
  const c = started(context()); c.state.snapshot.limits.budget_usd = 3;
  c.state.snapshot.stages[0].lanes[0].plan_snapshot.engine = { provider: 'mirror', model: BEAM_MODEL, model_provider: 'openrouter' };
  const r = programRun(c, { live: true });
  r.entries.push(event('agent-launched', { session_id: MIRROR_SESSION, unit: 1, pid: 123, budget_usd: null, provider: 'mirror', model: BEAM_MODEL, model_provider: 'openrouter', host: ENDPOINT }));
  let budget = programBudget(c, options);
  const agent = budget.invocations.find(i => i.kind === 'agent');
  assert.equal(agent.metering, 'metered-dollars'); assert.equal(agent.provider, 'mirror'); assert.equal(agent.model_provider, 'openrouter');
  assert.equal('token_only' in agent, false, 'not a subscription allowance: the provider bills dollars');
  assert.equal(agent.cost_usd, 0, 'no allowance in Orbit: the cap is at the provider'); assert.equal(agent.cost_unknown, true);
  assert.equal(budget.cost_unknown, true); assert.equal(budget.uncovered_launches, 1); assert.equal(budget.outstanding, 1, 'the supervisor allowance alone is reserved');
  r.entries.push(event('unit-end', { session_id: MIRROR_SESSION, unit: 1, pr: 1, merge_sha: 'merged', closed: [], routed: [], cost_usd: null, usage: A1_A2_TOKENS }),
    event('agent-exited', { session_id: MIRROR_SESSION, unit: 1, provider: 'mirror', state: 'answered', exit_code: 0 }),
    event('agent-usage', { session_id: MIRROR_SESSION, unit: 1, provider: 'mirror', usage: A1_A2_TOKENS, cost_usd: null }), event('stop', { session_id: MIRROR_SESSION, reason: 'unit-cap' }));
  budget = programBudget(c, options);
  const settled = budget.invocations.find(i => i.kind === 'agent');
  assert.equal(settled.settled, true); assert.equal(settled.cost_unknown, true); assert.equal(settled.cost_usd, 0, 'settled is still unknown, never a measured zero');
  assert.equal(budget.cost_unknown, true);
});

test('AC3: headroom reads no account window for Mirror: a Mirror lane is neither blocked by the Claude and Codex windows nor warned unknown; steering between the windowed harnesses is unchanged; the caveat names the provider cap', () => {
  const window = pct => ({ windows: [{ label: '5h', pct, resets_at: new Date(Date.now() + 3_600_000).toISOString() }] });
  const r = { ...healthy, at: Date.now(), claude: window(100), codex: window(95) };
  const mirrorLane = judgeHeadroom(r, DEFAULT_THRESHOLDS, { provider: 'mirror' });
  assert.deepEqual(mirrorLane.block.filter(b => b.code === 'headroom-quota'), [], 'an exhausted Claude window does not block a Mirror lane');
  assert.deepEqual([...mirrorLane.block, ...mirrorLane.warn].filter(v => v.provider === 'mirror' || /mirror/i.test(v.detail)), [], 'nothing is read or warned for Mirror');
  assert.equal(judgeHeadroom(r, DEFAULT_THRESHOLDS, { provider: 'claude' }).block.some(b => b.code === 'headroom-quota'), true, 'a Claude lane is still blocked');
  const advice = modelAdvice({ ...healthy, at: Date.now(), claude: window(85), codex: window(20) });
  assert.equal(advice.prefer, 'codex', 'steering is between the windowed harnesses only'); assert.equal('mirror' in advice, false);
  assert.equal(modelAdvice({ ...healthy, at: Date.now(), claude: window(85), codex: window(20) }, DEFAULT_THRESHOLDS, { provider: 'mirror' }).prefer, null, 'a Mirror lane is never steered');
  assert.match(meteredCaveat('mirror'), /^Mirror has no account window to read: every unit draws on its hosted provider's account \(engine\.model_provider: openrouter, reflection\), whose dollars are capped at the provider and unknown here$/);
  assert.match(meteredCaveat('codex'), /^Codex windows are the account's plan limits/, 'unchanged');
  assert.equal(meteredCaveat('claude'), null);
  const line = headroomLine(r, DEFAULT_THRESHOLDS, { provider: 'mirror' });
  assert.match(line, /Mirror no account window \(capped at its hosted provider\)/); assert.doesNotMatch(line, /Mirror \?/);
  assert.doesNotMatch(headroomLine(r, DEFAULT_THRESHOLDS, { compact: true }), /Mirror/, 'the compact pane lists the windowed harnesses only');
});

test('AC3: a run initialised on Mirror says its cap is minutes and its dollars are the provider\'s; the ledger attributes the unit to harness mirror with its model and no cost', async t => {
  const f = providerLaunch(t, 'mirror'); await waitExit(f.pid); await waitExit(f.argv.pid);
  const init = f.cli('init', FIXTURE, 'second-run');
  assert.equal(init.status, 0, init.stderr);
  assert.match(init.stdout, /60 minutes per Mirror agent; dollars capped at the hosted provider, unknown here/);
  const actuals = actualsOf({ runs: f.env.CHAIN_RUNS_DIR, run: 'provider-run', unit: 1 });
  assert.equal(actuals.harness, 'mirror'); assert.equal(actuals.model, BEAM_MODEL);
  assert.equal('cost_usd' in actuals, false, 'unknown cost stays unknown: never zero, never priced from Claude rates');
  assert.equal(hostOf('openrouter'), ENDPOINT); assert.equal(hostOf('reflection'), 'https://api.reflection.ai/openai/v1');
  const rows = ledgerRows([
    { id: 'mirror-unknown', status: 'DONE', actuals: { ...actuals, usage: A1_A2_TOKENS } },
    { id: 'mirror-known', status: 'DONE', actuals: { ...actuals, cost_usd: 0.25, usage: A1_A2_TOKENS } },
    { id: 'old-codex', status: 'DONE', actuals: { model: BEAM_MODEL } },
  ]);
  assert.deepEqual(rows.map(r => [r.harness, r.harness_inferred, r.cost_usd, r.usage]), [
    ['mirror', false, null, A1_A2_TOKENS], ['mirror', false, 0.25, A1_A2_TOKENS], ['codex', true, null, null],
  ], 'the ledger keeps reported dollars and tokens, unknown stays unknown, and historical inference stays Codex');
});

// ---- AC4: unwired seats refuse Mirror; old records and the other workers unchanged -----------------------------

test('AC4: the standalone supervisor CLI refuses a Mirror model before syncing or initialising a run', t => {
  const root = makeProject({ patch: c => { c.chain.supervisorModel = BEAM_MODEL; return c; } });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), runs = join(root, '.orbit', 'chain');
  mkdirSync(home);
  const r = spawnExited(process.execPath, [join(ROOT, 'chain', 'start.mjs'), FIXTURE, 'unsupported', '--no-smoke'], {
    cwd: root, env: { ...withoutOrbitEnv(), HOME: home, CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: runs }, encoding: 'utf8', timeout: 10_000,
  });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /chain.supervisorModel .*Mirror model .*this seat runs on Claude Code only/);
  assert.equal(existsSync(join(runs, 'unsupported')), false, 'no run was created');
});

test('AC4: the member supervisor entry point refuses a Mirror model before reserving or initialising a run', async t => {
  const f = await programFixture(t);
  const file = join(f.root, '.orbit', 'config.json'), config = JSON.parse(readFileSync(file, 'utf8'));
  config.chain.supervisorModel = BEAM_MODEL; writeFileSync(file, JSON.stringify(config));
  let output = '';
  const result = startMemberRun({ program: f.id, planPath: FIXTURE, runId: 'unsupported', main: f.root, runs: f.runRoot, dir: f.dir,
    out: { write: s => { output += s; } } });
  assert.equal(result.fired, false); assert.equal(result.reason, 'launch-failed');
  assert.match(output, /chain.supervisorModel .*Mirror model .*this seat runs on Claude Code only/);
  assert.equal(existsSync(join(f.runRoot, 'unsupported')), false);
  assert.deepEqual(f.entries().filter(e => ['run-starting', 'run-started'].includes(e.event)), []);
});

test('AC4: the program boundary entry point refuses a Mirror model without publishing a boundary session', async t => {
  const f = await programFixture(t);
  const file = join(f.root, '.orbit', 'config.json'), config = JSON.parse(readFileSync(file, 'utf8'));
  config.chain.programModel = BEAM_MODEL; writeFileSync(file, JSON.stringify(config));
  await assert.rejects(boundaryProgram(f.id, f.opts), /chain.programModel .*Mirror model .*this seat runs on Claude Code only/);
  assert.deepEqual(f.entries().filter(e => e.event === 'boundary-launched'), []);
  assert.equal(f.state().boundary ?? null, null);
});

test('AC4: unwired seats refuse Mirror before launch rather than running Claude: the supervisor and boundary seats, the read-only design-map refresh, SEEDLING, Einstein, Socrates and the context reader', t => {
  assert.match(claudeOnlySeatProblem(BEAM_MODEL), /is a Codex or Mirror model .*this seat runs on Claude Code only/, 'every harness serving the slug outside Claude is named');
  assert.match(claudeOnlySeatProblem('gpt-6.1-sol'), /is a Codex model/);
  assert.equal(claudeOnlySeatProblem('opus'), null); assert.equal(claudeOnlySeatProblem('claude-opus-5-5[1m]'), null); assert.equal(claudeOnlySeatProblem(undefined), null);
  assert.throws(() => executionPolicy('mirror'), /--provider mirror has no qualified read-only mode: the design-map refresh runs on claude or codex/);
  assert.equal(executionPolicy('codex').provider, 'codex'); assert.equal(executionPolicy('claude').provider, 'claude');
  assert.throws(() => providerArgs('mirror', { brief: 'b', runDir: '/tmp' }), /mirror has no argv here: its launch is the adapter's/);
  const root = makeProject(), home = join(root, 'home'); mkdirSync(home);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: home, CHAIN_REPO_ROOT: root };
  const brainstorm = spawnExited(process.execPath, [join(ROOT, 'ops', 'brainstorm.mjs'), 'command', 'mirror', '--topic', 't', '--dir', '/tmp', '--main', '/tmp', '--wt', '/tmp', '--sha', 's'], { env, encoding: 'utf8' });
  assert.notEqual(brainstorm.status, 0); assert.match(brainstorm.stderr, /usage: brainstorm\.mjs command <claude\|codex>/);
  const einstein = spawnExited(process.execPath, [join(ROOT, 'ops', 'einstein.mjs'), 'run', '--provider', 'mirror', '--dry-run'], { env, encoding: 'utf8' });
  assert.equal(einstein.status, 64); assert.match(einstein.stderr, /provider must be claude or codex/);
  const review = spawnExited(process.execPath, [join(ROOT, 'ops', 'socrates.mjs'), '--reviewer', 'mirror', '--context', root, '--file', join(root, FIXTURE)], { cwd: root, env, encoding: 'utf8' });
  assert.equal(review.status, 64); assert.match(review.stderr, /specify --reviewer codex\|claude or a profile provider/);
  const context = spawnExited(process.execPath, [join(ROOT, 'chain', 'context-pct.mjs'), '--session', MIRROR_SESSION], { env: { ...env, CHAIN_PROVIDER: 'mirror' }, encoding: 'utf8' });
  assert.equal(context.status, 1); assert.match(context.stderr, /mirror has no context reader/);
  assert.equal(CAPABILITIES.read_only_sandbox.supported, false); assert.equal(CAPABILITIES.ask_operator.supported, false);
});

test('AC4: old run records stay readable and worker contracts include the current child caps', async t => {
  const usage = { input: 1, cache_creation: 0, cache_read: 0, output: 1 };
  const old = { ts: '2026-10-01T00:00:00Z', event: 'agent-launched', session_id: 's', unit: 1, pid: 1, model: 'claude-opus-5-5[1m]', budget_usd: 5 };
  assert.deepEqual(validateEvent(old), [], 'a launch line from before provider was logged');
  assert.deepEqual(validateEvent({ ...old, provider: 'codex', budget_usd: null, cli_version: 'codex-cli 0.163.0' }), []);
  assert.deepEqual(validateEvent({ ts: '2026-10-01T00:00:00Z', event: 'agent-usage', session_id: 's', unit: 1, provider: 'codex', usage, cost_usd: null }), []);
  assert.deepEqual(validateEvent({ ts: '2026-10-01T00:00:00Z', event: 'agent-exited', session_id: 's', unit: 1, provider: 'mirror', state: 'failed', exit_code: 1, failure: 'approval: x' }), []);
  assert.ok(validateEvent({ ts: '2026-10-01T00:00:00Z', event: 'agent-exited', session_id: 's', unit: 1, provider: 'mirror', state: 'done', exit_code: 1 }).some(e => e.startsWith('state:')), 'an exit state is the adapter\'s');
  assert.equal(harness('codex').metering, 'tokens'); assert.equal(harness(undefined).metering, 'dollars');
  assert.ok(PROVIDERS.includes('claude') && PROVIDERS.includes('codex'));
  const codex = providerLaunch(t, 'codex'); await waitExit(codex.pid); await waitExit(codex.argv.pid);
  assert.deepEqual(codex.argv.args.slice(0, -1), ['exec', '--json', '-s', 'danger-full-access', '-c', 'approval_policy="never"', '--model', 'gpt-fixture', '-c', 'model_reasoning_effort="high"', ...CODEX_CONTRACT]);
  const log = readLog(codex.dir);
  assert.equal(events(log, 'agent-launched')[0].provider, 'codex'); assert.equal(events(log, 'unit-end')[0].cost_usd, null); assert.deepEqual(events(log, 'agent-exited'), [], 'the Codex monitor is unchanged');
  const claude = providerLaunch(t, 'claude');
  assert.equal(claude.argv.args[0], '-p'); assert.equal(claude.argv.args[3], '--model'); assert.equal(claude.argv.args[4], 'claude-opus-5-5[1m]');
});

// ---- AC1 and AC2: headless dispatch --provider mirror through the real shell entry ------------------------------

const ID = 'T-MIRRORHEAD01';
const BRANCH = 'feat/t-mirrorhead01-headless-mirror-task';
// The fixture mirror for the headless entry: logs its call (argv, cwd, the brief on stdin, the environment facts the
// tests read), then prints what mirror 0.1.1's exec prints as STUB_MODE says; `hang` keeps the turn open until ended.
const headlessMirror = (log) => `#!${process.execPath}
const fs = require('fs');
const argv = process.argv.slice(2), exec = argv.includes('exec');
if (argv[0] === '--version') { console.log(${JSON.stringify(MIRROR_VERSION)}); process.exit(0); }
const stdin = exec ? fs.readFileSync(0, 'utf8') : '';
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'mirror', argv, cwd: process.cwd(), stdin, pid: process.pid,
  env: { ORBIT_HEADLESS: process.env.ORBIT_HEADLESS ?? null, CI: process.env.CI ?? null, KEY_SET: Boolean(process.env.REFLECTION_API_KEY), MIRROR_SKIP_UPDATE: process.env.MIRROR_SKIP_UPDATE ?? null,
    ORBIT_MIRROR_RECORD: process.env.ORBIT_MIRROR_RECORD ?? null, ORBIT_SESSION_ROLE: process.env.ORBIT_SESSION_ROLE ?? null, CHAIN_RUN_ID: process.env.CHAIN_RUN_ID ?? null, ORBIT_DISPATCH_RUN: process.env.ORBIT_DISPATCH_RUN ?? null } }) + '\\n');
const mode = process.env.STUB_MODE || 'answer';
const model = argv[argv.indexOf('--model') + 1], usage = mode === 'answer' ? 'known' : 'none';
${recordScript({ session: MIRROR_SESSION })}
process.stderr.write('mirror: session ${MIRROR_SESSION}\\n');
if (mode === 'answer') { process.stdout.write('The headless turn is done.\\n'); process.exit(0); }
if (mode === 'approval') { process.stderr.write('mirror: tool approval required; rerun interactively to review the action. exec never grants an approval\\n'); process.exit(1); }
if (mode === 'hang') { process.on('SIGTERM', () => { fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'mirror', signal: 'SIGTERM' }) + '\\n'); }); setInterval(() => {}, 1000); }
`;
const otherStub = (tool, log) => `#!${process.execPath}
require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2), cwd: process.cwd() }) + '\\n');
`;

// The scratch project for `orbit dispatch --headless`: a main checkout on staging with a bare origin, adopted with a
// stub backlog CLI, a temporary HOME holding Mirror's consent file (the usage notice accepted, no folder trusted yet)
// and a scratch PATH whose mirror, claude, codex, npm and gh are fixtures. Options: key (REFLECTION_API_KEY is set).
function headlessFixture(t, { key = true } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'mirror-headless-')));
  t.after(async () => {
    writeFileSync(join(base, 'release'), '');
    // A failed assertion must still cancel the fixture's detached native process before its files disappear.
    for (const dir of runs()) {
      const run = readParsed(join(dir, 'run.json'));
      if (!existsSync(join(dir, 'exit.json')) && run?.pid && pidAlive(run.pid)) {
        try { process.kill(run.pid, 'SIGTERM'); } catch { /* already ended */ }
        await waitExit(run.pid);
      }
    }
    rmSync(base, { recursive: true, force: true });
  });
  const main = join(base, 'main'), origin = join(base, 'origin.git'), bin = join(base, 'bin'), home = join(base, 'home'), log = join(base, 'calls.jsonl');
  for (const d of [join(main, 'scripts'), bin, join(home, '.mirror'), join(base, 'tmp'), join(base, 'sessions'), join(base, 'projects')]) mkdirSync(d, { recursive: true });
  const row = { id: ID, status: 'TODO', owner: 'agent', stream: 'implement', title: 'headless mirror task', points: 2, depends_on: [], blocked_reason: null, kind: 'feature', summary: 'A task the headless Mirror dispatch starts.',
    acceptance_criteria: [{ id: 'AC1', text: 'it works', check: { command: 'true' } }] };
  writeFileSync(join(base, 'ledger.json'), JSON.stringify({ rows: [row] }));
  const script = (file, body) => { writeFileSync(file, body); chmodSync(file, 0o755); };
  script(join(main, 'scripts', 'backlog.sh'), `#!${process.execPath}\nconst fs = require('fs'); const a = process.argv.slice(2);\n` +
    `const rows = JSON.parse(fs.readFileSync(${JSON.stringify(join(base, 'ledger.json'))}, 'utf8')).rows;\n` +
    "const data = a[0] === 'blockers' || a[0] === 'unblockers' ? [] : a[0] === 'show' ? (rows.find((r) => r.id === a[1]) ?? {}) : rows;\n" +
    "process.stdout.write(JSON.stringify({ ok: true, data }));\n");
  script(join(bin, 'mirror'), headlessMirror(log));
  for (const tool of ['claude', 'codex']) script(join(bin, tool), otherStub(tool, log));
  script(join(bin, 'npm'), `#!${process.execPath}\nconst fs = require('fs');\nif (process.argv[2] === 'ci') { fs.mkdirSync('node_modules', { recursive: true }); fs.writeFileSync('node_modules/.package-lock.json', '{}\\n'); }\n`);
  script(join(bin, 'gh'), '#!/bin/sh\necho "[]"\n');
  writeFileSync(join(base, 'procs.json'), '[]');
  writeFileSync(join(home, '.mirror', 'config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [], install_id: 'fixture' }));
  const env = {
    ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE|CODEX_|OPS_|MIRROR_|OPENROUTER_|REFLECTION_|STUB_)/.test(k))),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), TERM_PROGRAM: '', // path-allow: git, zsh and ps run the scratch worker dispatch with a stubbed mirror
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), OPS_PROGRESS_TTY: '/dev/null', OPS_ACTIVITY_LOG: join(base, 'activity.log'),
    OPS_PROCS: join(base, 'procs.json'), OPS_CLAUDE_SESSIONS: join(base, 'sessions'), OPS_CLAUDE_PROJECTS: join(base, 'projects'), OPS_CODEX_SESSIONS: join(base, 'codex'),
    CHAIN_RUN_ID: 'a-calling-run', ORBIT_SESSION_ROLE: 'scoping', CLAUDECODE: '1', ...(key ? { REFLECTION_API_KEY: 'fixture-key-not-real' } : {}),
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
  writeFileSync(join(main, '.gitignore'), '.claude/\n.orbit/*\n!.orbit/config.json\nnode_modules/\n');
  writeFileSync(join(main, 'package-lock.json'), '{"lockfileVersion": 3}\n');
  adoptFixture(main, { chain: false, commands: { newWorktree: undefined, mint: undefined, mintBrief: undefined, batchPlanBrief: undefined, refresh: undefined, mergeStatus: undefined } });
  const git = (...a) => assert.equal(spawnExited('git', a, { env, encoding: 'utf8' }).status, 0, a.join(' '));
  git('init', '-q', '--bare', '-b', 'staging', origin); hermeticGit(origin);
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  git('-C', main, 'add', '.'); git('-C', main, 'commit', '-q', '-m', 'fixture');
  git('-C', main, 'remote', 'add', 'origin', origin); git('-C', main, 'push', '-q', '-u', 'origin', 'staging');
  const orbit = (args, extra = {}) => spawnExited(ORBIT, args, { cwd: main, encoding: 'utf8', timeout: 120_000, env: { ...env, ...extra } });
  const calls = (tool) => (readParsed(log, jsonLines) ?? []).filter((c) => c.tool === tool);
  const runs = () => { const d = join(main, '.orbit', 'dispatch'); return existsSync(d) ? readdirSync(d).map((r) => join(d, r)) : []; };
  const trusted = () => JSON.parse(readFileSync(join(home, '.mirror', 'config.json'), 'utf8')).trusted_directories;
  const status = (extra = {}) => { const r = orbit(['dispatch', 'status', '--json'], extra); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const worktree = join(main, '.claude', 'worktrees', BRANCH.replaceAll('/', '-'));
  return { base, main, home, env, orbit, calls, runs, trusted, status, worktree };
}

test('AC1 and AC2: orbit dispatch --headless --provider mirror cuts the task worktree, trusts it on the operator\'s behalf, runs the brief as one unattended turn through the adapter, and records the session, answer and exit; no Claude or Codex', { skip: NO_ZSH }, t => {
  const fx = headlessFixture(t);
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'mirror']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`dispatched ${ID} headless to Mirror, Beam-1\\.0-501B-A23B on reflection in .*: orbit dispatch status`));
  assert.match(r.stderr, /trusted .* for Mirror on your behalf, as an Orbit task worktree; undo by removing it from trusted_directories/);
  assert.ok(existsSync(fx.worktree), `the task worktree exists at ${fx.worktree}`);
  assert.deepEqual(fx.trusted(), [realpathSync(fx.worktree)], 'the task worktree is trusted, nothing else');
  const [dir] = fx.runs();
  const run = JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8'));
  assert.equal(run.provider, 'mirror'); assert.equal(run.harness, 'mirror'); assert.equal(run.model, 'Beam-1.0-501B-A23B'); assert.equal(run.model_provider, 'reflection'); assert.equal(run.host, 'https://api.reflection.ai/openai/v1');
  assert.equal(run.task, ID); assert.deepEqual(run.flags, [], 'no yolo: no approval flag');
  waitFor(() => existsSync(join(dir, 'exit.json')));
  const [call, ...more] = fx.calls('mirror');
  assert.equal(more.length, 0, 'one exec turn, no interactive view: nobody is at a terminal');
  assert.deepEqual(call.argv, ['--no-update', '--api', 'reflection', '--model', 'Beam-1.0-501B-A23B', '--approval-mode', 'approve', 'exec', '-'], 'outside yolo the turn runs with approve, where an approval fails the turn');
  assert.equal(call.cwd, realpathSync(fx.worktree), 'in the task worktree');
  assert.match(call.stdin, new RegExp(`backlog task ${ID} in the fixture repository, dispatched headless from the command line`));
  assert.match(call.stdin, /This session is one unattended Mirror turn: a tool call that needs approval fails the turn/);
  assert.match(call.stdin, /This session was launched inside that worktree, so it is already isolated/);
  assert.match(call.stdin, /Never cd into, or run git -C against, another task's worktree/);
  assert.equal(call.env.ORBIT_HEADLESS, '1'); assert.equal(call.env.CI, 'true'); assert.equal(call.env.KEY_SET, true); assert.equal(call.env.MIRROR_SKIP_UPDATE, '1');
  assert.equal(call.env.ORBIT_SESSION_ROLE, null, 'the dispatching shell\'s role is not Mirror\'s'); assert.equal(call.env.CHAIN_RUN_ID, null); assert.equal(call.env.ORBIT_DISPATCH_RUN, run.id);
  assert.ok(call.env.ORBIT_MIRROR_RECORD && existsSync(call.env.ORBIT_MIRROR_RECORD), 'Mirror and its tools know the Ops launch record, as the Ops dispatch gives them');
  const record = JSON.parse(readFileSync(call.env.ORBIT_MIRROR_RECORD, 'utf8'));
  assert.equal(record.harness, 'mirror'); assert.equal(record.task, ID); assert.equal(record.session, MIRROR_SESSION); assert.equal(record.phase, 'ended'); assert.equal(record.exec.state, 'answered'); assert.equal(record.worktree, realpathSync(fx.worktree));
  const exit = JSON.parse(readFileSync(join(dir, 'exit.json'), 'utf8'));
  assert.equal(exit.state, 'answered'); assert.equal(exit.code, 0); assert.equal(exit.session, MIRROR_SESSION); assert.equal(exit.failure, null);
  assert.equal(exit.cli_version, MIRROR_VERSION); assert.equal(exit.model, 'Beam-1.0-501B-A23B'); assert.equal(exit.host, 'https://api.reflection.ai/openai/v1'); assert.equal(exit.cost_usd, null);
  assert.equal(record.cli_version, MIRROR_VERSION);
  assert.deepEqual(exit.usage, A1_A2_TOKENS);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'evidence.json'), 'utf8')), {
    provider: 'mirror', model: BEAM_MODEL, tokens: A1_A2_TOKENS, ended: exit.ended,
  });
  const warnings = [], actualOptions = { env: { ...fx.env, ORBIT_DISPATCH_RUN: run.id, ORBIT_MIRROR_RECORD: call.env.ORBIT_MIRROR_RECORD }, cwd: fx.worktree, task: ID, warn: message => warnings.push(message) };
  const actuals = dispatchedActuals(actualOptions);
  assert.deepEqual(actuals, { session: MIRROR_SESSION, harness: 'mirror', model: BEAM_MODEL, usage: A1_A2_TOKENS });
  assert.deepEqual(warnings, []);
  // A later turn may replace the worktree's Ops record. Closure remains bound to this headless run's session.
  writeFileSync(call.env.ORBIT_MIRROR_RECORD, JSON.stringify({ ...record, session: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }));
  assert.deepEqual(dispatchedActuals(actualOptions), actuals);
  assert.equal(dispatchedActuals({ ...actualOptions, task: 'T-ANOTHER00001' }), null);
  assert.equal(dispatchedActuals({ ...actualOptions, cwd: fx.main }), null);
  assert.equal(warnings.length, 2, 'mismatched task or worktree leaves actuals unknown');
  writeFileSync(call.env.ORBIT_MIRROR_RECORD, JSON.stringify(record));
  assert.equal(readFileSync(join(dir, 'final.md'), 'utf8'), 'The headless turn is done.\n');
  assert.match(readFileSync(join(dir, 'stderr.log'), 'utf8'), /mirror: session c3334ad2c1634cf0ba526ac94e72190c/);
  const [row] = fx.status();
  assert.equal(row.state, 'exited'); assert.equal(row.provider, 'mirror'); assert.equal(row.session, MIRROR_SESSION); assert.equal(row.task, ID); assert.equal(row.exit_code, 0);
  assert.equal(JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')).session, MIRROR_SESSION, 'run.json records the conversation once printed');
  assert.equal(fx.calls('claude').length, 0); assert.equal(fx.calls('codex').length, 0);
  const lock = spawnSync('git', ['-C', fx.main, 'worktree', 'list', '--porcelain'], { env: fx.env, encoding: 'utf8' }).stdout;
  assert.match(lock, /locked orbit:session=mirror:\d+/, 'the worktree is held by Mirror\'s lasting lock');
});

test('AC1: a missing key refuses the headless Mirror dispatch before anything is cut, reserved or launched, and never starts another provider', { skip: NO_ZSH }, t => {
  const fx = headlessFixture(t, { key: false });
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'mirror']);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, new RegExp(`${ID} not dispatched to Beam \\(Mirror\\): REFLECTION_API_KEY is not set`));
  assert.ok(!existsSync(fx.worktree), 'no worktree cut'); assert.deepEqual(fx.runs(), [], 'no run folder'); assert.deepEqual(fx.trusted(), [], 'nothing trusted');
  assert.equal(fx.calls('mirror').length, 0); assert.equal(fx.calls('claude').length, 0); assert.equal(fx.calls('codex').length, 0);
  const bad = fx.orbit(['dispatch', ID, '--headless', '--provider', 'beam']);
  assert.equal(bad.status, 2); assert.match(bad.stderr, /--provider must be claude, codex, mirror, antigravity or auto/);
});

test('AC3: headless Mirror closure keeps native identity but leaves a partial store total unknown', t => {
  const root = makeProject(), home = join(root, 'home'), dir = join(root, '.orbit', 'dispatch', 'mirror-fixture');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(home); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ task: ID, provider: 'mirror', model: BEAM_MODEL, worktree: root, session: MIRROR_SESSION }));
  const database = join(home, 'partial.db');
  agentStore(database, [{ id: MIRROR_SESSION, workspace: root }], [
    { session_id: MIRROR_SESSION, ...entry('assistant_a1') },
    { session_id: MIRROR_SESSION, entry_id: 'broken', payload: Uint8Array.of(0x12) },
  ]);
  const warnings = [];
  const actuals = dispatchedActuals({ task: ID, cwd: root, warn: m => warnings.push(m),
    env: { ...withoutOrbitEnv(), HOME: home, ORBIT_DISPATCH_RUN: 'mirror-fixture', MIRROR_STATE_DB: database } });
  assert.deepEqual(actuals, { session: MIRROR_SESSION, harness: 'mirror', model: BEAM_MODEL });
  assert.match(warnings.join('\n'), /closing with unknown measurements/);
});

test('AC2 and AC3: a headless Mirror turn that fails natively is recorded as failed with its reason, and a hanging one is ended within the cancellation bound on SIGTERM; a turn is never resumed unattended', { skip: NO_ZSH }, t => {
  const fx = headlessFixture(t);
  let r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'mirror'], { STUB_MODE: 'approval' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  let [dir] = fx.runs();
  waitFor(() => existsSync(join(dir, 'exit.json')));
  let exit = JSON.parse(readFileSync(join(dir, 'exit.json'), 'utf8'));
  assert.equal(exit.state, 'failed'); assert.equal(exit.code, 1); assert.equal(exit.session, MIRROR_SESSION); assert.deepEqual(exit.failure, { kind: 'approval', message: 'tool approval required; rerun interactively to review the action. exec never grants an approval' });
  assert.equal(readFileSync(join(dir, 'final.md'), 'utf8'), '\n', 'no answer');
  assert.equal(fx.status()[0].state, 'exited');
  // The same task again: the guard sees the task's worktree with no live agent and continues it; the hanging turn is
  // ended by SIGTERM to the monitor, within the adapter's bound.
  r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'mirror'], { STUB_MODE: 'hang' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  dir = fx.runs().find(d => d !== dir);
  waitFor(() => JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')).session === MIRROR_SESSION);
  const [live] = fx.status().filter(row => row.log === dir);
  assert.equal(live.state, 'running'); assert.equal(live.session, MIRROR_SESSION);
  const old = new Date(Date.now() - 21 * 60_000);
  for (const file of readdirSync(dir)) utimesSync(join(dir, file), old, old);
  const quiet = fx.orbit(['dispatch', 'status', '--json']);
  assert.equal(quiet.status, 0, quiet.stderr);
  assert.equal(JSON.parse(quiet.stdout).find(row => row.log === dir).state, 'silent', 'a native turn with no further output is reported as silent');
  process.kill(JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')).pid, 'SIGTERM');
  waitFor(() => existsSync(join(dir, 'exit.json')));
  exit = JSON.parse(readFileSync(join(dir, 'exit.json'), 'utf8'));
  assert.equal(exit.state, 'interrupted'); assert.equal(exit.failure.kind, 'interrupted'); assert.equal(exit.failure.message, 'cancelled by Orbit');
  assert.ok(fx.calls('mirror').some(c => c.signal === 'SIGTERM'), 'the turn received SIGTERM first');
  waitFor(() => !pidAlive(fx.calls('mirror').at(-2)?.pid ?? fx.calls('mirror')[1].pid));
  assert.equal(fx.status().find(row => row.log === dir).state, 'exited');
  assert.equal(fx.calls('mirror').filter(c => c.argv).every(c => c.argv.includes('exec') && !c.argv.includes('--conversation-id')), true, 'every launch is a fresh exec turn: nothing resumes unattended');
  assert.equal(fx.calls('claude').length, 0); assert.equal(fx.calls('codex').length, 0);
});

// ---- AC6: the documentation names what is implemented, checked against the pinned CLI ---------------------------

test('AC6: BATCH names Mirror workers and PROVIDERS names the two wired launch sites with the flags the code passes, the registry row, and the unavailable capabilities', () => {
  const batch = readFileSync(join(ROOT, 'docs', 'BATCH.md'), 'utf8'), providers = readFileSync(join(ROOT, 'docs', 'PROVIDERS.md'), 'utf8');
  assert.ok(batch.includes('Mirror workers'));
  for (const word of ['engine.provider: mirror', 'engine.model_provider: openrouter', 'chain/mirror-agent.mjs', 'mirror-unit', 'agent-exited', 'trusted_directories', '--approval-mode auto', 'metered-dollars', 'boundary --pct 100']) assert.ok(batch.includes(word), `BATCH: ${word}`);
  const launches = providers.split('## Launch sites\n')[1].split('\n## ')[0].split('\n').filter(l => l.includes('| Mirror |'));
  assert.ok(launches.some(l => l.startsWith('| `chain/mirror-agent.mjs:') && l.includes('BATCH unit')), 'the unit monitor is a launch site');
  assert.ok(launches.some(l => l.startsWith('| `ops/dispatch_headless.mjs:') && l.includes('Headless dispatch')), 'the headless monitor is a launch site');
  const section = providers.split('\n## Mirror native adapter\n')[1].split('\n## ')[0];
  for (const word of ['EN-MVOJ0ATHSDVY', 'chain/harnesses.mjs', '`mirror` row', 'metered-dollars', 'uv tool install reflection-mirror==0.1.1', '`exec` refuses `--conversation-id`']) assert.ok(section.includes(word), `PROVIDERS: ${word}`);
  for (const key of ['resume', 'budget_cap', 'cost_usd', 'ask_operator', 'read_only_sandbox', 'acp']) assert.ok(section.includes(`\`${key}\``), `PROVIDERS names the ${key} capability`);
  assert.ok(section.includes('**proposed**'), 'later seats stay proposed');
  assert.ok(section.includes('real-model qualification'), 'fixture evidence is not described as qualification');
});
