import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync, renameSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { practicalFixture, childSpec } from './helpers/practical-router.mjs';
import { endGroups } from './helpers/owned-processes.mjs';
import { exited, probe } from './helpers/probe.mjs';
import { beginChild, childRequest, readParent, registerParent, revokeParent } from '../lib/router/children.mjs';
import { runManagedChild, finalChildMessage } from '../lib/router/managed-child.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';

test('final message selects the last completed Codex agent answer and ignores tools, commentary and partial items', () => {
  assert.equal(finalChildMessage('codex', [
    { type: 'item.completed', item: { type: 'agent_message', text: 'earlier' } },
    { type: 'item.completed', item: { type: 'agent_message', phase: 'final_answer', text: 'Final\nanswer' } },
    { type: 'item.completed', item: { type: 'agent_message', phase: 'commentary', text: 'progress' } },
    { type: 'item.completed', item: { type: 'command_execution', aggregated_output: 'tool output' } },
    { type: 'item.started', item: { type: 'agent_message', text: 'partial' } },
  ]), 'Final\nanswer');
});

test('final message is explicitly absent for empty or non-message output', () => {
  assert.equal(finalChildMessage('codex', []), null);
  assert.equal(finalChildMessage('codex', [{ type: 'item.completed', item: { type: 'agent_message', text: '  ' } }]), null);
});

test('Claude completion reads the successful result and never reports an error result as an answer', () => {
  assert.equal(finalChildMessage('claude', [{ type: 'result', subtype: 'success', result: 'Answer' }]), 'Answer');
  assert.equal(finalChildMessage('claude', [{ type: 'result', subtype: 'error_during_execution', result: 'Error' }]), null);
});

function runCommand(t, { json, message = 'The review is complete.\nNo defects found.', exit = 0, observed = true, checkPasses = true }) {
  const f = practicalFixture(t, { harness: 'codex' });
  mkdirSync(join(f.root, 'tests'));
  writeFileSync(join(f.root, 'tests/check.test.mjs'), `import assert from 'node:assert/strict'; import fs from 'node:fs';
    assert.match(fs.readFileSync(process.env.ORBIT_ROUTER_CHILD_ARTIFACT, 'utf8'), /thread.started/);
    assert.equal(${checkPasses}, true);\n`);
  const rows = [{ type: 'thread.started', thread_id: 'fixture-managed-cli' },
    ...(observed ? [{ type: 'turn_context', payload: { model: 'gpt-6-astra', model_provider: 'openai', effort: 'high' } }] : []),
    ...(message === null ? [] : [{ type: 'item.completed', item: { type: 'agent_message', text: message } }]),
    { type: 'turn.completed' }];
  const raw = rows.map(r => JSON.stringify(r)).join('\n') + '\nmalformed tail\n';
  writeFileSync(join(f.env.HOME, 'bin/codex'), `#!/usr/bin/env node\nif (process.argv.includes('--version')) { console.log('fixture'); }
    else { process.stdout.write(${JSON.stringify(raw)}); process.exitCode = ${exit}; }\n`, { mode: 0o755 });
  const input = join(f.root, 'contract.json');
  writeFileSync(input, JSON.stringify(childSpec({ harness: 'codex', mechanism: 'managed', role: 'review' })));
  const result = spawnExited(process.execPath, [fileURLToPath(new URL('../ops/router.mjs', import.meta.url)),
    'child', 'run', '--input', input, ...(json ? ['--json'] : [])], { cwd: f.root,
    env: { ...withoutOrbitEnv(f.env), ORBIT_ROUTER_PARENT: f.parent }, encoding: 'utf8', timeout: 30_000 });
  return { ...result, raw, artifact: join(f.root, '.orbit/router/children/parent-fixture-one/artifact.txt') };
}

for (const json of [false, true]) {
  test(`child run prints final message, artifact, receipt and acceptance in ${json ? 'JSON' : 'text'}`, t => {
    const result = runCommand(t, { json });
    assert.equal(result.status, 0, result.stderr);
    if (json) {
      const answer = JSON.parse(result.stdout);
      assert.equal(answer.final_message, 'The review is complete.\nNo defects found.');
      assert.equal(answer.final_message_status, 'available');
      assert.equal(answer.artifact, result.artifact);
      assert.equal(answer.receipt.observation, 'confirmed');
      assert.equal(answer.acceptance.state, 'provisionally-accepted');
      assert.equal(answer.state, 'accepted');
    } else {
      assert.ok(result.stdout.includes(`Artifact: ${result.artifact}`));
      assert.match(result.stdout, /Receipt: confirmed/);
      assert.match(result.stdout, /Acceptance: provisionally-accepted/);
      assert.match(result.stdout, /Final message:\nThe review is complete.\nNo defects found\./);
    }
    assert.equal(readFileSync(result.artifact, 'utf8'), result.raw);
  });

  test(`child run explicitly reports a missing final message in ${json ? 'JSON' : 'text'}`, t => {
    const result = runCommand(t, { json, message: null });
    assert.equal(result.status, 0, result.stderr);
    if (json) {
      const answer = JSON.parse(result.stdout);
      assert.equal(answer.final_message, null);
      assert.equal(answer.final_message_status, 'missing');
      assert.equal(answer.receipt.observation, 'confirmed');
      assert.equal(answer.acceptance.state, 'provisionally-accepted');
    } else assert.match(result.stdout, /Final message: missing \(no final agent message in the run JSONL\)/);
  });
}

