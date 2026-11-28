// Exercise the launcher and the worker's chain commands in providerLaunch's scratch checkout and HOME.
// The executable replays the init and result captured by the live agy 1.5.18 requalification, and reports the build the
// adapter is checked against (AGY_CHECKED), so a requalification on a newer agy does not leave this fixture refused.
import './helpers/chain-project.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { providerLaunch, waitExit } from './helpers/provider-launch.mjs';
import { prepareGoogleHome } from '../lib/router/provider-home.mjs';
import { readLog } from '../chain/run.mjs';
import { AGY_CHECKED } from '../lib/antigravity-adapter.mjs';

const engine = { provider: 'antigravity', model: 'gemini-4-carbon-medium', model_provider: 'google' };
const stream = readFileSync(new URL('./fixtures/antigravity/success.ndjson', import.meta.url), 'utf8').trim().split('\n');
const init = JSON.parse(stream[0]), result = JSON.parse(stream.at(-1));
const session = init.conversation_id;
// The 1.5.18 capture of success.ndjson (T-MWXIG6T3TR3C): thinking_tokens sit inside output, so output stays 272.
const tokens = { input: 14402, cache_creation: 0, cache_read: 15709, output: 272 };
const cost = 0.06619;
const endFields = { unit: 1, closed: [], routed: [], pr: null, merge_sha: null, cost_usd: 99 };

function worker(t, mode = 'complete', expectedStatus = 0) {
  return providerLaunch(t, 'antigravity', mode, { engine, expectedStatus, setup({ home, env }) {
    if (mode !== 'missing-home') prepareGoogleHome({ env });
    if (mode !== 'missing-key') env.GEMINI_API_KEY = 'fixture';
    env.ORBIT_ANTIGRAVITY_GITHUB_TOKEN = 'github_pat_fixture';
    const binary = (name, code) => writeFileSync(join(home, 'bin', name), code, { mode: 0o755 });
    for (const name of ['gh', 'codex', 'mirror', 'claude']) binary(name, '#!/bin/sh\nexit 97\n');
    binary('agy', `#!/usr/bin/env node
const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path');
const env = process.env; // env-allow: fixture CLI receives only the launcher's test environment
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log(env.FAKE_MODE === 'wrong-build' ? '0.0.0' : ${JSON.stringify(AGY_CHECKED.version)}); return; }
fs.writeFileSync(path.join(env.FAKE_HOME, 'argv.json'), JSON.stringify({ args, home: env.HOME, cwd: process.cwd(),
  placeholder: env.CHAIN_SESSION_ID ?? null, key: env.GEMINI_API_KEY === 'fixture' }), { flag: 'wx' });
const init = ${JSON.stringify(init)}, result = ${JSON.stringify(result)};
init.init.model = args[args.indexOf('--model') + 1];
console.log(JSON.stringify(init));
const timer = setInterval(() => {
  if (!fs.existsSync(env.CHAIN_SESSION_FILE)) return;
  clearInterval(timer);
  const run = (...args) => cp.execFileSync(process.execPath, [path.join(env.ORBIT_HOME, 'chain', 'run.mjs'), ...args]);
  run('ack', env.CHAIN_RUN_ID, '--goal', 'finish the fixture unit');
  if (env.FAKE_MODE === 'answer-only') {
    result.result.response = "The file said: You've hit your weekly limit";
    console.log(JSON.stringify(result)); return;
  }
  if (env.FAKE_MODE === 'timeout') { setInterval(() => {}, 1000); return; }
  run('log', env.CHAIN_RUN_ID, 'unit-end', '--json', JSON.stringify(${JSON.stringify(endFields)}));
  if (env.FAKE_MODE === 'unknown') delete result.result.usage;
  console.log(JSON.stringify(result));
}, 10);
`);
  } });
}

