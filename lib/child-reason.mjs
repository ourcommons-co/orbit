// Diagnostics for a failed spawnSync result. Callers whose stdout is data must omit it.
const lastLines = (text, n) => text.split('\n').slice(-n).join('\n').slice(-2000);

/** Spawn error, else stderr, else the last 20 lines (at most 2,000 characters) of stdout, else how it ended. */
export function reason(r) {
  return String(r.error?.message ?? '').trim() || String(r.stderr ?? '').trim() || lastLines(String(r.stdout ?? '').trim(), 20) || `exited ${r.status ?? r.signal ?? 'unknown'}`;
}
