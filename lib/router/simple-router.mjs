// simple-router.mjs: deterministic 2-harness × 3-tier native effort selector with automatic quota failover (PR-8).
// Default unattended routing is strictly Claude + Codex; experimental harnesses (mirror, antigravity) require
// explicit opt-in (pinned --provider or ORBIT_EXPERIMENTAL_HARNESSES=1).
export const DEFAULT_HARNESSES = Object.freeze(['claude', 'codex']);
export const EXPERIMENTAL_HARNESSES = Object.freeze(['mirror', 'antigravity']);
export const DEFAULT_FAILOVER_THRESHOLD = 0.15;

export const TIERS = Object.freeze({
  low: Object.freeze({ claude: Object.freeze({ effort: 'low' }), codex: Object.freeze({ effort: 'low' }) }),
  medium: Object.freeze({ claude: Object.freeze({ effort: 'medium' }), codex: Object.freeze({ effort: 'medium' }) }),
  high: Object.freeze({ claude: Object.freeze({ effort: 'high' }), codex: Object.freeze({ effort: 'high' }) }),
});

/** True when `harness` is outside the 2-harness default contract (`claude` + `codex`). */
export const isExperimentalHarness = (harness) => EXPERIMENTAL_HARNESSES.includes(harness);

/** Harnesses eligible for unattended `--provider auto` selection. */
export function autoHarnesses(env = process.env) {
  return env?.ORBIT_EXPERIMENTAL_HARNESSES === '1'
    ? [...DEFAULT_HARNESSES, ...EXPERIMENTAL_HARNESSES]
    : [...DEFAULT_HARNESSES];
}

/**
 * Admit a harness for unattended execution: `claude`, `codex`, and `auto` are always admitted; experimental
 * harnesses (`mirror`, `antigravity`) require either an explicit `--provider` pin or `ORBIT_EXPERIMENTAL_HARNESSES=1`.
 */
export function admitHarness(harness, { explicit = false, env = process.env } = {}) {
  if (harness === 'auto' || DEFAULT_HARNESSES.includes(harness)) return { ok: true, code: null, detail: null };
  if (isExperimentalHarness(harness)) {
    if (explicit || env?.ORBIT_EXPERIMENTAL_HARNESSES === '1') return { ok: true, code: null, detail: null };
    return {
      ok: false,
      code: 'experimental_harness',
      detail: `${harness} is experimental and gated off default auto routing (pass --provider ${harness} or set ORBIT_EXPERIMENTAL_HARNESSES=1)`,
    };
  }
  return { ok: false, code: 'unknown_harness', detail: `unknown harness: ${harness}` };
}

/** Deterministic 3-tier effort classification (`low` | `medium` | `high`) from task metadata. */
export function tierFor({ consequence = 'low', complexity = 'medium', points = null } = {}) {
  const c = String(consequence ?? 'low').toLowerCase();
  const x = String(complexity ?? 'medium').toLowerCase();
  if (c === 'high' || x === 'large' || (Number.isFinite(points) && points >= 5)) return 'high';
  if (x === 'small' || points === 1) return 'low';
  return 'medium';
}

const available = (entry, threshold) => {
  if (!entry) return true;
  if (entry.exhausted === true || entry.blocked === true) return false;
  if (Number.isFinite(entry.remaining_fraction) && entry.remaining_fraction < threshold) return false;
  return true;
};

/**
 * Deterministic 2-harness × 3-tier route selector with automatic quota failover between `claude` and `codex`.
 * Never routes to experimental harnesses.
 */
export function selectRoute({
  consequence = 'low',
  complexity = 'medium',
  points = null,
  preferredHarness = 'claude',
  quota = {},
  failoverThreshold = DEFAULT_FAILOVER_THRESHOLD,
} = {}) {
  const tier = tierFor({ consequence, complexity, points });
  const primary = DEFAULT_HARNESSES.includes(preferredHarness) ? preferredHarness : 'claude';
  const secondary = primary === 'claude' ? 'codex' : 'claude';
  if (available(quota[primary], failoverThreshold)) {
    return { ok: true, harness: primary, tier, effort: TIERS[tier][primary].effort, failover: false, reason: 'preferred-available' };
  }
  if (available(quota[secondary], failoverThreshold)) {
    return { ok: true, harness: secondary, tier, effort: TIERS[tier][secondary].effort, failover: true, reason: `failover-from-${primary}` };
  }
  return { ok: false, harness: null, tier, effort: null, failover: false, reason: 'both-harnesses-exhausted' };
}
