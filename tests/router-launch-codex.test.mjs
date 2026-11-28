// Router S3 (T09, T32, T37, T38): the Codex managed launch, its headless wiring, and dispatch-key reconciliation and
// release for routed children.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODEX_CONTRACT, codexLaunch, launchReceipt, observedCodex } from '../lib/router/launch.mjs';
import { DispatchController } from '../lib/router/dispatch-keys.mjs';
import { providerArgs, routeEnv } from '../ops/dispatch_headless.mjs';

const ASSIGNMENT = { model: 'gpt-6.1-sol', effort: 'low' };
const codes = (r) => r.reasons.map(x => x.code);

test('T32: every routed Codex launch removes the delegation namespace; a writable one needs its own CODEX_HOME', () => {
  const ro = codexLaunch(ASSIGNMENT);
  assert.deepEqual(ro.args, ['-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort="low"', ...CODEX_CONTRACT]);
  assert.ok(ro.args.join(' ').includes('agents.enabled=false') && ro.args.join(' ').includes('features.multi_agent_v2=false'));
  assert.deepEqual(ro.env, {});
  assert.deepEqual(codexLaunch(ASSIGNMENT, { writable: true }).refused.map(r => r.code), ['worker-home-required']);
  assert.deepEqual(codexLaunch(ASSIGNMENT, { writable: true, workerHome: '/h/.codex-router-worker' }).env, { CODEX_HOME: '/h/.codex-router-worker' });
  assert.deepEqual(codexLaunch({ ...ASSIGNMENT, effort: 'ultra' }).refused.map(r => r.code), ['effort-delegates']);
});

test('headless Codex dispatch puts the route before the brief and its worker home in the environment', () => {
  const route = { harness: 'codex', assignment: ASSIGNMENT, writable: true, workerHome: '/h/w' };
  const argv = providerArgs('codex', { brief: 'B', runDir: '/r', flags: ['--dangerously-bypass-approvals-and-sandbox'], route });
  assert.deepEqual(argv.slice(0, 4), ['exec', '--json', '--output-last-message', '/r/last-message.txt']);
  assert.equal(argv.at(-1), 'B');
  assert.ok(argv.includes('agents.enabled=false'));
  assert.deepEqual(routeEnv('codex', route), { CODEX_HOME: '/h/w' });
  assert.throws(() => providerArgs('codex', { brief: 'B', runDir: '/r', route: { ...route, workerHome: null } }), /worker-home-required/);
});

test('T09: the Codex receipt reads the rollout turn context', () => {
  const seen = observedCodex([{ type: 'session_meta', payload: {} }, { type: 'turn_context', payload: { model: 'gpt-6.1-sol', effort: 'low' } }]);
  const r = launchReceipt({ attempt_id: 'a', dispatch_key: 'k', step_id: 's', decision_revision: 1, receipt_ref: 'r', harness: 'codex', requested: ASSIGNMENT, observed: seen });
  assert.equal(r.observation, 'confirmed');
  assert.equal(launchReceipt({ attempt_id: 'a', dispatch_key: 'k', step_id: 's', decision_revision: 1, receipt_ref: 'r', harness: 'codex', requested: ASSIGNMENT, observed: { model: 'gpt-6.1-sol', effort: 'high' } }).observation, 'mismatch');
});

test('T37: a duplicate key, a lost response, a restarted parent and an orphan never cause a blind relaunch', () => {
  const parent = { id: 'p1', active: true };
  let calls = 0;
  const c = new DispatchController();
  assert.equal(c.launch('k1', { parent, native: () => ({ session: `s${++calls}` }) }).action, 'launched');
  assert.equal(c.launch('k1', { parent, native: () => ({ session: `s${++calls}` }) }).action, 'existing');
  assert.equal(c.launch('k2', { parent, native: () => { calls++; return null; } }).action, 'uncertain');
  const restarted = new DispatchController(c.save());
  assert.equal(restarted.launch('k2', { parent, native: () => { calls++; return { session: 'x' }; } }).action, 'reconcile-first');
  assert.equal(calls, 2);
  assert.equal(restarted.reconcile('k2', [{ key: 'k2', session: 'orphan' }]), 'running');
  assert.deepEqual(codes(restarted.launch('k3', { parent: { id: 'p1', active: false }, native: () => ({ session: 'y' }) })), ['parent-revoked']);
});

test('T38: a cycle, stale input, a false completion or an expired writer cannot release a successor', () => {
  const c = new DispatchController();
  assert.equal(c.depend('verify', ['build']).ok, true);
  assert.deepEqual(codes(c.depend('build', ['verify'])), ['dependency-cycle']);
  const expected = { inputRevision: 2, assignmentRevision: 1, receiptHash: 'r1' };
  const good = { ...expected, acceptance: 'provisionally-accepted' };
  for (const [bad, code] of [[{ ...good, inputRevision: 1 }, 'stale-input'], [{ ...good, acceptance: 'evaluation-pending' }, 'not-accepted'],
    [{ exitCode: 0, backlogDone: true }, 'not-accepted'], [{ ...good, receiptHash: 'forged' }, 'receipt-mismatch']]) {
    const r = c.release('build', bad, expected);
    assert.equal(r.released, false);
    assert.ok(codes(r).includes(code), code);
  }
  assert.equal(c.ready('verify'), false);
  assert.equal(c.release('build', good, expected).released, true);
  assert.equal(c.ready('verify'), true);
  const old = c.lease('wt'), fresh = c.lease('wt');
  assert.deepEqual([c.write('wt', old), c.write('wt', fresh)], ['fenced', 'written']);
});
