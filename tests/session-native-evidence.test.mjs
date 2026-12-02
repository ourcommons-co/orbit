import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { readNativeSessionEvidence as read } from '../lib/session-native-evidence.mjs';
import { projectDir } from '../plugin/lib/claude-paths.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const UUID = 'e6bdc473-dc3d-40a7-a472-02bb849a7001';
const THREAD = '01a0f000-0000-7000-8000-000000000002';
const MIRROR = '9ba4cdf4c42d442189dd0937d0a62c56';

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'native-evidence-')));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const main = join(dir, 'project'), cwd = join(main, '.claude', 'worktrees', 'unit');
  const env = withoutOrbitEnv({ HOME: join(dir, 'home'), CLAUDE_CONFIG_DIR: join(dir, 'home', '.claude') });
  mkdirSync(cwd, { recursive: true });
  adoptFixture(main);
  return { main, cwd, env };
}

function write(file, ...rows) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
}

function verified({ provider, nativeId, store, cwd }, sources, lineage, parentId = null, extra = {}) {
  return { ok: true, provider, nativeId, store, cwd, sources, lineage, parentId, ...extra };
}

const unresolved = reason => ({ ok: false, reason });

test('Claude resolves a worktree transcript and a child scoped by its parent UUID', async t => {
  const { env, cwd } = fixture(t);
  const folder = projectDir(cwd, env), file = join(folder, UUID + '.jsonl');
  const root = { provider: 'claude', store: env.CLAUDE_CONFIG_DIR, nativeId: UUID, cwd };
  const row = { type: 'user', sessionId: UUID, cwd, isSidechain: false };
  write(file, { type: 'file-history-snapshot' }, row);
  assert.deepEqual(await read(root), verified(root, [file], 'root'));

  const child = { ...root, nativeId: 'a123b4', parentId: UUID };
  const sub = join(folder, UUID, 'subagents', 'agent-a123b4.jsonl');
  write(sub, { ...row, agentId: child.nativeId, isSidechain: true });
  assert.deepEqual(await read(child), verified(child, [sub], 'child', UUID));
  assert.deepEqual(await read({ ...child, parentId: THREAD }), unresolved('missing-evidence'));
  write(sub, { ...row, agentId: 'sibling', isSidechain: true });
  assert.deepEqual(await read(child), unresolved('record-mismatch'));
});

test('Claude refuses conflicting transcript metadata and duplicate project-folder copies', async t => {
  const { env, cwd, main } = fixture(t);
  const query = { provider: 'claude', store: env.CLAUDE_CONFIG_DIR, nativeId: UUID, cwd };
  const file = join(projectDir(cwd, env), UUID + '.jsonl');
  const row = { type: 'assistant', sessionId: UUID, cwd };
  write(file, { ...row, sessionId: THREAD });
  assert.deepEqual(await read(query), unresolved('record-mismatch'));
  write(file, { ...row, cwd: main });
  assert.deepEqual(await read(query), unresolved('record-mismatch'));
  write(file, row);
  write(join(projectDir(main, env), UUID + '.jsonl'), row);
  assert.deepEqual(await read(query), unresolved('ambiguous-evidence'));
});

function rollout(query, fields = {}, day = '01') {
  const file = join(query.store, 'sessions', '2026', '12', day, `rollout-stamp-${query.nativeId}.jsonl`);
  write(file, { type: 'session_meta', payload: { id: query.nativeId, cwd: query.cwd, ...fields } });
  return file;
}

test('Codex distinguishes two threads in one cwd and the same thread token in two homes', async t => {
  const { cwd, env } = fixture(t);
  const root = { provider: 'codex', store: join(env.HOME, '.orbit', 'router', 'workers', 'openai'), nativeId: UUID, cwd };
  const child = { ...root, nativeId: THREAD };
  const primary = { ...root, store: join(env.HOME, '.codex') };
  const rootFile = rollout(root, { source: 'exec' });
  const childFile = rollout(child, { session_id: UUID, parent_thread_id: UUID, source: { subagent: { thread_spawn: { parent_thread_id: UUID } } } });
  const otherFile = rollout(primary);
  assert.deepEqual(await read(root), verified(root, [rootFile], 'root'));
  assert.deepEqual(await read(child), verified(child, [childFile], 'child', UUID));
  assert.deepEqual(await read(primary), verified(primary, [otherFile], 'unknown'));
});

test('Codex requires its rollout header to agree on thread, workspace and parent', async t => {
  const { cwd, main, env } = fixture(t);
  const query = { provider: 'codex', store: join(env.HOME, '.codex'), cwd, nativeId: THREAD };
  for (const fields of [{ id: UUID }, { cwd: main }, { parent_thread_id: THREAD },
    { parent_thread_id: UUID, source: { subagent: { thread_spawn: { parent_thread_id: '6ba7b811-9dad-11d1-80b4-00c04fd430c8' } } } }]) {
    rollout(query, fields);
    assert.deepEqual(await read(query), unresolved('record-mismatch'));
  }
  rollout(query, { source: 'cli' });
  rollout(query, { source: 'cli' }, '02');
  assert.deepEqual(await read(query), unresolved('ambiguous-evidence'));
});

