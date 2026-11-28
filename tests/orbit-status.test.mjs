import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync, readlinkSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { activationFile, readActivation } from '../lib/router/activation.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { routerStatus, routerLine } from '../lib/status.mjs';
import { ask, enroll, escalate } from '../lib/morse/broker.mjs';
import { recordQualification } from '../lib/morse/capabilities.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { startHost, stopHost } from '../lib/morse/host.mjs';
import { morseDir, transact } from '../lib/morse/store.mjs';

const orbit = resolve('bin/orbit');
const check = (name, status, conclusion = '') => ({ __typename: 'CheckRun', name, status, conclusion });
const pr = (number, checks) => ({ number, title: `Change ${number}`, headRefName: `feat/change-${number}`, statusCheckRollup: checks });

function digest(root) {
  const hash = createHash('sha256');
  function walk(dir) {
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name), stat = lstatSync(file);
      hash.update(file.slice(root.length)).update(String(stat.mode));
      if (stat.isSymbolicLink()) hash.update(readlinkSync(file));
      else if (stat.isDirectory()) walk(file);
      else hash.update(readFileSync(file));
    }
  }
  walk(root); return hash.digest('hex');
}

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-status-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo'), home = join(root, 'home'), bin = join(root, 'bin');
  for (const dir of [repo, home, bin]) mkdirSync(dir);
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([key]) => !/^(CHAIN_|GH_|GITHUB_|GIT_|CLAUDE_|OPS_)/.test(key))),
    HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: join(home, '.cache'),
    PATH: `${bin}:${process.env.PATH}`, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig') }; // path-allow: git, bash and node exercise status against the scratch checkout
  const git = (...args) => {
    const r = spawnExited('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
  };
  git('init', '-q', '-b', 'staging'); hermeticGit(repo);
  adoptFixture(repo, { chain: false, adapter: false });
  mkdirSync(join(repo, 'scripts'));
  writeFileSync(join(repo, 'scripts/backlog.sh'), '#!/bin/sh\nprintf "[]\\n"\n', { mode: 0o755 });
  writeFileSync(join(repo, '.gitignore'), '.orbit/chain/\n.orbit/programs/\n');
  git('add', '.'); git('commit', '-qm', 'fixture');
  git('remote', 'add', 'origin', repo);
  git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  git('switch', '-qc', 'feat/unlanded');
  writeFileSync(join(repo, 'docs/backlog/nf-123456789abc.md'), '---\nid: NF-123456789ABC\ntitle: A stranded task\nstatus: TODO\n---\n');
  git('add', 'docs/backlog'); git('commit', '-qm', 'unlanded task');
  const stub = body => writeFileSync(join(bin, 'gh'), `#!${process.execPath}\n${body}\n`, { mode: 0o755 });
  stub(`const a = process.argv.slice(2);
    if (process.env.GH_NO_UPDATE_NOTIFIER !== '1' || process.env.GH_PROMPT_DISABLED !== '1') process.exit(93);
    if (a.includes('--label')) { if (a[a.indexOf('--label') + 1] !== 'ready-to-land') process.exit(94); console.log('[{"number":11},{"number":12}]'); process.exit(0); }
    if (a[0] !== 'pr' || a[1] !== 'list' || a[a.indexOf('--state') + 1] !== 'open') process.exit(91);
    if (a.includes('--author')) {
      if (a[a.indexOf('--author') + 1] !== '@me' || a[a.indexOf('--json') + 1] !== 'number,title,headRefName,statusCheckRollup') process.exit(92);
      console.log(${JSON.stringify(JSON.stringify([pr(7, [check('ci-ok', 'COMPLETED', 'SUCCESS')])]))});
    } else console.log('[{"number":7,"headRefName":"feat/unlanded"}]');`);
  const runRoot = join(repo, '.orbit/chain'), programRoot = join(repo, '.orbit/programs');
  const ts = new Date().toISOString();
  const plan = { batch: 'fixture', units: [{ id: 'first', scope: { tasks: [], paths: [] } }],
    limits: { unit_cap: 1, wall_clock_hours: 1, budget_usd_per_agent: 1 }, stop: { extra: [] } };
  const run = (id, live) => {
    const dir = join(runRoot, id); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ run_id: id, plan: 'plans/PLAN.md', first_unit: 1, plan_snapshot: plan }));
    writeFileSync(join(dir, 'log.jsonl'), JSON.stringify({ event: live ? 'supervisor-start' : 'supervisor-stop', ts, session_id: 'fixture', pid: process.pid, run_id: id }) + '\n');
  };
  run('live-batch', true); run('ended-batch', false);
  const program = (id, terminal = null) => {
    const dir = join(programRoot, id); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'program.json'), JSON.stringify({ program: id, created_at: ts, terminal,
      snapshot: { program: id, title: 'Fixture program', limits: { lanes: 1, budget_usd: 10, wall_clock_hours: 2 },
        stages: [{ id: 'stage', lanes: [{ plan: 'plans/PLAN.md', surfaces: ['src/**'], plan_snapshot: plan }] }] } }));
    writeFileSync(join(dir, 'log.jsonl'), '');
  };
  program('open-program'); program('ended-program', { reason: 'program-complete', at: ts });
  const cli = (args = ['--json'], options = {}) => spawnExited(orbit, ['status', ...args], { cwd: repo, env, encoding: 'utf8', timeout: 20_000, ...options });
  return { root, repo, home, bin, env, git, stub, runRoot, programRoot, cli };
}

