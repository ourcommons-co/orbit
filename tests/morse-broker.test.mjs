// Morse's journal and broker (lib/morse/store.mjs, lib/morse/broker.mjs, docs/MORSE.md): identity, the question
// lifecycle, delivery receipts, the operator's override, and the journal under restart, torn records and bad versions.
import { test } from 'node:test';
import { morseDecide } from './helpers/morse.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ask, authenticate, close, complete, decide, enroll, escalate, intend, markMessagesDelivered, propose, recordReceipt, retire, revise, send, unreadFor, unsettled } from '../lib/morse/broker.mjs';
import { CHECKPOINT, JOURNAL, load, readState, transact } from '../lib/morse/store.mjs';

const PROJECT = '/work/project';
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'morse-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const worker = (dir, native = 'aaaa', extra = {}) => enroll(dir, { project: PROJECT, provider: 'claude', native, mode: 'headless', task: 'T-AAAA', ...extra });
const ITEMS = [{ question: 'Which parser should the importer use?', header: 'Parser', options: [{ label: 'yaml' }, { label: 'json' }] }];
const proposal = (qid, revision = 0) => ({ v: 1, question: qid, question_revision: revision, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'the repository already uses yaml', evidence: ['package.json'], alternatives: ['json'], grant_revision: 1, source: 'model' });

test('an enrolled session is addressed by provider and native id, and a re-enrollment retires the earlier incarnation', (t) => {
  const dir = folder(t);
  const first = worker(dir);
  assert.equal(first.ref.id, 'morse:claude:aaaa');
  const second = worker(dir);
  const { state } = load(dir);
  assert.equal(authenticate(state, second.token).incarnation, second.ref.incarnation);
  assert.throws(() => authenticate(state, first.token), { code: 'stale' }, 'a restarted process cannot inherit the earlier incarnation');
  assert.throws(() => authenticate(state, `${second.ref.incarnation}.wrong`), { code: 'unauthenticated' });
  assert.throws(() => authenticate(state, second.token, { project: '/other' }), { code: 'wrong-project' });
  retire(dir, second.ref.incarnation, 'ended');
  assert.throws(() => authenticate(load(dir).state, second.token), { code: 'stale' });
});

test('a child names an enrolled parent, and several sessions on one task stay distinct', (t) => {
  const dir = folder(t);
  const root = worker(dir, 'root');
  assert.throws(() => worker(dir, 'child', { parent: 'morse:claude:nobody' }), { code: 'unknown-parent' });
  const child = worker(dir, 'child', { parent: root.ref.id });
  const other = worker(dir, 'other');
  const { state } = load(dir);
  assert.deepEqual([authenticate(state, root.token).id, authenticate(state, child.token).id, authenticate(state, other.token).id], ['morse:claude:root', 'morse:claude:child', 'morse:claude:other']);
  assert.equal(authenticate(state, child.token).parent, 'morse:claude:root');
});

test('the broker stamps the sender: a worker cannot speak as another worker or the operator', (t) => {
  const dir = folder(t);
  const a = worker(dir, 'a'), b = worker(dir, 'b');
  const sent = send(dir, { credential: a.token, from: 'operator', to: b.ref.id, kind: 'notice', body: 'rebased on main', messageId: 'm-1' });
  const { state } = load(dir);
  assert.equal(state.messages[sent.id].message.from, 'morse:claude:a', 'a credential wins over a claimed from');
  assert.equal(state.messages[sent.id].message.purpose, 'peer');
  assert.deepEqual(send(dir, { credential: a.token, to: b.ref.id, kind: 'notice', body: 'rebased on main', messageId: 'm-1' }), { id: 'm-1', duplicate: true });
  assert.throws(() => send(dir, { from: 'morse:claude:a', to: b.ref.id, kind: 'notice', body: 'forged' }), { code: 'unauthenticated' });
  assert.throws(() => send(dir, { credential: a.token, to: 'morse:claude:nobody', kind: 'notice', body: 'x' }), { code: 'unknown-recipient' });
  assert.deepEqual(unreadFor(load(dir).state, b.ref.id).map((m) => m.id), ['m-1']);
  markMessagesDelivered(dir, ['m-1'], 'claude-hook');
  assert.deepEqual(unreadFor(load(dir).state, b.ref.id), []);
});

