// One shared allowance for router and drain retries, fenced by artifact and persisted before every launch: two worker
// attempts, or, for a member of a bugbash initiative under the operator's current bugbash exception, the policy's
// ladder of rungs up to its maxAttempts (docs/BUGBASH.md, "Bash"; docs/ROUTER.md, "Bounded recovery").
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { BUGBASH_LADDER, readConfig } from '../../plugin/lib/config.mjs';
import { OPEN, TASK_FILE, parseTask } from '../backlog-source.mjs';
import { inspectPullRequestCi, verifyCompletion } from './completion.mjs';
import { profileById, profileFor, RECOVERY, RETIRED_PROFILES } from './profiles.mjs';
import { privateRouterDir } from './gates.mjs';
import { gateGaps } from './modes.mjs';
import { bugbashException } from './grants.mjs';
import { budgetSummary } from './budget.mjs';
import { pendingCriterion } from '../../plugin/lib/bugbash-reproducer.mjs';
/** The verified failure classes a successor may continue from. Anything else stops: infrastructure, requirements, a challenge. */
export const RECOVERY_CLASSES = Object.freeze(['local-code-error', 'inadequate-approach', 'inadequate-capability']);
/** Failure classes that stop a bugbash climb and go to the operator: the reproducer itself is in question. */
export const REPRODUCER_STOPS = Object.freeze(['reproducer-challenged', 'reproducer-altered']);
/** A worker challenges its reproducer with `orbit dispatch record`, its next_action starting with this, then its evidence. */
export const CHALLENGE_PREFIX = 'reproducer-challenged:';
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
// ── the bugbash ladder ──

const money = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const plainList = (v) => Array.isArray(v) ? v : [];

/**
 * The bugbash policy of the open initiative `task` is a member of (its `depends_on`), from the main checkout's backlog:
 * `{ initiative, policy }`, `{ initiative, error }` when the policy cannot be used, or null when `task` belongs to no
 * bugbash initiative. A policy without its own ladder takes the project's `bugbash.ladder` (plugin/lib/config.mjs).
 */
export function bugbashPolicy(main, task, { config } = {}) {
  try { config ??= readConfig(main); } catch { config = null; }
  const dir = join(main, config?.backlog?.dir ?? 'backlog'), id = String(task ?? '').toUpperCase();
  let names;
  try { names = readdirSync(dir).filter(n => TASK_FILE.test(n)); } catch { return null; }
  const found = [];
  for (const name of names) {
    let text;
    try { text = readFileSync(join(dir, name), 'utf8'); } catch { continue; }
    if (!text.includes('bugbash:')) continue;
    const { fm } = parseTask(text);
    if (!fm?.bugbash || typeof fm.bugbash !== 'object' || !OPEN.includes(fm.status ?? 'TODO')) continue;
    if (!plainList(fm.depends_on).some(d => String(d).toUpperCase() === id)) continue;
    found.push({ initiative: String(fm.id ?? '').toUpperCase(), block: fm.bugbash });
  }
  if (!found.length) return null;
  if (found.length > 1) return { initiative: found.map(f => f.initiative).join(', '), error: `${id} is a member of ${found.length} bugbash initiatives; a ladder needs exactly one` };
  const [{ initiative, block }] = found, raw = block.policy ?? {};
  // Only a bug with a committed failing reproducer climbs: an RS member, or a re-triaged BF whose criteria do not name
  // its pending reproducer, keeps the two-attempt allowance (docs/research/bugbash-method.md: an RS never climbs).
  let member = null;
  try { member = parseTask(readFileSync(join(dir, `${id.toLowerCase()}.md`), 'utf8')).fm; } catch { member = null; }
  const reproducer = plainList(member?.acceptance_criteria).map(ac => pendingCriterion(ac?.check?.command)?.test).find(Boolean) ?? null;
  const ladder = Array.isArray(raw.ladder) ? raw.ladder : [...(config?.bugbash?.ladder ?? BUGBASH_LADDER)];
  const bad = ladder.filter(p => typeof p !== 'string' || !profileById(p) || RETIRED_PROFILES.includes(p));
  const policy = { maxAttempts: raw.maxAttempts, ladder, rungReserveUsd: raw.rungReserveUsd ?? {}, budgetUsdPerBug: raw.budgetUsdPerBug, budgetUsdPerBash: raw.budgetUsdPerBash,
    exceptionExpires: raw.exceptionExpires ?? null, reproducer };
  const error = !reproducer ? `${id} has no pending-reproducer criterion (node --test <test> && ! grep -q bugbash-pending <test>): without a failing reproducer to gate each rung it keeps the two-attempt allowance`
    : !ladder.length || bad.length || new Set(ladder).size !== ladder.length ? `the bugbash ladder names no current, distinct Router profiles (${bad.join(', ') || 'empty or repeated'})`
    : !(Number.isInteger(policy.maxAttempts) && policy.maxAttempts >= 1 && policy.maxAttempts <= ladder.length) ? `the bugbash policy's maxAttempts ${policy.maxAttempts} is not 1 to ${ladder.length}`
      : !ladder.every(r => money(policy.rungReserveUsd[r]) && policy.rungReserveUsd[r] > 0) ? 'the bugbash policy reserves no positive rungReserveUsd for every rung'
        : !(money(policy.budgetUsdPerBug) && money(policy.budgetUsdPerBash)) ? 'the bugbash policy names no per-bug and per-bash budget' : null;
  return error ? { initiative, error, policy } : { initiative, policy };
}

