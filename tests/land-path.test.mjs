// The landing path behind landing.authority (ops/land_path.mjs, docs/LAND.md): the red-batch decisions over hand-built
// inputs, then `orbit land` as a child process on a scratch repository with a bare origin. Git, the pushes and the oracle's
// reruns are real; only `gh` is a stand-in (tests/fixtures/land/gh-land-stub.mjs).
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { project } from './helpers/backlog-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { gitIn, pinOf, spendingGovernor, triage } from '../ops/land.mjs';
import { bisect, failingFiles, isRepeatRed, landTick, readRed, redAction, redBaseVerdict, rerunFiles, WATCH_PULLS_EVERY } from '../ops/land_path.mjs';
import { billingMonth } from '../ops/tokens.mjs';
import { configNotes, validate } from '../plugin/lib/config.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LAND = join(ROOT, 'ops', 'land.mjs');
const STUB = join(ROOT, 'tests', 'fixtures', 'land', 'gh-land-stub.mjs');
const GREEN = [{ name: 'ci-ok', status: 'COMPLETED', conclusion: 'SUCCESS' }];
const OLD = new Date(Date.now() - 30 * 60_000).toISOString();
const PASS = "import test from 'node:test';\ntest('passes', () => {});\n";
const FAIL = "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fails', () => assert.fail('no'));\n";
const LINUX = 'test (ubuntu-latest, 1)', MACOS = 'test-macos-subset';

/** A failed step's log, as `gh run view --log-failed` prints a TAP run on a runner. */
const tapLog = (job, files) => files.flatMap((f) => [`${job}\tRun\t2026-11-08T00:00:00.0000000Z not ok 1 - ${f}`, `${job}\tRun\t2026-11-08T00:00:00.0000000Z   location: '/home/runner/work/orbit/orbit/${f}:1:1'`]).join('\n');
const failedJobs = (job) => [{ name: job, conclusion: 'failure', steps: [{ name: 'Run' }] }, { name: 'ci-ok', conclusion: 'failure', steps: [{ name: 'verdict' }] }];

// ── the decisions ──

test('failingFiles reads TAP and spec failures, cuts the runner path and ignores a passing test or a name that only says not ok', () => {
  const log = [
    "j\ts\t2026-11-08T00:00:00.0000000Z ok 1 - says not ok 1 in its name", "j\ts\t2026-11-08T00:00:00.0000000Z   location: '/home/runner/work/o/o/tests/fine.test.mjs:1:1'",
    "j\ts\t2026-11-08T00:00:00.0000000Z     not ok 2 - nested", "j\ts\t2026-11-08T00:00:00.0000000Z       location: 'file:///Users/runner/work/o/o/tests/red.test.mjs:9:3'",
    'k\ts\t2026-11-08T00:00:00.0000000Z test at tests/spec.test.mjs:4:1',
    'k\ts\t2026-11-08T00:00:00.0000000Z test at /somewhere/else.test.mjs:4:1',
  ].join('\n');
  assert.deepEqual(Object.fromEntries(failingFiles(log)), { j: ['tests/red.test.mjs'], k: ['tests/spec.test.mjs'] });
});

test('readRed leaves the verdict job out, says incomplete when a failed job names no file, and notices a job no runner took', () => {
  assert.deepEqual(readRed(failedJobs(LINUX), tapLog(LINUX, ['a.test.mjs'])), { neverRan: false, setup: false, incomplete: false, macosOnly: false, files: ['a.test.mjs'], steps: [{ job: LINUX, step: null, setup: false, named: true }] });
  assert.equal(readRed(failedJobs(LINUX), '').incomplete, true);
  assert.equal(readRed([{ name: 'ci-ok', conclusion: 'failure', steps: [{}] }], '').incomplete, true);
  assert.equal(readRed([{ name: LINUX, conclusion: 'cancelled', steps: [] }], '').neverRan, true);
  assert.equal(readRed(failedJobs(MACOS), tapLog(MACOS, ['a.test.mjs'])).macosOnly, true);
  const both = [...failedJobs(MACOS), { name: LINUX, conclusion: 'failure', steps: [{}] }];
  assert.equal(readRed(both, `${tapLog(MACOS, ['a'])}\n${tapLog(LINUX, ['a'])}`).macosOnly, false);
});

// Run b-f8cec9258a01's shape (2026-11-10): GitHub moved ubuntu-latest, and every shard failed at the runtime install,
// before any test ran. Steps after the failed one are skipped; the job's own teardown still runs.
const SHARDS = ['test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)'];
const SETUP = 'install Linux encoder confinement runtime', SUITE = 'Ubuntu functional shard';
const SHARD_STEPS = ['Set up job', 'Run actions/checkout@v4', 'Run actions/setup-node@v4', 'npm ci', SETUP, 'token pane performance (isolated 500 ms budget)', SUITE, 'acceptance evidence', 'Complete job'];
const shardJob = (name, failedAt = null) => {
  const at = SHARD_STEPS.indexOf(failedAt);
  const conclusion = (step, i) => (!failedAt || i < at || step === 'Complete job' ? 'success' : i === at ? 'failure' : 'skipped');
  return { name, conclusion: failedAt ? 'failure' : 'success', steps: SHARD_STEPS.map((step, i) => ({ name: step, number: i + 1, status: 'completed', conclusion: conclusion(step, i) })) };
};
const VERDICT = { name: 'ci-ok', conclusion: 'failure', steps: [{ name: 'require the selected CI path to succeed', number: 1, status: 'completed', conclusion: 'failure' }] };
const setupLog = (jobs) => jobs.flatMap((j) => [`${j}\t${SETUP}\t2026-11-10T14:02:11.0000000Z E: Unable to locate package apparmor-profiles`, `${j}\t${SETUP}\t2026-11-10T14:02:11.0000000Z ##[error]Process completed with exit code 100.`]).join('\n');
const SETUP_HOLD = `setup: ${SHARDS[0]}: ${SETUP} (and 2 more jobs)`;
const UNCLASSIFIED = `unclassified: ${SHARDS[0]}: ${SUITE}`;
/** A run whose test step ran and named no file: held at once, unclassified, with the step named. */
const silentRed = (p, batch, databaseId = 700) => p.run(`land/${batch.batch}`, { databaseId, headSha: batch.tip_sha, conclusion: 'failure', jobs: [shardJob(SHARDS[0], SUITE), VERDICT], log: `${SHARDS[0]}\t${SUITE}\t2026-11-10T14:02:11.0000000Z Killed` });

test('readRed names each failed job\'s first failed step, and reads setup only when every failed job stopped before its tests', () => {
  const step = (job, at, setup, named) => ({ job, step: at, setup, named });
  // A setup failure in one shard, the others green: still setup.
  const one = readRed([shardJob(SHARDS[0], SETUP), shardJob(SHARDS[1]), shardJob(SHARDS[2]), VERDICT], setupLog([SHARDS[0]]));
  assert.deepEqual(one, { neverRan: false, setup: true, incomplete: true, macosOnly: false, files: [], steps: [step(SHARDS[0], SETUP, true, false)] });
  // A test failure with a named file: judged on the file.
  const named = readRed([shardJob(SHARDS[1], SUITE), VERDICT], tapLog(SHARDS[1], ['tests/a.test.mjs']));
  assert.deepEqual(named, { neverRan: false, setup: false, incomplete: false, macosOnly: false, files: ['tests/a.test.mjs'], steps: [step(SHARDS[1], SUITE, false, true)] });
  // The test step ran and named nothing: unclassified, and the step is carried.
  const silent = readRed([shardJob(SHARDS[1], SUITE), VERDICT], `${SHARDS[1]}\t${SUITE}\t2026-11-10T14:02:11.0000000Z Killed`);
  assert.deepEqual([silent.setup, silent.incomplete, silent.steps], [false, true, [step(SHARDS[1], SUITE, false, false)]]);
  assert.deepEqual(redAction({ red: silent, gate: audit }), { do: 'hold', reason: `unclassified: ${SHARDS[1]}: ${SUITE}` });
  // A step after the tests (the evidence audit) is not setup.
  assert.equal(readRed([shardJob(SHARDS[0], 'acceptance evidence'), VERDICT], '').setup, false);
  // A job with no steps: no runner took it, as before, and it is not setup.
  const none = readRed([{ name: SHARDS[0], conclusion: 'failure', steps: [] }, VERDICT], '');
  assert.deepEqual([none.neverRan, none.setup], [true, false]);
  // A job with no step that runs tests has no setup class.
  assert.equal(readRed([{ name: 'lint', conclusion: 'failure', steps: [{ name: 'npm ci', number: 1, conclusion: 'success' }, { name: 'eslint', number: 2, conclusion: 'failure' }] }], '').setup, false);
});

test('a setup failure in one shard beside a test failure in another is judged on the test failure, and a red base stays paused', () => {
  const mixed = readRed([shardJob(SHARDS[0], SETUP), shardJob(SHARDS[1], SUITE), shardJob(SHARDS[2]), VERDICT], `${setupLog([SHARDS[0]])}\n${tapLog(SHARDS[1], ['tests/a.test.mjs'])}`);
  assert.deepEqual([mixed.setup, mixed.incomplete, mixed.files], [false, false, ['tests/a.test.mjs']]);
  assert.deepEqual(redAction({ red: mixed, batch: { failing: ['tests/a.test.mjs'] }, base: { failing: [] }, gate: audit }), { do: 'bisect', files: ['tests/a.test.mjs'] });
  // On the base the rule is unchanged: a shard that ran no test leaves the base's state unknown.
  assert.equal(redBaseVerdict({ run: { databaseId: 7, conclusion: 'failure' }, red: mixed, baseFailing: ['tests/a.test.mjs'], quarantined: ['tests/a.test.mjs'] }).paused, true);
});

const known = { neverRan: false, incomplete: false, macosOnly: false, files: ['a', 'b'] };
const audit = { mode: 'audit', verdict: 'abstain' };

test('redAction bisects only failures that are the batch\'s own: red on its tree, green on the base, not quarantined', () => {
  assert.deepEqual(redAction({ red: known, batch: { failing: ['a', 'b'] }, base: { failing: ['b'] }, gate: audit }), { do: 'bisect', files: ['a'] });
  assert.deepEqual(redAction({ red: known, batch: { failing: ['a'] }, base: { failing: [] }, gate: audit, quarantined: ['a'] }), { do: 'hold', reason: 'quarantined' });
});

test('redAction holds a failure the base shares, evicting nobody', () => {
  assert.deepEqual(redAction({ red: known, batch: { failing: ['a'] }, base: { failing: ['a'] }, gate: audit }), { do: 'hold', reason: 'pre-existing' });
});

test('redAction retries a failure the oracle cannot reproduce or a run no runner took once, then holds', () => {
  assert.deepEqual(redAction({ red: known, batch: { failing: [] }, base: { failing: [] }, gate: audit }), { do: 'retry', reason: 'not-reproduced' });
  assert.deepEqual(redAction({ red: known, batch: { failing: [] }, base: { failing: [] }, gate: audit, retried: 1 }), { do: 'hold', reason: 'not-reproduced' });
  assert.deepEqual(redAction({ red: { ...known, neverRan: true }, gate: audit }), { do: 'retry', reason: 'infrastructure' });
  assert.deepEqual(redAction({ red: { ...known, neverRan: true }, gate: audit, retried: 1 }), { do: 'hold', reason: 'infrastructure' });
});

test('redAction permits one flake retry in enforce, never a red landing', () => {
  const flake = { batch: { failing: ['a'] }, base: { failing: [] }, red: known, quarantined: ['a'] };
  assert.deepEqual(redAction({ ...flake, gate: { mode: 'enforce', verdict: 'flake' } }), { do: 'retry', reason: 'flake' });
  assert.deepEqual(redAction({ ...flake, retried: 1, gate: { mode: 'enforce', verdict: 'flake' } }), { do: 'hold', reason: 'flake' });
  assert.deepEqual(redAction({ ...flake, gate: { mode: 'audit', verdict: 'flake' } }), { do: 'hold', reason: 'quarantined' });
  assert.deepEqual(redAction({ red: { ...known, macosOnly: true }, gate: { mode: 'enforce', verdict: 'timing-flake' } }), { do: 'retry', reason: 'timing-flake' });
});

