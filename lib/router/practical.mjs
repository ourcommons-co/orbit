import { isMain } from '../is-main.mjs';
import { boundedText } from '../durable-plan.mjs';
import { characterizeWork } from './characterization.mjs';
import { POLICY_VERSION, PROFILES, PREFERENCES, profileConfig, profileFor } from './profiles.mjs';
import { characterize, eligibility } from './eligibility.mjs';
import { readActivation, profileReadiness } from './activation.mjs';
import { practicalPredictor } from './policy.mjs';
import { budgetSummary } from './budget.mjs';

/**
 * Enrich an already authorized request; the grant is never inferred from the task's prose. `harness`, the operator's
 * harness lock, narrows the profiles before the work's eligible classes are computed (BF-MX88YPWDYZNB).
 */
export function practicalInput(input, { main, task = {}, context = {}, env = process.env, now = Date.now(), harness = null } = {}) {
  const activation = readActivation(main, { env, now });
  const work = characterizeWork({ task, declared: input.request.declared, requires: input.request.requires,
    context: { role: input.request.role, ...context } });
  input.request.work = work;
  input.request.policy_version = POLICY_VERSION;
  input.ctx.candidates = PROFILES.map(profileConfig).filter(c => !harness || c.harness === harness);
  input.ctx.profileExclusions = {};
  if (activation) {
    for (const [key, value] of Object.entries(activation.grants)) input.ctx[key] = [...(input.ctx[key] ?? []), ...value];
    for (const p of PROFILES) input.ctx.profileExclusions[p.id] = profileReadiness(p, { env, ...activation });
    const budget = budgetSummary({ env, now });
    work.prefer_subscription = budget.prefer_subscription;
    const eligible = eligibility(input.request, characterize(input.request), input.ctx).eligible.map(e => profileFor(e.config)?.id);
    work.eligible_classes = work.eligible_classes.filter(c => PREFERENCES[c].some(id => eligible.includes(id)));
  } else {
    // An absent activation never grants profiles; existing grants can still support configuration preview.
    input.sources.activation = { status: 'none-recorded', detail: 'operator activation missing or expired' };
  }
  if (typeof input.request.advice?.reason === 'string') input.request.advice.reason = boundedText(input.request.advice.reason);
  input.ctx.predictor = practicalPredictor(work, input.request.advice);
  input.request.policy_version = POLICY_VERSION;
  return input;
}

if (isMain(import.meta.url) && process.argv[2] === 'advice') {
  process.stdout.write(JSON.stringify({ classification: null, reason: 'disabled' }));
}
