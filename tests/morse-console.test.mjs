// The Morse console (ops/morse_console.mjs, `orbit morse console`; EN-MWLHOZK9WX26): driven over a pseudo-terminal
// with a fixture journal and a fixture model (a `claude` on PATH that answers at once). Talk is advice and writes only
// conversation records; answer and guidance each write one record, after their review; opening, esc and closing
// write nothing. Every block of text says who wrote it, and talk is never turned into an answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { ptyRunFixture } from './helpers/pty-run.mjs';
import { ask, decide, enroll, propose, send } from '../lib/morse/broker.mjs';
import { startHost } from '../lib/morse/host.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { load, transact, JOURNAL } from '../lib/morse/store.mjs';
import { addNote, guidanceFor } from '../lib/morse/guidance.mjs';
import { createDiscussion, discuss, readDiscussion } from '../lib/morse/discussion.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { runConsole } from '../ops/morse_console.mjs';
import { AUTHORS, consoleHeader, consolePane, decisionsRead, doingPanel, grantPane, morseModel, namesQuestion, scrollAnchor, streamItems, streamLayout, streamWindow } from '../ops/morse_home.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ITEMS = [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }];
const REPLY = 'The importer fixtures are all yaml; prefer yaml for importer fixtures.';
const strip = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
// Every frame starts with the cursor home, after a clear or not.
const frames = (s) => s.split('\x1b[H');
const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner)';
const ESC = '\\u001b', ENTER = '\\r', DOWN = '\\u001b[B';

/** A Morse-enabled repository with a grant, one worker, and one question Morse has a suggestion for; a fixture model on PATH. */
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-console-')));
  const pty = ptyRunFixture(base);
  const consoles = [];
  t.after(async () => { for (const c of consoles) await c.close(); pty.cleanup(); });
  const repo = join(base, 'repo'), dir = join(repo, '.orbit', 'morse'), bin = join(base, 'bin');
  mkdirSync(join(repo, '.orbit'), { recursive: true }); mkdirSync(bin);
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true } }));
  transact(dir, (_s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: repo }) }));
  const runId = 'fixture-run', runDir = join(repo, '.orbit', 'dispatch', runId), procs = join(base, 'processes.json');
  const processes = [{ pid: 101, args: `node dispatch_headless.mjs monitor ${runDir}`, cwd: repo }];
  writeFileSync(procs, JSON.stringify(processes));
  const w = enroll(dir, { project: repo, provider: 'codex', native: '0000-w', run: runId, mode: 'exec', task: 'T-AAAA' });
  const q = ask(dir, { credential: w.token, items: ITEMS, blocked: 'the importer' });
  propose(dir, q.id, { v: 1, question: q.id, question_revision: 0, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'fixtures are yaml', evidence: [], alternatives: [], grant_revision: 1, source: 'model' });
  // The fixture model: any prompt gets the same structured reply, at once.
  writeFileSync(join(bin, 'claude'), `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${JSON.stringify({ total_cost_usd: 0.01, usage: {}, structured_output: { reply: REPLY, summary: 'parser talk' } })}'\n`);
  chmodSync(join(bin, 'claude'), 0o755);
  const env = pty.env({ HOME: base, OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(base, 'claude-sessions'), PATH: `${bin}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin`, TERM: 'xterm-256color', MORSE_PTY_COLS: '100', MORSE_PTY_ROWS: '40' });
  /**
   * Run the console through `steps`; { status, missed, output, last } where last is the final console screen, plain.
   * `wrap` is a zsh script that runs it as "$@".
   */
  const run = (steps, args = ['console'], { wrap = null } = {}) => {
    const r = spawnExited('python3', [join(ROOT, 'tests/helpers/morse-console-pty.py'), JSON.stringify(steps), ...(wrap ? ['zsh', '-f', '-c', wrap, 'wrap'] : []), process.execPath, join(ROOT, 'ops/morse.mjs'), ...args], { cwd: repo, env, encoding: 'utf8', timeout: 120_000 });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    const screens = frames(out.output).map(strip).filter((s) => /NEEDS YOU/.test(s));
    return { ...out, last: screens.at(-1) ?? '', all: strip(out.output) };
  };
  return { repo, dir, env, procs, processes, q, run, consoles, journal: () => readFileSync(join(dir, JOURNAL), 'utf8') };
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const records = (text) => text.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).flatMap((r) => (r.type === 'batch' ? r.records : [r]));
const after = (before, now) => records(now).slice(records(before).length);

