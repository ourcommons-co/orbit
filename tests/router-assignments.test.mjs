// Router S2 (T39, T40): persisted stage assignments over the shipped durable-plan store. Each case writes a real
// plan with `writePlan`, resolves a stage with `resolveStage`, records the returned revise input and reads it back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { planPaths, readPlan, writePlan } from '../lib/durable-plan-store.mjs';
import { resolveStage, stageHistory, toProfile } from '../lib/router/assignments.mjs';
import { fixture, actor, task as boundTask, createInput } from './helpers/durable-plan-fixture.mjs';
import { OPUS, FABLE, SOL, LOW, request, ctx, qual, unreachable, scoring } from './helpers/router-fixture.mjs';
import { MODELS } from '../chain/harnesses.mjs';

import { fixtureActivation } from './helpers/practical-router.mjs';
import { recordGrant, withdrawGrant } from '../lib/router/grants.mjs';
import { stageRoute } from '../lib/durable-plan-dispatch.mjs';
import { activationFile } from '../lib/router/activation.mjs';
import { POLICY_VERSION, profileById, profileConfig } from '../lib/router/profiles.mjs';

const refs = { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1', scope: 'fixture acceptance' };
const initiative = { kind: 'initiative', id: 'EN-INITIATIVE1' };
const twoEligible = (over = {}) => ctx({ qualifications: [qual(OPUS), qual(FABLE)], incumbents: [OPUS, FABLE], ...over });

function store(t, input = createInput()) {
  const f = fixture(t), at = { cwd: f.worktree, home: f.home };
  let plan = writePlan('create', input, { ...at, expectedRevision: 0 }).plan;
  const write = (op, data) => { plan = writePlan(op, { writer: actor, reason: `fixture ${op}`, ...data }, { ...at, planId: plan.plan_id, expectedRevision: plan.revision }).plan; return plan; };
  const read = () => readPlan({ ...at, planId: plan.plan_id }).plan;
  return { f, write, read, get plan() { return plan; } };
}
const record = (s, r) => s.write('revise', { assignments: [r.record] });
const steps = (list) => list.map(([id, text, status, extra = {}]) => ({ id, text, status, ...extra }));

test('T39: a recorded assignment is reused through rename, reorder, progress and whole-array replacement with no prediction', (t) => {
  const s = store(t);
  const first = resolveStage(s.plan, { stepId: 'build', scope: boundTask, request: request(), refs }, twoEligible({ predictor: scoring({ 'claude-fable-5-1[1m]': 2 }) }));
  assert.equal(first.operation, 'select');
  assert.equal(first.outcome, 'selected');
  assert.deepEqual(first.record.requested, toProfile({ ...FABLE, effort: null }));
  record(s, first);
  // Rename and reorder the steps, mark progress: same ids, same semantic revision.
  s.write('update', { steps: steps([['verify', 'Verify it', 'pending', { depends_on: ['build'] }], ['build', 'Build it well', 'in_progress']]) });
  s.write('update', { steps: steps([['verify', 'Verify it', 'in_progress', { depends_on: ['build'] }], ['build', 'Build it well', 'completed']]) });
  const again = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: request(), refs }, twoEligible({ predictor: unreachable }));
  assert.equal(again.operation, 'revalidate');
  assert.equal(again.outcome, 'reused');
  assert.deepEqual(again.decision.choice, { ...FABLE, effort: null });
  assert.equal(again.record, null, 'revalidation records nothing');
});

test('T48: the stored assignment carries the admission label and the qualification\'s authority and reference', (t) => {
  const s = store(t);
  const granted = qual(FABLE, { authority: 'operator-exception', reference: 'amendment:3', consequence: 'low' });
  const exceptions = [{ ...FABLE, roles: ['implement'], authorized_by: 'operator', reference: 'amendment:3' }];
  const r = resolveStage(s.plan, { stepId: 'build', scope: boundTask, request: request({ declared: { ...LOW } }), refs }, ctx({ qualifications: [granted], incumbents: [], exceptions }));
  assert.equal(r.outcome, 'selected');
  record(s, r);
  const stored = stageHistory(s.read(), 'build', boundTask).at(-1);
  assert.deepEqual([stored.admission, stored.qualification_ref, stored.qualification_authority, stored.qualification_reference], ['exception', granted.id, 'operator-exception', 'amendment:3']);
});

