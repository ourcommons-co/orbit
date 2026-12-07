// modes.mjs: the operator's controls over routing (docs/ROUTER.md, "Operator modes"; the design baseline, R13 and R18).
// `router.mode` in .orbit/config.json is `fixed` (the default), `shadow` or `automatic`. Fixed runs the authorized
// configuration and asks the Router nothing. Shadow runs the same fixed configuration, records what the Router would
// have chosen and what deciding cost, and never claims the alternative would have succeeded. Automatic applies a
// decision only when every gate it needs has current evidence or, for G2-G4, a current operator exception; otherwise
// it refuses explicitly and runs fixed. An exception is never a pass: what runs on one reports the gates it excepted.
// A mode change affects new decisions only: running BATCH snapshots are never rewritten. `inspect` explains a decision.
import { reason } from './eligibility.mjs';
import { POLICY_VERSION } from './profiles.mjs';

export const MODES = Object.freeze(['fixed', 'shadow', 'automatic']);
/** The gates an automatic decision needs (the delivery plan's G1–G4), each with a passing, unexpired record or an exception. */
export const AUTOMATIC_GATES = Object.freeze(['G1', 'G2', 'G3', 'G4']);
/** The gates an operator exception may stand in for (the baseline's 2026-11-05 amendment, item 2). */
export const EXCEPTABLE_GATES = Object.freeze(['G2', 'G3', 'G4']);

export const routerMode = (config = {}) => (MODES.includes(config.router?.mode) ? config.router.mode : 'fixed');
/** Main is the ceiling. A local source can trial a lower mode, never authorize a higher one. */
export function effectiveMode(mainConfig, localConfig = null, source = 'worktree:detached') {
  const ceiling = routerMode(mainConfig), local = localConfig ? routerMode(localConfig) : ceiling;
  const raised = MODES.indexOf(local) > MODES.indexOf(ceiling);
  return { mode: raised ? ceiling : local, source: !localConfig || raised ? 'main' : source,
    reasons: raised ? [reason('mode-raise-refused', `${source} requested ${local}; main ceiling is ${ceiling}; running ${ceiling}`)] : [] };
}
const key = (c) => (c ? `${c.harness}/${c.model}@${c.effort ?? 'default'}` : 'none');
const same = (a, b) => key(a) === key(b);

/** The most worker attempts a bugbash exception may allow (docs/BUGBASH.md, "Bash"). */
export const BUGBASH_MAX_ATTEMPTS = 8;
/**
 * A G5 exception's scope: the shared two-attempt allowance every drain and Router recovery has, or a bugbash ladder,
 * the operator's scoped exception for one bugbash initiative (surface `bugbash`), allowing up to its `maxAttempts`.
 * The ladder is an authorized, unproven experiment: it is excepted, never a pass.
 */
const recoveryScope = (r) => (r?.scope === 'verified-implementation-recovery' && r?.max_attempts === 2)
  || (r?.scope === 'bugbash-ladder' && r?.surface === 'bugbash' && Number.isInteger(r?.maxAttempts) && r.maxAttempts >= 2 && r.maxAttempts <= BUGBASH_MAX_ATTEMPTS
    && Array.isArray(r?.ladder) && r.ladder.length >= r.maxAttempts);

/** Whether `r` is what an exception must be for `gate`: the operator's, with a reference, on a named surface. A named gate file meets this too. */
export const isException = (gate, r) => (EXCEPTABLE_GATES.includes(gate)
  || gate === 'G5' && r?.policy === POLICY_VERSION && recoveryScope(r))
  && r?.verdict === 'excepted' && r.seat === 'operator'
  && typeof r.reference === 'string' && r.reference.trim() !== '' && typeof r.surface === 'string' && r.surface.trim() !== '';

/**
 * Which of the `required` gates lack a passing, unexpired record or a current exception in `gates`
 * (`{ G1: { verdict, expires_at, surface }, ... }`). An expiry that is missing or cannot be read counts as expired.
 */
export function gateGaps(gates = {}, { now = Date.now(), surface = null, required = AUTOMATIC_GATES } = {}) {
  return required.filter((g) => {
    const r = gates[g];
    return !r || !(r.verdict === 'pass' || isException(g, r)) || !(Date.parse(r.expires_at) > now) || (surface && r.surface && r.surface !== surface);
  });
}

/** Which gates rest on a current exception rather than a pass. */
export const exceptedGates = (gates = {}, { now = Date.now(), surface = null } = {}) =>
  [...EXCEPTABLE_GATES, 'G5'].filter((g) => gates[g]?.verdict === 'excepted' && !gateGaps(gates, { now, surface, required: [g] }).length);