test('a readable answer cannot turn a failed executor, unknown receipt or failed acceptance into success', t => {
  for (const options of [{ exit: 7 }, { observed: false }, { checkPasses: false }]) {
    const result = runCommand(t, { json: true, ...options });
    assert.equal(result.status, 3, result.stderr);
    const answer = JSON.parse(result.stdout);
    assert.equal(answer.state, 'held');
    assert.equal(answer.final_message_status, 'available');
    if (options.exit) { assert.equal(answer.exit_code, 7); assert.equal(answer.failure, 'native-exit'); }
    if (options.observed === false) assert.equal(answer.receipt.observation, 'unknown');
    if (options.checkPasses === false) assert.equal(answer.acceptance.state, 'failed');
  }
});

test('managed child executes the recorded provider/effort once and requires independent acceptance', t => {
  const f = practicalFixture(t, { harness: 'codex' });
  const tests = join(f.root, 'tests'); mkdirSync(tests);
  writeFileSync(join(tests, 'check.test.mjs'), 'import assert from "node:assert/strict"; import fs from "node:fs"; assert.match(fs.readFileSync(process.env.ORBIT_ROUTER_CHILD_ARTIFACT,"utf8"), /turn_context/);\n');
  const decision = childRequest(f.parent, childSpec({ harness: 'codex', mechanism: 'managed', role: 'review' }), { env: f.env });
  assert.equal(decision.choice.profile, 'astra-high');
  let calls = 0, watched = false;
  const result = runManagedChild(f.parent, 'one', { env: f.env,
    supervise: (_node, args) => { watched = args.includes('--controller-pid') && args.includes('--holds'); return { unref() {} }; },
    execute: (cmd, args, opts) => {
      calls++; assert.equal(cmd, 'codex'); assert.ok(args.includes('read-only')); assert.ok(args.includes('agents.enabled=false'));
      assert.ok(args.includes('model_reasoning_effort="high"')); assert.equal(opts.env.CODEX_HOME, f.homes.openai);
      return { status: 0, stdout: JSON.stringify({ type: 'thread.started', thread_id: 'fixture-managed-session' }) + '\n' + JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6-astra', model_provider: 'openai', effort: 'high' } }) + '\n' };
    } });
  assert.equal(watched, true); assert.equal(calls, 1); assert.equal(result.state, 'accepted');
  assert.equal(result.receipt.actual.model_provider, 'openai');
  assert.match(readFileSync(result.artifact, 'utf8'), /turn_context/);
  assert.throws(() => runManagedChild(f.parent, 'one', { env: f.env }), /already launched/);
});

// T-MWXLVOODI5VD: a harness's first run after an upgrade is slow while macOS checks the new binary (codex 0.171.0 took
// 6.2 s). The child probe's 1.5 s bound killed it, so the child read no build and was refused as unqualified.
test('R1: a child reads a codex whose first --version takes 3 s, and is held with a timeout when the probe never answers', t => {
  const f = practicalFixture(t, { harness: 'codex' }), seen = [];
  writeFileSync(join(f.env.HOME, 'bin/codex'), `#!${process.execPath}
// clock-allow: outlasts the old 1.5 s child build-probe bound on purpose, as a freshly upgraded codex's first run did
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
console.log('fixture');
`, { mode: 0o755 });
  const spec = childSpec({ harness: 'codex', mechanism: 'managed', role: 'review' });
  const slow = childRequest(f.parent, spec, { env: f.env });
  assert.equal(slow.choice?.profile, 'astra-high', JSON.stringify(slow.reasons));
  const lost = childRequest(f.parent, childSpec({ harness: 'codex', mechanism: 'managed', role: 'review', key: 'two' }), { env: f.env,
    probe: (command, _args, options) => { seen.push(options.timeout); return { status: null, stdout: null, error: Object.assign(new Error(`spawnSync ${command} ETIMEDOUT`), { code: 'ETIMEDOUT' }) }; } });
  assert.deepEqual([lost.outcome, lost.choice, lost.reasons.map(r => r.code)], ['held', null, ['child-build-timeout']]);
  assert.match(lost.reasons[0].detail, /^codex --version did not answer within 15 s/);
  assert.doesNotMatch(lost.reasons[0].detail, /unqualified|unknown build|build unknown/);
  // At launch, the reserved child's recheck names the timeout rather than a changed build.
  assert.throws(() => beginChild(f.parent, 'one', { env: f.env, probe: (command, _args, options) => { seen.push(options.timeout);
    return { status: null, stdout: null, error: Object.assign(new Error(`spawnSync ${command} ETIMEDOUT`), { code: 'ETIMEDOUT' }) }; } }),
  /^Error: codex --version did not answer within 15 s/);
  assert.equal(readParent(f.parent).children.one.state, 'reserved', 'nothing launched');
  assert.deepEqual(seen, [VERSION_TIMEOUT_MS, VERSION_TIMEOUT_MS]);
});

test('a read-only qualification holds managed writers and an unknown native observation holds acceptance', t => {
  const f = practicalFixture(t, { harness: 'codex', readOnly: false });
  const write = childRequest(f.parent, childSpec({ harness: 'codex', mechanism: 'managed', readOnly: false }), { env: f.env });
  assert.equal(write.reasons[0].code, 'child-writer-held');
  childRequest(f.parent, childSpec({ harness: 'codex', mechanism: 'managed', role: 'review' }), { env: f.env });
  const result = runManagedChild(f.parent, 'one', { env: f.env, supervise: () => ({ unref() {} }), execute: () => ({ status: 0, stdout: 'done' }) });
  assert.equal(result.state, 'held'); assert.equal(result.receipt.observation, 'unknown');
  assert.equal(readParent(f.parent).controller.launches.one.state, 'uncertain');
});

function writerFixture(t) {
  const f = practicalFixture(t, { readOnly: false, writableBoundary: true });
  mkdirSync(join(f.root, 'tests'));
  writeFileSync(join(f.root, 'tests/check.test.mjs'), `import assert from 'node:assert/strict';
    import { readFileSync } from 'node:fs';
    assert.match(readFileSync(process.env.ORBIT_ROUTER_CHILD_PATCH, 'utf8'), /^\\+child work$/m);`);
  const spec = childSpec({ harness: 'codex', mechanism: 'managed', role: 'implement', readOnly: false });
  const input = join(f.root, 'contract.json');
  writeFileSync(input, JSON.stringify(spec));
  const peer = registerParent({ main: f.root, dir: f.root, id: 'peer', activation: f.activation,
    choice: readParent(f.parent).choice, readOnly: false });
  const ready = join(f.env.HOME, 'started'), proceed = join(f.env.HOME, 'continue');
  writeFileSync(join(f.env.HOME, 'bin/codex'), `#!/usr/bin/env node
const fs = require('node:fs'), assert = require('node:assert/strict');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('fixture'); process.exit(0); }
assert.equal(args[args.indexOf('-s') + 1], 'workspace-write');
for (const setting of ['agents.enabled=false', 'features.multi_agent=false', 'features.multi_agent_v2=false', 'agents.max_threads=1']) assert.ok(args.includes(setting));
assert.equal(process.env.CODEX_HOME, ${JSON.stringify(f.homes.openai)});
assert.equal(process.env.ORBIT_ROUTER_PARENT, undefined);
if (process.env.OUTSIDE_SCOPE) fs.writeFileSync('other.txt', 'extra');
fs.writeFileSync('fixture.txt', 'child work\\n');
fs.writeFileSync(${JSON.stringify(ready)}, 'ready');
const end = Date.now() + 15000;
while (!fs.existsSync(${JSON.stringify(proceed)}) && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
if (process.env.LOST_RESPONSE) {
  const id = '00000000-0000-4000-8000-000000000001';
  const dir = process.env.CODEX_HOME + '/sessions';
  fs.mkdirSync(dir, {recursive:true});
  const rows = [{type:'session_meta', payload: {id, cwd:process.cwd()}}, {type:'turn_context', payload:{
    model:args[args.indexOf('-m')+1], model_provider:'openai', effort:JSON.parse(args.find(s => s.startsWith('model_reasoning_effort=')).split('=')[1])}}];
  fs.writeFileSync(dir + '/rollout-' + id + '.jsonl', rows.map(r => JSON.stringify(r)).join('\\n'));
  process.exit(0);
}
if (process.env.RECONCILE_ONLY) process.exit(98);
console.log(JSON.stringify({type:'thread.started', thread_id:'writer-' + process.pid}));
console.log(JSON.stringify({type:'turn_context', payload: {model:args[args.indexOf('-m')+1], model_provider:'openai',
  effort:JSON.parse(args.find(s => s.startsWith('model_reasoning_effort=')).split('=')[1])}}));
`, { mode: 0o755 });
  const args = [fileURLToPath(new URL('../ops/router.mjs', import.meta.url)), 'child', 'run', '--input', input, '--json'];
  const opts = (parent, extra = {}) => ({ cwd: f.root, env: { ...withoutOrbitEnv(f.env), ORBIT_ROUTER_PARENT: parent, ...extra },
    encoding: 'utf8', timeout: 30000 });
  const run = (parent, extra, flags = []) => spawnExited(process.execPath, [...args, ...flags], opts(parent, extra));
  return { ...f, peer, ready, proceed, args, opts, run };
}

test('one writer per source worktree across routed parents; both receive independently checked isolated patches in turn', async t => {
  const f = writerFixture(t);
  const first = promisify(execFile)(process.execPath, f.args, f.opts(f.parent));
  // Settle even if the first command fails before reaching the harness.
  const result = first.then(r => r, error => error);
  for (let i = 0; i < 400 && !existsSync(f.ready); i++) await delay(25);
  if (!existsSync(f.ready)) assert.fail(JSON.stringify(await result));
  try {
    assert.equal(existsSync(join(f.root, 'fixture.txt')), false);
    const waiting = f.run(f.peer);
    assert.equal(waiting.status, 3, waiting.stderr || waiting.stdout);
    assert.equal(JSON.parse(waiting.stdout).hold.failure.code, 'child-writer-busy');
  } finally { writeFileSync(f.proceed, 'continue'); }
  const firstResult = await result;
  assert.equal(firstResult.code, undefined, firstResult.stderr || firstResult.stdout);
  const second = f.run(f.peer);
  assert.equal(second.status, 0, second.stderr || second.stdout);
  const answers = [firstResult, second].map(r => JSON.parse(r.stdout));
  for (const answer of answers) {
    assert.equal(answer.state, 'accepted');
    assert.equal(answer.receipt.observation, 'confirmed');
    assert.equal(answer.acceptance.state, 'provisionally-accepted');
    assert.match(readFileSync(answer.patch, 'utf8'), /^\+child work$/m);
    assert.match(answer.base_commit, /^[0-9a-f]{40,64}$/);
    const applies = spawnExited('git', ['apply', '--check', '--', answer.patch], { cwd: f.root, env: f.env, encoding: 'utf8' });
    assert.equal(applies.status, 0, applies.stderr);
  }
  assert.notEqual(answers[0].patch, answers[1].patch);
  assert.equal(existsSync(join(f.root, 'fixture.txt')), false);
});

test('a lost writer response keeps the source lease across commands and revocation refuses new work', t => {
  const f = writerFixture(t);
  writeFileSync(f.proceed, 'continue');
  const malformed = f.run(f.parent, {}, ['--reconcile', '']);
  assert.equal(malformed.status, 1, malformed.stdout);
  assert.equal(existsSync(f.ready), false);
  const lost = f.run(f.parent, { LOST_RESPONSE: '1' });
  assert.equal(lost.status, 3, lost.stderr || lost.stdout);
  assert.equal(JSON.parse(lost.stdout).receipt.observation, 'unknown');
  const duplicate = f.run(f.parent);
  assert.equal(duplicate.status, 3, duplicate.stderr || duplicate.stdout);
  const waiting = f.run(f.peer);
  assert.equal(waiting.status, 3, waiting.stderr || waiting.stdout);
  assert.equal(JSON.parse(waiting.stdout).hold.failure.code, 'child-writer-busy');
  const foreign = f.run(f.parent, {}, ['--reconcile', '00000000-0000-4000-8000-000000000002']);
  assert.equal(foreign.status, 3, foreign.stderr);
  assert.equal(JSON.parse(foreign.stdout).hold.failure.code, 'native-session-unconfirmed');
  const recovered = f.run(f.parent, { RECONCILE_ONLY: '1' }, ['--reconcile', '00000000-0000-4000-8000-000000000001']);
  assert.equal(recovered.status, 0, recovered.stderr || recovered.stdout);
  assert.equal(JSON.parse(recovered.stdout).receipt.observation, 'confirmed');
  assert.match(readFileSync(JSON.parse(recovered.stdout).patch, 'utf8'), /^\+child work$/m);
  revokeParent(f.peer);
  const revoked = f.run(f.peer);
  assert.equal(revoked.status, 3, revoked.stderr);
  assert.equal(JSON.parse(revoked.stdout).reasons[0].code, 'parent-revoked');
});

test('an out-of-scope edit returns no patch and the stopped writer releases its lease', t => {
  const f = writerFixture(t);
  writeFileSync(f.proceed, 'continue');
  const invalid = f.run(f.parent, { OUTSIDE_SCOPE: '1' });
  assert.equal(invalid.status, 3, invalid.stderr || invalid.stdout);
  const answer = JSON.parse(invalid.stdout);
  assert.equal(answer.state, 'held');
  assert.match(answer.failure, /outside the declared scope/);
  assert.equal(answer.patch, undefined);
  assert.equal(existsSync(join(f.root, 'other.txt')), false);
  const next = f.run(f.peer);
  assert.equal(next.status, 0, next.stderr || next.stdout);
});

test('a supervisor hold survives restored evidence and prevents the parent accepting the writer', async t => {
  const f = writerFixture(t);
  const result = promisify(execFile)(process.execPath, f.args, f.opts(f.parent)).catch(e => e);
  for (let i = 0; i < 400 && !existsSync(f.ready); i++) await delay(25);
  if (!existsSync(f.ready)) assert.fail(JSON.stringify(await result));
  const hold = join(f.root, '.orbit/router/holds/parent-fixture-one.json');
  renameSync(f.parent, f.parent + '.saved');
  try {
    for (let i = 0; i < 400 && !existsSync(hold); i++) await delay(25);
    assert.equal(JSON.parse(readFileSync(hold, 'utf8')).failure.code, 'evidence-store-failed');
  } finally {
    renameSync(f.parent + '.saved', f.parent);
    writeFileSync(f.proceed, 'continue');
  }
  const answer = await result;
  assert.equal(answer.code, 3, answer.stderr || answer.stdout);
  assert.equal(JSON.parse(answer.stdout).hold.failure.code, 'evidence-store-failed');
  assert.equal(JSON.parse(f.run(f.peer).stdout).hold.failure.code, 'child-writer-busy');
});

// BF-MWMI9L64BYMN: `orbit router child run` leaves its supervisor behind, detached, and the supervisor writes its hold
// into the fixture after the command has returned. Removing the folder under it failed the teardown with ENOTEMPTY.
test('the managed-child fixture ends its supervisor before removing the folder', async t => {
  const hooks = [];
  const f = practicalFixture({ after: hook => hooks.push(hook) }, { harness: 'codex' });
  const holds = join(f.root, 'holds'), events = join(f.root, 'events.jsonl'), evidence = join(f.root, 'evidence.json');
  mkdirSync(holds);
  writeFileSync(events, `${JSON.stringify({ event: 'started' })}\n`);
  writeFileSync(evidence, '{}\n');
  // The real supervisor, started as runManagedChild starts it; this test is its controller, so it never finishes.
  const supervisor = spawn(process.execPath, [fileURLToPath(new URL('../lib/router/supervisor.mjs', import.meta.url)),
    '--controller-pid', String(process.pid), '--events', events, '--expect', 'started', '--deadline-ms', '600000',
    '--evidence', evidence, '--holds', holds, '--scope', '{}', '--poll-ms', '5'], { env: f.env, detached: true, stdio: 'ignore' });
  // A stand-in for the supervisor's hold write: it keeps writing files under the root, as a hold lands there.
  const writer = spawn(process.execPath, ['-e', `const fs = require('fs'), path = require('path'); let n = 0;
    setInterval(() => { for (let i = 0; i < 20; i++) fs.writeFileSync(path.join(process.argv[1], 'hold-' + n++ + '.json'), '{}'); }, 1);`, holds],
  { env: f.env, detached: true, stdio: 'ignore' });
  t.after(() => endGroups([supervisor.pid, writer.pid]));
  // Both name the root on their command line once they have started, and the writer has begun writing.
  const named = () => { const r = probe(basename(f.root)); return [supervisor.pid, writer.pid].every(pid => r.pids.includes(pid)); };
  for (let i = 0; i < 400 && !(named() && existsSync(join(holds, 'hold-0.json'))); i++) await delay(25);
  assert.ok(named() && existsSync(join(holds, 'hold-0.json')), 'the supervisor and the writer are running in the fixture');
  for (const hook of hooks) await hook();
  assert.equal(existsSync(f.root), false, 'the folder is gone, and no writer put it back');
  assert.equal(exited(supervisor.pid), true, 'the supervisor was ended');
  assert.equal(exited(writer.pid), true, 'the writer was ended');
});