test('redAction holds what it cannot judge: an unnamed failure, a failed rerun, or a macOS failure with no macOS to rerun on', () => {
  assert.deepEqual(redAction({ red: { ...known, incomplete: true }, gate: audit }), { do: 'hold', reason: 'unclassified' });
  assert.deepEqual(redAction({ red: known, batch: { error: 'timed out' }, base: { failing: [] }, gate: audit }), { do: 'hold', reason: 'oracle-failed' });
  assert.deepEqual(redAction({ red: { ...known, macosOnly: true }, batch: null, base: null, gate: audit }), { do: 'hold', reason: 'no-macos-rerun' });
});

test('the red-base rule pauses on a red run unless the failure is pre-existing on the base and every failing test is quarantined', () => {
  const run = { databaseId: 7, conclusion: 'failure' };
  const red = { incomplete: false, files: ['a'] };
  assert.equal(redBaseVerdict({ run: null }).paused, false);
  assert.equal(redBaseVerdict({ run: { conclusion: 'success' } }).paused, false);
  assert.equal(redBaseVerdict({ run, red, baseFailing: ['a'], quarantined: ['a'] }).paused, false);
  assert.equal(redBaseVerdict({ run, red, baseFailing: ['a'], quarantined: [] }).paused, true, 'fails on both, unquarantined: no landing');
  assert.equal(redBaseVerdict({ run, red, baseFailing: [], quarantined: ['a'] }).paused, true, 'quarantined, not reproduced on the base');
  assert.equal(redBaseVerdict({ run, red: { incomplete: true, files: [] }, baseFailing: null, quarantined: ['a'] }).paused, true);
});

test('isRepeatRed is the same files on the same pull request\'s latest eviction, not an older one', () => {
  const rec = (created, number, signature) => ({ created, evicted: [{ number, signature }] });
  const records = [rec('2026-11-08T02:00:00Z', 1, 'y'), rec('2026-11-08T01:00:00Z', 1, 'x'), rec('2026-11-08T03:00:00Z', 2, 'x')];
  assert.equal(isRepeatRed(records, 1, 'y'), true);
  assert.equal(isRepeatRed(records, 1, 'x'), false);
  assert.equal(isRepeatRed(records, 3, 'x'), false);
});

test('on the landing path only a writer\'s pin vouches for a head, and a fork is no candidate', () => {
  const sha = 'a'.repeat(40), other = 'b'.repeat(40);
  const pin = (s, authorAssociation, createdAt) => ({ body: `ready-to-land: ${s}`, createdAt, authorAssociation });
  const comments = [pin(sha, 'MEMBER', '2026-11-08T00:00:00Z'), pin(other, 'NONE', '2026-11-08T01:00:00Z')];
  assert.equal(pinOf(comments).sha, other);
  assert.equal(pinOf(comments, { trusted: true }).sha, sha);
  const row = { number: 1, headRefOid: other, isDraft: false, statusCheckRollup: GREEN, comments };
  assert.deepEqual(triage([row]).ready.map((r) => r.number), [1], 'shadow reads any pin');
  assert.equal(triage([row], { trusted: true }).dropped[0].reason, 'head-moved', 'the author re-pinned their own new head');
  const fork = { ...row, headRefOid: sha, isCrossRepository: true };
  assert.deepEqual(triage([fork], { trusted: true }).skipped, [{ number: 1, reason: 'fork' }]);
});

test('config: landing.authority takes agents or lander, landing.direct never or when-idle, and the rest of landing its own types', () => {
  const problems = (landing) => validate({ orbit: 1, name: 'fixture', landing }).map((p) => (typeof p === 'string' ? p : p.message)).filter((m) => m.startsWith('landing'));
  assert.deepEqual(problems({ authority: 'lander', workflow: 'ci.yml', rerun: 'node --test', quarantine: ['a'], darwinQuarantine: [] }), []);
  assert.deepEqual(problems({ authority: 'agents' }), []);
  assert.deepEqual(problems({ authority: 'everyone' }), ['landing.authority: one of agents, lander']);
  assert.deepEqual(problems('lander'), ['landing: an object: { authority, direct, workflow, rerun, quarantine, darwinQuarantine }']);
  assert.deepEqual(problems({ quarantine: 'a' }), ['landing.quarantine: a list of test file paths']);
  assert.deepEqual(problems({ rerun: '' }), ['landing.rerun: a non-empty string']);
  // landing.direct: never or when-idle; under agents it is valid and ignored, and the check says so.
  assert.deepEqual(problems({ authority: 'lander', direct: 'never' }), []);
  assert.deepEqual(problems({ authority: 'lander', direct: 'when-idle' }), []);
  assert.deepEqual(problems({ direct: 'always' }), ['landing.direct: one of never, when-idle']);
  assert.deepEqual(problems({ authority: 'agents', direct: 'when-idle' }), []);
  assert.deepEqual(configNotes({ landing: { authority: 'lander', direct: 'when-idle' } }), []);
  assert.deepEqual(configNotes({ landing: { authority: 'agents', direct: 'never' } }), []);
  assert.match(configNotes({ landing: { authority: 'agents', direct: 'when-idle' } })[0], /^landing\.direct: when-idle is ignored/);
});

test('orbit config check accepts landing.direct under agents and notes it is ignored', (t) => {
  const p = lander(t, { landing: { authority: 'agents', direct: 'when-idle' } });
  const r = spawnExited(process.execPath, [join(ROOT, 'plugin', 'lib', 'config.mjs'), 'check', p.main], { env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ok .*\nnote: landing\.direct: when-idle is ignored/);
  p.setConfig({ landing: { authority: 'agents', direct: 'sometimes' } });
  const bad = spawnExited(process.execPath, [join(ROOT, 'plugin', 'lib', 'config.mjs'), 'check', p.main], { env: p.env, encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /landing\.direct: one of never, when-idle/);
});

test('test.yml runs the Linux matrix on a push to land/**, the Darwin subset only where MACOS_ON_LANDING places it, and never cancels that run', () => {
  const yml = readFileSync(join(ROOT, '.github', 'workflows', 'test.yml'), 'utf8');
  assert.match(yml, /push:\n\s+branches: \[main, 'land\/\*\*'\]/);
  assert.match(yml, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/);
  const job = (name) => yml.slice(yml.indexOf(`\n  ${name}:\n`)).split('\n').slice(1, 8).join('\n');
  assert.match(job('test'), /if: \(github\.event_name == 'push'/);
  const landing = /^\s*MACOS_ON_LANDING: 'true'/m.test(yml);
  assert.match(job('test-macos-subset'), landing ? /if: \(github\.event_name == 'push'/ : /if: false/);
});

test('a batch run without a macOS job is judged on its Ubuntu jobs', (t) => {
  const ubuntu = ['test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)'];
  const done = (name, conclusion) => ({ name, conclusion, steps: [{ name: 'Run' }] });
  // Green: the shards and ci-ok, no macOS job listed at all, lands by the fast-forward with nothing waited for or rerun.
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const batch = p.tick().json;
  p.run(`land/${batch.batch}`, { databaseId: 400, headSha: batch.tip_sha, conclusion: 'success', jobs: [...ubuntu, 'ci-ok'].map((name) => done(name, 'success')) });
  const landed = p.tick({ ORBIT_LAND_PLATFORM: 'linux' });
  assert.equal(landed.status, 0, landed.stderr);
  assert.equal(landed.json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);
  assert.deepEqual(p.writes('rerun'), []);
  // Red: one shard names the pull request's own failing test; the lander classifies it as a Linux failure and evicts the culprit.
  const q = lander(t);
  q.pr(1, { 'checks/one.test.mjs': PASS });
  q.pr(2, { 'checks/two.test.mjs': FAIL });
  const before = q.head();
  const red = q.tick().json;
  const jobs = [done(ubuntu[0], 'failure'), ...ubuntu.slice(1).map((name) => done(name, 'success')), done('ci-ok', 'failure')];
  q.run(`land/${red.batch}`, { databaseId: 500, headSha: red.tip_sha, conclusion: 'failure', jobs, log: tapLog(ubuntu[0], ['checks/two.test.mjs']) });
  const r = q.tick({ ORBIT_LAND_PLATFORM: 'linux' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'red');
  assert.equal(r.json.evicted, 2);
  assert.equal(q.head(), before);
  const record = q.record(red.batch);
  assert.equal(record.red.macos_only, false);
  assert.equal(record.red.gate.id, 'ci-failure-class');
  assert.deepEqual(record.red.batch_failing, ['checks/two.test.mjs']);
  assert.deepEqual(q.writes('rerun'), [], 'no Darwin job to wait for, rerun or quarantine');
  assert.deepEqual(q.writes('unlabel').map((w) => w.number), [2]);
});

// ── the command, on a scratch repository ──

function lander(t, { landing = {}, gates, trunkName } = {}) {
  const p = project(t);
  const stub = join(p.base, 'land-stub'), bin = join(stub, 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(STUB)} "$@"\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  const trunk = trunkName ?? p.config.branches.base;
  const origin = join(p.base, 'origin.git');
  const dirs = join(p.base, 'state', 'land');
  const env = { ...withoutOrbitEnv(p.env), PATH: `${bin}${delimiter}${p.env.PATH}`, LAND_STUB: stub, LAND_STUB_ORIGIN: origin, ORBIT_STATE_DIR: join(p.base, 'state') };
  delete env.NODE_TEST_CONTEXT;   // the oracle's own `node --test` must not read itself as a child of this one
  const file = join(p.main, '.orbit', 'config.json');
  const setConfig = (patch) => {
    const config = JSON.parse(readFileSync(file, 'utf8'));
    Object.assign(config, patch);
    writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  };
  if (landing !== null) setConfig({ landing: { authority: 'lander', ...landing }, ...(gates ? { gates } : {}) });
  if (trunkName) {
    setConfig({ branches: { ...p.config.branches, base: trunkName } });
    p.git('-C', p.main, 'branch', '-q', '-m', trunkName);
  }
  const rows = [];
  const save = () => writeFileSync(join(stub, 'prs.json'), JSON.stringify(rows));
  const read = (...args) => spawnExited('git', ['-C', p.main, ...args], { env: p.env, encoding: 'utf8' });
  const self = { ...p, stub, trunk, origin, env, rows, save, read, setConfig,
    /** Commit on the trunk itself, and push: what an operator's merge or a revert does to the base. */
    moveBase(files, message = 'outside') {
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(join(p.main, name, '..'), { recursive: true });
        writeFileSync(join(p.main, name), text);
        p.git('-C', p.main, 'add', name);
      }
      p.git('-C', p.main, 'commit', '-q', '-m', message);
      p.git('-C', p.main, 'push', '-q', 'origin', trunk);
      return self.head();
    },
    /**
     * A labelled, pinned, green pull request, on a real branch cut from the trunk's tip. Unless `settled: false`, the lander
     * has already seen it ready at this head on an earlier tick, so the settle tick is behind it and the next tick may take it.
     */
    pr(number, files, over = {}, { settled = true, moves = [] } = {}) {
      const branch = `pr-${number}`;
      p.git('-C', p.main, 'switch', '-q', '-c', branch, trunk);
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(join(p.main, name, '..'), { recursive: true });
        writeFileSync(join(p.main, name), text);
        p.git('-C', p.main, 'add', name);
      }
      for (const [from, to] of moves) {
        mkdirSync(join(p.main, to, '..'), { recursive: true });
        p.git('-C', p.main, 'mv', from, to);
      }
      p.git('-C', p.main, 'commit', '-q', '-m', `change ${number}`);
      const sha = read('rev-parse', 'HEAD').stdout.trim();
      p.git('-C', p.main, 'push', '-q', 'origin', `${branch}:refs/pull/${number}/head`, `${branch}:refs/heads/${branch}`);
      p.git('-C', p.main, 'switch', '-q', trunk);
      p.git('-C', p.main, 'branch', '-q', '-D', branch);
      rows.push({ number, baseRefName: trunk, labels: ['ready-to-land'], headRefOid: sha, headRefName: branch, isCrossRepository: false, isDraft: false, statusCheckRollup: GREEN,
        comments: [{ body: `ready-to-land: ${sha}`, createdAt: OLD, authorAssociation: 'MEMBER' }], ...over });
      save();
      if (settled) self.seen(number, sha);
      return sha;
    },
    /** What the lander remembers of a pull request's last ready head: the record an earlier tick would have written. */
    seen(number, head_sha) {
      mkdirSync(dirs, { recursive: true });
      const file = join(dirs, 'seen.json');
      let all = {};
      try { all = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first sight */ }
      all[number] = { head_sha, at: OLD };
      writeFileSync(file, JSON.stringify(all));
    },
    /** One more commit on a pull request's branch, pushed: its head moves, and its pin, unless `pin`, still names the old one. */
    push(number, files, { pin = false } = {}) {
      const row = rows.find((r) => r.number === number);
      p.git('-C', p.main, 'switch', '-q', '-c', 'again', row.headRefOid);
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(join(p.main, name, '..'), { recursive: true });
        writeFileSync(join(p.main, name), text);
        p.git('-C', p.main, 'add', name);
      }
      p.git('-C', p.main, 'commit', '-q', '-m', `more on ${number}`);
      const sha = read('rev-parse', 'HEAD').stdout.trim();
      p.git('-C', p.main, 'push', '-q', 'origin', `again:refs/pull/${number}/head`, `+again:refs/heads/${row.headRefName}`);
      p.git('-C', p.main, 'switch', '-q', trunk);
      p.git('-C', p.main, 'branch', '-q', '-D', 'again');
      row.headRefOid = sha;
      if (pin) row.comments.push({ body: `ready-to-land: ${sha}`, createdAt: new Date().toISOString(), authorAssociation: 'MEMBER' });
      save();
      return sha;
    },
    /** The land/<id> branches origin holds. */
    landRefs: () => spawnExited('git', ['-C', origin, 'for-each-ref', '--format=%(refname)', 'refs/heads/land/'], { env: p.env, encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean),
    head: () => spawnExited('git', ['-C', origin, 'rev-parse', `refs/heads/${trunk}`], { env: p.env, encoding: 'utf8' }).stdout.trim(),
    has: (ref) => spawnExited('git', ['-C', origin, 'rev-parse', '-q', '--verify', ref], { env: p.env, encoding: 'utf8' }).status === 0,
    tick(extra = {}, argv = ['--once', '--json']) {
      const r = spawnExited(process.execPath, [LAND, ...argv], { cwd: p.main, env: { ...env, ...extra }, encoding: 'utf8', timeout: 120_000 });
      return { ...r, json: r.stdout.trim() ? JSON.parse(r.stdout.trim().split('\n').pop()) : null };
    },
    records: () => (existsSync(dirs) ? readdirSync(dirs).filter((f) => /^b-.*\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dirs, f), 'utf8'))) : []),
    record: (id) => JSON.parse(readFileSync(join(dirs, `${id}.json`), 'utf8')),
    forget: (id) => rmSync(join(dirs, `${id}.json`)),
    writes(op) {
      let text = '';
      try { text = readFileSync(join(stub, 'writes.jsonl'), 'utf8'); } catch { /* nothing written yet */ }
      return text.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((w) => !op || w.op === op);
    },
    /** Set a branch's newest run. */
    run(branch, run) {
      let all = {};
      try { all = JSON.parse(readFileSync(join(stub, 'runs.json'), 'utf8')); } catch { /* the first run */ }
      all[branch] = [{ status: 'completed', attempt: 1, ...run }, ...(all[branch] ?? [])];
      writeFileSync(join(stub, 'runs.json'), JSON.stringify(all));
    },
    /** A red run on a batch: the jobs and log GitHub would show for failures in these files. */
    red(batch, files, job = LINUX) {
      self.run(`land/${batch.batch}`, { databaseId: 500, headSha: batch.tip_sha, conclusion: 'failure', jobs: failedJobs(job), log: tapLog(job, files) });
    },
    green: (batch, databaseId = 400) => self.run(`land/${batch.batch}`, { databaseId, headSha: batch.tip_sha, conclusion: 'success', jobs: [] }),
  };
  // The config the batches are built on, so a tip's own tree carries it.
  if (read('status', '--porcelain').stdout.trim()) {
    p.git('-C', p.main, 'add', '-A');
    p.git('-C', p.main, 'commit', '-q', '-m', 'lander config');
    p.git('-C', p.main, 'push', '-q', 'origin', trunk);
  }
  return self;
}

