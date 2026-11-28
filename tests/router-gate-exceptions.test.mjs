import { chainEnv } from './helpers/chain-project.mjs'; // first: clears a session's CHAIN_* before chain modules load
// EN-MW2S3GG0CVO0 (T36, T47): the operator's gate exceptions. `orbit router gate except` runs as a child process on a
// fixture project with a temporary HOME, and each launch site reads the store it wrote with a stub harness.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendGateRecord, gateStore } from '../lib/router/gates.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { makeProject } from './helpers/project.mjs';
import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { NO_ZSH, interactiveLaunch, routerProject } from './helpers/router-site.mjs';
import { endGroups } from './helpers/owned-processes.mjs';

void chainEnv;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORBIT = path.join(ROOT, 'bin', 'orbit');
const SITE = path.join(ROOT, 'lib', 'router', 'launch-site.mjs');
const FUTURE = '2099-01-01', PAST = '2020-01-01T00:00:00.000Z';
const REFERENCE = 'docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments';
const FIXED_MODEL = 'claude-opus-5-5[1m]';
const FABLE = { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high' };
const DECISION = { outcome: 'selected', choice: FABLE, reasons: [], cost: { ms: 3 } };
const AUTO = { config: { router: { mode: 'automatic' } } };
const EXCEPTED = ['G2', 'G3', 'G4'];

function home(t) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'router-exceptions-home-')));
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
function ok(r) { assert.equal(r.status, 0, r.stderr); return r; }
const record = (t, root, gate, verdict, ...more) => ok(orbit(t, root, ['gate', 'record', gate, verdict, '--evidence', `evidence-for-${gate}`, '--expires', FUTURE, ...more]));
const except = (t, root, gate, ...more) => ok(orbit(t, root, ['gate', 'except', gate, '--reference', REFERENCE, '--expires', FUTURE, ...more]));
/** What the operator does to stand in for the skipped trials on one surface, through the real commands. */
function excepted(t, root, surface = 'claude') {
  record(t, root, 'G1', 'pass');
  for (const g of EXCEPTED) except(t, root, g, '--surface', surface);
}
const showJson = (t, root, ...more) => JSON.parse(ok(orbit(t, root, ['gate', 'show', '--json', ...more])).stdout);
const gate = (view, g) => view.gates.find((x) => x.gate === g);
const showText = (t, root, ...more) => ok(orbit(t, root, ['gate', 'show', ...more])).stdout;
/** A line as the command writes it, for what the command rightly refuses to write itself (a past expiry, a G1 exception). */
const exceptionRow = (g, over = {}) => ({ gate: g, verdict: 'excepted', reference: REFERENCE, expires_at: `${FUTURE}T00:00:00.000Z`, surface: 'claude', recorded_at: '2026-11-05T00:00:00.000Z', seat: 'operator', ...over });
const passRow = (g) => ({ gate: g, verdict: 'pass', evidence: `seeded-${g}`, expires_at: `${FUTURE}T00:00:00.000Z`, surface: null, recorded_at: '2026-11-05T00:00:00.000Z', seat: 'operator' });
/** The launch resolver over a store, as the sites call it. */
function resolve(t, root, dir, provider = 'claude', ...more) {
  const decision = path.join(dir, 'decision.json');
  writeFileSync(decision, JSON.stringify(DECISION));
  return spawnExited(process.execPath, [SITE, provider, root, '--model', FIXED_MODEL, '--decision', decision, '--assignment-file', `${decision}.assignment`, ...more], { encoding: 'utf8', env: hermeticEnv() });
}
const shadowLog = (root) => path.join(root, '.orbit', 'router', 'launches.jsonl');
// The launch lines: a run's end line follows its launch's (docs/ROUTER.md, "Launch telemetry and report").
const logLines = (file) => readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((l) => l.kind !== 'end');
const unavailable = (r, named) => assert.match(r.stderr, new RegExp(`router: automatic-unavailable: gate evidence missing or stale: ${named};`));

// ── T47: G1 passing with exceptions for G2-G4 on one surface ──

