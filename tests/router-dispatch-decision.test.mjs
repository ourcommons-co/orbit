// T-MW1QPLHR3EW7: decisions at real dispatch boundaries. Only external commands/harnesses are stubs.
import { readLaunches } from '../lib/router/launch-log.mjs';
import { chainEnv } from './helpers/chain-project.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fixture, withoutLedgerCommand } from './helpers/router-request-fixture.mjs';
import { refreshLedger } from '../lib/router/report-cache.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { NO_ZSH, interactiveLaunch } from './helpers/router-site.mjs';
import { fixtureActivation, headlessParentFixture } from './helpers/practical-router.mjs';
import { dispatchHarness, INPUT_WAIT_MS } from '../lib/router/dispatch.mjs';
import { fixture as planFixture } from './helpers/durable-plan-fixture.mjs';
void chainEnv;
const ROOT = resolve('.');
const PASS = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01' }]));
const choice = { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high' };
const chosen = (harness = 'claude') => ({ outcome: 'selected', choice: harness === 'claude' ? choice : { harness, model: 'gpt-6.1-sol', effort: 'medium' }, reasons: [] });
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const log = root => readLaunches(root).rows.at(-1);

test('plan route missing --input names the absent file without output or durable state', t => {
  const f = planFixture(t), input = 'missing-route-contract.json', output = join(f.worktree, 'decision.json');
  const before = readdirSync(f.home, { recursive: true });
  const r = f.cli(['route', '--step', 'build', '--binding', 'task:T-MISSING', '--input', input, '--out', output]);
  assert.equal(r.status, 2, r.stderr);
  assert.equal(r.stdout, '');
  assert.equal(existsSync(output), false);
  assert.deepEqual(readdirSync(f.home, { recursive: true }), before);
  assert.ok(r.stderr.includes(input), r.stderr);
  assert.match(r.stderr, /--input: missing file/);
});

function orbitStub(home, { fail = null, decision = chosen() } = {}) {
  const bin = join(home, 'bin'); mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'orbit'), `#!/usr/bin/env node
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), flag = name => args[args.indexOf(name) + 1];
fs.appendFileSync(${JSON.stringify(join(home, 'commands.jsonl'))}, JSON.stringify({ args, cwd: process.cwd() }) + '\\n');
if (${JSON.stringify(fail)} === args[1]) { console.error(args[1] + ' fixture failure'); process.exit(2); }
if (${JSON.stringify(fail)} === 'timeout' && args[1] === 'request') { setInterval(() => {}, 1000); }
else if (args[1] === 'request') fs.writeFileSync(flag('--out'), JSON.stringify({ request: { task: { id: args[2] } }, writer: JSON.parse(fs.readFileSync(flag('--dispatch'))).writer }));
else if (args[1] === 'route') {
  if (${JSON.stringify(fail)} === 'decision-write') fs.mkdirSync(flag('--out'));
  else fs.writeFileSync(flag('--out'), JSON.stringify(${JSON.stringify(decision)}));
}
else { console.error('unexpected command'); process.exit(2); }
`, { mode: 0o755 });
  return bin;
}
const commands = home => {
  try { return readFileSync(join(home, 'commands.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
};
const waitFile = async (file, tries = 200) => { for (let i = 0; i < tries && !existsSync(file); i++) await new Promise(r => setTimeout(r, 25)); assert.ok(existsSync(file), file); };
// A bounded profile's monitor verifies the work after exit.json and may start one successor run (completeWorker in
// ops/dispatch_headless.mjs). R3: every run under the state root has ended and its monitor has exited before the
// fixture folder goes.
async function settled(root) {
  const done = new Set();
  for (let runs; (runs = readdirSync(root).filter(name => !done.has(name) && existsSync(join(root, name, 'run.json')))).length;) {
    for (const name of runs) {
      await waitFile(join(root, name, 'exit.json'), 1200);
      await waitExit(json(join(root, name, 'run.json')).pid);
      done.add(name);
    }
  }
}

// The task and its dependency are immutable during this launch. Prepare their real CLI replies
// before dispatch so starting the fixture's backlog CLI twice does not consume the request budget.
function prepareCachedRows(f) {
  for (const id of [f.id, f.dep]) {
    const result = f.cli(['show', id, '--json']);
    assert.equal(result.status, 0, result.stderr);
    writeFileSync(join(f.env.HOME, id + '.json'), result.stdout);
  }
  const shim = join(f.main, 'bin/backlog');
  writeFileSync(shim, `#!/bin/sh
case "$*" in
  "show ${f.id} --json"|"show ${f.dep} --json") exec cat "$HOME/$2.json" ;;
esac
${readFileSync(shim, 'utf8')}`);
}

// `open` is the chooser's "Let Orbit decide" (--router-harness); without it --provider claude is pinned. `refused` returns
// the refused launch instead of waiting for a run.
async function headless(t, mode, { fail = null, provider = 'claude', harness = 'claude', gates = PASS, real = false, flags = [], cached = true, noLedgerCommand = false, open = false, refused = false, parentActivation, f = fixture(t) } = {}) {
  const home = f.env.HOME, config = join(f.main, '.orbit/config.json');
  const practical = parentActivation === undefined ? null : headlessParentFixture(f, parentActivation);
  writeFileSync(config, JSON.stringify({ ...json(config), router: { mode, workerHome: join(home, 'worker'), ...(practical && { policy: practical.record.policy }) } }));
  if (noLedgerCommand) withoutLedgerCommand(f.main);
  if (real && cached) prepareCachedRows(f);
  f.git('-C', f.main, 'add', '-A'); f.git('-C', f.main, 'commit', '-qm', 'routing fixture');
  const wt = join(f.base, 'task'); f.git('-C', f.main, 'worktree', 'add', '-q', '-b', 'feat/route', wt);
  const bin = real ? join(home, 'bin') : orbitStub(home, { fail, decision: practical?.decision ?? chosen(harness) }); mkdirSync(bin, { recursive: true });
  for (const p of ['claude', 'codex']) writeFileSync(join(bin, p), `#!/usr/bin/env node
if (process.argv[2] === '--version') { console.log(${JSON.stringify(practical?.record.builds[p] ?? 'fixture')}); process.exit(0); }
require('fs').writeFileSync(${JSON.stringify(join(home, 'call.json'))}, JSON.stringify({ provider: ${JSON.stringify(p)}, args: process.argv.slice(2), cwd: process.cwd() }));
`, { mode: 0o755 });
  const gateFile = join(home, 'gates.json'); writeFileSync(gateFile, JSON.stringify(gates));
  if (real && cached === 'refresh') refreshLedger(f.main, { env: f.env });
  else if (real && cached) writeFileSync(join(f.stores, 'ledger-rows.json'), JSON.stringify({ v: 1, head: f.git('-C', f.main, 'rev-parse', 'HEAD'), as_of: new Date().toISOString(), rows: [] }));
  const env = { ...f.env, ...practical?.env, PATH: `${bin}${delimiter}${join(ROOT, 'bin')}${delimiter}${f.env.PATH}` }; // path-allow: child dispatch uses fixture orbit/provider commands and the real git/node
  const r = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', f.id, '--provider', provider, '--dir', wt, '--state', join(home, 'state'), '--router-gates', gateFile, ...(open ? ['--router-harness'] : []), '--', ...flags], { cwd: wt, env, input: 'fixture brief', encoding: 'utf8', timeout: 15000 });
  if (refused) return { ...f, home, wt, r, call: existsSync(join(home, 'call.json')) ? json(join(home, 'call.json')) : null, row: log(f.main), calls: commands(home) };
  assert.equal(r.status, 0, r.stderr);
  const runDir = /log=(.+)/.exec(r.stdout)?.[1]; assert.ok(runDir, r.stdout);
  await waitFile(join(runDir, 'exit.json'));
  if (practical) await settled(dirname(runDir));
  if (real && !cached) await waitFile(join(f.stores, 'ledger-rows.json'));
  assert.equal(json(join(runDir, 'exit.json')).code, 0);
  return { ...f, home, wt, r, call: json(join(home, 'call.json')), row: log(f.main), calls: commands(home), runDir, run: json(join(runDir, 'run.json')) };
}

async function routedParentLaunch(t, parentActivation) {
  const f = await headless(t, 'automatic', { parentActivation });
  const run = json(join(f.runDir, 'run.json'));
  const brief = readFileSync(join(f.runDir, 'brief.md'), 'utf8');
  const parentFile = join(f.stores, 'parents', run.launch.id + '.json');
  assert.equal(f.row.outcome, 'routed', f.r.stderr);
  assert.equal(f.row.chosen.profile, 'opus-high');
  assert.equal(f.call.args.at(-1), brief);
  return { run, brief, parentFile };
}

test('routed headless parent has the monitor as owner and receives the delegation section', async t => {
  const { run, brief, parentFile } = await routedParentLaunch(t, true);
  assert.equal(run.router_parent, parentFile);
  const parent = json(run.router_parent);
  assert.ok(Number.isInteger(run.pid) && run.pid > 0);
  assert.equal(parent.owner_pid, run.pid);
  assert.ok(parent.owner_start);
  const [original, ...sections] = brief.split('\n## ');
  assert.equal(original, 'fixture brief');
  assert.equal(sections.length, 1);
  assert.match(sections[0], /^Delegating read-only sub-work\n/);
  assert.match(sections[0], /`orbit router child run --input child\.json`/);
});

test('routed headless launch without activation registers no parent and delivers the original brief', async t => {
  const { run, brief, parentFile } = await routedParentLaunch(t, false);
  assert.equal(Object.hasOwn(run, 'router_parent'), false);
  assert.equal(existsSync(parentFile), false);
  assert.equal(brief, 'fixture brief');
});

for (const mode of ['fixed', 'shadow', 'automatic']) test(`AC1 headless ${mode}: builds only when enabled and hands the decision to the launcher`, async t => {
  const f = await headless(t, mode);
  assert.deepEqual(f.calls.map(c => c.args.slice(0, 2)), mode === 'fixed' ? [] : [['router', 'request'], ['plan', 'route']]);
  for (const c of f.calls) assert.equal(c.cwd, f.wt);
  if (mode !== 'fixed') {
    const req = f.calls[0].args;
    assert.ok(req.includes('--ledger-cached') && req.includes('--dispatch') && req.includes('--role'));
    assert.equal(req[req.indexOf('--harness') + 1], 'claude', 'a named provider is pinned: the Router is asked within it');
    assert.deepEqual(f.row.chosen, choice);
  }
  assert.equal(f.call.args.includes('--model'), mode === 'automatic');
  if (mode !== 'automatic') assert.deepEqual(f.call.args.map((a, i) => i === 5 ? '<session>' : a),
    ['-p', '--output-format', 'stream-json', '--verbose', '--session-id', '<session>', 'fixture brief']);
  assert.equal(f.row.outcome, { fixed: 'fixed', shadow: 'shadowed', automatic: 'routed' }[mode]);
});

for (const fail of ['request', 'route', 'timeout']) test(`AC1 headless ${fail} failure: fixed launch and logged no-decision detail`, async t => {
  const start = Date.now(), f = await headless(t, 'automatic', { fail });
  assert.ok(!f.call.args.includes('--model'));
  assert.deepEqual(f.row.reasons, ['no-decision']);
  assert.match(f.row.details[0].detail, fail === 'timeout' ? /input pending/ : new RegExp(`${fail} fixture failure`));
  assert.match(f.r.stderr, /no-decision/);
  if (fail === 'timeout') { assert.equal(INPUT_WAIT_MS, 5000); t.diagnostic(`fixture setup and bounded launch: ${Date.now() - start} ms`); }
});

test('AC1 headless, Let Orbit decide: switches to the chosen harness and carries automatic exceptions into the launch log', async t => {
  const gates = { ...PASS, G2: { verdict: 'excepted', seat: 'operator', reference: 'fixture grant', surface: 'codex', expires_at: '2099-01-01' } };
  const f = await headless(t, 'automatic', { harness: 'codex', gates, open: true });
  assert.ok(!f.calls[0].args.includes('--harness'), 'the request is not limited to the fallback provider');
  assert.equal(f.call.provider, 'codex');
  assert.equal(f.call.args[f.call.args.indexOf('-m') + 1], 'gpt-6.1-sol');
  assert.deepEqual(f.row.excepted, ['G2']);
  assert.equal(f.row.fixed.harness, 'claude');
});

// T-MWAIWJYTWT4N: the stub Router answers Codex whatever it is asked, as a decision handed in for another harness would.
test('headless --provider is pinned: a decision for another harness refuses with its reason and starts neither harness', async t => {
  const f = await headless(t, 'automatic', { harness: 'codex', refused: true });
  assert.equal(f.r.status, 1, f.r.stderr);
  assert.match(f.r.stderr, /router: site-harness: the decision chose codex.* but this site launches claude/);
  assert.match(f.r.stderr, /dispatch: route refused: site-harness/);
  assert.equal(f.r.stdout, '');
  assert.equal(f.call, null);
  assert.deepEqual([f.row.outcome, f.row.reasons, f.row.fixed.harness], ['refused', ['site-harness'], 'claude']);
});

function assertShadowIncumbent(f) {
  assert.ok(f.row.chosen, JSON.stringify(f.row) + f.r.stderr);
  assert.equal(f.row.chosen.model, 'claude-opus-5-5[1m]');
  assert.equal(f.row.outcome, 'shadowed');
  assert.equal(f.row.mode_source, 'worktree:feat/route');
  assert.ok(!f.call.args.includes('--model'));
}

test('real cached request → plan route → headless launch records the incumbent and its mode source', async t => {
  assertShadowIncumbent(await headless(t, 'shadow', { real: true }));
});

test('cached dispatch fixture tolerates delayed setup', async t => {
  const f = fixture(t), shim = join(f.main, 'bin/backlog');
  writeFileSync(shim, `#!/bin/sh
if [ "$1" = show ] && [ "$2" = "${f.id}" ]; then
  # clock-allow: this fixture read deliberately consumes a full dispatch budget
  sleep ${INPUT_WAIT_MS / 1000}
  touch "$HOME/slow-show-complete"
fi
${readFileSync(shim, 'utf8')}`);
  assertShadowIncumbent(await headless(t, 'shadow', { real: true, f }));
  assert.ok(existsSync(join(f.env.HOME, 'slow-show-complete')));
});

test('harness selection respects gates and shadow', () => {
  const context = { mode: 'automatic', main: '/unused' };
  assert.equal(dispatchHarness(context, 'claude', chosen('codex'), PASS), 'codex');
  assert.equal(dispatchHarness(context, 'claude', chosen('codex'), {}), 'claude');
  assert.equal(dispatchHarness({ ...context, mode: 'shadow' }, 'claude', chosen('codex'), PASS), 'claude');
});

for (const mode of ['fixed', 'shadow', 'automatic']) test(`AC1 bare interactive ${mode}: task request is limited to the launch harness`, { skip: NO_ZSH }, t => {
  const f = interactiveLaunch(t, 'claude', { mode }, { task: 'T-AAAAAAAAAAAA', gates: PASS,
    setup: ({ dir }) => orbitStub(dir) });
  assert.equal(f.r.status, 0, f.r.stderr);
  const calls = commands(f.dir);
  assert.deepEqual(calls.map(c => c.args.slice(0, 2)), mode === 'fixed' ? [] : [['router', 'request'], ['plan', 'route']]);
  if (calls.length) assert.equal(calls[0].args[calls[0].args.indexOf('--harness') + 1], 'claude');
  assert.equal(f.call.args.includes('--model'), mode === 'automatic');
});

for (const mode of ['fixed', 'shadow', 'automatic']) test(`AC1 BATCH ${mode}: unit writes its decision before the stub harness launches`, async t => {
  const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode } }, task: 'T-AAAAAAAAAAAA',
    setup: ({ home, dir, env }) => {
      orbitStub(home);
      // Keep the fixture binary first when the launcher ensures Orbit's bin is also on PATH.
      env.PATH = `${env.PATH}${delimiter}${join(ROOT, 'bin')}`; // path-allow: preserve fixture provider and orbit stubs
      writeFileSync(join(dir, 'router-gates.json'), JSON.stringify(PASS));
    } });
  await waitExit(f.pid);
  const calls = commands(f.home);
  if (mode === 'fixed') {
    assert.deepEqual(calls, []);
    assert.equal(existsSync(join(f.dir, 'router-decision.json')), false);
    assert.equal(f.argv.cwd, f.root);
    assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], 'claude-opus-5-5[1m]');
    return;
  }
  assert.ok(calls.length, JSON.stringify(json(join(f.dir, 'router-decision.json'))) + f.launched.stderr);
  const request = calls[0].args;
  assert.deepEqual(calls.map(c => c.args.slice(0, 2)), [['router', 'request'], ['plan', 'route']]);
  assert.equal(request[request.indexOf('--boundary') + 1], 'batch-plan');
  assert.equal(calls[0].cwd, join(f.root, '.worktrees/dry-unit-1'));
  assert.equal(f.argv.cwd, calls[0].cwd);
  assert.equal(request[request.indexOf('--harness') + 1], 'claude');
  assert.equal(request[request.indexOf('--session') + 1], 'batch:provider-run');
  assert.deepEqual(json(join(f.dir, 'router-decision.json')).choice, choice);
  assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], mode === 'automatic' ? choice.model : 'claude-opus-5-5[1m]');
});

