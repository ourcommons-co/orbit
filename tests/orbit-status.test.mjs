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
import { routerStatus, routerLine, healthLine } from '../lib/status.mjs';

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
  assert.deepEqual(Object.keys(data), ['prs', 'runs', 'stranded', 'lanes']);
  assert.deepEqual(data.prs, [{ number: 7, title: 'Change 7', branch: 'feat/change-7', ci: 'success' }]);
  assert.deepEqual(data.runs.map(r => [r.kind, r.id]), [['batch', 'live-batch']]);
  assert.equal(data.runs[0].state, 'live');
  assert.equal(data.stranded[0].id, 'NF-123456789ABC');
  assert.equal(data.stranded[0].branches[0].pr, 7);
  const plain = f.cli([]); assert.equal(plain.status, 0, plain.stderr);
  for (const text of ['PR', 'ci-ok', '#7', 'success', 'live-batch', 'NF-123456789ABC']) assert.ok(plain.stdout.includes(text), text);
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

test('unreadable run records are visible alongside healthy live runs', t => {
  const f = fixture(t);
  writeFileSync(join(f.runRoot, 'ended-batch/run.json'), '{broken');
  const before = digest(f.root), r = f.cli(); assert.equal(r.status, 0, r.stderr);
  const rows = JSON.parse(r.stdout).runs;
  assert.ok(rows.find(r => r.id === 'live-batch')?.state);
  assert.ok(rows.find(r => r.id === 'ended-batch')?.unavailable);
  assert.equal(digest(f.root), before);
});

