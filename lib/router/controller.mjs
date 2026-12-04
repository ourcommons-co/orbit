// controller.mjs: the Router's decision before launch (docs/ROUTER.md; the design baseline, "Override, eligibility
// and choice", steps 1–4). `route` runs the steps in order and stops at the first refusal: handout, caller and
// boundary, characterization, locks and plan snapshot, hard eligibility for every unit, then the lock, a recorded
// binding, the single eligible configuration, or the predictor. It returns a decision and nothing else: no launch, no
// receipt (`receipt` is always null until the launch adapters, S3), no write. Nothing calls it until S3/S7.
import { handoutReasons, boundaryCheck, childHarnessReason, characterize, eligibility, configKey, reason } from './eligibility.mjs';
import { resolveLock, meetsLock } from './locks.mjs';

const sameConfig = (a, b) => a.harness === b.harness && a.model === b.model && (a.provider ?? null) === (b.provider ?? null) && (a.effort ?? null) === (b.effort ?? null);

/**
 * The eligible set common to every unit (a BATCH plan's units share one engine, so each unit's requirements bind it),
 * and the exclusions per unit. A plan without units, or a request outside a plan, is one unit: the request itself.
 */
function commonEligibility(request, ctx) {
  const units = request.plan?.units?.length ? request.plan.units.map(u => ({ ...u, requires: u.requires ?? request.requires })) : [{ ...request, id: request.task?.id ?? null }];
  const per = units.map(u => {
    const c = characterize(u);
    return { unit: u.id ?? null, characterization: c, ...eligibility({ ...u, boundary: request.boundary, child: request.child }, c, ctx) };
  });
  const keys = per.map(p => new Set(p.eligible.map(e => configKey(e.config))));
  const eligible = per[0].eligible.filter(e => keys.every(k => k.has(configKey(e.config))));
  const excluded = per.flatMap(p => p.excluded.map(x => ({ unit: p.unit, ...x })));
  const uncovered = per.filter(p => !p.eligible.length).map(p => p.unit);
  return { eligible, excluded, characterizations: per.map(p => ({ unit: p.unit, ...p.characterization })), uncovered };
}

/**
 * The decision for one request. `ctx` carries the caller-supplied facts: `rows` and `holds` (handout), `builds` and
 * `boundaryQualifications` (child coverage), `roster`, `qualifications`, `incumbents`, `exceptions`, `ledger`,
 * `availability`, `approvedBounds` and `now` (eligibility), and `predictor`, a function over the eligible
 * configurations that returns one of them. The predictor is called only when more than one configuration is
 * eligible and neither a lock nor a valid binding decides.
 *
 * `outcome` is one of `refused`, `unsupported`, `command`, `selected`, `reused` and `held`; `stage` names the step
 * that decided it. Every outcome but `selected` and `reused` leaves `choice` null.
 */
