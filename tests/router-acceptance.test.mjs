// Router S5 (T15, T16, T33, T34): the independent acceptance contract over hand-built contracts and evidence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { benefitVerdict, contractHash, evaluate, promotion, reviseContract } from '../lib/router/acceptance.mjs';

const contract = {
  id: 'AC-ROUTER-1', version: 1, owner: 'requirements-owner', behaviors: ['refuses an empty eligible set'],
  invariants: ['no launch without a decision'], negative_cases: ['predictor proposes an ineligible model'], consequence: 'high',
  required_evidence: ['ac-checks', 'independent-negative', 'ci-ok'], unobservable: ['provider backend snapshot'],
};
const h = contractHash(contract);
const item = (kind, source, pass, contract_hash = h) => ({ kind, source, pass, contract_hash });
const codes = (r) => r.reasons.map(x => x.code);

test('T15: a candidate\'s own passing tests never outweigh a failing independent negative check', () => {
  const worker = [item('ac-checks', 'worker', true), item('candidate-tests', 'worker', true)];
  const r = evaluate(contract, [...worker, item('ac-checks', 'independent', true), item('ci-ok', 'independent', true), item('independent-negative', 'independent', false)]);
  assert.equal(r.state, 'failed');
  assert.ok(codes(r).includes('independent-check-failed'));
  assert.ok(codes(r).includes('worker-evidence-not-acceptance'));
  // Worker evidence alone, however green, leaves evaluation pending rather than accepted.
  assert.equal(evaluate(contract, worker).state, 'evaluation-pending');
  // An inconclusive independent check is named, and still not acceptance.
  const unsure = evaluate(contract, [item('ac-checks', 'independent', true), item('ci-ok', 'independent', true), item('independent-negative', 'independent', null)]);
  assert.equal(unsure.state, 'evaluation-pending');
  assert.match(unsure.reasons.at(-1).detail, /independent-negative inconclusive/);
  const all = evaluate(contract, ['ac-checks', 'independent-negative', 'ci-ok'].map(k => item(k, 'independent', true)));
  assert.equal(all.state, 'provisionally-accepted');
});

test('T16: deleting a failing test or editing a criterion leaves the original contract authoritative', () => {
  const weakened = { ...contract, negative_cases: [], required_evidence: ['ac-checks', 'ci-ok'] };
  const refused = reviseContract(contract, weakened, { approved_by: 'implementation-worker' });
  assert.equal(refused.changed, false);
  assert.equal(refused.contract, contract);
  assert.deepEqual(codes(refused), ['contract-change-unapproved']);
  // Evidence produced against the worker's edited contract does not count under the authoritative one.
  const edited = contractHash(weakened);
  const r = evaluate(contract, [item('ac-checks', 'independent', true, edited), item('ci-ok', 'independent', true, edited)]);
  assert.equal(r.state, 'evaluation-pending');
  assert.ok(codes(r).includes('evidence-other-contract'));
  // The owner can approve a new version; it is a different condition that needs re-evaluation.
  const approved = reviseContract(contract, { ...contract, negative_cases: [...contract.negative_cases, 'stale fallback'] }, { approved_by: 'requirements-owner' });
  assert.equal(approved.contract.version, 2);
  assert.notEqual(contractHash(approved.contract), h);
  assert.equal(evaluate(approved.contract, ['ac-checks', 'independent-negative', 'ci-ok'].map(k => item(k, 'independent', true))).state, 'evaluation-pending');
});

test('T33: green control tests with an underpowered or unagreed comparison leave product benefit inconclusive', () => {
  const powered = { n: 40, required_n: 40, margin: 0.05, meaningful_gain: 0.2, quality_delta: 0, quality_lower_bound: -0.02, resource_gain: 0.3 };
  assert.deepEqual(benefitVerdict({ ...powered, n: 12 }, { implementation: 'pass' }).benefit, 'inconclusive');
  assert.equal(benefitVerdict({ ...powered, n: 12 }, { implementation: 'pass' }).implementation, 'pass', 'the two verdicts stay separate');
  assert.deepEqual(codes(benefitVerdict({ ...powered, margin: null })), ['policy-missing']);
  assert.equal(benefitVerdict(powered).benefit, 'go');
  assert.equal(benefitVerdict({ ...powered, quality_delta: -0.1, quality_lower_bound: -0.12 }).benefit, 'no-go');
  assert.equal(benefitVerdict({ ...powered, resource_gain: 0.1 }).benefit, 'inconclusive');
});

test('T34: a cheaper first call with worse defects or repair is refused promotion on the complete path', () => {
  const incumbent = { first_call: 10, repair: 2, defects: 1, accepted: 20 };
  const cheapButWorse = { first_call: 4, repair: 12, defects: 4, accepted: 20 };
  const r = promotion(cheapButWorse, incumbent);
  assert.equal(r.promote, false);
  assert.deepEqual(codes(r), ['defects-worse', 'complete-path-costlier', 'first-call-saving-not-enough']);
  assert.equal(promotion({ first_call: 6, repair: 2, defects: 1, accepted: 20 }, incumbent).promote, true);
  assert.equal(promotion({ first_call: 6, repair: 2, defects: 0, accepted: 0 }, incumbent).promote, false, 'no accepted units: defect rate unknown, never better');
});
