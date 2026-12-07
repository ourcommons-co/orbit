// land_path.mjs: the landing half of `orbit land` (docs/LAND.md, §4 of docs/plans/target-architecture.md), which only a
// run under landing.authority: lander loads. Its landing action is one fast-forward push of a tested tip, so a crash
// lands nothing by halves and a moved base is a rejected push. Under landing.direct: when-idle it has a second: an idle
// lander with one ready pull request merges it on GitHub on the check it has passed, and starts nothing else until the
// push run on that merge commit is judged (docs/LAND.md, 'Landing at once when idle').
//
// A batch record is what survives a tick. Its state moves:
//   testing -> landed    a green run, and the fast-forward went through
//   testing -> rebuild   the base moved or a pull request was withdrawn: nothing landed, the next tick builds again
//   testing -> red       a confirmed culprit: evicted, and the next tick builds the rest
//   testing -> held      red, and nothing confirms a culprit: the lander pauses until the base moves, and tells each pull
//                        request it keeps waiting, once (told)
//   held -> rebuild      the operator's `orbit land unhold` (ops/land.mjs): built again, judged only by a run after the
//                        release (run_floor), and with --with one pull request first, alone (unhold.with, used once)
// One batch is under test at a time. A landed or red record stays unfinished until its comments and deletions are done,
// so each tick's first work is to finish what a crash left.
//
// A direct landing's record (mode: direct) has the same shape and folder, and moves:
//   merging -> landed     GitHub merged it; tip_sha is the merge commit, and judged stays false until its push run ends
//   merging -> dropped    the head moved since the pin, so --match-head-commit refused: handed back as a moved head
//   merging -> refused    GitHub refused the merge otherwise: the pull request stays ready, and that head is not tried again
//   merging -> withdrawn  closed before it merged
// A merging record that survives a crash is merged again, or found merged.
//
// Two reads keep a run from being spent on a tree that cannot land. The settle: seen.json holds the head each pull request
// was last seen ready at, and one joins a batch only when the tick before saw it ready at the same head, so a push seconds
// after the pin is found before the run, not after it. The watch: while the run is pending, each tick reads the base and
// every member's head from the git remote; a move cancels the run and rebuilds. Every WATCH_PULLS_EVERY-th of those ticks it
// also reads the labelled pull requests from GitHub, the one read that sees a member closed with nothing moved.
//
// Two things stop new work and leave a batch under test alone. The operator's STOP (ctx.drain, ops/land.mjs): the tick
// advances the batch under test and starts nothing. The spending pause (ctx.governor.held): no new batch run and no
// direct landing, and each ready pull request it holds is told once (pause.json).
//
// Test knob, read from the environment: ORBIT_LAND_PLATFORM (process.platform), where the oracle's reruns count as running.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { SEAT_HOLD_REASON } from '../plugin/lib/drain-seat.mjs';
import { gitIn, lastLine, LABEL, must, nextBatch, readPulls, seatHoldFor, SPEND_HOLD_PCT, spendingLine, triage } from './land.mjs';

/** Deterministic red-batch classification (no external model call). */
function classifyRed(gateId, state, project) {
  const mode = project?.gates?.modes?.[gateId] ?? 'audit';
  const files = state.failing_tests ?? [];
  let verdict = 'abstain', rule = null;
  if (gateId === 'macos-only-class') {
    const q = new Set(state.darwin_quarantined_tests ?? []);
    if (files.length && files.every((f) => q.has(f))) { verdict = 'timing-flake'; rule = 'all-darwin-quarantined'; }
  } else if (state.runner_acquire_error) {
    verdict = 'infrastructure'; rule = 'runner-acquire-error';
  } else if (files.length) {
    const q = new Set(state.quarantined_tests ?? []), tip = new Set(state.tip_failing_tests ?? []), added = new Set(state.added_tests ?? []);
    if (files.every((f) => q.has(f))) { verdict = 'flake'; rule = 'all-quarantined'; }
    else if (files.every((f) => tip.has(f))) { verdict = 'pre-existing'; rule = 'all-tip-failing'; }
    else if (files.every((f) => added.has(f))) { verdict = 'regression'; rule = 'all-added-tests'; }
  }
  return { verdict, mode, rule, policy_version: 'deterministic-v1' };
}

// Each tree's reruns share this bound; a red batch is two trees, so ten minutes, with the lease renewed between them.
const RERUN_MS = 5 * 60_000;
const GH_TIMEOUT_MS = 120_000;
const DEFAULT_WORKFLOW = 'test.yml';
const DEFAULT_RERUN = 'node --test';
// Conclusions that say a run judged its tree, as against one cancelled or never placed.
const JUDGED = new Set(['success', 'failure']);
const FAILED_JOB = new Set(['failure', 'cancelled', 'timed_out', 'startup_failure']);
const VERDICT_JOB = 'ci-ok';
// The watch's read of GitHub, once in this many ticks of a pending run: three minutes at the lander's 60 s tick, since
// every session on the account draws on one API pool. The git read of the heads is every tick's.
export const WATCH_PULLS_EVERY = 3;

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const landRef = (id) => `refs/heads/land/${id}`;
const without = (list, gone) => list.filter((x) => !gone.includes(x));

/**
 * The test files a failed run's log names, per job: `gh run view --log-failed` lines, `<job>\t<step>\t<stamp> <text>`, in
 * the TAP (`not ok`, then its `location:`) or spec (`test at <file>:<line>:<col>`) reporter's shape. A runner's checkout
 * path is cut, so a file reads as it does in the repository. Pure.
 */
export function failingFiles(log) {
  const byJob = new Map();
  const add = (job, at) => {
    const file = at.replace(/^file:\/\//, '').replace(/^.*\/work\/[^/]+\/[^/]+\//, '');
    if (file.startsWith('/') || file.split('/').includes('..')) return;
    if (!byJob.has(job)) byJob.set(job, new Set());
    byJob.get(job).add(file);
  };
  const failing = new Set();
  for (const line of String(log ?? '').split('\n')) {
    const job = line.split('\t')[0];
    const text = line.split('\t').pop().replace(/^\S*\d{2}Z\s/, '');
    if (/^\s*not ok \d+/.test(text)) { failing.add(job); continue; }
    const tap = failing.has(job) && text.match(/^\s*location: '([^']+):\d+:\d+'/);
    const spec = text.match(/^\s*test at (\S+):\d+:\d+/);
    if (tap) { add(job, tap[1]); failing.delete(job); }
    if (spec) add(job, spec[1]);
  }
  return new Map([...byJob].map(([job, files]) => [job, [...files].sort()]));
}

// The step that runs the tests, by its name: Orbit's shards ('Ubuntu functional shard', 'Darwin subset', 'macOS functional
// suite', the pre-screen's 'selected tests and the floor') and the usual names elsewhere. A job with no such step has no
// setup class: its failures stay unclassified.
const TEST_STEP = /\b(tests?|testing|suite|shard|subset|specs?)\b|pytest|jest|vitest|mocha/i;

