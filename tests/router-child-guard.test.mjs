import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { practicalFixture, childSpec as fixtureChildSpec } from './helpers/practical-router.mjs';
import { childRequest, beginChild, reconcileChild, nativeLifecycle, readParent, childBrief, nativeChild, revokeParent, READ_ONLY_AGENT, registerParent, bindJob, backgroundAssignmentFile, findSessionParent } from '../lib/router/children.mjs';
import { GUARD, claudeLaunch } from '../lib/router/launch.mjs';
import { agentAlias } from '../lib/router/delegation-guard.mjs';

// Successful native lifecycle fixtures use a qualified Opus route; Fable refusal is tested separately.
const childSpec = (over = {}) => fixtureChildSpec({ role: 'review', ...over });

// The guard as the hook subprocess a child-routing launch installs, over the payload shapes Claude Code sends.
const common = { session_id: 'parent-session', transcript_path: '/t/parent.jsonl', cwd: '/w', permission_mode: 'dontAsk' };
const agentCall = tool_input => ({ ...common, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input, tool_use_id: 'toolu_1' });
const started = agent_id => ({ ...common, hook_event_name: 'SubagentStart', agent_id, agent_type: READ_ONLY_AGENT });
const stopped = (agent_id, agent_transcript_path) => ({ ...common, hook_event_name: 'SubagentStop', stop_hook_active: false, agent_id, agent_type: READ_ONLY_AGENT, agent_transcript_path });
function routedSession(f) {
  const assignment = join(f.root, 'assignment.json');
  writeFileSync(assignment, JSON.stringify({ status: 'active', model: 'claude-opus-5-5[1m]', effort: 'high', children: { parent: f.parent } }));
  return event => {
    const t0 = Date.now(), r = spawnExited(process.execPath, [GUARD], { env: { ...f.env, ORBIT_ROUTER_ASSIGNMENT: assignment }, encoding: 'utf8', input: JSON.stringify(event) });
    return { status: r.status, stderr: r.stderr, ms: Date.now() - t0, out: r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null };
  };
}
// A native child's transcript as the harness writes it: its brief, the API request it made and how it ended.
function transcript(f, name, spec, applied, { said = 'Done.', failed = false } = {}) {
  const file = join(f.root, `${name}.jsonl`);
  writeFileSync(file, [{ message: { role: 'user', content: childBrief(spec) } },
    { type: 'api-request', provider: 'anthropic', params: { model: applied.model, output_config: { effort: applied.effort } } },
    { message: { role: 'assistant', content: [{ type: 'text', text: said }], stop_reason: 'end_turn' } },
    { type: 'result', is_error: failed }].map(JSON.stringify).join('\n'));
  return file;
}
const passingCheck = f => { mkdirSync(join(f.root, 'tests'), { recursive: true }); writeFileSync(join(f.root, 'tests/check.test.mjs'), 'import assert from "node:assert/strict"; assert.ok(true);'); };

