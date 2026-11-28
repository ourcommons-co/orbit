import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { testOwner } from './helpers/test-owner.mjs';
import { endPids, endGroups } from './helpers/owned-processes.mjs';
import { fixture, until, groupRecord } from './helpers/run-update-freeze-fixture.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import { checkFreezes, freezeDecision, freezeFile, groupHolder, readFreezes, setFreeze, processHolder } from '../lib/freeze.mjs';
import { acquireActivation } from '../lib/update-gate.mjs';
import { lifetimeUpdateFreeze } from '../lib/run-update-freeze.mjs';

const ROOT = resolve(import.meta.dirname, '..');
function initRun(f) {
  const r = f.cli(join(ROOT, 'chain/run.mjs'), 'init', 'plans/two-unit/PLAN.md', 'freeze-run');
  assert.equal(r.status, 0, r.stderr);
  writeFileSync(join(f.env.CHAIN_RUNS_DIR, 'freeze-run', 'authorisation.md'), 'Fixture grant\n');
}
const launch = f => f.start(join(ROOT, 'chain/run.mjs'), 'supervise', 'freeze-run', '--dry-run', '--timeout-seconds', '90');
function launched(f) {
  try { return readFileSync(join(f.env.CHAIN_RUNS_DIR, 'freeze-run', 'log.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse).find(e => e.event === 'agent-launched') ?? null; }
  catch { return null; }
}
function trackGroups(f) {
  for (const r of readFreezes({ home: f.home }).records) if (r.holder?.pgid) f.track(r.holder.pgid);
}

for (const [state, blocked] of [['alive', true], ['unknown', true], ['dead', false]]) test(`group ${state}: update ${blocked ? 'blocks' : 'lapses'} without freezing pull`, () => {
  const r = { id: 'group', scope: 'update', owner: 'agent', project: null, reason: 'run', holder_bound: true, expires_at: null,
    created_at: '2026-01-01T00:00:00Z', holder: { pid: 123, pgid: 123, started_at: '2026-01-01T00:00:00Z' } };
  const input = { records: [r], holders: { [`group:123:${r.holder.started_at}`]: { state, started_at: r.holder.started_at } }, scope: 'update' };
  assert.equal(freezeDecision(input).blocked, blocked);
  assert.equal(freezeDecision({ ...input, scope: 'pull' }).blocked, false);
});

test('unreadable group probe retains the update freeze', () => {
  assert.equal(groupHolder({ pid: process.pid, pgid: process.pid, started_at: '2026-01-01T00:00:00Z' },
    { probe: () => ({ status: 1 }), env: withoutOrbitEnv() }).state, 'unknown');
});

test('dry run holds update, automatic update names it, pull stays free, normal completion releases', async t => {
  const f = fixture(t); initRun(f);
  const run = launch(f);
  await until(() => launched(f), 'dry agent was not published'); trackGroups(f);
  assert.equal(f.gate('pull').blocked, false);
  const frozen = f.gate('update'); assert.equal(frozen.blocked, true);
  // Drive UPDATE's actual library entry point against the fixture, with no installed-copy mutation.
  const update = f.cli('--input-type=module', '-e', `import { update, report } from ${JSON.stringify(join(ROOT, 'lib/adopt.mjs'))}; const r = report(update({automatic:true,home:process.env.HOME,orbit:process.cwd()})); console.log(r.text); process.exitCode=r.code;`);
  assert.equal(update.status, 1, update.stderr);
  assert.ok(frozen.blocks.some(r => update.stdout.includes(r.id)), update.stdout);
  writeFileSync(f.env.CHAIN_DRY_RELEASE_FILE, 'go');
  assert.equal((await run.ended).code, 0, run.output());
  await until(() => !f.gate('update').blocked, 'completed run still freezes UPDATE');
});

for (const mode of ['fast', 'held']) test(`${mode} launch: killed supervisor leaves live dry worker protected; all dead groups lapse`, async t => {
  const f = fixture(t);
  if (mode === 'held') f.env.CHAIN_DRY_GUARD = '1';
  initRun(f);
  const run = launch(f);
  await until(() => launched(f), 'dry agent was not published'); trackGroups(f);
  const worker = launched(f).pid;
  if (mode === 'held') assert.ok(readFreezes({ home: f.home }).records.some(r => r.reason === 'run freeze-run worker 1'), 'held worker is protected before release');
  run.child.kill('SIGKILL'); await run.ended;
  process.kill(worker, 0);
  assert.equal(f.gate('update').blocked, true);
  assert.ok(readFreezes({ home: f.home }).records.some(r => r.holder?.pid === worker), 'dry worker has its own lifetime freeze');
  writeFileSync(f.env.CHAIN_DRY_RELEASE_FILE, 'go');
  await until(() => !f.gate('update').blocked, 'dead supervisor and worker still freeze UPDATE');
});

test('a worker outliving its group leader retains the freeze until the last member exits', async t => {
  let f, run;
  // Register before fixture teardown and launch: kill the worker's detached group
  // even if an assertion fails before groupRecord returns or trackGroups runs.
  t.after(async () => {
    if (!f) return;
    const groups = readFreezes({ home: f.home }).records.map(r => r.holder?.pgid).filter(Boolean);
    if (run?.child.pid) groups.push(run.child.pid);
    await endGroups([...new Set(groups)]);
  });
  f = fixture(t);
  const receipt = join(f.root, 'worker');
  const script = join(f.root, 'leader.mjs');
  const watch = `import { exitWithTestOwner } from ${JSON.stringify(join(ROOT, 'tests/helpers/test-owner.mjs'))}; exitWithTestOwner(${JSON.stringify(testOwner())});`;
  const worker = `${watch} setInterval(()=>{},1000);`;
  writeFileSync(script, `${watch} import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs'; const c=spawn(process.execPath,['--input-type=module','-e',${JSON.stringify(worker)}],{stdio:'ignore'}); writeFileSync(${JSON.stringify(receipt)},String(c.pid)); setInterval(()=>{},1000);`);
  run = f.start(join(ROOT, 'lib/run-update-freeze-cli.mjs'), 'surviving group', process.execPath, script);
  await until(() => existsSync(receipt), 'descendant did not start'); trackGroups(f);
  if (process.env.TEST_PROCESS_LEAK_RELEASE) await until(() => existsSync(process.env.TEST_PROCESS_LEAK_RELEASE), 'interruption harness did not release');
  const group = await groupRecord(f.home);
  process.kill(group.holder.pid, 'SIGKILL'); await run.ended;
  const descendant = readPidFile(receipt);
  assert.ok(descendant > 0);
  process.kill(descendant, 0);
  assert.equal(f.gate('update').blocked, true);
  process.kill(-group.holder.pgid, 'SIGKILL');
  await until(() => !f.gate('update').blocked, 'last member death did not release group freeze');
});

test('start racing an update cannot publish a freeze or worker until activation ends', async t => {
  const f = fixture(t); initRun(f);
  const release = acquireActivation({ home: f.home, env: f.env, mode: 'update' });
  // Do not pass the updater capability to the unrelated racing starter.
  delete f.env.ORBIT_ACTIVATION_TOKEN;
  let run;
  try {
    run = launch(f);
    await until(() => run.output().includes('waiting for activation gate'), 'start did not meet update exclusion');
    assert.equal(launched(f), null);
    assert.equal(f.gate('update').blocked, false);
  } finally { release(); }
  await until(() => launched(f), 'start did not resume after update'); trackGroups(f);
  assert.equal(f.gate('update').blocked, true);
  writeFileSync(f.env.CHAIN_DRY_RELEASE_FILE, 'go');
  assert.equal((await run.ended).code, 0, run.output());
});

test('boundary releases only the supervisor hold and reacquires even when the callback fails', async t => {
  const f = fixture(t), hold = lifetimeUpdateFreeze('drain boundary', { home: f.home, env: f.env });
  try {
    assert.equal(f.gate('update').blocked, true);
    await assert.rejects(hold.boundary(async () => { assert.equal(f.gate('update').blocked, false); throw new Error('boundary failed'); }), /boundary failed/);
    assert.equal(f.gate('update').blocked, true);
  } finally { hold.release(); }
  assert.equal(f.gate('update').blocked, false);
});

test('malformed freeze store refuses a run before any worker starts', async t => {
  const f = fixture(t); initRun(f);
  mkdirSync(join(f.home, '.config/orbit'), { recursive: true }); writeFileSync(freezeFile(f.home), '{broken');
  const run = launch(f);
  assert.equal((await run.ended).code, 1);
  assert.match(run.output(), /freeze state unreadable/);
  assert.equal(launched(f), null);
});

test('legacy program supervisor holds UPDATE through its dry member runs and releases at end', async t => {
  const f = fixture(t);
  const run = f.start(join(ROOT, 'chain/program.mjs'), 'supervise', 'plans/fixture-program/PROGRAM.md', '--dry-run', '--timeout-seconds', '90');
  await until(() => f.gate('update').blocks.some(r => r.reason === 'program supervisor'), 'program did not acquire its freeze');
  assert.equal(f.gate('pull').blocked, false);
  writeFileSync(f.env.CHAIN_DRY_RELEASE_FILE, 'go');
  assert.equal((await run.ended).code, 0, run.output());
  await until(() => !f.gate('update').blocked, 'ended program still freezes UPDATE');
});

test('drain holds UPDATE while a task runs and releases after completion', async t => {
  const { drainProject } = await import('./helpers/drain-fixture.mjs');
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.plan({ a: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().some(a => a.outcome === 'live'), 'drain worker live');
  const frozen = checkFreezes({ home: p.env.HOME, scope: 'update', allProjects: true });
  assert.equal(frozen.blocked, true);
  assert.equal(frozen.blocks.filter(r => r.holder?.pid === loop.child.pid).length, 1,
    'the drain boundary must be able to release its hold without a second startup freeze keeping UPDATE blocked');
  assert.equal(checkFreezes({ home: p.env.HOME, scope: 'pull', allProjects: true }).blocked, false);
  p.put('release');
  const result = await loop.done;
  assert.equal(result.status, 0, result.stderr);
  assert.equal(checkFreezes({ home: p.env.HOME, scope: 'update', allProjects: true }).blocked, false);
});

test('an old record for a reused group ID cannot release the new live group', async t => {
  const f = fixture(t), receipt = join(f.root, 'ready');
  const run = f.start(join(ROOT, 'lib/run-update-freeze-cli.mjs'), 'current group', process.execPath, '-e',
    `require('node:fs').writeFileSync(${JSON.stringify(receipt)},'ready'); setInterval(()=>{},1000);`);
  await until(() => existsSync(receipt), 'group did not start');
  // The child can write its receipt before spawnFrozen records its holder (BF-MWHWB8UY03O6): wait for the record too,
  // and kill the group however the test ends, so a failure never leaves it running to hang the file.
  const current = await groupRecord(f.home);
  const state = readFreezes({ home: f.home });
  t.after(() => { try { process.kill(-current.holder.pgid, 'SIGKILL'); } catch { /* already gone */ } });
  const retired = { ...current, id: 'retired-incarnation', holder: { ...current.holder, started_at: '2000-01-01T00:00:00.000Z' } };
  writeFileSync(freezeFile(f.home), JSON.stringify({ version: 1, records: [retired, ...state.records] }));
  const blocks = f.gate('update').blocks;
  assert.ok(blocks.some(r => r.id === current.id), 'live incarnation must still block');
  assert.ok(!blocks.some(r => r.id === retired.id), 'reused leader releases only its old incarnation');
  process.kill(-current.holder.pgid, 'SIGKILL');
  await run.ended;
});

test('worker publication takes activation before program state so competing starts cannot invert the locks', async t => {
  const f = fixture(t), ready = join(f.root, 'state-held'), proceed = join(f.root, 'publish'), marker = join(f.root, 'second-start');
  const lock = join(f.root, 'program.lock'), worker = join(f.root, 'worker-published');
  const first = f.start('--input-type=module', '-e', `
    import { existsSync, writeFileSync } from 'node:fs';
    import { withUpdatePublicationLock, spawnFrozen } from ${JSON.stringify(join(ROOT, 'lib/run-update-freeze.mjs'))};
    withUpdatePublicationLock(${JSON.stringify(lock)}, () => {
      writeFileSync(${JSON.stringify(ready)}, 'ready');
      const deadline = Date.now() + 30000;
      while (!existsSync(${JSON.stringify(proceed)})) {
        if (Date.now() > deadline) throw new Error('publication barrier timed out');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
      }
      spawnFrozen(process.execPath, ['-e', ${JSON.stringify(`require('node:fs').writeFileSync(${JSON.stringify(worker)}, 'published')`)}], { stdio: 'ignore' });
    });`);
  await until(() => existsSync(ready), 'program state was not acquired');
  const second = f.start('--input-type=module', '-e', `
    import { writeFileSync } from 'node:fs';
    import { acquireActivation } from ${JSON.stringify(join(ROOT, 'lib/update-gate.mjs'))};
    import { withLock } from ${JSON.stringify(join(ROOT, 'plugin/lib/state.mjs'))};
    const release = acquireActivation();
    try { writeFileSync(${JSON.stringify(marker)}, 'activated'); withLock(${JSON.stringify(lock)}, () => {}); }
    finally { release(); }`);
  await until(() => second.output().includes('waiting for activation gate') || existsSync(marker), 'competing start did not reach exclusion');
  assert.equal(existsSync(marker), false, 'the competing start must not own activation while publication owns program state');
  writeFileSync(proceed, 'go');
  assert.equal((await first.ended).code, 0, first.output());
  assert.equal((await second.ended).code, 0, second.output());
  assert.equal(existsSync(worker), true);
});


test('the group record wait returns only once the record is published', async t => {
  const f = fixture(t);
  const run = f.start('-e', 'setInterval(() => {}, 1000)');
  const waiting = groupRecord(f.home, 2000);
  await delay(50);
  const record = setFreeze({ home: f.home, scope: 'update', owner: 'agent', reason: 'delayed publication',
    holder: { ...processHolder(run.child.pid), pgid: run.child.pid }, holder_bound: true });
  assert.equal((await waiting)?.id, record.id);
  const missing = fixture(t);
  await assert.rejects(groupRecord(missing.home, 100), { message: 'the freeze record never named its group' });
});

test('a failure after start ends the file within its bound', async t => {
  const f = fixture(t), receipt = join(f.root, 'orphan-pid'), scratch = join(f.root, 'failure.mjs');
  // Keep the receipt outside the inner fixture, whose teardown removes its own home.
  writeFileSync(scratch, `
    import { test } from 'node:test';
    import { existsSync } from 'node:fs';
    import { fixture, until } from ${JSON.stringify(join(ROOT, 'tests/helpers/run-update-freeze-fixture.mjs'))};
    test('intentional failure', async t => {
      const f = fixture(t);
      f.start('--input-type=module', '-e', ${JSON.stringify(`
        import { spawn } from 'node:child_process';
        const worker = spawn(process.execPath, ['-e', ${JSON.stringify(`require('node:fs').writeFileSync(${JSON.stringify(receipt)}, String(process.pid)); setInterval(() => {}, 1000);`)}], { detached: true, stdio: 'inherit' });
        setInterval(() => {}, 1000);
      `)});
      await until(() => existsSync(${JSON.stringify(receipt)}), 'worker did not start');
      throw new Error('failure after start regression');
    });
  `);
  const env = { ...f.env };
  delete env.NODE_TEST_CONTEXT;
  try {
    const result = spawnExited(process.execPath, [scratch], { cwd: ROOT, env, encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL' });
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout + result.stderr, /failure after start regression/);
    const pid = readPidFile(receipt);
    await until(() => {
      try { process.kill(pid, 0); return false; }
      catch (error) { if (error.code === 'ESRCH') return true; throw error; }
    }, 'worker survived the failed file');
  } finally {
    if (existsSync(receipt)) await endPids([readPidFile(receipt)]);
  }
});
