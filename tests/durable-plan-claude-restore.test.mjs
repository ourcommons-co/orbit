// AC2 and AC5 (T-MVYYJSE8WK8D): SessionStart restores a bounded, versioned capsule only to an attached session;
// UserPromptSubmit re-delivers a changed revision and reports retirement; wrong worktree/task, stale and retired
// plans are withheld visibly. Routing references stay on their stable step ids, are reported as intent needing
// revalidation, and no boundary applies a model or effort setting. The next action is the fixture's deterministic
// stand-in for the model (nextAction): it acts on the capsule's current step, so the tests check what is acted on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, readdirSync, existsSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { claudeFixture, claudeWriter, nextAction } from './helpers/durable-plan-claude-fixture.mjs';
import { assignmentInput, task } from './helpers/durable-plan-fixture.mjs';
import { CAPSULE_LIMIT } from '../lib/durable-plan-claude.mjs';

const context = out => out?.hookSpecificOutput?.additionalContext ?? null;
const act = (f, out) => {                                              // the action the agent takes on its next turn
  const a = nextAction(context(out));
  if (a) writeFileSync(join(f.worktree, 'proof.txt'), a.text);
  return a;
};

test('startup for the launched task attaches and restores; a changed revision reaches the next prompt and its action', t => {
  const f = claudeFixture(t);
  f.seed({ writer: { provider: 'codex', session_id: 'planner' } });
  const binding = { ORBIT_PLAN_BINDING: 'task:T-FIXTURE' };
  const out = f.ok(f.hook(f.start('startup', 'S1'), { extra: binding }));
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.ok(Buffer.byteLength(context(out)) <= CAPSULE_LIMIT);
  assert.match(context(out), /^ORBIT PLAN \S+ revision 2 \(restored at startup, attached: launched for task:T-FIXTURE\)/);
  assert.match(out.systemMessage, /restored \(startup\): current \[build\]/);
  assert.deepEqual(act(f, out), { step: 'build', text: 'Build' });
  assert.ok(f.show().attachments.some(a => a.writer.session_id === `S1@${process.pid}`), 'attachment is recorded, not implied');
  // Another writer revises the plan: the next prompt delivers revision 3 and the action follows it, not revision 2.
  f.mutate('update', { writer: { provider: 'codex', session_id: 'planner' }, reason: 'Replan', steps: [
    { id: 'build', text: 'Build', status: 'completed' }, { id: 'verify', text: 'Write VIOLET-73 to proof.txt', status: 'in_progress' }] });
  const refreshed = f.ok(f.hook(f.prompt('S1'), { extra: binding }));
  assert.match(context(refreshed), /revision 3 \(changed from revision 2\)/);
  assert.deepEqual(act(f, refreshed), { step: 'verify', text: 'Write VIOLET-73 to proof.txt' });
  assert.equal(readFileSync(join(f.worktree, 'proof.txt'), 'utf8'), 'Write VIOLET-73 to proof.txt');
  assert.equal(f.ok(f.hook(f.prompt('S1'), { extra: binding })), null, 'unchanged revision: nothing re-sent');
  // The session's own successful native update does not trigger a re-delivery of what it already knows.
  f.ok(f.hook(f.create('S1', '1', 'Extra check')));
  assert.equal(f.ok(f.hook(f.prompt('S1'))), null);
});

test('clear in the same Claude process, compact and resume restore the current revision; clear from another process does not', t => {
  const f = claudeFixture(t);
  f.seed();                                                            // attached to S1 in this process
  f.mutate('update', { writer: claudeWriter('S1'), reason: 'Progress', steps: [
    { id: 'build', text: 'Build', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'in_progress' }] });
  for (const [source, session] of [['compact', 'S1'], ['resume', 'S1'], ['clear', 'S2']]) {
    const out = f.ok(f.hook(f.start(source, session)));
    assert.match(context(out), new RegExp(`restored at ${source}`), source);
    assert.deepEqual(act(f, out), { step: 'verify', text: 'Verify' }, source);
  }
  assert.ok(f.show().attachments.some(a => a.writer.session_id === `S2@${process.pid}`));
  const before = f.history().length;
  const other = f.ok(f.hook(f.start('clear', 'S9'), { via: true }));
  assert.equal(nextAction(context(other)), null);
  assert.match(other.systemMessage, /withheld \(unattached\)/);
  assert.doesNotMatch(context(other), /Verify/, 'the plan text is not given to an unattached session');
  // Resume of S1 from a new Claude process is the same session: attached again under the new process.
  const resumed = f.ok(f.hook(f.start('resume', 'S1'), { via: true }));
  assert.match(context(resumed), /attached: same Claude session in a new process/);
  assert.equal(f.history().length, before + 1);
});

