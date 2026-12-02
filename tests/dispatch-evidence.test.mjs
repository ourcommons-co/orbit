// Exercise the real monitor and backlog CLI; only the provider executable is a fixture process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionActuals } from '../ops/task_actuals.mjs';
import { actualsErrors, create } from '../ops/backlog_cli.mjs';
import { transcriptCandidates } from '../chain/context-pct.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SESSION = 'aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb';
const jsonl = rows => rows.map(row => JSON.stringify(row)).join('\n') + '\n';
const assistant = (id, input, extra = {}) => ({ type: 'assistant', ...extra,
  message: { id, model: 'claude-opus-5-5', usage: { input_tokens: input, cache_creation_input_tokens: 2000, cache_read_input_tokens: 3000, output_tokens: 1000 } } });
const claude = jsonl([assistant('first', 4000), assistant('last', 194000), assistant('last', 194000),
  assistant('side', 494000, { isSidechain: true }),
  { type: 'result', result: 'finished' }]);
const codex = jsonl([
  { type: 'thread.started', thread_id: SESSION },
  { type: 'turn_context', payload: { model: 'fixture-codex' } },
  ...[10000, 50000].map(input => ({ type: 'event_msg', payload: { type: 'token_count', info: {
    total_token_usage: { input_tokens: input, cached_input_tokens: 5000, output_tokens: 2000 },
    last_token_usage: { input_tokens: input, cached_input_tokens: 5000, output_tokens: 2000 }, model_context_window: 200000,
  } } })),
]);
const noContext = jsonl([{ type: 'thread.started', thread_id: SESSION },
  { type: 'turn.completed', usage: { input_tokens: 100, cached_input_tokens: 30, output_tokens: 20 } }]);

function fixture(t, provider, text, { unreadable = false, persisted = false, code = 0 } = {}) {
  // project() uses ops-fixture adoption, a scratch git repository and temporary HOME.
  const p = project(t), task = create(p.b, { title: 'Dispatch evidence' });
  const state = join(p.base, 'state'), id = 'dispatch-evidence-1', dir = join(state, 'dispatch', id);
  mkdirSync(dir, { recursive: true });
  Object.assign(p.env, { ...withoutOrbitEnv(p.env), ORBIT_STATE_DIR: state, ORBIT_DISPATCH_RUN: id });
  const run = { id, task: task.id, worktree: p.main, provider, session: provider === 'claude' ? SESSION : null };
  writeFileSync(join(dir, 'run.json'), JSON.stringify(run));
  writeFileSync(join(dir, 'brief.md'), 'Fixture brief');
  if (persisted) {
    const file = provider === 'claude' ? transcriptCandidates(SESSION, { cwd: p.main, main: p.main, env: p.env })[0]
      : join(p.env.HOME, '.codex', 'sessions', `rollout-${SESSION}.jsonl`);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
    text = provider === 'codex' ? jsonl([{ type: 'thread.started', thread_id: SESSION }]) : '';
  }
  const binary = join(p.main, 'bin', provider);
  writeFileSync(binary, `#!${process.execPath}\nconst fs = require('node:fs');\n` +
    (unreadable
      ? `fs.unlinkSync(${JSON.stringify(join(dir, 'events.jsonl'))}); fs.mkdirSync(${JSON.stringify(join(dir, 'events.jsonl'))});\n`
      : `fs.writeSync(1, ${JSON.stringify(text)});\n`) + `process.exit(${code});\n`);
  chmodSync(binary, 0o755);
  p.env.PATH = `${join(p.main, 'bin')}:${p.env.PATH}`;
  const result = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'monitor', dir],
    { cwd: p.main, env: p.env, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 0, result.stderr);
  const exit = JSON.parse(readFileSync(join(dir, 'exit.json'), 'utf8'));
  assert.equal(exit.code, code);
  assert.equal(exit.signal, null);
  const evidence = JSON.parse(readFileSync(join(dir, 'evidence.json'), 'utf8'));
  assert.equal(evidence.ended, exit.ended);
  assert.ok(Number.isFinite(Date.parse(evidence.ended)));
  const close = p.cli(['done', task.id, '--json']);
  assert.equal(close.status, 0, close.stderr);
  assert.equal(JSON.parse(close.stdout).data.status, 'DONE');
  const report = p.cli(['actuals', '--json']);
  assert.equal(report.status, 0, report.stderr);
  const rows = JSON.parse(report.stdout).data;
  const actuals = rows.find(row => row.id === task.id).actuals;
  const lint = p.cli(['lint']);
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
  return { evidence, actuals, close, log: readFileSync(join(dir, 'stderr.log'), 'utf8') };
}

