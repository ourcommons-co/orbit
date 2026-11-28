// AC3 (T-MVYYJSE8WK8D): Claude's native task tools are checked per model, off by default for newer models; Orbit
// pins one task list per worktree plan lifetime only when the tools are on, and otherwise points the agent at the
// explicit `orbit plan update` fallback. Nothing changes global model, tool or provider settings; restore never
// brings back a completed plan's tasks or takes over a new user session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { claudeFixture, claudeWriter, nextAction } from './helpers/durable-plan-claude-fixture.mjs';
import { task } from './helpers/durable-plan-fixture.mjs';
import { claudeTaskCapability, taskListId } from '../lib/durable-plan-claude.mjs';
import { operatorHelp } from '../lib/operator-help.mjs';

const context = out => out?.hookSpecificOutput?.additionalContext ?? null;

test('task-tool capability: newer models are off by default, older ones on, aliases unknown, the env flag decides when set', () => {
  const state = (model, env = {}) => claudeTaskCapability({ model, env }).state;
  for (const m of ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-1', 'claude-opus-4-8', 'claude-sonnet-4-7', 'claude-haiku-4-6']) {
    assert.ok(['disabled', 'unknown'].includes(state(m)), m);
    assert.equal(claudeTaskCapability({ model: m, env: {} }).supported, false, m);
  }
  for (const m of ['claude-opus-4-7', 'claude-opus-4-1', 'claude-sonnet-4-6', 'claude-sonnet-4-5-20250929', 'claude-haiku-4-5', 'claude-3-5-sonnet-20241022', 'claude-opus-4-7[1m]']) {
    assert.equal(state(m), 'default', m);
  }
  for (const m of ['opus', 'sonnet', 'gpt-6-astra', undefined, '']) assert.equal(state(m), 'unknown', String(m));
  assert.equal(state('claude-opus-5-5', { CLAUDE_CODE_ENABLE_TODO_TOOLS: '1' }), 'enabled');
  assert.equal(state('claude-opus-4-7', { CLAUDE_CODE_ENABLE_TODO_TOOLS: '0' }), 'disabled');
});

test('claude-env pins a list for this plan only when task tools are on, and prints nothing to apply otherwise', t => {
  const f = claudeFixture(t);
  const none = f.cli(['claude-env', '--model', 'claude-opus-4-7']);
  assert.equal(none.status, 4, none.stderr);
  const p = f.seed();
  const off = f.cli(['claude-env', '--model', 'claude-opus-5-5']);
  assert.equal(off.status, 0, off.stderr); assert.equal(off.stdout, '');
  assert.match(off.stderr, /no pin: native task tools disabled .*orbit plan update.*CLAUDE_CODE_ENABLE_TODO_TOOLS=1/);
  const on = f.cli(['claude-env', '--model', 'claude-opus-5-5'], undefined, f.worktree, { CLAUDE_CODE_ENABLE_TODO_TOOLS: '1' });
  assert.equal(on.stdout, `export CLAUDE_CODE_TASK_LIST_ID=${taskListId(p)}\n`);
  const older = JSON.parse(f.cli(['claude-env', '--model', 'claude-sonnet-4-6', '--json']).stdout);
  assert.deepEqual({ ...older, capability: older.capability.state }, { plan_id: p.plan_id, revision: p.revision, capability: 'default', task_list_id: taskListId(p) });
  assert.equal(JSON.parse(f.cli(['claude-env', '--json']).stdout).task_list_id, null, 'no model named: never assumed on');
  assert.equal(f.cli(['claude-env', '--bogus']).status, 2);
  // Another worktree, and the next plan lifetime in this one, get a different list.
  assert.notEqual(taskListId(f.seed({ cwd: f.other })), taskListId(p));
  f.mutate('retire', { writer: claudeWriter('S1'), reason: 'Done' });
  assert.equal(f.cli(['claude-env', '--model', 'claude-opus-4-7']).status, 4, 'a retired plan has no pin');
  const next = f.cli(['create', '--plan', p.plan_id, '--expected-revision', '2', '--input', '-', '--json'], {
    writer: claudeWriter('S1'), reason: 'Next task', goal: { text: 'Next', source: { kind: 'task', ref: 'T-FIXTURE' } }, bindings: [task],
    steps: [{ id: 'next', text: 'Next', status: 'in_progress' }] });
  assert.notEqual(taskListId(JSON.parse(next.stdout).plan), taskListId(p));
});

