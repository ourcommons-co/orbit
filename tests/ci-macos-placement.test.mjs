// Where macOS runs in .github/workflows/test.yml: the workflow is parsed, and its own step scripts run the way the
// runner runs them, against scratch folders with gh stubbed at the process boundary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { proofFacts, required } from './helpers/proof-fixture.mjs';
import { gather, judge, judgeProof } from '../chain/base-verdict.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const wf = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
const subset = wf.jobs['test-macos-subset'], full = wf.jobs['test-macos-full'];
const LIST = 'tests/fixtures/darwin-tests.json';
const darwin = JSON.parse(readFileSync(join(ROOT, LIST), 'utf8'));
const TIP = 'a'.repeat(40);

function scratch(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-macos-placement-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, env: { ...withoutOrbitEnv(), HOME: dir } };
}

function bash(script, cwd, env, dir) {
  const file = join(dir, 'step.sh');
  writeFileSync(file, script);
  return spawnExited('bash', ['--noprofile', '--norc', '-eo', 'pipefail', file], { cwd, env, encoding: 'utf8' });
}

test('pull requests run no macOS: MACOS_ON_PR is false and no macOS job accepts their event', () => {
  assert.equal(wf.jobs['ci-ok'].steps[0].env.MACOS_ON_PR, 'false');
  assert.ok(!wf.jobs['test-macos'], 'two jobs replace it');
  for (const job of [subset, full]) assert.doesNotMatch(String(job.if), /pull_request/);
});

// The subset's condition in the MACOS_ON_LANDING placement: every push to main or land/** and every merge group, unless a
// run on this exact commit proved it. With the flag 'false' the job's condition is false and ci-ok wants it skipped.
const LANDING_IF = "(github.event_name == 'push' || github.event_name == 'merge_group') && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven_via != 'sha' && vars.CI_MACOS_RUNNER == ''";

test('landing trees run no macOS unless MACOS_ON_LANDING is true', t => {
  const step = wf.jobs['ci-ok'].steps[0];
  assert.equal(step.env.MACOS_ON_LANDING, 'false', 'the placement since 2026-11-11: the subset is off the landing path');
  assert.deepEqual(wf.on.push.branches, ['main', 'land/**']);
  assert.equal(subset.if, step.env.MACOS_ON_LANDING === 'true' ? `(${LANDING_IF})` : `false && (${LANDING_IF})`, 'the job\'s own condition follows the flag');
  assert.equal(subset.needs, 'scope');
  assert.equal(subset['timeout-minutes'], 15);
  assert.ok(!subset.steps.some(s => s.env?.ORBIT_PERF_CHECK), 'the isolated budgets stay with the full run');
  // ci-ok's own script over both values, for each event. The shards decide a landing tree either way.
  const { dir, env } = scratch(t);
  const base = { ...env, MACOS_ON_PR: 'false', SCOPE_RESULT: 'success', BACKLOG_ONLY: 'false', PROVEN: 'false', PROVEN_VIA: 'none', FALL_OPEN: '',
    BACKLOG_RESULT: 'skipped', PRESCREEN_RESULT: 'skipped', TEST_RESULT: 'success', MACOS_FULL_RESULT: 'skipped' };
  const check = over => bash(step.run, dir, { ...base, ...over }, dir).status;
  const results = ['success', 'failure', 'cancelled', 'skipped', 'abandoned'];
  for (const EVENT of ['push', 'merge_group']) {
    for (const MACOS_RESULT of results) {
      assert.equal(check({ EVENT, MACOS_ON_LANDING: 'false', MACOS_RESULT }), MACOS_RESULT === 'skipped' ? 0 : 1, `${EVENT}, landing off, subset ${MACOS_RESULT}`);
      assert.equal(check({ EVENT, MACOS_ON_LANDING: 'true', MACOS_RESULT }), MACOS_RESULT === 'success' ? 0 : 1, `${EVENT}, landing on, subset ${MACOS_RESULT}`);
    }
    assert.equal(check({ EVENT, MACOS_ON_LANDING: 'false', TEST_RESULT: 'failure', MACOS_RESULT: 'skipped' }), 1, `${EVENT}: a red shard still fails with no macOS`);
    for (const MACOS_ON_LANDING of ['', 'garbage', 'TRUE', 'off']) for (const MACOS_RESULT of ['skipped', 'success']) {
      assert.equal(check({ EVENT, MACOS_ON_LANDING, MACOS_RESULT }), 1, `${EVENT}: MACOS_ON_LANDING ${JSON.stringify(MACOS_ON_LANDING)} is neither value, so nothing passes`);
    }
  }
  for (const MACOS_ON_LANDING of ['false', 'true']) {
    // A pull request is MACOS_ON_PR's business under either value.
    assert.equal(check({ EVENT: 'pull_request', MACOS_ON_LANDING, FALL_OPEN: 'true', MACOS_RESULT: 'skipped' }), 0);
    assert.equal(check({ EVENT: 'pull_request', MACOS_ON_LANDING, FALL_OPEN: 'true', MACOS_RESULT: 'success' }), 1);
    // A proven push: an exact-SHA run excuses the subset either way; a tested tree follows the landing rule.
    const proven = { EVENT: 'push', PROVEN: 'true', TEST_RESULT: 'skipped', MACOS_ON_LANDING };
    assert.equal(check({ ...proven, PROVEN_VIA: 'sha', MACOS_RESULT: 'skipped' }), 0);
    assert.equal(check({ ...proven, PROVEN_VIA: 'sha', MACOS_RESULT: 'success' }), 1);
    const wanted = MACOS_ON_LANDING === 'true' ? 'success' : 'skipped';
    assert.equal(check({ ...proven, PROVEN_VIA: 'tree', MACOS_RESULT: wanted }), 0, `landing ${MACOS_ON_LANDING}: a tested tree wants the subset ${wanted}`);
    assert.equal(check({ ...proven, PROVEN_VIA: 'tree', MACOS_RESULT: wanted === 'success' ? 'skipped' : 'success' }), 1);
  }
});

