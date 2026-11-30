import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { installedFixture } from './helpers/installed-fixture.mjs';
import { copyUpdateRuntime } from './helpers/update-runtime.mjs';
import { withoutOrbitEnv, adoptFixture } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { makeProject } from './helpers/project.mjs';
import { acquireActivation, updateState, unfinishedUpdate } from '../lib/update-gate.mjs';
import { updateLiveRuns } from '../lib/update-transaction.mjs';
import { EVENTS, validateEvent } from '../chain/run.mjs';
import { PROGRAM_EVENTS, validateProgramEvent } from '../chain/program-events.mjs';

const ROOT = join(import.meta.dirname, '..');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
async function until(predicate, detail) {
  const deadline = Date.now() + 30_000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error(`timed out: ${detail}`);
    await delay(20);
  }
}

function world(t) {
  // Register process ownership before installedFixture's directory-removal hook.
  const track = ownedProcesses(t, '', { remove: () => {} });
  const w = installedFixture(t, 'main');
  copyUpdateRuntime(w.copy);
  // These files change in the scratch remote; all other executable fixture files are untracked.
  for (const name of ['bin/orbit', 'package.json', 'package-lock.json']) {
    mkdirSync(dirname(join(w.other, name)), { recursive: true });
    cpSync(join(w.copy, name), join(w.other, name));
  }
  writeFileSync(join(w.other, '.gitignore'), 'node_modules/\n.orbit/\n');
  w.git(w.other, 'add', '.'); w.git(w.other, 'commit', '-qm', 'runtime baseline'); w.git(w.other, 'push', '-q');
  // Remove untracked copies before checkout so git's protection remains enabled.
  for (const name of ['bin/orbit', 'package.json', 'package-lock.json']) rmSync(join(w.copy, name));
  w.git(w.copy, 'pull', '-q', '--ff-only');
  const baseline = w.git(w.copy, 'rev-parse', 'HEAD');
  const bin = join(w.base, 'bin'); mkdirSync(bin);
  const env = { ...withoutOrbitEnv(w.env), HOME: w.home, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin`,
    ORBIT_OSACOMPILE: '/usr/bin/true', ORBIT_DECK_APP: join(w.home, 'Deck.app') };
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  writeFileSync(join(bin, 'npm'), `#!${process.execPath}
const fs = require('fs'), path = require('path');
const busy = path.join(process.env.HOME, 'npm-busy');
try { fs.mkdirSync(busy); } catch { console.error('overlapping dependency installs'); process.exit(1); }
if (process.env.NPM_READY) fs.writeFileSync(process.env.NPM_READY, 'ready');
while (process.env.NPM_RELEASE && !fs.existsSync(process.env.NPM_RELEASE)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
if (process.env.NPM_FAIL) { fs.rmdirSync(busy); process.exit(1); }
fs.mkdirSync('node_modules', { recursive: true });
if (process.env.NPM_YAML) fs.cpSync(process.env.NPM_YAML, 'node_modules/yaml', { recursive: true });
fs.writeFileSync('node_modules/generation', fs.readFileSync('package-lock.json'));
fs.rmdirSync(busy);
`, { mode: 0o755 });
  const exec = (args = [], extra = {}) => spawnExited('bash', [join(w.copy, 'bin/orbit'), 'update', '--no-hygiene', ...args], { cwd: w.home, env: { ...env, ...extra }, encoding: 'utf8', timeout: 30_000 });
  const child = (command, args, extra = {}) => {
    const c = spawn(command, args, { cwd: w.home, env: { ...env, ...extra }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    track(c.pid);
    let stdout = '', stderr = '';
    c.stdout.on('data', d => { stdout += d; }); c.stderr.on('data', d => { stderr += d; });
    const done = new Promise((resolve, reject) => { c.once('error', reject); c.once('close', (status, signal) => resolve({ status, signal, stdout, stderr })); });
    return { c, done, output: () => stdout + stderr };
  };
  const update = (extra = {}, args = []) => child('bash', [join(w.copy, 'bin/orbit'), 'update', '--no-hygiene', ...args], extra);
  const publish = (bad = false) => {
    const lock = json(join(w.other, 'package-lock.json')); lock.fixture = 'next';
    writeFileSync(join(w.other, 'package-lock.json'), JSON.stringify(lock));
    if (bad) {
      const file = join(w.other, 'bin/orbit');
      writeFileSync(file, readFileSync(file, 'utf8').replace('set -uo pipefail', 'set -uo pipefail\nif [ "${1:-}" = version ]; then echo broken-health >&2; exit 1; fi'));
    }
    w.git(w.other, 'add', '.'); w.git(w.other, 'commit', '-qm', 'next runtime'); w.git(w.other, 'push', '-q');
    return w.git(w.other, 'rev-parse', 'HEAD');
  };
  const head = () => w.git(w.copy, 'rev-parse', 'HEAD');
  return { ...w, env, baseline, exec, child, update, publish, head, state: updateState(w.home) };
}
const success = r => assert.equal(r.status, 0, r.stdout + r.stderr);

// Check names as well as fields: validators deliberately accept unknown extension events.
function liveWorkEvent(event, fields = {}, program = false) {
  assert.ok(Object.hasOwn(program ? PROGRAM_EVENTS : EVENTS, event), `known event: ${event}`);
  const entry = { ts: new Date().toISOString(), session_id: 'fixture-supervisor', event, ...fields };
  assert.deepEqual(program ? validateProgramEvent(entry) : validateEvent(entry), []);
  return entry;
}
const stoppedRun = () => [
  liveWorkEvent('supervisor-start', { run_id: 'fixture-run', first_unit: 1 }),
  liveWorkEvent('stop', { unit: 1, reason: 'plan-complete' }),
  liveWorkEvent('summary', { units_done: [1], prs: [], merge_shas: [], closed: [], routed: [], minted: [], stop_reason: 'plan-complete' }),
  liveWorkEvent('supervisor-stop', { reason: 'plan-complete' }),
];

const handedOverRun = () => [
  liveWorkEvent('supervisor-start', { run_id: 'fixture-run', first_unit: 1 }),
  liveWorkEvent('handover-ready', { unit: 1, next_unit: 2 }),
];
const programEndedRun = runId => liveWorkEvent('run-ended', { stage: 'fixture', lane: 1, run_id: runId, reason: 'launch-failed: supervisor gone', units_done: [], cost_usd: 0, cost_unknown: false, uncovered_launches: 0, throttled: 0 }, true);

for (const fixture of [
  { name: 'a run its program ended is not live work', member: true, log: handedOverRun,
    programLog: () => [programEndedRun('fixture-run')], reported: false },
  { name: 'member run with a missing program log', member: true, log: handedOverRun, uncertainProgram: true, reported: true },
  { name: 'member run with an unreadable program log', member: true, log: handedOverRun,
    programLog: () => ['{'], uncertainProgram: true, reported: true },
  { name: 'member run whose program ended only another run', member: true, log: handedOverRun,
    programLog: () => [programEndedRun('previous-run')], reported: true },
  { name: 'live successor of a run its program ended', member: true, log: () => [
    liveWorkEvent('supervisor-start', { run_id: 'fixture-run', first_unit: 1, pid: process.pid }),
    liveWorkEvent('handover-ready', { unit: 1, next_unit: 2 }),
  ], programLog: () => [programEndedRun('previous-run')], reported: true },
  { name: 'standalone handed-over run remains uncertain', log: handedOverRun, reported: true },
  { name: 'finished run with stop, summary and supervisor-stop', log: stoppedRun, reported: false },
  { name: 'finished run with stop and no supervisor', log: () => [liveWorkEvent('stop', { unit: 1, reason: 'plan-complete' })], reported: false },
  { name: 'finished supervisor without an agent stop', log: () => [liveWorkEvent('supervisor-stop', { reason: 'plan-complete' })], reported: false },
  { name: 'finished program with program-stop', program: true, log: () => [liveWorkEvent('program-stop', { reason: 'program-complete' }, true)], reported: false },
  { name: 'live supervisor after agent stop', log: () => [
    liveWorkEvent('supervisor-start', { run_id: 'fixture-run', first_unit: 1, pid: process.pid }),
    liveWorkEvent('stop', { unit: 1, reason: 'plan-complete' }),
  ], reported: true },
  { name: 'live supervisor restarted after previous supervisor-stop', log: () => [
    ...stoppedRun(), liveWorkEvent('supervisor-start', { run_id: 'fixture-run', first_unit: 2, pid: process.pid }),
  ], reported: true },
  { name: 'stopped run with exited supervisor and no supervisor-stop', log: () => {
    const child = spawnExited(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
    success(child);
    return [liveWorkEvent('supervisor-start', { run_id: 'fixture-run', first_unit: 1, pid: Number(child.stdout) }),
      liveWorkEvent('stop', { unit: 1, reason: 'plan-complete' })];
  }, reported: false },
  { name: 'uncertain supervisor restart without a new terminal event', log: () => [
    ...stoppedRun(), liveWorkEvent('supervisor-start', { run_id: 'fixture-run', first_unit: 2 }),
  ], reported: true },
  { name: 'program with no terminal event', program: true, reported: true },
  { name: 'record with no terminal event', log: () => [liveWorkEvent('run-init', { run_id: 'fixture-run', batch: 'fixture', plan: 'PLAN.md', plan_sha256: 'fixture', first_unit: 1 })], reported: true },
  { name: 'record with no log', reported: true },
  { name: 'unreadable marker', marker: '{', unreadable: true, reported: true },
  { name: 'unreadable log after a terminal event', log: () => [...stoppedRun(), '{'], unreadable: true, reported: true },
]) {
  test(`update live work: ${fixture.name}`, t => {
    const project = makeProject(); t.after(() => rmSync(project, { recursive: true, force: true }));
    const kind = fixture.program ? 'program' : 'run';
    const dir = join(project, '.orbit', fixture.program ? 'programs' : 'chain', 'fixture-run');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${kind}.json`), fixture.marker ?? JSON.stringify({ [`${kind}_id`]: 'fixture-run', ...(fixture.member ? { program: 'fixture-program' } : {}) }));
    if (fixture.log) writeFileSync(join(dir, 'log.jsonl'), fixture.log().map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('\n') + '\n');
    if (fixture.programLog) {
      const program = join(project, '.orbit', 'programs', 'fixture-program');
      mkdirSync(program, { recursive: true });
      writeFileSync(join(program, 'log.jsonl'), fixture.programLog().map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('\n') + '\n');
    }
    const found = updateLiveRuns([project]);
    // Before the fix these were generic advisories; unreadable state must stay listed too.
    if (fixture.uncertainProgram) {
      assert.equal(found.length, 1);
      assert.ok([
        `${kind} fixture-run (${project}; state unreadable)`,
        `${kind} fixture-run (${project}; live or not yet confirmed ended)`,
      ].includes(found[0]), found[0]);
      return;
    }
    assert.deepEqual(found, fixture.reported
      ? [`${kind} fixture-run (${project}; ${fixture.unreadable ? 'state unreadable' : 'live or not yet confirmed ended'})`] : []);
  });
}

