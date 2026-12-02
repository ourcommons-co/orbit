#!/usr/bin/env node
// reconcile_actuals.mjs: post-exit telemetry reconciliation for closed backlog tasks and completed drains.
//
// Reads final on-disk transcripts across primary and worker homes after worker exit (avoiding close-time truncation),
// joins PR/CI outcomes from GitHub (pr, ci_attempts, first_pass, cycle_minutes, outcome, failure_class), computes
// cost_attribution ('exclusive' | 'shared-session' | 'subscription'), and detects 14-day follow-up revert/fix defects.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Document, stringify as stringifyYaml } from 'yaml';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { parseTask, TASK_FILE } from '../lib/backlog-source.mjs';
import { ARCHIVE, backlogOf, CLOSED, ledger } from './backlog_cli.mjs';
import { sessionActuals, sessionGrowth, transcriptForSession, USAGE_FIELDS } from './task_actuals.mjs';
import { dispatchDir } from './dispatch_headless.mjs';
import { telemetryCloses } from './health_scorecard.mjs';

const SUBSCRIPTION_HARNESSES = new Set(['codex', 'antigravity']);
const BILLING_RE = /402|payment required|insufficient_quota|credit balance|budget_exhausted|error_max_budget_usd|billing/i;
const CONFLICT_RE = /merge conflict|conflicting|CONFLICTING|DIRTY|cannot be cleanly created/i;
const INFRA_RE = /runner|ECONNRESET|ETIMEDOUT|502|503|504|rate limit|timed_out|cancelled|startup_failure/i;

/** Deterministic failure classification from CI checks, merge state, and exit/error text. */
export function classifyFailure({ checks = [], mergeState = null, exitCode = null, errorText = '', ciAttempts = null, firstPass = null } = {}) {
  const err = String(errorText ?? '');
  if (BILLING_RE.test(err)) return 'billing-halt';
  if (CONFLICT_RE.test(String(mergeState ?? '')) || CONFLICT_RE.test(err)) return 'conflict';
  const failed = checks.filter((c) => ['FAILURE', 'TIMED_OUT', 'CANCELLED', 'STARTUP_FAILURE', 'ERROR'].includes(String(c?.conclusion ?? c?.state ?? '').toUpperCase()));
  if (failed.some((c) => ['TIMED_OUT', 'CANCELLED', 'STARTUP_FAILURE'].includes(String(c?.conclusion ?? '').toUpperCase())) || INFRA_RE.test(err)) return 'infra';
  if (failed.length > 0) return 'code-fix';
  if (firstPass === false || (Number.isInteger(ciAttempts) && ciAttempts > 1)) return 'flake';
  if (Number.isInteger(exitCode) && exitCode !== 0) return 'code-fix';
  return 'none';
}

/** Detect 14-day follow-up revert or fix commits referencing a closed task ID or PR number. */
export function detectDefects(gitLogLines, { taskId, pr = null, closedAt = null, windowDays = 14 } = {}) {
  const id = String(taskId ?? '').toUpperCase();
  const baseMs = closedAt ? Date.parse(closedAt) : NaN;
  const maxMs = Number.isFinite(baseMs) ? baseMs + windowDays * 86_400_000 : Infinity;
  const minMs = Number.isFinite(baseMs) ? baseMs : -Infinity;
  const defects = [];
  for (const raw of gitLogLines ?? []) {
    const [sha, iso, ...rest] = String(raw).split('\t');
    const subject = rest.join('\t').trim();
    if (!sha || !subject) continue;
    const atMs = Date.parse(iso ?? '');
    if (Number.isFinite(baseMs) && Number.isFinite(atMs) && (atMs < minMs || atMs > maxMs)) continue;
    const isFixOrRevert = /^(revert\b|fix(?:\([^)]*\))?!?:)/i.test(subject);
    if (!isFixOrRevert) continue;
    const matchesTask = id && subject.toUpperCase().includes(id);
    const matchesPr = Number.isInteger(pr) && new RegExp(`#${pr}\\b`).test(subject);
    if (matchesTask || matchesPr) defects.push({ sha: sha.slice(0, 12), at: iso || null, subject });
  }
  return defects;
}

function defaultGh(main, args, env) {
  const r = spawnSync('gh', args, { cwd: main, env, encoding: 'utf8', timeout: 15_000 });
  if (r.status !== 0) return null;
  try { return JSON.parse(r.stdout || 'null'); } catch { return null; }
}

