// Router S4 (T13, T14, T43, T44): reservations against an explicit grant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Allowance, withReservation } from '../lib/router/reservations.mjs';

const grant = (over = {}) => ({ version: 1, limit: 10, unit: 'units', ...over });
const codes = (r) => r.reasons.map((x) => x.code);

test('T13: two siblings racing for room enough for one reserve exactly one', () => {
  const a = new Allowance(grant({ limit: 6 }));
  const seen = a.state.revision;   // both siblings read the same revision
  assert.equal(a.reserve('sibling-1', 5, { expectedRevision: seen }).status, 'reserved');
  const late = a.reserve('sibling-2', 5, { expectedRevision: seen });
  assert.equal(late.status, 'conflict');
  const retry = a.reserve('sibling-2', 5, { expectedRevision: a.state.revision });
  assert.equal(retry.status, 'hold');
  assert.deepEqual(codes(retry), ['hard-limit']);
});

test('T14: cancelling after partial use releases the unused room once and keeps what was spent', () => {
  const a = new Allowance(grant());
  a.reserve('child', 6);
  const first = a.settle('child', 2);
  assert.deepEqual([first.status, first.released], ['settled', 4]);
  assert.equal(a.settle('child', 2).status, 'already-settled', 'no second refund');
  assert.equal(a.state.spent, 2);
  assert.equal(a.remaining(), 8);
  const delayed = new Allowance(grant());
  delayed.reserve('slow', 4);
  assert.equal(delayed.settle('slow', null).status, 'pending-usage');
  assert.equal(delayed.remaining(), 6, 'delayed usage keeps the reservation held');
});

test('T43: an advisory target crossed under an available hard grant warns and keeps the qualified choice', () => {
  const a = new Allowance(grant({ advisory_target: 3 }));
  const r = a.reserve('child', 5);
  assert.equal(r.status, 'reserved');
  assert.deepEqual(codes(r), ['advisory-target']);
  const decision = { outcome: 'selected', choice: { harness: 'claude', model: 'claude-opus-5-5[1m]', effort: null } };
  const applied = withReservation(decision, r);
  assert.deepEqual([applied.outcome, applied.choice], ['selected', decision.choice], 'no downshift');
});

test('T44: a hard limit holds without spending past it; delayed usage and an extension keep history', () => {
  const a = new Allowance(grant({ limit: 5 }));
  a.reserve('first', 4);
  const over = a.reserve('second', 3);
  assert.equal(over.status, 'hold');
  assert.equal(withReservation({ outcome: 'selected', choice: { model: 'x' } }, over).outcome, 'held');
  assert.equal(a.extend(12).status, 'refused', 'no extension is invented');
  a.settle('first', 4);
  assert.equal(a.extend(12, { authorized_by: 'operator' }).version, 2);
  assert.equal(a.state.spent, 4, 'earlier spending is not rewritten');
  assert.equal(a.reserve('second', 3).status, 'reserved');
  assert.equal(a.state.reservations.second.grant_version, 2);
  // Missing telemetry is never a free pass.
  assert.deepEqual(codes(new Allowance(grant()).reserve('unknown', null)), ['telemetry-missing']);
  assert.equal(new Allowance(grant({ approved_bound: 2 })).reserve('bounded', null).status, 'reserved');
});
