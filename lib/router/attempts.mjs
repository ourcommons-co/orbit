// One shared allowance for router and drain retries, fenced by artifact and persisted before every launch.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { inspectPullRequestCi, verifyCompletion } from './completion.mjs';
import { profileFor, RECOVERY } from './profiles.mjs';
import { privateRouterDir } from './gates.mjs';
import { gateGaps } from './modes.mjs';
const RECOVERY_CLASSES = ['local-code-error', 'inadequate-approach', 'inadequate-capability'];
const fileOf = (main, artifact) => join(privateRouterDir(main), 'attempts', `${createHash('sha256').update(artifact).digest('hex')}.json`);
export function readAttempts(main, artifact) {
  try {
    const state = JSON.parse(readFileSync(fileOf(main, artifact), 'utf8'));
    if (state.version !== 1 || state.artifact !== artifact || !Array.isArray(state.attempts)) throw new Error('invalid recovery state');
    return state;
  } catch (e) { if (e.code === 'ENOENT') return { version: 1, artifact, attempts: [] }; throw e; }
}
const mutate = (main, artifact, fn) => withLock(`${fileOf(main, artifact)}.lock`, () => {
  const state = readAttempts(main, artifact), result = fn(state);
  writeAtomic(fileOf(main, artifact), `${JSON.stringify(state, null, 2)}\n`); return result;
});
/**
 * Reconcile a stopped attempt whose PR checks were still pending at worker exit against the PR's head-bound newest
 * workflow runs. Fast-paths with zero subprocess calls when the latest attempt is not stopped with pending_ci: true.
 */
export function reconcilePendingAttempt({ main, artifact, dir, env = process.env, execute }) {
  const current = readAttempts(main, artifact), latest = current.attempts.at(-1);
  if (latest?.state !== 'stopped' || latest.pending_ci !== true) return current;
  return mutate(main, artifact, state => {
    const last = state.attempts.at(-1);
    if (last?.state !== 'stopped' || last.pending_ci !== true) return state;
    const ci = inspectPullRequestCi({ dir, previousPr: last.pr ?? null, env, ...(execute ? { execute } : {}) });
    if (ci.terminal_pr) {
      last.pending_ci = false;
      last.terminal_pr = ci.state;
      last.pr = ci.pr ?? last.pr ?? null;
      last.failure = null;
      return state;
    }
    if (ci.pending_ci === false) {
      last.pending_ci = false;
      last.pr = ci.pr ?? last.pr ?? null;
      if (!Array.isArray(last.diagnostics)) last.diagnostics = [];
      if (!last.failure && ci.ci_failed) {
        last.failure = { verified: true, class: 'local-code-error', source: 'remote-ci', head: ci.headRefOid };
        last.diagnostics.push({ source: 'remote-ci', pr: last.pr, number: ci.number, head: ci.headRefOid, failed_checks: ci.failed_checks });
      } else if (!last.failure && ci.infra_checks?.length) {
        last.diagnostics.push({ source: 'remote-ci', kind: 'infrastructure', pr: last.pr, number: ci.number, head: ci.headRefOid, infra_checks: ci.infra_checks });
      }
    }
    return state;
  });
}
export function recoveryDecision(decision, state, activation, { gates = null, now = Date.now() } = {}) {
  const previous = state.attempts.at(-1);
  if (!previous) return decision;
  const hold = detail => ({ ...decision, outcome: 'held', choice: null, reasons: [{ code: 'recovery-held', detail }] });
  if (state.attempts.length >= 2) return hold('two worker attempts used; operator report required');
  if (previous.state !== 'stopped') return hold('predecessor ownership is live or uncertain');
  if (previous.terminal_pr) return hold(`PR is ${previous.terminal_pr}; do not launch a repair on closed or merged work`);
  if (previous.pending_ci !== false) return hold('CI is pending or unknown; do not launch a competing repair');
  if (!previous.failure?.verified || !RECOVERY_CLASSES.includes(previous.failure.class)) return hold('no verified implementation failure; use the infrastructure or requirements recovery path');
  if (activation?.recovery?.max_attempts !== 2) return hold('bounded recovery is not authorized');
  if (gateGaps(gates ?? activation.gates?.[previous.choice.harness], { now, required: ['G5'], surface: previous.choice.harness }).length) return hold('bounded recovery gate is missing, expired or withdrawn');
  const from = profileFor(previous.choice)?.id;
  const allowed = (activation.recovery.mapping[from] ?? []).filter(id => (RECOVERY[from] ?? []).includes(id));
  const chosen = allowed.map(id => (decision.eligible ?? []).find(c => profileFor(c)?.id === id)).find(Boolean);
  if (!chosen) return hold('no configured stronger successor is currently eligible within the original grant');
  const { admission, qualification, authority, reference, ...choice } = chosen;
  return { ...decision, outcome: 'selected', choice, admission, qualification: { id: qualification, authority, reference },
    recovery: { predecessor: previous.id, attempt: 2, reference: activation.reference, authority: 'operator-exception',
      artifact: state.artifact, diagnostics: previous.diagnostics, acceptance: previous.acceptance, usage: previous.usage, pr: previous.pr },
    reasons: [{ code: 'bounded-recovery', detail: `one configured successor after verified failure of ${from}` }], plan: null };
}
/**
 * Bounded 2nd attempt for a drain started with an operator-pinned --profile (ORBIT_ADMISSION_BY=drain): keeps the
 * operator-pinned profile (never cross-vendor), hard-capped at 2 attempts under the same G5 and verified-failure gates.
 */
