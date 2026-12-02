// durable-plan-dispatch.mjs: dispatch applies a durable plan's recorded stage assignment (EN-MVZ2GQPWX1P7; the
// initiative's "Model-routing crossover"; docs/DURABLE-PLAN.md, "Dispatch application"). `stageRoute` reads the plan
// that holds the assignment, checks the dispatch names a binding that plan carries, and resolves one stage with the
// Router's `resolveStage` (S2): a still-eligible recorded choice is reused with no prediction, a new choice or a
// revision is appended with `revise` under the expected revision, and a stale writer is refused without resetting
// anything. It returns the decision file the launch sites read (lib/router/launch-site.mjs), naming the plan, stage
// and decision revision, so the launcher can append its receipt with `stageReceipt`. Nothing here launches, selects
// a policy, renews a grant or changes the router mode: whether a launch is routed is still the mode's and the gates'.
import { isDeepStrictEqual } from 'node:util';
import { readPlan, writePlan, PlanError } from './durable-plan-store.mjs';
import { resolveStage, stageHistory, toConfig } from './router/assignments.mjs';
import { rulesPredictor } from './router/rules.mjs';
import { practicalPredictor } from './router/policy.mjs';
import { POLICY_VERSION, practicalPolicy } from './router/profiles.mjs';
import { mainCheckout, readConfig, validate } from '../plugin/lib/config.mjs';
import { reason } from './router/eligibility.mjs';
import { launchReceipt } from './router/launch.mjs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The plan's current decision revision for one stage and binding, or null. */
const latestRevision = (plan, stepId, scope) => stageHistory(plan, stepId, scope).at(-1)?.decision_revision ?? null;

/**
 * Resolve one stage of the plan at `cwd` (or `planId`) for a dispatch bound to `scope` (`{ kind, id }`).
 * `request`, `ctx`, `refs` and `fallbacks` are resolveStage's; `writer` (attached to the plan) records a new choice.
 * Returns `{ outcome, operation, reasons, decision }` where `decision` is the launch sites' decision file:
 * `{ outcome, choice, reasons, plan: { plan_id, worktree, step_id, decision_revision, binding, writer } | null }`.
 */
