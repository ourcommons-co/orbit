// Router S3 (T31, T32): the Claude delegation guard run as the PreToolUse hook subprocess a routed launch installs, over
// the payload shapes Claude Code 2.1.309 sends (docs/research/model-routing-probes.md, v2 inventory and result).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GUARD } from '../lib/router/launch.mjs';
import { agentAlias } from '../lib/router/delegation-guard.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ASSIGNED = { status: 'active', model: 'claude-opus-5-5[1m]', effort: null };
const payload = (tool_name, tool_input = {}, extra = {}) => ({ session_id: 's-1', transcript_path: '/t', cwd: '/w', permission_mode: 'dontAsk', hook_event_name: 'PreToolUse', tool_name, tool_input, tool_use_id: 'toolu_1', ...extra });

function guard(t, event, assignment = ASSIGNED, { raw = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'router-guard-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'assignment.json');
  if (assignment !== 'missing') writeFileSync(file, JSON.stringify(assignment));
  const r = spawnExited(process.execPath, [GUARD], { input: raw ?? JSON.stringify(event), encoding: 'utf8', env: { PATH: process.env.PATH, ORBIT_ROUTER_ASSIGNMENT: assignment === 'missing' ? join(dir, 'missing.json') : file } }); // path-allow: node runs the guard
  const out = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
  return { status: r.status, out, stderr: r.stderr };
}

test('T31: a non-fork child is rewritten to the assignment and nested children are covered the same way', (t) => {
  for (const extra of [{}, { agent_id: 'a1b2', agent_type: 'nester' }]) {
    const { status, out } = guard(t, payload('Agent', { subagent_type: 'probe', model: 'sonnet', effort: 'high', prompt: 'read input.txt' }, extra));
    assert.equal(status, 0);
    assert.equal(out.permissionDecision, 'allow');
    assert.deepEqual(out.updatedInput, { subagent_type: 'probe', model: 'opus', prompt: 'read input.txt', run_in_background: false });
  }
  const withEffort = guard(t, payload('Task', { subagent_type: 'probe' }), { ...ASSIGNED, effort: 'low' });
  assert.equal(withEffort.out.updatedInput.effort, 'low');
  assert.equal(agentAlias('claude-fable-5-1[1m]'), null);
  assert.equal(agentAlias('claude-fable-5-2'), null, 'a new release is not implicitly qualified');
});

test('a routed Fable assignment refuses native delegation without changing its pinned model', t => {
  for (const model of ['claude-fable-5-1[1m]', 'claude-fable-5-2', 'claude-fable-99-0']) {
    const { out } = guard(t, payload('Agent', { subagent_type: 'probe' }), { ...ASSIGNED, model });
    assert.equal(out.permissionDecision, 'deny');
    assert.match(out.permissionDecisionReason, /no Agent alias qualified for its exact release/);
  }
});

test('T32: forks, remote isolation, Workflow, an unresolvable Skill and SendMessage are denied before any child starts', (t) => {
  for (const [tool, input, why] of [
    ['Agent', { subagent_type: 'fork', prompt: 'x' }, /fork inherits/], ['Agent', { subagent_type: 'probe', isolation: 'remote' }, /remote isolation/],
    ['Workflow', { script: 'export const meta={}' }, /not a qualified delegation route/], ['Skill', { skill: 'x' }, /Skill x: skill-unresolved/], ['SendMessage', { to: 'probe', message: 'go' }, /not a qualified/],
  ]) {
    const { status, out } = guard(t, payload(tool, input));
    assert.equal(status, 0, tool);
    assert.equal(out.permissionDecision, 'deny', tool);
    assert.match(out.permissionDecisionReason, why, tool);
  }
});

test('T32: a revoked or missing assignment, an unaliased model or unreadable input fails closed', (t) => {
  assert.equal(guard(t, payload('Agent', { subagent_type: 'probe' }), { ...ASSIGNED, status: 'revoked' }).out.permissionDecision, 'deny');
  assert.equal(guard(t, payload('Agent', { subagent_type: 'probe' }), 'missing').out.permissionDecision, 'deny');
  assert.match(guard(t, payload('Agent', { subagent_type: 'probe' }), { ...ASSIGNED, model: 'gpt-6.1-sol' }).out.permissionDecisionReason, /no Agent alias/);
  const garbled = guard(t, null, ASSIGNED, { raw: '{not json' });
  assert.equal(garbled.status, 2, 'exit 2 blocks the call under onFailure: block');
  // Tools that do not delegate pass untouched.
  const read = guard(t, payload('Read', { file_path: 'input.txt' }));
  assert.deepEqual([read.status, read.out], [0, null]);
});

test("passthrough: an interactive parent's guard leaves the operator's own delegation alone and routes only orbit-child calls", (t) => {
  const PASS = { status: 'active', passthrough: true };
  for (const [tool, input] of [['Agent', { subagent_type: 'Explore', prompt: 'find the config loader', model: 'sonnet' }], ['Task', { subagent_type: 'general-purpose', prompt: 'x' }],
    ['Skill', { skill: 'simplify' }], ['SendMessage', { to: 'a1', message: 'hi' }], ['Agent', { subagent_type: 'fork', prompt: 'x' }]]) {
    const { status, out } = guard(t, payload(tool, input), PASS);
    assert.equal(status, 0);
    assert.equal(out, null, `${tool} passes untouched: no decision, no rewrite`);
  }
  const child = guard(t, payload('Agent', { description: 'orbit-child:one', prompt: 'x' }), PASS);
  assert.equal(child.out.permissionDecision, 'deny', "an orbit-child call with no recorded child is still the Router's, and refused");
  const revoked = guard(t, payload('Agent', { description: 'orbit-child:one', prompt: 'x' }), { status: 'revoked', passthrough: true });
  assert.match(revoked.out.permissionDecisionReason, /assignment revoked/);
});

test("passthrough adapter: the guard's hooks only, with no model, effort or caps", async () => {
  const { claudeLaunch } = await import('../lib/router/launch.mjs');
  const r = claudeLaunch({}, { assignmentFile: '/tmp/a.json', passthrough: true });
  assert.equal(r.args[0], '--settings');
  assert.equal(r.args.length, 2);
  assert.deepEqual(Object.keys(JSON.parse(r.args[1]).hooks).sort(), ['PreToolUse', 'SubagentStart', 'SubagentStop']);
  assert.deepEqual(r.env, { ORBIT_ROUTER_ASSIGNMENT: '/tmp/a.json' });
  assert.deepEqual(r.assignment, { status: 'active', passthrough: true });
});

// BF-MWYTZENQ2U5I: Claude Code's daemon hosts a background session in a process it started earlier, which has the
// launch's flags and none of its environment. The hook is run here exactly as the adapter's settings install it.
test("passthrough adapter: its hooks name the assignment file themselves, so a session without the launch's environment still passes", async (t) => {
  const { claudeLaunch } = await import('../lib/router/launch.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'router-guard-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'assignment.json');
  const adapter = claudeLaunch({}, { assignmentFile: file, passthrough: true });
  writeFileSync(file, JSON.stringify(adapter.assignment));
  const { hooks } = JSON.parse(adapter.args[1]);
  const run = (hook, event, env = {}) => {
    const r = spawnExited(hook.command, hook.args, { input: JSON.stringify(event), encoding: 'utf8', env: { PATH: process.env.PATH, ...env } }); // path-allow: node runs the guard
    return { status: r.status, out: r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null };
  };
  for (const name of ['PreToolUse', 'SubagentStart', 'SubagentStop']) assert.deepEqual(hooks[name][0].hooks[0].args.slice(-2), ['--assignment', file], name);
  const pre = hooks.PreToolUse[0].hooks[0];
  for (const [tool, input] of [['Agent', { subagent_type: 'general-purpose', description: 'Codex memory docs', prompt: 'x' }], ['Skill', { skill: 'simplify' }]]) {
    assert.deepEqual(run(pre, payload(tool, input)), { status: 0, out: null }, `${tool}: no environment, and the call still passes`);
  }
  // The hook's own file wins over a variable left by another launch. A file that has gone grants no child, and leaves
  // the session's own subagents alone (EN-MWYU6DZ9IKXZ: a background job's hooks outlive any one folder clean-up).
  assert.deepEqual(run(pre, payload('Agent', { subagent_type: 'Explore', prompt: 'x' }), { ORBIT_ROUTER_ASSIGNMENT: join(dir, 'other.json') }), { status: 0, out: null });
  rmSync(file);
  assert.deepEqual(run(pre, payload('Agent', { subagent_type: 'Explore', prompt: 'x' })), { status: 0, out: null });
  assert.match(run(pre, payload('Agent', { description: 'orbit-child:one', prompt: 'x' })).out.permissionDecisionReason, /assignment missing; delegation refused/);
});

test('a routed launch keeps its assignment in the environment its depth cap travels in', async () => {
  const { claudeLaunch } = await import('../lib/router/launch.mjs');
  const strict = claudeLaunch({ model: 'claude-opus-5-5[1m]', effort: null }, { assignmentFile: '/tmp/a.json' });
  const { hooks } = JSON.parse(strict.args.at(-1));
  assert.ok(Object.values(hooks).flat().every(h => h.hooks.every(c => !c.args.includes('--assignment'))), 'a session that lost the caps finds no assignment either, and refuses');
  assert.equal(strict.env.ORBIT_ROUTER_ASSIGNMENT, '/tmp/a.json');
});
