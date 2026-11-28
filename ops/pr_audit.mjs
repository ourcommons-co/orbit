#!/usr/bin/env node
// orbit pr audit: a repository's pull request pipeline health, one row per ISO week, read from GitHub through gh.
// The audit of docs/research/pr-pipeline-audit-2026-11.md as one command, so the next reading costs a command and a
// change to the pipeline can be judged by the same numbers before and after. Read-only; works in any repository gh
// can read, adopted or not: --repo names one, otherwise the checkout's origin.
//
// What it reads: pull requests with their timeline and comments (GraphQL, 50 a page, 25 with lighter nested pages
// after a timeout); workflow runs on pull_request events (REST, in --window-days windows: a window over GitHub's
// 1,000-result cap is an error, never a short count); check runs on each failed head, to name the failing job; and
// the rate-limit endpoint before and after, so the report ends with what the sweep itself cost. Runs join pull
// requests by head SHA, never by branch name. The run list shows a run's latest attempt only, and the output says so.
// Exit 0: the report; 1: a read failed or was cut short (nothing is printed as complete); 2: a bad argument, no
// repository, or a pool under --reserve.
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { isMain } from '../lib/is-main.mjs';

export const PAGE = 50, LIGHT_PAGE = 25, RUN_CAP = 1000, RUNS_PER_PAGE = 100, HEADS_PER_QUERY = 25;
export const DEFAULTS = Object.freeze({ quickMinutes: 3, reserve: 1000, windowDays: 3, weeks: 6 });
const DAY_MS = 86_400_000;
const PIN = /^ready-to-land:[ \t]+([0-9a-f]{40})/m;
const LANDED = /^landed:/m;
const TIMEOUT = /timeout|timed out/i;
const FAILED = new Set(['FAILURE', 'TIMED_OUT']);

export class ReadError extends Error {
  constructor(query, detail) { super(`${query}: ${detail}`); this.query = query; this.detail = detail; }
}
class Refusal extends Error {}

const PR_FIELDS = (timeline, comments) => `
  number createdAt mergedAt closedAt state headRefOid
  comments(first: ${comments}) { pageInfo { hasNextPage endCursor } nodes { body createdAt } }
  timelineItems(first: ${timeline}, itemTypes: [PULL_REQUEST_COMMIT, REOPENED_EVENT]) {
    pageInfo { hasNextPage endCursor }
    nodes { __typename ... on PullRequestCommit { commit { oid parents { totalCount } } } }
  }`;
const PRS_QUERY = (light) => `query PullRequests($owner: String!, $name: String!, $first: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(first: $first, after: $after, orderBy: { field: CREATED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes {${PR_FIELDS(light ? 50 : 100, light ? 50 : 100)}}
    }
  }
}`;
const OVERFLOW_QUERY = `query PullRequestOverflow($owner: String!, $name: String!, $number: Int!, $timelineAfter: String, $commentsAfter: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      comments(first: 100, after: $commentsAfter) { pageInfo { hasNextPage endCursor } nodes { body createdAt } }
      timelineItems(first: 100, after: $timelineAfter, itemTypes: [PULL_REQUEST_COMMIT, REOPENED_EVENT]) {
        pageInfo { hasNextPage endCursor }
        nodes { __typename ... on PullRequestCommit { commit { oid parents { totalCount } } } }
      }
    }
  }
}`;
const HEADS_QUERY = (oids) => `query HeadChecks($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    ${oids.map((oid, i) => `h${i}: object(oid: "${oid}") { ... on Commit { statusCheckRollup { contexts(first: 100) { nodes { __typename ... on CheckRun { name conclusion } } } } } }`).join('\n    ')}
  }
}`;