test('status JSON and table combine the three real sources without changing any fixture bytes', t => {
  const f = fixture(t), before = digest(f.root);
  const r = f.cli(); assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(r.stdout);
  assert.deepEqual(Object.keys(data), ['prs', 'runs', 'stranded']);
  assert.deepEqual(data.prs, [{ number: 7, title: 'Change 7', branch: 'feat/change-7', ci: 'success' }]);
  assert.deepEqual(data.runs.map(r => [r.kind, r.id]), [['batch', 'live-batch'], ['program', 'open-program']]);
  assert.equal(data.runs[0].state, 'live');
  assert.equal(data.stranded[0].id, 'NF-123456789ABC');
  assert.equal(data.stranded[0].branches[0].pr, 7);
  const plain = f.cli([]); assert.equal(plain.status, 0, plain.stderr);
  for (const text of ['PR', 'ci-ok', '#7', 'success', 'live-batch', 'open-program', 'NF-123456789ABC']) assert.ok(plain.stdout.includes(text), text);
  assert.doesNotMatch(plain.stdout, /ended-batch|ended-program/);
  assert.equal(digest(f.root), before);
});

test('PR normalization uses only ci-ok, handles legacy statuses, and never makes missing checks green', async () => {
  const { pullRequests } = await import('../lib/status.mjs');
  const rows = [pr(1, [check('other', 'COMPLETED', 'FAILURE'), check('ci-ok', 'COMPLETED', 'SUCCESS')]),
    pr(2, [check('ci-ok', 'IN_PROGRESS')]), pr(3, [check('ci-ok', 'COMPLETED', 'FAILURE')]), pr(4, []),
    pr(5, null), pr(6, [{ __typename: 'StatusContext', context: 'ci-ok', state: 'ERROR' }]),
    pr(7, [check('ci-ok', 'COMPLETED', 'SKIPPED')]), pr(8, [check('ci-ok', 'COMPLETED', 'CANCELLED')]),
    pr(9, [check('ci-ok', 'COMPLETED', 'SUCCESS'), check('ci-ok', 'QUEUED')])];
  assert.deepEqual(pullRequests(rows).map(p => p.ci), ['success', 'pending', 'failure', 'missing', 'missing', 'failure', 'skipped', 'cancelled', 'pending']);
  assert.throws(() => pullRequests({}), /pull request/i);
  assert.throws(() => pullRequests([{}]), /pull request/i);
});

// A ci-ok CheckRun as gh prints it for a workflow job: its run id in detailsUrl, and when it started.
const runCheck = (run, status, conclusion, startedAt) => ({ ...check('ci-ok', status, conclusion),
  detailsUrl: `https://github.com/example/orbit/actions/runs/${run}/job/${run}1`, startedAt });