test('a new user session, the wrong task and the wrong worktree are withheld visibly and never given the plan', t => {
  const f = claudeFixture(t);
  f.seed();
  const startup = f.ok(f.hook(f.start('startup', 'NEW')));
  assert.match(startup.systemMessage, /withheld \(unattached\)/);
  assert.match(context(startup), /not this session's work unless the user says so/);
  assert.equal(nextAction(context(startup)), null);
  const wrong = f.ok(f.hook(f.start('clear', 'S2'), { extra: { ORBIT_PLAN_BINDING: 'task:T-OTHER' } }));
  assert.match(wrong.systemMessage, /withheld \(wrong-task\).*T-OTHER.*T-FIXTURE/);
  assert.equal(nextAction(context(wrong)), null);
  // S1 is attached in one worktree; starting in another worktree (with its own plan) gets neither plan.
  f.seed({ writer: { provider: 'codex', session_id: 'elsewhere' }, cwd: f.other });
  const elsewhere = f.ok(f.hook(f.start('resume', 'S1', { cwd: f.other })));
  assert.match(elsewhere.systemMessage, /withheld \(unattached\)/);
  assert.doesNotMatch(JSON.stringify(elsewhere), new RegExp(f.show().plan_id));
});

test('retired and replaced plans are not restored; an attached session is told its delivered plan no longer applies', t => {
  const f = claudeFixture(t);
  const first = f.seed();
  f.ok(f.hook(f.start('startup', 'S1')));
  f.mutate('retire', { writer: claudeWriter('S1'), reason: 'Task accepted' });
  const notice = f.ok(f.hook(f.prompt('S1')));
  assert.match(context(notice), new RegExp(`${first.plan_id} \\(last delivered at revision 1\\) is retired or replaced`));
  assert.equal(nextAction(context(notice)), null);
  assert.equal(f.ok(f.hook(f.prompt('S1'))), null, 'reported once');
  for (const source of ['startup', 'resume', 'clear', 'compact']) assert.equal(f.ok(f.hook(f.start(source, 'S1'))), null, source);
  // A replacement owned by the same session is the new plan; the old one is reported, the new one delivered.
  const retired = JSON.parse(f.cli(['history', '--plan', first.plan_id, '--json']).stdout).revisions.at(-1);
  const recreated = f.cli(['create', '--plan', first.plan_id, '--expected-revision', String(retired.revision), '--input', '-', '--json'], {
    writer: claudeWriter('S1'), reason: 'Next task', goal: { text: 'Next', source: { kind: 'task', ref: 'T-FIXTURE' } }, bindings: [task],
    steps: [{ id: 'next', text: 'Next step', status: 'in_progress' }] });
  assert.equal(recreated.status, 0, recreated.stderr);
  const second = JSON.parse(recreated.stdout).plan.plan_id;
  f.ok(f.hook(f.start('compact', 'S1')));
  const p = f.show();
  f.cli(['replace', '--plan', p.plan_id, '--expected-revision', String(p.revision), '--input', '-', '--json'], {
    writer: claudeWriter('S1'), reason: 'Different plan', goal: { text: 'New goal', source: { kind: 'task', ref: 'T-FIXTURE' } },
    bindings: [task], steps: [{ id: 'fresh', text: 'Fresh step', status: 'in_progress' }] });
  const replaced = context(f.ok(f.hook(f.prompt('S1'))));
  assert.match(replaced, new RegExp(`${second} \\(last delivered at revision \\d+\\) is retired or replaced`));
  assert.deepEqual(nextAction(replaced), { step: 'fresh', text: 'Fresh step' });
});

test('a plan made on another branch is withheld as stale, and an unreadable record is reported, not restored', t => {
  const f = claudeFixture(t);
  f.seed();
  f.git(['switch', '-c', 'elsewhere'], f.worktree);
  const stale = f.ok(f.hook(f.start('clear', 'S2')));
  assert.match(stale.systemMessage, /withheld \(stale\).*branch first.*elsewhere/);
  assert.equal(nextAction(context(stale)), null);
  f.git(['switch', 'first'], f.worktree);
  const record = JSON.parse(f.cli(['show', '--json']).stdout).record;
  chmodSync(record, 0o600); writeFileSync(record, '{"version":1,');
  const corrupt = f.ok(f.hook(f.start('compact', 'S1')));
  assert.match(corrupt.systemMessage, /withheld: the plan record for this worktree could not be read \(corrupt JSON record\)/);
  assert.equal(context(corrupt), null);
  assert.equal(readFileSync(record, 'utf8'), '{"version":1,', 'evidence preserved');
});

const routed = f => {
  f.seed();
  f.ok(f.hook(f.start('startup', 'S1')));
  f.ok(f.hook(f.create('S1', '1', 'Implement')));
  f.ok(f.hook(f.create('S1', '2', 'Review')));
  const ids = f.show().steps.filter(s => s.native_ids.length).map(s => s.id);
  f.mutate('revise', { writer: claudeWriter('S1'), reason: 'Router decision', assignments: [
    { ...assignmentInput('build') }, { ...assignmentInput(ids[0]), role: 'implementation', requested: { provider: 'claude', model: 'fixture-deep', effort: 'high' } },
    { ...assignmentInput(ids[1]), role: 'review', requested: { provider: 'codex', model: 'fixture-review', effort: null } }] });
  return ids;
};

test('native rename, reorder and progress keep routing references on their step ids; capture never rewrites them', t => {
  const f = claudeFixture(t);
  const [implement, review] = routed(f);
  const routing = structuredClone(f.show().extensions.routing);
  f.ok(f.hook(f.update('S1', '1', { subject: 'Implement the adapter' })));
  f.mutate('update', { writer: claudeWriter('S1'), reason: 'Reorder', steps: f.show().steps.filter(s => s.status !== 'deleted').reverse().map(s => ({ id: s.id, text: s.text, status: s.status })) });
  f.ok(f.hook(f.update('S1', '2', { status: 'completed' })));
  const p = f.show();
  assert.deepEqual(p.extensions.routing, routing, 'capture and progress cannot reset or move assignments');
  const out = f.ok(f.hook(f.start('compact', 'S1')));
  const text = context(out);
  assert.match(text, /Routing intent \(recorded, NOT applied; the router revalidates/);
  assert.match(text, new RegExp(`\\[${implement}\\] requested claude/fixture-deep/high, decision r1 \\(fixed, operator-locked\\), state needs_revalidation; no receipt`));
  assert.match(text, new RegExp(`\\[${review}\\] requested codex/fixture-review/effort unknown, decision r1`));
  assert.match(text, /\[build\] requested codex\/fixture-model\/high, decision r1/);
  assert.ok(text.indexOf(`[${review}] "Review"`) > -1 && /Done: .*Review/.test(text), 'the renamed and completed steps keep their own lines');
});

test('deletion invalidates a step\'s assignment and a same-titled new task does not inherit it; semantic change needs revision', t => {
  const f = claudeFixture(t);
  const [implement, review] = routed(f);
  f.ok(f.hook(f.update('S1', '2', { status: 'deleted' })));
  f.ok(f.hook(f.create('S1', '3', 'Review')));
  const p = f.show();
  const recreated = p.steps.find(s => s.native_ids.some(n => n.task_id === '3'));
  assert.notEqual(recreated.id, review);
  assert.equal(p.extensions.routing.assignments.filter(a => a.step_id === recreated.id).length, 0);
  f.mutate('update', { writer: claudeWriter('S1'), reason: 'Requirements changed', steps: p.steps.filter(s => s.status !== 'deleted').map(s => ({ id: s.id, text: s.text, status: s.status, ...(s.id === implement ? { semantic_change: true } : {}) })) });
  const text = context(f.ok(f.hook(f.start('resume', 'S1'))));
  assert.match(text, new RegExp(`withheld: assignments for deleted steps ${review} \\(invalidated\\)`));
  assert.match(text, new RegExp(`\\[${implement}\\] requested .* state needs_revision`));
  assert.doesNotMatch(text, new RegExp(`\\[${recreated.id}\\] requested`));
  assert.match(text, /\[build\] requested .* state needs_revalidation/, 'unaffected assignment kept');
});

test('restored capsules separate intent from receipts; no boundary revives a grant, applies a setting or launches', t => {
  const f = claudeFixture(t);
  const [implement] = routed(f);
  f.mutate('receipt', { writer: claudeWriter('S1'), reason: 'Launcher receipt', receipt: {
    attempt_id: 'attempt-1', dispatch_key: 'dispatch-1', step_id: implement, decision_revision: 1, receipt_ref: 'receipt:1',
    actual: { provider: 'claude', model: 'fixture-actual', effort: 'medium' }, observation: 'mismatch' } });
  const envFile = join(f.root, 'claude-env');
  writeFileSync(envFile, '');
  const before = f.recordBytes();
  const outs = ['startup', 'resume', 'clear', 'compact'].map(source => f.ok(f.hook(f.start(source, source === 'clear' ? 'S5' : 'S1'), { extra: { CLAUDE_ENV_FILE: envFile } })));
  outs.push(f.ok(f.hook(f.prompt('S5'), { extra: { CLAUDE_ENV_FILE: envFile } })));
  for (const out of outs.filter(Boolean)) {
    assert.deepEqual(Object.keys(out).sort().filter(k => k !== 'systemMessage'), ['hookSpecificOutput']);
    assert.deepEqual(Object.keys(out.hookSpecificOutput).sort(), ['additionalContext', 'hookEventName']);
  }
  const text = context(outs[3]);
  assert.match(text, new RegExp(`\\[${implement}\\] requested claude/fixture-deep/high, decision r1 .*; last receipt attempt-1: claude/fixture-actual/medium \\(mismatch\\)`));
  assert.match(text, /NOT applied/); assert.doesNotMatch(text, /authorized|granted/);
  assert.equal(readFileSync(envFile, 'utf8'), '', 'no model, effort or environment is set for the session');
  assert.ok(!existsSync(join(f.home, '.claude')), 'no provider settings are written');
  const after = f.history();
  assert.deepEqual(after.slice(-1)[0].extensions.routing, JSON.parse(before).revisions.at(-1).extensions.routing);
  assert.deepEqual(after.map(r => r.event.operation).filter(o => !['create', 'update', 'attach', 'revise', 'receipt'].includes(o)), []);
  assert.equal(after.filter(r => r.event.operation === 'revise').length, 1, 'restore never re-selects or revises');
});

test('an unsupported routing extension version is preserved and reported, never treated as eligible', t => {
  const f = claudeFixture(t);
  f.seed({ extensions: { routing: { version: 2, assignments: [{ opaque: true }] } } });
  const text = context(f.ok(f.hook(f.start('compact', 'S1'))));
  assert.match(text, /Routing: extension version 2 preserved, unsupported here; nothing is eligible\./);
  f.ok(f.hook(f.create('S1', '1', 'Work')));
  assert.deepEqual(f.show().extensions.routing, { version: 2, assignments: [{ opaque: true }] });
});

test('the capsule stays within its byte bound with many long steps and routing references', t => {
  const f = claudeFixture(t);
  const steps = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, text: `Step ${i} ${'detail '.repeat(60)}`, status: i === 0 ? 'in_progress' : 'pending' }));
  f.seed({ steps });
  f.mutate('revise', { writer: claudeWriter('S1'), reason: 'Many', assignments: steps.slice(0, 30).map(s => assignmentInput(s.id)) });
  const text = context(f.ok(f.hook(f.start('compact', 'S1'))));
  assert.ok(Buffer.byteLength(text) <= CAPSULE_LIMIT, `${Buffer.byteLength(text)} bytes`);
  assert.match(text, /Left: .*; \+\d+ more/); assert.match(text, /Full record: `orbit plan show --json`/); assert.match(text, /\+more routing references/);
  assert.deepEqual(nextAction(text)?.step, 's0');
  const cache = readdirSync(join(JSON.parse(f.cli(['show', '--json']).stdout).record, '..', 'claude-delivered'));
  assert.equal(cache.length, 1, 'one delivery marker per session');
});

