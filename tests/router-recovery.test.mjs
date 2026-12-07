// Router S9 (T17–T20): bounded recovery contracts. Conditional: these prove the contract, not that recovery helps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideRecovery, handoff, recoveryOptions } from '../lib/router/recovery.mjs';
import { DispatchController } from '../lib/router/dispatch-keys.mjs';
import { beginAttempt, bugbashContext, completeAttempt, drainPinnedRecoveryDecision, readAttempts, recoveryNote, rungsOf } from '../lib/router/attempts.mjs';
import { profileById, profileConfig } from '../lib/router/profiles.mjs';
import { beginRouted, recoveryRoute } from '../ops/dispatch_headless.mjs';
import { BF, ORDINARY, ciPending, ended, ladderProject, launched } from './helpers/bugbash-ladder.mjs';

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

// ── The bugbash ladder (T-MXAB59JRSQSG; docs/BUGBASH.md, "Bash"). A scoped operator exception, never a pass: these prove
// the controller climbs only under it and stops where it must, not that a higher rung rescues.

const held = (d) => d.reasons.map((r) => `${r.code}${r.stop ? `/${r.stop}` : ''}`).join(', ');

test('a third rung launches after two verified failures', (t) => {
  const f = ladderProject(t);
  f.except();
  const one = launched(f, 'r1');
  assert.deepEqual([one.attempt.rung, one.attempt.profile], [1, 'sonnet-high'], 'the first attempt runs on rung 1, whatever the Router preferred');
  // The rung fails, verified by the independent check: its reproducer is still pending and still failing.
  const afterOne = ended(f, 'r1');
  assert.equal(afterOne.stderr, '');
  assert.deepEqual(afterOne.launches, [], 'the monitor records the rung and leaves the next to the drain');
  assert.deepEqual(rungsOf(readAttempts(f.main, f.artifact())).map((r) => [r.rung, r.failure.class, r.failure.source, r.cost_usd]), [[1, 'local-code-error', 'pending-reproducer-still-marked', 1]]);
  // The drain's next dispatch: the Router hands rung 2 the same branch and pull request with rung 1's diagnostics.
  const two = launched(f, 'r2');
  assert.deepEqual([two.attempt.rung, two.attempt.profile, two.decision.recovery.authority, two.decision.recovery.pr], [2, 'opus-high', 'bugbash-exception', 'https://example.invalid/pull/1']);
  const brief = recoveryNote({ attempt: two.decision.recovery.attempt, cap: two.decision.recovery.cap, bugbash: true, diagnostics: two.decision.recovery.diagnostics });
  assert.match(brief, /Bugbash rung 2 of 3: if this rung fails with a verified failure, the next rung continues from here/);
  assert.match(brief, /pending-reproducer-still-marked/, 'the successor is given the earlier rung\'s diagnostics');
  assert.equal(ended(f, 'r2').launches.length, 0);
  const three = launched(f, 'r3');
  assert.deepEqual([three.attempt.rung, three.attempt.profile, three.attempt.choice.harness], [3, 'astra-high', 'codex'], 'the climb crosses vendors along the ladder');
  assert.deepEqual(three.decision.recovery.diagnostics.map((r) => [r.rung, r.profile, r.failure.class]), [[1, 'sonnet-high', 'local-code-error'], [2, 'opus-high', 'local-code-error']]);
  assert.match(recoveryNote({ attempt: 3, cap: 3, bugbash: true }), /Bugbash rung 3 of 3: this is the top rung/);
  ended(f, 'r3');
  const after = launched(f, 'r4');
  assert.equal(after.decision.outcome, 'held');
  assert.match(held(after.decision), /recovery-held\/bugbash-exhausted/);
  assert.equal(readAttempts(f.main, f.artifact()).attempts.length, 3);
});

