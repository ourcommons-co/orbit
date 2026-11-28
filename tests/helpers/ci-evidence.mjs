// Read-only Actions evidence for the ordinary-PR release gate. Analysis takes recorded API run/jobs objects;
// only fetchEvidence invokes gh. The research collectors retain per-file timing and detailed timelines.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const isTest = job => job.name === 'prescreen' || /^test(?:$|[ (\-])/.test(job.name);
const active = job => job.conclusion !== 'skipped' && Boolean(job.started_at);
const firstJobs = run => run.detail?.find(a => a.attempt === 1)?.jobs ?? [];
const seconds = (from, to) => {
  const value = (Date.parse(to) - Date.parse(from)) / 1000;
  return Number.isFinite(value) && value >= 0 ? value : null;
};
function glob(pattern, value) {
  const source = [...pattern].map(c => c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
  return new RegExp(`^${source}$`).test(value ?? '');
}
// A first attempt its own PR cancelled by publishing again has no verdict, only ci-ok's failure on cancelled needs.
// A real red test job keeps it; run.conclusion is the latest attempt's, so it counts only for a one-attempt run.
function cancelled(run, tests) {
  return !tests.some(j => j.conclusion === 'failure') &&
    (tests.every(j => j.conclusion === 'cancelled') || (run.run_attempt === 1 && run.conclusion === 'cancelled'));
}
function ordinary(run, exclude) {
  const jobs = firstJobs(run), tests = jobs.filter(isTest);
  return run.event === 'pull_request' && !exclude.some(p => glob(p, run.head_branch)) &&
    jobs.some(j => j.name === 'ci-ok') && tests.length > 0 && tests.every(active) && !cancelled(run, tests);
}
const prNumber = run => run.pr ?? run.pull_requests?.[0]?.number ?? null;
const oldestFirst = (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id;
const inBacklog = path => typeof path === 'string' && path.startsWith('backlog/');
// Without a stated cause, only added backlog files or no changes leave a republication unverified. Modifying,
// removing or renaming a task may fix a deterministic backlog failure (#494). A three-dot compare cannot prove
// that a diverged head kept all code; nor can the API's capped 300-file list prove there were no other changes.
function backlogAddsOnly(diff, pair) {
  if (!diff || typeof diff.status !== 'string' || !Array.isArray(diff.files)) throw new Error(`Invalid compare evidence for ${pair}`);
  return ['ahead', 'identical'].includes(diff.status) && diff.files.length < 300 &&
    diff.files.every(f => inBacklog(f.filename) && f.status === 'added' && f.previous_filename === undefined);
}
const percentile = (values, p) => values.length ? values[Math.ceil(values.length * p) - 1] : null;

// Why each publication happened, as the pull request body's `## CI attempts` section states it (BF-MVHEM41UU9V4):
// one line per ordinary run, `- run <id>, head <sha>, <success|failure>, <cause>`. The briefs require it.
export const CAUSES = Object.freeze(['first', 'fix round', 'flaky retry', 'flaky republication', 'main integration', 'conflict', 'evidence']);
export const UNVERIFIED = 'republication (unverified)';
const LONGEST_FIRST = [...CAUSES].sort((a, b) => b.length - a.length);
/** { "<run id>": cause } from the body's CI attempts section, or null when it has none. */
export function attemptCauses(body) {
  const lines = String(body ?? '').split('\n');
  const start = lines.findIndex(l => /^#{2,6}\s+CI attempts\s*$/i.test(l.trim()));
  if (start < 0) return null;
  const causes = {};
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,6}\s/.test(line.trim())) break;
    const cause = LONGEST_FIRST.find(c => new RegExp(`\\b${c}\\b`, 'i').test(line));
    if (!cause) continue;
    for (const [, id] of line.matchAll(/\brun\s+(\d{6,})\b/gi)) causes[id] ??= cause;
  }
  return causes;
}