test('T47 except appends an operator exception to the private, append-only gate store', (t) => {
  const root = project(t);
  record(t, root, 'G1', 'pass');
  const before = readFileSync(gateStore(root), 'utf8');
  const r = except(t, root, 'G2', '--surface', 'claude');
  assert.match(r.stdout, /excepted G2, not passed: expires 2099-01-01T00:00:00.000Z, surface claude/);
  const text = readFileSync(gateStore(root), 'utf8');
  assert.ok(text.startsWith(before), 'the earlier record stays byte for byte');
  const row = JSON.parse(text.trim().split('\n').at(-1));
  assert.deepEqual(row, { gate: 'G2', verdict: 'excepted', reference: REFERENCE, expires_at: '2099-01-01T00:00:00.000Z', surface: 'claude', recorded_at: row.recorded_at, seat: 'operator' });
  assert.equal(statSync(gateStore(root)).mode & 0o777, 0o600);
  assert.equal(spawnExited('git', ['-C', root, 'status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8' }).stdout, '', 'the store stays out of Git');
});

test('T47 show on the surface says available by exception and each gate excepted, never pass', (t) => {
  const root = project(t);
  excepted(t, root);
  const text = showText(t, root, '--surface', 'claude');
  assert.match(text, /^automatic available by exception on claude: G2, G3, G4 excepted; G1 current$/m);
  assert.match(text, /^G1 pass current: evidence-for-G1/m);
  for (const g of EXCEPTED) {
    assert.match(text, new RegExp(`^${g} excepted current: ${REFERENCE}; expires 2099-01-01T00:00:00.000Z; surface claude`, 'm'));
    assert.doesNotMatch(text, new RegExp(`^${g} pass`, 'm'));
  }
  const view = showJson(t, root, '--surface', 'claude');
  assert.deepEqual([view.automatic_gaps, view.automatic_excepted], [[], EXCEPTED]);
  assert.deepEqual(EXCEPTED.map((g) => [gate(view, g).record.verdict, gate(view, g).current]), EXCEPTED.map(() => ['excepted', true]));
});

test('T47 available with a pass for some gates names only the excepted ones', (t) => {
  const root = project(t);
  record(t, root, 'G1', 'pass');
  record(t, root, 'G2', 'pass');
  except(t, root, 'G3', '--surface', 'claude');
  except(t, root, 'G4', '--surface', 'claude');
  assert.match(showText(t, root, '--surface', 'claude'), /^automatic available by exception on claude: G3, G4 excepted; G1, G2 current$/m);
  assert.deepEqual(showJson(t, root, '--surface', 'claude').automatic_excepted, ['G3', 'G4']);
});

test('T47 every other surface stays unavailable, and show without --surface answers per surface', (t) => {
  const root = project(t);
  excepted(t, root);
  const text = showText(t, root, '--surface', 'codex');
  assert.match(text, /^automatic unavailable on codex: G2, G3, G4$/m);
  assert.match(text, /^G2 excepted not current: /m);
  assert.deepEqual(showJson(t, root, '--surface', 'codex').automatic_excepted, []);
  const everywhere = showText(t, root);
  assert.match(everywhere, /^automatic available by exception on claude: G2, G3, G4 excepted; G1 current$/m);
  assert.match(everywhere, /^automatic unavailable on any other surface: G2, G3, G4$/m);
  assert.doesNotMatch(everywhere, /^automatic available by exception:/m, 'no line claims it for every surface');
  assert.deepEqual(showJson(t, root).automatic_by_surface, [
    { surface: 'claude', automatic_gaps: [], automatic_excepted: EXCEPTED },
    { surface: null, automatic_gaps: EXCEPTED, automatic_excepted: [] },
  ]);
});

test('show without --surface never hides a live exception behind another surface\'s later record', (t) => {
  const withdrawn = project(t);
  excepted(t, withdrawn);
  record(t, withdrawn, 'G4', 'fail', '--surface', 'codex');
  const text = showText(t, withdrawn);
  assert.match(text, /^automatic available by exception on claude: G2, G3, G4 excepted; G1 current$/m, 'the fail for codex leaves claude running by exception');
  assert.match(text, /^automatic unavailable on codex: G2, G3, G4$/m);

  const passed = project(t);
  excepted(t, passed);
  for (const g of EXCEPTED) record(t, passed, g, 'pass', '--surface', 'codex');
  const answers = showText(t, passed);
  assert.match(answers, /^automatic available by exception on claude: G2, G3, G4 excepted; G1 current$/m);
  assert.match(answers, /^automatic available on codex: G1-G4 current$/m);
  assert.doesNotMatch(answers, /^automatic available: G1-G4 current/m);
});