test('an ineligible rung is skipped without spending an attempt, and the climb stops past the top eligible rung', (t) => {
  const f = ladderProject(t);
  f.except();
  // opus-high is not eligible now (not activated, or not qualified for this consequence): rung 2 is passed over.
  f.decision.eligible = f.decision.eligible.filter((c) => c.profile !== 'opus-high');
  launched(f, 'r1');
  ended(f, 'r1');
  const next = launched(f, 'r2');
  assert.deepEqual([next.attempt.rung, next.attempt.profile], [3, 'astra-high']);
  assert.match(next.decision.reasons[0].detail, /skipped opus-high: not eligible now/);
  ended(f, 'r2');
  assert.match(held(launched(f, 'r3').decision), /bugbash-exhausted/, 'two attempts, and no rung is left above the top one');
});

test('bugbash ladder needs the exception', (t) => {
  const f = ladderProject(t);
  // Policy without an exception: the Router's own choice runs first, and two attempts are all there are.
  const one = launched(f, 'r1');
  assert.equal(one.attempt.profile, 'fable-medium', 'no rung 1 without the exception');
  assert.equal(one.attempt.rung, undefined);
  ended(f, 'r1');
  const two = launched(f, 'r2');
  assert.equal(two.decision.recovery.authority, 'operator-exception', 'the shared allowance\'s one configured successor');
  assert.equal(ended(f, 'r2').launches.length, 0, 'a second failure starts nothing');
  assert.match(held(launched(f, 'r3').decision), /recovery-held/);
  // A recovery claiming the ladder's authority is refused at the record itself, without the exception.
  const state = readAttempts(f.main, f.artifact());
  assert.throws(() => beginAttempt({ main: f.main, artifact: f.artifact(), id: 'forged', choice: profileConfig(profileById('astra-high')), acceptance: f.acceptance, branch: 'fix', grant: 'grant',
    recovery: { predecessor: state.attempts.at(-1).id, attempt: 3, reference: 'grant', artifact: f.artifact(), authority: 'bugbash-exception', exception: 'bugbash-1' } }), /two worker attempts used/);
  // An exception for a ladder the policy does not name opens nothing.
  const g = ladderProject(t);
  g.except({ ladder: ['opus-high', 'sonnet-high', 'astra-high'] });
  const ctx = bugbashContext({ main: g.main, task: BF, env: g.env });
  assert.equal(ctx.in_force, false);
  assert.match(ctx.reasons[0], /covers the ladder opus-high > sonnet-high > astra-high, not the policy's sonnet-high > opus-high > astra-high/);
});

test('other drains keep two attempts', (t) => {
  const f = ladderProject(t);
  f.except();
  // ORDINARY is in the same backlog but in no bugbash initiative: the exception for EN-BUGBASHINIT1 does not reach it.
  assert.equal(bugbashContext({ main: f.main, task: ORDINARY, env: f.env }), null);
  const route = (id) => recoveryRoute({ main: f.main, task: ORDINARY, artifact: f.artifact(ORDINARY), dir: f.wt, decision: f.decision, activation: f.activation, env: f.env, gatesFor: f.gatesFor });
  const first = route().decision;
  assert.equal(first.choice.profile, 'fable-medium');
  beginRouted({ main: f.main, task: ORDINARY, artifact: f.artifact(ORDINARY), id: 'o1', choice: first.choice, acceptance: f.acceptance, branch: 'fix', grant: 'grant', env: f.env });
  completeAttempt({ main: f.main, artifact: f.artifact(ORDINARY), id: 'o1', failure: { verified: true, class: 'local-code-error' }, pending_ci: false, usage: { cost_usd: 1 } });
  const second = route().decision;
  beginRouted({ main: f.main, task: ORDINARY, artifact: f.artifact(ORDINARY), id: 'o2', choice: second.choice, acceptance: f.acceptance, branch: 'fix', grant: 'grant', recovery: second.recovery, env: f.env });
  completeAttempt({ main: f.main, artifact: f.artifact(ORDINARY), id: 'o2', failure: { verified: true, class: 'local-code-error' }, pending_ci: false, usage: { cost_usd: 1 } });
  const third = route().decision;
  assert.deepEqual([third.outcome, third.reasons[0].detail], ['held', 'two worker attempts used; operator report required']);
  assert.throws(() => beginRouted({ main: f.main, task: ORDINARY, artifact: f.artifact(ORDINARY), id: 'o3', choice: second.choice, acceptance: f.acceptance, branch: 'fix', grant: 'grant', env: f.env }), /two worker attempts used/);
  assert.match(recoveryNote({ diagnostics: [] }), /This is the final worker attempt\.\n\[\]$/, 'the shared allowance\'s note is unchanged');
  // The bash's own member outside its drain: a standalone dispatch, or another drain that holds it, keeps two attempts.
  for (const drain of [undefined, 'en-anotherdrain']) {
    const env = { ...f.env, ORBIT_DRAIN_ID: drain };
    const ctx = bugbashContext({ main: f.main, task: BF, env });
    assert.deepEqual([ctx.in_force, ctx.cap], [false, 2], String(drain));
    assert.match(ctx.reasons[0], /runs only in its initiative's own drain/);
  }
});

test('an infrastructure failure stops the ladder', (t) => {
  const f = ladderProject(t);
  f.except();
  launched(f, 'r1');
  // The worker crashed (no verified failure): nothing hands off, and the next launch is held, not escalated.
  assert.equal(ended(f, 'r1', { code: 1 }).launches.length, 0);
  const next = launched(f, 'r2');
  assert.equal(next.decision.outcome, 'held');
  assert.match(next.decision.reasons[0].detail, /no verified implementation failure; use the infrastructure or requirements recovery path/);
  // CI still running: no competing repair, whatever the ladder allows.
  const g = ladderProject(t);
  g.except();
  launched(g, 'r1');
  assert.equal(ended(g, 'r1', { execute: ciPending }).launches.length, 0);
  assert.match(launched(g, 'r2').decision.reasons[0].detail, /CI is pending or unknown/);
  // A live predecessor: the ladder never starts a second writer.
  const h = ladderProject(t);
  h.except();
  launched(h, 'r1');
  assert.match(launched(h, 'r2').decision.reasons[0].detail, /predecessor ownership is live or uncertain/);
});

test('an explicit --profile pin keeps precedence over the ladder, with the ladder\'s attempts', (t) => {
  const f = ladderProject(t);
  f.except();
  const pin = profileConfig(profileById('opus-high'));
  for (const n of [1, 2]) {
    beginAttempt({ main: f.main, artifact: f.artifact(), id: `p${n}`, choice: pin, acceptance: f.acceptance, branch: 'fix', grant: 'grant', drainPinned: true,
      bugbash: bugbashContext({ main: f.main, task: BF, state: readAttempts(f.main, f.artifact()), env: f.env }),
      recovery: n === 1 ? null : drainPinnedRecoveryDecision(readAttempts(f.main, f.artifact()), f.activation, { choice: pin, gates: f.gatesFor('claude'),
        bugbash: bugbashContext({ main: f.main, task: BF, state: readAttempts(f.main, f.artifact()), env: f.env, pinned: 'opus-high' }) }).recovery });
    completeAttempt({ main: f.main, artifact: f.artifact(), id: `p${n}`, failure: { verified: true, class: 'local-code-error' }, pending_ci: false, usage: { cost_usd: 1 } });
  }
  const state = readAttempts(f.main, f.artifact());
  const ctx = bugbashContext({ main: f.main, task: BF, state, env: f.env, pinned: 'opus-high' });
  const third = drainPinnedRecoveryDecision(state, f.activation, { choice: pin, gates: f.gatesFor('claude'), bugbash: ctx });
  assert.deepEqual([third.outcome, third.recovery.attempt, third.recovery.authority, third.choice.model], ['selected', 3, 'drain-pinned-profile', pin.model], 'the pin runs the third attempt, not rung 3');
  const climb = drainPinnedRecoveryDecision(state, f.activation, { choice: profileConfig(profileById('astra-high')), gates: f.gatesFor('claude'), bugbash: ctx });
  assert.match(climb.reasons[0].detail, /requires the same pinned profile/);
  f.withdraw('bugbash-1');
  const withdrawn = drainPinnedRecoveryDecision(state, f.activation, { choice: pin, gates: f.gatesFor('claude'), bugbash: bugbashContext({ main: f.main, task: BF, state, env: f.env, pinned: 'opus-high' }) });
  assert.equal(withdrawn.reasons[0].detail, 'two worker attempts used; operator report required');
});
