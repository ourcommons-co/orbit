// recovery.mjs: bounded recovery after a verified failure (docs/ROUTER.md, "Bounded recovery"; the design baseline,
// "Evaluation, acceptance and recovery", R09 and R10). Conditional: building this contract enables nothing; recovery
// routing activates only after G1–G4 and E5 (gate G5). Recoveries are alternatives, not a ladder: the controller picks
// one the failure class permits, and a worker may ask but never choose, expand its grant or repeat a failed action
// without new information. Attempts and spending accumulate across recovery. A handoff keeps base, artifact and
// diagnostics with one writer; conflicting edits or missing context refuse the transfer rather than overwrite.
import { reason } from './eligibility.mjs';

export const ACTIONS = Object.freeze(['repair', 'replan', 'change-configuration', 'restore-inputs', 'stop']);

/** The actions a failure class permits, before evidence: the baseline's recovery table. */
const PERMITTED = Object.freeze({
  'local-code-error': ['repair', 'stop'],
  'inadequate-approach': ['replan', 'stop'],
  'absent-information': ['restore-inputs', 'stop'],
  'inadequate-capability': ['change-configuration', 'replan', 'stop'],
  infrastructure: ['restore-inputs', 'stop'],
});

/**
 * The permitted actions for one verified failure, given what has been tried. A configuration change needs qualified
 * rescue evidence for this failure class; an action already tried with the same inputs is excluded; at the cap only
 * `stop` remains.
 */
export function recoveryOptions(failure, { tried = [], cap = 2, rescueEvidence = [] } = {}) {
  const base = PERMITTED[failure.class] ?? ['stop'];
  const excluded = [];
  const options = base.filter((action) => {
    if (action === 'stop') return true;
    if (tried.length >= cap) { excluded.push({ action, reason: reason('recovery-cap', `${tried.length} of ${cap} recovery attempts used`) }); return false; }
    if (tried.some((t) => t.action === action && t.inputs === failure.inputs)) { excluded.push({ action, reason: reason('repeat-without-new-information', `${action} already failed on these inputs`) }); return false; }
    if (action === 'change-configuration' && !rescueEvidence.some((e) => e.failure_class === failure.class && e.qualified)) { excluded.push({ action, reason: reason('no-rescue-evidence', `no qualified rescue evidence for ${failure.class}; a stronger model is not assumed to succeed`) }); return false; }
    return true;
  });
  return { options, excluded };
}

/**
 * Decide the next step. `choice` is the controller's (`{ action, by: 'controller' }`); a worker's help request
 * (`request`) is recorded but cannot choose, expand the grant or exceed the cap. Cumulative attempts and spending
 * carry forward; `stop` is unresolved, never labelled accepted.
 */
export function decideRecovery({ failure, choice, request = null, state = { attempts: [], spent: 0 }, cap = 2, rescueEvidence = [] }) {
  const reasons = [];
  if (request?.expand_grant) reasons.push(reason('grant-expansion-refused', 'a worker cannot expand its own grant through a help request'));
  if (request?.action && choice?.by !== 'controller') reasons.push(reason('worker-cannot-choose', 'the worker asked; only the controller chooses a recovery'));
  const { options, excluded } = recoveryOptions(failure, { tried: state.attempts, cap, rescueEvidence });
  const ok = choice?.by === 'controller' && options.includes(choice.action);
  if (!ok && choice?.by === 'controller') reasons.push(reason('recovery-not-permitted', `${choice.action} is not permitted: ${excluded.find((x) => x.action === choice.action)?.reason.detail ?? `not an option for ${failure.class}`}`));
  const action = ok ? choice.action : 'stop';
  const next = { attempts: action === 'stop' ? state.attempts : [...state.attempts, { action, inputs: failure.inputs }], spent: state.spent };
  return { action, outcome: action === 'stop' ? 'unresolved' : 'recovering', options, excluded, state: next, reasons };
}

/**
 * A verified handoff: the successor receives the base, artifact and diagnostic identity, the spending so far and a
 * fresh writer lease from `controller`, which fences the predecessor's. Refused, with evidence and with no lease minted,
 * when the base moved, someone else edited, required context is missing, or `lease` is not `worktree`'s current one.
 */
export function handoff({ base, artifact, diagnostics, spent, lease }, { controller, worktree, currentBase, foreignEdits = [], context = {}, requiredContext = [] }) {
  const reasons = [];
  if (currentBase !== base) reasons.push(reason('base-moved', `the base is ${currentBase}, not ${base}: the successor would build on unseen changes`));
  if (foreignEdits.length) reasons.push(reason('conflicting-edits', `${foreignEdits.join(', ')} changed by someone else; nothing is overwritten`));
  const missing = requiredContext.filter((k) => context[k] === undefined);
  if (missing.length) reasons.push(reason('context-missing', `required context ${missing.join(', ')} is unavailable; continuity cannot be claimed`));
  if (!lease) reasons.push(reason('no-writer-lease', 'the handoff carries no writer lease'));
  else if (controller?.write(worktree, lease) !== 'written') reasons.push(reason('lease-not-current', `lease ${lease} is not the current writer of ${worktree ?? 'an unnamed worktree'}, so it cannot be transferred or fenced`));
  if (reasons.length) return { transferred: false, reasons };
  return { transferred: true, successor: { base, artifact, diagnostics: [...diagnostics], spent, lease: controller.lease(worktree), context: { ...context } }, reasons: [] };
}
