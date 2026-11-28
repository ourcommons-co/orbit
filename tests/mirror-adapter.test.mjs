// The native Mirror adapter (NF-MVOJ06M8FWHS): lib/mirror-adapter.mjs launches Reflection's `mirror` CLI on a brief
// in a worktree, reads what it prints and records, plans an interactive resume and ends a run within a bound. Each
// test builds a scratch adopted repository as the worktree, a temporary HOME holding Mirror's consent file, and a
// scratch PATH whose `mirror`, `claude` and `codex` are fixture executables that log every call. No real agent runs
// and no model is called.
//
// Fixture provenance: the fixture `mirror` reproduces what `mirror 0.1.1` prints in exec mode, from the release's
// noninteractive.py (`mirror: session <id>` on stderr, the answer on stdout, `mirror: <reason>` and exit 1) and from
// captured no-model runs on 2026-10-30 (the consent and missing-key refusals, exec's rejection of resume flags). The
// SQLite stores use the release's own DDL (cli/migrations/0001_initial.sql; the agent store's schema as installed).
// The AgentMessage payloads were encoded with the release's protobuf descriptors (mirror/protocol/agent_pb2), so the
// decoder is checked against Mirror's own encoding, not a mirror of itself. None of this is real-model qualification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { exited, readParsed } from './helpers/probe.mjs';
import {
  CAPABILITIES, HOSTED_PROVIDERS, MIRROR_CHECKED, MirrorAdapterError, PERMISSION_MODES, aggregateUsage, consentStatus, decodeAgentMessage,
  launch, launchPlan, main, preflight, readExecOutcome, readSessionRecord, readSessionUsage, resumePlan,
} from '../lib/mirror-adapter.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ADAPTER = join(ROOT, 'lib', 'mirror-adapter.mjs');
const MODEL = 'reflection/beam-1.0-501b-a23b';
const SESSION = 'c3334ad2c1634cf0ba526ac94e72190c';
const BRIEF = '# Task "quoted"\n\nFix the parser; keep spaces   intact, and don\'t stop at `backticks` or $(subshells).\n';
const nap = (ms) => new Promise(r => setTimeout(r, ms));

// The fixture mirror: logs argv, cwd, the brief it read on stdin and the env facts a test reads, then behaves as
// STUB_MODE says, printing what mirror 0.1.1's exec prints in that case.
const mirrorStub = (log) => `#!${process.execPath}
const fs = require('fs');
const { spawn } = require('child_process');
const stdin = fs.readFileSync(0, 'utf8');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'mirror', argv: process.argv.slice(2), cwd: process.cwd(), stdin, pid: process.pid,
  env: { MIRROR_SKIP_UPDATE: process.env.MIRROR_SKIP_UPDATE ?? null, MIRROR_WORKSPACE: process.env.MIRROR_WORKSPACE ?? null, HOME: process.env.HOME, KEY_SET: Boolean(process.argv[process.argv.indexOf('--api') + 1] === 'reflection' ? process.env.REFLECTION_API_KEY : process.env.OPENROUTER_API_KEY), ORBIT_KEYS: Object.keys(process.env).filter(k => k.startsWith('ORBIT_')) } }) + '\\n');
const mode = process.env.STUB_MODE || 'answer';
const session = () => process.stderr.write('mirror: session ${SESSION}\\n');
if (mode === 'answer') { session(); process.stdout.write('The parser now rejects empty identifiers.\\n'); process.exit(0); }
if (mode === 'no-key') { process.stderr.write('mirror: No API key found. Export OPENROUTER_API_KEY or use --base-url for a keyless self-hosted endpoint.\\n'); process.exit(1); }
if (mode === 'consent') { process.stderr.write('mirror: open Mirror interactively in this directory to review and accept the usage and folder notices before using exec\\n'); process.exit(1); }
if (mode === 'approval') { session(); process.stderr.write('mirror: tool approval required; rerun interactively to review the action. exec never grants an approval\\n'); process.exit(1); }
if (mode === 'rejected-key') { session(); process.stderr.write('mirror: the provider rejected the API key (401 Unauthorized) for model "${MODEL}" at https://openrouter.ai. Check OPENROUTER_API_KEY.\\n'); process.exit(1); }
if (mode === 'no-answer') { session(); process.stderr.write('mirror: agent ended without a final answer; check run limits\\n'); process.exit(1); }
if (mode === 'silent-exit') { process.exit(0); }
if (mode === 'unexplained') { process.stderr.write('Traceback (most recent call last): something\\n'); process.exit(3); }
if (mode === 'hang') {
  session();
  process.on('SIGTERM', () => { fs.appendFileSync(process.env.STUB_SIGNALS, 'SIGTERM\\n'); });
  const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  fs.writeFileSync(process.env.STUB_GRANDCHILD, JSON.stringify({ pid: grandchild.pid }));
  setInterval(() => {}, 1000);
}
`;

// claude and codex stubs: a launch of either is the adapter changing harness, which every test refuses.
const otherStub = (tool, log) => `#!${process.execPath}
require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2) }) + '\\n');
`;

// fixture: the scratch base, its worktree (a committed repository adopted like a project), the temporary HOME with
// Mirror's consent for that worktree, the scratch PATH and the allow-listed launch environment.
function fixture(t, { trust = true, usage = true, key = true, sandboxWorkspace = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'mirror-adapter-')));
  const track = ownedProcesses(t, base);
  const home = join(base, 'home'), bin = join(base, 'bin'), worktree = sandboxWorkspace ? join(home, '.mirror', 'sandboxes', 'test clone') : join(base, 'repo with spaces'), log = join(base, 'calls.log');
  mkdirSync(join(home, '.mirror'), { recursive: true }); mkdirSync(bin); mkdirSync(worktree, { recursive: true });
  const git = (...a) => execFileSync('git', ['-C', worktree, ...a], { stdio: 'pipe' });
  git('init', '-q', '-b', 'staging'); hermeticGit(worktree);
  git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'fixture');
  writeFileSync(join(worktree, '.gitignore'), '.orbit/\n');
  adoptFixture(worktree);
  git('add', '.'); git('commit', '-qm', 'fixture');
  writeFileSync(join(home, '.mirror', 'config.json'), JSON.stringify({ usage_warning_acknowledged: usage, trusted_directories: trust ? [worktree] : [], install_id: 'fixture' }));
  for (const [name, body] of [['mirror', mirrorStub(log)], ['claude', otherStub('claude', log)], ['codex', otherStub('codex', log)]]) {
    writeFileSync(join(bin, name), body); chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(log, '');
  const env = { PATH: bin, HOME: home, LANG: 'en_US.UTF-8', ...(key ? { OPENROUTER_API_KEY: 'fixture-key-not-real' } : {}) };
  const calls = () => readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  const selection = (extra = {}) => ({ brief: BRIEF, worktree, provider: 'openrouter', model: MODEL, permissionMode: 'auto', env, ...extra });
  return { base, home, bin, worktree, log, env, calls, selection, track };
}