test('completed and rolled-back journals admit starts; every unfinished phase holds them', () => {
  for (const phase of ['prepared', 'checkout', 'dependencies', 'plugin', 'codex-agents', 'codex-hooks', 'agy-plugin', 'personal-sync', 'input-theme', 'adopters', 'health', 'rollback-checkout', 'rollback-dependencies', 'rollback-health', 'future-phase']) {
    assert.equal(Boolean(unfinishedUpdate({ orbit: '/fixture', phase, finished: true })), true, phase);
  }
  for (const phase of ['complete', 'rolled-back']) assert.equal(unfinishedUpdate({ orbit: '/fixture', phase }), false);
  assert.equal(Boolean(unfinishedUpdate(null)), false);
});

test('two concurrent updates serialise and leave a healthy checkout with matching dependencies', async t => {
  const w = world(t), target = w.publish();
  const ready = join(w.base, 'ready'), release = join(w.base, 'release');
  const first = w.update({ NPM_READY: ready, NPM_RELEASE: release });
  await until(() => existsSync(ready), 'first dependency install');
  const second = w.update();
  await until(() => second.output().includes('waiting for activation gate'), 'second updater waits');
  writeFileSync(release, 'go');
  success(await first.done); success(await second.done);
  assert.equal(w.head(), target);
  assert.equal(readFileSync(join(w.copy, 'node_modules/generation'), 'utf8'), readFileSync(join(w.copy, 'package-lock.json'), 'utf8'));
  success(w.exec(['--rollback']));
  assert.equal(w.head(), w.baseline, 'a repeat update preserves the rollback target');
});

