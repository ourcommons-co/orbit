import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { project } from './helpers/backlog-fixture.mjs';
import { account, category, summarize, main } from '../ops/land_cost.mjs';
const run = { id: 1, head_sha: 'a'.repeat(40), event: 'push', head_branch: 'land/b-1', status: 'completed', conclusion: 'success' };
const job = (name, conclusion = 'success') => ({ id: 10, name, conclusion, started_at: '2026-11-10T00:00:00Z', completed_at: '2026-11-10T00:01:01Z' });
test('accounting separates executed suites, skipped jobs, estimates and billed receipts', () => {
  const jobs = [job('test (ubuntu-latest, 1)'), job('test-macos-subset'), job('prescreen', 'skipped')];
  const r = account(run, jobs, { rates: { linux: 1, macos: 3 }, actuals: { '1:1': { usd: 7, source: 'billing-export:receipt-1' } } });
  assert.equal(r.jobs_executed, 2);
  assert.equal(r.suite_jobs, 2);
  assert.equal(r.estimated_usd, 8);
  assert.equal(r.actual_usd, 7);
  assert.equal(r.actual_source, 'billing-export:receipt-1');
  assert.equal(r.category, 'batch');
});
test('unknown costs remain null, including unfinished jobs; actuals require a receipt', () => {
  assert.equal(account(run, [job('test (ubuntu-latest, 1)')]).estimated_usd, null);
  assert.equal(account(run, [job('scope')]).actual_usd, null);
  assert.equal(account(run, [{ ...job('scope'), completed_at: null }], { rates: { linux: 1 } }).estimated_usd, null);
  assert.throws(() => account(run, [], { actuals: { '1:1': { usd: 3 } } }), /receipt/);
});
test('retries are accounted separately while preserving their originating category', () => {
  const r = account(run, [job('test (ubuntu-latest, 1)')], { attempt: 2 });
  assert.equal(r.category, 'retry');
  assert.equal(r.original_category, 'batch');
  assert.equal(r.attempt, 2);
});
test('run classification distinguishes prescreen, batch, main reuse, scheduled full macOS and full main', () => {
  assert.equal(category({ event: 'pull_request' }, []), 'prescreen');
  assert.equal(category({ event: 'schedule' }, []), 'scheduled-macos');
  assert.equal(category({ event: 'workflow_dispatch' }, []), 'scheduled-macos');
  assert.equal(category({ event: 'push', head_branch: 'main' }, [job('ci-ok'), job('test-macos-subset', 'skipped')]), 'main-reuse');
  assert.equal(category({ event: 'push', head_branch: 'main' }, [job('ci-ok'), job('test (ubuntu-latest, 1)')]), 'main-full');
});


test('landing metrics preserve missing cost coverage and match attempts to the pinned batch run', () => {
  const r = account(run, [job('test (ubuntu-latest, 1)')]);
  const summary = summarize([r], [{ id: 'b-1', state: 'landed', run_id: 1, tip_sha: run.head_sha, size: 3,
    prs: [{ number: 1, pinned_at: '2026-11-09T23:59:00Z' },{ number: 2 }], created: '2026-11-10T00:00:00Z', landed_at: '2026-11-10T00:02:00Z', finished: true }]);
  assert.equal(summary.groups.batch.missing_actuals, 1);
  assert.equal(summary.landings[0].utilization, 2/3);
  assert.equal(summary.landings[0].elapsed_ms, 120000);
  assert.deepEqual(summary.landings[0].landing_latency_ms_by_pr, [{ number: 1, ms: 180000 }, { number: 2, ms: null }]);
  assert.equal(summary.landings[0].suite_jobs_per_pr, 0.5);
  assert.equal(summary.landings[0].actual_usd_per_pr, null);
  assert.equal(summary.landings[0].estimated_usd_per_pr, null);
});


test('an unacquired run does not claim a successful zero-cost result', () => {
  const r = account({ ...run, status: 'queued', conclusion: null }, []);
  assert.equal(r.conclusion, null);
  assert.equal(r.estimated_usd, null);
  assert.equal(r.actual_usd, null);
  assert.equal(r.jobs_executed, 0);
});


