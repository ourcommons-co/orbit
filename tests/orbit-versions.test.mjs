// Orbit's versions: the eligibility module over hand-built records, then `orbit version` and CI's cut as child
// processes on a scratch Orbit checkout with a bare origin and a temporary HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { readAllTags } from '../ops/version.mjs';
import { checksFromJobs, compareVersions, dailySlots, eligibility, failingTests, FULL_RUN_GRACE_MS, fullRunNeed, holdReport, lastSlot, nextVersion, parseVersion, revertedCommits } from '../lib/versions.mjs';
import { readFacts, readHold, readSlots, watch } from '../ops/full_run_watch.mjs';
import { renderStatus } from '../lib/status.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NOW = Date.parse('2026-11-04T12:00:00Z');
const HOUR = 3_600_000;
const record = (over = {}) => ({ version: '2026.11.04-3', checks: 'green', taggedAt: '2026-11-04T10:00:00Z', revoked: false, reverted: false, ...over });
const judge = over => eligibility(record(over));

test('a version with green checks, not revoked and not reverted is eligible the moment it is tagged', () => {
  assert.deepEqual(judge(), { eligible: true, reasons: [] });
  assert.deepEqual(judge({ taggedAt: new Date().toISOString() }), { eligible: true, reasons: [] }, 'no wait after the tag');
  assert.deepEqual(judge({ taggedAt: null }), { eligible: true, reasons: [] }, 'the tag\'s age is no fact eligibility reads');
});

test('a revoked version is not eligible', () => {
  assert.deepEqual(judge({ revoked: true }), { eligible: false, reasons: ['revoked'] });
});

test('a version whose checks were not green is not eligible', () => {
  assert.deepEqual(judge({ checks: 'red' }), { eligible: false, reasons: ['checks were not green'] });
});

test('a reverted version is not eligible', () => {
  assert.deepEqual(judge({ reverted: true }), { eligible: false, reasons: ['reverted'] });
});

test('every unreadable fact means not eligible, and is named', () => {
  for (const [over, fact] of [[{ checks: null }, 'checks'], [{ checks: 'yes' }, 'checks'],
    [{ revoked: null }, 'revoked'], [{ reverted: undefined }, 'reverted'], [{ reverted: 'no' }, 'reverted'], [{ version: 'v3' }, 'version name']])
    assert.deepEqual(judge(over), { eligible: false, reasons: [`unreadable: ${fact}`] }, JSON.stringify(over));
  assert.equal(eligibility(null).eligible, false);
});

test('a version name is YYYY.MM.DD-N on a real date, and later dates and counters sort newer', () => {
  assert.deepEqual(parseVersion('2026.11.04-3'), { date: '2026.11.04', n: 3 });
  for (const name of ['2026.02.30-1', '2026.11.04', '2026.11.04-0', 'v2026.11.04-1', 'revoked/2026.11.04-1', null]) assert.equal(parseVersion(name), null, name);
  assert.ok(compareVersions('2026.11.04-10', '2026.11.04-9') > 0);
  assert.ok(compareVersions('2026.10.31-9', '2026.11.04-1') < 0);
});

test('the next version counts up within its UTC date and starts at 1 on a new one', () => {
  const names = ['2026.11.04-1', '2026.11.04-2', '2026.11.03-7', 'revoked/2026.11.04-9', 'archive/old'];
  assert.equal(nextVersion(NOW, names), '2026.11.04-3');
  assert.equal(nextVersion(NOW + 24 * HOUR, names), '2026.11.05-1');
});

test('the config check accepts the retired update.soak with any value, and refuses an unknown update key', () => {
  const config = update => ({ orbit: 1, name: 'x', branches: { base: 'main', protected: ['main'] }, update });
  for (const soak of ['2h', 'an hour', 60]) assert.deepEqual(validate(config({ soak })), [], String(soak));
  assert.match(validate(config({ wait: '2h' })).join('\n'), /update\.wait/);
});

