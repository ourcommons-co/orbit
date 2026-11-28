import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, utimesSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { checkFreezes, freezeDecision, freezeFile, freezeLog, longBlocks, processHolder, pruneDeadFreezes, readFreezes, SCOPES } from '../lib/freeze.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const NOW = Date.parse('2026-01-02T00:00:00Z');
const holder = { pid: 123, started_at: '2026-01-01T00:00:00.000Z' };
const record = (extra = {}) => ({ id: 'sample', scope: 'pull', owner: 'agent', project: '/fixture', reason: 'testing this commit',
  created_at: '2026-01-01T00:00:00.000Z', expires_at: '2026-01-03T00:00:00.000Z', holder, holder_bound: false, ...extra });
const decide = (r, extra = {}) => freezeDecision({ records: [r], holders: { 123: { ...holder, state: 'alive' } }, scope: r.scope, project: '/fixture', now: NOW, ...extra });

for (const scope of SCOPES) for (const owner of ['agent', 'operator']) {
  test(`${owner} ${scope}: automation stops; press and dispatch obey scope and owner power`, () => {
    const r = record({ scope, owner, holder: owner === 'agent' ? holder : null });
    assert.equal(decide(r).blocked, true);
    for (const mode of ['press', 'dispatch']) assert.equal(decide(r, { mode }).blocked, owner === 'operator' && scope === 'pull');
    assert.equal(decide(r, { scope: SCOPES.find(s => s !== scope) }).blocked, false);
  });
}

test('project freezes isolate projects; machine freezes apply to every project', () => {
  assert.equal(decide(record(), { project: '/other' }).blocked, false);
  assert.equal(decide(record({ project: null }), { project: '/other' }).blocked, true);
});

test('a dead or reused holder releases a freeze even before its expiry', () => {
  for (const observed of [{ state: 'dead' }, { state: 'alive', started_at: '2026-01-02T00:00:00.000Z' }]) {
    assert.equal(decide(record(), { holders: { 123: observed } }).blocked, false);
  }
});

test('expiry releases ordinary freezes even while their holder lives', () => {
  for (const owner of ['agent', 'operator']) assert.equal(decide(record({ owner, holder: owner === 'agent' ? holder : null, expires_at: new Date(NOW).toISOString() })).blocked, false);
});

test('holder-bound freezes never age out under surviving workers, but lapse on death', () => {
  const r = record({ holder_bound: true, expires_at: null });
  assert.equal(decide(r, { now: NOW + 365 * 86400000 }).blocked, true);
  assert.equal(decide(r, { holders: { 123: { state: 'dead' } } }).blocked, false);
});

test('unknown holder liveness fails closed for automation and never blocks a press', () => {
  const r = record({ holder_bound: true, expires_at: null });
  assert.equal(decide(r, { holders: {} }).blocked, true);
  assert.equal(decide(r, { holders: {}, mode: 'press' }).blocked, false);
  const actual = processHolder(process.pid, { probe: () => ({ status: 1 }), env: withoutOrbitEnv() });
  assert.equal(actual.state, 'unknown', 'a failed ps is not evidence that a live holder died');
});

test('unreadable state stops every automatic scope but permits press and dispatch', () => {
  for (const scope of SCOPES) for (const mode of ['automatic', 'press', 'dispatch']) {
    const result = freezeDecision({ errors: [{ id: 'unreadable', reason: 'bad JSON', created_at: null }], scope, mode });
    assert.equal(result.blocked, mode === 'automatic');
  }
});

