#!/usr/bin/env node
// The full run watch: GitHub delays and drops the test workflow's schedule, and a version needs a green full macOS run
// (.github/workflows/version.yml), so .github/workflows/full-run-watch.yml runs `watch`, which requests one run for a
// slot GitHub left unserved. `report` says why main has no version when its last full run failed, which test failed in
// which run and whether the runs show it as flaky; `orbit status` shows the same line. The decisions are the pure ones
// in lib/versions.mjs.
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { checksFromJobs, dailySlots, fullRunNeed, holdReport, failingTests, newestVersion, pushRunState } from '../lib/versions.mjs';
import { readPassingFullRun, readRunJobs } from './version.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const FULL = new Set(['schedule', 'workflow_dispatch']);
const API = 'repos/{owner}/{repo}/actions';

/** A command runner over spawnSync with no shell: { ok, status, out, err }. */
export function runner(cwd) {
  return (cmd, args) => {
    // safety-allow: local argument-array runner; spawnSync never uses a shell
    const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 60_000, maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GIT_TERMINAL_PROMPT: '0' } });
    return { ok: r.status === 0, status: r.status, out: r.stdout ?? '', err: (r.stderr ?? '').trim() || (r.error?.message ?? '') };
  };
}

// A job's log carries the runner's colour codes, which newer gh refuses to print unless asked to (it exits 1 naming
// --allow-escape-sequences); an older gh does not know the flag, so a log read retries once without it.
const ESCAPES = '--allow-escape-sequences';

function api(run, path) {
  const logs = path.endsWith('/logs');
  let r = run('gh', ['api', ...(logs ? [ESCAPES] : []), path]);
  if (logs && !r.ok && /unknown flag/i.test(r.err)) r = run('gh', ['api', path]);
  if (!r.ok) throw new Error(`gh api ${path}: ${r.err || `exit ${r.status}`}`);
  return logs ? r.out : JSON.parse(r.out);
}

/** The test workflow's daily slots, from its schedule. */
export function readSlots(root = ROOT) {
  return dailySlots((parse(readFileSync(resolve(root, '.github/workflows/test.yml'), 'utf8'))?.on?.schedule ?? []).map(s => s?.cron));
}

/** Main's head, the newest version's commit and main's full runs, newest first. Throws on what it cannot read. */
export function readFacts(run) {
  const tip = api(run, 'repos/{owner}/{repo}/commits/main').sha;
  const tags = run('git', ['ls-remote', '--tags', 'origin']);
  if (!tags.ok) throw new Error(`git ls-remote: ${tags.err}`);
  const commits = new Map();
  for (const line of tags.out.split('\n')) {
    const [sha, ref] = line.split('\t');
    const name = ref?.replace(/^refs\/tags\//, '').replace(/\^\{\}$/, '');
    if (name && (ref.endsWith('^{}') || !commits.has(name))) commits.set(name, sha);   // the peeled line names the commit
  }
  const newest = newestVersion([...commits.keys()]);
  const listed = api(run, `${API}/workflows/test.yml/runs?branch=main&per_page=100`).workflow_runs;
  if (!Array.isArray(listed)) throw new Error('the test workflow\'s runs are unreadable');
  const runs = listed.filter(r => FULL.has(r.event) && r.head_branch === 'main')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const push = listed.filter(r => r.event === 'push' && r.head_branch === 'main' && r.head_sha === tip)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] ?? null;
  return { tip, tagged: newest ? commits.get(newest) : null, runs, push };
}

/** Independent macOS and Linux evidence for the current untagged tip. */
function readRecovery(run, { tip, tagged, runs, push }) {
  if (tip === tagged || !push || !/^[0-9a-f]{40}$/.test(tip ?? '')) return null;
  const read = path => api(run, path);
  const full = readPassingFullRun(read, tip, runs);
  if (!full) return null;
  const jobs = readRunJobs(read, push.id);
  return { full, push, jobs, state: pushRunState(push, jobs) };
}

/** Why a push gate or a failed full run leaves main without a version. */
export function readHold(run, facts, recovery = readRecovery(run, facts)) {
  const { tip, tagged, runs } = facts;
  if (tip === tagged) return null;
  if (recovery && !checksFromJobs(recovery.full.jobs, recovery.jobs, recovery.push.status).green)
    return holdReport({ run: recovery.push, push: recovery.state });
  const last = runs.find(r => r.status === 'completed');
  if (!last || last.conclusion === 'success' || last.head_sha === tagged) return null;
  const jobs = api(run, `${API}/runs/${last.id}/jobs?filter=latest&per_page=100`).jobs ?? [];
  const failedJobs = jobs.filter(j => !['success', 'skipped'].includes(j.conclusion) && j.name !== 'ci-ok');
  const suites = failedJobs.filter(j => j.name === 'test-macos-full' || /^test-macos-full \(\d+\)$/.test(j.name));
  const failing = suites.flatMap(suite => failingTests(api(run, `${API}/jobs/${suite.id}/logs`)));
  const earlier = runs.filter(r => r.status === 'completed' && r.conclusion === 'success' && r.id !== last.id);
  const priorGreen = earlier.find(r => Date.parse(r.created_at) < Date.parse(last.created_at)) ?? null;
  const unchanged = file => {
    const diff = run('git', ['diff', '--quiet', priorGreen.head_sha, last.head_sha, '--', file]);
    return diff.status === 0 ? true : diff.status === 1 ? false : null;   // a commit this checkout lacks claims nothing
  };
  return holdReport({ run: last, failing, failedJobs: failedJobs.map(j => j.name),
    sameCommitGreen: earlier.find(r => r.head_sha === last.head_sha) ?? null, priorGreen, unchanged });
}

