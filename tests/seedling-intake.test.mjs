import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { launch } from '../ops/brainstorm.mjs';
import { NOTE_SECTIONS } from '../ops/brainstorm_brief.mjs';
import { checkIntent, readIntent, intentHandoff } from '../lib/seedling-intake.mjs';

const known = value => ({ state: 'known', value, source: 'operator conversation' });
const complete = () => ({ revision: 1, reviewedRevision: 1,
  problem: known('Saved text disappears on a second line'), users: known('CLI operators'),
  outcome: known('All entered lines remain visible'), scope: known('Recalled prompt only; no composer replacement'),
  constraints: { state: 'not-applicable', reason: 'No schema or service changes' },
  evidence: known('Reported with a two-line recalled prompt; cause unconfirmed'), questions: [],
  route: { corpus: ['docs/CLI.md', 'prompt code and tests'], domains: ['testing-and-verification'], question: 'Which rendering path hides the first line?' },
  relatedTasks: [], verdict: { status: 'ready', reason: 'Bounded fix with visible regression acceptance' } });
const ops = join(import.meta.dirname, '../ops');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'seedling-intake-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'project'), home = join(root, 'home'), ideas = join(root, 'ideas');
  for (const dir of [main, home, ideas]) mkdirSync(dir);
  const env = { ...withoutOrbitEnv(), HOME: home };
  execFileSync('git', ['init', '-q', main], { env }); hermeticGit(main, { env });
  adoptFixture(main, { adapter: false });
  return { main, home, ideas, env: { ...withoutOrbitEnv(), HOME: home }, note: join(ideas, 'idea.md') };
}

function note(record) {
  return '# Fixture\nProject: /fixture\nProvider: claude\nSession: thread\nLaunch: launch\nBacklog worktree: /fixture/wt\n\n' +
    NOTE_SECTIONS.map(s => `## ${s}\n${s === 'Idea' ? '```seedling-intake\n' + JSON.stringify(record) + '\n```\n' : ''}`).join('\n');
}

