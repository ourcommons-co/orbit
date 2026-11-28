// An injected logical clock for program tests; process/ack timeouts still use elapsed real time.
import { readFileSync } from 'node:fs';

export function dryNow(env = process.env) {
  if (!env.CHAIN_DRY_PROGRAM_CLOCK) return Date.now();
  const text = readFileSync(env.CHAIN_DRY_PROGRAM_CLOCK, 'utf8').trim();
  const at = Date.parse(text);
  if (!/^\d{4}-\d\d-\d\dT.*Z$/.test(text) || !Number.isFinite(at)) throw new Error('CHAIN_DRY_PROGRAM_CLOCK needs an ISO UTC time');
  return at;
}
