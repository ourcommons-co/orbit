// AC1 (T-MVYYJSE8WK8D): the real plugin hook, run as a child with real-shape stdin JSON, records SUCCESSFUL native
// TaskCreate/TaskUpdate results in the durable plan idempotently; denied or failed updates, TaskCompleted and
// malformed or unrelated payloads leave the record's bytes alone and exit 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { claudeFixture, claudeWriter } from './helpers/durable-plan-claude-fixture.mjs';
import { taskListId, captureSteps } from '../lib/durable-plan-claude.mjs';

const live = p => p.steps.filter(s => s.status !== 'deleted');
const native = p => live(p).filter(s => s.native_ids.length);

test('a successful TaskCreate adds one step mapped to its native id; replaying the event or the id adds nothing', t => {
  const f = claudeFixture(t);
  f.seed();
  const event = f.create('S1', '1', 'Write docs');
  const r = f.hook(event);
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, ''); assert.equal(r.stderr, '');
  const p = f.show();
  assert.equal(p.revision, 2); assert.equal(p.event.id, `claude:${event.tool_use_id}`);
  const [step] = native(p);
  assert.equal(step.text, 'Write docs'); assert.equal(step.status, 'pending');
  assert.deepEqual(step.native_ids, [{ provider: 'claude', session_id: 'session:S1', task_id: '1' }]);
  const bytes = f.recordBytes();
  f.ok(f.hook(event));                                                 // the same event delivered twice
  f.ok(f.hook(f.create('S1', '1', 'Write docs again')));               // a new event for an already mapped task
  assert.equal(f.recordBytes(), bytes);
  assert.equal(f.history().length, 2);
});

test('TaskUpdate renames and moves status on the mapped step, keeping its identity; delete tombstones it; late and duplicate updates are no-ops', t => {
  const f = claudeFixture(t);
  f.seed({ steps: [{ id: 'build', text: 'Build', status: 'completed' }] });
  f.ok(f.hook(f.create('S1', '1', 'Amber marker')));
  f.ok(f.hook(f.create('S1', '2', 'Verify marker')));
  const id = native(f.show())[0].id;
  const rename = f.update('S1', '1', { subject: 'Violet marker', status: 'in_progress' });
  f.ok(f.hook(rename));
  let p = f.show();
  const step = p.steps.find(s => s.id === id);
  assert.equal(step.text, 'Violet marker'); assert.equal(step.status, 'in_progress'); assert.equal(p.current_step, id);
  assert.equal(step.semantic_revision, 1, 'a native rename is a presentation change; the store keeps the stage identity');
  const revision = p.revision;
  f.ok(f.hook(rename));                                                // duplicate replay
  f.ok(f.hook(f.update('S1', '1', { status: 'in_progress' })));       // no change
  assert.equal(f.show().revision, revision);
  f.ok(f.hook(f.update('S1', '1', { status: 'completed' })));
  f.ok(f.hook(f.update('S1', '2', { status: 'deleted' })));
  p = f.show();
  assert.equal(p.steps.find(s => s.id === id).status, 'completed'); assert.equal(p.current_step, null);
  const gone = p.steps.find(s => s.native_ids.some(n => n.task_id === '2'));
  assert.equal(gone.status, 'deleted', 'kept as a tombstone with its native id');
  const before = f.recordBytes();
  f.ok(f.hook(f.update('S1', '2', { status: 'in_progress' })));       // late update for the deleted task
  assert.equal(f.recordBytes(), before);
});

