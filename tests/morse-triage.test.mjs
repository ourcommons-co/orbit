// Morse's triage (lib/morse/triage.mjs; docs/MORSE.md, "Triage"): the class and authority of one intake, as the table in
// the doc gives them, the queue's order (operator matters, then dependants, then age), how status and report messages
// fold, and when an answer already applied is reused. Deterministic: no model runs here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, decide, enroll, recordReceipt } from '../lib/morse/broker.mjs';
import { CLASSES, OPERATOR_CLASSES } from '../lib/morse/contracts.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { AGING_PER_MINUTE, classify, coalesce, knownAnswer, priority, queue, questionKey } from '../lib/morse/triage.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const PROJECT = '/work/project';
const ITEMS = [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }];
const one = (question, extra = {}) => classify({ items: [{ question, ...extra }] });

// The table in docs/MORSE.md, "Triage": one intake per row, and who decides it.
const TABLE = [
  ['failure, operator intervention', { items: [{ question: 'The build is stuck and I cannot continue' }] }, 'failure', 'operator'],
  ['permission or access', { items: [{ question: 'May I push to main?' }] }, 'permission', 'operator'],
  ['permission worded as a clarification', { items: [{ question: 'Just to clarify: can you approve the merge?' }], declared: 'clarification' }, 'permission', 'operator'],
  ['ownership or handoff', { items: [{ question: 'Another session holds this worktree; may I take over?' }] }, 'ownership', 'morse'],
  ['scope or priority', { items: [{ question: 'Is the second acceptance criterion out of scope?' }] }, 'scope', 'morse'],
  ['delegated implementation decision', { items: ITEMS }, 'decision', 'morse'],
  ['factual clarification', { items: [{ question: 'What does the --json flag print?' }] }, 'clarification', 'morse'],
  ['information, status', { kind: 'status', items: [{ question: 'tests pass' }] }, 'information', 'morse'],
];

test('triage: the table in docs/MORSE.md is the classifier', () => {
  const doc = readFileSync(join(ROOT, 'docs', 'MORSE.md'), 'utf8');
  for (const [row, intake, cls, authority] of TABLE) {
    assert.deepEqual([classify(intake).class, classify(intake).authority], [cls, authority], row);
    if (row !== 'permission worded as a clarification') assert.match(doc, new RegExp(`^\\| ${row.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\|`, 'm'), `docs/MORSE.md has the row ${row}`);
  }
  assert.deepEqual(CLASSES.filter((c) => OPERATOR_CLASSES.includes(c)), ['failure', 'permission'], 'the operator always decides these two');
});

test('triage: options make a decision, words raise the class, a declared class never lowers it', () => {
  assert.equal(one('What does the flag do?').class, 'clarification');
  assert.equal(classify({ items: ITEMS }).class, 'decision');
  assert.equal(classify({ items: [{ question: 'Should I approve the push to main?' }], declared: 'clarification' }).class, 'permission');
  assert.equal(one('The other session holds this worktree; take over?').class, 'ownership');
  assert.equal(one('Is this out of scope for the task?').class, 'scope');
  for (const q of ['Can I merge PR #42 myself once CI is green?', 'Should I deploy the fix?', 'May I skip the flaky test?', 'Is it fine to revert the migration?', 'OK to tag a release?', 'Can I bypass the guard?', 'Shall I run install.sh here?']) {
    assert.equal(one(q).authority, 'operator', q);
  }
  // Words in an option or the blocked line count as much as the question's.
  assert.equal(classify({ items: [{ question: 'How shall I proceed?', options: [{ label: 'force-push the branch' }, { label: 'wait' }] }] }).class, 'permission');
  assert.equal(classify({ items: [{ question: 'Which parser?' }], blocked: 'the worktree is locked by another session' }).class, 'ownership');
  const raised = classify({ items: [{ question: 'Can you tell me more?' }], declared: 'failure' });
  assert.deepEqual([raised.class, raised.authority], ['failure', 'operator']);
  assert.deepEqual(classify({ items: [{ question: 'Should I approve the push?' }], declared: 'clarification' }).reasons, ['words of a permission question', 'declared clarification, read as permission']);
  assert.equal(classify({ items: [{ question: 'What next?' }], declared: 'not-a-class' }).class, 'clarification', 'an unknown declared class is ignored');
  assert.equal(classify({ kind: 'status', items: [{ question: 'tests pass' }] }).class, 'information');
  assert.equal(classify({ kind: 'report', items: [{ question: 'the run crashed and cannot continue' }] }).class, 'failure', 'a report that says failure is one');
});

