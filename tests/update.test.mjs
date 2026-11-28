// orbit update ends with Morse's state for each project that enables it (EN-MWK1WNFZTTPD): the real `orbit update` as a
// child process on a scratch Orbit with a bare origin, a temporary HOME, a registered project and stub claude.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyUpdateRuntime } from './helpers/update-runtime.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { qualificationsFile, recordQualification } from '../lib/morse/capabilities.mjs';
import { heartbeat, startHost } from '../lib/morse/host.mjs';
import { morseStatus, morseUpdateSteps } from '../lib/status.mjs';
import { JOURNAL, morseDir } from '../lib/morse/store.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FULL = { jobs: [{ name: 'ci-ok', conclusion: 'success' }, { name: 'test-macos-full', conclusion: 'success' }] };
const PUSH = { jobs: [{ name: 'ci-ok', conclusion: 'success' }] };
const INSTALLED = '2.0.0 (Claude Code)';

/** A scratch Orbit (`dev` commits and cuts versions, `machine` is the installed copy) and one registered project. */
function world(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-update-morse-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [home, bin, origin, dev, machine, project] = ['home', 'bin', 'origin.git', 'dev', 'machine', 'project'].map(name => join(dir, name));
  mkdirSync(home); mkdirSync(bin); mkdirSync(project);
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = T\n\temail = t@example.com\n[commit]\n\tgpgsign = false\n[tag]\n\tgpgsign = false\n');
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${machine}"\n# <<< orbit <<<\n`);
  // The plugin refresh and the version check are the only calls that reach claude.
  writeFileSync(join(bin, 'claude'), `#!/bin/sh\n[ "$1" = --version ] && echo '${INSTALLED}'\nexit 0\n`, { mode: 0o755 });
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin`, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
    ORBIT_CLAUDE: join(bin, 'claude'), ORBIT_OSACOMPILE: '/usr/bin/true', ORBIT_DECK_APP: join(home, 'Agent Deck.app'), TERM_PROGRAM: '', XDG_CACHE_HOME: join(home, '.cache') };
  delete env.GITHUB_ACTIONS; delete env.XDG_CONFIG_HOME;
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
  const commit = (message) => {
    run(dev, 'add', '-A');
    run(dev, 'commit', '-q', '--allow-empty', '-m', message);
    run(dev, 'push', '-q', 'origin', 'main');
    return run(dev, 'rev-parse', 'HEAD');
  };
  const cut = (sha) => {
    writeFileSync(join(dir, 'full.json'), JSON.stringify(FULL));
    writeFileSync(join(dir, 'push.json'), JSON.stringify(PUSH));
    const r = spawnExited('node', [join(dev, 'ops/version.mjs'), 'cut', '--commit', sha, '--run-id', '7', '--jobs', join(dir, 'full.json'), '--push-jobs', join(dir, 'push.json')],
      { cwd: dev, env: { ...env, GITHUB_ACTIONS: 'true', ORBIT_HOME: dev, GIT_COMMITTER_DATE: new Date(Date.now() - 3_600_000).toISOString() }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  commit('first');
  run(dir, 'clone', '-q', '--no-hardlinks', origin, machine); hermeticGit(machine, { env }); copyUpdateRuntime(machine);
  // The project Morse runs for, registered as adopted, with Morse enabled at the transfer stage.
  run(dir, 'init', '-q', '-b', 'main', project); hermeticGit(project, { env });
  adoptFixture(project, { chain: false, adapter: false });
  mkdirSync(join(project, 'scripts'));
  writeFileSync(join(project, 'scripts/backlog.sh'), '#!/bin/sh\nprintf "[]\\n"\n', { mode: 0o755 });
  writeFileSync(join(project, '.gitignore'), '.orbit/morse/\n');
  run(project, 'add', '.'); run(project, 'commit', '-qm', 'fixture');
  const configFile = join(project, '.orbit/config.json');
  writeFileSync(configFile, JSON.stringify({ ...JSON.parse(readFileSync(configFile, 'utf8')), morse: { enabled: true, stage: 'answer' } }));
  mkdirSync(join(home, '.config/orbit'), { recursive: true });
  writeFileSync(join(home, '.config/orbit/projects'), `${project}\n`);
  const update = (...args) => spawnExited('bash', [join(machine, 'bin/orbit'), 'update', '--no-hygiene', ...args], { cwd: home, env, encoding: 'utf8', timeout: 120_000 });
  return { dir, home, project, configFile, commit, cut, update, morse: morseDir(project, {}) };
}

/** A process standing in for a running host, ended when the test ends. */
function hostProcess(t) {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 300000)'], { stdio: 'ignore' });
  t.after(() => child.kill('SIGKILL'));
  return child.pid;
}

const morseSteps = (stdout) => stdout.split('\n').filter(l => /^\s+\S+\s+morse\s/.test(l));
const bytes = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

test('orbit update names a Morse host whose process could not be checked', () => {
  const started = '2026-01-01T00:00:00Z', began = Date.parse(started) + 1000;
  const state = { host: { state: 'running', generation: 7, pid: 123, started } };
  const steps = (processAlive, check, moved, host = state.host) => morseUpdateSteps({
    projects: [{ project: 'fixture-project', morse: morseStatus({ state: { host }, processAlive }) }],
    check, moved, began, lapsed: [],
  });
  for (const [check, moved] of [[true, false], [true, true], [false, true]]) {
    const result = steps(null, check, moved);
    assert.equal(result.length, 1);
    assert.equal(result[0].status, 'warn'); assert.equal(result[0].step, 'morse');
    assert.match(result[0].detail, /fixture-project:.*generation 7, pid 123/);
    assert.match(result[0].detail, /process could not be checked/);
    assert.match(result[0].detail, /restart it after the update if it is running/);
    assert.match(result[0].detail, /`orbit morse stop`, then `orbit morse start`/);
    assert.deepEqual(steps(false, check, moved), []);
  }
  assert.deepEqual(steps(null, false, false), []);
  assert.equal(steps(null, false, true, { ...state.host, started: new Date(began + 1000).toISOString() }).length, 1);
  assert.deepEqual(steps(null, true, false, { ...state.host, state: 'stopped' }), []);
  assert.equal(steps(true, true, false)[0].detail,
    'fixture-project: would update under the Morse host (generation 7, pid 123): restart it after the update (orbit morse stop, then orbit morse start)');
  assert.equal(steps(true, false, true)[0].detail,
    'fixture-project: the Morse host (generation 7, pid 123) started before this update and runs the old code: restart it (`orbit morse stop`, then `orbit morse start`)');
  assert.deepEqual(steps(true, false, false), []);
  assert.deepEqual(steps(true, false, true, { ...state.host, started: new Date(began + 1000).toISOString() }), []);
});

test('update reports a stale Morse host and lapsed qualifications', async t => {
  const w = world(t);
  const pid = hostProcess(t);
  const { generation } = startHost(w.morse, { pid, stage: 'answer', identity: null, now: new Date(Date.now() - 7_200_000) });
  // Probed for the client this machine ran before it updated itself; the installed one is newer.
  recordQualification({ harness: 'claude', mode: 'interactive', capability: 'answer', version: '1.0.0 (Claude Code)', evidence: 'fixture', home: w.home });
  w.cut(w.commit('the new version'));
  const journal = bytes(join(w.morse, JOURNAL)), qualifications = bytes(qualificationsFile(w.home));

  await t.test('--check would update under the Morse host even without heartbeat or recorded birth', () => {
    const r = w.update('--check');
    assert.equal(r.status, 3, r.stdout + r.stderr); // The scratch install has no cached version check (manual pull).
    const step = morseSteps(r.stdout)[0];
    assert.match(step, /^\s+warn\s+morse\s/);
    assert.ok(step.includes(`${w.project}: would update under the Morse host (generation ${generation}, pid ${pid}): restart it after the update (orbit morse stop, then orbit morse start)`), step);
    assert.equal(bytes(join(w.morse, JOURNAL)), journal);
  });
  await t.test('a moved checkout names a host with stale progress and the qualification to probe again, last', () => {
    heartbeat(w.morse, { generation, now: new Date(Date.now() - 3_600_000) });
    const beforeUpdate = bytes(join(w.morse, JOURNAL));
    const r = w.update();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /set\s+pull\s+moved /);
    const steps = morseSteps(r.stdout);
    assert.deepEqual(steps.map(l => l.trim().split(/\s+/)[0]), ['warn', 'warn'], r.stdout);
    assert.ok(steps[0].includes(`${w.project}: the Morse host (generation ${generation}, pid ${pid}) started before this update and runs the old code: restart it`), steps[0]);
    assert.match(steps[0], /`orbit morse stop`, then `orbit morse start`/);
    assert.ok(steps[1].includes(`claude interactive answer was qualified for 1.0.0 (Claude Code), not the installed ${INSTALLED}: Morse stops relying on it until \`orbit morse probe claude answer\` qualifies it again`), steps[1]);
    assert.deepEqual(r.stdout.trimEnd().split('\n').slice(-2), steps, 'the Morse steps end the report');
    assert.equal(bytes(join(w.morse, JOURNAL)), beforeUpdate, 'the journal is unchanged');
    assert.equal(bytes(qualificationsFile(w.home)), qualifications, 'the qualifications are unchanged');
    assert.equal(existsSync(join(w.home, '.config/orbit/morse/client-versions')), false, 'no version cache is written');
  });
  await t.test('an update that moves nothing needs no restart; the lapsed qualification still shows', () => {
    const r = w.update();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok\s+pull\s+.* is current/);
    const steps = morseSteps(r.stdout);
    assert.equal(steps.length, 1, r.stdout);
    assert.match(steps[0], /claude interactive answer was qualified for 1\.0\.0/);
  });
  await t.test('an unreadable journal is reported, not taken for a stopped host', () => {
    writeFileSync(join(w.morse, JOURNAL), '{not json\n{"seq":1}\n');
    const r = w.update();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(morseSteps(r.stdout)[0], /project: Morse's state is unavailable \(/);
  });
  await t.test('without morse.enabled update says nothing of Morse', () => {
    const config = JSON.parse(readFileSync(w.configFile, 'utf8'));
    delete config.morse;
    writeFileSync(w.configFile, JSON.stringify(config));
    rmSync(w.morse, { recursive: true, force: true });
    const r = w.update();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(morseSteps(r.stdout), []);
  });
});