export function stageRoute({ cwd, home, planId, stepId, scope, request, ctx = {}, refs = {}, fallbacks = [], writer, reason: why = 'dispatch applies the stage assignment' }) {
  const held = (code, detail, operation = 'revalidate') => {
    const reasons = [reason(code, detail)];
    return { outcome: 'held', operation, reasons, decision: { outcome: 'held', choice: null, reasons, plan: null } };
  };
  const { plan } = readPlan({ cwd, home, planId });
  // Inheritance needs an explicit binding the plan carries: unrelated work and a machine-wide setting inherit nothing.
  if (!scope || !plan.bindings.some((b) => same(b, scope))) return held('scope-unbound', `the plan binds ${plan.bindings.map((b) => `${b.kind}:${b.id}`).join(', ')}, not ${scope ? `${scope.kind}:${scope.id}` : 'nothing'}`, 'select');
  // Attach the rules predictor from the project's config, if it carries a matrix. The matrix is project
  // configuration (`router.rules`); with it unset nothing changes.
  let effectiveCtx = ctx ?? {};
  let effectiveRefs = refs ?? {};
  const main = mainCheckout(cwd ?? process.cwd());
  const config = main ? readConfig(main) : null;
  if (config) {
    const problems = validate(config, { root: main });
    const routerProblems = problems.filter(p => p.startsWith('router.rules') || p.startsWith('router.mode') || p.startsWith('router.workerHome'));
    if (routerProblems.length) return held('invalid-config', routerProblems.join('; '));
  }
  const rules = config?.router?.rules;
  if (practicalPolicy(config?.router?.policy) && request?.boundary !== 'manual') {
    effectiveCtx = { ...effectiveCtx, predictor: practicalPredictor(request.work, request.advice) };
    effectiveRefs = { ...effectiveRefs, policy_ref: POLICY_VERSION };
  } else if (rules !== undefined) {
    const predictor = rulesPredictor(rules, request?.role, request?.declared ?? {});
    effectiveCtx = { ...effectiveCtx, predictor };
    const version = rules.version;
    if (version !== undefined) effectiveRefs = { ...effectiveRefs, policy_ref: version };
  }
  const r = resolveStage(plan, { stepId, scope, request, refs: effectiveRefs, fallbacks }, { ...effectiveCtx, home });
  let current = plan;
  if (r.record) {
    try {
      current = writePlan('revise', { writer, reason: why, assignments: [r.record] }, { cwd, home, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
    } catch (e) {
      // Another writer moved the plan: this dispatch records nothing and launches nothing; reread and resolve again.
      if (e instanceof PlanError && ['stale', 'conflict', 'uncertain'].includes(e.code)) return held('plan-stale', `the plan changed under this dispatch (${e.code}); nothing was recorded`, r.operation);
      throw e;
    }
  }
  const applied = ['selected', 'reused', 'fallback'].includes(r.outcome);
  const choice = r.outcome === 'fallback' ? toConfig(r.fallback.requested) : applied ? r.decision.choice : null;
  return {
    outcome: r.outcome, operation: r.operation, reasons: r.reasons, state: r.state,
    decision: {
      // The launch sites apply `selected` and `reused`; an authorized fallback is reused under its own receipt.
      outcome: applied ? (r.outcome === 'selected' ? 'selected' : 'reused') : r.outcome,
      choice, reasons: r.reasons,
      ...(r.decision?.eligible ? { eligible: r.decision.eligible, excluded: r.decision.excluded } : {}),
      ...(r.decision?.policy ? { policy: r.decision.policy } : {}),
      ...(request?.work ? { characterization: request.work } : {}),
      // A fallback's receipt references the stage's recorded decision: the fallback never becomes the requested intent.
      // The worktree and writer let the launcher append its receipt to this plan, as the writer that resolved it.
      plan: applied ? { plan_id: current.plan_id, worktree: current.identity.worktree, step_id: stepId, decision_revision: latestRevision(current, stepId, scope), binding: scope, writer } : null,
      // What admitted the configuration and on whose authority it is qualified travel with it to the launch site.
      ...(applied ? { admission: r.decision.admission?.label ?? null, qualification: r.decision.qualification ?? null } : {}),
      ...(r.outcome === 'fallback' ? { fallback: r.fallback } : {}),
    },
  };
}

/**
 * The plan a drain's launch starts with, in the worktree its session runs in: created from `input` (ops/drain.mjs
 * planInput), or the active plan bound to this task when a continuation finds one. A plan bound elsewhere is never
 * replaced or rebound: the launch refuses.
 */
export function ensureTaskPlan({ cwd, home, task, input }) {
  let plan;
  try { plan = readPlan({ cwd, home }).plan; }
  catch (e) {
    if (e.code !== 'missing') throw e;
    return writePlan('create', input, { cwd, home, expectedRevision: 0 }).plan;
  }
  if (!plan.bindings.some((b) => b.kind === 'task' && b.id === task)) throw new PlanError('conflict', `the worktree's active plan is bound to ${plan.bindings.map((b) => `${b.kind}:${b.id}`).join(', ')}, not task:${task}`);
  return plan;
}

/**
 * Replace the status block of the worktree's active plan, which must be bound to this task, with `status` (the drain's
 * reader of a run's final.json). A writer the agent's own `orbit plan replace` left unattached attaches first. The same
 * block twice writes nothing, so a loop killed before it recorded the write can read the run again. Returns 'replaced'
 * or 'unchanged'; throws what the store throws (no active plan, a writer holding the lock).
 */
export function replaceTaskStatus({ cwd, home, task, writer, status, reason }) {
  let { plan } = readPlan({ cwd, home });
  const binding = plan.bindings.find((b) => b.kind === 'task' && b.id === task);
  if (!binding) throw new PlanError('conflict', `the worktree's active plan is bound to ${plan.bindings.map((b) => `${b.kind}:${b.id}`).join(', ')}, not task:${task}`);
  if (isDeepStrictEqual(plan.extensions.status, { ...status, version: 1 })) return 'unchanged';
  if (!plan.attachments.some((a) => isDeepStrictEqual(a.writer, writer))) plan = writePlan('attach', { writer, reason, binding }, { cwd, home, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
  writePlan('status', { writer, reason, status }, { cwd, home, planId: plan.plan_id, expectedRevision: plan.revision });
  return 'replaced';
}

/**
 * Append the launcher's execution receipt for a decision file's stage: requested versus what the harness applied,
 * `unknown` when nothing was observed. Requested intent and earlier attempts are never rewritten.
 */
export function stageReceipt({ home, decision, attemptId, dispatchKey, receiptRef, harness, observed = null }) {
  const ref = decision?.plan;
  if (!ref || !decision.choice) return null;
  const cwd = ref.worktree, writer = ref.writer;
  const requested = { model: decision.choice.model, effort: decision.choice.effort ?? null,
    ...(decision.choice.provider ? { provider: decision.choice.provider } : {}) };
  const receipt = launchReceipt({ attempt_id: attemptId, dispatch_key: dispatchKey, step_id: ref.step_id, decision_revision: ref.decision_revision, receipt_ref: receiptRef, harness, requested, observed });
  // The worker may finish while another stage is updating the same plan. Reread its
  // current revision, but keep this attempt bound to its original decision revision.
  for (let attempt = 0; ; attempt++) {
    const { plan } = readPlan({ cwd, home, planId: ref.plan_id });
    const prior = plan.extensions.routing?.receipts.find(r => r.attempt_id === attemptId);
    if (isDeepStrictEqual(prior, receipt)) return plan;
    try {
      return writePlan('receipt', { writer, reason: 'dispatch observed the stage at exit', receipt },
        { cwd, home, planId: ref.plan_id, expectedRevision: plan.revision }).plan;
    } catch (e) {
      if (attempt >= 20 || !(e instanceof PlanError) || !(e.code === 'stale' || (e.code === 'conflict' && /lock held/.test(e.message)))) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
}
