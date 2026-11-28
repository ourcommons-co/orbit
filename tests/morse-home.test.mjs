// Morse's HOME pieces (ops/morse_home.mjs): one pure view model over the journal's reduced state and three bounded
// renderers. Reading never reasons or writes; the side channel says whether a message could go now, and why not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ask, enroll, propose } from '../lib/morse/broker.mjs';
import { startHost } from '../lib/morse/host.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { finishTurn, reserveTurn } from '../lib/morse/turns.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { consoleFrame, streamItems, consoleHeader, consolePane, homeBlock, laneBar, morseModel, needsYouItems, nowStrip, receiptLine, statusLine, talkState } from '../ops/morse_home.mjs';
import { decide, recordReceipt } from '../lib/morse/broker.mjs';
import { textCols } from '../ops/markdown_view.mjs';

const ITEMS = [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }];
const strip = s => s.replace(/\x1b\[[0-9;]*m/g, '');
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'morse-home-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
/** A project with a grant, a running host, one worker and one question Morse has a suggestion for. */
function project(t) {
  const dir = folder(t);
  transact(dir, (_s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: '/p' }) }));
  startHost(dir, { isAlive: () => true, identity: 'birth' });
  const w = enroll(dir, { project: '/p', provider: 'codex', native: '0000-w', mode: 'exec', task: 'T-AAAA', worktree: '/p/wt' });
  const q = ask(dir, { credential: w.token, items: ITEMS, blocked: 'the importer' });
  propose(dir, q.id, { v: 1, question: q.id, question_revision: 0, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'fixtures are yaml', evidence: [], alternatives: [], grant_revision: 1, source: 'model' });
  return { dir, q };
}

test('the model says what the host, stage, grant and budget are, and lists what needs the operator', (t) => {
  const { dir, q } = project(t);
  const now = Date.now();
  const m = morseModel(load(dir).state, { now, health: { label: 'Running', reason: null } });
  assert.equal(m.status.key, 'running');
  assert.equal(m.stage.key, 'observe');
  assert.equal(m.grant.key, 'active');
  assert.deepEqual([m.budget.turns, m.budget.limit], [0, 20]);
  const need = m.needs.find(n => n.id === q.id);
  assert.ok(need, 'a proposed answer still needs the operator at observe');
  assert.equal(need.suggestion, 'yaml');
  assert.match(need.text, /^codex · T-AAAA · Which parser/);
  assert.equal(m.talk.key, 'ready');
});

test('without a journal, or with an unreadable one, every surface says so instead of showing an empty Morse', () => {
  const off = morseModel(null);
  assert.equal(off.status.key, 'off');
  assert.equal(off.talk.key, 'blocked');
  const bad = morseModel(null, { error: 'journal line 4 is unreadable' });
  assert.equal(bad.status.key, 'unavailable');
  assert.match(strip(consolePane(bad, { width: 80, height: 20 })), /status unavailable/);
  assert.match(strip(homeBlock(off).full[0]), /MORSE row to start/);
});

test('talking waits while a reasoning turn runs: the side channel never takes the slot from a question', (t) => {
  const { dir } = project(t);
  assert.equal(talkState(load(dir).state).key, 'ready');
  reserveTurn(dir, { purpose: 'question' });
  const state = load(dir).state;
  const talk = talkState(state);
  assert.equal(talk.key, 'busy');
  assert.match(talk.reason, /considering a question request/);
  const m = morseModel(state, { health: { label: 'Running', reason: null } });
  assert.equal(m.thinking.purpose, 'question');
  assert.match(strip(consolePane(m)), /NOW {2}\S busy · considering a question/);
});