test('ci-ok is judged by the newest workflow run on the head, not by every run GitHub keeps in the rollup', async () => {
  const { ciState } = await import('../lib/status.mjs');
  // #1233 on 2026-11-10: run 42764789781 failed at 10:04, then run 42798261611 on the same head passed at 10:33.
  const oldFailure = runCheck(42764789781, 'COMPLETED', 'FAILURE', '2026-11-10T10:04:19Z');
  const newSuccess = runCheck(42798261611, 'COMPLETED', 'SUCCESS', '2026-11-10T10:33:20Z');
  assert.equal(ciState([oldFailure, newSuccess]), 'success', 'a later passing run clears an older failure');
  assert.equal(ciState([newSuccess, oldFailure]), 'success', 'in whatever order gh prints them');
  assert.equal(ciState([runCheck(1, 'COMPLETED', 'SUCCESS', '2026-11-10T06:07:40Z'), oldFailure, newSuccess]), 'success');
  // The newest run decides, whatever the older ones concluded.
  const oldSuccess = runCheck(100, 'COMPLETED', 'SUCCESS', '2026-11-10T10:00:00Z');
  assert.equal(ciState([oldSuccess, runCheck(200, 'IN_PROGRESS', '', '2026-11-10T11:00:00Z')]), 'pending');
  assert.equal(ciState([oldSuccess, runCheck(200, 'COMPLETED', 'FAILURE', '2026-11-10T11:00:00Z')]), 'failure');
  assert.equal(ciState([oldSuccess, runCheck(200, 'COMPLETED', 'CANCELLED', '2026-11-10T11:00:00Z')]), 'cancelled');
  // A re-run attempt keeps its run id but is the newest by its start: its verdict stands over a run with a higher id.
  assert.equal(ciState([runCheck(300, 'COMPLETED', 'SUCCESS', '2026-11-10T10:30:00Z'), runCheck(200, 'COMPLETED', 'FAILURE', '2026-11-10T12:00:00Z')]), 'failure');
  // Within one run, duplicate ci-ok checks still fail on any failure or outstanding job.
  assert.equal(ciState([runCheck(200, 'COMPLETED', 'SUCCESS', '2026-11-10T11:00:00Z'), runCheck(200, 'COMPLETED', 'FAILURE', '2026-11-10T11:00:00Z')]), 'failure');
  assert.equal(ciState([runCheck(200, 'COMPLETED', 'SUCCESS', '2026-11-10T11:00:00Z'), runCheck(200, 'QUEUED', '', '2026-11-10T11:00:00Z')]), 'pending');
  // A StatusContext has no run and always counts; a check run with no run id or start is told from nothing and counts too.
  assert.equal(ciState([newSuccess, { __typename: 'StatusContext', context: 'ci-ok', state: 'ERROR' }]), 'failure');
  assert.equal(ciState([newSuccess, check('ci-ok', 'COMPLETED', 'FAILURE')]), 'failure');
  // A malformed details URL or start never makes a failure green: the entry counts with the newest run.
  assert.equal(ciState([newSuccess, { ...check('ci-ok', 'COMPLETED', 'FAILURE'), detailsUrl: 'not a url', startedAt: 'yesterday' }]), 'failure');
  assert.throws(() => ciState('green'), /invalid pull request checks/);
});

test('unavailable gh is explicit, exits zero, preserves other sources and does not write', t => {
  const f = fixture(t);
  for (const body of ['console.error("network is unavailable"); process.exit(1);', 'console.log("invalid JSON");', 'console.log("{}");']) {
    f.stub(body); const before = digest(f.root), r = f.cli();
    assert.equal(r.status, 0, r.stderr);
    const data = JSON.parse(r.stdout);
    assert.ok(data.prs.unavailable);
    assert.ok(data.runs.some(r => r.id === 'live-batch'));
    assert.ok(data.stranded.unavailable);
    assert.equal(data.stranded.tasks[0].id, 'NF-123456789ABC');
    assert.equal(digest(f.root), before);
  }
});

test('missing gh reports unavailable rather than no PRs', t => {
  const f = fixture(t), tools = join(f.root, 'minimal-bin'); mkdirSync(tools);
  for (const tool of ['bash', 'node', 'git', 'dirname', 'ps']) {
    const found = spawnSync('which', [tool], { encoding: 'utf8' }); assert.equal(found.status, 0);
    symlinkSync(found.stdout.trim(), join(tools, tool));
  }
  const before = digest(f.root), r = f.cli(['--json'], { env: { ...f.env, PATH: tools } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).prs.unavailable, /gh|ENOENT/);
  assert.equal(digest(f.root), before);
});

test('unreadable run and program records are visible alongside healthy live runs', t => {
  const f = fixture(t);
  writeFileSync(join(f.runRoot, 'ended-batch/run.json'), '{broken');
  writeFileSync(join(f.programRoot, 'ended-program/program.json'), '{broken');
  const before = digest(f.root), r = f.cli(); assert.equal(r.status, 0, r.stderr);
  const rows = JSON.parse(r.stdout).runs;
  assert.ok(rows.find(r => r.id === 'live-batch')?.state);
  assert.ok(rows.find(r => r.id === 'ended-batch')?.unavailable);
  assert.ok(rows.find(r => r.id === 'ended-program')?.unavailable);
  assert.equal(digest(f.root), before);
});

