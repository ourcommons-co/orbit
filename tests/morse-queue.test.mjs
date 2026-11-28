// The operator's conversation queue (lib/morse/discussion.mjs, EN-MWLH4B6G3RWH; docs/MORSE.md, "Conversation and
// standing guidance"): a busy Morse queues a message instead of refusing it, questions always go first, a reserve of
// turns is kept for them, and the host (or an open panel with no host) drains the queue one message at a time. The model
// is a fixture: no reasoning call runs here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { main as runMain } from '../ops/morse.mjs';
import { drainWhileOpen } from '../ops/morse_panel.mjs';
import { ask, enroll } from '../lib/morse/broker.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { startHost, tick } from '../lib/morse/host.mjs';
import { load, prune, transact, JOURNAL } from '../lib/morse/store.mjs';
import { finishTurn, reserveTurn } from '../lib/morse/turns.mjs';
import { addNote } from '../lib/morse/guidance.mjs';
import { attachments, cancelQueued, createDiscussion, discuss, drainConversation, queuedMessages, readDiscussion } from '../lib/morse/discussion.mjs';
import { MAX_QUEUED_PER_DISCUSSION } from '../lib/morse/contracts.mjs';

const PROJECT = '/work/project';
const ITEMS = [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }];
const T0 = Date.parse('2026-11-18T10:00:00Z');

function folder(t, prefix = 'morse-queue-') {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const grantTo = (dir, limits = {}) => transact(dir, (_s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: PROJECT, limits }) }), { now: new Date(T0 - 60_000) });
const reply = (text) => ({ code: 0, stdout: JSON.stringify({ total_cost_usd: 0.01, usage: { input_tokens: 10 }, structured_output: { reply: text, summary: `summary of ${text}` } }) });
/** A fixture model that records each message it is asked about, in order. */
function model(calls = []) {
  const invoke = async ({ prompt }) => { const m = JSON.parse(prompt.split('\nOPERATOR MESSAGE\n')[1].split('\n')[0]); calls.push(m); return reply(`reply to ${m}`); };
  return { invoke, calls };
}
/** A turn running now, as a question's reasoning would hold the slot. */
const busy = (dir, now = new Date(T0)) => reserveTurn(dir, { purpose: 'question', now });
const clock = (ms) => { let t = ms; const now = () => new Date(t); now.advance = (d) => { t += d; }; return now; };

