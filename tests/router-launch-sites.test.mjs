import { chainEnv } from './helpers/chain-project.mjs'; // first: clears a session's CHAIN_* before chain modules load
// EN-MW012XHL1P1N: the router mode at the BATCH and interactive launch sites (lib/router/launch-site.mjs). Fixed leaves
// every site's command line as it was; a routed launch gets headless dispatch's adapters; a refusal launches nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { siteRoute, main } from '../lib/router/launch-site.mjs';
import { CODEX_CONTRACT, GUARD } from '../lib/router/launch.mjs';
import { readLog } from '../chain/run.mjs';
import { MIRROR_SESSION, MIRROR_VERSION, providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { NO_ZSH, interactiveLaunch, routerProject as project } from './helpers/router-site.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { fileURLToPath } from 'node:url';

void chainEnv;
const NOW = Date.parse('2026-11-03T00:00:00Z');
const PASS = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map((g) => [g, { verdict: 'pass', expires_at: '2099-01-01T00:00:00Z' }]));
const FIXED = { harness: 'claude', model: 'claude-opus-5-5[1m]', effort: null };
const FABLE = { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high' };
const decided = (choice, outcome = 'selected') => ({ outcome, choice, reasons: [], cost: { ms: 3 } });
const codes = (r) => r.reasons.map((x) => x.code);
const ROOT = fileURLToPath(new URL('..', import.meta.url));

for (const mode of ['fixed', 'shadow', 'automatic']) {
  test(`BATCH resolver ${mode}: a malformed decision preserves the mode's launch contract`, t => {
    const f = project(t, { mode }), decision = path.join(f.dir, 'decision.json');
    writeFileSync(decision, '{');
    const r = spawnExited(process.execPath, [path.join(ROOT, 'lib/router/launch-site.mjs'), 'claude', f.root,
      '--site', 'batch', '--model', FIXED.model, '--decision', decision],
    { cwd: f.root, env: hermeticEnv({ HOME: f.dir }), encoding: 'utf8' });
    assert.equal(r.status, mode === 'automatic' ? 2 : 0, r.stderr);
    assert.equal(r.stdout, '', 'no routed arguments or environment escape');
    if (mode === 'fixed') assert.equal(r.stderr, '');
    else assert.match(r.stderr, /router: decision-unreadable/);
  });
}

// The same fixture launches twice so only per-launch ids need normalising in its complete harness snapshot.
function headlessFixture(t, mode) {
  const f = project(t, mode ? { mode } : null), bin = path.join(f.dir, 'bin'), state = path.join(f.dir, 'state');
  mkdirSync(bin);
  const callFile = path.join(f.dir, 'call.json'), decision = path.join(f.dir, 'decision.json');
  writeFileSync(decision, '{');
  writeFileSync(path.join(bin, 'claude'), `#!/usr/bin/env node
require('node:fs').writeFileSync(${JSON.stringify(callFile)}, JSON.stringify({ args: process.argv.slice(2), env: process.env })); // env-allow: the fixture records the complete environment received by its stub harness
`, { mode: 0o755 });
  const env = hermeticEnv({ HOME: f.dir, PATH: `${bin}${path.delimiter}${process.env.PATH}` }); // path-allow: fixture harness before node and git
  return { ...f, state, decision, async launch(named = false) {
    rmSync(callFile, { force: true });
    const r = spawnExited(process.execPath, [path.join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', 'T-FIXTURE',
      '--provider', 'claude', '--dir', f.root, '--state', state, ...(named ? ['--router-decision', decision] : [])],
    { cwd: f.root, env, input: 'fixture brief', encoding: 'utf8', timeout: 30_000 });
    if (r.status !== 0) {
      assert.equal(existsSync(callFile), false, 'a failed launch must not start the harness');
      return { r, call: null };
    }
    await waitExit(Number(/pid=(\d+)/.exec(r.stdout)[1]));
    const call = JSON.parse(readFileSync(callFile, 'utf8'));
    const session = call.args[call.args.indexOf('--session-id') + 1], run = call.env.ORBIT_DISPATCH_RUN;
    assert.ok(session && run);
    assert.match(call.env.ORBIT_ACTIVATION_TOKEN, /^[0-9a-f-]{36}$/);
    call.env.ORBIT_ACTIVATION_TOKEN = '<activation-token>';
    return { r, call: JSON.parse(JSON.stringify(call).replaceAll(session, '<session>').replaceAll(run, '<run>')) };
  } };
}

for (const mode of [null, 'fixed', 'shadow']) {
  test(`headless ${mode ?? 'unset'}: a malformed decision keeps the unrouted argv and environment`, async t => {
    const f = headlessFixture(t, mode), plain = await f.launch(), bad = await f.launch(true);
    assert.equal(plain.r.status, 0, plain.r.stderr);
    assert.equal(bad.r.status, 0, bad.r.stderr);
    assert.deepEqual(bad.call, plain.call);
    if (mode === 'shadow') assert.match(bad.r.stderr, /router: decision-unreadable/);
    else assert.doesNotMatch(bad.r.stderr, /decision-unreadable/);
  });
}

test('headless automatic: a malformed decision stops launch and names decision-unreadable', async t => {
  const f = headlessFixture(t, 'automatic'), bad = await f.launch(true);
  assert.equal(bad.r.status, 1, bad.r.stderr);
  assert.match(bad.r.stderr, /router: decision-unreadable/);
  assert.equal(bad.call, null);
  const dispatch = path.join(f.state, 'dispatch');
  assert.deepEqual(existsSync(dispatch) ? readdirSync(dispatch) : [], [], 'no run was created');
});

test('fixed asks nothing and adds nothing, whatever decision and gates exist', () => {
  let asked = false;
  const r = siteRoute({ config: {}, fixed: FIXED, decision: { get outcome() { asked = true; return 'selected'; } }, gates: PASS, now: NOW });
  assert.deepEqual([r.mode, r.routed, r.args, r.env, r.refused], ['fixed', false, [], {}, false]);
  assert.equal(asked, false, 'the decision is never read in fixed mode');
  assert.equal(siteRoute({ config: { router: { mode: 'fixed' } }, fixed: FIXED, decision: decided(FABLE), gates: PASS }).routed, false);
});

test('shadow runs the fixed configuration unchanged and records what the Router would have chosen', () => {
  const r = siteRoute({ config: { router: { mode: 'shadow' } }, fixed: FIXED, decision: decided(FABLE), gates: PASS, now: NOW });
  assert.deepEqual([r.routed, r.args, r.env, r.executed], [false, [], {}, FIXED]);
  assert.deepEqual(r.shadow, { recommended: FABLE, disagrees: true, decision_cost: { ms: 3 }, alternative_outcome: 'unknown' });
  const none = siteRoute({ config: { router: { mode: 'shadow' } }, fixed: FIXED, decision: null, now: NOW });
  assert.equal(none.shadow.recommended, null, 'no decision file: the shadow records no recommendation');
});

test('automatic without current gate evidence runs fixed and says why', () => {
  const r = siteRoute({ config: { router: { mode: 'automatic' } }, fixed: FIXED, decision: decided(FABLE), gates: { G1: PASS.G1 }, now: NOW });
  assert.deepEqual([r.routed, r.refused, r.args], [false, false, []]);
  assert.deepEqual(codes(r), ['automatic-unavailable']);
  assert.match(r.reasons[0].detail, /G2, G3, G4/);
});

test('automatic with gate evidence applies the Claude adapter: model, effort, guard and depth cap', () => {
  const r = siteRoute({ config: { router: { mode: 'automatic' } }, fixed: FIXED, decision: decided(FABLE), gates: PASS, assignmentFile: '/run/assignment-1.json', depth: 4, now: NOW });
  assert.equal(r.routed, true);
  assert.deepEqual(r.args.slice(0, 4), ['--model', FABLE.model, '--effort', 'high']);
  const settings = JSON.parse(r.args[r.args.indexOf('--settings') + 1]);
  const hook = settings.hooks.PreToolUse[0];
  assert.equal(hook.matcher, 'Agent|Task|SendMessage|Workflow|Skill');
  assert.deepEqual([hook.hooks[0].args, hook.hooks[0].onFailure], [[GUARD], 'block']);
  assert.deepEqual(r.env, { ORBIT_ROUTER_ASSIGNMENT: '/run/assignment-1.json', CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '2', CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: '1' });
  assert.equal(siteRoute({ config: { router: { mode: 'automatic' } }, fixed: FIXED, decision: decided(FABLE), gates: PASS, assignmentFile: '/a', depth: 1 }).env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH, '1', 'a lower plan cap stays');
  assert.deepEqual(r.assignment, { status: 'active', model: FABLE.model, effort: 'high' });
});

test('automatic by exception: the site\'s result names the excepted gates; a launch that does not run by exception names none', () => {
  const exception = { verdict: 'excepted', reference: 'the amendment', expires_at: '2099-01-01T00:00:00Z', surface: 'claude', seat: 'operator' };
  const gates = { G1: PASS.G1, G2: exception, G3: exception, G4: exception };
  const auto = { config: { router: { mode: 'automatic' } }, fixed: FIXED, decision: decided(FABLE), assignmentFile: '/a', now: NOW };
  const r = siteRoute({ ...auto, gates });
  assert.deepEqual([r.routed, r.excepted, codes(r)], [true, ['G2', 'G3', 'G4'], ['automatic-by-exception']]);
  assert.match(r.reasons[0].detail, /G2, G3, G4 excepted by the operator, not passed/);
  assert.deepEqual([siteRoute({ ...auto, gates: PASS }).excepted, codes(siteRoute({ ...auto, gates: PASS }))], [[], []]);
  const elsewhere = siteRoute({ ...auto, fixed: { harness: 'codex', model: 'gpt-fixture', effort: null }, gates });
  assert.deepEqual([elsewhere.routed, elsewhere.excepted, codes(elsewhere)], [false, [], ['automatic-unavailable']]);
  const undecided = siteRoute({ ...auto, decision: null, gates });
  assert.deepEqual([undecided.routed, undecided.excepted, codes(undecided)], [false, [], ['no-decision']]);
  const held = siteRoute({ ...auto, decision: { outcome: 'held', choice: null, reasons: [] }, gates });
  assert.deepEqual([held.refused, held.excepted], [true, []], 'nothing launched, so nothing ran by exception');
  assert.deepEqual(siteRoute({ ...auto, config: {}, gates }).excepted, []);
});

test('automatic Codex: the removal contract, and a writable worker only under the configured worker home', () => {
  const fixed = { harness: 'codex', model: 'gpt-fixture', effort: 'high' }, choice = { harness: 'codex', model: 'gpt-6.1-sol', effort: 'medium' };
  const base = { fixed, decision: decided(choice), gates: PASS, writable: true, now: NOW };
  const refused = siteRoute({ ...base, config: { router: { mode: 'automatic' } } });
  assert.deepEqual([refused.refused, codes(refused)], [true, ['worker-home-required']]);
  const r = siteRoute({ ...base, config: { router: { mode: 'automatic', workerHome: '/worker' } } });
  assert.deepEqual(r.args, ['-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort="medium"', ...CODEX_CONTRACT]);
  assert.deepEqual(r.env, { CODEX_HOME: '/worker' });
  const ultra = siteRoute({ ...base, decision: decided({ ...choice, effort: 'ultra' }), config: { router: { mode: 'automatic', workerHome: '/worker' } } });
  assert.deepEqual(codes(ultra), ['effort-delegates']);
});

test('automatic refuses a refused decision, another harness than the site launches, and an unqualified Mirror assignment', () => {
  const auto = { config: { router: { mode: 'automatic' } }, gates: PASS, now: NOW, assignmentFile: '/a' };
  const held = siteRoute({ ...auto, fixed: FIXED, decision: { outcome: 'held', choice: null, reasons: [] } });
  assert.deepEqual([held.refused, codes(held)], [true, ['automatic-refused']]);
  const other = siteRoute({ ...auto, fixed: FIXED, decision: decided({ harness: 'codex', model: 'gpt-6.1-sol', effort: null }) });
  assert.deepEqual([other.refused, codes(other)], [true, ['site-harness']]);
  const mirror = siteRoute({ ...auto, fixed: { harness: 'mirror', model: 'beam', effort: null }, decision: decided({ harness: 'mirror', model: 'beam', effort: null }) });
  assert.deepEqual([mirror.refused, codes(mirror)], [true, ['mirror-read-only-unavailable', 'mirror-build-unqualified', 'mirror-provider-unqualified']]);
});

const cli = (argv, env = {}) => {
  let out = '', err = '';
  const status = main(argv, { env, out: (s) => { out += s; }, err: (s) => { err += s; }, now: NOW });
  return { status, out, err };
};

test('the CLI: fixed and a folder outside any repository print nothing; a malformed decision cannot change fixed', (t) => {
  const { root, dir } = project(t, null);
  writeFileSync(path.join(dir, 'decision.json'), '{not json');
  assert.deepEqual(cli(['claude', root, '--model', FIXED.model, '--decision', path.join(dir, 'decision.json')]), { status: 0, out: '', err: '' });
  assert.deepEqual(cli(['claude', dir]), { status: 0, out: '', err: '' }, 'no repository, no config: fixed');
  assert.throws(() => cli(['claude']), /usage/);
});

test('the CLI: shadow appends to the launch log; automatic prints the adapter and writes the assignment; refusal exits 3', (t) => {
  const { root, dir } = project(t, { mode: 'shadow' });
  const decision = path.join(dir, 'decision.json'), gates = path.join(dir, 'gates.json'), shadowLog = path.join(dir, 'shadow.jsonl');
  writeFileSync(decision, JSON.stringify(decided(FABLE))); writeFileSync(gates, JSON.stringify(PASS));
  const shadow = cli(['claude', root, '--model', FIXED.model, '--shadow-log', shadowLog], { ORBIT_ROUTER_DECISION: decision, ORBIT_ROUTER_GATES: gates });
  assert.deepEqual([shadow.status, shadow.out], [0, '']);
  const row = JSON.parse(readFileSync(path.join(root, '.orbit/router/launches.jsonl'), 'utf8'));
  assert.deepEqual([row.shadow.recommended, row.shadow.disagrees, row.receipt, row.fixed.model], [FABLE, true, 'unknown', FIXED.model]);

  const auto = project(t, { mode: 'automatic' });
  const assignment = path.join(dir, 'assignment.json');
  const r = cli(['claude', auto.root, '--model', FIXED.model, '--decision', decision, '--gates', gates, '--assignment-file', assignment]);
  assert.equal(r.status, 0, r.err);
  const lines = r.out.trim().split('\n');
  assert.deepEqual(lines.slice(0, 2), [`model=${FABLE.model}`, 'effort=high']);
  assert.deepEqual(JSON.parse(lines[2].slice('args_json='.length)), lines.filter((l) => l.startsWith('arg=')).map((l) => l.slice(4)));
  assert.ok(lines.includes(`env=ORBIT_ROUTER_ASSIGNMENT=${assignment}`));
  assert.deepEqual(JSON.parse(readFileSync(assignment, 'utf8')), { status: 'active', model: FABLE.model, effort: 'high' });

  writeFileSync(decision, JSON.stringify({ outcome: 'refused', choice: null, reasons: [] }));
  const refused = cli(['claude', auto.root, '--model', FIXED.model, '--decision', decision, '--gates', gates, '--assignment-file', assignment]);
  assert.deepEqual([refused.status, refused.out], [3, '']);
  assert.match(refused.err, /router: automatic-refused/);
});

// ── BATCH: chain/launch-agent.sh with stub harness binaries ──

const runFiles = (decision, gates = PASS) => ({ dir }) => {
  writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify(decision));
  writeFileSync(path.join(dir, 'router-gates.json'), JSON.stringify(gates));
};
const claudeArgs = (f) => f.argv.args.map((a) => a.replace(f.argv.env.CHAIN_SESSION_ID, '<session>').replaceAll(f.home, '<home>'));

