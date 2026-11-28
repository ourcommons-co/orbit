// The live activity a Beam (Mirror) tab shows while its unattended turn runs (ops/mirror_progress.mjs): the adapter's
// reader over a scratch agent store, and the watcher over that reader. No model is called. The end-to-end run through
// the real tab command is in tests/mirror-dispatch.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import { decodeActivity, readSessionActivitySync } from '../lib/mirror-adapter.mjs';
import { FAILURE_LIMIT, activityLine, describeTool, printable, summaryLine, watchTurn } from '../ops/mirror_progress.mjs';
import { assistantEntry, compactionEntry, errorEntry, resultEntry } from './helpers/mirror-activity.mjs';

const SESSION = 'a'.repeat(32), OTHER = 'b'.repeat(32);

function store(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mirror-progress-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'state.db');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE react_entry (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, sequence INTEGER NOT NULL, entry_id TEXT NOT NULL, payload BLOB NOT NULL)');
  let sequence = 0;
  const add = (payload, session = SESSION) => { sequence += 1; db.prepare('INSERT INTO react_entry (session_id, sequence, entry_id, payload) VALUES (?, ?, ?, ?)').run(session, sequence, `e${sequence}`, payload); };
  t.after(() => db.close());
  return { dir, file, add, env: { MIRROR_STATE_DB: file } };
}

test('the decoder reads tool calls, reasoning, usage, failures, model errors and compaction as Mirror stores them', () => {
  const reply = decodeActivity(assistantEntry({ reasoning: 'Look first.', tools: [['bash', { command: 'ls' }], ['read', { file_path: 'a.md' }]], usage: { prompt: 10, completion: 2, cached: 4 } }));
  assert.deepEqual(reply.events.map((e) => [e.kind, e.name ?? e.text]), [['thought', 'Look first.'], ['tool', 'bash'], ['tool', 'read']]);
  assert.equal(reply.usage.prompt_tokens, 10);
  assert.equal(reply.at, 1793752975129, 'seconds and nanoseconds become one time');
  assert.deepEqual(decodeActivity(resultEntry({ exit: 0 })).events, [], 'a command that succeeded adds no line of its own');
  assert.equal(decodeActivity(resultEntry({ output: 'Exit code: 2', exit: 2 })).events[0].exit, 2);
  const unran = decodeActivity(resultEntry({ name: 'grep', output: 'Tool error: bad type', ran: false })).events[0];
  assert.deepEqual([unran.kind, unran.name, unran.exit], ['failed', 'grep', 0]);
  assert.equal(decodeActivity(errorEntry()).events[0].text, 'model request failed: 520');
  assert.equal(decodeActivity(compactionEntry()).events[0].kind, 'compaction');
  assert.throws(() => decodeActivity(Uint8Array.from([0x12, 0x40, 0x41])), /truncated/);
});

test('the reader returns only this session after the given sequence, counts a malformed entry and passes over it', (t) => {
  const s = store(t);
  assert.equal(readSessionActivitySync({ session: SESSION, env: { MIRROR_STATE_DB: join(s.dir, 'absent.db') } }), null, 'no store yet');
  s.add(assistantEntry({ tools: [['bash', { command: 'first' }]] }));
  s.add(assistantEntry({ tools: [['bash', { command: 'theirs' }]] }), OTHER);
  s.add(Uint8Array.from([0x12, 0x40, 0x41]));
  s.add(assistantEntry({ tools: [['bash', { command: 'second' }]] }));
  const all = readSessionActivitySync({ session: SESSION, env: s.env });
  assert.equal(all.entries.length, 2);
  assert.equal(all.malformed, 1);
  assert.equal(all.last, 4);
  assert.ok(!JSON.stringify(all.entries).includes('theirs'), 'another session never appears');
  const later = readSessionActivitySync({ session: SESSION, after: 1, env: s.env });
  assert.equal(later.entries.length, 1);
  assert.match(later.entries[0].events[0].args, /second/);
  assert.equal(readSessionActivitySync({ session: SESSION, after: all.last, env: s.env }).entries.length, 0);
  assert.throws(() => readSessionActivitySync({ session: 'not an id!', env: s.env }), /conversation id/);
  writeFileSync(join(s.dir, 'broken.db'), 'not a database');
  assert.throws(() => readSessionActivitySync({ session: SESSION, env: { MIRROR_STATE_DB: join(s.dir, 'broken.db') } }));
});

test('a step recorded during the turn reaches the terminal while the turn runs, and each step appears once', async (t) => {
  const s = store(t), lines = [];
  s.add(assistantEntry({ tools: [['bash', { command: 'early' }]] }));
  const watcher = watchTurn({ session: SESSION, read: (q) => readSessionActivitySync({ ...q, env: s.env }), write: (l) => lines.push(l), intervalMs: 5 });
  t.after(() => watcher.stop());
  assert.equal(lines.length, 1, 'what was recorded before the watch began is shown at once');
  s.add(assistantEntry({ tools: [['bash', { command: 'later' }]] }));
  for (let i = 0; i < 400 && lines.length < 2; i++) await delay(5);
  assert.match(lines[1] ?? '', /\$ later\n$/, 'shown before stop() was called');
  const stats = watcher.stop();
  assert.equal(lines.length, 2);
  assert.equal(stats.tools, 2);
});