test('checks are green only with ci-ok and the full macOS suite on the commit, and its push run\'s ci-ok', () => {
  const list = over => Object.entries({ 'ci-ok': 'success', 'test-macos-full': 'success', ...over }).map(([name, conclusion]) => ({ name, conclusion }));
  const sharded = over => Object.entries({
    'ci-ok': 'success',
    'test-macos-full (1)': 'success',
    'test-macos-full (2)': 'success',
    'test-macos-full (3)': 'success',
    ...over,
  }).map(([name, conclusion]) => ({ name, conclusion }));
  const push = (conclusion = 'success') => [{ name: 'ci-ok', conclusion }, { name: 'test-macos-subset', conclusion: 'success' }];
  assert.deepEqual(checksFromJobs(sharded(), push()), { green: true, macos: 'full' });
  assert.deepEqual(checksFromJobs(list(), push()), { green: true, macos: 'full' }, 'legacy single-job full run remains readable');
  assert.equal(checksFromJobs(sharded({ 'test-macos-full (2)': 'failure' }), push()).green, false, 'failed macOS shard refuses');
  assert.equal(checksFromJobs(sharded({ 'test-macos-full (3)': 'skipped' }), push()).green, false, 'skipped macOS shard refuses');
  assert.equal(checksFromJobs(sharded().filter(j => j.name !== 'test-macos-full (3)'), push()).green, false, 'missing macOS shard refuses');
  assert.equal(checksFromJobs([...sharded(), { name: 'test-macos-full (4)', conclusion: 'success' }], push()).green, false, 'unexpected extra shard refuses');
  assert.equal(checksFromJobs([...sharded(), { name: 'test-macos-full', conclusion: 'success' }], push()).green, false, 'mixed legacy and sharded jobs refuse');
  assert.equal(checksFromJobs(list({ 'ci-ok': 'failure' }), push()).green, false);
  assert.match(checksFromJobs(list({ 'test-macos-full': 'skipped' }), push()).reason, /full macOS suite did not run/);
  assert.match(checksFromJobs(list(), push('failure')).reason, /its push run's ci-ok is failure/);
  assert.equal(checksFromJobs(push(), push()).green, false, 'the Darwin subset is no full suite');
  assert.equal(checksFromJobs(list(), []).green, false, 'no push run proves no Linux');
  assert.equal(checksFromJobs([...list(), { name: 'ci-ok', conclusion: 'success' }], push()).green, false, 'an ambiguous job list is unreadable');
  assert.equal(checksFromJobs(undefined, push()).green, false);
  assert.equal(checksFromJobs(list(), undefined).green, false);
});

test('a version still needs the full macOS suite beyond the landing Darwin subset', () => {
  const tested = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
  const version = parse(readFileSync(join(ROOT, '.github/workflows/version.yml'), 'utf8'));
  assert.equal(tested.jobs['ci-ok'].steps[0].env.MACOS_ON_LANDING, 'true', 'the Darwin subset runs on landing trees');
  assert.doesNotMatch(tested.jobs['test-macos-subset'].if, /^false && /, 'the Darwin subset is active on landing trees');
  assert.equal(tested.jobs['test-macos-full'].if, "(github.event_name == 'schedule' || github.event_name == 'workflow_dispatch') && needs.scope.outputs.macos_full == 'true'", 'the full suite still runs on the schedule and on request');
  for (const guard of ["workflow_run.event == 'schedule'", "workflow_run.event == 'workflow_dispatch'"]) assert.ok(version.jobs.tag.if.includes(guard), guard);
  assert.doesNotMatch(version.jobs.tag.if, /event == 'push'/, 'a push run, which holds no macOS now, never tags');
  // The gate's own rule over the job lists GitHub gives it: a landing run is the Linux half, the full suite on the commit the other.
  const shards = ['test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)', 'test (ubuntu-latest, 4)', 'test (ubuntu-latest, 5)', 'test (ubuntu-latest, 6)'];
  const landing = [{ name: 'ci-ok', conclusion: 'success' }, ...shards.map(name => ({ name, conclusion: 'success' }))];
  const full = [{ name: 'ci-ok', conclusion: 'success' }, { name: 'test-macos-full', conclusion: 'success' }];
  assert.deepEqual(checksFromJobs(full, landing), { green: true, macos: 'full' });
  assert.match(checksFromJobs(landing, landing).reason, /full macOS suite did not run/, 'a landing run alone, green on its shards and with no macOS job, tags nothing');
  assert.match(checksFromJobs([{ name: 'ci-ok', conclusion: 'success' }, { name: 'test-macos-full', conclusion: 'skipped' }], landing).reason, /full macOS suite did not run/);
  assert.match(checksFromJobs(full, [{ name: 'ci-ok', conclusion: 'failure' }, ...landing.slice(1)]).reason, /its push run's ci-ok is failure/);
});

test('reverted commits are read from the messages git revert and a merge revert write', () => {
  const sha = 'a'.repeat(40), other = 'b'.repeat(40);
  assert.deepEqual(revertedCommits([`Revert "x"\n\nThis reverts commit ${sha}.`, `Revert "m"\n\nThis reverts commit ${other}, reversing\nchanges made to ${sha}.`, 'ordinary']), [sha, other]);
});

test('the version workflow runs only after a successful scheduled or requested test run on main, and alone', () => {
  const workflow = parse(readFileSync(join(ROOT, '.github/workflows/version.yml'), 'utf8'));
  const tested = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
  assert.deepEqual(workflow.on.workflow_run, { workflows: [tested.name], types: ['completed'], branches: ['main'] });
  for (const guard of ["workflow_run.conclusion == 'success'", "workflow_run.event == 'schedule'", "workflow_run.event == 'workflow_dispatch'", "workflow_run.head_branch == 'main'", 'head_repository.full_name == github.repository'])
    assert.ok(workflow.jobs.tag.if.includes(guard), guard);
  assert.equal(workflow['run-name'], 'version for full run ${{ github.event.workflow_run.id }}', 'a recovery binds to its triggering full run');
  assert.equal(workflow.concurrency.group, 'version-tag');
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.deepEqual(workflow.jobs.tag.permissions, { contents: 'write', actions: 'read' });
  assert.deepEqual(Object.keys(tested.jobs).filter(name => JSON.stringify(tested.jobs[name]).includes('version.mjs')), [], 'tagging stays out of the run the green-base gates read');
});

const GREEN = { jobs: [{ name: 'ci-ok', conclusion: 'success' }, { name: 'test-macos-full', conclusion: 'success' }] };
const NO_FULL_RUN = { jobs: [{ name: 'ci-ok', conclusion: 'success' }, { name: 'test-macos-full', conclusion: 'skipped' }] };
const PUSH = { jobs: [{ name: 'ci-ok', conclusion: 'success' }] };

/** A scratch Orbit: bin/orbit and what `orbit version` loads, committed in a clone of a bare origin, with its own HOME. */
function scratch(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-versions-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [home, origin, repo] = ['home', 'origin.git', 'repo'].map(name => join(dir, name));
  mkdirSync(home);
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = T\n\temail = t@example.com\n[commit]\n\tgpgsign = false\n[tag]\n\tgpgsign = false\n');
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  delete env.GITHUB_ACTIONS;
  const fakeBin = join(dir, 'bin'); mkdirSync(fakeBin);
  writeFileSync(join(fakeBin, 'gh'), `#!/usr/bin/env node
const f = JSON.parse(process.env.VERSION_FIXTURE || '{}');
const path = process.argv.at(-1);
if (f.down) { console.error('HTTP 502'); process.exit(1); }
console.log(JSON.stringify(path.includes('/jobs?') ? { jobs: f.jobs?.[path.match(/runs\\/(\\d+)/)[1]] ?? [] } : { workflow_runs: f.runs ?? [] }));
`, { mode: 0o755 });
  env.PATH = fakeBin + ':' + env.PATH;
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin], { env }); hermeticGit(origin, { env });
  execFileSync('git', ['clone', '-q', '--no-hardlinks', origin, repo], { env, stdio: 'pipe' }); hermeticGit(repo, { env });
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { env, encoding: 'utf8', stdio: 'pipe' }).trim();
  for (const file of ['bin/orbit', 'ops/version.mjs', 'lib/versions.mjs']) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    cpSync(join(ROOT, file), join(repo, file));
  }
  git('switch', '-qc', 'main');
  const commit = (message = 'change') => {
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', message);
    git('push', '-q', 'origin', 'main');
    return git('rev-parse', 'HEAD');
  };
  const orbit = (...args) => spawnExited('bash', [join(repo, 'bin/orbit'), 'version', ...args], { cwd: home, env, encoding: 'utf8' });
  const cut = (sha, jobs = GREEN, extra = { GITHUB_ACTIONS: 'true' }, push = PUSH, pushRecord = {}) => {
    const file = join(dir, 'jobs.json'), pushFile = join(dir, 'push-jobs.json');
    writeFileSync(file, typeof jobs === 'string' ? jobs : JSON.stringify(jobs));
    writeFileSync(pushFile, JSON.stringify(push));
    const pushRunFile = join(dir, 'push-run.json'); writeFileSync(pushRunFile, JSON.stringify(pushRecord));
    return spawnExited('node', [join(repo, 'ops/version.mjs'), 'cut', '--commit', sha, '--run-id', '7', '--jobs', file, '--push-jobs', pushFile, '--push-run', pushRunFile], { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8' });
  };
  const config = value => { mkdirSync(join(repo, '.orbit'), { recursive: true }); writeFileSync(join(repo, '.orbit/config.json'), value); };
  const remoteTags = () => git('ls-remote', '--tags', '--refs', 'origin').split('\n').filter(Boolean).map(line => line.split('\trefs/tags/')[1]);
  return { repo, git, commit, orbit, cut, config, remoteTags };
}

const cutName = result => result.stdout.match(/^cut (\S+) on /)?.[1];

test('orbit version says untagged in a checkout with no version, and prints the version and commit in a tagged one', t => {
  const s = scratch(t);
  const sha = s.commit('first');
  const short = s.git('rev-parse', '--short', 'HEAD');
  const before = s.orbit();
  assert.equal(before.status, 0, before.stderr);
  assert.match(before.stdout, new RegExp(`^untagged ${short} \\d{4}-\\d{2}-\\d{2} first\\n$`));
  const version = cutName(s.cut(sha));
  assert.match(version, /^\d{4}\.\d{2}\.\d{2}-1$/);
  const after = s.orbit();
  assert.equal(after.status, 0, after.stderr);
  assert.equal(after.stdout.split(' ')[0], version);
  assert.equal(after.stdout.split(' ')[1], short);
  s.commit('second');
  assert.match(s.orbit().stdout, /^untagged /, 'a commit past the tag is not that version');
});

test('orbit version reports a checkout it cannot read and exits nonzero', t => {
  const s = scratch(t);
  rmSync(join(s.repo, '.git'), { recursive: true });
  const r = s.orbit();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no readable commit/);
});

