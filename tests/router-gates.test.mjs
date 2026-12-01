import { chainEnv } from './helpers/chain-project.mjs'; // first: clears a session's CHAIN_* before chain modules load
// T-MW1A1XMWX2K8: the operator's gate records. The command runs as a child process on a fixture project with a
// temporary HOME; each launch site reads the store with a stub harness, the way it runs for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendGateRecord, gateStore } from '../lib/router/gates.mjs';
import { activationGates } from '../lib/router/activation.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { gateGaps } from '../lib/router/modes.mjs';
import { readLog } from '../chain/run.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { makeProject } from './helpers/project.mjs';
import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { NO_ZSH, interactiveLaunch, routerProject } from './helpers/router-site.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';

void chainEnv;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORBIT = path.join(ROOT, 'bin', 'orbit');
const FUTURE = '2099-01-01', PAST = '2020-01-01';
const FABLE = { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high' };
const DECISION = { outcome: 'selected', choice: FABLE, reasons: [], cost: { ms: 3 } };

function home(t) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'router-gates-home-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
/** `orbit router ...` from `cwd` with a temporary HOME and no session of this test's own. */
const orbit = (t, cwd, args, extra = {}) => spawnExited(ORBIT, ['router', ...args], { cwd, encoding: 'utf8', timeout: 30_000, env: hermeticEnv({ HOME: home(t), ...extra }) });
function project(t) {
  const root = makeProject();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const record = (t, root, gate, verdict, ...more) => {
  const r = orbit(t, root, ['gate', 'record', gate, verdict, '--evidence', `evidence-for-${gate}`, '--expires', FUTURE, ...more]);
  assert.equal(r.status, 0, r.stderr);
  return r;
};
const show = (t, root, ...more) => {
  const r = orbit(t, root, ['gate', 'show', '--json', ...more]);
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const gate = (view, g) => view.gates.find((x) => x.gate === g);
/** A line as the command writes it, for what the command rightly refuses to write itself (an expired record). */
const row = (g, verdict = 'pass', expires = `${FUTURE}T00:00:00.000Z`, surface = null) => ({ gate: g, verdict, evidence: `seeded-${g}`, expires_at: expires, surface, recorded_at: '2026-11-04T00:00:00.000Z', seat: 'operator' });
function seed(root, rows) {
  for (const r of rows) {
    if (typeof r === 'string') appendFileSync(gateStore(root), `${r}\n`);
    else appendGateRecord(root, r);
  }
}
const passing = (over = {}) => ['G1', 'G2', 'G3', 'G4'].map((g) => over[g] ?? row(g));

// ── AC1: the command ──

test('record appends privately and out of Git; show gives each gate\'s latest record; history is never rewritten', (t) => {
  const root = project(t);
  const first = record(t, root, 'G1', 'pass', '--surface', 'claude');
  assert.match(first.stdout, /recorded G1 pass, expires 2099-01-01T00:00:00.000Z, surface claude/);
  const before = readFileSync(gateStore(root), 'utf8');
  assert.deepEqual(JSON.parse(before), { gate: 'G1', verdict: 'pass', evidence: 'evidence-for-G1', expires_at: '2099-01-01T00:00:00.000Z', surface: 'claude', recorded_at: JSON.parse(before).recorded_at, seat: 'operator' });
  assert.equal(statSync(gateStore(root)).mode & 0o777, 0o600);
  assert.equal(statSync(path.dirname(gateStore(root))).mode & 0o777, 0o700);
  assert.equal(spawnExited('git', ['-C', root, 'status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8' }).stdout, '', 'the store never shows up in the project\'s Git status');

  record(t, root, 'G1', 'fail', '--surface', 'claude');
  const after = readFileSync(gateStore(root), 'utf8');
  assert.ok(after.startsWith(before), 'the first record stays byte for byte');
  assert.equal(after.trim().split('\n').length, 2);

  const view = show(t, root);
  assert.equal(gate(view, 'G1').record.verdict, 'fail');
  assert.equal(gate(view, 'G1').current, false);
  assert.deepEqual([gate(view, 'G7').record, gate(view, 'G7').current], [null, false]);
  assert.deepEqual(view.gates.map((x) => x.gate), ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7']);
  assert.equal(view.store, gateStore(root));
});

test('show as text names each gate, its evidence and whether automatic is available', (t) => {
  const root = project(t);
  for (const g of ['G1', 'G2', 'G3']) record(t, root, g, 'pass');
  const text = orbit(t, root, ['gate', 'show']);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^G1 pass current: evidence-for-G1; expires 2099-01-01T00:00:00.000Z/m);
  assert.match(text.stdout, /^G4 no record, not current$/m);
  assert.match(text.stdout, /^automatic unavailable: G4$/m);
  record(t, root, 'G4', 'pass');
  assert.match(orbit(t, root, ['gate', 'show']).stdout, /^automatic available: G1-G4 current$/m);
});

test('record refuses inside every agent session and writes nothing; show still answers there', (t) => {
  const root = project(t);
  for (const session of [{ CLAUDECODE: '1' }, { CLAUDE_CODE_ENTRYPOINT: 'cli' }, { CODEX_THREAD_ID: 'thread-1' }, { ORBIT_MIRROR_RECORD: '/run/mirror.json' }, { ORBIT_DISPATCH_RUN: 'run-1' }, { CHAIN_RUN_ID: 'run-2' }]) {
    const r = orbit(t, root, ['gate', 'record', 'G1', 'pass', '--evidence', 'mine', '--expires', FUTURE], session);
    assert.equal(r.status, 1, JSON.stringify(session));
    assert.match(r.stderr, /the operator's statement.*not inside an agent session/);
    assert.equal(existsSync(gateStore(root)), false, 'a refused record writes nothing');
  }
  const inside = orbit(t, root, ['gate', 'show', '--json'], { CLAUDECODE: '1' });
  assert.equal(inside.status, 0, inside.stderr);
  assert.equal(gate(JSON.parse(inside.stdout), 'G1').record, null);
});

test('a linked worktree records into the main checkout, so every worktree reads one store', (t) => {
  const root = project(t), worktree = path.join(home(t), 'linked');
  const add = spawnExited('git', ['-C', root, 'worktree', 'add', '-q', '-b', 'linked', worktree], { encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);
  record(t, worktree, 'G2', 'pass');
  assert.equal(existsSync(gateStore(worktree)), false);
  assert.equal(gate(show(t, root), 'G2').current, true);
  assert.equal(gate(show(t, worktree), 'G2').current, true);
});

test('record refuses what it cannot state, and leaves the store alone', (t) => {
  const root = project(t);
  const attempt = (...args) => orbit(t, root, ['gate', 'record', ...args]);
  const expires = ['--expires', FUTURE], evidence = ['--evidence', 'ref'];
  for (const [args, status, why] of [
    [['G8', 'pass', ...evidence, ...expires], 1, /G8 is not a gate/],
    [['G1', 'maybe', ...evidence, ...expires], 1, /maybe is not a verdict/],
    [['G1', 'pass', ...expires], 2, /usage/],
    [['G1', 'pass', ...evidence], 2, /usage/],
    [['G1', ...evidence, ...expires], 2, /usage/],
    [['G1', 'pass', '--evidence', '  ', ...expires], 1, /--evidence names/],
    [['G1', 'pass', ...evidence, '--expires', PAST], 1, /has passed/],
    [['G1', 'pass', ...evidence, '--expires', '2099-02-31'], 1, /--expires takes a date/],
    [['G1', 'pass', ...evidence, '--expires', 'next week'], 1, /--expires takes a date/],
    [['G1', 'pass', ...evidence, ...expires, '--force'], 2, /Unknown option/],
  ]) {
    const r = attempt(...args);
    assert.equal(r.status, status, `${args.join(' ')}: ${r.stderr}`);
    assert.match(r.stderr, why);
    assert.equal(existsSync(gateStore(root)), false);
  }
  assert.equal(orbit(t, root, ['gate', 'erase']).status, 2);
  assert.equal(orbit(t, root, ['other']).status, 2);
});

test('the command refuses a folder outside an adopted project rather than starting a store there', (t) => {
  const bare = home(t);
  const outside = orbit(t, bare, ['gate', 'show']);
  assert.equal(outside.status, 1);
  assert.match(outside.stderr, /not in a Git repository/);
  assert.equal(spawnExited('git', ['init', '-q', bare]).status, 0); hermeticGit(bare);
  const unadopted = orbit(t, bare, ['gate', 'record', 'G1', 'pass', '--evidence', 'ref', '--expires', FUTURE]);
  assert.equal(unadopted.status, 1);
  assert.match(unadopted.stderr, /has not adopted Orbit/);
  assert.equal(existsSync(path.join(bare, '.orbit')), false);
});

test('expiry through gateGaps: an expired or unreadable date is not current, and show agrees', (t) => {
  const root = project(t);
  seed(root, [row('G1'), row('G2', 'pass', '2020-01-01T00:00:00.000Z')]);
  const view = show(t, root);
  assert.equal(gate(view, 'G1').current, true);
  assert.equal(gate(view, 'G2').current, false);
  assert.deepEqual(view.automatic_gaps, ['G2', 'G3', 'G4']);
  assert.deepEqual(gateGaps({ G1: { verdict: 'pass', expires_at: 'soon' } }, { required: ['G1'] }), ['G1'], 'an unreadable date never reads as unexpired');
});

test('surface through gateGaps: a scoped record covers its own surface, and surfaces keep their own latest', (t) => {
  const root = project(t);
  record(t, root, 'G1', 'pass', '--surface', 'claude');
  assert.equal(gate(show(t, root, '--surface', 'claude'), 'G1').current, true);
  const mismatch = gate(show(t, root, '--surface', 'codex'), 'G1');
  assert.deepEqual([mismatch.record.surface, mismatch.current], ['claude', false], 'the other surface\'s record shows, and does not count');

  record(t, root, 'G1', 'pass', '--surface', 'codex');
  assert.equal(gate(show(t, root, '--surface', 'claude'), 'G1').current, true, 'qualifying a second surface keeps the first');
  assert.equal(gate(show(t, root, '--surface', 'codex'), 'G1').current, true);

  record(t, root, 'G1', 'fail', '--surface', 'codex');
  assert.equal(gate(show(t, root, '--surface', 'codex'), 'G1').current, false);
  assert.equal(gate(show(t, root, '--surface', 'claude'), 'G1').current, true, 'a surface\'s withdrawal touches only that surface');

  record(t, root, 'G1', 'inconclusive');
  assert.equal(gate(show(t, root, '--surface', 'claude'), 'G1').current, false, 'an unscoped record covers every surface');
});

test('a withdrawal stays: the later fail\'s own expiry never revives the pass it replaced', (t) => {
  const root = project(t);
  seed(root, [row('G3'), row('G3', 'fail', '2020-01-01T00:00:00.000Z')]);
  const g3 = gate(show(t, root), 'G3');
  assert.deepEqual([g3.record.verdict, g3.current], ['fail', false]);
});

test('G5-G7 are shown as current on the same rule, and automatic does not need them', (t) => {
  const root = project(t);
  record(t, root, 'G5', 'pass');
  const view = show(t, root);
  assert.equal(gate(view, 'G5').current, true);
  assert.deepEqual(view.automatic_gaps, ['G1', 'G2', 'G3', 'G4']);
});

test('an unreadable line hides every record before it until recorded again, and is never repaired', (t) => {
  for (const bad of ['{"gate":"G1","verd', '{"gate":"G9","verdict":"pass"}', '[1]']) {
    const root = project(t);
    seed(root, [...passing(), bad]);
    const view = show(t, root);
    assert.equal(view.unreadable, 5, bad);
    assert.deepEqual(view.automatic_gaps, ['G1', 'G2', 'G3', 'G4']);
    assert.match(orbit(t, root, ['gate', 'show']).stdout, /line 5 of .*cannot be read/);
  }
  const root = project(t);
  seed(root, passing());
  appendFileSync(gateStore(root), '{"gate":"G1","verd'); // a write cut short, with no newline
  record(t, root, 'G1', 'pass');
  const lines = readFileSync(gateStore(root), 'utf8').split('\n');
  assert.equal(lines[4], '{"gate":"G1","verd', 'the torn line stays');
  assert.equal(JSON.parse(lines[5]).gate, 'G1', 'the record starts on its own line');
  const view = show(t, root);
  assert.deepEqual([gate(view, 'G1').current, view.automatic_gaps], [true, ['G2', 'G3', 'G4']]);
});

// ── AC2: BATCH, chain/launch-agent.sh with stub harnesses ──

const batchStore = (rows) => ({ root, dir }) => {
  writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify(DECISION));
  seed(root, rows);
};
const AUTO = { config: { router: { mode: 'automatic' } } };

test('BATCH automatic reads the store: a passing, unexpired G1-G4 applies the decision', async (t) => {
  const f = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: batchStore(passing()) });
  await waitExit(f.pid);
  assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], FABLE.model);
  assert.equal(readLog(f.dir).find((e) => e.event === 'agent-launched').model, FABLE.model);
});

