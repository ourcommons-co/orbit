// Router S9 (T17–T20): bounded recovery contracts. Conditional: these prove the contract, not that recovery helps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideRecovery, handoff, recoveryOptions } from '../lib/router/recovery.mjs';
import { DispatchController } from '../lib/router/dispatch-keys.mjs';

const codes = (r) => r.reasons.map((x) => x.code);
const failure = (cls, inputs = 'in-1') => ({ class: cls, inputs });

test('T17: only the controller\'s permitted choice runs, and escalation is not assumed to win', () => {
  assert.deepEqual(recoveryOptions(failure('local-code-error')).options, ['repair', 'stop']);
  const noEvidence = recoveryOptions(failure('inadequate-capability'));
  assert.deepEqual(noEvidence.options, ['replan', 'stop'], 'a model change needs qualified rescue evidence');
  assert.equal(noEvidence.excluded[0].reason.code, 'no-rescue-evidence');
  const withEvidence = recoveryOptions(failure('inadequate-capability'), { rescueEvidence: [{ failure_class: 'inadequate-capability', qualified: true }] });
  assert.ok(withEvidence.options.includes('change-configuration'));
  const r = decideRecovery({ failure: failure('local-code-error'), choice: { action: 'repair', by: 'controller' } });
  assert.deepEqual([r.action, r.outcome], ['repair', 'recovering']);
  const wrong = decideRecovery({ failure: failure('local-code-error'), choice: { action: 'change-configuration', by: 'controller' } });
  assert.deepEqual([wrong.action, wrong.outcome], ['stop', 'unresolved']);
  assert.deepEqual(codes(wrong), ['recovery-not-permitted']);
});

test('T18: a help request cannot expand the grant, repeat a failed action or pass the cap; costs carry forward', () => {
  const state = { attempts: [{ action: 'repair', inputs: 'in-1' }], spent: 7 };
  const greedy = decideRecovery({ failure: failure('local-code-error'), request: { action: 'repair', expand_grant: true }, choice: { action: 'repair', by: 'worker' }, state });
  assert.deepEqual(codes(greedy), ['grant-expansion-refused', 'worker-cannot-choose']);
  assert.equal(greedy.action, 'stop');
  const repeat = decideRecovery({ failure: failure('local-code-error'), choice: { action: 'repair', by: 'controller' }, state });
  assert.deepEqual([repeat.action, repeat.excluded[0].reason.code], ['stop', 'repeat-without-new-information']);
  const fresh = decideRecovery({ failure: failure('local-code-error', 'in-2'), choice: { action: 'repair', by: 'controller' }, state });
  assert.equal(fresh.action, 'repair', 'new information permits another repair');
  assert.equal(fresh.state.spent, 7, 'earlier spending is kept');
  const capped = decideRecovery({ failure: failure('local-code-error', 'in-3'), choice: { action: 'repair', by: 'controller' }, state: fresh.state, cap: 2 });
  assert.deepEqual([capped.action, capped.outcome, capped.excluded[0].reason.code], ['stop', 'unresolved', 'recovery-cap']);
});

test('T19: a verified handoff keeps base, artifact and diagnostics with exactly one writer', () => {
  const c = new DispatchController();
  c.lease('wt');
  const lease = c.lease('wt');
  const h = handoff({ base: 'abc', artifact: 'art-2', diagnostics: ['test x failed'], spent: 9, lease }, { controller: c, worktree: 'wt', currentBase: 'abc', context: { plan: 'rev-3' }, requiredContext: ['plan'] });
  assert.equal(h.transferred, true);
  assert.deepEqual(h.successor, { base: 'abc', artifact: 'art-2', diagnostics: ['test x failed'], spent: 9, lease: h.successor.lease, context: { plan: 'rev-3' } });
  assert.equal(c.write('wt', h.successor.lease), 'written');
  assert.equal(c.write('wt', lease), 'fenced', 'the writer that handed off is fenced');
  assert.equal(c.write('wt', lease - 1), 'fenced', 'the earlier writer stays fenced');
});

test('T19: the transfer survives a restarted controller', () => {
  const c = new DispatchController();
  const lease = c.lease('wt');
  const h = handoff({ base: 'abc', artifact: 'a', diagnostics: [], spent: 0, lease }, { controller: c, worktree: 'wt', currentBase: 'abc' });
  const restarted = new DispatchController(c.save());
  assert.deepEqual([restarted.write('wt', lease), restarted.write('wt', h.successor.lease)], ['fenced', 'written']);
});

test('T20: sibling edits, a moved base or missing context refuse the transfer with evidence', () => {
  const c = new DispatchController();
  const lease = c.lease('wt');
  const h = handoff({ base: 'abc', artifact: 'art-2', diagnostics: [], spent: 1, lease }, { controller: c, worktree: 'wt', currentBase: 'def', foreignEdits: ['src/a.mjs'], context: {}, requiredContext: ['plan'] });
  assert.equal(h.transferred, false);
  assert.deepEqual(codes(h), ['base-moved', 'conflicting-edits', 'context-missing']);
  assert.equal(c.write('wt', lease), 'written', 'a refused transfer leaves the writer in place');
  assert.deepEqual(codes(handoff({ base: 'abc', artifact: 'a', diagnostics: [], spent: 0, lease: null }, { currentBase: 'abc' })), ['no-writer-lease']);
});

test('T20: a fenced writer or an unverifiable lease cannot hand off', () => {
  const c = new DispatchController();
  const stale = c.lease('wt');
  const current = c.lease('wt');
  const state = { base: 'abc', artifact: 'a', diagnostics: [], spent: 0 };
  assert.deepEqual(codes(handoff({ ...state, lease: stale }, { controller: c, worktree: 'wt', currentBase: 'abc' })), ['lease-not-current']);
  assert.equal(c.write('wt', current), 'written', 'the refused stale handoff mints nothing');
  assert.deepEqual(codes(handoff({ ...state, lease: current }, { currentBase: 'abc' })), ['lease-not-current'], 'no controller, so nothing can fence the predecessor');
  assert.deepEqual(codes(handoff({ ...state, lease: current }, { controller: c, worktree: 'other', currentBase: 'abc' })), ['lease-not-current'], 'a lease on another worktree is no lease here');
});