test('an assignment without those labels still records; a blank one is refused', (t) => {
  const s = store(t);
  const r = resolveStage(s.plan, { stepId: 'build', scope: boundTask, request: request(), refs }, ctx());
  const { admission: _a, qualification_authority: _q, qualification_reference: _r, ...bare } = r.record;
  s.write('revise', { assignments: [bare] });
  assert.equal(stageHistory(s.read(), 'build', boundTask).at(-1).admission, undefined);
  assert.throws(() => s.write('revise', { assignments: [{ ...bare, qualification_authority: ' ' }] }), /invalid assignment qualification_authority/);
});

test('two bindings reuse their own recorded build choices without prediction or writes', (t) => {
  const nextTask = { kind: 'task', id: 'T-NEXT' };
  const s = store(t, { ...createInput(), bindings: [boundTask, nextTask] });
  const choices = [[boundTask, FABLE], [nextTask, OPUS]];
  for (const [scope, choice] of choices) {
    record(s, resolveStage(s.read(), { stepId: 'build', scope, request: request(), refs }, twoEligible({ predictor: scoring({ [choice.model]: 2 }) })));
  }
  const before = s.read();
  const path = planPaths(before.identity, { home: s.f.home }).record;
  const bytes = readFileSync(path);
  for (const [scope, choice] of choices) {
    const reused = resolveStage(s.read(), { stepId: 'build', scope, request: request(), refs }, twoEligible({ predictor: unreachable }));
    assert.equal(reused.state, 'needs_revalidation');
    assert.equal(reused.operation, 'revalidate');
    assert.equal(reused.outcome, 'reused');
    assert.deepEqual(reused.decision.choice, { ...choice, effort: null });
    assert.equal(reused.record, null);
  }
  // An ineligible earlier binding must hold, even when the other binding's choice remains eligible.
  const held = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: request(), refs }, ctx({ predictor: unreachable }));
  assert.equal(held.outcome, 'held');
  assert.equal(held.operation, 'revalidate');
  assert.equal(held.record, null);
  assert.deepEqual(s.read(), before);
  assert.deepEqual(readFileSync(path), bytes);
});

test('T39: a deleted stage and an unrelated binding are withheld; a material change revises only that stage and keeps history', (t) => {
  const s = store(t);
  for (const id of ['build', 'verify']) record(s, resolveStage(s.plan, { stepId: id, scope: boundTask, request: request(), refs }, ctx()));
  // A material requirements change on build only.
  s.write('update', { steps: steps([['build', 'Build', 'in_progress', { requirements_ref: 'requirements:v2' }], ['verify', 'Verify', 'pending', { depends_on: ['build'] }]]) });
  const revised = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: request(), refs }, ctx());
  assert.equal(revised.state, 'needs_revision');
  assert.equal(revised.operation, 'revise');
  record(s, revised);
  const plan = s.read();
  assert.deepEqual(stageHistory(plan, 'build', boundTask).map(a => a.decision_revision), [1, 2], 'the old decision stays in history');
  assert.deepEqual(stageHistory(plan, 'verify', boundTask).map(a => a.decision_revision), [1], 'verify is untouched');
  assert.equal(resolveStage(plan, { stepId: 'verify', scope: boundTask, request: request(), refs }, ctx({ predictor: unreachable })).outcome, 'reused');
  // Deleting verify by omission withholds its references.
  s.write('update', { steps: steps([['build', 'Build', 'in_progress']]) });
  const gone = resolveStage(s.read(), { stepId: 'verify', scope: boundTask, request: request(), refs }, ctx({ predictor: unreachable }));
  assert.equal(gone.outcome, 'held');
  assert.equal(gone.reasons[0].code, 'stage-invalidated');
  // Unrelated work under another binding inherits nothing: it selects for itself.
  const unrelated = resolveStage(s.read(), { stepId: 'build', scope: { kind: 'task', id: 'T-UNRELATED' }, request: request(), refs }, ctx());
  assert.equal(unrelated.operation, 'select');
});

