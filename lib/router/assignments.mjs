// assignments.mjs: persisted stage assignments over the durable-plan routing extension v1 (docs/ROUTER.md, "Persisted
// assignments"; the design baseline, "Select, revalidate and revise"). `resolveStage` reads a stored plan and decides
// one stage: select when it has no applicable assignment, revalidate a recorded one, or revise it after a material
// requirements change or an operator override. It returns the decision and, when something was chosen, the revise
// input the caller records with `writePlan('revise', ...)`; it never writes, launches or renews a grant. Dispatch,
// restoration and checklist progress alone never reach the predictor: a still-eligible recorded assignment is reused.
import { routingState } from '../durable-plan.mjs';
import { route } from './controller.mjs';
import { configKey, reason } from './eligibility.mjs';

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

/**
 * Resolve one stage. `stage` is `{ stepId, scope, request, refs, fallbacks }`: `scope` the explicit task, run or
 * initiative binding; `request` the Router request for the work (S1's shape); `refs` the acceptance, policy and
 * qualification references and scope text a recorded choice carries; `fallbacks` already-authorized recorded
 * fallbacks `{ step_id, requested, authorized_by, reference }`. `ctx` is S1's context.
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

  if (state === 'invalidated') return result('held', 'revalidate', [reason('stage-invalidated', plan.lifecycle === 'retired' ? 'the plan is retired' : `step ${stepId} is deleted or unknown: its references are withheld`)]);
  if (state === 'unsupported') return result('held', 'revalidate', [reason('routing-unsupported', 'the plan carries an unsupported routing extension version; it is preserved, never used')]);

  // A child whose requirements differ from the stage's is new work: it needs its own stage and assignment.
  if (request?.boundary === 'child' && latest && request.requirements_ref !== undefined && request.requirements_ref !== step.requirements_ref) {
    return result('refused', 'select', [reason('own-assignment-required', `the child's requirements ${JSON.stringify(request.requirements_ref)} differ from stage ${stepId}'s ${JSON.stringify(step.requirements_ref)}`)]);
  }

  const choose = (operation) => {
    const decision = route(request, ctx);
    const chosen = ['selected', 'reused'].includes(decision.outcome) ? decision.choice : null;
    // Every new choice is recorded, even one equal to the last: the old record names a step revision now stale.
    return result(decision.outcome, operation, decision.reasons, { decision, record: chosen ? assignmentRecord(decision, step, { stepId, scope, role: request.role, refs }) : null });
  };

  if (state === 'unassigned') return choose('select');
  if (state === 'needs_revision') return choose('revise');   // the step's semantic revision moved: re-decide this stage only

  // needs_revalidation: an operator lock is an override that revises; otherwise revalidate the recorded choice.
  if (request?.locks?.length) return choose('revise');
  const decision = route({ ...request, binding: toConfig(latest.requested) }, ctx);
  if (decision.outcome === 'reused') return result('reused', 'revalidate', decision.reasons, { decision });
  if (decision.outcome !== 'held') return result(decision.outcome, 'revalidate', decision.reasons, { decision });
  for (const f of fallbacks.filter(x => x.step_id === stepId && x.authorized_by)) {
    const fallback = route({ ...request, binding: toConfig(f.requested) }, ctx);
    if (fallback.outcome === 'reused') {
      return result('fallback', 'revalidate', [...decision.reasons, reason('fallback-authorized', `the recorded fallback ${configKey(toConfig(f.requested))}, authorized by ${f.authorized_by} (${f.reference}), is eligible`)],
        { decision: fallback, fallback: f });
    }
  }
  return result('held', 'revalidate', [...decision.reasons, reason('no-authorized-fallback', 'no already-authorized recorded fallback is eligible; the stage holds')], { decision });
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
