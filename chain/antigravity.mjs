// antigravity.mjs: the usage reader for an Antigravity run (NF-MWWRKC0OCHUR), the way chain/mirror.mjs reads Mirror.
// Every fact about agy's stream comes from lib/antigravity-adapter.mjs; this module prices what it reports with
// chain/prices.json. agy reports tokens and never dollars, so the cost is an estimate from Google's list prices, and
// null whenever the usage or the model's price is unknown: never zero.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validRunId } from '../plugin/lib/paths.mjs';
import { HARNESSES } from './harnesses.mjs';
import { readStream } from '../lib/antigravity-adapter.mjs';
import { PRICES, priceFor } from './usage.mjs';

/** Orbit's four buckets priced for `model`, in dollars, or null when usage or the price is unknown. Cache writes are not billed. */
export function antigravityCost(tokens, model, table = PRICES) {
  const p = priceFor(model, table);
  if (!tokens || !p) return null;
  return Math.round(tokens.input * p.input + tokens.cache_read * p.cache_read + tokens.output * p.output) / 1e6;
}

/** A run's usage from its stream-json events: { tokens, model, cost_usd }, or null when the stream reports none. */
export function antigravityRunUsage(events, model, table = PRICES, session = null) {
  const { usage, model: reported, conversation } = readStream(events);
  if (!usage || (session && conversation !== session)) return null;
  const priced = reported ?? model;
  return { tokens: usage, model: priced, cost_usd: antigravityCost(usage, priced, table) };
}

/** Read the unit's stdout stream. Inside the unit, the launcher supplies its run and unit coordinates. */
export function antigravitySessionUsage(session, { log, model, env = process.env } = {}) {
  if (!HARNESSES.antigravity.session_id.test(session ?? '')) return null;
  if (!log && env.CHAIN_RUNS_DIR && validRunId(env.CHAIN_RUN_ID) && /^\d+$/.test(env.CHAIN_UNIT ?? '')) {
    log = join(env.CHAIN_RUNS_DIR, env.CHAIN_RUN_ID, `agent-${env.CHAIN_UNIT}-${session}.log`);
  }
  if (!log) return null;
  try { return antigravityRunUsage(readFileSync(log, 'utf8'), model, PRICES, session); }
  catch { return null; }
}