test('a busy Morse queues the message instead of refusing it', async (t) => {
  const dir = folder(t);
  grantTo(dir);
  const id = createDiscussion(dir, 'Parser'), now = clock(T0);
  const turn = busy(dir, now());
  const file = join(dir, 'notes.txt');
  writeFileSync(file, 'parser notes');
  const { invoke, calls } = model();

  const r = await discuss(dir, id, 'Which parser did we choose?', { invoke, attached: attachments([file]), now });
  assert.equal(r.queued, true, 'acknowledged as queued, not refused');
  assert.equal(r.position, 1);
  assert.match(r.reason, /considering another request/);
  assert.deepEqual(calls, [], 'no model call while the slot is taken');
  const entry = load(dir).state.conversations[r.id];
  assert.equal(entry.state, 'queued');
  assert.equal(entry.discussion, id);
  assert.equal(entry.text, 'Which parser did we choose?');
  assert.deepEqual(entry.attachments.map((a) => Object.keys(a).sort()), [['path', 'sha256']], "the attachment's hash, not its text");
  const record = readFileSync(join(dir, JOURNAL), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).find((x) => x.type === 'conversation.queued');
  assert.equal(record.data.attachments[0].sha256, attachments([file])[0].sha256);
  assert.equal(readDiscussion(dir, id).turns.at(-1).state, 'queued');
  const activity = load(dir).state.activity.find((e) => e.type === 'conversation.queued');
  assert.deepEqual(Object.keys(activity.data).sort(), ['discussion', 'id'], 'the text stays out of the activity trail');

  // The cap: five waiting messages a discussion, each at most 6,000 characters; a sixth is refused, naming the limit.
  const ids = [r.id];
  for (let i = 2; i <= MAX_QUEUED_PER_DISCUSSION; i++) ids.push((await discuss(dir, id, `message ${i}`, { invoke, now })).id);
  assert.equal(load(dir).state.conversations[ids.at(-1)].state, 'queued');
  await assert.rejects(discuss(dir, id, 'a sixth', { invoke, now }), /already holds 5 queued messages/);
  await assert.rejects(discuss(dir, id, 'x'.repeat(6001), { invoke, now }), /1–6,000 characters/);
  assert.equal(queuedMessages(load(dir).state).length, 5, 'a refused message records nothing');
  const other = createDiscussion(dir, 'Other');
  assert.equal((await discuss(dir, other, 'another discussion has its own five', { invoke, now })).position, 6);

  // The queue is in the journal: a fresh read (a restart) finds it, and compaction keeps a waiting message.
  assert.deepEqual(queuedMessages(load(dir).state).map((c) => c.id), [...ids, queuedMessages(load(dir).state).at(-1).id]);
  const later = prune(load(dir).state, T0 + 10 * 86_400_000);
  assert.equal(queuedMessages(later).length, 6, 'a queued message is never pruned');

  // Cancel: a waiting message is withdrawn, twice is refused, and the CLI cancels one too.
  assert.deepEqual(cancelQueued(dir, ids[1]), { id: ids[1], discussion: id });
  assert.equal(load(dir).state.conversations[ids[1]].state, 'cancelled');
  assert.equal(readDiscussion(dir, id).turns.find((x) => x.id === ids[1]).state, 'cancelled');
  assert.throws(() => cancelQueued(dir, ids[1]), /already cancelled/);
  assert.throws(() => cancelQueued(dir, 'conversation-unknown'), /no queued message/);

  // A started message cannot be cancelled: its reply is on the way.
  finishTurn(dir, turn, { usd: 0.01, now: now() });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const draining = drainConversation(dir, { invoke: async (a) => { await held; return invoke(a); }, live: false, now });
  for (let i = 0; i < 50 && load(dir).state.conversations[ids[0]].state !== 'started'; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(load(dir).state.conversations[ids[0]].state, 'started');
  assert.throws(() => cancelQueued(dir, ids[0]), /already started; its reply will arrive in the discussion/);
  release();
  assert.equal((await draining).outcome, 'conversation-replied');
  assert.equal(load(dir).state.conversations[ids[0]].state, 'replied');
  assert.deepEqual(calls, ['Which parser did we choose?']);
  assert.match(readDiscussion(dir, id).turns.find((x) => x.id === `${ids[0]}-reply`).text, /reply to Which parser/);
});

test('a question that arrives later still runs before the queued conversation', async (t) => {
  const dir = folder(t);
  grantTo(dir);
  const w = enroll(dir, { project: PROJECT, provider: 'claude', native: 'w1', mode: 'headless', task: 'T-AAAA' });
  const { generation } = startHost(dir, { pid: process.pid });
  const id = createDiscussion(dir, 'Parser'), now = clock(T0);
  const order = [];
  const { invoke } = model();
  const converse = (c) => drainConversation(dir, { ...c, invoke: async (a) => { order.push('conversation'); return invoke(a); }, live: true });
  const reasonFn = async ({ entry, grant }) => {
    order.push(`question ${entry.question.items[0].question}`);
    return { usd: 0.01, error: null, proposal: { v: 1, question: entry.question.id, question_revision: entry.revision, action: 'answer', answers: { [entry.question.items[0].question]: 'yaml' }, rationale: 'the task names yaml', evidence: ['backlog'], alternatives: ['json'], grant_revision: grant.revision, source: 'model' } };
  };

  // The message queues behind a running turn; then two questions arrive while it waits.
  const turn = busy(dir, now());
  const m = await discuss(dir, id, 'What is left?', { invoke, live: true, now });
  assert.equal(m.queued, true);
  finishTurn(dir, turn, { usd: 0.01, now: now() });
  ask(dir, { credential: w.token, items: ITEMS });
  ask(dir, { credential: w.token, items: [{ question: 'Which logger should the importer use?', options: [{ label: 'pino' }, { label: 'console' }] }] });

  // One reasoning turn per tick: the first question runs; the second still waits for a turn, so the message waits.
  const first = await tick(dir, { generation, project: PROJECT, stage: 'answer', reasonFn, converse, taskOf: (x) => ({ id: x, status: 'IN_PROGRESS' }), now });
  assert.equal(order.length, 1);
  assert.match(order[0], /^question /);
  const waited = first.handled.find((h) => h.outcome === 'conversation-waiting');
  assert.ok(waited, 'the message waits while a question can take a turn');
  assert.match(waited.reason, /question goes first/);
  // The next tick takes the second question, then the message.
  const second = await tick(dir, { generation, project: PROJECT, stage: 'answer', reasonFn, converse, taskOf: (x) => ({ id: x, status: 'IN_PROGRESS' }), now });
  assert.deepEqual(order.slice(1), [order[1], 'conversation']);
  assert.match(order[1], /^question /);
  assert.ok(second.handled.some((h) => h.outcome === 'conversation-replied'));

  // A conversation turn never preempts a running question turn: it waits for the slot.
  const q2 = busy(dir, now());
  const held = await discuss(dir, id, 'Anything else?', { invoke, live: true, now });
  assert.equal(held.queued, true);
  assert.equal(load(dir).state.turns[q2].state, 'running', 'the question turn is untouched');
  finishTurn(dir, q2, { usd: 0.01, now: now() });
  cancelQueued(dir, held.id);
});

test('the reserve keeps reasoning turns for questions', async (t) => {
  const dir = folder(t);
  grantTo(dir, { reasoning_turns_per_hour: 8 });
  const id = createDiscussion(dir, 'Budget'), now = clock(T0);
  const { invoke, calls } = model();
  const spend = () => finishTurn(dir, reserveTurn(dir, { purpose: 'question', now: now() }), { usd: 0.01, now: now() });
  spend(); now.advance(60_000); spend(); now.advance(60_000); spend();   // 3 of 8 used: one more leaves 4, under the reserve of 5
  const r = await discuss(dir, id, 'How much budget is left?', { invoke, reserve: 5, now });
  assert.equal(r.queued, true, 'the direct path keeps the reserve too');
  assert.match(r.reason, /5 of this hour's 8 reasoning turns are left, and 5 are kept for workers' questions/);
  assert.equal(r.resumes, new Date(T0 + 3_600_000).toISOString(), 'it says when the oldest turn ages out');
  assert.equal((await drainConversation(dir, { invoke, reserve: 5, live: false, now })).outcome, 'conversation-waiting');
  // A smaller reserve lets it run; so does the hour moving on.
  now.advance(3_600_000 - 120_000);
  assert.equal((await drainConversation(dir, { invoke, reserve: 5, live: false, now })).outcome, 'conversation-replied');
  assert.deepEqual(calls, ['How much budget is left?']);
});

test('the host drains one queued message per tick after questions', async (t) => {
  const dir = folder(t);
  grantTo(dir);
  const { generation } = startHost(dir, { pid: process.pid });
  const a = createDiscussion(dir, 'A'), b = createDiscussion(dir, 'B'), now = clock(T0);
  const { invoke, calls } = model();
  const converse = (c) => drainConversation(dir, { ...c, invoke, live: true });
  const turn = busy(dir, now());
  const m1 = await discuss(dir, a, 'first in A', { invoke, live: true, now });
  const m2 = await discuss(dir, b, 'second, in B', { invoke, live: true, now });
  const m3 = await discuss(dir, a, 'third, in A', { invoke, live: true, now });
  assert.deepEqual([m1.position, m2.position, m3.position], [1, 2, 3]);
  finishTurn(dir, turn, { usd: 0.01, now: now() });

  // FIFO across discussions, one message a tick.
  for (const [n, expected] of [[1, 'first in A'], [2, 'second, in B'], [3, 'third, in A']]) {
    const r = await tick(dir, { generation, project: PROJECT, stage: 'answer', reasonFn: async () => { throw new Error('no question waits'); }, converse, now });
    assert.deepEqual(r.handled.map((h) => h.outcome), ['conversation-replied'], `tick ${n} runs one message`);
    assert.equal(calls.at(-1), expected);
  }
  assert.equal(calls.length, 3);
  assert.equal(readDiscussion(dir, a).turns.filter((x) => x.speaker === 'morse').length, 2, "A's two replies");
  assert.equal(readDiscussion(dir, b).turns.at(-1).text, 'reply to second, in B');
  assert.equal((await tick(dir, { generation, project: PROJECT, stage: 'answer', converse, now })).handled.length, 0, 'an empty queue reports nothing');

  // Guidance that changed while a message waited: it runs against the current snapshot and its reply says so.
  const t2 = busy(dir, now());
  const m4 = await discuss(dir, a, 'what does the guidance say?', { invoke, live: true, now });
  addNote(dir, { text: 'Prefer yaml for configuration', task: null, until: 'never', replaces: [] });
  finishTurn(dir, t2, { usd: 0.01, now: now() });
  const r = await tick(dir, { generation, project: PROJECT, stage: 'answer', converse, now });
  assert.match(r.handled[0].reason, /changed while it waited/);
  assert.equal(readDiscussion(dir, a).turns.find((x) => x.id === `${m4.id}-reply`).context_changed, true);
  assert.match(calls.at(-1), /guidance/);

  // A message left started by a process that ended is settled, and the queue moves on.
  const t3 = busy(dir, now());
  const m5 = await discuss(dir, b, 'stranded', { invoke, live: true, now });
  finishTurn(dir, t3, { usd: 0.01, now: now() });
  transact(dir, (s, emit) => { const turn = `turn-stranded`; emit('turn.started', { id: turn, purpose: 'conversation', question: null, artifact: b, generation: null, configuration: null, grant_revision: s.grant.revision, deadline: new Date(+now() - 1).toISOString() }); emit('conversation.started', { id: m5.id, turn }); }, { now: now() });
  await drainConversation(dir, { invoke, live: false, now });
  assert.equal(load(dir).state.conversations[m5.id].state, 'failed');
});

test('an open panel drains the queue while no host runs, and closing it leaves the rest', async (t) => {
  const dir = folder(t);
  grantTo(dir);
  const id = createDiscussion(dir, 'Panel');
  const { invoke, calls } = model();
  const turn = busy(dir, new Date());
  const m = await discuss(dir, id, 'drained by the panel', { invoke });
  finishTurn(dir, turn, { usd: 0.01 });
  const wait = async (ok) => { for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); };

  // With a host live the panel leaves the queue to it.
  let stop = drainWhileOpen({ dir }, { every: 5, live: () => true, drain: (d, o) => drainConversation(d, { ...o, invoke }) });
  await new Promise((r) => setTimeout(r, 60));
  stop();
  assert.equal(load(dir).state.conversations[m.id].state, 'queued');

  stop = drainWhileOpen({ dir }, { every: 5, live: () => false, drain: (d, o) => drainConversation(d, { ...o, invoke }) });
  await wait(() => load(dir).state.conversations[m.id].state === 'replied');
  stop();
  assert.equal(load(dir).state.conversations[m.id].state, 'replied');
  assert.deepEqual(calls, ['drained by the panel']);

  // Closed: a message queued now waits for the host or the next panel.
  const t2 = busy(dir, new Date());
  const left = await discuss(dir, id, 'left for later', { invoke });
  finishTurn(dir, t2, { usd: 0.01 });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(load(dir).state.conversations[left.id].state, 'queued');
});

