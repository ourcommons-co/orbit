// Versioned operational hypotheses, not comparative model-quality evidence. Effort is native to each provider.
// v2 (EN-MX5EMS5HMMFF) reads the launch ledger and public benchmarks; the paired evidence is in
// docs/research/router-frontier-benchmark.md, which says which orders that evidence settles and which it leaves open.
export const POLICY_VERSION = 'orbit-best-guess-v2';
/**
 * Practical policies this one supersedes. A project config naming one still opts into practical routing, which runs the
 * current policy; an activation recorded under one never routes, and its readers name the re-activation step instead.
 */
export const SUPERSEDED_POLICIES = Object.freeze(['orbit-best-guess-v1']);
/** Whether a configured `router.policy` opts into practical routing: the current policy or one it supersedes. */
export const practicalPolicy = policy => policy === POLICY_VERSION || SUPERSEDED_POLICIES.includes(policy);
const profile = (id, harness, provider, model, effort, extra = {}) => Object.freeze({
  id, harness, provider, model, effort, effort_semantics: `${provider}/${model}/native-v1`,
  tools: ['read', 'shell', 'edit'], permissions: ['read-only', 'workspace-write', 'unrestricted-write'], ...extra,
});
export const PROFILES = Object.freeze([
  profile('fable-low', 'claude', 'anthropic', 'claude-fable-5-1[1m]', 'low'),
  profile('fable-medium', 'claude', 'anthropic', 'claude-fable-5-1[1m]', 'medium'),
  profile('fable-high', 'claude', 'anthropic', 'claude-fable-5-1[1m]', 'high'),
  profile('opus-high', 'claude', 'anthropic', 'claude-opus-5-5[1m]', 'high'),
  profile('sonnet-medium', 'claude', 'anthropic', 'claude-sonnet-5-5[1m]', 'medium'),
  profile('sonnet-high', 'claude', 'anthropic', 'claude-sonnet-5-5[1m]', 'high'),
  profile('sol-low', 'codex', 'openai', 'gpt-6.1-sol', 'low'),
  profile('sol-medium', 'codex', 'openai', 'gpt-6.1-sol', 'medium'),
  profile('sol-high', 'codex', 'openai', 'gpt-6.1-sol', 'high'),
  profile('astra-high', 'codex', 'openai', 'gpt-6-astra', 'high'),
  profile('astra-62-high', 'codex', 'openai', 'gpt-6.2-astra', 'high'),
  profile('beam-low', 'mirror', 'reflection', 'Beam-1.0-501B-A23B', 'low', { paid: true, permissions: ['unrestricted-write'] }),
  // Gemini 4 through Antigravity: Google AI Pro/Ultra subscription (`google-sub`, paid: false) and project API key (`google`, paid: true).
  profile('hydrogen-sub-low', 'antigravity', 'google-sub', 'gemini-4-hydrogen-low', 'low', { paid: false, permissions: ['unrestricted-write'] }),
  profile('hydrogen-sub-xhigh', 'antigravity', 'google-sub', 'gemini-4-hydrogen-xhigh', 'xhigh', { paid: false, permissions: ['unrestricted-write'] }),
  profile('carbon-sub-medium', 'antigravity', 'google-sub', 'gemini-4-carbon-medium', 'medium', { paid: false, permissions: ['unrestricted-write'] }),
  profile('carbon-sub-high', 'antigravity', 'google-sub', 'gemini-4-carbon-high', 'high', { paid: false, permissions: ['unrestricted-write'] }),
  profile('neon-sub-high', 'antigravity', 'google-sub', 'gemini-4-neon-high', 'high', { paid: false, permissions: ['unrestricted-write'] }),
  profile('neon-sub-xhigh', 'antigravity', 'google-sub', 'gemini-4-neon-xhigh', 'xhigh', { paid: false, permissions: ['unrestricted-write'] }),
  profile('hydrogen-low', 'antigravity', 'google', 'gemini-4-hydrogen-low', 'low', { paid: true, permissions: ['unrestricted-write'] }),
  profile('hydrogen-xhigh', 'antigravity', 'google', 'gemini-4-hydrogen-xhigh', 'xhigh', { paid: true, permissions: ['unrestricted-write'] }),
  profile('carbon-medium', 'antigravity', 'google', 'gemini-4-carbon-medium', 'medium', { paid: true, permissions: ['unrestricted-write'] }),
  profile('carbon-high', 'antigravity', 'google', 'gemini-4-carbon-high', 'high', { paid: true, permissions: ['unrestricted-write'] }),
  profile('neon-high', 'antigravity', 'google', 'gemini-4-neon-high', 'high', { paid: true, permissions: ['unrestricted-write'] }),
  profile('neon-xhigh', 'antigravity', 'google', 'gemini-4-neon-xhigh', 'xhigh', { paid: true, permissions: ['unrestricted-write'] }),
]);
// Gemini leads the small, ordinary and complex implementation tiers (subscription first, then API-key), per operator
// instruction (2026-11-28) reflecting Coding Agent Index accuracy, speed and cost-efficiency. Claude Opus leads
// consequential work and outranks astra-high and sol-high on complex work and fable-medium on ordinary work, per
// operator decision 2A (2026-12-01, BF-MX4KRPE43MX2). DeepSeek is retired (BF-MX3WI4TYVTEF).
// orbit-best-guess-v2 (EN-MX5EMS5HMMFF) keeps every leader and every v1 order: no paired trial has yet ranked one
// profile above another in any tier, and a ladder moves only on paired wins (docs/research/router-frontier-benchmark.md).
// It adds:
// - a Claude profile to every tier. `small` had none, so a launch pinned to Claude refused small work with
//   capable-profile-unavailable (ledger, 2026-12-01); sonnet-medium takes it, after every v1 entry.
// - the EN-MX4KRPJM16HU profiles, each behind the v1 entries of its tier: carbon-sub-high and carbon-high after the
//   Neon high profile of the same provider (Terminal-Bench 4.1 puts Carbon high and Neon xhigh within each other's
//   intervals), astra-62-high after astra-high, and sonnet-high as the last Claude fallback of complex and consequential
//   work; sonnet-medium also follows fable-medium on ordinary work.
export const PREFERENCES = Object.freeze({
  extraction: ['fable-low', 'sol-low'],
  small: ['hydrogen-sub-low', 'hydrogen-low', 'beam-low', 'sol-low', 'sonnet-medium'],
  ordinary: ['hydrogen-sub-xhigh', 'carbon-sub-medium', 'hydrogen-xhigh', 'carbon-medium', 'sol-medium', 'opus-high', 'fable-medium', 'sonnet-medium'],
  complex: ['neon-sub-xhigh', 'opus-high', 'neon-xhigh', 'neon-sub-high', 'carbon-sub-high', 'neon-high', 'carbon-high', 'sol-high', 'astra-high', 'astra-62-high', 'sonnet-high'],
  consequential: ['opus-high', 'neon-sub-xhigh', 'astra-high', 'neon-xhigh', 'astra-62-high', 'sonnet-high'],
});
// No comparison of similarly spelled efforts across providers is used in recovery. The frontier profiles and every
// Gemini profile escalate to another provider first (decision 2A): a verified failure is not retried on its own vendor.
// v2 keeps these ladders: the ledger holds no recovery launch to measure one against another (docs/research).
const GEMINI_RECOVERY = ['opus-high', 'astra-high'], CODEX_RECOVERY = ['opus-high', 'neon-sub-xhigh', 'astra-high'];
export const RECOVERY = Object.freeze({
  'beam-low': ['sol-medium', 'fable-medium'], 'fable-low': ['sol-medium', 'opus-high'],
  'sol-low': ['sol-high', 'opus-high'], 'sol-medium': CODEX_RECOVERY,
  'fable-medium': ['opus-high', 'astra-high'],
  'fable-high': ['neon-sub-xhigh', 'astra-high', 'opus-high'],
  'sol-high': CODEX_RECOVERY, 'opus-high': ['neon-sub-xhigh', 'astra-high'], 'astra-high': ['opus-high', 'neon-sub-xhigh'],
  // Sonnet at medium escalates to Opus as fable-medium does; at high it is a frontier profile and leaves Anthropic first.
  'sonnet-medium': ['opus-high', 'astra-high'], 'sonnet-high': ['neon-sub-xhigh', 'astra-high', 'opus-high'],
  'astra-62-high': ['opus-high', 'neon-sub-xhigh'],
  'hydrogen-sub-low': GEMINI_RECOVERY, 'hydrogen-sub-xhigh': GEMINI_RECOVERY,
  'carbon-sub-medium': GEMINI_RECOVERY, 'carbon-sub-high': GEMINI_RECOVERY, 'neon-sub-high': GEMINI_RECOVERY, 'neon-sub-xhigh': GEMINI_RECOVERY,
  'hydrogen-low': GEMINI_RECOVERY, 'hydrogen-xhigh': GEMINI_RECOVERY,
  'carbon-medium': GEMINI_RECOVERY, 'carbon-high': GEMINI_RECOVERY, 'neon-high': GEMINI_RECOVERY, 'neon-xhigh': GEMINI_RECOVERY,
});
/** Moving frontier review seats per reviewer harness, ordered best-first with vendor-local fallback. */
export const FRONTIER_REVIEW_SEATS = Object.freeze({
  codex: Object.freeze(['astra-62-high', 'astra-high']),
  claude: Object.freeze(['fable-high', 'opus-high']),
  antigravity: Object.freeze(['carbon-sub-high', 'carbon-high']),
});
/** A retired profile id is null here: an older activation record may still name one, and every reader skips it. */
export const profileById = id => PROFILES.find(p => p.id === id) ?? null;
/** The DeepSeek profiles retired by BF-MX3WI4TYVTEF, for the refusals that name them; never routed. */
export const RETIRED_PROFILES = Object.freeze(['flash-none', 'flash-low', 'pro-high']);
export const DEEPSEEK_RETIRED = 'DeepSeek is retired from Orbit (BF-MX3WI4TYVTEF): dispatch another provider; to clean up, remove homes.deepseek and bounds.deepseek from the activation settings, unset DEEPSEEK_API_KEY and delete ~/.orbit/router/workers/deepseek by hand';
export const profileFor = c => PROFILES.find(p => p.harness === c?.harness && p.model === c.model
  && p.effort === (c.effort ?? null) && (!c.provider || p.provider === c.provider)) ?? null;
export const profileConfig = p => ({ harness: p.harness, provider: p.provider, model: p.model, effort: p.effort, profile: p.id });

/** Null is explicitly the native default, never a claim about its effort. Unknown models keep legacy validation. */
export function nativeEfforts(harness, model) {
  if (harness === 'claude' && ['claude-fable-5-1[1m]', 'claude-opus-5-5[1m]', 'claude-sonnet-5-5[1m]'].includes(model)) return ['low', 'medium', 'high', 'max'];
  // A Gemini 4 slug names its effort; the profile passes the same value as --effort, never another.
  const named = harness === 'antigravity' && /^gemini-4-[a-z]+-(low|medium|high|xhigh|max)$/.exec(model ?? '')?.[1]; // safety-allow: regular-expression match
  if (named) return [named];
  return null;
}

// Agent accepts only a moving family alias. Fable now resolves to 5.2, while the qualified profiles pin 5.1:
// no native Fable alias is qualified until that release is requalified. Managed launches keep the exact model.
const AGENT_ALIASES = ['opus', 'sonnet', 'haiku'];
export const agentAlias = model => AGENT_ALIASES.find(a => typeof model === 'string' && model.includes(a)) ?? null;
