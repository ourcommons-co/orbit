// assignments.mjs: persisted stage assignments over the durable-plan routing extension v1 (docs/ROUTER.md, "Persisted
// assignments"; the design baseline, "Select, revalidate and revise"). `resolveStage` reads a stored plan and decides
// one stage: select when it has no applicable assignment, revalidate a recorded one, or revise it after a material
// requirements change or an operator override. It returns the decision and, when something was chosen, the revise
// input the caller records with `writePlan('revise', ...)`; it never writes, launches or renews a grant. Dispatch,
// restoration and checklist progress alone never reach the predictor: a still-eligible recorded assignment is reused.
import { routingState } from '../durable-plan.mjs';
import { route } from './controller.mjs';
import { resolveLock, meetsLock } from './locks.mjs';
import { candidates, configKey, reason } from './eligibility.mjs';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { readActivation } from './activation.mjs';
import { readStore } from './grants.mjs';
import { validFallback } from './fallback.mjs';
import { POLICY_VERSION, profileFor } from './profiles.mjs';

/** The store records `{ provider, model, effort }`; the Router decides `{ harness, model, effort }`. */
export const toConfig = (requested) => ({ harness: requested.provider, model: requested.model, effort: requested.effort ?? null,
  ...(requested.model_provider ? { provider: requested.model_provider } : {}), ...(requested.profile_id ? { profile: requested.profile_id } : {}) });
export const toProfile = (config) => ({ provider: config.harness, model: config.model, effort: config.effort ?? null,
  ...(config.provider ? { model_provider: config.provider } : {}), ...(config.profile ? { profile_id: config.profile } : {}) });

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The stage's assignment history, oldest first, for one explicit binding (another binding's history is not inherited). */
export function stageHistory(plan, stepId, scope) {
  const r = plan.extensions?.routing;
  return r?.version === 1 ? r.assignments.filter(a => a.step_id === stepId && (!scope || same(a.binding, scope))) : [];
}

/** Read launch authority at the decision boundary, never from a serialized routing context. */
function currentAuthority(plan, ctx) {
  const main = dirname(plan.identity.repository);
  const now = Date.now(); // A serialized eligibility timestamp cannot keep an expired launch grant alive.
  let activation = null;
  try { activation = readActivation(main, { env: ctx.home ? { ...process.env, HOME: ctx.home } : process.env, now }); }
  catch { /* unreadable authority grants nothing */ }
  return {
    permits: config => Boolean(activation?.profiles.includes(profileFor(config)?.id)),
    fallback: (record, request) => {
      let grants;
      try { grants = [...(existsSync(join(main, '.orbit/router/fallbacks.json')) ? readStore(main, 'fallbacks') : []), ...(activation?.grants.fallbacks ?? [])]; }
      catch { return false; }
      const config = toConfig(record.requested);
      return grants.some(g => g.harness === config.harness && g.model === config.model
        && (g.effort ?? null) === config.effort && (!g.provider || g.provider === config.provider)
        && (record.reference === g.id || `operator:${record.reference}` === g.authority)
        && Date.parse(g.valid_until) > now && validFallback(g, request, { ...ctx, now }).valid);
    },
  };
}

/**
 * Resolve one stage. `stage` is `{ stepId, scope, request, refs, fallbacks }`: `scope` the explicit task, run or
 * initiative binding; `request` the Router request for the work (S1's shape); `refs` the acceptance, policy and
 * qualification references and scope text a recorded choice carries; `fallbacks` recorded
 * fallbacks `{ step_id, requested, authorized_by, reference }`. `ctx` is S1's context, plus optional `home`
 * for the current activation store. Policy-backed choices re-read that store; fallback references must match a
 * current fallback grant's id or operator reference. Legacy explicit-caller routing keeps S1's contract.
 *
 * `operation` is `select`, `revalidate` or `revise`; `outcome` is S1's (`selected`, `reused`, `held`, `refused`,
 * `unsupported`, `command`) or `fallback`. `record` is the revise input for a new choice, else null.
 */
