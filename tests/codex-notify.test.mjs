import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = resolve(import.meta.dirname, '..');
const session = '11111111-2222-4333-8444-555555555555';
const other = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const count = (usage) => ({ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: usage } } });
const usage = { input_tokens: 1200, cached_input_tokens: 900, output_tokens: 45 };
const expected = { input: 300, output: 45, cache_read: 900, cache_create: 0 };

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-codex-notify-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const codexHome = join(home, '.codex');
  mkdirSync(codexHome);
  const notifier = join(codexHome, 'orbit-notify.sh');
  copyFileSync(join(root, 'codex/orbit-notify.sh'), notifier);
  copyFileSync(join(root, 'plugin/lib/session_record.py'), join(codexHome, 'orbit-session-record.py'));
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: '', OPS_CODEX_SESSIONS: '' };
  const rollout = (events, id = session, sessions = join(codexHome, 'sessions')) => {
    const dir = join(sessions, '2026', '10', '23');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `rollout-2026-10-23T00-00-00-${id}.jsonl`);
    writeFileSync(file, events.map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('\n') + '\n');
    return file;
  };
  const notify = (id = session, args = []) => {
    const payload = JSON.stringify({ type: 'agent-turn-complete', 'thread-id': id, 'turn-id': 'turn-1', cwd: home, 'input-messages': ['Implement usage logging'] });
    const result = spawnExited('bash', [notifier, ...args, payload], { env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const records = readFileSync(join(home, '.claude/logs/orbit-sessions.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    const record = records.at(-1);
    assert.equal(record.engine, 'codex');
    assert.equal(record.session_id, id);
    assert.equal(Object.hasOwn(record, 'cost_usd'), false, 'subscription usage is never priced');
    return record;
  };
  return { home, env, rollout, notify };
}

test('installed notifier records the last valid cumulative rollout counts in disjoint buckets', t => {
  const f = fixture(t);
  const file = f.rollout([
    count({ input_tokens: 100, cached_input_tokens: 50, output_tokens: 10 }),
    count(usage),
    count(null), null, [], '{partial tail',
  ]);
  const record = f.notify();
  assert.deepEqual(record.tokens, expected);
  assert.equal(record.usage_export, basename(file));
  assert.equal(record.turns, 1);
});

for (const [name, events] of [
  ['missing rollout', null],
  ['rollout without counts', [{ type: 'session_meta', payload: { id: session } }]],
  ['malformed counts', [count({ input_tokens: 10, cached_input_tokens: 11, output_tokens: 2 }), count({ input_tokens: '10', output_tokens: 2 }), count({ input_tokens: 10, output_tokens: -1 }), count({ input_tokens: true, output_tokens: 2 }), count({ input_tokens: 1.5, output_tokens: 2 })]],
]) test(`notifier preserves unknown usage for ${name}`, t => {
  const f = fixture(t);
  if (events) f.rollout(events);
  const record = f.notify();
  assert.equal(record.tokens, null);
  assert.equal(record.usage_export, 'usage_export_unavailable');
});

test('notifier never borrows another thread or a near-matching rollout', t => {
  const f = fixture(t);
  f.rollout([count(usage)], other);
  f.rollout([count(usage)], `prefix-${session}-suffix`);
  assert.equal(f.notify().tokens, null);
  assert.equal(f.notify('../invalid').tokens, null);
});

for (const [name, counts, tokens] of [
  ['zero counts', { input_tokens: 0, output_tokens: 0 }, { input: 0, output: 0, cache_read: 0, cache_create: 0 }],
  ['uncached input', { input_tokens: 12, output_tokens: 3 }, { input: 12, output: 3, cache_read: 0, cache_create: 0 }],
  ['cache alias', { input_tokens: 20, cache_read_input_tokens: 8, output_tokens: 4 }, { input: 12, output: 4, cache_read: 8, cache_create: 0 }],
]) test(`notifier maps ${name} using the chain token convention`, t => {
  const f = fixture(t);
  f.rollout([count(counts)]);
  assert.deepEqual(f.notify().tokens, tokens);
});

for (const key of ['CODEX_HOME', 'OPS_CODEX_SESSIONS']) test(`notifier honours ${key} for exact-thread lookup`, t => {
  const f = fixture(t);
  f.env[key] = join(f.home, 'custom codex');
  f.rollout([count(usage)], session, key === 'CODEX_HOME' ? join(f.env[key], 'sessions') : f.env[key]);
  assert.deepEqual(f.notify().tokens, expected);
});

test('unreadable rollout content keeps the record and chained notifier', t => {
  const f = fixture(t);
  const file = f.rollout([]);
  writeFileSync(file, Buffer.from([0xff]));
  const chained = join(f.home, 'chain.sh');
  const chainedPayload = join(f.home, 'chained.json');
  writeFileSync(chained, '#!/bin/sh\nprintf "%s" "$2" > "$1"\n');
  const record = f.notify(session, ['--chain', 'sh', chained, chainedPayload]);
  assert.equal(record.tokens, null);
  assert.equal(record.usage_export, 'usage_export_unavailable');
  assert.equal(JSON.parse(readFileSync(chainedPayload, 'utf8'))['thread-id'], session);
});