test('AC1 BACKLOG task and dispatch key share the builder after the worktree cut; routed background launches use the resolver', () => {
  const source = readFileSync(join(ROOT, 'ops/agents.zsh'), 'utf8');
  assert.match(source, /task\(\)[\s\S]*?_task_pick "\$@"/);
  assert.match(source, /_task_route_dispatch "\$engine"/);
  assert.match(source, /routed=\$\(node "\$ORBIT_HOME\/lib\/router\/dispatch.mjs" "\$dir" "\$id" "\$provider"\)/);
  assert.match(source, /ORBIT_ROUTER_DECISION="\$decision" _task_claude_bg "\$act" "\$dir"/);
  assert.match(source, /ORBIT_ROUTER_DECISION=\$\{\(q\)decision\} codex/);
  assert.match(readFileSync(join(ROOT, 'ops/backlog.zsh'), 'utf8'), /_task_pick/);
});

test('BATCH request failure replaces the previous unit decision and logs fixed fallback', async t => {
  const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode: 'automatic' } }, task: 'T-AAAAAAAAAAAA',
    setup: ({ home, dir, env }) => {
      orbitStub(home, { fail: 'request' });
      env.PATH = `${env.PATH}${delimiter}${join(ROOT, 'bin')}`; // path-allow: preserve fixture provider and orbit stubs
      writeFileSync(join(dir, 'router-decision.json'), JSON.stringify(chosen()));
      writeFileSync(join(dir, 'router-gates.json'), JSON.stringify(PASS));
    } });
  await waitExit(f.pid);
  assert.equal(json(join(f.dir, 'router-decision.json')).outcome, 'unavailable');
  assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], 'claude-opus-5-5[1m]');
  assert.deepEqual(log(f.root).reasons, ['no-decision']);
  assert.match(log(f.root).details[0].detail, /request fixture failure/);
});

