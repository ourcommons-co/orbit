import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';
import { qualify, discover, hookConfiguration } from '../lib/durable-plan-codex-capability.mjs';
import { codexFixture, discoveryResponses } from './helpers/durable-plan-codex-fixture.mjs';
import { actor, task } from './helpers/durable-plan-fixture.mjs';

// Execute the emitted command with its provider envelope, including killing descendants on expiry.
function configuredHook(f, payload, extra = {}) {
  const { command, timeout } = hookConfiguration().hooks[payload.hook_event_name][0].hooks[0];
  return new Promise((resolve, reject) => {
    const child = spawn('/bin/sh', ['-c', `exec ${command}`], {
      cwd: f.worktree, env: { ...f.env, ...extra }, detached: true, stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '', expired = false;
    // clock-allow: enforce the generated provider hook timeout, not a test-only allowance
    const timer = setTimeout(() => {
      expired = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') reject(e); }
    }, timeout * 1000);
    child.stdout.on('data', c => { stdout += c; });
    child.stderr.on('data', c => { stderr += c; });
    child.stdin.on('error', reject);
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr, signal, expired });
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

function versionFixture(f, body) {
  writeFileSync(join(f.root, 'bin', 'codex'), `#!${process.execPath}
if (process.argv[2] === '--version') {
  ${body}
  console.log('codex-cli 0.167.0');
} else require('./server.cjs');
`, { mode: 0o755 });
}

test('a slow first Codex version read survives the durable-plan hook envelope', async t => {
  const f = codexFixture(t); f.seed();
  versionFixture(f, `
    // clock-allow: reproduce a seven-second first-launch version read inside the actual hook
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 7000);
  `);
  const result = await configuredHook(f, f.start('startup', 'slow-first'), { ORBIT_PLAN_BINDING: 'task:' + task.id });
  assert.equal(result.expired, false, `configured hook envelope expired: ${JSON.stringify(result)}`);
  assert.match(f.context(result), /Current: \[build\]/);
  assert.ok(f.show().attachments.some(a => a.writer.session_id === 'slow-first'));
  const timeouts = Object.values(hookConfiguration().hooks).map(rows => rows[0].hooks[0].timeout);
  assert.ok(timeouts.every(timeout => timeout === timeouts[0]), 'every discovery caller needs the same envelope');
});

test('a durable-plan version timeout reports fallback within the hook envelope and permits recovery', async t => {
  const f = codexFixture(t); f.seed();
  const before = f.recordBytes();
  const cache = () => readdirSync(f.home, { recursive: true }).filter(p => p.includes('codex-delivered/') && p.endsWith('.json'))
    .sort().map(p => [p, readFileSync(join(f.home, p), 'utf8')]);
  const beforeCache = cache();
  versionFixture(f, `
    // clock-allow: never answer; the real shared version-probe bound must terminate this process
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
  `);
  const payload = f.prompt('timeout-first'), extra = { ORBIT_PLAN_BINDING: 'task:' + task.id };
  const result = await configuredHook(f, payload, extra);
  assert.equal(result.expired, false, `configured hook envelope expired: ${JSON.stringify(result)}`);
  assert.match(f.context(result), /native adapter unavailable: codex --version did not answer within 15 s.*orbit plan update/s);
  assert.equal(f.recordBytes(), before, 'timeout must not attach the thread or change its plan');
  assert.deepEqual(cache(), beforeCache, 'timeout must not cache a successful delivery or unknown version');
  versionFixture(f, '');
  assert.match(f.context(await configuredHook(f, payload, extra)), /Current: \[build\]/);
  assert.ok(f.show().attachments.some(a => a.writer.session_id === 'timeout-first'));
});

test('qualified version requires explicit update_plan enable plus all reviewed project hooks', t => {
  const f = codexFixture(t), d = discoveryResponses(f.worktree);
  for (const version of ['codex-cli 0.166.0', 'codex-cli 0.167.0']) assert.equal(qualify({ version, cwd: f.worktree, ...d }).supported, true);
  for (const version of [undefined, 'codex-cli 0.165.0', 'codex-cli 0.168.0', 'codex-cli 0.167.0 ']) assert.equal(qualify({ version, cwd: f.worktree, ...d }).supported, false);
  for (const value of [false, undefined]) {
    const copy = structuredClone(d); copy.config.layers[0].config.tools.update_plan.enabled = value;
    assert.equal(qualify({ version: 'codex-cli 0.166.0', cwd: f.worktree, ...copy }).supported, false);
  }
});

test('disabled tools, unknown versions and untrusted or unknown project configuration preserve good plan with explicit fallback', t => {
  const f = codexFixture(t); f.seed();
  const cases = [
    d => { d.config.layers[0].config.tools.update_plan.enabled = false; },
    d => { delete d.config.origins; },
    d => { d.config.config.features.hooks = false; },
    d => { d.hooks.data[0].hooks[0].trustStatus = 'untrusted'; },
    d => { d.hooks.data[0].hooks[0].enabled = false; },
    d => { d.hooks.data[0].hooks[0].command = 'other-hook'; },
    d => { d.hooks.data[0].hooks[0].source = 'user'; },
    d => { d.hooks.data[0].errors = ['unreadable source']; },
    d => { d.config.layers[0].disabledReason = 'untrusted'; },
  ];
  for (const change of cases) {
    f.setDiscovery(d => { Object.assign(d, discoveryResponses(f.worktree)); change(d); });
    const before = f.recordBytes();
    assert.match(f.context(f.hook(f.post([]))), /unavailable.*orbit plan update/s);
    assert.equal(f.recordBytes(), before);
  }
  assert.match(f.context(f.hook(f.start('startup', 'S1'), { FIXTURE_VERSION: 'codex-cli 9.0.0' })), /version not qualified/);
});

test('new startup and clear threads need authorized task identity; same-thread resume never inherits from cwd or goal', t => {
  const f = codexFixture(t); f.seed();
  const before = f.recordBytes();
  for (const source of ['startup', 'clear', 'resume']) {
    const text = f.context(f.hook(f.start(source, 'fresh')));
    assert.match(text, /withheld.*explicit authorized task/); assert.doesNotMatch(text, /Current:/);
  }
  assert.equal(f.recordBytes(), before);
  assert.match(f.context(f.hook(f.start('startup', 'fresh'), { ORBIT_PLAN_BINDING: 'task:T-WRONG' })), /wrong-task/);
  assert.match(f.context(f.hook(f.start('startup', 'fresh'), { ORBIT_PLAN_BINDING: 'task:' + task.id })), /Current: \[build\]/);
  assert.match(f.context(f.hook(f.start('resume', 'fresh'))), /Current: \[build\]/);
  assert.ok(f.show().attachments.some(a => a.writer.provider === 'codex' && a.writer.session_id === 'fresh'));
});

test('explicit CLI attach works for authorized new thread and failed events cannot attach it', t => {
  const f = codexFixture(t); f.seed(); const before = f.recordBytes();
  f.hook(f.post([], { session_id: 'fresh', tool_response: 'failure' }), { ORBIT_PLAN_BINDING: 'task:' + task.id });
  assert.equal(f.recordBytes(), before);
  assert.match(f.context(f.hook(f.post([], { session_id: 'fresh' }), { ORBIT_PLAN_BINDING: 'task:' + task.id })), /attach/);
  f.mutate('attach', { writer: { ...actor, session_id: 'fresh' }, binding: task, reason: 'Authorized task continuation' });
  assert.match(f.context(f.hook(f.start('startup', 'fresh'))), /Current:/);
});

test('discovery CLI prints proposed configuration and never changes provider config, credentials or goal state', t => {
  const f = codexFixture(t); f.seed();
  mkdirSync(f.env.CODEX_HOME, { recursive: true });
  const files = ['config.toml', 'auth.json', 'goals.json'];
  const contents = ['# user-owned config\n', '{"credential":"fixture-only"}', '{"objective":"user objective","status":"complete","budget":500,"tokens":123}'];
  files.forEach((name, i) => writeFileSync(join(f.env.CODEX_HOME, name), contents[i]));
  const r = f.cli(['codex-capability', '--json'], undefined, f.worktree, f.env);
  assert.equal(r.status, 0, r.stderr);
  const output = JSON.parse(r.stdout);
  assert.equal(output.capability.supported, true);
  assert.equal(output.proposed_project_hooks.hooks.PostToolUse[0].matcher, 'update_plan');
  f.hook(f.start('startup', 'S1'));
  f.hook(f.start('clear', 'fresh'), { ORBIT_PLAN_BINDING: 'task:' + task.id });
  files.forEach((name, i) => assert.equal(readFileSync(join(f.env.CODEX_HOME, name), 'utf8'), contents[i]));
  assert.deepEqual(readdirSync(f.env.CODEX_HOME).sort(), [...files].sort());
  // A clear with no goal remains no goal: the adapter doesn't create any provider state.
  for (const name of files) unlinkSync(join(f.env.CODEX_HOME, name));
  assert.match(f.context(f.hook(f.start('clear', 'another'), { ORBIT_PLAN_BINDING: 'task:' + task.id })), /user-controlled and unchanged/);
  assert.deepEqual(readdirSync(f.env.CODEX_HOME), []);
});

test('R1: durable-plan discovery reads a codex whose first --version takes 7 s', async t => {
  const f = codexFixture(t), executable = join(f.root, 'bin', 'codex');
  writeFileSync(executable, `#!${process.execPath}
if (process.argv[2] === '--version') {
  // clock-allow: reproduce first-launch verification exceeding the former 1.5 s bound
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 7000);
  console.log('codex-cli 0.167.0');
} else require('./server.cjs');
`, { mode: 0o755 });
  const result = await discover({ cwd: f.worktree, env: f.env, executable });
  assert.equal(result.version, 'codex-cli 0.167.0');
  assert.equal(result.supported, true, result.reason);
});

test('R2: durable-plan discovery distinguishes a version timeout from an unavailable Codex', async () => {
  const bounds = [], run = (bin, args, options) => {
    bounds.push(options.timeout);
    return { status: null, stdout: null, error: { code: 'ETIMEDOUT' } };
  };
  const result = await discover({ run });
  assert.equal(result.supported, false);
  assert.equal(result.state, 'fallback');
  assert.match(result.reason, /^codex --version did not answer within 15 s/);
  assert.deepEqual(bounds, [VERSION_TIMEOUT_MS]);
  assert.equal((await discover({ run: () => ({ error: { code: 'ENOENT' } }) })).reason, 'Codex unavailable');
});