test('denied, failed and pre-event updates and TaskCompleted never change the record', t => {
  const f = claudeFixture(t);
  f.seed();
  f.ok(f.hook(f.create('S1', '1', 'Write docs')));
  const bytes = f.recordBytes();
  const ok = f.update('S1', '1', { status: 'completed' });
  for (const payload of [
    { ...ok, hook_event_name: 'PreToolUse', tool_response: undefined },
    { ...ok, hook_event_name: 'PostToolUseFailure', error: 'denied by permission policy' },
    { ...ok, tool_response: { success: false, taskId: '1', error: 'Task not found' } },
    { ...ok, tool_response: 'Error: permission denied' },
    { ...f.create('S1', '9', 'never created'), tool_response: { error: 'denied' } },
    { ...f.create('S1', '1', 'x'), hook_event_name: 'TaskCreated', task_id: '7', task_subject: 'event, not a tool result' },
    { session_id: 'S1', cwd: f.worktree, hook_event_name: 'TaskCompleted', task_id: '1', task_subject: 'Write docs', task_description: 'Write docs' },
  ]) {
    const r = f.hook(payload);
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, '', payload.hook_event_name);
    assert.equal(f.recordBytes(), bytes, `${payload.hook_event_name} ${JSON.stringify(payload.tool_response)}`);
  }
  // TaskCompleted is a veto point Orbit does not use: no decision, so completion is never blocked or recorded here.
  assert.equal(f.show().steps.find(s => s.native_ids.length).status, 'pending');
});

test('malformed and unrelated payloads exit 0 quietly without touching state', t => {
  const f = claudeFixture(t);
  f.seed();
  const bytes = f.recordBytes();
  const plain = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-plan-nogit-')));
  t.after(() => rmSync(plain, { recursive: true, force: true }));
  for (const payload of [
    '', 'not json', '[]', 'null', '42',
    { hook_event_name: 'PostToolUse', tool_name: 'TaskCreate', cwd: f.worktree },
    { ...f.create('S1', '3', 'x'), session_id: '../escape' },
    { ...f.create('S1', '3', 'x'), cwd: 'relative/dir' },
    { ...f.create('S1', '3', 'x'), cwd: plain },
    { ...f.create('S1', '3', 'x'), tool_name: 'Bash', tool_input: { command: 'ls' }, tool_response: { stdout: '' } },
    { ...f.create('S1', '3', 'x'), tool_response: { task: { id: '../../x', subject: 'x' } } },
    { ...f.create('S1', '3', '\u0000\u001b'), tool_response: { task: { id: '3', subject: '\u0007' } } },
    { ...f.update('S1', '1', { status: 'exploded' }) },
  ]) {
    const r = f.hook(payload);
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '');
    assert.equal(f.recordBytes(), bytes, JSON.stringify(payload).slice(0, 80));
  }
  const fresh = claudeFixture(t);                                      // a machine that never made a plan
  const r = fresh.hook(fresh.create('S1', '1', 'Write docs'));
  assert.equal(r.status, 0); assert.equal(r.stdout, '');
  assert.ok(!existsSync(join(fresh.home, '.local', 'state', 'orbit')), 'the hook creates no plan state');
});