/** One gh call. A non-zero exit is a ReadError naming the query. */
function gh(args, query, { cwd, env }) {
  const r = spawnSync('gh', args, { cwd, env: { ...env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
  if (r.error) throw new ReadError(query, r.error.message);
  if (r.status !== 0) throw new ReadError(query, (r.stderr || r.stdout || `gh exited ${r.status}`).trim());
  try { return JSON.parse(r.stdout); } catch { throw new ReadError(query, 'gh printed no JSON'); }
}
function graphql(ctx, query, text, vars) {
  const args = ['api', 'graphql', '-f', `query=${text}`, '-F', `owner=${ctx.owner}`, '-F', `name=${ctx.name}`];
  for (const [k, v] of Object.entries(vars)) if (v != null) args.push(typeof v === 'number' ? '-F' : '-f', `${k}=${v}`);
  const body = gh(args, query, ctx);
  if (body.errors?.length) throw new ReadError(query, body.errors.map((e) => e.message).join('; '));
  if (!body.data) throw new ReadError(query, 'no data in the reply');
  return body.data;
}

/** The repository: --repo, or the checkout's origin (ssh or https). */
export function repoOf(repo, cwd) {
  if (repo) {
    const m = /^([^/\s]+)\/([^/\s]+?)(?:\.git)?$/.exec(repo);
    if (!m) throw new Refusal(`--repo must be owner/name, not ${repo}`);
    return { owner: m[1], name: m[2] };
  }
  const r = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8' });
  const m = r.status === 0 ? r.stdout.trim().match(/github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/) : null;
  if (!m) throw new Refusal('no --repo and no GitHub origin in this checkout: pass --repo owner/name');
  return { owner: m[1], name: m[2] };
}

const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const parseDay = (s, flag) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s ?? '') || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) throw new Refusal(`${flag} must be a date, YYYY-MM-DD, not ${s}`);
  return Date.parse(`${s}T00:00:00Z`);
};
const minutes = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 60_000);

/** ISO week of a UTC instant: { week: '2026-W45', monday: '2026-11-02' }. */
export function isoWeek(iso) {
  const d = new Date(Date.parse(iso)); d.setUTCHours(0, 0, 0, 0);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS);
  const thursday = new Date(monday.getTime() + 3 * DAY_MS);
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const week = Math.floor((thursday.getTime() - jan1) / DAY_MS / 7) + 1;
  return { week: `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`, monday: day(monday.getTime()) };
}

/** Nearest-rank percentile of a list of numbers, or null for an empty list. */
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

const readRate = (ctx, when) => {
  const body = gh(['api', 'rate_limit'], `rate limit (${when})`, ctx);
  const pool = (k) => {
    const p = body.resources?.[k];
    if (!p || !Number.isFinite(p.remaining) || !Number.isFinite(p.reset)) throw new ReadError(`rate limit (${when})`, `no ${k} pool in the reply`);
    return { remaining: p.remaining, used: p.used ?? null, reset: p.reset };
  };
  return { graphql: pool('graphql'), core: pool('core') };
};

/** Every pull request created in [since, until], newest first, with full timelines and comments. */
function readPullRequests(ctx, sinceMs, untilMs) {
  const out = [];
  let after = null, first = PAGE;
  for (;;) {
    const query = `pull requests (first ${first}, after ${after ?? '-'})`;
    let data;
    try { data = graphql(ctx, query, PRS_QUERY(first === LIGHT_PAGE), { first, after }); }
    catch (e) {
      if (!(e instanceof ReadError) || first !== PAGE || !TIMEOUT.test(e.detail)) throw e;
      first = LIGHT_PAGE;   // a timed-out page: the rest of the sweep at 25 with lighter nested pages
      continue;
    }
    const conn = data.repository?.pullRequests;
    if (!conn?.nodes) throw new ReadError(query, 'no pullRequests connection in the reply');
    let past = false;
    for (const node of conn.nodes) {
      const created = Date.parse(node.createdAt);
      if (created < sinceMs) { past = true; break; }
      if (created <= untilMs) out.push(fill(ctx, node));
    }
    if (past || !conn.pageInfo?.hasNextPage) return out;
    after = conn.pageInfo.endCursor;
  }
}

/** A pull request node with any later timeline and comment pages read in. */
function fill(ctx, node) {
  let timeline = node.timelineItems, comments = node.comments;
  const items = [...(timeline?.nodes ?? [])], notes = [...(comments?.nodes ?? [])];
  while (timeline?.pageInfo?.hasNextPage || comments?.pageInfo?.hasNextPage) {
    const vars = { number: node.number, timelineAfter: timeline?.pageInfo?.endCursor ?? null, commentsAfter: comments?.pageInfo?.endCursor ?? null };
    const query = `pull request #${node.number} (timeline after ${vars.timelineAfter ?? '-'}, comments after ${vars.commentsAfter ?? '-'})`;
    const more = graphql(ctx, query, OVERFLOW_QUERY, vars).repository?.pullRequest;
    if (!more) throw new ReadError(query, 'no pullRequest in the reply');
    if (timeline?.pageInfo?.hasNextPage) { items.push(...(more.timelineItems?.nodes ?? [])); timeline = more.timelineItems; } else timeline = null;
    if (comments?.pageInfo?.hasNextPage) { notes.push(...(more.comments?.nodes ?? [])); comments = more.comments; } else comments = null;
  }
  const commits = items.filter((i) => i.__typename === 'PullRequestCommit' && i.commit?.oid);
  return {
    number: node.number, createdAt: node.createdAt, mergedAt: node.mergedAt, state: node.state,
    shas: new Set([node.headRefOid, ...commits.map((c) => c.commit.oid)].filter(Boolean)),
    mergedBaseIn: commits.some((c) => (c.commit.parents?.totalCount ?? 1) > 1),
    reopened: items.some((i) => i.__typename === 'ReopenedEvent'),
    pinToLanded: pinToLanded(notes),
  };
}

