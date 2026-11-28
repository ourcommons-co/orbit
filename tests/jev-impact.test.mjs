// The Morse impact replay (experiments/jev/impact/, docs/superpowers/plans/2026-11-24-morse-alignment-checks.md):
// what Jev is asked and what may be sent to it, and the pairs rebuilt from git and run records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { fitThreshold, measure, openOnce, verdict as scoreVerdict } from '../experiments/jev/impact/score.mjs';
import { wilson } from '../experiments/jev/results.mjs';
import { haikuAll, judgeAll } from '../experiments/jev/impact/judge.mjs';
import { createSystemOneClient } from '../lib/gates/systemone-client.mjs';
import { EVIDENCE_CHARS, batches, claudeHold, evidenceFor, prevalence, readVerdicts, settle } from '../experiments/jev/impact/label.mjs';
import { landings, pairsOf, readRuns, rebuild, receivers, sample } from '../experiments/jev/impact/pairs.mjs';
import { KINDS, LABELLERS, WRITER, asRequest, clues, frozen, independent, sentenceBatches, swapped, worksFrom } from '../experiments/jev/impact/sentences.mjs';
import { auc, projected, sentencesVerdict, tally } from '../experiments/jev/impact/sentences-score.mjs';
import { IMPACT_QUESTIONS, SIDE_CHARS, changeText, firstParagraph, impactRequest, validateImpact, workText } from '../experiments/jev/impact/request.mjs';

test('a credential is redacted before the cap', () => {
  const t = workText({ task: { title: 'x', summary: 'api_key=abcdef1234567890' }, files: [] });
  assert.doesNotMatch(t, /abcdef1234567890/);
  const key = ['ghp', 'A'.repeat(36)].join('_');
  assert.doesNotMatch(changeText({ kind: 'landed', subject: `x ${key}`, task: null, files: [] }), /A{36}/);
});
test('a long file list is cut, never the title or summary', () => {
  const t = changeText({ kind: 'landed', subject: 's', task: { title: 'TITLE', summary: 'SUMMARY' }, files: Array.from({ length: 400 }, (_, i) => `lib/file-${i}.mjs`) });
  assert.ok(t.length <= SIDE_CHARS);
  assert.match(t, /TITLE/);
  assert.match(t, /SUMMARY/);
  assert.match(t, /\+\d+ more/);
});
test('a long summary is cut, and the files stay', () => {
  const t = workText({ task: { title: 'T', summary: 'a'.repeat(9000) }, files: ['lib/kept.mjs'] });
  assert.ok(t.length <= SIDE_CHARS);
  assert.match(t, /lib\/kept\.mjs/);
});
test('every part at its longest still fits, files last', () => {
  const t = workText({ task: { title: 't'.repeat(900), summary: 's'.repeat(9000) }, step: 'p'.repeat(900), files: [`lib/${'f'.repeat(3000)}.mjs`] });
  assert.ok(t.length <= SIDE_CHARS, String(t.length));
});
test('the request is data only', () => assert.deepEqual(impactRequest({ change: 'C', work: 'W' }),
  { model: 'jev-1.14.0', state: { change: 'C', work: 'W' }, questions: IMPACT_QUESTIONS }));
test('another model is refused', () => assert.throws(() => validateImpact({ model: 'jev-1.15.0', answers: { impact: { type: 'noul', noul: 0.5 } } }), { code: 'unexpected-model' }));
test('the pinned model\'s probability is the answer', () => assert.equal(validateImpact({ model: 'jev-1.14.0', answers: { impact: { type: 'noul', noul: 0.25 } } }), 0.25));
test('a missing task leaves the intent line', () => assert.match(workText({ task: null, intent: 'reviewing plans', files: [] }), /reviewing plans/));
test('the first paragraph stops at a heading', () => assert.equal(firstParagraph('one\ntwo\n## Next\nthree'), 'one two'));
test('the first paragraph skips leading blank lines and headings and stops at a blank line', () => assert.equal(firstParagraph('\n# Title\n\none\n\ntwo'), 'one'));

// ── the pairs ──

const TASK = { a: 'T-AAAAAAAAAAAA', b: 'T-BBBBBBBBBBBB', c: 'T-CCCCCCCCCCCC', d: 'T-DDDDDDDDDDDD' };
const taskFile = (id, { title = id, writes = [], criteria = ['it works'], depends = [], body = `${id} summary.` } = {}) =>
  `---\nid: ${id}\ntitle: ${title}\nstatus: TODO\ndepends_on: [${depends.join(', ')}]\nacceptance_criteria:\n${criteria.map((t, i) => `  - id: AC${i + 1}\n    text: ${t}\n`).join('')}spec:\n  effects:\n    writes: [${writes.join(', ')}]\n---\n\n${body}\n\n## More\nbelow\n`;