test('long-block report includes only active blocks strictly older than the limit, including unreadable state', () => {
  const active = decide(record({ holder_bound: true, expires_at: null })).blocks;
  const unreadable = { id: 'unreadable', reason: 'bad JSON', created_at: '2025-12-31T00:00:00Z' };
  assert.deepEqual(longBlocks([...active, unreadable], { now: NOW, limitMs: 86400000 }), [{ ...unreadable, age_ms: 172800000 }]);
  assert.equal(longBlocks(decide(record({ expires_at: '2026-01-01T01:00:00Z' })).blocks, { now: NOW, limitMs: 1 }).length, 0);
});

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-freeze-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home'), main = join(dir, 'project'), remote = join(dir, 'remote.git');
  for (const p of [home, main]) mkdirSync(p);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', ORBIT_MAIN: main, CHAIN_REPO_ROOT: main };
  const run = (cmd, args, opts = {}) => spawnExited(cmd, args, { cwd: main, env, encoding: 'utf8', timeout: 15000, ...opts });
  const git = (...args) => { const r = run('git', args); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'staging'); hermeticGit(main, { env });
  git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
  adoptFixture(main, { backlog: false, chain: false, adapter: false, commands: { refresh: 'scripts/refresh.sh' } });
  mkdirSync(join(main, 'scripts'));
  for (const f of ['new-worktree.sh', 'mint-task.sh', 'refresh.sh']) writeFileSync(join(main, 'scripts', f), '#!/bin/sh\necho fixture-command\n', { mode: 0o755 });
  for (const f of ['mint-task-brief.mjs', 'batch-plan-brief.mjs', 'merge-status.mjs']) writeFileSync(join(main, 'scripts', f), '');
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  git('add', '.'); git('commit', '-qm', 'fixture');
  git('clone', '-q', '--bare', '--no-hardlinks', main, remote); hermeticGit(remote, { env });
  git('remote', 'add', 'origin', remote); git('fetch', '-q', 'origin');
  const cli = (...args) => run(join(ROOT, 'bin/orbit'), ['freeze', ...args]);
  const set = (...args) => {
    const r = cli('set', '--scope', 'pull', '--owner', 'agent', '--holder', String(process.pid), '--reason', 'testing this commit', '--for', '2h', '--json', ...args);
    assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout);
  };
  const shell = body => run('zsh', ['-f', '-c', 'source "$1/ops/agents.zsh"; _orbit_here || exit; ' + body, 'freeze-test', ROOT]);
  return { dir, home, main, run, git, cli, set, shell };
}

test('CLI records each scope and owner; automatic checks refuse and explicit press remains possible', t => {
  const fx = fixture(t);
  for (const scope of SCOPES) for (const owner of ['agent', 'operator']) {
    const args = ['set', '--scope', scope, '--owner', owner, '--reason', 'testing this commit', '--for', '2h', '--json'];
    if (owner === 'agent') args.push('--holder', String(process.pid));
    const set = fx.cli(...args); assert.equal(set.status, 0, set.stderr);
    const r = JSON.parse(set.stdout);
    assert.equal(fx.cli('check', '--scope', scope).status, 1);
    if (scope === 'update') assert.equal(fx.cli('check', '--scope', scope, '--machine').status, 1, 'global UPDATE sees project freezes');
    assert.equal(fx.cli('check', '--scope', scope, '--mode', 'press').status, owner === 'operator' && scope === 'pull' ? 1 : 0);
    assert.equal(fx.cli('lift', r.id, '--owner', 'operator', '--confirm', `lift ${r.id}`).status, 0);
  }
});

test('operator lift requires typed confirmation and logs it; an agent cannot lift another owner', t => {
  const fx = fixture(t);
  const r = fx.cli('set', '--scope', 'pull', '--owner', 'operator', '--reason', 'operator test', '--for', '1h', '--json');
  assert.equal(r.status, 0, r.stderr); const freeze = JSON.parse(r.stdout);
  const refused = fx.cli('lift', freeze.id, '--owner', 'agent', '--holder', String(process.pid));
  assert.equal(refused.status, 2); assert.match(refused.stderr, /only the owning agent or the operator/);
  assert.equal(fx.cli('lift', freeze.id, '--owner', 'operator').status, 2);
  assert.equal(fx.cli('check', '--scope', 'pull', '--mode', 'dispatch').status, 1);
  assert.equal(fx.cli('lift', freeze.id, '--owner', 'operator', '--confirm', `lift ${freeze.id}`).status, 0);
  assert.equal(fx.cli('check', '--scope', 'pull', '--mode', 'dispatch').status, 0);
  const event = readFileSync(freezeLog(fx.home), 'utf8').trim().split('\n').map(JSON.parse).at(-1);
  assert.equal(event.event, 'override'); assert.equal(event.confirmation, `lift ${freeze.id}`); assert.equal(event.record.reason, 'operator test');
});