function backlogLaunch(t, harness, policy, outcome, continuing = false) {
  const f = fixture(t), home = f.env.HOME, bin = orbitStub(home, { decision: chosen(harness) });
  const config = join(f.main, '.orbit/config.json');
  writeFileSync(config, JSON.stringify({ ...json(config), router: { mode: 'automatic', ...(policy ? { policy: 'fixture' } : {}), workerHome: join(home, 'worker') } }));
  f.git('-C', f.main, 'add', '-A'); f.git('-C', f.main, 'commit', '-qm', 'routing fixture');
  const wt = join(f.base, 'task'); f.git('-C', f.main, 'worktree', 'add', '-q', '-b', 'feat/route', wt);
  for (const provider of ['claude', 'codex']) writeFileSync(join(bin, provider), `#!/usr/bin/env node
if (process.argv[2] === 'agents') {
  console.log(JSON.stringify([{kind: 'background', state: 'done', id: 'job', sessionId: 'conversation', cwd: ${JSON.stringify(wt)}}]));
  process.exit(0);
}
require('fs').appendFileSync(${JSON.stringify(join(home, 'backlog-calls.jsonl'))}, JSON.stringify({ provider: ${JSON.stringify(provider)}, args: process.argv.slice(2), cwd: process.cwd() }) + '\\n');
`, { mode: 0o755 });
  if (outcome === 'failure') writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const heldLock = `orbit:launch=${Date.now()}`;
  if (outcome === 'held') f.git('-C', f.main, 'worktree', 'lock', '--reason', heldLock, wt);
  const gates = join(home, 'gates.json'); writeFileSync(gates, JSON.stringify(PASS));
  const stubs = ['_task_pack', '_agent_guard', '_agent_term', '_agent_tab_record', '_agent_tint', '_agent_retitle', '_tab_watch', '_agent_ops_hint', '_plan_companion', '_yolo_flags', '_task_program_handoff', 'ops_result']
    .map(s => `${s}() { return 0; }`).join('\n');
  const body = `source ${JSON.stringify(join(ROOT, 'ops/agents.zsh'))}
${stubs}
_brief() { print 'fixture brief'; }
_task_label() { print ${JSON.stringify(f.id)}; }
_codex_tab() { (cd "$1" && eval "$3"); }
run_fixture() {
  local act=${continuing ? 'continue' : 'dispatch'}
  local ORBIT_MAIN=${JSON.stringify(f.main)} ORBIT_BASE=${JSON.stringify(f.config.branches.base)} dir=${JSON.stringify(wt)} id=${JSON.stringify(f.id)} title=fixture ebr=fixture fresh=1 inside=1 launch=${JSON.stringify(wt)} outside_program=''
  _task_route_dispatch claude
}
run_fixture`;
  const r = spawnExited('zsh', ['-f', '-c', body], { cwd: f.main, env: { ...f.env, ORBIT_HOME: ROOT, ORBIT_ROUTER_GATES: gates, PATH: `${bin}${delimiter}${f.env.PATH}` }, encoding: 'utf8', timeout: 15000 }); // path-allow: zsh/git/node and fixture providers
  const trees = f.git('-C', f.main, 'worktree', 'list', '--porcelain');
  if (outcome !== 'success') {
    assert.equal(r.status, 2, r.stderr);
    assert.equal(existsSync(join(home, 'backlog-calls.jsonl')), false);
    if (outcome === 'held') {
      assert.match(r.stderr, /is being launched into/);
      assert.ok(trees.includes(`locked ${heldLock}`), 'the other launcher retains its reservation');
    } else assert.doesNotMatch(trees, /locked/, 'failed launch releases its reservation for retry');
    return;
  }
  assert.equal(r.status, 0, r.stderr);
  assert.match(trees, new RegExp(`locked orbit:${harness === 'claude' ? 'launch=' : 'session=codex:'}`));
  const calls = readFileSync(join(home, 'backlog-calls.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(calls.length, 1, 'one launch into the reserved worktree');
  const [call] = calls;
  assert.equal(call.provider, harness);
  assert.equal(call.cwd, wt);
  assert.equal(call.args.includes(chosen(harness).choice.model), !policy);
  if (!policy) assert.deepEqual(log(f.main).chosen, chosen(harness).choice);
  else assert.deepEqual([log(f.main).outcome, log(f.main).reasons], ['kept-default', ['manual-unrouted']], 'a policy keeps the row on its fixed launch and says why');
  if (continuing) {
    const bg = call.args.indexOf('--bg');
    assert.deepEqual(call.args.slice(bg, bg + 3), ['--bg', '--resume', 'conversation']);
    assert.equal(call.args.at(-1), 'fixture brief');
  }
}

for (const [harness, policy, outcome = 'success'] of [['claude', false], ['claude', true], ['claude', true, 'failure'], ['claude', true, 'held']]) test(`BACKLOG automatic launches ${harness} in a fresh reserved worktree (policy=${policy}, ${outcome})`, { skip: NO_ZSH }, t => backlogLaunch(t, harness, policy, outcome));

test('routed continue resumes the background session', { skip: NO_ZSH }, t => backlogLaunch(t, 'claude', false, 'success', true));

for (const harness of ['claude', 'codex']) test(`BACKLOG automatic, the Claude row with a decision for ${harness}: ${harness === 'claude' ? 'Claude launches on the decided model' : 'refused, and Codex never starts'}`, { skip: NO_ZSH }, t => {
  const f = fixture(t), home = f.env.HOME, bin = orbitStub(home, { decision: chosen(harness) });
  const config = join(f.main, '.orbit/config.json');
  writeFileSync(config, JSON.stringify({ ...json(config), router: { mode: 'automatic', workerHome: join(home, 'worker') } }));
  for (const provider of ['claude', 'codex']) writeFileSync(join(bin, provider), `#!/usr/bin/env node
require('fs').writeFileSync(${JSON.stringify(join(home, 'backlog-call.json'))}, JSON.stringify({ provider: ${JSON.stringify(provider)}, args: process.argv.slice(2) }));
`, { mode: 0o755 });
  const gates = join(home, 'gates.json'); writeFileSync(gates, JSON.stringify(PASS));
  const stubs = ['_agent_guard', '_agent_reserve', '_agent_term', '_agent_tab_record', '_agent_tint', '_agent_retitle', '_tab_watch', '_agent_ops_hint', '_plan_companion', '_yolo_flags', '_wt_take', '_task_program_handoff', 'ops_result']
    .map(s => `${s}() { return 0; }`).join('\n');
  const body = `source ${JSON.stringify(join(ROOT, 'ops/agents.zsh'))}
${stubs}
_brief() { print 'fixture brief'; }
_task_label() { print ${JSON.stringify(f.id)}; }
_codex_tab() { (cd "$1" && eval "$3"); }
run_fixture() {
  local dir=${JSON.stringify(f.main)} id=${JSON.stringify(f.id)} title=fixture ebr=fixture fresh=1 inside=1 launch=${JSON.stringify(f.main)} outside_program=''
  _task_route_dispatch claude
}
run_fixture`;
  const r = spawnExited('zsh', ['-f', '-c', body], { cwd: f.main, env: { ...f.env, ORBIT_HOME: ROOT, ORBIT_ROUTER_GATES: gates, PATH: `${bin}${delimiter}${f.env.PATH}` }, encoding: 'utf8', timeout: 15000 }); // path-allow: zsh/git/node and fixture providers
  const request = commands(home)[0].args;
  assert.equal(request[request.indexOf('--harness') + 1], 'claude', 'the row names the harness, so the Router is asked within it');
  if (harness !== 'claude') {
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /site-harness: the decision chose codex.* but this site launches claude/);
    assert.equal(existsSync(join(home, 'backlog-call.json')), false, 'no harness started');
    return;
  }
  assert.equal(r.status, 0, r.stderr);
  const call = json(join(home, 'backlog-call.json'));
  assert.equal(call.provider, harness);
  assert.ok(call.args.includes(chosen(harness).choice.model));
  assert.deepEqual(log(f.main).chosen, chosen(harness).choice);
});


test('headless, Let Orbit decide: keeps explicit provider permission flags when a decision asks for another harness', async t => {
  const f = await headless(t, 'automatic', { harness: 'codex', flags: ['--permission-mode', 'plan'], open: true });
  assert.equal(f.call.provider, 'claude');
  assert.ok(f.call.args.includes('--permission-mode') && f.call.args.includes('plan'));
  assert.deepEqual(f.row.reasons, ['no-decision']);
  assert.match(f.row.details[0].detail, /explicit launch flags/);
});


test('a backlog CLI without ledger: the refreshed ledger is empty and known, and shadow records the incumbent it recommends', async t => {
  const f = await headless(t, 'shadow', { real: true, cached: 'refresh', noLedgerCommand: true });
  const rows = json(join(f.stores, 'ledger-rows.json'));
  assert.deepEqual([rows.rows, rows.source, rows.why], [[], 'launches', null]);
  assert.equal(f.row.outcome, 'shadowed');
  assert.ok(!f.row.reasons.includes('no-decision'), JSON.stringify(f.row));
  assert.equal(f.row.shadow.recommended?.model, 'claude-opus-5-5[1m]', JSON.stringify(f.row.shadow));
  assert.ok(f.row.shadow.disagrees === null || typeof f.row.shadow.disagrees === 'boolean');
  assert.ok(!f.call.args.includes('--model'));
});

test('headless with no cached ledger schedules refresh and launches fixed with input pending', async t => {
  const f = await headless(t, 'automatic', { real: true, cached: false });
  assert.equal(f.row.outcome, 'kept-default');
  assert.deepEqual(f.row.reasons, ['no-decision']);
  assert.match(f.row.details[0].detail, /input pending/);
  assert.ok(!f.call.args.includes('--model'));
});
test('a taskless BATCH successor cannot inherit the preceding unit generated decision', async t => {
  const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode: 'automatic' } }, task: 'T-AAAAAAAAAAAA',
    setup: ({ home, dir, env }) => {
      orbitStub(home);
      env.PATH = `${env.PATH}${delimiter}${join(ROOT, 'bin')}`; // path-allow: preserve fixture provider and orbit stubs
      writeFileSync(join(dir, 'router-gates.json'), JSON.stringify(PASS));
    } });
  await waitExit(f.pid);
  assert.equal(json(join(f.dir, 'router-decision.json')).choice.model, choice.model);
  const next = f.cli('route-unit', 'provider-run', '2', '--dir', f.root);
  assert.equal(next.status, 0, next.stderr);
  const decision = json(join(f.dir, 'router-decision.json'));
  assert.equal(decision.choice, null);
  assert.equal(decision.outcome, 'unavailable');
  assert.deepEqual(decision.reasons, [{ code: 'no-decision', detail: 'input pending: this unit has no task yet' }]);
  const launch = spawnExited(process.execPath, [join(ROOT, 'lib/router/launch-site.mjs'), 'claude', f.root,
    '--site', 'batch', '--run', 'provider-run', '--decision', join(f.dir, 'router-decision.json'), '--gates', join(f.dir, 'router-gates.json')],
    { cwd: f.root, env: f.env, encoding: 'utf8' });
  assert.equal(launch.status, 0, launch.stderr);
  assert.equal(launch.stdout, '', 'the next unit gets no routed model/effort flags');
  assert.equal(log(f.root).executed.harness, 'claude');
  assert.equal(log(f.root).chosen, null);
});

