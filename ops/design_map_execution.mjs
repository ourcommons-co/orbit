// Provider-specific accounting and execution policy. No token-to-dollar estimates.
import { harness, isHarness } from '../chain/harnesses.mjs';

export const CODEX_REFRESH_LIMITS = Object.freeze({ maxTurns: 24, timeout: 120000, budgetMs: 600000 });
export const CODEX_QUOTA_MAX_AGE_MS = 15 * 60 * 1000;
export function executionPolicy(provider = 'claude') {
  if (!isHarness(provider)) throw new Error('--provider is claude or codex');
  const row = harness(provider);
  // A read-only turn needs the harness's sandbox translation; one without it (Mirror) is refused here, never run
  // through another harness's branch.
  if (row.sandbox === null) throw new Error(`--provider ${provider} has no qualified read-only mode: the design-map refresh runs on claude or codex`);
  return { provider, metering: row.metering, bounded: row.time_limited,
    model: provider === 'claude' ? 'haiku' : row.default_model,
    requiredWindows: provider === 'claude' ? ['7d', '5h'] : ['7d'] };
}
export function sumCosts(rows) {
  let total = 0, unknown = false;
  for (const row of rows) {
    if (row.cost_usd == null) { unknown = true; continue; }
    if (typeof row.cost_usd !== 'number' || !Number.isFinite(row.cost_usd) || row.cost_usd < 0) throw new Error('invalid provider cost');
    total += row.cost_usd;
  }
  return unknown ? null : total;
}
export function decodeTurn(provider, result) {
  if (provider === 'codex') {
    const events = result.stdout.split('\n').filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
    const failure = events.find(e => ['error', 'turn.failed'].includes(e.type));
    return { output: result.reply ?? null, cost_usd: null,
      usage: events.findLast(e => e.type === 'turn.completed')?.usage ?? null,
      error: failure ? JSON.stringify(failure) : null };
  }
  let body; try { body = JSON.parse(result.stdout); } catch { body = {}; }
  const cost = body?.total_cost_usd ?? null;
  sumCosts([{ cost_usd: cost }]);
  return { output: body?.structured_output ?? null, cost_usd: cost, usage: body?.usage ?? null,
    error: cost === null ? 'provider dollar cost unknown; cannot enforce dollar cap' : null };
}
export function quotaReason(reading, options = {}) {
  const policy = executionPolicy(options.provider);
  if (!reading || typeof reading !== 'object') throw new Error('headroom unreadable');
  for (const blocks of [reading.block, reading.blocks]) if (blocks?.length || blocks && !Array.isArray(blocks) && Object.keys(blocks).length)
    return 'headroom blocks: ' + JSON.stringify(blocks);
  const rows = reading.readings?.[policy.provider]?.windows;
  if (!Array.isArray(rows)) throw new Error(`headroom unreadable: ${policy.provider} windows missing`);
  if (policy.bounded) {
    const at = reading.readings[policy.provider].as_of, now = Date.now();
    if (typeof at !== 'number' || !Number.isFinite(at) || at > now || now - at > CODEX_QUOTA_MAX_AGE_MS)
      throw new Error('headroom unreadable: fresh Codex quota required (missing timestamp or stale reading; maximum age 15 minutes)');
  }
  const windows = Object.fromEntries(rows.map(w => [w.label, w.pct]));
  const required = new Set([...policy.requiredWindows, ...('5h' in windows ? ['5h'] : [])]);
  if (![...required].every(k => typeof windows[k] === 'number' && Number.isFinite(windows[k]) && windows[k] >= 0 && windows[k] <= 100))
    throw new Error(`headroom unreadable: ${policy.provider} ${[...required].join(' and ')} percentages required`);
  const max7d = options.max7d ?? 80;
  if (windows['7d'] > max7d || windows['5h'] > 90)
    return `headroom: ${policy.provider} 7d ${windows['7d']}%, 5h ${windows['5h'] ?? 'unreported'}% (limits ${max7d}% and 90%)`;
  return null;
}
// One object shared across distillation, repair and retry passes. Reservations happen
// immediately before launch; time spent reading quota also counts against the deadline.
export function executionBudget(options = {}) {
  const bounds = {};
  for (const [key, ceiling] of Object.entries(CODEX_REFRESH_LIMITS)) {
    const value = options[key] ?? ceiling;
    if (!Number.isSafeInteger(value) || value < 1 || value > ceiling) throw new Error(`invalid Codex ${key}: 1..${ceiling}`);
    bounds[key] = value;
  }
  return { ...bounds, turns: 0, deadline: Date.now() + bounds.budgetMs, stop: null };
}
export function budgetReason(budget) {
  if (!budget) return null;
  return budget.stop ?? (Date.now() >= budget.deadline ? 'Codex elapsed execution budget exhausted' :
    budget.turns >= budget.maxTurns ? 'Codex turn budget exhausted' : null);
}