test('an agent can lift only its live holder identity', t => {
  const fx = fixture(t), r = fx.set();
  assert.equal(fx.cli('lift', r.id, '--owner', 'agent', '--holder', String(process.ppid)).status, 2);
  assert.equal(fx.cli('lift', r.id, '--owner', 'agent', '--holder', String(process.pid)).status, 0);
  assert.equal(fx.cli('check', '--scope', 'pull').status, 0);
});

test('persisted dead holders and expired records release checks; malformed state refuses automation and mutations', t => {
  const fx = fixture(t), r = fx.set(), file = freezeFile(fx.home);
  const write = records => writeFileSync(file, JSON.stringify({ version: 1, records }));
  write([{ ...r, holder: { pid: 2147483647, started_at: r.holder.started_at } }]);
  assert.equal(fx.cli('check', '--scope', 'pull').status, 0);
  write([{ ...r, created_at: '2020-01-01T00:00:00Z', expires_at: '2020-01-02T00:00:00Z' }]);
  assert.equal(fx.cli('check', '--scope', 'pull').status, 0);
  writeFileSync(file, '{bad JSON');
  for (const scope of SCOPES) {
    assert.equal(fx.cli('check', '--scope', scope).status, 1);
    assert.equal(fx.cli('check', '--scope', scope, '--mode', 'press').status, 0);
  }
  assert.equal(fx.cli('lift', r.id, '--owner', 'operator', '--confirm', `lift ${r.id}`).status, 2);
  assert.equal(readFileSync(file, 'utf8'), '{bad JSON');
  rmSync(file); mkdirSync(file);
  assert.equal(checkFreezes({ home: fx.home, scope: 'pull', project: fx.main }).blocked, true, 'a filesystem read error is not an empty store');
  rmSync(file, { recursive: true }); symlinkSync(join(fx.home, 'missing-record'), file);
  assert.equal(checkFreezes({ home: fx.home, scope: 'pull', project: fx.main }).blocked, true, 'a dangling record is unreadable');
});

test('holder-bound CLI records have no expiry and report an old live freeze', t => {
  const fx = fixture(t);
  const r = fx.cli('set', '--scope', 'update', '--machine', '--owner', 'agent', '--holder', String(process.pid), '--holder-bound', '--reason', 'live workers', '--json');
  assert.equal(r.status, 0, r.stderr); const freeze = JSON.parse(r.stdout); assert.equal(freeze.expires_at, null);
  freeze.created_at = '2020-01-01T00:00:00Z';
  writeFileSync(freezeFile(fx.home), JSON.stringify({ version: 1, records: [freeze] }));
  const report = fx.cli('report', '--older-than', '1d', '--json');
  assert.equal(report.status, 0, report.stderr); assert.match(JSON.parse(report.stdout).notices.join(' '), /long block.*live workers.*no expiry/);
  writeFileSync(freezeFile(fx.home), '{bad JSON');
  utimesSync(freezeFile(fx.home), new Date(0), new Date(0));
  assert.match(fx.cli('report').stderr, /long block.*unreadable/);
});

test('PULL and dispatch sync refuse operator freezes before fetching, and allow agent freezes', t => {
  const fx = fixture(t), agent = fx.set();
  assert.equal(fx.shell('_main_sync').status, 0);
  assert.equal(fx.shell('_ops_pull').status, 0);
  assert.equal(fx.shell('_ops_pull --automatic').status, 1);
  assert.equal(fx.cli('lift', agent.id, '--owner', 'agent', '--holder', String(process.pid)).status, 0);
  const r = fx.cli('set', '--scope', 'pull', '--owner', 'operator', '--reason', 'leave checkout here', '--for', '2h', '--json');
  assert.equal(r.status, 0, r.stderr); const freeze = JSON.parse(r.stdout);
  fx.git('remote', 'set-url', 'origin', join(fx.dir, 'missing-remote'));
  for (const body of ['_main_sync', '_ops_pull']) {
    const blocked = fx.shell(body);
    assert.equal(blocked.status, 1, blocked.stderr);
    assert.match(blocked.stdout + blocked.stderr, /operator.*leave checkout here; until/);
    assert.doesNotMatch(blocked.stdout + blocked.stderr, /does not appear to be a git repository/);
  }
  assert.equal(fx.cli('lift', freeze.id, '--owner', 'operator', '--confirm', `lift ${freeze.id}`).status, 0);
  assert.match(fx.shell('_main_sync').stdout, /could not fetch/);
});

