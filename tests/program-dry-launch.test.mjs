// The optimized stub keeps real command/event contracts while avoiding per-command processes.
import './helpers/no-chain-env.mjs';
import { pgrepFixture, markedProcess } from './helpers/pgrep-fixture.mjs';
import { exited, probe } from './helpers/probe.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { makeProject } from './helpers/project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const CHAIN = path.resolve('chain');
function fixture(t) {
  const root = makeProject();
  execFileSync('git', ['-C', root, 'update-ref', 'refs/remotes/origin/staging', 'HEAD']);
  // A supervisor a test spawns detached is tracked, so the teardown ends its group before root goes: a test's own
  // after hook runs after this one.
  const track = ownedProcesses(t, root);
  const home = path.join(root, 'home'), bin = path.join(root, 'probe-bin');
  mkdirSync(home); mkdirSync(bin);
  const count = path.join(root, 'nodes.jsonl'), probes = path.join(root, 'probes');
  writeFileSync(count, ''); writeFileSync(probes, '');
  const preload = path.join(root, 'count.cjs');
  writeFileSync(preload, `require('node:fs').appendFileSync(${JSON.stringify(count)}, JSON.stringify({pid:process.pid,argv:process.argv})+'\\n');\n`);
  for (const cmd of ['pgrep', 'sleep']) {
    const real = execFileSync('/usr/bin/which', [cmd], { encoding: 'utf8' }).trim();
    writeFileSync(path.join(bin, cmd), `#!/bin/bash\nprintf '%s\\n' '${cmd}' >> '${probes}'\nexec '${real}' "$@"\n`, { mode: 0o755 });
  }
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE_|GH_|GITHUB_|NODE_OPTIONS)/.test(k))),
    HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CHAIN_REPO_ROOT: root,
    CHAIN_RUNS_DIR: path.join(root, 'runs'), CHAIN_PROGRAMS_DIR: path.join(root, 'programs'), CHAIN_WAIT_POLL_MS: '10',
    PATH: `${bin}${path.delimiter}${process.env.PATH}`, NODE_OPTIONS: `--require=${preload}` }; // path-allow: bash, git, ps and pgrep exercise the launcher through logging command wrappers
  const command = (script, args, extra = {}) => spawnExited(process.execPath, [path.join(CHAIN, script), ...args], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8' });
  const launch = (extra = {}) => spawnExited('bash', [path.join(CHAIN, 'launch-agent.sh'), 'probe', '1', '--dry-run'], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8' });
  const nodes = () => readFileSync(count, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  const dir = path.join(env.CHAIN_RUNS_DIR, 'probe');
  const entries = () => readFileSync(path.join(dir, 'log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const init = () => {
    const r = command('run.mjs', ['init', 'plans/two-unit/PLAN.md', 'probe']);
    assert.equal(r.status, 0, r.stderr);
    writeFileSync(path.join(dir, 'authorisation.md'), 'Fixture grant\n');
    writeFileSync(count, ''); writeFileSync(probes, '');
  };
  return { root, env, command, launch, nodes, dir, entries, init, probes, preload, track };
}

function assertDryGuardExited(session) {
  const reading = probe(`cozempic guard ${session}`);
  assert.equal(reading.state, 'dead', `guard exit probe: ${reading.detail}`);
}

test('dry guard exit probe tolerates non-UTF-8 argv and detects a real survivor', async t => {
  const f = pgrepFixture(t), session = 'dry-probe-' + process.pid;
  const live = await markedProcess(t, `cozempic guard ${session}`);
  await f.inEnv(async () => {
    assert.throws(() => assertDryGuardExited(session), e => e.actual === 'alive');
    await live.stop();
    assertDryGuardExited(session);
  });
});

test('dry guard exit probe preserves persistent inspection errors', async t => {
  const f = pgrepFixture(t, { error: true });
  await f.inEnv(() => assert.throws(() => assertDryGuardExited('missing'), /Cannot get process list/));
});

test('ordinary dry launch calls run main in its own process, publishes before ack and skips shell polling', t => {
  const p = fixture(t); p.init();
  const r = p.launch(); assert.equal(r.status, 0, r.stderr);
  const entries = p.entries(), launched = entries.find(e => e.event === 'agent-launched');
  const stub = p.nodes().find(n => n.argv[1]?.endsWith('/dry-agent.mjs'));
  assert.equal(launched.pid, stub.pid, 'publication names the process that performs the stub duties');
  assert.deepEqual(entries.filter(e => e.session_id === launched.session_id).map(e => e.event),
    ['agent-launched', 'agent-start', 'unit-start', 'unit-end', 'context', 'handover-written', 'handover-ready', 'guard-checked']);
  assert.deepEqual(p.nodes().filter(n => n.argv[1]?.endsWith('/run.mjs')).map(n => n.argv[2]), ['preflight']);
  assert.equal(readFileSync(p.probes, 'utf8'), '', 'no guard watch or hold-release sleep loop');
  assert.match(r.stdout, new RegExp(`pid=${stub.pid} session=${launched.session_id} guard=none`));
});

test('the stand-in guard retains the held launcher path and is stopped', t => {
  const p = fixture(t); p.init();
  const r = p.launch({ CHAIN_DRY_GUARD: '1' }); assert.equal(r.status, 0, r.stderr);
  const entries = p.entries(), launched = entries.find(e => e.event === 'agent-launched');
  t.after(() => spawnSync('pkill', ['-f', `cozempic guard ${launched.session_id}`]));
  assert.equal(entries.find(e => e.event === 'guard-checked').guard, 'stopped');
  assert.ok(entries.indexOf(launched) < entries.findIndex(e => e.event === 'agent-start'));
  assert.match(readFileSync(p.probes, 'utf8'), /pgrep/);
  assertDryGuardExited(launched.session_id);
});

test('refused CLI init checks the real grant before starting any dry run', t => {
  const p = fixture(t);
  rmSync(path.join(p.root, 'plans/fixture-program/authorisation.md'));
  const r = p.command('program.mjs', ['init', 'plans/fixture-program/PROGRAM.md']);
  assert.equal(r.status, 1); assert.match(r.stderr, /authorisation-missing/);
  assert.equal(existsSync(p.env.CHAIN_PROGRAMS_DIR), false);
  assert.deepEqual(p.nodes().filter(n => n.argv[1]?.endsWith('/run.mjs')), [], 'no run command starts');
});

test('the dry stub imports the shared run command entry instead of spawning it', () => {
  const source = readFileSync(path.join(CHAIN, 'dry-agent.mjs'), 'utf8');
  assert.match(source, /import\s*\{\s*main as runMain\s*\}\s*from ["']\.\/run\.mjs["']/);
  assert.match(source, /await runMain\(args\)/);
  assert.doesNotMatch(source, /spawnSync\(process\.execPath/);
});

// A blocked preload never reaches ack or the stub's own event loop: timeout ownership must be outside it.
test('dry supervisor stub readiness: a hung dry stub is bounded by its supervisor deadline and leaves no child alive', t => {
  const p = fixture(t); p.init();
  appendFileSync(p.preload, `if (process.argv[1]?.endsWith('/dry-agent.mjs')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60_000);\n`);   // a hang: only the deadline ends it
  const r = p.command('run.mjs', ['supervise', 'probe', '--dry-run', '--timeout-seconds', '2']);
  assert.equal(r.status, 1); assert.match(r.stderr, /hang: dry run exceeded 2 s/);
  const stub = p.nodes().find(n => n.argv[1]?.endsWith('/dry-agent.mjs'));
  assert.ok(stub, 'the timeout exercised a running stub');
  const supervisor = p.entries().find(e => e.event === 'supervisor-start');
  assert.ok(supervisor?.pid, 'supervisor identity recorded');
  assert.notEqual(supervisor.pid, stub.pid, 'child identity is distinct from supervisor');
  t.after(() => { try { process.kill(stub.pid, 'SIGKILL'); } catch {} });   // a survivor fails below and is still ended
  assert.ok(exited(stub.pid), 'stub still running');
  assert.equal(p.entries().at(-1).reason, 'hang: dry run exceeded 2 s');
});

for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) test(`dry supervisor stub readiness: ${signal} on a dry supervisor also terminates its in-flight stub`, async t => {
  const p = fixture(t); p.init();
  appendFileSync(p.preload, `if (process.argv[1]?.endsWith('/dry-agent.mjs')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60_000);\n`);   // a hang: only the signal ends it
  const child = spawn(process.execPath, [path.join(CHAIN, 'run.mjs'), 'supervise', 'probe', '--dry-run'], { cwd: p.root, env: p.env, detached: true, stdio: 'ignore' });
  const ended = new Promise(resolve => child.once('exit', resolve));
  p.track(child.pid);
  let stub;
  t.after(() => { if (stub) try { process.kill(stub.pid, 'SIGKILL'); } catch {} });
  const deadline = Date.now() + 5000;
  while (!stub && Date.now() < deadline) {
    stub = p.nodes().find(n => n.argv[1]?.endsWith('/dry-agent.mjs'));
    if (!stub) await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.ok(stub, 'a stub was running when its supervisor was terminated');
  const supervisor = p.entries().find(e => e.event === 'supervisor-start');
  assert.ok(supervisor?.pid, 'supervisor identity recorded');
  assert.notEqual(supervisor.pid, stub.pid, 'child identity is distinct from supervisor');
  process.kill(-child.pid, signal);
  await ended;
  // Orphaned killed processes can briefly remain zombies on Linux; exited reads a zombie as no longer running.
  let gone = false;
  for (let i = 0; i < 40 && !(gone = exited(stub.pid)); i++) await new Promise(resolve => setTimeout(resolve, 25));
  assert.ok(gone, 'stub still running');
});

test('dry supervisor never-ready stub: delayed startup leaves no running child', t => {
  const p = fixture(t);
  const countFile = path.join(p.root, 'nodes.jsonl');
  writeFileSync(p.preload, `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);\nrequire('node:fs').appendFileSync(${JSON.stringify(countFile)}, JSON.stringify({pid:process.pid,argv:process.argv})+'\\n');\nif (process.argv[1]?.endsWith('/dry-agent.mjs')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60_000);\n`); // clock-allow: controlled delayed startup before identity publication, under the 2 s deadline
  p.init();
  const r = p.command('run.mjs', ['supervise', 'probe', '--dry-run', '--timeout-seconds', '2']);
  assert.equal(r.status, 1); assert.match(r.stderr, /hang: dry run exceeded 2 s/);
  const stubs = p.nodes().filter(n => n.argv[1]?.endsWith('/dry-agent.mjs'));
  assert.equal(stubs.length, 0, 'dry supervisor never-ready stub: no stub published identity before the deadline');
  assert.ok(!stubs.some(s => s.pid === undefined), 'an undefined pid is not treated as successful cleanup');
  assert.equal(p.entries().at(-1).reason, 'hang: dry run exceeded 2 s');
});

for (const failure of ['hang', 'exit', 'exit3']) test(`a published stub that never acknowledges (${failure}) gets ack-timeout and recovery`, t => {
  const p = fixture(t); p.init();
  const marker = path.join(p.root, 'hung-once');
  appendFileSync(p.preload, `if (process.argv[1]?.endsWith('/dry-agent.mjs')) {
    const fs = require('node:fs'), exists = fs.existsSync;
    fs.existsSync = file => {
      if (String(file).endsWith('/ack-1.json') && !exists(${JSON.stringify(marker)})) {
        fs.writeFileSync(${JSON.stringify(marker)}, String(process.pid));
        ${failure.startsWith('exit') ? `process.exit(${failure === 'exit3' ? 3 : 42})` : 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 8000)'};   // clock-allow: hung past the 1 s ack timeout, back inside the 20 s run deadline, so the run still completes
      }
      return exists(file);
    };
    require('node:module').syncBuiltinESMExports();
  }\n`);
  const r = p.command('run.mjs', ['supervise', 'probe', '--dry-run', '--ack-timeout-seconds', '1', '--timeout-seconds', '20']);
  assert.equal(r.status, 0, r.stderr);
  const entries = p.entries();
  assert.equal(entries.filter(e => e.event === 'ack-timeout').length, 1);
  assert.equal(entries.filter(e => e.event === 'guard-checked').length, 3, 'each published launch keeps its guard result');
  assert.equal(entries.filter(e => e.event === 'recovery-launched').length, 1);
  assert.deepEqual(entries.filter(e => e.event === 'agent-launched').map(e => e.unit), [1, 1, 2]);
  assert.equal(entries.at(-1).reason, 'plan-complete');
});