test('D5 invalidated stages expose no actionable assignment', async (t) => {
  for (const invalidation of ['deleted', 'retired']) await t.test(invalidation, (t) => {
    const s = store(t);
    const stage = { stepId: 'build', scope: boundTask, request: request(), refs };
    const context = ctx({ home: s.f.home, predictor: unreachable });
    record(s, resolveStage(s.plan, stage, context));
    const history = stageHistory(s.read(), 'build', boundTask);
    const live = resolveStage(s.read(), stage, context);
    assert.equal(live.outcome, 'reused');
    assert.deepEqual(live.assignment, history.at(-1));
    assert.equal(live.decision.predictor.called, false);
    assert.equal(live.record, null);
    if (invalidation === 'deleted') {
      s.write('update', { steps: steps([['verify', 'Verify', 'pending']]) });
    } else {
      s.write('retire', {});
    }
    const before = s.read();
    const path = planPaths(before.identity, { home: s.f.home }).record;
    const bytes = readFileSync(path);
    const held = resolveStage(before, stage, context);
    assert.equal(held.state, 'invalidated');
    assert.equal(held.outcome, 'held');
    assert.equal(held.reasons[0].code, 'stage-invalidated');
    assert.equal(held.assignment, null, 'withhold the requested profile and its references');
    assert.equal(held.record, null);
    assert.equal(held.decision, null);
    assert.equal(held.fallback, undefined);
    assert.deepEqual(s.read(), before);
    assert.deepEqual(readFileSync(path), bytes, 'resolution must not rewrite durable history');
    assert.deepEqual(stageHistory(s.read(), 'build', boundTask), history, 'explicit audit retains the assignment');
  });
});

test('T40: an explicitly bound new task reuses the stage; a child with different requirements needs its own assignment', (t) => {
  const input = createInput();
  input.bindings = [boundTask, initiative];
  input.steps = steps([['build', 'Build', 'in_progress', { requirements_ref: 'requirements:v1' }]]);
  const s = store(t, input);
  record(s, resolveStage(s.plan, { stepId: 'build', scope: initiative, request: request(), refs }, ctx()));
  const reused = resolveStage(s.read(), { stepId: 'build', scope: initiative, request: request({ task: { ...request().task, id: 'EN-NEWTASK0001' } }), refs }, ctx({ predictor: unreachable }));
  assert.equal(reused.outcome, 'reused', 'a new task bound to the initiative reuses its stage assignment');
  const child = resolveStage(s.read(), { stepId: 'build', scope: initiative, request: request({ boundary: 'child', requirements_ref: 'requirements:child-v1' }), refs }, ctx({ predictor: unreachable }));
  assert.equal(child.outcome, 'refused');
  assert.equal(child.reasons[0].code, 'own-assignment-required');
});