test('show without --surface: exceptions split across surfaces leave automatic available on none', (t) => {
  const root = project(t);
  record(t, root, 'G1', 'pass');
  except(t, root, 'G2', '--surface', 'claude');
  except(t, root, 'G3', '--surface', 'codex');
  except(t, root, 'G4', '--surface', 'mirror');
  const text = showText(t, root);
  assert.doesNotMatch(text, /^automatic available/m);
  assert.match(text, /^automatic unavailable on claude: G3, G4$/m);
  assert.match(text, /^automatic unavailable on codex: G2, G4$/m);
  assert.match(text, /^automatic unavailable on mirror: G2, G3$/m);
});

test('T47 an exception names its surface: without one the command refuses and writes nothing', (t) => {
  const root = project(t);
  const r = orbit(t, root, ['gate', 'except', 'G2', '--reference', REFERENCE, '--expires', FUTURE]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage/);
  assert.equal(existsSync(gateStore(root)), false);
});

test('T47 BATCH on the excepted surface applies the decision; a Codex unit on the same store runs fixed', async (t) => {
  const f = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: ({ root, dir }) => { writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify(DECISION)); excepted(t, root); } });
  await waitExit(f.pid);
  assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], FABLE.model);
  assert.match(f.launched.stderr, /router: automatic-by-exception: G2, G3, G4 excepted by the operator, not passed;/);

  const worker = mkdtempSync(path.join(tmpdir(), 'router-worker-')); t.after(() => rmSync(worker, { recursive: true, force: true }));
  const codex = providerLaunch(t, 'codex', 'complete', { config: { router: { mode: 'automatic', workerHome: worker } },
    setup: ({ root, dir }) => { writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify({ ...DECISION, choice: { harness: 'codex', model: 'gpt-6.1-sol', effort: 'medium' } })); excepted(t, root); } });
  await waitExit(codex.pid); await waitExit(codex.argv.pid);
  assert.ok(codex.argv.args.includes('gpt-fixture'), codex.argv.args.join(' '));
  unavailable(codex.launched, 'G2, G3, G4');

  const onCodex = providerLaunch(t, 'codex', 'complete', { config: { router: { mode: 'automatic', workerHome: worker } },
    setup: ({ root, dir }) => { writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify({ ...DECISION, choice: { harness: 'codex', model: 'gpt-6.1-sol', effort: 'medium' } })); excepted(t, root, 'codex'); } });
  await waitExit(onCodex.pid); await waitExit(onCodex.argv.pid);
  assert.ok(onCodex.argv.args.includes('gpt-6.1-sol'), onCodex.argv.args.join(' '));
  assert.match(onCodex.launched.stderr, /router: automatic-by-exception: G2, G3, G4 excepted/);
});

test('T47 interactive on the excepted surface applies the decision and says so', { skip: NO_ZSH }, (t) => {
  const { r, call } = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision: DECISION, args: ['hello'], setup: ({ root }) => excepted(t, root) });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(call.args.slice(0, 2), ['--model', FABLE.model]);
  assert.match(r.stderr, /router: automatic-by-exception: G2, G3, G4 excepted/);
});