test('CI cuts a tag on green and counts up, and cuts nothing with no full macOS run, a re-run or an older commit', t => {
  const s = scratch(t);
  const first = s.commit();
  const skipped = s.cut(s.commit(), NO_FULL_RUN);
  assert.equal(skipped.status, 0, skipped.stderr);
  assert.match(skipped.stdout, /no version .*full macOS suite did not run/);
  assert.deepEqual(s.remoteTags(), [], 'a skipped suite proves no macOS');
  const second = s.commit();
  const v1 = cutName(s.cut(second));
  assert.deepEqual(s.remoteTags(), [v1], 'the tag reached the remote');
  const rerun = s.cut(second);
  assert.match(rerun.stdout, /already holds it/);
  const older = s.cut(first);
  assert.equal(older.status, 0, older.stderr);
  assert.match(older.stdout, /already holds it/, 'a slow run on an older commit must not get a newer name');
  const v2 = cutName(s.cut(s.commit()));
  assert.ok(compareVersions(v2, v1) > 0);
  assert.deepEqual(s.remoteTags().sort(compareVersions), [v1, v2]);
});

test('a later full run that skipped macOS is judged on the run that passed it', t => {
  const s = scratch(t), sha = s.commit();
  const earlier = { id: 43451875938, event: 'schedule', head_branch: 'main', head_sha: sha, status: 'completed', conclusion: 'success' };
  const fixture = { runs: [earlier], jobs: { [earlier.id]: GREEN.jobs } };
  const env = () => ({ GITHUB_ACTIONS: 'true', VERSION_FIXTURE: JSON.stringify(fixture) });
  const red = s.cut(sha, NO_FULL_RUN, env(), { jobs: [{ name: 'ci-ok', conclusion: 'failure' }] });
  assert.match(red.stdout, /its push run's ci-ok is failure/);
  fixture.runs = [{ ...earlier, head_sha: 'd'.repeat(40) }];
  assert.match(s.cut(sha, NO_FULL_RUN, env()).stdout, /full macOS suite did not run on this commit/);
  fixture.runs = [earlier]; fixture.jobs[earlier.id] = [{ name: 'ci-ok', conclusion: 'failure' }, GREEN.jobs[1]];
  assert.equal(cutName(s.cut(sha, NO_FULL_RUN, env())), undefined, 'the earlier run needs its own ci-ok');
  fixture.jobs[earlier.id] = GREEN.jobs;
  fixture.down = true;
  const unreadable = s.cut(sha, NO_FULL_RUN, env());
  assert.notEqual(unreadable.status, 0); assert.match(unreadable.stderr, /HTTP 502/);
  assert.deepEqual(s.remoteTags(), []);
  fixture.down = false;
  const cut = s.cut(sha, NO_FULL_RUN, env());
  assert.equal(cut.status, 0, cut.stderr); assert.ok(cutName(cut), cut.stdout);
  assert.match(s.git('for-each-ref', `refs/tags/${cutName(cut)}`, '--format=%(contents)'), /"run_id":43451875938/);
});

test('only CI cuts, unreadable jobs fail the step, and a commit not on main is refused', t => {
  const s = scratch(t);
  const sha = s.commit();
  const outside = s.cut(sha, GREEN, { GITHUB_ACTIONS: '' });
  assert.equal(outside.status, 1);
  assert.match(outside.stderr, /only CI cuts/);
  const broken = s.cut(sha, 'not json');
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /cannot read/);
  s.git('switch', '-qc', 'side');
  s.git('commit', '-q', '--allow-empty', '-m', 'side');
  const refused = s.cut(s.git('rev-parse', 'HEAD'));
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /not on main/);
  assert.deepEqual(s.remoteTags(), []);
});