// Mirror's stores and the release-encoded payloads (tests/helpers/mirror-fixture.mjs, shared with tests/mirror-workers.test.mjs).
import { HEX, agentStore, bytes, cliStore, entry } from './helpers/mirror-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
const refusal = (fn, code) => assert.rejects(fn, e => e instanceof MirrorAdapterError && e.code === code || assert.fail(`expected refusal ${code}, got ${e.code ?? e.message}`));
const refusalSync = (fn, code) => assert.throws(fn, e => e instanceof MirrorAdapterError && e.code === code || assert.fail(`expected refusal ${code}, got ${e.code ?? e.message}`));

// ---- AC1: launch -------------------------------------------------------------------------------------------------

// Process doubles for the pinned wheel (Python frontend and Rust worker) and msb inspect.
// The frontend waits for the actual adapter's worker gate to publish an RPC address before delivering a task.
function isolatedFixture(t) {
  const fx = fixture(t, { key: false, sandboxWorkspace: true });
  const id = 'e7b93343-e09b-41bd-9616-5d763c65b093', created = '2026-11-19T01:00:00.000000+00:00';
  const image = 'example.invalid/image@sha256:' + 'a'.repeat(64);
  const helper = join(fx.bin, 'linux', 'mirror-sandboxd'), worker = join(fx.bin, 'mirror-agent');
  const receipt = join(fx.base, 'worker.json'), delivered = join(fx.base, 'delivered');
  const snapshot = join(fx.base, 'vm.json'), replacement = join(fx.base, 'replace');
  const sandbox = { id, image, egress: [], cpus: 2, memory_mib: 1024 };
  const db = new DatabaseSync(join(fx.home, '.mirror', 'cli.db'));
  db.exec('CREATE TABLE cli_worktree_overlays (path TEXT, closed_at TEXT, sandbox TEXT)');
  db.prepare('INSERT INTO cli_worktree_overlays VALUES (?,NULL,?)').run(fx.worktree, JSON.stringify(sandbox));
  db.close();
  const policy = { default_ingress: 'deny', default_egress: 'deny', rules: [] };
  const config = { labels: { 'mirror.request': id }, image: { Oci: { reference: image } }, env: [],
    network: { strict: true, policy, ports: [], secrets: { secrets: [] } }, mounts: [
      { type: 'Bind', host: fx.worktree, guest: fx.worktree, options: { readonly: false } },
      { type: 'Bind', host: helper, guest: '/usr/local/bin/mirror-sandboxd', options: { readonly: true } },
    ] };
  const vm = { name: 'mirror-ws-' + id.replaceAll('-', ''), status: 'Running', created_at: created, config, active_config: structuredClone(config) };
  writeFileSync(snapshot, JSON.stringify(vm));
  const runtime = join(fx.home, '.mirror', 'sandbox-assets', `microsandbox-0.7.7-${process.platform}-${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}`);
  mkdirSync(runtime, { recursive: true }); mkdirSync(join(fx.home, '.mirror', 'msb'));
  const executable = (file, body) => writeFileSync(file, '#!' + process.execPath + '\n' + body, { mode: 0o755 });
  executable(join(runtime, 'msb'), `
    if (process.env.REFLECTION_API_KEY || JSON.stringify(process.argv.slice(2)) !== ${JSON.stringify(JSON.stringify(['sandbox','inspect',vm.name,'--format','json']))}) process.exit(1);
    process.stdout.write(require('fs').readFileSync(${JSON.stringify(snapshot)}));
  `);
  executable(worker, `
    const fs = require('fs');
    fs.writeFileSync(${JSON.stringify(receipt)}, process.argv.at(-1));
    if (fs.existsSync(${JSON.stringify(replacement)})) {
      const file = ${JSON.stringify(snapshot)}, vm = JSON.parse(fs.readFileSync(file));
      vm.created_at += '-replaced'; fs.writeFileSync(file, JSON.stringify(vm));
    }
    process.stdout.write('MIRROR_RPC_ADDRESS=127.0.0.1:12345\\n');
  `);
  // Execute the adapter's actual Python bootstrap. Only the digest probe and the vendor's
  // noninteractive.run stand in for the installed wheel in CI.
  const vendor = join(fx.base, 'vendor');
  mkdirSync(join(vendor, 'mirror', 'cli'), { recursive: true });
  writeFileSync(join(vendor, 'mirror', 'cli', 'noninteractive.py'), `
import json, pathlib, subprocess, sys
def run(worker, config, prompt, *, reasoning_effort):
    result = subprocess.run([*worker, json.dumps(config)], capture_output=True, text=True)
    if not any(line.startswith("MIRROR_RPC_ADDRESS=") for line in result.stdout.splitlines()):
        print("mirror: isolated executor verification failed", file=sys.stderr)
        return 1
    pathlib.Path(${JSON.stringify(delivered)}).write_bytes(sys.stdin.buffer.read())
    print("fixture answer")
    return 0
`);
  executable(join(fx.bin, 'python'), `
    const fs = require('fs'), { spawnSync } = require('child_process');
    const [isolated, flag, script, ...args] = process.argv.slice(2);
    if (isolated !== '-I' || flag !== '-c') process.exit(2);
    if (!args.length) {
      if (fs.existsSync(${JSON.stringify(join(fx.base, 'wrong-build'))})) process.exit(1);
      process.stdout.write(${JSON.stringify(helper)}); process.exit(0);
    }
    const bootstrap = 'import sys; sys.path.insert(0, ' + ${JSON.stringify(JSON.stringify(vendor))} + ')\\n' + script;
    const result = spawnSync('python3', ['-I', '-c', bootstrap, ...args], { stdio: 'inherit' });
    process.exit(result.status ?? 1);
  `);
  const env = withoutOrbitEnv({ ...fx.env, REFLECTION_API_KEY: 'dummy-fixture-only' });
  const identity = id + '@' + created;
  return { ...fx, vm, snapshot, replacement, receipt, delivered, env, identity, sandbox, helper,
    request: fx.selection({ isolatedExecutor: identity, provider: 'reflection', env }) };
}