/** A scratch repository: commit(minute, files, branch) and merge(minute, branch), each at a fixed time. */
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'jev-impact-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const at = (minute) => new Date(Date.UTC(2026, 9, 10, 0, minute)).toISOString();
  const run = (minute, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: hermeticEnv({ GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'f@example.invalid', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'f@example.invalid', GIT_AUTHOR_DATE: at(minute), GIT_COMMITTER_DATE: at(minute) }) }).trim();
  const git = (...args) => run(0, ...args);
  git('init', '-q', '-b', 'main'); hermeticGit(dir);
  const put = (files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); } };
  return {
    git, time: (minute) => Date.parse(at(minute)),
    commit(minute, branch, files) {
      if (git('branch', '--list', branch)) git('checkout', '-q', branch); else if (branch === 'main') git('checkout', '-q', '-b', 'main'); else git('checkout', '-q', '-b', branch, 'main');
      put(files); git('add', '-A'); run(minute, 'commit', '-q', '-m', `work on ${branch}`);
      return git('rev-parse', 'HEAD');
    },
    merge(minute, branch, into = 'main') {
      git('checkout', '-q', into);
      run(minute, 'merge', '-q', '--no-ff', '-m', `Merge pull request #1 from org/${branch}`, branch);
      return git('rev-parse', 'HEAD');
    },
  };
}
const branchOf = (id) => `feat/${id.toLowerCase()}-thing`;
const start = (r, extra = {}) => r.commit(0, 'main', { 'seed.txt': 'x', [`backlog/${TASK.a.toLowerCase()}.md`]: taskFile(TASK.a, { writes: ['lib/declared.mjs'] }), [`backlog/${TASK.b.toLowerCase()}.md`]: taskFile(TASK.b), ...extra });
const runOf = (r, id, from, to, over = {}) => ({ id: `run-${id}`, task: id, provider: 'codex', start: r.time(from), end: r.time(to), notices: [], ...over });
const pairsIn = (r, runs) => {
  const events = landings(r.git, { since: '2026-10-01', ref: 'main' });
  return pairsOf(receivers(runs, events), events, { git: r.git, ref: 'main' });
};

test('a landing while another run works is one pair; a receiver\'s own landing is not', (t) => {
  const r = repo(t); start(r);
  r.commit(2, branchOf(TASK.a), { 'lib/a.mjs': '1' });
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  const b = r.merge(5, branchOf(TASK.b));
  const a = r.merge(8, branchOf(TASK.a));
  const rows = pairsIn(r, [runOf(r, TASK.a, 1, 9)]);
  assert.deepEqual(rows.filter((p) => p.receiver.source === 'run').map((p) => [p.event.sha, p.stratum]), [[b, 'none']]);
  assert.ok(rows.every((p) => p.event.sha !== a));
});

test('a merge containing the receiver\'s branch is not a pair', (t) => {
  const r = repo(t); start(r);
  r.commit(2, branchOf(TASK.a), { 'lib/a.mjs': '1' });
  r.git('branch', branchOf(TASK.b), branchOf(TASK.a));
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  r.commit(6, branchOf(TASK.a), { 'lib/a2.mjs': '1' });
  r.merge(8, branchOf(TASK.a));
  assert.deepEqual(pairsIn(r, [runOf(r, TASK.a, 1, 9)]).filter((p) => p.receiver.task === TASK.a), []);
});

