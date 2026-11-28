// reservations.mjs: resource reservations against an explicit grant (docs/ROUTER.md, "Reservations and episodes"; the
// design baseline, "Quality priority and resource limits", R07). A hard grant reserves before launch and holds when
// the next permitted attempt cannot fit; an advisory target only warns and never changes the qualified choice.
// Siblings share one allowance through a revision check, so a race for room enough for one reserves exactly one.
// Cancellation and settlement release unused room once and keep what was spent; an extension is a new grant version
// that rewrites no earlier spending. Unknown usage is never zero. State is plain data the caller persists.
import { reason } from './eligibility.mjs';

const copy = (v) => structuredClone(v);

export class Allowance {
  /** `grant`: `{ version, limit, unit, advisory_target?, approved_bound? }`; `limit` null means no hard grant. */
  constructor(grant, state = null) {
    this.state = state ? copy(state) : { revision: 0, grants: [copy(grant)], reservations: {}, spent: 0 };
  }
  save() { return copy(this.state); }
  get grant() { return this.state.grants.at(-1); }
  /** Room left under the hard grant, counting live reservations and everything spent. */
  remaining() {
    const held = Object.values(this.state.reservations).filter((r) => r.state === 'reserved').reduce((n, r) => n + r.amount, 0);
    return this.grant.limit === null ? Infinity : this.grant.limit - this.state.spent - held;
  }

  /**
   * Reserve `amount` for `id` against the revision the caller read. A stale revision is a conflict: the caller rereads
   * and retries, so two siblings cannot both take the last room. `amount` null (no estimate) holds unless the grant
   * carries an approved conservative bound.
   */
  reserve(id, amount, { expectedRevision } = {}) {
    if (expectedRevision !== undefined && expectedRevision !== this.state.revision) return { status: 'conflict', revision: this.state.revision, reasons: [reason('allowance-changed', 'another reservation changed the allowance; reread and retry')] };
    if (this.state.reservations[id]) return { status: 'existing', reasons: [] };
    const estimate = amount ?? this.grant.approved_bound ?? null;
    if (estimate === null) return { status: 'hold', reasons: [reason('telemetry-missing', 'no usage estimate and no approved bound: the reservation cannot be established')] };
    if (estimate > this.remaining()) return { status: 'hold', reasons: [reason('hard-limit', `${estimate} ${this.grant.unit} does not fit the ${this.remaining()} left under grant v${this.grant.version}; propose an extension or a qualified alternative`)] };
    this.state.reservations[id] = { amount: estimate, state: 'reserved', grant_version: this.grant.version };
    this.state.revision += 1;
    const after = this.state.spent + this.reservedTotal();
    const warn = this.grant.advisory_target != null && after > this.grant.advisory_target;
    return { status: 'reserved', revision: this.state.revision, reasons: warn ? [reason('advisory-target', `the advisory target of ${this.grant.advisory_target} ${this.grant.unit} is crossed; the qualified choice continues`)] : [] };
  }

  reservedTotal() { return Object.values(this.state.reservations).filter((r) => r.state === 'reserved').reduce((n, r) => n + r.amount, 0); }

  /** Settle or cancel `id` with what it actually spent (null: unknown, kept open). Idempotent: the unused room returns once. */
  settle(id, spent) {
    const r = this.state.reservations[id];
    if (!r) return { status: 'unknown-reservation', reasons: [reason('unknown-reservation', `${id} was never reserved`)] };
    if (r.state === 'settled') return { status: 'already-settled', reasons: [] };
    if (spent === null || spent === undefined) return { status: 'pending-usage', reasons: [reason('usage-delayed', `${id}'s usage is not known yet; its reservation stays held`)] };
    r.state = 'settled'; r.spent = spent;
    this.state.spent += spent;
    this.state.revision += 1;
    return { status: 'settled', released: Math.max(0, r.amount - spent), reasons: spent > r.amount ? [reason('overshoot', `${id} spent ${spent}, above its reservation of ${r.amount}`)] : [] };
  }

  /** A new hard grant version, authorized explicitly; earlier spending and reservations are kept as they were. */
  extend(limit, { authorized_by } = {}) {
    if (!authorized_by) return { status: 'refused', reasons: [reason('extension-unauthorized', 'an extension needs an explicit authorizer; none is invented')] };
    this.state.grants.push({ ...this.grant, version: this.grant.version + 1, limit, authorized_by });
    this.state.revision += 1;
    return { status: 'extended', version: this.grant.version, reasons: [] };
  }
}

/**
 * Apply a reservation result to a Router decision: an advisory warning keeps the choice; a hold keeps it too but
 * marks the decision held, so nothing downshifts to a cheaper configuration to fit.
 */
export function withReservation(decision, reservation) {
  if (reservation.status === 'reserved') return { ...decision, reservation: { status: 'reserved', reasons: reservation.reasons } };
  return { ...decision, outcome: 'held', reservation: { status: reservation.status, reasons: reservation.reasons } };
}
