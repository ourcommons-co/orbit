import { chainEnv } from './helpers/chain-project.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import { appendLaunch, launchRecord, readLaunches, ROTATE_BYTES } from '../lib/router/launch-log.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { routerProject, interactiveLaunch, NO_ZSH } from './helpers/router-site.mjs';
import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
void chainEnv;
const ROOT = join(import.meta.dirname, '..'), SITE = join(ROOT, 'lib/router/launch-site.mjs');
const FIXED = { harness: 'claude', model: 'claude-opus-5-5[1m]', effort: null };
const CHOICE = { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high' };
const PASS = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01' }]));
const context = { config: { router: { mode: 'fixed' } }, mode: 'fixed', main_mode: 'fixed', mode_source: 'main' };
const record = (over = {}) => launchRecord({ context, fixed: FIXED, site: 'interactive', now: Date.parse('2026-11-05T00:00:00Z'), ...over });
const file = root => join(root, '.orbit/router/launches.jsonl');
const rows = root => readLaunches(root).rows;
function cli(f, args = [], extra = {}) {
  return spawnExited(process.execPath, [SITE, 'claude', f.root, ...args], { cwd: f.root, encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: f.dir, ...extra } });
}

const EXCEPTION = { admission: { label: 'exception' }, qualification: { id: 'fixture-qualification', authority: 'operator-exception', reference: 'amendment:fixture' } };
const labelledDecision = labels => ({ outcome: 'selected', choice: { ...CHOICE, provider: 'anthropic' }, reasons: [], policy: { version: 'fixture-policy-v1' }, ...labels });
// Inspect the bytes written by each launch site, without the report reader supplying defaults.
function assertDecisionLabels(root, site, labels) {
  const [line] = readFileSync(file(root), 'utf8').trim().split('\n').map(line => JSON.parse(line)).filter(line => !line.kind);
  assert.equal(line.site, site);
  assert.equal(line.outcome, 'routed');
  assert.equal(line.admission, labels.admission?.label ?? null);
  assert.deepEqual(line.qualification, labels.qualification ?? null);
  assert.equal(line.chosen.provider, 'anthropic');
  assert.equal(line.executed.effort, CHOICE.effort);
  assert.equal(line.policy.version, 'fixture-policy-v1');
}

for (const admission of ['exception', { label: 'exception' }]) {
  test(`T48 raw record preserves ${typeof admission} admission and qualification authority without promoting it to evidence`, () => {
    const r = record({ decision: labelledDecision({ ...EXCEPTION, admission }) });
    assert.equal(r.admission, 'exception');
    assert.deepEqual(r.qualification, EXCEPTION.qualification);
  });
}

test('T48 raw record keeps absent labels null even when the launch used excepted gates', () => {
  const r = record({ decision: labelledDecision({}), result: { routed: true, executed: CHOICE, excepted: ['G2', 'G3', 'G4'] } });
  assert.equal(r.admission, null);
  assert.equal(r.qualification, null);
});