/** The console in this process over PassThrough streams, once it has drawn: keys(...) types, last() is the newest screen, plain. */
async function inProcess(p, { columns = 100, rows = 40, env = {}, now } = {}) {
  const input = new PassThrough(), output = new PassThrough();
  input.isTTY = output.isTTY = true;
  input.setRawMode = () => {};
  output.columns = columns; output.rows = rows;
  let screen = '';
  output.on('data', chunk => { screen += String(chunk); });
  const closed = runConsole({ main: p.repo, dir: p.dir }, { env: { ...p.env, ...env }, input, output, ...(now ? { now } : {}) });
  const settle = () => new Promise(r => setImmediate(r));
  for (const end = Date.now() + 10_000; !screen.includes('\x1b[H') && Date.now() < end;) await wait(10);
  const c = {
    async keys(...keys) { for (const k of keys) { input.write(k); await settle(); } },
    last: () => strip(frames(screen).at(-1)),
    raw: () => screen, closed,
    async close() { input.write('\x03'); await closed; },
  };
  p.consoles.push(c);
  return c;
}
const sessionOf = (p, provider) => Object.values(load(p.dir).state.sessions).find((s) => s.ref.provider === provider).ref;

test('each panel and console open checks sessions before displaying them', (t) => {
  const p = project(t);
  const session = { project: p.repo, provider: 'claude', mode: 'interactive', worktree: p.repo };
  enroll(p.dir, { ...session, native: 'unidentified', task: 'T-UNKNOWN' });
  writeFileSync(p.procs, JSON.stringify([...p.processes, { pid: 102, args: 'claude', cwd: p.repo }]));
  for (const args of [[], ['panel'], ['console']]) {
    const stale = enroll(p.dir, { ...session, native: 'gone', task: 'T-GONE', worktree: join(p.repo, 'removed') });
    const consoleView = args[0] === 'console';
    const steps = consoleView
      ? [{ wait: '1 live · 1 unverified', send: 's' }, { wait: 'enrolled · process unverified', send: ESC }, { wait: 'NEEDS YOU', send: 'q' }]
      : [{ wait: 'Close panel', send: '5' + ENTER }, { wait: 'process unverified', send: ENTER }, { wait: 'Close panel', send: ESC }];
    const result = p.run(steps, args);
    assert.equal(result.missed, null, result.all.slice(-2000));
    assert.equal(result.status, 0);
    assert.doesNotMatch(result.all, /T-GONE/);
    assert.match(result.all, /live at last check/i);
    assert.equal(load(p.dir).state.sessions[stale.ref.incarnation].status, 'retired');
  }

  writeFileSync(p.procs, 'invalid');
  const before = p.journal();
  const result = p.run([{ wait: 'Session check unavailable', send: 'q' }]);
  assert.equal(result.missed, null, result.all.slice(-2000));
  assert.equal(p.journal(), before);
});

test('opening the panel refreshes a pending answer whose guidance expired', (t) => {
  const p = project(t);
  const past = new Date(Date.now() - 120_000);
  addNote(p.dir, { text: 'Prefer yaml', until: new Date(+past + 60_000).toISOString(), now: past });
  const { generation } = startHost(p.dir);
  decide(p.dir, { qid: p.q.id, by: 'morse', generation, expectedRevision: 0, answers: { [ITEMS[0].question]: 'yaml' }, now: past });
  assert.ok(load(p.dir).state.questions[p.q.id].decision);
  const panel = p.run([{ wait: 'Close panel', send: ESC }], []);
  assert.equal(panel.missed, null, panel.all);
  assert.equal(load(p.dir).state.questions[p.q.id].decision, null);
});

test('returning focus to an open console refreshes its sessions and preserves the draft', async (t) => {
  const p = project(t);
  const c = await inProcess(p);
  try {
    assert.match(c.last(), /1 live · 0 unverified/);
    await c.keys('t', 'draft');
    writeFileSync(p.procs, '[]');
    await c.keys('\x1b[O');
    assert.equal(Object.values(load(p.dir).state.sessions)[0].status, 'active', 'losing focus leaves the session alone');
    await c.keys('\x1b[I');
    assert.equal(Object.values(load(p.dir).state.sessions)[0].status, 'retired');
    assert.match(c.last(), /0 enrolled|0 live · 0 unverified/);
    assert.match(c.last(), /› draft/);
  } finally { await c.close(); }
});