test('stop reads once more, so the last step is not lost, and the summary totals the turn', (t) => {
  const s = store(t), lines = [];
  const watcher = watchTurn({ session: SESSION, read: (q) => readSessionActivitySync({ ...q, env: s.env }), write: (l) => lines.push(l), intervalMs: 60_000 });
  s.add(assistantEntry({ tools: [['bash', { command: 'a' }]], usage: { prompt: 1000, completion: 50, cached: 400 } }));
  s.add(resultEntry({ output: 'Exit code: 1', exit: 1 }));
  s.add(assistantEntry({ usage: { prompt: 2000, completion: 100, cached: 1500 } }));
  const stats = watcher.stop();
  assert.equal(lines.length, 2);
  assert.match(summaryLine(stats), /1 tool call \(1 failed\), 2 model requests, 3,000 prompt tokens \(1,900 cached\), 150 output tokens/);
  assert.deepEqual(watcher.stop(), stats, 'stopping twice changes nothing');
});

test('terminal escapes and control characters from the model never reach the terminal', () => {
  assert.equal(printable('a\x1b]0;evil title\x07b\x1b[31mred\x1b[0m\rc\u0007d‮e'), 'abred c d e');
  const line = activityLine({ kind: 'tool', at: 0, name: 'bash', args: JSON.stringify({ command: 'echo \x1b[2Jgone' }) });
  assert.ok(!line.includes('\x1b'), 'a command cannot clear the screen');
  assert.match(activityLine({ kind: 'thought', at: 0, text: 'x'.repeat(500) }, { columns: 40 }), /^.{39}…$/u, 'a long line fits the tab');
});

test('a tool call reads as a few words: no leading cd into the worktree, paths relative to it, nothing invented', () => {
  const dir = '/work/tree';
  assert.equal(describeTool('bash', JSON.stringify({ command: `cd ${dir} && npm ci\nnext line` }), dir), '$ npm ci');
  assert.equal(describeTool('bash', JSON.stringify({ command: 'cd /elsewhere && ls' }), dir), '$ cd /elsewhere && ls', 'a cd elsewhere stays visible');
  assert.equal(describeTool('read', JSON.stringify({ file_path: `${dir}/lib/a.mjs` }), dir), 'read lib/a.mjs');
  assert.equal(describeTool('grep', JSON.stringify({ pattern: 'TASK_FILE' }), dir), 'grep TASK_FILE');
  assert.equal(describeTool('bash', 'not json', dir), 'bash');
  assert.equal(describeTool('custom', '{}', dir), 'custom');
});

test('a quiet turn says it is waiting, once per quiet period, and fresh activity resets the wait', (t) => {
  const s = store(t), lines = [];
  let clock = 1000, tick = null;
  const realSet = globalThis.setInterval;
  globalThis.setInterval = (fn) => { tick = fn; return realSet(() => {}, 1e6); };
  t.after(() => { globalThis.setInterval = realSet; });
  const watcher = watchTurn({ session: SESSION, read: (q) => readSessionActivitySync({ ...q, env: s.env }), write: (l) => lines.push(l), quietMs: 100, now: () => clock });
  clock += 50; tick();
  assert.equal(lines.length, 0, 'not quiet yet');
  clock += 60; tick(); tick();
  assert.equal(lines.length, 1, 'said once for this period');
  assert.match(lines[0], /waiting on the model, quiet for/);
  s.add(assistantEntry({ tools: [['bash', { command: 'x' }]] }));
  tick();
  clock += 50; tick();
  assert.equal(lines.length, 2, 'the new step, and no wait line yet');
  watcher.stop();
});

test('a store that cannot be read never reaches the turn: it says so once and recovers when reads succeed', (t) => {
  const lines = [];
  let fail = true, tick = null;
  const realSet = globalThis.setInterval;
  globalThis.setInterval = (fn) => { tick = fn; return realSet(() => {}, 1e6); };
  t.after(() => { globalThis.setInterval = realSet; });
  const read = () => {
    if (fail) throw new Error('database is locked');
    return { entries: [{ usage: null, events: [{ kind: 'tool', at: 0, name: 'bash', args: '{"command":"back"}' }] }], last: 1, malformed: 0 };
  };
  const watcher = watchTurn({ session: SESSION, read, write: (l) => lines.push(l) });
  for (let i = 1; i < FAILURE_LIMIT - 1; i++) tick();
  assert.equal(lines.length, 0, 'a brief lock is not worth a line');
  tick(); tick(); tick();
  assert.equal(lines.length, 1, 'said once');
  assert.match(lines[0], /live activity is unavailable \(database is locked\); the turn carries on/);
  fail = false; tick();
  assert.match(lines[1], /\$ back/);
  const closed = watchTurn({ session: SESSION, read, write: () => { throw new Error('EPIPE'); } });
  assert.doesNotThrow(() => closed.stop(), 'a closed terminal does not stop the turn');
  watcher.stop();
});
