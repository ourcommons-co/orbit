import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const MODULE = fileURLToPath(new URL('./helpers/ci-evidence.mjs', import.meta.url));
const recorded = JSON.parse(readFileSync(new URL('./fixtures/ci-evidence/recorded.json', import.meta.url)));
async function collector() {
  assert.ok(existsSync(MODULE), 'CI evidence collector exists');
  return import('./helpers/ci-evidence.mjs');
}
const clone = value => structuredClone(value);

test('recorded first-attempt verdicts, last finishers, lead, platforms and percentiles', async () => {
  const { analyzeEvidence } = await collector();
  const before = JSON.stringify(recorded);
  const report = analyzeEvidence(recorded);
  assert.deepEqual(report.runs.map(r => [r.run_id, r.pr, r.verdict_seconds, r.last_test_job, r.last_test_lead_seconds, r.attempts]), [
    [39280507122, 443, 656, 'test-macos', 71, 1],
    [39272705714, 441, 444, 'test-macos', 92, 1],
    [39268647848, 440, 427, 'test-macos', 45, 2],
  ]);
  assert.equal(report.runs[2].verdict_conclusion, 'failure', 'red first attempt is not replaced by its green retry');
  assert.equal(report.runs[0].platform_evidence.length, 4);
  assert.deepEqual(report.summary, { runs: 3, verdict_samples: 3, p50_seconds: 444, p90_seconds: 656,
    flaky_reds: 1, flaky_reds_unverified: 0, dependency_delays: 0, job_close_delays: 1 });
  assert.equal(JSON.stringify(recorded), before, 'pure analysis preserves the caller input');
});

test('run 39280507122 exposes its 227-second scope close even with no dependency-edge delay', async () => {
  const { analyzeEvidence, formatTable } = await collector();
  const report = analyzeEvidence([recorded[0]]);
  assert.deepEqual(report.runs[0].dependency_delays, []);
  assert.deepEqual(report.runs[0].job_close_delays, [{ job: 'scope', seconds: 227 }]);
  assert.match(formatTable(report), /scope.*227/);
});

test('dependency edges use the latest needed job and strict greater-than-60-second threshold', async () => {
  const { analyzeEvidence } = await collector();
  const r = clone(recorded[1]);
  const jobs = r.detail[0].jobs;
  jobs.find(j => j.name === 'test (ubuntu-latest, 1)').created_at = '2026-10-19T14:52:35Z';
  jobs.find(j => j.name === 'test (ubuntu-latest, 2)').created_at = '2026-10-19T14:52:34Z';
  jobs.find(j => j.name === 'ci-ok').created_at = '2026-10-19T14:59:38Z';
  assert.deepEqual(analyzeEvidence([r]).runs[0].dependency_delays, [
    { edge: 'scope -> test (ubuntu-latest, 1)', seconds: 61 },
    { edge: 'test-macos -> ci-ok', seconds: 61 },
  ]);
  const scope = jobs.find(j => j.name === 'scope');
  scope.steps = [{ completed_at: '2026-10-19T14:50:34Z' }];
  assert.deepEqual(analyzeEvidence([r]).runs[0].job_close_delays, [], 'exactly 60 seconds is not a delay');
});

test('flaky red requires a test failure and a successful later attempt of the same head', async () => {
  const { analyzeEvidence } = await collector();
  const yes = clone(recorded[2]);
  assert.equal(analyzeEvidence([yes]).runs[0].flaky_red, 'rerun');
  for (const mutate of [
    r => { r.detail[1].head_sha = 'different-head'; },
    r => { r.detail[1].conclusion = 'failure'; },
    r => { r.detail = [r.detail[0]]; r.run_attempt = 1; },
    r => { r.detail[0].jobs.find(j => j.conclusion === 'failure').conclusion = 'success'; },
    r => { r.detail[0].jobs.find(j => j.conclusion === 'failure').conclusion = 'cancelled'; },
  ]) {
    const no = clone(yes); mutate(no);
    assert.equal(analyzeEvidence([no]).runs[0].flaky_red, false);
  }
});