test('D5 child requirements need an explicit matching stage', async (t) => {
  const child = { harness: 'claude', mechanism: 'native' };
  const childContext = (over = {}) => twoEligible({ builds: { claude: 'fixture-build' },
    boundaryQualifications: [{ ...child, build: 'fixture-build', status: 'qualified' }], ...over });
  for (const assigned of [false, true]) {
    for (const [label, parentRef, childRefs] of [
      ['different', 'requirements:parent', { requirements_ref: 'requirements:child' }],
      ['omitted', 'requirements:parent', {}],
      ['both unknown', null, { requirements_ref: null }],
    ]) await t.test(`${label}, parent ${assigned ? 'assigned' : 'unassigned'}`, (t) => {
      const input = createInput();
      input.steps[0].requirements_ref = parentRef;
      const s = store(t, input);
      const stage = { stepId: 'build', scope: boundTask, request: request(), refs };
      if (assigned) record(s, resolveStage(s.read(), stage, ctx({ home: s.f.home })));
      stage.request = request({ boundary: 'child', child, ...childRefs });
      let predictions = 0;
      const context = childContext({ home: s.f.home, predictor: configs => { predictions++; return configs[0]; } });
      const before = s.read();
      const path = planPaths(before.identity, { home: s.f.home }).record;
      const bytes = readFileSync(path);
      const refused = resolveStage(before, stage, context);
      assert.equal(refused.outcome, 'refused');
      assert.equal(refused.reasons[0].code, 'own-assignment-required');
      assert.equal(refused.record, null);
      assert.equal(refused.decision, null);
      assert.equal(predictions, 0);
      const dispatched = stageRoute({ cwd: s.f.worktree, home: s.f.home, planId: before.plan_id,
        ...stage, ctx: context, writer: actor });
      assert.equal(dispatched.outcome, 'refused');
      assert.equal(dispatched.decision.choice, null);
      assert.equal(dispatched.decision.plan, null);
      assert.equal(predictions, 0);
      assert.deepEqual(s.read(), before);
      assert.deepEqual(readFileSync(path), bytes, 'refusal leaves the parent stage history unchanged');
    });
  }
  await t.test('an explicitly bound matching child stage selects and reuses', (t) => {
    const input = createInput();
    input.steps[0].requirements_ref = 'requirements:parent';
    input.steps.push({ id: 'child', text: 'Child work', status: 'pending', requirements_ref: 'requirements:child' });
    const s = store(t, input);
    const stage = { stepId: 'child', scope: boundTask,
      request: request({ boundary: 'child', child, requirements_ref: 'requirements:child' }), refs };
    const first = resolveStage(s.read(), stage, childContext({ home: s.f.home, predictor: scoring({ [FABLE.model]: 2 }) }));
    assert.equal(first.outcome, 'selected');
    assert.equal(first.record.step_id, 'child');
    assert.deepEqual(first.record.input_refs, ['requirements:child']);
    record(s, first);
    const reused = resolveStage(s.read(), stage, childContext({ home: s.f.home, predictor: unreachable }));
    assert.equal(reused.outcome, 'reused');
    assert.equal(reused.decision.predictor.called, false);
    assert.equal(reused.record, null);
    assert.deepEqual(reused.decision.choice, first.decision.choice);
    assert.equal(stageHistory(s.read(), 'child', boundTask).length, 1);
    assert.equal(stageHistory(s.read(), 'build', boundTask).length, 0);
  });
});

test('T40: after clear, compact or resume a revoked qualification holds, or uses only an authorized recorded fallback', (t) => {
  const s = store(t);
  record(s, resolveStage(s.plan, { stepId: 'build', scope: boundTask, request: request(), refs }, ctx()));
  const restored = s.read();   // a fresh session reads the plan from disk: restoration renews nothing
  const revoked = ctx({ qualifications: [qual(FABLE)], incumbents: [FABLE], predictor: unreachable });
  const held = resolveStage(restored, { stepId: 'build', scope: boundTask, request: request(), refs }, revoked);
  assert.equal(held.outcome, 'held');
  assert.deepEqual(held.reasons.map(r => r.code), ['binding-invalid', 'no-authorized-fallback']);
  const unauthorized = [{ step_id: 'build', requested: toProfile({ ...FABLE, effort: null }), authorized_by: null, reference: 'none' }];
  assert.equal(resolveStage(restored, { stepId: 'build', scope: boundTask, request: request(), refs, fallbacks: unauthorized }, revoked).outcome, 'held');
  const authorized = [{ ...unauthorized[0], authorized_by: 'operator', reference: 'fallback:fable-v1' }];
  const fell = resolveStage(restored, { stepId: 'build', scope: boundTask, request: request(), refs, fallbacks: authorized }, revoked);
  assert.equal(fell.outcome, 'fallback');
  assert.deepEqual(fell.decision.choice, { ...FABLE, effort: null });
  assert.equal(fell.record, null, 'a fallback is used, not recorded as a new assignment');
  // An unavailable tuple holds the same way.
  const down = resolveStage(restored, { stepId: 'build', scope: boundTask, request: request(), refs }, ctx({ availability: { claude: 'unavailable', codex: 'available' }, predictor: unreachable }));
  assert.equal(down.outcome, 'held');
});