test('the console writes only through a reviewed lane', async (t) => {
  const p = project(t);

  // Opening and closing: esc, and q, write nothing at all.
  let before = p.journal();
  for (const key of [ESC, 'q']) {
    const r = p.run([{ wait: 'NEEDS YOU', send: key, pause: 0.6 }]);
    assert.equal(r.status, 0, r.output);
    assert.equal(r.missed, null);
  }
  assert.equal(p.journal(), before, 'opening and closing the console wrote nothing');

  // Read-only views and the overlays, each left with esc; n only clears the stream until the next message.
  const views = p.run([{ wait: 'NEEDS YOU', send: 's' }, { wait: 'TIMELINE', send: ESC, pause: 0.6 }, { wait: 'NEEDS YOU', send: 'a' }, { wait: 'the last 500 kept', send: ESC, pause: 0.6 },
    { wait: 'NEEDS YOU', send: 'v' }, { wait: 'MESSAGES', send: ESC, pause: 0.6 }, { wait: 'NEEDS YOU', send: 'p' }, { wait: 'what Morse may do in this project', send: ESC, pause: 0.6 },
    { wait: 'NEEDS YOU', send: '?' }, { wait: 'toggles this panel from any view', send: ESC, pause: 0.6 }, { wait: 'NEEDS YOU', send: 'w' }, { wait: 'WHAT MORSE IS DOING', send: ESC, pause: 0.6 },
    { wait: 'NEEDS YOU', send: 'n' }, { wait: 'A new discussion', send: ESC, pause: 0.6 }]);
  assert.equal(views.missed, null, views.all.slice(-2000));
  assert.equal(p.journal(), before, 'the read-only views, the overlays and n wrote nothing');

  // Talk: a message and its reply are conversation records, never a decision, a note or a grant.
  before = p.journal();
  const talk = p.run([{ wait: 'NEEDS YOU', send: 't' }, { wait: 'enter send', send: `which parser fits?${ENTER}` }, { wait: ' · advice · ', send: ESC, pause: 0.6 }]);
  assert.equal(talk.missed, null, talk.all.slice(-2000));
  const talked = after(before, p.journal()).map((r) => r.type);
  assert.ok(talked.length > 0 && talked.every((type) => /^(conversation|turn|discussion)\./.test(type)), `talk wrote only conversation records: ${talked}`);
  assert.equal(load(p.dir).state.questions[p.q.id].decision, null, 'the question is still undecided');
  assert.deepEqual(load(p.dir).state.guidance, {});

  // Answer: enter opens the pick with Morse's suggestion; leaving at the review writes nothing; saving writes one decision.
  before = p.journal();
  const left = p.run([{ wait: 'NEEDS YOU', send: ENTER }, { wait: '↩ Morse suggestion', send: ENTER }, { wait: 'REVIEW · this saves a decision', send: ESC, pause: 0.7 },
    { wait: '↑↓ choose', send: ESC, pause: 0.7 }, { wait: 'Left waiting', send: ESC, pause: 0.7 }]);
  assert.equal(left.missed, null, left.all.slice(-2000));
  assert.equal(p.journal(), before, 'leaving it waiting at the review wrote nothing');
  const saved = p.run([{ wait: 'NEEDS YOU', send: ENTER }, { wait: '↩ Morse suggestion', send: ENTER }, { wait: 'REVIEW · this saves a decision', send: ENTER },
    { wait: 'Saved. It goes to', send: ESC, pause: 0.7 }]);
  assert.equal(saved.missed, null, saved.all.slice(-2000));
  const answered = after(before, p.journal());
  assert.deepEqual(answered.map((r) => r.type), ['question.decided'], 'one decision, after its review');
  assert.equal(answered[0].data.by, 'operator');
  assert.deepEqual(answered[0].data.answers, { [ITEMS[0].question]: 'yaml' });

  // Guidance: g opens the note; one note, after its conflict review, until withdrawn.
  before = p.journal();
  const noted = p.run([{ wait: 'NEEDS YOU', send: 'g' }, { wait: 'enter review conflicts', send: `Prefer yaml for importer fixtures${ENTER}` }, { wait: 'REVIEW · no notes apply', send: ENTER },
    { wait: 'Guidance saved', send: ESC, pause: 0.7 }]);
  assert.equal(noted.missed, null, noted.all.slice(-2000));
  const guided = after(before, p.journal()).filter((r) => !r.type.startsWith('question.revised'));
  assert.deepEqual(guided.map((r) => r.type), ['guidance.recorded']);
  assert.deepEqual([guided[0].data.note.by, guided[0].data.note.expiry, guided[0].data.note.derived_from, guided[0].data.note.text], ['operator', 'never', null, 'Prefer yaml for importer fixtures']);
});