test('a landing before start or after end is not a pair', (t) => {
  const r = repo(t); start(r);
  r.commit(1, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  r.merge(2, branchOf(TASK.b));
  r.commit(5, branchOf(TASK.a), { 'lib/a.mjs': '1' });
  r.merge(7, branchOf(TASK.a));
  r.commit(8, branchOf(TASK.c), { 'lib/c.mjs': '1' });
  r.merge(9, branchOf(TASK.c));
  assert.equal(pairsIn(r, [runOf(r, TASK.a, 4, 20)]).filter((p) => p.receiver.task === TASK.a).length, 0);
});

test('a run that never landed is still a receiver, read from what it declared', (t) => {
  const r = repo(t); start(r);
  r.commit(3, branchOf(TASK.b), { 'lib/declared.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9)]);
  assert.deepEqual([p.receiver.outcome, p.stratum, p.fileRule], ['ended', 'code', true]);
});

test('a branch with no run is a receiver from its first commit, if it has at least two', (t) => {
  const r = repo(t); start(r);
  r.commit(2, branchOf(TASK.a), { 'lib/a.mjs': '1' });
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  r.commit(6, branchOf(TASK.a), { 'lib/a2.mjs': '1' });
  r.merge(8, branchOf(TASK.a));
  assert.deepEqual(pairsIn(r, []).map((p) => [p.receiver.task, p.receiver.source, p.receiver.provider]), [[TASK.a, 'branch', 'unknown']]);
});

test('work holds no commit made after the event, and the file rule ignores a path first touched after it', (t) => {
  const r = repo(t); start(r);
  r.commit(2, branchOf(TASK.a), { 'lib/early.mjs': '1' });
  r.commit(3, branchOf(TASK.b), { 'lib/later.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  r.commit(6, branchOf(TASK.a), { 'lib/later.mjs': '2' });
  r.git('checkout', '-q', branchOf(TASK.a));
  r.git('merge', '-q', '-X', 'ours', '-m', 'catch up', 'main');
  r.merge(8, branchOf(TASK.a));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9)]).filter((x) => x.receiver.task === TASK.a);
  const { work } = rebuild(p, { git: r.git, plans: new Map() });
  assert.match(work, /early\.mjs/);
  assert.match(work, /declared\.mjs/);
  assert.doesNotMatch(work, /later\.mjs/);
  assert.equal(p.fileRule, false);
  assert.equal(p.stratum, 'code', 'the stratum reads the final diff');
});

test('a task unreadable at the event is excluded', (t) => {
  const r = repo(t); start(r, { [`backlog/${TASK.c.toLowerCase()}.md`]: 'no front matter\n' });
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  const rows = pairsIn(r, [runOf(r, TASK.c, 1, 9), runOf(r, TASK.d, 1, 9)]);
  assert.deepEqual(rows.map((p) => rebuild(p, { git: r.git, plans: new Map() })), [{ excluded: 'task-unreadable' }, { excluded: 'task-unreadable' }]);
});

test('a docs-only overlap is docs, one code path makes it code', (t) => {
  const r = repo(t); start(r);
  r.commit(2, branchOf(TASK.a), { 'docs/X.md': '1', 'lib/s.mjs': '1' });
  r.commit(3, branchOf(TASK.b), { 'docs/X.md': '1' });
  r.merge(4, branchOf(TASK.b));
  r.commit(5, branchOf(TASK.c), { 'docs/X.md': '1', 'lib/s.mjs': '1' });
  r.git('checkout', '-q', branchOf(TASK.c));
  r.merge(6, branchOf(TASK.c));
  r.merge(8, branchOf(TASK.a));
  const rows = pairsIn(r, [runOf(r, TASK.a, 1, 9)]).filter((p) => p.receiver.source === 'run');
  assert.deepEqual(rows.map((p) => [p.event.task, p.stratum, p.fileRule]), [[TASK.b, 'docs', false], [TASK.c, 'code', true]]);
});

test('another branch\'s edit to a live task\'s criteria is a plan event; a status edit is not', (t) => {
  const r = repo(t); start(r);
  r.commit(3, branchOf(TASK.b), { [`backlog/${TASK.a.toLowerCase()}.md`]: taskFile(TASK.a, { writes: ['lib/declared.mjs'] }).replace('status: TODO', 'status: IN_PROGRESS') });
  r.merge(4, branchOf(TASK.b));
  r.commit(5, branchOf(TASK.c), { [`backlog/${TASK.a.toLowerCase()}.md`]: taskFile(TASK.a, { writes: ['lib/declared.mjs'], criteria: ['it works', 'and more'] }) });
  const sha = r.merge(6, branchOf(TASK.c));
  const rows = pairsIn(r, [runOf(r, TASK.a, 1, 9)]);
  assert.deepEqual(rows.map((p) => [p.event.sha, p.event.kind, p.stratum]), [[sha, 'plan', 'plan']]);
  assert.match(rebuild(rows[0], { git: r.git, plans: new Map() }).change, /acceptance_criteria/);
});

test('told: a drain notice naming one of the landing\'s files after it, or a later catch-up merge', (t) => {
  const r = repo(t); start(r);
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  const told = (notices) => pairsIn(r, [runOf(r, TASK.a, 1, 9, { notices })])[0].told;
  assert.equal(told([]), false);
  assert.equal(told([{ at: r.time(6), text: 'main moved to x; files under this task changed: lib/b.mjs' }]), true);
  assert.equal(told([{ at: r.time(6), text: 'main moved to x; files under this task changed: lib/other.mjs' }]), false);
  assert.equal(told([{ at: r.time(4), text: 'main moved to x; files under this task changed: lib/b.mjs' }]), false);
  const s = repo(t); start(s);
  s.commit(2, branchOf(TASK.a), { 'lib/a.mjs': '1' });
  s.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  s.merge(4, branchOf(TASK.b));
  s.merge(5, 'main', branchOf(TASK.a));
  s.commit(6, branchOf(TASK.c), { 'lib/c.mjs': '1' });
  s.merge(7, branchOf(TASK.c));
  s.merge(8, branchOf(TASK.a));
  assert.deepEqual(pairsIn(s, [runOf(s, TASK.a, 1, 9)]).filter((p) => p.receiver.task === TASK.a).map((p) => [p.event.task, p.told]), [[TASK.b, true], [TASK.c, false]]);
});

test('a task its own landing moved to the archive is still read', (t) => {
  const r = repo(t); start(r, { [`backlog/${TASK.c.toLowerCase()}.md`]: taskFile(TASK.c) });
  r.commit(3, branchOf(TASK.c), { 'lib/c.mjs': '1', [`backlog/archive/${TASK.c.toLowerCase()}.md`]: taskFile(TASK.c, { title: 'Archived title' }) });
  r.git('rm', '-q', `backlog/${TASK.c.toLowerCase()}.md`);
  r.commit(4, branchOf(TASK.c), { 'lib/c2.mjs': '1' });
  r.merge(5, branchOf(TASK.c));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9)]).filter((x) => x.receiver.task === TASK.a);
  assert.match(rebuild(p, { git: r.git, plans: new Map() }).change, /Archived title/);
});

test('the subject is the pull request and branch, without the owner', (t) => {
  const r = repo(t); start(r);
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9)]);
  const { change } = rebuild(p, { git: r.git, plans: new Map() });
  assert.match(change, new RegExp(`^subject: #1 ${branchOf(TASK.b)}$`, 'm'));
  assert.doesNotMatch(change, /org\//);
});

test('the current step is the last revision at or before the event', (t) => {
  const r = repo(t); start(r);
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': '1' });
  r.merge(5, branchOf(TASK.b));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9)]);
  const plans = new Map([[TASK.a, [{ at: r.time(2), step: 'FIRST' }, { at: r.time(4), step: 'SECOND' }, { at: r.time(6), step: 'THIRD' }]]]);
  assert.match(rebuild(p, { git: r.git, plans }).work, /current step: SECOND/);
});

// Synthetic pairs: n receivers, each with k events, one a minute apart, in one stratum per pair.
const synthetic = (n, k, stratumOf) => Array.from({ length: n }, (_, i) => Array.from({ length: k }, (_, j) => {
  const at = (i * k + j) * 60000;
  return { id: `r${i}@e${i}-${j}`, receiver: { id: `r${i}` }, event: { sha: `e${i}-${j}`, at }, stratum: stratumOf(i, j) };
})).flat();