test('headless isolated executor delivers the brief after the selected worker starts with the requested VM and workspace tools', t => {
  const fx = isolatedFixture(t);
  const brief = join(fx.base, 'brief'); writeFileSync(brief, BRIEF);
  const result = spawnExited(process.execPath, [ADAPTER, 'launch', '--worktree', fx.worktree, '--provider', 'reflection',
    '--model', MODEL, '--brief', brief, '--isolated-executor=' + fx.identity], { cwd: fx.worktree, env: fx.env });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const outcome = JSON.parse(result.stdout);
  assert.equal(outcome.state, 'answered');
  assert.deepEqual(outcome.record.isolated_executor, { id: fx.sandbox.id, created_at: fx.vm.created_at });
  const config = JSON.parse(readFileSync(fx.receipt));
  assert.deepEqual(config.sandbox, { ...fx.sandbox, sandboxd: fx.helper });
  assert.deepEqual(config.tools, ['read', 'bash', 'write', 'edit', 'grep', 'glob', 'ls']);
  assert.equal(readFileSync(fx.delivered, 'utf8'), BRIEF);
});

test('headless isolated executor refuses an absent, unknown or stale identity before starting a worker', t => {
  const fx = isolatedFixture(t);
  for (const id of [undefined, null, '', fx.sandbox.id, fx.identity.replace(/^e/, 'b'), fx.identity + '-stale']) {
    const request = { ...fx.request, isolatedExecutor: id };
    refusalSync(() => launchPlan(request), 'isolated_executor');
    assert.deepEqual(preflight(request).map(p => p.code), ['isolated_executor']);
  }
  const brief = join(fx.base, 'brief'); writeFileSync(brief, BRIEF);
  for (const option of ['--isolated-executor', '--isolated-executor=', '--isolated-executer']) {
    const result = spawnExited(process.execPath, [ADAPTER, 'launch', '--provider', 'reflection', '--model', MODEL,
      '--brief', brief, option], { cwd: fx.worktree, env: fx.env, encoding: 'utf8' });
    assert.equal(result.status, 2, result.stderr);
  }
  assert.equal(existsSync(fx.receipt), false);
  assert.deepEqual(fx.calls(), [], 'a malformed isolation request cannot launch ordinary exec');
});

test('headless isolated executor refuses a different native build, live policy or mount', t => {
  const fx = isolatedFixture(t);
  for (const change of [v => { delete v.active_config; }, v => v.config.network.policy.rules.push({ host: 'api.reflection.ai' }),
    v => { v.active_config.mounts[0].host = fx.home; }, v => { v.active_config.env.push({ key: 'REFLECTION_API_KEY', value: 'dummy' }); }]) {
    const vm = structuredClone(fx.vm); change(vm); writeFileSync(fx.snapshot, JSON.stringify(vm));
    refusalSync(() => launchPlan(fx.request), 'isolated_executor');
  }
  writeFileSync(fx.snapshot, JSON.stringify(fx.vm)); writeFileSync(join(fx.base, 'wrong-build'), '');
  refusalSync(() => launchPlan(fx.request), 'isolated_executor');
  assert.equal(existsSync(fx.receipt), false);
});

test('headless isolated executor withholds task input when the VM is replaced during worker startup', async t => {
  const fx = isolatedFixture(t);
  const plan = launchPlan(fx.request);
  await refusal(() => resumePlan({ ...fx.request, record: plan.record, session: SESSION }), 'isolated_executor');
  writeFileSync(fx.replacement, '');
  const handle = launch(plan); fx.track(handle.pid);
  const outcome = await handle.done;
  assert.equal(outcome.failure.kind, 'isolated_executor');
  assert.equal(existsSync(fx.delivered), false);
  assert.equal(JSON.parse(readFileSync(fx.receipt)).sandbox.id, fx.sandbox.id);
});

test('Reflection host: the real builder launches the fixture with exact argv and a fixed endpoint', async t => {
  const fx = fixture(t, { key: false });
  const plan = launchPlan(fx.selection({ provider: 'reflection', model: 'Beam-1.0-501B-A23B', env: {
    ...fx.env, REFLECTION_API_KEY: 'fixture-reflection-key',
    // Mirror 0.1.1 models.base_env returns None for Reflection. These do not select a custom endpoint.
    OPENROUTER_BASE_URL: 'http://127.0.0.1:9/v1', REFLECTION_BASE_URL: 'http://127.0.0.1:9/v1',
  } }));
  const expected = ['--no-update', '--api', 'reflection', '--model', 'Beam-1.0-501B-A23B', '--approval-mode', 'auto', 'exec', '-'];
  assert.deepEqual(plan.args, expected);
  assert.deepEqual(plan.record, { harness: 'mirror', version: '0.1.1', provider: 'reflection', api: 'reflection',
    endpoint: 'https://api.reflection.ai/openai/v1', model: 'Beam-1.0-501B-A23B', permission_mode: 'auto', worktree: fx.worktree });
  const handle = launch(plan);
  fx.track(handle.pid);
  assert.equal((await handle.done).state, 'answered');
  assert.deepEqual(fx.calls().map(c => c.argv), [expected]);
  assert.equal(fx.calls()[0].stdin, BRIEF);
  assert.equal(fx.calls()[0].env.KEY_SET, true);
  assert.ok(!JSON.stringify(plan.record).includes('fixture-reflection-key'));
});