test('an Antigravity BATCH unit runs one agy turn and logs its usage', async t => {
  const f = worker(t);
  await waitExit(f.pid);
  const entries = readLog(f.dir);
  const launched = entries.find(e => e.event === 'agent-launched');
  assert.deepEqual(f.argv.args, ['-p', readFileSync(join(f.dir, 'handover-1.md'), 'utf8'), '--output-format', 'stream-json',
    '--model', engine.model, '--effort', 'medium', '--dangerously-skip-permissions', '--print-timeout', '60m']);
  assert.equal(f.argv.cwd, realpathSync(f.root));
  assert.equal(f.argv.home, join(f.home, '.orbit', 'router', 'workers', 'google'));
  assert.equal(f.argv.placeholder, null);
  assert.equal(f.argv.key, true);
  assert.equal(launched.session_id, session);
  assert.equal(launched.provider, 'antigravity');
  assert.equal(launched.model_provider, 'google');
  assert.equal(launched.cli_version, AGY_CHECKED.version);
  assert.equal(launched.budget_usd, null);
  assert.equal(launched.agent_minutes, 60);
  assert.match(f.launched.stdout, new RegExp(`session=${session} guard=none`));
  const ack = entries.find(e => e.event === 'agent-start');
  assert.equal(ack.session_id, session);
  const ended = entries.find(e => e.event === 'unit-end');
  assert.equal(ended.cost_usd, null, 'result was still pending at unit-end');
  assert.equal(entries.find(e => e.event === 'agent-exited').state, 'answered');
  const final = entries.find(e => e.event === 'agent-usage');
  assert.equal(final.session_id, session);
  assert.deepEqual(final.usage, tokens);
  assert.equal(final.cost_usd, cost);
  const log = join(f.dir, `agent-1-${session}.log`);
  for (const args of [['--session', session, '--log', log], ['--transcript', log]]) {
    const usage = spawnExited(process.execPath, [join(import.meta.dirname, '../chain/usage.mjs'), '--provider', 'antigravity', ...args, '--json'],
      { env: f.env, cwd: f.root, encoding: 'utf8' });
    assert.equal(usage.status, 0, usage.stderr);
    assert.deepEqual(JSON.parse(usage.stdout), { tokens, model: engine.model, cost_usd: cost });
  }
  // A unit-end written once the result is present reads the same native stream.
  const late = f.cli('log', 'provider-run', 'unit-end', '--session', session, '--json', JSON.stringify(endFields));
  assert.equal(late.status, 0, late.stderr);
  assert.equal(JSON.parse(late.stdout).cost_usd, cost);
});

for (const [mode, reason] of [['missing-home', /worker home.*does not exist/], ['missing-key', /GEMINI_API_KEY is not set/],
  ['wrong-build', new RegExp(`not the release.*${AGY_CHECKED.version.replaceAll('.', '\\.')}`)]]) {
  test(`Antigravity refuses ${mode} before holding or publishing a worker`, t => {
    const f = worker(t, mode, 1);
    assert.match(f.launched.stderr, reason);
    assert.equal(f.argv, null);
    assert.deepEqual(readdirSync(f.dir).filter(name => /^(agent-|\.session-|\.launch-hold|launch-)/.test(name)), []);
    assert.ok(readLog(f.dir).every(e => e.event !== 'agent-launched'));
  });
}

test('an Antigravity result without usage keeps the session cost unknown', async t => {
  const f = worker(t, 'unknown');
  await waitExit(f.pid);
  const entries = readLog(f.dir);
  assert.equal(entries.find(e => e.event === 'unit-end').cost_usd, null);
  assert.equal(entries.find(e => e.event === 'agent-exited').state, 'answered');
  assert.ok(entries.every(e => e.event !== 'agent-usage'));
});

test('the Antigravity monitor enforces agent_minutes when agy ignores its print timeout', async t => {
  const f = worker(t, 'timeout');
  await waitExit(f.pid);
  const entries = readLog(f.dir);
  assert.equal(f.argv.args.at(-1), '0.1m');
  assert.equal(entries.find(e => e.event === 'agent-time-limit').minutes, 0.1);
  assert.equal(entries.find(e => e.event === 'agent-exited').state, 'interrupted');
  assert.ok(entries.every(e => e.event !== 'unit-end'));
});

test('an Antigravity answer without unit-end recovers even when the answer quotes a Claude quota notice', async t => {
  const f = worker(t, 'answer-only');
  await waitExit(f.pid);
  const next = f.cli('next', 'provider-run');
  assert.equal(next.status, 0, next.stderr);
  const decision = JSON.parse(next.stdout);
  assert.equal(decision.action, 'recover');
  assert.equal(decision.unit, 1);
});
