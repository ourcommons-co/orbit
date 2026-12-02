// Machine-wide router accounting, read-only. Never an admission gate. Until BF-MX3WI4TYVTEF it also read DeepSeek's
// prepaid balance from the provider (sending DEEPSEEK_API_KEY) and drew a Beam row from local receipts; DeepSeek is
// retired, and Beam's dollars, like every paid provider's, are in the Router paid budget below.
import { readBudget, budgetSummary } from '../lib/router/budget.mjs';

const usd = n => `$${n.toFixed(3).replace(/0$/, '')}`;
const window = (label, used, limit, spend, { warn_only = true } = {}) => ({ label, used, limit,
  pct: Math.round(used / limit * 100), spend, ...(warn_only ? { warn_only: true } : {}) });

/**
 * The Router paid budget: every reservation in ~/.orbit/router/paid-usage.json, whatever its provider (a legacy DeepSeek
 * one included), against the machine's daily target and total ceiling. The day window holds today's settled spend and
 * today's unresolved reservations; the total holds every unresolved reservation, whatever its day. Settled spend and
 * unresolved exposure are different quantities, and no account-wide percentage is inferred from this machine's receipts.
 * No row while the ledger holds no launch, or cannot be read.
 */
export async function routerUsage(options = {}) {
  const { env = process.env, now = Date.now() } = options;
  let state;
  try { state = readBudget({ env }); } catch { state = null; }
  const rows = state ? Object.values(state.reservations) : [];
  const providers = [];
  if (rows.length) {
    const s = budgetSummary({ state, now }), open = s.unresolved ? ` · ${s.unresolved} usage unknown` : '';
    const day = s.today_usd + s.today_reserved_usd, total = s.spent_usd + s.reserved_usd;
    providers.push({ name: 'router', title: 'Router paid budget', status: 'ok',
      note: `Machine-wide router accounting: ${usd(s.spent_usd)} settled · ${usd(s.reserved_usd)} reserved${open}; subscription estimates excluded. Day target prefers subscriptions; total is the ceiling.`,
      windows: [window('day', day, s.target_usd, `${usd(day)} of ${usd(s.target_usd)}`),
        window('total', total, s.ceiling_usd, `${usd(total)} of ${usd(s.ceiling_usd)}${open}`, { warn_only: false })] });
  }
  return providers;
}
