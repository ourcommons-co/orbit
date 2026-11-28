import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isMain } from '../is-main.mjs';
import { boundedText } from '../durable-plan.mjs';
import { characterizeWork } from './characterization.mjs';
import { POLICY_VERSION, PROFILES, PREFERENCES, profileConfig, profileFor } from './profiles.mjs';
import { characterize, eligibility } from './eligibility.mjs';
import { readActivation, profileReadiness } from './activation.mjs';
import { practicalPredictor } from './policy.mjs';
import { routingAdvice } from './advice.mjs';
import { budgetSummary } from './budget.mjs';

/** Enrich an already authorized request; the grant is never inferred from the task's prose. */
export function practicalInput(input, { main, task = {}, context = {}, env = process.env, now = Date.now(), advice = true } = {}) {
  const activation = readActivation(main, { env, now });
  const work = characterizeWork({ task, declared: input.request.declared, requires: input.request.requires,
    context: { role: input.request.role, ...context } });
  input.request.work = work;
  input.request.policy_version = POLICY_VERSION;
  input.ctx.candidates = PROFILES.map(profileConfig);
  input.ctx.profileExclusions = {};
  if (activation) {
    for (const [key, value] of Object.entries(activation.grants)) input.ctx[key] = [...(input.ctx[key] ?? []), ...value];
    for (const p of PROFILES) input.ctx.profileExclusions[p.id] = profileReadiness(p, { env, ...activation });
    const budget = budgetSummary({ env, now });
    work.prefer_subscription = budget.prefer_subscription;
    const eligible = eligibility(input.request, characterize(input.request), input.ctx).eligible.map(e => profileFor(e.config)?.id);
    work.eligible_classes = work.eligible_classes.filter(c => PREFERENCES[c].some(id => eligible.includes(id)));
    if (advice && work.complete && work.classification === 'unknown' && work.eligible_classes.length > 1) {
      const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'advice'], { env, encoding: 'utf8',
        input: JSON.stringify({ work, main, settings: activation.advice, bound: activation.bounds.typesafe }), timeout: 6000, maxBuffer: 128 * 1024 });
      try { input.request.advice = r.status === 0 ? JSON.parse(r.stdout) : { classification: null, reason: 'jev-timeout-or-unavailable' }; }
      catch { input.request.advice = { classification: null, reason: 'jev-malformed' }; }
    }
  } else {
    // An absent activation never grants profiles; existing grants can still support configuration preview.
    input.sources.activation = { status: 'none-recorded', detail: 'operator activation missing or expired' };
  }
  if (typeof input.request.advice?.reason === 'string') input.request.advice.reason = boundedText(input.request.advice.reason);
  input.ctx.predictor = practicalPredictor(work, input.request.advice);
  input.request.policy_version = POLICY_VERSION;
  return input;
}

export const appliedProfile = decision => decision?.choice ? profileFor(decision.choice) : null;

if (isMain(import.meta.url) && process.argv[2] === 'advice') {
  try {
    const { work, main, settings, bound } = JSON.parse(readFileSync(0, 'utf8'));
    process.stdout.write(JSON.stringify(await routingAdvice(work, { ...settings, bound, project: main })));
  } catch { process.stdout.write(JSON.stringify({ classification: null, reason: 'jev-unavailable' })); }
}