test('missing lifecycle logs and missing metadata are unavailable instead of hiding runs', t => {
  const f = fixture(t);
  rmSync(join(f.runRoot, 'live-batch/log.jsonl'));
  rmSync(join(f.runRoot, 'ended-batch/run.json'));
  rmSync(join(f.programRoot, 'open-program/log.jsonl'));
  const before = digest(f.root), r = f.cli(); assert.equal(r.status, 0, r.stderr);
  const rows = JSON.parse(r.stdout).runs;
  for (const id of ['live-batch', 'ended-batch', 'open-program']) assert.ok(rows.find(r => r.id === id)?.unavailable, id);
  assert.equal(digest(f.root), before);
});

test('failed mandatory Git enumerations make stranded unavailable, never empty', t => {
  const f = fixture(t);
  const realGit = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim();
  for (const command of ['log', 'worktree', 'status', 'for-each-ref', 'ls-tree']) {
    writeFileSync(join(f.bin, 'git'), `#!${process.execPath}\nconst args = process.argv.slice(2);
      if (args.includes(${JSON.stringify(command)})) process.exit(1);
      const r = require('node:child_process').spawnSync(${JSON.stringify(realGit)}, args, { stdio: 'inherit' });
      process.exit(r.status ?? 1);\n`, { mode: 0o755 });
    const before = digest(f.root), r = f.cli(); assert.equal(r.status, 0, r.stderr);
    assert.ok(JSON.parse(r.stdout).stranded.unavailable, command);
    assert.equal(digest(f.root), before);
  }
});

test('missing run roots are empty; a non-directory root and absent base ref are unavailable', t => {
  const f = fixture(t);
  rmSync(f.runRoot, { recursive: true }); rmSync(f.programRoot, { recursive: true });
  assert.deepEqual(JSON.parse(f.cli().stdout).runs, []);
  writeFileSync(f.runRoot, 'not a directory'); f.git('update-ref', '-d', 'refs/remotes/origin/staging');
  const before = digest(f.root), r = f.cli(); assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(r.stdout);
  assert.ok(data.runs.find(r => r.kind === 'batch')?.unavailable);
  assert.match(data.stranded.unavailable, /origin\/staging/);
  assert.equal(digest(f.root), before);
});

test('status discovers shared state from a linked worktree subdirectory', t => {
  const f = fixture(t), wt = join(f.root, 'worktree');
  f.git('worktree', 'add', '-qb', 'feat/second', wt);
  const before = digest(f.root), r = f.cli(['--json'], { cwd: join(wt, 'docs') });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(JSON.parse(r.stdout).runs.some(r => r.id === 'live-batch'));
  assert.equal(digest(f.root), before);
});

test('status leaves expired holds intact instead of cleaning them up while reading', t => {
  const f = fixture(t);
  writeFileSync(join(f.runRoot, 'HOLD'), JSON.stringify({ until: '2000-01-01T00:00:00Z', reason: 'expired', run_id: 'old' }));
  const before = digest(f.root), r = f.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.ok(JSON.parse(r.stdout).runs.some(r => r.id === 'open-program' && r.state));
  assert.equal(digest(f.root), before);
});

test('pure summary preserves unavailable and partial sources and excludes ended work', async () => {
  const { liveRuns, strandedTasks, renderStatus } = await import('../lib/status.mjs');
  const runs = liveRuns([{ run_id: 'live', live: true, batch: 'batch', units_done: [1] }, { run_id: 'ended', live: false },
    { kind: 'batch', id: 'broken', unavailable: 'cannot read log' }],
  [{ program: 'waiting', title: 'Program', terminal: null, state: 'waiting' }, { program: 'done', terminal: { reason: 'complete' } }]);
  assert.deepEqual(runs, [{ kind: 'batch', id: 'live', state: 'live', batch: 'batch', units_done: [1] },
    { kind: 'batch', id: 'broken', unavailable: 'cannot read log' }, { kind: 'program', id: 'waiting', title: 'Program', state: 'waiting' }]);
  assert.deepEqual(strandedTasks({ tasks: [], checked: { prs: true, origin: true } }), []);
  const stranded = strandedTasks({ tasks: [{ id: 'NF-123456789ABC', title: 'Task', status: 'TODO' }], checked: { prs: true, origin: false } });
  assert.match(stranded.unavailable, /origin/); assert.equal(stranded.tasks.length, 1);
  const plain = renderStatus({ prs: { unavailable: 'network down' }, runs, stranded });
  assert.match(plain, /Unavailable: network down/); assert.match(plain, /cannot read log/); assert.match(plain, /NF-123456789ABC/);
});

