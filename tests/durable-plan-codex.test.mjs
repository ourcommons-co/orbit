import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { captureSteps, CAPSULE_LIMIT } from '../lib/durable-plan-codex.mjs';
import { codexFixture } from './helpers/durable-plan-codex-fixture.mjs';
import { assignmentInput, actor, task } from './helpers/durable-plan-fixture.mjs';
import { nextAction } from './helpers/durable-plan-claude-fixture.mjs';

test('pure successful whole-array mapping uses explicit canonical ids through rename/reorder and duplicate titles', () => {
  const p = { steps: [{ id: 'a', status: 'pending' }, { id: 'b', status: 'pending' }], extensions: {} };
  const e = { session_id: 'S1', hook_event_name: 'PostToolUse', tool_name: 'update_plan', tool_use_id: 'call-1', tool_response: 'Plan updated',
    tool_input: { plan: [{ step: '[orbit-step:b] Same', status: 'in_progress' }, { step: '[orbit-step:a] Same', status: 'completed' }] } };
  assert.deepEqual(captureSteps(p, e).steps, [{ id: 'b', text: 'Same', status: 'in_progress' }, { id: 'a', text: 'Same', status: 'completed' }]);
});

test('successful hook subprocess captures the full array and duplicate replay cannot undo later progress', t => {
  const f = codexFixture(t); f.seed();
  const e = f.post([f.item('verify', 'Review', 'in_progress'), f.item('build', 'Renamed', 'completed')]);
  assert.equal(f.context(f.hook(e)), '');
  assert.equal(f.show().current_step, 'verify');
  assert.deepEqual(f.show().steps.map(s => s.text), ['Review', 'Renamed']);
  f.hook(f.post([f.item('verify', 'Review', 'completed'), f.item('build', 'Renamed', 'completed')]));
  const before = f.recordBytes(); assert.equal(f.context(f.hook(e)), ''); assert.equal(f.recordBytes(), before);
  assert.equal(f.show().lifecycle, 'active'); // all checked does not accept or retire the task
});

test('failed, rejected, pre-events and malformed or truncated input never replace the good plan', t => {
  const f = codexFixture(t); f.seed(); const before = f.recordBytes();
  for (const extra of [{ tool_response: 'Error: rejected' }, { tool_response: { success: false } },
    { hook_event_name: 'PreToolUse' }, { hook_event_name: 'PostToolUseFailure' }]) f.ok(f.hook(f.post([], extra)));
  for (const input of ['{"session_id":', 'x'.repeat(256 * 1024 + 1)]) assert.equal(f.hook(input).status, 0);
  for (const rows of [null, [{ step: 'bad', status: 'unknown' }], [f.item('build', 'A', 'in_progress'), f.item('verify', 'B', 'in_progress')]]) {
    assert.match(f.context(f.hook(f.post(rows))), /not updated/);
  }
  assert.equal(f.recordBytes(), before);
});

test('ambiguous, duplicate, unknown and deleted stable markers withhold references without losing history', t => {
  const f = codexFixture(t); f.seed();
  for (const rows of [
    [f.item('build', 'Same', 'pending'), f.item('build', 'Same', 'pending')],
    [f.item('missing', 'Unknown', 'pending')],
    [{ step: '[orbit-step:build] [orbit-step:verify] Ambiguous', status: 'pending' }],
    [{ step: 'Broken orbit-step:build', status: 'pending' }],
  ]) {
    const before = f.recordBytes(); assert.match(f.context(f.hook(f.post(rows))), /not updated/); assert.equal(f.recordBytes(), before);
  }
  f.hook(f.post([f.item('verify', 'Only', 'in_progress')]));
  const before = f.recordBytes(); assert.match(f.context(f.hook(f.post([f.item('build', 'Revive', 'pending')]))), /deleted/);
  assert.equal(f.recordBytes(), before);
});

