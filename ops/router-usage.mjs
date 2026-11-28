// Read-only account credit and machine-wide router accounting. Never an admission gate.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { proxyFetch } from '../lib/proxy-fetch.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { readBudget, budgetSummary } from '../lib/router/budget.mjs';
import { jevMonth } from '../lib/router/jev-meter.mjs';
import { providerKey } from '../lib/router/provider-key.mjs';

const TTL = 15 * 60_000;
const money = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const usd = n => `$${n.toFixed(3).replace(/0$/, '')}`;
const json = file => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

/** Official GET /user/balance; cache only validated fields, never response bodies or credentials.
 * Claim each refresh synchronously before I/O, so concurrent panes and failures are throttled too.
 * A changed credential cannot display another account's cached balance. */
export async function deepseekCredit({ env = process.env, now = Date.now(), minutes = 15, fetcher = proxyFetch, dir = process.cwd() } = {}) {
  const key = providerKey('deepseek', { env, dir });
  if (!key) return { summary: 'credit unknown · API key unavailable', windows: [] };
  const identity = createHash('sha256').update(key).digest('hex');
  const file = join(env.HOME || homedir(), '.cache', 'orbit', 'deepseek-credit.json');
  const read = () => { const c = json(file); return c?.identity === identity ? c : {}; };
  let cached = read(), claimed = false;
  if (minutes > 0) {
    try {
      withLock(`${file}.lock`, () => {
        cached = read();
        if (Number.isFinite(cached.attempted_at) && now - cached.attempted_at < minutes * 60_000) return;
        cached = { ...cached, identity, attempted_at: now };
        writeAtomic(file, JSON.stringify(cached)); claimed = true;
      }, { retries: 0 });
      if (claimed) {
        const response = await fetcher('https://api.deepseek.com/user/balance', {
          headers: { Authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(4000),
        }, { env });
        if (!response.ok) throw new Error('balance unavailable');
        const body = await response.json();
        const balances = body?.balance_infos?.map(b => ({ currency: b.currency,
          balance: typeof b.total_balance === 'string' && b.total_balance.trim() ? Number(b.total_balance) : NaN }));
        if (typeof body?.is_available !== 'boolean' || !balances?.length || !balances.every(b =>
          ['USD', 'CNY'].includes(b.currency) && money(b.balance))) throw new Error('invalid balance');
        cached = { identity, attempted_at: now, at: now, available: body.is_available, balances };
        // A request for an old credential must not overwrite a newer account's cache.
        withLock(`${file}.lock`, () => { if (json(file)?.identity === identity) writeAtomic(file, JSON.stringify(cached)); }, { retries: 0 });
      }
    } catch { /* Best effort: retain the last good reading, explicitly aged below. */ }
  }
  const valid = Number.isFinite(cached.at) && typeof cached.available === 'boolean' && Array.isArray(cached.balances)
    && cached.balances.length && cached.balances.every(b => ['USD', 'CNY'].includes(b.currency) && money(b.balance));
  if (!valid) return { summary: 'credit unknown · balance unavailable', windows: [] };
  const stale = now - cached.at >= Math.max(TTL, minutes * 60_000) || cached.attempted_at > cached.at;
  return { as_of: cached.at, balances: cached.balances, stale, summary: `${cached.balances.map(b => `${b.currency} ${b.balance.toFixed(2)}`).join(' + ')} credit remaining${
    stale ? ' · stale' : cached.available ? '' : ' · provider reports unavailable'}`,
  windows: !stale && !cached.available ? [{ label: 'credit', pct: null, blocked: true, note: 'provider reports unavailable' }] : [] };
}

/** Tokens a receipt counted across its buckets, as a daily token allowance counts them; 0 when it has none. */
const tokensOf = t => (t && typeof t === 'object' ? Object.values(t).filter(v => Number.isFinite(v) && v >= 0).reduce((a, b) => a + b, 0) : 0);
const count = n => (n < 1e3 ? String(n) : n < 1e6 ? `${(n / 1e3).toFixed(1)}K` : `${(n / 1e6).toFixed(1)}M`);
const window = (label, used, limit, spend, { resets_at = null, warn_only = true } = {}) => ({ label, used, limit,
  pct: Math.round(used / limit * 100), spend, ...(resets_at ? { resets_at } : {}), ...(warn_only ? { warn_only: true } : {}) });
/** The next start of a month on its reset day, local time. */
function nextMonthReset(now, day) {
  const d = new Date(now), at = new Date(d.getFullYear(), d.getMonth(), day).getTime();
  return at > now ? at : new Date(d.getFullYear(), d.getMonth() + 1, day).getTime();
}
const nextUtcMidnight = now => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };

