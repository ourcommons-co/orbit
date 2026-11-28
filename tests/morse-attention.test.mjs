// Morse in FOR YOU and WORKTREES (lib/morse/attention.mjs, ops/for_you.mjs; docs/MORSE.md "Operator surfaces"): one
// entry per unresolved question, read from the journal alone, so it shows while Morse is stopped; an unreadable journal
// is an entry, not an empty list; a pending transfer shows on its worktree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ask, close, complete, decide, enroll, intend, propose, recordReceipt, settleAction } from '../lib/morse/broker.mjs';
import { receipt } from '../lib/morse/contracts.mjs';
import { attentionOf, readAttention, transferWaits } from '../lib/morse/attention.mjs';
import { morseModel, rail } from '../ops/morse_home.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { fileURLToPath } from 'node:url';
import { startHost, stopHost } from '../lib/morse/host.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { aggregate, morseDetail, morseItemId, renderPreview, renderRows } from '../ops/for_you.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ITEMS = [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }];
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'morse-attn-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

test('one entry per unresolved question, with Morse\'s recommendation, discoverable while Morse is stopped', (t) => {
  const dir = folder(t);
  const w = enroll(dir, { project: '/p', provider: 'codex', native: '0000-w', mode: 'exec', task: 'T-AAAA', worktree: '/p/wt' });
  const q = ask(dir, { credential: w.token, items: ITEMS, blocked: 'the importer' });
  ask(dir, { credential: w.token, items: ITEMS, providerRequest: { tool_use_id: 'a' } });
  propose(dir, q.id, { v: 1, question: q.id, question_revision: 0, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'fixtures are yaml', evidence: [], alternatives: [], grant_revision: null, source: 'model' });
  const done = ask(dir, { credential: w.token, items: [{ question: 'Done already?' }] });
  decide(dir, { qid: done.id, by: 'operator', answers: { 'Done already?': 'yes' } });
  recordReceipt(dir, done.id, 0, 'applied', 'cli');
  const a = attentionOf(load(dir).state);
  assert.equal(a.questions.length, 2, 'the resolved question is gone, each open one is its own entry');
  const row = a.questions.find((x) => x.id === q.id);
  assert.deepEqual([row.provider, row.worktree, row.operator, row.recommendation.answers[ITEMS[0].question]], ['codex', '/p/wt', true, 'yaml']);
  startHost(dir);
  stopHost(dir);
  assert.equal(attentionOf(load(dir).state).questions.every((x) => x.state === 'escalated' && x.operator), true);
});

test('FOR YOU rows and previews: the question, its age, who decides, the recommendation and what Enter does', (t) => {
  const dir = folder(t);
  const w = enroll(dir, { project: '/p', provider: 'claude', native: 'w', mode: 'interactive', task: 'T-AAAA' });
  const q = ask(dir, { credential: w.token, items: [{ question: 'May I push to main?' }] });
  const now = Date.parse(load(dir).state.questions[q.id].question.opened) + 5 * 60_000;
  const morse = { capturedAt: now, available: true, data: attentionOf(load(dir).state, { now }) };
  const snapshot = aggregate({ morse }, { now });
  const item = snapshot.items.find((i) => i.kind === 'morse');
  assert.equal(item.id, morseItemId(q.id));
  assert.match(strip(renderRows(snapshot)), /MORSE · permission · for you · T-AAAA · May I push to main\?/);
  const pane = strip(renderPreview(snapshot, item.id, {}, { now, width: 120, height: 30 }));
  assert.match(pane, /only you decide this/);
  assert.match(pane, /5m waiting/);
  assert.match(pane, /Enter opens the answer picker/);
  const stale = aggregate({ morse: { ...morse, capturedAt: now - 60_000 } }, { now });
  assert.equal(stale.items.some((i) => i.kind === 'morse'), false, 'an expired source contributes nothing invented');
});

test('an unreadable journal is an attention entry, never an empty queue', (t) => {
  const dir = folder(t);
  const main = folder(t);
  writeFileSync(join(dir, 'journal.jsonl'), 'garbage\n{}\n');
  const a = readAttention(main, { env: { ORBIT_MORSE_DIR: dir } });
  assert.match(a.error, /not a record/);
  const now = Date.now();
  const snapshot = aggregate({ morse: { capturedAt: now, available: true, data: a } }, { now });
  assert.match(strip(renderRows(snapshot)), /MORSE · state unreadable/);
  assert.deepEqual(readAttention(folder(t), { env: { ORBIT_MORSE_DIR: folder(t) } }).questions, [], 'no journal yet is no questions');
});