test('native guard uses a recorded child profile, denies unrecorded children and records the native completion', t => {
  const f = practicalFixture(t), assignment = join(f.root, 'assignment.json'), spec = childSpec();
  writeFileSync(assignment, JSON.stringify({ status: 'active', model: 'claude-opus-5-5[1m]', effort: 'high', children: { parent: f.parent } }));
  const call = input => {
    const r = spawnExited(process.execPath, [GUARD], { env: { ...f.env, ORBIT_ROUTER_ASSIGNMENT: assignment }, encoding: 'utf8',
      input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: input }) });
    assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).hookSpecificOutput;
  };
  assert.match(call({ prompt: spec.summary }).permissionDecisionReason, /child-decision-missing/);
  const d = childRequest(f.parent, spec, { env: f.env });
  const allowed = call({ description: 'orbit-child:one', prompt: spec.summary, subagent_type: READ_ONLY_AGENT, model: 'opus', run_in_background: true });
  assert.equal(allowed.permissionDecision, 'allow');
  assert.equal(allowed.updatedInput.model, 'opus'); assert.equal(allowed.updatedInput.effort, 'high');
  assert.equal(allowed.updatedInput.run_in_background, false);
  assert.equal(allowed.updatedInput.subagent_type, READ_ONLY_AGENT, 'a read-only contract runs as the read-only agent, whatever type was asked for');
  nativeLifecycle(f.parent, { hook_event_name: 'SubagentStart', agent_id: 'fixture-agent', agent_type: READ_ONLY_AGENT }, { env: f.env });
  const transcript = join(f.root, 'agent.jsonl');
  writeFileSync(transcript, [ { message: { role: 'user', content: childBrief(spec) } },
    { type: 'api-request', provider: 'anthropic', params: { model: d.choice.model, output_config: { effort: d.choice.effort } } } ].map(JSON.stringify).join('\n'));
  const stopped = nativeLifecycle(f.parent, { hook_event_name: 'SubagentStop', agent_id: 'fixture-agent', agent_type: READ_ONLY_AGENT, agent_transcript_path: transcript }, { env: f.env });
  assert.equal(stopped.receipt.observation, 'confirmed');
  assert.equal(stopped.state, 'held', 'a native response is not independent acceptance');
  assert.equal(readParent(f.parent).children.one.native_id, 'fixture-agent');
  assert.equal(call({ description: 'orbit-child:one', prompt: spec.summary }).permissionDecision, 'deny', 'no duplicate dispatch');
});

// Decision 2A (BF-MX4KRPE43MX2) ranks opus-high ahead of fable-medium on ordinary work, so an ordinary Claude child now
// runs Opus (T31 below) and the Fable alias is reached through the extraction tier: both of its roles are covered here.
test('a Fable child runs the Fable release its profile names, or is refused', t => {
  for (const background of [false, true]) for (const role of ['extract', 'summarize']) {
    const base = practicalFixture(t), bg = background ? backgroundParent(base) : null;
    const f = bg ? { ...base, parent: bg.parent } : base;
    const hook = bg ? bg.hook : routedSession(f), spec = childSpec({ role, complexity: 'ordinary' });
    passingCheck(f);
    const d = childRequest(f.parent, spec, { env: f.env });
    assert.equal(d.choice.profile, 'fable-low');
    assert.equal(d.choice.model, 'claude-fable-5-1[1m]');
    const actual = transcript(f, 'fable-5-2', spec, { ...d.choice, model: 'claude-fable-5-2' });
    const answer = hook(agentCall({ description: 'orbit-child:one', prompt: spec.summary })).out;
    if (answer.permissionDecision === 'allow') {
      hook(started('fable-child'));
      hook(stopped('fable-child', actual));
      assert.equal(readParent(f.parent).children.one.acceptance.state, 'provisionally-accepted');
      assert.equal(readParent(f.parent).children.one.receipt.observation, 'confirmed',
        'an allowed Fable alias must run the release its profile names');
    } else {
      assert.equal(answer.permissionDecision, 'deny');
      assert.match(answer.permissionDecisionReason, /alias.*release/);
      const p = readParent(f.parent);
      assert.equal(p.status, 'active');
      assert.equal(p.children.one.state, 'held');
      assert.equal(p.children.one.receipt, undefined, 'a refused child never launched');
      assert.deepEqual(p.controller.launches, {});
      assert.equal(p.allowance.spent, 0);
      assert.equal(p.allowance.reservations.one.state, 'settled');
      assert.equal(p.allowance.reservations.one.spent, 0);
      const next = childRequest(f.parent, childSpec({ key: 'managed', mechanism: 'managed', harness: 'codex' }), { env: f.env });
      assert.ok(next.choice, JSON.stringify(next.reasons));
    }
  }
});