for (const [name, labels] of [['operator-exception', EXCEPTION], ['absent labels', {}]]) {
  test(`T48 interactive launch logs ${name} from its decision file`, { skip: NO_ZSH }, t => {
    const f = interactiveLaunch(t, 'claude', { mode: 'automatic' }, { decision: labelledDecision(labels), gates: PASS });
    assert.equal(f.r.status, 0, f.r.stderr);
    assert.equal(f.call.args[f.call.args.indexOf('--model') + 1], CHOICE.model);
    assertDecisionLabels(f.root, 'interactive', labels);
  });

  test(`T48 BATCH launch logs ${name} from its decision file`, async t => {
    const f = providerLaunch(t, 'claude', 'complete', { config: { router: { mode: 'automatic' } }, setup: ({ dir }) => {
      writeFileSync(join(dir, 'router-decision.json'), JSON.stringify(labelledDecision(labels)));
      writeFileSync(join(dir, 'router-gates.json'), JSON.stringify(PASS));
    } });
    await waitExit(f.pid);
    assert.equal(f.argv.args[f.argv.args.indexOf('--model') + 1], CHOICE.model);
    assertDecisionLabels(f.root, 'batch', labels);
  });

  test(`T48 headless launch logs ${name} from its decision file`, async t => {
    const f = routerProject(t, { mode: 'automatic' }), bin = join(f.dir, 'bin'), decision = join(f.dir, 'decision.json'), gates = join(f.dir, 'gates.json');
    mkdirSync(bin);
    writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    writeFileSync(decision, JSON.stringify(labelledDecision(labels)));
    writeFileSync(gates, JSON.stringify(PASS));
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', 'T-FIXTURE', '--provider', 'claude',
      '--dir', f.root, '--state', join(f.dir, 'state'), '--router-decision', decision, '--router-gates', gates],
    { cwd: f.root, env: { ...withoutOrbitEnv(), HOME: f.dir, PATH: `${bin}${delimiter}${process.env.PATH}` }, input: 'fixture brief', encoding: 'utf8', timeout: 30_000 }); // path-allow: fixture harness before node and git
    assert.equal(r.status, 0, r.stderr);
    await waitExit(Number(/pid=(\d+)/.exec(r.stdout)[1]));
    assertDecisionLabels(f.root, 'headless', labels);
  });
}

test('AC1 raw records whitelist configurations and codes; shadow disagreement with an unknown model is null', () => {
  const r = record({ context: { ...context, mode: 'shadow' }, fixed: { ...FIXED, model: null, brief: 'secret' }, decision: { choice: { ...CHOICE, prompt: 'secret' }, reasons: [{ code: 'reason', detail: 'secret' }], qualification: { authority: 'operator-exception', reference: 'qualification:test', prompt: 'secret' } }, result: { routed: false, executed: { ...FIXED, model: null }, shadow: { disagrees: true } } });
  assert.equal(r.shadow.disagrees, null);
  assert.equal(r.authority, null, 'a shadow recommendation did not admit the fixed launch');
  assert.equal(r.receipt, 'unknown');
  assert.doesNotMatch(JSON.stringify(r), /secret|prompt|brief/);
  assert.equal(r.qualification.reference, 'qualification:test');
});

test('AC1 CLI fixed logs privately, self-ignores, and never reads a malformed decision; unset router writes nothing', t => {
  const f = routerProject(t, { mode: 'fixed' }), bad = join(f.dir, 'bad.json'); writeFileSync(bad, '{');
  const r = cli(f, ['--task', 'T-FIXTURE', '--decision', bad]);
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
  const [line] = rows(f.root);
  assert.deepEqual([line.site, line.task, line.mode_source, line.outcome, line.fixed.model], ['interactive', 'T-FIXTURE', 'main', 'fixed', null]);
  assert.equal(statSync(file(f.root)).mode & 0o777, 0o600);
  assert.equal(statSync(join(f.root, '.orbit/router')).mode & 0o777, 0o700);
  const ignored = spawnExited('git', ['check-ignore', file(f.root)], { cwd: f.root, env: { ...withoutOrbitEnv(), HOME: f.dir }, encoding: 'utf8' });
  assert.equal(ignored.status, 0, ignored.stderr);
  const unset = routerProject(t, null); assert.equal(cli(unset).status, 0); assert.equal(existsSync(file(unset.root)), false);
});

test('AC1 worktree launches log to main and name the branch and both modes', t => {
  const f = routerProject(t, { mode: 'automatic' }), wt = join(f.dir, 'worktree');
  const git = (...args) => spawnExited('git', args, { cwd: f.root, env: { ...withoutOrbitEnv(), HOME: f.dir }, encoding: 'utf8' });
  assert.equal(git('worktree', 'add', '-qb', 'telemetry-fixture', wt).status, 0);
  writeFileSync(join(wt, '.orbit/config.json'), JSON.stringify({ router: { mode: 'fixed' } }));
  const r = cli({ ...f, root: wt }); assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(rows(f.root).map(r => [r.mode_source, r.mode, r.main_mode]), [['worktree:telemetry-fixture', 'fixed', 'automatic']]);
  assert.equal(existsSync(file(wt)), false);
});