/** ops/dispatch_headless.mjs with a stub harness over a store `setup` wrote. */
async function headless(t, setup, gates = null, afterLaunch = () => {}) {
  let monitor = null;
  // Register before routerProject's removals: even a failed assertion must drain the writer first.
  t.after(async () => {
    if (!monitor) return;
    try {
      await waitExit(monitor.pid);
      assert.ok(existsSync(path.join(monitor.dir, 'exit.json')), `missing completion ${monitor.dir}/exit.json (pid=${monitor.pid})`);
    } finally { await endGroups([monitor.pid]); }
  });
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  const bin = path.join(dir, 'bin'), decision = path.join(dir, 'decision.json');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nexit 0\n'); chmodSync(path.join(bin, 'claude'), 0o755);
  writeFileSync(decision, JSON.stringify(DECISION));
  setup(root);
  const named = gates ? path.join(dir, 'gates.json') : null;
  if (named) writeFileSync(named, JSON.stringify(gates));
  // The monitor writes both its run folder and temporary HOME. Wait for it before fixture teardown.
  const state = mkdtempSync(path.join(tmpdir(), 'router-exceptions-dispatch-'));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const r = spawnExited(process.execPath, [path.join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', 'T-FIXTURE', '--provider', 'claude', '--dir', root, '--state', state, '--router-decision', decision, ...(named ? ['--router-gates', named] : [])],
    { cwd: root, encoding: 'utf8', input: 'brief', timeout: 30_000, env: hermeticEnv({ HOME: dir, PATH: `${bin}${path.delimiter}${process.env.PATH}` }) }); // path-allow: the monitor starts the stub harness on this PATH
  const launched = /pid=(\d+) log=(.+)$/m.exec(r.stdout);
  if (launched) monitor = { pid: Number(launched[1]), dir: launched[2] };
  assert.equal(r.status, 0, r.stderr);
  const pid = monitor.pid;
  afterLaunch(monitor);
  await waitExit(pid);
  const runDir = /log=(.+)$/m.exec(r.stdout)[1];
  assert.equal(JSON.parse(readFileSync(path.join(runDir, 'exit.json'), 'utf8')).code, 0, 'the stub completed before cleanup');
  return { run: JSON.parse(readFileSync(path.join(runDir, 'run.json'), 'utf8')), stderr: r.stderr };
}

test('headless failed-assertion cleanup completes before project, HOME and state removal', async (t) => {
  const hooks = [];
  let monitor, observed = false;
  const cleanup = async () => { for (const hook of hooks.splice(0)) await hook(); };
  t.after(cleanup);
  await assert.rejects(headless({ after: (hook) => hooks.push(hook) }, () => {}, null, (run) => {
    monitor = run;
    assert.fail('following assertion fails');
  }), /following assertion fails/);
  // Observe between the completion hook and routerProject's removal hook.
  hooks.splice(1, 0, async () => {
    assert.ok(existsSync(path.join(monitor.dir, 'exit.json')), 'the monitor published completion before fixture removal');
    await waitExit(monitor.pid);
    observed = true;
  });
  await cleanup();
  assert.equal(observed, true);
  assert.equal(existsSync(monitor.dir), false);
});

test('T47 headless on the excepted surface applies the decision and its run record names the excepted gates', async (t) => {
  const { run, stderr } = await headless(t, (root) => excepted(t, root));
  assert.equal(run.route.assignment.model, FABLE.model);
  assert.deepEqual(run.route.excepted, EXCEPTED);
  assert.match(stderr, /router: automatic-by-exception: G2, G3, G4 excepted/);
});

// ── T47: an expired exception ──

test('T47 an expired exception no longer counts: show says so and the launch runs fixed naming the gate', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  excepted(t, root);
  appendGateRecord(root, exceptionRow('G3', { expires_at: PAST }));
  const view = showJson(t, root, '--surface', 'claude');
  assert.deepEqual([gate(view, 'G3').record.verdict, gate(view, 'G3').current], ['excepted', false]);
  assert.deepEqual([view.automatic_gaps, view.automatic_excepted], [['G3'], ['G2', 'G4']]);
  assert.match(showText(t, root, '--surface', 'claude'), /^automatic unavailable on claude: G3$/m);
  const r = resolve(t, root, dir);
  assert.deepEqual([r.status, r.stdout], [0, '']);
  unavailable(r, 'G3');
});

test('T47 an expired exception does not revive the pass it replaced, and the command refuses a past date', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  for (const g of ['G1', 'G2', 'G3', 'G4']) record(t, root, g, 'pass');
  appendGateRecord(root, exceptionRow('G2', { expires_at: PAST }));
  const r = resolve(t, root, dir);
  assert.equal(r.stdout, '');
  unavailable(r, 'G2');

  const refused = orbit(t, root, ['gate', 'except', 'G3', '--reference', REFERENCE, '--expires', '2020-01-01', '--surface', 'claude']);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /has passed/);
});

// ── T47: a later fail for an excepted gate ──

