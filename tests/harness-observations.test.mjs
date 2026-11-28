import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, appendFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TranscriptObservations, HarnessObservations, observationEnvelope, retrievalObservation, LOCATE_MS } from '../lib/harness-observations.mjs';
import { claudeTouches, collect, processLayer } from '../ops/agent_holds.mjs';
const line = row => JSON.stringify(row) + '\n';
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-harness-state-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  return join(root, 'transcript.jsonl');
}
const meta = { type: 'session_meta', payload: { id: 'root-session', cwd: '/fixture/project', source: 'cli' } };
const event = type => ({ type: 'event_msg', payload: { type } });
test('Codex append, incomplete UTF-8 record, truncation and replacement preserve cursor correctness', t => {
  const file = fixture(t), reader = new TranscriptObservations();
  writeFileSync(file, line(meta) + line(event('task_started')));
  let value = reader.read(file, 'codex'); assert.equal(value.status, 'working'); assert.equal(value.thread.id, 'root-session');
  const before = { ...reader.stats }; reader.read(file, 'codex'); assert.deepEqual(reader.stats, before);
  const text = Buffer.from(line({ type: 'event_msg', payload: { type: 'task_complete', last_agent_message: 'Café?' } }));
  const cut = text.indexOf(Buffer.from('é')) + 1;
  appendFileSync(file, text.subarray(0, cut)); assert.equal(reader.read(file, 'codex').status, 'working');
  appendFileSync(file, text.subarray(cut)); value = reader.read(file, 'codex'); assert.equal(value.status, 'waiting');
  writeFileSync(file, line(meta)); value = reader.read(file, 'codex'); assert.equal(value.status, null);
  writeFileSync(`${file}.new`, line(meta) + line(event('turn_aborted'))); renameSync(`${file}.new`, file);
  assert.equal(reader.read(file, 'codex').presentationStatus, 'interrupted');
  assert.equal(reader.stats.resets, 3);
});
test('Claude late refusals remove pending touches without rereading prior history', t => {
  const file = fixture(t), reader = new TranscriptObservations();
  const call = { timestamp: '2026-01-01T00:00:00Z', cwd: '/fixture/project', message: { content: [{ type: 'tool_use', id: 'call', name: 'Edit', input: { file_path: '/fixture/project/file' } }] } };
  const denied = { message: { content: [{ type: 'tool_result', tool_use_id: 'call', is_error: true, content: 'Permission denied' }] } };
  writeFileSync(file, line(call)); assert.ok(reader.read(file, 'claude').touches.length);
  const parsed = reader.stats.records;
  appendFileSync(file, line(denied));
  assert.deepEqual(reader.read(file, 'claude').touches, claudeTouches(line(call) + line(denied)));
  assert.equal(reader.stats.records, parsed + 1);
});
test('cursors survive SQLite restart; unsupported and malformed schemas do not invent activity', async t => {
  const { DatabaseSync } = await import('node:sqlite'); const file = fixture(t), database = `${file}.sqlite`;
  writeFileSync(file, line(meta) + line(event('task_started')));
  let db = new DatabaseSync(database), reader = new TranscriptObservations(db); reader.read(file, 'codex'); db.close();
  db = new DatabaseSync(database); reader = new TranscriptObservations(db); t.after(() => db.close());
  assert.equal(reader.read(file, 'codex').status, 'working'); assert.equal(reader.stats.bytes, 0);
  appendFileSync(file, '{broken\n'); assert.equal(reader.read(file, 'codex').status, null);
  assert.throws(() => reader.read(file, 'unknown'), /unsupported/);
});
test('process discovery is shared; two-second presence sampling does not transfer attribution across PID reuse', () => {
  let now = 1000, discovery = 0, samples = 0;
  const shared = new HarnessObservations(null, { now: () => now, discover: () => { discovery++; return [{ pid: 2, started: 1, cwd: '/old', args: 'codex' }]; },
    sample: () => { samples++; return [{ pid: 2, started: 4, args: 'other' }]; } });
  shared.processes(); shared.processes(); assert.equal(discovery, 1);
  now += 2000; assert.equal(shared.processes()[0].cwd, undefined); assert.equal(samples, 1);
});
test('Mirror capabilities remain unknown; Jev is a retrieval request; observer is infrastructure', () => {
  const mirror = observationEnvelope({ tool: 'mirror', pid: 4, started: 2, status: 'working' }, [], 100);
  assert.equal(mirror.activity, 'unknown'); assert.equal(mirror.presence, 'running'); assert.equal(mirror.capabilities.activity, false);
  const jev = retrievalObservation({ state: 'complete', cost: 0.01 }, 100);
  assert.equal(jev.kind, 'retrieval-request'); assert.equal(jev.capabilities.ownership, false); assert.equal(jev.process, null);
  assert.equal(processLayer('node /tools/ops/backlog_observer.mjs').layer, 'infra');
});
test('a session\'s transcript folders are probed once, then reused until the locate window passes', t => {
  const root = mkdtempSync(join(tmpdir(), 'orbit-harness-locate-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const sessions = join(root, 'sessions'), projects = join(root, 'projects'), started = 1000;
  for (const dir of [sessions, ...['a', 'b', 'c'].map(name => join(projects, name))]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(sessions, '900001.json'), JSON.stringify({ pid: 900001, startedAt: started * 1000, sessionId: 'located', status: 'busy' }));
  const env = { HOME: root, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: projects };
  let now = 5_000_000, listed = 0;
  const reader = new TranscriptObservations(null, { now: () => now });
  const read = () => collect({ worktrees: ['/fixture/project'], main: '', env, transcripts: reader, now: Math.floor(now / 1000),
    processes: [{ pid: 900001, ppid: 1, started, cwd: '/fixture/project', args: 'claude' }] }).agents.get('claude:900001');
  // No transcript yet: every collection probes, so the first one shows at once.
  read(); read(); assert.equal(reader.stats.locates, 2);
  writeFileSync(join(projects, 'b', 'located.jsonl'), line({ message: { model: 'first-model', content: [] } }));
  assert.equal(read().model, 'first-model'); assert.equal(reader.stats.locates, 3);
  // Found: later collections reuse the folder, and still read what is appended to it.
  appendFileSync(join(projects, 'b', 'located.jsonl'), line({ message: { model: 'second-model', content: [] } }));
  now += 2000; assert.equal(read().model, 'second-model'); assert.equal(reader.stats.locates, 3);
  assert.deepEqual(reader.folders(projects, 'located', () => { listed++; return ['a', 'b', 'c']; }), ['b']); assert.equal(listed, 0);
  // A transcript in a second folder shows once the window passes, not before.
  writeFileSync(join(projects, 'c', 'located.jsonl'), line({ message: { model: 'third-model', content: [] } }));
  now += LOCATE_MS - 2001; assert.equal(read().model, 'second-model');
  now += 1; assert.equal(read().model, 'third-model'); assert.equal(reader.stats.locates, 4);
  // A direct read keeps probing every folder: an action never reads the remembered ones.
  assert.equal(collect({ worktrees: [], main: '', env, now: Math.floor(now / 1000), processes: [{ pid: 900001, ppid: 1, started, cwd: '/x', args: 'claude' }] }).agents.size, 1);
  now += 30000; reader.prune(); assert.equal(reader.locations.size, 0);
});