test('backlog-only pull requests are batched at once and apart from a waiting runtime pull request', (t) => {
  const task = (n) => ({ [`backlog/t-${n}.md`]: `task ${n}\n` });
  /** Pinned a minute ago: far from the maximum wait, so only the backlog-only rule can send it. */
  const young = (p, ...numbers) => {
    for (const n of numbers) p.rows.find((r) => r.number === n).comments = [{ body: `ready-to-land: ${p.rows.find((r) => r.number === n).headRefOid}`, createdAt: new Date(Date.now() - 60_000).toISOString(), authorAssociation: 'MEMBER' }];
    p.save();
  };

  // Every ready pull request is backlog-only: one batch now, under the size.
  const all = lander(t);
  all.pr(1, task('aaaaaaaaaaaa'));
  all.pr(2, task('bbbbbbbbbbbb'));
  young(all, 1, 2);
  const a = all.tick();
  assert.equal(a.status, 0, a.stderr);
  assert.equal(a.json.state, 'testing');
  assert.equal(a.json.reason, 'backlog-only');
  assert.deepEqual(a.json.prs, [1, 2]);
  assert.ok(all.has(`refs/heads/land/${a.json.batch}`), 'the batch tip is pushed');

  // A runtime pull request beside them would wait: the backlog-only one is built alone, and the runtime one stays out.
  const mix = lander(t);
  mix.pr(1, { 'one.txt': '1\n' });
  mix.pr(2, task('cccccccccccc'));
  young(mix, 1, 2);
  const m = mix.tick();
  assert.equal(m.json.reason, 'backlog-only');
  assert.deepEqual(m.json.prs, [2]);
  assert.deepEqual(mix.record(m.json.batch).left, [1]);
  // One batch is under test at a time: the runtime pull request waits for this verdict, whatever its age.
  assert.equal(mix.tick().json.batch, m.json.batch);

  // A batch that builds anyway takes them with the rest, as before.
  const full = lander(t);
  full.pr(1, { 'one.txt': '1\n' });
  full.pr(2, task('dddddddddddd'));
  full.pr(3, { 'three.txt': '3\n' });
  young(full, 1, 2, 3);
  const f = full.tick();
  assert.equal(f.json.reason, 'full');
  assert.deepEqual(f.json.prs, [1, 2, 3]);

  // A task file a test names is suite input: treated as runtime, so it waits.
  const named = lander(t);
  named.moveBase({ 'tests/reader.test.mjs': '// reads t-eeeeeeeeeeee\n' });
  named.pr(1, task('eeeeeeeeeeee'));
  young(named, 1);
  const n = named.tick();
  assert.equal(n.json.reason, 'waiting');
  assert.deepEqual(named.records(), []);
  assert.deepEqual(named.landRefs(), []);

  // A rename into backlog/ lists its old path, so it is runtime and waits.
  const moved = lander(t);
  moved.moveBase({ 'src/moved.mjs': 'export const moved = 1;\n' });
  moved.pr(1, {}, {}, { moves: [['src/moved.mjs', 'backlog/moved.md']] });
  young(moved, 1);
  const r = moved.tick();
  assert.equal(r.json.reason, 'waiting');
  assert.deepEqual(moved.records(), []);
});

// ── landing.direct: when-idle ──

const IDLE = { landing: { direct: 'when-idle' } };
/** Pinned a minute ago: far from the maximum wait, so only the idle rule can send it. */
const pinnedNow = (p, ...numbers) => {
  for (const n of numbers) { const row = p.rows.find((r) => r.number === n); row.comments = [{ body: `ready-to-land: ${row.headRefOid}`, createdAt: new Date(Date.now() - 60_000).toISOString(), authorAssociation: 'MEMBER' }]; }
  p.save();
};
/** The push run on the base's commit, as GitHub lists it. */
const baseRun = (p, headSha, databaseId, over = {}) => p.run(p.trunk, { databaseId, headSha, conclusion: 'success', jobs: [], ...over });

test('a lone ready pull request lands at once when the lander is idle', (t) => {
  // Idle, one ready: the merge GitHub makes, at the pinned head, and no land/ ref.
  const p = lander(t, IDLE);
  const sha = p.pr(1, { 'one.txt': '1\n' });
  pinnedNow(p, 1);
  const before = p.head();
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'landed');
  const merges = p.writes('merge');
  assert.deepEqual(merges.map((w) => w.argv), [['1', '--merge', '--match-head-commit', sha]]);
  assert.ok(merges.every((w) => !w.argv.includes('--admin') && !w.argv.includes('--auto')));
  assert.deepEqual(p.landRefs(), [], 'no batch branch for a direct landing');
  const tip = p.head();
  assert.notEqual(tip, before);
  assert.equal(spawnExited('git', ['-C', p.origin, 'rev-parse', `${tip}^2`], { encoding: 'utf8' }).stdout.trim(), sha, 'the merge commit brings in the pinned head');
  const record = p.record(r.json.batch);
  assert.equal(record.mode, 'direct');
  assert.equal(record.tip_sha, tip);
  assert.ok(!Number.isNaN(Date.parse(record.landed_at)));
  assert.equal(record.judged, false);
  assert.match(p.writes('comment')[0].body, /^landed: directly/);
  assert.deepEqual(p.writes('delete').map((w) => w.ref), ['refs/heads/pr-1']);
  // Nothing else starts until the push run on that merge commit is judged.
  p.pr(2, { 'two.txt': '2\n' });
  assert.equal(p.tick().json.reason, 'judging');
  baseRun(p, tip, 700, { status: 'in_progress', conclusion: null });
  assert.equal(p.tick().json.reason, 'judging');
  assert.equal(p.writes('merge').length, 1);
  baseRun(p, tip, 700);
  const judged = p.tick();
  assert.equal(judged.json.reason, 'judged');
  assert.deepEqual([p.record(r.json.batch).judged, p.record(r.json.batch).run_id, p.record(r.json.batch).verdict], [true, 700, 'success']);
  assert.equal(p.tick().json.state, 'landed', 'the next one alone goes the same way');
  assert.deepEqual(p.writes('merge').map((w) => w.number), [1, 2]);
  // Status reads one history.
  assert.ok(p.tick({}, ['status', '--json']).json.batches.every((b) => b.mode === 'direct'));

  // never, the default: today's behaviour, a batch of one on land/<id> and no merge.
  const off = lander(t);
  off.pr(1, { 'one.txt': '1\n' });
  const o = off.tick();
  assert.equal(o.json.state, 'testing');
  assert.deepEqual(off.writes('merge'), []);
  assert.ok(off.has(`refs/heads/land/${o.json.batch}`));
  // A lone backlog-only pull request is batched as before: its batch costs lint and scan, and keeps the tested tip.
  const task = lander(t, IDLE);
  task.pr(1, { 'backlog/t-aaaaaaaaaaaa.md': 'task\n' });
  const k = task.tick();
  assert.deepEqual([k.json.state, k.json.reason], ['testing', 'backlog-only']);
  assert.deepEqual(task.writes('merge'), []);

  // The head moved after the list: --match-head-commit refuses, nothing lands, and it is dropped as a moved head is.
  const moved = lander(t, IDLE);
  const pinned = moved.pr(1, { 'one.txt': '1\n' });
  moved.push(1, { 'one.txt': 'again\n' });
  moved.rows[0].headRefOid = pinned;   // GitHub listed the old head a moment before the push
  moved.save();
  const base = moved.head();
  const m = moved.tick();
  assert.equal(m.status, 0, m.stderr);
  assert.equal(m.json.reason, 'head-moved');
  assert.equal(moved.head(), base);
  assert.equal(moved.writes('merge').length, 1);
  assert.deepEqual(moved.writes('unlabel').map((w) => w.number), [1]);
  assert.match(moved.writes('comment')[0].body, /dropped from the landing queue/);

  // A conflict with the base is handed back before any merge, as from a batch.
  const clash = lander(t, IDLE);
  clash.pr(1, { 'one.txt': '1\n' });
  clash.moveBase({ 'one.txt': 'base\n' });
  const c = clash.tick();
  assert.equal(c.status, 0, c.stderr);
  assert.match(c.json.line, /conflicted: handed back/);
  assert.deepEqual(clash.writes('merge'), []);
  assert.match(clash.writes('comment')[0].body, /^conflict: /);
});

