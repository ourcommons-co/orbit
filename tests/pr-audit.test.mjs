// orbit pr audit (ops/pr_audit.mjs, NF-MWBGD08LSJCB): the pull request pipeline audit of
// docs/research/pr-pipeline-audit-2026-11.md as one command. It runs here as a child process on a scratch
// repository with a temporary HOME and a stub gh first on PATH that replays recorded pages: pull request pages
// (GraphQL, keyed by page size and cursor), per-pull-request overflow pages, per-head check runs, the REST run
// list (filtered and paged by the stub as GitHub would) and the rate-limit endpoint in order. Every test asserts
// the printed JSON and the exit code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarize } from '../ops/land_cost.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const AUDIT = join(dirname(fileURLToPath(import.meta.url)), '..', 'ops', 'pr_audit.mjs');

// The stub: a fixture file names what GitHub would answer. Keys: `prs:<first>:<after|->` for a pull request page,
// `overflow:<number>:<timelineAfter|->:<commentsAfter|->` for a pull request's later timeline and comment pages,
// `heads` maps a commit to its check runs, `runs` is the whole run list (the stub filters by the created window and
// pages it, with total_count, as the REST endpoint does), `rate_limit` is answered in order, and `fail` names a key
// whose read exits non-zero with the given stderr.
const FAKE_GH = `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const dir = process.env.FAKE_GH_DIR;
const fx = JSON.parse(fs.readFileSync(path.join(dir, 'fixture.json'), 'utf8'));
const argv = process.argv.slice(2);
const vars = {};
for (let i = 0; i < argv.length; i++) if ((argv[i] === '-f' || argv[i] === '-F') && argv[i + 1]) { const [k, ...v] = argv[i + 1].split('='); vars[k] = v.join('='); }
const fail = (key) => { const f = fx.fail?.[key]; if (!f) return false; process.stderr.write(f.stderr + '\\n'); process.exit(f.status ?? 1); };
const answer = (key, body) => { if (!fail(key)) { if (body === undefined) { process.stderr.write('fake gh: no fixture for ' + key + '\\n'); process.exit(4); } process.stdout.write(JSON.stringify(body) + '\\n'); } };
if (argv[0] !== 'api') { process.stderr.write('fake gh: only api\\n'); process.exit(3); }
if (argv[1] === 'rate_limit') {
  const n = Number((fs.existsSync(path.join(dir, 'rl')) && fs.readFileSync(path.join(dir, 'rl'), 'utf8')) || 0);
  fs.writeFileSync(path.join(dir, 'rl'), String(n + 1));
  answer('rate_limit:' + n, fx.rate_limit[n % fx.rate_limit.length]);
} else if (argv[1] === 'graphql') {
  const q = vars.query ?? '';
  if (/^\\s*query PullRequests/.test(q)) answer('prs:' + vars.first + ':' + (vars.after || '-'), fx.prs?.[vars.first + ':' + (vars.after || '-')]);
  else if (/^\\s*query PullRequestOverflow/.test(q)) answer('overflow:' + vars.number + ':' + (vars.timelineAfter || '-') + ':' + (vars.commentsAfter || '-'), fx.overflow?.[vars.number + ':' + (vars.timelineAfter || '-') + ':' + (vars.commentsAfter || '-')]);
  else if (/^\\s*query HeadChecks/.test(q)) {
    const repository = {};
    for (const m of q.matchAll(/(\\w+): object\\(oid: "([0-9a-f]+)"\\)/g)) {
      const checks = fx.heads?.[m[2]];
      repository[m[1]] = checks ? { statusCheckRollup: { contexts: { nodes: checks.map((c) => ({ __typename: 'CheckRun', ...c })) } } } : null;
    }
    answer('heads', { data: { repository } });
  } else { process.stderr.write('fake gh: unknown query\\n'); process.exit(3); }
} else if (/\\/actions\\/runs\\?/.test(argv[1])) {
  const u = new URL('https://x/' + argv[1]);
  const [from, to] = u.searchParams.get('created').split('..');
  const page = Number(u.searchParams.get('page') || 1), per = Number(u.searchParams.get('per_page') || 30);
  const all = (fx.runs ?? []).filter((r) => r.event === u.searchParams.get('event') && r.created_at.slice(0, 10) >= from && r.created_at.slice(0, 10) <= to);
  answer('runs:' + from + '..' + to + ':' + page, { total_count: all.length, workflow_runs: all.slice((page - 1) * per, page * per) });
} else { process.stderr.write('fake gh: no such endpoint ' + argv[1] + '\\n'); process.exit(3); }
`;