test('an alias that resolves to an unknown Fable release holds rather than passes', t => {
  const f = practicalFixture(t), hook = routedSession(f), spec = childSpec({ role: 'extract' });
  passingCheck(f);
  const d = childRequest(f.parent, spec, { env: f.env });
  // A child already launched by an older guard must still be checked strictly when it stops.
  beginChild(f.parent, spec.key, { env: f.env });
  reconcileChild(f.parent, spec.key, 'old-fable-child');
  const duplicate = hook(agentCall({ description: 'orbit-child:one', prompt: spec.summary })).out;
  assert.equal(duplicate.permissionDecision, 'deny');
  assert.equal(readParent(f.parent).children.one.state, 'running', 'refusal cannot cancel an already launched child');
  assert.equal(readParent(f.parent).allowance.reservations.one.state, 'reserved');
  const actual = transcript(f, 'unknown-fable', spec, { ...d.choice, model: 'claude-fable-99-0' });
  const end = hook(stopped('old-fable-child', actual));
  assert.equal(end.status, 0, end.stderr);
  const p = readParent(f.parent), child = p.children.one;
  assert.equal(child.receipt.observation, 'mismatch');
  assert.equal(child.acceptance.state, 'provisionally-accepted');
  assert.equal(child.state, 'held');
  assert.equal(p.status, 'held');
  assert.equal(childRequest(f.parent, childSpec({ key: 'next' }), { env: f.env }).choice, null);
});

test('a native model mismatch holds the parent even when provider evidence is missing', t => {
  const f = practicalFixture(t), spec = childSpec();
  childRequest(f.parent, spec, { env: f.env });
  const assignment = join(f.root, 'assignment.json');
  writeFileSync(assignment, JSON.stringify({ status: 'active', model: 'claude-opus-5-5[1m]', children: { parent: f.parent } }));
  spawnExited(process.execPath, [GUARD], { env: { ...f.env, ORBIT_ROUTER_ASSIGNMENT: assignment }, input: JSON.stringify({
    hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { description: 'orbit-child:one', prompt: spec.summary, subagent_type: READ_ONLY_AGENT } }) });
  nativeLifecycle(f.parent, { hook_event_name: 'SubagentStart', agent_id: 'bad-agent', agent_type: READ_ONLY_AGENT }, { env: f.env });
  const transcript = join(f.root, 'bad.jsonl');
  writeFileSync(transcript, [ { message: { role: 'user', content: childBrief(spec) } },
    { type: 'api-request', params: { model: 'wrong-model', output_config: { effort: 'low' } } } ].map(JSON.stringify).join('\n'));
  nativeLifecycle(f.parent, { hook_event_name: 'SubagentStop', agent_id: 'bad-agent', agent_type: READ_ONLY_AGENT, agent_transcript_path: transcript }, { env: f.env });
  assert.equal(readParent(f.parent).status, 'held');
  assert.equal(childRequest(f.parent, childSpec({ key: 'next' }), { env: f.env }).choice, null);
});


test('a native terminal failure cannot release dependencies even when frozen acceptance passes', t => {
  const f = practicalFixture(t), spec = childSpec();
  mkdirSync(join(f.root, 'tests'));
  writeFileSync(join(f.root, 'tests/check.test.mjs'), 'import assert from "node:assert/strict"; assert.ok(true);');
  const d = childRequest(f.parent, spec, { env: f.env });
  nativeChild(f.parent, { description: 'orbit-child:one', prompt: spec.summary }, { env: f.env });
  nativeLifecycle(f.parent, { hook_event_name: 'SubagentStart', agent_id: 'failed-native', agent_type: READ_ONLY_AGENT }, { env: f.env });
  const transcript = join(f.root, 'failed-native.jsonl');
  writeFileSync(transcript, [{ message: { role: 'user', content: childBrief(spec) } },
    { type: 'api-request', provider: 'anthropic', params: { model: d.choice.model, output_config: { effort: d.choice.effort } } },
    { type: 'result', is_error: true }].map(JSON.stringify).join('\n'));
  const end = nativeLifecycle(f.parent, { hook_event_name: 'SubagentStop', agent_id: 'failed-native', agent_transcript_path: transcript }, { env: f.env });
  assert.equal(end.receipt.observation, 'confirmed');
  assert.equal(end.acceptance.state, 'provisionally-accepted');
  assert.equal(end.state, 'held');
  assert.equal(childRequest(f.parent, childSpec({ key: 'next', depends_on: ['one'] }), { env: f.env }).reasons[0].code, 'child-input-unaccepted');
});