test('a direct landing GitHub refuses stays ready and is not retried; a crash after the merge is recorded on the next tick', (t) => {
  const p = lander(t, IDLE);
  p.pr(1, { 'one.txt': '1\n' });
  writeFileSync(join(p.stub, 'fail-merge'), '');
  const before = p.head();
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.reason, 'merge-refused');
  assert.equal(p.head(), before);
  assert.deepEqual(p.writes('unlabel'), [], 'left ready: the label stays');
  assert.match(readFileSync(join(p.base, 'state', 'land', 'log.jsonl'), 'utf8'), /"event":"merge-refused"/);
  const again = p.tick();
  assert.deepEqual(again.json.skipped, [{ number: 1, reason: 'merge-refused' }]);
  assert.equal(p.writes('merge').length, 1, 'no retry loop');

  const q = lander(t, IDLE);
  q.pr(1, { 'one.txt': '1\n' });
  writeFileSync(join(q.stub, 'crash-after-merge'), '');
  assert.throws(() => q.tick(), /signal SIGKILL/);
  const tip = q.head();
  const [record] = q.records();
  assert.equal(record.state, 'merging', 'the crash came before the record');
  // The operator clears the dead lander's lease (docs/LAND.md); the next tick finds the pull request merged.
  spawnExited('git', ['-C', q.origin, 'update-ref', '-d', 'refs/orbit/land-lease'], { encoding: 'utf8' });
  const next = q.tick();
  assert.equal(next.status, 0, next.stderr);
  assert.equal(next.json.state, 'landed');
  assert.equal(q.record(record.id).tip_sha, tip);
  assert.equal(q.writes('merge').length, 1, 'merged once');
});

test('a queue is batched at once and a run in flight is waited for', (t) => {
  // Idle, two ready and pinned a minute ago: one batch on this tick, no wait for size or age.
  const p = lander(t, IDLE);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  pinnedNow(p, 1, 2);
  const batch = p.tick().json;
  assert.deepEqual([batch.state, batch.reason, batch.prs], ['testing', 'queue', [1, 2]]);
  // Arrivals during a batch's run wait for its verdict.
  p.pr(3, { 'three.txt': '3\n' });
  assert.equal(p.tick().json.batch, batch.batch);
  p.green(batch);
  assert.equal(p.tick().json.state, 'landed');
  // And for the base's own run on the landed tip.
  baseRun(p, batch.tip_sha, 801, { status: 'in_progress', conclusion: null });
  const waiting = p.tick().json;
  assert.deepEqual([waiting.state, waiting.reason], ['idle', 'base-run']);
  baseRun(p, batch.tip_sha, 801);
  // Then the one still ready lands directly.
  const direct = p.tick().json;
  assert.equal(direct.state, 'landed');
  assert.deepEqual(p.writes('merge').map((w) => w.number), [3]);
  // Arrivals during a direct landing's run wait for it, then go as a batch.
  p.pr(4, { 'four.txt': '4\n' });
  p.pr(5, { 'five.txt': '5\n' });
  pinnedNow(p, 4, 5);
  assert.equal(p.tick().json.reason, 'judging');
  baseRun(p, p.record(direct.batch).tip_sha, 802);
  assert.equal(p.tick().json.reason, 'judged');
  const second = p.tick().json;
  assert.deepEqual([second.state, second.reason, second.prs], ['testing', 'queue', [4, 5]]);
  assert.equal(p.writes('merge').length, 1);

  // A red push run after a direct landing: its record names the pull request, it is told, and landing pauses.
  const q = lander(t, IDLE);
  q.pr(1, { 'one.txt': '1\n' });
  const landed = q.tick().json;
  q.pr(2, { 'two.txt': '2\n' });
  q.run(q.trunk, { databaseId: 900, headSha: q.head(), conclusion: 'failure', jobs: failedJobs(LINUX), log: tapLog(LINUX, ['tests/x.test.mjs']) });
  const red = q.tick().json;
  assert.equal(red.reason, 'red-after-landing');
  const record = q.record(landed.batch);
  assert.deepEqual([record.verdict, record.run_id, record.prs.map((x) => x.number)], ['failure', 900, [1]]);
  assert.ok(q.writes('comment').some((w) => w.number === 1 && /^red-after-landing: /.test(w.body)));
  const paused = q.tick().json;
  assert.deepEqual([paused.state, paused.reason, paused.run_id], ['paused', 'red-base', 900]);
  assert.deepEqual(q.writes('merge').map((w) => w.number), [1]);
});

test('with the setting off, orbit land refuses and pushes nothing, naming landing.authority', (t) => {
  const p = lander(t, { landing: null });
  p.pr(1, { 'one.txt': '1\n' });
  const before = p.head();
  const r = p.tick();
  assert.equal(r.status, 2);
  assert.match(r.stderr, /landing\.authority/);
  assert.equal(p.head(), before);
  assert.deepEqual(p.records(), []);
});

test('with lander on, a tick pushes the batch tip to land/<id>, leaves the base alone and writes a testing record', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const before = p.head();
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'testing');
  assert.deepEqual(r.json.prs, [1, 2]);
  assert.equal(p.head(), before);
  assert.equal(p.read('rev-parse', `refs/heads/${p.trunk}`).stdout.trim(), before, 'nothing local moved');
  const landed = spawnExited('git', ['-C', p.origin, 'rev-parse', `refs/heads/land/${r.json.batch}`], { env: p.env, encoding: 'utf8' }).stdout.trim();
  assert.equal(landed, r.json.tip_sha);
  assert.equal(p.record(r.json.batch).state, 'testing');
  const again = p.tick();
  assert.equal(again.json.batch, r.json.batch, 'one batch under test: no second tip');
  assert.match(again.stdout, /run has not started/);
});

test('a run still going leaves the base alone', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const batch = p.tick().json;
  const before = p.head();
  p.run(`land/${batch.batch}`, { databaseId: 9, headSha: batch.tip_sha, status: 'in_progress', conclusion: null });
  const r = p.tick();
  assert.equal(r.json.state, 'testing');
  assert.equal(p.head(), before);
});

test('a green run lands by one fast-forward: the base is the tested tip, each pull request hears batch, tip and run, and branches go', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const before = p.head();
  const batch = p.tick().json;
  p.green(batch, 4242);
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);
  assert.equal(p.read('merge-base', '--is-ancestor', before, batch.tip_sha).status, 0, 'a fast-forward');
  const comments = p.writes('comment');
  assert.deepEqual(comments.map((c) => c.number), [1, 2]);
  for (const c of comments) {
    assert.ok(c.body.includes(batch.batch), 'the batch id');
    assert.ok(c.body.includes(batch.tip_sha), 'the tip');
    assert.ok(c.body.includes('4242'), 'the run id');
  }
  assert.equal(p.has('refs/heads/pr-1'), false);
  assert.equal(p.has('refs/heads/pr-2'), false);
  assert.equal(p.has(`refs/heads/land/${batch.batch}`), false);
  assert.equal(p.record(batch.batch).state, 'landed');
  assert.equal(p.record(batch.batch).finished, true);
  assert.equal(p.tick().json.state, 'idle', 'GitHub now lists neither');
});

test('the repository\'s pre-push hook lets the lander\'s fast-forward through and still refuses anyone else\'s push to main', (t) => {
  const p = lander(t, { trunkName: 'main' });
  p.git('-C', p.main, 'config', 'core.hooksPath', join(ROOT, '.githooks'));
  p.pr(1, { 'one.txt': '1\n' });
  const batch = p.tick().json;
  p.green(batch);
  assert.equal(p.tick().json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);
  p.git('-C', p.main, 'fetch', '-q', 'origin', p.trunk);
  p.git('-C', p.main, 'merge', '-q', '--ff-only', batch.tip_sha);
  writeFileSync(join(p.main, 'x.txt'), 'x\n');
  p.git('-C', p.main, 'add', 'x.txt');
  p.git('-C', p.main, '-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'x');   // the commit hook is another guard's
  const push = spawnExited('git', ['-C', p.main, 'push', 'origin', p.trunk], { env: p.env, encoding: 'utf8' });
  assert.notEqual(push.status, 0);
  assert.match(push.stderr, /no pushes to main/);
});

test('a moved base rejects the push: nothing lands, nobody is told, and the next tick rebuilds on the new base', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const batch = p.tick().json;
  p.green(batch);
  const moved = p.moveBase({ 'outside.txt': 'x\n' });
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'rebuild');
  assert.equal(r.json.reason, 'base-moved');
  assert.equal(p.head(), moved, 'the base stays where the outsider put it');
  assert.equal(p.read('merge-base', '--is-ancestor', batch.tip_sha, moved).status, 1, 'no part of the tip reached it');
  assert.deepEqual(p.writes('comment'), []);
  assert.equal(p.has('refs/heads/pr-1'), true);
  const next = p.tick().json;
  assert.notEqual(next.batch, batch.batch);
  assert.equal(next.base_sha, moved);
  p.green(next, 401);
  assert.equal(p.tick().json.state, 'landed');
  assert.equal(p.head(), next.tip_sha);
});

test('a pull request whose head moved or whose label came off under test is not landed: the batch rebuilds without it', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const before = p.head();
  const batch = p.tick().json;
  p.green(batch);
  p.rows[1].labels = [];
  p.save();
  const r = p.tick();
  assert.equal(r.json.state, 'rebuild');
  assert.match(r.json.reason, /withdrawn or moved: #2/);
  assert.equal(p.head(), before);
  const next = p.tick().json;
  assert.deepEqual(next.prs, [1]);
});

test('a crash after the push loses nothing: the next tick sees the tip on the base, records it landed and finishes', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const batch = p.tick().json;
  p.green(batch);
  p.git('-C', p.main, 'push', '-q', 'origin', `${batch.tip_sha}:refs/heads/${p.trunk}`);   // the push, with the process dying before its record
  const r = p.tick();
  assert.equal(r.json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);
  assert.equal(p.writes('comment').length, 1);
  assert.equal(p.has('refs/heads/pr-1'), false);
});

test('a comment that fails after landing is reported, and the next tick finishes it without landing twice', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const batch = p.tick().json;
  p.green(batch);
  writeFileSync(join(p.stub, 'fail-comment'), '');
  const r = p.tick();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /comment on #1/);
  assert.equal(p.head(), batch.tip_sha, 'the landing stands');
  assert.equal(p.record(batch.batch).finished, undefined);
  const after = p.tick();
  assert.equal(after.status, 0, after.stderr);
  assert.deepEqual(p.writes('comment').map((c) => c.number), [1, 2]);
  assert.equal(p.record(batch.batch).finished, true);
});

test('a pull request that conflicts is told conflict with the exact tip, loses the label, and the rest go on', (t) => {
  const p = lander(t);
  p.pr(1, { 'same.txt': 'one\n' });
  p.pr(2, { 'same.txt': 'two\n' });
  p.pr(3, { 'three.txt': '3\n' });
  const batch = p.tick().json;
  assert.deepEqual(batch.prs, [1, 3]);
  const [told] = p.writes('comment');
  assert.equal(told.number, 2);
  const record = p.record(batch.batch);
  assert.match(told.body, new RegExp(`^conflict: merge tip ${record.handed_back[0].tip_sha}`));
  assert.deepEqual(p.writes('unlabel').map((w) => w.number), [2]);
});

test('a head moved since its pin is told so and leaves the queue, and an outsider\'s pin does not vouch for it', (t) => {
  const p = lander(t);
  const pinned = p.pr(1, { 'one.txt': '1\n' });
  const moved = 'c'.repeat(40);
  p.rows[0].headRefOid = moved;
  p.rows[0].comments.push({ body: `ready-to-land: ${moved}`, createdAt: new Date().toISOString(), authorAssociation: 'NONE' });
  p.save();
  const r = p.tick();
  assert.equal(r.json.state, 'idle');
  assert.equal(p.writes('comment')[0].number, 1);
  assert.ok(p.writes('comment')[0].body.includes(pinned));
  assert.deepEqual(p.writes('unlabel').map((w) => w.number), [1]);
  assert.deepEqual(p.records(), []);
});

