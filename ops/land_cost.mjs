#!/usr/bin/env node
// Read-only Actions accounting. Job runtimes are estimates; dollar actuals require billing receipts.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { join, resolve } from 'node:path';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { isMain } from '../lib/is-main.mjs';

export function category(run, jobs) {
  if (run.event === 'pull_request') return 'prescreen';
  if (['schedule', 'workflow_dispatch'].includes(run.event)) return 'scheduled-macos';
  if (run.head_branch?.startsWith('land/')) return 'batch';
  return jobs.some(j => j.name === 'reuse-verified' && j.conclusion === 'success')
    || (jobs.some(j => j.name === 'ci-ok' && j.conclusion === 'success')
      && !jobs.some(j => /^test[ (\-]|^prescreen$/.test(j.name) && j.started_at && j.conclusion !== 'skipped')) ? 'main-reuse' : 'main-full';
}
const platform = job => /macos|darwin/i.test(job.name) ? 'macos' : /windows/i.test(job.name) ? 'windows' : 'linux';
export function account(run, jobs, { attempt = 1, rates = {}, actuals = {}, executions = new Map() } = {}) {
  const latest = attempt === (run.run_attempt ?? 1);
  const complete = (!latest || run.status === 'completed') && jobs.length > 0 && jobs.every(j => j.status === 'completed' || (j.status == null && j.conclusion != null));
  const unacquired = j => j.runner_id === 0 && !(j.steps?.length);
  const reused = [];
  const executed = jobs.filter(j => j.started_at && j.conclusion !== 'skipped' && !unacquired(j)).filter(j => {
    const key = JSON.stringify([run.id, j.name, j.started_at, j.completed_at, j.runner_id ?? null]);
    const prior = executions.get(key);
    if (prior && prior.attempt < attempt) {
      reused.push({ id: j.id, name: j.name, original_job_id: prior.id, original_attempt: prior.attempt });
      return false;
    }
    if (!prior) executions.set(key, { id: j.id, attempt });
    return true;
  });
  const jobRows = executed.map(j => {
    const ms = j.completed_at ? Math.max(0, Date.parse(j.completed_at) - Date.parse(j.started_at)) : null;
    const runner = platform(j), rate = rates[runner];
    const minutes = Number.isFinite(ms) ? Math.ceil(ms / 60000) : null;
    return { id: j.id, name: j.name, conclusion: j.conclusion, platform: runner, estimated_minutes: minutes,
      estimated_usd: minutes !== null && Number.isFinite(rate) && rate >= 0 ? minutes * rate : null };
  });
  const receipt = actuals[`${run.id}:${attempt}`];
  if (receipt != null && (!Number.isFinite(receipt.usd) || receipt.usd < 0 || typeof receipt.source !== 'string' || !receipt.source.trim())) throw new Error('actual costs require nonnegative usd and a billing receipt source');
  return { run_id: run.id, sha: run.head_sha, attempt, category: attempt > 1 ? 'retry' : category(run, jobs),
    original_category: category(run, jobs), head_branch: run.head_branch ?? null, pr_attribution: run.cost_pr_attribution ?? ((run.pull_requests ?? []).length ? 'workflow-run' : 'unknown'), pr_numbers: (run.pull_requests ?? []).map(p => p.number),
    status: latest ? run.status : complete ? 'completed' : 'in_progress',
    conclusion: !complete ? null : latest ? run.conclusion : jobs.some(j => ['failure','timed_out','cancelled'].includes(j.conclusion)) ? 'failure' : jobs.every(j => ['success','skipped','neutral'].includes(j.conclusion)) ? 'success' : null,
    jobs_executed: jobRows.length, jobs_reused: reused.length, reused_jobs: reused, jobs_unacquired: jobs.filter(j => j.conclusion !== 'skipped' && unacquired(j)).length, suite_jobs: jobRows.filter(j => /^test[ (\-]/.test(j.name)).length,
    estimated_usd: complete && jobRows.every(j => j.estimated_usd !== null) ? jobRows.reduce((n,j) => n+j.estimated_usd, 0) : null,
    actual_usd: receipt?.usd ?? null, actual_source: receipt?.source ?? null, jobs: jobRows };
}
export function summarize(rows, batches = []) {
  const totals = list => ({ runs: list.length, jobs: list.reduce((n,r) => n+r.jobs_executed,0),
    suite_jobs: list.reduce((n,r) => n+r.suite_jobs,0),
    jobs_reused: list.reduce((n,r) => n+(r.jobs_reused ?? 0),0),
    jobs_unacquired: list.reduce((n,r) => n+(r.jobs_unacquired ?? 0),0),
    estimated_usd: list.length && list.every(r => r.estimated_usd !== null) ? list.reduce((n,r) => n+r.estimated_usd,0) : null,
    actual_usd: list.length && list.every(r => r.actual_usd !== null) ? list.reduce((n,r) => n+r.actual_usd,0) : null,
    missing_estimates: list.filter(r => r.estimated_usd === null).length,
    missing_actuals: list.filter(r => r.actual_usd === null).length,
    missing_pr_attributions: list.filter(r => r.original_category === 'prescreen' && !r.pr_numbers.length).length });
  const groups = Object.fromEntries(['prescreen','batch','main-reuse','main-full','scheduled-macos','retry'].map(c => [c, totals(rows.filter(r => r.category === c))]));
  const landings = batches.filter(b => b.state === 'landed').map(b => {
    const numbers = new Set(b.prs.map(p => p.number));
    const matched = rows.filter(r => r.run_id === b.run_id || r.sha === b.tip_sha || r.pr_numbers.some(n => numbers.has(n)));
    const costs = totals(matched), ended = Date.parse(b.landed_at ?? (typeof b.finished === 'string' ? b.finished : undefined)), latency = ended - Date.parse(b.created);
    const pinLatencies = b.prs.map(p => {
      const ms = ended - Date.parse(p.pinned_at);
      return { number: p.number, ms: Number.isFinite(ms) && ms >= 0 ? ms : null };
    });
    return { batch: b.id, tip_sha: b.tip_sha, prs: b.prs.length, target: b.size,
      utilization: b.size > 0 ? b.prs.length / b.size : null, observed_attempts: matched.length,
      elapsed_ms: Number.isFinite(latency) && latency >= 0 ? latency : null,
      landing_latency_ms_by_pr: pinLatencies,
      suite_jobs_per_pr: b.prs.length ? costs.suite_jobs / b.prs.length : null,
      estimated_usd_per_pr: b.prs.length && costs.estimated_usd !== null ? costs.estimated_usd / b.prs.length : null,
      actual_usd_per_pr: b.prs.length && costs.actual_usd !== null ? costs.actual_usd / b.prs.length : null,
      coverage: rows.some(r => r.run_id === b.run_id) ? 'batch-run-present; related runs limited to query window' : 'batch-run-missing', costs };
  });
  return { groups, landings };
}
export async function main(argv, { cwd = process.cwd(), env = process.env, api } = {}) {
  const { values } = parseArgs({ args: argv, options: { json: { type: 'boolean' }, rates: { type: 'string' }, actuals: { type: 'string' }, limit: { type: 'string', default: '30' } } });
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('--limit must be 1..100');
  const read = file => file ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const rates = read(values.rates), actuals = read(values.actuals);
  for (const [key, value] of Object.entries(rates)) if (!['linux','macos','windows'].includes(key) || !Number.isFinite(value) || value < 0) throw new Error('rates must map linux/macos/windows to nonnegative USD per minute');
  const request = api ?? (path => {
    const r = spawnSync('gh', ['api', path], { cwd, env, encoding: 'utf8', timeout: 30000 });
    if (r.status !== 0) throw new Error(r.stderr || 'GitHub accounting read failed');
    return JSON.parse(r.stdout);
  });
  const adopted = mainCheckout(cwd), root = adopted ?? cwd;
  const workflow = adopted ? loadProject(root).landing?.workflow ?? 'test.yml' : 'test.yml';
  const runs = request(`repos/{owner}/{repo}/actions/workflows/${encodeURIComponent(workflow)}/runs?per_page=${limit}`).workflow_runs;
  const rows = [];
  for (const input of runs) {
    const run = { ...input };
    if (run.event === 'pull_request' && !run.pull_requests?.length) {
      // GitHub can omit PR links after branch deletion, including on the run-detail endpoint.
      try {
        const associated = request(`repos/{owner}/{repo}/commits/${encodeURIComponent(run.head_sha)}/pulls?per_page=100`);
        const at = Date.parse(run.created_at);
        const matches = associated.filter(p => p.head?.ref === run.head_branch
          && (!Number.isFinite(at) || ((!p.created_at || Date.parse(p.created_at) <= at) && (!p.closed_at || at <= Date.parse(p.closed_at)))));
        if (associated.length < 100 && matches.length === 1) {
          run.pull_requests = [{ number: matches[0].number }];
          run.cost_pr_attribution = 'commit-association';
        }
      } catch { run.cost_pr_attribution = 'unknown'; } // Accounting remains useful with explicit missing attribution.
    }
    const executions = new Map();
    if (run.run_attempt > 10) throw new Error(`run ${run.id} exceeds the ten-attempt accounting bound`);
    for (let attempt = 1; attempt <= (run.run_attempt ?? 1); attempt++) {
      const jobs = [];
      for (let page = 1; page <= 10; page++) {
        const result = request(`repos/{owner}/{repo}/actions/runs/${run.id}/attempts/${attempt}/jobs?per_page=100&page=${page}`);
        jobs.push(...result.jobs);
        if (jobs.length >= result.total_count) break;
        if (page === 10) throw new Error('job accounting pagination bound exceeded');
      }
      rows.push(account(run, jobs, { attempt, rates, actuals, executions }));
    }
  }
  const dir = join(env.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(root, '.orbit'), 'land');
  const batches = existsSync(dir) ? readdirSync(dir).filter(f => /^b-.*\.json$/.test(f)).map(f => JSON.parse(readFileSync(join(dir,f),'utf8'))) : [];
  const report = { estimate_basis: 'rounded job wall minutes; supplied rates, not an invoice', ...summarize(rows, batches), rows };
  process.stdout.write(values.json ? `${JSON.stringify(report, null, 2)}\n` : rows.map(r => `${r.run_id}:${r.attempt} ${r.category}: ${r.jobs_executed} jobs, ${r.jobs_reused} carried-forward results, ${r.suite_jobs} suites, estimated $${r.estimated_usd ?? 'unknown'}, actual $${r.actual_usd ?? 'unknown'}`).join('\n')+'\n');
  return report;
}
if (isMain(import.meta.url)) main(process.argv.slice(2)).catch(e => { process.stderr.write(`orbit land costs: ${e.message}\n`); process.exitCode = 1; });
