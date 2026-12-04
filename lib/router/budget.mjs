// Machine-wide paid unattended ledger. Reservations survive crashes and midnight; unknown is never zero.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
export const budgetFile = (env = process.env) => join(env.HOME || homedir(), '.orbit', 'router', 'paid-usage.json');
export const localDay = (now = Date.now()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const money = n => Number.isFinite(n) && n >= 0;
const initial = () => ({ version: 1, target_usd: 25, ceiling_usd: 75, reservations: {} });
export function readBudget({ env = process.env } = {}) {
  try {
    const s = JSON.parse(readFileSync(budgetFile(env), 'utf8'));
    if (s.version !== 1 || s.target_usd !== 25 || s.ceiling_usd !== 75 || !s.reservations || Array.isArray(s.reservations)) throw new Error('invalid budget ledger');
    for (const r of Object.values(s.reservations)) if (!money(r.amount) || !['reserved', 'settled'].includes(r.state)
      || (r.state === 'settled' && !money(r.spent)) || typeof r.day !== 'string') throw new Error('invalid reservation');
    return s;
  } catch (e) { if (e.code === 'ENOENT') return initial(); throw e; }
}
export function budgetSummary({ env = process.env, now = Date.now(), state = readBudget({ env }) } = {}) {
  const rows = Object.values(state.reservations), day = localDay(now);
  const reserved = rows.filter(r => r.state === 'reserved').reduce((s, r) => s + r.amount, 0);
  // Every unresolved reservation is exposure against the ceiling, whatever its day; the daily target counts only
  // today's, or one left unresolved yesterday would hold every later day over its target.
  const todayReserved = rows.filter(r => r.state === 'reserved' && r.day === day).reduce((s, r) => s + r.amount, 0);
  const spent = rows.filter(r => r.state === 'settled').reduce((s, r) => s + r.spent, 0);
  const today = rows.filter(r => r.state === 'settled' && r.day === day).reduce((s, r) => s + r.spent, 0);
  return { day, target_usd: state.target_usd, ceiling_usd: state.ceiling_usd, spent_usd: spent, reserved_usd: reserved,
    today_usd: today, today_reserved_usd: todayReserved, remaining_usd: state.ceiling_usd - spent - reserved,
    prefer_subscription: today + todayReserved >= state.target_usd, unresolved: rows.filter(r => r.state === 'reserved').length };
}
function transaction(env, fn) {
  return withLock(`${budgetFile(env)}.lock`, () => {
    const state = readBudget({ env }), result = fn(state);
    writeAtomic(budgetFile(env), `${JSON.stringify(state, null, 2)}\n`);
    return result;
  });
}
/** bound must describe enforced maximum exposure, not an estimate or a polling stop. */
export function reservePaid({ id, project, provider, profile, bound, recovery = false, env = process.env, now = Date.now() }) {
  if (!id || !project || !provider) throw new Error('paid reservation needs identity, project and provider');
  if (!bound || !money(bound.usd) || (bound.kind === 'provider-free-allowance' ? bound.usd !== 0 : bound.usd <= 0)
    || !['provider-allowance', 'bounded-request', 'provider-free-allowance'].includes(bound.kind)
    || typeof bound.reference !== 'string' || !bound.reference || !(Date.parse(bound.expires_at) > now)) {
    return { status: 'held', reason: 'paid-exposure-unbounded' };
  }
  return transaction(env, state => {
    const existing = state.reservations[id];
    if (existing) return { status: 'held', reason: 'reservation-already-used', reservation: existing };
    if (bound.kind === 'provider-free-allowance' && Object.values(state.reservations).some(r =>
      r.provider === provider && r.bound?.kind === 'provider-free-allowance' && r.state === 'settled' && r.spent > 0)) {
      return { status: 'held', reason: 'provider-free-allowance-violated' };
    }
    const summary = budgetSummary({ state, now });
    if (bound.usd > summary.remaining_usd) return { status: 'held', reason: 'paid-ceiling', ...summary };
    // Recovery can use the overrun allowance; new work prefers eligible subscription routes in the selector.
    const reservation = { id, project, provider, profile, amount: bound.usd, state: 'reserved', day: localDay(now),
      started_at: new Date(now).toISOString(), recovery, bound: { ...bound } };
    state.reservations[id] = reservation;
    return { status: 'reserved', reservation, prefer_subscription: summary.prefer_subscription };
  });
}
const freeAllowance = r => r.amount === 0 && r.bound?.kind === 'provider-free-allowance';
/** A zero settled without usage (assumed_free) yields to the first real amount; any other settled amount is final. */
const rebill = (r, spent) => r.assumed_free === true && spent != null && spent !== r.spent;
export function settlePaid(id, spent, { env = process.env, now = Date.now(), tokens = null } = {}) {
  if (spent != null && !money(spent)) throw new Error('invalid paid usage');
  return transaction(env, state => {
    const r = state.reservations[id];
    if (!r) return { status: 'unknown-reservation' };
    if (r.state === 'settled' && !rebill(r, spent)) {
      if (spent != null && spent !== r.spent) throw new Error('paid reservation already settled to a different amount');
      return { status: 'already-settled' };
    }
    if (spent == null) {
      // A provider-free allowance's enforced exposure is zero: with no usage reported it settles at zero rather than
      // staying unresolved for good. A later bill still replaces that zero once (rebill) and is reported.
      if (!freeAllowance(r)) { r.tokens = tokens; return { status: 'pending-usage' }; }
      Object.assign(r, { state: 'settled', spent: 0, assumed_free: true, tokens, ended_at: new Date(now).toISOString(), day: localDay(now) });
      return { status: 'settled', released: 0 };
    }
    delete r.assumed_free;
    Object.assign(r, { state: 'settled', spent, tokens, ended_at: new Date(now).toISOString(), day: localDay(now) });
    return { status: spent > r.amount ? 'bound-exceeded' : 'settled', released: Math.max(0, r.amount - spent) };
  });
}

/** Provider billing evidence can settle an unknown reservation; a second contradictory claim never overwrites it. */
export function reconcilePaid(id, spent, reference, { env = process.env, now = Date.now() } = {}) {
  if (!money(spent) || typeof reference !== 'string' || !reference.trim() || reference.length > 2000) throw new Error('paid reconciliation needs a nonnegative amount and provider evidence reference');
  return transaction(env, state => {
    const r = state.reservations[id];
    if (!r) throw new Error('unknown paid reservation');
    if (r.state === 'settled' && !rebill(r, spent)) {
      if (r.spent !== spent) throw new Error('paid reservation already settled to a different amount');
      return { status: 'already-settled', reservation: r };
    }
    delete r.assumed_free;
    Object.assign(r, { state: 'settled', spent, evidence: reference, ended_at: new Date(now).toISOString() });
    return { status: spent > r.amount ? 'bound-exceeded' : 'settled', reservation: r };
  });
}