test('the FOR YOU attention preview names each action ID and orbit morse settle until the last is settled', t => {
  const dir = folder(t);
  const now = Date.now();
  const item = () => aggregate({ morse: { capturedAt: now, available: true, data: attentionOf(load(dir).state) } }, { now }).items.find(i => i.kind === 'morse-attention');
  const ids = ['failed', 'uncertain'].map(outcome => {
    const { id } = intend(dir, { kind: 'notice', target: 's-1', key: outcome });
    complete(dir, id, outcome, receipt(outcome, 'dispatch', { reason: 'no reply' }));
    return id;
  });
  const { lines, action } = morseDetail(item(), now);
  assert.deepEqual(lines.slice(1), [`${ids[0]} · notice s-1 · failed · no reply`, `${ids[1]} · notice s-1 · uncertain · no reply`]);
  assert.match(action, /orbit morse settle <action-id> applied\|failed/);
  settleAction(dir, ids[0], 'failed');
  assert.deepEqual(item().failures.map(f => f.id), [ids[1]]);
  settleAction(dir, ids[1], 'applied');
  assert.equal(item(), undefined);
});

test('a pending transfer is its own row and shows on its worktree', (t) => {
  const dir = folder(t);
  transact(dir, (s, emit) => emit('transfer.recorded', { ticket: { v: 1, id: 'tr-1', worktree: '/p/wt', predecessor: 'morse:claude:a', successor: 'morse:codex:b', expected: 'orbit:session=a@1', state: 'pausing', writer_stop: null, snapshot: null, acknowledged: null, reason: 'waiting for the writer-stop evidence', requested: new Date().toISOString() } }));
  const now = Date.now();
  const snapshot = aggregate({ morse: { capturedAt: now, available: true, data: attentionOf(load(dir).state) } }, { now });
  assert.match(strip(renderRows(snapshot)), /MORSE TRANSFER · pausing · wt · waiting for the writer-stop evidence/);
});

// The reported question: an ownership ask whose body ends in bracketed options with a colon and a comma inside the first.
const WITHDRAWN_OPTIONS = ['Push both now (Recommended: it is merged, and any next staging push applies it)', 'Wait: the T-XJPV7E50Q4Y2 session applies its own first', 'Defer my staging apply until after my PR merges'];
const WITHDRAWN_BODY = `Should I push both worktrees now, or wait for the other session? [${WITHDRAWN_OPTIONS.join(' | ')}]`;

test('BF-MWQ2Y1GMR9DA: a question its asker withdrew leaves attention and a FOR YOU snapshot refreshed after the withdrawal', (t) => {
  const dir = folder(t);
  const w = enroll(dir, { project: '/p', provider: 'claude', native: 'w', mode: 'headless', task: 'T-N69RAQ8GG6H5' });
  const q = ask(dir, { credential: w.token, declared: 'ownership', items: [{ question: WITHDRAWN_BODY, options: WITHDRAWN_OPTIONS.map((label) => ({ label })) }] });
  const open = attentionOf(load(dir).state);
  assert.deepEqual(open.questions.map((x) => [x.id, x.class, x.items[0].options]), [[q.id, 'ownership', WITHDRAWN_OPTIONS]], 'while open, the question is one attention entry with its options intact');
  close(dir, q.id, { by: 'session', credential: w.token, reason: 'withdrawn by its asker' });
  const entry = load(dir).state.questions[q.id];
  assert.deepEqual([entry.state, entry.close_reason], ['cancelled', 'withdrawn by its asker'], 'the journal keeps the entry as cancelled');
  const withdrawn = attentionOf(load(dir).state);
  assert.deepEqual(withdrawn.questions, [], 'attentionOf lists no cancelled question');
  assert.equal(readAttention(dir, { env: { ORBIT_MORSE_DIR: dir } }).questions.length, 0, 'nor does a fresh read of the journal');
  // FOR YOU: a snapshot collected before the withdrawal lists the row; the next collection, after it, does not.
  const now = Date.now();
  const before = aggregate({ morse: { capturedAt: now - 10_000, available: true, data: open } }, { now: now - 10_000 });
  assert.equal(before.items.filter((i) => i.kind === 'morse').length, 1, 'the row is there while the question waits');
  const after = aggregate({ morse: { capturedAt: now, available: true, data: withdrawn } }, { now });
  assert.equal(after.items.some((i) => i.kind === 'morse' || i.kind === 'morse-attention'), false, 'the refreshed snapshot has no Morse row and invents no attention entry');
  assert.equal(strip(renderRows(after)).includes('MORSE'), false);
});