test('the console labels who wrote each text and never turns talk into an answer', async (t) => {
  const p = project(t);
  addNote(p.dir, { text: 'Prefer the documented parser', until: 'never' });
  // New guidance retires the earlier suggestion; Morse suggests again under it.
  propose(p.dir, p.q.id, { v: 1, question: p.q.id, question_revision: load(p.dir).state.questions[p.q.id].revision, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'fixtures are yaml',
    evidence: [], alternatives: [], grant_revision: 1, guidance_revision: guidanceFor(load(p.dir).state, 'T-AAAA').revision, source: 'model' });

  // The labels, from the model: the worker's question, Morse's suggestion, your message and Morse's advice.
  const state = load(p.dir).state;
  const m = morseModel(state, { health: { label: 'Running', reason: null } });
  const at = new Date().toISOString();
  const turns = [{ id: 'c-1', speaker: 'operator', text: 'hello', state: 'complete', at }, { id: 'c-1-reply', speaker: 'morse', text: REPLY, state: 'complete', at }];
  const pane = strip(consolePane(m, { width: 120, height: 44, selected: 0, stream: { items: streamItems(state, turns, { yours: new Set([p.q.id]) }) } }));
  assert.match(pane, /▶ ✋ codex · T-AAAA · Which parser/);
  assert.match(pane, /suggests yaml/);
  assert.match(pane, new RegExp(`✋ question · codex:0000 · T-AAAA · ${AUTHORS.worker}`));
  assert.match(pane, /↩ Morse · suggestion · yaml {2}waiting for you/);
  assert.match(pane, /hello +│/, 'your message, right-aligned against the rail');
  assert.match(pane, /you · \d\d:\d\d │/);
  assert.match(pane, /^Morse · advice · \d\d:\d\d/m);
  assert.match(pane, /│ The importer fixtures are all yaml; prefer yaml for importer fixtures\. +│/);
  assert.match(pane, /│ read: not recorded · d draft guidance +│/);
  assert.match(pane, /advice only · records nothing · changes no grant, rule or answer/);
  const counts = decisionsRead(state);
  assert.deepEqual(counts, { grant: 1, guidance: 1, decisions: 0 });
  assert.match(strip(doingPanel(m, { width: 80 }).join('\n')), /decisions read: grant r1 · 1 guidance note · 0 decisions · never discussions/);

  // A talk message naming the question's task stays a message; the stream says the question still waits.
  assert.deepEqual(namesQuestion('what about T-AAAA?', state), { id: p.q.id, task: 'T-AAAA' });
  assert.equal(namesQuestion('what about the weather?', state), null);
  let before = p.journal();
  const named = p.run([{ wait: 'NEEDS YOU', send: 't' }, { wait: 'enter send', send: `T-AAAA should use yaml${ENTER}` }, { wait: 'is still waiting: talk never answers a question', send: ESC, pause: 0.6 }]);
  assert.equal(named.missed, null, named.all.slice(-2000));
  assert.match(named.all, /T-AAAA should use yaml/);
  assert.match(named.all, /The importer fixtures/);
  const sent = after(before, p.journal());
  assert.ok(sent.every((r) => /^(conversation|turn|discussion)\./.test(r.type)), 'a message naming a question is still only a message');
  assert.equal(load(p.dir).state.questions[p.q.id].decision, null, 'never converted into an answer');
  assert.equal(sent.find((r) => r.type === 'conversation.queued').data.text, 'T-AAAA should use yaml');

  // d drafts guidance from the reply. A note already applies, so enter opens the full form, which replaces explicitly.
  before = p.journal();
  const drafted = p.run([{ wait: 'NEEDS YOU', send: 'd' }, { wait: "drafted from Morse's", send: ENTER }, { wait: '1 note already applies', send: ENTER },
    { wait: "drafted from Morse's reply", send: ENTER }, { wait: 'Task ID', send: ENTER }, { wait: 'When does this guidance end?', send: `${DOWN}${ENTER}` },
    { wait: 'Review guidance for conflicts', send: ENTER }, { wait: 'Supersede', send: ENTER }, { wait: 'Record this exact guidance as yours?', send: ENTER }, { wait: 'NEEDS YOU', send: ESC, pause: 0.6 }]);
  assert.equal(drafted.missed, null, drafted.all.slice(-2000));
  const notes = after(before, p.journal()).filter((r) => r.type === 'guidance.recorded');
  assert.equal(notes.length, 1, 'one note, after its review');
  const discussion = Object.values(load(p.dir).state.discussions)[0].id;
  const reply = readDiscussion(p.dir, discussion).turns.findLast((x) => x.speaker === 'morse');
  assert.deepEqual(notes[0].data.note.derived_from, { discussion, turn: reply.id });
  assert.equal(notes[0].data.note.text, REPLY, 'the draft was the reply, saved as the operator\'s own');
  assert.equal(notes[0].data.note.by, 'operator');

  // The same draft as an answer: d in the answer lane fills your own answer; its review says it was drafted.
  before = p.journal();
  const typed = ask(p.dir, { credential: enroll(p.dir, { project: p.repo, provider: 'claude', native: '1111-w', mode: 'headless', task: 'T-BBBB' }).token, items: [{ question: 'What should the fixture folder be called?' }] });
  const answered = p.run([{ wait: 'NEEDS YOU', send: DOWN }, { wait: 'NEEDS YOU', send: ENTER }, { wait: 'What should the fixture folder', send: 'd' },
    { wait: 'type your answer, then enter', send: ENTER }, { wait: "drafted from Morse's reply", send: ENTER }, { wait: 'Saved. It goes to', send: ESC, pause: 0.6 }]);
  assert.equal(answered.missed, null, answered.all.slice(-2500));
  const decision = after(before, p.journal()).find((r) => r.type === 'question.decided');
  assert.equal(decision.data.id, typed.id);
  assert.deepEqual(decision.data.derived_from, { discussion, turn: reply.id });
  assert.equal(Object.values(decision.data.answers)[0], REPLY);
  void rmSync;
});