test('finished jobs cannot claim that a workflow with a pending aggregator has passed', () => {
  const r = account({ ...run, status: 'in_progress', conclusion: null }, [job('scope')], { rates: { linux: 1 } });
  assert.equal(r.status, 'in_progress');
  assert.equal(r.conclusion, null);
  assert.equal(r.estimated_usd, null);
});

test('latest-attempt accounting preserves the actual workflow verdict', () => {
  const r = account({ ...run, conclusion: 'cancelled' }, [job('scope')]);
  assert.equal(r.conclusion, 'cancelled');
});


test('a cancelled job that never acquired a runner is not charged as executed', () => {
  const r = account({ ...run, conclusion: 'cancelled' }, [{ ...job('test-macos-subset', 'cancelled'), runner_id: 0, steps: [] }]);
  assert.equal(r.jobs_executed, 0);
  assert.equal(r.jobs_unacquired, 1);
  assert.equal(r.suite_jobs, 0);
  assert.equal(r.actual_usd, null);
});

test('cost reads honor the adopted project workflow without executing CI', async t => {
  const fixture = project(t), file = join(fixture.main, '.orbit/config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.landing = { authority: 'agents', workflow: 'custom.yml' };
  writeFileSync(file, JSON.stringify(config));
  const calls = [], write = process.stdout.write;
  process.stdout.write = () => true;
  try {
    await main(['--json','--limit','1'], { cwd: fixture.main, env: fixture.env, api: path => {
      calls.push(path);
      return { workflow_runs: [] };
    } });
  } finally { process.stdout.write = write; }
  assert.deepEqual(calls, ['repos/{owner}/{repo}/actions/workflows/custom.yml/runs?per_page=1']);
});


test('a retry does not double-count carried-forward results renumbered by GitHub', () => {
  const executions = new Map(), rates = { linux: 1 };
  const retained = { ...job('test (ubuntu-latest, 1)'), runner_id: 7, run_attempt: 1 };
  const first = account({ ...run, run_attempt: 2 }, [retained], { attempt: 1, rates, executions });
  const retry = account({ ...run, run_attempt: 2 }, [
    { ...retained, id: 20, run_attempt: 2 },
    { ...job('test (ubuntu-latest, 2)'), id: 30, runner_id: 8,
      started_at: '2026-11-10T00:02:00Z', completed_at: '2026-11-10T00:03:00Z' }
  ], { attempt: 2, rates, executions });
  assert.equal(first.jobs_executed, 1);
  assert.equal(retry.jobs_executed, 1);
  assert.equal(retry.jobs_reused, 1);
  assert.equal(retry.reused_jobs[0].original_attempt, 1);
  assert.equal(retry.reused_jobs[0].original_job_id, retained.id);
  assert.equal(first.estimated_usd + retry.estimated_usd, 3);
});


test('cost reads recover omitted PR links using unique branch and creation-window association', async t => {
  const fixture = project(t), write = process.stdout.write;
  process.stdout.write = () => true;
  let report;
  try {
    report = await main(['--json','--limit','1'], { cwd: fixture.main, env: fixture.env, api: path => {
      if (path.includes('/workflows/')) return { workflow_runs: [{ ...run, run_attempt: 1, event: 'pull_request', head_branch: 'candidate', pull_requests: [], created_at: '2026-11-10T00:01:00Z' }] };
      if (path.includes('/commits/')) return [{ number: 42, head: { ref: 'candidate' }, created_at: '2026-11-10T00:00:00Z', closed_at: '2026-11-10T00:02:00Z' }];
      return { total_count: 1, jobs: [job('scope')] };
    } });
  } finally { process.stdout.write = write; }
  assert.deepEqual(report.rows[0].pr_numbers, [42]);
  assert.equal(report.rows[0].pr_attribution, 'commit-association');
  assert.equal(report.groups.prescreen.missing_pr_attributions, 0);
});
