import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCiRounds } from '../chain/ci-rounds.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BRANCH = 'feat/unit-1';
const RUNS = `actions/workflows/test.yml/runs?event=pull_request&branch=${encodeURIComponent(BRANCH)}&per_page=100&page=1`;
const at = minute => `2026-11-01T10:${String(minute).padStart(2, '0')}:00Z`;
const job = (n, conclusion, minute, extra = {}) => ({ name: 'ci-ok', run_attempt: n, status: 'completed', conclusion,
  started_at: at(minute), steps: [{ started_at: at(minute), conclusion }], ...extra });
const run = (id, minute, extra = {}) => ({ id, name: 'test', event: 'pull_request', status: 'completed', conclusion: 'success',
  run_attempt: 1, head_branch: BRANCH, head_repository: { id: 1 }, pull_requests: [{ number: 7 }], created_at: at(minute), ...extra });
// The run a PR-body edit starts: `design-map PR record`, on pull_request (edited), finished or still in progress.
const bodyEdit = (id, minute, conclusion = 'success') => run(id, minute, { name: 'design-map PR record', conclusion, status: conclusion ? 'completed' : 'in_progress' });
const merged = { number: 7, state: 'closed', head: { ref: BRANCH, repo: { id: 1 } }, created_at: at(0), merged_at: at(50) };

/** GitHub's answers by `gh api` path: the PR, its listed runs and each run's all-attempt jobs. */
function history({ pull = merged, runs, jobs }) {
  return {
    'pulls/7': pull,
    [RUNS]: { total_count: runs.length, workflow_runs: runs },
    ...Object.fromEntries(Object.entries(jobs).map(([id, list]) => [`actions/runs/${id}/jobs?filter=all&per_page=100&page=1`, { total_count: list.length, jobs: list }])),
  };
}
const shOf = fixtures => (cmd, args) => {
  assert.equal(cmd, 'gh'); assert.equal(args[0], 'api');
  const value = fixtures[args[1].replace('repos/{owner}/{repo}/', '')];
  if (value === undefined || value === 'fail') return { code: 1, stdout: '', stderr: 'gh: connection refused' };
  return { code: 0, stdout: JSON.stringify(value), stderr: '' };
};
const read = (fixtures, opts = {}) => readCiRounds(7, { sh: shOf(fixtures), ...opts });

// One green test run, then body-edit runs (one finished, one still in progress) and a rerun after that first green.
const bodyEditCase = history({
  runs: [bodyEdit(13, 30, null), bodyEdit(12, 20), run(11, 10, { run_attempt: 2 })],
  jobs: { 11: [job(1, 'success', 10), job(2, 'failure', 40)] },
});

/** The count the brief used: every non-cancelled run on the branch, any workflow, attempts summed (`gh run list --branch`). */
const branchWideCount = fixtures => fixtures[RUNS].workflow_runs.filter(r => r.conclusion !== 'cancelled').reduce((n, r) => n + r.run_attempt, 0);

test('body-edit: a design-map PR record run and a rerun after the first green ci-ok count one attempt, first pass', () => {
  assert.deepEqual(read(bodyEditCase), { pr: 7, ci_attempts: 1, first_pass: true });
  assert.equal(branchWideCount(bodyEditCase), 4, 'the branch-wide count this replaces recorded 4 and first_pass false');
});

test('body-edit: a run still in progress from the body edit is not counted, nor does it make the reading unknown', () => {
  const fixtures = history({ runs: [bodyEdit(12, 20, null), run(11, 10)], jobs: { 11: [job(1, 'success', 10)] } });
  assert.deepEqual(read(fixtures), { pr: 7, ci_attempts: 1, first_pass: true });
});

test('a failed then green test run is two attempts and not a first pass', () => {
  const fixtures = history({ runs: [run(12, 20), run(11, 10, { conclusion: 'failure' })],
    jobs: { 11: [job(1, 'failure', 10)], 12: [job(1, 'success', 20)] } });
  assert.deepEqual(read(fixtures), { pr: 7, ci_attempts: 2, first_pass: false });
});

test('a billing refusal with no executed steps is not an attempt', () => {
  const fixtures = history({ runs: [run(11, 10, { run_attempt: 2 })],
    jobs: { 11: [job(1, 'failure', 10, { steps: [] }), job(2, 'success', 20)] } });
  assert.deepEqual(read(fixtures), { pr: 7, ci_attempts: 1, first_pass: true });
});

test('a queued PR, open with no merged_at, is measured through now', () => {
  const queued = { ...merged, state: 'open', merged_at: null };
  const fixtures = history({ pull: queued, runs: [run(12, 55), run(11, 10, { conclusion: 'failure' })],
    jobs: { 11: [job(1, 'failure', 10)], 12: [job(1, 'success', 55)] } });
  assert.deepEqual(read(fixtures, { now: Date.parse(at(59)) }), { pr: 7, ci_attempts: 2, first_pass: false });
});

for (const [name, fixtures, reason] of [
  ['gh unavailable', { ...bodyEditCase, 'pulls/7': 'fail' }, /unavailable/],
  ['incomplete history: fewer runs listed than the total', { ...bodyEditCase, [RUNS]: { total_count: 5, workflow_runs: [] } }, /incomplete workflow_runs/],
  ['incomplete pull request metadata: closed, unmerged and no closed_at', { ...bodyEditCase, 'pulls/7': { ...merged, merged_at: null } }, /incomplete pull request metadata/],
  ['incomplete jobs for a test run', { ...bodyEditCase, 'actions/runs/11/jobs?filter=all&per_page=100&page=1': { jobs: [] } }, /incomplete jobs/],
  ['no successful ci-ok', history({ runs: [run(11, 10, { conclusion: 'failure' })], jobs: { 11: [job(1, 'failure', 10)] } }), /no successful ci-ok/],
]) test(`${name}: both fields are unknown and the reason is said`, () => {
  const r = read(fixtures);
  assert.equal(r.ci_attempts, null); assert.equal(r.first_pass, null);
  assert.match(r.unknown, reason);
});