test('no receiver and no event is in both halves, and the same seed gives the same sample', () => {
  const pairs = [...synthetic(40, 5, (i, j) => ['code', 'docs', 'none', 'none', 'none'][j]),
    // One receiver alive across the whole period, sharing events with others.
    ...synthetic(40, 5, () => 'none').map((p) => ({ ...p, id: `long@${p.event.sha}`, receiver: { id: 'long' } }))];
  const out = sample(pairs, { seed: 1, docs: 10, none: 20 });
  for (const key of [(p) => p.receiver.id, (p) => p.event.sha]) {
    const halves = new Map();
    for (const p of out.rows) halves.set(key(p), new Set([...(halves.get(key(p)) ?? []), p.half]));
    assert.ok([...halves.values()].every((s) => s.size === 1));
  }
  assert.ok(out.dropped > 0);
  assert.deepEqual(sample(pairs, { seed: 1, docs: 10, none: 20 }), out);
  assert.notDeepEqual(sample(pairs, { seed: 2, docs: 10, none: 20 }).rows.map((p) => p.id), out.rows.map((p) => p.id));
});

test('every code and plan pair is in; weights add up to each stratum\'s population after the split', () => {
  const pairs = synthetic(40, 5, (i, j) => ['code', 'docs', 'none', 'none', j === 4 && i % 2 ? 'plan' : 'none'][j]);
  const { rows, population } = sample(pairs, { seed: 1, docs: 10, none: 20 });
  for (const [key, n] of Object.entries(population)) {
    const [half, stratum] = key.split('/'), mine = rows.filter((p) => p.half === half && p.stratum === stratum);
    assert.ok(Math.abs(mine.reduce((s, p) => s + p.weight, 0) - n) < 1e-9, key);
    if (stratum === 'code' || stratum === 'plan') assert.equal(mine.length, n, key);
  }
  assert.equal(rows.filter((p) => p.stratum === 'docs').length, 10);
  assert.equal(rows.filter((p) => p.stratum === 'none').length, 20);
});

test('a run record is reduced to ids and times, with its drain notices', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'jev-impact-runs-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (name, files) => { mkdirSync(join(dir, name)); for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, name, f), text); };
  const run = JSON.stringify({ id: 'r1', task: TASK.a, provider: 'codex', worktree: '/somewhere/private', started: '2026-10-10T00:00:00Z' });
  const inbox = `${JSON.stringify({ messageId: 'main-abc', parts: [{ kind: 'text', text: 'main moved' }], ts: '2026-10-10T00:05:00Z' })}\nnot json\n${JSON.stringify({ messageId: 'ci-1', parts: [], ts: '2026-10-10T00:06:00Z' })}\n`;
  write('r1', { 'run.json': run, 'exit.json': JSON.stringify({ ended: '2026-10-10T00:09:00Z' }), 'inbox.jsonl': inbox });
  write('r2', { 'run.json': '{' });
  write('r3', { 'run.json': run });   // still running: no exit
  assert.deepEqual(readRuns(dir), [{ id: 'r1', task: TASK.a, provider: 'codex', start: Date.parse('2026-10-10T00:00:00Z'), end: Date.parse('2026-10-10T00:09:00Z'),
    notices: [{ at: Date.parse('2026-10-10T00:05:00Z'), text: 'main moved' }] }]);
});

// ── the labels ──

const said = (id, verdict = 'none') => ({ id, verdict, reason: 'r' });

test('a missing id throws', () => assert.throws(() => readVerdicts({ verdicts: [said('p1')] }, ['p1', 'p2']), /p2/));
test('an unknown id throws', () => assert.throws(() => readVerdicts({ verdicts: [said('p1'), said('p9')] }, ['p1', 'p2']), /p9/));
test('a repeated id throws', () => assert.throws(() => readVerdicts({ verdicts: [said('p1'), said('p1')] }, ['p1', 'p2']), /p1/));
test('a verdict outside the three throws', () => assert.throws(() => readVerdicts({ verdicts: [said('p1', 'maybe')] }, ['p1']), /maybe/));
test('a full answer comes back in the order asked', () => assert.deepEqual(readVerdicts({ verdicts: [said('p2', 'impact'), said('p1')] }, ['p1', 'p2']).map((v) => [v.id, v.verdict]), [['p1', 'none'], ['p2', 'impact']]));

test('settle uses the third only on disagreement', () => {
  const a = [said('p1', 'impact'), said('p2', 'impact'), said('p3', 'unknown')], b = [said('p1', 'impact'), said('p2', 'none'), said('p3', 'none')];
  const third = [said('p1', 'none'), said('p2', 'none'), said('p3', 'unknown')];
  assert.deepEqual(settle(a, b, third), [{ id: 'p1', verdict: 'impact', by: 'agree' }, { id: 'p2', verdict: 'none', by: 'third' }, { id: 'p3', verdict: 'unknown', by: 'third' }]);
  assert.throws(() => settle(a, b, [said('p2')]), /p3/);
});

test('batches hold pairs from different receivers', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, receiver: { id: `r${i % 5}` } }));
  const out = batches(rows, 4);
  assert.deepEqual(out.flat().map((p) => p.id).sort(), rows.map((p) => p.id).sort());
  assert.ok(out.every((b) => b.length <= 4 && new Set(b.map((p) => p.receiver.id)).size === b.length));
});

test('evidence holds both sides and no stratum, half, told or score word', (t) => {
  const r = repo(t); start(r);
  r.commit(2, branchOf(TASK.a), { 'lib/a.mjs': 'RECEIVER-BEFORE' });
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': 'THE-CHANGE' });
  r.merge(5, branchOf(TASK.b));
  r.commit(6, branchOf(TASK.a), { 'lib/a2.mjs': 'RECEIVER-AFTER' });
  r.merge(8, branchOf(TASK.a));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9)]).filter((x) => x.receiver.task === TASK.a);
  const row = { id: p.id, receiver: { ...p.receiver, own: p.receiver.own.sha, provider: 'SENTINEL-PROVIDER' }, event: { sha: p.event.sha, at: p.event.at, kind: 'landed', task: p.event.task },
    stratum: 'SENTINEL-STRATUM', half: 'SENTINEL-HALF', told: 'SENTINEL-TOLD', fileRule: 'SENTINEL-RULE', weight: 'SENTINEL-WEIGHT', q: 'SENTINEL-Q' };
  const text = evidenceFor(row, r.git);
  for (const word of [/THE-CHANGE/, /RECEIVER-AFTER/, new RegExp(TASK.a), new RegExp(TASK.b)]) assert.match(text, word);
  assert.doesNotMatch(text, /SENTINEL/);
  assert.ok(text.length <= EVIDENCE_CHARS);
});

