// Independent completion checks: a worker's exit code or final prose cannot authorize model escalation.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { newestRuns } from '../status.mjs';
import { activePass, pendingCriterion, reproducerDigest, stillPending } from '../../plugin/lib/bugbash-reproducer.mjs';

const PENDING_CHECK_STATES = new Set(['PENDING', 'EXPECTED', 'QUEUED', 'IN_PROGRESS', 'WAITING', 'REQUESTED']);
const INFRA_CONCLUSIONS = new Set(['TIMED_OUT', 'STARTUP_FAILURE', 'ACTION_REQUIRED', 'STALE', 'ERROR']);

const checkName = c => String(c?.name ?? c?.context ?? '').trim();
const checkConclusion = c => String(c?.conclusion || c?.state || '').toUpperCase();
const isPendingCheck = c => {
  const status = c?.status ? String(c.status).toUpperCase() : null;
  const state = c?.state ? String(c.state).toUpperCase() : null;
  if (!status && !state) return true;
  if (status && status !== 'COMPLETED') return true;
  if (state && PENDING_CHECK_STATES.has(state)) return true;
  return false;
};
const checkSummary = c => ({
  name: checkName(c) || null,
  conclusion: checkConclusion(c) || null,
  ...(typeof c?.detailsUrl === 'string' && c.detailsUrl ? { detailsUrl: c.detailsUrl } : {}),
});

/**
 * Inspect the branch's pull request checks bound to its recorded PR URL, OPEN state, local HEAD commit, and newest
 * workflow runs (lib/status.mjs newestRuns). Fails closed (pending_ci: null) on gh/git errors, PR URL mismatch, or
 * stale headRefOid; CLOSED/MERGED returns terminal_pr: true so closed work never authorizes a repair worker; only a
 * completed ci-ok FAILURE alongside at least one non-verdict check job concluding FAILURE (with zero infrastructure
 * conclusions) classifies ci_failed: true.
 */