// The dependency graph is Orbit's CI contract: scope -> backlog/reuse/test jobs, all of those -> ci-ok.
// Delays and finish times are first-attempt metrics. A retry includes manual wait and GitHub's carried jobs,
// whose created_at may be rewritten despite their original start/end times; those are not scheduling samples.
function delays(jobs) {
  const dependency = [], close = [];
  for (const job of jobs.filter(active)) {
    const needs = jobs.filter(j => job.name === 'ci-ok'
      ? j.name === 'scope' || j.name === 'backlog' || j.name === 'reuse-verified' || isTest(j)
      : (isTest(job) || job.name === 'backlog' || job.name === 'reuse-verified') && j.name === 'scope');
    if (needs.length && needs.every(j => j.completed_at)) {
      const latest = needs.toSorted((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at))[0];
      const lag = seconds(latest.completed_at, job.created_at);
      if (lag > 60) dependency.push({ edge: `${latest.name} -> ${job.name}`, seconds: lag });
    }
    const end = (job.steps ?? []).filter(s => s.completed_at)
      .map(s => s.completed_at).sort().at(-1);
    const lag = seconds(end, job.completed_at);
    if (lag > 60) close.push({ job: job.name, seconds: lag });
  }
  return { dependency, close };
}

// compare(base, head) returns GitHub's compare object for base...head. It is asked once per red run, no rerun
// answered, whose pull request's next ordinary run passed on another head; analysis refuses to judge it without one.
// body(pr) returns the pull request's body. Its stated cause decides regardless of the diff: a flake counts, a fix
// round or other cause does not. Only an adds-only backlog diff (or no change) with no cause stays unverified.
export function analyzeEvidence(records, { last = 10, exclude = [], compare, body } = {}) {
  const eligible = records.filter(r => ordinary(r, exclude));
  function republished(run) {
    const pr = prNumber(run);
    const next = pr === null ? undefined : eligible.filter(r => prNumber(r) === pr && oldestFirst(r, run) > 0).toSorted(oldestFirst)[0];
    if (firstJobs(next ?? {}).find(j => j.name === 'ci-ok')?.conclusion !== 'success') return null;
    if (next.head_sha === run.head_sha) return { next, unverified: true };
    const pair = `${run.head_sha}...${next.head_sha}`;
    if (!compare) throw new Error(`Missing compare evidence for ${pair}`);
    return { next, unverified: backlogAddsOnly(compare(run.head_sha, next.head_sha), pair) };
  }
  function stated(run, { next, unverified }) {
    const causes = attemptCauses(body?.(prNumber(run)));
    const own = causes?.[String(run.id)];
    const cause = causes?.[String(next.id)] ?? (own !== 'first' ? own : undefined);
    if (!cause) return unverified ? UNVERIFIED : false;
    return cause === 'flaky republication' || cause === 'flaky retry' ? 'republication' : false;
  }
  const window = eligible
    .toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id).slice(0, last);
  const runs = window.map(run => {
    const jobs = firstJobs(run), ci = jobs.find(j => j.name === 'ci-ok');
    const tests = jobs.filter(j => isTest(j) && active(j) && j.completed_at)
      .toSorted((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at) || a.name.localeCompare(b.name));
    const first = run.detail.find(a => a.attempt === 1);
    const red = jobs.some(j => isTest(j) && j.conclusion === 'failure');
    const rerun = red && run.detail.some(a =>
      a.attempt > 1 && a.conclusion === 'success' && Boolean(first.head_sha) && a.head_sha === first.head_sha);
    const next = !rerun && red ? republished(run) : null;
    const flaky = rerun ? 'rerun' : next ? stated(run, next) : false;
    const lag = delays(jobs);
    return { run_id: run.id, pr: prNumber(run), branch: run.head_branch, head_sha: run.head_sha,
      created_at: run.created_at, verdict_seconds: seconds(run.created_at, ci?.completed_at),
      verdict_conclusion: ci?.conclusion ?? null, last_test_job: tests[0]?.name ?? null,
      last_test_lead_seconds: tests.length > 1 ? seconds(tests[1].completed_at, tests[0].completed_at) : null,
      attempts: run.run_attempt, flaky_red: flaky, dependency_delays: lag.dependency, job_close_delays: lag.close,
      platform_evidence: jobs.filter(isTest).map(j => ({ job: j.name, conclusion: j.conclusion })) };
  });
  const values = runs.map(r => r.verdict_seconds).filter(v => v !== null).sort((a, b) => a - b);
  const pull_requests = [...new Set(runs.map(r => r.pr).filter(pr => pr !== null))].map(pr => {
    const publications = [...new Map(records.filter(r => r.event === 'pull_request' && prNumber(r) === pr).map(r => [r.id, r])).values()]
      .toSorted((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id)
      .map(r => ({ run_id: r.id, created_at: r.created_at, head_sha: r.head_sha, conclusion: r.conclusion,
        attempts: r.run_attempt, attempt_numbers: Array.from({ length: r.run_attempt }, (_, i) => i + 1) }));
    return { pr, runs: publications, attempts: publications.reduce((n, r) => n + r.attempts, 0) };
  });
  return { runs, summary: { runs: runs.length, verdict_samples: values.length,
    p50_seconds: percentile(values, 0.5), p90_seconds: percentile(values, 0.9),
    flaky_reds: runs.filter(r => r.flaky_red === 'rerun' || r.flaky_red === 'republication').length,
    flaky_reds_unverified: runs.filter(r => r.flaky_red === UNVERIFIED).length,
    dependency_delays: runs.reduce((n, r) => n + r.dependency_delays.length, 0),
    job_close_delays: runs.reduce((n, r) => n + r.job_close_delays.length, 0) }, pull_requests };
}

