// Router S7 (T25, T26, T35, T36) and S11 (T47): operator inspection, the fixed, shadow and automatic modes, and exceptions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../lib/router/controller.mjs';
import { applyMode, changeMode, exceptedGates, gateGaps, inspect, routerMode } from '../lib/router/modes.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { OPUS, FABLE, LOW, request, ctx, ledger, qual, scoring } from './helpers/router-fixture.mjs';

const NOW = Date.parse('2026-11-03T00:00:00Z');
const FIXED = { ...OPUS, effort: null };
const twoEligible = ctx({ qualifications: [qual(OPUS), qual(FABLE)], incumbents: [OPUS, FABLE], predictor: scoring({ 'claude-fable-5-1[1m]': 2 }) });
const gates = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map((g) => [g, { verdict: 'pass', expires_at: '2026-12-01T00:00:00Z' }]));

test('T25: inspecting a decision shows requested and actual values, exclusions, unknowns, policy and reasons', () => {
  const decision = route(request({ declared: { consequence: 'high' } }), twoEligible);
  const receipt = { observation: 'confirmed', actual: { provider: 'claude', model: 'claude-fable-5-1', effort: 'medium' } };
  const v = inspect(decision, { receipt, policy_version: 'policy:v1' });
  assert.deepEqual(v.requested, { ...FABLE, effort: null });
  assert.equal(v.actual.observation, 'confirmed');
  assert.equal(v.policy_version, 'policy:v1');
  assert.ok(v.unknowns.length > 0, 'undeclared characterization fields are listed as unknown');
  assert.match(v.text, /requested: claude\/claude-fable-5-1\[1m\]@default; actual: confirmed claude\/claude-fable-5-1@medium/);
  assert.match(v.text, /predictor called: true/);
  const unlaunched = inspect(route(request(), ctx({ qualifications: [] })));
  assert.equal(unlaunched.actual, 'not launched');
  assert.ok(unlaunched.exclusions.length > 0);
});

test('T48: the inspection names the admission label and the qualification\'s authority and reference apart', () => {
  const granted = qual(FABLE, { authority: 'operator-exception', reference: 'amendment:3', consequence: 'low' });
  const exception = { ...FABLE, roles: ['implement'], authorized_by: 'operator', reference: 'amendment:3' };
  const v = inspect(route(request({ declared: { ...LOW } }), ctx({ qualifications: [granted], incumbents: [], exceptions: [exception] })));
  assert.deepEqual([v.admission, v.qualification], ['exception', { id: granted.id, authority: 'operator-exception', reference: 'amendment:3' }]);
  assert.match(v.text, /admission: exception; qualification: q-claude-fable-5-1\[1m\]-default, authority operator-exception \(amendment:3\)/);
  const proven = inspect(route(request(), ctx()));
  assert.deepEqual([proven.admission, proven.qualification.authority], ['incumbent', 'evidence']);
  const gated = inspect(route(request({ declared: { ...LOW } }), ctx({ qualifications: [granted], ledger: [...ledger(OPUS, 5), ...ledger(FABLE, 5)] })));
  assert.deepEqual([gated.admission, gated.qualification.authority], ['gate', 'operator-exception'], 'a gate may admit it; the qualification stays the operator\'s word');
  const refused = inspect(route(request(), ctx({ qualifications: [] })));
  assert.deepEqual([refused.admission, refused.qualification], [null, null]);
  assert.doesNotMatch(refused.text, /admission:/);
});

