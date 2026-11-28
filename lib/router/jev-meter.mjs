// Machine-wide Jev meter: billed input tokens per calendar month, from every TypeSafe System One response. TypeSafe has no
// usage or balance endpoint, so this is the only reading of Jev spend; it is a local estimate, never an admission gate.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';

/** https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost: USD0.042 per million input tokens, output free. */
export const JEV_USD_PER_MTOK = 0.042;
export const jevUsd = (tokens, usdPerMillion = JEV_USD_PER_MTOK) => tokens * usdPerMillion / 1e6;
export const meterFile = (env = process.env) => join(env.HOME || homedir(), '.orbit', 'router', 'jev-usage.json');
/** The local calendar month, as the paid ledger keys its days. */
export const localMonth = (now = Date.now()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const count = n => Number.isInteger(n) && n >= 0;

/** { version, months: { 'YYYY-MM': { input_tokens, requests } } }; a missing or damaged file reads as empty. */
export function readMeter({ env = process.env } = {}) {
  try {
    const s = JSON.parse(readFileSync(meterFile(env), 'utf8'));
    if (s.version !== 1 || !s.months || typeof s.months !== 'object' || Array.isArray(s.months)) throw new Error('invalid');
    for (const m of Object.values(s.months)) if (!count(m?.input_tokens) || !count(m?.requests)) throw new Error('invalid');
    return s;
  } catch { return { version: 1, months: {} }; }
}

export function recordJevUsage(tokens, { env = process.env, now = Date.now() } = {}) {
  if (!count(tokens)) return;
  withLock(`${meterFile(env)}.lock`, () => {
    const s = readMeter({ env }), key = localMonth(now);
    const m = s.months[key] ??= { input_tokens: 0, requests: 0 };
    m.input_tokens += tokens; m.requests += 1;
    writeAtomic(meterFile(env), `${JSON.stringify(s, null, 2)}\n`);
  });
}

/** This month's reading: tokens, requests and their USD at the qualified price. */
export function jevMonth({ env = process.env, now = Date.now() } = {}) {
  const m = readMeter({ env }).months[localMonth(now)] ?? { input_tokens: 0, requests: 0 };
  return { month: localMonth(now), input_tokens: m.input_tokens, requests: m.requests, usd: jevUsd(m.input_tokens) };
}

/** A System One client's onUsage for a backend: TypeSafe's door is metered, other doors bill elsewhere. Never throws. */
export function jevMeter(backend, env = process.env) {
  if (backend?.door !== 'typesafe') return null;
  return tokens => { try { recordJevUsage(tokens, { env }); } catch { /* the meter is never the caller's failure */ } };
}