test('orbit version eligible finds a version eligible seconds after CI tags it, whatever the config says', t => {
  const s = scratch(t);
  const version = cutName(s.cut(s.commit()));
  const fresh = s.orbit('eligible', version);
  assert.equal(fresh.status, 0, fresh.stdout + fresh.stderr);
  assert.equal(fresh.stdout, `${version} eligible\n`);
  for (const config of [JSON.stringify({ update: { soak: '2d' } }), '{ broken']) {
    s.config(config);
    assert.equal(s.orbit('eligible', version).stdout, `${version} eligible\n`, config);
  }
});

test('orbit version eligible --json gives the verdict and commit, and names a version origin does not have', t => {
  const s = scratch(t);
  const sha = s.commit();
  const version = cutName(s.cut(sha));
  const found = s.orbit('eligible', version, '--json');
  assert.equal(found.status, 0, found.stderr);
  assert.deepEqual(JSON.parse(found.stdout), { fetched: true, version, commit: sha, eligible: true, reasons: [] });
  const unknown = s.orbit('eligible', '2020.01.01-1', '--json');
  assert.equal(unknown.status, 1);
  assert.deepEqual(JSON.parse(unknown.stdout), { fetched: true, version: '2020.01.01-1', commit: null, eligible: false, reasons: ['no such version on origin'] });
  assert.match(s.orbit('eligible', '2020.01.01-1').stdout, /not eligible: no such version on origin/);
});

test('orbit version revoke records the revocation through the remote, and another clone reads it', t => {
  const s = scratch(t);
  const version = cutName(s.cut(s.commit()));
  const r = s.orbit('revoke', version, '--reason', 'broke the tools');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(s.remoteTags().includes(`revoked/${version}`), 'shared through the remote');
  assert.match(s.git('for-each-ref', `refs/tags/revoked/${version}`, '--format=%(contents:subject) by %(taggername)'), new RegExp(`Revoked ${version.replaceAll('.', '\\.')}: broke the tools by T`));
  const again = s.orbit('revoke', version);
  assert.equal(again.status, 0);
  assert.match(again.stdout, /already revoked/);
  s.git('tag', '-d', `revoked/${version}`);   // a machine that has not fetched it yet
  const verdict = s.orbit('eligible', version);
  assert.equal(verdict.status, 1);
  assert.match(verdict.stdout, /not eligible: revoked/);
});

test('orbit version revoke refuses an unknown or malformed version and a failed push, recording nothing', t => {
  const s = scratch(t);
  const version = cutName(s.cut(s.commit()));
  const unknown = s.orbit('revoke', '2020.01.01-1');
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /no version 2020\.01\.01-1/);
  assert.equal(s.orbit('revoke', 'latest').status, 2);
  assert.equal(s.orbit('revoke', version, '--reason').status, 2);
  // Fetches still work and the push fails: the remote refuses this one ref by hook.
  const origin = s.git('remote', 'get-url', 'origin');
  writeFileSync(join(origin, 'hooks/pre-receive'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const failed = s.orbit('revoke', version);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /push failed, so nothing was recorded/);
  assert.equal(s.git('tag', '--list', 'revoked/*'), '', 'no local record of a revocation nobody else can read');
});

test('a newer commit on main that reverts the version, or a commit it contains, makes it not eligible', t => {
  const s = scratch(t);
  s.commit('the tools');   // the revert below takes back feature.txt alone
  writeFileSync(join(s.repo, 'feature.txt'), 'a change\n');
  const contained = s.commit('a change');
  const version = cutName(s.cut(s.commit('the version')));
  const later = cutName(s.cut(s.commit('later')));
  assert.equal(s.orbit('eligible', version).status, 0);
  s.git('revert', '--no-edit', contained);
  s.git('push', '-q', 'origin', 'main');
  const verdict = s.orbit('eligible', version);
  assert.equal(verdict.status, 1);
  assert.match(verdict.stdout, /not eligible: reverted/);
  assert.match(s.orbit('eligible', later).stdout, /reverted/);
  const fixed = cutName(s.cut(s.git('rev-parse', 'HEAD')));
  assert.equal(s.orbit('eligible', fixed).status, 0, 'the version holding the revert is not itself reverted');
});

test('facts the remote or the tag cannot give mean not eligible', t => {
  const s = scratch(t);
  const sha = s.commit();
  const version = cutName(s.cut(sha));
  s.git('tag', '2026.01.01-1', sha);
  assert.match(s.orbit('eligible', '2026.01.01-1').stdout, /unreadable: checks/, 'a lightweight tag holds no evidence');
  assert.match(s.orbit('eligible', '2020.01.01-1').stdout, /not eligible: no such version on origin/, 'no such tag');
  s.git('tag', '-a', '-m', 'hand made', '2026.01.01-2', sha);
  assert.match(s.orbit('eligible', '2026.01.01-2').stdout, /unreadable: checks/, 'an annotation with no evidence');
  assert.equal(s.orbit('eligible', 'latest').status, 2);
  s.git('remote', 'set-url', 'origin', join(s.repo, 'gone.git'));
  const offline = s.orbit('eligible', version);
  assert.equal(offline.status, 1);
  assert.match(offline.stderr, /cannot read origin/);
  assert.match(offline.stdout, /unreadable: checks.*unreadable: revoked; unreadable: reverted/);
});

