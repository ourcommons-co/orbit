import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnExited } from './child-status.mjs';

/** One cold CLI invocation. CPU measures its own work; elapsed time remains diagnostic.
 * The preload starts before entry-point/module loading, not just before the exported function.
 * fd 3 keeps instrumentation out of the CLI's stdout/stderr and off its filesystem. */
export function cliCost(args, { preloads = [], ...options } = {}) {
  const start = performance.now();
  const r = spawnExited(process.execPath, ['--require', path.join(import.meta.dirname, 'cli-cost-preload.cjs'),
    ...preloads.flatMap(file => ['--require', file]), ...args], {
    timeout: 30_000, ...options, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
  });
  const parentWallMs = performance.now() - start;
  assert.ifError(r.error);
  assert.equal(r.signal, null, `CLI terminated by ${r.signal}: ${r.stderr}`);
  let cost;
  try { cost = JSON.parse(r.output[3]); } catch { /* fail closed below */ }
  assert.ok(cost && ['userMicros', 'systemMicros', 'wallMs', 'bootstrapMs'].every(key =>
    Number.isFinite(cost[key]) && cost[key] >= 0), `missing or malformed CLI cost: ${r.output[3]}; ${r.stderr}`);
  return { ...r, ...cost, ownMs: (cost.userMicros + cost.systemMicros) / 1000, parentWallMs };
}