export function route(request, ctx = {}) {
  const decision = {
    task: request?.task?.id ?? null, boundary: request?.boundary ?? null, outcome: null, stage: null, operation: null,
    reasons: [], coverage: null, characterization: null, lock: { status: 'none' }, eligible: null, excluded: null,
    choice: null, predictor: { called: false }, receipt: null,
    ...(ctx.predictor?.metadata ? { policy: structuredClone(ctx.predictor.metadata) } : {}),
  };
  const stop = (outcome, stage, reasons, extra = {}) => Object.assign(decision, { outcome, stage, reasons }, extra);
  const unsupportedChild = (stage, reasons, extra = {}) => stop('unsupported', stage, reasons, { ...extra, coverage: 'unsupported' });

  const handout = handoutReasons(request, ctx);
  if (handout.length) return stop('refused', 'handout', handout);
  const boundary = boundaryCheck(request, ctx);
  decision.coverage = boundary.coverage;
  if (boundary.coverage === 'unsupported') return stop('unsupported', 'boundary', boundary.reasons);
  if (boundary.reasons.length) return stop('refused', 'boundary', boundary.reasons);

  const characterization = characterize(request);
  decision.characterization = characterization;
  if (characterization.path === 'command' && !request.plan) {
    return stop('command', 'characterization', [reason('deterministic', `the caller runs ${JSON.stringify(request.action.command)} with no reasoning worker`)]);
  }

  const lock = resolveLock(request);
  if (lock.reasons.length) return stop('refused', 'lock', lock.reasons, { lock: { status: 'conflict', source: lock.source } });

  const { eligible: all, excluded, characterizations, uncovered } = commonEligibility(request, ctx);
  let eligible = all;
  Object.assign(decision, { eligible: eligible.map(e => ({ ...e.config, admission: e.admission.label, qualification: e.qualification, authority: e.authority, reference: e.reference })), excluded });
  if (request.plan?.units?.length) decision.characterization = characterizations;
  const pick = (entry, stage, code, detail, extra = {}) => stop(stage === 'binding' ? 'reused' : 'selected', stage, [reason(code, detail)],
    { choice: { ...entry.config }, admission: entry.admission, qualification: { id: entry.qualification, authority: entry.authority, reference: entry.reference }, ...extra });

  if (lock.lock) {
    const matching = eligible.filter(e => meetsLock(e.config, lock.lock));
    const status = { status: 'applied', source: lock.source, fields: { ...lock.lock } };
    if (!matching.length) {
      const why = excluded.filter(x => meetsLock(x.config, lock.lock)).flatMap(x => x.reasons.map(r => ({ unit: x.unit, ...r })));
      const mismatch = lock.lock.harness ? childHarnessReason(request, lock.lock) : null;
      if (mismatch || why.some(r => r.code === 'child-harness-mismatch')) return unsupportedChild('lock', mismatch ? [mismatch, ...why] : why,
        { lock: { ...status, status: 'ineligible' } });
      return stop('refused', 'lock', [reason(request.plan ? 'replan-required' : 'lock-ineligible', `no eligible configuration meets the ${lock.source} lock ${JSON.stringify(lock.lock)}`), ...why],
        { lock: { ...status, status: 'ineligible' } });
    }
    // A lock that names a model (an explicit model lock, a running plan's snapshot) is a full pin. One that does not,
    // such as --harness alone, narrows the pool: the tier is still chosen within it, below (BF-MX88YPWDYZNB).
    const pinned = lock.lock.model !== undefined || (request.plan?.running && request.plan.snapshot)
      || (matching.length === 1 && ctx.predictor?.isPractical !== true);
    if (pinned) return pick(matching[0], 'lock', 'lock-applied', `the ${lock.source} lock selects ${configKey(matching[0].config)} with no prediction`, { lock: status, operation: 'select' });
    decision.lock = status;
    eligible = matching;
  }

  if (request.binding) {
    const mismatch = childHarnessReason(request, request.binding);
    if (mismatch) return unsupportedChild('binding', [mismatch], { operation: 'revalidate' });
    const bound = eligible.find(e => sameConfig(e.config, request.binding));
    if (!bound) return stop('held', 'binding', [reason('binding-invalid', `the recorded assignment ${configKey({ effort: null, ...request.binding })} is no longer eligible`)], { operation: 'revalidate' });
    return pick(bound, 'binding', 'binding-revalidated', `the recorded assignment ${configKey(bound.config)} is still eligible`, { operation: 'revalidate' });
  }

  if (!eligible.length) {
    const mismatches = excluded.flatMap(x => x.reasons.filter(r => r.code === 'child-harness-mismatch'));
    if (mismatches.length) return unsupportedChild('eligibility', mismatches);
    const code = request.plan?.units?.length ? 'replan-required' : 'no-eligible-candidate';
    const detail = uncovered.length ? `no eligible configuration for ${uncovered.join(', ')}` : 'no configuration is eligible for every unit';
    return stop('refused', 'eligibility', [reason(code, detail)]);
  }
  if (eligible.length === 1 && ctx.predictor?.isPractical !== true) return pick(eligible[0], 'eligibility', 'single-eligible', `${configKey(eligible[0].config)} is the only eligible configuration`, { operation: 'select' });

  if (ctx.predictor?.isRules === true && characterization.required_consequence !== 'low') {
    const trusted = eligible.find(e => e.admission.label === 'incumbent');
    if (trusted) return pick(trusted, 'choice', 'trusted-incumbent', `not all declared fields are low: the incumbent ${configKey(trusted.config)} is kept`, { operation: 'select' });
    return stop('refused', 'choice', [reason('no-incumbent', `${eligible.length} configurations are eligible and none is the incumbent`)]);
  }
  if (typeof ctx.predictor !== 'function') {
    const trusted = eligible.find(e => e.admission.label === 'incumbent');
    if (trusted) return pick(trusted, 'choice', 'trusted-incumbent', `no predictor: the incumbent ${configKey(trusted.config)} is kept`, { operation: 'select' });
    return stop('refused', 'choice', [reason('no-predictor', `${eligible.length} configurations are eligible and none is the incumbent`)]);
  }
  decision.predictor = { called: true };
  let proposed;
  try { proposed = ctx.predictor(eligible.map(e => ({ ...e.config }))); }
  catch (e) { decision.predictor.error = 'predictor-failed'; proposed = null; }
  if (ctx.predictor.metadata) decision.policy = structuredClone(ctx.predictor.metadata);
  if (!proposed) {
    if (ctx.predictor?.isPractical === true) return stop('held', 'choice',
      [reason('capable-profile-unavailable', 'no eligible profile satisfies this work class; retain the permission and consequence constraints')]);
    if (ctx.predictor?.isRules === true) {
      const trusted = eligible.find(e => e.admission.label === 'incumbent');
      if (trusted) return pick(trusted, 'choice', 'trusted-incumbent', `the predictor kept the incumbent ${configKey(trusted.config)}`, { operation: 'select' });
      return stop('refused', 'choice', [reason('no-incumbent', `${eligible.length} configurations are eligible and none is the incumbent`)]);
    }
    return stop('refused', 'choice', [reason('predictor-invalid', `the predictor proposed nothing, outside the eligible set`)]);
  }
  const chosen = eligible.find(e => sameConfig(e.config, proposed));
  const mismatch = childHarnessReason(request, proposed);
  if (mismatch) return unsupportedChild('choice', [mismatch]);
  if (!chosen) return stop('refused', 'choice', [reason('predictor-invalid', `the predictor proposed ${configKey({ effort: null, ...proposed })}, outside the eligible set`)]);
  return pick(chosen, 'choice', 'predicted', `the predictor chose ${configKey(chosen.config)} from ${eligible.length} eligible`, { operation: 'select' });
}
