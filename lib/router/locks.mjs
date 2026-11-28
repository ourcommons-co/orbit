// locks.mjs: operator locks and plan snapshots (docs/ROUTER.md; the design baseline, "Override, eligibility and
// choice", step 2, and R02). Merges the operator's explicit locks and a running BATCH plan's snapshotted engine into
// the one constraint a selection must meet, or refuses with the conflict. Pure; nothing is ranked, so a conflict is
// never resolved silently and a lock never selects outside hard eligibility (the controller applies it to the eligible
// set from lib/router/eligibility.mjs).
import { HARNESSES, isHarness } from '../../chain/harnesses.mjs';
import { reason } from './eligibility.mjs';
import { nativeEfforts } from './profiles.mjs';

const FIELDS = ['harness', 'provider', 'model', 'effort'];
const list = v => (Array.isArray(v) ? v : []);

/** A BATCH snapshot's engine (`{ provider, model, reasoning_effort }`) as lock fields; an absent key constrains nothing. */
export const snapshotFields = engine => Object.fromEntries([['harness', engine?.provider], ['provider', engine?.model_provider], ['model', engine?.model], ['effort', engine?.reasoning_effort]].filter(([, v]) => typeof v === 'string' && v));

/**
 * The effective lock for a request: `{ lock, source, reasons }`. `request.locks` are `{ by, harness?, model?, effort? }`
 * records; only `by: 'operator'` is a lock, and anything else (task text, a predictor) refuses. Two locks that set one
 * field differently conflict. `request.plan` is a BATCH plan: `{ revision, observed_revision?, running?, snapshot? }`; a
 * revision observed different from the decision's refuses, and a running plan's snapshot is authoritative, so a lock
 * that differs from it needs an authorized re-plan. An effort the locked harness cannot take refuses rather than drop.
 */
export function resolveLock(request) {
  const reasons = [];
  const merged = {};
  let source = null;
  for (const l of list(request?.locks)) {
    if (l?.by !== 'operator') { reasons.push(reason('lock-unauthorized', `a lock set by ${l?.by ?? 'nobody'} is not an operator lock`)); continue; }
    for (const f of FIELDS) {
      if (typeof l[f] !== 'string' || !l[f]) continue;
      if (merged[f] !== undefined && merged[f] !== l[f]) reasons.push(reason('lock-conflict', `locks set ${f} to both ${merged[f]} and ${l[f]}`));
      else merged[f] = l[f];
    }
    source = 'operator';
  }
  const plan = request?.plan ?? null;
  if (plan && plan.observed_revision !== undefined && plan.observed_revision !== plan.revision) {
    reasons.push(reason('plan-snapshot-changed', `the plan is at revision ${plan.observed_revision}, not ${plan.revision}`));
  }
  if (plan?.running && plan.snapshot) {
    const snap = snapshotFields(plan.snapshot);
    for (const f of FIELDS) {
      if (snap[f] === undefined) continue;
      if (merged[f] !== undefined && merged[f] !== snap[f]) reasons.push(reason('lock-snapshot-conflict', `the lock sets ${f} ${merged[f]}; the running plan's snapshot has ${snap[f]}: re-plan first`));
      else merged[f] = snap[f];
    }
    source ??= 'snapshot';
  }
  if (merged.harness !== undefined && !isHarness(merged.harness)) reasons.push(reason('lock-harness-unknown', `${merged.harness} is not a harness`));
  else if (merged.effort !== undefined && merged.harness !== undefined && !(nativeEfforts(merged.harness, merged.model) ?? HARNESSES[merged.harness].effort_values).includes(merged.effort)) {
    reasons.push(reason('effort-unsupported', `${HARNESSES[merged.harness].title} takes no effort ${merged.effort}; the lock cannot apply it`));
  }
  return { lock: source === null ? null : merged, source, reasons };
}

/** Whether a configuration meets every field the lock sets. */
export const meetsLock = (config, lock) => FIELDS.every(f => lock[f] === undefined || (config[f] ?? null) === lock[f]);
