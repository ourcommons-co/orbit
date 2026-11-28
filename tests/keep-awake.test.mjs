import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { control, status, rpc, parseAssertion, parseProcesses } from '../ops/keep_awake.mjs';
import { fixture, until } from './helpers/keep-awake-fixture.mjs';

const opts = f => ({ system: f.system });
test('initial Off and unsupported status are read-only, no OS probes on unsupported hosts', async t => {
  const f = fixture(t);
  assert.equal((await status(opts(f))).state, 'Off');
  assert.equal((await control('off', opts(f))).state, 'Off');
  assert.ok(!existsSync(f.dir));
  const system = { ...f.system, platform: 'linux', boot: () => { throw Error('must not probe'); }, processes: () => { throw Error('must not probe'); } };
  for (const result of [await status({system}), await control('on', {system}), await control('off', {system})]) assert.equal(result.state, 'Unsupported');
  assert.ok(!existsSync(f.dir));
});

test('two checkout callers share one detached assertion; repeat On and Off are safe', async t => {
  const f = fixture(t);
  const values = await Promise.all([f.call('on'), f.call('on', f.other), f.call('on')]);
  assert.deepEqual(values.map(v => v.state), ['On', 'On', 'On']);
  assert.equal(readdirSync(f.home).filter(n => n.endsWith('.child')).length, 1);
  assert.equal((await f.call('status', f.other)).state, 'On');
  const record = f.record();
  const observed = await status(opts(f));
  assert.equal(observed.startedAt, Date.parse(`${record.child.identity} UTC`));
  assert.ok(observed.startedAt <= observed.observedAt);
  // A retained supervisor's older lifetime is not the new assertion's age.
  const oldOwner = { ...record.owner, identity: 'Mon Jan 1 00:00:00 2001' };
  writeFileSync(join(f.dir, 'state.json'), JSON.stringify({ ...record, owner: oldOwner }));
  const system = { ...f.system, processes: () => f.system.processes().map(p => p.pid === oldOwner.pid ? { ...p, identity: oldOwner.identity } : p) };
  assert.equal((await status({ system })).startedAt, observed.startedAt);
  for (const identity of ['unknown start', 'Mon Jan 1 00:00:00 2091']) {
    writeFileSync(join(f.dir, 'state.json'), JSON.stringify({ ...record, child: { ...record.child, identity } }));
    const value = await status(opts(f));
    assert.equal(value.state, 'On');
    assert.equal(value.startedAt, undefined, 'unusable starts never fall back to a guessed age');
  }
  writeFileSync(join(f.dir, 'state.json'), JSON.stringify(record));
  assert.equal(statSync(f.dir).mode & 0o777, 0o700);
  assert.equal(statSync(join(f.dir, 'state.json')).mode & 0o777, 0o600);
  assert.equal((await f.call('off', f.other)).state, 'Off');
  assert.equal((await f.call('off')).state, 'Off');
  await until(() => !f.system.processes().some(p => p.pid === record.child.pid), 'owned child exits');
});

test('launching shell exits and SIGHUP does not release; Off does', async t => {
  const f = fixture(t);
  const child = spawn('sh', ['-c', '"$NODE" "$RUNNER" on'], { cwd: f.repo, env: { ...f.env, NODE: process.execPath, RUNNER: f.runner } });
  let out = ''; child.stdout.on('data', s => out += s);
  assert.equal(await new Promise(r => child.on('close', r)), 0);
  assert.equal(JSON.parse(out).state, 'On');
  const record = f.record(); process.kill(record.owner.pid, 'SIGHUP');
  assert.equal((await f.call('status')).state, 'On');
  assert.equal((await f.call('off')).state, 'Off');
});

test('deterministic simultaneous On/Off waits at readiness and stop barriers', async t => {
  const f = fixture(t); f.flags({ holdReady: true });
  const on = f.call('on');
  await until(() => existsSync(join(f.home, 'start-called')), 'startup entered');
  assert.equal((await f.call('status')).state, 'Starting');
  const off = f.call('off', f.other);
  await until(() => readdirSync(join(f.dir, 'control')).length === 2, 'both callers entered control gate');
  f.flags({ holdStop: true });
  assert.equal((await on).state, 'On');
  await until(() => existsSync(join(f.home, 'stop-called')), 'stop entered');
  assert.equal((await f.call('status')).state, 'Stopping');
  writeFileSync(join(f.home, 'exit-child'), 'release');
  assert.equal((await off).state, 'Off');
  assert.equal(readdirSync(f.home).filter(n => n.endsWith('.child')).length, 1);
});

for (const [name, flag] of [['missing executable', 'missing'], ['early child exit', 'earlyExit'], ['assertion readiness timeout', 'noAssertion'], ['failed power inspection', 'powerError']]) {
  test(`${name} is visible and explicit retry recovers`, async t => {
    const f = fixture(t); f.flags({ [flag]: true });
    const failed = await f.call('on'); assert.equal(failed.state, 'Failed', failed.detail);
    assert.notEqual((await f.call('status')).state, 'On');
    f.flags({}); assert.equal((await f.call('on')).state, 'On');
    assert.equal((await f.call('off')).state, 'Off');
  });
}