/** A string or Date as epoch ms; NaN when it reads as no time. */
const epoch = v => (v instanceof Date ? v.getTime() : Date.parse(v));

/** What one attempt cost: its paid amount, else its reported list-price cost; null when neither is known. Never zero by default. */
export function attemptCost(a) {
  if (money(a?.usage?.paid_usd)) return a.usage.paid_usd;
  if (money(a?.usage?.cost_usd)) return a.usage.cost_usd;
  return null;
}

/** Every attempt of every member of `initiative`, from the main checkout's attempt store: the bash's spend. */
export function bashAttempts(main, initiative) {
  const dir = join(privateRouterDir(main), 'attempts'), out = [];
  let names = [];
  try { names = readdirSync(dir).filter(n => n.endsWith('.json')); } catch { return out; }
  for (const n of names) {
    try {
      const state = JSON.parse(readFileSync(join(dir, n), 'utf8'));
      for (const a of plainList(state.attempts)) if (a?.bugbash?.initiative === initiative) out.push({ ...a, artifact: state.artifact });
    } catch { /* an unreadable state counts nothing it cannot show */ }
  }
  return out;
}

/**
 * Whether the next rung, `next`, fits the policy's budgets: `{ ok, code, detail, reserve, bug_spent, bug_left_usd,
 * bash_spent, bash_left_usd }`. Each rung reserves its `rungReserveUsd`. A rung of this bug whose cost is unknown holds
 * the next one (`cost-unknown-budget-hold`) rather than counting as $0; in the bash's total an unknown rung counts at its
 * reserve, and a rung still running holds its reserve in both. A paid next rung must also fit the machine ledger's
 * remaining paid allowance (`machine`, budgetSummary).
 */
