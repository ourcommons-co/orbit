// The steer probe (docs/research/morse-codex-steer/probe.mjs) against a fixture app-server: what it sends, what it
// counts as told, and that a server which refuses or never answers ends the case with its child gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { assess, runCase, steerParams } from '../docs/research/morse-codex-steer/probe.mjs';

// A fixture app-server: one turn, one command item, then (after a steer or 300 ms) a final message and completion.
// `refuse` answers every steer with an error, `hang` never ends the turn.
const SERVER = String.raw`
const { createInterface } = require('node:readline');
const mode = process.argv[1];
const out = (m) => process.stdout.write(JSON.stringify(m) + '\n');
let told = 'none', done = false;
const finish = () => {
  if (done || mode === 'hang') return;
  done = true;
  const item = { type: 'agentMessage', id: 'm', text: 'NONCE=' + told };
  out({ method: 'item/completed', params: { threadId: 'thr', turnId: 'turn_1', item } });
  out({ method: 'turn/completed', params: { threadId: 'thr', turn: { id: 'turn_1', status: 'completed', items: [item], error: null } } });
};
process.on('SIGTERM', () => { if (mode !== 'hang') process.exit(0); });
createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (m.method === 'initialize') out({ id: m.id, result: {} });
  else if (m.method === 'thread/start') out({ id: m.id, result: { thread: { id: 'thr', cliVersion: 'x' } } });
  else if (m.method === 'turn/start') {
    out({ id: m.id, result: { turn: { id: 'turn_1', status: 'inProgress' } } });
    out({ method: 'item/completed', params: { threadId: 'thr', turnId: 'turn_1', item: { type: 'commandExecution', id: 'c1' } } });
    setTimeout(finish, 300);
  } else if (m.method === 'turn/steer') {
    if (mode === 'refuse' || done || m.params.expectedTurnId !== 'turn_1') return out({ id: m.id, error: { code: -32600, message: 'no active turn to steer' } });
    told = m.params.input[0].text.match(/[0-9a-f]{12}/)?.[0] ?? 'none';
    out({ id: m.id, result: { turnId: 'turn_1' } });
  }
});`;
const children = [];
const server = (mode) => () => { const c = spawn(process.execPath, ['-e', SERVER, mode], { stdio: ['pipe', 'pipe', 'ignore'] }); children.push(c); return c; };
const one = (name, mode, over = {}) => runCase({ name, spawnServer: server(mode), prompt: 'go', notice: 'the code is 0123456789ab', steerAt: 'first-command', timeoutMs: 5000, ...over });
const passing = async () => [
  await one('steered', 'ok', {}), await one('steered', 'ok'), await one('steered', 'ok'),
  await one('no-steer', 'ok', { steerAt: null }),
  await one('wrong-turn', 'ok', { expectedTurnId: 'not-this-turn' }),
  await one('after-completed', 'ok', { steerAt: 'completed' }),
].map((c) => ({ ...c, nonce: '0123456789ab' }));

test('params carry expectedTurnId and plain text input', () => {
  assert.deepEqual(steerParams({ threadId: 'thr', turnId: 'turn_1', text: 'hello' }),
    { threadId: 'thr', expectedTurnId: 'turn_1', input: [{ type: 'text', text: 'hello' }] });
});

test('a steered turn is told in the same turn, and every control holds', async () => {
  const cases = await passing();
  assert.deepEqual(assess(cases), { pass: true, reasons: [] });
  assert.deepEqual(cases[0].turnIds, ['turn_1']);
  assert.deepEqual(cases[0].steerResult, { turnId: 'turn_1' });
  assert.equal(cases[0].final, 'NONCE=0123456789ab');
  assert.equal(cases[3].final, 'NONCE=none');
});

test('a steer refused as the turn ends surfaces as steerError', async () => {
  const refused = await one('steered', 'refuse');
  assert.match(refused.steerError, /no active turn/);
  assert.equal(refused.steerResult, null);
  const late = await one('after-completed', 'ok', { steerAt: 'completed' });
  assert.match(late.steerError, /no active turn/);
});

test('assess fails when the nonce appears only in a second turn, and when the no-steer case says a nonce', async () => {
  const cases = await passing();
  assert.equal(assess([{ ...cases[0], turnIds: ['turn_1', 'turn_2'] }, ...cases.slice(1)]).pass, false);
  assert.equal(assess(cases.map((c) => (c.name === 'no-steer' ? { ...c, final: 'NONCE=0123456789ab' } : c))).pass, false);
});

test('assess fails when a case is missing or was not steered three times', async () => {
  const cases = await passing();
  assert.equal(assess(cases.slice(1)).pass, false);
  for (const name of ['no-steer', 'wrong-turn', 'after-completed']) assert.equal(assess(cases.filter((c) => c.name !== name)).pass, false, name);
});

test('the unprimed case never changes pass', async () => {
  const cases = await passing();
  assert.equal(assess([...cases, { name: 'unprimed', turnIds: [], steerResult: null, steerError: 'x', final: 'blue', exit: null }]).pass, true);
});

test('a server that never answers ends at timeoutMs with its child gone', async () => {
  const r = await one('steered', 'hang', { timeoutMs: 600 });
  assert.equal(r.timedOut, true);
  const child = children.at(-1);
  assert.ok(child.exitCode !== null || child.signalCode !== null, 'the child outlived its case');
});