// ── the settle tick and the watch ──

test('a pull request whose head moves a moment after its pin is never put under test', (t) => {
  // Batch b-358866745199: the agent pinned its head, and 21 seconds later pushed a task-file record. The lander's first
  // look at the head is not enough to take it; the second look finds the head moved and drops it, with no run spent.
  const p = lander(t);
  const pinned = p.pr(1, { 'one.txt': '1\n' }, {}, { settled: false });
  const first = p.tick();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.json.state, 'idle');
  assert.deepEqual(first.json.skipped, [{ number: 1, reason: 'settling' }]);
  assert.deepEqual(p.landRefs(), [], 'the first look pushes no tip');
  const moved = p.push(1, { 'backlog/t-1.md': 'record\n' });
  const second = p.tick();
  assert.equal(second.status, 0, second.stderr);
  assert.equal(second.json.state, 'idle');
  assert.deepEqual(second.json.dropped, [{ number: 1, reason: 'head-moved', pinned_sha: pinned, head_sha: moved }]);
  assert.deepEqual(p.landRefs(), [], 'no land/ ref was ever pushed');
  assert.deepEqual(p.records(), [], 'no batch was built');
  const [told] = p.writes('comment');
  assert.equal(told.number, 1);
  assert.match(told.body, /^dropped from the landing queue/);
  assert.deepEqual(p.writes('unlabel').map((w) => w.number), [1]);
  // Pinned again at the new head: one settle tick, then it goes.
  p.rows[0].labels = ['ready-to-land'];
  p.rows[0].comments = [{ body: `ready-to-land: ${moved}`, createdAt: OLD, authorAssociation: 'MEMBER' }];   // the new pin, old enough to compose at once
  p.save();
  assert.deepEqual(p.tick().json.skipped, [{ number: 1, reason: 'settling' }]);
  const batch = p.tick().json;
  assert.equal(batch.state, 'testing');
  assert.deepEqual(batch.prs, [1]);
  assert.equal(p.record(batch.batch).prs[0].head_sha, moved);
});

test('a pull request seen ready at the same head on two ticks goes on the second, and waits no second time after a rebuild', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' }, {}, { settled: false });
  p.pr(2, { 'two.txt': '2\n' }, {}, { settled: false });
  const first = p.tick().json;
  assert.equal(first.state, 'idle');
  assert.deepEqual(first.skipped.map((s) => s.number), [1, 2]);
  const batch = p.tick().json;
  assert.equal(batch.state, 'testing');
  assert.deepEqual(batch.prs, [1, 2]);
  // #2 withdrawn under test: the green run lands nothing, and #1, seen at its head all along, is rebuilt at once.
  p.green(batch);
  p.rows[1].labels = [];
  p.save();
  assert.equal(p.tick().json.state, 'rebuild');
  const next = p.tick().json;
  assert.equal(next.state, 'testing');
  assert.deepEqual(next.prs, [1]);
});

test('a batch whose member or base moves under test is cancelled, not run to the end', (t) => {
  // A member's head moves: the run is cancelled, the branch goes, and the next tick drops the mover and rebuilds the rest.
  const moved = lander(t);
  moved.pr(1, { 'one.txt': '1\n' });
  moved.pr(2, { 'two.txt': '2\n' });
  const before = moved.head();
  const batch = moved.tick().json;
  moved.run(`land/${batch.batch}`, { databaseId: 9, headSha: batch.tip_sha, status: 'in_progress', conclusion: null });
  assert.equal(moved.tick().json.state, 'testing', 'nothing moved: the run goes on');
  assert.deepEqual(moved.writes('cancel'), []);
  moved.push(2, { 'backlog/t-2.md': 'record\n' });
  const r = moved.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'rebuild');
  assert.equal(r.json.reason, 'moved: #2');
  assert.deepEqual(moved.writes('cancel').map((w) => w.run), [9]);
  assert.equal(moved.has(`refs/heads/land/${batch.batch}`), false);
  assert.equal(moved.record(batch.batch).state, 'rebuild');
  assert.equal(moved.record(batch.batch).rebuild_reason, 'moved: #2');
  assert.equal(moved.head(), before);
  const next = moved.tick().json;
  assert.equal(next.state, 'testing');
  assert.deepEqual(next.prs, [1]);
  assert.deepEqual(moved.record(next.batch).dropped.map((d) => d.number), [2]);
  assert.match(moved.writes('comment').find((c) => c.number === 2).body, /^dropped from the landing queue/);
  assert.deepEqual(moved.writes('unlabel').map((w) => w.number), [2]);
  // A member merged by hand: its head is unchanged, but the base now holds it, so the batch is built on a base that is gone.
  const merged = lander(t);
  merged.pr(1, { 'one.txt': '1\n' });
  const two = merged.pr(2, { 'two.txt': '2\n' });
  const b2 = merged.tick().json;
  merged.run(`land/${b2.batch}`, { databaseId: 10, headSha: b2.tip_sha, status: 'in_progress', conclusion: null });
  merged.git('-C', merged.main, 'push', '-q', 'origin', `${two}:refs/heads/${merged.trunk}`);
  const r2 = merged.tick();
  assert.equal(r2.status, 0, r2.stderr);
  assert.equal(r2.json.state, 'rebuild');
  assert.equal(r2.json.reason, 'base-moved');
  assert.deepEqual(merged.writes('cancel').map((w) => w.run), [10]);
  assert.equal(merged.has(`refs/heads/land/${b2.batch}`), false);
  const n2 = merged.tick().json;
  assert.equal(n2.state, 'testing');
  assert.deepEqual(n2.prs, [1], 'GitHub lists the merged one no more');
  assert.equal(n2.base_sha, two);
  // The base moves under the run by an outsider's push: the same, with nobody dropped.
  const base = lander(t);
  base.pr(1, { 'one.txt': '1\n' });
  const b3 = base.tick().json;
  base.run(`land/${b3.batch}`, { databaseId: 11, headSha: b3.tip_sha, status: 'in_progress', conclusion: null });
  const newBase = base.moveBase({ 'outside.txt': 'x\n' });
  const r3 = base.tick();
  assert.equal(r3.json.state, 'rebuild');
  assert.equal(r3.json.reason, 'base-moved');
  assert.deepEqual(base.writes('cancel').map((w) => w.run), [11]);
  const n3 = base.tick().json;
  assert.equal(n3.state, 'testing');
  assert.equal(n3.base_sha, newBase);
  assert.deepEqual(base.writes('comment'), []);
});

test('the watch cancels nothing it should not: a completed run is judged as today, and a failed read or cancel leaves the record for the next tick', (t) => {
  // Green and complete, with a member moved in the same tick: the fast-forward path finds the move and lands nothing.
  const done = lander(t);
  done.pr(1, { 'one.txt': '1\n' });
  done.pr(2, { 'two.txt': '2\n' });
  const batch = done.tick().json;
  done.green(batch);
  done.push(2, { 'backlog/t-2.md': 'record\n' });
  const r = done.tick();
  assert.equal(r.json.state, 'rebuild');
  assert.match(r.json.reason, /withdrawn or moved: #2/);
  assert.deepEqual(done.writes('cancel'), []);
  // The cancel fails: the tick reports it, the record stays testing with its branch, and the next tick cancels.
  const failing = lander(t);
  failing.pr(1, { 'one.txt': '1\n' });
  failing.pr(2, { 'two.txt': '2\n' });
  const b2 = failing.tick().json;
  failing.run(`land/${b2.batch}`, { databaseId: 12, headSha: b2.tip_sha, status: 'in_progress', conclusion: null });
  failing.push(2, { 'backlog/t-2.md': 'record\n' });
  writeFileSync(join(failing.stub, 'fail-cancel'), '');
  const r2 = failing.tick();
  assert.equal(r2.status, 1);
  assert.match(r2.stderr, /cancel run 12/);
  assert.equal(failing.record(b2.batch).state, 'testing');
  assert.equal(failing.has(`refs/heads/land/${b2.batch}`), true);
  const r3 = failing.tick();
  assert.equal(r3.status, 0, r3.stderr);
  assert.equal(r3.json.state, 'rebuild');
  assert.deepEqual(failing.writes('cancel').map((w) => w.run), [12]);
  // The read of the heads fails: the tick throws before any cancel, and the next tick reads again.
  const unread = lander(t);
  unread.pr(1, { 'one.txt': '1\n' });
  const b3 = unread.tick().json;
  unread.run(`land/${b3.batch}`, { databaseId: 13, headSha: b3.tip_sha, status: 'in_progress', conclusion: null });
  unread.push(1, { 'backlog/t-1.md': 'record\n' });
  const real = gitIn(unread.main, unread.env);
  const git = (args, o) => (args[0] === 'ls-remote' && args.length > 3 ? { code: 128, stdout: '', stderr: 'fatal: unable to access origin' } : real(args, o));
  const ctx = { main: unread.main, base: unread.trunk, env: unread.env, git, dir: join(unread.env.ORBIT_STATE_DIR, 'land'), size: 8, project: { base: unread.trunk, landing: { authority: 'lander' } }, renew() {} };
  assert.throws(() => landTick(ctx), /read the heads under test: fatal: unable to access origin/);
  assert.deepEqual(unread.writes('cancel'), []);
  assert.equal(unread.record(b3.batch).state, 'testing');
  assert.equal(unread.has(`refs/heads/land/${b3.batch}`), true);
  assert.equal(landTick({ ...ctx, git: real }).state, 'rebuild');
  assert.deepEqual(unread.writes('cancel').map((w) => w.run), [13]);
});

test('a member closed without a merge under test is cancelled within the watch\'s bound', (t) => {
  // Closed with its head and the base unmoved: the git read sees nothing, and GitHub lists it no more.
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const before = p.head();
  const batch = p.tick().json;
  p.run(`land/${batch.batch}`, { databaseId: 14, headSha: batch.tip_sha, status: 'in_progress', conclusion: null });
  p.rows.splice(1, 1);
  p.save();
  const read = p.writes('list').length;
  // The cadence: under the bound a tick reads the heads from git alone, and the run goes on.
  for (let tick = 1; tick < WATCH_PULLS_EVERY; tick++) assert.equal(p.tick().json.state, 'testing', `tick ${tick} is under the bound`);
  assert.equal(p.writes('list').length, read, 'no gh pr list under the bound');
  assert.deepEqual(p.writes('cancel'), []);
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'rebuild');
  assert.equal(r.json.reason, 'closed: #2');
  assert.equal(p.writes('list').length, read + 1, 'one gh pr list at the bound');
  assert.deepEqual(p.writes('cancel').map((w) => w.run), [14]);
  assert.equal(p.has(`refs/heads/land/${batch.batch}`), false);
  assert.equal(p.record(batch.batch).state, 'rebuild');
  assert.equal(p.record(batch.batch).rebuild_reason, 'closed: #2');
  assert.equal(p.head(), before);
  const next = p.tick().json;
  assert.equal(next.state, 'testing');
  assert.deepEqual(next.prs, [1]);
  assert.deepEqual(p.writes('comment'), [], 'a closed pull request is told nothing');
});

test('the watch\'s read of GitHub leaves a listed member\'s run alone, counts a label taken off as closed, and cancels nothing when it fails', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const batch = p.tick().json;
  p.run(`land/${batch.batch}`, { databaseId: 15, headSha: batch.tip_sha, status: 'in_progress', conclusion: null });
  const ticksToRead = () => { for (let tick = 1; tick < WATCH_PULLS_EVERY; tick++) assert.equal(p.tick().json.state, 'testing'); };
  // Every member still listed: the read happens and the run goes on.
  const read = p.writes('list').length;
  ticksToRead();
  assert.equal(p.tick().json.state, 'testing');
  assert.equal(p.writes('list').length, read + 1);
  assert.deepEqual(p.writes('cancel'), []);
  // The label comes off, and the read at the next bound fails: the tick reports it, with the run and the record as they were.
  p.rows[0].labels = [];
  p.save();
  ticksToRead();
  writeFileSync(join(p.stub, 'fail-list'), '');
  const failed = p.tick();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /gh pr list: gh stub: list failed/);
  assert.deepEqual(p.writes('cancel'), []);
  assert.equal(p.record(batch.batch).state, 'testing');
  assert.equal(p.has(`refs/heads/land/${batch.batch}`), true);
  // The next tick reads again, not a whole bound later.
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'rebuild');
  assert.equal(r.json.reason, 'closed: #1');
  assert.deepEqual(p.writes('cancel').map((w) => w.run), [15]);
});