test('AC1 automatic logs held, refused, exception authority and input errors once; bare no-decision stays quiet', t => {
  const f = routerProject(t, { mode: 'automatic' }), decision = join(f.dir, 'decision.json'), gates = join(f.dir, 'gates.json');
  const bin = join(f.dir, 'bin'), orbitLog = join(f.dir, 'orbit-calls.jsonl'); mkdirSync(bin);
  writeFileSync(orbitLog, '');
  writeFileSync(join(bin, 'orbit'), `#!${process.execPath}
require('node:fs').appendFileSync(${JSON.stringify(orbitLog)}, JSON.stringify(process.argv.slice(2)) + '\\n');
process.exit(1);
`, { mode: 0o755 });
  const env = { PATH: `${bin}${delimiter}${process.env.PATH}` }; // path-allow: the real launch-site CLI uses fixture orbit before system tools
  const calls = () => readFileSync(orbitLog, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
  const exceptions = { ...PASS, ...Object.fromEntries(['G2', 'G3', 'G4'].map(g => [g, { verdict: 'excepted', seat: 'operator', surface: 'claude', reference: 'fixture', expires_at: '2099-01-01' }])) };
  writeFileSync(gates, JSON.stringify(exceptions));
  const args = ['--task', 'T-FIXTURE', '--decision', decision, '--gates', gates, '--assignment-file', join(f.dir, 'assignment')];
  for (const outcome of ['held', 'refused', 'selected']) {
    writeFileSync(decision, JSON.stringify({ outcome, choice: outcome === 'selected' ? CHOICE : null, reasons: [{ code: 'fixture-reason', detail: 'private detail' }], qualification: { authority: 'operator-exception' } }));
    const r = cli(f, args, env); assert.equal(r.status, outcome === 'selected' ? 0 : 3, r.stderr);
  }
  writeFileSync(decision, '{torn'); assert.equal(cli(f, args, env).status, 2);
  assert.deepEqual(rows(f.root).map(r => r.outcome), ['held', 'refused', 'routed', 'error']);
  assert.deepEqual(rows(f.root)[2].excepted, ['G2', 'G3', 'G4']);
  assert.equal(rows(f.root)[2].authority, 'operator-exception');
  assert.deepEqual(rows(f.root)[3].reasons, ['decision-unreadable']);
  assert.equal(rows(f.root)[3].admission, null);
  assert.equal(rows(f.root)[3].qualification, null);
  assert.doesNotMatch(readFileSync(file(f.root), 'utf8'), /private detail/);
  const bare = cli(f, [], env);
  assert.deepEqual([bare.status, bare.stdout, bare.stderr], [0, '', '']);
  assert.deepEqual(calls(), [], 'a taskless launch must not request a decision');
  const requested = cli(f, ['--task', 'T-FIXTURE'], env);
  assert.deepEqual([requested.status, requested.stdout], [0, '']);
  assert.match(requested.stderr, /no-decision/);
  assert.deepEqual(calls().map(argv => argv.slice(0, 3)), [['router', 'request', 'T-FIXTURE']]);
  assert.deepEqual(rows(f.root).slice(-2).map(r => [r.outcome, r.reasons]), [
    ['kept-default', []], ['kept-default', ['no-decision']]
  ]);
  const refreshPaths = [join(f.dir, '.cache/orbit/load-slot'), join(f.root, '.orbit/router/ledger-request.json')];
  assert.deepEqual(refreshPaths.filter(existsSync), [], 'the launch must not start a ledger refresh');
});

test('AC1 append failure reports one diagnostic and never changes the fixed resolver result', t => {
  const f = routerProject(t, { mode: 'fixed' }); mkdirSync(file(f.root), { recursive: true });
  const r = cli(f);
  assert.deepEqual([r.status, r.stdout], [0, '']);
  assert.match(r.stderr, /launch-log-unwritable/);
  assert.equal(r.stderr.trim().split('\n').length, 1);
});

test('AC2 rotation retains all parts in date and numeric order, separating torn tails and skipping only bad lines', t => {
  const f = routerProject(t, { mode: 'fixed' });
  assert.equal(ROTATE_BYTES, 64 * 1024 * 1024);
  appendLaunch(f.root, record({ id: 'first' }));
  appendFileSync(file(f.root), 'broken middle\n');
  appendLaunch(f.root, record({ id: 'second' }));
  appendFileSync(file(f.root), '{torn');
  appendLaunch(f.root, record({ id: 'third' }));
  assert.match(readFileSync(file(f.root), 'utf8'), /\{torn\n\{"v":1/);
  for (let i = 1; i <= 11; i++) appendLaunch(f.root, record({ id: `rotated-${i}` }), { rotateBytes: 1 });
  const log = readLaunches(f.root);
  assert.deepEqual(log.rows.map(r => r.id), ['first', 'second', 'third', ...Array.from({ length: 11 }, (_, i) => `rotated-${i + 1}`)]);
  assert.equal(log.unreadable.length, 2);
  assert.deepEqual(log.unreadable.map(x => x.line), [2, 4]);
  assert.match(log.unreadable[0].file, /launches.2026-11-05.jsonl$/);
  assert.equal(log.files.length, 12);
});

test('AC2 the default threshold rotates a file past 64 MiB without pruning its bytes', t => {
  const f = routerProject(t, { mode: 'fixed' }); appendLaunch(f.root, record());
  truncateSync(file(f.root), ROTATE_BYTES + 1);
  appendLaunch(f.root, record({ id: 'after-size-limit' }));
  assert.equal(statSync(join(f.root, '.orbit/router/launches.2026-11-05.jsonl')).size, ROTATE_BYTES + 1);
  assert.equal(JSON.parse(readFileSync(file(f.root), 'utf8')).id, 'after-size-limit');
});

test('AC1 interactive fixed argv/env are identical, own -m is logged, and passthrough logs nothing', { skip: NO_ZSH }, t => {
  for (const tool of ['claude', 'codex']) {
    const base = interactiveLaunch(t, tool, null, { args: ['hello'] });
    const fixed = interactiveLaunch(t, tool, { mode: 'fixed' }, { args: ['hello'] });
    assert.equal(fixed.r.status, 0, fixed.r.stderr);
    assert.deepEqual(fixed.call, base.call);
    assert.equal(rows(fixed.root).length, 1);
    const own = interactiveLaunch(t, tool, { mode: 'automatic' }, { args: ['-m', 'chosen-model', 'hello'] });
    assert.deepEqual(own.call.args, [...(tool === 'codex' ? CODEX_CONTRACT : []), '-m', 'chosen-model', 'hello']);
    assert.deepEqual(rows(own.root).map(r => [r.outcome, r.reasons, r.fixed.model]), [['kept-default', ['operator-model'], 'chosen-model']]);
    const passthrough = interactiveLaunch(t, tool, { mode: 'fixed' }, { args: ['--version'] });
    assert.equal(existsSync(file(passthrough.root)), false);
  }
});

test('a policy leaves an interactive launch on the operator configuration and logs manual-unrouted', { skip: NO_ZSH }, t => {
  const router = { mode: 'automatic', policy: 'orbit-best-guess-v1' };
  for (const tool of ['claude', 'codex']) {
    const base = interactiveLaunch(t, tool, null, { args: ['hello'], task: 'T-FIXTURE fixture task' });
    const unrouted = interactiveLaunch(t, tool, router, { args: ['hello'], task: 'T-FIXTURE fixture task' });
    assert.equal(unrouted.r.status, 0, unrouted.r.stderr);
    assert.deepEqual(unrouted.call, base.call);
    assert.deepEqual(rows(unrouted.root).map(r => [r.outcome, r.reasons, r.task]), [['kept-default', ['manual-unrouted'], 'T-FIXTURE']]);
    const own = interactiveLaunch(t, tool, router, { args: ['-m', 'chosen-model', 'hello'], task: 'T-FIXTURE fixture task' });
    assert.deepEqual(own.call.args.slice(-3), ['-m', 'chosen-model', 'hello']);
    assert.deepEqual(rows(own.root).map(r => [r.outcome, r.reasons]), [['kept-default', ['operator-model']]]);
  }
});

test('AC1 BATCH real launchers append exactly one shared record including the run', async t => {
  for (const provider of ['claude', 'codex', 'mirror']) {
    const f = providerLaunch(t, provider, 'complete', { config: { router: { mode: 'fixed' } } });
    await waitExit(f.pid);
    if (provider === 'codex') await waitExit(f.argv.pid);
    assert.deepEqual(rows(f.root).map(r => [r.site, r.run, r.fixed.harness, r.outcome]), [['batch', 'provider-run', provider, 'fixed']]);
  }
});

test('AC1 headless launch entry logs undecided, shadow and malformed decision launches', async t => {
  for (const mode of ['fixed', 'shadow', 'automatic']) await t.test(mode, async t => {
    const f = routerProject(t, { mode }), bin = join(f.dir, 'bin'), state = join(f.dir, 'state'); mkdirSync(bin);
    const orbitLog = join(f.dir, 'orbit-calls.jsonl');
    writeFileSync(orbitLog, '');
    writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    writeFileSync(join(bin, 'orbit'), `#!${process.execPath}
require('node:fs').appendFileSync(${JSON.stringify(orbitLog)}, JSON.stringify(process.argv.slice(2)) + '\\n');
process.exit(1);
`, { mode: 0o755 });
    const decision = join(f.dir, 'decision.json');
    writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: CHOICE, reasons: [] }));
    const args = [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', 'T-FIXTURE', '--provider', 'claude', '--dir', f.root, '--state', state,
      ...(mode === 'shadow' ? ['--router-decision', decision] : [])];
    const env = { ...withoutOrbitEnv(), HOME: f.dir, PATH: `${bin}${delimiter}${process.env.PATH}` }; // path-allow: the launcher uses fixture orbit and claude commands before the system tools
    const r = spawnExited(process.execPath, args, { cwd: f.root, env, input: 'brief never logged', encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    await waitExit(Number(/pid=(\d+)/.exec(r.stdout)[1]));
    const [line] = rows(f.root);
    assert.equal(line.site, 'headless'); assert.equal(line.task, 'T-FIXTURE'); assert.ok(line.run);
    assert.equal(line.outcome, mode === 'fixed' ? 'fixed' : mode === 'shadow' ? 'shadowed' : 'kept-default');
    if (mode === 'shadow') assert.deepEqual([line.shadow.recommended, line.shadow.disagrees], [CHOICE, null]);
    if (mode === 'automatic') {
      const refreshPaths = [join(f.dir, '.cache/orbit/load-slot'), join(f.root, '.orbit/router/ledger-request.json')];
      assert.deepEqual(refreshPaths.filter(existsSync), [], 'the launch must not start a ledger refresh');
      assert.deepEqual(line.reasons, ['no-decision']);
      writeFileSync(decision, '{');
      const bad = spawnExited(process.execPath, [...args, '--router-decision', decision], { cwd: f.root, env, input: '', encoding: 'utf8' });
      assert.notEqual(bad.status, 0); assert.deepEqual(rows(f.root)[1].reasons, ['decision-unreadable']);
    }
    const calls = readFileSync(orbitLog, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
    assert.deepEqual(calls.map(argv => argv.slice(0, 3)), mode === 'automatic' ? [['router', 'request', 'T-FIXTURE']] : []);
    assert.doesNotMatch(readFileSync(file(f.root), 'utf8'), /brief never logged/);
  });
});