test('evidence for a run that never landed says so', (t) => {
  const r = repo(t); start(r);
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': 'THE-CHANGE' });
  r.merge(5, branchOf(TASK.b));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9)]);
  assert.match(evidenceFor({ id: p.id, receiver: { ...p.receiver, own: null }, event: p.event }, r.git), /never landed/);
});

// n settled rows: `impacts` of them impacts, `held` of those in the held-out half, `unknown` unknown, the rest none.
const settled = (n, impacts, held, unknown = 0, disagree = 0) => Array.from({ length: n }, (_, i) => ({
  id: `s${i}`, half: i < impacts ? (i < held ? 'held' : 'fit') : 'fit', weight: 1, told: i % 2 === 0, agree: i >= disagree,
  verdict: i < impacts ? 'impact' : i < impacts + unknown ? 'unknown' : 'none' }));

test('the gate needs 24 impacts with 12 held out', () => {
  assert.equal(prevalence(settled(200, 23, 12)).go, false);
  assert.equal(prevalence(settled(200, 24, 11)).go, false);
  assert.equal(prevalence(settled(200, 24, 12)).go, true);
  assert.equal(prevalence(settled(200, 24, 12)).untold, 12);
});
test('21% unknown or under 80% agreement is no go, whatever the impacts', () => {
  assert.match(prevalence(settled(100, 40, 20, 21)).reason, /unknown/);
  assert.equal(prevalence(settled(100, 40, 20, 20)).go, true);
  assert.match(prevalence(settled(100, 40, 20, 0, 21)).reason, /agree/);
  assert.equal(prevalence(settled(100, 40, 20, 0, 20)).go, true);
});
test('unknown never counts as none in projected, and a sampled stratum counts by its weight', () => {
  const rows = [{ verdict: 'impact', weight: 1 }, { verdict: 'none', weight: 3 }, { verdict: 'unknown', weight: 100 }].map((x, i) => ({ id: `${i}`, half: 'fit', told: false, agree: true, ...x }));
  assert.equal(prevalence(rows).projected, 0.25);
});

test('Claude headroom holds on a block, over 80% of the week or over 90% of five hours; an unreported five hours does not', () => {
  const at = (windows, block = []) => claudeHold({ block, readings: { claude: { windows } } });
  assert.equal(at([{ label: '7d', pct: 8 }]), null);
  assert.match(at([{ label: '7d', pct: 81 }]), /7d 81%/);
  assert.match(at([{ label: '7d', pct: 8 }, { label: '5h', pct: 91 }]), /5h 91%/);
  assert.match(at([{ label: '7d', pct: 8 }], [{ code: 'x' }]), /blocks/);
  assert.match(at([]), /unreadable/);
});

// ── the judge ──

const judged = (n) => Array.from({ length: n }, (_, i) => ({ id: `j${i}`, change: `change ${i}`, work: `work ${i}` }));
/** A scripted Jev: `reply(changeIndex)` gives a status and body; sent bodies are kept. */
function scripted(reply) {
  const sent = [];
  const transport = async (url, { body }) => {
    const i = Number(JSON.parse(body).state.change.match(/\d+/)[0]);
    sent.push(i);
    const { status = 200, model = 'jev-1.14.0', q = 0.5 } = reply(i);
    return { status, headers: { get: () => null }, text: async () => JSON.stringify({ model, answers: { impact: { type: 'noul', noul: q } }, usage: { input_tokens: 10 } }) };
  };
  return { sent, client: createSystemOneClient({ apiKey: 'k', transport, sleep: async () => {} }) };
}

test('every pair is answered once, with the request it answered', async () => {
  const { sent, client } = scripted((i) => ({ q: i / 100 }));
  const { answers, stopped } = await judgeAll(judged(30), { client, done: [] });
  assert.equal(stopped, null);
  assert.deepEqual([...sent].sort((a, b) => a - b), judged(30).map((_, i) => i));
  assert.deepEqual(answers.map((a) => a.q), judged(30).map((_, i) => i / 100));
  assert.match(answers[0].request_sha256, /^[0-9a-f]{64}$/);
});

test('a resume sends only unscored pairs', async () => {
  const { sent, client } = scripted(() => ({}));
  const done = [{ id: 'j0', q: 0.1, request_sha256: 'x' }, { id: 'j2', q: 0.2, request_sha256: 'x' }];
  const { answers } = await judgeAll(judged(4), { client, done });
  assert.deepEqual([...sent].sort(), [1, 3]);
  assert.deepEqual(answers.map((a) => a.id).sort(), ['j1', 'j3']);
});

test('a stop keeps what was answered before it, adds nothing after it and says why', async () => {
  const { sent, client } = scripted((i) => (i >= 25 ? { status: 500 } : {}));
  const { answers, stopped } = await judgeAll(judged(80), { client, done: [] });
  assert.equal(answers.length, 25);
  assert.match(stopped, /http-500|consecutive/);
  assert.ok(sent.every((i) => i < 50), 'the batch after a stop was not sent');
});

test('an answer from another model is never kept', async () => {
  const { client } = scripted(() => ({ model: 'jev-1.15.0' }));
  const { answers, stopped } = await judgeAll(judged(3), { client, done: [] });
  assert.deepEqual(answers, []);
  assert.match(stopped, /unexpected-model/);
});