export function formatTable(report) {
  const cell = v => v === null || v === undefined ? 'unknown' : String(v).replaceAll('|', '\\|').replaceAll('\n', ' ');
  const lines = [
    '| Run | PR | Created (UTC) | First ci-ok (s) | Verdict | Last test job | Lead (s) | Attempts | Flaky red | Dependency delays >60s | Job-close delays >60s | Platforms (attempt 1) |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...report.runs.map(r => '| ' + [r.run_id, r.pr, r.created_at, r.verdict_seconds, r.verdict_conclusion,
      r.last_test_job, r.last_test_lead_seconds, r.attempts, r.flaky_red === 'rerun' ? 'yes' : r.flaky_red || 'no',
      r.dependency_delays.map(d => `${d.edge}: ${d.seconds}s`).join('; ') || 'none',
      r.job_close_delays.map(d => `${d.job}: ${d.seconds}s`).join('; ') || 'none',
      r.platform_evidence.map(j => `${j.job}: ${j.conclusion ?? 'pending'}`).join('; ')].map(cell).join(' | ') + ' |'),
  ];
  const s = report.summary;
  lines.push('', `${s.runs} ordinary runs; ${s.verdict_samples} known first-attempt verdicts; nearest-rank p50 ${cell(s.p50_seconds)}s; p90 ${cell(s.p90_seconds)}s; flaky reds ${s.flaky_reds}${s.flaky_reds_unverified ? ` (${s.flaky_reds_unverified} unverified, not counted)` : ''}; dependency delays ${s.dependency_delays}; job-close delays ${s.job_close_delays}.`,
    '', 'Full PR publications (all pull_request runs, including skipped/cancelled runs outside the window):');
  for (const p of report.pull_requests) lines.push(`PR #${p.pr}: ${p.runs.map(r => `${r.run_id} (${r.attempts} attempts: ${r.attempt_numbers.join(',')}; ${r.conclusion ?? 'pending'})`).join('; ')}; total ${p.attempts} attempts.`);
  if (report.pull_requests.length) {
    const total = report.pull_requests.reduce((n, p) => n + p.attempts, 0);
    lines.push(`${total} attempts / ${report.pull_requests.length} PRs = ${(total / report.pull_requests.length).toFixed(2)} attempts/PR (selected PRs, not a consecutive-PR release window).`);
  }
  return lines.join('\n');
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 32 << 20, timeout: 60000 });
  if (r.error || r.status !== 0) throw new Error(`gh ${args.join(' ')}: ${r.error?.message ?? r.stderr.trim()}`);
  return r.stdout;
}
function api(path) { return JSON.parse(gh(['api', path])); }
function* pages(path, key) {
  let seen = 0;
  for (let page = 1; ; page++) {
    const data = api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    const rows = key ? data[key] : data;
    if (!Array.isArray(rows)) throw new Error(`Invalid Actions response: ${path}`);
    yield { rows, total: data.total_count };
    seen += rows.length;
    if (!rows.length || (key ? seen >= data.total_count : rows.length < 100)) break;
    if (key === 'workflow_runs' && seen >= 1000) throw new Error('Actions history exceeds the 1000-run API limit; narrow the history before claiming complete evidence');
  }
}
const allPages = (path, key) => [...pages(path, key)].flatMap(p => p.rows);