test('the NOW strip shows the turn, the heartbeat and the budget', (t) => {
  const { dir, q } = project(t);
  const health = { label: 'Running', reason: null }, start = Date.now();
  // Busy: a reasoning turn on the question, with its spinner and elapsed time (SPEC.md, example 6).
  const turn = reserveTurn(dir, { purpose: 'question', question: q.id, now: new Date(start) });
  let m = morseModel(load(dir).state, { health, now: start + 9_000 });
  assert.deepEqual([m.now.busy, m.now.text, m.now.since], [true, 'busy · considering T-AAAA', '0:09']);
  let strip2 = nowStrip(m, { width: 100 }).map(strip);
  assert.match(strip2[0], /^NOW {2}⠋ busy · considering T-AAAA {2}0:09 +turns ▌░{9} 1\/20 {2}cost unknown$/);
  assert.equal(strip2.length, 2);
  // The turn ends: idle between ticks, and the finished turn moves to earlier.
  finishTurn(dir, turn, { usd: 0.06, now: new Date(start + 12_000) });
  m = morseModel(load(dir).state, { health, now: start + 13_000 });
  assert.equal(m.now.busy, false);
  strip2 = nowStrip(m, { width: 100 }).map(strip);
  assert.match(strip2[0], /^NOW {2}○ idle between ticks · next tick in \d+s +turns ▌░{9} 1\/20 {2}\$0\.06\/\$10$/);
  assert.match(strip2[1], /^earlier {2}\d\d:\d\d {2}finished a reasoning turn .* w details$/);
  // The heartbeat: seen moments ago, then overdue past hostLive's limit, and the host unresponsive (example 7).
  assert.match(strip(consoleHeader(m, { width: 100 })), /^📨 MORSE · ● running · seen \d+s ago +grant r1$/);
  assert.equal(m.heartbeat.overdue, false);
  const late = morseModel(load(dir).state, { now: start + 7_200_000 });
  assert.equal(late.heartbeat.overdue, true);
  assert.equal(late.status.key, 'unresponsive');
  assert.match(strip(consoleHeader(late, { width: 100 })), /⚠ unresponsive · seen 2h ago/);
  assert.match(strip(nowStrip(late, { width: 80, rows: 1 })[0]), /^NOW .* host seen 2h$/, 'the preview\'s one row says how old the heartbeat is');
  // The budget: warn from 16 of 20, and at 20 new turns wait for the hour (example 8).
  transact(dir, (_s, emit) => emit('usage.recorded', { turns: 15, usd: 0.5 }));
  m = morseModel(load(dir).state, { health, now: Date.now() });
  assert.deepEqual([m.budget.turns, m.budget.role, m.budget.atLimit], [16, 'warn', false]);
  transact(dir, (_s, emit) => emit('usage.recorded', { turns: 4, usd: 0.2 }));
  m = morseModel(load(dir).state, { health, now: Date.now() });
  assert.deepEqual([m.budget.turns, m.budget.role, m.budget.atLimit], [20, 'fail', true]);
  assert.match(strip(nowStrip(m, { width: 120 })[1]), /at 20 turns this hour: new turns wait for the hour to roll; questions wait in FOR YOU/);
});

test('a revoked or expired grant blocks the side channel and names why', (t) => {
  const dir = folder(t);
  transact(dir, (_s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: '/p', validUntil: new Date(Date.now() - 1000).toISOString() }) }));
  const m = morseModel(load(dir).state);
  assert.equal(m.grant.key, 'expired');
  assert.equal(m.talk.key, 'blocked');
  assert.match(m.talk.reason, /expired/);
});

test('every renderer fits its width in terminal cells, keeps glyphs under NO_COLOR and stays inside its height', (t) => {
  const { dir } = project(t);
  const m = morseModel(load(dir).state, { health: { label: 'Running', reason: null } });
  for (const width of [100, 60, 40, 24]) {
    assert.ok(textCols(strip(statusLine(m, { width }))) <= width, `status line at ${width}`);
    for (const line of [...homeBlock(m, { width }).full, ...homeBlock(m, { width }).compact]) assert.ok(textCols(strip(line)) <= width, `home block at ${width}`);
    for (const height of [24, 12, 6]) {
      const lines = consolePane(m, { width, height }).trimEnd().split('\n');
      assert.ok(lines.length <= height, `console ${width}×${height}`);
      for (const line of lines) assert.ok(textCols(strip(line)) <= width, `console line at ${width}`);
    }
  }
  const plain = strip(homeBlock(m, { width: 100 }).full.join('\n'));
  assert.match(plain, /● running/);
  assert.match(plain, /✋ codex · T-AAAA/);
});