test('BATCH automatic: an expired or failed record runs fixed, naming the gate', async (t) => {
  for (const [over, named] of [[{ G2: row('G2', 'pass', '2020-01-01T00:00:00.000Z') }, 'G2'], [{ G4: row('G4', 'fail') }, 'G4']]) {
    const f = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: batchStore(passing(over)) });
    await waitExit(f.pid);
    assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], 'claude-opus-5-5[1m]');
    assert.match(f.launched.stderr, new RegExp(`router: automatic-unavailable: gate evidence missing or stale: ${named};`));
  }
});

test('BATCH: the run folder\'s gate file outranks the store, in both directions', async (t) => {
  const named = (gates, rows) => ({ root, dir }) => { batchStore(rows)({ root, dir }); writeFileSync(path.join(dir, 'router-gates.json'), JSON.stringify(gates)); };
  const empty = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: named({}, passing()) });
  await waitExit(empty.pid);
  assert.equal(empty.argv.args[empty.argv.args.indexOf('--model') + 1], 'claude-opus-5-5[1m]', 'a passing store cannot override the run\'s own gates');
  const pass = Object.fromEntries(passing().map((r) => [r.gate, r]));
  const own = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: named(pass, passing({ G1: row('G1', 'fail') })) });
  await waitExit(own.pid);
  assert.equal(own.argv.args[own.argv.args.indexOf('--model') + 1], FABLE.model);
});