test('the console key model: only t types, letters switch views', async (t) => {
  const p = project(t);
  const before = p.journal();
  const c = await inProcess(p, { columns: 120 });
  try {
    assert.match(c.last(), /\[console c\] +sessions s +messages v +activity a +grant p/);
    // Not typing: s opens SESSIONS, c comes back, and a, v and p open theirs. No letter starts a message.
    await c.keys('s');
    assert.match(c.last(), /SESSIONS · read only/);
    assert.match(c.last(), /\[sessions s\]/);
    await c.keys('c', 'a');
    assert.match(c.last(), /ACTIVITY · read only/);
    await c.keys('c', 'v');
    assert.match(c.last(), /MESSAGES/);
    await c.keys('c', 'p');
    const grant = c.last();
    assert.match(grant, /GRANT · read only · what Morse may do in this project/);
    assert.match(grant, /expires +no expiry set · lasts until you replace or revoke it/);
    assert.match(grant, /MAY DECIDE/);
    assert.match(grant, /ALWAYS YOURS/);
    assert.match(grant, /LIMITS/);
    // The rest is below the fold at 40 rows; drawn taller, GRANT ends with how to change it, and edits nothing itself.
    const whole = strip(grantPane(load(p.dir).state, { width: 120, height: 80 }).join('\n'));
    assert.match(whole, /HISTORY[\s\S]*r1 +Lead the eligible backlog/);
    assert.match(whole, /CHANGE IT[\s\S]*\$ orbit morse grant project-lead[\s\S]*\$ orbit morse grant revoke/);
    assert.match(whole, /stored in \.orbit\/morse\/journal\.jsonl/);
    await c.keys('c', 'x', 'y', 'z');
    assert.doesNotMatch(c.last(), /› [xyz]/, 'a letter that is not a command starts nothing');
    // Typing: every letter is text, s and v included.
    await c.keys('t', 's', 'a', 'v');
    assert.match(c.last(), /› sav▏/);
    assert.match(c.last(), /\[console c\]/, 'still the console');
    assert.match(c.last(), /enter send · @id attach · esc stop typing/);
  } finally { await c.close(); }
  assert.equal(p.journal(), before, 'switching views and typing wrote nothing');

  // An expired grant: GRANT says so, the header too, and NEEDS YOU asks for a renewal (SPEC.md, example 11).
  transact(p.dir, (state, emit) => emit('grant.set', { grant: projectLeadGrant({ project: p.repo, revision: state.grant.revision + 1, validUntil: '2026-11-20T09:00:00Z', now: new Date('2026-11-19T09:00:00Z') }) }));
  const state = load(p.dir).state;
  const m = morseModel(state, { health: { label: 'Running', reason: null } });
  assert.match(strip(grantPane(state, { width: 100, height: 40 }).join('\n')), /✗ expired 2026-11-20/);
  assert.match(strip(consoleHeader(m, { width: 100 })), /grant r2 · expired$/);
  assert.match(strip(consolePane(m, { width: 120, height: 40 })), /✗ renew or replace the grant/);
});

test('the console stream: bubbles, bands, receipts and scroll', async (t) => {
  const p = project(t);
  const worker = sessionOf(p, 'codex');
  // A Morse notice to the worker, a transfer, and a decision: each a kind of item, in time order.
  send(p.dir, { from: 'morse', to: worker.id, kind: 'notice', body: 'release the worktree when tests pass' });
  transact(p.dir, (_s, emit) => emit('transfer.recorded', { ticket: { id: 'tr-0001', worktree: '/p/wt', predecessor: worker.id, successor: 'morse:claude:7c21-x', state: 'pausing', reason: 'handover', requested: new Date().toISOString() } }));
  const did = createDiscussion(p.dir, 'Console');
  // A message attaching the worker: the turn records what it read, so the reply's `read …` row is the record's.
  await discuss(p.dir, did, 'what is codex doing?', { env: p.env, sessions: [worker.id] });
  const conversation = Object.values(load(p.dir).state.conversations).at(-1);
  assert.deepEqual(conversation.sessions, [worker.id]);
  const turn = Object.values(load(p.dir).state.turns).find((x) => x.purpose === 'conversation');
  assert.deepEqual(turn.configuration.reads.sessions, [worker.id], 'the turn read the attached session');
  decide(p.dir, { qid: p.q.id, by: 'operator', answers: { [ITEMS[0].question]: 'yaml' } });
  const state = load(p.dir).state;
  const items = streamItems(state, readDiscussion(p.dir, did).turns, { yours: new Set() });
  assert.deepEqual([...new Set(items.map((i) => i.kind))].sort(), ['decided', 'morse', 'question', 'sent', 'transfer', 'you']);
  const plain = strip(streamLayout(items, { width: 120 }).map((l) => l.line).join('\n'));
  assert.match(plain, /what is codex doing\? *\n +you · \d\d:\d\d$/m);
  assert.match(plain, /\+ attached codex:0000/);
  assert.match(plain, /│ read grant r1 · 0 guidance notes · 0 decisions · 1 waiting question · codex:0000 · d draft guidance +│/);
  assert.match(plain, /✋ question · codex:0000 · T-AAAA · worker · unverified/);
  assert.match(plain, /you answered yaml/);
  assert.match(plain, /→ Morse to codex:0000 {2}notice +○ pending · \d\d:\d\d/);
  assert.match(plain, /⇄ transfer tr-0001 waiting for the owner to release · codex:0000 → claude:7c21/);
  assert.match(plain, /✓ you answered T-AAAA: yaml/);
  assert.match(plain, /● asked ─ ● suggested ─ ● decided ─ ○ delivered ─ ○ applied/);

  // Scrolled up, the view holds while new items arrive below, and says how many came.
  const layout = streamLayout(items, { width: 90 });
  const anchor = scrollAnchor(layout, { height: 6, delta: -8 });
  assert.ok(anchor, 'scrolling up anchors the view');
  const top = streamWindow(layout, { height: 6, anchor }).lines;
  const grown = streamLayout([...items, { kind: 'transfer', id: 'tr-0002', at: new Date().toISOString(), text: 'transfer tr-0002 finished' }], { width: 90 });
  const held = streamWindow(grown, { height: 6, anchor });
  assert.deepEqual(held.lines.map(strip), top.map(strip), 'a new item moves neither the view nor the selection');
  assert.equal(held.atBottom, false);
  assert.equal(scrollAnchor(grown, { height: 6, anchor, delta: 999 }), null, 'scrolling to the end follows the newest again');
  const m = morseModel(state, { health: { label: 'Running', reason: null } });
  assert.match(strip(consolePane(m, { width: 120, height: 24, stream: { items, anchor: { id: items[0].id, n: 0 }, fresh: 1 } })), /↓ latest · 1 new · G/);

  // o opens what the newest reply read: MESSAGES, filtered to the attached session (SPEC.md, example 10).
  const c = await inProcess(p, { columns: 120 });
  try {
    await c.keys('o');
    assert.match(c.last(), /filter: codex:0000/);
    assert.match(c.last(), /release the worktree when tests pass|notice/);
  } finally { await c.close(); }
});

