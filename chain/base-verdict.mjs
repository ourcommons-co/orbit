#!/usr/bin/env node
// Main and the green-base gate reuse a run on the exact commit they judge first, then PR evidence on its recorded tested
// tree, each with unambiguous execution-level proof on Ubuntu and, where the workflow places it, macOS. Where the tip's
// workflow places macOS on neither pull requests nor landings, a PR run's three Ubuntu shards are full evidence for its
// tree (BF-MWTVSZRV9P0Q); a placement that cannot be read keeps test-macos required. Missing/inconsistent proof never substitutes head-tree equality. Scope falls back to the full matrix; the reader preserves
// newest-main pending/red precedence. ci.reuse is read from the judged tip, never the checkout, and so is the macOS
// placement (MACOS_ON_LANDING and MACOS_ON_PR in the tip's .github/workflows/test.yml): a run on a commit ran that commit's workflow.
// The reader alone allows a direct tested-tree -> final-tip or exact-ancestor -> final-tip backlog diff, with pinned lint, scan and doc-to-task integrity tests.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { loadProject, topLevel } from '../plugin/lib/config.mjs';

export const MATRIX_JOB = 'ci-ok';
// These tests read task paths from docs, research fixtures or repository discovery, beyond literal ids in tests/.
export const BACKLOG_INTEGRITY_TESTS = [
  'tests/program-spec.test.mjs', 'tests/program-pm-practice.test.mjs', 'tests/operator-docs.test.mjs',
  'tests/static-safety.test.mjs',
];
export const DEFAULT_BOUND_MINUTES = 35, DEFAULT_DEPTH = 3;
// How many of main's commits after the last eligible version the gate reads; more than this and a red stays red.
export const AFTER_TAG_COMMITS = 50;
export const REQUIRED_JOBS = [
  'test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)',
  'test (ubuntu-latest, 4)', 'test (ubuntu-latest, 5)', 'test (ubuntu-latest, 6)',
  'test-macos',
];
// A main run's macOS evidence: the Darwin subset, or the whole suite under the older job name a project may still run.
export const MAIN_MACOS_JOBS = ['test-macos-subset', 'test-macos'];
const MAIN_UBUNTU_JOBS = REQUIRED_JOBS.slice(0, 6);
// A step of ci-ok, after its verdict, and before that a job of its own: either way a run that took the reuse path.
const REUSE_MARKER = 'reuse-verified';
// A pull request's head_sha is not what it tested (GitHub runs its merge ref), so only these runs tested their own commit.
const SELF_TESTING_EVENTS = ['push', 'merge_group'];
const RED = new Set(['failure', 'timed_out', 'startup_failure', 'action_required']);
const EXIT = { green: 0, red: 1, pending: 3, unknown: 4 };
const oid = s => typeof s === 'string' && /^[0-9a-f]{40,64}$/.test(s);
const integer = n => Number.isSafeInteger(n) && n > 0;
const time = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(s) ? Date.parse(s) : NaN;
const need = (ok, why) => { if (!ok) throw new Error(why); };
const backlogOnly = paths => Array.isArray(paths) && paths.length > 0 && paths.every(p => typeof p === 'string' && p.startsWith('backlog/'));

/**
 * The changed task files a suite test names (BF-MVF5W26G1LBN): a test that reads one of this repository's own task
 * files makes it suite input, which backlog lint and the scan do not cover. A file counts as named when its id (the
 * name without .md) appears anywhere under tests/ at <rev>, case-insensitively: a read by path, an id in a list, or a
 * comment alike. Over-matching only costs a full run; a search that fails throws, so callers fail closed.
 */
export function suiteNamedTasks(root, paths, { rev = 'HEAD', sh = spawnRunner } = {}) {
  return paths.filter((p) => {
    const id = basename(p).replace(/\.md$/i, '');
    if (!id) return true;
    const r = sh('git', ['-C', root, 'grep', '-q', '-i', '-F', '-e', id, rev, '--', 'tests']);
    if (r.code === 0) return true;
    if (r.code === 1) return false;
    throw new Error(`cannot search tests for ${id}: ${r.stderr || r.code}`);
  });
}
/**
 * The one backlog-only rule (CI's scope step and the lander): every changed path under backlog/ and no suite test at
 * `rev` names one of them. Any error in the check, a failed search included, is false, so the full matrix runs.
 */
export function isBacklogOnly(root, paths, { rev = 'HEAD', sh = spawnRunner } = {}) {
  try { return backlogOnly(paths) && suiteNamedTasks(root, paths, { rev, sh }).length === 0; } catch { return false; }
}
const byNewest = (a, b) => (b.createdAt ?? b.created_at ?? '').localeCompare(a.createdAt ?? a.created_at ?? '') || b.id - a.id;
const newest = runs => [...runs].sort(byNewest)[0];
export function spawnRunner(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts });
  return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr || r.error?.message || '' };
}

/** Classify executions, not job ids or run_attempt labels (reruns relist carried jobs).
 * Require each execution to fit one attempt's observed time interval, with no overlapping
 * executions of a required name. Unknown timestamp shapes deliberately lose the optimisation. */