test('Reflection host: a missing environment key refuses before spawn and names REFLECTION_API_KEY', t => {
  const fx = fixture(t);
  assert.throws(() => launchPlan(fx.selection({ provider: 'reflection', model: 'Beam-1.0-501B-A23B' })),
    e => e.code === 'credentials' && /REFLECTION_API_KEY is not set/.test(e.message));
  assert.deepEqual(fx.calls(), [], 'an OpenRouter key never substitutes for Reflection credentials');
});

test('AC1: the adapter launches mirror on the brief with exact argv, cwd, stdin and environment, and reads the answer back', async t => {
  const fx = fixture(t);
  const plan = launchPlan(fx.selection({ model: 'vendor/model "with quotes" and spaces' }));
  assert.equal(plan.command, join(fx.bin, 'mirror'));
  assert.deepEqual(plan.args, ['--no-update', '--api', 'openrouter', '--model', 'vendor/model "with quotes" and spaces', '--approval-mode', 'auto', 'exec', '-']);
  assert.equal(plan.cwd, fx.worktree);
  assert.deepEqual(plan.record, { harness: 'mirror', version: MIRROR_CHECKED.version, provider: 'openrouter', api: 'openrouter', endpoint: 'https://openrouter.ai/api/v1', model: 'vendor/model "with quotes" and spaces', permission_mode: 'auto', worktree: fx.worktree });
  const handle = launch(plan, { log: join(fx.base, 'run') });
  fx.track(handle.pid);
  assert.equal(await handle.session, SESSION);
  const outcome = await handle.done;
  assert.equal(outcome.state, 'answered');
  assert.equal(outcome.answer, 'The parser now rejects empty identifiers.');
  assert.equal(outcome.session, SESSION);
  assert.deepEqual(outcome.exit, { code: 0, signal: null });
  assert.equal(outcome.usage, null, 'exec prints no usage: it stays unknown here');
  const [call] = fx.calls();
  assert.equal(call.tool, 'mirror');
  assert.deepEqual(call.argv, plan.args);
  assert.equal(call.cwd, fx.worktree);
  assert.equal(call.stdin, BRIEF, 'the brief reaches mirror byte for byte on stdin');
  assert.deepEqual(call.env, { MIRROR_SKIP_UPDATE: '1', MIRROR_WORKSPACE: null, HOME: fx.home, KEY_SET: true, ORBIT_KEYS: [] });
  assert.equal(fx.calls().length, 1, 'neither claude nor codex ran');
  assert.equal(readFileSync(join(fx.base, 'run', 'mirror-stdout.log'), 'utf8'), 'The parser now rejects empty identifiers.\n');
  assert.deepEqual(readParsed(join(fx.base, 'run', 'mirror-exit.json')), { code: 0, signal: null, state: 'answered', session: SESSION, cancelled: false });
});

test('AC1: optional native flags take their places: reasoning effort, iteration cap and agent database; MIRROR_WORKSPACE is dropped', async t => {
  const fx = fixture(t);
  const plan = launchPlan(fx.selection({ permissionMode: 'approve', reasoningEffort: 'high', maxIterations: 40, database: join(fx.base, 'agent.db'), env: { ...fx.env, MIRROR_WORKSPACE: '/elsewhere', ORBIT_SESSION_ROLE: 'execution' } }));
  assert.deepEqual(plan.args, ['--no-update', '--api', 'openrouter', '--model', MODEL, '--approval-mode', 'approve', '--reasoning-effort', 'high', '--max-iterations', '40', '--database', join(fx.base, 'agent.db'), 'exec', '-']);
  assert.equal(plan.env.MIRROR_WORKSPACE, undefined);
  assert.equal(plan.env.ORBIT_SESSION_ROLE, 'execution', 'the caller\'s allow-list is otherwise kept');
  assert.equal(plan.record.permission_mode, 'approve');
});

test('AC1: a missing executable or configuration refuses before anything runs, naming the boundary', async t => {
  const fx = fixture(t);
  refusalSync(() => launchPlan(fx.selection({ env: { ...fx.env, PATH: join(fx.base, 'empty') } })), 'executable');
  refusalSync(() => launchPlan(fx.selection({ executable: join(fx.base, 'no-such-mirror') })), 'executable');
  refusalSync(() => launchPlan(fx.selection({ env: { PATH: fx.bin, HOME: fx.home } })), 'credentials');
  refusalSync(() => launchPlan(fx.selection({ env: { ...fx.env, OPENROUTER_BASE_URL: 'http://127.0.0.1:9/v1' } })), 'base_url');
  refusalSync(() => launchPlan(fx.selection({ env: { PATH: fx.bin, OPENROUTER_API_KEY: 'x' } })), 'configuration');
  refusalSync(() => launchPlan(fx.selection({ worktree: join(fx.base, 'nowhere') })), 'worktree');
  assert.deepEqual(fx.calls(), [], 'nothing was launched');
  // The whole list, for an operator: preflight reports every problem at once.
  const problems = preflight({ env: { PATH: join(fx.base, 'empty'), HOME: fx.home }, worktree: fx.worktree });
  assert.deepEqual(problems.map(p => p.code), ['executable', 'credentials']);
  assert.ok(problems.every(p => !p.message.includes('fixture-key')), 'a credential value is never echoed');
});

test('AC1: consent is read from Mirror\'s config and never granted: an untrusted worktree or unacknowledged notice refuses', async t => {
  const untrusted = fixture(t, { trust: false });
  refusalSync(() => launchPlan(untrusted.selection()), 'consent');
  assert.deepEqual(consentStatus(untrusted.env, untrusted.worktree), { usage: true, directory: false, file: join(untrusted.home, '.mirror', 'config.json') });
  const unread = fixture(t, { usage: false });
  refusalSync(() => launchPlan(unread.selection()), 'consent');
  writeFileSync(join(unread.home, '.mirror', 'config.json'), '{not json');
  refusalSync(() => launchPlan(unread.selection()), 'consent');
  assert.equal(readFileSync(join(untrusted.home, '.mirror', 'config.json'), 'utf8').includes(untrusted.worktree), false, 'the adapter wrote no trust');
  assert.deepEqual(untrusted.calls(), []);
});