export function inspectPullRequestCi({ dir, previousPr = null, env = process.env, execute = spawnSync }) {
  const unknown = (extra = {}) => ({
    state: null, pr: previousPr ?? null, number: null, headRefOid: null,
    pending_ci: null, terminal_pr: false, ci_failed: false, failed_checks: [], infra_checks: [], ...extra,
  });
  const pr = execute('gh', ['pr', 'view', '--json', 'number,state,headRefOid,statusCheckRollup,url'], {
    cwd: dir, env, encoding: 'utf8', timeout: 5000, maxBuffer: 512 * 1024,
  });
  if (pr.error || pr.status !== 0) return unknown();
  let p;
  try { p = JSON.parse(pr.stdout); } catch { return unknown(); }
  if (!p || typeof p !== 'object') return unknown();
  const state = typeof p.state === 'string' ? p.state.toUpperCase() : null;
  const url = typeof p.url === 'string' && p.url ? p.url : null;
  const number = Number.isInteger(p.number) ? p.number : null;
  const headRefOid = typeof p.headRefOid === 'string' && p.headRefOid ? p.headRefOid : null;
  if (previousPr && url !== previousPr) return unknown({ state, pr: url, number, headRefOid });
  if (state === 'CLOSED' || state === 'MERGED') {
    return {
      state, pr: url ?? previousPr ?? null, number, headRefOid,
      pending_ci: false, terminal_pr: true, ci_failed: false, failed_checks: [], infra_checks: [],
    };
  }
  if (state !== 'OPEN') return unknown({ state, pr: url, number, headRefOid });
  const head = execute('git', ['rev-parse', 'HEAD'], { cwd: dir, env, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 });
  const localHeadSha = !head.error && head.status === 0 ? String(head.stdout ?? '').trim() : '';
  if (!localHeadSha || !headRefOid || headRefOid !== localHeadSha) return unknown({ state, pr: url, number, headRefOid });
  if (!Array.isArray(p.statusCheckRollup) || !p.statusCheckRollup.length) {
    return { state, pr: url, number, headRefOid, pending_ci: true, terminal_pr: false, ci_failed: false, failed_checks: [], infra_checks: [] };
  }
  const newest = newestRuns(p.statusCheckRollup);
  if (!newest.length || newest.some(isPendingCheck)) {
    return { state, pr: url, number, headRefOid, pending_ci: true, terminal_pr: false, ci_failed: false, failed_checks: [], infra_checks: [] };
  }
  const verdictChecks = newest.filter(c => checkName(c) === 'ci-ok');
  const jobChecks = newest.filter(c => checkName(c) && checkName(c) !== 'ci-ok');
  const hardInfra = newest.filter(c => INFRA_CONCLUSIONS.has(checkConclusion(c)));
  const cancelled = newest.filter(c => checkConclusion(c) === 'CANCELLED');
  // Wait for ci-ok to appear before settling pending_ci unless an infrastructure or cancelled conclusion already stopped the run.
  if (!verdictChecks.length && !hardInfra.length && !cancelled.length) {
    return { state, pr: url, number, headRefOid, pending_ci: true, terminal_pr: false, ci_failed: false, failed_checks: [], infra_checks: [] };
  }
  const failedJobs = jobChecks.filter(c => checkConclusion(c) === 'FAILURE');
  const ciOkFailed = verdictChecks.some(c => checkConclusion(c) === 'FAILURE')
    && verdictChecks.every(c => !INFRA_CONCLUSIONS.has(checkConclusion(c)) && checkConclusion(c) !== 'CANCELLED');
  const ci_failed = ciOkFailed && failedJobs.length > 0 && hardInfra.length === 0;
  const infra_checks = ci_failed ? [] : [...hardInfra, ...cancelled].map(checkSummary);
  return {
    state, pr: url, number, headRefOid, pending_ci: false, terminal_pr: false, ci_failed,
    failed_checks: failedJobs.map(checkSummary), infra_checks,
  };
}
const checkFiles = command => typeof command === 'string' && /^node --test(?: tests\/[A-Za-z0-9_./-]+\.test\.mjs)+$/.test(command)
  && !command.includes('..') ? command.split(' ').slice(2) : [];
const readIn = dir => path => { try { return readFileSync(join(dir, path), 'utf8'); } catch { return null; } };
/**
 * Freeze each criterion's check: the digest of the test files it runs, so a worker that edits its own check is not
 * trusted. A bugbash pending-reproducer criterion (plugin/lib/bugbash-reproducer.mjs) digests its test with the pending
 * marker taken out, plus the reproducer it runs: un-marking keeps the digest, an edited assertion or reproducer does not.
 */
export function freezeAcceptance(acceptance, dir) {
  return acceptance.map(ac => {
    let check_digest = null;
    try {
      const pending = pendingCriterion(ac.check?.command);
      const files = checkFiles(ac.check?.command);
      if (pending) check_digest = reproducerDigest(readIn(dir), pending.test);
      else if (files.length) check_digest = createHash('sha256').update(JSON.stringify(files.map(f => [f, readFileSync(join(dir, f), 'utf8')]))).digest('hex');
    } catch { /* A missing check cannot establish independent failure. */ }
    return { ...ac, check_digest };
  });
}
/**
 * Run a bugbash pending reproducer on the worker's tree: { diagnostic, failure }. An edited test or reproducer is
 * `reproducer-altered` (verified, never an implementation failure to climb from). A test still marked, or un-marked but
 * not actually executed and passing (todo, skipped, failing), is a verified implementation failure.
 */