export function rungBudget({ policy, attempts = [], bash = [], next, machine = null }) {
  const reserve = policy.rungReserveUsd?.[next];
  const stopped = attempts.filter(a => a.state === 'stopped');
  // A rung still launching or running holds its reserve, so two bugs cannot both spend the bash's last reserve.
  const held = a => (a.state === 'stopped' ? attemptCost(a) ?? policy.rungReserveUsd?.[a.profile] ?? 0 : policy.rungReserveUsd?.[a.profile] ?? 0);
  const bugSpent = attempts.reduce((n, a) => n + (a.state === 'stopped' ? attemptCost(a) ?? 0 : held(a)), 0);
  const bashSpent = bash.reduce((n, a) => n + held(a), 0);
  const view = { reserve: reserve ?? null, bug_spent: bugSpent, bug_left_usd: policy.budgetUsdPerBug - bugSpent, bash_spent: bashSpent, bash_left_usd: policy.budgetUsdPerBash - bashSpent };
  const stop = (code, detail) => ({ ok: false, code, detail, ...view });
  if (!money(reserve) || reserve <= 0) return stop('budget-exhausted', `the policy reserves nothing for rung ${next}`);
  const unknown = stopped.find(a => attemptCost(a) === null);
  if (unknown) return stop('cost-unknown-budget-hold', `rung ${unknown.rung ?? '?'} (${unknown.profile ?? profileFor(unknown.choice)?.id ?? 'unknown profile'}) reported no cost and Orbit has no rate to price its tokens: the next rung is held rather than counting that spend as $0`);
  if (bugSpent + reserve > policy.budgetUsdPerBug) return stop('budget-exhausted', `this bug has spent $${bugSpent.toFixed(2)} of its $${policy.budgetUsdPerBug}: rung ${next}'s $${reserve} reserve does not fit`);
  if (bashSpent + reserve > policy.budgetUsdPerBash) return stop('budget-exhausted', `the bash has spent $${bashSpent.toFixed(2)} of its $${policy.budgetUsdPerBash}: rung ${next}'s $${reserve} reserve does not fit`);
  if (profileById(next)?.paid && machine && reserve > machine.remaining_usd) return stop('budget-exhausted', `rung ${next} is paid and its $${reserve} reserve exceeds the machine's $${machine.remaining_usd} paid allowance left`);
  return { ok: true, code: null, detail: null, ...view };
}

/**
 * The bugbash ladder for `task` as it stands `now`, re-read at every rung: null when `task` belongs to no bugbash
 * initiative (nothing changes). Otherwise `{ initiative, policy, in_force, cap, ladder, exception, expires_at,
 * reasons, rung, next, budget }`: in force only with a usable policy and a current exception for that initiative whose
 * ladder is the policy's. Then `cap` is the lower of the two maxAttempts; otherwise it is two, as for every drain.
 * `state` is the artifact's attempts (readAttempts); `next` is the profile the next attempt runs on (`pinned`, a drain's
 * --profile, when given), `budget` its fit.
 */