test('real run init racing activation waits until the updated runtime is healthy', async t => {
  const w = world(t); w.publish();
  const project = makeProject(); t.after(() => rmSync(project, { recursive: true, force: true }));
  const ready = join(w.base, 'ready'), release = join(w.base, 'release');
  const updating = w.update({ NPM_READY: ready, NPM_RELEASE: release });
  await until(() => existsSync(ready), 'updater reached dependencies');
  const dependency = join(w.copy, 'chain/harnesses.mjs'), healthy = readFileSync(dependency, 'utf8');
  writeFileSync(dependency, 'incomplete runtime dependency {');
  const starting = w.child('bash', [join(w.copy, 'bin/orbit'), 'chain', 'run', 'init', 'plans/two-unit/PLAN.md', 'racing'], { CHAIN_REPO_ROOT: project });
  await until(() => starting.output().includes('waiting for activation gate'), 'run start waits');
  assert.equal(existsSync(join(project, '.orbit/chain/racing/run.json')), false);
  writeFileSync(dependency, healthy);
  writeFileSync(release, 'go');
  success(await updating.done); success(await starting.done);
  assert.equal(json(join(project, '.orbit/chain/racing/run.json')).run_id, 'racing');
});

test('run-start freeze registration racing automatic activation is observed under the same gate; a press still updates', async t => {
  const w = world(t); const target = w.publish();
  const ready = join(w.base, 'ready'), release = join(w.base, 'release');
  const start = w.child(process.execPath, ['--input-type=module', '-e', `
    import { acquireActivation } from ${JSON.stringify(join(ROOT, 'lib/update-gate.mjs'))};
    import { setFreeze, processHolder } from ${JSON.stringify(join(ROOT, 'lib/freeze.mjs'))};
    import { existsSync, writeFileSync } from 'node:fs';
    const release = acquireActivation();
    writeFileSync(${JSON.stringify(ready)}, 'ready');
    while (!existsSync(${JSON.stringify(release)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    const { pid, started_at } = processHolder(${process.pid});
    setFreeze({ scope: 'update', owner: 'agent', reason: 'run runtime pinned', holder: { pid, started_at }, holder_bound: true });
    release();
  `]);
  await until(() => existsSync(ready), 'start admission');
  const updating = w.update({}, ['--automatic']);
  await until(() => updating.output().includes('waiting for activation gate'), 'update waits for publication');
  assert.equal(w.head(), w.baseline);
  writeFileSync(release, 'go');
  success(await start.done);
  const blocked = await updating.done;
  assert.equal(blocked.status, 1, blocked.stdout + blocked.stderr);
  assert.match(blocked.stdout, /freeze.*run runtime pinned/);
  assert.equal(w.head(), w.baseline);
  assert.equal(existsSync(join(w.state, 'journal.json')), false, 'freeze is read before activation');
  success(w.exec()); assert.equal(w.head(), target, 'a press remains permitted');
});