test('the request holds only title, summary, step, subject and files', (t) => {
  const r = repo(t);
  start(r, { [`backlog/${TASK.b.toLowerCase()}.md`]: taskFile(TASK.b, { title: 'The change title', body: 'The change summary.\n\nSENTINEL second paragraph' }) });
  r.commit(3, branchOf(TASK.b), { 'lib/b.mjs': 'SENTINEL source' });
  r.merge(5, branchOf(TASK.b));
  const [p] = pairsIn(r, [runOf(r, TASK.a, 1, 9, { prompt: 'SENTINEL prompt', notices: [{ at: 1, text: 'SENTINEL notice' }] })]);
  const body = JSON.stringify(impactRequest(rebuild(p, { git: r.git, plans: new Map() })));
  assert.match(body, /The change title/);
  assert.match(body, /The change summary\./);
  assert.match(body, /lib\/b\.mjs/);
  assert.doesNotMatch(body, /SENTINEL/);
});

// ── the score ──

/** Held-out rows: `hit` of `n` impacts answered 0.9 (the rest 0.1), then `noise` non-impacts answered 0.9 and `quiet` at 0.1. */
const answered = ({ n, hit, noise = 0, quiet = 0, receiver = (i) => `r${i}`, weight = 1 }) => [
  ...Array.from({ length: n }, (_, i) => ({ verdict: 'impact', q: i < hit ? 0.9 : 0.1, weight, receiver: { id: receiver(i) } })),
  ...Array.from({ length: noise + quiet }, (_, i) => ({ verdict: 'none', q: i < noise ? 0.9 : 0.1, weight, receiver: { id: `n${i}` } })),
];
const good = { recall: 0.95, recall_wilson: [0.8, 1], recall_boot: [0.8, 1], precision: 0.8, found: 28, cost_per_correct: 0.001 };
const beside = { haiku: { ...good, recall: 0.95, cost_per_correct: 0.01 }, fileRule: { ...good, found: 20 } };

test('27 of 30 misses the lower end and 28 of 30 clears it', () => assert.ok(wilson(27, 30)[0] < 0.75 && wilson(28, 30)[0] >= 0.75));
test('every bar and comparison met is a pass', () => assert.equal(scoreVerdict({ jev: good, ...beside }), 'pass'));
test('points met, a lower end missed, is too-few', () => {
  assert.equal(scoreVerdict({ jev: { ...good, recall_wilson: [0.74, 1] }, ...beside }), 'too-few');
  assert.equal(scoreVerdict({ jev: { ...good, recall_boot: [0.74, 1] }, ...beside }), 'too-few');
});
test('a missed point bar or comparison is a fail', () => {
  for (const bad of [{ precision: 0.74 }, { recall: 0.89 }, { found: 20 }, { cost_per_correct: 0.02 }]) assert.equal(scoreVerdict({ jev: { ...good, ...bad }, ...beside }), 'fail', JSON.stringify(bad));
  assert.equal(scoreVerdict({ jev: { ...good, recall: 0.9 }, ...beside, haiku: { ...beside.haiku, recall: 0.96 } }), 'fail');
});
test('a run stopped twice, or over 5% unanswered, is too-few whatever the numbers', () => {
  assert.equal(scoreVerdict({ jev: { ...good, precision: 0.1 }, ...beside, stops: 2 }), 'too-few');
  assert.equal(scoreVerdict({ jev: good, ...beside, unanswered: 0.06 }), 'too-few');
});
test('the threshold is the highest at which weighted recall is at least 0.95', () => {
  const rows = [[0.9, 1], [0.8, 18], [0.2, 1]].map(([q, weight]) => ({ verdict: 'impact', q, weight }));
  assert.equal(fitThreshold([...rows, { verdict: 'none', q: 0.99, weight: 50 }]), 0.8);
  assert.equal(fitThreshold([...rows, { verdict: 'impact', q: 0.1, weight: 5 }]), 0.1);
});
test('a missed impact in a sampled stratum counts by its weight', () => {
  const rows = answered({ n: 10, hit: 9 });
  assert.equal(measure(rows, 0.5).recall, 0.9);
  rows[9].weight = 11;
  assert.equal(measure(rows, 0.5).recall, 0.45);
  assert.deepEqual(measure(rows, 0.5).recall_wilson, wilson(9, 10));
});
test('precision is weighted, and unknown rows are left out', () => {
  const rows = [...answered({ n: 4, hit: 4, noise: 4 }), { verdict: 'unknown', q: 0.9, weight: 100, receiver: { id: 'u' } }];
  assert.equal(measure(rows, 0.5).precision, 0.5);
  for (const r of rows.slice(4, 8)) r.weight = 3;
  assert.equal(measure(rows, 0.5).precision, 0.25);
});
test('the bootstrap resamples receivers, not pairs', () => {
  const spread = measure(answered({ n: 40, hit: 36 }), 0.5).recall_boot[0];
  const together = measure(answered({ n: 40, hit: 36, receiver: (i) => (i >= 36 ? 'one' : `r${i % 9}`) }), 0.5).recall_boot[0];
  assert.ok(together < spread - 0.05, `${together} against ${spread}`);
});
test('the held-out half opens once', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'jev-impact-open-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  openOnce(join(dir, 'result.json'), { a: 1 });
  assert.throws(() => openOnce(join(dir, 'result.json'), { a: 2 }), /already opened/);
});

// ── the sentences check (docs/superpowers/plans/2026-11-24-morse-sentences-check.md) ──

