// drift.mjs: qualification invalidation on material drift, and retirement (docs/ROUTER.md, "Data boundary and drift";
// the design baseline, R15). A qualification record may pin what it was qualified against: `pinned: { build,
// alias_target, effort_semantics, permissions }`. When the observed build, the model an alias resolves to, the
// harness's effort semantics or the permissions differ, the record stops making the configuration eligible until it
// is requalified. Retirement removes a configuration from new selection; its history stays queryable.
import { reason } from './eligibility.mjs';

const configOf = q => `${q.harness}/${q.model}@${q.effort ?? 'default'}`;

/**
 * Split `qualifications` into `valid` and `invalidated` against `observed`: `{ builds: { <harness>: version },
 * aliases: { <model>: resolved }, effortSemantics: { <harness>: version }, permissions: { <harness>: [...] } }`.
 * A pinned field with no observation is unknown and invalidates too: drift cannot be ruled out.
 */
export function driftCheck(qualifications, observed = {}) {
  const valid = [], invalidated = [];
  for (const q of qualifications) {
    const pin = q.pinned ?? {}, reasons = [];
    const check = (field, seen, label) => {
      if (pin[field] === undefined) return;
      if (seen === undefined) reasons.push(reason('drift-unknown', `${label} for ${configOf(q)} is not observed; requalify before automatic use`));
      else if (JSON.stringify(seen) !== JSON.stringify(pin[field])) reasons.push(reason('drift', `${label} changed from ${JSON.stringify(pin[field])} to ${JSON.stringify(seen)} for ${configOf(q)}`));
    };
    check('build', observed.builds?.[q.harness], 'the harness build');
    check('alias_target', observed.aliases?.[q.model], 'the model the alias resolves to');
    check('effort_semantics', observed.effortSemantics?.[q.harness], 'the effort semantics');
    check('permissions', observed.permissions?.[q.harness], 'the permissions');
    (reasons.length ? invalidated : valid).push(reasons.length ? { qualification: q, reasons } : q);
  }
  return { valid, invalidated };
}

/** A retirement record: the configuration, when and by whom. Nothing is deleted. */
export const retirement = (config, { at, by, reference }) => ({ harness: config.harness, model: config.model, effort: config.effort ?? null, at, by, reference });

const matches = (x, r) => x.harness === r.harness && x.model === r.model && (r.effort === null || (x.effort ?? null) === r.effort);

/** The roster and qualifications for new selection: retired configurations are left out. */
export function forSelection({ roster = [], qualifications = [] }, retirements = []) {
  return {
    roster: roster.filter(m => !retirements.some(r => r.harness === m.harness && r.model === m.id)),
    qualifications: qualifications.filter(q => !retirements.some(r => matches(q, r))),
  };
}

/** History stays queryable after retirement: every ledger row for the configuration, retired or not. */
export const historyFor = (ledger, config) => ledger.filter(r => r.harness === config.harness && r.model === config.model);