function defaultGitLog(main, sinceIso) {
  const args = ['-C', main, 'log', '--format=%H%x09%cI%x09%s', '-n', '500'];
  if (sinceIso) args.push(`--since=${sinceIso}`);
  const r = spawnSync('git', args, { encoding: 'utf8', timeout: 15_000 });
  return r.status === 0 ? r.stdout.split('\n').filter(Boolean) : [];
}

/** Find dispatch run logs (events.jsonl, exit.json, run.json) matching a task + optional session. */
function findDispatchRun(root, taskId, session = null) {
  if (!root || !existsSync(root)) return null;
  let names = [];
  try { names = readdirSync(root).sort().reverse(); } catch { return null; }
  for (const name of names) {
    const dir = join(root, name);
    let run;
    try { run = JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')); } catch { continue; }
    if (run?.task !== taskId) continue;
    if (session && run.session && run.session !== session) continue;
    let exit = null;
    try { exit = JSON.parse(readFileSync(join(dir, 'exit.json'), 'utf8')); } catch { /* absent */ }
    let log = '';
    try { log = readFileSync(join(dir, 'events.jsonl'), 'utf8'); } catch { /* absent */ }
    return { dir, run, exit, log };
  }
  return null;
}

function queryPr(gh, main, taskId, env) {
  const rows = gh(main, ['pr', 'list', '--state', 'all', '--search', taskId, '--limit', '10', '--json', 'number,title,state,headRefName,createdAt,mergedAt,mergeStateStatus,statusCheckRollup'], env);
  if (!Array.isArray(rows) || !rows.length) return null;
  const upper = taskId.toUpperCase();
  const match = rows.find((p) => String(p.headRefName ?? '').toUpperCase().includes(upper) || String(p.title ?? '').toUpperCase().includes(upper)) ?? rows[0];
  return match ?? null;
}

/**
 * The newest merge commit on the checked-out base that names the task (`Merge pull request #<n> from <owner>/<branch>`,
 * the task ID in the branch or subject), from `git log` lines `<sha>\t<iso>\t<subject>`, newest first. Null when none.
 */
export function mergedPrFromGit(gitLogLines, taskId) {
  const id = String(taskId ?? '').toUpperCase();
  if (!id) return null;
  for (const raw of gitLogLines ?? []) {
    const [sha, iso, ...rest] = String(raw).split('\t');
    const subject = rest.join('\t').trim();
    const m = subject.match(/^Merge pull request #(\d+) from (\S+)/);
    if (m && subject.toUpperCase().includes(id)) return { number: Number(m[1]), sha: sha || null, at: iso || null };
  }
  return null;
}

function sumTokens(usage) {
  if (!usage || typeof usage !== 'object') return 0;
  return USAGE_FIELDS.reduce((n, k) => n + (Number.isSafeInteger(usage[k]) ? usage[k] : 0), 0);
}

/** Reconcile one closed task's actuals post-exit without mutating disk. */
export function reconcileTask(task, { main, env = process.env, gh = defaultGh, gitLogLines = [], previousSameSession = [], dispatchRoot = null } = {}) {
  const existing = task.actuals ?? {};
  const isSession = typeof existing.session === 'string' && typeof existing.harness === 'string';
  const next = { ...existing };
  const changes = [];

  // 1. Re-read final on-disk transcript post-exit to recover tokens truncated at close time.
  if (isSession) {
    const runInfo = findDispatchRun(dispatchRoot, task.id, existing.session);
    const text = transcriptForSession(existing.harness, existing.session, { cwd: main, main, env, log: runInfo?.log ?? '' });
    if (text) {
      const fresh = sessionActuals(existing.harness, existing.session, text);
      const attributed = previousSameSession.length > 0 ? sessionGrowth(fresh, previousSameSession) : fresh;
      if (attributed.usage && sumTokens(attributed.usage) > sumTokens(next.usage)) {
        next.usage = attributed.usage;
        changes.push('usage');
      }
      if (attributed.model && !next.model) { next.model = attributed.model; changes.push('model'); }
      if (attributed.context_pct != null && next.context_pct == null) { next.context_pct = attributed.context_pct; changes.push('context_pct'); }
      if (previousSameSession.length > 0) {
        next.cost_attribution = 'shared-session';
        if (attributed.cost_usd === undefined) delete next.cost_usd;
        else next.cost_usd = attributed.cost_usd;
        changes.push('cost_attribution');
      } else if (SUBSCRIPTION_HARNESSES.has(existing.harness) || attributed.cost_usd === undefined) {
        if (SUBSCRIPTION_HARNESSES.has(existing.harness)) {
          delete next.cost_usd;
          next.cost_attribution = 'subscription';
          changes.push('cost_attribution');
        }
      } else {
        if (attributed.cost_usd !== next.cost_usd) { next.cost_usd = attributed.cost_usd; changes.push('cost_usd'); }
        next.cost_attribution = 'exclusive';
        changes.push('cost_attribution');
      }
    } else if (!next.cost_attribution) {
      if (previousSameSession.length > 0) {
        next.cost_attribution = 'shared-session';
        delete next.cost_usd;
        changes.push('cost_attribution');
      } else if (SUBSCRIPTION_HARNESSES.has(existing.harness)) {
        next.cost_attribution = 'subscription';
        delete next.cost_usd;
        changes.push('cost_attribution');
      } else if (typeof next.cost_usd === 'number') {
        next.cost_attribution = 'exclusive';
        changes.push('cost_attribution');
      }
    }

    // 2. Reconcile PR/CI outcomes post-exit (allowed on session blocks after RUN_ONLY_FIELDS narrowing).
    const pr = gh ? queryPr(gh, main, task.id, env) : null;
    if (pr && Number.isInteger(pr.number) && pr.number > 0) {
      if (next.pr == null) { next.pr = pr.number; changes.push('pr'); }
      const checks = Array.isArray(pr.statusCheckRollup) ? pr.statusCheckRollup : [];
      const ciRuns = checks.filter((c) => /ci-ok|test/i.test(String(c?.name ?? c?.context ?? '')));
      const failedCount = ciRuns.filter((c) => ['FAILURE', 'ERROR', 'TIMED_OUT'].includes(String(c?.conclusion ?? c?.state ?? '').toUpperCase())).length;
      const attempts = Math.max(1, failedCount + (pr.state === 'MERGED' ? 1 : 0));
      if (next.ci_attempts == null && ciRuns.length > 0) { next.ci_attempts = attempts; changes.push('ci_attempts'); }
      if (next.first_pass == null && ciRuns.length > 0) { next.first_pass = failedCount === 0; changes.push('first_pass'); }
      if (next.cycle_minutes == null && pr.createdAt && pr.mergedAt) {
        const mins = Math.round((Date.parse(pr.mergedAt) - Date.parse(pr.createdAt)) / 60_000);
        if (Number.isInteger(mins) && mins >= 0) { next.cycle_minutes = mins; changes.push('cycle_minutes'); }
      }
      if (next.outcome == null) {
        next.outcome = pr.state === 'MERGED' ? 'accepted' : 'executed';
        changes.push('outcome');
      }
      if (next.failure_class == null) {
        next.failure_class = classifyFailure({ checks, mergeState: pr.mergeStateStatus, exitCode: runInfo?.exit?.code ?? null, errorText: runInfo?.exit?.error ?? '', ciAttempts: next.ci_attempts, firstPass: next.first_pass });
        changes.push('failure_class');
      }
    } else {
      // gh unavailable (offline, or a launchd tick without its credentials): a merge commit on the base still proves
      // the pull request and its acceptance. The base requires ci-ok, so one passing run is a lower bound for
      // ci_attempts; whether it passed first time is not known, so first_pass stays unset.
      const merged = mergedPrFromGit(gitLogLines, task.id);
      if (merged) {
        if (next.pr == null) { next.pr = merged.number; changes.push('pr'); }
        if (next.outcome == null) { next.outcome = 'accepted'; changes.push('outcome'); }
        if (next.ci_attempts == null) { next.ci_attempts = 1; changes.push('ci_attempts'); }
      }
      if (next.failure_class == null && runInfo?.exit) {
        next.failure_class = classifyFailure({ exitCode: runInfo.exit.code ?? null, errorText: runInfo.exit.error ?? '' });
        changes.push('failure_class');
      }
    }
  }

  // 3. Lightweight 14-day follow-up defect joiner.
  const defects = detectDefects(gitLogLines, { taskId: task.id, pr: next.pr ?? null, closedAt: task.created ?? null });
  return { id: task.id, actuals: next, changed: changes.length > 0, fields: [...new Set(changes)], defects };
}

function writeActualsToFile(file, actuals) {
  const raw = readFileSync(file, 'utf8');
  const parsed = parseTask(raw);
  if (!parsed.fm) return false;
  const fm = { ...parsed.fm, actuals };
  const doc = new Document(fm);
  for (const key of ['origin', 'route', 'unblock', 'actuals']) {
    const node = doc.get(key, true);
    if (node && typeof node === 'object') node.flow = true;
  }
  const text = `---\n${doc.toString({ lineWidth: 0 }).trimEnd()}\n---\n\n${parsed.body.trimEnd()}\n`;
  writeAtomic(file, text, { tempPrefix: 'orbit-write-' });
  return true;
}

/** Reconcile the last N agent-executed closes (the telemetry window's order) or explicit ids in a backlog. */
export function reconcileBacklog(b, { last = 40, dryRun = false, ids = [], env = process.env, gh = defaultGh, gitLog = defaultGitLog } = {}) {
  const all = ledger(b).all;
  // By default, the sessions in the health scorecard's telemetry window: the newest closes by created, then id.
  const selected = ids.length
    ? all.filter((r) => CLOSED.includes(r.status) && r.actuals?.session && ids.includes(r.id))
    : telemetryCloses(all, last).filter((r) => r.actuals?.session);
  let dispatchRoot = null;
  try { dispatchRoot = dispatchDir({ env, cwd: b.root }); } catch { /* not in git */ }
  const gitLogLines = gitLog ? gitLog(b.root, null) : [];

  // Index earlier tasks sharing the same (harness, session) for monotonic delta / shared-session attribution.
  const results = [];
  for (const task of selected) {
    const previousSameSession = all
      .filter((t) => t.id !== task.id && t.actuals?.session === task.actuals.session && t.actuals?.harness === task.actuals.harness)
      .map((t) => t.actuals);
    const res = reconcileTask(task, { main: b.root, env, gh, gitLogLines, previousSameSession, dispatchRoot });
    let written = false;
    if (res.changed && !dryRun) {
      const candidate = [join(b.dir, `${task.id.toLowerCase()}.md`), join(b.dir, ARCHIVE, `${task.id.toLowerCase()}.md`)].find(existsSync);
      if (candidate) written = writeActualsToFile(candidate, res.actuals);
    }
    results.push({ ...res, written });
  }
  return { reconciled: results.filter((r) => r.changed).length, scanned: selected.length, dry_run: dryRun, tasks: results };
}

/** Best-effort post-exit reconciliation invoked by ops/drain.mjs when a drain finishes.
 * Defaults to dryRun: true so unattended drains never dirty the tracked main checkout. */
export function reconcileDrain(main, attempts = [], { dryRun = true, env = process.env, gh = defaultGh, gitLog = defaultGitLog } = {}) {
  const ids = [...new Set(attempts.map((a) => a.task).filter(Boolean))];
  if (!ids.length) return { reconciled: 0, scanned: 0, dry_run: dryRun, tasks: [] };
  const b = backlogOf(main, env);
  return reconcileBacklog(b, { ids, dryRun, env, gh, gitLog });
}

export function reconcileText(report) {
  const lines = [`reconcile: scanned ${report.scanned}, updated ${report.reconciled}${report.dry_run ? ' (dry-run)' : ''}`];
  for (const t of report.tasks) {
    if (!t.changed && !t.defects.length) continue;
    const parts = [t.changed ? `fields: ${t.fields.join(', ')}` : null, t.defects.length ? `defects: ${t.defects.map((d) => d.sha).join(', ')}` : null].filter(Boolean);
    lines.push(`  ${t.id}  ${parts.join(' · ')}`);
  }
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values: o, positionals } = parseArgs({
      args: process.argv.slice(2), allowPositionals: true,
      options: { last: { type: 'string' }, 'dry-run': { type: 'boolean' }, json: { type: 'boolean' } },
    });
    const last = o.last == null ? 40 : Number(o.last);
    if (!Number.isInteger(last) || last < 1) throw new Error('--last must be a positive integer');
    const report = reconcileBacklog(backlogOf(), { last, dryRun: Boolean(o['dry-run']), ids: positionals.map((x) => x.toUpperCase()) });
    process.stdout.write(`${o.json ? JSON.stringify(report, null, 2) : reconcileText(report)}\n`);
  } catch (e) {
    process.stderr.write(`reconcile: ${e.message}\n`);
    process.exitCode = 1;
  }
}