function pendingCheck(ac, test, { dir, env, execute }) {
  const command = ac.check.command;
  const digest = reproducerDigest(readIn(dir), test);
  if (digest !== ac.check_digest) {
    return { diagnostic: { criterion: ac.id, command, exit: null, output: `the reproducer ${test} or what it runs changed beyond its pending marker` },
      failure: { verified: true, class: 'reproducer-altered', source: 'independent-acceptance-check', criterion: ac.id, test } };
  }
  const r = execute(process.execPath, ['--test', test], { cwd: dir, env, encoding: 'utf8', timeout: 60000, maxBuffer: 1024 * 1024 });
  const output = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  const marked = stillPending(readIn(dir)(test));
  const diagnostic = { criterion: ac.id, command, exit: r.status, pending: marked, output: output.slice(-12000) };
  if (r.error || /EACCES|EPERM|ENOSPC|ENOTFOUND|ECONNREFUSED/.test(output)) return { diagnostic, failure: null };
  if (!marked && activePass(r)) return { diagnostic, failure: null };
  return { diagnostic, failure: { verified: true, class: 'local-code-error', source: marked ? 'pending-reproducer-still-marked' : 'pending-reproducer-not-passing', criterion: ac.id, test } };
}
export function acceptanceSnapshot(context, task, dir = context.main) {
  const path = join(context.main, context.config.backlog?.dir ?? 'backlog', `${task.toLowerCase()}.md`);
  const text = readFileSync(path, 'utf8'), front = /^---\n([\s\S]*?)\n---/.exec(text); // safety-allow: regex extracts frontmatter; no shell execution
  if (!front) throw new Error('acceptance contract unavailable');
  const criteria = parseYaml(front[1])?.acceptance_criteria;
  if (!Array.isArray(criteria) || !criteria.length) throw new Error('acceptance criteria unavailable');
  return freezeAcceptance(criteria.map(({ id, covers, text, check }) => ({ id, covers, text, check })), dir);
}
export function verifyCompletion({ dir, acceptance, env = process.env, execute = spawnSync }) {
  const diagnostics = [];
  let failure = null;
  // Bounded compatibility check, never a local full-suite run or a command supplied by the failing worker.
  for (const ac of acceptance) {
    if (ac.covers === 'suite-green') continue;
    const command = ac.check?.command;
    const pending = ac.check?.expected_exit === 0 && ac.check_digest ? pendingCriterion(command) : null;
    if (pending) {
      const checked = pendingCheck(ac, pending.test, { dir, env, execute });
      diagnostics.push(checked.diagnostic);
      if (checked.failure) { failure = checked.failure; break; }
      continue;
    }
    if (ac.check?.expected_exit !== 0 || typeof command !== 'string'
      || !checkFiles(command).length || !ac.check_digest || freezeAcceptance([ac], dir)[0].check_digest !== ac.check_digest) continue;
    const r = execute(process.execPath, command.split(' ').slice(1), { cwd: dir, env, encoding: 'utf8', timeout: 60000, maxBuffer: 1024 * 1024 });
    const output = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    diagnostics.push({ criterion: ac.id, command, exit: r.status, output: output.slice(-12000) });
    if (!r.error && r.status !== 0 && /ERR_ASSERTION|failureType: ['"]testCodeFailure/.test(output)
      && !/EACCES|EPERM|ENOSPC|ENOTFOUND|ECONNREFUSED/.test(output)) {
      failure = { verified: true, class: 'local-code-error', source: 'independent-acceptance-check', criterion: ac.id };
      break;
    }
  }
  const pr = execute('gh', ['pr', 'view', '--json', 'state,statusCheckRollup,url'], { cwd: dir, env, encoding: 'utf8', timeout: 5000, maxBuffer: 128 * 1024 });
  let pending_ci = null, pullRequest = null;
  if (pr.status === 0) {
    try {
      const p = JSON.parse(pr.stdout); pullRequest = p.url;
      pending_ci = p.state !== 'OPEN' || !Array.isArray(p.statusCheckRollup) || !p.statusCheckRollup.length || p.statusCheckRollup.some(c =>
        c.status ? c.status !== 'COMPLETED' : ['PENDING', 'EXPECTED'].includes(c.state));
    } catch { /* unknown CI holds recovery */ }
  } else if (/no pull requests? found|could not find pull request/i.test(pr.stderr ?? '')) pending_ci = false;
  return { failure, diagnostics, pending_ci, pr: pullRequest };
}