// The full run watch (ops/full_run_watch.mjs, .github/workflows/full-run-watch.yml): a slot GitHub left unserved gets
// one requested full run, and a failed one says which test held the version back.
const SLOTS = dailySlots(['17 3 * * *', '17 15 * * *']);
const TIP = 'c'.repeat(40), OLD = 'a'.repeat(40);
const fullRun = over => ({ id: 1, event: 'schedule', status: 'completed', conclusion: 'success', head_sha: OLD, head_branch: 'main', created_at: '2026-11-09T23:47:00Z', ...over });
const need = over => fullRunNeed({ now: Date.parse('2026-11-10T05:30:00Z'), slots: SLOTS, tip: TIP, tagged: OLD, runs: [fullRun()], ...over });

test('the watch reads test.yml\'s daily slots and finds the newest one at or before now', () => {
  assert.deepEqual(SLOTS, [197, 917]);
  const hourly = dailySlots(['17 * * * *']);
  assert.equal(hourly.length, 24);
  assert.equal(hourly[0], 17);
  assert.equal(hourly.at(-1), 23 * 60 + 17);
  assert.deepEqual(dailySlots(['17 */4 * * *']), [17, 257, 497, 737, 977, 1217]);
  assert.deepEqual(readSlots(ROOT), hourly, 'the watch reads the hourly schedule test.yml carries');
  for (const bad of [[], ['*/5 * * * *'], ['17 */5 * * *'], ['17 3 * * 1'], ['60 3 * * *'], null]) assert.equal(dailySlots(bad), null, JSON.stringify(bad));
  assert.equal(new Date(lastSlot(Date.parse('2026-11-10T05:30:00Z'), SLOTS)).toISOString(), '2026-11-10T03:17:00.000Z');
  assert.equal(new Date(lastSlot(Date.parse('2026-11-10T02:00:00Z'), SLOTS)).toISOString(), '2026-11-09T15:17:00.000Z', 'before the first slot, yesterday\'s last');
});

test('R: the 2026-11-10 03:17 slot that never fired, with main untagged, starts one full run and says why', () => {
  const verdict = need();
  assert.equal(verdict.dispatch, true);
  assert.equal(verdict.slot, '2026-11-10T03:17:00.000Z');
  assert.match(verdict.reason, /no full run started in the 133 minutes since the 2026-11-10T03:17:00\.000Z slot, and main ccccccc has no version/);
  assert.equal(need({ tagged: null }).dispatch, true, 'no version at all is untagged too');
});

test('the watch starts nothing inside the grace, on a tagged tip, beside a run still going or green on the tip, or for a served slot', () => {
  const cases = {
    'inside the grace': [{ now: Date.parse('2026-11-10T03:30:00Z') }, /under 20 minutes old/],
    'a tagged tip': [{ tagged: TIP }, /already has a version/],
    'a run in progress': [{ runs: [fullRun({ id: 9, status: 'in_progress', created_at: '2026-11-10T01:00:00Z' }), fullRun()] }, /full run 9 is in_progress/],
    'a queued run': [{ runs: [fullRun({ id: 9, status: 'queued' })] }, /full run 9 is queued/],
    'green on the tip': [{ runs: [fullRun({ id: 8, head_sha: TIP, created_at: '2026-11-10T02:40:00Z' })] }, /full run 8 is green on main/],
    'a slot a red run served': [{ runs: [fullRun({ id: 7, event: 'workflow_dispatch', conclusion: 'failure', head_sha: TIP, created_at: '2026-11-10T05:12:00Z' })] }, /full run 7 \(workflow_dispatch\) already served the .* slot and ended failure/],
    'unreadable runs': [{ runs: undefined }, /runs are unreadable/],
    'an unreadable tip': [{ tip: null }, /head is unreadable/],
    'no schedule': [{ slots: null }, /no daily schedule/],
  };
  for (const [name, [over, reason]] of Object.entries(cases)) {
    const verdict = need(over);
    assert.equal(verdict.dispatch, false, name);
    assert.match(verdict.reason, reason, name);
  }
});

/** A stub for gh and git: GitHub's answers from this state, every gh workflow run call recorded. */
function github(state) {
  const calls = [];
  const run = (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === 'git' && args[0] === 'ls-remote') return { ok: true, status: 0, out: state.tags ?? '', err: '' };
    if (cmd === 'git' && args[0] === 'diff') return { ok: true, status: state.changed?.includes(args.at(-1)) ? 1 : 0, out: '', err: '' };
    if (cmd === 'gh' && args[0] === 'run' && args[1] === 'rerun') {
      if (state.rerunError) return { ok: false, status: 1, out: '', err: 'HTTP 502' };
      const target = [...state.runs, ...(state.versions ?? [])].find(r => String(r.id) === args[2]);
      target.run_attempt++; target.status = 'queued';
      return { ok: true, status: 0, out: '', err: '' };
    }
    if (cmd === 'gh' && args[0] === 'workflow') { state.runs.unshift(fullRun({ id: 99, event: 'workflow_dispatch', status: 'queued', conclusion: null, head_sha: TIP, created_at: '2026-11-10T05:30:01Z' })); return { ok: true, status: 0, out: '', err: '' }; }
    const path = args.at(-1), escapes = args.includes('--allow-escape-sequences');
    if (state.down) return { ok: false, status: 1, out: '', err: 'HTTP 502' };
    // gh 2.9x refuses a log with colour codes unless asked; an older gh does not know the flag.
    if (escapes && state.oldGh) return { ok: false, status: 1, out: '', err: 'unknown flag: --allow-escape-sequences' };
    if (path.endsWith('/logs') && !escapes && !state.oldGh) return { ok: false, status: 1, out: '', err: 'the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway' };
    if (path.endsWith('/commits/main')) return { ok: true, status: 0, out: JSON.stringify({ sha: state.tip ?? TIP }), err: '' };
    if (path.includes('/workflows/test.yml/runs')) return { ok: true, status: 0, out: JSON.stringify({ workflow_runs: state.runs }), err: '' };
    if (path.includes('/workflows/version.yml/runs')) return { ok: true, status: 0, out: JSON.stringify({ workflow_runs: state.versions ?? [] }), err: '' };
    if (/\/runs\/\d+$/.test(path)) return { ok: true, status: 0, out: JSON.stringify([...state.runs, ...(state.versions ?? [])].find(r => String(r.id) === path.split('/').at(-1))), err: '' };
    if (path.includes('/jobs?')) return { ok: true, status: 0, out: JSON.stringify({ jobs: state.runJobs?.[path.match(/runs\/(\d+)/)?.[1]] ?? state.jobs ?? [] }), err: '' };
    if (path.endsWith('/logs')) return { ok: true, status: 0, out: state.log ?? '', err: '' };
    return { ok: false, status: 1, out: '', err: `unknown ${path}` };
  };
  return { run, calls, dispatches: () => calls.filter(c => c[1] === 'workflow') };
}