test('window excludes push, measurement globs, skipped and partial matrices before taking the newest N', async () => {
  const { analyzeEvidence } = await collector();
  const variants = ['push', 'measurement', 'skipped', 'partial'].map((kind, i) => {
    const r = clone(recorded[0]); r.id = 10 + i; r.created_at = `2026-10-20T00:00:0${i}Z`;
    if (kind === 'push') r.event = 'push';
    if (kind === 'measurement') r.head_branch = 'measure/a4';
    if (kind === 'skipped') for (const j of r.detail[0].jobs.filter(j => j.name.startsWith('test'))) j.conclusion = 'skipped';
    if (kind === 'partial') r.detail[0].jobs.find(j => j.name === 'test-macos').conclusion = 'skipped';
    return r;
  });
  const r = analyzeEvidence([...recorded.toReversed(), ...variants], { last: 2, exclude: ['measure/*', 'unused?'] });
  assert.deepEqual(r.runs.map(r => r.run_id), [39280507122, 39272705714]);
});

test('missing verdicts and empty windows stay unknown rather than becoming zero-second success', async () => {
  const { analyzeEvidence, formatTable } = await collector();
  const r = clone(recorded[0]);
  r.detail[0].jobs.find(j => j.name === 'ci-ok').completed_at = null;
  assert.equal(analyzeEvidence([r]).runs[0].verdict_seconds, null);
  assert.equal(analyzeEvidence([r]).summary.verdict_samples, 0);
  const empty = analyzeEvidence([]);
  assert.equal(empty.summary.p50_seconds, null); assert.equal(empty.summary.p90_seconds, null);
  assert.match(formatTable(empty), /0 ordinary runs/);
});

test('publications include runs outside the window, skipped matrices and every attempt for each selected PR', async () => {
  const { analyzeEvidence, formatTable } = await collector();
  const older = clone(recorded[2]); older.pr = 443; older.id = 123; older.created_at = '2026-10-18T00:00:00Z';
  const skipped = clone(older); skipped.id = 124; skipped.run_attempt = 1; skipped.detail = [];
  const otherPR = clone(older); otherPR.pr = 999; otherPR.id = 125;
  const r = analyzeEvidence([...recorded, older, skipped, otherPR], { last: 1 });
  assert.deepEqual(r.pull_requests.map(p => [p.pr, p.runs.map(r => [r.run_id, r.attempts]), p.attempts]), [
    [443, [[123, 2], [124, 1], [39280507122, 1]], 4],
  ]);
  assert.match(formatTable(r), /123.*2/); assert.match(formatTable(r), /4\.00 attempts\/PR/);
});

// Run 39369271316 was #458's first publication, cancelled by its second (39369371794): every test job concluded
// cancelled, and ci-ok reported failure at 114 s.
const republished = JSON.parse(readFileSync(new URL('./fixtures/ci-evidence/cancelled-by-republication.json', import.meta.url)));