for (const failure of [false, true]) test(`BACKLOG bridge reports a write failure only when a decision was attempted (failure=${failure})`, t => {
  const f = fixture(t), config = join(f.main, '.orbit/config.json');
  writeFileSync(config, JSON.stringify({ ...json(config), router: { mode: 'automatic', ...(failure ? {} : { policy: 'fixture' }) } }));
  // A directory at the decision path makes the final atomic write fail on every platform.
  const bin = orbitStub(f.env.HOME, { fail: 'decision-write' });
  const r = spawnExited(process.execPath, [join(ROOT, 'lib/router/dispatch.mjs'), f.main, f.id, 'claude'],
    { cwd: f.main, env: { ...f.env, PATH: `${bin}${delimiter}${f.env.PATH}` }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'decision=\n', 'the row names the harness (T-MWAIWJYTWT4N), so the bridge prints no harness line');
  if (failure) assert.match(r.stderr, /could not write the dispatch decision/);
  else assert.equal(r.stderr, '', 'manual policy boundaries intentionally have no decision file');
});

// BF-MX9SL95AZ4AG: this launch used to run under --sandbox workspace-write with the yolo flag dropped. Codex keeps a
// linked worktree's git directory read-only there, so the worker could not commit its own work. Until the host lands a
// bounded worker's work, the small-fix task keeps its small profile and runs as the operator launched it.
test('BF-MX9SL95AZ4AG: headless YOLO dispatch of a small-fix task keeps the yolo launch and imposes no workspace sandbox', async t => {
  const f = fixture(t), config = join(f.main, '.orbit/config.json');
  writeFileSync(config, JSON.stringify({ ...json(config), router: { mode: 'automatic', policy: 'orbit-best-guess-v1' } }));
  const path = join(f.main, 'backlog', f.id.toLowerCase() + '.md');
  const spec = { consequence: 'low', complexity: 'small', effects: { writes: ['target.txt'] }, capabilities: { required: ['node-tests'] } };
  const criteria = [{ id: 'AC1', text: 'Check fixture', check: { command: 'node --test tests/converter.test.mjs', expected_exit: 0 } }];
  writeFileSync(path, readFileSync(path, 'utf8').replace('acceptance_criteria: []', 'spec: ' + JSON.stringify(spec) + '\nacceptance_criteria: ' + JSON.stringify(criteria)));
  const home = join(f.base, 'qualification'), activation = fixtureActivation(f.main, home);
  const bin = join(home, 'bin');
  writeFileSync(join(bin, 'codex'), `#!/usr/bin/env node
if (process.argv.includes('--version')) { console.log('fixture'); process.exit(0); }
const args = process.argv.slice(2), model = args[args.indexOf('-m')+1];
require('fs').writeFileSync(${JSON.stringify(join(home, 'argv.json'))}, JSON.stringify(args));
console.log(JSON.stringify({type:'turn_context',payload:{model,effort:'low',model_provider:'openai'}}));
`, { mode: 0o755 });
  f.git('-C', f.main, 'add', '-A');
  f.git('-C', f.main, 'commit', '-qm', 'small task');
  const wt = join(f.base, 'small');
  f.git('-C', f.main, 'worktree', 'add', '-q', '-b', 'feat/small', wt);
  const env = { ...f.env, ...activation.env, PATH: [bin, join(ROOT, 'bin'), f.env.PATH].join(delimiter) }; // path-allow: real router and fixture providers
  const launch = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', f.id, '--provider', 'codex',
    '--dir', wt, '--state', join(home, 'state'), '--', '--dangerously-bypass-approvals-and-sandbox'],
    { cwd: wt, env, input: 'small task', encoding: 'utf8', timeout: 30000 });
  assert.equal(launch.status, 0, launch.stderr);
  const runDir = /log=(.+)/.exec(launch.stdout)[1];
  await waitFile(join(runDir, 'exit.json'));
  try {
    const run = json(join(runDir, 'run.json')), row = log(f.main), args = json(join(home, 'argv.json'));
    assert.equal(run.route?.harness, 'codex', JSON.stringify(row));
    assert.equal(run.route?.sandbox, undefined, JSON.stringify(row));
    assert.equal(args.includes('--sandbox'), false);
    assert.equal(args.includes('--dangerously-bypass-approvals-and-sandbox'), true);
    assert.equal(row.policy.classification, 'small');
    assert.ok(row.chosen.profile === 'sol-low' || row.chosen.model === 'gpt-6.1-sol', JSON.stringify(row.chosen));
    assert.equal(row.receipt, 'confirmed');
  } finally {
    await settled(dirname(runDir));
  }
});