const TAGS = `${'e'.repeat(40)}\trefs/tags/2026.11.09-2\n${OLD}\trefs/tags/2026.11.09-2^{}\n${'b'.repeat(40)}\trefs/tags/revoked/2026.11.01-1\n`;

test('a watch tick on an overdue slot requests one run, waits until GitHub lists it, and the next tick requests none', async () => {
  const state = { tags: TAGS, runs: [fullRun({ id: 40, created_at: '2026-11-09T23:47:00Z' }), fullRun({ id: 30, event: 'pull_request' })] };
  const gh = github(state);
  const now = Date.parse('2026-11-10T05:30:00Z');
  const first = await watch({ run: gh.run, now, slots: SLOTS, sleep: async () => {} });
  assert.equal(first.dispatch, true, first.reason);
  assert.equal(first.run, 99, 'the requested run, as GitHub lists it');
  assert.deepEqual(gh.dispatches(), [['gh', 'workflow', 'run', 'test.yml', '--ref', 'main']]);
  const second = await watch({ run: gh.run, now: now + 3_600_000, slots: SLOTS, sleep: async () => {} });
  assert.equal(second.dispatch, false);
  assert.match(second.reason, /full run 99 is queued/);
  state.runs[0] = { ...state.runs[0], status: 'completed', conclusion: 'failure' };
  const third = await watch({ run: gh.run, now: now + 7_200_000, slots: SLOTS, sleep: async () => {} });
  assert.match(third.reason, /full run 99 \(workflow_dispatch\) already served/, 'a red requested run is not requested again for its slot');
  assert.equal(gh.dispatches().length, 1, 'at most once per slot');
});

test('a watch tick that cannot read GitHub requests nothing and fails', async () => {
  const gh = github({ tags: TAGS, runs: [], down: true });
  await assert.rejects(watch({ run: gh.run, now: Date.parse('2026-11-10T05:30:00Z'), slots: SLOTS }), /HTTP 502/);
  assert.equal(gh.dispatches().length, 0);
});

const TAP_LOG = [
  '2026-11-10T05:40:01.0000000Z not ok 12 - every end but a signal starts it',
  '2026-11-10T05:40:01.0000000Z   ---',
  "2026-11-10T05:40:01.0000000Z   location: '/Users/runner/work/orbit/orbit/tests/drain.test.mjs:210:1'",
  '2026-11-10T05:40:01.0000000Z ok 13 - another',
  "2026-11-10T05:40:02.0000000Z   location: '/Users/runner/work/orbit/orbit/tests/other.test.mjs:5:1'",
  'test-macos-full\tsuite\t2026-11-10T05:40:03.0000000Z not ok 40 - the plan selects # TODO',
  "test-macos-full\tsuite\t2026-11-10T05:40:03.0000000Z   location: 'file:///opt/actions-runner/_work/orbit/orbit/tests/plan-select.test.mjs:329:3'",
  'not ok 41 - outside',
  "  location: '/etc/../x.mjs:1:1'",
].join('\n');

test('the failing tests are read from a TAP log, by name, file and line, with the runner path cut', () => {
  assert.deepEqual(failingTests(TAP_LOG), [
    { name: 'every end but a signal starts it', file: 'tests/drain.test.mjs', line: 210 },
    { name: 'the plan selects', file: 'tests/plan-select.test.mjs', line: 329 },
  ]);
  assert.deepEqual(failingTests(''), []);
  assert.deepEqual(failingTests(undefined), []);
});

test('R: a full run red on one teardown flake says which test failed in which run, and that it is flaky', () => {
  const red = fullRun({ id: 51, event: 'workflow_dispatch', conclusion: 'failure', head_sha: TIP, created_at: '2026-11-10T05:12:00Z' });
  const failing = [{ name: 'every end but a signal starts it', file: 'tests/drain.test.mjs', line: 210 }];
  const prior = fullRun({ id: 40 });
  const flake = holdReport({ run: red, failing, priorGreen: prior, unchanged: () => true });
  assert.equal(flake.flaky, true);
  assert.equal(flake.text, 'no version since full run 51 on ccccccc ended failure, on a flake: tests/drain.test.mjs:210 "every end but a signal starts it" (flaky: passed in run 40 on aaaaaaa, file unchanged since)');
  const changed = holdReport({ run: red, failing, priorGreen: prior, unchanged: () => false });
  assert.equal(changed.flaky, false, 'a test whose file changed since it passed may be a real failure');
  assert.doesNotMatch(changed.text, /flaky/);
  assert.equal(holdReport({ run: red, failing, priorGreen: prior }).flaky, false, 'an unreadable comparison claims nothing');
  assert.match(holdReport({ run: red, failing, sameCommitGreen: fullRun({ id: 52, head_sha: TIP }) }).text, /flaky: run 52 passed on the same commit/);
  assert.match(holdReport({ run: red, failing: [], failedJobs: ['scope'] }).text, /no failing test could be read from its log \(failed: scope\)/);
});