/** Minutes from the newest ready-to-land: pin before the landed: comment to that comment, or null without both. */
export function pinToLanded(comments) {
  const sorted = [...comments].filter((c) => !Number.isNaN(Date.parse(c.createdAt))).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const landed = sorted.find((c) => LANDED.test(String(c.body ?? '')));
  if (!landed) return null;
  const pins = sorted.filter((c) => PIN.test(String(c.body ?? '')) && Date.parse(c.createdAt) <= Date.parse(landed.createdAt));
  return pins.length ? minutes(pins[pins.length - 1].createdAt, landed.createdAt) : null;
}

/** Workflow runs on pull_request events created in [since, until], in windows of windowDays. */
function readRuns(ctx, sinceMs, untilMs, windowDays) {
  const runs = [];
  for (let start = sinceMs; start <= untilMs; start += windowDays * DAY_MS) {
    const end = Math.min(start + (windowDays - 1) * DAY_MS, untilMs);
    const created = `${day(start)}..${day(end)}`;
    let total = null;
    for (let page = 1, got = 0; total === null || got < total; page++) {
      const query = `workflow runs ${created} page ${page}`;
      const body = gh(['api', `repos/${ctx.owner}/${ctx.name}/actions/runs?event=pull_request&created=${created}&per_page=${RUNS_PER_PAGE}&page=${page}`], query, ctx);
      if (!Array.isArray(body.workflow_runs) || !Number.isFinite(body.total_count)) throw new ReadError(query, 'no workflow_runs in the reply');
      if (body.total_count > RUN_CAP) throw new ReadError(query, `${body.total_count} runs, over GitHub's 1,000-result cap: a window of ${windowDays} day(s) is too wide here, use a smaller --window-days`);
      if (total === null) total = body.total_count;
      if (got < total && !body.workflow_runs.length) throw new ReadError(query, `an empty page before ${total} runs were read`);
      runs.push(...body.workflow_runs); got += body.workflow_runs.length;
    }
  }
  return runs;
}

/** Check runs on each head, { sha: Set of failing job names (shard suffix removed) }, HEADS_PER_QUERY a query. */
function readFailedJobs(ctx, shas) {
  const out = new Map();
  for (let i = 0; i < shas.length; i += HEADS_PER_QUERY) {
    const batch = shas.slice(i, i + HEADS_PER_QUERY);
    const query = `check runs on heads ${batch[0].slice(0, 7)}..${batch[batch.length - 1].slice(0, 7)}`;
    const repo = graphql(ctx, query, HEADS_QUERY(batch), {}).repository;
    if (!repo) throw new ReadError(query, 'no repository in the reply');
    batch.forEach((sha, j) => {
      const nodes = repo[`h${j}`]?.statusCheckRollup?.contexts?.nodes ?? [];
      out.set(sha, new Set(nodes.filter((n) => n.__typename === 'CheckRun' && FAILED.has(n.conclusion)).map((n) => String(n.name).replace(/\s*\([^)]*\)\s*$/, ''))));
    });
  }
  return out;
}