test('R1: a run cancelled by its pull request publishing again leaves the window and p50/p90, but stays a publication', async () => {
  const { analyzeEvidence, formatTable } = await collector();
  const report = analyzeEvidence([...recorded, ...republished]);
  assert.deepEqual(report.runs.map(r => r.run_id), [39369371794, 39280507122, 39272705714, 39268647848]);
  assert.equal(report.summary.runs, 4);
  assert.equal(report.summary.verdict_samples, 4);
  assert.ok(!report.runs.some(r => r.verdict_seconds === 114), 'the 114-second cancelled verdict is not a sample');
  assert.deepEqual(report.pull_requests.find(p => p.pr === 458).runs.map(r => [r.run_id, r.conclusion]),
    [[39369271316, 'cancelled'], [39369371794, 'success']]);
  assert.doesNotMatch(formatTable(report).split('\n\n')[0], /39369271316/);
  assert.match(formatTable(report), /PR #458: 39369271316 \(1 attempts: 1; cancelled\)/);
  const alone = analyzeEvidence([republished[1]]);
  assert.deepEqual([alone.runs, alone.summary.p50_seconds, alone.summary.p90_seconds], [[], null, null]);
});

test('R1: either cancellation signal alone excludes the run', async () => {
  const { analyzeEvidence } = await collector();
  const jobsOnly = clone(republished[1]); jobsOnly.conclusion = 'failure';
  const runOnly = clone(republished[1]);
  for (const j of runOnly.detail[0].jobs.filter(j => j.name.startsWith('test'))) j.conclusion = 'success';
  for (const r of [jobsOnly, runOnly]) assert.deepEqual(analyzeEvidence([r]).runs, []);
});

test('R1: a real red test job keeps the run in the window, even beside cancelled shards', async () => {
  const { analyzeEvidence } = await collector();
  assert.deepEqual(analyzeEvidence([recorded[2]]).runs.map(r => [r.run_id, r.verdict_conclusion]), [[39268647848, 'failure']]);
  const mixed = clone(republished[1]);
  mixed.detail[0].jobs.find(j => j.name === 'test-macos').conclusion = 'failure';
  assert.deepEqual(analyzeEvidence([mixed]).runs.map(r => [r.run_id, r.verdict_seconds]), [[39369271316, 114]]);
  const cancelledRetry = clone(recorded[2]); cancelledRetry.conclusion = 'cancelled';
  assert.equal(analyzeEvidence([cancelledRetry]).runs.length, 1, 'a later attempt\'s cancellation does not hide a first-attempt red');
});

test('a red pre-screen is a real red test job', async () => {
  const { analyzeEvidence } = await collector();
  const mixed = clone(republished[1]);
  Object.assign(mixed.detail[0].jobs.find(j => j.name === 'test-macos'), { name: 'prescreen', conclusion: 'failure' });
  assert.deepEqual(analyzeEvidence([mixed]).runs.map(r => r.run_id), [39369271316]);
});

function cli(t, fixtures) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-ci-evidence-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const responses = join(home, 'responses.json'); writeFileSync(responses, JSON.stringify(fixtures));
  const gh = join(home, 'gh');
  writeFileSync(gh, `#!${process.execPath}\nimport fs from 'node:fs';\nconst args=process.argv.slice(2);\nconst responses=JSON.parse(fs.readFileSync(process.env.CI_RESPONSES));\nconst key=JSON.stringify(args);\nif(!(key in responses)){console.error('Unexpected gh call: '+key);process.exit(7);}\nconst value=responses[key]; if(value.error){console.error(value.error);process.exit(1);}\nconsole.log(typeof value==='string'?value:JSON.stringify(value));\n`);
  // The stub is an ES module even when the scratch HOME has no package metadata.
  writeFileSync(join(home, 'package.json'), '{"type":"module"}'); chmodSync(gh, 0o755);
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: home, CI_RESPONSES: responses };
  return (...args) => spawnExited(process.execPath, [MODULE, ...args], { cwd: home, env, encoding: 'utf8', timeout: 30000 });
}
const key = (...args) => JSON.stringify(args);
function responses() {
  const latest = clone(recorded[0]); delete latest.pr; delete latest.detail;
  const old = { ...latest, id: 8, created_at: '2026-10-18T00:00:00Z', run_attempt: 2 };
  const root = 'repos/example/project';
  return {
    [key('repo','view','--json','nameWithOwner','--jq','.nameWithOwner')]: 'example/project',
    [key('api',`${root}/actions/runs?event=pull_request&per_page=100&page=1`)]: { total_count: 1, workflow_runs: [latest] },
    [key('api',`${root}/actions/runs/${latest.id}/attempts/1/jobs?per_page=100&page=1`)]: { total_count: 8, jobs: latestJobs().slice(0, 4) },
    [key('api',`${root}/actions/runs/${latest.id}/attempts/1/jobs?per_page=100&page=2`)]: { total_count: 8, jobs: latestJobs().slice(4) },
    [key('api',`${root}/commits/${latest.head_sha}/pulls?per_page=100&page=1`)]: [{ number: 443, head: { ref: latest.head_branch } }],
    [key('api',`${root}/actions/runs?event=pull_request&branch=${encodeURIComponent(latest.head_branch)}&per_page=100&page=1`)]: { total_count: 2, workflow_runs: [latest] },
    [key('api',`${root}/actions/runs?event=pull_request&branch=${encodeURIComponent(latest.head_branch)}&per_page=100&page=2`)]: { total_count: 2, workflow_runs: [old] },
  };
}
function latestJobs() { return clone(recorded[0].detail[0].jobs); }