export function executionsFrom(attempts, pages, names = REQUIRED_JOBS) {
  need(Array.isArray(attempts) && attempts.length > 0, 'missing attempts');
  let previous = -Infinity;
  const intervals = attempts.map((a, i) => {
    const start = time(a.run_started_at), end = time(a.updated_at);
    need(a.run_attempt === i + 1 && Number.isFinite(start) && Number.isFinite(end) && start > previous && end >= start, 'missing or unordered attempt timestamps');
    if (i) need(time(attempts[i - 1].updated_at) < start, 'overlapping attempts');
    previous = start; return { start, end };
  });
  need(Array.isArray(pages) && pages.every(p => Array.isArray(p.jobs)), 'missing job pages');
  return names.map(name => {
    const executions = new Map();
    for (const j of pages.flatMap(p => p.jobs).filter(j => j.name === name)) {
      const start = time(j.started_at), end = time(j.completed_at);
      need(integer(j.id) && Number.isFinite(start) && Number.isFinite(end) && end >= start && j.status === 'completed', `${name}: missing or invalid execution timestamps/status`);
      const k = intervals.findLastIndex(a => a.start <= start);
      need(k >= 0 && end <= intervals[k].end, `${name}: execution outside a single attempt`);
      const key = `${start}/${end}`, old = executions.get(key);
      need(!old || old.conclusion === j.conclusion, `${name}: conflicting conclusions for identical timestamps`);
      if (old) { if (!old.job_ids.includes(j.id)) old.job_ids.push(j.id); }
      else executions.set(key, { name, attempt: k + 1, job_ids: [j.id], started_at: j.started_at, completed_at: j.completed_at, start, end, conclusion: j.conclusion });
    }
    const rows = [...executions.values()].sort((a, b) => a.start - b.start);
    need(rows.length > 0, `${name}: missing execution`);
    for (let i = 1; i < rows.length; i++) need(rows[i].start > rows[i - 1].end, `${name}: unordered or overlapping executions`);
    const last = rows.at(-1); need(last.conclusion === 'success', `${name}: latest execution ${last.conclusion}`);
    last.job_ids.sort((a, b) => a - b);
    const { start, end, ...execution } = last; return execution;
  });
}

/** One run's executions of the named jobs, refused unless its attempts, jobs and final read all agree with the run. */
function settledExecutions(r, f, names) {
  need(integer(r.run_attempt) && f.attempts?.length === r.run_attempt, 'incomplete attempts');
  for (const a of f.attempts) need(a.id === r.id && a.head_sha === r.head_sha, 'attempt identity mismatch');
  const executions = executionsFrom(f.attempts, f.jobPages, names);
  for (const j of f.jobPages.flatMap(p => p.jobs).filter(j => names.includes(j.name) || j.name === 'scope')) need(j.run_id === r.id && j.head_sha === r.head_sha, 'job identity mismatch');
  need(f.runAfter?.id === r.id, 'missing final run read');
  for (const key of ['status', 'conclusion', 'run_attempt', 'updated_at', 'head_sha', 'event', 'path']) need(r[key] !== undefined && r[key] === f.runAfter[key], `run changed ${key}`);
  need(Number.isFinite(time(r.updated_at)), 'invalid run updated_at');
  return executions;
}

/** Whether the facts' placement asks a landing run for a macOS job: yes unless the judged tip's workflow says landing runs none. */
const macosRequired = f => f?.macos?.onLanding !== false;
/** Whether a tested tree's PR run must carry test-macos: yes unless the judged tip's workflow places macOS on neither PRs nor landings. */
const treeMacosRequired = f => macosRequired(f) || f?.macos?.onPr !== false;

/** A completed green run on the judged commit itself, whose Ubuntu shards (and macOS job, where placed) really executed and succeeded. */
function exactRun(c, sha, macos = true) {
  const r = c.run;
  need(integer(r?.id) && oid(sha) && r.head_sha === sha, 'not a run on the judged commit');
  need(SELF_TESTING_EVENTS.includes(r.event) && r.path === '.github/workflows/test.yml', 'wrong event or workflow');
  need(r.status === 'completed' && r.conclusion === 'success', `run ${r.id} is ${r.status}/${r.conclusion}`);
  const listed = (c.jobPages ?? []).flatMap(p => p.jobs ?? []).map(j => j.name);
  const names = macos ? [...MAIN_UBUNTU_JOBS, MAIN_MACOS_JOBS.find(name => listed.includes(name)) ?? MAIN_MACOS_JOBS[0]] : MAIN_UBUNTU_JOBS;
  return { id: r.id, executions: settledExecutions(r, c, names) };
}
function exactProof(c, sha, macos = true) { try { return exactRun(c, sha, macos); } catch { return null; } }

/** The reader's backlog exception: proven evidence compared directly with the final tip, whose pinned checks pass. */
function requireBacklogTip(f, result, outside) {
  need(f.allowBacklog === true && backlogOnly(f.paths), outside);
  const v = f.tipValidation;
  if (v?.sha !== f.target.sha || v.lint !== 'success' || v.scan !== 'success') {
    result.status = v?.sha === f.target.sha && [v.lint, v.scan].includes('failure') ? 'red' : 'unknown';
    throw new Error('pinned tip backlog lint/scan/doc integrity failed or unreadable');
  }
  // lint and scan cover task text, not a task file a suite test reads (BF-MVF5W26G1LBN)
  need(Array.isArray(f.suiteReads), 'suite readers unknown for the changed task files');
  need(f.suiteReads.length === 0, `a suite test names a changed task file: ${f.suiteReads.join(', ')}`);
}

