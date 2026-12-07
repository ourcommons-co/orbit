// Activation is an operator act. The CLI enforces that boundary; this module prepares a reviewable transaction.
import { effectiveBuilds } from './upgrade-evidence.mjs';
import { plainData } from '../durable-plan.mjs';
import { buildIdentity } from './build-identity.mjs';
import { providerKey, providerService } from './provider-key.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { storeGates } from './gates.mjs';
import { AGY_CHECKED, fileStoreSignInCommand, parseVersion, settingsProblem, workerEnv } from '../antigravity-adapter.mjs';
import { harnessCommand, probeEnv } from './launch.mjs';
import { VERSION_TIMEOUT_MS } from '../harness-version.mjs';
import { gateGaps } from './modes.mjs';
import { POLICY_VERSION, PROFILES, RECOVERY, SUPERSEDED_POLICIES, profileById } from './profiles.mjs';
/**
 * The paid providers an activation takes or leaves, by what its settings file names (NF-MWWRKC0OCHUR for Google,
 * T-MWX86ROYAX6G for Reflection). DeepSeek was one until its retirement (BF-MX3WI4TYVTEF): settings that still name it
 * are warned, never a blocker (RETIRED_KEYS). `keys` are the settings keys that opt the provider in: naming any one
 * brings in its profiles and requires all of its evidence. `verification` is its compatibility record; Mirror's build
 * and G1 follow Reflection, and Antigravity's follow Google. Claude, Codex on OpenAI and the TypeSafe bound are part
 * of every activation.
 */
export const OPTIONAL_PROVIDERS = Object.freeze({
  reflection: Object.freeze({ keys: Object.freeze(['bounds.reflection']), verification: 'mirror-profile' }),
  google: Object.freeze({ keys: Object.freeze(['homes.google', 'bounds.google']), verification: 'antigravity-profile' }),
  'google-sub': Object.freeze({ keys: Object.freeze(['homes.google-sub']), verification: 'antigravity-sub-profile' }),
});
/** The profiles an activation trusts with high-consequence work: its incumbents, their `high` qualifications and its fallbacks. */
// sonnet-medium, sonnet-high and astra-62-high joined them with their profiles (EN-MX4KRPJM16HU).
export const TRUSTED = Object.freeze(['sol-high', 'sol-medium', 'astra-high', 'astra-62-high', 'opus-high', 'sonnet-medium', 'sonnet-high', 'fable-medium', 'neon-sub-xhigh', 'neon-xhigh']);
/** The settings keys of a retired provider: named, they are warned and dropped from the record, never routed. */
export const RETIRED_KEYS = Object.freeze({ deepseek: Object.freeze(['homes.deepseek', 'bounds.deepseek']) });
/**
 * Whether an activation record holds a profile of `provider`; a record written before a provider was optional holds them
 * all. A retired profile id (profileById is null for one) counts for no provider and no harness.
 */
export const activatesProvider = (activation, provider) => Boolean(activation?.profiles?.some(id => profileById(id)?.provider === provider));
/** Whether an activation record holds a profile on `harness`. One it leaves out is unactivated: its launches run the fixed configuration. */
export const activatesHarness = (activation, harness) => Boolean(activation?.profiles?.some(id => profileById(id)?.harness === harness));
export const activationFile = (main, env = process.env) => join(env.HOME || homedir(), '.orbit', 'router',
  `activation-${createHash('sha256').update(main).digest('hex').slice(0, 24)}.json`);
/**
 * What re-activating under the current policy takes, for a record written under `policy`, a superseded one. The
 * compatibility evidence is policy-specific, so the operator confirms it still holds and names the current policy on it.
 */
export const reactivationStep = policy => `activation recorded under ${policy}, which ${POLICY_VERSION} supersedes, `
  + `so it no longer routes: confirm each verification entry in the settings file still holds and set its policy to ${POLICY_VERSION}, `
  + `then run orbit router activate --check --policy ${POLICY_VERSION} --settings <file> and, from your own terminal, the same without --check`;
/** The superseded policy this checkout's activation record was written under, or null (none, current or unreadable). */
export function supersededActivation(main, { env = process.env } = {}) {
  try {
    const policy = JSON.parse(readFileSync(activationFile(main, env), 'utf8'))?.policy;
    return SUPERSEDED_POLICIES.includes(policy) ? policy : null;
  } catch { return null; }
}
/** Why no activation routes this checkout, with the step that restores one: a superseded record names its own. */
export function activationGap(main, { env = process.env } = {}) {
  const superseded = supersededActivation(main, { env });
  return superseded ? reactivationStep(superseded)
    : `activation missing or expired; run orbit router activate --policy ${POLICY_VERSION} --settings <file>`;
}
/**
 * Diagnostic record, including expired grants. Routing must use readActivation instead. A record written under a
 * superseded policy reads as none here, so nothing routes on it; supersededActivation names it for diagnostics.
 */
