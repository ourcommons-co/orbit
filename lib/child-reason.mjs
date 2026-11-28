// Diagnostics for a failed spawnSync result. Callers whose stdout is data must omit it.
const lastLines = (text, n) => text.split('\n').slice(-n).join('\n').slice(-2000);

/** Spawn error (except EPIPE after the child exited), else stderr, else the last 20 lines (at most 2,000 characters) of stdout, else how it ended. */
export function reason(r) {
  const spawnError = r.error?.code === 'EPIPE' && (r.status != null || r.signal != null) ? '' : String(r.error?.message ?? '').trim();
  return spawnError || String(r.stderr ?? '').trim() || lastLines(String(r.stdout ?? '').trim(), 20) || `exited ${r.status ?? r.signal ?? 'unknown'}`;
}