test('real CLI paginates jobs and full branch history, resolves merged PRs, and prints JSON or table', async t => {
  await collector(); const run = cli(t, responses());
  let r = run('--last', '1', '--json'); assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.runs[0].verdict_seconds, 656);
  assert.deepEqual(report.pull_requests[0].runs.map(r => [r.run_id, r.attempts]), [[8, 2], [39280507122, 1]]);
  r = run('--repo', 'example/project', '--last', '1'); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /39280507122.*443.*656/); assert.match(r.stdout, /scope.*227/);
});

test('CLI accepts repository names beginning with a dot without accepting traversal segments', async t => {
  await collector();
  const fixtures = Object.fromEntries(Object.entries(responses()).map(([k, v]) => [k.replaceAll('example/project', 'example/.github'), v]));
  const run = cli(t, fixtures);
  const result = run('--repo', 'example/.github', '--last', '1', '--json');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).runs[0].pr, 443);
});

test('CLI fails visibly for API errors and invalid arguments without partial evidence', async t => {
  await collector(); const fixtures = responses();
  fixtures[key('api','repos/example/project/actions/runs?event=pull_request&per_page=100&page=1')] = { error: 'API unavailable' };
  const run = cli(t, fixtures);
  const r = run('--json'); assert.equal(r.status, 1); assert.match(r.stderr, /API unavailable/); assert.equal(r.stdout, '');
  for (const args of [['--last', '0'], ['--last', '1.5'], ['--last'], ['--repo', '../bad'],
    ['--repo', 'example/.'], ['--repo', 'example/..'], ['--exclude'], ['--unknown']]) {
    const bad = run(...args); assert.notEqual(bad.status, 0); assert.match(bad.stderr, /usage|invalid|requires|unknown/i);
  }
});

// R1: draft #485 was closed unmerged, so run 39433878931 carried no pull_requests and commits/<sha>/pulls
// (merged or open PRs only) returned none for its branch; the whole table aborted.
function closedUnmerged(pulls) {
  const fixtures = responses(), root = 'repos/example/project';
  const latest = fixtures[key('api', `${root}/actions/runs?event=pull_request&per_page=100&page=1`)].workflow_runs[0];
  const closed = { ...clone(latest), id: 39433878931, head_branch: 'manager-a4-measure-draft', head_sha: 'closed-head',
    created_at: '2026-10-20T12:00:00Z', pull_requests: [] };
  fixtures[key('api', `${root}/actions/runs?event=pull_request&per_page=100&page=1`)] = { total_count: 2, workflow_runs: [closed, latest] };
  fixtures[key('api', `${root}/actions/runs/${closed.id}/attempts/1/jobs?per_page=100&page=1`)] = { total_count: 8, jobs: latestJobs() };
  fixtures[key('api', `${root}/commits/${closed.head_sha}/pulls?per_page=100&page=1`)] = [];
  fixtures[key('api', `${root}/pulls?state=all&head=${encodeURIComponent(`example:${closed.head_branch}`)}&per_page=100&page=1`)] = pulls;
  fixtures[key('api', `${root}/actions/runs?event=pull_request&branch=${encodeURIComponent(closed.head_branch)}&per_page=100&page=1`)] = { total_count: 1, workflow_runs: [closed] };
  return fixtures;
}