test('BATCH automatic: a malformed decision stops the unit as a resolver failure, not a refusal', (t) => {
  const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode: 'automatic' } }, expectedStatus: 1,
    setup: ({ dir }) => writeFileSync(path.join(dir, 'router-decision.json'), '{') });
  assert.equal(f.argv, null, 'no harness starts after a resolver failure');
  assert.equal(readLog(f.dir).some(e => e.event === 'agent-launched'), false);
  assert.match(f.launched.stderr, /router: decision-unreadable/);
  assert.match(f.launched.stderr, /launch-agent: the router resolver failed for unit 1 \(exit 2\); not launching/);
  assert.doesNotMatch(f.launched.stderr, /router refused/);
});

test('BATCH automatic: a refused decision stops the unit as a refusal', (t) => {
  const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode: 'automatic' } }, expectedStatus: 1,
    setup: runFiles(decided(null, 'refused')) });
  assert.equal(f.argv, null, 'no harness starts after a refusal');
  assert.equal(readLog(f.dir).some(e => e.event === 'agent-launched'), false);
  assert.match(f.launched.stderr, /router: automatic-refused/);
  assert.match(f.launched.stderr, /launch-agent: the router refused unit 1; not launching/);
  assert.doesNotMatch(f.launched.stderr, /resolver failed/);
});