test('restore names the explicit fallback when task tools are off, and says nothing about it when they are on', t => {
  const f = claudeFixture(t);
  f.seed();
  const off = context(f.ok(f.hook(f.start('compact', 'S1', { model: 'claude-opus-5-5' }))));
  assert.match(off, /Native task tools: disabled \(claude-opus-5-5: task tools off by default for newer models\); record progress with `orbit plan update`/);
  const on = context(f.ok(f.hook(f.start('compact', 'S1', { model: 'claude-opus-5-5' }), { extra: { CLAUDE_CODE_ENABLE_TODO_TOOLS: '1' } })));
  assert.doesNotMatch(on, /Native task tools/);
  const older = context(f.ok(f.hook(f.start('compact', 'S1', { model: 'claude-sonnet-4-6' }))));
  assert.doesNotMatch(older, /Native task tools/);
});

test('a completed plan\'s pinned tasks are not resurrected, and a new user session is not handed an old plan', t => {
  const f = claudeFixture(t);
  const old = f.seed();
  const oldPin = { CLAUDE_CODE_TASK_LIST_ID: taskListId(old), CLAUDE_CODE_ENABLE_TODO_TOOLS: '1' };
  f.ok(f.hook(f.create('S1', '1', 'Old work'), { extra: oldPin }));
  f.ok(f.hook(f.update('S1', '1', { status: 'completed' }), { extra: oldPin }));
  f.mutate('retire', { writer: claudeWriter('S1'), reason: 'Task accepted' });
  for (const source of ['startup', 'resume', 'clear', 'compact']) assert.equal(f.ok(f.hook(f.start(source, 'S1'), { extra: oldPin })), null);
  const retired = JSON.parse(f.cli(['history', '--plan', old.plan_id, '--json']).stdout).revisions.at(-1);
  const created = f.cli(['create', '--plan', old.plan_id, '--expected-revision', String(retired.revision), '--input', '-', '--json'], {
    writer: claudeWriter('S1'), reason: 'New task', goal: { text: 'New', source: { kind: 'task', ref: 'T-FIXTURE' } }, bindings: [task],
    steps: [{ id: 'fresh', text: 'Fresh', status: 'in_progress' }] });
  assert.equal(created.status, 0, created.stderr);
  // The old list's native task 1 is not this plan's: the update is withheld, never mapped onto the new plan.
  const stale = f.ok(f.hook(f.update('S1', '1', { status: 'in_progress' }), { extra: oldPin }));
  assert.match(context(stale), /is not this plan's list/);
  assert.deepEqual(f.show().steps.map(s => s.id), ['fresh']);
  const restored = context(f.ok(f.hook(f.start('compact', 'S1'))));
  assert.deepEqual(nextAction(restored), { step: 'fresh', text: 'Fresh' });
  assert.doesNotMatch(restored, /Old work/);
  // A brand-new session in the same worktree is the user's: it is told a plan exists, not given its steps.
  const fresh = f.ok(f.hook(f.start('startup', 'USER')));
  assert.equal(nextAction(context(fresh)), null); assert.doesNotMatch(context(fresh), /Fresh/);
});

test('the hook changes no global model, tool or provider setting, and the fallback and opt-in are documented', t => {
  const f = claudeFixture(t);
  f.seed();
  f.ok(f.hook(f.start('compact', 'S1')));
  f.ok(f.hook(f.create('S1', '1', 'Work')));
  f.ok(f.hook(f.prompt('S1')));
  assert.ok(!existsSync(join(f.home, '.claude')), 'no Claude settings written');
  assert.ok(!existsSync(join(f.home, '.codex')));
  const hooks = JSON.parse(readFileSync('plugin/hooks/hooks.json', 'utf8')).hooks;
  const runs = Object.entries(hooks).flatMap(([event, groups]) => groups.filter(g => g.hooks.some(h => h.command.includes('hooks/durable-plan.mjs'))).map(g => `${event}:${g.matcher}`));
  assert.deepEqual(runs, ['SessionStart:', 'UserPromptSubmit:', 'PostToolUse:TaskCreate|TaskUpdate']);
  assert.ok(!JSON.stringify(hooks).includes('CLAUDE_CODE_ENABLE_TODO_TOOLS'));
  const source = readFileSync('lib/durable-plan-claude.mjs', 'utf8');
  assert.doesNotMatch(source, /settings\.json|CLAUDE_ENV_FILE|writeFileSync\([^)]*\.claude/);
  const doc = readFileSync('docs/DURABLE-PLAN.md', 'utf8').split('## Claude Code adapter')[1].split('\n## ')[0];
  for (const phrase of ['CLAUDE_CODE_ENABLE_TODO_TOOLS=1', 'orbit plan claude-env', 'orbit plan update', 'ORBIT_PLAN_BINDING', 'TaskCompleted', 'never edits', 'Real-client smoke']) assert.ok(doc.includes(phrase), phrase);
  assert.match(operatorHelp('plan'), /claude-env/);
});