test('an update-scope freeze cannot publish while activation is in flight', async t => {
  const w = world(t), target = w.publish();
  const ready = join(w.base, 'ready'), release = join(w.base, 'release');
  const updating = w.update({ NPM_READY: ready, NPM_RELEASE: release });
  await until(() => existsSync(ready), 'updater reached dependencies');
  const freezing = w.child('bash', [join(w.copy, 'bin/orbit'), 'freeze', 'set', '--scope', 'update', '--owner', 'operator', '--reason', 'pause next update', '--machine', '--for', '2h']);
  await until(() => freezing.output().includes('waiting for activation gate'), 'freeze publication waits');
  assert.equal(existsSync(join(w.home, '.config/orbit/freezes.json')), false);
  writeFileSync(release, 'go');
  success(await updating.done); success(await freezing.done);
  assert.equal(w.head(), target);
  const blocked = w.exec(['--automatic']);
  assert.equal(blocked.status, 1, blocked.stdout + blocked.stderr);
  assert.match(blocked.stdout, /freeze.*pause next update/);
});

test('failed real-command health check automatically restores checkout and dependencies to last-good', t => {
  const w = world(t); w.publish(true);
  const r = w.exec();
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /broken-health/); assert.match(r.stdout, /restored checkout and dependencies to last-good/);
  assert.equal(w.head(), w.baseline);
  assert.equal(readFileSync(join(w.copy, 'node_modules/generation'), 'utf8'), readFileSync(join(w.copy, 'package-lock.json'), 'utf8'));
  assert.equal(json(join(w.state, 'journal.json')).phase, 'rolled-back');
});