for (const mode of ['fixed', 'shadow']) {
  test(`BATCH ${mode}: a malformed decision launches the fixed harness unchanged`, async t => {
    const plain = providerLaunch(t, 'claude');
    const bad = providerLaunch(t, 'claude', 'complete', { config: { router: { mode } },
      setup: ({ dir }) => writeFileSync(path.join(dir, 'router-decision.json'), '{') });
    for (const f of [plain, bad]) await waitExit(f.pid);
    assert.deepEqual(claudeArgs(bad), claudeArgs(plain));
    assert.deepEqual(Object.keys(bad.argv.env).filter(k => k.startsWith('ORBIT_ROUTER_')), []);
    if (mode === 'shadow') assert.match(bad.launched.stderr, /router: decision-unreadable/);
    else assert.doesNotMatch(bad.launched.stderr, /decision-unreadable/);
  });
}

test('BATCH fixed: a unit\'s Claude and Codex command lines are byte-identical with and without router files', async (t) => {
  for (const provider of ['claude', 'codex']) {
    const plain = providerLaunch(t, provider);
    const fixed = providerLaunch(t, provider, 'complete', { config: { router: { mode: 'fixed', workerHome: '/never' } }, setup: runFiles(decided(provider === 'claude' ? FABLE : { harness: 'codex', model: 'gpt-6.1-sol', effort: null })) });
    for (const f of [plain, fixed]) { await waitExit(f.pid); if (provider === 'codex') await waitExit(f.argv.pid); }
    if (provider === 'claude') assert.deepEqual(claudeArgs(fixed), claudeArgs(plain));
    else assert.deepEqual(fixed.argv.args.map((a) => a.replaceAll(fixed.home, '<home>')), plain.argv.args.map((a) => a.replaceAll(plain.home, '<home>')));
    assert.deepEqual(Object.keys(fixed.argv.env).filter((k) => k.startsWith('ORBIT_ROUTER_')), []);
    assert.equal(fixed.argv.codex_home, plain.argv.codex_home.replace(plain.home, fixed.home));
    assert.equal(existsSync(path.join(fixed.dir, 'assignment-1.json')), false);
  }
});

test('BATCH automatic: a Claude unit launches with the adapter, the guard\'s assignment file and the depth cap', async (t) => {
  const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode: 'automatic' } }, setup: runFiles(decided(FABLE)) });
  await waitExit(f.pid);
  const args = f.argv.args;
  assert.equal(args.filter((a) => a === '--model').length, 1, 'the plan\'s --model is replaced, never doubled');
  assert.equal(args[args.indexOf('--model') + 1], FABLE.model);
  assert.equal(args[args.indexOf('--effort') + 1], 'high');
  assert.match(args[args.indexOf('--settings') + 1], /"onFailure":"block"/);
  assert.equal(f.argv.env.ORBIT_ROUTER_ASSIGNMENT, path.join(f.dir, 'assignment-1.json'));
  assert.ok(Number(f.argv.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH) <= 2);
  assert.deepEqual(JSON.parse(readFileSync(path.join(f.dir, 'assignment-1.json'), 'utf8')), { status: 'active', model: FABLE.model, effort: 'high' });
  assert.equal(readLog(f.dir).find((e) => e.event === 'agent-launched').model, FABLE.model, 'the run log names the routed model');
});