test('Mirror checks the hosted launch and every native cwd/model pair for the exact conversation', async t => {
  const { cwd, env, main } = fixture(t);
  const store = join(env.HOME, '.mirror', 'cli.db'), recordFile = join(main, '.orbit', 'mirror', 'unit', 'record.json');
  const query = { provider: 'mirror', nativeId: MIRROR, cwd, store, recordFile, hostedProvider: 'reflection' };
  const launch = { harness: 'mirror', session: MIRROR, model: 'beam', provider: 'reflection', worktree: cwd };
  write(recordFile, launch);
  mkdirSync(dirname(store), { recursive: true });
  const db = new DatabaseSync(store);
  t.after(() => db.close());
  db.exec('CREATE TABLE cli_user_messages (conversation_id TEXT, cwd TEXT, model TEXT, sequence INTEGER)');
  const row = db.prepare('INSERT INTO cli_user_messages VALUES (?, ?, ?, ?)');
  row.run('a'.repeat(32), cwd, launch.model, 1);
  assert.deepEqual(await read(query), unresolved('missing-evidence'));
  row.run(MIRROR, cwd, launch.model, 1);
  row.run(MIRROR, cwd, launch.model, 2);
  assert.deepEqual(await read(query), verified(query, [recordFile, store], 'unknown', null, { hostedProvider: 'reflection' }));
  assert.deepEqual(await read({ ...query, hostedProvider: 'openrouter' }), unresolved('record-mismatch'));
  for (const patch of [{ session: 'a'.repeat(32) }, { worktree: main }, { model: 'another-model' }]) {
    write(recordFile, { ...launch, ...patch });
    assert.deepEqual(await read(query), unresolved('record-mismatch'));
  }
  write(recordFile, launch);
  db.prepare('UPDATE cli_user_messages SET cwd = ? WHERE conversation_id = ?').run(main, MIRROR);
  assert.deepEqual(await read(query), unresolved('record-mismatch'));
  db.prepare('UPDATE cli_user_messages SET cwd = ? WHERE conversation_id = ?').run(cwd, MIRROR);
  row.run(MIRROR, main, launch.model, 3);
  assert.deepEqual(await read(query), unresolved('ambiguous-evidence'));
});

test('Antigravity binds a stream ID to its launch cwd and worker home before run.json has a session', async t => {
  const { cwd, env, main } = fixture(t);
  const store = join(env.HOME, '.orbit', 'router', 'workers', 'google'), runDir = join(main, '.orbit', 'dispatch', 'unit');
  mkdirSync(store, { recursive: true });
  const query = { provider: 'antigravity', nativeId: UUID, cwd, store, runDir };
  const run = { provider: 'antigravity', worktree: cwd, route: { workerHome: store }, session: null };
  const record = join(runDir, 'run.json'), events = join(runDir, 'events.jsonl');
  write(record, run);
  const init = { event: 'init', conversation_id: UUID, init: { cwd } };
  write(events, init, { event: 'step_update', step_update: { conversation_id: UUID } });
  assert.deepEqual(await read(query), verified(query, [record, events], 'unknown'));
  assert.deepEqual(await read({ ...query, store: env.HOME }), unresolved('record-mismatch'));
  write(record, { ...run, session: THREAD });
  assert.deepEqual(await read(query), unresolved('record-mismatch'));
  write(record, { ...run, session: UUID });
  write(events, init, { event: 'result', result: { conversation_id: THREAD } });
  assert.deepEqual(await read(query), unresolved('record-mismatch'));
  write(events, { ...init, init: { cwd: main } });
  assert.deepEqual(await read(query), unresolved('record-mismatch'));
  write(events, { event: 'result', result: { response: JSON.stringify(init) } });
  assert.deepEqual(await read(query), unresolved('missing-evidence'));
  write(events, { event: 'result', conversation_id: UUID, result: null });
  assert.deepEqual(await read(query), unresolved('malformed-evidence'));
});

test('A rollout link into a different worker store cannot bind the selected store', async t => {
  const { cwd, env } = fixture(t);
  const query = { provider: 'codex', nativeId: UUID, store: join(env.HOME, 'worker-a'), cwd };
  const path = rollout(query), foreign = rollout({ ...query, store: join(env.HOME, 'worker-b') });
  rmSync(path);
  symlinkSync(foreign, path);
  assert.deepEqual(await read(query), unresolved('scope-mismatch'));
});

test('Malformed IDs and absent scope are refused before any store lookup', async t => {
  const { cwd } = fixture(t);
  for (const provider of ['claude', 'codex', 'mirror', 'antigravity']) {
    const query = { provider, store: cwd, cwd };
    assert.deepEqual(await read({ ...query, nativeId: '-'.repeat(36) }), unresolved('invalid-id'));
    assert.deepEqual(await read({ ...query, store: undefined, nativeId: UUID }), unresolved('invalid-scope'));
  }
  assert.deepEqual(await read({ provider: 'claude', cwd, store: cwd, parentId: UUID, nativeId: '../child' }), unresolved('invalid-id'));
});

test('Missing, malformed and unreadable records have explicit unresolved results', async t => {
  const { cwd, env } = fixture(t);
  const query = { provider: 'codex', store: join(env.HOME, '.codex'), cwd, nativeId: UUID };
  assert.deepEqual(await read(query), unresolved('missing-evidence'));
  const file = rollout(query);
  writeFileSync(file, '{"type":"session_meta"');
  assert.deepEqual(await read(query), unresolved('malformed-evidence'));
  rmSync(file);
  mkdirSync(file);
  assert.deepEqual(await read(query), unresolved('unreadable-evidence'));
});