test('explicit rollback restores the previous healthy checkout and dependencies', t => {
  const w = world(t), target = w.publish(); success(w.exec()); assert.equal(w.head(), target);
  const r = w.exec(['--rollback']); success(r);
  assert.match(r.stdout, /plugin and adopter files are not restored/);
  assert.equal(w.head(), w.baseline);
  assert.equal(readFileSync(join(w.copy, 'node_modules/generation'), 'utf8'), readFileSync(join(w.copy, 'package-lock.json'), 'utf8'));
});

for (const phase of ['prepared', 'checkout', 'dependencies', 'plugin', 'codex-agents', 'codex-hooks', 'agy-plugin', 'personal-sync', 'input-theme', 'adopters', 'health', 'complete', 'rollback-checkout', 'rollback-dependencies', 'rollback-health', 'rolled-back']) {
  test(`kill after ${phase}: next update reports the interruption and never steals the gate`, async t => {
    const w = world(t); w.publish();
    if (phase.startsWith('rollback-') || phase === 'rolled-back') success(w.exec());
    const killed = w.child(process.execPath, ['--input-type=module', '-e', `
      import { update } from ${JSON.stringify(join(ROOT, 'lib/adopt.mjs'))};
      update({ orbit: ${JSON.stringify(w.copy)}, hygiene: false, rollback: ${phase.startsWith('rollback-') || phase === 'rolled-back'},
        atPhase(phase) { if (phase === ${JSON.stringify(phase)}) process.kill(process.pid, 'SIGKILL'); } });
    `]);
    assert.equal((await killed.done).signal, 'SIGKILL');
    const r = w.exec(); assert.equal(r.status, 1);
    assert.match(r.stderr, /activation lock abandoned/); assert.match(r.stderr, new RegExp(`update phase ${phase}`));
    if (['complete', 'rolled-back'].includes(phase)) assert.doesNotMatch(r.stderr, /orbit update --rollback/);
    assert.equal(json(join(w.state, 'journal.json')).phase, phase);
  });
}