test('the console reviews every write and the overlays write nothing', async (t) => {
  const p = project(t);
  // A running host, so an answered question is Morse's to deliver and leaves NEEDS YOU.
  startHost(p.dir, { pid: process.pid, isAlive: () => true, identity: 'fixture-host' });
  // Example 1: the waiting question is selected and flashing, and enter opens the pick with Morse's suggestion first.
  let before = p.journal();
  const picked = p.run([{ wait: 'NEEDS YOU', send: '', pause: 1.2 }, { wait: 'NEEDS YOU', send: ENTER }, { wait: '↩ Morse suggestion', send: DOWN },
    // Example 2: json differs from the suggestion, and nothing is written until the second enter.
    { wait: 'json', send: ENTER }, { wait: "differs from Morse's suggestion (yaml)", send: ESC, pause: 0.7 },
    // Example 3: your own answer, empty: the review says so, and enter on it saves nothing.
    { wait: '↑↓ choose', send: `${DOWN}${ENTER}` }, { wait: 'type your answer, then enter', send: ENTER }, { wait: '(empty: type an answer first)', send: ENTER },
    { wait: 'Type your answer first.', send: ESC, pause: 0.7 }, { wait: '↑↓ choose', send: ESC, pause: 0.7 }, { wait: 'Left waiting', send: ESC, pause: 0.7 }]);
  assert.equal(picked.missed, null, picked.all.slice(-2500));
  assert.match(picked.all, /▶ ✋ codex · T-AAAA/);
  assert.match(picked.output, /\x1b\[1;7;38;2;247;118;142mNEEDS YOU/, 'NEEDS YOU flashes in reverse video while the question waits');
  assert.match(picked.all, /▶ yaml {2}↩ Morse suggestion/);
  assert.equal(p.journal(), before, 'nothing was written: every save waits for its review');
  const json = p.run([{ wait: 'NEEDS YOU', send: ENTER }, { wait: '↩ Morse suggestion', send: DOWN }, { wait: 'json', send: ENTER }, { wait: "differs from Morse's suggestion (yaml)", send: ENTER },
    { wait: 'Saved. It goes to', send: ESC, pause: 0.7 }]);
  assert.equal(json.missed, null, json.all.slice(-2000));
  assert.deepEqual(after(before, p.journal()).filter((r) => r.type === 'question.decided').map((r) => r.data.answers), [{ [ITEMS[0].question]: 'json' }]);
  assert.match(json.all, /✓ nothing needs you/, 'once answered, NEEDS YOU says so and stops flashing');

  // A question revised between the review and the save: nothing is saved, and the console says why.
  const q2 = ask(p.dir, { credential: enroll(p.dir, { project: p.repo, provider: 'claude', native: '2222-w', mode: 'headless', task: 'T-CCCC' }).token, items: ITEMS });
  propose(p.dir, q2.id, { v: 1, question: q2.id, question_revision: 0, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'fixtures are yaml', evidence: [], alternatives: [], grant_revision: 1, source: 'model' });
  const c = await inProcess(p);
  try {
    await c.keys('\r', '\r');
    assert.match(c.last(), /REVIEW · this saves a decision/);
    addNote(p.dir, { text: 'Prefer json for new importers', until: 'never' });
    before = p.journal();
    await c.keys('\r');
    assert.match(c.last(), /The question changed while you reviewed it: nothing was saved/);
    assert.equal(after(before, p.journal()).filter((r) => r.type === 'question.decided').length, 0);
  } finally { await c.close(); }

  // SINCE YOU WERE AWAY: shown after a gap from the last close, dismissed with x; closing records the close, outside the journal.
  const seen = join(p.repo, '..', 'seen.json');
  const gap = Date.now() - 2 * 3_600_000;
  writeFileSync(seen, JSON.stringify({ closed: new Date(gap).toISOString() }));
  before = p.journal();
  const away = await inProcess(p, { env: { ORBIT_MORSE_SEEN_FILE: seen } });
  try {
    assert.match(away.last(), /SINCE YOU WERE AWAY/);
    assert.match(away.last(), /reasoning turn/);
    assert.match(away.last(), /1 why yaml for T-CCCC\?|what changed since/);
    await away.keys('?');
    assert.match(away.last(), /KEYS/);
    await away.keys('?', 'w');
    assert.match(away.last(), /WHAT MORSE IS DOING/);
    await away.keys('w', 'x');
    assert.doesNotMatch(away.last(), /SINCE YOU WERE AWAY/);
  } finally { await away.close(); }
  assert.equal(p.journal(), before, 'the overlays, the summary and closing wrote nothing to the journal');
  assert.ok(Date.parse(JSON.parse(readFileSync(seen, 'utf8')).closed) > gap, 'closing recorded when, in the cache file');

  // Example 13: with no terminal the console refuses, as an agent's shell has none.
  const refused = spawnExited(process.execPath, [join(ROOT, 'ops/morse.mjs'), 'console'], { cwd: p.repo, env: p.env, encoding: 'utf8', input: '' });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr + refused.stdout, /no terminal on stdin, as an agent's shell has none/);
});

test('input pending when the console opens neither closes it nor types into it', { skip: NO_ZSH }, (t) => {
  // BF-MWSJTA6Z1CKD: what waits in the terminal after the Ops menu's fzf exits. The wrapper starts node only once the
  // driver has typed, so the bytes are always there first; each console is then shown to run on before it is closed.
  for (const pending of ['\\u001b', '\\u001b[6;20;10t', '\\u001b[<35;10;20M']) {
    const p = project(t), typed = join(p.repo, '..', 'typed'), before = p.journal();
    const r = p.run([{ wait: 'GAP', send: pending, touch: typed }, { wait: 'NEEDS YOU', send: '?', pause: 1 }, { wait: 'toggles this panel from any view', send: '?' },
      { wait: 'NEEDS YOU', send: ESC }], ['console'],
    { wrap: `print GAP; file=${JSON.stringify(typed)}; gate_deadline=$(( SECONDS + 130 )); while [[ ! -e $file && -d \${file:h} ]] && (( SECONDS < gate_deadline )); do sleep 0.02; done; [[ -e $file ]] || exit 1; "$@"; print EXIT=$?` });
    assert.equal(r.missed, null, `${pending}: ${r.all.slice(-2000)}`);
    assert.match(r.all, /EXIT=0/, `${pending}: the deliberate esc closes it`);
    assert.doesNotMatch(r.all, /esc stop typing/, `${pending} typed nothing`);
    assert.deepEqual(after(before, p.journal()), [], `${pending} recorded nothing`);
  }
});

test('a terminal reply while the console is open is read whole and ignored', async (t) => {
  const p = project(t), before = p.journal();
  const c = await inProcess(p);
  let open = true;
  c.closed.then(() => { open = false; });
  const untouched = (what) => {
    assert.match(c.last(), /\[console c\]/, `${what}: the view`);
    assert.doesNotMatch(c.last(), /esc stop typing|enter review conflicts|WHAT MORSE IS DOING/, `${what}: neither typing, the lane nor an overlay`);
    assert.equal(p.journal(), before, `${what}: the journal`);
    assert.ok(open, `${what}: still open`);
  };
  const REPLIES = ['\x1b[6;20;10t', '\x1b[12;40R', '\x1b[?1;2c', '\x1b[<35;10;20M', '\x1b]11;rgb:0000/0000/0000\x1b\\', '\x1b]11;rgb:0000/0000/0000\x07', '\x1bP>|ghostty 1.4\x1b\\', '\x1b[?2026;2$y', '\x1bOc'];
  for (const reply of REPLIES) {
    await c.keys(reply);
    untouched(JSON.stringify(reply));
    // The same reply over two reads, at every place it can break.
    for (let i = 1; i < reply.length; i++) await c.keys(reply.slice(0, i), reply.slice(i));
    untouched(`${JSON.stringify(reply)} in two reads`);
  }
  // Keys after a reply in the same read, and a reply in the middle of a draft.
  await c.keys('\x1b[6;20;10tt', 'dra', '\x1b]11;rgb:0000/0000/0000\x1b\\', 'ft');
  assert.match(c.last(), /› draft▏/);
  // A lone esc stops typing once nothing follows it, and on the console view it closes.
  await c.keys('\x1b');
  for (const end = Date.now() + 5000; /› draft/.test(c.last()) && Date.now() < end;) await wait(20);
  untouched('esc while typing');
  // Arrows in either form are keys, and a reply cut short is dropped.
  await c.keys('s', '\x1b[B', '\x1bOA', '\x1b[6;2');
  await wait(800);
  assert.match(c.last(), /\[sessions s\]/, 'a reply that never finishes is dropped, not typed');
  await c.keys('c', '\x1b]11;rgb', '\x03');
  await Promise.race([c.closed, wait(2000)]);
  assert.equal(open, false, 'ctrl-c closes, even after a reply that never finished');
  const again = await inProcess(p);
  let running = true;
  again.closed.then(() => { running = false; });
  await again.keys('\x1b');
  await Promise.race([again.closed, wait(5000)]);
  assert.equal(running, false, 'a lone esc on the console view closes it');
  assert.equal(p.journal(), before);
});

test('a tick redraws the console without clearing the screen', async (t) => {
  const p = project(t);
  startHost(p.dir, { pid: process.pid, isAlive: () => true, identity: 'fixture-host' });
  const c = await inProcess(p);
  try {
    const first = c.raw().length;
    await wait(3000);
    const idle = c.raw().slice(first), drawn = frames(idle).slice(1);
    assert.ok(new Set(drawn.map((f) => strip(f).match(/next tick in (\d+)s/)?.[1]).filter(Boolean)).size >= 2, `the countdown still changes: ${strip(idle).slice(0, 2000)}`);
    assert.doesNotMatch(idle, /\x1b\[2J/, 'no full-screen clear after the first frame');
    for (const f of drawn) {
      assert.ok(f.endsWith('\x1b[J'), 'what lies below the last line is erased');
      const lines = f.slice(0, -'\x1b[J'.length).split(/\r?\n/);
      assert.ok(lines.length <= 40, 'a frame never ends in a newline that scrolls its header off');
      // A line that fills the width needs no erase, and one there would take its last cell.
      for (const l of lines) assert.equal(l.endsWith('\x1b[K'), textCols(strip(l.replace(/\x1b\[K$/, ''))) < 100, JSON.stringify(l));
    }
  } finally { await c.close(); }
});

test('the Morse screens draw straight with output post-processing off', t => {
  const p = project(t);
  const exercise = () => [
    p.run([{ wait: 'Question', send: ENTER }, { wait: 'Choose an action', send: ESC }], ['respond', p.q.id]),
    p.run([{ wait: 'NEEDS YOU', send: 's' }, { wait: 'SESSIONS', send: 'q' }, { wait: 'NEEDS YOU', send: 'q' }]),
  ];
  const normal = exercise();
  p.env.MORSE_PTY_OPOST = 'off';
  const raw = exercise();
  for (let i = 0; i < raw.length; i++) {
    assert.equal(raw[i].missed, null, raw[i].all);
    assert.equal(raw[i].status, 0);
    assert.equal(normal[i].missed, null); assert.equal(normal[i].status, 0);
    // Replay the row transition: LF keeps its column with OPOST off. Every drawn line must reset it first.
    assert.doesNotMatch(raw[i].output, /[^\r]\n/, 'a bare LF would leave the next row at the previous column');
    const screens = frames(raw[i].output).filter(s => /Question|Choose an action|NEEDS YOU|SESSIONS/.test(strip(s)));
    assert.ok(screens.length >= 2, 'initial frame and the next screen/redraw were exercised');
    // A small terminal replay: CR resets x; LF advances y without resetting x. Delayed wrapping occurs
    // only on the next printable cell, as on a terminal. Ignore CSI styling and erase controls.
    for (const frame of screens) {
      let x = 0, first = true;
      for (const ch of strip(frame)) {
        if (ch === '\r') { x = 0; continue; }
        if (ch === '\n') { first = true; continue; }
        if (first) { assert.equal(x, 0, 'the drawn row begins in the first column'); first = false; }
        if (x >= Number(p.env.MORSE_PTY_COLS)) x = 0;
        x += textCols(ch);
      }
    }
    // Stable reading/picker content is byte-for-byte the same through either terminal mode.
    if (i === 0) {
      const stable = result => frames(result.output).map(strip).filter(s => /Question|Choose an action/.test(s)).map(s => s.replace(/\r/g, ''));
      assert.deepEqual(stable(raw[i]), stable(normal[i]));
    }
    for (const label of i ? ['NEEDS YOU', 'SESSIONS'] : ['Question', 'Choose an action']) {
      assert.ok(raw[i].all.includes(label)); assert.ok(normal[i].all.includes(label));
    }
  }
});