/**
 * Where a failed job stopped, from `gh run view --json jobs`: its first failed step, and whether that step comes before the
 * one that runs the tests, so no test ran (setup). Pure.
 */
export function failedStep(job) {
  const steps = [...(job.steps ?? [])].sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const at = steps.findIndex((s) => FAILED_JOB.has(s.conclusion));
  const tests = steps.findIndex((s) => TEST_STEP.test(s.name ?? ''));
  return { job: job.name, step: at === -1 ? null : steps[at].name, setup: at !== -1 && tests !== -1 && at < tests };
}

/**
 * A run's verdict on its failed jobs and log. neverRan: a job no runner took. setup: every failed job stopped at a step
 * before its tests and named no test file. incomplete: no test file named at all, or a failed job that ran its tests and
 * named none, so what failed is not known; a job that failed in setup beside one that named files leaves the judgement to
 * those files. steps: each failed job's first failed step, and whether its log named a file. The verdict job fails
 * because another did, and names nothing of its own. Pure.
 */
export function readRed(jobs, log) {
  const failed = (jobs ?? []).filter((j) => FAILED_JOB.has(j.conclusion) && j.name !== VERDICT_JOB);
  const byJob = failingFiles(log);
  const named = (j) => Boolean(byJob.get(j.name)?.length);
  const steps = failed.map((j) => ({ ...failedStep(j), named: named(j) }));
  const inSetup = (j, i) => !named(j) && steps[i].setup;
  const files = [...new Set(failed.flatMap((j) => byJob.get(j.name) ?? []))].sort();
  return {
    neverRan: failed.some((j) => !j.steps?.length),
    setup: failed.length > 0 && failed.every((j, i) => j.steps?.length && inSetup(j, i)),
    incomplete: !files.length || failed.some((j, i) => !named(j) && !inSetup(j, i)),
    macosOnly: failed.length > 0 && failed.every((j) => /macos/i.test(j.name)),
    files,
    steps,
  };
}

/** A hold reason's where: the first of the given failed jobs and its step, and how many more there are. */
const where = (steps) => {
  const [first, ...more] = steps;
  if (!first) return '';
  return `: ${first.job}${first.step ? `: ${first.step}` : ''}${more.length ? ` (and ${more.length} more ${more.length === 1 ? 'job' : 'jobs'})` : ''}`;
};

/**
 * What a red batch does, from the code's oracle first and the gate for what remains. Pure. A gate in
 * enforce that calls every failure a flake permits one retry, never a red landing; { do: 'bisect', files } when the failures are the batch's own: they fail on its
 * tree, not on the base, and no quarantine covers them; { do: 'retry', reason } once, for a run that did not judge the tree
 * (no runner, or every failed job stopped in setup) or a failure the oracle could not reproduce; { do: 'hold', reason }
 * otherwise, which evicts nobody. A setup or unclassified hold's reason names the job and its failed step.
 */
export function redAction({ red, batch, base, gate, retried = 0, quarantined = [] }) {
  const again = (reason) => (retried < 1 ? { do: 'retry', reason } : { do: 'hold', reason });
  if (red.neverRan) return again('infrastructure');
  // Nothing ran, so nothing is known of the tree: once is transient, a second time is the setup step's, named.
  if (red.setup) return retried < 1 ? { do: 'retry', reason: 'infrastructure' } : { do: 'hold', reason: `setup${where(red.steps.filter((s) => s.setup))}` };
  if (red.incomplete) return { do: 'hold', reason: `unclassified${where((red.steps ?? []).filter((s) => !s.named && !s.setup))}` };
  if (batch?.error || base?.error) return { do: 'hold', reason: 'oracle-failed' };
  // Reproduced regressions outrank a model's classification. Missing oracle results remain unknown.
  if (batch && base) {
    const own = without(without(batch.failing, base.failing), quarantined);
    if (own.length) return { do: 'bisect', files: own };
  }
  if (gate.mode === 'enforce' && ['flake', 'timing-flake'].includes(gate.verdict)) return again(gate.verdict);
  if (!batch || !base) return { do: 'hold', reason: 'no-macos-rerun' };
  if (!batch.failing.length) return again('not-reproduced');
  return { do: 'hold', reason: without(batch.failing, base.failing).length ? 'quarantined' : 'pre-existing' };
}

/**
 * The red-base rule, over main's last judged run and what the oracle found. Pure. Paused unless the failure is pre-existing
 * on the base and every failing test is quarantined; a passing run or none at all goes.
 */
export function redBaseVerdict({ run, red, baseFailing, quarantined = [] }) {
  if (!run || run.conclusion !== 'failure') return { paused: false };
  if (red.incomplete || red.steps?.some((s) => s.setup)) return { paused: true, reason: 'red-base', run_id: run.databaseId };
  const covered = red.files.every((f) => quarantined.includes(f));
  const preExisting = Array.isArray(baseFailing) && red.files.every((f) => baseFailing.includes(f));
  return covered && preExisting ? { paused: false, quarantined: red.files, run_id: run.databaseId } : { paused: true, reason: 'red-base', run_id: run.databaseId };
}

/** One bound of a batch's failures, for telling a second red from a new one. */
const signature = (files) => createHash('sha256').update(JSON.stringify([...files].sort())).digest('hex').slice(0, 12);

/** Second red in a row on one pull request with the same files is no longer the agent's to retry. Pure. Records are in any order. */
export function isRepeatRed(records, number, sig) {
  const evictions = records.flatMap((r) => (r.evicted ?? []).map((e) => ({ ...e, at: r.created }))).filter((e) => e.number === number);
  const last = evictions.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  return last?.signature === sig;
}