test('interrupted journal without a lock blocks starts and reports recovery; rollback completes it', t => {
  const w = world(t); w.publish(); success(w.exec());
  const file = join(w.state, 'journal.json'), journal = json(file);
  writeFileSync(file, JSON.stringify({ ...journal, phase: 'dependencies' }));
  const start = spawnExited(process.execPath, [join(w.copy, 'chain/run.mjs'), 'init', 'missing', 'blocked'], { env: w.env, cwd: w.home, encoding: 'utf8' });
  assert.equal(start.status, 1); assert.match(start.stderr, /interrupted update at dependencies/);
  const retry = w.exec(); assert.match(retry.stdout + retry.stderr, /interrupted update at dependencies/);
  success(w.exec(['--rollback'])); assert.equal(w.head(), w.baseline);
});

test('local edits and local commits are refused by update and rollback', t => {
  const w = world(t); w.publish(); success(w.exec());
  writeFileSync(join(w.copy, 'tool'), 'local edit');
  for (const args of [[], ['--rollback']]) {
    const r = w.exec(args); assert.equal(r.status, 1); assert.match(r.stdout, /uncommitted changes/);
  }
  w.git(w.copy, 'add', 'tool'); w.git(w.copy, 'commit', '-qm', 'local work');
  const r = w.exec(); assert.equal(r.status, 1); assert.match(r.stdout, /commit\(s\) its remote does not have/);
});

function snapshot(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? snapshot(join(dir, e.name)) : [[join(dir, e.name), readFileSync(join(dir, e.name)).toString('base64')]]);
}
test('--check including rollback writes nothing, even when activation is in progress', async t => {
  const w = world(t); w.publish();
  const ready = join(w.base, 'ready'), release = join(w.base, 'release');
  const updating = w.update({ NPM_READY: ready, NPM_RELEASE: release });
  await until(() => existsSync(ready), 'dependencies paused');
  const before = snapshot(w.home);
  for (const args of [['--check'], ['--check', '--rollback'], ['--check', '--automatic']]) {
    const r = w.exec(args); assert.ok([2, 3].includes(r.status), r.stdout + r.stderr); assert.match(r.stdout, /activation lock or interrupted update/);
  }
  assert.deepEqual(snapshot(w.home), before);
  writeFileSync(release, 'go'); success(await updating.done);
});

test('a press names active registered runs and still updates', t => {
  const w = world(t); w.publish();
  const project = makeProject(); t.after(() => rmSync(project, { recursive: true, force: true }));
  adoptFixture(project, { commands: {}, chain: false, adapter: false, backlog: false });
  const dir = join(project, '.orbit/chain/live-run'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ run_id: 'live-run' }));
  mkdirSync(join(w.home, '.config/orbit'), { recursive: true });
  writeFileSync(join(w.home, '.config/orbit/projects'), project + '\n');
  const r = w.exec(); success(r); assert.match(r.stdout, /updating under run live-run/);
});

test('failed dependency restoration remains journaled and refuses new work', t => {
  const w = world(t); w.publish();
  const r = w.exec([], { NPM_FAIL: '1' });
  assert.equal(r.status, 1); assert.match(r.stdout, /recovery incomplete.*starts remain blocked/);
  const start = spawnExited(process.execPath, [join(w.copy, 'chain/run.mjs'), 'init', 'missing', 'blocked'], { env: w.env, cwd: w.home, encoding: 'utf8' });
  assert.equal(start.status, 1); assert.match(start.stderr, /interrupted update at rollback-dependencies/);
  success(w.exec(['--rollback'])); assert.equal(w.head(), w.baseline);
});

test('rollback without last-good refuses without changing the checkout', t => {
  const w = world(t);
  const r = w.exec(['--rollback']);
  assert.equal(r.status, 1); assert.match(r.stdout, /no last-good recorded/);
  assert.equal(w.head(), w.baseline);
  assert.equal(existsSync(join(w.state, 'journal.json')), false);
});