test('AC1: an unsupported invocation refuses without changing the selection: another provider, a permission mode, an implicit model, an empty or oversized brief, an unknown effort', async t => {
  const fx = fixture(t);
  refusalSync(() => launchPlan(fx.selection({ provider: 'unknown-host' })), 'provider');
  refusalSync(() => launchPlan(fx.selection({ provider: 'codex' })), 'provider');
  refusalSync(() => launchPlan(fx.selection({ permissionMode: 'bypassPermissions' })), 'permission_mode');
  refusalSync(() => launchPlan(fx.selection({ permissionMode: undefined })), 'permission_mode');
  refusalSync(() => launchPlan(fx.selection({ model: '' })), 'model');
  refusalSync(() => launchPlan(fx.selection({ model: undefined })), 'model');
  refusalSync(() => launchPlan(fx.selection({ model: '--continue' })), 'model');
  refusalSync(() => launchPlan(fx.selection({ brief: '  \n' })), 'brief');
  refusalSync(() => launchPlan(fx.selection({ brief: 'x'.repeat(8 * 1024 * 1024 + 1) })), 'brief');
  refusalSync(() => launchPlan(fx.selection({ reasoningEffort: 'ultra' })), 'reasoning_effort');
  refusalSync(() => launchPlan(fx.selection({ maxIterations: 0 })), 'max_iterations');
  assert.deepEqual(fx.calls(), []);
  assert.deepEqual(Object.keys(HOSTED_PROVIDERS), ['reflection', 'openrouter'], 'explicit hosted routes; no fallback provider');
});

test('AC1: a native failure is a failed outcome of its kind, with the provider unchanged and no other harness launched', async t => {
  const fx = fixture(t);
  const run = async (mode) => {
    const plan = launchPlan(fx.selection({ env: { ...fx.env, STUB_MODE: mode } }));
    const handle = launch(plan);
    fx.track(handle.pid);
    return handle.done;
  };
  const noKey = await run('no-key');
  assert.equal(noKey.state, 'failed'); assert.equal(noKey.failure.kind, 'credentials'); assert.equal(noKey.session, null);
  const rejected = await run('rejected-key');
  assert.equal(rejected.failure.kind, 'credentials'); assert.equal(rejected.session, SESSION);
  const consent = await run('consent');
  assert.equal(consent.failure.kind, 'consent');
  const approval = await run('approval');
  assert.equal(approval.failure.kind, 'approval'); assert.equal(approval.answer, null);
  const limits = await run('no-answer');
  assert.equal(limits.failure.kind, 'limits');
  const unexplained = await run('unexplained');
  assert.equal(unexplained.state, 'failed'); assert.equal(unexplained.failure.kind, 'unknown'); assert.equal(unexplained.failure.message, 'exit 3 without a reason');
  assert.ok(fx.calls().every(c => c.tool === 'mirror' && c.argv.includes('openrouter')), 'every launch was mirror on openrouter');
  // A spawn that cannot start (the command vanished between plan and launch) is a startup failure, not a throw.
  const plan = launchPlan(fx.selection());
  const gone = launch({ ...plan, command: join(fx.base, 'vanished') });
  const outcome = await gone.done;
  assert.equal(outcome.state, 'failed'); assert.equal(outcome.failure.kind, 'startup'); assert.match(outcome.failure.message, /ENOENT/);
});

test('AC1: the command line plans and launches the same way and prints JSON an operator can read', async t => {
  const fx = fixture(t);
  writeFileSync(join(fx.base, 'brief.md'), BRIEF);
  const cli = (args, extra = {}) => spawnExited(process.execPath, [ADAPTER, ...args], { cwd: fx.worktree, env: { ...withoutOrbitEnv(fx.env), ...extra }, encoding: 'utf8' });
  const plan = cli(['plan', '--brief', join(fx.base, 'brief.md'), '--model', MODEL, '--worktree', fx.worktree, '--permission-mode', 'approve']);
  assert.equal(plan.status, 0, plan.stderr);
  const planned = JSON.parse(plan.stdout);
  assert.deepEqual(planned.args, ['--no-update', '--api', 'openrouter', '--model', MODEL, '--approval-mode', 'approve', 'exec', '-']);
  assert.equal(planned.stdin_bytes, Buffer.byteLength(BRIEF));
  assert.equal(planned.env, undefined, 'the environment (with its key) is not printed');
  assert.deepEqual(fx.calls(), [], 'plan launches nothing');
  const launched = cli(['launch', '--brief', join(fx.base, 'brief.md'), '--model', MODEL, '--worktree', fx.worktree, '--log', join(fx.base, 'cli-run')]);
  assert.equal(launched.status, 0, launched.stderr);
  const outcome = JSON.parse(launched.stdout);
  assert.equal(outcome.state, 'answered'); assert.equal(outcome.session, SESSION); assert.equal(outcome.record.provider, 'openrouter');
  assert.equal(fx.calls().length, 1);
  const refused = cli(['launch', '--brief', join(fx.base, 'brief.md'), '--model', MODEL, '--worktree', fx.worktree, '--provider', 'unknown-host']);
  assert.equal(refused.status, 2);
  assert.equal(JSON.parse(refused.stdout).error.code, 'provider');
  const failed = cli(['launch', '--brief', join(fx.base, 'brief.md'), '--model', MODEL, '--worktree', fx.worktree], { STUB_MODE: 'no-key' });
  assert.equal(failed.status, 1);
  assert.equal(JSON.parse(failed.stdout).failure.kind, 'credentials');
  const caps = cli(['capabilities']);
  assert.equal(caps.status, 0);
  assert.equal(JSON.parse(caps.stdout).checked.version, '0.1.1');
  const pre = cli(['preflight', '--worktree', fx.worktree], { OPENROUTER_API_KEY: '' });
  assert.equal(pre.status, 1);
  assert.deepEqual(JSON.parse(pre.stdout).problems.map(p => p.code), ['credentials']);
});