test('orbit morse status --json lists the queue and orbit morse chat cancel withdraws a message', async (t) => {
  const base = folder(t, 'morse-queue-cli-');
  const repo = join(base, 'repo'), dir = join(repo, '.orbit', 'morse');
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true } }));
  const env = { ...withoutOrbitEnv(), HOME: base };
  grantTo(dir);
  const id = createDiscussion(dir, 'CLI');
  const turn = busy(dir, new Date());
  const m = await discuss(dir, id, 'secret operator text', { invoke: model().invoke });
  finishTurn(dir, turn, { usd: 0.01 });

  let out = '';
  assert.equal(await runMain(['status', '--json'], env, { cwd: repo, write: (s) => { out += s; } }), 0);
  const [row] = JSON.parse(out).conversation;
  assert.deepEqual(Object.keys(row).sort(), ['age_s', 'discussion', 'id', 'position']);
  assert.deepEqual([row.id, row.discussion, row.position], [m.id, id, 1]);
  assert.doesNotMatch(out, /secret operator text/, 'no text without --details');
  out = '';
  assert.equal(await runMain(['status', '--json', '--details'], env, { cwd: repo, write: (s) => { out += s; } }), 0);
  assert.equal(JSON.parse(out).conversation[0].text, 'secret operator text');

  out = '';
  assert.equal(await runMain(['chat', 'cancel', m.id], env, { cwd: repo, tty: true, write: (s) => { out += s; } }), 0);
  assert.match(out, /cancelled; nothing was sent to Morse/);
  assert.equal(load(dir).state.conversations[m.id].state, 'cancelled');
  assert.equal(await runMain(['chat', 'cancel', m.id], env, { cwd: repo, tty: true, write: () => {} }), 1, 'a second cancel fails, naming why');
});