test('an update for an unmapped task, or one making two steps current, is withheld visibly and guesses nothing from titles', t => {
  const f = claudeFixture(t);
  f.seed();                                                            // build is current, with no native id
  const bytes = f.recordBytes();
  let out = f.ok(f.hook(f.update('S1', '5', { subject: 'Build', status: 'completed' })));
  assert.match(out.hookSpecificOutput.additionalContext, /Orbit plan not updated: native task 5 has no recorded step/);
  assert.equal(f.recordBytes(), bytes, 'a same-titled step is not taken as the match');
  f.ok(f.hook(f.create('S1', '1', 'Write docs')));
  out = f.ok(f.hook(f.update('S1', '1', { status: 'in_progress' })));
  assert.match(out.hookSpecificOutput.additionalContext, /two steps would be in progress \(\[build\]/);
  assert.equal(f.show().current_step, 'build');
});

test('task list id collision: a foreign pinned list is withheld; the plan\'s own pin is captured under the list scope', t => {
  const f = claudeFixture(t);
  const p = f.seed();
  const bytes = f.recordBytes();
  const out = f.ok(f.hook(f.create('S1', '1', 'Write docs'), { extra: { CLAUDE_CODE_TASK_LIST_ID: 'shared-list' } }));
  assert.match(out.hookSpecificOutput.additionalContext, /task list "shared-list" is not this plan's list/);
  assert.equal(f.recordBytes(), bytes);
  const pin = taskListId(p);
  f.ok(f.hook(f.create('S1', '1', 'Write docs'), { extra: { CLAUDE_CODE_TASK_LIST_ID: pin } }));
  assert.deepEqual(native(f.show())[0].native_ids, [{ provider: 'claude', session_id: `list:${pin}`, task_id: '1' }]);
  // Another worktree's pinned list differs, and the same native id "1" there maps only inside its own plan.
  const q = f.seed({ cwd: f.other });
  assert.notEqual(taskListId(q), pin);
  f.ok(f.hook(f.create('S1', '1', 'Other work', { cwd: f.other }), { extra: { CLAUDE_CODE_TASK_LIST_ID: taskListId(q) } }));
  assert.deepEqual(native(f.show()).map(s => s.text), ['Write docs']);
  assert.deepEqual(native(f.show(f.other)).map(s => s.text), ['Other work']);
});

test('two simultaneous attached sessions both land their native tasks; an unattached session lands nothing', async t => {
  const f = claudeFixture(t);
  f.seed();
  f.mutate('attach', { writer: claudeWriter('S2'), reason: 'Second session on the same task', binding: { kind: 'task', id: 'T-FIXTURE' } });
  const events = [];
  for (let i = 1; i <= 4; i++) events.push(f.create('S1', String(i), `S1 task ${i}`), f.create('S2', String(i), `S2 task ${i}`));
  const results = await Promise.all(events.map(e => f.hookAsync(e)));
  for (const r of results) { assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, ''); }
  const p = f.show();
  assert.equal(native(p).length, 8, 'no lost update under compare-and-swap');
  assert.equal(new Set(native(p).map(s => s.id)).size, 8, 'S1 and S2 task "1" are different steps');
  const bytes = f.recordBytes();
  f.ok(f.hook(f.create('S3', '1', 'Unrelated work')));
  assert.equal(f.recordBytes(), bytes);
});

test('captureSteps is pure: same plan and event give the same steps, and reorder keeps ids', () => {
  const plan = { steps: [
    { id: 'a', text: 'A', status: 'completed', native_ids: [{ provider: 'claude', session_id: 'session:S', task_id: '1' }] },
    { id: 'b', text: 'B', status: 'pending', native_ids: [{ provider: 'claude', session_id: 'session:S', task_id: '2' }] },
  ] };
  const event = { tool_name: 'TaskUpdate', tool_input: { taskId: '2', status: 'in_progress' }, tool_response: { success: true, taskId: '2' } };
  assert.deepEqual(captureSteps(plan, event, 'session:S'), captureSteps(plan, event, 'session:S'));
  assert.deepEqual(captureSteps(plan, event, 'session:S').steps.map(s => s.id), ['a', 'b']);
  assert.match(captureSteps(plan, event, 'session:OTHER').withheld, /no recorded step/);
});

test('orbit-step:<id> in a TaskCreate links that native task to the existing step; ambiguous or unknown links are withheld', t => {
  const f = claudeFixture(t);
  f.seed();                                                            // build (current) and verify, no native ids
  const link = (id, description) => f.post('S1', 'TaskCreate', { subject: 'Do the build', description }, { task: { id, subject: 'Do the build' } });
  for (const [description, pattern] of [
    ['orbit-step:build and orbit-step:verify', /names several plan steps \(build, verify\)/],
    ['Tracks orbit-step:nope.', /names plan step nope, which is not a live step/],
  ]) {
    const bytes = f.recordBytes();
    assert.match(f.ok(f.hook(link('1', description))).hookSpecificOutput.additionalContext, pattern);
    assert.equal(f.recordBytes(), bytes);
  }
  f.ok(f.hook(link('1', 'Tracks orbit-step:build.')));
  let p = f.show();
  assert.deepEqual(p.steps.find(s => s.id === 'build').native_ids, [{ provider: 'claude', session_id: 'session:S1', task_id: '1' }]);
  assert.equal(live(p).length, 2, 'linked, not added');
  assert.match(f.ok(f.hook(link('2', 'orbit-step:build'))).hookSpecificOutput.additionalContext, /already tracked by native task 1/);
  f.ok(f.hook(f.update('S1', '1', { status: 'completed' })));
  p = f.show();
  assert.equal(p.steps.find(s => s.id === 'build').status, 'completed'); assert.equal(p.current_step, null);
});