test('bad status arguments exit two; outside a repository reports unavailable', t => {
  const f = fixture(t);
  assert.equal(f.cli(['--unknown']).status, 2);
  const r = f.cli(['--json'], { cwd: f.home }); assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(r.stdout);
  for (const source of ['prs', 'runs', 'stranded']) assert.ok(data[source].unavailable, source);
});

test('status says when ready-to-land pull requests wait on a stopped lander', async t => {
  const f = fixture(t), land = join(f.repo, '.orbit/land');
  const setAuthority = authority => {
    const file = join(f.repo, '.orbit/config.json');
    const { landing, ...config } = JSON.parse(readFileSync(file, 'utf8'));
    writeFileSync(file, JSON.stringify(authority ? { ...config, landing: { authority } } : config));
  };
  const state = (meta, stop) => {
    rmSync(land, { recursive: true, force: true }); mkdirSync(land, { recursive: true });
    if (meta !== undefined) writeFileSync(join(land, 'lander.json'), typeof meta === 'string' ? meta : JSON.stringify(meta));
    if (stop) writeFileSync(join(land, 'STOP'), '2026-11-11T00:01:00.000Z\n');
  };
  const read = () => {
    const json = f.cli(['--json']); assert.equal(json.status, 0, json.stderr);
    const text = f.cli([]); assert.equal(text.status, 0, text.stderr);
    return { lander: JSON.parse(json.stdout).lander, text: text.stdout };
  };
  setAuthority('lander');

  // stopped: ended, then a STOP file with a dead pid
  state({ pid: null, started: '2026-11-10T10:00:00.000Z', ended: '2026-11-11T00:01:00.000Z', ended_by: 'stop' }, true);
  let r = read();
  assert.equal(r.lander.state, 'stopped');
  assert.equal(r.lander.since, '2026-11-11T00:01:00.000Z');
  assert.equal(r.lander.waiting, 2);
  assert.equal(r.lander.start, 'orbit land start');
  assert.match(r.text, /lander: stopped since 2026-11-11T00:01:00\.000Z; 2 pull requests labelled ready-to-land wait on it; start it with `orbit land start`/);
  state(undefined, true);
  r = read(); assert.equal(r.lander.state, 'stopped'); assert.equal(r.lander.since, '2026-11-11T00:01:00.000Z');

  // running: a live process that is a lander
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)', 'land.mjs'], { stdio: 'ignore' });
  t.after(() => child.kill());
  await new Promise(done => child.once('spawn', done));
  state({ pid: child.pid, started: '2026-11-12T08:00:00.000Z', ended: null });
  r = read();
  assert.equal(r.lander.state, 'running');
  assert.equal(r.lander.waiting, undefined);
  assert.match(r.text, /lander: running/);
  assert.doesNotMatch(r.text, /wait on it|orbit land start/);

  // unreadable: never running
  state('{not json');
  r = read();
  assert.equal(r.lander.state, 'unavailable');
  assert.match(r.text, /lander: unavailable/);
  assert.doesNotMatch(r.text, /lander: running/);

  // absent: no lander has run here
  state(undefined);
  r = read(); assert.equal(r.lander.state, 'absent'); assert.equal(r.lander.waiting, 2);
  assert.match(r.text, /lander: no lander has run here/);

  // off: no line, no key
  setAuthority(null); state({ pid: null, ended: '2026-11-11T00:01:00.000Z' }, true);
  r = read(); assert.equal(r.lander, undefined); assert.doesNotMatch(r.text, /lander:/);
});

const routerNow = Date.parse('2026-11-17T00:00:00.000Z');
for (const [name, offset, state] of [
  ['current beyond three days', 3 * 86400000 + 1, 'current'],
  ['warns at the three-day boundary', 3 * 86400000, 'expiring'],
  ['expires at the exact deadline', 0, 'expired'],
]) test(`router status ${name}`, () => {
  const expires_at = new Date(routerNow + offset).toISOString();
  const status = routerStatus('automatic', { expires_at }, { now: routerNow });
  assert.equal(status.state, state);
  assert.equal(status.expires_at, expires_at);
  assert.ok(routerLine(status).includes(expires_at));
  assert.match(status.renew, /orbit router activate .* --days <n>$/);
});

