// Exercise the production launchers. Only the provider binaries stand in for native sessions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchEnd, readLaunches } from '../lib/router/launch-log.mjs';
import { readPlan, writePlan } from '../lib/durable-plan-store.mjs';
import { assignmentInput, createInput, actor, task, fixture } from './helpers/durable-plan-fixture.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { interactiveLaunch, NO_ZSH } from './helpers/router-site.mjs';
import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';

const root = join(import.meta.dirname, '..');
const choice = { harness: 'claude', provider: 'anthropic', model: 'claude-fable-5-1[1m]', effort: 'high' };
const decision = { outcome: 'selected', choice, reasons: [], policy: { version: POLICY_VERSION } };
const gates = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01' }]));
const native = { model: 'claude-fable-5-1', effort: 'high', provider: 'anthropic' };
const cases = [
  ['native match', native, 'confirmed'],
  ['different model', { ...native, model: 'claude-opus-5-5' }, 'mismatch'],
  ['different effort', { ...native, effort: 'low' }, 'mismatch'],
  ['different provider', { ...native, provider: 'bedrock' }, 'mismatch'],
  ['missing native effort', { ...native, effort: null }, 'unknown'],
  ['no transcript', null, 'unknown'],
];
const json = file => JSON.parse(readFileSync(file, 'utf8'));

function stubClaude(home, observation) {
  const bin = join(home, 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('fixture'); process.exit(0); }
const session = args[args.indexOf('--session-id') + 1];
fs.writeFileSync(path.join(process.env.HOME, 'argv.json'), JSON.stringify({args}));
const observed = ${JSON.stringify(observation)};
if (observed) {
  const projects = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(process.env.HOME, '.claude'), 'projects');
  const dir = path.join(projects, process.cwd().replace(/[^a-zA-Z0-9]/g, '-'));
  fs.mkdirSync(dir, {recursive:true});
  const row = { type:'api-request', sessionId:session, timestamp:new Date().toISOString(), provider:observed.provider,
    params:{ model:observed.model, output_config:observed.effort ? { effort:observed.effort } : {} } };
  fs.writeFileSync(path.join(dir, session + '.jsonl'), JSON.stringify(row) + '\\n{torn');
}
`, { mode: 0o755 });
}

function checkReceipt(project, home, site, observed, expected) {
  const raw = readFileSync(join(project, '.orbit/router/launches.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(raw.length, 2);
  const launch = raw.find(r => r.site === site), end = raw.find(r => r.kind === 'end');
  assert.equal(launch.outcome, 'routed');
  assert.equal(launch.policy.version, POLICY_VERSION);
  assert.equal(launch.receipt, 'unknown');
  assert.equal(end.launch, launch.id);
  assert.deepEqual([end.observed, end.receipt], [observed, expected]);
  if (site === 'interactive') assert.deepEqual([end.tokens, end.confidence, end.paid_usd], [null, null, null]);
  // Finish the ledger refresh before the fixture removes its project.
  const result = spawnExited(join(root, 'bin/orbit'), ['router', 'report', '--json', '--fresh'], {
    env: { ...withoutOrbitEnv(), HOME: home }, cwd: project, encoding: 'utf8', timeout: 30_000 });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  const [episode] = report.episodes.episodes;
  assert.deepEqual([episode.policy.version, episode.observed, episode.receipt], [POLICY_VERSION, observed, expected]);
  assert.deepEqual(report.launches.all.receipts, { confirmed: Number(expected === 'confirmed'), mismatch: Number(expected === 'mismatch'), unknown: Number(expected === 'unknown') });
  assert.equal(report.problems.items.some(p => p.code === 'receipt-mismatch'), expected === 'mismatch');
}

for (const [name, observed, expected] of cases) {
  test(`interactive receipt on wrapper return: ${name}`, { skip: NO_ZSH }, t => {
    const f = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision, gates, setup: ({ dir }) => stubClaude(dir, observed) });
    assert.equal(f.r.status, 0, f.r.stderr);
    checkReceipt(f.root, f.dir, 'interactive', observed, expected);
  });

  test(`BATCH receipt without token usage: ${name}`, async t => {
    const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode: 'automatic' } }, setup: ({ dir, home }) => {
      writeFileSync(join(dir, 'router-decision.json'), JSON.stringify(decision));
      writeFileSync(join(dir, 'router-gates.json'), JSON.stringify(gates));
      stubClaude(home, observed);
    } });
    await waitExit(f.pid);
    checkReceipt(f.root, f.home, 'batch', observed, expected);
  });

  test(`headless monitor publishes the same durable receipt before exit: ${name}`, async t => {
    const f = fixture(t), at = { home: f.home, cwd: f.worktree };
    const config = join(f.main, '.orbit/config.json');
    writeFileSync(config, JSON.stringify({ ...json(config), router: { mode: 'automatic' } }));
    const plan = writePlan('create', createInput(), { ...at, expectedRevision: 0 }).plan;
    const requested = { provider: choice.harness, model_provider: choice.provider, model: choice.model, effort: choice.effort };
    writePlan('revise', { writer: actor, reason: 'select', assignments: [{ ...assignmentInput(), requested, policy_ref: POLICY_VERSION }] },
      { ...at, planId: plan.plan_id, expectedRevision: plan.revision });
    const ref = { plan_id: plan.plan_id, worktree: f.worktree, step_id: 'build', decision_revision: 1, writer: actor };
    const state = join(f.home, 'state');
    stubClaude(f.home, observed);
    writeFileSync(join(f.home, 'decision'), JSON.stringify({ ...decision, plan: ref }));
    writeFileSync(join(f.home, 'gates'), JSON.stringify(gates));
    const launch = spawnExited(process.execPath, [join(root, 'ops/dispatch_headless.mjs'), 'launch', '--task', task.id, '--provider', 'claude', '--dir', f.worktree,
      '--router-decision', join(f.home, 'decision'), '--router-gates', join(f.home, 'gates'), '--state', state], {
      cwd: f.worktree, env: { ...f.env, PATH: `${join(f.home, 'bin')}:${f.env.PATH}` }, input: 'fixture', encoding: 'utf8' });
    assert.equal(launch.status, 0, launch.stderr);
    const [, id, pid] = /run=(\S+) pid=(\d+)/.exec(launch.stdout);
    await waitExit(Number(pid));
    assert.equal(json(join(state, 'dispatch', id, 'exit.json')).code, 0);
    const routing = readPlan(at).plan.extensions.routing;
    assert.deepEqual(routing.assignments[0].requested, requested);
    assert.deepEqual(routing.receipts, [{ attempt_id: id, dispatch_key: task.id, step_id: 'build', decision_revision: 1,
      receipt_ref: join(state, 'dispatch', id, 'run.json'), actual: expected === 'unknown' ? null
        : { provider: 'claude', model_provider: observed.provider, model: observed.model, effort: observed.effort }, observation: expected }]);
    checkReceipt(f.main, f.home, 'headless', observed, expected);
  });
}

test('incomplete native tuples retain known discrepancies and never confirm a missing requested provider', () => {
  const end = observed => launchEnd({ id: 'fixture', requested: choice, observed }).receipt;
  assert.equal(end({ model: native.model, effort: 'high' }), 'unknown');
  assert.equal(end({ model: native.model, provider: 'bedrock' }), 'mismatch');
});

test('interactive Codex reads the notified thread in its worker home and skips turns from before resume', { skip: NO_ZSH }, t => {
  const session = '0199a213-81c0-7800-8aa1-bbab2a035a53';
  const requested = { harness: 'codex', model: 'gpt-6.1-sol', provider: 'openai', effort: 'high' };
  const result = interactiveLaunch(t, 'codex', { mode: 'automatic', workerHome: '~/worker' }, {
    decision: { ...decision, choice: requested }, gates, setup({ dir }) {
      writeFileSync(join(dir, 'bin/codex'), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const sessions = path.join(process.env.CODEX_HOME, 'sessions');
fs.mkdirSync(sessions, {recursive:true});
const turn = (effort, timestamp) => ({type:'turn_context', timestamp, payload:{model:'gpt-6.1-sol', effort}});
const rows = [{type:'session_meta', payload:{model_provider:'openai'}}, turn('low','2001-01-01'), turn('high',new Date().toISOString())];
fs.writeFileSync(path.join(sessions, 'rollout-date-${session}.jsonl'), rows.map(JSON.stringify).join('\\n'));
require('node:child_process').execFileSync('bash', [${JSON.stringify(join(root, 'codex/orbit-notify.sh'))},
  JSON.stringify({type:'agent-turn-complete', 'thread-id':'${session}', 'turn-id':'current', cwd:process.cwd()})]);
`);
    } });
  assert.equal(result.r.status, 0, result.r.stderr);
  checkReceipt(result.root, result.dir, 'interactive', { model: requested.model, effort: 'high', provider: 'openai' }, 'confirmed');
});