test('T26: disabling automatic during a running BATCH plan changes new decisions only', () => {
  const snapshot = { engine: { provider: 'claude', model: 'claude-fable-5-1[1m]' }, revision: 3 };
  const state = { mode: 'automatic', running: [{ plan: 'p1', snapshot }] };
  const changed = changeMode(state, 'fixed', { by: 'operator', at: '2026-11-03T01:00:00Z' });
  assert.equal(changed.state.mode, 'fixed');
  assert.equal(changed.state.running[0].snapshot, snapshot, 'the running snapshot is the same object, unchanged');
  assert.deepEqual(changed.state.history, [{ from: 'automatic', to: 'fixed', by: 'operator', at: '2026-11-03T01:00:00Z' }]);
  let asked = false;
  assert.deepEqual(applyMode('fixed', { fixed: FIXED, decide: () => { asked = true; } }).executed, FIXED);
  assert.equal(asked, false, 'fixed mode asks the Router nothing');
  assert.deepEqual(changeMode(state, 'fast', { by: 'operator' }).reasons.map((r) => r.code), ['mode-unknown']);
  assert.deepEqual(changeMode(state, 'fixed', {}).reasons.map((r) => r.code), ['mode-change-unauthorized']);
});

test('T35: shadow executes the fixed baseline and records disagreement and cost, never the alternative\'s success', () => {
  const r = applyMode('shadow', { fixed: FIXED, decide: () => ({ ...route(request(), twoEligible), cost: { predictor_ms: 12 } }) });
  assert.deepEqual(r.executed, FIXED);
  assert.deepEqual(r.shadow, { recommended: { ...FABLE, effort: null }, disagrees: true, decision_cost: { predictor_ms: 12 }, alternative_outcome: 'unknown' });
});

test('T36: automatic with missing or stale gate evidence refuses and runs the qualified fixed configuration', () => {
  for (const g of [{}, { ...gates, G2: { verdict: 'inconclusive' } }, { ...gates, G4: { verdict: 'pass', expires_at: '2026-11-01T00:00:00Z' } }]) {
    const r = applyMode('automatic', { fixed: FIXED, decide: () => route(request(), twoEligible), gates: g, now: NOW });
    assert.deepEqual(r.executed, FIXED);
    assert.equal(r.reasons[0].code, 'automatic-unavailable');
  }
  assert.deepEqual(gateGaps(gates, { now: NOW }), []);
  const live = applyMode('automatic', { fixed: FIXED, decide: () => route(request(), twoEligible), gates, now: NOW });
  assert.deepEqual(live.executed, { ...FABLE, effort: null });
  const refused = applyMode('automatic', { fixed: FIXED, decide: () => route(request(), ctx({ qualifications: [] })), gates, now: NOW });
  assert.equal(refused.executed, null);
  assert.equal(refused.reasons[0].code, 'automatic-refused');
});

const exception = (over = {}) => ({ verdict: 'excepted', reference: 'the amendment', expires_at: '2026-12-01T00:00:00Z', surface: 'claude', seat: 'operator', ...over });
const byException = (over = {}) => ({ G1: gates.G1, G2: exception(), G3: exception(), G4: exception(), ...over });

test('T47: a current exception covers G2-G4 and is reported as excepted, never as a pass', () => {
  assert.deepEqual(gateGaps(byException(), { now: NOW, surface: 'claude' }), []);
  assert.deepEqual(exceptedGates(byException(), { now: NOW, surface: 'claude' }), ['G2', 'G3', 'G4']);
  assert.deepEqual(exceptedGates({ ...gates, G3: exception() }, { now: NOW, surface: 'claude' }), ['G3']);
  assert.deepEqual(exceptedGates(gates, { now: NOW }), [], 'a pass is never reported as an exception');
  const r = applyMode('automatic', { fixed: FIXED, decide: () => route(request(), twoEligible), gates: byException(), now: NOW, surface: 'claude' });
  assert.deepEqual(r.executed, { ...FABLE, effort: null });
  assert.deepEqual(r.excepted, ['G2', 'G3', 'G4']);
  assert.deepEqual(r.reasons.map((x) => x.code), ['automatic-by-exception']);
  const live = applyMode('automatic', { fixed: FIXED, decide: () => route(request(), twoEligible), gates, now: NOW });
  assert.deepEqual([live.excepted, live.reasons], [[], []], 'G1-G4 passing is not by exception');
  const refused = applyMode('automatic', { fixed: FIXED, decide: () => route(request(), ctx({ qualifications: [] })), gates: byException(), now: NOW, surface: 'claude' });
  assert.equal(refused.executed, null, 'an exception opens the gate, not the decision');
  assert.equal(refused.reasons[0].code, 'automatic-refused');
});