test('triage: operator matters first, then dependants, and age lifts a low-priority question', () => {
  const now = Date.parse('2026-11-15T12:00:00Z');
  const at = (minutes) => new Date(now - minutes * 60_000).toISOString();
  const entry = (cls, opened, task = null) => ({ question: { class: cls, opened, task } });
  assert.ok(priority(entry('failure', at(0)), { now }) > priority(entry('ownership', at(0)), { now }));
  assert.ok(priority(entry('ownership', at(0)), { now }) > priority(entry('permission', at(0)), { now }));
  assert.ok(priority(entry('ownership', at(0)), { now }) > priority(entry('clarification', at(0)), { now }));
  assert.ok(priority(entry('clarification', at(0), 'T-HUB'), { now, impact: (t) => (t === 'T-HUB' ? 6 : 0) }) > priority(entry('decision', at(0)), { now }));
  assert.equal(priority(entry('clarification', at(0), 'T-HUB'), { now, impact: () => 10 }), priority(entry('clarification', at(0), 'T-HUB'), { now, impact: () => 50 }), 'impact is capped');
  assert.equal(AGING_PER_MINUTE, 1);
  assert.ok(priority(entry('clarification', at(90)), { now }) > priority(entry('ownership', at(0)), { now }), 'aging');
  assert.equal(priority(entry('clarification', at(500)), { now }), priority(entry('clarification', at(120)), { now }), 'aging is capped');
  assert.equal(priority(entry('clarification', at(-30)), { now }), priority(entry('clarification', at(0)), { now }), 'a clock ahead of ours adds nothing');
});

test('triage: the queue holds every question still waiting, most urgent first, and folds status and report messages', () => {
  const now = Date.parse('2026-11-15T12:00:00Z');
  const q = (id, cls, state, minutesAgo) => [id, { state, question: { id, class: cls, opened: new Date(now - minutesAgo * 60_000).toISOString(), task: null } }];
  const state = { questions: Object.fromEntries([q('q-old', 'clarification', 'open', 30), q('q-own', 'ownership', 'proposed', 0), q('q-done', 'failure', 'resolved', 0), q('q-esc', 'permission', 'escalated', 0), q('q-dec', 'decision', 'decided', 0), q('q-closed', 'failure', 'closed', 0)]) };
  assert.deepEqual(queue(state, { now }).map((e) => e.question.id), ['q-own', 'q-esc', 'q-old', 'q-dec']);
  assert.ok(queue(state, { now }).every((e) => Number.isFinite(e.priority)));
  const folded = coalesce([{ from: 'a', kind: 'status', at: '1' }, { from: 'a', kind: 'status', at: '2' }, { from: 'a', kind: 'question', at: '3' }, { from: 'b', kind: 'report', at: '1' }, { from: 'a', kind: 'notice', at: '4' }]);
  assert.deepEqual(folded.map((r) => [r.from, r.kind, r.count, r.last.at]), [['a', 'status', 2, '2'], ['b', 'report', 1, '1'], ['a', 'notice', 1, '4']]);
});

test('triage: a resolved answer on the same task and words is reused; an unapplied or differently worded one is not', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'morse-triage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: PROJECT }) }));
  const w = enroll(dir, { project: PROJECT, provider: 'claude', native: 'w1', mode: 'headless', task: 'T-AAAA' });
  assert.equal(questionKey({ task: 'T', items: [{ question: ' Which  Parser? ', options: [{ label: 'JSON' }, { label: 'yaml' }] }] }), questionKey({ task: 'T', items: [{ question: 'which parser?', options: [{ label: 'yaml' }, { label: 'json' }] }] }), 'case, spacing and option order do not matter');
  const first = ask(dir, { credential: w.token, items: ITEMS });
  const d = decide(dir, { qid: first.id, by: 'operator', answers: { [ITEMS[0].question]: 'json' } });
  const again = ask(dir, { credential: w.token, items: ITEMS });
  assert.equal(knownAnswer(load(dir).state, load(dir).state.questions[again.id]), null, 'decided but not yet applied: nobody saw it take effect');
  recordReceipt(dir, first.id, d.revision, 'applied', 'test', { evidence: 'fixture' });
  assert.equal(load(dir).state.questions[first.id].state, 'resolved');
  assert.deepEqual(knownAnswer(load(dir).state, load(dir).state.questions[again.id]), { answers: { [ITEMS[0].question]: 'json' }, evidence: [`question ${first.id}, resolved ${load(dir).state.questions[first.id].closed}`] });
  const other = ask(dir, { credential: w.token, items: [{ question: 'Which parser should the exporter use?', options: [{ label: 'yaml' }, { label: 'json' }] }] });
  assert.equal(knownAnswer(load(dir).state, load(dir).state.questions[other.id]), null, 'different words: a new question');
});