const FULL_IF = "(github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && (vars.CI_MACOS_RUNNER == '' || github.ref == 'refs/heads/main'))) && needs.scope.outputs.macos_full == 'true'";

// A job condition evaluated the way Actions does for the names these two jobs use: an unset variable is an empty string.
function evalIf(expr, { event, ref = 'refs/heads/main', runner = '', backlogOnly = 'false', provenVia = 'none', macosFull = 'true' }) {
  const ctx = { 'github.event_name': event, 'github.ref': ref, 'vars.CI_MACOS_RUNNER': runner,
    'needs.scope.outputs.backlog_only': backlogOnly, 'needs.scope.outputs.proven_via': provenVia, 'needs.scope.outputs.macos_full': macosFull };
  const js = expr.replace(/\b(?:github|vars|needs)\.[\w.]+/g, name => { assert.ok(name in ctx, `${name} is outside what this test evaluates`); return `ctx[${JSON.stringify(name)}]`; })
    .replace(/==/g, '===').replace(/!=/g, '!==');
  return new Function('ctx', `return (${js});`)(ctx);
}

test('an owned macOS runner runs only code already on main', () => {
  const OWNED = 'orbit-mac';
  const subsetOn = String(subset.if).replace(/^false && /, '');
  assert.notEqual(subsetOn, String(subset.if), 'off by default, behind one leading "false && "');
  const events = ['pull_request', 'push', 'merge_group', 'schedule', 'workflow_dispatch'];
  const refs = ['refs/heads/main', 'refs/heads/land/batch-1', 'refs/heads/feat/x', 'refs/pull/9/merge'];
  for (const event of events) for (const ref of refs) for (const MACOS_ON_LANDING of ['false', 'true']) {
    const landingOn = MACOS_ON_LANDING === 'true';
    // The workflow as shipped: the subset is off; with the flag on it follows the landing rule, and a custom label overrides it.
    const placed = over => evalIf(landingOn ? subsetOn : String(subset.if), { event, ref, ...over });
    assert.equal(placed({ runner: OWNED }), false, `custom label, ${event} on ${ref}, landing ${MACOS_ON_LANDING}: no subset, so ci-ok has nothing to wait for`);
    assert.equal(placed({ runner: '' }), landingOn && (event === 'push' || event === 'merge_group'), `hosted, ${event}, landing ${MACOS_ON_LANDING}: as before`);
    // The full run: always on the schedule; on a request, anywhere when hosted and only on main when owned.
    const ran = runner => evalIf(full.if, { event, ref, runner });
    assert.equal(ran(''), event === 'schedule' || event === 'workflow_dispatch', `hosted, ${event} on ${ref}`);
    assert.equal(ran(OWNED), event === 'schedule' || (event === 'workflow_dispatch' && ref === 'refs/heads/main'), `custom label, ${event} on ${ref}`);
  }
  // Scope still has to ask for the run, and a pull-request-trial subset carries the same guard.
  assert.equal(evalIf(full.if, { event: 'schedule', macosFull: 'false' }), false);
  assert.match(subsetOn, /vars\.CI_MACOS_RUNNER == ''/);
  assert.match(String(wf.jobs['ci-ok'].steps[0].env.MACOS_OWNED), /vars\.CI_MACOS_RUNNER != ''/);
});