test('a message body over the limit is refused, as in the run inbox', (t) => {
  const dir = folder(t);
  const a = worker(dir, 'a');
  assert.throws(() => send(dir, { credential: a.token, purpose: 'morse', kind: 'status', body: 'x'.repeat(5000) }), { code: 'invalid' });
});

test('one provider request opens one question, classified by triage', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  const first = ask(dir, { credential: a.token, items: ITEMS, channel: 'claude-hook', providerRequest: { tool_use_id: 'toolu_1' } });
  const again = ask(dir, { credential: a.token, items: ITEMS, channel: 'claude-hook', providerRequest: { tool_use_id: 'toolu_1' } });
  assert.equal(again.id, first.id);
  assert.equal(again.duplicate, true);
  assert.equal(first.class, 'decision');
  const disguised = ask(dir, { credential: a.token, items: [{ question: 'Quick clarification: may I force-push the branch?' }], declared: 'clarification' });
  assert.equal(disguised.class, 'permission');
  assert.equal(disguised.authority, 'operator');
});

test('restart, duplicates and races accept one decision per question revision', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  const q = ask(dir, { credential: a.token, items: ITEMS });
  propose(dir, q.id, proposal(q.id));
  morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'yaml' }, expectedRevision: 0 });
  assert.throws(() => morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'json' }, expectedRevision: 0 }), { code: 'decided' });
  assert.throws(() => morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'json' }, expectedRevision: 1 }), { code: 'stale' });
  const decisions = load(dir).state.questions[q.id];
  assert.equal(decisions.decision.answers[ITEMS[0].question], 'yaml');
  assert.equal(readFileSync(join(dir, JOURNAL), 'utf8').split('\n').filter((l) => l.includes('question.decided')).length, 1);
});

test('Morse never decides an operator question, or one handed to the operator', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  const permission = ask(dir, { credential: a.token, items: [{ question: 'Can I run orbit update?' }] });
  assert.throws(() => morseDecide(dir, { qid: permission.id, answers: { 'Can I run orbit update?': 'yes' }, expectedRevision: 0 }), { code: 'authority' });
  const q = ask(dir, { credential: a.token, items: ITEMS });
  escalate(dir, q.id, 'the model was unsure');
  assert.throws(() => morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'yaml' }, expectedRevision: 0 }), { code: 'authority' });
  decide(dir, { qid: q.id, by: 'operator', answers: { [ITEMS[0].question]: 'json' } });
  assert.equal(load(dir).state.questions[q.id].decision.by, 'operator');
});

test('the operator supersedes an unapplied answer, and corrects an applied one as a new revision', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  const q = ask(dir, { credential: a.token, items: ITEMS });
  morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'yaml' }, expectedRevision: 0 });
  recordReceipt(dir, q.id, 0, 'delivered', 'cli');
  const over = decide(dir, { qid: q.id, by: 'operator', answers: { [ITEMS[0].question]: 'json' } });
  assert.deepEqual(over, { revision: 1, superseded: true, corrected: false });
  assert.throws(() => recordReceipt(dir, q.id, 0, 'applied', 'cli'), { code: 'stale' }, 'the superseded answer cannot resolve the question');
  recordReceipt(dir, q.id, 1, 'applied', 'cli', { evidence: 'printed to the asking command' });
  let entry = load(dir).state.questions[q.id];
  assert.equal(entry.state, 'resolved');
  const corrected = decide(dir, { qid: q.id, by: 'operator', answers: { [ITEMS[0].question]: 'yaml' } });
  assert.deepEqual(corrected, { revision: 2, superseded: false, corrected: true });
  entry = load(dir).state.questions[q.id];
  assert.equal(entry.state, 'decided');
  assert.equal(entry.corrections.length, 1);
  assert.equal(entry.corrections[0].from.answers[ITEMS[0].question], 'json');
});