test('a red batch reruns its failing files on the batch and the base, asks ci-failure-class, and evicts only the confirmed culprit', (t) => {
  const p = lander(t);
  p.pr(1, { 'checks/one.test.mjs': PASS });
  p.pr(2, { 'checks/two.test.mjs': FAIL });
  p.pr(3, { 'checks/three.test.mjs': PASS });
  const before = p.head();
  const batch = p.tick().json;
  assert.deepEqual(batch.prs, [1, 2, 3]);
  p.red(batch, ['checks/two.test.mjs']);
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'red');
  assert.equal(r.json.evicted, 2);
  assert.equal(p.head(), before, 'a red batch lands nothing');
  const record = p.record(batch.batch);
  assert.deepEqual(record.red.batch_failing, ['checks/two.test.mjs']);
  assert.deepEqual(record.red.base_failing, []);
  assert.equal(record.red.gate.id, 'ci-failure-class');
  assert.equal(record.red.gate.verdict, 'regression', 'the failing test is one the batch adds');
  assert.deepEqual(p.writes('unlabel').map((w) => w.number), [2]);
  const [told] = p.writes('comment');
  assert.equal(told.number, 2);
  assert.match(told.body, /^red-at-landing: batch/);
  assert.ok(told.body.includes('checks/two.test.mjs'));
  assert.equal(p.has(`refs/heads/land/${batch.batch}`), false);
  const next = p.tick().json;
  assert.deepEqual(next.prs, [1, 3], 'the rest rebuild');
  assert.equal(next.state, 'testing');
});

test('an existing test a pull request breaks is its failure too, though the gate abstains: the oracle confirms the culprit', (t) => {
  const p = lander(t);
  p.moveBase({ 'checks/old.test.mjs': PASS });
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'checks/old.test.mjs': FAIL });
  const batch = p.tick().json;
  p.red(batch, ['checks/old.test.mjs']);
  const r = p.tick();
  assert.equal(r.json.evicted, 2);
  assert.equal(p.record(batch.batch).red.gate.verdict, 'abstain');
});

test('a failure the base shares evicts nobody and holds the lander until the base moves', (t) => {
  const p = lander(t);
  p.moveBase({ 'checks/old.test.mjs': FAIL });
  p.pr(1, { 'one.txt': '1\n' });
  const before = p.head();
  const batch = p.tick().json;
  p.red(batch, ['checks/old.test.mjs']);
  const r = p.tick();
  assert.equal(r.json.state, 'held');
  assert.equal(r.json.reason, 'pre-existing');
  assert.deepEqual(p.writes('unlabel'), []);
  assert.equal(p.head(), before);
  assert.equal(p.record(batch.batch).red.gate.verdict, 'pre-existing');
  assert.equal(p.tick().json.state, 'held', 'still, with no new tip');
  assert.equal(p.has(`refs/heads/land/${batch.batch}`), false);
  p.moveBase({ 'checks/old.test.mjs': PASS }, 'the fix');
  const next = p.tick().json;
  assert.equal(next.state, 'testing');
  assert.notEqual(next.batch, batch.batch);
});

test('a failure the oracle cannot reproduce reruns the failed jobs once, then a green attempt lands', (t) => {
  const p = lander(t);
  p.pr(1, { 'checks/ok.test.mjs': PASS });
  const batch = p.tick().json;
  p.red(batch, ['checks/ok.test.mjs']);
  const r = p.tick();
  assert.equal(r.json.state, 'testing');
  assert.equal(r.json.reason, 'not-reproduced');
  assert.deepEqual(p.writes('rerun').map((w) => w.run), [500]);
  assert.equal(p.tick().json.state, 'testing', 'the rerun is going');
  p.run(`land/${batch.batch}`, { databaseId: 500, headSha: batch.tip_sha, conclusion: 'success', attempt: 2 });
  assert.equal(p.tick().json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);
});

test('a second unreproduced red is held for the operator, never landed', (t) => {
  const p = lander(t);
  p.pr(1, { 'checks/ok.test.mjs': PASS });
  const before = p.head();
  const batch = p.tick().json;
  p.red(batch, ['checks/ok.test.mjs']);
  p.tick();
  p.run(`land/${batch.batch}`, { databaseId: 500, headSha: batch.tip_sha, conclusion: 'failure', attempt: 2, jobs: failedJobs(LINUX), log: tapLog(LINUX, ['checks/ok.test.mjs']) });
  const r = p.tick();
  assert.equal(r.json.state, 'held');
  assert.equal(r.json.reason, 'not-reproduced');
  assert.equal(p.writes('rerun').length, 1);
  assert.equal(p.head(), before);
});

test('a failed job whose log names no test file evicts nobody: it is held', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const batch = p.tick().json;
  p.run(`land/${batch.batch}`, { databaseId: 500, headSha: batch.tip_sha, conclusion: 'failure', jobs: failedJobs(LINUX), log: `${LINUX}\tlint\t2026-11-08T00:00:00.0000000Z shellcheck said no` });
  const r = p.tick();
  assert.equal(r.json.state, 'held');
  assert.equal(r.json.reason, `unclassified: ${LINUX}`, 'no step is marked failed, so the job alone is named');
  assert.deepEqual(p.writes('unlabel'), []);
});

test('a job that fails before its test step is retried once, then held with the step named', (t) => {
  const jobs = [...SHARDS.map((j) => shardJob(j, SETUP)), VERDICT];
  // readRed and redAction over the run's jobs and log.
  const red = readRed(jobs, setupLog(SHARDS));
  assert.deepEqual([red.neverRan, red.setup, red.files], [false, true, []]);
  assert.deepEqual(red.steps, SHARDS.map((job) => ({ job, step: SETUP, setup: true, named: false })));
  assert.deepEqual(redAction({ red, gate: audit }), { do: 'retry', reason: 'infrastructure' });
  assert.deepEqual(redAction({ red, gate: audit, retried: 1 }), { do: 'hold', reason: SETUP_HOLD });
  // The tick: the failed jobs are rerun once, and a second setup failure holds, naming the job and the step.
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const before = p.head();
  const batch = p.tick().json;
  p.run(`land/${batch.batch}`, { databaseId: 600, headSha: batch.tip_sha, conclusion: 'failure', jobs, log: setupLog(SHARDS) });
  const retried = p.tick();
  assert.equal(retried.status, 0, retried.stderr);
  assert.deepEqual([retried.json.state, retried.json.reason], ['testing', 'infrastructure']);
  assert.deepEqual(p.writes('rerun').map((w) => w.run), [600]);
  p.run(`land/${batch.batch}`, { databaseId: 600, headSha: batch.tip_sha, conclusion: 'failure', attempt: 2, jobs, log: setupLog(SHARDS) });
  const held = p.tick();
  assert.equal(held.status, 0, held.stderr);
  assert.deepEqual([held.json.state, held.json.reason], ['held', SETUP_HOLD]);
  assert.match(held.json.line, /setup: test \(ubuntu-latest, 1\): install Linux encoder confinement runtime/);
  assert.equal(p.writes('rerun').length, 1, 'one retry, not two');
  assert.deepEqual(p.writes('unlabel'), []);
  assert.equal(p.head(), before);
});