test('BATCH: a Codex launch does not take a Claude-scoped record', async (t) => {
  const worker = mkdtempSync(path.join(tmpdir(), 'router-worker-')); t.after(() => rmSync(worker, { recursive: true, force: true }));
  const choice = { harness: 'codex', model: 'gpt-6.1-sol', effort: 'medium' };
  const f = providerLaunch(t, 'codex', 'complete', { config: { router: { mode: 'automatic', workerHome: worker } },
    setup: ({ root, dir }) => { writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify({ ...DECISION, choice })); seed(root, passing({ G1: row('G1', 'pass', `${FUTURE}T00:00:00.000Z`, 'claude') })); } });
  await waitExit(f.pid); await waitExit(f.argv.pid);
  assert.ok(f.argv.args.includes('gpt-fixture'), f.argv.args.join(' '));
  assert.match(f.launched.stderr, /gate evidence missing or stale: G1;/);
});

// ── AC2: interactive, _agent_launch in ops/agents.zsh with a stub harness ──

test('interactive automatic reads the store when ORBIT_ROUTER_GATES names nothing', { skip: NO_ZSH }, (t) => {
  const { r, call } = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision: DECISION, args: ['hello'], setup: ({ root }) => seed(root, passing()) });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(call.args.slice(0, 2), ['--model', FABLE.model]);
});