test('a request on another ref with an owned runner is skipped with its reason, and ci-ok on a land/** push does not wait for the subset', t => {
  const { dir, env } = scratch(t);
  // scope's step: gh must not be reached, and the reason is a workflow notice.
  const ask = wf.jobs.scope.steps.find(s => s.id === 'macos-full');
  const out = join(dir, 'out');
  const bin = join(dir, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho gh called >&2\nexit 9\n', { mode: 0o755 });
  const run = over => { writeFileSync(out, ''); const r = bash(ask.run, dir, { ...env, PATH: `${bin}:${env.PATH}`, GITHUB_OUTPUT: out, GITHUB_REPOSITORY: 'o/r', SHA: TIP, ...over }, dir); return { ...r, output: readFileSync(out, 'utf8') }; };
  const other = run({ EVENT: 'workflow_dispatch', REF: 'refs/heads/feat/x', OWNED_RUNNER: 'orbit-mac' });
  assert.equal(other.status, 0);
  assert.match(other.output, /needed=false/);
  assert.match(String(other.stdout), /::notice title=full macOS run skipped::.*owned runner.*refs\/heads\/feat\/x/);
  assert.doesNotMatch(String(other.stderr), /gh called/);
  assert.match(run({ EVENT: 'workflow_dispatch', REF: 'refs/heads/main', OWNED_RUNNER: 'orbit-mac' }).stderr, /gh called|could not read/, 'on main the earlier-run read still happens');
  assert.match(run({ EVENT: 'workflow_dispatch', REF: 'refs/heads/feat/x', OWNED_RUNNER: '' }).stderr, /gh called|could not read/, 'hosted: any ref asks');
  // ci-ok: a land/** push with the landing flag on and a custom label wants the subset skipped, never success.
  const step = wf.jobs['ci-ok'].steps[0];
  const base = { ...env, MACOS_ON_PR: 'false', SCOPE_RESULT: 'success', BACKLOG_ONLY: 'false', PROVEN: 'false', PROVEN_VIA: 'none', FALL_OPEN: '',
    BACKLOG_RESULT: 'skipped', PRESCREEN_RESULT: 'skipped', TEST_RESULT: 'success', MACOS_FULL_RESULT: 'skipped', MACOS_FULL: 'false' };
  const check = over => bash(step.run, dir, { ...base, ...over }, dir).status;
  for (const EVENT of ['push', 'merge_group']) {
    assert.equal(check({ EVENT, MACOS_ON_LANDING: 'true', MACOS_OWNED: 'true', MACOS_RESULT: 'skipped' }), 0, `${EVENT}: owned, landing on, no subset`);
    assert.equal(check({ EVENT, MACOS_ON_LANDING: 'true', MACOS_OWNED: 'true', MACOS_RESULT: 'success' }), 1, `${EVENT}: a subset on an owned runner is unexpected`);
    assert.equal(check({ EVENT, MACOS_ON_LANDING: 'true', MACOS_OWNED: 'false', MACOS_RESULT: 'skipped' }), 1, `${EVENT}: hosted, landing on still wants it`);
  }
  assert.equal(check({ EVENT: 'pull_request', FALL_OPEN: 'true', MACOS_ON_PR: 'true', MACOS_ON_LANDING: 'false', MACOS_OWNED: 'true', MACOS_RESULT: 'skipped' }), 0, 'a pull request on an owned runner runs no macOS even in the trial placement');
  assert.equal(check({ EVENT: 'push', MACOS_ON_LANDING: 'false', MACOS_OWNED: 'maybe', MACOS_RESULT: 'skipped' }), 1, 'a flag that is neither value passes nothing');
});

test('the full run is on two crons twelve hours apart and on request, only when scope asks for it', () => {
  const crons = wf.on.schedule.map(s => s.cron.split(' '));
  assert.equal(crons.length, 2);
  assert.deepEqual(crons.map(c => c[0]), [crons[0][0], crons[0][0]], 'the same minute');
  assert.equal(Math.abs(Number(crons[0][1]) - Number(crons[1][1])), 12);
  for (const cron of crons) assert.deepEqual(cron.slice(2), ['*', '*', '*'], 'every day');
  assert.ok('workflow_dispatch' in wf.on);
  assert.equal(full.if, FULL_IF);
  assert.equal(full['timeout-minutes'], 60);
  assert.equal(wf.jobs.scope.outputs.macos_full, '${{ steps.macos-full.outputs.needed }}');
});

test('a scheduled or requested run starts no Linux job but scope', () => {
  assert.match(wf.jobs.test.if, /^\(github\.event_name == 'push' \|\| github\.event_name == 'merge_group' \|\| \(github\.event_name == 'pull_request' && /);
  assert.match(wf.jobs.prescreen.if, /^github\.event_name == 'pull_request' && /);
  assert.match(wf.jobs.backlog.if, /== 'true'$/, 'backlog needs an output a scheduled scope leaves false');
});

test('a full run has its own concurrency group; only a pull request cancels a run in progress', () => {
  assert.equal(wf.concurrency.group, "${{ github.workflow }}-${{ (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch') && 'macos-full' || github.ref == 'refs/heads/main' && github.sha || github.ref }}");
  assert.equal(wf.concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");
});

test('the Darwin list seeds every sensitive area, gives each file a reason and names only real test files', () => {
  const files = Object.keys(darwin);
  assert.deepEqual(files, [...files].sort(), 'sorted, so an added file is a one-line diff');
  for (const [file, why] of Object.entries(darwin)) {
    assert.match(file, /^tests\/[^/]+\.test\.mjs$/);
    assert.ok(existsSync(join(ROOT, file)), `${file} exists`);
    assert.ok(typeof why === 'string' && why.trim(), `${file} says why it is on the list`);
  }
  for (const name of ['ops-ui', 'refresh-check-timeout', 'install', 'agent-deck', 'aristotle-session', 'ops-load', 'static-safety']) {
    assert.ok(`tests/${name}.test.mjs` in darwin, name);
  }
  assert.ok(files.length < 30, 'a subset: the full run has the rest');
});

test('the subset step runs the list\'s files and carries the verdict; a bad list fails it, never a green run of nothing', t => {
  const { dir, env } = scratch(t);
  const repo = join(dir, 'repo');
  for (const file of ['tests/helpers/ci-shard.mjs', 'tests/helpers/ci-timings.mjs', 'tests/helpers/backlog-read-audit.mjs', 'tests/fixtures/ci-timings.json', 'chain/base-verdict.mjs', 'plugin/lib']) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    cpSync(join(ROOT, file), join(repo, file), { recursive: true });
  }
  writeFileSync(join(repo, 'package.json'), '{"type":"module"}\n');
  const pass = "import { test } from 'node:test'; test('passes', () => {});\n";
  writeFileSync(join(repo, 'tests/pass.test.mjs'), pass);
  writeFileSync(join(repo, 'tests/listed.test.mjs'), pass);
  writeFileSync(join(repo, 'tests/unlisted.test.mjs'), "import { test } from 'node:test'; test('unlisted', () => { throw new Error('ran'); });\n");
  writeFileSync(join(repo, 'tests/fail.test.mjs'), "import { test } from 'node:test'; test('fails', () => { throw new Error('red'); });\n");
  const step = subset.steps.find(s => s.name === 'Darwin subset');
  const run = list => {
    if (list === null) rmSync(join(repo, LIST), { force: true });
    else writeFileSync(join(repo, LIST), list);
    return bash(step.run, repo, env, dir);
  };
  const green = run(JSON.stringify({ 'tests/pass.test.mjs': 'why', 'tests/listed.test.mjs': 'why' }));
  assert.equal(green.status, 0, green.stdout + green.stderr);
  assert.match(green.stdout, /# CI_SHARD .*"files":\["tests\/listed\.test\.mjs","tests\/pass\.test\.mjs"\]/);
  assert.doesNotMatch(green.stdout, /unlisted/, 'only the list runs');
  assert.notEqual(run(JSON.stringify({ 'tests/fail.test.mjs': 'why' })).status, 0, 'a failing file fails the job');
  for (const bad of [null, '', 'not json', '{}']) assert.notEqual(run(bad).status, 0, `list ${JSON.stringify(bad)} fails`);
});

function askScope(t, { runs, jobs = {} }) {
  const { dir, env } = scratch(t);
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'responses.json'), JSON.stringify({ runs, jobs }));
  writeFileSync(join(dir, 'bin/gh'), `#!/usr/bin/env node
const { appendFileSync, readFileSync } = require('node:fs');
const { runs, jobs } = JSON.parse(readFileSync(process.env.RESPONSES, 'utf8'));
const path = process.argv[3];
appendFileSync(process.env.CALLS, path + '\\n');
const job = /runs\\/(\\d+)\\/jobs\\?filter=latest/.exec(path);
const body = job ? jobs[job[1]] : runs;
if (body === undefined || body === null) process.exit(1);
process.stdout.write(typeof body === 'string' ? body : JSON.stringify(body));
`, { mode: 0o755 });
  const output = join(dir, 'output'), calls = join(dir, 'calls');
  writeFileSync(output, ''); writeFileSync(calls, '');
  const step = wf.jobs.scope.steps.find(s => s.id === 'macos-full');
  const r = bash(step.run, dir, { ...env, PATH: `${join(dir, 'bin')}:${env.PATH}`, RESPONSES: join(dir, 'responses.json'), CALLS: calls, GITHUB_OUTPUT: output, GITHUB_REPOSITORY: 'owner/repo', SHA: TIP, GH_TOKEN: 'fake' }, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return { needed: readFileSync(output, 'utf8').trim(), log: r.stdout, calls: readFileSync(calls, 'utf8').trim().split('\n') };
}
const runRow = (id, event) => ({ id, event });
const jobPage = (name, conclusion) => ({ jobs: [{ name: 'scope', conclusion: 'success' }, { name, conclusion }] });

test('scope skips the full run only on a tip whose own earlier full run went green', t => {
  const green = askScope(t, { runs: { workflow_runs: [runRow(7, 'schedule')] }, jobs: { 7: jobPage('test-macos-full', 'success') } });
  assert.equal(green.needed, 'needed=false');
  assert.match(green.log, /run 7 already passed the full macOS suite/);
  assert.match(green.calls[0], new RegExp(`head_sha=${TIP}`), 'asks about this exact commit');
  const requested = askScope(t, { runs: { workflow_runs: [runRow(7, 'schedule'), runRow(8, 'workflow_dispatch')] }, jobs: { 7: jobPage('test-macos-full', 'failure'), 8: jobPage('test-macos-full', 'success') } });
  assert.equal(requested.needed, 'needed=false', 'a run on request counts, and a red one before it does not hide it');
});

test('scope runs the full suite on a new tip, a red or skipped full run and any answer it cannot read', t => {
  const cases = {
    'no run yet': { runs: { workflow_runs: [] } },
    'a push run, whose subset is not the full suite': { runs: { workflow_runs: [runRow(5, 'push')] }, jobs: { 5: jobPage('test-macos-subset', 'success') } },
    'a red full run': { runs: { workflow_runs: [runRow(7, 'schedule')] }, jobs: { 7: jobPage('test-macos-full', 'failure') } },
    'a cancelled full run': { runs: { workflow_runs: [runRow(7, 'schedule')] }, jobs: { 7: jobPage('test-macos-full', 'cancelled') } },
    'a skipped full run': { runs: { workflow_runs: [runRow(7, 'schedule')] }, jobs: { 7: jobPage('test-macos-full', 'skipped') } },
    'unreadable jobs': { runs: { workflow_runs: [runRow(7, 'schedule')] }, jobs: { 7: null } },
    'malformed jobs': { runs: { workflow_runs: [runRow(7, 'schedule')] }, jobs: { 7: 'not json' } },
  };
  for (const [name, input] of Object.entries(cases)) assert.equal(askScope(t, input).needed, 'needed=true', name);
  for (const [name, runs] of Object.entries({ 'unreadable runs': null, 'malformed runs': 'not json', 'a body with no runs': {} })) {
    const r = askScope(t, { runs });
    assert.equal(r.needed, 'needed=true', name);
    assert.match(r.log, /^::warning .*could not read/m, `${name}: the log says why`);
  }
  assert.deepEqual(askScope(t, cases['a push run, whose subset is not the full suite']).calls.filter(c => c.includes('/jobs')), [], 'a push run is not even read');
});

test('ci-ok on a scheduled or requested run accepts exactly the suite scope asked for, and nothing else running', t => {
  const { dir, env } = scratch(t);
  const step = wf.jobs['ci-ok'].steps[0];
  assert.deepEqual(wf.jobs['ci-ok'].needs, ['scope', 'backlog', 'prescreen', 'test', 'test-macos-subset', 'test-macos-full']);
  assert.equal(step.env.MACOS_RESULT, '${{ needs.test-macos-subset.result }}');
  assert.equal(step.env.MACOS_FULL_RESULT, '${{ needs.test-macos-full.result }}');
  assert.equal(step.env.MACOS_FULL, '${{ needs.scope.outputs.macos_full }}');
  const skipped = { PRESCREEN_RESULT: 'skipped', BACKLOG_RESULT: 'skipped', TEST_RESULT: 'skipped', MACOS_RESULT: 'skipped' };
  const check = over => bash(step.run, dir, { ...env, MACOS_ON_PR: 'false', MACOS_ON_LANDING: 'false', SCOPE_RESULT: 'success', BACKLOG_ONLY: 'false', PROVEN: 'false', FALL_OPEN: '', ...skipped, ...over }, dir).status;
  const results = ['success', 'failure', 'cancelled', 'skipped'];
  for (const EVENT of ['schedule', 'workflow_dispatch']) {
    for (const MACOS_FULL of ['true', 'false', '', 'garbage']) for (const MACOS_FULL_RESULT of results) {
      const pass = (MACOS_FULL === 'true' && MACOS_FULL_RESULT === 'success') || (MACOS_FULL === 'false' && MACOS_FULL_RESULT === 'skipped');
      assert.equal(check({ EVENT, MACOS_FULL, MACOS_FULL_RESULT }), pass ? 0 : 1, JSON.stringify({ EVENT, MACOS_FULL, MACOS_FULL_RESULT }));
    }
    const ran = { EVENT, MACOS_FULL: 'true', MACOS_FULL_RESULT: 'success' };
    assert.equal(check({ ...ran, SCOPE_RESULT: 'failure' }), 1, 'a failed scope fails');
    for (const key of Object.keys(skipped)) assert.equal(check({ ...ran, [key]: 'success' }), 1, `${key}: an unexpected job fails`);
  }
  // A push run has no business running the full suite; the subset stays what its placement requires.
  const push = { EVENT: 'push', FALL_OPEN: '', TEST_RESULT: 'success', MACOS_RESULT: 'skipped', MACOS_FULL_RESULT: 'skipped' };
  assert.equal(check(push), 0);
  assert.equal(check({ ...push, MACOS_FULL_RESULT: 'success' }), 1);
  assert.equal(check({ ...push, MACOS_RESULT: 'success' }), 1, 'a subset this placement never starts is unexpected on a push');
  const placed = { ...push, MACOS_ON_LANDING: 'true', MACOS_RESULT: 'success' };
  assert.equal(check(placed), 0);
  assert.equal(check({ ...placed, MACOS_RESULT: 'failure' }), 1, 'a red subset fails a push that runs it');
  assert.equal(check({ ...placed, MACOS_RESULT: 'skipped' }), 1, 'a skipped subset fails a push that runs it');
  const pr = { EVENT: 'pull_request', FALL_OPEN: 'false', PRESCREEN_RESULT: 'success', MACOS_FULL_RESULT: 'skipped' };
  assert.equal(check(pr), 0, 'a pull request passes with no macOS');
  assert.equal(check({ ...pr, MACOS_RESULT: 'success' }), 1, 'a macOS job on a pull request is unexpected');
});

const mainRun = over => ({ id: 60, event: 'push', status: 'completed', conclusion: 'success', createdAt: '2026-11-06T00:00:00Z', jobs: ['ci-ok', ...required.slice(0, 3), 'test-macos-subset'], ...over });
const onTip = r => ({ reuse: { enabled: false, state: 'disabled' }, now: '2026-11-06T00:05:00Z', chain: [{ sha: TIP, runs: [r] }] });

test('the reader is green on a main run with the three shards and the subset, and without either it is not', () => {
  assert.equal(judge(onTip(mainRun())).status, 'green');
  assert.equal(judge(onTip(mainRun({ jobs: ['ci-ok', ...required] }))).status, 'green', 'a project, or an older tip, still on test-macos');
  // Facts without a placement are a workflow with no flag: a macOS job stays required. tests/base-verdict.test.mjs has the flag's own cases.
  assert.equal(judge({ ...onTip(mainRun({ jobs: ['ci-ok', ...required.slice(0, 3)] })), macos: { onLanding: false, state: 'false' } }).status, 'green', 'landing runs no macOS');
  assert.equal(judge(onTip(mainRun({ jobs: ['ci-ok', ...required.slice(0, 3)] }))).status, 'unknown', 'no macOS evidence');
  assert.equal(judge(onTip(mainRun({ jobs: ['ci-ok', ...required.slice(0, 2), 'test-macos-subset'] }))).status, 'unknown', 'a missing shard');
  assert.equal(judge(onTip(mainRun({ status: 'in_progress', conclusion: null, jobs: [], executing: true }))).status, 'pending');
});

test('a subset GitHub never placed reads as retryable, and one that ran and failed as red', () => {
  const jobs = over => [...required.slice(0, 3).map(name => ({ name, status: 'completed', conclusion: 'success' })),
    { id: 123, name: 'test-macos-subset', status: 'completed', conclusion: 'cancelled', runner_id: 0, steps: [], ...over },
    { name: 'ci-ok', status: 'completed', conclusion: 'failure' }];
  const failed = (list, annotations) => mainRun({ conclusion: 'failure', jobs: required.slice(0, 3), raw: { jobPages: [{ jobs: list }], macosAnnotations: { jobId: 123, annotations } } });
  const notPlaced = [{ annotation_level: 'failure', message: 'The job was not acquired by Runner of type hosted even after multiple attempts' }];
  assert.equal(judge(onTip(failed(jobs(), notPlaced))).status, 'unknown');
  assert.equal(judge(onTip(failed(jobs({ conclusion: 'failure', runner_id: 7, steps: [{ name: 'Set up job' }] }), notPlaced))).status, 'red');
  assert.equal(judge(onTip(failed(jobs(), []))).status, 'red', 'no annotation keeps it red');
});

test('a red scheduled run on main\'s tip does not turn the reader red, since it reads only push and merge-group runs', () => {
  const pushJobs = ['ci-ok', ...required.slice(0, 3), 'test-macos-subset'].map(name => ({ name, status: 'completed', conclusion: 'success' }));
  const before = { id: 60, head_sha: TIP, event: 'push', status: 'completed', conclusion: 'success', run_attempt: 1, updated_at: '2026-11-06T00:04:00Z' };
  const sh = (cmd, args) => {
    const out = stdout => ({ code: 0, stdout, stderr: '' });
    if (cmd === 'git') {
      if (args.includes('show')) return { code: 128, stdout: '', stderr: 'no config' };
      return out(args.at(-1).endsWith('^{tree}') ? 'b'.repeat(40) : TIP);
    }
    if (args[0] === 'run') return out(JSON.stringify([
      { databaseId: 61, workflowName: 'test', status: 'completed', conclusion: 'failure', createdAt: '2026-11-06T03:17:00Z', event: 'schedule' },
      { databaseId: 60, workflowName: 'test', status: 'completed', conclusion: 'success', createdAt: '2026-11-06T00:00:00Z', event: 'push' },
    ]));
    if (args[0] === 'repo') return out('owner/repo');
    if (args[1].includes('/jobs')) return out(JSON.stringify({ total_count: pushJobs.length, jobs: pushJobs }));
    return out(JSON.stringify(before));
  };
  const v = judge(gather({ main: '/nonexistent', base: 'main', sh, fetch: false, now: '2026-11-06T04:00:00Z' }));
  assert.equal(v.status, 'green', v.detail);
  assert.equal(v.run, 60);
});

test('a pull request without macOS is no tested-tree proof, so main runs the matrix and the subset after it', () => {
  const noMac = proofFacts();
  noMac.jobPages[0].jobs = noMac.jobPages[0].jobs.filter(j => j.name !== 'test-macos');
  const refused = judgeProof(noMac);
  assert.equal(refused.proven, false);
  assert.match(refused.reason, /test-macos: missing execution/);
  const subsetOnly = proofFacts();
  for (const j of subsetOnly.jobPages[0].jobs) if (j.name === 'test-macos') j.name = 'test-macos-subset';
  assert.equal(judgeProof(subsetOnly).proven, false, 'the subset never stands in for the full run a proof means');
});