test('AC1/AC2: Claude retains deduplicated usage and cost, and the last main-chain context reading', t => {
  const { evidence, actuals } = fixture(t, 'claude', claude);
  const usage = { input: 692000, cache_creation: 6000, cache_read: 9000, output: 3000 };
  assert.deepEqual(actuals, { session: SESSION, harness: 'claude', model: 'claude-opus-5-5', usage, cost_usd: 2.8598, context_pct: 20 });
  assert.deepEqual(evidence, { provider: 'claude', skill_loads: [], model: 'claude-opus-5-5', usage, cost_usd: 2.8598, context_pct: 20, ended: evidence.ended });
});

test('AC1/AC2: Codex reads its persisted rollout for the latest cumulative tokens and context', t => {
  const { evidence, actuals } = fixture(t, 'codex', codex, { persisted: true });
  const tokens = { input: 45000, cache_read: 5000, output: 2000 };
  assert.deepEqual(evidence, { provider: 'codex', skill_loads: [], model: 'fixture-codex', tokens, context_pct: 26, ended: evidence.ended });
  assert.deepEqual(actuals, { session: SESSION, harness: 'codex', model: 'fixture-codex', usage: tokens, context_pct: 26 });
});

test('AC1/AC2: a headless stream without context keeps usage and omits context, model and cost', t => {
  const { evidence, actuals } = fixture(t, 'codex', noContext);
  const tokens = { input: 70, cache_read: 30, output: 20 };
  assert.deepEqual(evidence, { provider: 'codex', skill_loads: [], tokens, ended: evidence.ended });
  assert.deepEqual(actuals, { session: SESSION, harness: 'codex', usage: tokens });
});

test('AC1/AC2: an unreadable transcript reports unknowns, writes identity evidence and preserves failure exit', t => {
  const { evidence, actuals, close, log } = fixture(t, 'claude', '', { unreadable: true, code: 7 });
  assert.deepEqual(evidence, { provider: 'claude', ended: evidence.ended });
  assert.deepEqual(actuals, { session: SESSION, harness: 'claude' });
  assert.match(log, /cannot read events/);
  assert.match(log, /session usage unavailable/);
  assert.match(close.stderr, /session usage unavailable/);
});

test('AC2: partial Claude usage preserves missing counters and cost while exposing the context reading', () => {
  const text = jsonl([{ type: 'assistant', message: { model: 'unknown-model', usage: { input_tokens: 200000 } } }]);
  assert.deepEqual(sessionActuals('claude', SESSION, text), { session: SESSION, harness: 'claude', model: 'unknown-model', usage: { input: 200000 }, context_pct: 20 });
});

test('AC2: actuals validation accepts measured zero and rejects invalid context readings', () => {
  for (const context_pct of [0, 25.5, 101]) assert.deepEqual(actualsErrors({ session: SESSION, harness: 'codex', context_pct }), []);
  for (const context_pct of [null, -1, Infinity, NaN, '25']) assert.match(actualsErrors({ session: SESSION, harness: 'codex', context_pct }).join('\n'), /actuals.context_pct/);
});

test('AC1/AC2: Claude without usage measurements omits context and usage instead of inventing zero', t => {
  const text = jsonl([{ type: 'assistant', message: { model: 'unknown-model', usage: {} } }]);
  const { evidence, actuals } = fixture(t, 'claude', text);
  assert.deepEqual(evidence, { provider: 'claude', skill_loads: [], model: 'unknown-model', ended: evidence.ended });
  assert.deepEqual(actuals, { session: SESSION, harness: 'claude', model: 'unknown-model' });
});