test('orbit dispatch --provider auto lets the Router choose the harness', { skip: NO_ZSH }, async t => {
  // 1. --provider auto with --profile exits 2
  const f = fixture(t);
  const bad = spawnExited(join(ROOT, 'bin/orbit'), ['dispatch', f.id, '--headless', '--provider', 'auto', '--profile', 'neon-xhigh'],
    { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--provider auto cannot be combined with --profile/);

  // 2. Under automatic routing, --provider auto applies a Router decision for another harness (claude) with requested.pinned === false.
  const auto = await headless(t, 'automatic', { provider: 'codex', harness: 'claude', open: true });
  assert.equal(auto.call.provider, 'claude');
  assert.equal(auto.run.requested?.pinned, false);
  assert.equal(auto.run.launched?.harness, 'claude');

  // 3. Under fixed or shadow, --provider auto runs the fallback harness (codex).
  for (const mode of ['fixed', 'shadow']) {
    const fb = await headless(t, mode, { provider: 'codex', harness: 'claude', open: true });
    assert.equal(fb.call.provider, 'codex');
    assert.equal(fb.run.requested?.pinned, false);
    assert.equal(fb.run.launched?.harness, 'codex');
  }

  // 4. A named --provider codex stays pinned.
  const pinned = await headless(t, 'automatic', { provider: 'codex', harness: 'claude', refused: true });
  assert.equal(pinned.r.status, 1);
  assert.match(pinned.r.stderr, /site-harness/);
});