/**
 * What runs under `mode`. `fixed` is the authorized configuration; `decide()` returns a Router decision (called only
 * in shadow and automatic). Returns `{ mode, executed, decision, shadow, reasons, excepted }`; `executed` is what
 * launches, `excepted` the gates an automatic decision rests on by exception.
 */
export function applyMode(mode, { fixed, decide, gates = {}, now = Date.now(), surface = null }) {
  if (mode === 'fixed') return { mode, executed: fixed, decision: null, shadow: null, reasons: [], excepted: [] };
  const decision = decide();
  if (mode === 'shadow') {
    return { mode, executed: fixed, decision, reasons: [], excepted: [],
      shadow: { recommended: decision.choice ?? null, disagrees: decision.choice ? !same(decision.choice, fixed) : null, decision_cost: decision.cost ?? null, alternative_outcome: 'unknown' } };
  }
  const gaps = gateGaps(gates, { now, surface });
  if (gaps.length) return { mode, executed: fixed, decision, shadow: null, excepted: [], reasons: [reason('automatic-unavailable', `gate evidence missing or stale: ${gaps.join(', ')}; the qualified fixed configuration runs`)] };
  if (!['selected', 'reused'].includes(decision.outcome)) return { mode, executed: null, decision, shadow: null, excepted: [], reasons: [reason('automatic-refused', `the decision is ${decision.outcome}; nothing launches automatically`), ...decision.reasons] };
  const excepted = exceptedGates(gates, { now, surface });
  return { mode, executed: decision.choice, decision, shadow: null, excepted,
    reasons: excepted.length ? [reason('automatic-by-exception', `${excepted.join(', ')} excepted by the operator, not passed; the decision applies`)] : [] };
}

/**
 * Change the mode for new decisions. Running plans keep their snapshots exactly; the change is recorded with who made it.
 */
export function changeMode(state, mode, { by, at }) {
  if (!MODES.includes(mode)) return { state, reasons: [reason('mode-unknown', `${mode} is not fixed, shadow or automatic`)] };
  if (!by) return { state, reasons: [reason('mode-change-unauthorized', 'a mode change names who made it')] };
  return { state: { ...state, mode, history: [...(state.history ?? []), { from: state.mode ?? 'fixed', to: mode, by, at }], running: state.running }, reasons: [] };
}

/** An operator-readable explanation of a decision and, when present, its receipt. */
export function inspect(decision, { receipt = null, policy_version = null } = {}) {
  const unknowns = [...new Set((Array.isArray(decision.characterization) ? decision.characterization : [decision.characterization ?? {}]).flatMap((c) => c?.unknowns ?? []))];
  const view = {
    task: decision.task, boundary: decision.boundary, outcome: decision.outcome, stage: decision.stage, operation: decision.operation ?? null,
    requested: decision.choice ?? null, actual: receipt ? { observation: receipt.observation, applied: receipt.actual ?? 'unknown' } : 'not launched',
    admission: decision.admission?.label ?? null, qualification: decision.qualification ?? null,
    lock: decision.lock?.status ?? 'none', predictor_called: decision.predictor?.called ?? false, policy_version: policy_version ?? 'unknown',
    exclusions: (decision.excluded ?? []).map((x) => `${key(x.config)}: ${x.reasons.map((r) => r.code).join(', ')}`),
    unknowns, reasons: decision.reasons.map((r) => `${r.code}: ${r.detail}`),
  };
  const text = [
    `${view.task ?? '(no task)'} at ${view.boundary}: ${view.outcome} (${view.stage}${view.operation ? `, ${view.operation}` : ''})`,
    `  requested: ${key(view.requested)}; actual: ${typeof view.actual === 'string' ? view.actual : `${view.actual.observation} ${typeof view.actual.applied === 'string' ? view.actual.applied : key({ harness: view.actual.applied.provider, model: view.actual.applied.model, effort: view.actual.applied.effort })}`}`,
    ...(view.qualification ? [`  admission: ${view.admission}; qualification: ${view.qualification.id ?? 'unnamed'}, authority ${view.qualification.authority ?? 'unknown'}${view.qualification.reference ? ` (${view.qualification.reference})` : ''}`] : []),
    `  lock: ${view.lock}; predictor called: ${view.predictor_called}; policy: ${view.policy_version}`,
    ...view.exclusions.map((x) => `  excluded ${x}`),
    ...(view.unknowns.length ? [`  unknown: ${view.unknowns.join(', ')}`] : []),
    ...view.reasons.map((r) => `  ${r}`),
  ].join('\n');
  return { ...view, text };
}