function gh(ctx, args, what) {
  const r = spawnSync('gh', args, { cwd: ctx.main, env: ctx.env, encoding: 'utf8', timeout: GH_TIMEOUT_MS, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${what}: ${lastLine(r.stderr) || r.error?.message || `gh exited ${r.status}`}`);
  return r.stdout;
}

function ghJson(ctx, args, what) {
  const out = gh(ctx, args, what);
  try { return JSON.parse(out); } catch (e) { throw new Error(`${what}: gh printed no JSON (${e.message})`); }
}

const SEEN_FILE = 'seen.json';
const SEAT_HOLDS_FILE = 'seat-holds.json';
/** Persist current seat-held PRs so `orbit drain` and `orbit land status` read the lander's `seat-hold` reason (AC7). */
function writeSeatHolds(ctx, holds) {
  const file = join(ctx.dir, SEAT_HOLDS_FILE);
  if (Object.keys(holds).length) writeAtomic(file, `${JSON.stringify(holds, null, 2)}\n`);
  else rmSync(file, { force: true });
}
/** The head each pull request was last seen ready at, { "<number>": { head_sha, at } }. Absent or unreadable: nothing was seen, so everything settles one tick. */
const readSeen = (ctx) => { try { return JSON.parse(readFileSync(join(ctx.dir, SEEN_FILE), 'utf8')); } catch { return {}; } };
const readRecords = (dir) => readdirSync(dir).filter((f) => /^b-.*\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
  .filter((r) => r.mode === 'land' || r.mode === 'direct').sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
const save = (ctx, record) => writeAtomic(join(ctx.dir, `${record.id}.json`), `${JSON.stringify(record, null, 2)}\n`);
const workflow = (ctx) => ctx.project?.landing?.workflow ?? DEFAULT_WORKFLOW;
const quarantine = (ctx) => ctx.project?.landing?.quarantine ?? [];
const darwinQuarantine = (ctx) => ctx.project?.landing?.darwinQuarantine ?? [];
const comment = (ctx, number, body) => gh(ctx, ['pr', 'comment', String(number), '--body', body], `comment on #${number}`);
const unlabel = (ctx, number) => gh(ctx, ['pr', 'edit', String(number), '--remove-label', LABEL], `remove the label from #${number}`);
const readBase = (ctx) => must(ctx.git(['ls-remote', 'origin', `refs/heads/${ctx.base}`]), 'read the base').split(/\s/)[0];

/** Runs of the workflow on a branch, newest first. */
const runsOn = (ctx, branch) => ghJson(ctx, ['run', 'list', '--workflow', workflow(ctx), '--branch', branch, '--event', 'push', '--limit', '20', '--json', 'databaseId,headSha,status,conclusion,attempt'], `read the runs on ${branch}`);

/** The land/<id> branch, gone once its batch is settled. One already gone is what was wanted. */
function deleteLandRef(ctx, id) {
  if (must(ctx.git(['ls-remote', 'origin', landRef(id)]), 'read the batch branch')) must(ctx.git(['push', '-q', 'origin', `:${landRef(id)}`]), `delete ${landRef(id)}`);
}

/** A landed pull request's branch: GitHub keeps one whose commits arrived by push. One already gone is what was wanted. */
function deleteBranch(ctx, branch) {
  const r = spawnSync('gh', ['api', '-X', 'DELETE', `repos/{owner}/{repo}/git/refs/heads/${encodeURI(branch)}`], { cwd: ctx.main, env: ctx.env, encoding: 'utf8', timeout: GH_TIMEOUT_MS });
  if (r.status !== 0 && !/Reference does not exist|Not Found|HTTP 404|HTTP 422/.test(`${r.stderr}${r.stdout}`)) throw new Error(`delete the branch ${branch}: ${lastLine(r.stderr) || `gh exited ${r.status}`}`);
}

/** Tell the pull requests and tidy up. Each step is marked as it completes, so a crash repeats at most one. */
function finish(ctx, record) {
  if (record.state === 'landed') {
    for (const p of record.prs) {
      if (p.announced) continue;
      comment(ctx, p.number, record.mode === 'direct' ? `landed: directly, ${record.id}, merge commit ${record.tip_sha}. The push run on ${ctx.base} judges it, and nothing else lands until it does`
        : `landed: batch ${record.id}, tip ${record.tip_sha}, run ${record.run_id}`);
      if (p.branch) deleteBranch(ctx, p.branch);
      p.announced = true;
      save(ctx, record);
    }
  } else if (record.state === 'red') {
    for (const e of record.evicted) {
      if (e.announced) continue;
      comment(ctx, e.number, [`red-at-landing: batch ${record.id}, tip ${record.tip_sha}, run ${record.run_id}`, `Failing files, which pass without this pull request: ${e.files.join(', ')}`, `Prefix tree: ${e.prefix_sha}`,
        ...(e.repeat ? ['test-failure: the second red in a row with these files, so this goes to the operator.'] : ['Fix it, push, and apply ready-to-land at the new head.'])].join('\n'));
      unlabel(ctx, e.number);
      e.announced = true;
      save(ctx, record);
    }
  }
  deleteLandRef(ctx, record.id);
  record.finished = true;
  save(ctx, record);
}

/** A fresh checkout of a commit that shares this repository's objects and touches none of its refs or worktrees. */
function checkout(ctx, sha) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-land-'));
  must(ctx.git(['clone', '-q', '--shared', '--no-checkout', ctx.main, dir]), `clone for ${sha}`);
  must(gitIn(dir, ctx.env)(['checkout', '-q', '--detach', sha]), `check out ${sha}`);
  return dir;
}

/**
 * The oracle: run each named file on a commit, one process per file, under one bound. { failing } or { error }. A file the
 * commit does not have cannot fail there. The files run the pull requests' own code, with no ORBIT_* variable.
 */
export function rerunFiles(ctx, sha, files, budgetMs = RERUN_MS) {
  const end = Date.now() + budgetMs;
  const env = Object.fromEntries(Object.entries(ctx.env).filter(([k]) => !k.startsWith('ORBIT_') && !k.startsWith('LAND_')));
  const rerun = ctx.project?.landing?.rerun ?? DEFAULT_RERUN;
  let dir = null;
  try {
    dir = checkout(ctx, sha);
    const lock = join(dir, 'package-lock.json');
    if (existsSync(lock)) {
      const mainModules = join(ctx.main, 'node_modules');
      const mainLock = join(ctx.main, 'package-lock.json');
      const sameLock = existsSync(mainModules) && existsSync(mainLock)
        && readFileSync(lock).equals(readFileSync(mainLock));
      if (sameLock) {
        symlinkSync(mainModules, join(dir, 'node_modules'), 'dir');
      } else {
        const npm = spawnSync('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], { cwd: dir, env, encoding: 'utf8', timeout: budgetMs });
        if (npm.status !== 0) return { error: `npm ci on ${sha}: ${lastLine(npm.stderr) || npm.error?.message || `exited ${npm.status}`}` };
      }
    }
    const failing = [];
    for (const file of files) {
      if (!existsSync(join(dir, file))) continue;
      const left = end - Date.now();
      if (left <= 0) return { error: `the rerun on ${sha} passed its bound` };
      const r = spawnSync('sh', ['-c', `${rerun} "$@"`, 'sh', file], { cwd: dir, env, encoding: 'utf8', timeout: left, maxBuffer: 256 * 1024 * 1024 });
      if (r.error || r.signal) return { error: `the rerun of ${file} on ${sha}: ${r.error?.message ?? r.signal}` };
      if (r.status !== 0) failing.push(file);
    }
    return { failing };
  } catch (e) { return { error: e.message }; } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Which pull request made the files red: the first prefix of the batch where one of them fails, the merge before it having
 * passed. Binary search over [0, merges.length - 2] (tip at merges.length - 1 is already known red). Null when a rerun
 * failed, since then nothing is confirmed. A batch of one is confirmed by base and tip alone.
 */
export function bisect(ctx, record, files, { rerun = rerunFiles } = {}) {
  const merges = must(ctx.git(['rev-list', '--first-parent', '--reverse', `${record.base_sha}..${record.tip_sha}`]), 'read the prefixes').split('\n').filter(Boolean);
  if (merges.length !== record.prs.length) return null;
  let lo = 0, hi = merges.length - 1, failingAtHi = files;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const r = rerun(ctx, merges[mid], files);
    ctx.renew();
    if (r.error) return null;
    if (r.failing.length) { hi = mid; failingAtHi = r.failing; }
    else lo = mid + 1;
  }
  return hi === merges.length - 1
    ? { pr: record.prs.at(-1), prefix_sha: record.tip_sha, files }
    : { pr: record.prs[hi], prefix_sha: merges[hi], files: failingAtHi };
}

const tell = (record, reason, line, extra = {}) => ({ state: record.state, batch: record.id, tip_sha: record.tip_sha, base_sha: record.base_sha, prs: record.prs.map((p) => p.number), run_id: record.run_id, reason, line, ...extra });

/** What a held batch says to each pull request it keeps waiting, once per hold. */
const heldComment = (ctx, record) => [
  `held-at-landing: batch ${record.id} is held (${record.hold_reason}). Run: ${record.red?.run_url ?? record.run_id ?? 'none'}`,
  `Nothing lands until ${ctx.base} moves or the operator runs \`orbit land unhold\`. This pull request keeps ready-to-land and its place in the queue, so there is nothing to do.`,
  'If it fixes the cause of the hold, say so in this pull request and stop: releasing the hold is the operator\'s.',
].join('\n');

/**
 * A held record's own writes, told and waiting, on a fresh read of it: `orbit land unhold` rewrites the record from another
 * process, and a release it made is never written back over. False when the record is held no more.
 */
function saveHeld(ctx, record) {
  let now;
  try { now = JSON.parse(readFileSync(join(ctx.dir, `${record.id}.json`), 'utf8')); } catch { return false; }
  if (now.state !== 'held' || now.held_at !== record.held_at) return false;
  save(ctx, { ...now, told: record.told, waiting: record.waiting });
  return true;
}

/**
 * Comment once on each of these pull requests that this hold has not told yet. A comment that fails is reported and left
 * for the next tick; the hold stands either way. The numbers still untold.
 */
function tellHold(ctx, record, numbers) {
  record.told ??= [];
  const untold = [];
  for (const n of new Set(numbers)) {
    if (record.told.includes(n)) continue;
    try { comment(ctx, n, heldComment(ctx, record)); } catch (e) {
      untold.push(n);
      ctx.log?.('problem', { batch: record.id, detail: e.message });
      continue;
    }
    record.told.push(n);
    if (!saveHeld(ctx, record)) break;
  }
  return untold;
}

const prCount = (n) => `${n} pull ${n === 1 ? 'request' : 'requests'}`;
const heldLine = (ctx, record, untold = []) => `batch ${record.id} is held (${record.hold_reason}): the operator's. ${prCount(record.waiting ?? record.prs.length)} ready behind it. Nothing lands until ${ctx.base} moves or the operator runs orbit land unhold${untold.length ? `; not yet told: ${untold.map((n) => `#${n}`).join(' ')}` : ''}`;

function hold(ctx, record, reason, facts = {}) {
  Object.assign(record, { state: 'held', hold_reason: reason, held_at: iso(), told: [], waiting: record.prs.length, ...facts });
  save(ctx, record);
  ctx.log?.('held', { batch: record.id, reason });
  const untold = tellHold(ctx, record, record.prs.map((p) => p.number));
  deleteLandRef(ctx, record.id);
  return tell(record, reason, heldLine(ctx, record, untold), untold.length ? { untold } : {});
}

/** A held batch's tick: tell its members and every pull request ready behind it, once, and count those that wait. */
function stillHeld(ctx, record) {
  const ready = triage(readPulls(ctx), { trusted: true }).ready.map((c) => c.number);
  const untold = tellHold(ctx, record, [...record.prs.map((p) => p.number), ...ready]);
  if (record.waiting !== ready.length) { record.waiting = ready.length; saveHeld(ctx, record); }
  return tell(record, record.hold_reason, heldLine(ctx, record, untold), { waiting: record.waiting, ...(untold.length ? { untold } : {}) });
}

function rebuild(ctx, record, reason) {
  Object.assign(record, { state: 'rebuild', rebuild_reason: reason });
  save(ctx, record);
  deleteLandRef(ctx, record.id);
  return tell(record, reason, `batch ${record.id} landed nothing (${reason}): the next tick builds again`);
}

function markLanded(ctx, record) {
  Object.assign(record, { state: 'landed', landed_at: iso() });
  save(ctx, record);
  finish(ctx, record);
  return tell(record, 'landed', `batch ${record.id} landed ${record.prs.map((p) => `#${p.number}`).join(' ')} at ${record.tip_sha}`);
}

const onBase = (ctx, sha, baseSha) => ctx.git(['merge-base', '--is-ancestor', sha, baseSha]).code === 0;

/**
 * The one landing action: a plain push of the tested tip, which origin refuses unless it fast-forwards. The hook that stops
 * every other push to main is passed on this one child, which the operator's setting asked for (AGENTS.md).
 */
function fastForward(ctx, record) {
  const fetched = () => must(ctx.git(['fetch', '-q', '--no-write-fetch-head', '--no-tags', 'origin', `refs/heads/${ctx.base}`]), 'fetch the base');
  let base = readBase(ctx);
  fetched();
  if (onBase(ctx, record.tip_sha, base)) return markLanded(ctx, record);   // a push that landed, and a crash before its record
  // The tested tip vouches only for what was queued: a pull request moved or withdrawn since does not go.
  const rows = readPulls(ctx);
  const listed = new Map(rows.map((r) => [r.number, r]));
  const gone = record.prs.filter((p) => listed.get(p.number)?.headRefOid !== p.head_sha).map((p) => p.number);
  if (gone.length) return rebuild(ctx, record, `withdrawn or moved: ${gone.map((n) => `#${n}`).join(' ')}`);
  const seatHeld = {};
  for (const p of record.prs) {
    const h = seatHoldFor(ctx, p, record.base_sha);
    if (h) seatHeld[String(p.number)] = { ...h, at: iso() };
  }
  if (Object.keys(seatHeld).length) {
    writeSeatHolds(ctx, seatHeld);
    ctx.log?.('seat-hold', { batch: record.id, prs: Object.values(seatHeld) });
    return rebuild(ctx, record, SEAT_HOLD_REASON);
  }
  // Green on its own tree, and still the one rule: the base went red while it was under test, so it waits.
  const pause = redBase(ctx);
  if (pause.paused) return tell(record, pause.reason, `batch ${record.id} waits: ${ctx.base}'s last judged run, ${pause.run_id}, is red`);
  ctx.renew(); // The oracle and GitHub reads may have outlasted the lease.
  const pushed = gitIn(ctx.main, { ...ctx.env, ORBIT_ALLOW_MAIN_PUSH: '1' })(['push', '-q', 'origin', `${record.tip_sha}:refs/heads/${ctx.base}`]);
  if (pushed.code === 0) return markLanded(ctx, record);
  base = readBase(ctx);
  fetched();
  if (onBase(ctx, record.tip_sha, base)) return markLanded(ctx, record);
  if (base !== record.base_sha) return rebuild(ctx, record, 'base-moved');
  throw new Error(`push ${record.tip_sha} to ${ctx.base}: ${lastLine(pushed.stderr) || `git exited ${pushed.code}`}`);
}

function evict(ctx, record, culprit, sig, records) {
  const { pr, prefix_sha, files } = culprit;
  const repeat = isRepeatRed(records, pr.number, sig);
  Object.assign(record, { state: 'red', evicted: [{ number: pr.number, head_sha: pr.head_sha, files, prefix_sha, signature: sig, repeat }] });
  save(ctx, record);
  finish(ctx, record);
  return tell(record, 'evicted', `batch ${record.id} is red: evicted #${pr.number} for ${files.join(', ')}${repeat ? ', the second red in a row: the operator\'s' : ''}`, { evicted: pr.number });
}

/** A red batch: the failing files, rerun on its tree and on the base, then the gate, then what that allows. */
function judgeRed(ctx, record, run, records) {
  const view = ghJson(ctx, ['run', 'view', String(run.databaseId), '--json', 'jobs,url'], `read run ${run.databaseId}`);
  const log = gh(ctx, ['run', 'view', String(run.databaseId), '--log-failed'], `read the log of run ${run.databaseId}`);
  const red = readRed(view.jobs, log);
  const platform = ctx.env.ORBIT_LAND_PLATFORM ?? process.platform;
  let batch = null, base = null;
  if (!red.neverRan && !red.incomplete && (!red.macosOnly || platform === 'darwin')) {
    batch = rerunFiles(ctx, record.tip_sha, red.files);
    ctx.renew();
    base = rerunFiles(ctx, record.base_sha, red.files);
    ctx.renew();
  }
  const quarantined = red.macosOnly ? darwinQuarantine(ctx) : quarantine(ctx);
  const added = must(ctx.git(['diff', '--name-only', '--diff-filter=A', record.base_sha, record.tip_sha]), 'read the files the batch adds').split('\n').filter(Boolean);
  const gateId = red.macosOnly ? 'macos-only-class' : 'ci-failure-class';
  const state = red.macosOnly ? { failing_tests: red.files, darwin_quarantined_tests: quarantined }
    : { runner_acquire_error: red.neverRan, failing_tests: red.files, quarantined_tests: quarantined, tip_failing_tests: base?.failing ?? [], added_tests: added };
  const gate = classifyRed(gateId, state, ctx.project);
  const facts = { red: { run_id: run.databaseId, run_url: view.url ?? null, files: red.files, steps: red.steps, setup: red.setup, macos_only: red.macosOnly, batch_failing: batch?.failing ?? null, base_failing: base?.failing ?? null, oracle_error: batch?.error ?? base?.error ?? null,
    gate: { id: gateId, verdict: gate.verdict, mode: gate.mode, rule: gate.rule, policy_version: gate.policy_version } } };
  Object.assign(record, facts);
  save(ctx, record);
  const action = redAction({ red, batch, base, gate, retried: record.reruns ?? 0, quarantined });
  if (action.do === 'hold') return hold(ctx, record, action.reason);
  if (action.do === 'retry') {
    gh(ctx, ['run', 'rerun', String(run.databaseId), '--failed'], `rerun run ${run.databaseId}`);
    Object.assign(record, { reruns: (record.reruns ?? 0) + 1, rerun_from: run.attempt ?? 1 });
    save(ctx, record);
    return tell(record, action.reason, `batch ${record.id}: run ${run.databaseId} went red (${action.reason}), rerunning its failed jobs once`);
  }
  const culprit = bisect(ctx, record, action.files);
  if (!culprit) return hold(ctx, record, 'oracle-failed');
  return evict(ctx, record, culprit, signature(culprit.files), records);
}

/**
 * The watch: what moved under a batch, or null. One `git ls-remote` reads the base and every member's head (refs/pull/<n>/head),
 * so it costs the GitHub API pool every session shares nothing. A head listed no more counts as moved. A closed pull request
 * whose head and base both stay is not seen here: closedUnderTest reads GitHub for it, at its own cadence.
 */
function movedUnderTest(ctx, record) {
  const baseRef = `refs/heads/${ctx.base}`;
  const headRef = (p) => `refs/pull/${p.number}/head`;
  const out = must(ctx.git(['ls-remote', 'origin', baseRef, ...record.prs.map(headRef)]), 'read the heads under test');
  const at = new Map(out.split('\n').filter(Boolean).map((l) => l.split(/\s+/)).map(([sha, ref]) => [ref, sha]));
  const reasons = [];
  if (at.get(baseRef) !== record.base_sha) reasons.push('base-moved');
  const moved = record.prs.filter((p) => at.get(headRef(p)) !== p.head_sha).map((p) => `#${p.number}`);
  if (moved.length) reasons.push(`moved: ${moved.join(' ')}`);
  return reasons.length ? reasons.join('; ') : null;
}

/**
 * The watch's slower read: the members GitHub lists no more, closed or unlabelled with head and base unmoved, or null. One
 * `gh pr list` on every WATCH_PULLS_EVERY-th tick of a pending run, counted on the record (watch_ticks) so a lander
 * that restarts keeps the count. A failed read throws with the count unsaved, so the next tick reads again.
 */
function closedUnderTest(ctx, record) {
  const ticks = (record.watch_ticks ?? 0) + 1;
  if (ticks < WATCH_PULLS_EVERY) {
    record.watch_ticks = ticks;
    save(ctx, record);
    return null;
  }
  const listed = new Set(readPulls(ctx).map((r) => r.number));
  record.watch_ticks = 0;
  save(ctx, record);
  const closed = record.prs.filter((p) => !listed.has(p.number)).map((p) => `#${p.number}`);
  return closed.length ? `closed: ${closed.join(' ')}` : null;
}

const PAUSE_FILE = 'pause.json';
const readPause = (ctx) => { try { return JSON.parse(readFileSync(join(ctx.dir, PAUSE_FILE), 'utf8')); } catch { return null; } };

/** What a spending pause says to each ready pull request it holds, once per pause. */
const pausedComment = (governor) => [
  `paused-at-landing: ${spendingLine(governor)}, over the ${SPEND_HOLD_PCT}% limit, so the lander starts no new batch run and no direct landing.`,
  `The pause ends when spending is at or below ${SPEND_HOLD_PCT}% of the budget and GitHub does not block usage: a raised budget, or a new billing period.`,
  'This pull request keeps ready-to-land and its place in the queue, so there is nothing to do.',
].join('\n');

/**
 * A tick under the spending pause: read the queue, so the pause knows what it holds, and tell each ready pull request
 * once. pause.json carries the pause from tick to tick and to `orbit land status`; the first tick that is not paused
 * removes it. A comment that fails is reported and left for the next tick; the pause stands either way.
 */
function spendingPause(ctx, judged = triage(readPulls(ctx), { trusted: true })) {
  const governor = ctx.governor;
  const ready = judged.ready.map((c) => c.number);
  const before = readPause(ctx);
  const pause = { since: before?.since ?? iso(), reason: governor.reason, net: governor.net, budget: governor.budget, pct: governor.pct, blocked: governor.blocked, ready, told: before?.told ?? [] };
  const write = () => writeAtomic(join(ctx.dir, PAUSE_FILE), `${JSON.stringify(pause, null, 2)}\n`);
  if (JSON.stringify(pause) !== JSON.stringify(before)) write();
  const untold = [];
  for (const n of ready) {
    if (pause.told.includes(n)) continue;
    try { comment(ctx, n, pausedComment(governor)); } catch (e) {
      untold.push(n);
      ctx.log?.('problem', { detail: e.message });
      continue;
    }
    pause.told.push(n);
    write();
  }
  return { state: 'paused', reason: governor.reason, ready, waiting: ready.length, ...(untold.length ? { untold } : {}),
    line: `paused: ${spendingLine(governor)}, over the ${SPEND_HOLD_PCT}% limit: no new batch run or direct landing; ${prCount(ready.length)} ready and held${untold.length ? `; not yet told: ${untold.map((n) => `#${n}`).join(' ')}` : ''}` };
}

/** A batch under test: find its run, and act on the run's conclusion. Crash-safe: every step re-reads what it needs. */
function advance(ctx, record, records) {
  // A batch the operator released (orbit land unhold) is judged only by a run after its release.
  const runs = runsOn(ctx, `land/${record.id}`).filter((r) => r.headSha === record.tip_sha && r.databaseId > (record.run_floor ?? 0));
  const run = runs[0];
  if (!run) {
    // Written, then a crash before the push; or pushed and GitHub has yet to list the run.
    if (!must(ctx.git(['ls-remote', 'origin', landRef(record.id)]), 'read the batch branch')) must(ctx.git(['push', '-q', 'origin', `${record.tip_sha}:${landRef(record.id)}`]), `push ${landRef(record.id)}`);
    return tell(record, 'testing', `batch ${record.id} is pushed; its run has not started`);
  }
  if (record.run_id !== run.databaseId) { record.run_id = run.databaseId; save(ctx, record); }
  const pending = run.status !== 'completed' || (record.rerun_from != null && (run.attempt ?? 1) <= record.rerun_from);
  if (pending) {
    // The tested tip vouches only for what was queued on the base it was built on: a move or a member closed makes the run's verdict
    // worthless, so the run is cancelled now, not read at its end. A completed run is judged on what it is.
    const moved = movedUnderTest(ctx, record) ?? closedUnderTest(ctx, record);
    if (!moved) return tell(record, 'testing', `batch ${record.id} is under test in run ${run.databaseId}`);
    gh(ctx, ['run', 'cancel', String(run.databaseId)], `cancel run ${run.databaseId}`);
    ctx.log?.('cancelled', { batch: record.id, run: run.databaseId, reason: moved });
    return rebuild(ctx, record, moved);
  }
  if (ctx.resumed) {
    // Left under test by a lander that stopped: the run may be long complete. Its verdict is worth reading only while
    // the tip can still land, so a tip the base or a member has moved away from is rebuilt, not judged.
    const moved = movedUnderTest(ctx, record);
    if (moved) {
      const base = readBase(ctx);
      must(ctx.git(['fetch', '-q', '--no-write-fetch-head', '--no-tags', 'origin', `refs/heads/${ctx.base}`]), 'fetch the base');
      // A push that landed, and a stop before its record, is on the base: the fast-forward path records it.
      if (!onBase(ctx, record.tip_sha, base)) {
        ctx.log?.('stale', { batch: record.id, run: run.databaseId, reason: moved });
        return rebuild(ctx, record, moved);
      }
    }
  }
  if (run.conclusion === 'success') return fastForward(ctx, record);
  return judgeRed(ctx, record, run, records);
}

/** main's last judged run and the red-base rule over it, remembered per run: a run's verdict never changes, and the oracle is slow. */
function redBase(ctx, runs = runsOn(ctx, ctx.base)) {
  const run = runs.find((r) => r.status === 'completed' && JUDGED.has(r.conclusion));
  if (run?.conclusion !== 'failure') return { paused: false };
  const file = join(ctx.dir, `base-${run.databaseId}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const view = ghJson(ctx, ['run', 'view', String(run.databaseId), '--json', 'jobs'], `read run ${run.databaseId}`);
  const red = readRed(view.jobs, gh(ctx, ['run', 'view', String(run.databaseId), '--log-failed'], `read the log of run ${run.databaseId}`));
  // Only a failure the quarantine covers can go on, so only that one is worth a rerun.
  const covered = !red.incomplete && !red.steps.some((s) => s.setup) && red.files.every((f) => quarantine(ctx).includes(f));
  const rerun = covered ? rerunFiles(ctx, run.headSha, red.files) : null;
  ctx.renew();
  if (rerun?.error) throw new Error(rerun.error);
  const verdict = redBaseVerdict({ run, red, baseFailing: rerun?.failing ?? null, quarantined: quarantine(ctx) });
  writeAtomic(file, `${JSON.stringify(verdict)}\n`);
  return verdict;
}

/** A direct landing's id: its own namespace, so a batch of the same pull request on the same base is another record. */
const directId = (base_sha, pr) => `b-${createHash('sha256').update(JSON.stringify(['direct', base_sha, pr.number, pr.head_sha])).digest('hex').slice(0, 12)}`;

/**
 * The second landing action: GitHub merges the one pull request, at the head that was pinned and passed its check, or
 * refuses. The record is written as merging first, so a crash after the merge is found merged on the next tick. Never
 * --admin, so the base's required check still holds, and never --auto, so nothing lands later unwatched.
 */
function mergeDirect(ctx, record) {
  const [pr] = record.prs;
  const view = () => ghJson(ctx, ['pr', 'view', String(pr.number), '--json', 'state,headRefOid,mergeCommit'], `read #${pr.number}`);
  let now = view();
  if (now.state === 'CLOSED') {
    Object.assign(record, { state: 'withdrawn', finished: true });
    save(ctx, record);
    return tell(record, 'withdrawn', `#${pr.number} was closed before it merged: nothing landed`);
  }
  if (now.state !== 'MERGED') {
    const seatHold = seatHoldFor(ctx, pr, record.base_sha);
    if (seatHold) {
      writeSeatHolds(ctx, { [String(pr.number)]: { ...seatHold, at: iso() } });
      Object.assign(record, { state: 'rebuild', rebuild_reason: SEAT_HOLD_REASON, finished: true });
      save(ctx, record);
      ctx.log?.('seat-hold', { record: record.id, ...seatHold });
      return tell(record, SEAT_HOLD_REASON, `#${pr.number} held by independent seat (${SEAT_HOLD_REASON}): left labelled ${LABEL} until accepted`);
    }
    ctx.renew(); // Authority is checked again just before the merge, as before the fast-forward.
    const r = spawnSync('gh', ['pr', 'merge', String(pr.number), '--merge', '--match-head-commit', pr.head_sha], { cwd: ctx.main, env: ctx.env, encoding: 'utf8', timeout: GH_TIMEOUT_MS });
    now = view();
    if (now.state !== 'MERGED') {
      const detail = lastLine(r.stderr) || r.error?.message || (r.status === 0 ? 'gh merged nothing' : `gh exited ${r.status}`);
      if (now.headRefOid !== pr.head_sha) {
        Object.assign(record, { state: 'dropped', merge_refusal: detail, finished: true });
        save(ctx, record);
        handBack(ctx, null, [{ number: pr.number, head_sha: now.headRefOid, pinned_sha: pr.head_sha }]);
        return tell(record, 'head-moved', `#${pr.number} moved from its pinned head before it merged: dropped, nothing landed`);
      }
      Object.assign(record, { state: 'refused', merge_refusal: detail, finished: true });
      save(ctx, record);
      ctx.log?.('merge-refused', { record: record.id, number: pr.number, head_sha: pr.head_sha, detail });
      return tell(record, 'merge-refused', `GitHub refused to merge #${pr.number} (${detail}): it stays ready, and this head is not tried again`);
    }
  }
  if (!now.mergeCommit?.oid) throw new Error(`#${pr.number} is merged, but GitHub names no merge commit yet`);
  Object.assign(record, { state: 'landed', tip_sha: now.mergeCommit.oid, landed_at: iso(), judged: false });
  save(ctx, record);
  finish(ctx, record);
  return tell(record, 'landed', `#${pr.number} landed directly at ${record.tip_sha}: nothing else lands until ${ctx.base}'s run on it is judged`);
}

/**
 * One unjudged landing at a time: the direct landing waits for the push run on its merge commit. Red, the red-base rule
 * pauses landing, and this record names the pull request that landed. A later commit's completed run judges it when its
 * own never appears, so a run GitHub never started cannot stop the lander for good.
 */
function judgeDirect(ctx, record) {
  const [pr] = record.prs;
  const runs = runsOn(ctx, ctx.base);
  let run = runs.find((r) => r.headSha === record.tip_sha);
  if (!run) {
    const newest = runs[0];
    if (newest?.status === 'completed' && newest.headSha !== record.tip_sha) {
      must(ctx.git(['fetch', '-q', '--no-write-fetch-head', '--no-tags', 'origin', `refs/heads/${ctx.base}`]), 'fetch the base');
      if (onBase(ctx, record.tip_sha, newest.headSha)) run = { ...newest, superseded: true };
    }
  }
  if (!run || run.status !== 'completed') return tell(record, 'judging', `#${pr.number} landed directly at ${record.tip_sha}: waiting for ${ctx.base}'s run on it${run ? `, ${run.databaseId}` : ''}`);
  if (run.conclusion === 'failure' && !record.red_told) {
    comment(ctx, pr.number, `red-after-landing: ${ctx.base}'s run ${run.databaseId} on merge commit ${record.tip_sha} failed. Landing pauses under the red-base rule until ${ctx.base} is green again (docs/LAND.md).`);
    record.red_told = true;
    save(ctx, record);
  }
  Object.assign(record, { judged: true, run_id: run.databaseId, verdict: run.conclusion, judged_at: iso(), ...(run.superseded ? { judged_by: run.headSha } : {}) });
  save(ctx, record);
  return tell(record, run.conclusion === 'failure' ? 'red-after-landing' : 'judged', `#${pr.number}'s direct landing at ${record.tip_sha} is judged ${run.conclusion} by run ${run.databaseId}`);
}

/** What the queue's refused ones are told, once: taking the label off is what keeps them from being told again. */
function handBack(ctx, built, dropped) {
  for (const h of built?.handed_back ?? []) {
    comment(ctx, h.number, `conflict: merge tip ${h.tip_sha} into your branch, push, then apply ready-to-land at the new head.\nConflicted files: ${h.files.join(', ')}`);
    unlabel(ctx, h.number);
  }
  for (const d of dropped) {
    comment(ctx, d.number, `dropped from the landing queue: its head ${d.head_sha ?? '(gone)'} is not the pinned ${d.pinned_sha}. Apply ready-to-land at the new head.`);
    unlabel(ctx, d.number);
  }
}

/** One tick of the landing path, past the lease. Throws when it could not finish, leaving the record for the next tick. */
export function landTick(ctx, now = Date.now()) {
  const records = readRecords(ctx.dir);
  for (const r of records) if (['landed', 'red'].includes(r.state) && !r.finished) finish(ctx, r);
  const testing = records.find((r) => r.state === 'testing');
  if (testing) return advance(ctx, testing, records);
  // The operator's STOP: no new work. A batch under test was advanced above; nothing else starts.
  if (ctx.drain) return { state: 'idle', reason: 'stop', line: 'stop requested: nothing is under test and nothing new starts' };
  const merging = records.find((r) => r.state === 'merging');
  if (merging) return mergeDirect(ctx, merging);
  const unjudged = records.find((r) => r.mode === 'direct' && r.state === 'landed' && !r.judged);
  if (unjudged) return judgeDirect(ctx, unjudged);

  const baseNow = readBase(ctx);
  if (!baseNow) throw new Error(`origin has no branch ${ctx.base}`);
  const held = records.find((r) => r.state === 'held' && r.base_sha === baseNow);
  if (held) return stillHeld(ctx, held);
  // Check ready pull requests before querying base workflow runs: an idle queue needs no runsOn API call.
  const judged = triage(readPulls(ctx), { trusted: true });
  if (!judged.ready.length) {
    if (!ctx.governor?.held) rmSync(join(ctx.dir, PAUSE_FILE), { force: true });
    rmSync(join(ctx.dir, SEAT_HOLDS_FILE), { force: true });
    writeAtomic(join(ctx.dir, SEEN_FILE), '{}\n');
    const first = records.find((r) => r.state === 'rebuild' && r.unhold?.with && !r.unhold.used);
    if (first) {
      Object.assign(first.unhold, { used: true, outcome: 'not-ready' });
      save(ctx, first);
      ctx.log?.('unhold-first', { batch: first.id, number: first.unhold.with.number, outcome: 'not-ready' });
    }
    handBack(ctx, null, judged.dropped);
    return { ready: [], dropped: judged.dropped, skipped: judged.skipped, reason: 'nothing-ready', state: 'idle', line: 'nothing ready' };
  }
  const baseRuns = runsOn(ctx, ctx.base);
  const pause = redBase(ctx, baseRuns);
  if (pause.paused) return { state: 'paused', reason: pause.reason, run_id: pause.run_id, line: `paused: ${ctx.base}'s last judged run, ${pause.run_id}, is red` };

  if (ctx.governor?.held) return spendingPause(ctx, judged);
  rmSync(join(ctx.dir, PAUSE_FILE), { force: true });
  // landing.direct: when-idle. Idle also means the base's newest run is done, so a direct landing never meets a run in flight.
  const direct = ctx.project?.landing?.direct === 'when-idle';
  const running = direct && baseRuns[0] && baseRuns[0].status !== 'completed' ? baseRuns[0] : null;
  if (running) return { state: 'idle', reason: 'base-run', run_id: running.databaseId, line: `waiting for ${ctx.base}'s run ${running.databaseId} to finish before anything lands` };
  // orbit land unhold --with: that one pull request is built alone, ahead of the queue, once.
  const first = records.find((r) => r.state === 'rebuild' && r.unhold?.with && !r.unhold.used);
  const batchCtx = { ...ctx, size: first ? 1 : ctx.size, direct };
  const evictedHeads = new Set(records.flatMap((r) => (r.evicted ?? []).map((e) => e.head_sha)));
  const refusedHeads = new Set(records.filter((r) => r.state === 'refused').map((r) => r.prs[0].head_sha));
  // The settle: a head goes only when the tick before saw it ready too. Counted from the first sight, so it costs a pull
  // request one tick once, and nothing after a rebuild; the file is this tick's sight, for the next.
  const seenBefore = readSeen(ctx);
  const settled = (c) => seenBefore[c.number]?.head_sha === c.head_sha;
  writeAtomic(join(ctx.dir, SEEN_FILE), `${JSON.stringify(Object.fromEntries(judged.ready.map((c) => [c.number, { head_sha: c.head_sha, at: settled(c) ? seenBefore[c.number].at : iso(now) }])), null, 2)}\n`);
  const useFirst = (outcome) => {
    Object.assign(first.unhold, { used: true, outcome });
    save(ctx, first);
    ctx.log?.('unhold-first', { batch: first.id, number: first.unhold.with.number, outcome });
  };
  const isFirst = (c) => c.number === first.unhold.with.number && c.head_sha === first.unhold.with.head_sha;
  if (first) {
    // Not ready at the head the operator named any more: the request is spent, and the queue goes as it would have.
    if (judged.ready.some(isFirst)) judged.ready = judged.ready.filter(isFirst);
    else { useFirst('not-ready'); batchCtx.size = ctx.size; }
  }
  const putFirst = first && !first.unhold.used;
  const seatHolds = {};
  const seen = nextBatch(batchCtx, judged, now, (c, base_sha) => {
    if (evictedHeads.has(c.head_sha)) return 'evicted';
    if (refusedHeads.has(c.head_sha)) return 'merge-refused';
    // GitHub can list a pull request a moment after its commits landed: it is not the next batch's.
    if (onBase(ctx, c.head_sha, base_sha)) return 'already-landed';
    const seatHold = seatHoldFor(ctx, c, base_sha);
    if (seatHold) {
      seatHolds[String(c.number)] = { ...seatHold, at: iso(now) };
      return SEAT_HOLD_REASON;
    }
    return settled(c) ? null : 'settling';
  });
  writeSeatHolds(ctx, seatHolds);
  if (Object.keys(seatHolds).length) ctx.log?.('seat-hold', { prs: Object.values(seatHolds) });
  handBack(ctx, seen.built, seen.dropped);
  const { built, id, base_sha, left, ...quiet } = seen;
  if (putFirst) {
    // Built, or out for good (dropped, evicted, landed): spent. Only a settle tick keeps it for the next.
    const out = quiet.skipped.find((x) => x.number === first.unhold.with.number)?.reason ?? (quiet.dropped.some((x) => x.number === first.unhold.with.number) ? 'dropped' : null);
    if (built) useFirst(built.prs.length ? 'built' : 'conflict');
    else if (out && out !== 'settling' && out !== SEAT_HOLD_REASON) useFirst(out);
  }
  const settling = quiet.skipped.filter((s) => s.reason === 'settling').length;
  const seatHeld = quiet.skipped.filter((s) => s.reason === SEAT_HOLD_REASON).length;
  if (!built) {
    return {
      ...quiet,
      state: 'idle',
      ...(seatHeld ? { reason: SEAT_HOLD_REASON } : {}),
      line: quiet.reason === 'waiting'
        ? `${quiet.ready.length} ready, waiting up to ${Math.ceil(quiet.wait_ms / 1000)} s for a full batch`
        : seatHeld
          ? `${seatHeld} held by independent seat (${SEAT_HOLD_REASON}): left labelled ${LABEL} until accepted`
          : settling
            ? `${settling} ready for the first time this tick: settling until the next`
            : 'nothing ready',
    };
  }
  if (!built.prs.length) return { ...quiet, state: 'idle', line: 'every ready pull request conflicted: handed back' };
  if (seen.reason === 'direct') {
    // Built as a batch of one so a conflict takes the hand-back; the lander's tip is a check, and GitHub makes the merge.
    const record = { id: directId(base_sha, built.prs[0]), mode: 'direct', created: iso(now), base: ctx.base, base_sha, tip_sha: null, checked_sha: built.tip_sha, run_id: null, size: 1, reason: 'direct',
      prs: built.prs, handed_back: built.handed_back, dropped: seen.dropped, skipped: seen.skipped, left, state: 'merging' };
    save(ctx, record);
    return mergeDirect(ctx, record);
  }
  const known = records.find((r) => r.id === id);
  // A batch rebuilt to the same SHA keeps its record, whose run has already judged that tip.
  const record = known ?? { id, mode: 'land', created: iso(now), base: ctx.base, base_sha, tip_sha: built.tip_sha, run_id: null, size: batchCtx.size, reason: seen.reason,
    prs: built.prs, handed_back: built.handed_back, dropped: seen.dropped, skipped: seen.skipped, left };
  record.state = 'testing';
  save(ctx, record);
  must(ctx.git(['push', '-q', 'origin', `${record.tip_sha}:${landRef(id)}`]), `push ${landRef(id)}`);
  return tell(record, seen.reason, `batch ${id} pushed to land/${id} at ${record.tip_sha}: ${record.prs.map((p) => `#${p.number}`).join(' ')}`);
}