test('an interactive operator model writes only its launch line', { skip: NO_ZSH }, t => {
  const f = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision, gates, args: ['--model', 'operator-model'] });
  assert.equal(f.r.status, 0, f.r.stderr);
  const [row] = readLaunches(f.root).rows;
  assert.equal(row.outcome, 'kept-default');
  assert.equal(json(join(f.root, '.orbit/router/launches.jsonl')).id, row.id);
});

test('BATCH retains an unknown receipt when the routed process exits before publishing a thread', t => {
  const requested = { harness: 'codex', provider: 'openai', model: 'gpt-6.1-sol', effort: 'high' };
  let project, fixtureHome;
  providerLaunch(t, 'codex', 'no-thread', { config: { router: { mode: 'automatic', workerHome: '~/worker' } },
    setup({ dir, root, home }) {
      project = root; fixtureHome = home;
      writeFileSync(join(dir, 'router-decision.json'), JSON.stringify({ ...decision, choice: requested }));
      writeFileSync(join(dir, 'router-gates.json'), JSON.stringify(gates));
    } });
  checkReceipt(project, fixtureHome, 'batch', null, 'unknown');
});

test('a Claude fork cannot borrow a concurrent observation from its resume parent', { skip: NO_ZSH }, t => {
  const parent = '1199a213-81c0-7800-8aa1-bbab2a035a53';
  const f = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision, gates, args: ['--resume', parent, '--fork-session'],
    setup({ dir }) {
      writeFileSync(join(dir, 'bin/claude'), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const folder = path.join(process.env.HOME, '.claude/projects', process.cwd().replace(/[^a-zA-Z0-9]/g, '-'));
fs.mkdirSync(folder, {recursive:true});
fs.writeFileSync(path.join(folder, '${parent}.jsonl'), JSON.stringify({type:'api-request', timestamp:new Date().toISOString(),
  provider:'anthropic', params:{ model:'claude-fable-5-1', output_config:{effort:'high'} }}));
`);
    } });
  assert.equal(f.r.status, 0, f.r.stderr);
  checkReceipt(f.root, f.dir, 'interactive', null, 'unknown');
});