const workId = (i) => `T-${String(i).padStart(12, '0')}`;
const landingsOf = (n) => Array.from({ length: n }, (_, i) => ({ task: workId(i), sha: `sha${i}`, at: i, files: ['lib/a.mjs'] }));
const declared = (writes) => ({ fm: { title: 't', spec: { effects: { writes } } }, body: 'A summary.' });
const reading = (writes = ['lib/a.mjs', 'lib/b.mjs'], tracked = ['lib/a.mjs', 'lib/b.mjs', 'lib/z.mjs']) => () => ({ task: declared(writes), tracked: new Set(tracked) });
const fourOf = (over = {}) => Object.fromEntries(KINDS.map((k) => [k, { sentence: `${k.padEnd(10, 'x')} ${'The reader now returns a list. '.repeat(3)}`, paths: ['lib/a.mjs'], ...over[k] }]));
const somework = (n) => Array.from({ length: n }, (_, i) => ({ id: workId(i), work: `work ${i}`, files: ['lib/a.mjs', 'lib/b.mjs'], neighbour: 'lib/a.mjs', rev: `r${i}` }));
const allSaid = (works) => Object.fromEntries(works.map((w) => [w.id, fourOf()]));

test('clues finds each banned word and passes a plain sentence', () => {
  for (const word of ['unchanged', 'Unaffected', 'unrelated', 'remains', 'still works', 'no impact', 'does not affect', 'need not', 'must now', 'you should', 'your']) assert.equal(clues(`The reader ${word} here`).length, 1, word);
  assert.deepEqual(clues('readDeck now returns a Map keyed by path instead of an array.'), []);
});
test('a used task is never a work, and neither is one with under two declared code paths', () => {
  assert.deepEqual(worksFrom({ landings: landingsOf(3), used: new Set([workId(1)]), seed: 1, read: reading() }).map((w) => w.id).sort(), [workId(0), workId(2)]);
  assert.deepEqual(worksFrom({ landings: landingsOf(1), used: new Set(), seed: 1, read: reading(['lib/a.mjs', 'docs/a.md', 'tests/fixtures/x.json']) }), []);
  assert.deepEqual(worksFrom({ landings: landingsOf(1), used: new Set(), seed: 1, read: reading(['lib/new.mjs', 'lib/newer.mjs']) }), []);
});
test('a work is read before its task first landed', () => {
  const [w] = worksFrom({ landings: [{ task: workId(0), sha: 'second', at: 9, files: ['lib/a.mjs'] }, { task: workId(0), sha: 'first', at: 1, files: ['lib/a.mjs'] }], used: new Set(), seed: 1, read: reading() });
  assert.equal(w.rev, 'first^1');
  assert.ok(['lib/a.mjs', 'lib/b.mjs'].includes(w.neighbour));
  assert.match(w.work, /A summary\./);
});
test('the same seed gives the same set', () => {
  const of = (seed) => worksFrom({ landings: landingsOf(40), used: new Set(), seed, want: 10, read: reading() }).map((w) => w.id);
  assert.deepEqual(of(1), of(1));
  assert.equal(of(1).length, 10);
  assert.notDeepEqual(of(1), of(2));
  const works = somework(10);
  assert.deepEqual(frozen(works, allSaid(works)), frozen(works, allSaid(works)));
});
test('a work is in one half, and the halves are even', () => {
  const works = somework(11), { rows } = frozen(works, allSaid(works)), halves = Map.groupBy(rows, (r) => r.work_id);
  for (const of of halves.values()) assert.equal(new Set(of.map((r) => r.half)).size, 1);
  const held = [...halves.values()].filter((of) => of[0].half === 'held').length;
  assert.ok(held === 5 || held === 6);
  assert.ok(rows.every((r) => r.weight === 1 && KINDS.includes(r.kind)));
});
test('a work missing a kind, or with a clue, a long sentence or no path, is dropped whole and counted', () => {
  const works = somework(6), written = allSaid(works);
  delete written[workId(0)]['same-rule'];
  delete written[workId(1)];
  written[workId(2)].elsewhere.sentence = 'This leaves the reader unchanged.';
  written[workId(3)].alters.sentence = 'a'.repeat(401);
  written[workId(4)].alters.paths = [];
  const { rows, dropped } = frozen(works, written);
  assert.deepEqual([...new Set(rows.map((r) => r.work_id))], [workId(5)]);
  assert.deepEqual(dropped.map((d) => d.id), [0, 1, 2, 3, 4].map(workId));
});
test('kinds that differ over 15% in mean length are refused', () => {
  const works = somework(3), written = allSaid(works);
  for (const w of works) written[w.id].alters.sentence = written[w.id].alters.sentence.repeat(2).slice(0, 130);
  assert.throws(() => frozen(works, written), /length/);
});
test('a row never says its kind or half in its id', () => {
  const works = somework(3);
  for (const r of frozen(works, allSaid(works)).rows) assert.match(r.id, /^s[0-9a-f]{10}$/);
});
test('swapped never pairs a sentence with its own work or the other half', () => {
  const works = somework(9), { rows } = frozen(works, allSaid(works)), half = new Map(rows.map((r) => [r.work, r.half]));
  const other = swapped(rows, 7);
  assert.equal(other.length, rows.length);
  for (const [i, r] of other.entries()) {
    assert.equal(r.sentence, rows[i].sentence);
    assert.equal(r.id, rows[i].id);
    assert.notEqual(r.work, rows[i].work);
    assert.equal(half.get(r.work), rows[i].half);
  }
});