test('R1: a run whose PR was closed unmerged resolves through the head-branch pulls list', async t => {
  await collector();
  const run = cli(t, closedUnmerged([{ number: 485, state: 'closed', merged_at: null, head: { ref: 'manager-a4-measure-draft', sha: 'closed-head' } }]));
  const r = run('--last', '2', '--json'); assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).runs.map(r => [r.run_id, r.pr]), [[39433878931, 485], [39280507122, 443]]);
});

test('R1: an unresolvable run is named on stderr and the table still prints the other runs', async t => {
  await collector(); const run = cli(t, closedUnmerged([]));
  const r = run('--last', '2'); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /39433878931/); assert.doesNotMatch(r.stderr, /Cannot resolve/);
  assert.match(r.stdout, /39280507122.*443.*656/); assert.doesNotMatch(r.stdout, /39433878931/);
  assert.match(r.stdout, /1 ordinary runs/);
});

// R1: #490's first run 39514873109 (head c8be03e) failed test-macos on a teardown race; the unit minted
// BF-MVHBIAXJUL0X and pushed, and 39515663557 (head 697c29f) passed. compare/c8be03e...697c29f adds one backlog
// file. #431's 39240024638 (head b0cff7c) failed, and 39240980358 (head 056518c) passed after changing
// tests/program.test.mjs. Both are recorded with their compare responses.
const flake = JSON.parse(readFileSync(new URL('./fixtures/ci-evidence/flaky-by-republication.json', import.meta.url)));
// #494's backlog lint failure was fixed by modifying an archived task, not by waiting out a flake.
const backlogFix = JSON.parse(readFileSync(new URL('./fixtures/ci-evidence/backlog-fix-by-republication.json', import.meta.url)));
const compareFrom = compares => (base, head) => {
  const value = compares[`${base}...${head}`];
  if (!value) throw new Error(`no recorded compare ${base}...${head}`);
  return value;
};
const kinds = report => Object.fromEntries(report.runs.map(r => [r.run_id, r.flaky_red]));
const row = (table, id) => table.split('\n').find(line => line.startsWith(`| ${id} |`)).split(' | ');

// BF-MVHEM41UU9V4: the PR body's `## CI attempts` section, in the briefs' line format, states each publication's cause.
const attempts = (...lines) => `Body.\n\n## CI attempts\n\n${lines.join('\n')}\n\n## Checks\n\n- run 39515663557, flaky republication (outside the section)\n`;
const flakeStated = attempts('- run 39514873109, head c8be03e, failure, first', '- run 39515663557, head 697c29f, success, flaky republication');
const fixStated = attempts('- run 39514873109, head c8be03e, failure, first', '- run 39515663557, head 697c29f, success, fix round');

test('BF-MVHEM41UU9V4: CI attempts causes parse from their section only, longest cause first', async () => {
  const { attemptCauses, CAUSES } = await collector();
  assert.deepEqual(CAUSES, ['first', 'fix round', 'flaky retry', 'flaky republication', 'main integration', 'conflict', 'evidence']);
  assert.deepEqual(attemptCauses(attempts('- run 123456789, head abc, success, conflict')), { 123456789: 'conflict' }, 'a merge of the base for a conflict counts on its own');
  assert.deepEqual(attemptCauses(flakeStated), { 39514873109: 'first', 39515663557: 'flaky republication' });
  assert.equal(attemptCauses('no section here: run 39515663557, fix round'), null);
  assert.deepEqual(attemptCauses(attempts('- run 123456789, flaky retry (gh run rerun --failed), not a fix round')), { 123456789: 'flaky retry' });
  assert.deepEqual(attemptCauses(attempts('- run 123456789, head abc, failure, first', 'a line without a run id: fix round')), { 123456789: 'first' });
});