test('T47 a later fail or inconclusive withdraws the exception: the launch runs fixed naming the gate', (t) => {
  for (const verdict of ['fail', 'inconclusive']) {
    const { root, dir } = routerProject(t, { mode: 'automatic' });
    excepted(t, root);
    record(t, root, 'G4', verdict, '--surface', 'claude');
    const r = resolve(t, root, dir);
    assert.deepEqual([r.status, r.stdout], [0, ''], verdict);
    unavailable(r, 'G4');
    assert.match(showText(t, root, '--surface', 'claude'), new RegExp(`^G4 ${verdict} not current`, 'm'));
  }
});

test('T47 a withdrawal on one surface leaves the other; an unscoped one takes both; a pass replaces the exception', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  excepted(t, root, 'claude');
  for (const g of EXCEPTED) except(t, root, g, '--surface', 'codex');
  record(t, root, 'G2', 'fail', '--surface', 'codex');
  assert.deepEqual(showJson(t, root, '--surface', 'claude').automatic_gaps, []);
  assert.deepEqual(showJson(t, root, '--surface', 'codex').automatic_gaps, ['G2']);

  record(t, root, 'G3', 'inconclusive');
  assert.deepEqual(showJson(t, root, '--surface', 'claude').automatic_gaps, ['G3']);
  assert.deepEqual(showJson(t, root, '--surface', 'codex').automatic_gaps, ['G2', 'G3']);

  record(t, root, 'G3', 'pass');
  const view = showJson(t, root, '--surface', 'claude');
  assert.deepEqual([view.automatic_gaps, view.automatic_excepted], [[], ['G2', 'G4']]);
  assert.match(resolve(t, root, dir).stderr, /router: automatic-by-exception: G2, G4 excepted/);
});

// ── T47: an exception requested for G1, and what else cannot be one ──

test('T47 an exception for G1 or G5-G7 is refused and writes nothing', (t) => {
  const root = project(t);
  for (const [g, why] of [['G1', /G1 cannot be excepted: it is the proof the controls work/], ['G5', /G5 cannot be excepted: only G2, G3 and G4 can/], ['G6', /G6 cannot be excepted/], ['G7', /G7 cannot be excepted/], ['G8', /G8 is not a gate/]]) {
    const r = orbit(t, root, ['gate', 'except', g, '--reference', REFERENCE, '--expires', FUTURE, '--surface', 'claude']);
    assert.equal(r.status, 1, g);
    assert.match(r.stderr, why);
    assert.equal(existsSync(gateStore(root)), false);
  }
});

test('T47 record cannot state excepted, so no exception goes around except', (t) => {
  const root = project(t);
  for (const g of ['G1', 'G2']) {
    const r = orbit(t, root, ['gate', 'record', g, 'excepted', '--evidence', 'mine', '--expires', FUTURE]);
    assert.equal(r.status, 1, g);
    assert.match(r.stderr, /excepted is not a verdict/);
    assert.equal(existsSync(gateStore(root)), false);
  }
});

test('except refuses what it cannot state, and leaves the store alone', (t) => {
  const root = project(t);
  const reference = ['--reference', REFERENCE], expires = ['--expires', FUTURE];
  for (const [args, status, why] of [
    [['G2', ...reference], 2, /usage/],
    [['G2', ...expires], 2, /usage/],
    [[...reference, ...expires], 2, /usage/],
    [['G2', 'pass', ...reference, ...expires], 2, /usage/],
    [['G2', '--evidence', 'x', ...reference, ...expires], 2, /Unknown option/],
    [['G2', '--reference', '  ', ...expires, '--surface', 'claude'], 1, /--reference names/],
    [['G2', ...reference, '--expires', 'next week', '--surface', 'claude'], 1, /--expires takes a date/],
    [['G2', ...reference, ...expires, '--surface', ' '], 1, /--surface names/],
  ]) {
    const r = orbit(t, root, ['gate', 'except', ...args]);
    assert.equal(r.status, status, `${args.join(' ')}: ${r.stderr}`);
    assert.match(r.stderr, why);
    assert.equal(existsSync(gateStore(root)), false);
  }
});

// ── T47: an exception recorded from an agent session ──