test('the runner refuses a labeller that is the writer\'s model', () => {
  assert.doesNotThrow(() => independent(WRITER, LABELLERS));
  assert.throws(() => independent(WRITER, { ...LABELLERS, a: { provider: 'claude', model: WRITER.model } }), /writer/);
  assert.throws(() => independent(WRITER, { a: LABELLERS.a, b: LABELLERS.a }), /same model/);
});
test('a batch never holds two sentences of one work', () => {
  const works = somework(20), { rows } = frozen(works, allSaid(works)), plan = sentenceBatches(rows);
  assert.equal(plan.flat().length, rows.length);
  for (const b of plan) { assert.ok(b.length <= 6); assert.equal(new Set(b.map((r) => r.work_id)).size, b.length); }
});
test('the request is the registered one: an announcement and its paths, and the work as given', () => {
  const r = asRequest({ id: 'x', sentence: 'readDeck returns a Map.', paths: ['lib/a.mjs'], work: 'the work', kind: 'alters', half: 'held' });
  assert.deepEqual(r, { id: 'x', work: 'the work', change: 'change: announced by another agent\ntask: Announcement\nsummary: readDeck returns a Map.\nfiles: lib/a.mjs' });
});
test('haikuAll asks only what is not answered, saves as it goes and stops at its cap', async () => {
  const done = { usage: { turns: 0, input_tokens: 0, cost_usd: 0 }, answers: [{ id: 'j0', q: 0.1 }] }, asked = [];
  let saves = 0;
  const turn = async ({ prompt }) => { asked.push(prompt.match(/change (\d+)/)[1]); return { output: { verdicts: [{ id: 'pair', q: 0.5 }] }, cost_usd: 0.01, usage: { input_tokens: 10 } }; };
  await assert.rejects(haikuAll(judged(9), { cap: 5, done, save: () => { saves++; }, turn, hold: () => null }), /5-turn cap/);
  assert.deepEqual(asked.sort(), ['1', '2', '3', '4', '5']);
  assert.equal(done.answers.length, 6);
  assert.equal(done.usage.turns, 5);
  assert.ok(saves >= 5);
  await assert.rejects(haikuAll(judged(9), { cap: 50, done, save: () => {}, turn, hold: () => 'headroom: full' }), /headroom/);
});

const clear = { recall: 0.95, recall_wilson: [0.83, 0.99], false_tells: 0.05, false_tells_wilson: [0.02, 0.12], cost_per_correct: 0.0001 };
const round0c = { jev: clear, haiku: { recall: 0.97, cost_per_correct: 0.002 }, control: { real: 0.95, swapped: 0.6 }, counts: { impacts: 35, hard: 70, stops: 0, unanswered: 0 } };

test('projected(0.95, 0.089, 0.22) is at least 0.75 and 0.090 is not', () => {
  assert.ok(projected({ recall: 0.95, falseTells: 0.089, share: 0.22 }) >= 0.75);
  assert.ok(projected({ recall: 0.95, falseTells: 0.09, share: 0.22 }) < 0.75);
  assert.equal(projected({ recall: 0, falseTells: 0, share: 0.22 }), 0);
});
test('every sentence bar met is a pass', () => assert.equal(sentencesVerdict(round0c), 'pass'));
test('34 impacts is too-few and so is 69 hard non-impacts', () => {
  for (const short of [{ impacts: 34 }, { hard: 69 }, { stops: 2 }, { unanswered: 0.06 }]) assert.equal(sentencesVerdict({ ...round0c, counts: { ...round0c.counts, ...short } }), 'too-few', JSON.stringify(short));
});
test('a missed sentence bar is a fail', () => {
  for (const bad of [{ recall: 0.89 }, { recall_wilson: [0.74, 1] }, { false_tells: 0.1 }, { false_tells_wilson: [0, 0.2] }, { cost_per_correct: 0.01 }, { recall: 0.91 }]) assert.equal(sentencesVerdict({ ...round0c, jev: { ...clear, ...bad } }), 'fail', JSON.stringify(bad));
});
test('a control AUC within 0.10 voids a pass and does not turn a fail into one', () => {
  assert.equal(sentencesVerdict({ ...round0c, control: { real: 0.95, swapped: 0.86 } }), 'void');
  assert.equal(sentencesVerdict({ ...round0c, control: { real: 0.95, swapped: 0.84 } }), 'pass');
  assert.equal(sentencesVerdict({ ...round0c, jev: { ...clear, recall: 0.5 }, control: { real: 0.95, swapped: 0.95 } }), 'fail');
});
test('elsewhere never enters false tells, and an unknown is never a non-impact', () => {
  const rows = [{ kind: 'alters', verdict: 'impact', q: 0.9 }, { kind: 'alters', verdict: 'impact', q: 0.1 }, { kind: 'same-file', verdict: 'none', q: 0.9 }, { kind: 'same-rule', verdict: 'none', q: 0.1 },
    { kind: 'elsewhere', verdict: 'none', q: 0.9 }, { kind: 'same-rule', verdict: 'unknown', q: 0.9 }, { kind: 'alters', verdict: 'none', q: 0.9 }].map((r) => ({ ...r, weight: 1 }));
  const t = tally(rows, 0.5);
  assert.deepEqual([t.impacts, t.hard, t.recall, t.false_tells, t.elsewhere.told, t.elsewhere.of], [2, 2, 0.5, 0.5, 1, 1]);
  assert.equal(t.correct, 2);
});
test('auc is the chance one outranks the other, ties half', () => {
  assert.equal(auc([0.9, 0.8], [0.1, 0.2]), 1);
  assert.equal(auc([0.5], [0.5, 0.1]), 0.75);
});
test('the sentences half opens once', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'jev-sentences-open-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...args) => spawnExited(process.execPath, ['experiments/jev/impact/sentences-score.mjs', ...args], { encoding: 'utf8' });
  writeFileSync(join(dir, 'result.json'), '{}');
  const again = run('--open', join(dir, 'result.json'));
  assert.notEqual(again.status, 0);
  assert.match(again.stderr, /already opened/);
});
