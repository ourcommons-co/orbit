// orbit maintain --tick (ops/maintain.mjs): the real CLI on scratch repositories with a temporary HOME and stubbed
// schedulers. Each case asserts what the tick printed, where the main checkout's HEAD is and what Ops activity holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { cleanStaleState, tick } from '../ops/maintain.mjs';
import { readHealthScorecard, scorecardFile, scorecardHistoryFile } from '../ops/health_scorecard.mjs';

const root = resolve(import.meta.dirname, '..'), orbit = join(root, 'bin', 'orbit');
const noZsh = spawnExited('sh', ['-c', 'command -v zsh'], { env: withoutOrbitEnv() }).status !== 0;

function fixture(t, { installed = root } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'maintain-tick-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home'), bin = join(dir, 'bin'), main = join(dir, 'main'), remote = join(dir, 'remote');
  for (const d of [home, bin]) mkdirSync(d);
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'), OPS_ACTIVITY_LOG: join(home, 'activity.log'),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, // path-allow: git, zsh and node run the scratch repositories and the orbit command
    CRONTAB: join(dir, 'crontab'), LOADED: join(dir, 'loaded'), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' };
  for (const key of Object.keys(env)) if (key.startsWith('CHAIN_')) delete env[key];
  // The schedulers are the process boundary: a launchd and a crontab that only record what they were given.
  const script = (name, body) => writeFileSync(join(bin, name), `#!${process.execPath}\n${body}`, { mode: 0o755 });
  script('launchctl', `const fs=require('fs'), a=process.argv.slice(2); if(a[0]==='print') process.exit(fs.existsSync(process.env.LOADED) ? 0 : 1); if(a[0]==='bootstrap') fs.writeFileSync(process.env.LOADED,'1'); if(a[0]==='bootout') fs.rmSync(process.env.LOADED,{force:true});`);
  script('crontab', `const fs=require('fs'), a=process.argv.slice(2); if(a[0]==='-l') { if(!fs.existsSync(process.env.CRONTAB)) { console.error('no crontab for fixture'); process.exit(1); } process.stdout.write(fs.readFileSync(process.env.CRONTAB)); } else fs.writeFileSync(process.env.CRONTAB,fs.readFileSync(0));`);
  // The executing copy is this machine's installed copy, unless the case names another.
  mkdirSync(installed, { recursive: true });
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${installed}"\n# <<< orbit <<<\n`);
  const git = (cwd, ...args) => {
    const r = spawnExited('git', ['-C', cwd, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git(dir, 'init', '-q', '-b', 'staging', remote); hermeticGit(remote, { env });
  writeFileSync(join(remote, '.gitignore'), '.orbit/\n');
  writeFileSync(join(remote, 'tracked'), 'original\n');
  git(remote, 'add', '.'); git(remote, 'commit', '-qm', 'initial');
  git(dir, 'clone', '-q', '--no-hardlinks', remote, main); hermeticGit(main, { env });
  adoptFixture(main, { backlog: false, adapter: false, chain: false, commands: {} });
  const before = git(main, 'rev-parse', 'HEAD');
  writeFileSync(join(remote, 'incoming'), 'new upstream file\n');
  git(remote, 'add', '.'); git(remote, 'commit', '-qm', 'incoming');
  const target = git(remote, 'rev-parse', 'HEAD');
  const cli = (...args) => spawnExited(orbit, args, { cwd: main, env, encoding: 'utf8', timeout: 60000 });
  const run = () => {
    const r = cli('maintain', '--tick', '--json');
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const on = () => { const r = cli('maintain', 'on'); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const activity = () => existsSync(env.OPS_ACTIVITY_LOG) ? readFileSync(env.OPS_ACTIVITY_LOG, 'utf8') : '';
  return { dir, home, main, env, git, cli, run, on, activity, before, target, head: () => git(main, 'rev-parse', 'HEAD') };
}

// One refusal case: the tick changes nothing, says why, records it once, and a repeat tick adds nothing.
function refuses(f, reason) {
  f.on();
  const first = f.run().projects[0];
  assert.equal(first.rc, 1);
  assert.match(first.result, reason);
  assert.equal(first.moved, false);
  assert.equal(first.recorded, 'refused');
  assert.notEqual(f.head(), f.target);
  const log = f.activity();
  assert.match(log, /PULL \(automatic\)/);
  assert.ok(log.split('\n').some(line => line.startsWith('■') && reason.test(line)), log);
  const again = f.run().projects[0];
  assert.match(again.result, reason);
  assert.equal(again.recorded, null);
  assert.equal(f.activity(), log, 'a repeated refusal writes no second record');
}

test('not opted in: the tick does nothing', { skip: noZsh }, t => {
  const f = fixture(t);
  assert.deepEqual(f.run(), { opted_in: false, projects: [] });
  assert.equal(f.head(), f.before);
  assert.equal(f.activity(), '');
  const plain = f.cli('maintain', '--tick');
  assert.equal(plain.status, 0);
  assert.match(plain.stdout, /not opted in/);
});

test('behind and clean: one tick fast-forwards and records it; a second tick is a no-op; off stops the tick', { skip: noZsh }, t => {
  const f = fixture(t);
  const opted = f.on();
  assert.deepEqual(opted.projects, [f.main]);
  assert.equal(opted.cadence, 'quarter-hourly');
  const first = f.run().projects[0];
  assert.deepEqual(first, { main: f.main, rc: 0, result: 'pulled 1 commit(s)', moved: true, recorded: 'pulled' });
  assert.equal(f.head(), f.target);
  const log = f.activity();
  assert.match(log, /pulled 1 commit\(s\)/);
  const second = f.run().projects[0];
  assert.deepEqual(second, { main: f.main, rc: 0, result: 'already up to date', moved: false, recorded: null });
  assert.equal(f.activity(), log);
  // A repeated on is idempotent; off on the last project removes the machine's schedule.
  assert.deepEqual(f.on().projects, [f.main]);
  const off = f.cli('maintain', 'off');
  assert.equal(off.status, 0, off.stderr);
  assert.deepEqual(JSON.parse(off.stdout).projects, []);
  assert.deepEqual(f.run(), { opted_in: false, projects: [] });
});

test('dirty: the tick refuses and leaves the checkout alone', { skip: noZsh }, t => {
  const f = fixture(t);
  writeFileSync(join(f.main, 'tracked'), 'edited\n');
  refuses(f, /not pulled: local changes/);
  assert.equal(readFileSync(join(f.main, 'tracked'), 'utf8'), 'edited\n');
  assert.equal(f.head(), f.before);
});

test('local commits: the tick refuses to fast-forward', { skip: noZsh }, t => {
  const f = fixture(t);
  writeFileSync(join(f.main, 'local'), 'local work\n');
  f.git(f.main, 'add', 'local'); f.git(f.main, 'commit', '-qm', 'local');
  const local = f.head();
  refuses(f, /not pulled: 1 local commit\(s\)/);
  assert.equal(f.head(), local);
});

test('not on base: the tick refuses', { skip: noZsh }, t => {
  const f = fixture(t);
  f.git(f.main, 'switch', '-qc', 'feature');
  refuses(f, /not pulled: not on staging/);
  assert.equal(f.git(f.main, 'branch', '--show-current'), 'feature');
  assert.equal(f.git(f.main, 'rev-parse', 'staging'), f.before);
});

test("frozen: an agent's PULL freeze stops the automatic pull", { skip: noZsh }, t => {
  const f = fixture(t);
  const set = f.cli('freeze', 'set', '--scope', 'pull', '--owner', 'agent', '--holder', String(process.pid), '--for', '1h', '--reason', 'testing at this commit');
  assert.equal(set.status, 0, set.stderr);
  refuses(f, /not pulled: freeze .*testing at this commit/);
  assert.equal(f.head(), f.before);
});

test('unreadable freeze state: the tick refuses rather than guessing', { skip: noZsh }, t => {
  const f = fixture(t);
  mkdirSync(join(f.home, '.config', 'orbit'), { recursive: true });
  writeFileSync(join(f.home, '.config', 'orbit', 'freezes.json'), '{ not json');
  refuses(f, /not pulled: freeze state unreadable/);
  assert.equal(f.head(), f.before);
});

test('a dev copy: on and the tick refuse before writing anything', { skip: noZsh }, t => {
  const f = fixture(t, { installed: join(tmpdir(), `maintain-installed-${process.pid}`) });
  t.after(() => rmSync(join(tmpdir(), `maintain-installed-${process.pid}`), { recursive: true, force: true }));
  for (const args of [['maintain', 'on'], ['maintain', '--tick']]) {
    const r = f.cli(...args);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /not the Orbit this machine runs/);
  }
  assert.ok(!existsSync(join(f.home, '.config', 'orbit', 'maintain')));
  assert.equal(f.head(), f.before);
  const preview = f.cli('maintain', 'on', '--check');
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(JSON.parse(preview.stdout).content, /maintain/);
  assert.ok(!existsSync(join(f.home, '.config', 'orbit', 'maintain')));
});

test('a refusal that outlasts the long-block limit is recorded once more as a long block', { skip: noZsh }, async t => {
  const f = fixture(t);
  writeFileSync(join(f.main, 'tracked'), 'edited\n');
  f.on();
  const env = { ...f.env, ORBIT_HOME: root };
  const seen = [];
  for (let i = 0; i < 3; i++) seen.push((await tick({ env, limitMs: -1 })).projects[0].recorded);
  assert.deepEqual(seen, ['refused', 'long-block', null]);
  assert.match(f.activity(), /long block \(0h\): not pulled: local changes/);
});

test('cleanStaleState prunes old worktree-snap and .rate.* files while keeping fresh files intact', t => {
  const f = fixture(t);
  const orbitDir = join(f.home, '.config', 'orbit');
  const snapDir = join(orbitDir, 'worktree-snap');
  mkdirSync(snapDir, { recursive: true });
  const oldSnap = join(snapDir, 'old.json'), freshSnap = join(snapDir, 'fresh.json');
  const oldRate = join(orbitDir, '.rate.old'), keep = join(orbitDir, 'freezes.json');
  for (const file of [oldSnap, freshSnap, oldRate, keep]) writeFileSync(file, '{}');
  const now = Date.now(), tenDaysAgo = new Date(now - 10 * 24 * 60 * 60 * 1000);
  utimesSync(oldSnap, tenDaysAgo, tenDaysAgo);
  utimesSync(oldRate, tenDaysAgo, tenDaysAgo);
  const removed = cleanStaleState({ env: f.env, home: f.home, now });
  assert.deepEqual(removed.sort(), [oldRate, oldSnap].sort());
  assert.equal(existsSync(oldSnap), false);
  assert.equal(existsSync(oldRate), false);
  assert.equal(existsSync(freshSnap), true);
  assert.equal(existsSync(keep), true);
});

test('tick runs at most one daily reconcile + BAU health scorecard per UTC day and honours --no-scorecard', { skip: noZsh }, async t => {
  const f = fixture(t);
  f.on();
  const env = { ...f.env, ORBIT_HOME: root };
  const stateDir = join(f.main, '.orbit');

  // Opt-out via --no-scorecard leaves scorecard.json untouched while pull still runs.
  const optedOut = f.cli('maintain', '--tick', '--no-scorecard', '--json');
  assert.equal(optedOut.status, 0, optedOut.stderr);
  assert.equal(JSON.parse(optedOut.stdout).scorecards.length, 0);
  assert.equal(existsSync(scorecardFile(stateDir)), false);

  // First tick on day 1 runs reconcile (non-fatal if it throws offline) and writes scorecard + 1 history line.
  let reconcileCalls = 0;
  const failingReconcile = () => { reconcileCalls += 1; throw new Error('offline'); };
  const day1 = Date.parse('2026-11-29T09:00:00Z');
  const first = await tick({ env, now: () => day1, reconcile: failingReconcile });
  assert.equal(first.scorecards.length, 1);
  assert.equal(first.scorecards[0].skipped, false);
  assert.equal(first.scorecards[0].date, '2026-11-29');
  assert.equal(readHealthScorecard(stateDir).date, '2026-11-29');

  // Second tick on the same UTC day is throttled (skipped) and writes no duplicate history line.
  const callsAfterFirst = reconcileCalls;
  const sameDay = await tick({ env, now: () => day1 + 3600_000, reconcile: failingReconcile });
  assert.equal(sameDay.scorecards[0].skipped, true);
  assert.equal(reconcileCalls, callsAfterFirst);
  assert.equal(readFileSync(scorecardHistoryFile(stateDir), 'utf8').trim().split('\n').length, 1);

  // Next UTC day runs again and appends a second history entry.
  const day2 = Date.parse('2026-11-30T01:00:00Z');
  const nextDay = await tick({ env, now: () => day2, reconcile: failingReconcile });
  assert.equal(nextDay.scorecards[0].skipped, false);
  assert.equal(nextDay.scorecards[0].date, '2026-11-30');
  assert.equal(readFileSync(scorecardHistoryFile(stateDir), 'utf8').trim().split('\n').length, 2);
});

test('tick invokes reconcile in dryRun mode and leaves tracked backlog files clean for future automatic pulls', { skip: noZsh }, async t => {
  const f = fixture(t);
  const remote = join(f.dir, 'remote');
  // Commit a tracked closed task with session actuals on origin/staging so the tick pulls it cleanly and reconciles it.
  mkdirSync(join(remote, 'docs', 'backlog'), { recursive: true });
  mkdirSync(join(remote, 'scripts'), { recursive: true });
  writeFileSync(join(remote, 'scripts', 'backlog.sh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  writeFileSync(join(remote, 'docs', 'backlog', 't-dryrun000001.md'), '---\nid: T-DRYRUN000001\ntitle: Closed task\ntype: T\nstatus: DONE\nowner: agent\ncreated: 2026-11-28\nactuals: { harness: codex, session: 00000000-0000-4000-8000-000000000001, usage: { input_tokens: 10, output_tokens: 5 } }\n---\n\nDone.\n');
  f.git(remote, 'add', 'docs/backlog', 'scripts/backlog.sh');
  f.git(remote, 'commit', '-qm', 'add tracked backlog task');
  f.git(f.main, 'pull', '--ff-only');
  adoptFixture(f.main, { backlog: true, adapter: false, chain: false, commands: {} });
  f.on();

  const seenOpts = [];
  const spyReconcile = (b, opts) => {
    seenOpts.push(opts);
    return {
      reconciled: 1,
      scanned: 1,
      dry_run: opts.dryRun,
      tasks: [{
        id: 'T-DRYRUN000001',
        actuals: {
          harness: 'codex',
          session: '00000000-0000-4000-8000-000000000001',
          usage: { input_tokens: 10, output_tokens: 5 },
          pr: 99,
          ci_attempts: 1,
          outcome: 'accepted',
          cost_attribution: 'subscription',
        },
      }],
    };
  };

  const env = { ...f.env, ORBIT_HOME: root };
  const res = await tick({ env, now: () => Date.parse('2026-11-29T10:00:00Z'), reconcile: spyReconcile });
  assert.equal(seenOpts.length, 1);
  assert.equal(seenOpts[0].dryRun, true, 'maintain tick must pass dryRun: true to reconcileBacklog');
  assert.equal(res.scorecards[0].reconciled, true);
  const card = readHealthScorecard(join(f.main, '.orbit'));
  assert.equal(card.telemetry.completeness_pct, 100, 'in-memory reconciled actuals flow into scorecard');
  assert.equal(f.git(f.main, 'status', '--porcelain'), '', 'tracked main checkout must remain clean');

  // A subsequent upstream commit still fast-forwards cleanly on the next tick.
  writeFileSync(join(remote, 'next-commit'), 'clean pull\n');
  f.git(remote, 'add', 'next-commit');
  f.git(remote, 'commit', '-qm', 'next upstream commit');
  const nextHead = f.git(remote, 'rev-parse', 'HEAD');
  const second = await tick({ env, now: () => Date.parse('2026-11-30T10:00:00Z'), reconcile: spyReconcile });
  assert.equal(second.projects[0].moved, true);
  assert.equal(f.head(), nextHead, 'clean checkout allows future automatic pulls');
});

test('auto-update opt-in: installs schedule alone, defers on live work, respects update freeze, and runs when idle', { skip: noZsh }, async t => {
  const f = fixture(t);
  // Can enable auto-update even before enrolling any project.
  const on = f.cli('maintain', 'auto-update', 'on', '--cadence', 'daily', '--all-brew');
  assert.equal(on.status, 0, on.stderr);
  const onJson = JSON.parse(on.stdout);
  assert.deepEqual(onJson.auto_update, { enabled: true, cadence: 'daily', all_brew: true });

  const st = f.cli('maintain', 'status', '--json');
  assert.equal(st.status, 0, st.stderr);
  const stJson = JSON.parse(st.stdout);
  assert.equal(stJson.opted_in, true);
  assert.equal(stJson.auto_update.enabled, true);
  assert.equal(stJson.auto_update.cadence, 'daily');
  assert.equal(stJson.auto_update.all_brew, true);

  let updateCalls = [];
  const stubUpdate = async (opts) => {
    updateCalls.push(opts);
    return { rc: 0, changed: true, result: 'set tool:codex upgraded codex', output: '  set     tool:codex     upgraded codex\n', seconds: 2 };
  };
  let nowMs = Date.now();
  const env = { ...f.env, ORBIT_HOME: root };

  // Live work defers auto-update without calling runUpdate.
  const deferred = await tick({ env, now: () => nowMs, scorecard: false, runUpdate: stubUpdate, checkLive: () => ['drain en-1 (live)'] });
  assert.equal(deferred.auto_update.deferred, true);
  assert.equal(deferred.auto_update.ran, false);
  assert.equal(updateCalls.length, 0);

  // An active update freeze blocks auto-update and records the refusal once.
  const freeze = f.cli('freeze', 'set', '--scope', 'update', '--machine', '--owner', 'agent', '--holder', String(process.pid), '--for', '1h', '--reason', 'live workers', '--json');
  assert.equal(freeze.status, 0, freeze.stderr);
  const freezeId = JSON.parse(freeze.stdout).id;
  const blocked = await tick({ env, now: () => nowMs, scorecard: false, runUpdate: stubUpdate, checkLive: () => [] });
  assert.equal(blocked.auto_update.blocked, true);
  assert.equal(blocked.auto_update.recorded, 'refused');
  assert.match(f.activity(), /UPDATE \(automatic\)/);
  const logAfterBlock = f.activity();
  // Repeated blocked tick writes nothing new.
  const blockedAgain = await tick({ env, now: () => nowMs + 60_000, scorecard: false, runUpdate: stubUpdate, checkLive: () => [] });
  assert.equal(blockedAgain.auto_update.recorded, null);
  assert.equal(f.activity(), logAfterBlock);

  // Lift freeze -> idle tick runs auto-update with allBrew: true and records UPDATE (automatic).
  const lift = f.cli('freeze', 'lift', freezeId, '--owner', 'agent', '--holder', String(process.pid));
  assert.equal(lift.status, 0, lift.stderr);
  const ran = await tick({ env, now: () => nowMs + 120_000, scorecard: false, runUpdate: stubUpdate, checkLive: () => [] });
  assert.equal(ran.auto_update.ran, true);
  assert.equal(ran.auto_update.changed, true);
  assert.equal(ran.auto_update.recorded, 'updated');
  assert.equal(updateCalls.length, 1);
  assert.equal(updateCalls[0].allBrew, true);

  // Next tick within cadence window is skipped as not-due.
  const notDue = await tick({ env, now: () => nowMs + 3_600_000, scorecard: false, runUpdate: stubUpdate, checkLive: () => [] });
  assert.equal(notDue.auto_update.ran, false);
  assert.equal(notDue.auto_update.skipped, 'not-due');
  assert.equal(updateCalls.length, 1);

  // Disabling auto-update with no enrolled projects removes the schedule cleanly.
  const off = f.cli('maintain', 'auto-update', 'off');
  assert.equal(off.status, 0, off.stderr);
  assert.deepEqual(f.run(), { opted_in: false, projects: [] });
});