test('missing lifecycle logs and missing metadata are unavailable instead of hiding runs', t => {
  const f = fixture(t);
  rmSync(join(f.runRoot, 'live-batch/log.jsonl'));
  rmSync(join(f.runRoot, 'ended-batch/run.json'));
  const before = digest(f.root), r = f.cli(); assert.equal(r.status, 0, r.stderr);
  const rows = JSON.parse(r.stdout).runs;
  for (const id of ['live-batch', 'ended-batch']) assert.ok(rows.find(r => r.id === id)?.unavailable, id);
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
  assert.ok(JSON.parse(r.stdout).runs.some(r => r.id === 'live-batch' && r.state));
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
  for (const source of ['prs', 'runs', 'stranded', 'lanes']) assert.ok(data[source].unavailable, source);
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
      assert.match(router.renew, /orbit router activate --policy orbit-best-guess-v2 --settings .* --days <n>$/);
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
  await t.test('a grant recorded under the superseded orbit-best-guess-v1 says so and names the re-activation', () => {
    writeFileSync(file, JSON.stringify({ ...record(7), policy: 'orbit-best-guess-v1' }));
    const r = read(); assert.equal(r.router.state, 'superseded');
    assert.match(r.router.detail, /recorded under orbit-best-guess-v1, which orbit-best-guess-v2 supersedes; set each verification entry's policy .* to orbit-best-guess-v2/);
    assert.match(r.text, /router: superseded \(recorded under orbit-best-guess-v1/); assert.doesNotMatch(r.text, /router: current/);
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

test('status surfaces a strictly read-only health line and JSON field when scorecard.json exists or is malformed', t => {
  const f = fixture(t);
  const healthDir = join(f.repo, '.orbit', 'health');
  mkdirSync(healthDir, { recursive: true });
  const card = {
    version: 1,
    date: new Date().toISOString().slice(0, 10),
    generated_at: new Date().toISOString(),
    status: 'ok',
    telemetry: { available: true, scanned: 20, complete: 20, completeness_pct: 100, shared_session_duplicates: 0, status: 'ok' },
    hygiene: { pruned_freezes: 0, cleaned_state: 0, active_freezes: 0, long_blocks: 0, freeze_errors: 0, status: 'ok' },
    drain: { window_days: 7, human_escalations: 0, tripwire_fires: 0, quarantined_tasks: 0, status: 'ok' },
    socrates: { reviews: 0, accepted_findings: 0, verified_findings: 0, mean_incorporation_ratio: null, status: 'ok' },
  };
  const file = join(healthDir, 'scorecard.json');
  writeFileSync(file, JSON.stringify(card, null, 2) + '\n');
  const before = digest(f.root);

  const jsonRes = f.cli(['--json']);
  assert.equal(jsonRes.status, 0, jsonRes.stderr);
  const parsed = JSON.parse(jsonRes.stdout);
  assert.equal(parsed.health.status, 'ok');
  assert.equal(parsed.health.telemetry.completeness_pct, 100);

  const textRes = f.cli([]);
  assert.equal(textRes.status, 0, textRes.stderr);
  assert.ok(textRes.stdout.includes(healthLine(card)), textRes.stdout);
  assert.equal(digest(f.root), before, 'orbit status must never modify health state');

  // Corrupt scorecard reports unavailable cleanly with exit 0 and zero writes.
  writeFileSync(file, '{broken');
  const beforeBad = digest(f.root);
  const badJson = f.cli(['--json']);
  assert.equal(badJson.status, 0, badJson.stderr);
  assert.ok(JSON.parse(badJson.stdout).health.unavailable);
  const badText = f.cli([]);
  assert.equal(badText.status, 0, badText.stderr);
  assert.match(badText.stdout, /health: unavailable \(/);
  assert.equal(digest(f.root), beforeBad);
});

test('status lists failed lanes', async t => {
  const f = fixture(t);
  const rows = [{ id: 'EN-AAAAAAAAAAA1', status: 'TODO' }, { id: 'EN-BBBBBBBBBBB2', status: 'TODO' }, { id: 'EN-CCCCCCCCCCC3', status: 'TODO' }, { id: 'EN-CLEARED00001', status: 'DONE' }];
  writeFileSync(join(f.repo, 'scripts/backlog.sh'), `#!${process.execPath}\nconsole.log(${JSON.stringify(JSON.stringify({ ok: true, data: rows }))});\n`, { mode: 0o755 });
  for (const [i, task] of [...rows.map(r => r.id), 'EN-ORPHAN000001'].entries()) {
    const dir = join(f.repo, '.orbit/dispatch', `lane-${i}`); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: `lane-${i}`, task, worktree: f.repo, provider: 'codex', started: '2026-11-01T12:00:00Z' }));
    if (i !== 1) writeFileSync(join(dir, 'exit.json'), JSON.stringify({ code: i === 2 ? 0 : 1, ended: '2026-11-01T13:00:00Z' }));
  }
  const before = digest(f.root);
  const data = JSON.parse(f.cli().stdout);
  assert.deepEqual(data.lanes.map(v => v.verdict), ['failed', 'crashed', 'unlanded', 'failed']);
  const text = f.cli([]).stdout;
  for (const v of data.lanes) for (const value of [v.task, v.verdict, v.run, v.worktree]) assert.ok(text.includes(value), value);
  assert.match(text, /EN-ORPHAN000001 \(orphaned\)/);
  assert.ok(!data.lanes.some(v => v.task === 'EN-CLEARED00001'));
  assert.doesNotMatch(text, /EN-CLEARED00001/);
  assert.equal(digest(f.root), before, 'Git index, state and source bytes stay unchanged');
  writeFileSync(join(f.repo, '.orbit/dispatch/lane-0/exit.json'), '{');
  assert.match(f.cli([]).stdout, /lanes: unavailable.*exit.json/);
  assert.equal(JSON.parse(f.cli().stdout).lanes.rows.find(v => v.task === rows[0].id).verdict, 'unknown');
  rmSync(join(f.repo, '.orbit/dispatch'), { recursive: true });
  writeFileSync(join(f.repo, '.orbit/dispatch'), 'not a folder');
  const unavailable = JSON.parse(f.cli().stdout).lanes;
  assert.match(unavailable.unavailable, /ENOTDIR/);
  assert.match(f.cli([]).stdout, /lanes: unavailable.*ENOTDIR/);
});

test('lane collection clears only DONE on the committed base, without a network call', async t => {
  const { readLanes } = await import('../ops/lane_status.mjs');
  const f = fixture(t);
  const configFile = join(f.repo, '.orbit/config.json'), config = JSON.parse(readFileSync(configFile, 'utf8'));
  mkdirSync(join(f.repo, 'ops')); writeFileSync(join(f.repo, 'ops/backlog_cli.mjs'), '// fixture: base metadata only\n');
  config.backlog.cli = 'ops/backlog_cli.mjs'; writeFileSync(configFile, JSON.stringify(config));
  const task = 'EN-AAAAAAAAAAA1', taskFile = join(f.repo, 'docs/backlog/en-aaaaaaaaaaa1.md');
  writeFileSync(taskFile, `---\nid: ${task}\nstatus: DONE\n---\nExample:\nstatus: TODO\nid: EN-ZZZZZZZZZZZ9\n`);
  f.git('add', '.'); f.git('commit', '-qm', 'closed on base'); f.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  writeFileSync(taskFile, `---\nid: ${task}\nstatus: TODO\n---\n`);
  const state = join(f.root, 'lane-state'), run = join(state, 'dispatch/run'); mkdirSync(run, { recursive: true });
  writeFileSync(join(run, 'run.json'), JSON.stringify({ id: 'run', task, worktree: f.repo }));
  writeFileSync(join(run, 'exit.json'), JSON.stringify({ code: 1 }));
  f.stub('throw new Error("lane collection must never call GitHub");');
  const before = digest(f.root);
  const lanes = await readLanes(f.repo, { state, env: f.env });
  assert.ok(Array.isArray(lanes), JSON.stringify(lanes));
  assert.equal(lanes[0].verdict, 'failed');
  assert.equal(lanes[0].needs_operator, false);
  assert.match(lanes[0].cleared, /DONE on the base/);
  assert.equal(digest(f.root), before);
});

// A project with its own backlog CLI: `list --json` answers open rows only, closed tasks sit in the folder's archive
// on the base, and CLEAN UP has removed the worktrees of old runs (orbit#172).
function customLanes(t, open = []) {
  const f = fixture(t), state = join(f.root, 'lane-state');
  f.git('switch', '-q', 'staging');
  writeFileSync(join(f.repo, 'scripts/backlog.sh'), `#!/bin/sh\nprintf '%s\\n' '${JSON.stringify({ ok: true, data: open })}'\n`, { mode: 0o755 });
  const base = (file, id, status) => {
    mkdirSync(dirname(join(f.repo, 'docs/backlog', file)), { recursive: true });
    writeFileSync(join(f.repo, 'docs/backlog', file), `---\nid: ${id}\ntitle: "A task: closed"\nstatus: ${status}\n---\nExample:\nstatus: TODO\n`);
  };
  const land = () => { f.git('add', '.'); f.git('commit', '-qm', 'base backlog'); f.git('update-ref', 'refs/remotes/origin/staging', 'HEAD'); };
  let n = 0;
  const gone = name => join(f.root, 'cleaned-up', name);   // never created: a worktree CLEAN UP removed
  const run = (task, worktree, exit = { code: 0 }) => {
    const dir = join(state, 'dispatch', `run-${n++}`); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: `run-${n}`, task, worktree, started: `2026-11-01T12:0${n}:00.000Z` }));
    writeFileSync(join(dir, 'exit.json'), JSON.stringify(exit));
  };
  f.stub('throw new Error("lane collection must never call GitHub");');
  return { ...f, state, base, land, gone, run };
}

test('lane collection on a custom backlog CLI reads archived closures and cleaned-up worktrees', async t => {
  const { readLanes, lanesUnavailable, failedLanes } = await import('../ops/lane_status.mjs');
  const DONE = 'T-AAAAAAAAAAA1', WONTFIX = 'T-BBBBBBBBBBB2', OPEN = 'T-CCCCCCCCCCC3', DRAINED = 'T-DDDDDDDDDDD4', FAILED = 'T-EEEEEEEEEEE5';
  const f = customLanes(t, [{ id: OPEN, status: 'TODO' }, { id: DRAINED, status: 'IN_PROGRESS' }]);
  f.base('archive/2026-11/t-aaaaaaaaaaa1.md', DONE, 'DONE');
  f.base('archive/2026-11/t-bbbbbbbbbbb2.md', WONTFIX, 'WONTFIX');
  f.base('archive/2026-11/t-eeeeeeeeeee5.md', FAILED, 'DONE');
  f.base('archive/2026-06/b51.md', 'B.51', 'DONE');   // a project names its task files as it likes
  f.land();
  // Landed branches whose worktrees are gone: two found by the task id they name, one named by its drain attempt.
  f.git('branch', `feat/${WONTFIX.toLowerCase()}-dropped`, 'staging');
  f.git('update-ref', `refs/remotes/origin/feat/${OPEN.toLowerCase()}-merged`, 'staging');
  f.git('branch', 'feat/drained', 'staging');
  f.run(DONE, f.gone('done'));           // its branch was deleted after the merge; the base says DONE
  f.run(WONTFIX, f.gone('wontfix'));
  f.run(OPEN, f.gone('open'));
  f.run(FAILED, f.gone('failed'), { code: 1 });
  mkdirSync(join(f.state, 'drain/en-1'), { recursive: true });
  writeFileSync(join(f.state, 'drain/en-1/attempts.jsonl'), `${JSON.stringify({ task: DRAINED, outcome: 'ended', exit_code: 0,
    worktree: f.gone('drained'), branch: 'feat/drained', at: '2026-11-01T12:30:00.000Z' })}\n`);
  const before = digest(f.root);
  const lanes = await readLanes(f.repo, { state: f.state, env: f.env });
  assert.ok(Array.isArray(lanes), JSON.stringify(lanes));
  assert.equal(lanesUnavailable(lanes), '');
  assert.deepEqual(failedLanes(lanes), []);
  const by = Object.fromEntries(lanes.map(v => [v.task, v]));
  assert.deepEqual(Object.keys(by).sort(), [DONE, WONTFIX, OPEN, DRAINED, FAILED].sort());
  for (const id of [DONE, WONTFIX, OPEN, DRAINED]) assert.deepEqual([by[id].verdict, by[id].needs_operator, by[id].orphaned], ['ended', false, false], id);
  assert.deepEqual([by[FAILED].verdict, by[FAILED].needs_operator, by[FAILED].cleared], ['failed', false, 'the task is DONE on the base']);
  assert.equal(digest(f.root), before, 'the read writes nothing');
});

test('lane collection never calls a vanished worktree landed without proof, and an open CLI row outranks the base', async t => {
  const { readLanes, lanesUnavailable, failedLanes } = await import('../ops/lane_status.mjs');
  const UNLANDED = 'T-AAAAAAAAAAA1', NOREF = 'T-BBBBBBBBBBB2', AHEAD = 'T-CCCCCCCCCCC3', REOPENED = 'T-DDDDDDDDDDD4', PRESENT = 'T-EEEEEEEEEEE5';
  const f = customLanes(t, [{ id: NOREF, status: 'TODO' }, { id: AHEAD, status: 'TODO' }, { id: REOPENED, status: 'TODO' }, { id: PRESENT, status: 'TODO' }]);
  f.base('archive/2026-11/t-aaaaaaaaaaa1.md', UNLANDED, 'WONTFIX');
  f.base('archive/2026-11/t-ddddddddddd4.md', REOPENED, 'DONE');
  f.land();
  f.git('branch', `feat/${UNLANDED.toLowerCase()}-kept`, 'feat/unlanded');                      // commits the base lacks
  f.git('branch', `feat/${AHEAD.toLowerCase()}-pushed`, 'staging');                             // the local branch landed,
  f.git('update-ref', `refs/remotes/origin/feat/${AHEAD.toLowerCase()}-pushed`, 'feat/unlanded');   // its remote did not
  const present = join(f.root, 'not-a-worktree'); mkdirSync(present);
  f.run(UNLANDED, f.gone('unlanded'));
  f.run(NOREF, f.gone('noref'));
  f.run(AHEAD, f.gone('ahead'));
  f.run(REOPENED, f.gone('reopened'), { code: 1 });
  f.run(PRESENT, present);
  const lanes = await readLanes(f.repo, { state: f.state, env: f.env });
  const by = Object.fromEntries(lanes.rows.map(v => [v.task, v]));
  for (const id of [UNLANDED, NOREF, AHEAD]) {
    assert.deepEqual([by[id].verdict, by[id].needs_operator], ['unknown', true], id);
    assert.match(by[id].reason, /worktree is gone.*not known to have landed/, id);
  }
  assert.deepEqual([by[PRESENT].verdict, by[PRESENT].reason], ['unknown', "the worktree's state was not supplied"], 'a folder that still exists is not gone');
  assert.deepEqual([by[REOPENED].verdict, by[REOPENED].needs_operator, by[REOPENED].cleared], ['failed', true, null], 'the CLI row is open, so the archived DONE does not clear it');
  assert.deepEqual(failedLanes(lanes).map(v => v.task), [REOPENED]);
  assert.match(lanesUnavailable(lanes), new RegExp(`${UNLANDED}: the worktree is gone`));
});