/** The weekly rows and totals from what was read. Pure. */
export function aggregate({ prs, runs, failedJobs, sinceMs, untilMs, quickMinutes }) {
  const weeks = new Map();
  for (let t = sinceMs; t <= untilMs; t += DAY_MS) {
    const { week, monday } = isoWeek(new Date(t).toISOString());
    if (!weeks.has(week)) weeks.set(week, { week, week_of: monday, prs: [], runs: [] });
  }
  const byWeek = (iso) => weeks.get(isoWeek(iso).week);
  const bySha = new Map();
  for (const p of prs) { byWeek(p.createdAt)?.prs.push(p); for (const s of p.shas) bySha.set(s, p); }
  let matched = 0;
  for (const r of runs) {
    const p = bySha.get(r.head_sha);
    if (!p) continue;
    matched++; byWeek(p.createdAt)?.runs.push({ ...r, pr: p });
  }
  const weekly = [...weeks.values()].map((w) => {
    const merged = w.prs.filter((p) => p.mergedAt);
    const ttm = merged.map((p) => minutes(p.createdAt, p.mergedAt));
    const failed = w.runs.filter((r) => r.conclusion === 'failure');
    const quick = failed.filter((r) => r.run_started_at && r.updated_at && minutes(r.run_started_at, r.updated_at) < quickMinutes);
    const jobs = {};
    for (const sha of new Set(failed.map((r) => r.head_sha))) for (const job of failedJobs.get(sha) ?? []) jobs[job] = (jobs[job] ?? 0) + 1;
    const pins = w.prs.map((p) => p.pinToLanded).filter((m) => m !== null);
    return {
      week: w.week, week_of: w.week_of, prs: w.prs.length, merged: merged.length,
      ttm_min: ttm.length ? { p50: percentile(ttm, 50), p75: percentile(ttm, 75), p90: percentile(ttm, 90) } : 'unknown',
      prs_reopened: w.prs.filter((p) => p.reopened).length,
      prs_merged_base_in: w.prs.filter((p) => p.mergedBaseIn).length,
      pr_runs: { total: w.runs.length, failed: failed.length, cancelled: w.runs.filter((r) => r.conclusion === 'cancelled').length, failed_under_quick_min: quick.length },
      heads_failed_by_job: Object.fromEntries(Object.entries(jobs).sort(([a], [b]) => a.localeCompare(b))),
      pin_to_landed_min: pins.length ? { prs: pins.length, p50: percentile(pins, 50), p90: percentile(pins, 90) } : 'unknown',
    };
  });
  return {
    pull_requests: { total: prs.length, merged: prs.filter((p) => p.mergedAt).length, closed_unmerged: prs.filter((p) => !p.mergedAt && p.state === 'CLOSED').length, open: prs.filter((p) => p.state === 'OPEN').length },
    runs: { total: runs.length, matched, unmatched: runs.length - matched, attempts: 'latest only' },
    weekly,
  };
}

const NOTES = Object.freeze([
  'The run list shows only a run\'s latest attempt: a failure cleared by re-running the same run is not counted, so failure counts are a floor.',
  'Runs join pull requests by head SHA, never by branch name; a run on a head no pull request in the range carries is unmatched.',
  'A week is the ISO week of the pull request\'s creation, UTC; its runs and failed heads are the ones on that pull request\'s commits.',
  'Open to merge includes time nobody was working: the medians are the sturdier figures.',
]);

const isoOf = (epochSeconds) => new Date(epochSeconds * 1000).toISOString();
const spent = (before, after) => (before.reset === after.reset && before.used !== null && after.used !== null) ? Math.max(0, after.used - before.used) : 'unknown';

export function audit({ repo, since, until, quickMinutes, reserve, windowDays, cwd = process.cwd(), env = process.env }) {
  const { owner, name } = repoOf(repo, cwd);
  const ctx = { owner, name, cwd, env };
  const untilMs = until ? parseDay(until, '--until') : Date.now();
  const sinceMs = since ? parseDay(since, '--since') : Date.parse(day(untilMs)) - DEFAULTS.weeks * 7 * DAY_MS;
  if (sinceMs > untilMs) throw new Refusal('--since is after --until');
  for (const [flag, v] of [['--quick-minutes', quickMinutes], ['--reserve', reserve], ['--window-days', windowDays]]) {
    if (!Number.isFinite(v) || v < 0 || (flag === '--window-days' && v < 1)) throw new Refusal(`${flag} must be a non-negative number${flag === '--window-days' ? ' of at least 1' : ''}`);
  }
  const before = readRate(ctx, 'before');
  for (const pool of ['graphql', 'core']) {
    if (before[pool].remaining < reserve) throw new Refusal(`the GitHub API ${pool} pool holds ${before[pool].remaining} points, under the reserve of ${reserve}; it resets at ${isoOf(before[pool].reset)}`);
  }
  const prs = readPullRequests(ctx, sinceMs, untilMs);
  const runs = readRuns(ctx, sinceMs, untilMs, windowDays);
  const known = new Set(prs.flatMap((p) => [...p.shas]));
  const failedHeads = [...new Set(runs.filter((r) => r.conclusion === 'failure' && known.has(r.head_sha)).map((r) => r.head_sha))];
  const failedJobs = readFailedJobs(ctx, failedHeads);
  const after = readRate(ctx, 'after');
  const summary = aggregate({ prs, runs, failedJobs, sinceMs, untilMs, quickMinutes });
  const pools = (r) => ({ graphql: { remaining: r.graphql.remaining, reset: isoOf(r.graphql.reset) }, core: { remaining: r.core.remaining, reset: isoOf(r.core.reset) } });
  return {
    repo: `${owner}/${name}`, since: day(sinceMs), until: day(untilMs), generated: new Date().toISOString(),
    quick_minutes: quickMinutes, window_days: windowDays,
    ...summary,
    notes: [...NOTES],
    api: { before: pools(before), after: pools(after), spent: { graphql: spent(before.graphql, after.graphql), core: spent(before.core, after.core) } },
  };
}