test('the read-only agent a read-only child runs as has only reading tools', () => {
  const text = readFileSync(join(import.meta.dirname, '../plugin/agents/read-only-child.md'), 'utf8');
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? ''; // safety-allow: regular-expression match, no child process
  assert.equal(`orbit:${/^name: (.+)$/m.exec(front)?.[1]}`, READ_ONLY_AGENT, 'the guard names the plugin agent this file defines'); // safety-allow: regular-expression match, no child process
  assert.deepEqual(/^tools: (.+)$/m.exec(front)?.[1].split(/,\s*/).sort(), ['Glob', 'Grep', 'Read']); // safety-allow: regular-expression match, no child process
});

test('T31: two children with different roles in one session each obey their own recorded decision', t => {
  const f = practicalFixture(t), hook = routedSession(f);
  passingCheck(f);
  const review = childSpec(), summarize = childSpec({ key: 'two', role: 'summarize', complexity: 'ordinary', depends_on: ['one'],
    summary: 'Summarize why the parser rejects nested quotes across its three modules' });
  // An ordinary investigation, which ran fable-medium before decision 2A, now runs Opus like the review beside it.
  const investigate = childSpec({ key: 'three', role: 'investigate', complexity: 'ordinary', summary: 'Investigate why the parser rejects nested quotes' });
  const first = childRequest(f.parent, review, { env: f.env });
  const one = hook(agentCall({ description: 'orbit-child:one', prompt: review.summary, subagent_type: 'general-purpose', model: 'opus' })).out;
  assert.equal(one.permissionDecision, 'allow');
  assert.deepEqual([one.updatedInput.model, one.updatedInput.effort], [agentAlias(first.choice.model), first.choice.effort]);
  assert.equal(first.choice.profile, 'opus-high');
  assert.equal(hook(started('agent-one')).status, 0);
  const end = hook(stopped('agent-one', transcript(f, 'one', review, first.choice)));
  assert.deepEqual([end.status, end.out], [0, null], 'the lifecycle hook records its receipt and says nothing');
  assert.equal(readParent(f.parent).children.one.receipt.observation, 'confirmed');
  assert.equal(readParent(f.parent).children.one.state, 'accepted', 'an independently re-run check accepted it');
  // The successor is released only because its predecessor was provisionally accepted.
  const second = childRequest(f.parent, summarize, { env: f.env });
  assert.ok(second.choice, JSON.stringify(second.reasons));
  const two = hook(agentCall({ description: 'orbit-child:two', prompt: summarize.summary, subagent_type: 'general-purpose' })).out;
  assert.equal(second.choice.profile, 'fable-low');
  assert.equal(two.permissionDecision, 'deny', 'the next role has its own choice, whose alias is unqualified');
  assert.match(two.permissionDecisionReason, /child-model-alias-unqualified/);
  assert.equal(readParent(f.parent).status, 'active');
  assert.equal(childRequest(f.parent, investigate, { env: f.env }).choice?.profile, 'opus-high');
});

test("T15: a child's own statement never accepts; an uncorrelated stop is unknown and releases nothing", t => {
  const f = practicalFixture(t), hook = routedSession(f), spec = childSpec();
  mkdirSync(join(f.root, 'tests'));
  writeFileSync(join(f.root, 'tests/check.test.mjs'), 'import assert from "node:assert/strict"; assert.fail("identifiers repeat");');
  const d = childRequest(f.parent, spec, { env: f.env });
  hook(agentCall({ description: 'orbit-child:one', prompt: spec.summary }));
  hook(started('agent-one'));
  hook(stopped('agent-one', transcript(f, 'one', spec, d.choice, { said: 'AC1 passes: every identifier occurs once. Accepted.' })));
  const c = readParent(f.parent).children.one;
  assert.deepEqual([c.receipt.observation, c.acceptance.state, c.state], ['confirmed', 'failed', 'held']);
  assert.equal(childRequest(f.parent, childSpec({ key: 'next', depends_on: ['one'] }), { env: f.env }).reasons[0].code, 'child-input-unaccepted');

  const g = practicalFixture(t), other = routedSession(g);
  passingCheck(g);
  childRequest(g.parent, spec, { env: g.env });
  other(agentCall({ description: 'orbit-child:one', prompt: spec.summary }));
  other(started('agent-one'));
  other(stopped('agent-one', join(g.root, 'absent.jsonl')));
  const u = readParent(g.parent).children.one;
  assert.deepEqual([u.receipt.observation, u.state], ['unknown', 'held'], 'no applied settings were observed, so nothing is released');
  assert.equal(childRequest(g.parent, childSpec({ key: 'next', depends_on: ['one'] }), { env: g.env }).reasons[0].code, 'child-input-unaccepted');
});