export function bugbashContext({ main, task, state = null, now = Date.now(), env = process.env, config, pinned = null, drain = env.ORBIT_DRAIN_ID ?? null } = {}) {
  const found = bugbashPolicy(main, task, { config });
  if (!found) return null;
  const attempts = state?.attempts ?? [], used = attempts.length;
  const lastRung = Math.max(0, ...attempts.map(a => (Number.isInteger(a.rung) ? a.rung : 0)));
  const base = { initiative: found.initiative, policy: found.policy ?? null, in_force: false, cap: 2, ladder: found.policy?.ladder ?? [], exception: null,
    expires_at: null, reasons: [], rung: lastRung, next: null, budget: null, budgetFor: () => null };
  if (found.error) return { ...base, reasons: [found.error] };
  // The ladder is the operator's exception for this initiative's own drain: a standalone dispatch of a member, or another
  // drain that holds it, keeps the two-attempt allowance (drain ids are the initiative's id in lower case, ops/drain.mjs).
  if (String(drain ?? '').toLowerCase() !== found.initiative.toLowerCase()) {
    return { ...base, reasons: [`the bugbash ladder runs only in its initiative's own drain (orbit drain ${found.initiative}); this launch is ${drain ? `drain ${drain}'s` : 'not a drain\'s'}`] };
  }
  const ex = bugbashException(main, found.initiative, { now });
  if (!ex.in_force) return { ...base, exception: ex.record?.id ?? null, reasons: [ex.reason] };
  if (JSON.stringify(ex.record.ladder) !== JSON.stringify(found.policy.ladder)) {
    return { ...base, exception: ex.record.id, reasons: [`bugbash exception ${ex.record.id} covers the ladder ${ex.record.ladder.join(' > ')}, not the policy's ${found.policy.ladder.join(' > ')}`] };
  }
  // The earlier of the approved policy's exceptionExpires and the recorded exception's expiry ends it.
  if (found.policy.exceptionExpires != null && !(epoch(found.policy.exceptionExpires) > now)) {
    return { ...base, exception: ex.record.id, reasons: [`the bugbash policy's exceptionExpires (${found.policy.exceptionExpires}) has passed`] };
  }
  // An explicit --profile pin keeps precedence over the ladder: its next attempt runs, and reserves, on the pin.
  const cap = Math.min(found.policy.maxAttempts, ex.record.maxAttempts), next = used < cap ? pinned ?? found.policy.ladder[lastRung] ?? null : null;
  let machine = null;
  try { machine = budgetSummary({ env, now }); } catch { machine = { remaining_usd: 0 }; }
  const bash = bashAttempts(main, found.initiative);
  const budgetFor = id => rungBudget({ policy: found.policy, attempts, bash: bash.filter(a => a.artifact !== state?.artifact), next: id, machine });
  return { ...base, in_force: true, cap, exception: ex.record.id, expires_at: ex.record.expires_at, reference: ex.record.reference, next, budget: next ? budgetFor(next) : null, budgetFor };
}

/**
 * The rung the next attempt of a bugbash ladder runs on: the first rung above the last one run whose profile the Router
 * finds eligible now (`eligible(id)`), skipping the rest without spending an attempt (docs/research/bugbash-method.md,
 * "Ineligibility"). `{ rung, id, skipped }`, or `{ rung: null, skipped }` when no rung above is eligible.
 */
export function nextRung(ladder, state, eligible) {
  const last = Math.max(0, ...plainList(state?.attempts).map(a => (Number.isInteger(a.rung) ? a.rung : 0)));
  const skipped = [];
  for (let i = last; i < ladder.ladder.length; i += 1) {
    if (eligible(ladder.ladder[i])) return { rung: i + 1, id: ladder.ladder[i], skipped };
    skipped.push(ladder.ladder[i]);
  }
  return { rung: null, id: null, skipped };
}

/** Each earlier rung of an artifact, for a successor's brief, the drain's failure packet and the per-rung report. */
export function rungsOf(state) {
  return plainList(state?.attempts).map((a, i) => ({ rung: a.rung ?? i + 1, profile: a.profile ?? profileFor(a.choice)?.id ?? null, id: a.id, state: a.state,
    failure: a.failure ? { class: a.failure.class, verified: a.failure.verified === true, source: a.failure.source ?? null, ...(a.failure.evidence ? { evidence: a.failure.evidence } : {}) } : null,
    pr: a.pr ?? null, branch: a.branch ?? null, cost_usd: attemptCost(a), diagnostics: a.diagnostics ?? [] }));
}

/** The note a successor's brief carries: unchanged for the shared allowance, its rung and every earlier rung under a bugbash ladder. */
export function recoveryNote({ attempt = 2, cap = 2, bugbash = false, diagnostics = [] } = {}) {
  const lead = 'Bounded recovery: the predecessor has stopped. Continue the existing branch and PR. Preserve its changes.';
  if (!bugbash) return `\n\n${lead} This is the final worker attempt.\n${JSON.stringify(diagnostics)}`;
  return `\n\n${lead} Bugbash rung ${attempt} of ${cap}: ${attempt >= cap ? 'this is the top rung; if it fails the task goes to the operator with every rung listed.' : 'if this rung fails with a verified failure, the next rung continues from here.'} The pending reproducer is the verifier: remove its todo marker once it passes and never edit it; if it is wrong, stop and challenge it (orbit dispatch record with next_action "${CHALLENGE_PREFIX} <evidence>"). Earlier rungs:\n${JSON.stringify(diagnostics)}`;
}

/**
 * Why the next attempt may not start, or null: the stops every recovery shares, then the bugbash ladder's own. `cap` is
 * the allowance (two, or the ladder's); `ladder` the in-force bugbash context, or null.
 */
function recoveryStop(state, activation, { gates, now, ladder }) {
  const previous = state.attempts.at(-1), cap = ladder?.cap ?? 2;
  if (state.attempts.length >= cap) return ladder
    ? { detail: `bugbash ladder exhausted: ${state.attempts.length} of ${cap} rungs failed (${rungsOf(state).map(r => r.profile).join(' > ')}); route to the operator with the failure packet`, stop: 'bugbash-exhausted' }
    : { detail: 'two worker attempts used; operator report required' };
  if (previous.state !== 'stopped') return { detail: 'predecessor ownership is live or uncertain' };
  if (previous.terminal_pr) return { detail: `PR is ${previous.terminal_pr}; do not launch a repair on closed or merged work` };
  if (previous.pending_ci !== false) return { detail: 'CI is pending or unknown; do not launch a competing repair' };
  if (REPRODUCER_STOPS.includes(previous.failure?.class)) return { detail: `${previous.failure.class}: the reproducer is in question, so the climb stops and the task goes to the operator`, stop: previous.failure.class };
  if (!previous.failure?.verified || !RECOVERY_CLASSES.includes(previous.failure.class)) return { detail: 'no verified implementation failure; use the infrastructure or requirements recovery path' };
  if (activation?.recovery?.max_attempts !== 2) return { detail: 'bounded recovery is not authorized' };
  const surface = previous.choice?.harness;
  if (!surface || gateGaps(gates ?? activation.gates?.[surface], { now, required: ['G5'], surface }).length) return { detail: 'bounded recovery gate is missing, expired or withdrawn' };
  return null;
}
const heldReason = (stop) => ({ code: 'recovery-held', detail: stop.detail, ...(stop.stop ? { stop: stop.stop } : {}) });
const pick = (decision, id) => (decision.eligible ?? []).find(c => profileFor(c)?.id === id);
const ladderOf = (bugbash) => (bugbash?.in_force ? bugbash : null);
const rungDetail = (ladder, n, id) => `rung ${n} of ${ladder.cap}: ${id} (bugbash exception ${ladder.exception} for ${ladder.initiative}: excepted, not passed)`;

export function recoveryDecision(decision, state, activation, { gates = null, now = Date.now(), bugbash = null } = {}) {
  const previous = state.attempts.at(-1), ladder = ladderOf(bugbash);
  const hold = stop => ({ ...decision, outcome: 'held', choice: null, reasons: [heldReason(stop)] });
  // The bugbash ladder's rung for this attempt: the next eligible one, inside the budget; or why the climb stops.
  const climb = () => {
    const { rung, id, skipped } = nextRung(ladder, state, p => Boolean(pick(decision, p)));
    const passed = skipped.length ? `; skipped ${skipped.join(', ')}: not eligible now` : '';
    if (!rung) return { stop: { detail: `bugbash ladder exhausted: no eligible rung above rung ${ladder.rung}${passed}; route to the operator with the failure packet`, stop: 'bugbash-exhausted' } };
    const budget = ladder.budgetFor(id);
    if (budget && !budget.ok) return { stop: { detail: `${budget.code}: ${budget.detail}`, stop: budget.code } };
    const { admission, qualification, authority, reference, ...choice } = pick(decision, id);
    return { rung, id, passed, skipped, choice, admission, qualification: { id: qualification, authority, reference } };
  };
  if (!previous) {
    if (!ladder) return decision;
    // The first attempt runs on the ladder's lowest eligible rung, whatever the Router preferred.
    const c = climb();
    if (c.stop) return hold(c.stop);
    return { ...decision, outcome: 'selected', choice: c.choice, admission: c.admission, qualification: c.qualification,
      bugbash: { initiative: ladder.initiative, exception: ladder.exception, rung: c.rung, cap: ladder.cap, skipped: c.skipped },
      reasons: [...(decision.reasons ?? []), { code: 'bugbash-rung', detail: `${rungDetail(ladder, c.rung, c.id)}${c.passed}` }] };
  }
  const stop = recoveryStop(state, activation, { gates, now, ladder });
  if (stop) return hold(stop);
  const from = profileFor(previous.choice)?.id;
  const recovery = { predecessor: previous.id, attempt: state.attempts.length + 1, reference: activation.reference,
    artifact: state.artifact, acceptance: previous.acceptance, usage: previous.usage, pr: previous.pr };
  if (ladder) {
    // The policy's next eligible rung replaces the single RECOVERY edge: cross-vendor, as the operator ordered the ladder.
    const c = climb();
    if (c.stop) return hold(c.stop);
    return { ...decision, outcome: 'selected', choice: c.choice, admission: c.admission, qualification: c.qualification,
      recovery: { ...recovery, rung: c.rung, cap: ladder.cap, authority: 'bugbash-exception', exception: ladder.exception, initiative: ladder.initiative, skipped: c.skipped, diagnostics: rungsOf(state) },
      reasons: [{ code: 'bugbash-rung', detail: `${rungDetail(ladder, c.rung, c.id)} after verified failure of ${from}${c.passed}` }], plan: null };
  }
  const allowed = (activation.recovery.mapping[from] ?? []).filter(id => (RECOVERY[from] ?? []).includes(id));
  const chosen = allowed.map(id => pick(decision, id)).find(Boolean);
  if (!chosen) return hold({ detail: 'no configured stronger successor is currently eligible within the original grant' });
  const { admission, qualification, authority, reference, ...choice } = chosen;
  return { ...decision, outcome: 'selected', choice, admission, qualification: { id: qualification, authority, reference },
    recovery: { ...recovery, authority: 'operator-exception', diagnostics: previous.diagnostics },
    reasons: [{ code: 'bounded-recovery', detail: `one configured successor after verified failure of ${from}` }], plan: null };
}
/**
 * The next attempt for a drain started with an operator-pinned --profile (ORBIT_ADMISSION_BY=drain): keeps the
 * operator-pinned profile (never cross-vendor: the pin has precedence over a bugbash ladder), under the same G5 and
 * verified-failure gates, capped at two attempts, or at the bugbash ladder's cap while its exception is in force.
 */
export function drainPinnedRecoveryDecision(state, activation, { choice, gates = null, now = Date.now(), bugbash = null } = {}) {
  const previous = state.attempts.at(-1), ladder = ladderOf(bugbash);
  if (!previous) return { outcome: 'selected', choice, recovery: null, reasons: [] };
  const hold = stop => ({ outcome: 'held', choice: null, recovery: null, reasons: [heldReason(stop)] });
  const stop = recoveryStop(state, activation, { gates, now, ladder });
  if (stop) return hold(stop);
  const from = profileFor(previous.choice)?.id, to = profileFor(choice)?.id;
  if (!from || !to || from !== to) return hold({ detail: `drain pinned-profile recovery requires the same pinned profile (${from ?? 'unknown'}, not ${to ?? 'unknown'})` });
  const budget = ladder ? ladder.budgetFor(to) : null;
  if (budget && !budget.ok) return hold({ detail: `${budget.code}: ${budget.detail}`, stop: budget.code });
  const n = state.attempts.length + 1;
  return {
    outcome: 'selected',
    choice,
    recovery: {
      predecessor: previous.id,
      attempt: n,
      reference: activation.reference,
      authority: 'drain-pinned-profile',
      artifact: state.artifact,
      diagnostics: ladder ? rungsOf(state) : previous.diagnostics,
      acceptance: previous.acceptance,
      usage: previous.usage,
      pr: previous.pr,
      ...(ladder ? { rung: n, cap: ladder.cap, exception: ladder.exception, initiative: ladder.initiative } : {}),
    },
    reasons: [{ code: 'bounded-recovery', detail: `drain pinned-profile continuation on ${to} after verified failure${ladder ? `; ${rungDetail(ladder, n, to)}, the pin keeps precedence over the ladder` : ''}` }],
  };
}
/**
 * Record a launch before it starts. `bugbash` is the ladder context re-read just before (bugbashContext): with its
 * exception in force the allowance is its cap, and a successor must be the ladder's rung for its attempt number under
 * that same exception; otherwise two attempts, the second on one configured RECOVERY edge.
 */
export function beginAttempt({ main, artifact, id, choice, acceptance, branch, pr = null, grant, recovery = null, drainPinned = false, bugbash = null, rung = null }) {
  const ladder = ladderOf(bugbash), cap = ladder?.cap ?? 2;
  return mutate(main, artifact, state => {
    const last = state.attempts.at(-1);
    if (state.attempts.some(a => a.id === id) || last?.state === 'launching' || last?.state === 'running') throw new Error('recovery ownership is live or uncertain; no duplicate launch');
    if (state.attempts.length >= cap) throw new Error(ladder ? `bugbash ladder exhausted: ${cap} worker attempts used; route to the operator with the failure packet` : 'two worker attempts used; stop with a concrete report');
    const n = state.attempts.length + 1, from = profileFor(last?.choice)?.id, to = profileFor(choice)?.id;
    // A ladder rung climbs: it is above the last rung run, and its profile is the ladder's at that rung.
    const at = Number.isInteger(recovery?.rung) ? recovery.rung : Number.isInteger(rung) ? rung : null;
    const onLadder = Boolean(ladder) && at !== null && at > (Number.isInteger(last?.rung) ? last.rung : 0) && to === ladder.ladder[at - 1];
    const allowedSuccessor = Boolean(from && to) && (recovery?.authority === 'bugbash-exception'
      ? (onLadder && recovery.exception === ladder.exception)
      : recovery?.authority === 'drain-pinned-profile'
        ? (drainPinned === true && from === to)
        : (n === 2 && (RECOVERY[from] ?? []).includes(to)));
    if (last && (last.state !== 'stopped' || last.terminal_pr || last.pending_ci !== false || !last.failure?.verified
      || !RECOVERY_CLASSES.includes(last.failure.class)
      || recovery?.predecessor !== last.id || recovery?.artifact !== artifact || recovery?.attempt !== n
      || recovery?.reference !== grant || !allowedSuccessor)) {
      throw new Error('recovery requires a stopped predecessor and an authorized stronger successor after verified failure');
    }
    if (last && (last.branch !== branch || JSON.stringify(last.acceptance) !== JSON.stringify(acceptance) || last.grant !== grant)) throw new Error('recovery cannot change artifact, acceptance or grant');
    if (last?.pr && pr && last.pr !== pr) throw new Error('recovery cannot replace the existing PR');
    const attempt = { id, choice, acceptance, branch, pr: last?.pr ?? pr, grant, state: 'launching', at: new Date().toISOString(), profile: to ?? null,
      ...(ladder ? { rung: onLadder ? at : null, bugbash: { initiative: ladder.initiative, exception: ladder.exception } } : {}) };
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

/**
 * Per-rung outcomes over a bash's artifacts (readAttempts states), for the drain report: for each rung, the attempts
 * that ran on it, those that landed (their task landed and it was the task's last attempt), the verified failures
 * eligible to climb from it, the escalations attempted from it (a next rung launched) and the verified rescues (that next
 * rung was the last and the task landed). `landed(task)` says whether a task is DONE. The ladder is an authorized,
 * unproven experiment: these counts are how its rescue rate is measured.
 */
export function rungMetrics(states, { landed = () => false } = {}) {
  const rows = new Map();
  const row = (rung) => rows.get(rung) ?? rows.set(rung, { rung, profiles: [], attempts: 0, landed: 0, eligible_failures: 0, escalations: 0, rescues: 0 }).get(rung);
  for (const state of states) {
    const task = String(state.artifact ?? '').split(':').pop(), done = landed(task), rungs = rungsOf(state);
    rungs.forEach((r, i) => {
      const x = row(r.rung), last = i === rungs.length - 1;
      if (r.profile && !x.profiles.includes(r.profile)) x.profiles.push(r.profile);
      x.attempts += 1;
      if (last && done) x.landed += 1;
      if (r.state === 'stopped' && r.failure?.verified && RECOVERY_CLASSES.includes(r.failure.class)) x.eligible_failures += 1;
      if (!last) { x.escalations += 1; if (i + 1 === rungs.length - 1 && done) x.rescues += 1; }
    });
  }
  return [...rows.values()].sort((a, b) => a.rung - b.rung);
}