export function drainPinnedRecoveryDecision(state, activation, { choice, gates = null, now = Date.now() } = {}) {
  const previous = state.attempts.at(-1);
  if (!previous) return { outcome: 'selected', choice, recovery: null, reasons: [] };
  const hold = detail => ({ outcome: 'held', choice: null, recovery: null, reasons: [{ code: 'recovery-held', detail }] });
  if (state.attempts.length >= 2) return hold('two worker attempts used; operator report required');
  if (previous.state !== 'stopped') return hold('predecessor ownership is live or uncertain');
  if (previous.terminal_pr) return hold(`PR is ${previous.terminal_pr}; do not launch a repair on closed or merged work`);
  if (previous.pending_ci !== false) return hold('CI is pending or unknown; do not launch a competing repair');
  if (!previous.failure?.verified || !RECOVERY_CLASSES.includes(previous.failure.class)) return hold('no verified implementation failure; use the infrastructure or requirements recovery path');
  if (activation?.recovery?.max_attempts !== 2) return hold('bounded recovery is not authorized');
  const surface = previous.choice?.harness;
  if (!surface || gateGaps(gates ?? activation.gates?.[surface], { now, required: ['G5'], surface }).length) return hold('bounded recovery gate is missing, expired or withdrawn');
  const from = profileFor(previous.choice)?.id, to = profileFor(choice)?.id;
  if (!from || !to || from !== to) return hold(`drain pinned-profile recovery requires the same pinned profile (${from ?? 'unknown'}, not ${to ?? 'unknown'})`);
  return {
    outcome: 'selected',
    choice,
    recovery: {
      predecessor: previous.id,
      attempt: 2,
      reference: activation.reference,
      authority: 'drain-pinned-profile',
      artifact: state.artifact,
      diagnostics: previous.diagnostics,
      acceptance: previous.acceptance,
      usage: previous.usage,
      pr: previous.pr,
    },
    reasons: [{ code: 'bounded-recovery', detail: `drain pinned-profile continuation on ${to} after verified failure` }],
  };
}
export function beginAttempt({ main, artifact, id, choice, acceptance, branch, pr = null, grant, recovery = null, drainPinned = false }) {
  return mutate(main, artifact, state => {
    const last = state.attempts.at(-1);
    if (state.attempts.some(a => a.id === id) || last?.state === 'launching' || last?.state === 'running') throw new Error('recovery ownership is live or uncertain; no duplicate launch');
    if (state.attempts.length >= 2) throw new Error('two worker attempts used; stop with a concrete report');
    const from = profileFor(last?.choice)?.id, to = profileFor(choice)?.id;
    const allowedSuccessor = Boolean(from && to) && (recovery?.authority === 'drain-pinned-profile'
      ? (drainPinned === true && from === to)
      : (RECOVERY[from] ?? []).includes(to));
    if (last && (last.state !== 'stopped' || last.terminal_pr || last.pending_ci !== false || !last.failure?.verified
      || !RECOVERY_CLASSES.includes(last.failure.class)
      || recovery?.predecessor !== last.id || recovery?.artifact !== artifact || recovery?.attempt !== 2
      || recovery?.reference !== grant || !allowedSuccessor)) {
      throw new Error('recovery requires a stopped predecessor and an authorized stronger successor after verified failure');
    }
    if (last && (last.branch !== branch || JSON.stringify(last.acceptance) !== JSON.stringify(acceptance) || last.grant !== grant)) throw new Error('recovery cannot change artifact, acceptance or grant');
    if (last?.pr && pr && last.pr !== pr) throw new Error('recovery cannot replace the existing PR');
    const attempt = { id, choice, acceptance, branch, pr: last?.pr ?? pr, grant, state: 'launching', at: new Date().toISOString() };
    state.attempts.push(attempt); return attempt;
  });
}
export function completeAttempt({ main, artifact, id, failure = null, diagnostics = [], usage = null, pending_ci = null, pr = null }) {
  return mutate(main, artifact, state => {
    const last = state.attempts.at(-1);
    if (last?.id !== id) throw new Error('stale attempt cannot release artifact ownership');
    if (last.state === 'stopped') return last;
    Object.assign(last, { state: 'stopped', failure, diagnostics, usage, pending_ci, pr, ended_at: new Date().toISOString() });
    return last;
  });
}

/**
 * A start its environment refused before the worker ran (a project-guard refusal at the monitor, BF-MWUB8O0GFVBJ) gives
 * back the attempt it began: it consumed neither of the two worker attempts and is no failure to escalate from. Only the
 * last attempt, and only while it has not stopped, is withdrawn; anything else is left as it is.
 */
export function withdrawAttempt({ main, artifact, id }) {
  return mutate(main, artifact, state => {
    const last = state.attempts.at(-1);
    if (last?.id !== id || last.state === 'stopped') return false;
    state.attempts.pop();
    return true;
  });
}

/** Called by the BATCH monitor only after its native process group has stopped, never by agent-usage. */
export function completeBatchAttempt(dir, session, { outcome, usage = null, paid_usd = null }, { env = process.env } = {}) {
  let launch;
  try { launch = JSON.parse(readFileSync(join(dir, `launch-${session}.json`), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return; throw e; }
  if (!launch.recovery) return;
  const verified = verifyCompletion({ dir: launch.recovery.dir, acceptance: launch.recovery.acceptance, env });
  if (outcome !== 'exited-successfully') verified.failure = null;
  return completeAttempt({ ...launch.recovery, ...verified, usage: { tokens: usage, paid_usd } });
}