test('a setup failure in one shard beside a test failure in another evicts on the test failure, with no retry', (t) => {
  const p = lander(t);
  p.pr(1, { 'checks/one.test.mjs': PASS });
  p.pr(2, { 'checks/two.test.mjs': FAIL });
  const batch = p.tick().json;
  const jobs = [shardJob(SHARDS[0], SETUP), shardJob(SHARDS[1], SUITE), shardJob(SHARDS[2]), VERDICT];
  p.run(`land/${batch.batch}`, { databaseId: 600, headSha: batch.tip_sha, conclusion: 'failure', jobs, log: `${setupLog([SHARDS[0]])}\n${tapLog(SHARDS[1], ['checks/two.test.mjs'])}` });
  const r = p.tick({ ORBIT_LAND_PLATFORM: 'linux' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual([r.json.state, r.json.evicted], ['red', 2]);
  assert.deepEqual(p.writes('rerun'), []);
});

const heldComments = (p) => p.writes('comment').filter((w) => w.body.startsWith('held-at-landing:'));

test('a hold comments once on every pull request it keeps waiting', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const batch = p.tick().json;
  assert.deepEqual(batch.prs, [1, 2]);
  silentRed(p, batch);
  const held = p.tick();
  assert.equal(held.status, 0, held.stderr);
  assert.deepEqual([held.json.state, held.json.reason], ['held', UNCLASSIFIED]);
  const told = heldComments(p);
  assert.deepEqual(told.map((w) => w.number), [1, 2]);
  for (const w of told) {
    assert.match(w.body, new RegExp(`batch ${batch.batch} is held \\(${UNCLASSIFIED.replace(/[()]/g, '\\$&')}\\)`));
    assert.match(w.body, /Run: https:\/\/github\.invalid\/actions\/runs\/700/);
    assert.match(w.body, new RegExp(`until ${p.trunk} moves or the operator runs \`orbit land unhold\``));
  }
  assert.deepEqual(p.writes('unlabel'), [], 'the label stays on: still queued');
  // Two more ticks tell nobody again.
  assert.equal(p.tick().json.state, 'held');
  assert.equal(p.tick().json.state, 'held');
  assert.equal(heldComments(p).length, 2);
  // A later arrival is told once.
  p.pr(3, { 'three.txt': '3\n' });
  const later = p.tick().json;
  assert.deepEqual([later.state, later.waiting], ['held', 3]);
  assert.deepEqual(heldComments(p).map((w) => w.number), [1, 2, 3]);
  p.tick();
  assert.equal(heldComments(p).length, 3);
  // Status prints the hold, its reason and the count waiting behind it.
  const status = p.tick({}, ['status', '--json']).json;
  assert.deepEqual(status.held, { batch: batch.batch, reason: UNCLASSIFIED, waiting: 3, run_url: 'https://github.invalid/actions/runs/700', held_at: status.held.held_at });
  const text = spawnExited(process.execPath, [LAND, 'status'], { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.ok(text.stdout.includes(`held: batch ${batch.batch} (${UNCLASSIFIED}), 3 ready pull requests waiting behind it: orbit land unhold releases it`), text.stdout);
});

test('a hold comment that fails to post leaves the hold recorded and is tried again on the next tick', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const batch = p.tick().json;
  silentRed(p, batch);
  writeFileSync(join(p.stub, 'fail-comment'), '');
  const held = p.tick();
  assert.equal(held.status, 0, held.stderr);
  assert.deepEqual([held.json.state, held.json.untold], ['held', [1]]);
  assert.equal(p.record(batch.batch).state, 'held');
  assert.deepEqual(heldComments(p).map((w) => w.number), [2]);
  const again = p.tick().json;
  assert.equal(again.untold, undefined);
  assert.deepEqual(heldComments(p).map((w) => w.number), [2, 1]);
});

test('unhold releases a held batch and can put one pull request first', (t) => {
  const unhold = (p, ...args) => p.tick({}, ['unhold', ...args, '--json']);
  // Nothing held: refused.
  const p = lander(t);
  const none = unhold(p);
  assert.equal(none.status, 2);
  assert.match(none.stderr, /no batch is held on/);
  p.pr(1, { 'one.txt': '1\n' });
  p.pr(2, { 'two.txt': '2\n' });
  const batch = p.tick().json;
  silentRed(p, batch);
  assert.equal(p.tick().json.state, 'held');
  // Another batch named, or a pull request not ready at its pinned head: refused, and the hold stands.
  const other = unhold(p, 'b-000000000000');
  assert.equal(other.status, 2);
  assert.match(other.stderr, new RegExp(`b-000000000000 is not the held batch: ${batch.batch} is`));
  p.pr(4, { 'four.txt': '4\n' }, { statusCheckRollup: [{ name: 'ci-ok', status: 'IN_PROGRESS', conclusion: '' }] });
  const pending = unhold(p, '--with', '4');
  assert.equal(pending.status, 2);
  assert.match(pending.stderr, /#4 is not ready at its pinned head \(ci-ok /);
  const missing = unhold(p, '--with', '99');
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /#99 is not ready at its pinned head \(not open on .* with ready-to-land\)/);
  assert.equal(p.record(batch.batch).state, 'held');
  // Released: the next tick builds the same batch again and waits for a new run, not the one that held it.
  const released = unhold(p, batch.batch);
  assert.equal(released.status, 0, released.stderr);
  assert.deepEqual(released.json, { released: batch.batch, reason: UNCLASSIFIED, with: null });
  assert.equal(p.record(batch.batch).state, 'rebuild');
  const rebuilt = p.tick().json;
  assert.deepEqual([rebuilt.state, rebuilt.batch], ['testing', batch.batch]);
  assert.ok(p.has(`refs/heads/land/${batch.batch}`));
  assert.match(p.tick().json.line, /its run has not started/, 'run 700 judged the tip before the release');
  p.green(batch, 701);
  assert.equal(p.tick().json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);

  // --with: the fix goes alone, first; red again, it holds once more and nothing loops.
  const q = lander(t);
  q.pr(1, { 'one.txt': '1\n' });
  q.pr(2, { 'two.txt': '2\n' });
  const first = q.tick().json;
  silentRed(q, first);
  assert.equal(q.tick().json.state, 'held');
  q.pr(3, { 'fix.txt': 'fix\n' });
  assert.equal(q.tick().json.waiting, 3);
  const withFix = unhold(q, '--with', '#3');
  assert.equal(withFix.status, 0, withFix.stderr);
  assert.equal(withFix.json.with.number, 3);
  const alone = q.tick().json;
  assert.deepEqual([alone.state, alone.prs], ['testing', [3]]);
  silentRed(q, alone, 701);
  const reheld = q.tick().json;
  assert.deepEqual([reheld.state, reheld.batch], ['held', alone.batch]);
  const still = q.tick().json;
  assert.deepEqual([still.state, still.batch], ['held', alone.batch]);
  assert.deepEqual(q.landRefs(), [], 'nothing is built again while it holds');
  assert.equal(q.record(first.batch).unhold.used, true);
  // Released once more, the queue goes as it would have: the request to put #3 first is spent.
  assert.equal(unhold(q).status, 0);
  assert.deepEqual(q.tick().json.prs, [1, 2, 3]);
});

test('macOS-only: the macos-only-class gate is asked, and with no macOS to rerun on the batch is held', (t) => {
  const p = lander(t);
  p.pr(1, { 'checks/mac.test.mjs': FAIL });
  const batch = p.tick().json;
  p.red(batch, ['checks/mac.test.mjs'], MACOS);
  const r = p.tick({ ORBIT_LAND_PLATFORM: 'linux' });
  assert.equal(r.json.state, 'held');
  assert.equal(r.json.reason, 'no-macos-rerun');
  assert.equal(p.record(batch.batch).red.gate.id, 'macos-only-class');
});

test('macOS-only: reproduced on macOS and not quarantined is the pull request\'s, and it is evicted', (t) => {
  const p = lander(t);
  p.pr(1, { 'checks/mac.test.mjs': FAIL });
  const batch = p.tick().json;
  p.red(batch, ['checks/mac.test.mjs'], MACOS);
  const r = p.tick({ ORBIT_LAND_PLATFORM: 'darwin' });
  assert.equal(r.json.state, 'red');
  assert.equal(r.json.evicted, 1);
});

test('macOS-only: quarantine permits a bounded retry in enforce, and holds in audit', (t) => {
  const enforce = lander(t, { landing: { darwinQuarantine: ['checks/mac.test.mjs'] }, gates: { modes: { 'macos-only-class': 'enforce' } } });
  enforce.pr(1, { 'checks/mac.test.mjs': PASS });
  const batch = enforce.tick().json;
  enforce.red(batch, ['checks/mac.test.mjs'], MACOS);
  const r = enforce.tick({ ORBIT_LAND_PLATFORM: 'linux' });
  assert.equal(r.json.state, 'testing');
  assert.equal(r.json.reason, 'timing-flake');
  assert.notEqual(enforce.head(), batch.tip_sha);
  assert.equal(enforce.writes('rerun').length, 1);
  enforce.run(`land/${batch.batch}`, { databaseId: 500, headSha: batch.tip_sha, conclusion: 'success', attempt: 2 });
  assert.equal(enforce.tick().json.state, 'landed');
  assert.equal(enforce.head(), batch.tip_sha);
  const audit = lander(t, { landing: { darwinQuarantine: ['checks/mac.test.mjs'] } });
  audit.pr(1, { 'checks/mac.test.mjs': FAIL });
  const held = audit.tick().json;
  audit.red(held, ['checks/mac.test.mjs'], MACOS);
  const before = audit.head();
  const verdict = audit.tick({ ORBIT_LAND_PLATFORM: 'darwin' });
  assert.equal(verdict.json.state, 'held');
  assert.equal(verdict.json.reason, 'quarantined');
  assert.equal(audit.head(), before);
});

test('a flake that stays red after its one retry holds even without branch protection', (t) => {
  const p = lander(t, { landing: { quarantine: ['checks/f.test.mjs'] }, gates: { modes: { 'ci-failure-class': 'enforce' } } });
  p.pr(1, { 'checks/f.test.mjs': PASS });
  const before = p.head();
  const batch = p.tick().json;
  p.red(batch, ['checks/f.test.mjs']);
  assert.equal(p.tick().json.reason, 'flake');
  assert.equal(p.head(), before);
  assert.equal(p.writes('rerun').length, 1);
  p.run(`land/${batch.batch}`, { databaseId: 500, headSha: batch.tip_sha, conclusion: 'failure', attempt: 2,
    jobs: failedJobs(LINUX), log: tapLog(LINUX, ['checks/f.test.mjs']) });
  const r = p.tick();
  assert.equal(r.json.state, 'held');
  assert.equal(r.json.reason, 'flake');
  assert.equal(p.head(), before);
  assert.equal(p.writes('rerun').length, 1);
});

test('the second red in a row on one pull request with the same files says test-failure, for the operator', (t) => {
  const p = lander(t);
  const first = p.pr(1, { 'checks/one.test.mjs': FAIL });
  const batch = p.tick().json;
  p.red(batch, ['checks/one.test.mjs']);
  assert.equal(p.tick().json.evicted, 1);
  assert.doesNotMatch(p.writes('comment')[0].body, /test-failure/);
  // The author pushes again, still failing, and pins the new head.
  p.git('-C', p.main, 'switch', '-q', '-c', 'again', first);
  writeFileSync(join(p.main, 'note.txt'), 'tried\n');
  p.git('-C', p.main, 'add', 'note.txt');
  p.git('-C', p.main, 'commit', '-q', '-m', 'again');
  const second = p.read('rev-parse', 'HEAD').stdout.trim();
  p.git('-C', p.main, 'push', '-q', 'origin', `again:refs/pull/1/head`);
  p.git('-C', p.main, 'switch', '-q', p.trunk);
  Object.assign(p.rows[0], { headRefOid: second, labels: ['ready-to-land'], comments: [{ body: `ready-to-land: ${second}`, createdAt: OLD, authorAssociation: 'MEMBER' }] });
  p.save();
  p.seen(1, second);   // the settle tick is behind it
  const retry = p.tick().json;
  assert.notEqual(retry.batch, batch.batch);
  p.red(retry, ['checks/one.test.mjs']);
  assert.equal(p.tick().json.evicted, 1);
  assert.match(p.writes('comment').at(-1).body, /test-failure/);
});

test('an evicted head stays out of the queue though its label could not come off, and the next tick says so', (t) => {
  const p = lander(t);
  p.pr(1, { 'checks/one.test.mjs': FAIL });
  const batch = p.tick().json;
  p.red(batch, ['checks/one.test.mjs']);
  writeFileSync(join(p.stub, 'fail-edit'), '');
  const r = p.tick();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /remove the label from #1/);
  assert.equal(p.record(batch.batch).state, 'red');
  const after = p.tick();
  assert.equal(after.status, 0, after.stderr);
  assert.deepEqual(p.writes('unlabel').map((w) => w.number), [1]);
  assert.equal(after.json.state, 'idle');
});

test('red base: main\'s last judged red run pauses a new batch; a run in progress is not a verdict; a green one lifts it', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  p.run(p.trunk, { databaseId: 100, headSha: p.head(), conclusion: 'failure', jobs: failedJobs(LINUX), log: tapLog(LINUX, ['checks/old.test.mjs']) });
  const paused = p.tick();
  assert.equal(paused.json.state, 'paused');
  assert.equal(paused.json.run_id, 100);
  assert.deepEqual(p.records(), []);
  p.run(p.trunk, { databaseId: 101, headSha: p.head(), status: 'in_progress', conclusion: null });
  assert.equal(p.tick().json.state, 'paused', 'in progress leaves the last judged verdict standing');
  p.run(p.trunk, { databaseId: 102, headSha: p.head(), conclusion: 'success', jobs: [] });
  assert.equal(p.tick().json.state, 'testing');
});

test('red base: a green batch waits while main\'s run has gone red under it', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const before = p.head();
  const batch = p.tick().json;
  p.green(batch);
  p.run(p.trunk, { databaseId: 100, headSha: before, conclusion: 'failure', jobs: failedJobs(LINUX), log: tapLog(LINUX, ['checks/old.test.mjs']) });
  const r = p.tick();
  assert.equal(r.json.state, 'testing');
  assert.equal(r.json.reason, 'red-base');
  assert.equal(p.head(), before);
});

test('red base: pre-existing on the base and all quarantined goes on; quarantined but passing there, or unquarantined, stays paused', (t) => {
  const covered = lander(t, { landing: { quarantine: ['checks/old.test.mjs'] } });
  covered.moveBase({ 'checks/old.test.mjs': FAIL });
  covered.pr(1, { 'one.txt': '1\n' });
  covered.run(covered.trunk, { databaseId: 100, headSha: covered.head(), conclusion: 'failure', jobs: failedJobs(LINUX), log: tapLog(LINUX, ['checks/old.test.mjs']) });
  assert.equal(covered.tick().json.state, 'testing');
  const passing = lander(t, { landing: { quarantine: ['checks/old.test.mjs'] } });
  passing.moveBase({ 'checks/old.test.mjs': PASS });
  passing.pr(1, { 'one.txt': '1\n' });
  passing.run(passing.trunk, { databaseId: 100, headSha: passing.head(), conclusion: 'failure', jobs: failedJobs(LINUX), log: tapLog(LINUX, ['checks/old.test.mjs']) });
  assert.equal(passing.tick().json.state, 'paused');
  const bare = lander(t);
  bare.moveBase({ 'checks/old.test.mjs': FAIL });
  bare.pr(1, { 'one.txt': '1\n' });
  bare.run(bare.trunk, { databaseId: 100, headSha: bare.head(), conclusion: 'failure', jobs: failedJobs(LINUX), log: tapLog(LINUX, ['checks/old.test.mjs']) });
  assert.equal(bare.tick().json.state, 'paused');
});

test('a failed gh run list is reported with exit 1 and moves nothing', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': '1\n' });
  const batch = p.tick().json;
  const before = p.head();
  writeFileSync(join(p.stub, 'bin', 'gh'), '#!/bin/sh\necho "gh: not logged in" >&2\nexit 1\n');
  const r = p.tick();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /read the runs on land\//);
  assert.equal(p.head(), before);
  assert.equal(p.record(batch.batch).state, 'testing', 'kept for the next tick');
});


/** A machine whose Actions billing cache holds one reading: `spending(net, budget)` replaces it. */
function billing(p) {
  const configDir = join(p.env.HOME, '.config', 'orbit');
  const cacheDir = join(p.env.HOME, '.cache', 'orbit');
  mkdirSync(configDir, { recursive: true });
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(join(configDir, 'tokens.json'), JSON.stringify({ github: { org: 'fixture' } }));
  return (net, budget = 100) => {
    const at = Date.now(), { period } = billingMonth(at);
    writeFileSync(join(cacheDir, 'tokens-gh-billing.json'), JSON.stringify({ at, period, scope: 'organizations/fixture',
      reading: { at, period, net, budget, blocked: false } }));
  };
}