// ---- AC2: reading events and records -------------------------------------------------------------------------------

test('AC2: exec output reads into identity, completion and failure; an exit code alone never makes a run answered', () => {
  const answered = readExecOutcome({ stdout: 'Done.\n', stderr: `mirror: session ${SESSION}\n`, code: 0, signal: null });
  assert.deepEqual(answered, { state: 'answered', session: SESSION, answer: 'Done.', failure: null, exit: { code: 0, signal: null }, usage: null, cost_usd: null });
  assert.equal(readExecOutcome({ stdout: '', stderr: '', code: 0 }).state, 'unknown', 'exit 0 without an answer is unknown');
  assert.equal(readExecOutcome({ stdout: 'Done.\n', stderr: '', code: 0 }).session, null, 'no identity without the session line');
  assert.equal(readExecOutcome({ stdout: '', stderr: 'mirror: session abc\n', code: 1 }).session, null, 'a malformed session line is no identity');
  assert.equal(readExecOutcome({ stdout: '', stderr: `mirror: session ${SESSION}\nmirror: waiting for input from another program; anything it sends is added to your prompt.\nmirror: agent turn failed; check provider configuration and limits\n`, code: 1 }).failure.kind, 'provider');
  const partial = readExecOutcome({ stdout: '', stderr: `mirror: sess`, code: 1 });
  assert.equal(partial.state, 'failed'); assert.equal(partial.session, null); assert.equal(partial.failure.kind, 'other', 'a truncated notice is an unrecognised one');
  assert.equal(readExecOutcome({ stdout: '', stderr: 'INFO worker: something new\nmirror: some new notice\n', code: 1 }).failure.kind, 'other', 'an unknown notice is a failure of kind other, never ignored');
  assert.equal(readExecOutcome({ stdout: '', stderr: `mirror: session ${SESSION}\nmirror: interrupted\n`, code: 130 }).state, 'interrupted');
  assert.equal(readExecOutcome({ stdout: '', stderr: '', code: null, signal: 'SIGKILL' }).state, 'interrupted');
  assert.equal(readExecOutcome({ stdout: 'Done.\n', stderr: '', code: 0, cancelled: true }).state, 'interrupted', 'a cancelled run is not answered');
  assert.equal(readExecOutcome({ stdout: '', stderr: '', code: null, signal: null }).state, 'unknown');
});

test('AC2: a session record reads identity, directory and model from Mirror\'s CLI store; absent is null, unreadable refuses', async t => {
  const fx = fixture(t);
  const file = join(fx.home, '.mirror', 'cli.db');
  cliStore(file, [
    { conversation_id: SESSION, entry_id: 'e2', sequence: 2, timestamp: '2026-10-30T01:00:00+00:00', content: 'and then the tests', cwd: fx.worktree, model: MODEL },
    { conversation_id: SESSION, entry_id: 'e1', sequence: 1, timestamp: '2026-10-30T00:00:00+00:00', content: '  Fix the\n parser  ', cwd: '/old/place', model: 'old/model' },
    { conversation_id: 'other0000000000000000000000000000', entry_id: 'e1', sequence: 1, timestamp: '2026-10-30T02:00:00+00:00', content: 'elsewhere', cwd: '/x', model: MODEL },
  ]);
  const record = await readSessionRecord({ session: SESSION, env: fx.env });
  assert.deepEqual(record, { session: SESSION, cwd: fx.worktree, model: MODEL, git_key: null, title: 'Fix the parser', created_at: '2026-10-30T00:00:00+00:00', updated_at: '2026-10-30T01:00:00+00:00', messages: 2 });
  assert.equal(await readSessionRecord({ session: 'ffffffffffffffffffffffffffffffff', env: fx.env }), null);
  assert.equal(await readSessionRecord({ session: SESSION, env: { ...fx.env, MIRROR_CLI_DB: join(fx.base, 'absent.db') } }), null, 'MIRROR_CLI_DB moves the store; an absent one is null');
  await refusal(() => readSessionRecord({ session: 'not valid!', env: fx.env }), 'session');
  writeFileSync(join(fx.base, 'broken.db'), 'this is not a database');
  await refusal(() => readSessionRecord({ session: SESSION, env: { ...fx.env, MIRROR_CLI_DB: join(fx.base, 'broken.db') } }), 'records');
  const partial = join(fx.base, 'partial.db');
  new DatabaseSync(partial).exec('CREATE TABLE cli_user_messages (conversation_id TEXT, entry_id TEXT)');
  await refusal(() => readSessionRecord({ session: SESSION, env: { ...fx.env, MIRROR_CLI_DB: partial } }), 'records');
});

test('AC2: the decoder reads what the release encodes, tolerates unknown fields and refuses a truncated or id-less payload', () => {
  const a1 = decodeAgentMessage(bytes(HEX.assistant_a1));
  assert.deepEqual(a1, { id: 'a1', payload: 'chat', turn_id: 'turn-1', inference: { model: MODEL, api: 'openai-chat-completions' }, assistant: true, success: true, usage: { prompt_tokens: 1000, completion_tokens: 50, cached_tokens: 400, cache_write_tokens: 0 }, compaction: null });
  const c1 = decodeAgentMessage(bytes(HEX.compaction_c1));
  assert.equal(c1.payload, 'context_window');
  assert.deepEqual(c1.compaction, { model: MODEL, inference: { model: MODEL, api: 'openai-chat-completions' }, usage: { prompt_tokens: 3000, completion_tokens: 200, cached_tokens: 0, cache_write_tokens: 0 } });
  assert.equal(decodeAgentMessage(bytes(HEX.user_u1)).assistant, false);
  assert.equal(decodeAgentMessage(bytes(HEX.tool_approval_t1)).payload, 'other');
  // A later release adding field 99 to AgentMessage: still read.
  const extended = Uint8Array.from([...bytes(HEX.assistant_a1), 0x9a, 0x06, 0x03, 0x61, 0x62, 0x63]);
  assert.equal(decodeAgentMessage(extended).usage.prompt_tokens, 1000);
  // A payload of a kind this release does not define (field 20) is unknown, not guessed.
  assert.equal(decodeAgentMessage(Uint8Array.from([0x12, 0x02, 0x7a, 0x31, 0xa2, 0x01, 0x03, 0x61, 0x62, 0x63])).payload, 'unknown');
  assert.throws(() => decodeAgentMessage(bytes(HEX.assistant_a1).subarray(0, 20)), /truncated/);
  assert.throws(() => decodeAgentMessage(bytes(HEX.no_id)), /no entry id/);
  assert.throws(() => decodeAgentMessage(Uint8Array.from([0x0b])), /wire type/);
});