test('interactive automatic: an expired or failed record runs fixed, naming the gate', { skip: NO_ZSH }, (t) => {
  for (const [over, named] of [[{ G1: row('G1', 'pass', '2020-01-01T00:00:00.000Z') }, 'G1'], [{ G3: row('G3', 'fail') }, 'G3']]) {
    const { r, call } = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision: DECISION, args: ['hello'], setup: ({ root }) => seed(root, passing(over)) });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(call.args, ['hello']);
    assert.match(r.stderr, new RegExp(`router: automatic-unavailable: gate evidence missing or stale: ${named};`));
  }
});

test('interactive: ORBIT_ROUTER_GATES outranks the store', { skip: NO_ZSH }, (t) => {
  const { call } = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision: DECISION, gates: { G1: row('G1') }, args: ['hello'], setup: ({ root }) => seed(root, passing()) });
  assert.deepEqual(call.args, ['hello'], 'the named file lacks G2-G4, so fixed runs although the store passes');
});

// ── AC2: headless, ops/dispatch_headless.mjs with a stub harness ──

async function headless(t, router, { rows = null, gates = null } = {}) {
  const track = ownedProcesses(t, '', { remove: () => {} });
  const { root, dir } = routerProject(t, router);
  const bin = path.join(dir, 'bin'), decision = path.join(dir, 'decision.json');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nexit 0\n'); chmodSync(path.join(bin, 'claude'), 0o755);
  writeFileSync(decision, JSON.stringify(DECISION));
  if (rows) seed(root, rows);
  const named = gates ? path.join(dir, 'gates.json') : null;
  if (named) writeFileSync(named, JSON.stringify(gates));
  // Keep the dispatch state separate from the project's router store.
  const state = mkdtempSync(path.join(tmpdir(), 'router-gates-dispatch-'));
  t.after(() => rmSync(state, { recursive: true, force: true, maxRetries: 5 }));
  const r = spawnExited(process.execPath, [path.join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', 'T-FIXTURE', '--provider', 'claude', '--dir', root, '--state', state, '--router-decision', decision, ...(named ? ['--router-gates', named] : [])],
    { cwd: root, encoding: 'utf8', input: 'brief', timeout: 30_000, env: hermeticEnv({ HOME: dir, PATH: `${bin}${path.delimiter}${process.env.PATH}` }) }); // path-allow: the monitor starts the stub harness on this PATH
  assert.equal(r.status, 0, r.stderr);
  track(Number(/pid=(\d+)/.exec(r.stdout)[1]));
  const log = /log=(.+)$/m.exec(r.stdout)[1];
  // The detached monitor writes after launch returns; wait so teardown cannot race it with ENOTEMPTY.
  const exit = path.join(log, 'exit.json');
  for (const end = Date.now() + 30_000; !existsSync(exit) && Date.now() < end;) await sleep(50);
  assert.ok(existsSync(exit), 'the detached dispatch monitor finished before teardown');
  const run = JSON.parse(readFileSync(path.join(log, 'run.json'), 'utf8'));
  return { run, stderr: r.stderr };
}

test('headless automatic reads the store: a passing, unexpired G1-G4 applies the decision', async (t) => {
  const { run } = await headless(t, { mode: 'automatic' }, { rows: passing() });
  assert.equal(run.route.assignment.model, FABLE.model);
});

test('headless automatic: an expired or failed record runs fixed, naming the gate', async (t) => {
  for (const [over, named] of [[{ G2: row('G2', 'pass', '2020-01-01T00:00:00.000Z') }, 'G2'], [{ G1: row('G1', 'fail') }, 'G1']]) {
    const { run, stderr } = await headless(t, { mode: 'automatic' }, { rows: passing(over) });
    assert.equal(run.route ?? null, null);
    assert.match(stderr, new RegExp(`router: automatic-unavailable: gate evidence missing or stale: ${named};`));
  }
});

test('headless: a named gate file outranks the store, and fixed never reads the store', async (t) => {
  const named = await headless(t, { mode: 'automatic' }, { rows: passing(), gates: { G1: row('G1') } });
  assert.equal(named.run.route ?? null, null, 'the named file lacks G2-G4');
  const fixed = await headless(t, { mode: 'fixed' }, { rows: [row('G1'), '{torn'] });
  assert.deepEqual([fixed.run.route ?? null, fixed.stderr], [null, '']);
});

// ── The site's failure modes, through the resolver ──

const SITE = path.join(ROOT, 'lib', 'router', 'launch-site.mjs');
const resolver = (root, decision) => spawnExited(process.execPath, [SITE, 'claude', root, '--model', 'claude-opus-5-5[1m]', '--decision', decision, '--assignment-file', `${decision}.assignment`], { encoding: 'utf8', env: hermeticEnv() });

test('the resolver: an unreadable store line runs fixed and says which; fixed and shadow never read the store', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  const decision = path.join(dir, 'decision.json');
  writeFileSync(decision, JSON.stringify(DECISION));
  seed(root, [...passing(), '{torn']);
  const r = resolver(root, decision);
  assert.deepEqual([r.status, r.stdout], [0, '']);
  assert.match(r.stderr, /router: gate-store-unreadable: line 5 of .*gates\.jsonl/);
  assert.match(r.stderr, /router: automatic-unavailable: gate evidence missing or stale: G1, G2, G3, G4;/);

  for (const mode of ['fixed', 'shadow']) {
    const other = routerProject(t, { mode });
    mkdirSync(gateStore(other.root), { recursive: true }); // a store that cannot be read at all
    const quiet = resolver(other.root, decision);
    assert.deepEqual([quiet.status, quiet.stderr], [0, ''], mode);
  }
  const broken = routerProject(t, { mode: 'automatic' });
  mkdirSync(gateStore(broken.root), { recursive: true });
  const failed = resolver(broken.root, decision);
  assert.equal(failed.status, 2, 'automatic with an unreadable store fails rather than guessing');
  assert.match(failed.stderr, /launch-site: .*EISDIR/);
});

