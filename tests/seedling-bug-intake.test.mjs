import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { renderBrief, NOTE_SECTIONS } from '../ops/brainstorm_brief.mjs';
import { BUG_FIELDS, checkIntent, intentHandoff } from '../lib/seedling-intake.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const known = value => ({ state: 'known', value, source: 'reporter, transcript line 3' });
function report() {
  return { revision: 1, reviewedRevision: 1,
    problem: known('Save fails on a blank title'), users: known('Editors'), outcome: known('Blank title gets a validation message'),
    scope: known('Validate title only, no storage redesign'), constraints: known('Read-only intake; regression in execution'),
    evidence: known('User supplied error log; hypothesis unconfirmed'), questions: [],
    route: { corpus: ['docs/editor.md', 'save code/tests/logs', 'archived tasks'], domains: ['testing-and-verification', 'code-design-and-refactoring', 'reliability-and-operations'], question: 'Does validation match the documented empty-input behavior?' },
    relatedTasks: ['BF-FIXTURE00001'], verdict: { status: 'ready', reason: 'Bounded input validation with clear acceptance' },
    bug: { classification: 'suspected-bug', classificationReason: 'Reported result differs from documentation', behavior: 'deterministic',
      actual: known('Save throws TypeError'), expected: known('Display title required'), expectationSource: known('docs/editor.md, validation rules'),
      trigger: known('Open editor, leave title blank, press Save'), environment: known('CLI version fixture-1 on Linux'),
      frequency: known('Every attempt in supplied report'), occurrence: known('First observed fixture-1; last observed today'),
      impact: known('One editor blocked; no data lost'), urgency: known('Needed before imminent demonstration'),
      coordination: { state: 'not-applicable', reason: 'No cross-team response needed' }, evidence: known('Attached log, not independently rerun'),
      workaround: known('Enter a title'), cause: { state: 'unknown', value: 'Cause not established; does not change bounded acceptance', critical: false },
      verification: known('reported: log supplied; not-run: Seedling has not executed Save'),
      regression: known('Blank title produces validation text and does not throw'), nextCheck: known('Execution test empty input to refute missing validation hypothesis'),
      references: [{ state: 'current', reference: 'docs/editor.md and templates/kinds/bugfix.md', applicability: 'Expectation source and execution regression method' }] } };
}
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'seedling-bug-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'project'), home = join(root, 'home'); mkdirSync(main); mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home };
  execFileSync('git', ['init', '-q', main], { env }); hermeticGit(main, { env });
  adoptFixture(main, { adapter: false });
  return { main, home, note: join(root, 'note.md'), env: { ...withoutOrbitEnv(), HOME: home } };
}

test('the bug playbook keeps actual versus expected, reproduction and impact apart from urgency', t => {
  const f = fixture(t);
  for (const agent of ['claude', 'codex']) {
    const brief = renderBrief({ agent, topic: 'Save is broken', sha: 'abc', note: f.note, main: f.main, ops: join(import.meta.dirname, '../ops') });
    assert.match(brief, /show "suspected bug" with a reason and invite correction/);
    assert.match(brief, /actual versus expected and expectationSource/);
    assert.match(brief, /impact versus urgency and coordination need/);
    assert.match(brief, /classification is not proof of a defect/);
    assert.match(brief, /suspected bug does not force bugfix kind or dispatch priority/);
    assert.match(brief, /Intermittency alone never disproves a defect/);
    assert.match(brief, /variation guidance does not apply to deterministic components/);
    assert.match(brief, /No map service is required/);
  }
  const clear = report(); assert.equal(checkIntent(clear).mayMint, true);
  const intermittent = report(); intermittent.bug.frequency = known('Once in ten reports; no controlled reproduction');
  intermittent.bug.verification = known('unavailable: reporter environment cannot be accessed; not-run here');
  assert.equal(checkIntent(intermittent).mayMint, true);
  const missing = report(); delete missing.bug.evidence;
  assert.match(checkIntent(missing).issues.join('\n'), /bug.evidence: missing/);
  const corrected = report(); corrected.bug.classification = 'other'; corrected.bug.classificationReason = 'Reporter clarified this is a new capability';
  assert.equal(checkIntent(corrected).mayMint, true);
  assert.match(intentHandoff(corrected).handoff, /Open editor, leave title blank, press Save/);
  assert.match(intentHandoff(corrected).handoff, /Classification: other/);
  assert.doesNotMatch(intentHandoff(corrected).handoff, /Execution: use templates\/kinds\/bugfix/);
  const duplicate = report(); duplicate.verdict = { status: 'duplicate', reason: 'Repeated identical reports', comparison: 'BF-FIXTURE00001 has the same empty title, version and TypeError log' };
  assert.equal(checkIntent(duplicate).ok, true); assert.equal(checkIntent(duplicate).mayMint, false);
  const distinct = report(); distinct.bug.trigger = known('Save a nonempty title while offline'); distinct.bug.actual = known('Network error instead of TypeError');
  distinct.verdict.reason = 'Similar Save label, distinct trigger and symptom; related task is not a duplicate';
  assert.equal(checkIntent(distinct).mayMint, true);
  for (const [status, reason] of [['parked', 'Already fixed: current code validates title; old-version report retained'], ['rejected', 'Premise disproved: supplied docs explicitly prohibit blank titles']]) {
    const r = report(); r.verdict = { status, reason }; assert.equal(checkIntent(r).ok, true); assert.equal(checkIntent(r).mayMint, false);
  }
  const model = report(); model.bug.behavior = 'model-output';
  assert.match(checkIntent(model).issues.join('\n'), /bug.successCriteria: missing/);
  model.bug.successCriteria = known('Output must include the required field, independent of phrasing');
  model.bug.frequency = known('One missing-field sample; systematic failure versus variation unresolved');
  model.questions = [{ state: 'unknown', value: 'Does variation violate the field contract?', prerequisite: 'RS-FIXTURE00002 inspect existing output samples before implementation' }];
  assert.equal(checkIntent(model).mayMint, true);
  const slow = report(); slow.bug.impact = known('All users blocked'); slow.bug.urgency = known('No immediate response: service is paused until next month');
  assert.match(intentHandoff(slow).handoff, /All users blocked/); assert.match(intentHandoff(slow).handoff, /No immediate response/);
});