/**
 * One tick: request a full run when fullRunNeed says the slot went unserved, then wait until GitHub lists it, so the
 * next tick, which the workflow's concurrency queues behind this one, sees the slot served. Returns what it did.
 */
export async function watch({ run, now = Date.now(), slots, sleep = ms => new Promise(r => setTimeout(r, ms)), polls = 6 }) {
  const facts = readFacts(run);
  const need = fullRunNeed({ now, slots, ...facts });
  const recovery = readRecovery(run, facts);
  const hold = readHold(run, facts, recovery);
  if (recovery) {
    let retry = null, failedOnly = false;
    if (recovery.state.timeout && recovery.push.run_attempt === 1) {
      retry = recovery.push; failedOnly = true;
    } else if (checksFromJobs(recovery.full.jobs, recovery.jobs, recovery.push.status).green) {
      // The title binds a version run to the full run that triggered it, even if main moved before it started.
      const versions = api(run, `${API}/workflows/version.yml/runs?event=workflow_run&per_page=100`).workflow_runs;
      if (!Array.isArray(versions)) throw new Error('the version workflow\'s runs are unreadable');
      const matching = versions.filter(r => r.display_title === `version for full run ${recovery.full.run.id}`
        && r.head_sha === facts.tip && r.head_branch === 'main' && r.event === 'workflow_run');
      if (!matching.some(r => r.run_attempt !== 1 || r.status !== 'completed'))
        retry = matching.find(r => r.conclusion === 'success') ?? null;
    }
    if (retry) {
      // Re-read immediately before spending: the head may have moved, become tagged, or been retried by hand.
      const fresh = readFacts(run);
      const current = api(run, `${API}/runs/${retry.id}`);
      if (fresh.tip !== facts.tip || fresh.tagged === facts.tip || current.run_attempt !== 1 || current.status !== 'completed')
        return { dispatch: false, reason: 'the tip or recovery attempt changed; nothing requested', hold };
      const verified = readRecovery(run, fresh);
      if (!verified || verified.push.id !== recovery.push.id || verified.full.run.id !== recovery.full.run.id
        || (failedOnly ? !verified.state.timeout : !checksFromJobs(verified.full.jobs, verified.jobs, verified.push.status).green))
        return { dispatch: false, reason: 'the recovery evidence changed; nothing requested', hold };
      const requested = run('gh', ['run', 'rerun', String(retry.id), ...(failedOnly ? ['--failed'] : [])]);
      if (!requested.ok) throw new Error(`gh run rerun ${retry.id}: ${requested.err}`);
      // GitHub's attempt is the durable receipt, shared across ephemeral runners and manual reruns. The workflow
      // serializes ticks; wait for that receipt before releasing it. Never interpret missing attempt data as one.
      for (let i = 0; i < polls; i++) {
        const seen = api(run, `${API}/runs/${retry.id}`);
        if (seen.run_attempt > 1) return { dispatch: false, recovery: retry.id, attempt: seen.run_attempt, hold,
          reason: `requested ${failedOnly ? 'failed jobs of push' : 'version'} run ${retry.id} again for ${facts.tip.slice(0, 7)}; recorded attempt ${seen.run_attempt}` };
        await sleep(10_000);
      }
      throw new Error(`requested run ${retry.id} again, but GitHub has not recorded the new attempt yet`);
    }
  }
  if (!need.dispatch) return { ...need, hold };
  const requested = run('gh', ['workflow', 'run', 'test.yml', '--ref', 'main']);
  if (!requested.ok) throw new Error(`gh workflow run: ${requested.err}`);
  for (let i = 0; i < polls; i++) {
    const seen = api(run, `${API}/workflows/test.yml/runs?branch=main&event=workflow_dispatch&per_page=10`).workflow_runs
      ?.find(r => Date.parse(r.created_at) >= Date.parse(need.slot));
    if (seen) return { ...need, run: seen.id, hold };
    await sleep(10_000);
  }
  return { ...need, run: null, hold };
}

async function main(argv) {
  const [command] = argv;
  const run = runner(process.cwd());
  const summary = text => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n\n`); };
  if (command === 'report' && argv.length === 1) {
    const hold = readHold(run, readFacts(run));
    console.log(hold ? hold.text : 'no failed full run or push gate holds a version back');
    return 0;
  }
  if (command !== 'watch' || argv.length !== 1) { console.error('usage: full_run_watch.mjs watch | report'); return 2; }
  const done = await watch({ run, slots: readSlots() });
  const line = done.recovery ? done.reason : done.dispatch ? `requested full run${done.run ? ` ${done.run}` : ''}: ${done.reason}` : `no full run requested: ${done.reason}`;
  console.log(done.dispatch ? `::notice title=full run requested::${line}` : line);
  summary(line);
  if (done.hold) { console.log(`::warning title=no version::${done.hold.text}`); summary(done.hold.text); }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
