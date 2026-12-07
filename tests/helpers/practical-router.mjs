import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { hermeticEnv } from './hermetic-env.mjs';
import { endPids } from './owned-processes.mjs';
import { probe } from './probe.mjs';
import { makeProject } from './project.mjs';
import { activationPreview, writeActivation } from '../../lib/router/activation.mjs';
import { appendGateRecord, gateRecord } from '../../lib/router/gates.mjs';
import { POLICY_VERSION, profileById, profileConfig } from '../../lib/router/profiles.mjs';
import { prepareGoogleHome, prepareGoogleSubHome } from '../../lib/router/provider-home.mjs';
import { FILE_STORE } from '../../lib/antigravity-adapter.mjs';
import { registerParent } from '../../lib/router/children.mjs';

/**
 * R3 (docs/research/test-reliability.md): a routed launch leaves processes of its own behind, which the test never
 * holds a pid for: `orbit router child run` starts lib/router/supervisor.mjs detached, and it polls the root and
 * writes a hold there after the command has returned (BF-MWMI9L64BYMN). Each names the fixture root on its command
 * line, so the teardown ends whatever still does, then removes the folder.
 */
export async function removeFixture(root) {
  const reading = probe(basename(root));
  if (reading.state === 'unknown') throw new Error(`cannot tell which processes still use ${root}: ${reading.detail}`);
  await endPids(reading.pids);
  rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}

export function practicalFixture(t, { readOnly = true, harness = 'claude', maxChildren = 2, fallbacks, writableBoundary = false,
  qualificationExpiries, now } = {}) {
  const f = { root: makeProject({ patch: c => ({ ...c, router: { mode: 'automatic', policy: POLICY_VERSION } }) }) };
  t.after(() => removeFixture(f.root));
  const home = join(f.root, 'home');
  const { env, homes, record } = fixtureActivation(f.root, home, { fallbacks, writableBoundary, qualificationExpiries, now });
  const choice = profileConfig(profileById(harness === 'claude' ? 'opus-high' : 'sol-high'));
  const parent = registerParent({ main: f.root, dir: f.root, id: 'parent-fixture', choice, readOnly, activation: record, maxChildren });
  return { ...f, env: { ...env, ORBIT_ROUTER_PARENT: parent }, parent, activation: record, homes };
}

/**
 * A current activation under the current policy (POLICY_VERSION) for project `root`, kept under `home` (the fixture's HOME), with stub
 * claude, codex and mirror CLIs on its PATH: { env, homes, record }. Set publish to false to prepare the same
 * qualified environment without writing the activation record. With google, the activation also opts in to Gemini:
 * a prepared google worker home, a google bound, the antigravity-profile record, G1 for antigravity, the checked agy
 * build (a stub `agy` with stubs) and GEMINI_API_KEY. With reflection false, the settings name none of Reflection's
 * keys and the fixture holds none of its parts (T-MWX86ROYAX6G): no reflection bound or key, no mirror build, stub or
 * G1 and no mirror-profile record. With legacyDeepseek, the settings still name the retired homes.deepseek and
 * bounds.deepseek, as a machine's file written before DeepSeek's retirement does (BF-MX3WI4TYVTEF). With googleSub, it also
 * opts in to the Google subscription: a prepared google-sub worker home, signed in through agy's file store
 * (signInGoogleSubHome), and its antigravity-sub-profile record. `agy` is
 * the antigravity build it records and its stub reports (the checked release unless a test changes it). `now` fixes the
 * gate records' and the activation's times. Also returns the `settings`, `gates` and `builds` it passed.
 */
/** A Google sign-in in agy's file-based secret store under a subscription worker home (FILE_STORE), fixture values only. */
export function signInGoogleSubHome(home, token = { access_token: 'fixture-access-token', refresh_token: 'fixture-refresh-token', token_type: 'Bearer', expiry: '2099-01-01T00:00:00Z' }) {
  const file = join(home, FILE_STORE.token);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ token, auth_method: 'consumer', id_token_email: 'fixture@example.invalid' }), { mode: 0o600 });
  return file;
}