export function fetchEvidence({ repo, last = 10, exclude = [], warn = message => console.error(message) } = {}) {
  repo ??= gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim();
  if (!/^[\w-]+\/[\w.-]+$/.test(repo) || ['.', '..'].includes(repo.split('/')[1])) {
    throw new Error('Invalid --repo; expected owner/name');
  }
  const root = `repos/${repo}`;
  const commits = new Map(), branches = new Map();
  // commits/<sha>/pulls lists only merged or open PRs, so a PR closed unmerged is found by its head branch.
  // A run that still has no single PR is named on stderr and left out (null) rather than aborting the table.
  function associate(run) {
    if (prNumber(run) !== null) return { ...run, pr: prNumber(run) };
    if (!commits.has(run.head_sha)) commits.set(run.head_sha, allPages(`${root}/commits/${run.head_sha}/pulls`));
    let matches = commits.get(run.head_sha).filter(p => p.head?.ref === run.head_branch);
    if (!matches.length) {
      const head = `${repo.split('/')[0]}:${run.head_branch}`;
      if (!branches.has(head)) branches.set(head, allPages(`${root}/pulls?state=all&head=${encodeURIComponent(head)}`));
      matches = branches.get(head).filter(p => p.head?.ref === run.head_branch);
      if (matches.length > 1) matches = matches.filter(p => p.head?.sha === run.head_sha);
    }
    if (matches.length !== 1) {
      warn(`Skipping run ${run.id}: ${matches.length ? 'several' : 'no'} pull requests match branch ${run.head_branch}`);
      return null;
    }
    return { ...run, pr: matches[0].number };
  }
  const selected = [];
  outer: for (const { rows } of pages(`${root}/actions/runs?event=pull_request`, 'workflow_runs')) {
    for (const run of rows) {
      if (exclude.some(p => glob(p, run.head_branch))) continue;
      const path = `${root}/actions/runs/${run.id}/attempts`;
      const jobs = allPages(`${path}/1/jobs`, 'jobs');
      const candidate = { ...run, detail: [{ attempt: 1, head_sha: run.head_sha,
        conclusion: jobs.find(j => j.name === 'ci-ok')?.conclusion, jobs }] };
      if (!ordinary(candidate, exclude)) continue;
      for (let n = 2; n <= run.run_attempt; n++) {
        const meta = api(`${path}/${n}`);
        candidate.detail.push({ attempt: n, head_sha: meta.head_sha, conclusion: meta.conclusion,
          jobs: allPages(`${path}/${n}/jobs`, 'jobs') });
      }
      const record = associate(candidate);
      if (!record) continue;
      selected.push(record);
      if (selected.length === last) break outer;
    }
  }
  const records = new Map(selected.map(r => [r.id, r]));
  for (const branch of new Set(selected.map(r => r.head_branch))) {
    for (const { rows } of pages(`${root}/actions/runs?event=pull_request&branch=${encodeURIComponent(branch)}`, 'workflow_runs')) {
      for (const run of rows) {
        if (records.has(run.id)) continue;
        const record = associate(run);
        if (record) records.set(run.id, record);
      }
    }
  }
  const bodies = new Map();
  return analyzeEvidence([...records.values()], { last, exclude,
    compare: (base, head) => api(`${root}/compare/${base}...${head}`),
    body: pr => { if (!bodies.has(pr)) bodies.set(pr, api(`${root}/pulls/${pr}`).body ?? ''); return bodies.get(pr); } });
}

const USAGE = 'usage: node tests/helpers/ci-evidence.mjs [--last 10] [--repo owner/name] [--exclude "branch*"]... [--json]';
function main(args) {
  const options = { exclude: [] }; let json = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') { console.log(USAGE); return; }
    if (arg === '--json') { json = true; continue; }
    if (!['--last', '--repo', '--exclude'].includes(arg)) throw new Error(`Unknown argument ${arg}\n${USAGE}`);
    const value = args[++i];
    if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value\n${USAGE}`);
    if (arg === '--last') {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) throw new Error(`Invalid --last\n${USAGE}`);
      options.last = Number(value);
    } else if (arg === '--repo') options.repo = value;
    else options.exclude.push(value);
  }
  const report = fetchEvidence(options);
  console.log(json ? JSON.stringify(report, null, 2) : formatTable(report));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
