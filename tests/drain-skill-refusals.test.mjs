// The drain report's refused skill calls (T-MWUMTJY8F9ZV, docs/DRAIN.md#the-report): the event-stream reader over the lines
// Claude Code 2.1.311 printed, and ops/drain.mjs as a child process over the scratch project of drain-fixture.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refusedSkills, skillRefusals } from '../lib/router/skill-refusals.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';

const use = (id, skill, name = 'Skill') => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input: { skill } }] } });
const result = (id, content, is_error = true) => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content, is_error, tool_use_id: id }] } });
const deny = (id, reason) => result(id, `PreToolUse:Skill hook error: router: ${reason}`);
const stream = (...events) => events.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('\n');

const EVENTS = stream(use('t1', 'strata-law'), deny('t1', 'Skill strata-law: skill-forks: /p/SKILL.md: sets context: "fork"'),
  use('t2', 'strata-law'), deny('t2', 'Skill strata-law: skill-forks: /p/SKILL.md: sets context: "fork"'),
  use('t3', 'old'), deny('t3', 'Skill is not a qualified delegation route'));

test('the reader counts each skill and reason, the former guard\'s wording included', () => {
  assert.deepEqual(skillRefusals(EVENTS), [
    { skill: 'strata-law', reason: 'skill-forks: /p/SKILL.md: sets context: "fork"', count: 2 },
    { skill: 'old', reason: 'Skill is not a qualified delegation route', count: 1 },
  ]);
});

test('only a Skill call the guard refused counts: not a loaded one, Claude\'s own refusal, another tool\'s, a quoted line or a torn one', () => {
  assert.deepEqual(skillRefusals(stream(use('a', 'ok'), result('a', 'Launching skill: ok router: no', false), use('b', 'nope'), result('b', '<tool_use_error>Unknown skill: nope.</tool_use_error>'),
    use('c', 'x', 'Agent'), deny('c', 'a fork inherits the parent tuple'), deny('never-asked', 'Skill x: skill-forks: y'), '{"torn": "Skill', '')), []);
  assert.deepEqual(skillRefusals(stream(use('d', 'x'), result('d', [{ type: 'text', text: 'router: Skill x: skill-changed:\n  y' }]))), [{ skill: 'x', reason: 'skill-changed: y', count: 1 }]);
});

test('a call Claude blocked because the guard failed counts, and one skill spelled two ways is one row', () => {
  const failed = result('f', 'PreToolUse:Skill hook error: [node guard.mjs]: timed out; blocking because onFailure is block');
  assert.deepEqual(skillRefusals(stream(use('f', 'x'), failed)), [{ skill: 'x', reason: '[node guard.mjs]: timed out; blocking because onFailure is block', count: 1 }]);
  const why = 'Skill foo: skill-forks: y';
  assert.deepEqual(skillRefusals(stream(use('a', '/foo'), deny('a', why), use('b', ' foo '), deny('b', why))), [{ skill: 'foo', reason: 'skill-forks: y', count: 2 }]);
  assert.deepEqual(skillRefusals(stream(use('c', 'x'), result('c', { odd: 1 }), use('d', 'x'), result('d', null))), []);
});

test('a run with no event log reports nothing; one that cannot be read says so', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-refusals-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'events.jsonl');
  assert.deepEqual(refusedSkills(file), {});
  mkdirSync(file);
  assert.deepEqual(refusedSkills(file), { refused_skills_error: `${file}: EISDIR` });
});

test('report.json and REPORT.md show each attempt\'s refused skill calls, and a run without any adds no line', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }] });
  p.plan({ a: [{ events: EVENTS }], b: [{}] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout), of = (k) => report.landed.find((x) => x.id === p.ids[k]).evidence[0];
  assert.deepEqual(of('a').refused_skills, skillRefusals(EVENTS));
  assert.equal(of('b').refused_skills, undefined);
  assert.deepEqual(report.refused_skills.map((x) => [x.task, x.attempt, x.skill, x.count]), [[p.ids.a, 1, 'strata-law', 2], [p.ids.a, 1, 'old', 1]]);
  const text = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.match(text, /## Refused skill calls \(2\)\n\n- \S+ attempt 1: strata-law \(2 times\): skill-forks: /);
  assert.match(text, / {4}- refused skill old: Skill is not a qualified delegation route/);
});

test('an event log that cannot be read is named in the report and fails nothing', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ events: null }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).landed[0].evidence[0].refused_skills_error, /events\.jsonl: EISDIR/);
  const text = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.match(text, /## Refused skill calls \(0\)\n\nNone\./);
  assert.match(text, / {4}- refused skill calls unread: .*EISDIR/);
});