/** A project folder with a fake `gh` on PATH that answers from a fixture file, by `gh api` path. */
function project(t, fixtures) {
  const dir = mkdtempSync(join(tmpdir(), 'ci-rounds-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'github.json'), bin = join(dir, 'bin'); mkdirSync(bin);
  writeFileSync(file, JSON.stringify(fixtures));
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fixtures = JSON.parse(require('node:fs').readFileSync(${JSON.stringify(file)}, 'utf8'));
const value = fixtures[process.argv[3].replace('repos/{owner}/{repo}/', '')];
if (value === 404) { console.error('gh: Not Found (HTTP 404)'); process.exit(1); }
if (value === undefined || value === 'fail') { console.error('gh: connection refused'); process.exit(1); }
process.stdout.write(JSON.stringify(value));
`, { mode: 0o755 });
  const env = hermeticEnv({ PATH: `${bin}:/usr/bin:/bin` });
  const node = (script, args) => spawnExited(process.execPath, [join(ROOT, script), ...args], { cwd: dir, env, encoding: 'utf8' });
  return { dir, file, node };
}

test('body-edit: orbit chain ci-rounds --pr <n> --json prints ci_attempts 1 and first_pass true', t => {
  const p = project(t, bodyEditCase), r = p.node('chain/ci-rounds.mjs', ['--pr', '7', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { pr: 7, ci_attempts: 1, first_pass: true });
});

test('gh unavailable: orbit chain ci-rounds exits 1, prints both fields unknown and says why', t => {
  const p = project(t, {}), r = p.node('chain/ci-rounds.mjs', ['--pr', '7', '--json']);
  assert.equal(r.status, 1);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ci_attempts, null); assert.equal(out.first_pass, null);
  assert.match(r.stderr, /unavailable.*; both fields unknown/);
  assert.equal(p.node('chain/ci-rounds.mjs', ['--pr', 'x']).status, 2, 'a usage error');
});

const task = (id, actuals) => `---\nid: ${id}\ntitle: "${id}"\nstatus: DONE\nactuals: ${actuals}\n---\n\nBody.\n`;
function reconcileProject(t, fixtures) {
  const p = project(t, fixtures), archive = join(p.dir, 'backlog', 'archive');
  mkdirSync(archive, { recursive: true });
  const files = {
    inflated: join(archive, 't-a.md'), missing: join(archive, 't-b.md'), old: join(archive, 't-c.md'),
  };
  writeFileSync(files.inflated, task('T-A', '{ run: r-1, unit: 1, pr: 7, cycle_minutes: 20, ci_attempts: 4, first_pass: false, outcome: accepted }'));
  writeFileSync(files.missing, task('T-B', '{ run: r-1, unit: 2, pr: 8, ci_attempts: 2, first_pass: false }'));
  writeFileSync(files.old, task('T-C', '{ run: r-0, unit: 1, pr: 3, ci_attempts: 5, first_pass: false }'));
  const reconcile = (...args) => p.node('ops/backlog_ci_reconcile.mjs', ['--since-pr', '7', '--json', ...args]);
  return { ...p, files, reconcile };
}
// PR 8's workflow is not found: no evidence, so its row is listed and left alone.
const withMissing = { ...bodyEditCase, 'pulls/8': { ...merged, number: 8, head: { ref: 'feat/unit-2', repo: { id: 1 } } },
  [RUNS.replace('unit-1', 'unit-2')]: 404 };

test('reconcile: a mismatch exits 1, --write rewrites it and exits 0, and a row with no evidence is listed and untouched', t => {
  const p = reconcileProject(t, withMissing), before = { missing: readFileSync(p.files.missing, 'utf8'), old: readFileSync(p.files.old, 'utf8') };
  const first = p.reconcile();
  assert.equal(first.status, 1, first.stderr);
  const rows = Object.fromEntries(JSON.parse(first.stdout).rows.map(r => [r.id, r]));
  assert.deepEqual(Object.keys(rows).sort(), ['T-A', 'T-B'], 'rows below --since-pr are not read');
  assert.deepEqual([rows['T-A'].recorded, rows['T-A'].recomputed, rows['T-A'].status],
    [{ ci_attempts: 4, first_pass: false }, { ci_attempts: 1, first_pass: true }, 'mismatch']);
  assert.equal(rows['T-B'].status, 'no evidence');
  const written = p.reconcile('--write');
  assert.equal(written.status, 0, written.stderr);
  assert.match(readFileSync(p.files.inflated, 'utf8'), /^actuals: \{ run: r-1, unit: 1, pr: 7, cycle_minutes: 20, ci_attempts: 1, first_pass: true, outcome: accepted \}$/m);
  assert.equal(readFileSync(p.files.missing, 'utf8'), before.missing);
  assert.equal(readFileSync(p.files.old, 'utf8'), before.old);
  const again = p.reconcile();
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(JSON.parse(again.stdout).rows.map(r => r.status), ['match', 'no evidence']);
});

test('reconcile: gh unavailable exits 2, writes nothing and reports no row as a match', t => {
  const p = reconcileProject(t, {}), before = readFileSync(p.files.inflated, 'utf8');
  const r = p.reconcile('--write');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /GitHub unavailable: .*nothing written/);
  assert.ok(JSON.parse(r.stdout).rows.every(row => row.status === 'unread'));
  assert.equal(readFileSync(p.files.inflated, 'utf8'), before);
});