test('BATCH automatic: a Codex unit runs the removal contract under the worker home; without gates it runs fixed', async (t) => {
  const worker = mkdtempSync(path.join(tmpdir(), 'router-worker-')); t.after(() => rmSync(worker, { recursive: true, force: true }));
  const choice = { harness: 'codex', model: 'gpt-6.1-sol', effort: 'medium' };
  const f = providerLaunch(t, 'codex', 'complete', { config: { router: { mode: 'automatic', workerHome: worker } }, setup: runFiles(decided(choice)) });
  await waitExit(f.pid); await waitExit(f.argv.pid);
  assert.deepEqual(f.argv.args.slice(0, -1), ['exec', '--json', '-s', 'danger-full-access', '-c', 'approval_policy="never"', '-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort="medium"', ...CODEX_CONTRACT]);
  assert.equal(f.argv.codex_home, worker);
  assert.equal('CHAIN_ROUTE_ARGS_JSON' in f.argv.env, false, 'the monitor consumes the route; the agent never inherits it');
  assert.equal(readLog(f.dir).find((e) => e.event === 'agent-launched').model, 'gpt-6.1-sol');

  const ungated = providerLaunch(t, 'codex', 'complete', { config: { router: { mode: 'automatic', workerHome: worker } }, setup: runFiles(decided(choice), {}) });
  await waitExit(ungated.pid); await waitExit(ungated.argv.pid);
  assert.deepEqual(ungated.argv.args.slice(0, -1), ['exec', '--json', '-s', 'danger-full-access', '-c', 'approval_policy="never"', '--model', 'gpt-fixture', '-c', 'model_reasoning_effort="high"', ...CODEX_CONTRACT]);
});

// ── Interactive: _agent_launch in ops/agents.zsh with stub harness binaries ──

const interactive = (t, tool, router, { decision = null, args = [] } = {}) => interactiveLaunch(t, tool, router, { decision, gates: decision ? PASS : null, args });

test('interactive automatic: a malformed decision names decision-unreadable and launches fixed', { skip: NO_ZSH }, t => {
  const plain = interactive(t, 'claude', null, { args: ['hello'] });
  const bad = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision: decided(FABLE), gates: PASS, args: ['hello'],
    setup: ({ dir }) => writeFileSync(path.join(dir, 'decision.json'), '{') });
  assert.equal(bad.r.status, 0, bad.r.stderr);
  assert.match(bad.r.stderr, /router: decision-unreadable/);
  assert.deepEqual(bad.call, plain.call);
});

test('interactive fixed: child caps apply without adding a router assignment', { skip: NO_ZSH }, (t) => {
  for (const tool of ['claude', 'codex']) {
    const { r, call } = interactive(t, tool, { mode: 'fixed' }, { decision: decided(tool === 'claude' ? FABLE : { harness: 'codex', model: 'gpt-6.1-sol', effort: null }), args: ['hello'] });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(call.args, [...(tool === 'codex' ? CODEX_CONTRACT : []), 'hello']);
    assert.deepEqual(call.env, tool === 'claude' ? { CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '1' } : {});
  }
});

test('interactive automatic: the adapter comes first and its environment is the command\'s; the operator\'s own model wins', { skip: NO_ZSH }, (t) => {
  const { r, call } = interactive(t, 'claude', { mode: 'automatic' }, { decision: decided(FABLE), args: ['hello'] });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(call.args.slice(0, 4), ['--model', FABLE.model, '--effort', 'high']);
  assert.equal(call.args.at(-1), 'hello');
  assert.match(call.env.ORBIT_ROUTER_ASSIGNMENT, /orbit-route\.\d+\.\d+\.json$/);
  assert.equal(call.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH, '2');
  const own = interactive(t, 'claude', { mode: 'automatic' }, { decision: decided(FABLE), args: ['--model', 'claude-opus-5-5', 'hi'] });
  assert.deepEqual(own.call.args, ['--model', 'claude-opus-5-5', 'hi']);

  const worker = mkdtempSync(path.join(tmpdir(), 'router-worker-')); t.after(() => rmSync(worker, { recursive: true, force: true }));
  const codex = interactive(t, 'codex', { mode: 'automatic', workerHome: worker }, { decision: decided({ harness: 'codex', model: 'gpt-6.1-sol', effort: null }) });
  assert.deepEqual(codex.call.args, ['-m', 'gpt-6.1-sol', ...CODEX_CONTRACT]);
  assert.equal(codex.call.codex_home, worker);
});