export function resolveStage(plan, { stepId, scope, request, refs = {}, fallbacks = [] }, ctx = {}) {
  const step = plan.steps.find(s => s.id === stepId);
  const state = routingState(plan, stepId, scope);
  const history = stageHistory(plan, stepId, scope);
  const latest = history.at(-1) ?? null;
  const result = (outcome, operation, reasons, extra = {}) => ({ step_id: stepId, state, outcome, operation, reasons, assignment: latest, decision: null, record: null, ...extra });

  if (state === 'invalidated') return result('held', 'revalidate', [reason('stage-invalidated', plan.lifecycle === 'retired' ? 'the plan is retired' : `step ${stepId} is deleted or unknown: its references are withheld`)], { assignment: null });
  if (state === 'unsupported') return result('held', 'revalidate', [reason('routing-unsupported', 'the plan carries an unsupported routing extension version; it is preserved, never used')]);

  // A child needs explicit matching requirements before either selecting or reusing a stage assignment.
  if (request?.boundary === 'child' && (request.requirements_ref == null || request.requirements_ref !== step.requirements_ref)) {
    return result('refused', 'select', [reason('own-assignment-required', `the child's requirements ${JSON.stringify(request.requirements_ref)} do not explicitly match stage ${stepId}'s ${JSON.stringify(step.requirements_ref)}`)]);
  }

  // A stored policy reference survives restoration even if the caller omits its policy version.
  // Legacy explicit-caller routes do not use the automatic activation contract.
  const authority = [latest?.policy_ref, refs.policy_ref, request?.policy_version].includes(POLICY_VERSION)
    ? currentAuthority(plan, ctx) : null;
  const decide = (input, fallback = null) => {
    if (authority) {
      const fallbackAuthorized = fallback && authority.fallback(fallback, input);
      const authorized = config => fallback
        ? fallbackAuthorized && configKey(config) === configKey(toConfig(fallback.requested))
        : authority.permits(config);
      const allowed = (ctx.candidates ?? candidates(ctx.roster, ctx.qualifications)).filter(authorized);
      if ((input.binding && !authorized(input.binding)) || !allowed.length) return {
        outcome: 'held', stage: 'authority', choice: null, predictor: { called: false }, receipt: null,
        reasons: [reason('launch-authority-unavailable', 'current launch authority does not cover this stage assignment')],
      };
      return route(input, { ...ctx, candidates: allowed });
    }
    return route(input, ctx);
  };
  const choose = (operation) => {
    const decision = decide(request);
    const chosen = ['selected', 'reused'].includes(decision.outcome) ? decision.choice : null;
    // Every new choice is recorded, even one equal to the last: the old record names a step revision now stale.
    return result(decision.outcome, operation, decision.reasons, { decision, ...(authority && !chosen ? { assignment: null } : {}), record: chosen ? assignmentRecord(decision, step, { stepId, scope, role: request.role, refs }) : null });
  };

  if (state === 'unassigned') return choose('select');
  if (state === 'needs_revision') return choose('revise');   // the step's semantic revision moved: re-decide this stage only

  // needs_revalidation: an operator lock is an override that revises, unless the recorded choice already meets it and
  // is still eligible: a routine pinned continuation (dispatch --provider codex over a codex stage) reuses it with no
  // prediction or write. A recorded choice on another harness, or one the lock's harness no longer admits, revises
  // (BF-MX88YPWDYZNB). Without a lock, revalidate the recorded choice.
  if (request?.locks?.length) {
    const lock = resolveLock(request);
    if (lock.lock && !lock.reasons.length && meetsLock(toConfig(latest.requested), lock.lock)) {
      const { locks: _locks, ...unlocked } = request;
      const kept = decide({ ...unlocked, binding: toConfig(latest.requested) });
      if (kept.outcome === 'reused') return result('reused', 'revalidate', kept.reasons, { decision: kept });
    }
    return choose('revise');
  }
  const decision = decide({ ...request, binding: toConfig(latest.requested) });
  if (decision.outcome === 'reused') return result('reused', 'revalidate', decision.reasons, { decision });
  if (decision.outcome !== 'held') return result(decision.outcome, 'revalidate', decision.reasons, { decision, ...(authority ? { assignment: null } : {}) });
  for (const f of fallbacks.filter(x => x.step_id === stepId && x.authorized_by)) {
    const fallback = decide({ ...request, binding: toConfig(f.requested) }, f);
    if (fallback.outcome === 'reused') {
      return result('fallback', 'revalidate', [...decision.reasons, reason('fallback-authorized', `the recorded fallback ${configKey(toConfig(f.requested))}, authorized by ${f.authorized_by} (${f.reference}), is eligible`)],
        { decision: fallback, fallback: f });
    }
  }
  return result('held', 'revalidate', [...decision.reasons, reason('no-authorized-fallback', 'no already-authorized recorded fallback is eligible; the stage holds')], { decision, ...(authority ? { assignment: null } : {}) });
}

/** The revise input for a decision's choice: the stage's current step revision, its binding and the decision's refs. */
export function assignmentRecord(decision, step, { stepId, scope, role, refs = {} }) {
  const lock = decision.lock.status === 'applied';
  const entry = decision.eligible?.find(e => e.harness === decision.choice.harness && e.model === decision.choice.model && (e.effort ?? null) === (decision.choice.effort ?? null));
  const qualification = entry?.qualification;
  // What admitted the choice and on whose authority it is qualified stay with the record; absent when not known.
  const labels = { admission: entry?.admission, qualification_authority: entry?.authority, qualification_reference: entry?.reference };
  return {
    step_id: stepId, step_revision: step.semantic_revision, binding: scope, scope: refs.scope ?? `${scope.kind}:${scope.id}`,
    role, requested: toProfile(decision.choice), mode: lock ? 'override' : decision.predictor.called ? 'automatic' : 'fixed', operator_lock: lock,
    acceptance_ref: refs.acceptance_ref, policy_ref: refs.policy_ref, qualification_ref: refs.qualification_ref ?? (typeof qualification === 'string' ? qualification : qualification?.id) ?? 'qualification:unknown',
    input_refs: refs.input_refs ?? (step.requirements_ref ? [step.requirements_ref] : []), recovery_refs: refs.recovery_refs ?? [],
    provenance: { kind: lock ? 'operator' : 'router', ref: refs.decision_ref ?? `decision:${decision.stage}:${configKey(decision.choice)}` },
    ...Object.fromEntries(Object.entries(labels).filter(([, v]) => v)),
  };
}