test('an operator lock on a recorded stage is an override revision recorded as such', (t) => {
  const s = store(t);
  record(s, resolveStage(s.plan, { stepId: 'build', scope: boundTask, request: request(), refs }, twoEligible({ predictor: scoring({ 'claude-opus-5-5[1m]': 2 }) })));
  const locked = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: request({ locks: [{ by: 'operator', model: FABLE.model }] }), refs }, twoEligible({ predictor: unreachable }));
  assert.equal(locked.operation, 'revise');
  assert.equal(locked.record.mode, 'override');
  assert.equal(locked.record.operator_lock, true);
  record(s, locked);
  assert.equal(stageHistory(s.read(), 'build', boundTask).length, 2);
});


// BF-MX88YPWDYZNB: `orbit dispatch --headless --provider codex` asks `orbit router request --harness codex`, which
// records the operator's harness lock and narrows the roster to codex. Over a stage recorded on another harness the
// lock is an override that revises; over a still-eligible codex assignment it is a routine continuation that reuses.
const codexOnly = (over = {}) => ctx({ roster: MODELS.filter(m => m.harness === 'codex'), qualifications: [qual(OPUS), qual(SOL), qual(SOL, { effort: 'high' })],
  incumbents: [OPUS, SOL], ...over });
const codexLock = () => request({ locks: [{ by: 'operator', harness: 'codex' }] });
const preferHigh = (configs) => configs.find(c => c.effort === 'high') ?? null;

test('BF-MX88YPWDYZNB: --harness codex over a stage recorded on claude revises it onto codex as an operator override', (t) => {
  const s = store(t);
  record(s, resolveStage(s.plan, { stepId: 'build', scope: boundTask, request: request(), refs }, ctx()));
  assert.equal(stageHistory(s.read(), 'build', boundTask).at(-1).requested.provider, 'claude');
  const revised = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: codexLock(), refs }, codexOnly({ predictor: preferHigh }));
  assert.deepEqual([revised.outcome, revised.operation], ['selected', 'revise'], JSON.stringify(revised.reasons));
  assert.ok(!revised.reasons.some(r => ['binding-invalid', 'no-authorized-fallback'].includes(r.code)));
  assert.deepEqual(revised.decision.choice, { ...SOL, effort: 'high' }, 'the tier is chosen within codex, not codex\'s first profile');
  assert.deepEqual([revised.record.mode, revised.record.operator_lock, revised.record.provenance.kind], ['override', true, 'operator']);
  record(s, revised);
  assert.deepEqual(stageHistory(s.read(), 'build', boundTask).map(a => a.requested.provider), ['claude', 'codex']);

  // The same pin on the next dispatch is a continuation: the codex assignment is reused, with no prediction or write.
  const before = s.read().revision;
  const again = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: codexLock(), refs }, codexOnly({ predictor: unreachable }));
  assert.deepEqual([again.outcome, again.operation, again.record, again.decision.predictor.called], ['reused', 'revalidate', null, false]);
  assert.deepEqual(again.decision.choice, { ...SOL, effort: 'high' });
  assert.equal(s.read().revision, before);
});

test('BF-MX88YPWDYZNB: a pinned harness over an ineligible profile on that harness revises; an unpinned request still holds', (t) => {
  const s = store(t);
  record(s, resolveStage(s.plan, { stepId: 'build', scope: boundTask, request: codexLock(), refs }, codexOnly({ predictor: preferHigh })));
  const lapsed = { qualifications: [qual(OPUS), qual(SOL)] };   // sol at high effort is no longer qualified
  const unpinned = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: request(), refs }, codexOnly({ ...lapsed, predictor: unreachable }));
  assert.equal(unpinned.outcome, 'held');
  assert.deepEqual(unpinned.reasons.map(r => r.code), ['binding-invalid', 'no-authorized-fallback']);
  const pinned = resolveStage(s.read(), { stepId: 'build', scope: boundTask, request: codexLock(), refs }, codexOnly({ ...lapsed, predictor: unreachable }));
  assert.deepEqual([pinned.outcome, pinned.operation, pinned.decision.choice], ['selected', 'revise', { ...SOL, effort: null }]);
  assert.deepEqual([pinned.record.mode, pinned.record.operator_lock], ['override', true]);
});