/** Pure, shared trust decision over raw gathered facts. Every refusal carries the full snapshot. */
export function judgeProof(f = {}) {
  const result = { proven: false, fallback: 'matrix', switch: f.reuse?.state ?? 'unreadable', raw: f };
  try {
    need(f.reuse?.enabled === true && f.reuse.state === 'enabled', `ci.reuse ${result.switch}`);
    const macos = macosRequired(f);
    // Before the tree path and any failure of its facts: this evidence needs no tree reconstruction.
    for (const c of f.exact?.candidates ?? []) {
      const e = oid(f.target?.tree) && exactProof(c, f.target?.sha, macos);
      if (e) return { ...result, proven: true, fallback: null, via: 'sha', run: e.id, executions: e.executions,
        reason: `run ${e.id} on this exact commit ${f.target.sha}; ${e.executions.map(j => `${j.name} executing attempt ${j.attempt} jobs ${j.job_ids.join(',')}`).join('; ')}; ci.reuse ${result.switch}` };
    }
    // An ancestor's run proves that commit's tree and no further: only the direct diff from it reaches the tip.
    for (const c of f.ancestor?.candidates ?? []) {
      const e = oid(f.target?.tree) && exactProof(c, f.ancestor.sha, macos);
      if (!e) continue;
      need(!f.error, f.error);
      requireBacklogTip(f, result, `ancestor ${f.ancestor.sha} differs outside permitted backlog exception`);
      return { ...result, proven: true, fallback: null, via: 'sha-backlog', run: e.id, executions: e.executions,
        reason: `run ${e.id} on ancestor ${f.ancestor.sha}; ${e.executions.map(j => `${j.name} executing attempt ${j.attempt} jobs ${j.job_ids.join(',')}`).join('; ')}; backlog-only diff to ${f.target.sha}; ci.reuse ${result.switch}` };
    }
    need(!f.error, f.error);
    need(oid(f.target?.tree) && oid(f.target?.head), 'missing judged tree or merged head');
    need(Array.isArray(f.runs) && f.runs.length > 0, 'no pull_request run');
    for (const r of f.runs) need(integer(r.id) && Number.isFinite(time(r.created_at)), 'unorderable run list');
    const r = newest(f.runs);
    need(r.event === 'pull_request' && r.path === '.github/workflows/test.yml' && r.head_sha === f.target.head, 'wrong event, workflow or head');
    need(r.status === 'completed' && r.conclusion === 'success', `newest PR run ${r.id} is ${r.status}/${r.conclusion}`);
    const executions = settledExecutions(r, f, treeMacosRequired(f) ? REQUIRED_JOBS : MAIN_UBUNTU_JOBS);
    const artifacts = f.artifacts?.filter(a => a.name === 'tested-tree');
    need(artifacts?.length === 1 && artifacts[0].expired === false && integer(artifacts[0].id), 'missing, expired or ambiguous tested-tree artifact');
    const a = f.record;
    need(a?.schema === 'tested-tree/1' && String(a.run_id) === String(r.id) && a.head_sha === r.head_sha, 'artifact schema/run/head mismatch');
    need(integer(a.writer_attempt) && a.writer_attempt <= r.run_attempt, 'invalid artifact writer_attempt');
    for (const key of ['base_sha', 'merge_sha', 'tested_tree', 'workflow_blob']) need(oid(a[key]), `invalid artifact ${key}`);
    const scope = executionsFrom(f.attempts, f.jobPages, ['scope'])[0];
    need(scope.attempt === a.writer_attempt, 'artifact writer did not execute effective scope');
    need(f.reconstruction?.tree === a.tested_tree, 'merge-tree mismatch');
    need(f.reconstruction?.workflowBlob === a.workflow_blob, 'workflow-blob mismatch');
    let via = 'tree';
    if (f.target.tree !== a.tested_tree) {
      requireBacklogTip(f, result, 'tested tree differs outside permitted backlog exception');
      via = 'tree-backlog';
    }
    return { ...result, proven: true, fallback: null, via, run: r.id, executions, tested_tree: a.tested_tree, workflow_blob: a.workflow_blob,
      reason: `run ${r.id}; ${executions.map(j => `${j.name} executing attempt ${j.attempt} jobs ${j.job_ids.join(',')}`).join('; ')}; tested tree ${a.tested_tree}; workflow blob ${a.workflow_blob}; ci.reuse ${result.switch}` };
  } catch (e) { return { ...result, reason: e.message || 'unreadable proof' }; }
}

export function readReuse(main, tip, sh = spawnRunner) {
  const r = sh('git', ['-C', main, 'show', `${tip}:.orbit/config.json`]);
  if (r.code !== 0) return { enabled: false, state: 'unreadable' };
  try {
    const c = JSON.parse(r.stdout);
    need(c && typeof c === 'object' && !Array.isArray(c), 'config');
    if ('ci' in c) need(c.ci && typeof c.ci === 'object' && !Array.isArray(c.ci), 'ci');
    if (c.ci) need(Object.keys(c.ci).every(k => k === 'reuse'), 'unknown ci key');
    if (c.ci && 'reuse' in c.ci) need(typeof c.ci.reuse === 'boolean', 'reuse');
    return { enabled: c.ci?.reuse !== false, state: c.ci?.reuse === false ? 'disabled' : 'enabled' };
  } catch { return { enabled: false, state: 'malformed' }; }
}
/**
 * Where macOS runs, from the judged tip's own workflow, as ci.reuse is read from its config: MACOS_ON_LANDING and MACOS_ON_PR
 * in ci-ok's env (.github/workflows/test.yml, docs/REVIEW.md). A landing 'false' means a push to main or land/** and a merge
 * group run no macOS, so a main run is full evidence on its Ubuntu shards; with the PR flag 'false' too, so is a tested
 * tree's PR run. Anything else keeps a macOS job required, as before the flags: a workflow with no such flag (a project's
 * own), one that cannot be read or parsed, and a flag that is neither value.
 */