export function readActivationRecord(main, { env = process.env } = {}) {
  try {
    const r = JSON.parse(readFileSync(activationFile(main, env), 'utf8'));
    if (SUPERSEDED_POLICIES.includes(r?.policy)) return null;
    if (r.policy !== POLICY_VERSION || r.project !== main || r.seat !== 'operator' || !Array.isArray(r.profiles)
      || !r.grants || !r.gates || !r.reference || typeof r.expires_at !== 'string'
      || !Number.isFinite(Date.parse(r.expires_at))) throw new Error('invalid activation record');
    if (r.builds !== undefined) plainData({ builds: r.builds });
    return r;
  } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
export function readActivation(main, { env = process.env, now = Date.now() } = {}) {
  const r = readActivationRecord(main, { env });
  return r && Date.parse(r.expires_at) > now ? effectiveBuilds(r, env) : null;
}
/**
 * Why an activated agy build cannot run a Gemini profile, or null: the launch adapter runs only the release it was
 * checked on (AGY_CHECKED), so selection passes over every Antigravity profile on another build rather than choose one
 * the launch would then refuse (BF-MX5U4B3IMOU9). An activation still records the build it observed.
 */
export function agyUnchecked(build) {
  return parseVersion(build) === AGY_CHECKED.version ? null
    : `agy ${build} is not the release the Antigravity adapter was checked on (${AGY_CHECKED.version}); install agy ${AGY_CHECKED.version} (${AGY_CHECKED.install}), keep it with ${AGY_CHECKED.keep}, then run orbit router activate again`;
}
/**
 * Why profile `p` cannot run under an activation's homes, bounds and builds, each a named reason; empty when ready.
 * `profiles`, when given, is the activation's own list: a profile it leaves out is not activated, and that is its one
 * reason, since the parts of a provider left out on purpose are not missing.
 */
export function profileReadiness(p, { env = process.env, project, homes = {}, bounds = {}, builds = {}, profiles = null } = {}) {
  if (Array.isArray(profiles) && !profiles.includes(p.id)) return [`${p.id} is not in the current activation`];
  const reasons = [];
  if (!builds[p.harness]) reasons.push(`${p.harness} executable/build unavailable`);
  else if (p.harness === 'antigravity') reasons.push(...[agyUnchecked(builds.antigravity)].filter(Boolean));
  const home = homes[p.provider];
  if (['codex', 'antigravity'].includes(p.harness) && (!home || !existsSync(home))) reasons.push(`dedicated ${p.provider} worker home missing`);
  // The same question the adapter's preflight asks, so a home that launches is a home that activates.
  if (p.provider === 'google' && home && existsSync(home) && settingsProblem(home, 'api-key'))
    reasons.push('Antigravity worker settings missing or without "modelProvider": "gemini"; run orbit router provider-home --provider google');
  if (p.provider === 'google-sub' && home && existsSync(home) && settingsProblem(home, 'subscription'))
    reasons.push('Antigravity subscription worker settings missing or set "modelProvider": "gemini"; run orbit router provider-home --provider google-sub');
  if (p.provider === 'openai' && home) {
    try {
      const auth = JSON.parse(readFileSync(join(home, 'auth.json'), 'utf8'));
      if (!auth.tokens || typeof auth.tokens !== 'object' || !Object.keys(auth.tokens).length) reasons.push('worker home requires its own Codex subscription login');
    } catch { reasons.push('worker home requires its own Codex login'); }
  }
  const key = ['reflection', 'google'].includes(p.provider) ? providerService(p.provider) : null;
  if (key && !providerKey(p.provider, { env, main: project, presenceOnly: true })) reasons.push(`${key} missing`);
  if (p.paid && !bounds[p.provider]) reasons.push(`${p.provider} requires an enforced paid allowance`);
  return reasons;
}
export function activationPreview(main, { env = process.env, now = Date.now(), policy = POLICY_VERSION,
  days = 7, settings = {}, gates = null, builds = null } = {}) {
  if (SUPERSEDED_POLICIES.includes(policy)) throw new Error(`${policy} is superseded by ${POLICY_VERSION}: activate with --policy ${POLICY_VERSION}`);
  if (policy !== POLICY_VERSION) throw new Error(`unknown policy ${policy}`);
  if (!Number.isFinite(days) || days <= 0 || days > 30) throw new Error('activation expiry must be within 30 days');
  const base = join(env.HOME || homedir(), '.orbit', 'router', 'workers');
  // Each paid provider is in or out by the settings file alone, never by a default home below: naming one of its keys
  // brings in its profiles, its own harness's build and G1, its compatibility record and its bound, all required; naming
  // none leaves all of that out and costs only its profiles. Settings that name Reflection and not Google get the record
  // they always had, less DeepSeek (NF-MWWRKC0OCHUR, T-MWX86ROYAX6G, BF-MX3WI4TYVTEF).
  const opted = Object.fromEntries(Object.entries(OPTIONAL_PROVIDERS).map(([provider, { keys }]) =>
    [provider, keys.some(key => { const [group, name] = key.split('.'); return Boolean(settings[group]?.[name]); })]));
  const { reflection, google } = opted;
  // A retired provider's keys are warned and left out of the record; the rest of the settings activate as they would.
  const retired = Object.entries(RETIRED_KEYS).filter(([, keys]) => keys.some(key => { const [group, name] = key.split('.'); return settings[group]?.[name] !== undefined; }));
  const retiredOut = group => Object.fromEntries(Object.entries(settings[group] ?? {}).filter(([provider]) => !Object.hasOwn(RETIRED_KEYS, provider)));
  const googleSub = opted['google-sub'], hasAntigravity = google || googleSub;
  const leftOut = Object.keys(OPTIONAL_PROVIDERS).filter(provider => !opted[provider] && provider !== 'google-sub');
  const active = PROFILES.filter(p => opted[p.provider] ?? true);
  const harnesses = ['claude', 'codex', ...(reflection ? ['mirror'] : []), ...(hasAntigravity ? ['antigravity'] : [])];
  const homes = { openai: join(base, 'openai'), ...(google ? { google: join(base, 'google') } : {}), ...(googleSub ? { 'google-sub': join(base, 'google-sub') } : {}), ...retiredOut('homes') };
  const liveProbe = builds == null;
  builds ??= Object.fromEntries(['codex', 'claude', ...(reflection ? ['mirror'] : []), ...(hasAntigravity ? ['antigravity'] : [])].map(h => {
    // agy's version under its worker home, with the update check off: never a write to the operator's ~/.gemini. The
    // bound covers a binary's first run after an upgrade, which outlasted 2 s for every harness (T-MWXLVOODI5VD).
    const r = spawnSync(harnessCommand(h), ['--version'], { env: probeEnv(h, env, homes), encoding: 'utf8', timeout: VERSION_TIMEOUT_MS });
    return [h, r.status === 0 ? buildIdentity(r.stdout, h) : null];
  }));
  plainData({ builds });
  const expires_at = new Date(now + days * 86400000).toISOString();
  const reference = 'docs/superpowers/specs/2026-11-02-model-routing-design.md#2026-11-09-practical-unattended-routing';
  const bounds = retiredOut('bounds');
  const rows = active.map(p => ({ id: p.id, reasons: profileReadiness(p, { env, project: main, homes, bounds, builds }) }));
  // An agy other than the checked release leaves its Gemini profiles not ready, which selection passes over, and is
  // a warning here: the rest of the activation is unaffected by it, as it was before readiness asked (BF-MX5U4B3IMOU9).
  const unchecked = builds.antigravity ? agyUnchecked(builds.antigravity) : null;
  const gateRecords = {}, blockers = rows.flatMap(r => r.reasons.filter(reason => reason !== unchecked).map(reason => `${r.id}: ${reason}`));
  if (googleSub && liveProbe && builds.antigravity && homes['google-sub'] && existsSync(homes['google-sub']) && !settingsProblem(homes['google-sub'], 'subscription')) {
    const subAuth = spawnSync(harnessCommand('antigravity'), ['models'], { env: workerEnv(env, homes['google-sub'], { authMode: 'subscription' }), encoding: 'utf8', timeout: VERSION_TIMEOUT_MS });
    if (subAuth.status !== 0) blockers.push(`google-sub: worker home requires its own Google sign-in; sign it in through agy's file-based secret store with ${fileStoreSignInCommand(homes['google-sub'])}`);
  }
  // Reflection was part of every activation until T-MWX86ROYAX6G, so leaving it out is said.
  const warnings = [...leftOut.filter(provider => provider !== 'google').map(provider => {
    const { keys } = OPTIONAL_PROVIDERS[provider], ids = PROFILES.filter(p => p.provider === provider).map(p => p.id);
    return `${provider}: left out of this activation (the settings name no ${keys.join(' or ')}); ${ids.join(', ')} ${ids.length > 1 ? 'are' : 'is'} not activated and that work goes to the next eligible profile`;
  }), ...retired.map(([provider, keys]) => `${provider}: retired; remove ${keys.join(' and ')}`),
    ...(unchecked && active.some(p => p.harness === 'antigravity') ? [`antigravity: ${unchecked}; until then its Gemini profiles are not ready and that work goes to the next eligible profile`] : [])];
  // Paid launch bounds are frozen into the record. A shorter duration must fit every paid provider.
  const paid = ['reflection', 'google'].filter(provider => opted[provider]);
  const paidExpiries = paid.map(p => Date.parse(bounds[p]?.expires_at)).filter(Number.isFinite);
  const remaining = Math.min(...paidExpiries) - now;
  const fittingDays = Math.floor(remaining / 86400000 * 1e6) / 1e6;
  const shorter = remaining >= 5 * 60000 ? `, or activate with --days ${fittingDays} (rounded down to fit ${['the paid bound', 'both paid bounds'][paid.length - 1] ?? 'every paid bound'})` : '';
  let boundaries = settings.boundaries ?? [];
  if (settings.autoProbeUpdates === true && Array.isArray(boundaries)) {
    // A renewal can cite a previous probe. Its permissions and expiry still come from this preview.
    const prior = readActivationRecord(main, { env });
    if (prior?.autoProbeUpdates && prior.homes?.openai === homes.openai) {
      const checked = effectiveBuilds(prior, env);
      const supplemental = checked.grants.boundaryQualifications.filter(b =>
        b.build === builds[b.harness] && b.build !== prior.builds[b.harness]);
      boundaries = [...boundaries, ...supplemental];
    }
  }
  for (const [harness, mechanism] of [['claude', 'native'], ['codex', 'managed']]) {
    if (!Array.isArray(boundaries) || !boundaries.some(b => b.harness === harness && b.mechanism === mechanism
      && b.build === builds[harness] && b.status === 'qualified' && b.reference)) blockers.push(`${harness}/${mechanism}: current boundary qualification required`);
  }
  // Compatibility evidence belongs to the operator's G1 statement, and must cover this policy rather than an older router.
  for (const surface of ['unattended-launches', 'native-children', 'managed-children', 'runtime-recovery', 'paid-budget',
    ...[...paid, ...(googleSub ? ['google-sub'] : [])].map(provider => OPTIONAL_PROVIDERS[provider].verification)]) {
    const evidence = settings.verification?.[surface];
    if (SUPERSEDED_POLICIES.includes(evidence?.policy)) blockers.push(`${surface}: evidence names ${evidence.policy}; once it still holds, set its policy to ${POLICY_VERSION}`);
    else if (!evidence || evidence.policy !== POLICY_VERSION || !evidence.reference || evidence.result !== 'pass') blockers.push(`${surface}: policy-specific compatibility evidence required`);
  }
  for (const h of harnesses) {
    const recorded = gates?.[h] ?? storeGates(main, h);
    if (gateGaps(recorded, { now, surface: h, required: ['G1'] }).length) blockers.push(`${h}: G1 control evidence missing or expired`);
    else if (Date.parse(recorded.G1.expires_at) < Date.parse(expires_at)) warnings.push(`${h}: G1 expires at ${recorded.G1.expires_at} before activation ${expires_at}; that harness's launches run the fixed configuration until G1 is recorded again`);
    gateRecords[h] = { G1: recorded.G1 ?? null, ...Object.fromEntries(['G2', 'G3', 'G4', 'G5'].map(g => [g,
      { verdict: 'excepted', seat: 'operator', surface: h, reference, expires_at,
        ...(g === 'G5' ? { policy, scope: 'verified-implementation-recovery', max_attempts: 2 } : {}) }])) };
  }
  for (const provider of ['reflection', 'google'].filter(p => opted[p] ?? true)) {
    const b = bounds[provider];
    const providerBound = b?.kind === 'provider-allowance' && b.usd > 0;
    const freeBound = b?.kind === 'provider-free-allowance' && b.usd === 0;
    if (!b || !Number.isFinite(b.usd) || b.usd < 0 || b.usd > 75 || !(providerBound || freeBound)
      || !b.reference || !(Date.parse(b.expires_at) > now)) blockers.push(`${provider}: current provider-enforced allowance required`);
    else if (Date.parse(b.expires_at) < Date.parse(expires_at)) {
      blockers.push(`${provider}: bound expires at ${b.expires_at} before activation ${expires_at}; renew that bound in the settings file${shorter}`);
    }
  }
  const roles = ['implement', 'review', 'investigate', 'coordinate', 'extract', 'summarize'];
  // The profiles trusted with high-consequence work, among those this activation holds. The two Neon xhigh profiles
  // joined them by operator decision 1B (2026-12-01, BF-MX4KRPE43MX2), so a Google provider left out adds none.
  const trusted = active.filter(p => TRUSTED.includes(p.id));
  // neon-sub-xhigh and neon-xhigh are one harness, model and effort on two providers: one incumbent and one fallback
  // row covers both, as each record is read (by harness and model, and by effort).
  const trustedModels = trusted.filter((p, i) => trusted.findIndex(q => q.harness === p.harness && q.model === p.model && q.effort === p.effort) === i);
  // Mirror and Antigravity run one unattended implementation turn: no read-only seat, so no other role.
  const unattendedOnly = p => ['mirror', 'antigravity'].includes(p.harness);
  const activated = id => active.some(p => p.id === id);
  const grants = {
    incumbents: trustedModels.map(p => ({ harness: p.harness, model: p.model, reference })),
    exceptions: active.map(p => ({ harness: p.harness, model: p.model, roles: unattendedOnly(p) ? ['implement'] : roles, authorized_by: 'operator', reference })),
    qualifications: active.map(p => ({ id: `activation-${p.id}`, harness: p.harness, model: p.model, effort: p.effort,
      roles: unattendedOnly(p) ? ['implement'] : roles, consequence: trusted.includes(p) ? 'high' : 'low',
      tools: p.tools, permissions: p.permissions, authority: 'operator-exception', policy_version: policy, reference, expires_at })),
    approvedBounds: harnesses,
    fallbacks: trustedModels.map(p => ({ harness: p.harness, model: p.model, effort: p.effort, roles: unattendedOnly(p) ? ['implement'] : roles, consequence: 'high', valid_until: expires_at, authority: `operator:${reference}` })),
    boundaryQualifications: Array.isArray(boundaries) ? boundaries.filter(b => ['claude', 'codex', ...(reflection ? ['mirror'] : [])].includes(b.harness)
      && ['native', 'managed'].includes(b.mechanism) && b.build === builds[b.harness] && b.status === 'qualified' && b.reference) : [],
  };
  return { ready: blockers.length === 0, blockers, warnings, profiles: rows, record: { version: 1, project: main, seat: 'operator', policy, reference,
    ...(settings.autoProbeUpdates === true ? { autoProbeUpdates: true } : {}),
    created_at: new Date(now).toISOString(), expires_at, profiles: active.map(p => p.id),
    // Named only when Reflection is out: a record that leaves out Google alone is the one written before this field.
    ...(reflection ? {} : { left_out: leftOut }), homes, builds, bounds,
    advice: { threshold: settings.advice?.threshold ?? 0.8, margin: settings.advice?.margin ?? 0.2 },
    // Each activated profile's ladder, naming only successors this activation holds: a provider left out is no successor.
    recovery: { max_attempts: 2, mapping: Object.fromEntries(Object.entries(RECOVERY).filter(([id]) => activated(id)).map(([id, to]) => [id, to.filter(activated)])), authority: 'operator-exception' }, grants, gates: gateRecords } };
}
export function writeActivation(main, preview, { env = process.env } = {}) {
  if (!preview.ready) throw new Error(`activation incomplete: ${preview.blockers.join('; ')}`);
  plainData({ builds: preview.record.builds });
  const file = activationFile(main, env);
  return withLock(`${file}.lock`, () => { writeAtomic(file, `${JSON.stringify(preview.record, null, 2)}\n`); return file; });
}

/** A later gate withdrawal wins; G1 is always read live, never replaced by an exception. */
export function activationGates(main, harness, activation, { now = Date.now(), warn } = {}) {
  return effectiveActivationGates(storeGates(main, harness, warn), harness, activation, now);
}

export function effectiveActivationGates(current, harness, activation, now) {
  const out = { ...current };
  if (!activation || !(Date.parse(activation.expires_at) > now)) return out;
  for (const [gate, record] of Object.entries(activation.gates[harness] ?? {})) {
    if (gate !== 'G1' && (!current[gate] || Date.parse(current[gate].recorded_at) < Date.parse(activation.created_at))) out[gate] = record;
  }
  return out;
}