export function fixtureActivation(root, home, { fallbacks, qualificationExpiries = {}, stubs = true, publish = true,
  writableBoundary = false, google = false, googleSub = false, agy = '1.5.24', legacyDeepseek = false,
  reflection = true, now = Date.now() } = {}) {
  const bin = join(home, 'bin'); mkdirSync(bin, { recursive: true });
  const env = hermeticEnv({ HOME: home, TYPESAFE_API_KEY: 'fixture-only', ...(reflection ? { REFLECTION_API_KEY: 'fixture-only' } : {}), ...(google ? { GEMINI_API_KEY: 'fixture-only' } : {}), PATH: `${bin}:${process.env.PATH}` }); // path-allow: child fixture resolves only stub native CLIs first
  delete env.CODEX_API_KEY; delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  const f = { root };
  const homes = { openai: join(home, 'openai'), ...(google ? { google: join(home, 'google') } : {}), ...(googleSub ? { 'google-sub': join(home, 'google-sub') } : {}) };
  for (const dir of Object.values(homes)) mkdirSync(dir);
  if (google) prepareGoogleHome({ env, home: homes.google });
  if (googleSub) prepareGoogleSubHome({ env, home: homes['google-sub'] });
  if (googleSub) signInGoogleSubHome(homes['google-sub']);
  writeFileSync(join(homes.openai, 'auth.json'), JSON.stringify({ tokens: { account_id: 'fixture-only' } }));
  const builds = { claude: 'fixture', codex: 'fixture', ...(reflection ? { mirror: 'mirror 0.1.1' } : {}), ...(google || googleSub ? { antigravity: agy } : {}) }, gates = {};
  const future = '2099-01-01T00:00:00Z';
  for (const [h, version] of Object.entries(builds)) {
    if (stubs) writeFileSync(join(bin, h === 'antigravity' ? 'agy' : h), `#!/bin/sh\nif [ "$1" = --version ]; then printf '%s\\n' '${version}'; exit 0; fi\nexit 99\n`, { mode: 0o755 });
    gates[h] = { G1: gateRecord({ gate: 'G1', verdict: 'pass', evidence: 'fixture-only', expires: future, surface: h, now }) };
    appendGateRecord(f.root, gates[h].G1);
  }
  const bounds = Object.fromEntries([...(reflection ? ['reflection'] : []), ...(google ? ['google'] : [])].map(p => [p, { usd: 1, kind: 'provider-allowance', reference: 'fixture-only', expires_at: future }]));
  const verification = Object.fromEntries(['unattended-launches', 'native-children', 'managed-children', 'runtime-recovery', 'paid-budget', ...(reflection ? ['mirror-profile'] : []), ...(google ? ['antigravity-profile'] : []), ...(googleSub ? ['antigravity-sub-profile'] : [])]
    .map(s => [s, { policy: POLICY_VERSION, result: 'pass', reference: 'fixture-only' }]));
  const boundaries = [['claude', 'native'], ['codex', 'managed']].map(([harness, mechanism]) => ({ harness, mechanism, build: builds[harness], ...(harness === 'codex' && writableBoundary && { writable: true }), status: 'qualified', reference: 'fixture-only' }));
  const settings = legacyDeepseek
    ? { homes: { ...homes, deepseek: join(home, 'deepseek') }, bounds: { ...bounds, deepseek: { usd: 1, kind: 'provider-allowance', reference: 'fixture-only', expires_at: future } }, verification: { ...verification, 'deepseek-tools': { policy: POLICY_VERSION, result: 'pass', reference: 'fixture-only' } }, boundaries }
    : { homes, bounds, verification, boundaries };
  const preview = activationPreview(f.root, { env, gates, builds, now, settings });
  if (!preview.ready) throw new Error(preview.blockers.join('; '));
  if (fallbacks !== undefined) preview.record.grants.fallbacks = fallbacks;
  for (const [id, expires] of Object.entries(qualificationExpiries)) {
    preview.record.grants.qualifications.find(q => q.id === id).expires_at = expires;
  }
  if (publish) writeActivation(f.root, preview, { env });
  return { env, homes, record: preview.record, settings, gates, builds };
}

/** A headless dispatch task with a check for its acceptance snapshot and a decision for a granted Claude profile. */
export function headlessParentFixture(f, publish) {
  const activation = fixtureActivation(f.main, f.env.HOME, { publish });
  const choice = profileConfig(profileById('opus-high'));
  if (!activation.record.profiles.includes(choice.profile)) throw new Error(`fixture has no grant for ${choice.profile}`);
  const criteria = [{ id: 'AC1', covers: 'suite-green', text: 'CI passes', check: { command: 'npm test', expected_exit: 0 } }];
  const task = join(f.main, 'backlog', f.id.toLowerCase() + '.md');
  writeFileSync(task, readFileSync(task, 'utf8').replace('acceptance_criteria: []', 'acceptance_criteria: ' + JSON.stringify(criteria)));
  return { ...activation, decision: { outcome: 'selected', choice, reasons: [] } };
}

export const childSpec = (over = {}) => ({ key: 'one', mechanism: 'native', harness: 'claude', role: 'extract', readOnly: true,
  summary: 'Extract the supplied list of identifiers', scope: ['fixture.txt'],
  declared: { consequence: 'low', reversibility: 'reversible', verifiability: 'independent' },
  acceptance: [{ id: 'AC1', text: 'Every source identifier occurs once', check: { command: 'node --test tests/check.test.mjs', expected_exit: 0 } }], ...over });