test('the hold is read from the newest finished full run\'s macOS job log, and is absent when that run passed or main is tagged', () => {
  const state = { tags: TAGS, changed: [], log: TAP_LOG.split('\n').slice(0, 3).join('\n'),
    jobs: [{ id: 5, name: 'test-macos-full', conclusion: 'failure' }, { id: 6, name: 'ci-ok', conclusion: 'failure' }, { id: 7, name: 'scope', conclusion: 'success' }],
    runs: [fullRun({ id: 51, event: 'workflow_dispatch', conclusion: 'failure', head_sha: TIP, created_at: '2026-11-10T05:12:00Z' }), fullRun({ id: 40 })] };
  const gh = github(state);
  const facts = readFacts(gh.run);
  assert.equal(facts.tagged, OLD, 'the newest version\'s peeled commit');
  const hold = readHold(gh.run, facts);
  assert.equal(hold.run, 51);
  assert.equal(hold.flaky, true);
  assert.match(hold.text, /full run 51 .*tests\/drain\.test\.mjs:210 .*flaky: passed in run 40/);
  assert.ok(gh.calls.some(c => c.join(' ') === `git diff --quiet ${OLD} ${TIP} -- tests/drain.test.mjs`));
  state.changed = ['tests/drain.test.mjs'];
  assert.equal(readHold(gh.run, facts).flaky, false);
  assert.equal(readHold(gh.run, { ...facts, tagged: TIP }), null, 'a tagged tip holds nothing back');
  assert.equal(readHold(gh.run, { ...facts, runs: [fullRun({ id: 53, head_sha: TIP })] }), null, 'a green last run holds nothing back');
  assert.match(renderStatus({ prs: [], runs: [], stranded: [], versions: { hold } }), /^versions: no version since full run 51 /m, 'orbit status shows the reason');
  assert.match(renderStatus({ prs: [], runs: [], stranded: [], versions: { unavailable: 'HTTP 502' } }), /^versions: unavailable \(HTTP 502\)$/m);
});

test('a job log with colour codes is read on a gh that refuses them by default, and on one that does not know the flag', () => {
  // gh 2.9x exits 1 on a log holding terminal escapes unless --allow-escape-sequences: the watch crashed on every tick.
  for (const oldGh of [false, true]) {
    const state = { tags: TAGS, changed: [], oldGh, log: TAP_LOG.split('\n').slice(0, 3).join('\n'),
      jobs: [{ id: 5, name: 'test-macos-full', conclusion: 'failure' }],
      runs: [fullRun({ id: 51, event: 'workflow_dispatch', conclusion: 'failure', head_sha: TIP, created_at: '2026-11-10T05:12:00Z' }), fullRun({ id: 40 })] };
    const gh = github(state);
    const hold = readHold(gh.run, readFacts(gh.run));
    assert.match(hold.text, /tests\/drain\.test\.mjs:210/, oldGh ? 'an older gh reads it without the flag' : 'a newer gh reads it with the flag');
  }
});

test('the watch workflow ticks hourly and after each main push run, alone, and may request runs', () => {
  const watcher = parse(readFileSync(join(ROOT, '.github/workflows/full-run-watch.yml'), 'utf8'));
  const tested = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
  assert.equal(watcher.on.schedule[0].cron, '47 * * * *');
  assert.equal(dailySlots(watcher.on.schedule.map(s => s.cron))?.length, 24, 'ticks hourly');
  assert.deepEqual(watcher.on.workflow_run, { workflows: [tested.name], types: ['completed'], branches: ['main'] });
  assert.match(watcher.jobs.watch.if, /workflow_run\.event == 'push'/, 'its own requested runs do not tick it');
  assert.ok('workflow_dispatch' in tested.on, 'the test workflow takes a request');
  assert.deepEqual(watcher.concurrency, { group: 'full-run-watch', 'cancel-in-progress': false });
  assert.deepEqual(watcher.jobs.watch.permissions, { contents: 'read', actions: 'write' });
  assert.equal(watcher.jobs.watch.steps.at(-1).run, 'node ops/full_run_watch.mjs watch');
  assert.ok(FULL_RUN_GRACE_MS < HOUR, 'the grace ends before the next hourly slot');
});

// Historical shapes: three Linux shards, the second cancelled; later full run skips an earlier macOS pass.
function recoveryState() {
  const push = fullRun({ id: 43414581611, event: 'push', head_sha: TIP, conclusion: 'failure', run_attempt: 1 });
  const full = fullRun({ id: 43451875938, head_sha: TIP, run_attempt: 1 });
  return { tags: TAGS, runs: [fullRun({ id: 43551370185, head_sha: TIP, created_at: '2026-11-10T05:00:00Z' }), full, push],
    runJobs: { 43551370185: NO_FULL_RUN.jobs, [full.id]: GREEN.jobs,
      [push.id]: [{ name: 'ci-ok', conclusion: 'failure' }, ...[1, 2, 3].map(n => ({ name: `test (ubuntu-latest, ${n})`, conclusion: n === 2 ? 'cancelled' : 'success' }))] },
    versions: [{ id: 45086034878, head_sha: TIP, head_branch: 'main', event: 'workflow_run', display_title: `version for full run ${full.id}`,
      status: 'completed', conclusion: 'success', run_attempt: 1 }] };
}
const tick = gh => watch({ run: gh.run, now: Date.parse('2026-11-10T05:30:00Z'), slots: SLOTS, sleep: async () => {} });
const reruns = gh => gh.calls.filter(c => c[1] === 'run' && c[2] === 'rerun');