test('a native task linked by orbit-step:<id> moves that step and its assignment stays with it', t => {
  const f = claudeFixture(t);
  f.seed();
  f.mutate('revise', { writer: claudeWriter('S1'), reason: 'Router decision', assignments: [assignmentInput('build')] });
  const routing = structuredClone(f.show().extensions.routing);
  f.ok(f.hook(f.post('S1', 'TaskCreate', { subject: 'Build it', description: 'orbit-step:build' }, { task: { id: '1', subject: 'Build it' } })));
  f.ok(f.hook(f.update('S1', '1', { subject: 'Build the adapter', status: 'completed' })));
  const p = f.show();
  assert.deepEqual(p.extensions.routing, routing);
  const text = context(f.ok(f.hook(f.start('compact', 'S1'))));
  assert.match(text, /Done: \[build\] "Build the adapter"/);
  assert.match(text, /\[build\] requested codex\/fixture-model\/high, decision r1 .*state needs_revalidation/);
});

test('R-scope: two bindings keep their own routing references and receipts; unassigned bindings borrow nothing', t => {
  const f = claudeFixture(t);
  const first = { kind: 'task', id: 'T-FIXTURE' };
  const second = { kind: 'task', id: 'T-SECOND' };
  const third = { kind: 'task', id: 'T-THIRD' };
  const fourth = { kind: 'task', id: 'T-FOURTH' };
  f.seed();                                                          // bound to first
  f.mutate('attach', { writer: claudeWriter('S1'), reason: 'Attach second', binding: second });
  f.mutate('attach', { writer: claudeWriter('S1'), reason: 'Attach third', binding: third });
  f.mutate('attach', { writer: claudeWriter('S1'), reason: 'Attach fourth', binding: fourth });
  f.mutate('revise', { writer: claudeWriter('S1'), reason: 'First choice', assignments: [
    { ...assignmentInput('build'), binding: first, requested: { provider: 'codex', model: 'fixture-first', effort: 'high' } }] });
  f.mutate('revise', { writer: claudeWriter('S1'), reason: 'Second choice', assignments: [
    { ...assignmentInput('build'), binding: second, requested: { provider: 'claude', model: 'fixture-second', effort: 'medium' } }] });
  f.mutate('revise', { writer: claudeWriter('S1'), reason: 'Fourth choice', assignments: [
    { ...assignmentInput('build'), binding: fourth, requested: { provider: 'claude', model: 'fixture-fourth', effort: 'low' } }] });
  f.mutate('receipt', { writer: claudeWriter('S1'), reason: 'First receipt', receipt: {
    attempt_id: 'attempt-first', dispatch_key: 'dispatch-first', step_id: 'build', decision_revision: 1, receipt_ref: 'receipt:first',
    actual: { provider: 'codex', model: 'fixture-first-actual', effort: 'low' }, observation: 'confirmed' } });
  f.mutate('receipt', { writer: claudeWriter('S1'), reason: 'Second receipt', receipt: {
    attempt_id: 'attempt-second', dispatch_key: 'dispatch-second', step_id: 'build', decision_revision: 2, receipt_ref: 'receipt:second',
    actual: { provider: 'claude', model: 'fixture-second-actual', effort: 'high' }, observation: 'mismatch' } });
  const render = binding => context(f.ok(f.hook(f.start('compact', 'S1'), { extra: { ORBIT_PLAN_BINDING: `${binding.kind}:${binding.id}` } })));
  const t1 = render(first);
  assert.match(t1, /requested codex\/fixture-first\/high, decision r1 .*; last receipt attempt-first: codex\/fixture-first-actual\/low \(confirmed\)/);
  assert.doesNotMatch(t1, /fixture-second|attempt-second|fixture-fourth/);
  const t2 = render(second);
  assert.match(t2, /requested claude\/fixture-second\/medium, decision r2 .*; last receipt attempt-second: claude\/fixture-second-actual\/high \(mismatch\)/);
  assert.doesNotMatch(t2, /fixture-first|attempt-first|fixture-fourth/);
  const t3 = render(third);
  assert.doesNotMatch(t3, /requested|attempt-|fixture-/);
  assert.doesNotMatch(t3, /Routing intent/);
  const t4 = render(fourth);
  assert.match(t4, /requested claude\/fixture-fourth\/low, decision r3 .*; no receipt/);
  assert.doesNotMatch(t4, /attempt-first|attempt-second|fixture-first|fixture-second/);
});