test('a question answered while still undelivered is not resolved; failure and uncertainty are kept', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  const q = ask(dir, { credential: a.token, items: ITEMS });
  morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'yaml' }, expectedRevision: 0 });
  let entry = load(dir).state.questions[q.id];
  assert.deepEqual([entry.state, entry.delivery], ['decided', 'pending']);
  recordReceipt(dir, q.id, 0, 'uncertain', 'codex-app-server', { reason: 'disconnected before the reply was acknowledged' });
  entry = load(dir).state.questions[q.id];
  assert.deepEqual([entry.state, entry.delivery], ['decided', 'uncertain']);
});

test('a changed plan revises the question and drops its unapplied answer; a cleared request closes it as stale', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  const q = ask(dir, { credential: a.token, items: ITEMS, validity: { plan_revision: 3 } });
  morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'yaml' }, expectedRevision: 0 });
  revise(dir, q.id, { validity: { plan_revision: 4 }, reason: 'plan moved' });
  const entry = load(dir).state.questions[q.id];
  assert.deepEqual([entry.revision, entry.state, entry.decision], [1, 'open', null]);
  revise(dir, q.id, { stale: true, reason: 'serverRequest/resolved before an answer' });
  assert.equal(load(dir).state.questions[q.id].state, 'stale');
});

test('only its asker cancels a question; the operator closes one', (t) => {
  const dir = folder(t);
  const a = worker(dir, 'a'), b = worker(dir, 'b');
  const q = ask(dir, { credential: a.token, items: ITEMS });
  assert.throws(() => close(dir, q.id, { by: 'session', credential: b.token, reason: 'x' }), { code: 'not-yours' });
  close(dir, q.id, { by: 'session', credential: a.token, reason: 'worked it out' });
  assert.equal(load(dir).state.questions[q.id].state, 'cancelled');
});

test('an action intent is recorded once per key, and recovery finds intents with no outcome', (t) => {
  const dir = folder(t);
  const first = intend(dir, { kind: 'reply', target: 'q-1', key: 'reply:q-1:0' });
  const again = intend(dir, { kind: 'reply', target: 'q-1', key: 'reply:q-1:0' });
  assert.equal(again.id, first.id);
  assert.ok(again.existing);
  assert.deepEqual(unsettled(load(dir).state).map((a) => a.id), [first.id]);
  complete(dir, first.id, 'uncertain', { at: 'x' });
  assert.equal(unsettled(load(dir).state).length, 1);
  complete(dir, first.id, 'applied', { at: 'y' });
  assert.equal(unsettled(load(dir).state).length, 0);
  assert.throws(() => complete(dir, first.id, 'failed', {}), { code: 'settled' });
});

test('a torn last record is cut back on the next append; a corrupt middle record or an unknown version is an error', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  appendFileSync(join(dir, JOURNAL), '{"v":1,"seq":2,"type":"session.ret');
  assert.equal(load(dir).torn !== null, true);
  ask(dir, { credential: a.token, items: ITEMS });
  const lines = readFileSync(join(dir, JOURNAL), 'utf8').trim().split('\n');
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[1]).seq, 2);

  const bad = folder(t);
  worker(bad);
  appendFileSync(join(bad, JOURNAL), 'not json\n');
  assert.throws(() => worker(bad, 'x'), { code: 'corrupt' }, 'a finished line that is not a record is never cut away');
});