test('D5 stage reuse checks current launch authority', (t) => {
  const s = store(t);
  const now = Date.now();
  const { env, record: activation } = fixtureActivation(s.f.main, s.f.home, { now });
  const choice = profileConfig(profileById('opus-high'));
  const fallbackChoice = profileConfig(profileById('fable-medium'));
  let predictions = 0;
  const context = twoEligible({ home: s.f.home, now, candidates: [choice, fallbackChoice],
    qualifications: [qual(choice, { effort: choice.effort }), qual(fallbackChoice, { effort: fallbackChoice.effort })],
    predictor: () => { predictions++; return choice; } });
  const stage = { stepId: 'build', scope: boundTask, request: request({ policy_version: POLICY_VERSION, requires: { tools: ['shell'], permissions: [] } }),
    refs: { ...refs, policy_ref: POLICY_VERSION } };
  const first = resolveStage(s.plan, stage, context);
  assert.equal(first.outcome, 'selected');
  record(s, first);
  const before = s.read();
  const file = activationFile(s.f.main, env);
  const persist = value => writeFileSync(file, JSON.stringify(value));
  const checkHeld = () => {
    predictions = 0;
    const held = resolveStage(s.read(), stage, context);
    assert.equal(held.outcome, 'held');
    assert.equal(held.assignment, null, 'withhold the executable assignment');
    assert.equal(held.decision.choice, null);
    assert.equal(held.decision.predictor.called, false);
    assert.equal(held.record, null);
    assert.equal(predictions, 0);
    assert.deepEqual(s.read(), before, 'revalidation cannot renew or rewrite authority');
  };
  assert.equal(resolveStage(s.read(), stage, context).outcome, 'reused');
  // Withdraw launch authority alone: qualification, availability and caller flag remain unchanged.
  persist({ ...activation, profiles: activation.profiles.filter(id => id !== choice.profile) });
  checkHeld();
  // A restored request cannot shed the policy recorded with its assignment.
  assert.equal(resolveStage(s.read(), { ...stage, request: request(), refs }, context).outcome, 'held');
  const dispatched = stageRoute({ cwd: s.f.worktree, home: s.f.home, planId: before.plan_id,
    ...stage, ctx: { ...context, home: undefined }, writer: actor });
  assert.equal(dispatched.outcome, 'held');
  assert.equal(dispatched.decision.choice, null);
  assert.equal(dispatched.decision.plan, null);
  const fallback = { step_id: 'build', requested: toProfile(fallbackChoice), authorized_by: 'operator', reference: 'fixture:independent' };
  stage.fallbacks = [fallback];
  checkHeld(); // the serialized authorized_by flag is insufficient
  const grant = recordGrant(s.f.main, 'fallback', { harness: fallbackChoice.harness, model: fallbackChoice.model,
    effort: fallbackChoice.effort, role: ['implement'], consequence: 'high', reference: fallback.reference,
    expires: '2099-01-01' }, { now });
  predictions = 0;
  const fell = resolveStage(s.read(), stage, context);
  assert.equal(fell.outcome, 'fallback');
  assert.deepEqual(fell.decision.choice, fallbackChoice);
  assert.equal(fell.decision.predictor.called, false);
  assert.equal(predictions, 0);
  assert.equal(fell.record, null);
  withdrawGrant(s.f.main, 'fallback', grant.id, { reference: 'fixture:revoked', now });
  checkHeld();
  persist({ ...activation, expires_at: new Date(now - 1).toISOString() });
  context.now = now - 60_000; // an old request timestamp cannot extend the expired authority
  checkHeld();
  rmSync(file);
  checkHeld();
  writeFileSync(file, '{malformed');
  checkHeld();
});