test('a short console gives up NOW before the stream, and keeps the header and the composer', (t) => {
  const { dir } = project(t);
  const m = morseModel(load(dir).state, { health: { label: 'Running', reason: null } });
  const tall = strip(consolePane(m, { width: 90, height: 30 }));
  assert.match(tall, /^NOW /m);
  assert.match(tall, /^earlier /m);
  const short = strip(consolePane(m, { width: 90, height: 9 }));
  assert.doesNotMatch(short, /^NOW /m);
  assert.match(short, /MORSE/);
  assert.match(short, /advice only · records nothing/);
  assert.match(short, /t type · enter answer/);
});

test('HOME\'s NEEDS YOU gets one Morse item, urgent only when a question is the operator\'s alone', (t) => {
  const { dir } = project(t);
  const health = { label: 'Running', reason: null };
  let items = needsYouItems(morseModel(load(dir).state, { health }));
  assert.deepEqual(items.map(i => [i.text, i.urgent, i.view]), [['Morse · 1 question needs you', false, 'MORSE']]);
  const w = enroll(dir, { project: '/p', provider: 'claude', native: '1111-c', mode: 'interactive', task: 'EN-B' });
  ask(dir, { credential: w.token, items: [{ question: 'May I push the branch?' }] });
  items = needsYouItems(morseModel(load(dir).state, { health }));
  assert.equal(items[0].urgent, true);
  assert.match(items[0].text, /2 questions need you · 1 only you can decide/);
  assert.deepEqual(needsYouItems(morseModel(null, { error: 'unreadable' })).map(i => i.text), ['Morse · status unavailable']);
});

test('a question\'s receipts fill in as it is decided, delivered and applied', (t) => {
  const { dir, q } = project(t);
  const trail = () => morseModel(load(dir).state).trails.find(x => x.id === q.id).receipts;
  assert.deepEqual([trail().suggested, trail().decided, trail().applied], [true, false, false]);
  decide(dir, { qid: q.id, by: 'operator', answers: { [ITEMS[0].question]: 'yaml' } });
  recordReceipt(dir, q.id, 0, 'applied', 'cli');
  assert.deepEqual([trail().decided, trail().delivered, trail().applied], [true, true, true]);
  assert.equal(strip(receiptLine(trail())), '● asked ─ ● suggested ─ ● decided ─ ● delivered ─ ● applied');
});

test('the lane bar marks the active lane and fits its width', () => {
  assert.match(strip(laneBar('answer', 80)), /\[✋ answer enter\]/);
  assert.doesNotMatch(strip(laneBar('answer', 80)), /\[› talk/);
  for (const width of [80, 40, 24]) assert.ok(textCols(strip(laneBar('talk', width))) <= width);
});


test('a console frame with a waiting question neither wraps nor moves its divider', (t) => {
  const { dir, q } = project(t);
  const state = load(dir).state;
  state.questions[q.id].question.items[0].question = 'Which parser should the importer use? '.repeat(20);
  const m = morseModel(state, { health: { label: 'Running', reason: null } });
  // Independent of the layout helper: these are the fixture's only two-cell glyphs.
  const cells = s => [...strip(s)].reduce((n, ch) => n + ('✋📨'.includes(ch) ? 2 : 1), 0);
  const items = streamItems(state);
  assert.ok(items.some(i => i.kind === 'question'));
  for (const [width, height] of [[183, 42], [80, 24], [100, 12]]) {
    const frame = consoleFrame(m, { width, height, selected: 0, stream: { items } });
    const lines = strip(frame.text).replace(/\n$/, '').split('\n');
    assert.match(lines[0], /^📨 MORSE/);
    if (height >= 24) assert.match(lines[1], /^NOW /);
    const terminalRows = lines.flatMap(line => Array.from({ length: Math.max(1, Math.ceil(cells(line) / width)) }, () => line));
    assert.ok(terminalRows.length <= height, `${width}×${height}: wrapped frame height ${terminalRows.length}`);
    assert.match(terminalRows.slice(-height)[0], /^📨 MORSE/, 'the header stays on terminal row 1');
    for (const line of lines) assert.ok(cells(line) <= width, `${width}: ${cells(line)}: ${line}`);
    if (width >= 100) {
      const dividers = lines.filter(l => l.includes('│')).map(l => cells(l.slice(0, l.indexOf('│'))));
      assert.equal(dividers.length, frame.bodyHeight);
      assert.equal(new Set(dividers).size, 1, `divider columns: ${dividers}`);
    }
  }
});
