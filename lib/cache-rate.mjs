// cache-rate.mjs: the prompt-cache hit rate, cache reads over all input tokens (fresh input, cache writes and cache
// reads), per harness, for the drain report and the health scorecard (EN-MXIY5YEFPUF5). A cached read costs a small
// fraction of an uncached one, so a falling rate is a cost regression; Claude ran at a median 98% over 758 task actuals
// (2026-12-11), so the scorecard warns below 90% for Claude. Codex rates read lower partly because close-time snapshots
// truncate its tokens, so no Codex warning is set.
export const CLAUDE_WARN_BELOW = 0.9;
export const MIN_ATTEMPTS = 3;   // fewer attempts than this make a rate, never a warning

const n = (x) => (Number.isFinite(x) && x > 0 ? x : 0);

/** { reads, input, rate } for one usage object; rate is null when there is no input at all. */
export function cacheHitRate(usage) {
  if (!usage || typeof usage !== 'object') return { reads: 0, input: 0, rate: null };
  const reads = n(usage.cache_read);
  const input = n(usage.input) + n(usage.cache_creation) + reads;
  return { reads, input, rate: input > 0 ? reads / input : null };
}

/**
 * Pooled per harness over [{ harness, usage }]: { [harness]: { attempts, reads, input, rate } }, the rate weighted by
 * tokens. Items without usage are skipped.
 */
export function cacheByHarness(items = []) {
  const out = {};
  for (const { harness, usage } of items) {
    const one = cacheHitRate(usage);
    if (!one.input) continue;
    const k = harness || 'unknown';
    const h = (out[k] ??= { attempts: 0, reads: 0, input: 0, rate: null });
    h.attempts += 1; h.reads += one.reads; h.input += one.input;
    h.rate = Number((h.reads / h.input).toFixed(4));
  }
  return out;
}

/** The warning for a per-harness pool, or null: Claude below 90% over at least three attempts. */
export function cacheWarning(byHarness = {}) {
  const c = byHarness.claude;
  if (!c || c.attempts < MIN_ATTEMPTS || c.rate == null || c.rate >= CLAUDE_WARN_BELOW) return null;
  return `Claude prompt-cache hit rate ${(c.rate * 100).toFixed(1)}% over ${c.attempts} attempts is below ${CLAUDE_WARN_BELOW * 100}%`;
}

/** "claude 98.0% (3 attempts); codex 94.5% (2 attempts)", or null for an empty pool. */
export function cacheText(byHarness = {}) {
  const parts = Object.entries(byHarness).filter(([, h]) => h.rate != null)
    .map(([k, h]) => `${k} ${(h.rate * 100).toFixed(1)}% (${h.attempts} attempt${h.attempts === 1 ? '' : 's'})`);
  return parts.length ? parts.join('; ') : null;
}