test('T36: a gate an exception cannot cover stays a gap, and automatic runs fixed naming it', () => {
  const { reference: _reference, ...noReference } = exception();
  const { expires_at: _expires, ...noExpiry } = exception();
  const { seat: _seat, ...noSeat } = exception();
  for (const [name, g, gap] of [
    ['G1 excepted', byException({ G1: exception() }), 'G1'],
    ['no G1', { G2: exception(), G3: exception(), G4: exception() }, 'G1'],
    ['G1 passing with no expiry', byException({ G1: { verdict: 'pass' } }), 'G1'],
    ['past expiry', byException({ G2: exception({ expires_at: '2026-11-01T00:00:00Z' }) }), 'G2'],
    ['unreadable expiry', byException({ G2: exception({ expires_at: 'soon' }) }), 'G2'],
    ['no expiry', byException({ G3: noExpiry }), 'G3'],
    ['no reference', byException({ G3: noReference }), 'G3'],
    ['blank reference', byException({ G3: exception({ reference: ' ' }) }), 'G3'],
    ['no operator seat', byException({ G4: noSeat }), 'G4'],
    ['another surface', byException({ G4: exception({ surface: 'codex' }) }), 'G4'],
    ['no surface', byException({ G4: exception({ surface: null }) }), 'G4'],
  ]) {
    const r = applyMode('automatic', { fixed: FIXED, decide: () => route(request(), twoEligible), gates: g, now: NOW, surface: 'claude' });
    assert.deepEqual(r.executed, FIXED, name);
    assert.deepEqual(r.excepted, [], name);
    assert.equal(r.reasons[0].code, 'automatic-unavailable', name);
    assert.match(r.reasons[0].detail, new RegExp(`stale: ${gap};`), name);
  }
  assert.deepEqual(gateGaps({ G5: exception() }, { now: NOW, surface: 'claude', required: ['G5'] }), ['G5'], 'G5-G7 keep the pass-only rule');
});

test('T35: shadow runs the fixed baseline whatever exceptions exist and reports none', () => {
  const r = applyMode('shadow', { fixed: FIXED, decide: () => route(request(), twoEligible), gates: byException(), now: NOW, surface: 'claude' });
  assert.deepEqual([r.executed, r.excepted], [FIXED, []]);
  assert.equal(r.shadow.alternative_outcome, 'unknown');
});

test('router.mode defaults to fixed and the config rejects anything else', () => {
  assert.equal(routerMode({}), 'fixed');
  assert.equal(routerMode({ router: { mode: 'shadow' } }), 'shadow');
  const base = { orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] } };
  assert.deepEqual(validate({ ...base, router: { mode: 'shadow', workerHome: '~/.codex-router-worker' } }).filter((m) => m.startsWith('router')), []);
  const bad = validate({ ...base, router: { mode: 'fast', extra: 1 } }).filter((m) => m.startsWith('router'));
  assert.ok(bad.some((m) => m.startsWith('router.mode')));
  assert.ok(bad.some((m) => m.startsWith('router.extra')));
});

// AC2: every pairing follows fixed < shadow < automatic, including an absent local config.
import { effectiveMode, MODES } from '../lib/router/modes.mjs';
for (const main of MODES) for (const local of [...MODES, null]) {
  test(`mode ceiling: main ${main}, worktree ${local ?? 'absent'}`, () => {
    const r = effectiveMode({ router: { mode: main } }, local ? { router: { mode: local } } : null, 'worktree:trial');
    const raise = local && MODES.indexOf(local) > MODES.indexOf(main);
    assert.equal(r.mode, raise || !local ? main : local);
    assert.equal(r.source, raise || !local ? 'main' : 'worktree:trial');
    assert.deepEqual(r.reasons.map(x => x.code), raise ? ['mode-raise-refused'] : []);
    if (raise) { assert.match(r.reasons[0].detail, new RegExp(`requested ${local}`)); assert.match(r.reasons[0].detail, new RegExp(`ceiling is ${main}`)); }
  });
}