test('unexpected child exit and failed inspection never preserve green On; stop failure is recoverable', async t => {
  const f = fixture(t); assert.equal((await f.call('on')).state, 'On');
  f.flags({ inspectError: true }); assert.equal((await status(opts(f))).state, 'Unknown');
  f.flags({ powerError: true }); assert.equal((await f.call('status')).state, 'Unknown');
  f.flags({ stopError: true }); assert.equal((await f.call('off')).state, 'Failed');
  assert.equal((await f.call('status')).state, 'Failed');
  assert.equal((await f.call('off')).state, 'Failed', 'a signal error is not evidence of child exit');
  f.flags({}); assert.equal((await f.call('off')).state, 'Off');
  assert.equal((await f.call('on')).state, 'On');
  writeFileSync(join(f.home, 'exit-child'), 'exit');
  await until(() => f.record().state === 'Failed', 'child exit observed');
  assert.equal((await f.call('status')).state, 'Failed');
});

test('boot change disables saved intention, PID reuse cannot signal a saved process', async t => {
  const f = fixture(t); assert.equal((await f.call('on')).state, 'On');
  const old = f.record(); await f.call('off');
  // Reuse a real fixture supervisor PID under a different identity; it is never killed.
  const stale = { ...old, owner: { ...old.owner, identity: 'previous process' }, child: { pid: process.pid, identity: 'previous child process' } };
  writeFileSync(join(f.dir, 'state.json'), JSON.stringify(stale), { mode: 0o600 });
  assert.equal((await f.call('status')).state, 'Failed');
  assert.equal((await f.call('off')).state, 'Off');
  assert.ok(f.system.processes().some(p => p.pid === old.owner.pid));
  writeFileSync(join(f.dir, 'state.json'), JSON.stringify({ ...old, state: 'On' }), { mode: 0o600 });
  f.flags({ boot: 'next-boot' });
  assert.equal((await f.call('status')).state, 'Off');
  assert.equal(readdirSync(f.home).filter(n => n.endsWith('.child')).length, 1, 'read never re-enables');
});

test('corrupt and unsafe records fail closed; authenticated control never adopts an unrelated endpoint', async t => {
  const f = fixture(t); await f.call('on'); await f.call('off');
  const record = f.record();
  await assert.rejects(rpc({ ...record, secret: '0'.repeat(64) }, 'on', 500));
  assert.equal((await f.call('status')).state, 'Off');
  for (const corrupt of ['{broken', 'null', 'false', '0', '[]']) {
    writeFileSync(join(f.dir, 'state.json'), corrupt);
    assert.equal((await f.call('on')).state, 'Unknown');
    assert.equal((await f.call('off')).state, 'Unknown');
  }
  rmSync(join(f.dir, 'state.json'));
  assert.equal((await f.call('status')).state, 'Unknown');
  assert.equal((await f.call('on')).state, 'Unknown');
  assert.equal(readdirSync(f.home).filter(n => n.endsWith('.child')).length, 1);
  const g = fixture(t); mkdirSync(join(g.home, '.cache/orbit'), { recursive: true });
  symlinkSync(g.repo, g.dir);
  assert.equal((await g.call('on')).state, 'Unknown');
  assert.deepEqual(readdirSync(g.repo).sort(), ['.git', 'sentinel']);
});

test('stale control contenders are removed by identity, failed inspection cannot steal a lock', async t => {
  const f = fixture(t); await f.call('on'); await f.call('off');
  const lock = join(f.dir, 'control', 'stale.json');
  writeFileSync(lock, JSON.stringify({ id: 'stale', pid: process.pid, identity: 'old identity', boot: f.system.boot(), choosing: true, ticket: 1 }), { mode: 0o600 });
  f.flags({ inspectError: true }); assert.equal((await f.call('on')).state, 'Unknown'); assert.ok(existsSync(lock));
  f.flags({}); assert.equal((await f.call('on')).state, 'On'); assert.ok(!existsSync(lock));
});

test('forced supervisor exit releases child and is reported Failed without automatic restart', async t => {
  const f = fixture(t); await f.call('on'); const record = f.record();
  process.kill(record.owner.pid, 'SIGKILL');
  await until(() => !f.system.processes().some(p => p.pid === record.child.pid), 'supervisor binding releases child');
  assert.equal((await f.call('status')).state, 'Failed');
  assert.equal(readdirSync(f.home).filter(n => n.endsWith('.child')).length, 1);
  assert.equal((await f.call('on')).state, 'On');
});