test('Actions governor holds new batches above 95% but allows an already tested batch to finish', (t) => {
  const p = lander(t);
  const spending = billing(p);
  p.pr(1, { 'one.txt': 'one' });
  spending(96);
  const held = p.tick();
  assert.equal(held.json.reason, 'actions-allocation');
  assert.equal(p.records().length, 0);
  spending(90);
  const batch = p.tick().json;
  assert.equal(batch.reason, 'max-wait');
  p.green(batch);
  spending(96);
  assert.equal(p.tick().json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);
});

const pausedComments = (p) => p.writes('comment').filter((w) => w.body.startsWith('paused-at-landing:'));
const tickLog = (p) => readFileSync(join(p.env.ORBIT_STATE_DIR, 'land', 'log.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.event === 'tick');

test('a spending pause logs what it read and tells the pull requests it holds', (t) => {
  // The reading, as the governor judges it: known, unknown, and 85%, where the size stays as configured.
  assert.deepEqual(spendingGovernor({ net: 192, budget: 200 }), { state: 'held', net: 192, budget: 200, pct: 96, blocked: false, size: 3, held: true, reason: 'actions-allocation' });
  assert.deepEqual(spendingGovernor({ reason: 'no allocation' }), { state: 'unknown', net: null, budget: null, pct: null, blocked: false, size: 3, held: false, reason: 'no allocation' });
  assert.deepEqual(spendingGovernor({ net: 85, budget: 100 }), { state: 'known', net: 85, budget: 100, pct: 85, blocked: false, size: 3, held: false, reason: null });

  const p = lander(t);
  const spending = billing(p);
  // An unknown reading neither pauses nor reads as zero: the queue is read and the settle goes on as on any tick.
  const unknown = p.tick().json;
  assert.deepEqual([unknown.state, unknown.governor.state, unknown.governor.net, unknown.governor.pct], ['idle', 'unknown', null, null]);
  for (const n of [1, 2, 3]) p.pr(n, { [`f${n}.txt`]: `${n}\n` });
  spending(192, 200);
  // The comment on #2 fails once: the tick still passes, and the next tick tells it.
  writeFileSync(join(p.stub, 'fail-comment'), '');
  const first = p.tick();
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual([first.json.state, first.json.reason, first.json.ready, first.json.waiting, first.json.untold], ['paused', 'actions-allocation', [1, 2, 3], 3, [1]]);
  assert.deepEqual(pausedComments(p).map((w) => w.number), [2, 3]);
  const second = p.tick().json;
  assert.equal(second.untold, undefined);
  assert.equal(p.tick().json.state, 'paused');
  assert.deepEqual(pausedComments(p).map((w) => w.number), [2, 3, 1], 'three ticks, one comment each');
  for (const w of pausedComments(p)) {
    assert.match(w.body, /Actions spending is at 96\.0% of the budget \(192 of 200\), over the 95% limit/);
    assert.match(w.body, /no new batch run and no direct landing/);
    assert.match(w.body, /ends when spending is at or below 95% of the budget.*a raised budget, or a new billing period/);
  }
  assert.deepEqual(p.records(), [], 'nothing was put under test');
  assert.deepEqual(p.writes('unlabel'), [], 'the label stays on: still queued');
  // The log carries the two numbers behind the percentage, and how many pull requests the pause holds.
  const paused = tickLog(p).at(-1);
  assert.deepEqual([paused.governor.net, paused.governor.budget, paused.governor.pct, paused.waiting, paused.ready], [192, 200, 96, 3, [1, 2, 3]]);
  // Status prints the same.
  const status = p.tick({}, ['status', '--json']).json;
  assert.deepEqual(status.spending_pause, { since: status.spending_pause.since, reason: 'actions-allocation', net: 192, budget: 200, pct: 96, waiting: 3 });
  const text = spawnExited(process.execPath, [LAND, 'status'], { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.ok(text.stdout.includes('paused: Actions spending is at 96.0% of the budget (192 of 200), over the 95% limit: no new batch run or direct landing, 3 ready pull requests held since '), text.stdout);
  // The budget rises and spend does not fall: the log says which. At 85% the batch is the configured size, not 4.
  p.pr(4, { 'f4.txt': '4\n' });
  spending(212.5, 250);
  const batch = p.tick().json;
  assert.deepEqual([batch.state, batch.reason, batch.prs], ['testing', 'full', [1, 2, 3]]);
  assert.deepEqual([batch.governor.net, batch.governor.budget, batch.governor.pct, batch.governor.size], [212.5, 250, 85, 3]);
  assert.equal(p.record(batch.batch).size, 3);
  assert.deepEqual(tickLog(p).at(-1).governor, batch.governor);
  assert.equal(p.tick({}, ['status', '--json']).json.spending_pause, null, 'the pause is over');
  assert.equal(pausedComments(p).length, 3);
});

test('an unverified lease renewal prevents batch creation even when origin still holds the lease', (t) => {
  const p = lander(t);
  p.pr(1, { 'one.txt': 'one' });
  const before = p.head();
  const hook = join(p.origin, 'hooks', 'pre-receive');
  writeFileSync(hook, `#!/bin/sh
while read -r old new ref; do
  if [ "$ref" = refs/orbit/land-lease ] && [ "$old" != 0000000000000000000000000000000000000000 ] && [ "$new" != 0000000000000000000000000000000000000000 ]; then
    echo 'fixture renewal unavailable' >&2
    exit 1
  fi
done
exit 0
`);
  chmodSync(hook, 0o755);
  spawnExited('git', ['-C', p.origin, 'config', '--unset', 'core.hooksPath'], { env: p.env });
  const result = p.tick();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /renew the lease/);
  assert.equal(p.records().length, 0);
  assert.equal(p.head(), before);
});


test('a flake verdict cannot override an unclassified failure or a reproduced regression', () => {
  const gate = { mode: 'enforce', verdict: 'flake' };
  assert.deepEqual(redAction({ red: { ...known, incomplete: true }, gate }), { do: 'hold', reason: 'unclassified' });
  assert.deepEqual(redAction({ red: known, batch: { failing: ['a'] }, base: { failing: [] }, gate }),
    { do: 'bisect', files: ['a'] });
});


test('status is read-only and stop persists until an explicit start resumes the saved batch', (t) => {
  const p = lander(t);
  const state = join(p.env.ORBIT_STATE_DIR, 'land');
  const status = p.tick({}, ['status', '--json']);
  assert.equal(status.status, 0);
  assert.equal(status.json.running, false);
  assert.equal(status.json.remote_lease.sha, null);
  assert.equal(existsSync(state), false, 'status creates no local state');
  p.pr(1, { 'one.txt': 'one' });
  const batch = p.tick().json;
  const before = p.head();
  // No lander is running, so a plain stop has nothing to drain the batch; --now names what it leaves behind.
  assert.deepEqual(p.tick({}, ['stop', '--json']).json, { stop_requested: true, now: false, running: false, draining: null, abandoned: null });
  assert.deepEqual(p.tick({}, ['stop', '--now', '--json']).json, { stop_requested: true, now: true, running: false, draining: null, abandoned: { batch: batch.batch, run_id: null } });
  p.green(batch);
  assert.equal(p.tick().status, 0);
  assert.equal(p.head(), before, 'a saved stop --now prevents a tick from landing');
  const stopped = p.tick({}, ['status', '--json']).json;
  assert.deepEqual([stopped.stop_requested, stopped.stop_now], [true, true]);
  assert.equal(stopped.batches[0].state, 'testing');
  const resumed = p.tick({}, ['start', '--once', '--json']);
  assert.equal(resumed.json.batch, batch.batch);
  assert.equal(resumed.json.state, 'landed');
  assert.equal(p.head(), batch.tip_sha);
  assert.equal(existsSync(join(state, 'STOP')), false);
  assert.equal(existsSync(join(state, 'STOP_NOW')), false);
});

test('bisect uses binary search to identify every culprit position in O(log N) reruns and returns null on error', () => {
  const merges = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5'];
  const prs = merges.map((_, i) => ({ number: i + 1, head_sha: `h${i}` }));
  const record = { base_sha: 'base', tip_sha: 'm5', prs };
  const git = (args) => args[0] === 'rev-list' ? { code: 0, stdout: `${merges.join('\n')}\n`, stderr: '' } : { code: 1, stdout: '', stderr: 'unexpected' };
  for (let culprit = 0; culprit < merges.length; culprit++) {
    const probed = [];
    let renews = 0;
    const ctx = { git, renew() { renews++; } };
    const found = bisect(ctx, record, ['a.test.mjs'], {
      rerun(_ctx, sha, files) {
        probed.push(sha);
        const idx = merges.indexOf(sha);
        return { failing: idx >= culprit ? files : [] };
      },
    });
    assert.deepEqual(found, { pr: prs[culprit], prefix_sha: merges[culprit], files: ['a.test.mjs'] }, `culprit ${culprit}`);
    assert.ok(probed.length <= 3, `binary search probed ${probed.length} prefixes for culprit ${culprit}`);
    assert.ok(!probed.includes('m5'), 'never re-tests tip');
    assert.equal(renews, probed.length);
  }
  assert.equal(bisect({ git, renew() {} }, record, ['a.test.mjs'], { rerun: () => ({ error: 'timed out' }) }), null);
});

test('rerunFiles symlinks main node_modules when package-lock.json matches and falls back to npm ci when it differs', (t) => {
  const p = lander(t);
  const lock = JSON.stringify({ name: 'fixture', lockfileVersion: 3, packages: {} });
  p.moveBase({ 'package-lock.json': lock, 'checks/mod.test.mjs': "import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; test('reads sentinel', () => assert.equal(readFileSync('node_modules/sentinel.txt', 'utf8'), 'ok'));\n" });
  mkdirSync(join(p.main, 'node_modules'), { recursive: true });
  writeFileSync(join(p.main, 'node_modules', 'sentinel.txt'), 'ok');
  const npmLog = join(p.stub, 'npm-calls.log');
  writeFileSync(join(p.stub, 'bin', 'npm'), `#!/bin/sh\necho "$*" >> ${JSON.stringify(npmLog)}\nmkdir -p node_modules\nprintf 'ok' > node_modules/sentinel.txt\n`);
  chmodSync(join(p.stub, 'bin', 'npm'), 0o755);
  const ctx = { main: p.main, env: p.env, git: gitIn(p.main, p.env), project: { landing: { rerun: 'node --test' } } };
  const same = rerunFiles(ctx, p.head(), ['checks/mod.test.mjs']);
  assert.deepEqual(same, { failing: [] });
  assert.equal(existsSync(npmLog), false, 'matching lockfile symlinks main node_modules without invoking npm ci');
  assert.equal(readFileSync(join(p.main, 'node_modules', 'sentinel.txt'), 'utf8'), 'ok', 'cleanup leaves main node_modules intact');
  // Changed lockfile falls back to npm ci --prefer-offline --no-audit --no-fund.
  writeFileSync(join(p.main, 'package-lock.json'), `${lock}\n`);
  const diff = rerunFiles(ctx, p.head(), ['checks/mod.test.mjs']);
  assert.deepEqual(diff, { failing: [] });
  assert.equal(readFileSync(npmLog, 'utf8').trim(), 'ci --prefer-offline --no-audit --no-fund');
});

test('an idle tick with zero ready PRs returns early without querying base workflow runs', (t) => {
  const p = lander(t);
  // Make `gh run list` fail if called; an idle tick with 0 PRs must never call it.
  const ghPath = join(p.stub, 'bin', 'gh');
  const orig = readFileSync(ghPath, 'utf8');
  writeFileSync(ghPath, `#!/bin/sh\nif [ "$1" = "run" ] && [ "$2" = "list" ]; then echo "unexpected runsOn call" >&2; exit 1; fi\n${orig.replace(/^#!\/bin\/sh\n/, '')}`);
  chmodSync(ghPath, 0o755);
  const r = p.tick();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.json.state, 'idle');
  assert.equal(r.json.reason, 'nothing-ready');
});
