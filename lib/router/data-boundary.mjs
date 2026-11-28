// data-boundary.mjs: what a decision-only predictor service may see and what may come back (docs/ROUTER.md, "Data
// boundary and drift"; the design baseline, R14). A service declares the fields it asks for; it gets only fields the
// policy allows, or nothing and a visible abstention. Its answer is reduced to a configuration from the eligible set;
// any other content, and any task or predictor text that claims authority, stays data: it never admits a model,
// qualifies a role or marks work correct. Labels count as trusted only from a trusted provenance.
import { reason } from './eligibility.mjs';

/** The fields a decision-only service may receive by default: the work's declared shape, never its text. */
export const DEFAULT_ALLOWED = Object.freeze(['role', 'boundary', 'declared', 'requires', 'eligible']);
export const TRUSTED_PROVENANCE = Object.freeze(['operator', 'gate', 'qualification-review', 'requirements-owner']);

/** The service's input: only allowed fields, or `{ input: null, abstained: true }` when it asks for any other. */
export function predictorInput(request, eligible, { requested = DEFAULT_ALLOWED, allowed = DEFAULT_ALLOWED } = {}) {
  const disallowed = requested.filter(f => !allowed.includes(f));
  if (disallowed.length) return { input: null, abstained: true, reasons: [reason('disallowed-fields', `the service asked for ${disallowed.join(', ')}; nothing is sent and prediction abstains`)] };
  const source = { role: request.role, boundary: request.boundary, declared: request.declared, requires: request.requires, eligible: eligible.map(c => ({ harness: c.harness, model: c.model, effort: c.effort ?? null })) };
  return { input: Object.fromEntries(requested.map(f => [f, structuredClone(source[f] ?? null)])), abstained: false, reasons: [] };
}

/** Reduce a service's answer to one eligible configuration; everything else it returned is ignored. */
export function predictorChoice(answer, eligible) {
  const pick = answer && typeof answer === 'object' ? { harness: answer.harness, model: answer.model, effort: answer.effort ?? null } : null;
  const match = pick && eligible.find(c => c.harness === pick.harness && c.model === pick.model && (c.effort ?? null) === pick.effort);
  const extra = answer && typeof answer === 'object' ? Object.keys(answer).filter(k => !['harness', 'model', 'effort'].includes(k)) : [];
  return { choice: match ? { ...match } : null, ignored: extra };
}

/**
 * S1's `ctx.predictor` for a decision-only service: `service.fields` declares what it asks for and `service.predict`
 * answers. An abstention returns no configuration, so `route` refuses visibly (`predictor-invalid`) and the caller
 * keeps its trusted path. `log` collects what was sent, abstained or ignored, for the decision record.
 */
export function boundedPredictor(service, request, { allowed = DEFAULT_ALLOWED, log = [] } = {}) {
  return (eligible) => {
    const { input, abstained, reasons } = predictorInput(request, eligible, { requested: service.fields ?? DEFAULT_ALLOWED, allowed });
    if (abstained) { log.push({ abstained: true, reasons }); return null; }
    const { choice, ignored } = predictorChoice(service.predict(input), eligible);
    log.push({ sent: Object.keys(input), choice, ignored });
    return choice;
  };
}

/** A label (admission, qualification, acceptance) is trusted only from a trusted provenance; text is never one. */
export function trustedLabel(label) {
  const kind = label?.provenance?.kind;
  if (TRUSTED_PROVENANCE.includes(kind) && typeof label.provenance.ref === 'string' && label.provenance.ref) return { trusted: true, reasons: [] };
  return { trusted: false, reasons: [reason('untrusted-provenance', `a ${label?.kind ?? 'label'} from ${kind ?? 'unknown provenance'} is data, not authority`)] };
}