test('EN-MVIXIGN5E16S: layered fix-round causes retain the prefix and never count as flaky republications', async () => {
  const { attemptCauses, analyzeEvidence } = await collector();
  for (const layer of ['code', 'test', 'env', 'premise']) {
    const body = attempts('- run 39514873109, head c8be03e, failure, first',
      `- run 39515663557, head 697c29f, success, fix round (${layer}): src/check.mjs:12; diagnosis changed`);
    assert.deepEqual(attemptCauses(body), { 39514873109: 'first', 39515663557: 'fix round' }, layer);
    const report = analyzeEvidence([...recorded, ...flake.runs], {
      compare: compareFrom(flake.compares), body: pr => pr === 490 ? body : '',
    });
    assert.equal(kinds(report)[39514873109], false, `${layer} is a fix, not a flake`);
  }
  assert.deepEqual(attemptCauses(attempts('- run 123456789, head abc, success, flaky retry (environment: OS differs)')),
    { 123456789: 'flaky retry' });
});

test('R1: a red run answered by a backlog-only republication is a flaky red only when the PR body says so', async () => {
  const { analyzeEvidence, formatTable, UNVERIFIED } = await collector();
  const judged = body => analyzeEvidence([...recorded, ...flake.runs], { compare: compareFrom(flake.compares), body: pr => pr === 490 ? body : '' });
  // No section: the heuristic's verdict, labelled unverified and counted apart.
  const unknown = judged('A body without the section.');
  assert.deepEqual(kinds(unknown), {
    39515663557: false, 39514873109: UNVERIFIED, 39280507122: false, 39272705714: false,
    39240980358: false, 39240024638: false, 39268647848: 'rerun',
  });
  assert.deepEqual([unknown.summary.flaky_reds, unknown.summary.flaky_reds_unverified], [1, 1]);
  const table = formatTable(unknown);
  assert.equal(row(table, 39514873109)[8], 'republication (unverified)');
  assert.equal(row(table, 39268647848)[8], 'yes');
  assert.equal(row(table, 39240024638)[8], 'no');
  assert.match(table, /flaky reds 1 \(1 unverified, not counted\);/);
  // A stated flake counts.
  const flaky = judged(flakeStated);
  assert.equal(kinds(flaky)[39514873109], 'republication');
  assert.deepEqual([flaky.summary.flaky_reds, flaky.summary.flaky_reds_unverified], [2, 0]);
  assert.equal(flaky.runs.find(r => r.run_id === 39514873109).verdict_conclusion, 'failure', 'the verdict stays red');
  assert.match(formatTable(flaky), /flaky reds 2;/);
  // A stated fix round (a backlog-file fix, as #494's) is no flake.
  assert.equal(kinds(judged(fixStated))[39514873109], false);
  // The red run's own line may carry the cause when the next one names none.
  assert.equal(kinds(judged(attempts('- run 39514873109, head c8be03e, failure; fix round 1 followed', '- run 39515663557, head 697c29f, success')))[39514873109], false);
});

test('R1: a republication counts only when it is the next ordinary run, it passed, and its diff stays in backlog/', async () => {
  const { analyzeEvidence } = await collector();
  const [next, red] = flake.runs, pair = `${red.head_sha}...${next.head_sha}`;
  const judge = (runs, change = {}) => kinds(analyzeEvidence(runs, {
    compare: compareFrom({ [pair]: { ...flake.compares[pair], ...change } }) }))[red.id];
  assert.equal(judge([next, red], { status: 'identical', ahead_by: 0, files: [] }), 'republication (unverified)', 'an empty diff');
  assert.equal(judge([next, red], { files: [{ filename: 'backlog/x.md', status: 'renamed', previous_filename: 'ops/x.mjs' }] }),
    false, 'a rename out of code touches code');
  assert.equal(judge([next, red], { files: [{ filename: 'backlogs/x.md', status: 'added' }] }), false, 'a sibling prefix');
  assert.equal(judge([next, red], { status: 'diverged', behind_by: 1 }), false, 'a rewritten head may have dropped a fix');
  assert.equal(judge([red]), false, 'no later run');
  const same = clone(next); same.head_sha = red.head_sha;
  assert.equal(kinds(analyzeEvidence([same, red]))[red.id], 'republication (unverified)', 'the same head passing needs no compare');
  const failed = clone(next); failed.detail[0].jobs.find(j => j.name === 'ci-ok').conclusion = 'failure';
  assert.equal(judge([failed, red]), false, 'the next run failed');
  const otherPR = clone(next); otherPR.pr = 999;
  assert.equal(judge([otherPR, red]), false, 'another pull request');
  const between = clone(red); between.id = red.id + 1; between.created_at = '2026-10-20T23:28:00Z';
  between.head_sha = 'between-head';
  assert.deepEqual(kinds(analyzeEvidence([next, between, red], {
    compare: compareFrom({ [`between-head...${next.head_sha}`]: flake.compares[pair] }) })),
  { [next.id]: false, [between.id]: 'republication (unverified)', [red.id]: false }, 'an intervening red publication is the next run');
});