/** Settled spend and unresolved exposure are different quantities. No account-wide percentage is inferred
 * from this machine's receipts, and absent receipts never mean a provider has had zero usage. A bar's denominator is
 * only ever a limit the operator states in the machine file's `accounts` (ops/tokens.mjs); without one, words. */
export async function routerUsage(options = {}) {
  const { env = process.env, now = Date.now(), accounts = {} } = options;
  let state;
  try { state = readBudget({ env }); } catch { state = null; }
  const rows = state ? Object.values(state.reservations) : [];
  const own = provider => rows.filter(r => r.provider === provider);
  const unknown = list => { const n = list.filter(r => r.state === 'reserved').length; return n ? ` · ${n} usage unknown` : ''; };
  const money = list => `${usd(list.filter(r => r.state === 'settled').reduce((n, r) => n + r.spent, 0))} settled · ${
    usd(list.filter(r => r.state === 'reserved').reduce((n, r) => n + r.amount, 0))} reserved${unknown(list)}`;
  const receipts = list => (!state ? 'local usage unavailable · ledger unreadable' : !list.length ? 'no local router usage recorded' : money(list));

  // DeepSeek: the provider's own balance, against the prepaid budget the operator states.
  const { balances, stale, ...credit } = await deepseekCredit(options);
  const deepseek = { name: 'deepseek', title: 'DeepSeek', status: 'ok', ...credit, note: `${receipts(own('deepseek'))} · local router receipts only` };
  const budget = accounts.deepseek?.budget_usd, balance = balances?.find(b => b.currency === 'USD')?.balance;
  if (budget && Number.isFinite(balance) && !stale) {
    deepseek.windows = [window('cr', Math.max(0, budget - balance), budget, `${usd(balance)} left of ${usd(budget)}`), ...deepseek.windows];
    delete deepseek.summary;
  }

  // Beam: tokens on receipts settled since 00:00 UTC, when Reflection's daily allowance resets.
  const beamRows = own('reflection'), dayStart = nextUtcMidnight(now) - 86_400_000;
  const today = beamRows.filter(r => r.state === 'settled' && Date.parse(r.ended_at) >= dayStart).reduce((n, r) => n + tokensOf(r.tokens), 0);
  const beam = { name: 'beam', title: 'Beam', status: 'ok', windows: [],
    note: "Local router receipts only; Mirror's own dispatches and Reflection's remaining count are not read." };
  if (accounts.reflection && state) beam.windows = [window('day', today, accounts.reflection.tokens,
    `${count(today)} of ${count(accounts.reflection.tokens)} tokens${unknown(beamRows)}`, { resets_at: nextUtcMidnight(now) })];
  else beam.summary = beamRows.length ? `${count(today)} tokens today · ${money(beamRows)}` : receipts(beamRows);

  // Jev: this machine's meter of billed input tokens this month, against the allowance the operator states.
  const month = jevMonth({ env, now }), jevRows = own('typesafe'), allowance = accounts.typesafe;
  const jev = { name: 'jev', title: 'Jev', status: 'ok', windows: [],
    note: `Local meter of TypeSafe input tokens at USD0.042/M on this machine, ${count(month.input_tokens)} tokens in ${month.requests} requests; TypeSafe reports no usage.` };
  if (allowance) jev.windows = [window('mo', month.usd, allowance.usd, `${usd(month.usd)} of ${usd(allowance.usd)}${unknown(jevRows)}`,
    { resets_at: nextMonthReset(now, allowance.resets_day ?? 1) })];
  else jev.summary = month.requests || jevRows.length ? `${usd(month.usd)} this month${unknown(jevRows)} · no allowance set` : 'no Jev usage metered this month';

  const providers = [deepseek, beam, jev];
  if (rows.length) {
    const s = budgetSummary({ state, now }), open = s.unresolved ? ` · ${s.unresolved} usage unknown` : '';
    const day = s.today_usd + s.reserved_usd, total = s.spent_usd + s.reserved_usd;
    providers.push({ name: 'router', title: 'Router paid budget', status: 'ok',
      note: `Machine-wide router accounting: ${usd(s.spent_usd)} settled · ${usd(s.reserved_usd)} reserved${open}; subscription estimates excluded. Day target prefers subscriptions; total is the ceiling.`,
      windows: [window('day', day, s.target_usd, `${usd(day)} of ${usd(s.target_usd)}`),
        window('total', total, s.ceiling_usd, `${usd(total)} of ${usd(s.ceiling_usd)}${open}`, { warn_only: false })] });
  }
  return providers;
}