test('the rendered brief orders capture, intent, route, investigation, decisions, mint and handoff', t => {
  const f = fixture(t);
  for (const agent of ['claude', 'codex']) for (const source of ['fresh', 'note', ...(agent === 'claude' ? ['conversation'] : [])]) {
    // Missing adapter export is the launcher's normal defaultBrief fallback.
    const result = launch({ ...f, dir: f.main, wt: f.main, agent, topic: 'A vague idea', sha: 'abc', ops,
      yolo: false, project: { base: 'staging' }, session: 'fixture-session',
      context: { source, session: 'saved-session', handoff: note(complete()) } });
    const headings = ['Freestyle capture', 'Intent clarification', 'Split / research route', 'Proportionate investigation', 'Decisions', 'Qualification / mint', 'Host handoff'];
    let previous = -1;
    headings.forEach((h, i) => { const at = result.command.indexOf(`### ${i + 1}. ${h}`); assert.ok(at > previous, `${agent}/${source}: ${h}`); previous = at; });
    assert.match(result.command, /reuse already-known answers/);
    assert.match(result.command, /small already-specified fix needs quick qualification, not a full interview or web survey/);
    assert.match(result.command, /one consequential missing question at a time/);
    assert.match(result.command, /Project, Provider, Session, Launch and Backlog worktree/);
    assert.match(result.command, /seedling-intake.mjs.*--note/);
    assert.match(result.command, /not semantic quality, actual model compliance or detection accuracy/);
    if (source === 'note') assert.match(result.command, /SAVED IDEA NOTE/);
  }
  const custom = launch({ ...f, dir: f.main, wt: f.main, agent: 'claude', topic: 'Custom', sha: 'abc', ops, yolo: false,
    briefFor: ctx => `Custom adapter\n${ctx.defaultBrief}` });
  assert.match(custom.command, /Custom adapter/);
  assert.match(custom.command, /### 1. Freestyle capture/);
});

test('the intent checker flags missing, unknown and changed-intent records', t => {
  const f = fixture(t), record = complete();
  assert.equal(checkIntent(record).mayMint, true);
  assert.deepEqual(readIntent(note(record)), record);
  const vague = complete(); delete vague.outcome;
  assert.match(checkIntent(vague).issues.join('\n'), /outcome: missing coverage/);
  const research = complete(); research.outcome = { state: 'unknown', value: 'Which users need this?' };
  assert.equal(checkIntent(research).researchReady, true);
  assert.equal(checkIntent(research).mayMint, false);
  research.outcome.prerequisite = 'RS-FIXTURE00001 must establish users before implementation';
  assert.equal(checkIntent(research).mayMint, true);
  const assumption = complete(); assumption.users = { state: 'assumption', value: 'Agent guesses all operators' };
  assert.equal(checkIntent(assumption).mayMint, false, 'inferred answers cannot silently qualify');
  const changed = complete(); changed.revision = 2; changed.problem = known('Actually this is only a feature request');
  assert.match(checkIntent(changed).blockers.join('\n'), /intent changed/);
  assert.equal(intentHandoff(changed).handoff, null);
  changed.reviewedRevision = 2;
  assert.equal(checkIntent(changed).mayMint, true);
  const na = complete(); na.constraints = { state: 'not-applicable' };
  assert.equal(checkIntent(na).ok, false, 'N/A needs a reason');
  for (const malformed of [null, [], { ...record, route: {} }, { ...record, questions: 'none' }, { ...record, outcome: { state: 'unknown', value: 'Question', prerequisite: [] } }]) assert.equal(checkIntent(malformed).ok, false);
  writeFileSync(f.note, note(record));
  const cli = (...args) => spawnExited(process.execPath, [join(ops, '../lib/seedling-intake.mjs'), '--note', ...args], { cwd: f.main, env: f.env, encoding: 'utf8' });
  let r = cli(f.note); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).mayMint, true);
  r = cli(f.note, '--handoff'); assert.equal(r.status, 0); assert.match(r.stdout, /Saved text disappears/);
  writeFileSync(f.note, note(research)); r = cli(f.note, '--handoff'); assert.equal(r.status, 0); assert.match(r.stdout, /prerequisite: RS-FIXTURE00001/);
  for (const bad of ['# Legacy note without coverage', '```seedling-intake\n{broken}\n```', note(record) + note(record)]) {
    writeFileSync(f.note, bad); r = cli(f.note); assert.equal(r.status, 1); assert.equal(JSON.parse(r.stdout).ok, false);
  }
  r = cli(join(f.ideas, 'missing.md')); assert.equal(r.status, 1); assert.match(JSON.parse(r.stdout).issues[0], /ENOENT/);
  writeFileSync(f.note, note(changed)); changed.reviewedRevision = 1; writeFileSync(f.note, note(changed));
  r = cli(f.note, '--handoff'); assert.equal(r.status, 1); assert.equal(JSON.parse(r.stdout).handoff, null);
});

test('ready, duplicate, parked and rejected outcomes stay distinct and a split launches no child', t => {
  const f = fixture(t);
  for (const status of ['ready', 'duplicate', 'parked', 'rejected']) {
    const r = complete(); r.verdict = { status, reason: `Evidence supports ${status}` };
    if (status === 'duplicate') { r.relatedTasks = ['BF-FIXTURE00001']; r.verdict.comparison = 'Same trigger, environment and actual result in attached report'; }
    assert.equal(checkIntent(r).ok, true);
    assert.deepEqual(checkIntent(r).disposition, r.verdict);
    assert.deepEqual(checkIntent(r).relatedTasks, r.relatedTasks);
    assert.equal(checkIntent(r).mayMint, status === 'ready');
    assert.equal(Boolean(intentHandoff(r).handoff), status === 'ready');
  }
  const duplicate = complete(); duplicate.verdict = { status: 'duplicate', reason: 'Looks similar' };
  assert.match(checkIntent(duplicate).issues.join('\n'), /compare symptoms/);
  for (const agent of ['claude', 'codex']) {
    const r = launch({ ...f, agent, topic: 'Split?', sha: 'abc', ops, dir: f.main, wt: f.main, yolo: false });
    assert.match(r.command, /require explicit operator approval, with fresh approval for further subdivision/);
    assert.match(r.command, /This workflow launches no children/);
    assert.match(r.command, /name the bounded question, sources and stopping condition/);
    assert.doesNotMatch(r.command, /hand it to a read-only subagent here/);
    assert.match(r.command, /Duplicate: cite existing task ids/);
  }
});