test('R1: a red run with a later publication and no compare evidence is refused, not judged', async () => {
  const { analyzeEvidence } = await collector();
  assert.throws(() => analyzeEvidence(flake.runs), /compare evidence/);
  assert.throws(() => analyzeEvidence(flake.runs, { compare: () => ({ status: 'ahead' }) }), /Invalid compare/);
});

function republicationResponses(extra = { runs: [], compares: {} }) {
  const root = 'repos/example/project', fixtures = {};
  const runs = [...extra.runs, ...flake.runs, recorded[2]];
  const listed = runs.map(r => { const run = clone(r); delete run.detail; delete run.pr; run.pull_requests = [{ number: r.pr }]; return run; });
  fixtures[key('api', `${root}/actions/runs?event=pull_request&per_page=100&page=1`)] = { total_count: listed.length, workflow_runs: listed };
  for (const r of runs) {
    for (const d of r.detail) {
      fixtures[key('api', `${root}/actions/runs/${r.id}/attempts/${d.attempt}/jobs?per_page=100&page=1`)] = { total_count: d.jobs.length, jobs: d.jobs };
      if (d.attempt > 1) fixtures[key('api', `${root}/actions/runs/${r.id}/attempts/${d.attempt}`)] = { head_sha: d.head_sha, conclusion: d.conclusion };
    }
  }
  for (const branch of new Set(runs.map(r => r.head_branch))) {
    const rows = listed.filter(r => r.head_branch === branch);
    fixtures[key('api', `${root}/actions/runs?event=pull_request&branch=${encodeURIComponent(branch)}&per_page=100&page=1`)] = { total_count: rows.length, workflow_runs: rows };
  }
  for (const [pair, value] of Object.entries({ ...flake.compares, ...extra.compares })) fixtures[key('api', `${root}/compare/${pair}`)] = value;
  for (const pr of new Set(runs.map(r => r.pr))) fixtures[key('api', `${root}/pulls/${pr}`)] = { number: pr, body: '' };
  fixtures[key('api', `${root}/pulls/490`)] = { number: 490, body: flakeStated };
  return fixtures;
}

test('R1: the CLI fetches one compare per red run with a later publication and prints the flake kind', async t => {
  await collector(); const fixtures = republicationResponses(); const run = cli(t, fixtures);
  let r = run('--repo', 'example/project', '--json'); assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(kinds(report), { 39515663557: false, 39514873109: 'republication', 39240980358: false,
    39240024638: false, 39268647848: 'rerun' });
  assert.equal(report.summary.flaky_reds, 2);
  r = run('--repo', 'example/project'); assert.equal(r.status, 0, r.stderr);
  assert.equal(row(r.stdout, 39514873109)[8], 'republication');
  assert.equal(row(r.stdout, 39268647848)[8], 'yes');
  assert.equal(row(r.stdout, 39240024638)[8], 'no');
  assert.match(r.stdout, /flaky reds 2;/);
});