test('the bug handoff keeps reproduction, verification state and unknowns for the task', t => {
  const f = fixture(t), record = report();
  record.bug.verification = known('unavailable reproduction: fixture host absent; not-run in intake');
  record.bug.references.push(
    { state: 'stale', reference: 'Archived incident BF-FIXTURE00001', applicability: 'Old version; hypothesis only, recheck current source' },
    { state: 'unavailable', reference: 'Historical design discussion', applicability: 'Not accessible; no verified claim taken from it' },
    { state: 'none', reference: 'Design map retired', applicability: 'Use repository documentation; no map dependency' });
  const result = intentHandoff(record); assert.equal(result.mayMint, true);
  for (const key of BUG_FIELDS) {
    const value = record.bug[key]; assert.ok(result.handoff.includes(value.value ?? value.reason), key);
  }
  assert.match(result.handoff, /cause: unknown: Cause not established/);
  assert.match(result.handoff, /Reference \(stale\).*recheck current source/);
  assert.match(result.handoff, /Reference \(unavailable\)/);
  assert.match(result.handoff, /Related tasks: BF-FIXTURE00001/);
  assert.match(result.handoff, /does not supply failing-before\/passing-after regression proof/);
  const unbounded = report(); unbounded.bug.regression = { state: 'unknown', value: 'What should successful Save mean?' };
  assert.equal(intentHandoff(unbounded).handoff, null);
  unbounded.bug.regression.prerequisite = 'RS-FIXTURE00003 establish expected behavior first';
  assert.match(intentHandoff(unbounded).handoff, /prerequisite: RS-FIXTURE00003/);
  const missingRef = report(); missingRef.bug.references = [];
  assert.equal(checkIntent(missingRef).ok, false);
  const original = '# Fixture\nProject: /fixture\nProvider: codex\nSession: thread\nLaunch: launch\nBacklog worktree: /fixture/wt\n\n' +
    NOTE_SECTIONS.map(s => `## ${s}\n${s === 'Idea' ? '```seedling-intake\n' + JSON.stringify(record) + '\n```\n' : ''}`).join('\n') +
    '\nOperator decision (2026-12-01): Preserve source note origin.\n';
  writeFileSync(f.note, original);
  const child = spawnExited(process.execPath, [join(import.meta.dirname, '../lib/seedling-intake.mjs'), '--note', f.note, '--handoff'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr); assert.equal(child.stdout.trimEnd(), result.handoff);
  assert.equal(readFileSync(f.note, 'utf8'), original, 'checker/handoff never rewrite note identity, decisions or provenance');
  for (const agent of ['claude', 'codex']) {
    const brief = renderBrief({ agent, topic: 'Bug report', sha: 'abc', main: f.main, note: f.note, ops: join(import.meta.dirname, '../ops') });
    assert.match(brief, /An existing task you edit must preserve its original origin/);
    assert.match(brief, /Read-only|read-only/);
    assert.match(brief, /Do not mandate rerun counts or thresholds, start paid\/mutating reruns, clean builds, or implement a fix/);
    assert.match(brief, /intake never discharges the implementer/);
  }
});