test('rollback remains executable after an interrupted npm install removed runtime dependencies', t => {
  const w = world(t); w.publish(); success(w.exec());
  const saved = join(w.base, 'yaml'); cpSync(join(w.copy, 'node_modules/yaml'), saved, { recursive: true });
  rmSync(join(w.copy, 'node_modules'), { recursive: true });
  const file = join(w.state, 'journal.json');
  writeFileSync(file, JSON.stringify({ ...json(file), phase: 'dependencies' }));
  const retry = w.exec(); assert.equal(retry.status, 1); assert.match(retry.stderr, /interrupted update at dependencies/);
  const r = w.exec(['--rollback'], { NPM_YAML: saved }); success(r);
  assert.equal(w.head(), w.baseline); assert.match(r.stdout, /restored checkout and dependencies/);
});

test('a malformed owner cannot grant a start an inherited activation lease', t => {
  const w = world(t), lock = join(w.state, 'activation.lock');
  mkdirSync(lock, { recursive: true });
  writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, mode: 'start' }));
  assert.throws(() => acquireActivation({ home: w.home, env: w.env, timeoutMs: 0 }), /activation lock busy/);
  assert.equal(existsSync(lock), true, 'an uncertain owner is never stolen');
});

// A registered project whose config carries a key this Orbit does not know: the update reads past it the way the
// runtime does (loadProject), so a newer config no longer rolls the update back (T-MWBXZLZGVXG5).
function registerProject(w, t, extra) {
  const project = makeProject(); t.after(() => rmSync(project, { recursive: true, force: true }));
  adoptFixture(project, { commands: {}, chain: false, adapter: false, backlog: false, extra: { autoMode: { allow: ['Bash(ls:*)'] }, ...extra } });
  mkdirSync(join(w.home, '.config/orbit'), { recursive: true });
  writeFileSync(join(w.home, '.config/orbit/projects'), project + '\n');
  return project;
}
const UNKNOWN = { futureKey: true, router: { mode: 'fixed', futureMember: 1 } };

test('an update finishes when a registered project config has a key this Orbit does not know', t => {
  const w = world(t), target = w.publish();
  const project = registerProject(w, t, UNKNOWN);
  const r = w.exec(); success(r);
  assert.match(r.stdout, new RegExp(`warn\\s+project\\s+\\S*${basename(project)}: ignoring futureKey, router\\.futureMember, unknown to this Orbit; each takes effect once the installed Orbit knows it`));
  assert.doesNotMatch(r.stdout, /FAIL/); assert.doesNotMatch(r.stdout, /rollback/);
  assert.match(r.stdout, /set\s+auto-mode\s+wrote the 1 auto-mode rule\(s\) of 1 project\(s\)/);
  assert.deepEqual(json(join(w.env.CLAUDE_CONFIG_DIR || join(w.home, '.claude'), 'settings.json')).autoMode.allow, ['Bash(ls:*)']);
  assert.equal(w.head(), target);
  assert.equal(json(join(w.state, 'last-good.json')).current, target);
  assert.equal(json(join(w.state, 'journal.json')).phase, 'complete');
});

test('a malformed known key still fails the update and rolls it back', t => {
  const w = world(t); w.publish();
  registerProject(w, t, { ...UNKNOWN, router: { ...UNKNOWN.router, mode: 'sideways' } });
  const r = w.exec();
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /FAIL\s+project\s+.*router\.mode: fixed, shadow or automatic/);
  assert.doesNotMatch(r.stdout, /warn\s+project/);
  assert.match(r.stdout, /restored checkout and dependencies to last-good/);
  assert.equal(w.head(), w.baseline);
});

test('update --check reports the unknown-key warning and no failure', t => {
  const w = world(t); w.publish();
  registerProject(w, t, UNKNOWN);
  const r = w.exec(['--check']);
  assert.notEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /warn\s+project\s+.*ignoring futureKey, router\.futureMember/);
  assert.doesNotMatch(r.stdout, /FAIL/);
  assert.equal(w.head(), w.baseline);
});