function world(t, fixture, { origin = 'git@github.com:acme/widgets.git' } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'pr-audit-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), bin = join(base, 'bin'), repo = join(base, 'repo'), gh = join(base, 'gh');
  for (const d of [home, bin, repo, gh]) mkdirSync(d, { recursive: true });
  writeFileSync(join(bin, 'gh'), FAKE_GH);
  chmodSync(join(bin, 'gh'), 0o755);
  writeFileSync(join(gh, 'fixture.json'), JSON.stringify(fixture));
  spawnExited('git', ['init', '-q', repo]); hermeticGit(repo);
  if (origin) spawnExited('git', ['-C', repo, 'remote', 'add', 'origin', origin]);
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:${process.env.PATH}`, FAKE_GH_DIR: gh }; // path-allow: node and git run the audit against the fake gh
  return { repo, env };
}

const audit = (w, args, cwd = w.repo) => spawnExited(process.execPath, [AUDIT, ...args], { cwd, env: w.env, encoding: 'utf8' });

const SINCE = '2026-10-26', UNTIL = '2026-11-08';
const sha = (c) => c.repeat(40);
const A0 = sha('0'), A1 = sha('1'), A1B = sha('2'), A2 = sha('3'), C1 = sha('4'), C2 = sha('5'), B4 = sha('6'), ZZ = sha('9');
const commit = (oid, parents = 1) => ({ __typename: 'PullRequestCommit', commit: { oid, parents: { totalCount: parents } } });
const page = (nodes, pageInfo = { hasNextPage: false, endCursor: null }) => ({ nodes, pageInfo });
const pr = (number, createdAt, mergedAt, { commits = [], reopened = 0, comments = [], state, timelineNext = null } = {}) => ({
  number, createdAt, mergedAt, closedAt: mergedAt, state: state ?? (mergedAt ? 'MERGED' : 'OPEN'),
  headRefOid: commits.length ? commits[commits.length - 1].commit.oid : A0,
  comments: page(comments),
  timelineItems: page([...commits, ...Array.from({ length: reopened }, () => ({ __typename: 'ReopenedEvent' }))],
    timelineNext ? { hasNextPage: true, endCursor: timelineNext } : { hasNextPage: false, endCursor: null }),
});
const comment = (body, createdAt) => ({ body, createdAt });
const run = (id, head_sha, conclusion, started, minutes, name = 'test') => ({
  id, name, event: 'pull_request', status: 'completed', conclusion, head_sha, head_branch: `feat/${id}`, run_attempt: 1,
  created_at: started, run_started_at: started, updated_at: new Date(Date.parse(started) + minutes * 60_000).toISOString(),
});
const rate = (graphqlUsed, coreUsed, reset = 1794436000) => ({ resources: {
  graphql: { limit: 5000, used: graphqlUsed, remaining: 5000 - graphqlUsed, reset },
  core: { limit: 5000, used: coreUsed, remaining: 5000 - coreUsed, reset },
} });

// Two ISO weeks of acme/widgets: W44 (2026-10-26) and W45 (2026-11-02). #101's timeline overflows its first page
// and its catch-up merge sits on the second; #103 was reopened and merged the base in; #103 and #104 went through
// the lander (pins and landed: comments); #100 closed unmerged; #99 is older than --since and ends the sweep.
function fixture({ pins = true } = {}) {
  const landerComments = pins ? {
    103: [comment(`ready-to-land: ${C2} plan=1`, '2026-11-02T09:10:00Z'), comment('landed: batch b-1, tip abc, run 5', '2026-11-02T10:58:00Z')],
    104: [comment(`ready-to-land: ${B4}`, '2026-11-03T10:05:00Z'), comment('landed: batch b-2, tip def, run 7', '2026-11-03T10:29:00Z')],
  } : {};
  const prs = {
    '50:-': { data: { repository: { pullRequests: page([
      pr(104, '2026-11-03T10:00:00Z', '2026-11-03T10:30:00Z', { commits: [commit(B4)], comments: landerComments[104] }),
      pr(103, '2026-11-02T09:00:00Z', '2026-11-02T11:00:00Z', { commits: [commit(C1), commit(C2, 2)], reopened: 1, comments: landerComments[103] }),
      pr(102, '2026-10-28T08:00:00Z', '2026-10-28T08:10:00Z', { commits: [commit(A2)] }),
      pr(101, '2026-10-27T08:00:00Z', '2026-10-27T08:20:00Z', { commits: [commit(A1)], timelineNext: 't1' }),
    ], { hasNextPage: true, endCursor: 'c1' }) } } },
    '50:c1': { data: { repository: { pullRequests: page([
      pr(100, '2026-10-26T08:00:00Z', null, { commits: [commit(A0)], state: 'CLOSED' }),
      pr(99, '2026-10-20T08:00:00Z', '2026-10-20T08:05:00Z', { commits: [commit(ZZ)] }),
    ], { hasNextPage: true, endCursor: 'c2' }) } } },
  };
  return {
    rate_limit: [rate(185, 10), rate(196, 14)],
    prs,
    overflow: { '101:t1:-': { data: { repository: { pullRequest: { timelineItems: page([commit(A1B, 2)]), comments: page([]) } } } } },
    heads: {
      [A1]: [{ name: 'test (1)', conclusion: 'FAILURE' }, { name: 'test (2)', conclusion: 'SUCCESS' }, { name: 'scope', conclusion: 'FAILURE' }],
      [C1]: [{ name: 'test (3)', conclusion: 'TIMED_OUT' }, { name: 'ci-ok', conclusion: 'FAILURE' }],
    },
    runs: [
      run(1, A1, 'failure', '2026-10-27T08:02:00Z', 2),
      run(2, A1, 'success', '2026-10-27T08:05:00Z', 10),
      run(3, A2, 'success', '2026-10-28T08:01:00Z', 8),
      run(4, C1, 'failure', '2026-11-02T09:02:00Z', 10),
      run(5, C2, 'success', '2026-11-02T10:30:00Z', 12),
      run(6, B4, 'cancelled', '2026-11-03T10:01:00Z', 1),
      run(7, B4, 'success', '2026-11-03T10:03:00Z', 9),
      run(8, ZZ, 'success', '2026-11-04T10:03:00Z', 9),
      run(9, C1, 'failure', '2026-11-02T09:03:00Z', 1, 'design-map-pr'),
    ],
  };
}

const WEEKLY = [
  { week: '2026-W44', week_of: '2026-10-26', prs: 3, merged: 2, ttm_min: { p50: 10, p75: 20, p90: 20 }, prs_reopened: 0, prs_merged_base_in: 1,
    pr_runs: { total: 3, failed: 1, cancelled: 0, failed_under_quick_min: 1 }, heads_failed_by_job: { scope: 1, test: 1 }, pin_to_landed_min: 'unknown' },
  { week: '2026-W45', week_of: '2026-11-02', prs: 2, merged: 2, ttm_min: { p50: 30, p75: 120, p90: 120 }, prs_reopened: 1, prs_merged_base_in: 1,
    pr_runs: { total: 5, failed: 2, cancelled: 1, failed_under_quick_min: 1 }, heads_failed_by_job: { 'ci-ok': 1, test: 1 }, pin_to_landed_min: { prs: 2, p50: 24, p90: 108 } },
];

test('pr audit reports weekly time to merge and failures by job', (t) => {
  const w = world(t, fixture());
  const r = audit(w, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.repo, 'acme/widgets');
  assert.equal(out.quick_minutes, 3);
  assert.deepEqual(out.pull_requests, { total: 5, merged: 4, closed_unmerged: 1, open: 0 });
  assert.deepEqual(out.runs, { total: 9, matched: 8, unmatched: 1, attempts: 'latest only' });
  assert.deepEqual(out.weekly, WEEKLY);
  assert.ok(out.notes.some((n) => /latest attempt/.test(n)), 'says the run list shows a run\'s latest attempt only');
  // --quick-minutes moves the line: #103's 10-minute failure is now under it.
  const quick = audit(w, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL, '--quick-minutes', '11']);
  assert.equal(quick.status, 0, quick.stderr);
  assert.equal(JSON.parse(quick.stdout).weekly[1].pr_runs.failed_under_quick_min, 2);
  // The text form carries the same weeks and the caveat.
  const text = audit(w, ['--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /2026-W44/); assert.match(text.stdout, /2026-W45/); assert.match(text.stdout, /latest attempt/);
});

test('pr audit runs outside an adopted project and reports unknown without pins', (t) => {
  // No .orbit/config.json anywhere under HOME or the checkout; the repository comes from origin.
  const w = world(t, fixture({ pins: false }));
  const r = audit(w, ['--json', '--since', SINCE, '--until', UNTIL]);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.repo, 'acme/widgets');
  assert.deepEqual(out.weekly.map((x) => x.pin_to_landed_min), ['unknown', 'unknown']);
  // --repo needs no checkout at all: a folder that is not a git repository.
  const bare = audit(w, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL], dirname(w.repo));
  assert.equal(bare.status, 0, bare.stderr);
  assert.equal(JSON.parse(bare.stdout).repo, 'acme/widgets');
  // Neither --repo nor an origin: refused, with exit 2.
  const none = world(t, fixture(), { origin: null });
  const refused = audit(none, ['--json', '--since', SINCE, '--until', UNTIL]);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /origin/);
  // With pins, pin-to-landed minutes agree with the lander's own record (orbit land costs, ops/land_cost.mjs) on
  // the same pull requests: no fixture carries both, so the record is built here from the comments' times.
  const withPins = audit(world(t, fixture()), ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(withPins.status, 0, withPins.stderr);
  const week45 = JSON.parse(withPins.stdout).weekly[1].pin_to_landed_min;
  const record = (id, number, pinned_at, landed_at) => ({ id, state: 'landed', created: pinned_at, landed_at, run_id: 1, tip_sha: 'x', size: 1, prs: [{ number, pinned_at }] });
  const costs = summarize([], [record('b-1', 103, '2026-11-02T09:10:00Z', '2026-11-02T10:58:00Z'), record('b-2', 104, '2026-11-03T10:05:00Z', '2026-11-03T10:29:00Z')]);
  const landerMinutes = costs.landings.flatMap((l) => l.landing_latency_ms_by_pr.map((p) => Math.round(p.ms / 60_000))).sort((a, b) => a - b);
  assert.deepEqual(landerMinutes, [24, 108]);
  assert.deepEqual(week45, { prs: 2, p50: landerMinutes[0], p90: landerMinutes[1] });
});

test('pr audit reports the API points it spent and refuses under the reserve', (t) => {
  const w = world(t, fixture());
  const r = audit(w, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(r.status, 0, r.stderr);
  const { api } = JSON.parse(r.stdout);
  assert.deepEqual(api, {
    before: { graphql: { remaining: 4815, reset: '2026-11-11T22:26:40.000Z' }, core: { remaining: 4990, reset: '2026-11-11T22:26:40.000Z' } },
    after: { graphql: { remaining: 4804, reset: '2026-11-11T22:26:40.000Z' }, core: { remaining: 4986, reset: '2026-11-11T22:26:40.000Z' } },
    spent: { graphql: 11, core: 4 },
  });
  const text = audit(w, ['--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout.trim().split('\n').slice(-3).join('\n'), /11 graphql/);
  // Under the reserve: exit 2 and the remaining count, before any page is read.
  const low = world(t, { ...fixture(), rate_limit: [rate(4600, 10)] });
  const refused = audit(low, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /400/);
  assert.match(refused.stderr, /reserve/);
  assert.equal(refused.stdout, '');
  // A lower reserve lets the same pool through.
  const allowed = audit(world(t, { ...fixture(), rate_limit: [rate(4600, 10), rate(4611, 14)] }), ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL, '--reserve', '300']);
  assert.equal(allowed.status, 0, allowed.stderr);
});

test('pr audit fails on a failed or capped read', (t) => {
  // A page that fails: exit 1, the query named, nothing on stdout.
  const failed = world(t, { ...fixture(), fail: { 'prs:50:c1': { status: 1, stderr: 'HTTP 403: forbidden' } } });
  const r = audit(failed, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /pull requests.*after c1/);
  assert.match(r.stderr, /HTTP 403/);
  assert.equal(r.stdout, '');
  // A run window at GitHub's 1,000-result cap: exit 1, the window named, nothing on stdout.
  const day = Array.from({ length: 1001 }, (_, i) => run(1000 + i, A1, 'success', '2026-10-27T08:02:00Z', 2));
  const capped = world(t, { ...fixture(), runs: [...fixture().runs, ...day] });
  const c = audit(capped, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL, '--window-days', '1']);
  assert.equal(c.status, 1, c.stderr);
  assert.match(c.stderr, /workflow runs 2026-10-27\.\.2026-10-27/);
  assert.match(c.stderr, /1,000/);
  assert.equal(c.stdout, '');
});

test('pr audit retries a timed-out pull request page at 25 with lighter fields', (t) => {
  const fx = fixture();
  const at25 = {
    '25:-': { data: { repository: { pullRequests: page(fx.prs['50:-'].data.repository.pullRequests.nodes.slice(0, 2), { hasNextPage: true, endCursor: 'd1' }) } } },
    '25:d1': { data: { repository: { pullRequests: page([...fx.prs['50:-'].data.repository.pullRequests.nodes.slice(2), ...fx.prs['50:c1'].data.repository.pullRequests.nodes], { hasNextPage: false, endCursor: null }) } } },
  };
  const w = world(t, { ...fx, prs: { ...fx.prs, ...at25 }, fail: { 'prs:50:-': { status: 1, stderr: 'gh: Something went wrong while executing your query. This may be the result of a timeout' } } });
  const r = audit(w, ['--json', '--repo', 'acme/widgets', '--since', SINCE, '--until', UNTIL]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).weekly, WEEKLY);
});