test('status says when the router activation expires', async t => {
  const f = fixture(t), configFile = join(f.repo, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  const file = activationFile(f.repo, f.env);
  mkdirSync(dirname(file), { recursive: true });
  const setMode = mode => writeFileSync(configFile, JSON.stringify({ ...config, ...(mode ? { router: { mode } } : {}) }));
  const record = days => ({ policy: POLICY_VERSION, project: f.repo, seat: 'operator', profiles: [],
    grants: {}, gates: {}, reference: 'fixture:operator-exception', expires_at: new Date(Date.now() + days * 86400000).toISOString() });
  const read = (options = {}) => {
    const before = digest(f.root);
    const json = f.cli(['--json'], options), plain = f.cli([], options);
    assert.equal(json.status, 0, json.stderr); assert.equal(plain.status, 0, plain.stderr);
    assert.equal(digest(f.root), before, 'status must not change activation or other fixture bytes');
    const router = JSON.parse(json.stdout).router;
    if (router) {
      assert.match(router.renew, /orbit router activate --policy orbit-best-guess-v1 --settings .* --days <n>$/);
      assert.ok(plain.stdout.includes(router.renew));
    }
    return { router, text: plain.stdout };
  };
  setMode('automatic');
  await t.test('current expiry is shared with linked worktrees', () => {
    const activation = record(7); writeFileSync(file, JSON.stringify(activation));
    f.git('add', '.orbit/config.json'); f.git('commit', '-qm', 'automatic routing');
    const wt = join(f.root, 'linked'); f.git('worktree', 'add', '-qb', 'feat/router', wt);
    const r = read({ cwd: join(wt, 'docs') });
    assert.equal(r.router.state, 'current'); assert.equal(r.router.expires_at, activation.expires_at);
    assert.ok(r.text.includes(`router: current; expires ${activation.expires_at}`));
    assert.doesNotMatch(r.text, /router: warning/);
  });
  await t.test('warning inside three days', () => {
    const activation = record(2); writeFileSync(file, JSON.stringify(activation));
    const r = read(); assert.equal(r.router.state, 'expiring'); assert.equal(r.router.expires_at, activation.expires_at);
    assert.match(r.text, /router: warning: activation expires within three days/);
    assert.ok(r.text.includes(activation.expires_at));
  });
  await t.test('expired grant retains expiry but cannot authorize routing', () => {
    const activation = record(-1); writeFileSync(file, JSON.stringify(activation));
    const r = read(); assert.equal(r.router.state, 'expired'); assert.equal(r.router.expires_at, activation.expires_at);
    assert.ok(r.text.includes(`router: expired; expires ${activation.expires_at}`));
    assert.equal(readActivation(f.repo, { env: f.env }), null);
  });
  await t.test('missing grant is none', () => {
    rmSync(file); const r = read(); assert.equal(r.router.state, 'none'); assert.match(r.text, /router: none; renew with/);
  });
  await t.test('unreadable or invalid activation is unavailable, never current', () => {
    for (const value of ['{broken', JSON.stringify({ ...record(7), project: 'another-project' }),
      JSON.stringify({ ...record(7), expires_at: 'not a date' })]) {
      writeFileSync(file, value);
      const r = read(); assert.equal(r.router.state, 'unavailable'); assert.ok(r.router.detail);
      assert.match(r.text, /router: unavailable/); assert.doesNotMatch(r.text, /router: current/);
    }
    rmSync(file); mkdirSync(file);
    const r = read(); assert.equal(r.router.state, 'unavailable'); assert.match(r.text, /router: unavailable/);
  });
  await t.test('fixed, shadow and absent mode omit the router even with an unreadable grant', () => {
    for (const mode of ['fixed', 'shadow', null]) {
      setMode(mode); const r = read(); assert.equal(r.router, undefined); assert.doesNotMatch(r.text, /router:/);
    }
  });
});

test('router activate days controls the preview duration and rejects grants outside the limit', t => {
  const f = fixture(t);
  // Only version checks cross this process boundary; never launch real worker harnesses in a fixture.
  for (const harness of ['codex', 'claude', 'mirror']) writeFileSync(join(f.bin, harness), '#!/bin/sh\necho fixture-build\n', { mode: 0o755 });
  const run = days => spawnExited(orbit, ['router', 'activate', '--check', ...(days === undefined ? [] : [`--days=${days}`])],
    { cwd: f.repo, env: f.env, encoding: 'utf8', timeout: 20_000 });
  const before = digest(f.root);
  for (const days of [undefined, '30']) {
    const r = run(days); assert.equal(r.status, 0, r.stderr);
    const record = JSON.parse(r.stdout).record;
    assert.equal(Date.parse(record.expires_at) - Date.parse(record.created_at), Number(days ?? 7) * 86400000);
  }
  for (const days of ['0', '-1', '31', 'NaN']) {
    const r = run(days); assert.equal(r.status, 1, r.stderr); assert.match(r.stderr, /activation expiry must be within 30 days/);
  }
  assert.equal(digest(f.root), before, 'activation previews must write nothing');
});

test('status says a Morse host it could not check is unknown', t => {
  const f = fixture(t), configFile = join(f.repo, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  writeFileSync(configFile, JSON.stringify({ ...config, morse: { enabled: true } }));
  const { generation } = startHost(morseDir(f.repo, {}));
  const realPs = spawnExited('which', ['ps'], { encoding: 'utf8' }).stdout.trim();
  assert.ok(realPs);
  writeFileSync(join(f.bin, 'ps'), `#!/bin/sh
case "$*" in *lstart=*) exit 2 ;; esac
exec '${realPs}' "$@"
`, { mode: 0o755 });
  const before = digest(f.root);
  const json = f.cli(['--json']); assert.equal(json.status, 0, json.stderr);
  const host = JSON.parse(json.stdout).morse.host;
  assert.equal(host.processAlive, null); assert.equal(host.state, 'running'); assert.equal(host.live, false);
  const plain = f.cli([]); assert.equal(plain.status, 0, plain.stderr);
  const line = plain.stdout.split('\n').find(l => l.startsWith('morse:'));
  assert.ok(line.includes(`host state unknown (generation ${generation}, pid ${process.pid})`), line);
  assert.match(line, /process could not be checked/);
  assert.doesNotMatch(line, /ended without recording its stop|start it with/);
  for (const args of [['morse', 'status'], ['morse', 'status', '--details']]) {
    const status = spawnExited(orbit, args, { cwd: f.repo, env: f.env, encoding: 'utf8', timeout: 20_000 });
    assert.equal(status.status, 0, status.stderr);
    assert.ok(status.stdout.includes(`Morse: unknown (generation ${generation}, pid ${process.pid})`), status.stdout);
    assert.match(status.stdout, /its process could not be inspected/);
    assert.doesNotMatch(status.stdout, /not responding/);
  }
  assert.equal(digest(f.root), before, 'status readers leave the fixture unchanged');
});

test('status says what state Morse is in', async t => {
  const f = fixture(t), configFile = join(f.repo, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  const dir = morseDir(f.repo, {});
  const setMorse = morse => writeFileSync(configFile, JSON.stringify({ ...config, ...(morse ? { morse } : {}) }));
  // Only the version check crosses this process boundary: the installed client is a stub that names its build.
  const installed = '2.0.0 (Claude Code)';
  writeFileSync(join(f.bin, 'claude'), `#!/bin/sh\n[ "$1" = --version ] && echo '${installed}'\n`, { mode: 0o755 });
  const qualify = (capability, version, mode = 'interactive') => recordQualification({ harness: 'claude', mode, capability, version, evidence: 'fixture', home: f.home });
  const read = (options = {}) => {
    const before = digest(f.root);
    const json = f.cli(['--json'], options), plain = f.cli([], options);
    assert.equal(json.status, 0, json.stderr); assert.equal(plain.status, 0, plain.stderr);
    assert.equal(digest(f.root), before, 'status must not change the journal, the qualifications or the version cache');
    return { morse: JSON.parse(json.stdout).morse, line: plain.stdout.split('\n').find(l => l.startsWith('morse:')) };
  };
  await t.test('without the key there is no line', () => {
    setMorse(null);
    const r = read(); assert.equal(r.morse, undefined); assert.equal(r.line, undefined);
    setMorse({ enabled: false });
    assert.equal(read().morse, undefined);
  });
  await t.test('enabled with no journal: no host, no grant, nothing waiting, and observe needs no probe', () => {
    setMorse({ enabled: true });
    const r = read();
    assert.deepEqual(r.morse, { host: { live: false, processAlive: false, state: 'stopped', generation: 0, pid: null, started: null }, stage: 'observe', grant: null,
      waiting: { total: 0, operator: 0 }, unprobed: [] });
    assert.equal(r.line, 'morse: host not running; start it with `orbit morse start`; stage observe; no grant; 0 questions waiting');
  });
  await t.test('a live host at answer: grant expiry, waiting questions, and the answer probe the installed client lacks', () => {
    setMorse({ enabled: true, stage: 'transfer' });
    const until = new Date(Date.now() + 5 * 86400000).toISOString();
    transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: f.repo, validUntil: until }) }));
    const w = enroll(dir, { project: f.repo, provider: 'claude', native: 'w1', mode: 'interactive', task: 'NF-123456789ABC' });
    ask(dir, { credential: w.token, items: [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }] });
    const second = ask(dir, { credential: w.token, items: [{ question: 'Which logger should the importer use?', options: [{ label: 'pino' }, { label: 'console' }] }] });
    escalate(dir, second.id, 'fixture: for the operator');
    // The host's own stage is what it runs at, below the config's ceiling; the test runner stands in for its process.
    const { generation } = startHost(dir, { stage: 'answer' });
    qualify('answer', '1.0.0 (Claude Code)');
    const r = read();
    assert.equal(r.morse.host.live, true); assert.equal(r.morse.host.generation, generation); assert.equal(r.morse.host.pid, process.pid);
    assert.equal(r.morse.stage, 'answer');
    assert.deepEqual({ ...r.morse.grant, id: null }, { id: null, revision: 1, objective: 'Lead the eligible backlog of this project', expires_at: until, problem: null });
    assert.deepEqual(r.morse.waiting, { total: 2, operator: 1 });
    assert.deepEqual(r.morse.unprobed, [{ harness: 'claude', mode: 'interactive', capability: 'answer', version: installed, probe: 'orbit morse probe claude answer' }],
      'a probe for another client version does not count; headless answers through the CLI need none');
    assert.equal(r.line, `morse: host running (generation ${generation}, pid ${process.pid}); stage answer; grant revision 1, expires ${until}; `
      + `2 questions waiting (1 for the operator); answer unprobed for claude interactive ${installed}: run \`orbit morse probe claude answer\``);
    stopHost(dir, { generation, handBack: false });
  });
  await t.test('a stopped host reads the configured stage; transfer also needs pause, and a probe for the installed version clears its row', () => {
    qualify('answer', installed);
    const r = read();
    assert.equal(r.morse.host.live, false); assert.equal(r.morse.host.state, 'stopped'); assert.equal(r.morse.stage, 'transfer');
    assert.deepEqual(r.morse.unprobed.map(u => [u.mode, u.capability, u.probe]), [
      ['interactive', 'pause', 'orbit morse probe claude pause'], ['headless', 'pause', 'orbit morse probe claude pause --mode headless']]);
    assert.match(r.line, /^morse: host not running; start it with `orbit morse start`; stage transfer; grant revision 1/);
    assert.match(r.line, /pause unprobed for claude headless 2\.0\.0 \(Claude Code\): run `orbit morse probe claude pause --mode headless`$/);
  });
  await t.test('an expired grant says so; an absent client needs no probe', () => {
    transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: f.repo, validUntil: new Date(Date.now() - 60000).toISOString(), revision: 2 }) }));
    rmSync(join(f.bin, 'claude'));
    // A PATH with the fixture's stubs and the system's git, sh and node, and no claude.
    const r = read({ env: { ...f.env, PATH: `${f.bin}:${dirname(process.execPath)}:/usr/bin:/bin` } }); // path-allow: git, bash and node, without any claude
    assert.match(r.morse.grant.problem, /^the grant expired at /); assert.match(r.line, /; grant: the grant expired at /);
    assert.deepEqual(r.morse.unprobed, []);
  });
  await t.test('host-exit names the stopped host and its restart in orbit status', () => {
    const pid = process.pid, identity = 'prior process birth';
    const { generation } = startHost(dir, { pid, identity });
    const reason = 'Journal version 3. Orbit was updated; restart Morse with orbit morse start';
    writeFileSync(join(dir, 'host-exit.json'), JSON.stringify({ generation, pid, identity, at: new Date().toISOString(), code: 'version', reason }));
    const r = read();
    assert.equal(r.morse.host.state, 'stopped');
    assert.equal(r.morse.host.reason, reason);
    assert.ok(r.line.startsWith(`morse: host stopped (${reason})`), r.line);
  });
  await t.test('an unreadable journal is unavailable, never a stopped host', () => {
    writeFileSync(join(dir, 'journal.jsonl'), '{not json\n{"seq":1}\n');
    const r = read();
    assert.ok(r.morse.unavailable, JSON.stringify(r.morse)); assert.match(r.line, /^morse: unavailable \(/);
  });
});
