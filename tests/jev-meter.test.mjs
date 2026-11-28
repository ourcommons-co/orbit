import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { jevMeter, jevMonth, meterFile, readMeter, recordJevUsage } from '../lib/router/jev-meter.mjs';
import { createSystemOneClient, inputTokensOf, resolveBackend } from '../lib/gates/systemone-client.mjs';

function fixture(t) {
  const HOME = mkdtempSync(join(tmpdir(), 'jev-meter-'));
  t.after(() => rmSync(HOME, { recursive: true, force: true }));
  return { HOME };
}
const nov = new Date(2026, 10, 9, 12).getTime(), dec = new Date(2026, 11, 1, 0, 5).getTime();

test('the meter keeps billed input tokens per local month and prices them at USD0.042/M', t => {
  const env = fixture(t);
  assert.deepEqual(jevMonth({ env, now: nov }), { month: '2026-11', input_tokens: 0, requests: 0, usd: 0 });
  recordJevUsage(1_000_000, { env, now: nov });
  recordJevUsage(500_000, { env, now: nov });
  recordJevUsage(2_000_000, { env, now: dec });
  for (const bad of [-1, 1.5, null, '3']) recordJevUsage(bad, { env, now: nov });
  assert.deepEqual(jevMonth({ env, now: nov }), { month: '2026-11', input_tokens: 1_500_000, requests: 2, usd: 0.063 });
  assert.equal(jevMonth({ env, now: dec }).requests, 1);
});

test('a damaged meter reads empty and is rewritten on the next record', t => {
  const env = fixture(t);
  mkdirSync(dirname(meterFile(env)), { recursive: true });
  writeFileSync(meterFile(env), '{ nope');
  assert.deepEqual(readMeter({ env }), { version: 1, months: {} });
  recordJevUsage(10, { env, now: nov });
  assert.equal(jevMonth({ env, now: nov }).input_tokens, 10);
});

test('only the TypeSafe door is metered', t => {
  const env = fixture(t);
  assert.equal(jevMeter(resolveBackend('openrouter'), env), null);
  assert.equal(jevMeter(resolveBackend('llamacpp'), env), null);
  assert.equal(typeof jevMeter(resolveBackend('typesafe'), env), 'function');
});

test('the client reports each parsed response\'s billed input tokens, valid or not, and a meter failure is not the caller\'s', async () => {
  assert.equal(inputTokensOf({ usage: { input_tokens: 7 } }), 7);
  for (const body of [{}, { usage: {} }, { usage: { input_tokens: -1 } }, { usage: { input_tokens: '7' } }, null]) assert.equal(inputTokensOf(body), null);
  const seen = [];
  const reply = body => async () => ({ status: 200, text: async () => JSON.stringify(body), headers: { get: () => null } });
  const client = transport => createSystemOneClient({ backend: resolveBackend('llamacpp'), transport, onUsage: n => seen.push(n) });
  const ok = await client(reply({ model: 'kev-4b', usage: { input_tokens: 12 } })).probe('{}', () => 1);
  assert.equal(ok.state, 'ok'); assert.equal(ok.input_tokens, 12);
  const invalid = await client(reply({ model: 'kev-4b', usage: { input_tokens: 5 } })).probe('{}', () => { throw new Error('bad'); });
  assert.notEqual(invalid.state, 'ok'); assert.equal(invalid.input_tokens, 5);
  await client(reply({ model: 'kev-4b', usage: { input_tokens: 3 } })).fanOut(['{}', '{}'], () => 1);
  assert.deepEqual(seen, [12, 5, 3, 3]);
  const throwing = createSystemOneClient({ backend: resolveBackend('llamacpp'), transport: reply({ usage: { input_tokens: 1 } }), onUsage: () => { throw new Error('disk'); } });
  assert.equal((await throwing.probe('{}', () => 1)).state, 'ok');
});