test('T47 an exception from an agent session is refused and writes nothing', (t) => {
  const root = project(t);
  for (const session of [{ CLAUDECODE: '1' }, { CLAUDE_CODE_ENTRYPOINT: 'cli' }, { CODEX_THREAD_ID: 'thread-1' }, { ORBIT_MIRROR_RECORD: '/run/mirror.json' }, { ORBIT_DISPATCH_RUN: 'run-1' }, { CHAIN_RUN_ID: 'run-2' }]) {
    const r = orbit(t, root, ['gate', 'except', 'G2', '--reference', REFERENCE, '--expires', FUTURE, '--surface', 'claude'], session);
    assert.equal(r.status, 1, JSON.stringify(session));
    assert.match(r.stderr, /an exception is the operator's statement: run orbit router gate except from your own terminal, not inside an agent session/);
    assert.equal(existsSync(gateStore(root)), false, 'a refused exception writes nothing');
  }
});

// ── T36: without G1 ──

test('T36 without a current G1 no exception makes automatic available', (t) => {
  for (const [name, g1] of [['no record', () => {}], ['a fail', (root) => record(t, root, 'G1', 'fail')], ['expired', (root) => appendGateRecord(root, { ...passRow('G1'), expires_at: PAST })]]) {
    const { root, dir } = routerProject(t, { mode: 'automatic' });
    g1(root);
    for (const g of EXCEPTED) except(t, root, g, '--surface', 'claude');
    const r = resolve(t, root, dir);
    assert.deepEqual([r.status, r.stdout], [0, ''], name);
    unavailable(r, 'G1');
    assert.match(showText(t, root, '--surface', 'claude'), /^automatic unavailable on claude: G1$/m, name);
  }
});

test('T36 a store line claiming an exception the command refuses hides what is before it, and never counts', (t) => {
  for (const [name, bad] of [
    ['G1', exceptionRow('G1')], ['G5', exceptionRow('G5')], ['no reference', exceptionRow('G2', { reference: ' ' })],
    ['no expiry', exceptionRow('G2', { expires_at: null })], ['another seat', exceptionRow('G2', { seat: 'agent' })],
    ['no surface', exceptionRow('G2', { surface: null })],
    ['evidence, not a reference', { ...exceptionRow('G2', { reference: undefined }), evidence: 'mine' }],
  ]) {
    const { root, dir } = routerProject(t, { mode: 'automatic' });
    excepted(t, root);
    appendFileSync(gateStore(root), `${JSON.stringify(bad)}\n`);
    const r = resolve(t, root, dir);
    assert.deepEqual([r.status, r.stdout], [0, ''], name);
    assert.match(r.stderr, /router: gate-store-unreadable: line 5/, name);
    unavailable(r, 'G1, G2, G3, G4');
  }
});

// ── AC3: the launch says so ──

test('a resolver launch by exception prints the excepted gates and appends them to the log line', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  excepted(t, root);
  const r = resolve(t, root, dir);
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines[0], `model=${FABLE.model}`);
  assert.equal(lines.at(-1), 'excepted=G2,G3,G4');
  const [line] = logLines(shadowLog(root));
  assert.deepEqual([line.mode, line.excepted, line.executed], ['automatic', EXCEPTED, FABLE]);
  assert.equal(line.fixed.model, FIXED_MODEL);
  assert.ok(line.at);
});

test('a launch with G1-G4 passing prints and logs no exception', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  for (const g of ['G1', 'G2', 'G3', 'G4']) record(t, root, g, 'pass');
  const r = resolve(t, root, dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^model=/);
  assert.doesNotMatch(r.stdout, /excepted/);
  assert.doesNotMatch(r.stderr, /automatic-by-exception/);
  assert.deepEqual(logLines(shadowLog(root))[0].excepted, []);
});

test('a launch by exception reports a failed telemetry append and still routes', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  excepted(t, root);
  mkdirSync(shadowLog(root));
  const r = resolve(t, root, dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /excepted=G2,G3,G4/);
  assert.match(r.stderr, /launch-log-unwritable/);
});

test('a launch by exception that cannot write its assignment logs an error with nothing executed', (t) => {
  const { root, dir } = routerProject(t, { mode: 'automatic' });
  excepted(t, root);
  mkdirSync(path.join(dir, 'decision.json.assignment'));
  const r = resolve(t, root, dir);
  assert.deepEqual([r.status, r.stdout], [2, '']);
  assert.deepEqual([logLines(shadowLog(root))[0].outcome, logLines(shadowLog(root))[0].executed], ['error', null]);
});

