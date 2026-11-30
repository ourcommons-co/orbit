// orbit update and the green-base gate read version tags (T-MW4MLK1JAY23): the pure rule over hand-built facts, then the
// real code as child processes on a scratch Orbit with a bare origin, a temporary HOME and stub claude and gh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyUpdateRuntime } from './helpers/update-runtime.mjs';
import { judgeAfterTag } from '../chain/base-verdict.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FULL = {
  jobs: [
    { name: 'ci-ok', conclusion: 'success' },
    { name: 'test-macos-full (1)', conclusion: 'success' },
    { name: 'test-macos-full (2)', conclusion: 'success' },
    { name: 'test-macos-full (3)', conclusion: 'success' },
  ],
};
const PUSH = { jobs: [{ name: 'ci-ok', conclusion: 'success' }] };
const HOURS_AGO = hours => new Date(Date.now() - hours * 3_600_000).toISOString();

/** A scratch Orbit: `dev` makes commits and CI's tags, `machine` is the installed copy, HOME and stubs are temporary. */
function world(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-update-tags-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [home, bin, origin, dev, machine] = ['home', 'bin', 'origin.git', 'dev', 'machine'].map(name => join(dir, name));
  mkdirSync(home); mkdirSync(bin);
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = T\n\temail = t@example.com\n[commit]\n\tgpgsign = false\n[tag]\n\tgpgsign = false\n');
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${machine}"\n# <<< orbit <<<\n`);
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin`, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
    ORBIT_CLAUDE: join(bin, 'claude'), ORBIT_OSACOMPILE: '/usr/bin/true', ORBIT_DECK_APP: join(home, 'Agent Deck.app'), TERM_PROGRAM: '', XDG_CACHE_HOME: join(home, '.cache') };
  delete env.GITHUB_ACTIONS;
  const run = (cwd, ...args) => {
    const r = spawnExited('git', ['-C', cwd, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  run(dir, 'init', '-q', '--bare', '-b', 'main', origin); hermeticGit(origin, { env });
  run(dir, 'clone', '-q', '--no-hardlinks', origin, dev); hermeticGit(dev, { env });
  for (const file of ['ops/version.mjs', 'lib/versions.mjs', 'ops/agent-deck.applescript']) {
    mkdirSync(dirname(join(dev, file)), { recursive: true });
    cpSync(join(ROOT, file), join(dev, file));
  }
  run(dev, 'switch', '-qc', 'main');
  const commit = (message = 'change') => {
    run(dev, 'add', '-A');
    run(dev, 'commit', '-q', '--allow-empty', '-m', message);
    run(dev, 'push', '-q', 'origin', 'main');
    return run(dev, 'rev-parse', 'HEAD');
  };
  /** CI's cut on this commit, its tag dated this many hours ago. */
  const cut = (sha, hours = 2, jobs = FULL) => {
    writeFileSync(join(dir, 'full.json'), JSON.stringify(jobs));
    writeFileSync(join(dir, 'push.json'), JSON.stringify(PUSH));
    const r = spawnExited('node', [join(dev, 'ops/version.mjs'), 'cut', '--commit', sha, '--run-id', '7', '--jobs', join(dir, 'full.json'), '--push-jobs', join(dir, 'push.json')],
      { cwd: dev, env: { ...env, GITHUB_ACTIONS: 'true', ORBIT_HOME: dev, GIT_COMMITTER_DATE: HOURS_AGO(hours) }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const name = r.stdout.match(/^cut (\S+) on /)?.[1];
    assert.ok(name, r.stdout);
    return name;
  };
  const tryCut = (sha, jobs = FULL) => {
    writeFileSync(join(dir, 'full.json'), JSON.stringify(jobs));
    writeFileSync(join(dir, 'push.json'), JSON.stringify(PUSH));
    return spawnExited('node', [join(dev, 'ops/version.mjs'), 'cut', '--commit', sha, '--run-id', '7', '--jobs', join(dir, 'full.json'), '--push-jobs', join(dir, 'push.json')],
      { cwd: dev, env: { ...env, GITHUB_ACTIONS: 'true', ORBIT_HOME: dev }, encoding: 'utf8' });
  };
  const installMachine = () => { run(dir, 'clone', '-q', '--no-hardlinks', origin, machine); hermeticGit(machine, { env }); copyUpdateRuntime(machine); };
  /** update() from this checkout, run as a child on the scratch copy, as bin/orbit's lifecycle runs it. */
  const update = (...flags) => spawnExited(process.execPath, ['--input-type=module', '-e', `
    const { update, report } = await import(${JSON.stringify(join(ROOT, 'lib/adopt.mjs'))});
    const to = ${JSON.stringify(flags.includes('--to') ? flags[flags.indexOf('--to') + 1] : null)} ?? undefined;
    const { text, code } = report(update({ check: ${flags.includes('--check')}, to, hygiene: false, home: ${JSON.stringify(home)}, orbit: ${JSON.stringify(machine)} }));
    console.log(text); process.exitCode = code;`], { cwd: home, env, encoding: 'utf8' });
  const updateCLI = (...flags) => spawnExited('bash', [join(machine, 'bin/orbit'), 'update', '--no-hygiene', ...flags], { cwd: home, env, encoding: 'utf8' });
  const refreshCache = () => {
    const r = spawnExited(process.execPath, [join(ROOT, 'plugin/lib/installed.mjs'), 'behind'], { cwd: home, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const head = () => run(machine, 'rev-parse', 'HEAD');
  return { dir, env, dev, machine, bin, origin, run, commit, cut, tryCut, installMachine, update, updateCLI, refreshCache, head };
}

test('version cut requires all three sharded test-macos-full jobs to pass and refuses partial shard lists', t => {
  const w = world(t);
  const sha = w.commit('sharded full macOS test');
  const missingShard = w.tryCut(sha, { jobs: FULL.jobs.filter(j => j.name !== 'test-macos-full (3)') });
  assert.equal(missingShard.status, 0, missingShard.stderr);
  assert.match(missingShard.stdout, /no version for .*did not run all 3 shards/);
  const version = w.cut(sha, 0, FULL);
  assert.match(version, /^\d{4}\.\d{2}\.\d{2}-\d+$/);
});

test('update moves to the newest eligible version, one tagged seconds ago, and says so, never past it to main\'s head', t => {
  const w = world(t);
  w.commit('first');
  w.installMachine();
  const older = w.commit('older version'); w.cut(older, 5);
  const target = w.commit('the target');
  const version = w.cut(target, 0);
  w.commit('no version yet');
  const r = w.update();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`set\\s+pull\\s+moved .*machine to version ${version}: `));
  assert.equal(w.head(), target);
  assert.equal(w.run(w.machine, 'status', '--porcelain', '--untracked-files=no'), '');
  assert.match(w.update().stdout, new RegExp(`ok\\s+pull\\s+.*machine is current at version ${version}`), 'a second update has nothing to do');
});

test('update skips a revoked version for the eligible one before it', t => {
  const w = world(t);
  w.commit('first');
  w.installMachine();
  const good = w.commit('good');
  const kept = w.cut(good);
  const bad = w.cut(w.commit('bad'));
  w.run(w.dev, 'tag', '-a', '-m', 'Revoked', `revoked/${bad}`, `refs/tags/${bad}^{commit}`);
  w.run(w.dev, 'push', '-q', 'origin', `refs/tags/revoked/${bad}`);
  assert.match(w.update().stdout, new RegExp(`to version ${kept}: `));
  assert.equal(w.head(), good);
});

test('with no eligible version update stays put, says why and finishes its other steps', t => {
  const w = world(t);
  const first = w.commit('first');
  w.installMachine();
  w.commit('no version');
  const none = w.update();
  assert.equal(none.status, 0, none.stdout + none.stderr);
  assert.match(none.stdout, /note\s+pull\s+.*machine stays at \w+: no eligible version: origin has no version yet/);
  assert.match(none.stdout, /codex-agents/, 'the update went on');
  assert.equal(w.head(), first);
  const fresh = w.commit('just tagged');
  const version = w.cut(fresh, 0);
  assert.match(w.update().stdout, new RegExp(`to version ${version}: `), 'tagged seconds ago is eligible at once');
  assert.equal(w.head(), fresh);
});

test('update reports an origin it cannot read and stops, moving nothing', t => {
  const w = world(t);
  const first = w.commit('first');
  w.installMachine();
  w.cut(w.commit('a version'));
  w.run(w.machine, 'remote', 'set-url', 'origin', join(w.dir, 'gone.git'));
  const r = w.update();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /FAIL\s+pull\s+.*machine stays at \w+: cannot read origin/);
  assert.equal(w.head(), first);
});

test('a copy past the newest eligible version stays where it is: update never moves back', t => {
  const w = world(t);
  const version = w.cut(w.commit('a version'));
  const tip = w.commit('past it');
  w.installMachine();
  const r = w.update();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`ok\\s+pull\\s+.*already past version ${version}`));
  assert.equal(w.head(), tip);
  assert.equal(w.refreshCache().split(' ').slice(0, 2).join(' '), '0 0', 'past its target is neither behind nor local work');
});

test('update.follow main opts out: update goes to main\'s head with no version at all', t => {
  const w = world(t);
  mkdirSync(join(w.dev, '.orbit'));
  writeFileSync(join(w.dev, '.orbit/config.json'), JSON.stringify({ update: { follow: 'main' } }));
  w.commit('first');
  w.installMachine();
  const tip = w.commit('head');
  w.refreshCache();
  assert.match(w.update('--check').stdout, /would\s+pull\s+.*1 commit\(s\) behind origin\/main/);
  assert.match(w.update().stdout, /set\s+pull\s+pulled /);
  assert.equal(w.head(), tip);
});

test('--check prints the target from the cached check and changes nothing; the notice counts commits to the target, not to main', t => {
  const w = world(t);
  const first = w.commit('first');
  w.installMachine();
  const cold = w.update('--check');
  assert.match(cold.stdout, /manual\s+pull\s+Orbit update status unknown/);
  const version = w.cut(w.commit('the target'));
  w.commit('past the target');
  assert.equal(w.refreshCache().split(' ').slice(0, 2).join(' '), '1 0', 'one commit to the version, though main is two ahead');
  const r = w.update('--check');
  assert.equal(r.status, 2, r.stdout);
  assert.match(r.stdout, new RegExp(`would\\s+pull\\s+.*machine is 1 commit\\(s\\) behind version ${version}, the newest eligible`));
  assert.equal(w.head(), first);
  assert.equal(w.update().status, 0);
  assert.match(w.update('--check').stdout, new RegExp(`ok\\s+pull\\s+up to date with version ${version}`), 'the move cleared the notice');
});

test('--check says why when nothing is eligible, and origin\'s newest is named', t => {
  const w = world(t);
  w.commit('first');
  w.installMachine();
  const bad = w.cut(w.commit('bad'), 0);
  w.run(w.dev, 'tag', '-a', '-m', 'Revoked', `revoked/${bad}`, `refs/tags/${bad}^{commit}`);
  w.run(w.dev, 'push', '-q', 'origin', `refs/tags/revoked/${bad}`);
  assert.equal(w.refreshCache().split(' ')[0], '0');
  assert.match(w.update('--check').stdout, new RegExp(`note\\s+pull\\s+no eligible version: the newest, ${bad}, is not eligible: revoked`));
});

test('update --to moves back to an older eligible version, says it went backwards, and the next update moves forward', t => {
  const w = world(t);
  w.commit('first');
  const old = w.commit('old'); const oldVersion = w.cut(old, 3);
  const mid = w.commit('mid'); w.cut(mid, 2);
  const tip = w.commit('tip'); const tipVersion = w.cut(tip, 0);
  w.installMachine();
  assert.equal(w.head(), tip);
  const back = w.update('--to', oldVersion);
  assert.equal(back.status, 0, back.stdout + back.stderr);
  assert.match(back.stdout, new RegExp(`set\\s+pull\\s+moved .*machine BACK to version ${oldVersion}, older than the one it ran: `));
  assert.match(back.stdout, /the next orbit update moves forward again/);
  assert.match(back.stdout, /plugin/, 'the plugin refresh still runs');
  assert.equal(w.head(), old);
  assert.equal(w.run(w.machine, 'status', '--porcelain', '--untracked-files=no'), '');
  assert.match(w.update('--to', oldVersion).stdout, new RegExp(`ok\\s+pull\\s+.*machine is at version ${oldVersion} already`));
  assert.match(w.update().stdout, new RegExp(`set\\s+pull\\s+moved .*machine to version ${tipVersion}: `), 'a plain update goes forward again');
  assert.equal(w.head(), tip);
});

test('update --to refuses a revoked, reverted, unknown or malformed version, with the reason, and changes nothing', t => {
  const w = world(t);
  w.commit('first');
  writeFileSync(join(w.dev, 'feature.txt'), 'x\n');
  const reverted = w.cut(w.commit('a feature'), 3);
  const revoked = w.cut(w.commit('revoked one'), 2);
  w.run(w.dev, 'tag', '-a', '-m', 'Revoked', `revoked/${revoked}`, `refs/tags/${revoked}^{commit}`);
  w.run(w.dev, 'push', '-q', 'origin', `refs/tags/revoked/${revoked}`);
  w.run(w.dev, 'revert', '--no-edit', `refs/tags/${reverted}^{commit}`);
  w.run(w.dev, 'push', '-q', 'origin', 'main');
  const tip = w.run(w.dev, 'rev-parse', 'HEAD');
  w.installMachine();
  for (const [version, reason] of [[revoked, /revoked/], [reverted, /reverted/], ['2020.01.01-1', /no such version on origin/], ['latest', /not a version name/]]) {
    const r = w.update('--to', version);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+pull\s+.*machine stays at \w+: /, version);
    assert.match(r.stdout, reason, version);
    assert.doesNotMatch(r.stdout, /plugin|codex-agents/, 'a refused move runs no other step');
    assert.equal(w.head(), tip, version);
  }
});

test('a config that still sets update.soak updates as usual, with a note that the key is retired', t => {
  const w = world(t);
  mkdirSync(join(w.dev, '.orbit'));
  writeFileSync(join(w.dev, '.orbit/config.json'), JSON.stringify({ update: { soak: '2d' } }));
  w.commit('first');
  w.installMachine();
  const fresh = w.commit('fresh'); const version = w.cut(fresh, 0);
  const r = w.update();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`to version ${version}: `));
  assert.match(r.stdout, /note\s+config\s+update\.soak is retired and ignored/);
  assert.equal(r.stdout.match(/update\.soak is retired/g).length, 1, 'said once');
  assert.equal(w.head(), fresh);
  assert.doesNotMatch(world(t).update().stdout, /update\.soak/, 'no note without the key');
});

test('the cached check names the previous eligible version, the one ROLL BACK moves to', t => {
  const w = world(t);
  w.commit('first');
  const old = w.cut(w.commit('old'), 3);
  const revoked = w.cut(w.commit('revoked'), 2);
  w.run(w.dev, 'tag', '-a', '-m', 'Revoked', `revoked/${revoked}`, `refs/tags/${revoked}^{commit}`);
  w.run(w.dev, 'push', '-q', 'origin', `refs/tags/revoked/${revoked}`);
  w.cut(w.commit('current'), 0);
  w.installMachine();
  assert.equal(w.refreshCache().split(' ')[3], old, 'skipping the revoked one');
  w.update('--to', old);
  assert.equal(w.refreshCache().split(' ')[3], '-', 'nothing eligible before the oldest');
});

test('orbit version target prints the version and commit, and exits 1 saying why when there is none', t => {
  const w = world(t);
  const target = (...flags) => spawnExited(process.execPath, [join(w.dev, 'ops/version.mjs'), 'target', ...flags], { cwd: w.dev, env: { ...w.env, ORBIT_HOME: w.dev }, encoding: 'utf8' });
  const sha = w.commit('first');
  const none = target();
  assert.equal(none.status, 1);
  assert.equal(none.stdout, 'no eligible version: origin has no version yet\n');
  const version = w.cut(sha);
  const found = target();
  assert.equal(found.status, 0, found.stderr);
  assert.equal(found.stdout, `${version} ${sha}\n`);
  assert.deepEqual(JSON.parse(target('--json').stdout), { fetched: true, version, commit: sha, rejected: [], why: null, previous: null });
  const next = w.commit('second'); const newer = w.cut(next);
  assert.equal(JSON.parse(target('--json').stdout).previous, version, 'the newest eligible version before HEAD');
  assert.equal(target().stdout, `${newer} ${next}\n`);
});

test('the config check takes update.follow as tags or main only, and still accepts the retired update.soak', () => {
  const config = update => ({ orbit: 1, name: 'x', branches: { base: 'main', protected: ['main'] }, update });
  assert.deepEqual(validate(config({ follow: 'main' })), []);
  assert.deepEqual(validate(config({ follow: 'tags', soak: '2h' })), []);
  assert.match(validate(config({ follow: 'head' })).join('\n'), /update\.follow/);
});

// The gate's rule. v is judge()'s red; commits are main's after the version, newest first.
const TIP = 'a'.repeat(40), EARLIER = 'b'.repeat(40);
const red = { status: 'red', via: 'run', sha: TIP, run: 9, detail: 'run 9 concluded failure' };
const row = (sha, conclusion, attempt = 1) => ({ sha, run: { id: sha === TIP ? 9 : 8, conclusion, attempt } });
const after = (...commits) => ({ version: '2026.11.04-3', commit: 'c'.repeat(40), commits });

test('a red tip after an eligible version, not yet judged, reads green through the version and names both', () => {
  const v = judgeAfterTag(red, after(row(TIP, 'failure'), row(EARLIER, 'success')));
  assert.equal(v.status, 'green');
  assert.equal(v.via, 'tag');
  assert.equal(v.sha, TIP);
  assert.match(v.detail, /version 2026\.11\.04-3 is the last eligible, and main's only red since is run 9 on a+, not yet judged/);
});

test('a red a re-run failed again is judged, and stands', () => {
  const v = judgeAfterTag(red, after(row(TIP, 'failure', 2)));
  assert.equal(v.status, 'red');
  assert.match(v.detail, /run 9 failed attempt 2, so the red is judged/);
});

test('a second red commit since the version is judged, and stands', () => {
  const v = judgeAfterTag(red, after(row(TIP, 'failure'), row(EARLIER, 'timed_out')));
  assert.equal(v.status, 'red');
  assert.match(v.detail, /2 commits are red since version 2026\.11\.04-3/);
});

test('a red stands with no version, a read that failed, a tip the facts do not start at, or no red run behind it', () => {
  for (const facts of [null, { version: null }, { error: 'gh failed' }, after(), after(row(EARLIER, 'failure')), after(row(TIP, 'success'))])
    assert.deepEqual(judgeAfterTag(red, facts), red, JSON.stringify(facts));
  const unreadable = judgeAfterTag(red, after({ sha: TIP, run: { id: 9, conclusion: 'failure', attempt: 'one' } }));
  assert.equal(unreadable.status, 'red', 'an attempt that is no number is no first attempt');
});

test('only a red is ever read through a version', () => {
  for (const status of ['green', 'pending', 'unknown']) {
    const v = { status, sha: TIP, detail: 'x' };
    assert.deepEqual(judgeAfterTag(v, after(row(TIP, 'failure'))), v);
  }
});

/** A stub gh answering from a file: runs by commit, jobs by run. Any other read answers as an empty listing. */
function stubGh(w, byCommit) {
  const facts = join(w.dir, 'gh.json');
  writeFileSync(facts, JSON.stringify(byCommit));
  writeFileSync(join(w.bin, 'gh'), `#!${process.execPath}
const { readFileSync } = require('node:fs');
const args = process.argv.slice(2), facts = JSON.parse(readFileSync(${JSON.stringify(facts)}, 'utf8'));
const runs = Object.entries(facts).flatMap(([sha, list]) => list.map(r => ({ ...r, headSha: sha })));
if (args[0] === 'repo') { console.log('o/r'); process.exit(0); }
if (args[0] === 'run') { console.log(JSON.stringify(facts[args[args.indexOf('--commit') + 1]] ?? [])); process.exit(0); }
const match = args[1]?.match(/actions\\/runs\\/(\\d+)(\\/jobs)?/);
const run = match && runs.find(r => r.databaseId === Number(match[1]));
if (run && match[2]) console.log(JSON.stringify({ total_count: 0, jobs: [] }));
else if (run) console.log(JSON.stringify({ id: run.databaseId, head_sha: run.headSha, event: run.event, status: run.status, conclusion: run.conclusion, run_attempt: run.attempt, updated_at: '2026-11-04T10:00:00Z' }));
else console.log(JSON.stringify({ total_count: 0, workflow_runs: [] }));
`, { mode: 0o755 });
}
const redRun = (id, attempt = 1) => ({ databaseId: id, name: 'test', workflowName: 'test', status: 'completed', conclusion: 'failure', createdAt: '2026-11-04T10:00:00Z', event: 'push', attempt });

function baseVerdict(w) {
  const r = spawnExited(process.execPath, [join(ROOT, 'chain/base-verdict.mjs'), '--base', 'main', '--main', w.dev, '--json'], { cwd: w.dev, env: w.env, encoding: 'utf8' });
  return { code: r.status, verdict: JSON.parse(r.stdout) };
}

test('the green-base gate accepts main through a green version when the tip alone is red and not yet judged', t => {
  const w = world(t);
  const version = w.cut(w.commit('a version'));
  const tip = w.commit('red on main');
  stubGh(w, { [tip]: [redRun(41)] });
  const { code, verdict } = baseVerdict(w);
  assert.equal(code, 0, JSON.stringify(verdict));
  assert.equal(verdict.status, 'green');
  assert.equal(verdict.via, 'tag');
  assert.equal(verdict.version, version);
});

test('the green-base gate stops on red with no eligible version, a revoked one, a judged red or a failed read', t => {
  const w = world(t);
  const sha = w.commit('first');
  const tip = w.commit('red on main');
  stubGh(w, { [tip]: [redRun(41)] });
  assert.equal(baseVerdict(w).code, 1, 'no version at all');
  const version = w.cut(sha);
  assert.equal(baseVerdict(w).code, 0);
  stubGh(w, { [tip]: [redRun(41, 2)] });
  assert.match(baseVerdict(w).verdict.detail, /so the red is judged/);
  stubGh(w, { [tip]: [redRun(41)] });
  const gone = `refs/tags/revoked/${version}`;
  w.run(w.dev, 'tag', '-a', '-m', 'Revoked', `revoked/${version}`, `refs/tags/${version}^{commit}`);
  w.run(w.dev, 'push', '-q', 'origin', gone);
  const revoked = baseVerdict(w);
  assert.equal(revoked.code, 1);
  assert.equal(revoked.verdict.status, 'red');
  w.run(w.dev, 'push', '-q', 'origin', `:${gone}`);
  w.run(w.dev, 'tag', '-d', `revoked/${version}`);
  assert.equal(baseVerdict(w).code, 0, 'the fixture is back to green');
  w.run(w.dev, 'remote', 'set-url', 'origin', join(w.dir, 'gone.git'));
  assert.equal(baseVerdict(w).verdict.status, 'unknown', 'no fetch, no verdict');
});


test('the journaled update CLI accepts an exact version and refuses ambiguous or malformed targets before activation', t => {
  const w = world(t);
  w.commit('first'); w.installMachine();
  const target = w.commit('requested version'), version = w.cut(target);
  w.commit('unselected head');
  const r = w.updateCLI('--to', version);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(w.head(), target);
  assert.match(r.stdout, /ok\s+health/);
  for (const flags of [['--to'], ['--to', 'invalid'], ['--to', version, '--rollback']]) {
    const refused = w.updateCLI(...flags);
    assert.equal(refused.status, 1, refused.stdout + refused.stderr);
    assert.doesNotMatch(refused.stdout, /plugin|codex-agents|restored/);
    assert.equal(w.head(), target);
  }
});

test('installedBehind on a tags-following main checkout shares a single git fetch with ops/version.mjs target', t => {
  const w = world(t);
  w.commit('first');
  w.installMachine();
  const sha = w.commit('tagged');
  w.cut(sha);
  const trace = join(w.dir, 'git-trace');
  const r = spawnExited(process.execPath, [join(ROOT, 'plugin/lib/installed.mjs'), 'behind'], {
    cwd: w.dev,
    env: { ...w.env, GIT_TRACE: trace },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^1 0 /);
  const fetches = (readFileSync(trace, 'utf8').match(/built-in: git fetch /g) || []).length;
  assert.equal(fetches, 1, `expected 1 shared git fetch, got ${fetches}`);
});