const pct = (x) => (x === 'unknown' ? 'unknown' : `${x.p50} / ${x.p75} / ${x.p90}`);
const pin = (x) => (x === 'unknown' ? 'unknown' : `${x.p50} / ${x.p90} (${x.prs})`);
/** The report as text: the weekly table, the failing jobs, the notes and what the sweep cost. */
export function render(report) {
  const rows = [['Week', 'PRs', 'Merged', 'Open to merge p50/p75/p90 (min)', 'Reopened', 'Merged base in', 'PR runs', 'Failed', `Under ${report.quick_minutes} min`, 'Cancelled', 'Pin to landed p50/p90 (min, PRs)'],
    ...report.weekly.map((w) => [w.week, w.prs, w.merged, pct(w.ttm_min), w.prs_reopened, w.prs_merged_base_in, w.pr_runs.total, w.pr_runs.failed, w.pr_runs.failed_under_quick_min, w.pr_runs.cancelled, pin(w.pin_to_landed_min)].map(String))];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  const line = (r) => r.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join('  ');
  const out = [`${report.repo}: pull requests created ${report.since} to ${report.until}`, '', ...rows.map(line), ''];
  out.push('Failed heads by job:');
  for (const w of report.weekly) {
    const jobs = Object.entries(w.heads_failed_by_job);
    out.push(`  ${w.week}: ${jobs.length ? jobs.map(([j, n]) => `${j} ${n}`).join(', ') : 'none'}`);
  }
  const { pull_requests: p, runs: r } = report;
  out.push('', `${p.total} pull requests (${p.merged} merged, ${p.closed_unmerged} closed unmerged, ${p.open} open); ${r.total} pull-request runs, ${r.matched} on these pull requests' heads, ${r.unmatched} not.`);
  for (const n of report.notes) out.push(`Note: ${n}`);
  const a = report.api;
  out.push('', `This audit spent ${a.spent.graphql} graphql and ${a.spent.core} core points.`,
    `Pool after: graphql ${a.after.graphql.remaining} remaining (resets ${a.after.graphql.reset}), core ${a.after.core.remaining} remaining (resets ${a.after.core.reset}).`);
  return out.join('\n');
}

export function main(argv = process.argv.slice(2), { cwd = process.cwd(), env = process.env } = {}) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: {
      repo: { type: 'string' }, since: { type: 'string' }, until: { type: 'string' }, json: { type: 'boolean', default: false },
      'quick-minutes': { type: 'string', default: String(DEFAULTS.quickMinutes) }, reserve: { type: 'string', default: String(DEFAULTS.reserve) },
      'window-days': { type: 'string', default: String(DEFAULTS.windowDays) },
    }, strict: true, allowPositionals: false }));
  } catch (e) { process.stderr.write(`pr audit: ${e.message}\n`); return 2; }
  try {
    const report = audit({ repo: values.repo, since: values.since, until: values.until, quickMinutes: Number(values['quick-minutes']), reserve: Number(values.reserve), windowDays: Number(values['window-days']), cwd, env });
    process.stdout.write(values.json ? `${JSON.stringify(report, null, 2)}\n` : `${render(report)}\n`);
    return 0;
  } catch (e) {
    if (e instanceof Refusal) { process.stderr.write(`pr audit: refused: ${e.message}\n`); return 2; }
    if (e instanceof ReadError) { process.stderr.write(`pr audit: read failed, nothing reported: ${e.message}\n`); return 1; }
    throw e;
  }
}

if (isMain(import.meta.url)) process.exitCode = main();