test('AC2: usage adds each request once: duplicates by entry id are dropped, compactions count, malformed and unknown records are counted apart', () => {
  const usage = aggregateUsage([entry('user_u1'), entry('assistant_a1'), entry('assistant_a2'), entry('assistant_a3_no_usage'), entry('compaction_c1'), entry('tool_approval_t1'),
    entry('assistant_a1'), { entry_id: 'a2', payload: bytes(HEX.assistant_a2) },                           // duplicates: once each
    { entry_id: 'bad', payload: bytes(HEX.assistant_a1).subarray(0, 20) }, { entry_id: 'z1', payload: Uint8Array.from([0x12, 0x02, 0x7a, 0x31, 0xa2, 0x01, 0x03, 0x61, 0x62, 0x63]) }]);
  assert.deepEqual(usage, { tokens: { input: 600 + 500 + 3000, cache_creation: 10, cache_read: 400 + 1500, output: 50 + 100 + 200 }, requests: 2, assistants: 3, compactions: 1, duplicates: 2, malformed: 1, unknown: 1, unnormalised: 0,
    models: [MODEL], apis: ['openai-chat-completions'], cost_usd: null });
});

test('AC2: missing measurements stay unknown: no usage, an unnormalisable protocol or an impossible cache count leaves tokens null, and cost is never known', () => {
  assert.deepEqual(aggregateUsage([entry('user_u1'), entry('assistant_a3_no_usage')]).tokens, null);
  assert.equal(aggregateUsage([]).tokens, null);
  const anthropic = aggregateUsage([entry('assistant_a1'), entry('anthropic_x1')]);
  assert.equal(anthropic.tokens, null); assert.equal(anthropic.unnormalised, 1); assert.equal(anthropic.requests, 2);
  const impossible = aggregateUsage([entry('cached_over_prompt_x2')]);
  assert.equal(impossible.tokens, null); assert.equal(impossible.unnormalised, 1);
  for (const u of [anthropic, impossible, aggregateUsage([entry('assistant_a1')])]) assert.equal(u.cost_usd, null);
});

test('AC2: session usage reads the agent store by session: workspace and summed records; an absent store or session is null; an unreadable store refuses', async t => {
  const fx = fixture(t);
  const file = join(fx.home, '.mirror', 'state.db');
  agentStore(file, [{ id: SESSION, workspace: fx.worktree }, { id: 'other0000000000000000000000000000', workspace: '/x' }],
    [{ session_id: SESSION, entry_id: 'u1', payload: bytes(HEX.user_u1) }, { session_id: SESSION, entry_id: 'a1', payload: bytes(HEX.assistant_a1) }, { session_id: SESSION, entry_id: 'c1', payload: bytes(HEX.compaction_c1) },
      { session_id: 'other0000000000000000000000000000', entry_id: 'a2', payload: bytes(HEX.assistant_a2) }]);
  const usage = await readSessionUsage({ session: SESSION, env: fx.env });
  assert.equal(usage.workspace, fx.worktree); assert.equal(usage.entries, 3);
  assert.deepEqual(usage.tokens, { input: 600 + 3000, cache_creation: 0, cache_read: 400, output: 250 });
  assert.equal(usage.requests, 1); assert.equal(usage.compactions, 1); assert.equal(usage.cost_usd, null);
  assert.equal(await readSessionUsage({ session: 'ffffffffffffffffffffffffffffffff', env: fx.env }), null);
  assert.equal(await readSessionUsage({ session: SESSION, env: fx.env, database: join(fx.base, 'absent.db') }), null, '--database names the store');
  assert.equal(await readSessionUsage({ session: SESSION, env: { ...fx.env, MIRROR_STATE_DB: join(fx.base, 'absent.db') } }), null);
  writeFileSync(join(fx.base, 'broken.db'), 'not a database');
  await refusal(() => readSessionUsage({ session: SESSION, env: fx.env, database: join(fx.base, 'broken.db') }), 'records');
  const cli = spawnExited(process.execPath, [ADAPTER, 'usage', SESSION], { env: withoutOrbitEnv(fx.env), encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).tokens.output, 250);
});

// ---- AC3: resume, cancellation, capabilities -------------------------------------------------------------------------