export function readMacosPlacement(main, tip, sh = spawnRunner) {
  const r = sh('git', ['-C', main, 'show', `${tip}:.github/workflows/test.yml`]);
  if (r.code !== 0) return { onLanding: true, state: 'unreadable', onPr: true, prState: 'unreadable' };
  return macosPlacementOf(r.stdout);
}
// A flag's own line in the workflow: the key at the start of a line, one scalar, an optional comment. No YAML parser
// here: this module runs copied alone into scratch checkouts (the scope step, the shard runner) with no node_modules.
const flagLine = key => new RegExp(`^[ \\t]*${key}:[ \\t]*(?:'([^'\\n]*)'|"([^"\\n]*)"|([^\\s#'"]+))[ \\t]*(?:#.*)?$`, 'gm');
const MACOS_ON_LANDING_LINE = flagLine('MACOS_ON_LANDING'), MACOS_ON_PR_LINE = flagLine('MACOS_ON_PR');
/** One flag's state: exactly one line, 'true' or 'false'; none is absent, anything else malformed. */
function flagState(text, line) {
  const found = [...text.matchAll(line)].map(m => m[1] ?? m[2] ?? m[3]);
  if (found.length === 0) return 'absent';
  return found.length === 1 && ['true', 'false'].includes(found[0]) ? found[0] : 'malformed';
}
/** The placement a workflow's text declares, for landings and for pull requests: only a 'false' flag places no macOS. Pure. */
export function macosPlacementOf(text) {
  if (typeof text !== 'string') return { onLanding: true, state: 'malformed', onPr: true, prState: 'malformed' };
  const state = flagState(text, MACOS_ON_LANDING_LINE), prState = flagState(text, MACOS_ON_PR_LINE);
  return { onLanding: state !== 'false', state, onPr: prState !== 'false', prState };
}
function commands(main, sh) {
  const exec = (cmd, args, opts = {}) => { const r = sh(cmd, args, { cwd: main, ...opts }); need(r.code === 0, `${cmd}: ${(r.stderr || r.stdout || 'failed').trim()}`); return r.stdout; };
  const git = (...args) => exec('git', ['-C', main, ...args]).trim(); // safety-allow: local argument-array runner; spawnSync never uses a shell
  const api = path => JSON.parse(exec('gh', ['api', path])); // safety-allow: local argument-array runner; spawnSync never uses a shell
  const pages = (path, field) => {
    const result = []; let count = 0, total;
    for (let page = 1; ; page++) {
      const p = api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      need(Number.isSafeInteger(p.total_count) && p.total_count >= 0 && Array.isArray(p[field]), `invalid ${field} page`);
      total ??= p.total_count; need(total === p.total_count, `changing ${field} total`);
      result.push(p); count += p[field].length;
      need(count <= total && (p[field].length > 0 || count === total), `incomplete ${field} pagination`);
      if (count === total) return result;
    }
  };
  return { exec, git, api, pages };
}
function validateTip(main, sha, sh) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-base-check-')), checkout = join(dir, 'repo');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('ORBIT_') && !k.startsWith('GIT_')));
  env.HOME = dir;
  delete env.NODE_OPTIONS;
  delete env.NODE_TEST_CONTEXT; // a fresh scan runner, even when the caller is itself a test

  try {
    for (const args of [['clone', '--shared', '--no-checkout', '--', main, checkout], ['-C', checkout, 'checkout', '--detach', sha, '--']]) need(sh('git', args, { env }).code === 0, 'cannot check out pinned tip');
    if (existsSync(join(main, 'node_modules'))) {
      symlinkSync(join(main, 'node_modules'), join(checkout, 'node_modules'), 'dir');
      // A `node_modules/` ignore pattern matches only a directory, so the link would read as an untracked file (T-MVNITPU5EFKZ).
      appendFileSync(join(checkout, '.git', 'info', 'exclude'), '\n/node_modules\n');
    }
    const lint = sh(process.execPath, ['ops/backlog_cli.mjs', 'lint', '--json'], { cwd: checkout, env });
    const parsed = JSON.parse(lint.stdout);
    const scan = sh(process.execPath, ['--test', '--test-reporter=tap', 'tests/scan.test.mjs', ...BACKLOG_INTEGRITY_TESTS], { cwd: checkout, env });
    return { sha, lint: lint.code === 0 && parsed.ok === true ? 'success' : lint.code === 1 && Array.isArray(parsed.errors) ? 'failure' : 'unknown',
      scan: scan.code === 0 ? 'success' : scan.code === 1 && /not ok/.test(scan.stdout) ? 'failure' : 'unknown' };
  } catch (e) { return { sha, lint: 'unknown', scan: 'unknown', detail: e.message }; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

/** One run's attempts and every job listing of them, for settledExecutions. */
function readExecutions(r, root, { api, pages }) {
  need(integer(r.run_attempt), 'invalid run_attempt');
  const attempts = [], jobPages = [];
  for (let k = 1; k <= r.run_attempt; k++) {
    attempts.push(api(`${root}/runs/${r.id}/attempts/${k}`));
    jobPages.push(...pages(`${root}/runs/${r.id}/attempts/${k}/jobs`, 'jobs'));
  }
  jobPages.push(...pages(`${root}/runs/${r.id}/jobs?filter=all`, 'jobs'));
  return { attempts, jobPages };
}

/** The commit's own earlier runs, newest first, until one proves it. A failed read leaves the tree path to decide. */
function gatherExact(sha, root, cmd, macos) {
  const exact = { candidates: [] };
  try {
    const listed = cmd.pages(`${root}/workflows/test.yml/runs?head_sha=${sha}&status=success`, 'workflow_runs').flatMap(p => p.workflow_runs);
    for (const run of listed.filter(r => SELF_TESTING_EVENTS.includes(r.event)).sort(byNewest)) {
      const c = { run, ...readExecutions(run, root, cmd), runAfter: cmd.api(`${root}/runs/${run.id}`) };
      exact.candidates.push(c);
      if (exactProof(c, sha, macos)) break;
    }
  } catch (e) { exact.error = e.message; }
  return exact;
}

/** The diff from proven evidence directly to the tip, and, when it is backlog-only, the pinned checks on that tip. */
function gatherBacklogDiff(f, from, main, sh, exec) {
  const diff = exec('git', ['-C', main, 'diff', '--name-only', '--no-renames', '-z', from, f.target.tree, '--']); // safety-allow: local argument-array runner; spawnSync never uses a shell
  need(!diff || diff.endsWith('\0'), 'truncated path list');
  f.paths = diff ? diff.slice(0, -1).split('\0') : [];
  if (backlogOnly(f.paths)) { f.suiteReads = suiteNamedTasks(main, f.paths, { rev: f.target.sha, sh }); f.tipValidation = validateTip(main, f.target.sha, sh); }
}

/** Read-only gather; gh run download writes only a private temporary directory. No token widening. */
export function gatherProof({ main = process.cwd(), tip = 'HEAD', source = tip, sh = spawnRunner, allowBacklog = false } = {}) {
  const f = { reuse: readReuse(main, tip, sh), macos: readMacosPlacement(main, tip, sh), allowBacklog };
  if (!f.reuse.enabled) return f;
  const cmd = commands(main, sh), { exec, git, api, pages } = cmd;
  let dir;
  try {
    f.target = { sha: git('rev-parse', tip), tree: git('rev-parse', `${tip}^{tree}`) };
    const repo = exec('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim(); // safety-allow: local argument-array runner; spawnSync never uses a shell
    need(/^[\w.-]+\/[\w.-]+$/.test(repo), 'invalid repository');
    const root = `repos/${repo}/actions`;
    // Scope reads only the tip's own runs. The reader may read an ancestor's, which prove the tip only over a backlog-only diff.
    const sourceSha = git('rev-parse', source), macos = macosRequired(f);
    if (sourceSha === f.target.sha) {
      f.exact = gatherExact(f.target.sha, root, cmd, macos);
      if (f.exact.candidates.some(c => exactProof(c, f.target.sha, macos))) return f;
    } else if (allowBacklog) {
      f.ancestor = { sha: sourceSha, tree: git('rev-parse', `${source}^{tree}`), ...gatherExact(sourceSha, root, cmd, macos) };
      if (f.ancestor.candidates.some(c => exactProof(c, sourceSha, macos))) { gatherBacklogDiff(f, f.ancestor.tree, main, sh, exec); return f; }
    }
    const parent = sh('git', ['-C', main, 'rev-parse', '--verify', '-q', `${source}^2`]);
    need(parent.code === 0, 'no earlier run proves this commit, and it has no second parent to reuse a tested tree from');
    f.target.head = parent.stdout.trim();
    need(oid(f.target.head), 'missing second parent');
    f.runPages = pages(`${root}/workflows/test.yml/runs?event=pull_request&head_sha=${f.target.head}`, 'workflow_runs');
    f.runs = f.runPages.flatMap(p => p.workflow_runs);
    const r = newest(f.runs); need(r?.status === 'completed' && r.conclusion === 'success', 'newest PR run is not completed success');
    Object.assign(f, readExecutions(r, root, cmd));
    f.artifactPages = pages(`${root}/runs/${r.id}/artifacts`, 'artifacts');
    f.artifacts = f.artifactPages.flatMap(p => p.artifacts);
    const a = f.artifacts.filter(a => a.name === 'tested-tree');
    need(a.length === 1 && a[0].expired === false, 'missing, expired or ambiguous artifact');
    dir = mkdtempSync(join(tmpdir(), 'orbit-tested-tree-'));
    exec('gh', ['run', 'download', String(r.id), '--repo', repo, '-n', 'tested-tree', '--dir', dir]); // safety-allow: local argument-array runner; spawnSync never uses a shell
    f.record = JSON.parse(readFileSync(join(dir, 'tested-tree.json'), 'utf8'));
    const record = f.record;
    for (const key of ['base_sha', 'head_sha', 'tested_tree', 'workflow_blob']) need(oid(record[key]), `invalid artifact ${key}`);
    // A merge conflict or missing object is not an unsupported-feature fallback.
    const merged = sh('git', ['-C', main, 'merge-tree', '--write-tree', record.base_sha, record.head_sha]);
    let tree;
    if (merged.code === 0) tree = merged.stdout.trim();
    else if (merged.code === 129 && /unknown (?:option|switch).*write-tree|usage: git merge-tree/i.test(merged.stderr)) {
      git('merge-base', '--is-ancestor', record.base_sha, record.head_sha);
      tree = git('rev-parse', `${record.head_sha}^{tree}`);
    } else throw new Error(`merge-tree failed: ${merged.stderr || merged.stdout}`);
    f.reconstruction = { tree, workflowBlob: git('rev-parse', `${record.tested_tree}:.github/workflows/test.yml`) };
    if (allowBacklog && f.target.tree !== record.tested_tree) gatherBacklogDiff(f, record.tested_tree, main, sh, exec);
    f.runPagesAfter = pages(`${root}/workflows/test.yml/runs?event=pull_request&head_sha=${f.target.head}`, 'workflow_runs');
    const newestAfter = newest(f.runPagesAfter.flatMap(p => p.workflow_runs));
    need(newestAfter?.id === r.id, 'newer PR run appeared while gathering');
    for (const key of ['status', 'conclusion', 'run_attempt', 'updated_at']) need(newestAfter[key] === r[key], `PR selection changed ${key}`);
    f.runAfter = api(`${root}/runs/${r.id}`);
  } catch (e) { f.error = e.message; }
  finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
  return f;
}

// A run's passed jobs as full evidence: ci-ok with the three Ubuntu shards, and a macOS job where the placement runs one.
const hasMatrix = (r, matrixJob, macos = true) => Array.isArray(r.jobs) && (matrixJob !== MATRIX_JOB ? r.jobs.includes(matrixJob) :
  (r.jobs.includes(MATRIX_JOB) && MAIN_UBUNTU_JOBS.every(j => r.jobs.includes(j)) && (!macos || MAIN_MACOS_JOBS.some(j => r.jobs.includes(j))) || r.jobs.includes('test (ubuntu-latest)') && r.jobs.some(j => /^test \(macos-latest(?:, [^)]+)?\)$/.test(j))));
const lintOnly = r => r?.status === 'completed' && r.conclusion === 'success' && r.jobs?.includes('backlog');
// The aggregate failure may be ci-ok enforcing main's macOS requirement without a runner.
// Require the entire remaining job set to be settled and successful (or intentionally skipped).
function unacquiredMacosCandidate(r) {
  if (r?.event !== 'push' || r.status !== 'completed' || r.conclusion !== 'failure') return null;
  const pages = r.raw?.jobPages;
  if (!Array.isArray(pages) || !pages.every(p => Array.isArray(p?.jobs))) return null;
  const jobs = pages.flatMap(p => p.jobs);
  if (!jobs.every(j => j && j.status === 'completed')) return null;
  const one = name => { const matches = jobs.filter(j => j.name === name); return matches.length === 1 ? matches[0] : null; };
  const mac = MAIN_MACOS_JOBS.map(one).find(Boolean);
  if (!integer(mac?.id) || mac.conclusion !== 'cancelled' || mac.runner_id !== 0 || !Array.isArray(mac.steps) || mac.steps.length) return null;
  if (one(MATRIX_JOB)?.conclusion !== 'failure' || !MAIN_UBUNTU_JOBS.every(name => one(name)?.conclusion === 'success')) return null;
  return jobs.every(j => j === mac || j.name === MATRIX_JOB || ['success', 'skipped'].includes(j.conclusion)) ? mac : null;
}
function neverAcquiredMacos(r) {
  const mac = unacquiredMacosCandidate(r), reading = r.raw?.macosAnnotations;
  return mac && reading?.jobId === mac.id && !reading.error && Array.isArray(reading.annotations) &&
    reading.annotations.some(a => a?.annotation_level === 'failure' && typeof a.message === 'string' && a.message.startsWith('The job was not acquired by Runner of type hosted'));
}
export function judge(facts) {
  const { chain = [], matrixJob = MATRIX_JOB, now = new Date().toISOString(), bound = DEFAULT_BOUND_MINUTES } = facts;
  const tip = chain[0], unknown = detail => ({ status: 'unknown', via: 'run', sha: tip?.sha ?? null, detail });
  if (facts.error || !tip) return unknown(facts.error || 'no tip to judge');
  for (let k = 0; k < chain.length; k++) {
    const c = chain[k], r = newest(c.runs ?? []);
    const result = (status, detail, extra = {}) => ({ status, detail, via: 'run', sha: tip.sha, run: r?.id, ...extra });
    if (r && RED.has(r.conclusion)) {
      if (matrixJob === MATRIX_JOB && neverAcquiredMacos(r)) return result('unknown', `macOS hosted runner was never acquired: re-run ${r.id}'s failed jobs only if nothing newer is queued`);
      return result('red', `run ${r.id} concluded ${r.conclusion}`);
    }
    if (r?.conclusion === 'cancelled') return result('unknown', `cancelled: re-run ${r.id}`);
    if (r?.jobsError) return result('unknown', r.jobsError);
    const pending = () => { const age = (Date.parse(now) - Date.parse(r.createdAt)) / 60_000; return result('pending', `run ${r.id} is ${r.status}; ${Math.round(age)} min old (bound ${bound})`, { past_bound: age > bound }); };
    if (r && r.status !== 'completed' && r.executing) return pending();
    if (k === 0 && r?.status === 'completed' && r.conclusion === 'success' && hasMatrix(r, matrixJob, macosRequired(facts))) {
      return result('green', `run ${r.id} succeeded with the matrix${macosRequired(facts) ? ' and macOS' : ' (landing runs no macOS)'}; ci.reuse ${facts.reuse?.state ?? 'unreadable'}`);
    }
    if (facts.reuse?.enabled === true && c.proof?.target?.sha === tip.sha && c.proof?.target?.tree === tip.tree) {
      const p = judgeProof(c.proof);
      if (p.proven) return result('green', p.reason, { via: p.via, run: p.run, proof: p });
      if (p.status === 'red') return result('red', p.reason);
    }
    if (r && r.status !== 'completed') return pending();
    if (k === 0 && facts.reuse?.enabled === true && r?.conclusion === 'success' && r.jobs?.includes(REUSE_MARKER) && r.jobs.includes('ci-ok')) return result('green', `run ${r.id} completed reuse-verified and ci-ok; ci.reuse ${facts.reuse.state}`);
    if (!facts.reuse?.enabled || !lintOnly(r)) return unknown('required tested-tree platform evidence missing or unreadable');
  }
  return unknown('backlog ancestry exhausted without proof against the final tip');
}
export function runsFrom(json) {
  return JSON.parse(json).map(r => ({ id: r.databaseId, name: r.workflowName ?? r.name, status: r.status, conclusion: r.conclusion ?? null, createdAt: r.createdAt, event: r.event, jobs: null }));
}
function configuredBase(main) {
  try { return loadProject(topLevel(main) || main || process.env.CHAIN_REPO_ROOT, { fromMain: false }).base; } catch { return 'main'; }
}
/** The names of a run's passed jobs, with the reuse marker when ci-ok took that path. */
function passedJobs(jobs) {
  const passed = jobs.filter(j => j.status === 'completed' && j.conclusion === 'success').map(j => j.name);
  if (jobs.some(j => j.name === MATRIX_JOB && j.conclusion === 'success' && j.steps?.some(s => s.name === REUSE_MARKER && s.conclusion === 'success'))) passed.push(REUSE_MARKER);
  return passed;
}
/**
 * Whether a red tip stands, given the last eligible version and main's commits after it, newest first, up to and
 * including the first whose run proves it green: { version, commit, commits: [{ sha, run: { id, conclusion, attempt }, proven }] }.
 * A red is judged when a re-run failed it again or a second commit failed too; until then it may be a flake, and the
 * version says the code under it was good. The next landing judges it, so a real break cannot pass for long. A red the
 * runs do not hold (the pinned tip's lint or scan), and any fact missing, stay red.
 */
export function judgeAfterTag(v, after) {
  if (v.status !== 'red' || !after?.version || after.error || after.commits?.[0]?.sha !== v.sha) return v;
  const reds = after.commits.filter(c => RED.has(c.run?.conclusion));
  const stands = why => ({ ...v, detail: `${v.detail}; ${why}` });
  if (reds.length === 0) return v;
  if (reds.length > 1) return stands(`${reds.length} commits are red since version ${after.version}`);
  const [{ sha, run: r }] = reds;
  if (!integer(r.attempt) || r.attempt > 1) return stands(`run ${r.id} failed attempt ${r.attempt ?? 'unreadable'}, so the red is judged`);
  return { status: 'green', via: 'tag', sha: v.sha, run: r.id, version: after.version,
    detail: `version ${after.version} is the last eligible, and main's only red since is run ${r.id} on ${sha}, not yet judged` };
}
/** The facts judgeAfterTag reads. Only main carries versions; any failure gives { error }, which leaves a red red. */
export function gatherAfterTag({ main = process.cwd(), base, sh = spawnRunner, macos = true } = {}) {
  if (base !== 'main') return null;
  const { git, exec, pages } = commands(main, sh);
  try {
    const script = fileURLToPath(new URL('../ops/version.mjs', import.meta.url));
    const found = JSON.parse(exec(process.execPath, [script, 'target', '--json'], { env: { ...process.env, ORBIT_HOME: main } })); // safety-allow: local argument-array runner; spawnSync never uses a shell
    if (!found.version) return { version: null, why: found.why };
    const shas = git('rev-list', '--first-parent', `--max-count=${AFTER_TAG_COMMITS + 1}`, `${found.commit}..origin/${base}`).split('\n').filter(Boolean);
    need(shas.length <= AFTER_TAG_COMMITS, `more than ${AFTER_TAG_COMMITS} commits after version ${found.version}`);
    const repo = exec('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim(); // safety-allow: local argument-array runner; spawnSync never uses a shell
    need(/^[\w.-]+\/[\w.-]+$/.test(repo), 'invalid repository');
    const commits = [];
    for (const sha of shas) {
      const listed = JSON.parse(exec('gh', ['run', 'list', '--workflow', 'test.yml', '--commit', sha, '--limit', '100', '--json', 'databaseId,status,conclusion,createdAt,event,attempt'])); // safety-allow: local argument-array runner; spawnSync never uses a shell
      const r = newest(listed.filter(x => SELF_TESTING_EVENTS.includes(x.event)));
      const row = { sha, run: r ? { id: r.databaseId, conclusion: r.conclusion ?? null, attempt: r.attempt } : null, proven: false };
      if (r?.status === 'completed' && r.conclusion === 'success') {
        const jobs = passedJobs(pages(`repos/${repo}/actions/runs/${r.databaseId}/jobs?filter=latest`, 'jobs').flatMap(p => p.jobs));
        row.proven = hasMatrix({ jobs }, MATRIX_JOB, macos) || (jobs.includes(REUSE_MARKER) && jobs.includes(MATRIX_JOB));
      }
      commits.push(row);
      if (row.proven) break;
    }
    return { version: found.version, commit: found.commit, commits };
  } catch (e) { return { error: e.message }; }
}
/** The tip's verdict, read through the last eligible version when it says red. No fetch here means no fresh revocations, so no version. */
function verdictOf(f, { main, sh, fetch }) {
  const v = judge(f);
  return v.status === 'red' && fetch ? judgeAfterTag(v, gatherAfterTag({ main, base: f.base, sh, macos: macosRequired(f) })) : v;
}
export function gather({ base, bound = DEFAULT_BOUND_MINUTES, depth = DEFAULT_DEPTH, main = process.cwd(), matrixJob = MATRIX_JOB, now = new Date().toISOString(), sh = spawnRunner, fetch = true } = {}) {
  base ??= configuredBase(main);
  const facts = { base, bound, now, matrixJob, chain: [] };
  const { git, exec, api, pages } = commands(main, sh);
  try {
    if (fetch) git('fetch', '-q', 'origin', base);
    const tip = git('rev-parse', `origin/${base}`); facts.reuse = readReuse(main, tip, sh); facts.macos = readMacosPlacement(main, tip, sh);
    let sha = tip;
    for (let k = 0; k < depth; k++) {
      const c = { sha, tree: git('rev-parse', `${sha}^{tree}`), runs: runsFrom(exec('gh', ['run', 'list', '--workflow', 'test.yml', '--commit', sha, '--limit', '100', '--json', 'databaseId,status,conclusion,name,workflowName,createdAt,event'])) }; // safety-allow: local argument-array runner; spawnSync never uses a shell
      c.runs = c.runs.filter(r => ['push', 'merge_group'].includes(r.event)); facts.chain.push(c);
      const r = newest(c.runs);
      if (r) {
        const repo = exec('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim(); // safety-allow: local argument-array runner; spawnSync never uses a shell
        need(/^[\w.-]+\/[\w.-]+$/.test(repo), 'invalid repository');
        const path = `repos/${repo}/actions/runs/${r.id}`;
        const before = api(path);
        need(before.id === r.id && before.head_sha === sha && before.event === r.event, 'main run identity mismatch');
        const jobPages = pages(`${path}/jobs?filter=latest`, 'jobs');
        const raw = { before, jobPages };
        const mac = matrixJob === MATRIX_JOB && unacquiredMacosCandidate({ ...before, raw });
        if (mac) {
          const reading = raw.macosAnnotations = { jobId: mac.id };
          try {
            const prefix = `https://api.github.com/repos/${repo}/check-runs/`;
            need(typeof mac.check_run_url === 'string' && mac.check_run_url.startsWith(prefix) && /^[1-9]\d*$/.test(mac.check_run_url.slice(prefix.length)), 'invalid macOS check run URL');
            reading.annotations = api(`repos/${repo}/check-runs/${mac.check_run_url.slice(prefix.length)}/annotations?per_page=100`);
            need(Array.isArray(reading.annotations), 'invalid macOS annotations');
          } catch (e) { reading.error = e.message; } // Optional evidence must not turn a known failure into unknown on read error.
        }
        const after = api(path);
        for (const key of ['id', 'head_sha', 'status', 'conclusion', 'run_attempt', 'updated_at', 'event']) need(before[key] !== undefined && before[key] === after[key], `main run changed ${key}`);
        need(integer(before.run_attempt) && Number.isFinite(time(before.updated_at)), 'invalid main run snapshot');
        Object.assign(r, { status: before.status, conclusion: before.conclusion, raw: { ...raw, after } });
        const jobs = jobPages.flatMap(p => p.jobs);
        r.jobs = passedJobs(jobs);
        r.executing = jobs.some(j => [...MAIN_UBUNTU_JOBS, ...MAIN_MACOS_JOBS].includes(j.name) && j.conclusion !== 'skipped');
      }
      if (facts.reuse.enabled) c.proof = gatherProof({ main, tip, source: sha, sh, allowBacklog: true });
      if (!facts.reuse.enabled || !lintOnly(r)) break;
      const parent = sh('git', ['-C', main, 'rev-parse', '--verify', '-q', `${sha}^1`]);
      if (parent.code !== 0) break; sha = parent.stdout.trim();
    }
  } catch (e) { facts.error = e.message; }
  return facts;
}
export async function baseCiStatus(options = {}) {
  const v = verdictOf(gather(options), { main: options.main, sh: options.sh, fetch: options.fetch ?? true }); return { status: v.status === 'unknown' ? 'indeterminate' : v.status, detail: v.detail };
}
export function cli(argv, { sh = spawnRunner, now } = {}) {
  const opt = (n, d) => argv.includes(n) ? argv[argv.indexOf(n) + 1] : d;
  const main = opt('--main', process.cwd());
  if (argv[0] === 'proof') return { exit: 0, out: JSON.stringify(judgeProof(gatherProof({ main, tip: opt('--tip', 'HEAD'), sh }))) };
  if (argv[0] === 'reuse-switch') return { exit: 0, out: String(readReuse(main, opt('--tip', 'HEAD'), sh).enabled) };
  if (argv[0] === 'macos-placement') return { exit: 0, out: JSON.stringify(readMacosPlacement(main, opt('--tip', 'HEAD'), sh)) };
  // what the CI scope carries to ci-ok (BF-MVFEMGJCLAEA): the proof on stdin without its raw facts,
  // which the scope step prints in its own log. Linux limits one environment string to 128 KiB, so a compact proof
  // above 110000 UTF-8 bytes still falls back to the matrix, and one that cannot be read never passes.
  if (argv[0] === 'transport') {
    let p;
    try { p = JSON.parse(readFileSync(0, 'utf8')); } catch { p = null; }
    if (!p || typeof p !== 'object' || Array.isArray(p)) return { exit: 0, out: JSON.stringify({ proven: false, reason: 'unreadable proof', fallback: 'matrix' }) };
    const { raw, ...compact } = p;
    const out = JSON.stringify({ ...compact, raw_facts: 'printed in the scope job log' });
    return { exit: 0, out: Buffer.byteLength(out) <= 110000 ? out : JSON.stringify({ proven: false, reason: 'proof exceeds transport limit', fallback: 'matrix' }) };
  }
  // the CI scope's backlog-only classification: changed paths on stdin, true only when all sit under backlog/ and no
  // suite test at the tip names one of them; anything unreadable is false, so the matrix runs
  if (argv[0] === 'backlog-only') {
    try {
      const paths = readFileSync(0, 'utf8').split('\n').filter(Boolean);
      return { exit: 0, out: String(isBacklogOnly(main, paths, { rev: opt('--tip', 'HEAD'), sh })) };
    } catch { return { exit: 0, out: 'false' }; }
  }
  const bound = Number(opt('--bound', DEFAULT_BOUND_MINUTES)), depth = Number(opt('--depth', DEFAULT_DEPTH));
  if (argv.includes('--help') || !Number.isFinite(bound) || bound <= 0 || !integer(depth) || argv.some(a => a.startsWith('--') && !['--base', '--bound', '--depth', '--main', '--json', '--no-fetch'].includes(a))) return { exit: 2, out: 'usage: base-verdict [proof --tip <commit>] [reuse-switch --tip <commit>] [macos-placement --tip <commit>] [backlog-only --tip <commit> < paths] [--base <branch>] [--bound <minutes>] [--depth <n>] [--main <checkout>] [--json]' };
  const f = gather({ main, base: opt('--base', undefined), bound, depth, sh, now, fetch: !argv.includes('--no-fetch') });
  const v = verdictOf(f, { main, sh, fetch: !argv.includes('--no-fetch') }); return { exit: EXIT[v.status], out: argv.includes('--json') ? JSON.stringify({ ...v, base: f.base, bound }) : `${v.status}: ${v.detail}` };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = cli(process.argv.slice(2)); (r.exit === 2 ? console.error : console.log)(r.out); process.exitCode = r.exit;
}
