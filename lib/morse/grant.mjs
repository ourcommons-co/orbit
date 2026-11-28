// grant.mjs: the operator's delegation to Morse, checked by host code at every action (docs/MORSE.md, "Grant"). The
// reasoning turn never sees a grant as permission: it proposes, and `authorize` decides whether the proposal may apply.
// By default the project-lead grant covers the whole eligible backlog; blocked, deferred and operator-owned tasks, tasks the
// grant excludes, failures and permission requests stay out of it whatever it says. Spec: tests/morse-grant.test.mjs.
import { randomUUID } from 'node:crypto';
import { ACTION_CLASSES, CONTRACT_VERSION, validateGrant } from './contracts.mjs';

/** The default limits of a project-lead grant: one reasoning turn at a time, bounded per hour and per question. */
export const DEFAULT_LIMITS = Object.freeze({ workers: 2, reasoning_turns_per_hour: 20, reasoning_attempts: 2, usd_per_day: 10 });

/** Which action class answers a question of each class. */
export const ACTION_FOR = Object.freeze({ clarification: 'answer-clarification', decision: 'answer-decision', scope: 'revise-scope', ownership: 'ownership-coordination' });

/**
 * The standing project-lead grant: answer, reprioritise and revise scope within the objective, and launch replacements;
 * `transfer` only when asked for, since transfers need qualified writer-stop evidence. Returns a validated grant.
 */
export function projectLeadGrant({ project, objective = 'Lead the eligible backlog of this project', excluded = [], only, transfer = false, limits = {}, validUntil = null, revision = 1, now = new Date() }) {
  const allowed = ACTION_CLASSES.filter((a) => transfer || a !== 'transfer');
  const grant = { v: CONTRACT_VERSION, id: `grant-${randomUUID()}`, revision, project, objective, allowed, excluded, limits: { ...DEFAULT_LIMITS, ...limits },
    scope_editing: true, delegated_classes: ['clarification', 'decision', 'scope', 'ownership', 'information'], valid_until: validUntil, granted: now.toISOString(), by: 'operator' };
  if (only !== undefined) grant.only = only;
  const checked = validateGrant(grant);
  if (!checked.ok) throw new Error(`grant: ${checked.errors.join('; ')}`);
  return grant;
}

/** Why the grant in `state` cannot be relied on now, or null. */
export function grantProblem(state, { now = Date.now() } = {}) {
  const g = state.grant;
  if (!g) return 'no grant: the operator has not delegated anything to Morse (orbit morse grant project-lead)';
  if (g.revoked) return `the grant was revoked at ${g.revoked.at}: ${g.revoked.reason}`;
  if (g.valid_until && Date.parse(g.valid_until) <= now) return `the grant expired at ${g.valid_until}`;
  return null;
}

/**
 * Whether Morse may take `action` on a question or task: { ok, reason }. Checks, in order: a live grant, the revision
 * the proposal relied on, the action class, the question class, and the task's exclusion and eligibility.
 * `task` is the backlog row ({ id, status, owner? }) or null for a question with no task.
 */
export function authorize(state, { action, questionClass = null, task = null, grantRevision = undefined, now = Date.now() }) {
  const problem = grantProblem(state, { now });
  if (problem) return { ok: false, reason: problem };
  const g = state.grant;
  if (grantRevision !== undefined && grantRevision !== null && grantRevision !== g.revision) return { ok: false, reason: `the proposal relied on grant revision ${grantRevision}; the grant is at ${g.revision}` };
  if (!g.allowed.includes(action)) return { ok: false, reason: `the grant does not allow ${action}` };
  if (questionClass && !g.delegated_classes.includes(questionClass)) return { ok: false, reason: `${questionClass} questions are the operator's` };
  if (action === 'revise-scope' && !g.scope_editing) return { ok: false, reason: 'the grant gives no scope-editing authority' };
  if (task && g.excluded.includes(task.id)) return { ok: false, reason: `${task.id} is excluded from the grant` };
  if (action === 'launch' && g.only?.length && !g.only.includes(task?.id)) {
    return { ok: false, reason: `${task?.id ?? 'An unknown task'} is not among the tasks the grant names (--only: ${g.only.join(', ')})` };
  }
  if (task && ['launch', 'reprioritize', 'revise-scope'].includes(action)) {
    if (['BLOCKED', 'DEFERRED', 'DONE', 'WONTFIX'].includes(task.status)) return { ok: false, reason: `${task.id} is ${task.status}: the grant never unblocks it` };
    if (task.route || task.stream === 'needs_operator') return { ok: false, reason: `${task.id} is routed to the operator's: ${task.route?.detail ?? 'needs_operator'}` };
  }
  return { ok: true, reason: null };
}

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** The reasoning turns started in the rolling hour, and the grant's hourly limit: { used, limit }. */
export function turnsThisHour(state, { now = Date.now() } = {}) {
  const limits = state.grant?.limits ?? DEFAULT_LIMITS;
  return { used: state.usage.filter((u) => now - Date.parse(u.at) < HOUR).reduce((n, u) => n + u.turns, 0), limit: limits.reasoning_turns_per_hour };
}

/** Whether one more reasoning turn fits the grant's rolling budget: { ok, reason }. */
export function budgetAllows(state, { now = Date.now() } = {}) {
  const limits = state.grant?.limits ?? DEFAULT_LIMITS;
  const lastHour = turnsThisHour(state, { now }).used;
  if (lastHour >= limits.reasoning_turns_per_hour) return { ok: false, reason: `${lastHour} reasoning turns in the last hour: the limit is ${limits.reasoning_turns_per_hour}` };
  if (Number.isFinite(limits.usd_per_day) && state.usage.some(u => now - Date.parse(u.at) < DAY && u.usd == null)) return { ok: false, reason: 'Reasoning cost is unknown in the last day; the dollar limit cannot be confirmed. You can still answer questions.' };
  const usd = state.usage.filter((u) => now - Date.parse(u.at) < DAY).reduce((n, u) => n + (u.usd ?? 0), 0);
  if (Number.isFinite(limits.usd_per_day) && usd >= limits.usd_per_day) return { ok: false, reason: `$${usd.toFixed(2)} of reasoning in the last day: the limit is $${limits.usd_per_day}` };
  return { ok: true, reason: null };
}