test('a transaction is one line: a torn batch is dropped whole, never half-applied', (t) => {
  const dir = folder(t);
  const a = worker(dir);
  const q = ask(dir, { credential: a.token, items: ITEMS });
  morseDecide(dir, { qid: q.id, answers: { [ITEMS[0].question]: 'yaml' }, expectedRevision: 0 });
  recordReceipt(dir, q.id, 0, 'applied', 'cli');
  decide(dir, { qid: q.id, by: 'operator', answers: { [ITEMS[0].question]: 'json' } });   // a correction: two records in one batch line
  const lines = readFileSync(join(dir, JOURNAL), 'utf8').trim().split('\n');
  const batch = JSON.parse(lines.at(-1));
  assert.deepEqual([batch.type, batch.records.map((r) => r.type)], ['batch', ['question.corrected', 'question.decided']]);
  writeFileSync(join(dir, JOURNAL), `${lines.slice(0, -1).join('\n')}\n${lines.at(-1).slice(0, 80)}`);   // killed mid-write
  const entry = load(dir).state.questions[q.id];
  assert.deepEqual([entry.state, entry.corrections.length, entry.decision.by], ['resolved', 0, 'morse'], 'neither half of the torn batch applied');
});

test('past its size the journal folds into a checkpoint, and a crash between the two writes loses nothing', (t) => {
  const dir = folder(t);
  const before = process.env.ORBIT_MORSE_COMPACT_BYTES;
  process.env.ORBIT_MORSE_COMPACT_BYTES = '3000';
  t.after(() => { if (before === undefined) delete process.env.ORBIT_MORSE_COMPACT_BYTES; else process.env.ORBIT_MORSE_COMPACT_BYTES = before; });
  const a = worker(dir);
  const ids = [];
  for (let i = 0; i < 12; i++) ids.push(ask(dir, { credential: a.token, items: [{ question: `Question ${i}?` }] }).id);
  assert.ok(existsSync(join(dir, CHECKPOINT)), 'a checkpoint was written');
  const { state } = load(dir);
  assert.deepEqual(Object.keys(state.questions).sort(), [...ids].sort(), 'every question survives the fold');
  assert.equal(authenticate(state, a.token).id, a.ref.id, 'so does the enrollment');
  assert.ok(readFileSync(join(dir, JOURNAL), 'utf8').length < 3000 * 2, 'the journal started again');

  // A crash after the checkpoint was written and before the journal was cut: the folded records are still there.
  delete process.env.ORBIT_MORSE_COMPACT_BYTES;
  const crashed = folder(t);
  const w = worker(crashed);
  const q = ask(crashed, { credential: w.token, items: ITEMS });
  transact(crashed, (s, emit) => emit('question.attempted', { id: q.id }));
  const full = load(crashed).state;
  writeFileSync(join(crashed, CHECKPOINT), JSON.stringify({ v: 1, seq: full.seq, state: full }));
  const replay = load(crashed).state;
  assert.deepEqual([replay.seq, replay.questions[q.id].attempts], [full.seq, 1], 'records at or below the checkpoint are skipped, never applied twice');
  ask(crashed, { credential: w.token, items: [{ question: 'After the crash?' }] });
  assert.equal(Object.keys(load(crashed).state.questions).length, 2, 'and appends carry on from it');
});

test('unreadable state is an error, never an empty queue', (t) => {
  const dir = folder(t);
  writeFileSync(join(dir, JOURNAL), 'garbage\n{"v":1,"seq":1,"at":"2026-11-15T00:00:00.000Z","type":"host.started","data":{"generation":1,"pid":1}}\n');
  assert.throws(() => load(dir), { code: 'corrupt' });
  assert.throws(() => transact(dir, (s, emit) => emit('host.stopped', { generation: 1, reason: 'x' })), { code: 'corrupt' });
  const read = readState(dir);
  assert.equal(read.state, null);
  assert.match(read.error, /not a record/);
  const newer = folder(t);
  writeFileSync(join(newer, JOURNAL), '{"v":99,"seq":1,"at":"2026-11-15T00:00:00.000Z","type":"host.started","data":{}}\n');
  assert.throws(() => load(newer), { code: 'version' });
  assert.deepEqual(readState(folder(t)), { state: null, error: null }, 'no journal yet is no state, not an error');
});