test('activated routing names an unreadable gate-store line', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env, record: activation } = fixtureActivation(root, path.join(dir, 'home'));
  const decision = path.join(dir, 'decision.json');
  writeFileSync(decision, JSON.stringify(DECISION));
  seed(root, passing());
  const before = readFileSync(gateStore(root), 'utf8');
  const line = before.trimEnd().split('\n').length + 1;
  appendFileSync(gateStore(root), '{torn');
  const resolve = () => spawnExited(process.execPath, [SITE, 'claude', root, '--site', 'headless',
    '--model', 'claude-opus-5-5[1m]', '--decision', decision, '--assignment-file', `${decision}.assignment`],
  { encoding: 'utf8', env });
  const refused = resolve();
  assert.ok(refused.stderr.includes(`router: gate-store-unreadable: line ${line} of ${gateStore(root)}`), refused.stderr);
  assert.equal(refused.stderr.match(/gate-store-unreadable/g)?.length, 1, 'one diagnostic per launch');
  assert.deepEqual([refused.status, refused.stdout], [0, ''], 'the automatic choice is not applied');
  assert.match(refused.stderr, /automatic-unavailable: gate evidence missing or stale: G1;/);
  assert.equal(existsSync(`${decision}.assignment`), false);
  const unavailable = activationGates(root, 'claude', activation);
  assert.equal(unavailable.G1, undefined, 'neither the store nor the activation can restore the old G1');
  assert.deepEqual(gateGaps(unavailable, { surface: 'claude' }), ['G1']);
  assert.deepEqual(activationGates(root, 'codex', null), {}, 'callers without a warning sink still fail closed');

  appendGateRecord(root, row('G1'));
  const recovered = resolve();
  assert.equal(recovered.status, 0, recovered.stderr);
  assert.ok(recovered.stdout.includes(`model=${FABLE.model}\n`), recovered.stdout);
  assert.match(recovered.stdout, /excepted=G2,G3,G4/);
  assert.doesNotMatch(recovered.stderr, /automatic-unavailable|warn is not a function/);
  const current = activationGates(root, 'claude', activation);
  assert.deepEqual(gateGaps(current, { surface: 'claude' }), []);
  for (const gate of ['G2', 'G3', 'G4']) assert.equal(current[gate].verdict, 'excepted');
  assert.ok(readFileSync(gateStore(root), 'utf8').startsWith(`${before}{torn\n`), 'recovery preserves the torn line');
});

