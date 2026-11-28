// Optional GitHub I/O for the routing ledger. No task files or persistent cache are written.
// prCiRounds is the one per-PR read behind ciRounds: the ledger, `orbit chain ci-rounds`, program acceptance and
// ops/backlog_ci_reconcile.mjs all measure ci_attempts and first_pass through it.
import { spawnSync } from 'node:child_process';
import { ciRounds } from './backlog_ledger.mjs';

// At most 256 gh calls per invocation, 10 pages of 100 records per collection, 15s per call.
// PRs are deduplicated; jobs use filter=all, never a request per task row or rerun attempt.
// Newest PRs get the budget first. Incomplete histories stay unknown and produce one warning.
export const CALL_LIMIT = 256, PAGE_LIMIT = 10;

/** GitHub could not be read: a failed or refused call, invalid JSON, or the call budget spent. */
export class GithubUnavailable extends Error {}
/** GitHub answered, but the PR's history is not all there: nothing can be measured from it. */
export class CiIncomplete extends Error {}

const spawnGh = (cmd, args, { cwd, env }) => {
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', timeout: 15000, maxBuffer: 16 * 1024 * 1024 });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};

/** A budgeted `gh api` reader. `sh(cmd, args, { cwd, env })` returns { code, stdout, stderr }. */
export function githubApi({ cwd, env = process.env, sh = spawnGh, limit = CALL_LIMIT } = {}) {
  let calls = 0;
  const api = path => {
    if (calls++ >= limit) throw new GithubUnavailable(`the ${limit}-call budget was reached`);
    const r = sh('gh', ['api', `repos/{owner}/{repo}/${path}`], { cwd, env });
    // A missing workflow or PR is an answer, not an outage: that history cannot be measured.
    if (r.code !== 0 && /HTTP 404/.test(r.stderr ?? '')) throw new CiIncomplete(`gh found no ${path.split('?')[0]}`);
    if (r.code !== 0 || typeof r.stdout !== 'string') throw new GithubUnavailable('gh failed or is unavailable; check authentication and Actions access');
    try { return JSON.parse(r.stdout); } catch { throw new GithubUnavailable('gh returned invalid JSON'); }
  };
  const pages = (path, key) => {
    const all = [];
    for (let page = 1; page <= PAGE_LIMIT; page++) {
      const data = api(`${path}&per_page=100&page=${page}`);
      if (!Array.isArray(data?.[key]) || !Number.isInteger(data.total_count) || data.total_count < 0) throw new CiIncomplete(`gh returned incomplete ${key}`);
      all.push(...data[key]);
      if (all.length >= data.total_count) return all;
      if (!data[key].length) break;
    }
    throw new CiIncomplete(`incomplete ${key} within the ${PAGE_LIMIT}-page limit`);
  };
  return { api, pages, calls: () => calls };
}

/**
 * One PR's ciRounds measurement: its `test` runs on pull_request from its branch, with all-attempt jobs. A merged
 * PR is measured to its merge, a closed one to its close and an open (queued) one through `now`. Throws
 * GithubUnavailable or CiIncomplete; a complete history with no green ci-ok returns both fields null.
 */
export function prCiRounds(pr, { api, pages }, { now = Date.now() } = {}) {
  const pull = api(`pulls/${pr}`);
  const from = Date.parse(pull?.created_at);
  const to = pull?.merged_at ? Date.parse(pull.merged_at) : pull?.state === 'open' ? now : Date.parse(pull?.closed_at);
  if (pull?.number !== pr || !pull.head?.ref || !Number.isFinite(from) || !Number.isFinite(to)) throw new CiIncomplete('gh returned incomplete pull request metadata');
  // Closed PR runs can have an empty pull_requests array. The PR's branch and lifetime recover those
  // runs without guessing from a task title, while explicit links prevent a reused branch crossing PRs.
  const runs = pages(`actions/workflows/test.yml/runs?event=pull_request&branch=${encodeURIComponent(pull.head.ref)}`, 'workflow_runs')
    .filter(r => r.name === 'test' && r.event === 'pull_request' && r.head_branch === pull.head.ref
      && Date.parse(r.created_at) >= from && Date.parse(r.created_at) <= to
      && (r.pull_requests?.length ? r.pull_requests.some(p => p.number === pr) : r.head_repository?.id === pull.head.repo?.id && pull.head.repo?.id != null));
  const history = runs.map(run => {
    if (!Number.isInteger(run.id) || run.id <= 0) throw new CiIncomplete('gh returned an invalid run id');
    return { ...run, jobs: pages(`actions/runs/${run.id}/jobs?filter=all`, 'jobs') };
  });
  return ciRounds(history);
}

export function ledgerCi(rows, { cwd, env = process.env, warn = message => console.error(message) }) {
  const prs = [...new Set(rows.filter(r => r.outcome_source === 'landed' && r.ci_attempts === null && r.first_pass === null).map(r => r.pr))].sort((a, b) => b - a);
  const evidence = new Map(), gh = githubApi({ cwd, env });
  try {
    for (const pr of prs) evidence.set(pr, prCiRounds(pr, gh));
  } catch (error) {
    warn(`warning: ledger --ci: ${error.message}; incomplete CI evidence remains unknown`);
  }
  return rows.map(r => evidence.has(r.pr) && r.outcome_source === 'landed' && r.ci_attempts === null && r.first_pass === null ? { ...r, ...evidence.get(r.pr) } : r);
}