// T-MWRO4WZKCKM5: the console's rail. A waiting question flashes NEEDS YOU and its asker in reverse video on the tick,
// and stops once answered; an unreadable journal says so and never draws an empty NEEDS YOU. A session waiting on a
// transfer for ten minutes is a wait (transferWaits), which ops/for_you.mjs notifyPlan notifies once (tests/for-you.test.mjs).
test('the rail flashes a waiting question and the transfer wait notifies once', (t) => {
  const dir = folder(t);
  startHost(dir, { pid: process.pid, isAlive: () => true, identity: 'fixture-host' });
  const w = enroll(dir, { project: '/p', provider: 'codex', native: 'a3f0-w', mode: 'exec', task: 'BF-MWK1WN', worktree: '/p/wt' });
  const q = ask(dir, { credential: w.token, items: ITEMS });
  propose(dir, q.id, { v: 1, question: q.id, question_revision: 0, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'fixtures are yaml', evidence: [], alternatives: [], grant_revision: null, source: 'model' });
  // Drawn in colour in a child (the palette reads the terminal at import): reverse video only while flashing and waiting.
  const draw = (flash) => {
    const script = `const { load } = await import(${JSON.stringify(join(ROOT, 'lib/morse/store.mjs'))}); const h = await import(${JSON.stringify(join(ROOT, 'ops/morse_home.mjs'))});
      const m = h.morseModel(load(${JSON.stringify(dir)}).state, { health: { label: 'Running', reason: null } }); process.stdout.write(h.rail(m, { width: 44, flash: ${flash} }).join('\\n'));`;
    const r = spawnExited(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', env: { ...hermeticEnv(), FORCE_COLOR: '1', NO_COLOR: '' } });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const REVERSE = /\x1b\[1;7;38;2;247;118;142m/;
  assert.match(draw(true), new RegExp(`${REVERSE.source}NEEDS YOU`), 'the heading flashes');
  assert.match(draw(true), new RegExp(`${REVERSE.source}codex:a3f0`), 'and the asking session');
  assert.doesNotMatch(draw(false), REVERSE, 'the other half of the tick');
  assert.match(strip(draw(false)), /▶ ✋ codex · BF-MWK1WN · Which parser/);
  decide(dir, { qid: q.id, by: 'operator', answers: { [ITEMS[0].question]: 'yaml' } });
  assert.doesNotMatch(draw(true), REVERSE, 'answered: the flash stops');
  assert.match(strip(draw(true)), /✓ nothing needs you/);
  // Three different words: nothing needs you, status unavailable, and (above) the question itself.
  const unreadable = strip(rail(morseModel(null, { error: 'journal line 4 is unreadable' }), { width: 60 }).join('\n'));
  assert.match(unreadable, /✗ status unavailable: journal line 4 is unreadable/);
  assert.doesNotMatch(unreadable, /nothing needs you/);

  // A transfer: the successor waits once the ticket is assigned, from the moment it was; ten minutes makes it a wait.
  const T0 = Date.now();
  const ticket = (state) => ({ v: 1, id: 'tr-19', worktree: '/p/wt', predecessor: 'morse:claude:7c21-c', successor: w.ref.id, expected: 'orbit:session=7c21@1', state, writer_stop: null, snapshot: null, acknowledged: null, reason: 'handover', requested: new Date(T0 - 30 * 60_000).toISOString() });
  transact(dir, (_s, emit) => emit('transfer.recorded', { ticket: ticket('assigned') }), { now: new Date(T0 - 12 * 60_000) });
  const waits = transferWaits(load(dir).state, { now: T0 });
  assert.deepEqual(waits.map((x) => [x.session, x.from, x.task, x.state, x.minutes]), [[w.ref.id, 'morse:claude:7c21-c', 'BF-MWK1WN', 'assigned', 12]]);
  assert.deepEqual(transferWaits(load(dir).state, { now: T0 - 5 * 60_000 }), [], 'seven minutes in: not yet');
  transact(dir, (_s, emit) => emit('transfer.recorded', { ticket: ticket('acknowledged') }), { now: new Date(T0) });
  assert.deepEqual(transferWaits(load(dir).state, { now: T0 + 60 * 60_000 }), [], 'acknowledged: no one waits');
});