test('T32: a held, revoked or unreadable child decision is refused, and the qualified denials still hold', t => {
  const f = practicalFixture(t), hook = routedSession(f), spec = childSpec();
  childRequest(f.parent, spec, { env: f.env });
  const held = childRequest(f.parent, childSpec({ key: 'two' }), { env: f.env });
  assert.equal(held.reasons[0].code, 'child-concurrency');
  const deny = input => { const r = hook(agentCall(input)); assert.equal(r.status, 0, r.stderr); assert.equal(r.out.permissionDecision, 'deny'); return r.out.permissionDecisionReason; };
  assert.match(deny({ description: 'orbit-child:two', prompt: spec.summary }), /child-decision-missing/, 'a held request is no decision');
  assert.match(deny({ prompt: spec.summary, subagent_type: 'general-purpose' }), /child-decision-missing/, 'an unkeyed call is no decision');
  assert.match(deny({ description: 'orbit-child:one', prompt: 'Something else entirely' }), /child-contract-mismatch/);
  for (const [tool, input, why] of [['Agent', { description: 'orbit-child:one', prompt: spec.summary, subagent_type: 'fork' }, /fork inherits/],
    ['Agent', { description: 'orbit-child:one', prompt: spec.summary, isolation: 'remote' }, /remote isolation/],
    ['Workflow', { script: 'export const meta={}' }, /not a qualified/], ['Skill', { skill: 'x' }, /Skill x: skill-unresolved/], ['SendMessage', { to: 'x', message: 'go' }, /not a qualified/]]) {
    const r = hook({ ...agentCall(input), tool_name: tool });
    assert.equal(r.out.permissionDecision, 'deny', tool); assert.match(r.out.permissionDecisionReason, why, tool);
  }
  revokeParent(f.parent);
  assert.match(deny({ description: 'orbit-child:one', prompt: spec.summary }), /revoked/);
  writeFileSync(f.parent, '{not json');
  assert.match(deny({ description: 'orbit-child:one', prompt: spec.summary }), /JSON/, 'an unreadable decision denies');
});

test('T32: a child-routing launch blocks on any guard failure, and a guard that crashes or runs past its timeout allows nothing', async t => {
  const settings = JSON.parse(claudeLaunch({ model: 'claude-opus-5-5[1m]' }, { assignmentFile: '/run/a.json', childRouting: true }).args.at(-1));
  for (const name of ['PreToolUse', 'SubagentStart', 'SubagentStop']) {
    const [hook] = settings.hooks[name][0].hooks;
    assert.deepEqual([hook.args, hook.onFailure, hook.timeout], [[GUARD], 'block', 5], name);
  }
  const f = practicalFixture(t), hook = routedSession(f), spec = childSpec();
  childRequest(f.parent, spec, { env: f.env });
  hook(agentCall({ description: 'orbit-child:one', prompt: spec.summary }));
  hook(started('agent-one'));
  writeFileSync(f.parent, '{not json');
  const crashed = hook(stopped('agent-one', join(f.root, 'absent.jsonl')));
  assert.deepEqual([crashed.status, crashed.out], [1, null]);
  assert.match(crashed.stderr, /child receipt held/);
  // Past its timeout the harness kills the guard: by then it has written no decision, so onFailure: block refuses it.
  const slow = spawn(process.execPath, [GUARD], { env: { ...f.env, ORBIT_ROUTER_ASSIGNMENT: join(f.root, 'assignment.json') } });
  let out = ''; slow.stdout.on('data', d => { out += d; });
  slow.stdin.write(JSON.stringify(agentCall({ description: 'orbit-child:one', prompt: spec.summary })).slice(0, 40));
  setTimeout(() => slow.kill('SIGKILL'), 500);
  const [, signal] = await new Promise(done => slow.on('close', (...a) => done(a)));
  assert.deepEqual([signal, out], ['SIGKILL', '']);
});