test('R1: a failed compare call stops the CLI without partial evidence', async t => {
  await collector(); const fixtures = republicationResponses();
  fixtures[key('api', `repos/example/project/compare/${Object.keys(flake.compares)[0]}`)] = { error: 'compare unavailable' };
  const r = cli(t, fixtures)('--repo', 'example/project');
  assert.equal(r.status, 1); assert.match(r.stderr, /compare unavailable/); assert.equal(r.stdout, '');
});

test('R1: #494 backlog-content fix is a plain failure; #490 adds-only stays unverified; stated flakes still count', async t => {
  await collector();
  const fixtures = republicationResponses(backlogFix);
  fixtures[key('api', 'repos/example/project/pulls/490')].body = '';
  const result = cli(t, fixtures)('--repo', 'example/project', '--json');
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(kinds(report)[39520316521], false, '#494 modified an existing task to fix backlog lint');
  assert.equal(kinds(report)[39514873109], 'republication (unverified)', '#490 only added a task');
  assert.deepEqual([report.summary.flaky_reds, report.summary.flaky_reds_unverified], [1, 1], 'only the same-head rerun is counted');

  fixtures[key('api', 'repos/example/project/pulls/494')].body = attempts(
    '- run 39520316521, head 692e7b5, failure, first',
    '- run 39521036010, head cecd6c0, success, flaky republication');
  const stated = cli(t, fixtures)('--repo', 'example/project', '--json');
  assert.equal(stated.status, 0, stated.stderr);
  assert.equal(kinds(JSON.parse(stated.stdout))[39520316521], 'republication', 'the stated cause outranks the heuristic');
});

test('R1: unstated republications require only added backlog files, while stated causes outrank the diff', async () => {
  const { analyzeEvidence } = await collector();
  const [next, red] = backlogFix.runs, pair = `${red.head_sha}...${next.head_sha}`;
  for (const [files, expected] of [
    [[{ filename: 'backlog/new.md', status: 'added' }], 'republication (unverified)'],
    [[{ filename: 'backlog/task.md', status: 'modified' }], false],
    [[{ filename: 'backlog/task.md', status: 'removed' }], false],
    [[{ filename: 'backlog/archive/task.md', status: 'renamed', previous_filename: 'backlog/task.md' }], false],
    [[{ filename: 'backlog/task.md', status: 'copied' }], false],
    [[{ filename: 'backlog/new.md', status: 'added', previous_filename: 'backlog/task.md' }], false],
    [[{ filename: 'backlog/new.md', status: 'added' }, { filename: 'backlog/task.md', status: 'modified' }], false],
    [[{ filename: 'ops/task.mjs', status: 'modified' }], false],
    [Array.from({ length: 300 }, (_, i) => ({ filename: `backlog/task-${i}.md`, status: 'added' })), false],
  ]) {
    const compare = compareFrom({ [pair]: { ...backlogFix.compares[pair], files } });
    const judge = body => kinds(analyzeEvidence(backlogFix.runs, { compare, body: () => body }))[red.id];
    assert.equal(judge(''), expected, JSON.stringify(files.slice(0, 2)));
    assert.equal(judge(attempts(`- run ${next.id}, head cecd6c0, success, flaky republication`)), 'republication');
    assert.equal(judge(attempts(`- run ${next.id}, head cecd6c0, success, fix round`)), false);
  }
});

test('R1: malformed or failed #494 compare evidence aborts the CLI without a partial report', async t => {
  await collector();
  for (const [response, error] of [
    [{ status: 'ahead' }, /Invalid compare evidence/],
    [{ error: 'compare unavailable' }, /compare unavailable/],
  ]) {
    const fixtures = republicationResponses(backlogFix);
    fixtures[key('api', `repos/example/project/compare/${Object.keys(backlogFix.compares)[0]}`)] = response;
    const r = cli(t, fixtures)('--repo', 'example/project', '--json');
    assert.equal(r.status, 1); assert.match(r.stderr, error); assert.equal(r.stdout, '');
  }
});