test('no store at all: automatic runs fixed and names all four gates', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  const decision = path.join(dir, 'decision.json');
  writeFileSync(decision, JSON.stringify(DECISION));
  const r = resolver(root, decision);
  assert.deepEqual([r.status, r.stdout], [0, '']);
  assert.match(r.stderr, /gate evidence missing or stale: G1, G2, G3, G4;/);
  assert.equal(existsSync(gateStore(root)), false, 'reading never creates the store');
});

test('no decision file with every gate current: automatic runs fixed and says so, never refuses the launch', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  seed(root, passing());
  const r = resolver(root, path.join(dir, 'absent.json'));
  assert.deepEqual([r.status, r.stdout], [0, '']);
  assert.doesNotMatch(r.stderr, /router: no-decision:/, 'a bare launch has no task awaiting a decision');
});

test('BATCH and interactive: a launch with no decision file still starts on its fixed configuration when the gates pass', { skip: NO_ZSH }, async (t) => {
  const batch = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: ({ root }) => seed(root, passing()) });
  await waitExit(batch.pid);
  assert.equal(batch.argv.args[batch.argv.args.indexOf('--model') + 1], 'claude-opus-5-5[1m]');
  const { r, call } = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { args: ['hello'], setup: ({ root }) => seed(root, passing()) });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(call.args, ['hello']);
});