test("the stop hook's checks share one deadline inside the hook's timeout, and a check cut short holds the child", t => {
  const f = practicalFixture(t), hook = routedSession(f), spec = childSpec();
  mkdirSync(join(f.root, 'tests'));
  // Fails at once when the guard first re-runs it, then hangs when completion verification runs it again.
  writeFileSync(join(f.root, 'tests/check.test.mjs'), ['import assert from "node:assert/strict";', 'import { existsSync, writeFileSync } from "node:fs";',
    'if (existsSync("ran-once")) await new Promise(r => setTimeout(r, 30000));', 'writeFileSync("ran-once", "");', 'assert.fail("identifiers repeat");'].join('\n'));
  const d = childRequest(f.parent, spec, { env: f.env });
  hook(agentCall({ description: 'orbit-child:one', prompt: spec.summary }));
  hook(started('agent-one'));
  const end = hook(stopped('agent-one', transcript(f, 'one', spec, d.choice)));
  assert.equal(end.status, 0, end.stderr);
  assert.ok(end.ms < 5000, `the stop hook took ${end.ms} ms of its 5 s`);
  const c = readParent(f.parent).children.one;
  assert.deepEqual([c.receipt.observation, c.acceptance.state, c.state], ['confirmed', 'failed', 'held']);
});

// EN-MWYU6DZ9IKXZ: a `claude --bg` task session. Claude Code's daemon hosts it in a process it started earlier, with the
// launch's flags (the job's respawnFlags) and none of its environment; the job folder is what lives as long as it does.
function backgroundParent(f, { session = 'bg-session-0001', job = 'bgjob001' } = {}) {
  const parent = registerParent({ main: f.root, dir: f.root, id: 'bg-parent', choice: readParent(f.parent).choice, activation: f.activation, background: true, env: f.env });
  const assignment = backgroundAssignmentFile(f.root, 'bg-parent');
  const adapter = claudeLaunch({}, { assignmentFile: assignment, passthrough: true, background: true });
  writeFileSync(assignment, JSON.stringify({ ...adapter.assignment, children: { parent } }));
  const jobDir = join(f.env.HOME, '.claude', 'jobs', job);
  mkdirSync(jobDir, { recursive: true });
  writeFileSync(join(jobDir, 'state.json'), JSON.stringify({ state: 'working', sessionId: session, respawnFlags: [...adapter.args, '-n', 'EN-FIXTURE'] }));
  bindJob(parent, assignment, { env: f.env });
  // A process with the launch's flags and none of its environment: no ORBIT_* at all, only Claude Code's own variables.
  const daemonEnv = { ...withoutOrbitEnv(f.env), CLAUDE_CODE_SESSION_ID: session };
  // Run the hook the saved flags name, as Claude Code would, for the session `as` (the job's own by default).
  const hook = (event, { env = daemonEnv, as = session } = {}) => {
    const settings = JSON.parse(adapter.args[1]), name = event.hook_event_name, [h] = settings.hooks[name][0].hooks;
    const r = spawnExited(h.command, h.args, { env, encoding: 'utf8', input: JSON.stringify({ ...common, ...event, session_id: as }) });
    return { status: r.status, stderr: r.stderr, out: r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null };
  };
  const cli = (args, env = daemonEnv) => spawnExited(process.execPath, [ROUTER_CLI, ...args], { cwd: f.root, env, encoding: 'utf8', timeout: 15_000 });
  return { parent, assignment, jobDir, session, daemonEnv, hook, cli };
}
const ROUTER_CLI = fileURLToPath(new URL('../ops/router.mjs', import.meta.url));

