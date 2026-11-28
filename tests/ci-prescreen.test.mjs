// The pull-request pre-screen in .github/workflows/test.yml: the workflow is parsed, and its own step scripts run the
// way the runner runs them, against scratch repositories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { proofFacts, required } from './helpers/proof-fixture.mjs';
import { judge, judgeProof } from '../chain/base-verdict.mjs';
import { PRESCREEN_BUDGET_MS, PRESCREEN_FLOOR, predictedMs } from '../ops/test_affected.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const wf = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
const job = wf.jobs.prescreen;
const selectStep = wf.jobs.scope.steps.find(s => s.id === 'prescreen');
const runStep = job.steps.find(s => s.name === 'selected tests and the floor');
const MAP = 'tests/fixtures/review-coverage.json';
const TIMINGS = 'tests/fixtures/ci-timings.json';

function scratch(t, prefix) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = CI Test\n\temail = ci@example.invalid\n[commit]\n\tgpgsign = false\n');
  const repo = join(dir, 'repo');
  mkdirSync(repo);
  return { dir, env, repo };
}

function bash(script, cwd, env, dir) {
  const file = join(dir, 'step.sh');
  writeFileSync(file, script);
  return spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', file], { cwd, env, encoding: 'utf8' });
}

/** The scope step on the checkout a pull request gets: a two-parent merge of a topic branch onto a main that moved on. */
function select(t, { change = {}, remove = [], map = { 'ops/mapped.mjs': 'tests/mapped.test.mjs' }, durations = { 'tests/mapped.test.mjs': 1000 }, mainChange = 'ops/on-main-only.mjs' } = {}) {
  const { dir, env, repo } = scratch(t, 'orbit-prescreen-');
  const git = (...a) => { const r = spawnExited('git', ['-C', repo, ...a], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const write = (file, text) => { mkdirSync(dirname(join(repo, file)), { recursive: true }); writeFileSync(join(repo, file), text); };
  git('init', '-q', '-b', 'main'); hermeticGit(repo);
  for (const file of ['ops/test_affected.mjs', 'plugin/lib']) cpSync(join(ROOT, file), join(repo, file), { recursive: true });
  for (const file of [...PRESCREEN_FLOOR, 'tests/mapped.test.mjs']) write(file, '');
  write('ops/mapped.mjs', 'base\n');
  write('.github/workflows/test.yml', 'name: test\n');
  if (map) write(MAP, JSON.stringify(map));
  if (durations) write(TIMINGS, JSON.stringify({ duration_ms: durations }));
  git('add', '-A'); git('commit', '-qm', 'base');
  git('switch', '-qc', 'topic');
  for (const [file, text] of Object.entries(change)) write(file, text);
  for (const file of remove) git('rm', '-q', file);
  git('add', '-A'); git('commit', '-qm', 'change', '--allow-empty');
  git('switch', '-q', 'main');
  write(mainChange, 'landed\n');
  git('add', '-A'); git('commit', '-qm', 'main moved');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('merge', '-q', '--no-ff', '-m', 'merge', 'topic');
  const out = join(dir, 'output');
  writeFileSync(out, '');
  const r = bash(selectStep.run, repo, { ...env, GITHUB_OUTPUT: out, BASE_REF: 'main' }, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const outputs = Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map(line => line.split(/=(.*)/s).slice(0, 2)));
  return { fallOpen: outputs.fall_open, tests: outputs.tests ? JSON.parse(outputs.tests) : null, log: r.stderr };
}

test('the floor is the ten named tests, and each exists', () => {
  assert.deepEqual([...PRESCREEN_FLOOR].sort(), ['backlog-cli', 'backlog-lint', 'child-status', 'env-isolation', 'harnesses', 'no-clock-coordination',
    'operator-docs', 'review-inventory', 'scan', 'static-safety'].map(name => `tests/${name}.test.mjs`));
  for (const file of PRESCREEN_FLOOR) assert.ok(existsSync(join(ROOT, file)), file);
});

test('one pre-screen job, on a pull request alone, on one Ubuntu runner, within a bound the budget fits', () => {
  assert.equal(job.if, "github.event_name == 'pull_request' && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.fall_open == 'false'");
  assert.equal(job.needs, 'scope');
  assert.equal(job['runs-on'], 'ubuntu-24.04');
  assert.equal(job['timeout-minutes'], 25);
  assert.ok(PRESCREEN_BUDGET_MS * 1.15 + 64_000 < job['timeout-minutes'] * 60_000, 'a selection at the budget, 15% slow, with the 64 s of setup #1165 measured');
  assert.ok(!job.strategy, 'one runner');
  assert.equal(selectStep.if, "github.event_name == 'pull_request'");
  assert.equal(wf.jobs.scope.outputs.fall_open, '${{ steps.prescreen.outputs.fall_open }}');
  assert.equal(runStep.env.TESTS, '${{ needs.scope.outputs.prescreen_tests }}');
  const setup = name => wf.jobs[name].steps.find(s => s.name === 'install Linux encoder confinement runtime').run;
  assert.equal(setup('prescreen'), setup('test'), 'the tests it selects find the shards\' tools: shellcheck, zsh, ripgrep, bwrap');
});

test('the Linux matrix runs on a push and a merge group, and on a pull request only when selection falls open', () => {
  assert.deepEqual(wf.jobs.test.strategy.matrix.include.map(e => [e.os, e.shard, e.total]),
    [['ubuntu-latest', 1, 3], ['ubuntu-latest', 2, 3], ['ubuntu-latest', 3, 3]]);
  assert.equal(wf.jobs.test.if, "(github.event_name == 'push' || github.event_name == 'merge_group' || (github.event_name == 'pull_request' && needs.scope.outputs.fall_open != 'false')) && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven != 'true'");
  assert.ok('push' in wf.on && 'merge_group' in wf.on);
});

test('a mapped change selects its test, every changed test file and the floor', t => {
  const { fallOpen, tests, log } = select(t, { change: { 'ops/mapped.mjs': 'changed\n', 'tests/new.test.mjs': '' } });
  assert.equal(fallOpen, 'false', log);
  for (const file of [...PRESCREEN_FLOOR, 'tests/mapped.test.mjs', 'tests/new.test.mjs']) assert.ok(tests.includes(file), file);
});

test('a docs change still runs the floor', t => {
  const { fallOpen, tests } = select(t, { change: { 'docs/page.md': 'text\n' } });
  assert.equal(fallOpen, 'false');
  assert.deepEqual(tests, [...PRESCREEN_FLOOR].sort());
});

test('a floor test the pull request removes is not handed to the runner', t => {
  const { fallOpen, tests } = select(t, { remove: ['tests/harnesses.test.mjs'] });
  assert.equal(fallOpen, 'false');
  assert.ok(!tests.includes('tests/harnesses.test.mjs'));
});

test('an unmapped runtime file falls open and names the file; one only main changed does not', t => {
  const { fallOpen, log } = select(t, { change: { 'ops/brand-new.mjs': 'new\n' } });
  assert.equal(fallOpen, 'true');
  assert.match(log, /unmapped ops\/brand-new\.mjs/);
  assert.doesNotMatch(log, /on-main-only/);
});

test('a change to the workflow itself falls open', t => {
  const { fallOpen, log } = select(t, { change: { '.github/workflows/test.yml': 'name: changed\n' } });
  assert.equal(fallOpen, 'true');
  assert.match(log, /changed \.github\/workflows\/test\.yml/);
});

test('a selection the runner cannot finish in its bound falls open, on predicted time and not on its file count', t => {
  const durations = extra => ({ ...Object.fromEntries(PRESCREEN_FLOOR.map(file => [file, 1000])), 'tests/mapped.test.mjs': PRESCREEN_BUDGET_MS - PRESCREEN_FLOOR.length * 1000 + extra });
  const over = select(t, { change: { 'ops/mapped.mjs': 'changed\n' }, durations: durations(1) });
  assert.equal(over.fallOpen, 'true');
  assert.match(over.log, /selected \d+ files, predicted \d+s, over 1200s/);
  const fits = select(t, { change: { 'ops/mapped.mjs': 'changed\n' }, durations: durations(0) });
  assert.equal(fits.fallOpen, 'false', fits.log);
});

test('a file not yet measured counts as the mean, so many new test files fall open', t => {
  assert.equal(predictedMs(['a', 'b', 'new'], { a: 100, b: 300 }), 600);
  const change = Object.fromEntries(Array.from({ length: 49 }, (_, i) => [`tests/many-${i}.test.mjs`, '']));
  const { fallOpen, log } = select(t, { change, durations: { 'tests/mapped.test.mjs': 100_000 } });
  assert.equal(fallOpen, 'true');
  assert.match(log, /over 1200s/);
});

test('absent timings fall open', t => {
  const absent = select(t, { durations: null });
  assert.equal(absent.fallOpen, 'true');
  assert.match(absent.log, /timings absent/);
});

test('on the committed snapshot the floor leaves room in the budget for a selection', () => {
  const { duration_ms: durations } = JSON.parse(readFileSync(join(ROOT, TIMINGS), 'utf8'));
  assert.ok(predictedMs(PRESCREEN_FLOOR, durations) < PRESCREEN_BUDGET_MS / 2);
});

test('a missing map or a selection that fails falls open rather than failing the run', t => {
  const absent = select(t, { map: null });
  assert.equal(absent.fallOpen, 'true');
  assert.match(absent.log, /map absent/);
  const malformed = select(t, { map: ['not a map'] });
  assert.equal(malformed.fallOpen, 'true');
  assert.equal(malformed.tests, null, 'no list travels from a failed selection');
});

test('the pre-screen step passes the list without a shell and carries the runner\'s verdict', t => {
  const { dir, env, repo } = scratch(t, 'orbit-prescreen-run-');
  for (const file of ['tests/helpers/ci-shard.mjs', 'tests/helpers/ci-timings.mjs', 'tests/helpers/backlog-read-audit.mjs', 'tests/fixtures/ci-timings.json',
    'chain/base-verdict.mjs', 'plugin/lib']) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    cpSync(join(ROOT, file), join(repo, file), { recursive: true });
  }
  writeFileSync(join(repo, 'package.json'), '{"type":"module"}\n');
  const pass = "import { test } from 'node:test'; test('passes', () => {});\n";
  writeFileSync(join(repo, 'tests/pass.test.mjs'), pass);
  writeFileSync(join(repo, 'tests/fail.test.mjs'), "import { test } from 'node:test'; test('fails', () => { throw new Error('red'); });\n");
  const named = 'tests/$(touch injected).test.mjs';
  writeFileSync(join(repo, named), pass);
  const run = tests => bash(runStep.run, repo, { ...env, TESTS: tests }, dir);
  const green = run(JSON.stringify(['tests/pass.test.mjs', named]));
  assert.equal(green.status, 0, green.stdout + green.stderr);
  assert.ok(!existsSync(join(repo, 'injected')), 'a file name is never evaluated');
  assert.notEqual(run(JSON.stringify(['tests/pass.test.mjs', 'tests/fail.test.mjs'])).status, 0, 'a failing test fails the job');
  for (const bad of ['', 'not json', '[]']) assert.notEqual(run(bad).status, 0, `TESTS=${JSON.stringify(bad)} fails closed, never a green run of nothing`);
});

test('ci-ok on a pull request accepts the pre-screen or the fall-open matrix, never both and never neither', t => {
  const { dir, env } = scratch(t, 'orbit-prescreen-ci-ok-');
  const step = wf.jobs['ci-ok'].steps[0];
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  writeFileSync(join(dir, 'sleep'), '#!/bin/sh\n', { mode: 0o755 });
  // MACOS_ON_LANDING has no say on a pull request; 'true' keeps the push and merge-group rows below as they read (tests/ci-macos-placement.test.mjs has its values).
  const check = over => bash(step.run, dir, { ...env, PATH: `${dir}:${env.PATH}`, EVENT: 'pull_request', MACOS_ON_LANDING: 'true', SCOPE_RESULT: 'success', BACKLOG_ONLY: 'false', PROVEN: 'false',
    BACKLOG_RESULT: 'skipped', MACOS_FULL_RESULT: 'skipped', ...over }, dir).status;
  const results = ['success', 'failure', 'cancelled', 'skipped'];
  for (const placed of [true, false]) {
    const mac = placed ? 'success' : 'skipped';
    for (const fall of ['false', 'true', '']) for (const prescreen of results) for (const suite of results) for (const macos of results) {
      const pass = macos === mac && (fall === 'false' ? prescreen === 'success' && suite === 'skipped' : prescreen === 'skipped' && suite === 'success');
      assert.equal(check({ MACOS_ON_PR: String(placed), FALL_OPEN: fall, PRESCREEN_RESULT: prescreen, TEST_RESULT: suite, MACOS_RESULT: macos }), pass ? 0 : 1,
        JSON.stringify({ placed, fall, prescreen, suite, macos }));
    }
  }
  const on = { MACOS_ON_PR: 'true', TEST_RESULT: 'skipped', MACOS_RESULT: 'skipped', BACKLOG_ONLY: 'true', BACKLOG_RESULT: 'success' };
  assert.equal(check({ ...on, FALL_OPEN: 'false', PRESCREEN_RESULT: 'skipped' }), 0, 'the backlog lane alone carries a backlog-only pull request');
  assert.equal(check({ ...on, FALL_OPEN: 'false', PRESCREEN_RESULT: 'success' }), 1, 'an unexpected pre-screen on that lane fails');
  for (const event of ['push', 'merge_group']) {
    const full = { MACOS_ON_PR: 'true', EVENT: event, FALL_OPEN: '', TEST_RESULT: 'success', MACOS_RESULT: 'success' };
    assert.equal(check({ ...full, PRESCREEN_RESULT: 'skipped' }), 0, event);
    assert.equal(check({ ...full, FALL_OPEN: 'false', TEST_RESULT: 'skipped', PRESCREEN_RESULT: 'success' }), 1, `${event}: the full matrix stays required`);
  }
});

test('a pre-screened pull request is not full-suite evidence, so main runs the matrix; a fall-open run still is', () => {
  const prescreened = proofFacts();
  const [page] = prescreened.jobPages;
  page.jobs = page.jobs.filter(j => !j.name.startsWith('test (')).concat({ ...page.jobs[0], id: 77, name: 'prescreen' });
  const refused = judgeProof(prescreened);
  assert.equal(refused.proven, false);
  assert.match(refused.reason, /test \(ubuntu-latest, 1\): missing execution/);

  const open = proofFacts();
  open.jobPages[0].jobs.push({ ...open.jobPages[0].jobs[0], id: 78, name: 'prescreen', conclusion: 'skipped' });
  assert.equal(judgeProof(open).proven, true, 'the skipped pre-screen of a fall-open run changes nothing');

  const run = { id: 55, status: 'completed', conclusion: 'success', event: 'push', jobs: ['ci-ok', 'prescreen', 'test-macos'] };
  assert.equal(judge({ reuse: { enabled: false, state: 'disabled' }, chain: [{ sha: 'a'.repeat(40), runs: [run] }] }).status, 'unknown', 'a green aggregate over the pre-screen is no green base');
  run.jobs = ['ci-ok', ...required];
  assert.equal(judge({ reuse: { enabled: false, state: 'disabled' }, chain: [{ sha: 'a'.repeat(40), runs: [run] }] }).status, 'green');
});
