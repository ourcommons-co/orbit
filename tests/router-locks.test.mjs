// The Router's operator-lock and plan-snapshot contract (docs/ROUTER.md): the design baseline's proposed tests T03
// and T04, over hand-built requests, roster rows and qualification records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { route } from '../lib/router/controller.mjs';
import { OPUS, FABLE, SOL, LOW, request, qual, ctx, unreachable, codes } from './helpers/router-fixture.mjs';

const both = (over = {}) => ctx({ qualifications: [qual(OPUS), qual(SOL), qual(SOL, { effort: 'high' })], incumbents: [OPUS, SOL], predictor: unreachable, ...over });
const opLock = (fields) => ({ by: 'operator', ...fields });

test('T03: an eligible operator lock applies with no predictor spend and records the override', () => {
  const decision = route(request({ locks: [opLock(SOL)] }), both());
  assert.equal(decision.outcome, 'selected');
  assert.equal(decision.stage, 'lock');
  assert.deepEqual(decision.choice, { ...SOL, effort: null }, 'the native default profile, not an invented effort');
  assert.equal(decision.predictor.called, false);
  assert.deepEqual(decision.lock, { status: 'applied', source: 'operator', fields: { ...SOL } });

  const withEffort = route(request({ locks: [opLock({ ...SOL, effort: 'high' })] }), both());
  assert.deepEqual(withEffort.choice, { ...SOL, effort: 'high' });
  const harnessOnly = route(request({ locks: [opLock({ harness: 'claude' }), opLock({ model: OPUS.model })] }), both());
  assert.deepEqual(harnessOnly.choice, { ...OPUS, effort: null }, 'agreeing partial locks merge');
});

test('T04: a conflicting lock, unsupported effort, plan-snapshot change or no common engine refuses visibly', () => {
  const refused = (decision, stage, expected) => {
    assert.equal(decision.outcome, 'refused');
    assert.equal(decision.stage, stage);
    assert.deepEqual(codes(decision.reasons).slice(0, expected.length), expected);
    assert.equal(decision.choice, null, 'no silent switch');
    assert.equal(decision.predictor.called, false);
  };
  refused(route(request({ locks: [opLock(SOL), opLock(OPUS)] }), both()), 'lock', ['lock-conflict', 'lock-conflict']);
  refused(route(request({ locks: [{ by: 'task', ...OPUS }] }), both()), 'lock', ['lock-unauthorized']);
  refused(route(request({ locks: [opLock({ ...OPUS, effort: 'ultra' })] }), both()), 'lock', ['effort-unsupported']);
  const ineligible = route(request({ locks: [opLock(FABLE)] }), both());
  refused(ineligible, 'lock', ['lock-ineligible', 'registered-only', 'unqualified-role']);
  assert.equal(ineligible.lock.status, 'ineligible', 'a lock selects only within hard eligibility');

  const snapshot = { provider: 'codex', model: SOL.model };
  const running = { revision: 4, running: true, snapshot };
  refused(route(request({ boundary: 'batch-replan', plan: running, locks: [opLock(OPUS)] }), both()), 'lock', ['lock-snapshot-conflict', 'lock-snapshot-conflict']);
  refused(route(request({ boundary: 'batch-replan', plan: { ...running, observed_revision: 5 } }), both()), 'lock', ['plan-snapshot-changed']);
  const kept = route(request({ boundary: 'batch-replan', plan: running }), both());
  assert.deepEqual([kept.outcome, kept.lock.source, kept.choice], ['selected', 'snapshot', { ...SOL, effort: null }]);
  refused(route(request({ boundary: 'batch-replan', plan: running }), both({ availability: { claude: 'available', codex: 'exhausted' } })), 'lock', ['replan-required', 'unavailable']);

  const units = [{ id: 'U1', role: 'implement', declared: { ...LOW } }, { id: 'U2', role: 'summarize', declared: { ...LOW } }];
  const split = ctx({ qualifications: [qual(OPUS, { roles: ['implement'] }), qual(SOL, { roles: ['summarize'] })], incumbents: [OPUS, SOL], predictor: unreachable });
  refused(route(request({ boundary: 'batch-plan', plan: { revision: 1, units } }), split), 'eligibility', ['replan-required']);
  const locked = route(request({ boundary: 'batch-plan', plan: { revision: 1, units }, locks: [opLock(SOL)] }), split);
  refused(locked, 'lock', ['replan-required', 'unqualified-role']);
  assert.equal(locked.excluded.find(x => x.config.model === SOL.model && x.config.effort === null).unit, 'U1', 'the refusal names the unit the engine cannot serve');
});

test('D5 running snapshot pins native default effort', async t => {
  const root = mkdtempSync(join(tmpdir(), 'router-snapshot-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  mkdirSync(home);
  mkdirSync(join(repo, '.git'), { recursive: true });
  const decisions = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { route } from ${JSON.stringify(new URL('../lib/router/controller.mjs', import.meta.url).href)};
    import { SOL, request, qual, ctx, unreachable } from ${JSON.stringify(new URL('./helpers/router-fixture.mjs', import.meta.url).href)};
    const plan = { revision: 4, running: true, snapshot: { provider: SOL.harness, model: SOL.model } };
    const context = qualifications => ctx({ qualifications, incumbents: [SOL], predictor: unreachable });
    const input = { boundary: 'batch-replan', plan };
    console.log(JSON.stringify({
      conflict: route(request({ ...input, locks: [{ by: 'operator', ...SOL, effort: 'high' }] }), context([qual(SOL), qual(SOL, { effort: 'high' })])),
      highOnly: route(request(input), context([qual(SOL, { effort: 'high' })])),
      native: route(request(input), context([qual(SOL), qual(SOL, { effort: 'high' })])),
    }));
  `], { cwd: repo, env: hermeticEnv({ HOME: home }), encoding: 'utf8' }));
  for (const [name, code] of [['conflict', 'lock-snapshot-conflict'], ['highOnly', 'replan-required']]) {
    await t.test(name, () => {
      const decision = decisions[name];
      assert.equal(decision.outcome, 'refused');
      assert.equal(decision.stage, 'lock');
      assert.ok(codes(decision.reasons).includes(code));
      assert.equal(decision.choice, null, 'no silent switch to high effort');
      assert.equal(decision.predictor.called, false);
    });
  }
  await t.test('qualified native default reuses the snapshot without prediction', () => {
    assert.equal(decisions.native.outcome, 'selected');
    assert.equal(decisions.native.lock.source, 'snapshot');
    assert.deepEqual(decisions.native.choice, { ...SOL, effort: null });
    assert.equal(decisions.native.predictor.called, false);
  });
});