test('interactive automatic: a refused decision starts nothing', { skip: NO_ZSH }, (t) => {
  const { r, call } = interactive(t, 'codex', { mode: 'automatic' }, { decision: decided({ harness: 'codex', model: 'gpt-6.1-sol', effort: null }) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /router: worker-home-required/);
  assert.match(r.stderr, /not started: the router refused this launch/);
  assert.equal(call, null);
});

// ── Interactive task sessions as Router parents (a policy keeps their model; children are read-only) ──
import { practicalFixture, fixtureActivation } from './helpers/practical-router.mjs';
import { findSessionParent, readParent } from '../lib/router/children.mjs';
import { readLaunches } from '../lib/router/launch-log.mjs';
import { POLICY_VERSION, PREFERENCES, profileById, profileConfig } from '../lib/router/profiles.mjs';
import { writeActivation } from '../lib/router/activation.mjs';

test('under a policy, an interactive task launch with an activation registers a parent and prints only its variable', (t) => {
  const f = practicalFixture(t), env = { ...f.env }; delete env.ORBIT_ROUTER_PARENT;
  const run = (args, e = env) => { let out = '', err = ''; const rc = main(['claude', f.root, '--site', 'interactive', ...args], { env: e, out: s => { out += s; }, err: s => { err += s; } }); return { rc, out, err }; };
  const r = run(['--task', 'T-FIXTURE']);
  assert.equal(r.rc, 0, r.err);
  assert.match(r.out, /^env=ORBIT_ROUTER_PARENT=.+\.json\n$/, 'no arg= lines: the operator keeps their own model, effort and settings');
  const parent = readParent(r.out.trim().slice('env=ORBIT_ROUTER_PARENT='.length));
  assert.equal(parent.grant.writable, false);
  assert.deepEqual([parent.status, parent.readOnly, parent.owner_pid, parent.choice.harness], ['active', false, null, 'claude']);
  assert.equal(run(['--task', 'T-FIXTURE', '--own-model', '--model', 'claude-opus-5-5']).out.startsWith('env=ORBIT_ROUTER_PARENT='), true, 'an own-model session may delegate too');
  assert.equal(run([]).out, '', 'no task: no parent');
  const away = mkdtempSync(path.join(tmpdir(), 'no-activation-')); t.after(() => rmSync(away, { recursive: true, force: true }));
  assert.equal(run(['--task', 'T-FIXTURE'], { ...env, HOME: away }).out, '', 'no activation: no parent');
});

test('an interactive Claude parent gets the passthrough guard adapter; not with the operator\'s own --settings, nor for Codex', (t) => {
  const f = practicalFixture(t), env = { ...f.env }; delete env.ORBIT_ROUTER_PARENT;
  const assignmentFile = path.join(f.root, 'assignment.json');
  const run = (tool, args) => { let out = ''; main([tool, f.root, '--site', 'interactive', '--task', 'T-FIXTURE', '--assignment-file', assignmentFile, ...args], { env, out: s => { out += s; }, err: () => {} }); return out.trim().split('\n'); };
  const lines = run('claude', []);
  const args = lines.filter(l => l.startsWith('arg=')).map(l => l.slice(4));
  assert.equal(args[0], '--settings');
  assert.ok(!args.includes('--model') && !args.includes('--effort'), 'the operator model and effort are untouched');
  assert.ok(lines.includes(`env=ORBIT_ROUTER_ASSIGNMENT=${assignmentFile}`));
  const parent = lines.find(l => l.startsWith('env=ORBIT_ROUTER_PARENT=')).slice('env=ORBIT_ROUTER_PARENT='.length);
  assert.deepEqual(JSON.parse(readFileSync(assignmentFile, 'utf8')), { status: 'active', passthrough: true, children: { parent } });
  for (const [tool, extra] of [['claude', ['--operator-settings']], ['codex', []]]) {
    const other = run(tool, extra);
    assert.deepEqual(other.filter(l => l.startsWith('arg=')), [], `${tool} ${extra.join(' ')}: no adapter arguments`);
    assert.ok(other.some(l => l.startsWith('env=ORBIT_ROUTER_PARENT=')), 'still a parent for managed children');
  }
});

test('_agent_launch attaches the session as the parent owner, any task type, and revokes the parent when it ends', { skip: NO_ZSH }, (t) => {
  const { r, call, root } = interactiveLaunch(t, 'claude', { mode: 'automatic', policy: POLICY_VERSION }, { args: ['hello'], task: 'BF-FIXTURE a bugfix',
    setup: ({ root, dir }) => fixtureActivation(root, dir, { stubs: false }) });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(call.args.at(-1), 'hello');
  assert.ok(!call.args.includes('--model'), 'the operator model is untouched');
  const dir = path.join(root, '.orbit', 'router', 'parents');
  const files = readdirSync(dir).filter(n => n.endsWith('.json'));
  assert.equal(files.length, 1);
  const parent = readParent(path.join(dir, files[0]));
  assert.equal(parent.status, 'revoked', 'the session ended, so its parent is revoked');
  assert.ok(Number.isInteger(parent.owner_pid) && parent.owner_pid > 0, 'the wrapper attached its shell as the owner');
  const row = readLaunches(root).rows.at(-1);
  assert.deepEqual([row.task, row.outcome, row.reasons], ['BF-FIXTURE', 'kept-default', ['manual-unrouted', 'router-parent']]);
});

// EN-MWYU6DZ9IKXZ: `claude --bg` hands the session to Claude Code's daemon and returns at once. The daemon can host it
// in a process it started earlier, with the launch's flags (the job's respawnFlags) and none of its environment, and
// can stop that process and resume the job in a new one. The stand-in does what `claude --bg` does that matters here:
// it records a job under ~/.claude/jobs with the session id and the flags it was given, and returns.
const BG_SESSION = '0bf1a7c2-0000-4000-8000-00000000b0b0', BG_JOB = '0bf1a7c2';
function backgroundLaunch(t, { args = [], exit = 0, env = {} } = {}) {
  return interactiveLaunch(t, 'claude', { mode: 'automatic', policy: POLICY_VERSION }, { args: ['--bg', ...args, 'hello'], task: 'EN-FIXTURE a feature', env,
    setup: ({ root, dir }) => {
      fixtureActivation(root, dir, { stubs: false });
      writeFileSync(path.join(dir, 'bin', 'claude'), `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), args = process.argv.slice(2);
fs.writeFileSync(${JSON.stringify(path.join(dir, 'call.json'))}, JSON.stringify({ args, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('ORBIT_ROUTER_'))) })); // env-allow: the stand-in harness records the environment it was given
if (${exit}) process.exit(${exit});
const job = path.join(process.env.HOME, '.claude', 'jobs', ${JSON.stringify(BG_JOB)});
fs.mkdirSync(job, { recursive: true });
fs.writeFileSync(path.join(job, 'state.json'), JSON.stringify({ state: 'working', sessionId: ${JSON.stringify(BG_SESSION)}, respawnFlags: args.filter(a => a !== '--bg' && a !== 'hello') }));
console.log('backgrounded · ${BG_JOB} · EN-FIXTURE');
`, { mode: 0o755 });
    } });
}
const parentFiles = root => {
  const dir = path.join(root, '.orbit', 'router', 'parents');
  return existsSync(dir) ? readdirSync(dir).filter(n => n.endsWith('.json') && !n.endsWith('.assignment.json')).map(n => path.join(dir, n)) : [];
};
// A hook from the session's saved flags, run as Claude Code runs it in a daemon-hosted process: the flags, no ORBIT_*.
function savedHook(call, dir, event, session = BG_SESSION) {
  const settings = JSON.parse(call.args[call.args.indexOf('--settings') + 1]), [h] = settings.hooks[event.hook_event_name][0].hooks;
  const r = spawnExited(h.command, h.args, { encoding: 'utf8', env: hermeticEnv({ HOME: dir }),
    input: JSON.stringify({ session_id: session, transcript_path: '/t/s.jsonl', cwd: '/w', ...event }) });
  return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
}

test('a background session is a Router parent for as long as it lives', { skip: NO_ZSH }, (t) => {
  const { r, call, root, dir } = backgroundLaunch(t, { env: { ORBIT_ROUTER_PARENT: '/stale/other-session.json', ORBIT_ROUTER_ASSIGNMENT: '/stale/assignment.json' } });
  assert.equal(r.status, 0, r.stderr);
  // The launching command has returned, and its parent is still there.
  const [file, ...more] = parentFiles(root);
  assert.deepEqual(more, []);
  const parent = readParent(file);
  assert.equal(parent.status, 'active', 'still active after the launching command returned');
  assert.deepEqual([parent.owner_pid, parent.owner_job], [null, { id: BG_JOB, session: BG_SESSION }], 'owned by the job, not the shell that launched it');
  assert.deepEqual(call.env, {}, 'no ORBIT_ROUTER_* reaches the session, not even an inherited one: a daemon-hosted process would not have it');
  assert.ok(!call.args.includes('--model') && !call.args.includes('--effort'), 'the operator keeps their own model and effort');
  // Its guard's hooks carry the assignment, kept beside the record in the main checkout, not in the temp folder.
  const settings = JSON.parse(call.args[call.args.indexOf('--settings') + 1]);
  const named = settings.hooks.PreToolUse[0].hooks[0].args;
  const assignment = named[named.indexOf('--assignment') + 1];
  assert.equal(path.dirname(assignment), path.dirname(file));
  assert.ok(!assignment.startsWith(dir), 'not under TMPDIR');
  assert.deepEqual(Object.keys(settings.hooks).sort(), ['PreToolUse', 'SessionStart', 'SubagentStart', 'SubagentStop']);
  // The session starts in a process that has only those flags: its SessionStart hook offers delegation, and offers it
  // again when the daemon resumes the job in a new process.
  for (const source of ['startup', 'resume']) {
    assert.match(savedHook(call, dir, { hook_event_name: 'SessionStart', source })?.additionalContext ?? '', /background session is a Router parent/, source);
    assert.equal(readParent(file).status, 'active');
  }
  // A fork or copy of the session runs the same hooks under another session id: not the parent's.
  assert.equal(savedHook(call, dir, { hook_event_name: 'SessionStart', source: 'startup' }, 'another-session'), null);
  // An idle or finished job keeps its folder and can be resumed; `claude rm` removes it, ending the session for good.
  rmSync(path.join(dir, '.claude', 'jobs', BG_JOB), { recursive: true });
  assert.equal(findSessionParent(root, BG_SESSION, { env: { HOME: dir } }), null);
  assert.equal(readParent(file).status, 'revoked', 'revoked once its session has ended for good');
  assert.equal(savedHook(call, dir, { hook_event_name: 'SessionStart', source: 'resume' }), null);
  const row = readLaunches(root).rows.at(-1);
  assert.deepEqual([row.task, row.outcome, row.reasons], ['EN-FIXTURE', 'kept-default', ['manual-unrouted', 'router-parent']]);
});

test('a background launch that fails, or whose job cannot be found, leaves no active parent', { skip: NO_ZSH }, (t) => {
  const failed = backgroundLaunch(t, { exit: 1 });
  assert.notEqual(failed.r.status, 0);
  assert.deepEqual(parentFiles(failed.root).map(f => readParent(f).status), ['revoked'], 'a launch that failed is revoked at once');
  // A job folder that does not name this launch's flags is not its job (a Claude Code whose layout changed).
  const { r, root } = interactiveLaunch(t, 'claude', { mode: 'automatic', policy: POLICY_VERSION }, { args: ['--bg', 'hello'], task: 'EN-FIXTURE a feature',
    setup: ({ root: main, dir: home }) => fixtureActivation(main, home, { stubs: false }) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /background-parent-unbound/);
  assert.deepEqual(parentFiles(root).map(f => readParent(f).status), ['revoked']);
});

test("a background launch with the operator's own --settings, or a Codex one, is no parent: nothing could carry its grant", (t) => {
  const f = practicalFixture(t), env = { ...f.env }; delete env.ORBIT_ROUTER_PARENT;
  const before = parentFiles(f.root).length;
  for (const [tool, extra] of [['claude', ['--operator-settings']], ['codex', []]]) {
    let out = '', err = '';
    const rc = main([tool, f.root, '--site', 'interactive', '--task', 'T-FIXTURE', '--background', ...extra], { env, out: s => { out += s; }, err: s => { err += s; } });
    assert.deepEqual([rc, out, err], [0, '', ''], `${tool}: the session starts as the operator configured it, with nothing added`);
    assert.deepEqual(readLaunches(f.root).rows.at(-1).reasons, ['manual-unrouted', 'background-parent-unavailable']);
  }
  assert.equal(parentFiles(f.root).length, before, 'no parent registered');
});

// Resolve the ceiling at the actual CLI boundary, including stderr and the permanent log.
import { fixture as modeFixture } from './helpers/durable-plan-fixture.mjs';
for (const mainMode of ['fixed', 'shadow', 'automatic']) for (const localMode of ['fixed', 'shadow', 'automatic', null]) {
  test(`AC2 launch: main ${mainMode}, worktree ${localMode ?? 'absent'}`, t => {
    const f = modeFixture(t), mainConfig = path.join(f.main, '.orbit/config.json');
    const config = JSON.parse(readFileSync(mainConfig, 'utf8'));
    writeFileSync(mainConfig, JSON.stringify({ ...config, router: { mode: mainMode } }));
    if (localMode) {
      mkdirSync(path.join(f.worktree, '.orbit'), { recursive: true });
      writeFileSync(path.join(f.worktree, '.orbit/config.json'), JSON.stringify({ ...config, router: { mode: localMode } }));
    }
    const decision = path.join(f.root, 'decision.json');
    writeFileSync(decision, JSON.stringify(decided(FABLE)));
    const result = cli(['claude', f.worktree, '--decision', decision, '--task', 'T-CEILING']);
    assert.equal(result.status, 0, result.err);
    const row = JSON.parse(readFileSync(path.join(f.main, '.orbit/router/launches.jsonl'), 'utf8'));
    const modes = ['fixed', 'shadow', 'automatic'], raise = localMode && modes.indexOf(localMode) > modes.indexOf(mainMode);
    assert.equal(row.mode, raise || !localMode ? mainMode : localMode);
    assert.equal(row.mode_source, raise || !localMode ? 'main' : 'worktree:first');
    assert.equal(row.reasons.includes('mode-raise-refused'), Boolean(raise));
    if (raise) {
      assert.match(result.err, new RegExp(`mode-raise-refused.*${localMode}.*${mainMode}`));
      assert.match(row.details.find(x => x.code === 'mode-raise-refused').detail, new RegExp(`requested ${localMode}; main ceiling is ${mainMode}`));
    }
  });
}

test('launch and child build comparisons preserve validated identity', async t => {
  const cases = [
    { name: 'leading tab cannot match a qualified build', qualified: 'fixture', stdout: '\tfixture\n', routed: false },
    { name: 'trailing tab cannot match a qualified build', qualified: 'fixture', stdout: 'fixture\t\n', routed: false },
    ...[' fixture ', 'x'.repeat(4096)].map(build => ({ name: `exact valid identity (${build.length} units)`, qualified: build, stdout: build + '\n', routed: true })),
    ...['fixture\x85', 'fixture\u202e', 'fixture\ud800', 'x'.repeat(4200)].map((build, i) => ({ name: `unsafe matching authority ${i}`, qualified: build, stdout: build + '\n', routed: false })),
    { name: 'spaces do not match an unspaced identity', qualified: 'fixture', stdout: ' fixture \n', routed: false },
    { name: 'failed probe ignores matching stdout', qualified: 'fixture', stdout: 'fixture\n', status: 1, routed: false },
    { name: 'missing executable', qualified: 'fixture', stdout: null, status: null, routed: false },
  ];
  for (const c of cases) await t.test(c.name, () => {
    const r = siteRoute({ config: { router: { mode: 'automatic' } }, fixed: FIXED,
      decision: decided(FABLE), gates: PASS, assignmentFile: '/tmp/fixture-assignment.json',
      activation: { builds: { claude: c.qualified } },
      probe: () => ({ status: Object.hasOwn(c, 'status') ? c.status : 0, stdout: c.stdout }) });
    assert.equal(r.routed, c.routed);
    if (c.routed) assert.deepEqual(r.executed, FABLE);
    else assert.deepEqual([r.executed, r.args, r.env, r.assignment], [FIXED, [], {}, null]);
  });
});

test('build drift or a missing executable restores the original fixed launch before paid or cross-harness admission', () => {
  for (const choice of [FABLE, { harness: 'codex', provider: 'openai', model: 'gpt-6.1-sol', effort: 'low' }]) {
    for (const observed of [{ status: 0, stdout: 'changed' }, { status: null, stdout: null }]) {
      const r = siteRoute({ config: { router: { mode: 'automatic' } }, fixed: FIXED, launchHarness: choice.harness,
        decision: decided(choice), gates: PASS, activation: { builds: { [choice.harness]: 'qualified' } }, probe: () => observed });
      assert.deepEqual([r.executed, r.args, r.env, r.assignment, r.refused], [FIXED, [], {}, null, false]);
      assert.match(r.reasons[0].detail, new RegExp(choice.harness + ' qualified qualified, observed ' + (observed.stdout || 'unknown')));
    }
  }
});


const beam = profileConfig(profileById('beam-low'));
const fixedMirrorArgs = ['--no-update', '--api', 'reflection', '--model', 'Beam-1.0-501B-A23B', '--approval-mode', 'auto'];
const mirrorArgs = mode => [...fixedMirrorArgs, ...(mode === 'automatic' ? ['--reasoning-effort', 'low'] : []), 'exec', '-'];

// Capture model invocations only. A failed version probe still leaves an executable
// on PATH, so an erroneous fallback to fixed is observable in the refusal cases.
function stubMirror(file, callFile, build) {
  writeFileSync(file, `#!/usr/bin/env node
if (process.argv[2] === '--version') {
  const build = ${JSON.stringify(build)};
  if (!build) process.exit(1);
  console.log(build);
} else {
  const fs = require('node:fs');
  fs.readFileSync(0);
  fs.writeFileSync(${JSON.stringify(callFile)}, JSON.stringify({args: process.argv.slice(2)}));
  console.error('mirror: session ${MIRROR_SESSION}');
  console.log('fixture answer');
}
`, { mode: 0o755 });
}

function assertMirrorLaunch(root, site, mode) {
  const row = readLaunches(root).rows.find(r => r.site === site);
  if (mode === 'shadow') {
    assert.deepEqual(row.shadow.recommended, beam);
    assert.equal(row.shadow.disagrees, site !== 'batch');
    assert.equal(row.executed.effort, site === 'batch' ? beam.effort : null);
  } else if (mode === 'automatic') {
    assert.deepEqual(row.executed, beam);
    assert.equal(row.outcome, 'routed');
  }
}

for (const [mode, build] of [
  ['fixed', MIRROR_VERSION], ['shadow', MIRROR_VERSION], ['automatic', MIRROR_VERSION],
  ['automatic', 'mirror 0.1.2'], ['automatic', null],
  ['automatic', '\t' + MIRROR_VERSION], ['automatic', MIRROR_VERSION + '\t'],
]) {
  const refused = mode === 'automatic' && build !== MIRROR_VERSION;
  const scenario = `${mode}, ${build ?? 'unobservable version'}`;
  test(`BATCH unrestricted Mirror launch: ${scenario}`, async t => {
    const f = providerLaunch(t, 'mirror', 'complete', {
      engine: { provider: 'mirror', model: beam.model, model_provider: 'reflection', reasoning_effort: beam.effort },
      config: { router: { mode, policy: POLICY_VERSION } },
      setup({ root, home }) {
        const { record, env } = fixtureActivation(root, home, { stubs: false, publish: false });
        record.builds.mirror = MIRROR_VERSION;
        // A taskless pool has unknown consequence. Give just this synthetic pool
        // independent qualification so its real snapshot decision reaches the launch site.
        const q = record.grants.qualifications.find(q => q.model === beam.model);
        Object.assign(q, { consequence: 'high', authority: 'evidence', reference: 'fixture:pool' });
        writeActivation(root, { ready: true, record }, { env });
        if (refused) stubMirror(path.join(home, 'bin/mirror'), path.join(home, 'argv.json'), build);
      },
    });
    if (refused) {
      assert.equal(f.launched.status, 1, f.launched.stderr);
      assert.match(f.launched.stderr, /router: build-unqualified/);
      assert.equal(f.argv, null);
      assert.equal(readLog(f.dir).some(e => e.event === 'agent-launched'), false);
      return;
    }
    assert.equal(f.launched.status, 0, f.launched.stderr);
    await waitExit(f.pid);
    assert.deepEqual(f.argv.args, [...fixedMirrorArgs, '--reasoning-effort', beam.effort, 'exec', '-']);
    assertMirrorLaunch(f.root, 'batch', mode);
  });

  test(`headless unrestricted Mirror launch: ${scenario}`, async t => {
    const { root, dir } = project(t, { mode, policy: POLICY_VERSION });
    const { record, env } = fixtureActivation(root, dir, { publish: false });
    record.builds.mirror = MIRROR_VERSION;
    writeActivation(root, { ready: true, record }, { env });
    const call = path.join(dir, 'call.json'), state = path.join(dir, 'state'), decision = path.join(dir, 'decision.json');
    stubMirror(path.join(dir, 'bin/mirror'), call, build);
    mkdirSync(path.join(dir, '.mirror'));
    writeFileSync(path.join(dir, '.mirror/config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [root] }));
    writeFileSync(path.join(root, 'backlog/t-fixture.md'), '---\nacceptance_criteria: [{ id: AC1, covers: suite-green, text: CI passes }]\n---\n');
    writeFileSync(decision, JSON.stringify(decided(beam)));
    const result = spawnExited(process.execPath, [path.join(ROOT, 'ops/dispatch_headless.mjs'), 'launch',
      '--task', 'T-FIXTURE', '--provider', 'mirror', '--dir', root, '--state', state,
      '--router-decision', decision, '--', '--approval-mode', 'auto'],
    { cwd: root, env, input: 'fixture brief', encoding: 'utf8', timeout: 30_000 });
    if (refused) {
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /router: build-unqualified/);
      assert.equal(existsSync(call), false);
      const dispatch = path.join(state, 'dispatch');
      assert.deepEqual(existsSync(dispatch) ? readdirSync(dispatch) : [], []);
      return;
    }
    assert.equal(result.status, 0, result.stderr);
    await waitExit(Number(/pid=(\d+)/.exec(result.stdout)[1]));
    assert.deepEqual(JSON.parse(readFileSync(call)).args, mirrorArgs(mode));
    assertMirrorLaunch(root, 'headless', mode);
  });
}

// ---- An agy that is not the checked release (BF-MX5U4B3IMOU9) -------------------------------------------------------
// The launch ledger, 2026-11-30 to 2026-12-02: 13 headless launches chose a Gemini leader (neon-sub-xhigh on complex
// work) over an activation whose recorded agy was not AGY_CHECKED.version, then ran fixed with
// antigravity-build-unqualified, so no Gemini profile ran and nothing else the ladder held did either. Readiness now
// asks the adapter's release question, so selection passes over those profiles; the launch-time check stays the last guard.
import { practicalInput } from '../lib/router/practical.mjs';
import { route } from '../lib/router/controller.mjs';
import { activationGates, readActivation } from '../lib/router/activation.mjs';
import { AGY_CHECKED } from '../lib/antigravity-adapter.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';

const UNCHECKED_AGY = '1.5.19';
const COMPLEX = { id: 'T-FIXTURE', title: 'Implement a complex change', status: 'TODO', owner: 'agent', depends_on: [], spec: { complexity: 'complex', effects: { writes: ['lib/fixture.mjs'] } },
  acceptance_criteria: [{ id: 'AC1', text: 'The change holds', check: { command: 'node --test tests/fixture.test.mjs', expected_exit: 0 } }] };

/** A current activation holding both Google providers on agy 1.5.19, recorded and installed alike, with yolo on. */
function uncheckedAgy(t) {
  const { root, dir } = project(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env } = fixtureActivation(root, dir, { google: true, googleSub: true, agy: UNCHECKED_AGY });
  const yolo = switchFile(env);
  mkdirSync(path.dirname(yolo), { recursive: true });
  writeFileSync(yolo, JSON.stringify({ [root]: { since: '2026-11-30' } }));
  // The operator's own Codex is signed in, so the fixed configuration could run had the Router kept it.
  mkdirSync(path.join(dir, '.codex'));
  writeFileSync(path.join(dir, '.codex/auth.json'), JSON.stringify({ tokens: { account_id: 'fixture-only' } }));
  writeFileSync(path.join(root, 'backlog/t-fixture.md'), '---\nacceptance_criteria: [{ id: AC1, covers: suite-green, text: CI passes }]\n---\n');
  return { root, dir, env, activation: readActivation(root, { env }) };
}
/** The Router's selection for complex headless work under yolo, as `orbit router request` and `plan route` make it. */
function selectComplex({ root, env }, narrow = c => c) {
  const request = { task: COMPLEX, caller: { authorized: true }, boundary: 'headless', role: 'implement', declared: {},
    requires: { tools: ['read', 'shell', 'edit'], permissions: ['unrestricted-write'] } };
  const input = practicalInput({ request, ctx: { holds: [], qualifications: [], availability: { claude: 'available', codex: 'available', mirror: 'available', antigravity: 'available' } }, sources: {} },
    { main: root, task: COMPLEX, env, advice: false, context: { complexity: 'complex', gitWorktree: true } });
  input.ctx.candidates = input.ctx.candidates.filter(narrow);
  return route(input.request, input.ctx);
}
const notChecked = new RegExp(`agy ${UNCHECKED_AGY.replaceAll('.', '\\.')} is not the release the Antigravity adapter was checked on \\(${AGY_CHECKED.version.replaceAll('.', '\\.')}\\)`);

test('R1: a headless launch of complex work on an unchecked agy routes past neon-sub-xhigh to opus-high instead of keeping the default', async t => {
  const f = uncheckedAgy(t), state = path.join(f.dir, 'state'), decision = path.join(f.dir, 'decision.json');
  assert.equal(PREFERENCES.complex[0], 'neon-sub-xhigh', 'the complex ladder is led by neon-sub-xhigh');
  const selected = selectComplex(f);
  assert.equal(selected.characterization?.classification ?? selected.policy?.classification, 'complex');
  writeFileSync(decision, JSON.stringify(selected));
  // "Let Orbit decide" under yolo: Codex is what runs when no decision applies.
  const r = spawnExited(process.execPath, [path.join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', 'T-FIXTURE', '--provider', 'codex',
    '--router-harness', '--dir', f.root, '--state', state, '--router-decision', decision, '--', '--dangerously-bypass-approvals-and-sandbox'],
  { cwd: f.root, env: f.env, input: 'fixture brief', encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  await waitExit(Number(/pid=(\d+)/.exec(r.stdout)[1]));
  const row = readLaunches(f.root).rows.find(x => x.site === 'headless');
  assert.deepEqual([row.outcome, row.executed], ['routed', profileConfig(profileById('opus-high'))], JSON.stringify(row));
  assert.doesNotMatch(r.stderr, /antigravity-build-unqualified|Running fixed/);
  // The next eligible profile of the complex ladder, and the leader passed over with the build named.
  assert.equal(PREFERENCES.complex[1], 'opus-high');
  const leader = selected.excluded.find(x => x.config.profile === 'neon-sub-xhigh');
  assert.ok(leader.reasons.some(x => x.code === 'profile-unavailable' && notChecked.test(x.detail)), JSON.stringify(leader.reasons));
});

test('R1 failure mode: with no other eligible profile the launch refuses naming the agy build, and a decision that still names Gemini runs fixed saying so', t => {
  const f = uncheckedAgy(t);
  // Only Gemini in the class, as a launch on the Antigravity harness asks: nothing is eligible, and the refusal names the build.
  const gemini = selectComplex(f, c => c.harness === 'antigravity');
  assert.equal(gemini.choice ?? null, null);
  const held = siteRoute({ config: { router: { mode: 'automatic', policy: POLICY_VERSION } }, fixed: { harness: 'antigravity', model: null, effort: null },
    decision: gemini, gates: activationGates(f.root, 'antigravity', f.activation), writable: true, activation: f.activation, env: f.env });
  assert.deepEqual([held.refused, held.routed, held.executed], [true, false, null]);
  const named = held.reasons.find(x => x.code === 'antigravity-build-unqualified');
  assert.ok(named && notChecked.test(named.detail), JSON.stringify(held.reasons));
  // The launch-time check is still the last guard: a decision recorded before readiness asked still names the
  // Gemini leader, and under "Let Orbit decide" it runs the fixed configuration with the build in its reason.
  const stale = { outcome: 'selected', choice: profileConfig(profileById('neon-sub-xhigh')), reasons: [] };
  const fixed = { harness: 'codex', model: null, effort: null };
  const kept = siteRoute({ config: { router: { mode: 'automatic', policy: POLICY_VERSION } }, fixed, launchHarness: 'antigravity',
    decision: stale, gates: activationGates(f.root, 'antigravity', f.activation), writable: true, activation: f.activation, env: f.env });
  assert.deepEqual([kept.refused, kept.routed, kept.executed], [false, false, fixed]);
  assert.deepEqual(codes(kept), ['antigravity-build-unqualified']);
  assert.match(kept.reasons[0].detail, new RegExp(`observed ${UNCHECKED_AGY.replaceAll('.', '\\.')}\\. Running fixed`));
});
