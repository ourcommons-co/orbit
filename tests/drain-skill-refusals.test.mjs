// The drain report's refused skill calls (T-MWUMTJY8F9ZV, docs/DRAIN.md#the-report): the event-stream reader over the lines
// Claude Code 2.1.311 printed, and ops/drain.mjs as a child process over the scratch project of drain-fixture.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refusedSkills, skillEvidence, skillRefusals } from '../lib/router/skill-refusals.mjs';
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

const ok = (id) => result(id, 'read successfully', false);
const read = (id, file_path) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Read', input: { file_path } }] } });
const codex = (command, exit_code = 0) => ({ type: 'item.completed', item: { type: 'command_execution', status: exit_code ? 'failed' : 'completed', command, exit_code } });
const agy = (state, name, parameters, output) => ({ event: 'step_update', step_update: { state, step_type: 'tool', tool_info: { name, parameters, output } } });

test('Claude counts paired successful Skill and Read results, skipping unfinished, failed and unrelated calls', () => {
  const events = stream(use('a', '/one'), read('b', '/skills/two/SKILL.md'), ok('b'), ok('a'), ok('a'),
    read('c', '/skills/one/SKILL.md'), ok('c'), read('d', '/skills/x/README.md'), ok('d'), use('e', 'unfinished'),
    read('f', '/skills/no/SKILL.md'), result('f', 'missing'), deny('unknown', 'router: denied'), '{"torn":');
  assert.deepEqual(skillEvidence(events).skill_loads, [{ skill: 'two', count: 1 }, { skill: 'one', count: 2 }]);
});

test('Codex counts successful shell reads, including quoted paths, and skips mentions, failed commands and writes', () => {
  const events = stream(codex("/bin/zsh -lc 'cat \"/a b/one/SKILL.md\"'"), codex("sed -n '1,80p' skills/two/SKILL.md"),
    codex('echo cat skills/no/SKILL.md'), codex('cat skills/no/SKILL.md || true'), codex('cat skills/no/SKILL.md', 1),
    codex('cat file > skills/no/SKILL.md'), { ...codex('cat skills/no/SKILL.md'), type: 'item.started' });
  assert.deepEqual(skillEvidence(events).skill_loads, [{ skill: 'one', count: 1 }, { skill: 'two', count: 1 }]);
});

test('Antigravity counts completed read steps and successful shell reads once', () => {
  const path = { Path: '/skills/one/SKILL.md' }, cmd = { CommandLine: 'head -n 60 skills/two/SKILL.md' };
  const events = stream(agy('ACTIVE', 'read_file', path), agy('DONE', 'read_file', path),
    agy('ERROR', 'view_file', { AbsolutePath: path.Path }), agy('DONE', 'write_file', path),
    agy('DONE', 'run_command', cmd, 'Command exited with code 0.\n\nCommand output:\nhello'),
    agy('DONE', 'run_command', cmd, 'Command exited with code 1.\n\nCommand output:\nCommand exited with code 0.'));
  assert.deepEqual(skillEvidence(events).skill_loads, [{ skill: 'one', count: 1 }, { skill: 'two', count: 1 }]);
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
  const digest = 'a'.repeat(64);
  p.plan({ a: [{ events: stream(EVENTS, use('ok', 'loaded'), ok('ok')), brief_digest: digest }], b: [{}] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout), of = (k) => report.landed.find((x) => x.id === p.ids[k]).evidence[0];
  assert.equal(p.attempts().find(a => a.task === p.ids.a).brief_digest, digest);
  assert.equal(of('a').brief_digest, digest);
  assert.deepEqual(of('a').skill_loads, [{ skill: 'loaded', count: 1 }]);
  assert.deepEqual(report.skill_loads, [{ task: p.ids.a, attempt: 1, run: of('a').run, skill: 'loaded', count: 1 }]);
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