test('routing intent, revisions and old receipts survive native replacement; unmarked duplicate titles never inherit', t => {
  const f = codexFixture(t); f.seed();
  f.mutate('revise', { writer: actor, reason: 'Route fixture', assignments: [assignmentInput()] });
  f.mutate('receipt', { writer: actor, reason: 'Old launch', receipt: {
    attempt_id: 'old', dispatch_key: 'dispatch:old', step_id: 'build', decision_revision: 1, receipt_ref: 'receipt:old',
    actual: { provider: 'codex', model: 'fixture-model', effort: 'high' }, observation: 'confirmed',
  } });
  const original = f.show().extensions;
  f.hook(f.prompt('S1'));
  f.ok(f.hook(f.post([f.item('verify', 'Same', 'pending'), f.item('build', 'Same', 'in_progress')])));
  assert.deepEqual(f.show().extensions, original);
  let text = f.context(f.hook(f.start('compact', 'S1')));
  assert.match(text, /decision r1/); assert.match(text, /needs_revalidation/); assert.match(text, /last receipt old/);
  assert.match(text, /not dispatch permission/);
  const fresh = f.context(f.hook(f.start('clear', 'fresh-route'), { ORBIT_PLAN_BINDING: 'task:' + task.id }));
  assert.match(fresh, /decision r1/); assert.match(fresh, /needs_revalidation/); assert.match(fresh, /last receipt old/);
  f.hook(f.prompt('S1'));
  text = f.context(f.hook(f.post([f.item(null, 'Same', 'in_progress'), f.item(null, 'Same', 'pending')])));
  assert.match(text, /no routing reference/);
  const after = f.show(); assert.deepEqual(after.extensions, original);
  assert.equal(after.steps.find(s => s.id === 'build').status, 'deleted');
  text = f.context(f.hook(f.start('compact', 'S1')));
  assert.match(text, /withheld: assignments for deleted steps build/);
});

test('semantic or qualification revision changes show needs_revision or revalidation without selecting again', t => {
  const f = codexFixture(t); f.seed();
  f.mutate('revise', { writer: actor, reason: 'Route', assignments: [assignmentInput()] });
  f.mutate('update', { writer: actor, reason: 'Changed requirements', steps: [
    { id: 'build', text: 'Materially different', status: 'in_progress', semantic_change: true },
    { id: 'verify', text: 'Verify', status: 'pending' },
  ] });
  const history = f.show().extensions.routing;
  assert.match(f.context(f.hook(f.start('compact', 'S1'))), /needs_revision/);
  f.mutate('revise', { writer: actor, reason: 'New qualification', assignments: [
    { ...assignmentInput(), step_revision: 2, qualification_ref: 'qualification:v2' },
  ] });
  const text = f.context(f.hook(f.start('resume', 'S1')));
  assert.match(text, /decision r2/); assert.match(text, /needs_revalidation/);
  assert.deepEqual(f.show().extensions.routing.assignments[0], history.assignments[0]);
});

test('compact, clear and same-thread resume restore latest marker as the next action; unchanged prompts cost no context', t => {
  const f = codexFixture(t); f.seed();
  f.context(f.hook(f.start('startup', 'S1')));
  assert.equal(f.context(f.hook(f.prompt('S1'))), '');
  for (const [source, session, marker] of [['compact', 'S1', 'COMPACT-84'], ['resume', 'S1', 'RESUME-86'], ['clear', 'S2', 'CLEAR-87']]) {
    f.mutate('update', { writer: actor, reason: 'External latest revision', steps: [{ id: 'build', text: marker, status: 'in_progress' }] });
    const text = f.context(f.hook(f.start(source, session), source === 'clear' ? { ORBIT_PLAN_BINDING: 'task:' + task.id } : {}));
    assert.ok(Buffer.byteLength(text) <= CAPSULE_LIMIT);
    const action = nextAction(text); assert.deepEqual(action, { step: 'build', text: marker });
    writeFileSync(join(f.worktree, 'proof.txt'), action.text); assert.equal(readFileSync(join(f.worktree, 'proof.txt'), 'utf8'), marker);
    assert.match(text, /\/goal objective, status, budget and continuation are user-controlled and unchanged/);
  }
});

