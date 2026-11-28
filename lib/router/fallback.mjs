// fallback.mjs: guarded prediction, fallback records and the launch guard (docs/ROUTER.md, "Supervisor, fallback and
// failure packets"; the design baseline, "Enforcing fallback and explaining failure", R06). The predictor proposes;
// it never decides. On a timeout, an error, malformed output or a proposal outside the eligible set, the guard uses
// an independently validated fallback record that fits the request, or holds. Whatever the predictor also returns
// (a host, permission or budget) is ignored. Launch revalidates the recorded decision: a tampered tuple, a revoked
// fallback or a receipt claimed before launch never launches. No second model is asked to guess.
import { createHash } from 'node:crypto';
import { characterize, coversConsequence, reason } from './eligibility.mjs';

const configOf = (x) => ({ harness: x.harness, model: x.model, effort: x.effort ?? null,
  ...(x.provider ? { provider: x.provider } : {}) });
const same = (a, b) => a && b && a.harness === b.harness && a.model === b.model && (a.effort ?? null) === (b.effort ?? null);

/** Does a qualification record, unexpired at `now`, keep `config` qualified for `role`? */
const inForce = (q, config, role, now) => same(configOf(q), configOf(config)) && (q.roles ?? []).includes(role) && !(q.expires_at && !(Date.parse(q.expires_at) > now));

/** The identity of a recorded decision's tuple, so a changed tuple at launch is detected. */
export const tupleHash = (choice) => createHash('sha256').update(JSON.stringify(configOf(choice))).digest('hex');

/**
 * Is `record` a valid fallback for `request` now? A record names `{ id, harness, model, effort, roles, consequence,
 * valid_until, authority }`; `orbit router grant fallback` stores this shape. It must be authorized, unexpired, cover
 * the role and the consequence the work requires (as eligibility characterizes it), and still have a current
 * qualification among `qualifications`.
 */
export function validFallback(record, request, { now = Date.now(), qualifications = [] } = {}) {
  const reasons = [];
  if (!record) return { valid: false, reasons: [reason('no-fallback', 'no fallback record for this request')] };
  if (!record.authority) reasons.push(reason('fallback-unauthorized', `fallback ${record.id} names no authority`));
  if (record.valid_until && Date.parse(record.valid_until) <= now) reasons.push(reason('fallback-expired', `fallback ${record.id} expired at ${record.valid_until}`));
  if (!(record.roles ?? []).includes(request.role)) reasons.push(reason('fallback-role', `fallback ${record.id} does not cover role ${request.role}`));
  const need = characterize(request).required_consequence;
  if (!coversConsequence(record.consequence, need)) reasons.push(reason('fallback-consequence', `fallback ${record.id} covers ${record.consequence}, the work is ${need}`));
  if (!qualifications.some((q) => inForce(q, record, request.role, now))) reasons.push(reason('fallback-revoked', `fallback ${record.id}'s qualification is no longer in force`));
  return { valid: reasons.length === 0, reasons };
}

/**
 * Ask the predictor with a deadline. Returns `{ choice, source, reasons, overhead_ms, ignored }`: the predictor's
 * choice when it names an eligible configuration, else the fallback when valid, else no choice (`held`).
 */
export async function boundedPredict(predictor, eligible, { timeoutMs = 2000, fallback = null, request = {}, now = Date.now(), qualifications = [], clock = () => Date.now() } = {}) {
  const started = clock();
  let answer, failure = null;
  try {
    answer = await Promise.race([Promise.resolve().then(() => predictor(eligible.map(configOf))), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs))]);
  } catch (error) { failure = error.message === 'timeout' ? reason('predictor-timeout', `no answer within ${timeoutMs} ms`) : reason('predictor-error', error.message); }
  const overhead_ms = clock() - started;
  const ignored = answer && typeof answer === 'object' ? Object.keys(answer).filter((k) => !['harness', 'model', 'effort'].includes(k)) : [];
  const match = !failure && answer && typeof answer === 'object' ? eligible.find((e) => same(configOf(e), configOf(answer))) : null;
  if (match) return { choice: configOf(match), source: 'predictor', reasons: ignored.length ? [reason('proposal-fields-ignored', `the predictor's ${ignored.join(', ')} cannot change eligibility or grants`)] : [], overhead_ms, ignored };
  if (!failure) failure = answer === undefined || answer === null || typeof answer !== 'object' ? reason('predictor-malformed', 'the predictor returned no configuration') : reason('predictor-invalid', 'the predictor proposed a configuration outside the eligible set');
  const fb = validFallback(fallback, request, { now, qualifications });
  if (fb.valid && eligible.some((e) => same(configOf(e), configOf(fallback)))) {
    return { choice: configOf(fallback), source: 'fallback', reasons: [failure, reason('fallback-used', `the qualified fallback ${fallback.id} covers this request`)], overhead_ms, ignored };
  }
  return { choice: null, source: 'held', reasons: [failure, ...fb.reasons], overhead_ms, ignored };
}

/**
 * The launch guard: only a durably recorded, still-valid decision launches. `recorded` is `{ tuple_hash, source,
 * fallback_id }` as written before launch. Revalidates the qualification (and the fallback, when one was used).
 */
export function launchGuard(decision, { recorded = null, qualifications = [], fallback = null, request = {}, now = Date.now() } = {}) {
  const reasons = [];
  if (!recorded) reasons.push(reason('decision-not-recorded', 'no durable, validated decision was written before launch'));
  else if (!decision?.choice || recorded.tuple_hash !== tupleHash(decision.choice)) reasons.push(reason('tuple-tampered', 'the tuple to launch differs from the recorded decision'));
  if (decision?.receipt) reasons.push(reason('receipt-before-launch', 'a receipt cannot exist before the launch it records'));
  if (decision?.choice && !qualifications.some((q) => inForce(q, decision.choice, request.role, now))) reasons.push(reason('qualification-revoked', 'the chosen configuration is no longer qualified for this role'));
  if (recorded?.source === 'fallback') reasons.push(...validFallback(fallback, request, { now, qualifications }).reasons);
  return { launch: reasons.length === 0, reasons };
}