test('macOS observation parsers reject missing data and select only the owned idle assertion', () => {
  assert.equal(parseAssertion('Listed by owning process:\n pid 42(caffeinate): [id] 00:01 PreventUserIdleSystemSleep named: "caffeinate"', 42), true);
  assert.equal(parseAssertion('Listed by owning process:\n pid 43(caffeinate): [id] PreventUserIdleSystemSleep', 42), false);
  assert.equal(parseAssertion('Listed by owning process:\n pid 42(caffeinate): [id] PreventUserIdleDisplaySleep', 42), false);
  assert.throws(() => parseAssertion('', 42)); assert.throws(() => parseProcesses(''));
  const source = readFileSync(new URL('../ops/keep_awake.mjs', import.meta.url), 'utf8');
  assert.match(source, /spawn\('\/usr\/bin\/caffeinate', \['-i', '-w', String\(process.pid\)\]/);
  assert.doesNotMatch(source, /pmset.*(?:-a|-b|-c)|launchctl|\.kill\(record\./);
});

test('failed supervisor launch and boot inspection are truthful and recoverable in one caller', async t => {
  const f = fixture(t); f.flags({ launchError: true });
  assert.equal((await control('on', opts(f))).state, 'Failed');
  assert.equal((await status(opts(f))).state, 'Failed');
  assert.equal((await control('off', opts(f))).state, 'Off');
  f.flags({ bootError: true }); assert.equal((await status(opts(f))).state, 'Unknown');
  f.flags({}); assert.equal((await control('on', opts(f))).state, 'On');
  assert.equal((await control('off', opts(f))).state, 'Off');
});

test('a helper that exits before it is ready is reported at once', async t => {
  for (const launchMode of ['exit', 'missing']) {
    const f = fixture(t); f.flags({ launchMode });
    const started = Date.now();
    const failed = await control('on', opts(f));
    const elapsed = Date.now() - started;
    assert.equal(failed.state, 'Failed', failed.detail);
    assert.match(failed.detail, /helper exited before it was ready/);
    assert.ok(elapsed < 2000, `early exit took ${elapsed} ms`);
    assert.equal(f.record().state, 'Failed');
    f.flags({});
    assert.equal((await control('on', opts(f))).state, 'On');
    assert.equal((await control('off', opts(f))).state, 'Off');
  }
});

test('a live helper that is not ready keeps the readiness timeout', async t => {
  for (const launchMode of ['hold', 'no child returned']) {
    const f = fixture(t); f.flags({ launchMode: 'hold' });
    const system = launchMode === 'hold' ? f.system : { ...f.system, launch: () => {} };
    const started = Date.now();
    const failed = await control('on', { system });
    assert.equal(failed.state, 'Failed');
    assert.equal(failed.detail, 'keep-awake helper failed to start; choose On to retry');
    assert.ok(Date.now() - started >= 5000, 'readiness deadline is unchanged');
    assert.equal(f.record().state, 'Failed');
  }

  // Publish between polls, on the real child's exit: the port must win over exit.
  const f = fixture(t); f.flags({ launchMode: 'exit' });
  const server = createServer(socket => {
    socket.on('data', () => socket.end(JSON.stringify({ state: 'On', detail: 'published readiness' }) + '\n'));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const system = { ...f.system, launch: id => {
    const child = f.system.launch(id);
    child.once('exit', () => writeFileSync(join(f.dir, 'state.json'), JSON.stringify({ ...f.record(), port: server.address().port })));
    return child;
  } };
  const ready = await control('on', { system });
  assert.equal(ready.state, 'On', ready.detail);
  assert.equal(ready.detail, 'published readiness');
});

test('startup ownership change wins over helper exit', async t => {
  const f = fixture(t); f.flags({ launchMode: 'exit' });
  const system = { ...f.system, launch: id => {
    const child = f.system.launch(id);
    child.once('exit', () => writeFileSync(join(f.dir, 'state.json'), JSON.stringify({ ...f.record(), id: '00000000-0000-0000-0000-000000000000' })));
    return child;
  } };
  const value = await control('on', { system });
  assert.equal(value.state, 'Unknown');
  assert.equal(value.detail, 'keep-awake startup ownership changed');
  assert.equal(f.record().state, 'Starting', 'replacement record is untouched');
});

test('stop timeout retains a failure until explicit Off retries release', async t => {
  const f = fixture(t); await f.call('on'); f.flags({ holdStop: true });
  const value = await f.call('off'); assert.equal(value.state, 'Failed'); assert.match(value.detail, /may remain active/);
  assert.equal((await f.call('status')).state, 'Failed');
  f.flags({}); assert.equal((await f.call('off')).state, 'Off');
});

test('Off never adopts or terminates an external helper', async t => {
  const f = fixture(t);
  const external = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  t.after(() => { external.kill('SIGTERM'); });
  await f.call('on'); await f.call('off');
  assert.equal(external.exitCode, null); assert.equal(external.signalCode, null);
  assert.doesNotThrow(() => process.kill(external.pid, 0));
});