test('AC3: resume selects the exact session, worktree, model and provider as an interactive launch; every mismatch refuses', async t => {
  const fx = fixture(t);
  cliStore(join(fx.home, '.mirror', 'cli.db'), [{ conversation_id: SESSION, entry_id: 'e1', sequence: 1, timestamp: '2026-10-30T00:00:00+00:00', content: 'Fix', cwd: fx.worktree, model: MODEL }]);
  const { record } = launchPlan(fx.selection());
  const plan = await resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: MODEL, record, env: fx.env });
  assert.deepEqual(plan.args, ['--no-update', '--api', 'openrouter', '--model', MODEL, '--conversation-id', SESSION]);
  assert.equal(plan.cwd, fx.worktree); assert.equal(plan.interactive, true); assert.equal(plan.command, join(fx.bin, 'mirror'));
  assert.equal(plan.env.MIRROR_SKIP_UPDATE, '1');
  const other = join(fx.base, 'other'); mkdirSync(other);
  await refusal(() => resumePlan({ session: SESSION, worktree: other, provider: 'openrouter', model: MODEL, record, env: fx.env }), 'worktree');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: 'other/model', record: { ...record, model: 'other/model' }, env: fx.env }), 'model');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: 'other/model', record, env: fx.env }), 'model');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'reflection', model: MODEL, record, env: fx.env }), 'provider');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: MODEL, record: { ...record, provider: 'reflection' }, env: fx.env }), 'provider');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: MODEL, record: null, env: fx.env }), 'record');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: MODEL, record: { ...record, worktree: other }, env: fx.env }), 'worktree');
  await refusal(() => resumePlan({ session: 'ffffffffffffffffffffffffffffffff', worktree: fx.worktree, provider: 'openrouter', model: MODEL, record, env: fx.env }), 'session');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: MODEL, record, env: fx.env, mode: 'unattended' }), 'resume');
  await refusal(() => resumePlan({ session: SESSION, worktree: fx.worktree, provider: 'openrouter', model: MODEL, record, env: { ...fx.env, PATH: join(fx.base, 'empty') } }), 'executable');
  assert.deepEqual(fx.calls(), [], 'planning a resume launches nothing');
  writeFileSync(join(fx.base, 'record.json'), JSON.stringify(record));
  const cli = spawnExited(process.execPath, [ADAPTER, 'resume', SESSION, '--worktree', fx.worktree, '--model', MODEL, '--record', join(fx.base, 'record.json')], { env: withoutOrbitEnv(fx.env), encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout).args, plan.args);
  const refused = spawnExited(process.execPath, [ADAPTER, 'resume', SESSION, '--worktree', fx.worktree, '--model', MODEL, '--record', join(fx.base, 'record.json'), '--mode', 'unattended'], { env: withoutOrbitEnv(fx.env), encoding: 'utf8' });
  assert.equal(refused.status, 2); assert.equal(JSON.parse(refused.stdout).error.code, 'resume');
});

test('AC3: cancellation ends mirror and its children within the bound, even when mirror ignores SIGTERM, and the outcome is interrupted', async t => {
  const fx = fixture(t);
  const signals = join(fx.base, 'signals.log'), grandchildFile = join(fx.base, 'grandchild.json');
  const plan = launchPlan(fx.selection({ env: { ...fx.env, STUB_MODE: 'hang', STUB_SIGNALS: signals, STUB_GRANDCHILD: grandchildFile } }));
  const handle = launch(plan);
  fx.track(handle.pid);
  assert.equal(await handle.session, SESSION);
  let grandchild = null;
  for (const until = Date.now() + 5000; !grandchild && Date.now() < until;) { grandchild = readParsed(grandchildFile); if (!grandchild) await nap(20); }
  assert.ok(grandchild?.pid, 'the fixture started its grandchild');
  assert.equal(exited(handle.pid), false);
  const outcome = await handle.cancel({ graceMs: 300 });
  assert.equal(outcome.state, 'interrupted'); assert.equal(outcome.failure.message, 'cancelled by Orbit'); assert.equal(outcome.session, SESSION);
  assert.equal(outcome.exit.signal, 'SIGKILL', 'SIGTERM was ignored, so the bound killed it');
  assert.equal(readFileSync(signals, 'utf8'), 'SIGTERM\n', 'the grace signal reached mirror first');
  for (const until = Date.now() + 2000; !(exited(handle.pid) && exited(grandchild.pid)) && Date.now() < until;) await nap(20);
  assert.equal(exited(handle.pid), true, 'mirror is gone');
  assert.equal(exited(grandchild.pid), true, 'its grandchild is gone with the group');
  assert.equal(await handle.cancel(), outcome, 'cancelling again is the same settled outcome');
});

test('AC3: a run that ends on its own needs no cancel, and cancel after the end is the settled outcome', async t => {
  const fx = fixture(t);
  const handle = launch(launchPlan(fx.selection()));
  fx.track(handle.pid);
  const outcome = await handle.done;
  assert.equal(outcome.state, 'answered');
  assert.equal(await handle.cancel(), outcome);
});

test('AC3: capabilities say what is supported, how and on what evidence; nothing unverified is advertised', () => {
  assert.ok(Object.isFrozen(CAPABILITIES) && Object.isFrozen(CAPABILITIES.resume));
  assert.equal(CAPABILITIES.interactive.supported, true);
  assert.equal(CAPABILITIES.unattended.supported, true);
  assert.equal(CAPABILITIES.resume.supported, 'interactive');
  assert.equal(CAPABILITIES.usage.supported, 'session-records');
  assert.equal(CAPABILITIES.permissions.supported, 'approval-mode');
  assert.equal(CAPABILITIES.session_identity.supported, 'native');
  for (const key of ['budget_cap', 'cost_usd', 'structured_output', 'ask_operator', 'read_only_sandbox', 'acp']) assert.equal(CAPABILITIES[key].supported, false, key);
  for (const [key, c] of Object.entries(CAPABILITIES)) { assert.ok(c.how && c.evidence, `${key} names how and its evidence`); }
  assert.deepEqual(Object.keys(PERMISSION_MODES), ['auto', 'approve']);
  assert.equal(PERMISSION_MODES.auto.unattended, true); assert.equal(PERMISSION_MODES.approve.unattended, false);
  assert.equal(MIRROR_CHECKED.version, '0.1.1');
  assert.match(MIRROR_CHECKED.pin, /reflection-mirror==0\.1\.1/);
});

test('the command line refuses an unknown subcommand and a launch without a brief, as JSON on exit 2', async () => {
  let out = '';
  const sink = { write: s => { out += s; } };
  assert.equal(await main(['nonsense'], { env: {}, out: sink }), 2);
  assert.equal(JSON.parse(out).error.code, 'usage');
  out = '';
  assert.equal(await main(['launch', '--model', MODEL], { env: { HOME: '/nonexistent' }, out: sink }), 2);
  assert.equal(JSON.parse(out).error.code, 'brief');
});