test('prompt re-delivers another writer revision and retirement invalidates old delivery once', t => {
  const f = codexFixture(t); f.seed(); f.hook(f.start('startup', 'S1'));
  f.mutate('update', { writer: actor, reason: 'External', steps: [{ id: 'build', text: 'PROMPT-91', status: 'in_progress' }] });
  assert.equal(nextAction(f.context(f.hook(f.prompt('S1')))).text, 'PROMPT-91');
  assert.equal(f.context(f.hook(f.prompt('S1'))), '');
  f.mutate('retire', { writer: actor, reason: 'Explicit end' });
  assert.match(f.context(f.hook(f.prompt('S1'))), /retired/);
  assert.equal(f.context(f.hook(f.prompt('S1'))), '');
});

test('stale branch and unsupported routing version visibly withhold eligibility and preserve authority', t => {
  const f = codexFixture(t); f.seed({ extensions: { routing: { version: 77, future: 'opaque' } } });
  assert.match(f.context(f.hook(f.start('compact', 'S1'))), /unsupported/);
  const before = f.recordBytes();
  f.git(['switch', '-c', 'changed-branch'], f.worktree);
  assert.match(f.context(f.hook(f.start('resume', 'S1'))), /stale branch/);
  assert.match(f.context(f.hook(f.post([]))), /stale branch/);
  assert.equal(f.recordBytes(), before);
});

test('native update based on stale delivered plan or qualification revision is refused until latest restore', t => {
  const f = codexFixture(t); f.seed();
  const event = f.post([f.item('build', 'Old view', 'in_progress')]);
  f.mutate('revise', { writer: actor, reason: 'New qualification', assignments: [{ ...assignmentInput(), qualification_ref: 'qualification:v2' }] });
  const before = f.recordBytes();
  assert.match(f.context(f.hook(event)), /stale or unknown delivered plan revision/);
  assert.equal(f.recordBytes(), before);
  assert.match(f.context(f.hook(f.prompt('S1'))), /decision r1/);
  f.ok(f.hook(event));
  assert.equal(f.show().steps.find(s => s.id === 'build').text, 'Old view');
  assert.equal(f.show().extensions.routing.assignments[0].qualification_ref, 'qualification:v2');
});

test('replacement lifetime with identical step ids never accepts an old native array', t => {
  const f = codexFixture(t); f.seed();
  const old = f.post([f.item('build', 'From old plan', 'in_progress')]);
  const before = f.show();
  f.mutate('replace', { writer: actor, reason: 'New lifetime', goal: before.goal, bindings: before.bindings,
    steps: [{ id: 'build', text: 'New lifetime marker', status: 'in_progress' }] });
  f.mutate('attach', { writer: { provider: 'codex', session_id: 'S1' }, binding: task, reason: 'Explicit new lifetime attachment' });
  const bytes = f.recordBytes();
  assert.match(f.context(f.hook(old)), /stale or unknown/);
  assert.equal(f.recordBytes(), bytes);
  assert.equal(nextAction(f.context(f.hook(f.start('resume', 'session-one')))).text, 'New lifetime marker');
});

test('large restore stays bounded and retains current action and authority limits', t => {
  const f = codexFixture(t);
  f.seed({ steps: [
    { id: 'current', text: 'CURRENT-BOUNDED', status: 'in_progress' },
    ...Array.from({ length: 80 }, (_, i) => ({ id: 'step-' + i, text: 'Long remaining data '.repeat(80), status: 'pending' })),
  ] });
  const text = f.context(f.hook(f.start('compact', 'S1')));
  assert.ok(Buffer.byteLength(text) <= CAPSULE_LIMIT);
  assert.equal(nextAction(text).text, 'CURRENT-BOUNDED');
  assert.match(text, /more/); assert.match(text, /not dispatch permission/);
});

test('no-op successful array is still deduplicated after external revision changes', t => {
  const f = codexFixture(t); f.seed();
  const event = f.post([f.item('build', 'Build', 'in_progress'), f.item('verify', 'Verify', 'pending')]);
  f.ok(f.hook(event));
  f.mutate('update', { writer: actor, reason: 'New external marker', steps: [{ id: 'build', text: 'LATEST-99', status: 'in_progress' }] });
  const bytes = f.recordBytes();
  f.ok(f.hook(event));
  assert.equal(f.recordBytes(), bytes);
  assert.equal(f.show().steps.find(s => s.id === 'build').text, 'LATEST-99');
});