test('BATCH and interactive keep the log line in the main checkout', { skip: NO_ZSH }, async (t) => {
  const batch = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: ({ root, dir }) => { writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify(DECISION)); excepted(t, root); } });
  await waitExit(batch.pid);
  assert.deepEqual(logLines(shadowLog(batch.root)).map((l) => l.excepted), [EXCEPTED]);
  const { r, root } = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision: DECISION, args: ['hello'], setup: ({ root: at }) => excepted(t, at) });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(logLines(shadowLog(root)).map((l) => l.excepted), [EXCEPTED]);
});

// ── AC3: a BATCH run folder's named gate file follows the same rule ──

const namedFile = (over = {}) => ({ G1: passRow('G1'), ...Object.fromEntries(EXCEPTED.map((g) => [g, exceptionRow(g)])), ...over });
async function batchNamed(t, gates, rows = []) {
  const f = providerLaunch(t, 'claude', 'complete', { ...AUTO, setup: ({ root, dir }) => {
    writeFileSync(path.join(dir, 'router-decision.json'), JSON.stringify(DECISION));
    writeFileSync(path.join(dir, 'router-gates.json'), JSON.stringify(gates));
    for (const r of rows) appendGateRecord(root, r);
  } });
  await waitExit(f.pid);
  return f;
}

test('a BATCH named gate file with current exceptions applies the decision and logs them', async (t) => {
  const f = await batchNamed(t, namedFile());
  assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], FABLE.model);
  assert.deepEqual(logLines(shadowLog(f.root)).map((l) => l.excepted), [EXCEPTED]);
});

test('a BATCH named gate file: what an exception may not be runs fixed naming the gate', async (t) => {
  const { reference: _reference, ...noReference } = exceptionRow('G2');
  const { expires_at: _expires, ...noExpiry } = exceptionRow('G3');
  const { seat: _seat, ...noSeat } = exceptionRow('G4');
  for (const [name, gates, named] of [
    ['G1 excepted', namedFile({ G1: exceptionRow('G1') }), 'G1'],
    ['no G1', Object.fromEntries(EXCEPTED.map((g) => [g, exceptionRow(g)])), 'G1'],
    ['G1 passing with no expiry', namedFile({ G1: { verdict: 'pass' } }), 'G1'],
    ['past expiry', namedFile({ G2: exceptionRow('G2', { expires_at: PAST }) }), 'G2'],
    ['no reference', namedFile({ G2: noReference }), 'G2'],
    ['no expiry', namedFile({ G3: noExpiry }), 'G3'],
    ['no operator seat', namedFile({ G4: noSeat }), 'G4'],
    ['another surface', namedFile({ G2: exceptionRow('G2', { surface: 'codex' }) }), 'G2'],
    ['no surface', namedFile({ G2: exceptionRow('G2', { surface: null }) }), 'G2'],
  ]) {
    const f = await batchNamed(t, gates);
    assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], FIXED_MODEL, name);
    assert.match(f.launched.stderr, new RegExp(`gate evidence missing or stale: ${named};`), name);
    assert.deepEqual(logLines(shadowLog(f.root))[0].excepted, [], name);
  }
});

test('a BATCH named gate file outranks exceptions in the store', async (t) => {
  const f = await batchNamed(t, {}, [passRow('G1'), ...EXCEPTED.map((g) => exceptionRow(g))]);
  assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], FIXED_MODEL);
});

test('a headless named gate file follows the same rule', async (t) => {
  const own = await headless(t, () => {}, namedFile());
  assert.deepEqual(own.run.route.excepted, EXCEPTED);
  const g1 = await headless(t, () => {}, namedFile({ G1: exceptionRow('G1') }));
  assert.equal(g1.run.route ?? null, null);
  assert.match(g1.stderr, /gate evidence missing or stale: G1;/);
});

// ── The rollback, and the other modes ──

test('rollback: fixed reads no exception and prints nothing; shadow never reads the store', (t) => {
  for (const mode of ['fixed', 'shadow']) {
    const { root, dir } = routerProject(t, { mode });
    excepted(t, root);
    appendFileSync(gateStore(root), '{torn\n');
    const r = resolve(t, root, dir);
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', ''], mode);
  }
});
