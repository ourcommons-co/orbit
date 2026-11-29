// tripwires.mjs: 5 deterministic mid-run behavioral tripwires + per-task quarantine closure.
//
// Tripwires abort and quarantine a single runaway/wedged headless worker without freezing sibling tasks:
//   1. repeated_failure:        >= 3 identical test/command failure signatures in a row
//   2. high_churn_no_progress:  > 500 lines churned across >= 3 edits with 0 new passing assertions
//   3. protected_scope_escape:  unauthorized write into protected globs outside declared effects.writes
//   4. token_velocity_exceeded: mid-run token usage > 2x task point ceiling
//   5. silent_or_wedged:        silence >= 20 minutes or dead/wedged worker PID
import { checkScopeEscape, DEFAULT_HIGH_GLOBS, matchesGlob } from './task-readiness.mjs';

export const DEFAULT_TRIPWIRE_CONFIG = Object.freeze({
  maxIdenticalFailures: 3,
  maxChurnLines: 500,
  minChurnEdits: 3,
  tokensPerPoint: 150_000,
  tokenMultiplier: 2,
  silenceMs: 20 * 60_000,
});

const normSig = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);

/**
 * Evaluate all 5 deterministic mid-run tripwires for one live worker attempt.
 * Returns { tripped: boolean, trips: [{ code, detail }] }.
 */
export function evaluateTripwires({
  failureSignatures = [],
  churnLines = 0,
  churnEdits = 0,
  newPassingAssertions = 0,
  touchedFiles = [],
  declaredWrites = [],
  highGlobs = DEFAULT_HIGH_GLOBS,
  tokens = 0,
  points = null,
  lastEventAt = null,
  now = Date.now(),
  pidAlive = true,
  config = DEFAULT_TRIPWIRE_CONFIG,
} = {}) {
  const cfg = { ...DEFAULT_TRIPWIRE_CONFIG, ...config };
  const trips = [];
  const add = (code, detail) => trips.push({ code, detail });

  // 1. >= 3 identical failure signatures in a row
  if (failureSignatures.length >= cfg.maxIdenticalFailures) {
    const tail = failureSignatures.slice(-cfg.maxIdenticalFailures).map(normSig);
    if (tail[0] && tail.every((s) => s === tail[0])) {
      add('repeated_failure', `${cfg.maxIdenticalFailures} identical failures in a row: ${tail[0]}`);
    }
  }

  // 2. High diff churn (>500 lines across >=3 edits) with zero new passing assertions
  if (churnLines > cfg.maxChurnLines && churnEdits >= cfg.minChurnEdits && newPassingAssertions <= 0) {
    add('high_churn_no_progress', `${churnLines} lines churned across ${churnEdits} edits with 0 new passing assertions`);
  }

  // 3. Unauthorized write-set escape into protected globs
  if (touchedFiles.length && declaredWrites.length) {
    const esc = checkScopeEscape(touchedFiles, declaredWrites);
    const protectedEscapes = esc.files.filter((f) => highGlobs.some((g) => matchesGlob(g, f)));
    if (protectedEscapes.length) {
      add('protected_scope_escape', `unauthorized edit to protected path(s): ${protectedEscapes.join(', ')}`);
    }
  }

  // 4. Mid-run token velocity exceeding 2x task point ceiling
  const pts = Number.isFinite(points) && points > 0 ? points : 1;
  const tokenCap = pts * cfg.tokensPerPoint * cfg.tokenMultiplier;
  if (Number.isFinite(tokens) && tokens > tokenCap) {
    add('token_velocity_exceeded', `${tokens} tokens exceeds ${cfg.tokenMultiplier}x point ceiling (${tokenCap} for ${pts} pt)`);
  }

  // 5. Silence (20 min) or dead/wedged PID
  if (pidAlive === false) {
    add('silent_or_wedged', 'worker process is dead or wedged');
  } else if (lastEventAt != null) {
    const lastMs = typeof lastEventAt === 'number' ? lastEventAt : Date.parse(lastEventAt);
    if (Number.isFinite(lastMs) && (now - lastMs) >= cfg.silenceMs) {
      add('silent_or_wedged', `no worker activity for ${Math.round((now - lastMs) / 60_000)} min (limit ${Math.round(cfg.silenceMs / 60_000)} min)`);
    }
  }

  return { tripped: trips.length > 0, trips };
}

/**
 * Per-task quarantine closure: given directly quarantined task IDs and all task rows,
 * returns the Map<taskId, { root, reason }> containing ONLY the quarantined tasks and
 * their transitive downstream `depends_on` dependents (never freezing unrelated sibling tasks).
 */
export function quarantineClosure(quarantined, rows = []) {
  const out = new Map();
  const entries = quarantined instanceof Map ? [...quarantined.entries()] : [...quarantined].map((id) => [id, 'quarantined']);
  for (const [id, reason] of entries) out.set(id, { root: id, reason });
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of rows) {
      if (out.has(row.id)) continue;
      const deps = Array.isArray(row.depends_on) ? row.depends_on : [];
      const hit = deps.find((d) => out.has(d));
      if (hit) {
        const cause = out.get(hit);
        out.set(row.id, { root: cause.root, reason: `depends on quarantined task ${hit} (${cause.reason})` });
        grew = true;
      }
    }
  }
  return out;
}
