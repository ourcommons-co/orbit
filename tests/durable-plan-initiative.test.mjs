// EN-MVZ2GQPWX1P7 AC1: the components together, through their shipped entry points. A plan with a recorded stage
// assignment is restored by the Claude and Codex hooks (clear, compact, resume, a new session), revised mid-work, and
// dispatched again; the next action uses the restored revision, dispatch reuses the assignment without predicting, and
// the in-tab view (ops/durable_plan_view.mjs over lib/durable-plan-observations.mjs) shows the same revision, current
// step and routing intent. Retired and unrelated plans are withheld. Only the model is stood in for (nextAction).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPlan } from '../lib/durable-plan-store.mjs';
import { stageRoute } from '../lib/durable-plan-dispatch.mjs';
import { readLocal, render } from '../ops/durable_plan_view.mjs';
import { claudeFixture, claudeWriter, nextAction } from './helpers/durable-plan-claude-fixture.mjs';
import { codexFixture } from './helpers/durable-plan-codex-fixture.mjs';
import { actor, task } from './helpers/durable-plan-fixture.mjs';
import { OPUS, FABLE, request, ctx, qual, unreachable } from './helpers/router-fixture.mjs';

const context = (out) => out?.hookSpecificOutput?.additionalContext ?? null;
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, ''); // eslint-disable-line no-control-regex
const both = (over = {}) => ctx({ qualifications: [qual(OPUS), qual(FABLE)], incumbents: [OPUS, FABLE], predictor: unreachable, ...over });
const refs = { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1', scope: 'task acceptance' };

/** The in-tab view's full frame for a worktree, as plain text. */
async function view(f, cwd = f.worktree) {
  const projection = await readLocal(cwd, { home: f.home, env: f.env });
  return render({ plan: projection }, { width: 120, mode: 'full' }).lines.map(plain).join('\n');
}

test('AC1 Claude: clear, compact and resume restore the routed plan; dispatch reuses its stage; a mid-work revision reaches the action and the view', async (t) => {
  const f = claudeFixture(t);
  const writer = claudeWriter('S1');
  f.seed({ writer });
  const at = { cwd: f.worktree, home: f.home };
  const lock = [{ by: 'operator', harness: FABLE.harness, model: FABLE.model }];
  const chosen = stageRoute({ ...at, stepId: 'build', scope: task, request: request({ locks: lock }), ctx: both(), refs, writer });
  assert.equal(chosen.operation, 'select');
  const revision = f.show().revision;
  for (const [source, session] of [['clear', 'S2'], ['compact', 'S1'], ['resume', 'S1']]) {
    const out = f.ok(f.hook(f.start(source, session)));
    const text = context(out);
    // A new session's clear attaches it first (one explicit revision); the capsule is the live revision.
    assert.match(text, new RegExp(`revision ${f.show().revision} \\(restored at ${source}`), source);
    assert.deepEqual(nextAction(text), { step: 'build', text: 'Build' }, `${source}: the next action is the restored current step`);
    assert.match(text, new RegExp(FABLE.model.replace(/[[\]]/g, '\\$&')), `${source}: the stage's routing intent travels with the plan`);
    // Dispatch after restoration revalidates the recorded choice: no prediction, nothing written.
    const again = stageRoute({ ...at, stepId: 'build', scope: task, request: request(), ctx: both(), refs, writer });
    assert.deepEqual([again.outcome, again.decision.choice.model, again.decision.plan.decision_revision], ['reused', FABLE.model, 1], source);
  }
  const restored = f.show().revision;   // a clear from a new session attaches it: one explicit attachment revision
  assert.ok(restored >= revision);
  let frame = await view(f);
  assert.match(frame, new RegExp(`plan r${restored}`));
  assert.match(frame, /▶ \[build\] Build/);
  // Mid-work revision by another writer: the next prompt delivers it, the action and the view follow it.
  f.mutate('update', { writer, reason: 'Replan mid-work', steps: [{ id: 'build', text: 'Build', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'in_progress' }] });
  const next = f.ok(f.hook(f.prompt('S1')));
  assert.match(context(next), /changed from revision/);
  assert.deepEqual(nextAction(context(next)), { step: 'verify', text: 'Verify' });
  frame = await view(f);
  assert.match(frame, new RegExp(`plan r${f.show().revision}`));
  assert.match(frame, /▶ \[verify\] Verify/);
  assert.match(frame, /✓ \[build\] Build/);
  // The plan's identity held throughout: one plan, its goal, its task binding and its worktree.
  const plan = readPlan(at).plan;
  assert.deepEqual([plan.goal.text, plan.bindings, plan.identity.worktree, plan.lifecycle], ['Ship the fixture', [task], f.worktree, 'active']);
});

test('AC1 Claude: an unrelated worktree\'s plan is never delivered, and a retired plan is withheld from restore, dispatch and the view', async (t) => {
  const f = claudeFixture(t);
  f.seed();
  f.seed({ cwd: f.other, steps: [{ id: 'build', text: 'OTHER-WORK', status: 'in_progress' }] });
  const here = context(f.ok(f.hook(f.start('compact', 'S1'))));
  assert.doesNotMatch(here, /OTHER-WORK/, 'the other worktree\'s plan stays there');
  const planId = f.show().plan_id;
  f.mutate('retire', { writer: claudeWriter('S1'), reason: 'Task finished' });
  const after = f.ok(f.hook(f.prompt('S1')));
  assert.equal(nextAction(context(after)), null, 'a retired plan gives no next action');
  const held = stageRoute({ cwd: f.worktree, home: f.home, planId, stepId: 'build', scope: task, request: request(), ctx: both(), refs, writer: claudeWriter('S1') });
  assert.equal(held.outcome, 'held');
  assert.match(await view(f), /retired/);
});

test('AC1 Codex: compact, clear and resume restore the routed plan; dispatch reuses its stage and the view agrees', async (t) => {
  const f = codexFixture(t);
  f.seed();
  const at = { cwd: f.worktree, home: f.home };
  const lock = [{ by: 'operator', harness: OPUS.harness, model: OPUS.model }];
  assert.equal(stageRoute({ ...at, stepId: 'build', scope: task, request: request({ locks: lock }), ctx: both(), refs, writer: actor }).operation, 'select');
  for (const [source, session, extra] of [['compact', 'S1', {}], ['resume', 'S1', {}], ['clear', 'S2', { ORBIT_PLAN_BINDING: `task:${task.id}` }]]) {
    const text = f.context(f.hook(f.start(source, session), extra));
    assert.deepEqual(nextAction(text), { step: 'build', text: 'Build' }, source);
    assert.match(text, /\/goal objective, status, budget and continuation are user-controlled and unchanged/, source);
    const again = stageRoute({ ...at, stepId: 'build', scope: task, request: request(), ctx: both(), refs, writer: actor });
    assert.deepEqual([again.outcome, again.decision.choice.model], ['reused', OPUS.model], source);
  }
  const frame = await view(f);
  assert.match(frame, new RegExp(`plan r${f.show().revision}`));
  assert.match(frame, /▶ \[build\] Build/);
});