test('a daemon-hosted parent finds its parent record without the launch environment', t => {
  const f = practicalFixture(t), bg = backgroundParent(f), spec = childSpec();
  assert.equal(findSessionParent(f.root, bg.session, { env: f.env }), bg.parent);
  assert.match(bg.hook({ hook_event_name: 'SessionStart', source: 'startup' }).out.additionalContext,
    /background session is a Router parent[\s\S]*orbit-child:<key>/, 'its SessionStart hook offers the section, native route included');
  const contract = join(f.root, 'child.json'); writeFileSync(contract, JSON.stringify(spec));
  const asked = bg.cli(['child', 'request', '--input', contract]);
  assert.equal(asked.status, 0, asked.stderr);
  assert.equal(JSON.parse(asked.stdout).choice.profile, 'opus-high', 'the request found the background parent by its session');
  const allowed = bg.hook(agentCall({ description: 'orbit-child:one', prompt: spec.summary, subagent_type: 'general-purpose' })).out;
  assert.equal(allowed.permissionDecision, 'allow', `the guard found its assignment through its own arguments: ${allowed.permissionDecisionReason}`);
  assert.equal(allowed.updatedInput.subagent_type, READ_ONLY_AGENT);
  assert.equal(bg.hook(agentCall({ description: 'ordinary', prompt: 'look around' })).out, null, "the session's own subagents are untouched");
});

test('a background parent answers only its own session, and grants nothing once its job is removed', t => {
  const f = practicalFixture(t), bg = backgroundParent(f), spec = childSpec();
  const contract = join(f.root, 'child.json'); writeFileSync(contract, JSON.stringify(spec));
  // A copy or fork of the session runs the same hooks under another session id.
  const other = { ...bg.daemonEnv, CLAUDE_CODE_SESSION_ID: 'another-session' };
  const refused = bg.cli(['child', 'request', '--input', contract], other);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /child requires a routed parent grant/);
  assert.equal(bg.hook({ hook_event_name: 'SessionStart', source: 'resume' }, { env: other, as: 'another-session' }).out, null);
  assert.match(bg.hook(agentCall({ description: 'orbit-child:one', prompt: spec.summary }), { env: other, as: 'another-session' }).out.permissionDecisionReason, /parent-owner/);
  assert.equal(bg.hook(agentCall({ description: 'ordinary', prompt: 'look around' }), { env: other, as: 'another-session' }).out, null, "the copy's own subagents are untouched");
  // `claude rm` deletes the job folder: the session has ended for good.
  rmSync(bg.jobDir, { recursive: true });
  assert.equal(findSessionParent(f.root, bg.session, { env: f.env }), null);
  assert.equal(readParent(bg.parent).status, 'revoked');
  assert.equal(bg.cli(['child', 'request', '--input', contract]).status, 1);
});

test("a passthrough guard whose assignment file is gone refuses orbit-child calls and leaves the session's own subagents alone", t => {
  const f = practicalFixture(t), bg = backgroundParent(f);
  rmSync(bg.assignment);
  assert.equal(bg.hook(agentCall({ description: 'ordinary', prompt: 'look around' })).out, null);
  assert.match(bg.hook(agentCall({ description: 'orbit-child:one', prompt: 'x' })).out.permissionDecisionReason, /assignment missing/);
  assert.equal(bg.hook({ hook_event_name: 'SessionStart', source: 'startup' }).out, null, 'no section without a grant');
});

test('a background parent binds only to the one job whose saved flags name its assignment', t => {
  const f = practicalFixture(t);
  const parent = registerParent({ main: f.root, dir: f.root, id: 'bg-unbound', choice: readParent(f.parent).choice, activation: f.activation, background: true, env: f.env });
  const assignment = backgroundAssignmentFile(f.root, 'bg-unbound');
  assert.throws(() => bindJob(parent, assignment, { env: f.env }), /no background job names this launch's assignment/);
  const settings = claudeLaunch({}, { assignmentFile: assignment, passthrough: true, background: true }).args;
  for (const job of ['jobaaaa1', 'jobaaaa2']) {
    mkdirSync(join(f.env.HOME, '.claude', 'jobs', job), { recursive: true });
    writeFileSync(join(f.env.HOME, '.claude', 'jobs', job, 'state.json'), JSON.stringify({ sessionId: `${job}-session`, respawnFlags: settings }));
  }
  assert.throws(() => bindJob(parent, assignment, { env: f.env }), /more than one/);
  assert.equal(readParent(parent).status, 'active');
  assert.equal(findSessionParent(f.root, 'jobaaaa1-session', { env: f.env }), null, 'an unbound parent belongs to no session');
});
