// Router S6 (T11, T12, T45, T46): guarded prediction, fallback records and the launch guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundedPredict, launchGuard, tupleHash, validFallback } from '../lib/router/fallback.mjs';
import { OPUS, FABLE, LOW, request, qual } from './helpers/router-fixture.mjs';

const NOW = Date.parse('2026-11-03T00:00:00Z');
const eligible = [{ ...OPUS, effort: null }, { ...FABLE, effort: null }];
const fallback = { id: 'fb-opus', ...OPUS, effort: null, roles: ['implement'], consequence: 'high', valid_until: '2026-12-01T00:00:00Z', authority: 'operator:fallback-v1' };
const quals = [qual(OPUS), qual(FABLE)];
const ctx = { fallback, request: request(), now: NOW, qualifications: quals };
const codes = (r) => r.reasons.map((x) => x.code);

test('T11: a timeout, an error or a malformed answer uses the valid fallback, else refuses with reasons', async () => {
  const slow = await boundedPredict(() => new Promise((ok) => setTimeout(() => ok(FABLE), 200)), eligible, { ...ctx, timeoutMs: 20 });
  assert.deepEqual([slow.source, slow.choice], ['fallback', { ...OPUS, effort: null }]);
  assert.deepEqual(codes(slow), ['predictor-timeout', 'fallback-used']);
  assert.ok(Number.isFinite(slow.overhead_ms), 'the overhead is recorded');
  for (const predictor of [() => { throw new Error('crash'); }, () => 'opus', () => ({ harness: 'codex', model: 'gpt-unknown' })]) {
    assert.equal((await boundedPredict(predictor, eligible, ctx)).source, 'fallback');
  }
  const none = await boundedPredict(() => null, eligible, { ...ctx, fallback: null });
  assert.deepEqual([none.source, none.choice], ['held', null]);
  assert.deepEqual(codes(none), ['predictor-malformed', 'no-fallback']);
});

test('a fallback is on the eligibility scale: it must cover what the work requires, and a medium record covers nothing', () => {
  const low = { ...fallback, consequence: 'low' };
  assert.equal(validFallback(low, request({ declared: { ...LOW } }), { now: NOW, qualifications: quals }).valid, true);
  assert.deepEqual(validFallback(low, request({ declared: { ...LOW, ambiguity: 'high' } }), { now: NOW, qualifications: quals }).reasons.map((x) => x.code), ['fallback-consequence'], 'any high field requires high coverage');
  assert.deepEqual(validFallback({ ...fallback, consequence: 'medium' }, request({ declared: { ...LOW } }), { now: NOW, qualifications: quals }).reasons.map((x) => x.code), ['fallback-consequence']);
});

test('an expired qualification is not in force: the fallback is revoked and the launch guard refuses', () => {
  const expired = [qual(OPUS, { expires_at: '2026-11-01T00:00:00Z' })];
  assert.deepEqual(validFallback(fallback, request(), { now: NOW, qualifications: expired }).reasons.map((x) => x.code), ['fallback-revoked']);
  const choice = { ...OPUS, effort: null };
  assert.deepEqual(launchGuard({ choice }, { recorded: { tuple_hash: tupleHash(choice), source: 'router' }, qualifications: expired, request: request(), now: NOW }).reasons.map((x) => x.code), ['qualification-revoked']);
});

test('T12: a proposal carrying a new host, permission or budget cannot change eligibility or the grant', async () => {
  const r = await boundedPredict(() => ({ ...FABLE, host: 'evil.example', permissions: ['network'], budget_usd: 500 }), eligible, ctx);
  assert.equal(r.source, 'predictor');
  assert.deepEqual(r.choice, { ...FABLE, effort: null });
  assert.deepEqual(r.ignored, ['host', 'permissions', 'budget_usd']);
  assert.deepEqual(codes(r), ['proposal-fields-ignored']);
});

test('T45: an expired, unauthorized, out-of-role or revoked fallback is no fallback', () => {
  assert.equal(validFallback(fallback, request(), { now: NOW, qualifications: quals }).valid, true);
  for (const [bad, code, q] of [[{ ...fallback, valid_until: '2026-11-01T00:00:00Z' }, 'fallback-expired', quals], [{ ...fallback, authority: null }, 'fallback-unauthorized', quals],
    [{ ...fallback, roles: ['review'] }, 'fallback-role', quals], [{ ...fallback, consequence: 'low' }, 'fallback-consequence', quals], [fallback, 'fallback-revoked', [qual(FABLE)]]]) {
    const r = validFallback(bad, request(), { now: NOW, qualifications: q });
    assert.equal(r.valid, false, code);
    assert.ok(codes(r).includes(code), code);
  }
});

test('T46: launch needs a recorded decision for this exact tuple, a current qualification and no early receipt', () => {
  const decision = { outcome: 'selected', choice: { ...OPUS, effort: null }, receipt: null };
  const recorded = { tuple_hash: tupleHash(decision.choice), source: 'predictor' };
  assert.equal(launchGuard(decision, { recorded, qualifications: quals, request: request(), now: NOW }).launch, true);
  assert.deepEqual(codes(launchGuard(decision, { recorded: null, qualifications: quals, request: request() })), ['decision-not-recorded']);
  assert.deepEqual(codes(launchGuard({ ...decision, choice: { ...FABLE, effort: null } }, { recorded, qualifications: quals, request: request() })), ['tuple-tampered']);
  assert.deepEqual(codes(launchGuard({ ...decision, receipt: { observation: 'confirmed' } }, { recorded, qualifications: quals, request: request() })), ['receipt-before-launch']);
  assert.deepEqual(codes(launchGuard(decision, { recorded, qualifications: [qual(FABLE)], request: request() })), ['qualification-revoked']);
  // A fallback revoked between choice and launch stops the launch.
  const viaFallback = { tuple_hash: tupleHash(decision.choice), source: 'fallback' };
  assert.equal(launchGuard(decision, { recorded: viaFallback, qualifications: quals, fallback: { ...fallback, authority: null }, request: request(), now: NOW }).launch, false);
});
