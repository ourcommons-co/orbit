// acceptance.mjs: the independent acceptance contract for routed work (docs/ROUTER.md, "Independent acceptance"; the
// design baseline, "Evaluation, acceptance and recovery", R08 and R17). A trusted requirements owner prepares the
// contract before candidate execution; only that owner approves a new version. Acceptance is decided from evidence
// tied to the contract's hash, and only independent evidence can satisfy it: a worker's own tests, statements or
// edited criteria never certify its work. Implementation correctness and product benefit stay separate verdicts.
// Pure functions over caller-supplied records: nothing runs a check, reads a file or calls a model.
import { createHash } from 'node:crypto';
import { reason } from './eligibility.mjs';

const canonical = (value) => Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
    : JSON.stringify(value);
const FIELDS = ['id', 'version', 'owner', 'behaviors', 'invariants', 'negative_cases', 'consequence', 'required_evidence', 'unobservable'];

/** The contract's identity: a hash over its content fields, so any edit to a criterion or case changes it. */
export const contractHash = (contract) => createHash('sha256').update(canonical(Object.fromEntries(FIELDS.map(k => [k, contract[k] ?? null])))).digest('hex');

/**
 * A proposed new version of a contract: accepted only when the contract's owner approves it. A worker may propose
 * (adding a test, changing a criterion); the original version stays authoritative until the owner approves.
 */
export function reviseContract(current, proposed, { approved_by = null } = {}) {
  if (!approved_by || approved_by !== current.owner) {
    return { contract: current, changed: false, reasons: [reason('contract-change-unapproved', `a change to ${current.id} v${current.version} needs ${current.owner}'s approval; the original stays authoritative`)] };
  }
  const next = { ...proposed, id: current.id, owner: current.owner, version: current.version + 1 };
  return { contract: next, changed: true, reasons: [reason('contract-revised', `${current.owner} approved ${current.id} v${next.version}; artifacts evaluated under v${current.version} need re-evaluation`)] };
}

/**
 * The acceptance state of one attempt under `contract`. `evidence` items are `{ kind, source, pass, contract_hash }`:
 * `source` is `independent` (an evaluator other than the worker, including required CI and negative checks) or
 * `worker`; `pass` is true, false or null (inconclusive). Each `contract.required_evidence` kind must be met by an
 * independent item for this contract's hash. Any failing independent item fails the attempt.
 */
export function evaluate(contract, evidence = []) {
  const hash = contractHash(contract);
  const current = evidence.filter(e => e.contract_hash === hash);
  const stale = evidence.filter(e => e.contract_hash !== hash);
  const independent = current.filter(e => e.source === 'independent');
  const reasons = [];
  if (stale.length) reasons.push(reason('evidence-other-contract', `${stale.length} evidence item(s) name another contract version and do not count`));
  const ignoredWorker = current.filter(e => e.source !== 'independent');
  if (ignoredWorker.length) reasons.push(reason('worker-evidence-not-acceptance', `${ignoredWorker.length} worker-sourced item(s) are recorded, never acceptance`));
  const failed = independent.filter(e => e.pass === false);
  if (failed.length) return { state: 'failed', contract_hash: hash, reasons: [...reasons, ...failed.map(e => reason('independent-check-failed', `${e.kind} failed`))] };
  const missing = (contract.required_evidence ?? []).filter(kind => !independent.some(e => e.kind === kind && e.pass === true));
  if (missing.length) {
    const unsure = missing.filter(kind => independent.some(e => e.kind === kind && e.pass === null));
    return { state: 'evaluation-pending', contract_hash: hash, missing, reasons: [...reasons, reason('evidence-missing', `no passing independent ${missing.join(', ')}${unsure.length ? ` (${unsure.join(', ')} inconclusive)` : ''}`)] };
  }
  return { state: 'provisionally-accepted', contract_hash: hash, reasons: [...reasons, reason('independent-evidence-met', `every required independent check passed for ${contract.id} v${contract.version}`)] };
}

/**
 * Product benefit (G4), separate from implementation correctness (G1). `comparison` is `{ n, required_n, margin,
 * quality_delta, quality_lower_bound, resource_gain, meaningful_gain }`: with no agreed margin or meaningful gain, or a
 * sample below its required size, the verdict is inconclusive however green the implementation tests are.
 */
export function benefitVerdict(comparison = {}, { implementation = null } = {}) {
  const base = { implementation: implementation ?? 'unknown' };
  if (comparison.margin == null || comparison.meaningful_gain == null) return { ...base, benefit: 'inconclusive', reasons: [reason('policy-missing', 'no agreed quality margin or meaningful resource gain: G4 cannot be decided')] };
  if (!(comparison.n >= (comparison.required_n ?? Infinity))) return { ...base, benefit: 'inconclusive', reasons: [reason('underpowered', `n ${comparison.n ?? 0} below the required ${comparison.required_n ?? 'unset'}`)] };
  if (comparison.quality_delta < 0 && comparison.quality_lower_bound < -comparison.margin) return { ...base, benefit: 'no-go', reasons: [reason('quality-regression', `quality falls below the agreed margin of ${comparison.margin}`)] };
  if (!(comparison.quality_lower_bound >= -comparison.margin)) return { ...base, benefit: 'inconclusive', reasons: [reason('imprecise', 'the quality bound does not clear the agreed margin')] };
  if (!(comparison.resource_gain >= comparison.meaningful_gain)) return { ...base, benefit: 'inconclusive', reasons: [reason('gain-not-material', `resource gain ${comparison.resource_gain} below the meaningful ${comparison.meaningful_gain}`)] };
  return { ...base, benefit: 'go', reasons: [reason('benefit-shown', 'quality within margin and a material resource gain')] };
}

/**
 * Promotion on the complete path: `{ first_call, repair, defects, accepted }` per side. A candidate that is cheaper
 * on its first call but worse once defects and repair are counted is refused.
 */
export function promotion(candidate, incumbent) {
  const measured = value => Number.isFinite(value) && value >= 0;
  const total = p => measured(p.first_call) && measured(p.repair) ? p.first_call + p.repair : null;
  const candidateCost = total(candidate), incumbentCost = total(incumbent);
  const defectRate = (p) => (p.accepted ? (p.defects ?? 0) / p.accepted : Infinity);
  const reasons = [];
  if (defectRate(candidate) > defectRate(incumbent)) reasons.push(reason('defects-worse', `defects per accepted unit ${defectRate(candidate)} vs ${defectRate(incumbent)}`));
  if (candidateCost === null || incumbentCost === null) reasons.push(reason('complete-path-cost-unknown', 'first-call and repair costs must be known on both sides'));
  else if (candidateCost > incumbentCost) reasons.push(reason('complete-path-costlier', `first call plus repair ${candidateCost} vs ${incumbentCost}`));
  const firstCheaper = measured(candidate.first_call) && measured(incumbent.first_call) && candidate.first_call < incumbent.first_call;
  if (reasons.length) return { promote: false, reasons: [...reasons, ...(firstCheaper ? [reason('first-call-saving-not-enough', 'a cheaper first call does not offset the complete path')] : [])] };
  return { promote: true, reasons: [reason('complete-path-holds', 'defects and complete-path resources no worse than the incumbent')] };
}