test('a tip whose push run timed out gets one re-run of its failed jobs', async () => {
  const state = recoveryState(), gh = github(state), push = state.runs.at(-1);
  const first = await tick(gh);
  assert.deepEqual(reruns(gh), [['gh', 'run', 'rerun', String(push.id), '--failed']]);
  assert.match(first.hold.text, /no version since push run 43414581611 on ccccccc timed out in test \(ubuntu-latest, 2\)/);
  assert.match(renderStatus({ prs: [], runs: [], stranded: [], versions: { hold: first.hold } }), /versions: no version since push run/);
  assert.equal(push.run_attempt, 2, 'GitHub durably records the recovery attempt');
  push.status = 'completed'; await tick(gh);
  assert.equal(reruns(gh).length, 1, 'a second timeout is not rerun');
  state.runJobs[push.id][2].conclusion = 'failure';
  const failed = await tick(gh);
  assert.match(failed.hold.text, /push run .*failure.*test \(ubuntu-latest, 2\)/);
  assert.equal(reruns(gh).length, 1);
});

test('a push run with a failed test is never re-run', async () => {
  const state = recoveryState(), gh = github(state);
  state.runJobs[43414581611][2].conclusion = 'failure';
  const done = await tick(gh);
  assert.equal(reruns(gh).length, 0);
  assert.match(done.hold?.text ?? '', /push run .*failure.*test \(ubuntu-latest, 2\)/);
});

test('a full run that finished before its push run is cut once the push run passes', async t => {
  const s = scratch(t), sha = s.commit();
  const pending = s.cut(sha, GREEN, { GITHUB_ACTIONS: 'true' }, { jobs: [] }, { status: 'in_progress' });
  assert.match(pending.stdout, /its push run has not finished/);
  assert.deepEqual(s.remoteTags(), []);
  const state = recoveryState(), gh = github(state), push = state.runs.at(-1);
  push.status = 'in_progress'; push.conclusion = null;
  state.runJobs[push.id] = [{ name: 'ci-ok', status: 'queued', conclusion: null }];
  const waiting = await tick(gh);
  assert.equal(reruns(gh).length, 0);
  assert.match(waiting.hold?.text ?? '', /push run 43414581611 .*has not finished/);
  assert.match(checksFromJobs(GREEN.jobs, state.runJobs[push.id]).reason, /push run has not finished/);
  assert.match(checksFromJobs(GREEN.jobs, []).reason, /its push run's ci-ok is unreadable/);
  push.status = 'completed'; push.conclusion = 'success'; state.runJobs[push.id] = PUSH.jobs;
  await tick(gh);
  assert.deepEqual(reruns(gh), [['gh', 'run', 'rerun', '45086034878']]);
  state.versions[0].status = 'completed'; await tick(gh);
  assert.equal(reruns(gh).length, 1);
  assert.equal(state.versions[0].run_attempt, 2);
  assert.ok(cutName(s.cut(sha)), 'the repeated version step now cuts a tag');
});

test('recovery refuses moved or tagged tips, incomplete or unreadable evidence and non-test failures', async () => {
  for (const change of [s => { s.tip = OLD; }, s => { s.tags = TAGS.replace(OLD, TIP); },
    s => { s.runs.at(-1).status = 'in_progress'; }, s => { s.runs.at(-1).run_attempt = undefined; },
    s => { s.runJobs[43451875938] = NO_FULL_RUN.jobs; },
    s => { s.runJobs[43414581611].push({ name: 'scope', conclusion: 'failure' }); }]) {
    const state = recoveryState(); change(state); const gh = github(state); await tick(gh);
    assert.equal(reruns(gh).length, 0);
  }
  for (const change of [s => { s.down = true; }, s => { s.rerunError = true; }]) {
    const state = recoveryState(); change(state); const gh = github(state);
    await assert.rejects(tick(gh), /HTTP 502/);
    assert.equal(state.runs.at(-1).run_attempt, 1);
  }
});

test('a version recovery stays bound to its full run and requires readable first-attempt history', async () => {
  for (const change of [s => { s.tip = OLD; }, s => { s.tags = TAGS.replace(OLD, TIP); },
    s => { s.versions[0].display_title = 'version for full run 99'; },
    s => { s.versions[0].head_sha = OLD; }, s => { s.versions[0].status = 'in_progress'; },
    s => { s.versions[0].run_attempt = undefined; }, s => { s.versions[0].run_attempt = 2; },
    s => { s.runs.at(-1).status = 'in_progress'; }]) {
    const state = recoveryState(), push = state.runs.at(-1);
    push.conclusion = 'success'; state.runJobs[push.id] = PUSH.jobs;
    change(state); const gh = github(state); await tick(gh);
    assert.equal(reruns(gh).length, 0);
  }
});

test('the watch rechecks a moving tip before requesting recovery', async () => {
  const state = recoveryState(), gh = github(state);
  let reads = 0;
  const run = (cmd, args) => {
    if (args.at(-1).endsWith('/commits/main') && ++reads === 2) state.tip = OLD;
    return gh.run(cmd, args);
  };
  await tick({ run });
  assert.equal(reruns(gh).length, 0);
});

test('readAllTags batches version and revocation tags, and target --no-fetch reads local refs without fetching', t => {
  const s = scratch(t);
  const sha1 = s.commit('first');
  const v1 = cutName(s.cut(sha1));
  const sha2 = s.commit('second');
  const v2 = cutName(s.cut(sha2));
  assert.equal(s.orbit('revoke', v2, '--reason', 'bad').status, 0);
  const tags = readAllTags(s.repo);
  assert.equal(tags.versions.get(v1)?.commit, sha1);
  assert.equal(tags.versions.get(v2)?.commit, sha2);
  assert.equal(tags.revoked.has(v2), true);
  assert.equal(tags.revoked.has(v1), false);
  // Point origin at a nonexistent path: target without --no-fetch fails to fetch, while --no-fetch succeeds using already-fetched refs.
  s.git('remote', 'set-url', 'origin', join(s.repo, 'gone.git'));
  const online = JSON.parse(s.orbit('target', '--json').stdout);
  assert.equal(online.fetched, false);
  const cached = JSON.parse(s.orbit('target', '--no-fetch', '--json').stdout);
  assert.equal(cached.fetched, true);
  assert.equal(cached.version, v1);
  assert.equal(cached.commit, sha1);
  assert.deepEqual(cached.rejected.map(r => r.version), [v2]);
});