test('UPDATE and REFRESH check freezes before reading other state; press reaches the existing action', t => {
  const fx = fixture(t);
  fx.set('--scope', 'update'); fx.set('--scope', 'refresh');
  const module = new URL('../lib/adopt.mjs', import.meta.url).href;
  const update = automatic => fx.run(process.execPath, ['--input-type=module', '-e',
    `import { update, report } from ${JSON.stringify(module)}; const r = report(update({ automatic: ${automatic}, orbit: '/missing-fixture' })); console.log(r.text); process.exitCode = r.code;`]);
  assert.match(update(true).stdout, /freeze.*testing this commit/);
  assert.match(update(false).stdout, /git rev-parse failed/);
  const refresh = fx.run(process.execPath, [join(ROOT, 'ops/backlog_refresh.mjs'), '--automatic']);
  assert.equal(refresh.status, 1); assert.match(refresh.stderr, /freeze.*testing this commit/);
  const press = fx.run(process.execPath, [join(ROOT, 'ops/backlog_refresh.mjs')]);
  assert.equal(press.status, 1); assert.match(press.stderr, /has no backlog/);
  assert.equal(fx.shell('_ops_refresh --automatic').status, 1);
  assert.match(fx.shell('_ops_refresh').stdout, /fixture-command/);
});

test('invalid creation never writes state or silently creates a machine freeze', t => {
  const fx = fixture(t);
  for (const args of [[], ['--for', '0h'], ['--holder-bound'], ['--for', '1h', '--until', '2030-01-01'], ['--for', '1h', '--project', fx.home]]) {
    const r = fx.cli('set', '--scope', 'pull', '--owner', 'operator', '--reason', 'testing', ...args);
    assert.equal(r.status, 2, r.stdout);
  }
  assert.deepEqual(readFreezes({ home: fx.home }), { records: [], errors: [] });
});

test('default project follows the current repository even when the shell carries a different ORBIT_MAIN', t => {
  const fx = fixture(t);
  const r = fx.run(join(ROOT, 'bin/orbit'), ['freeze', 'set', '--scope', 'pull', '--owner', 'operator', '--reason', 'current project', '--for', '1h', '--json'],
    { env: { ...withoutOrbitEnv(), HOME: fx.home, ORBIT_MAIN: fx.home } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).project, realpathSync(fx.main));
  assert.equal(fx.cli('check', '--scope', 'pull').status, 1);
});

test('pruneDeadFreezes and checkFreezes garbage-collect dead holder PIDs and expired freezes', t => {
  const fx = fixture(t);
  const live = fx.cli('set', '--scope', 'update', '--owner', 'agent', '--holder', String(process.pid), '--holder-bound', '--reason', 'live holder', '--json');
  assert.equal(live.status, 0, live.stderr);
  const liveRec = JSON.parse(live.stdout);
  const deadRec = {
    id: 'dead-holder-1', scope: 'update', owner: 'agent', reason: 'stale worker', project: null,
    created_at: '2026-01-01T00:00:00.000Z', expires_at: null, holder_bound: true,
    holder: { pid: 99999999, started_at: '2026-01-01T00:00:00.000Z' },
  };
  const expiredRec = {
    id: 'expired-1', scope: 'pull', owner: 'operator', reason: 'old window', project: null,
    created_at: '2026-01-01T00:00:00.000Z', expires_at: '2026-01-01T01:00:00.000Z', holder_bound: false, holder: null,
  };
  writeFileSync(freezeFile(fx.home), JSON.stringify({ version: 1, records: [liveRec, deadRec, expiredRec] }));
  const pruned = pruneDeadFreezes({ home: fx.home, now: Date.parse('2026-01-02T00:00:00.000Z') });
  assert.deepEqual(pruned.sort(), ['dead-holder-1', 'expired-1']);
  assert.deepEqual(readFreezes({ home: fx.home }).records.map(r => r.id), [liveRec.id]);
  const events = readFileSync(freezeLog(fx.home), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(events.at(-1).event, 'gc');
  assert.equal(events.at(-1).count, 2);
});
