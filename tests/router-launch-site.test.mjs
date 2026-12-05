// siteRoute's launch-time build check for a Gemini route (lib/router/launch-site.mjs; BF-MX4KRPE43MX2). Headless "Let
// Orbit decide" (orbit dispatch --provider auto) launches the decision's harness in place of a fixed configuration on
// another one. When agy could not be verified there, the launch was refused outright although Codex was ready to run;
// a pinned Gemini profile, which has nothing else to run, must keep refusing. The probe is injected: no agy starts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteRoute } from '../lib/router/launch-site.mjs';
import { AGY_CHECKED } from '../lib/antigravity-adapter.mjs';
import { profileById, profileConfig } from '../lib/router/profiles.mjs';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';

const GATES = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01T00:00:00Z' }]));
const CHECKED = AGY_CHECKED.version, DRIFTED = '9.9.9';
const HOMES = { google: '/fixture/workers/google', 'google-sub': '/fixture/workers/google-sub' };
const answers = stdout => () => ({ status: 0, stdout: `${stdout}\n` });
const fails = () => ({ status: 1, stdout: '', stderr: 'agy: not found' });
const timedOut = seen => (command, _args, options) => {
  seen.push([command, options.timeout]);
  return { status: null, signal: 'SIGTERM', stdout: null, error: Object.assign(new Error(`spawnSync ${command} ETIMEDOUT`), { code: 'ETIMEDOUT' }) };
};
const neon = profileConfig(profileById('neon-sub-xhigh'));
// What dispatch_headless.mjs hands siteRoute: `decide` names Codex as the fixed configuration and launches the
// decision's harness; a pinned --provider antigravity --profile <id> has Antigravity itself as its only configuration.
const CODEX = { harness: 'codex', model: null, effort: null }, PINNED = { harness: 'antigravity', model: null, effort: null };
const site = (fixed, probe, { choice = neon, qualified = CHECKED, homes = HOMES, mirror = 'mirror 0.1.1' } = {}) => siteRoute({
  config: { router: { mode: 'automatic' } }, fixed, launchHarness: choice.harness, decision: { outcome: 'selected', choice, reasons: [] },
  gates: GATES, writable: true, env: { HOME: '/fixture/operator', PATH: '/usr/bin:/bin' }, probe,
  activation: { builds: { antigravity: qualified, mirror }, homes } });
const shape = r => [r.routed, r.refused, r.executed, r.reasons.map(x => x.code)];

test('R4: under Let Orbit decide an agy build that drifted from the activation runs the fixed configuration instead of refusing the launch', () => {
  const drifted = site(CODEX, answers(DRIFTED));
  assert.deepEqual(shape(drifted), [false, false, CODEX, ['build-unqualified']]);
  assert.match(drifted.reasons[0].detail, new RegExp(`^agy qualified ${CHECKED.replaceAll('.', '\\.')}, observed 9\\.9\\.9\\. Running fixed\\.`));
  assert.match(drifted.reasons[0].detail, /orbit router activate/, 'it still says how to route Gemini again');
  assert.deepEqual([drifted.args, drifted.env, drifted.assignment], [[], {}, null], 'the fixed launch gets no Gemini argument or environment');
  // An agy that cannot be run at all reads the same: unknown is not the qualified build.
  const absent = site(CODEX, fails);
  assert.deepEqual(shape(absent), [false, false, CODEX, ['build-unqualified']]);
  assert.match(absent.reasons[0].detail, /observed unknown\. Running fixed\./);
});

test('R4: under Let Orbit decide an agy --version that never answers runs the fixed configuration, named as a timeout', () => {
  const seen = [];
  const lost = site(CODEX, timedOut(seen));
  assert.deepEqual(shape(lost), [false, false, CODEX, ['build-timeout']]);
  assert.match(lost.reasons[0].detail, /^agy --version did not answer within 15 s.*Running fixed$/);
  assert.doesNotMatch(lost.reasons[0].detail, /qualified|observed/, 'a probe that read nothing is not a changed build');
  assert.deepEqual(seen, [[AGY_CHECKED.command, VERSION_TIMEOUT_MS]]);
});

test('R4: an activated agy that is not the release the adapter checked falls back the same way; any other adapter refusal still refuses', () => {
  // The activation recorded the build agy answers with, but the adapter's own contract is for another release.
  const unchecked = site(CODEX, answers(DRIFTED), { qualified: DRIFTED });
  assert.deepEqual(shape(unchecked), [false, false, CODEX, ['antigravity-build-unqualified']]);
  assert.match(unchecked.reasons[0].detail, /Running fixed$/);
  // A missing worker home is no build drift: nothing says the fixed configuration was what the operator meant.
  const homeless = site(CODEX, answers(CHECKED), { homes: {} });
  assert.deepEqual(shape(homeless), [false, true, null, ['worker-home-required']]);
  const both = site(CODEX, answers(DRIFTED), { qualified: DRIFTED, homes: {} });
  assert.deepEqual(shape(both), [false, true, null, ['antigravity-build-unqualified', 'worker-home-required']]);
});

test('a pinned Gemini profile still refuses a drifted, unobservable or unanswering agy: it has no fixed configuration to run', () => {
  const drifted = site(PINNED, answers(DRIFTED));
  assert.deepEqual(shape(drifted), [false, true, null, ['build-unqualified']]);
  assert.match(drifted.reasons[0].detail, new RegExp(`^agy qualified ${CHECKED.replaceAll('.', '\\.')}, observed 9\\.9\\.9; install the activated release or run orbit router activate again$`));
  assert.doesNotMatch(drifted.reasons[0].detail, /Running fixed/);
  assert.deepEqual(shape(site(PINNED, fails)), [false, true, null, ['build-unqualified']]);
  const lost = site(PINNED, timedOut([]));
  assert.deepEqual(shape(lost), [false, true, null, ['build-timeout']]);
  assert.doesNotMatch(lost.reasons[0].detail, /Running fixed/);
  assert.deepEqual(shape(site(PINNED, answers(DRIFTED), { qualified: DRIFTED })), [false, true, null, ['antigravity-build-unqualified']]);
});

test('the qualified agy routes Gemini on both paths, under the provider\'s own worker home', () => {
  for (const fixed of [CODEX, PINNED]) {
    const routed = site(fixed, answers(CHECKED));
    assert.deepEqual([routed.routed, routed.refused, routed.executed, routed.workerHome], [true, false, neon, HOMES['google-sub']], fixed.harness);
    assert.deepEqual(routed.args, ['--model', neon.model, '--effort', neon.effort]);
  }
  const api = profileConfig(profileById('neon-xhigh'));
  assert.equal(site(CODEX, answers(CHECKED), { choice: api }).workerHome, HOMES.google);
});

// Mirror under Let Orbit decide (BF-MX4M8CAQI650): the Router may choose beam-low while the launch's fixed configuration
// is Codex. A Mirror build that cannot be verified runs Codex instead, as a Gemini route does; a pinned --provider
// mirror has Mirror itself as its only configuration and still refuses.
const beam = profileConfig(profileById('beam-low'));
const MIRRORED = { harness: 'mirror', model: null, effort: null };
const MIRROR_BUILD = 'mirror 0.1.1';

test('R5: under Let Orbit decide a Mirror build that drifted, cannot be observed or never answers runs the fixed configuration', () => {
  const drifted = site(CODEX, answers('mirror 9.9.9'), { choice: beam });
  assert.deepEqual(shape(drifted), [false, false, CODEX, ['build-unqualified']]);
  assert.match(drifted.reasons[0].detail, /^mirror qualified mirror 0\.1\.1, observed mirror 9\.9\.9\. Running fixed\./);
  assert.match(drifted.reasons[0].detail, /orbit router activate/, 'it still says how to route Mirror again');
  assert.deepEqual([drifted.args, drifted.env, drifted.assignment], [[], {}, null], 'the fixed launch gets no Mirror argument or environment');
  const absent = site(CODEX, fails, { choice: beam });
  assert.deepEqual(shape(absent), [false, false, CODEX, ['build-unqualified']]);
  assert.match(absent.reasons[0].detail, /observed unknown\. Running fixed\./);
  const seen = [];
  const lost = site(CODEX, timedOut(seen), { choice: beam });
  assert.deepEqual(shape(lost), [false, false, CODEX, ['build-timeout']]);
  assert.match(lost.reasons[0].detail, /^mirror --version did not answer within 15 s.*Running fixed$/);
  assert.doesNotMatch(lost.reasons[0].detail, /qualified|observed/, 'a probe that read nothing is not a changed build');
  assert.deepEqual(seen, [['mirror', VERSION_TIMEOUT_MS]]);
});

test('R5: a Mirror release the adapter did not check falls back the same way under Let Orbit decide', () => {
  // The activation recorded the build mirror answers with, but the adapter's contract is for another release, and no
  // qualified Mirror install is on this PATH to vouch for it.
  const unchecked = site(CODEX, answers('mirror 9.9.9'), { choice: beam, mirror: 'mirror 9.9.9' });
  assert.deepEqual(shape(unchecked), [false, false, CODEX, ['mirror-build-unqualified']]);
  assert.match(unchecked.reasons[0].detail, /Running fixed$/);
});

test('a pinned --provider mirror still refuses a drifted, unobservable or unanswering Mirror: it has nothing else to run', () => {
  const drifted = site(MIRRORED, answers('mirror 9.9.9'), { choice: beam });
  assert.deepEqual(shape(drifted), [false, true, null, ['build-unqualified']]);
  assert.doesNotMatch(drifted.reasons[0].detail, /Running fixed/);
  assert.deepEqual(shape(site(MIRRORED, fails, { choice: beam })), [false, true, null, ['build-unqualified']]);
  const lost = site(MIRRORED, timedOut([]), { choice: beam });
  assert.deepEqual(shape(lost), [false, true, null, ['build-timeout']]);
  assert.doesNotMatch(lost.reasons[0].detail, /Running fixed/);
  assert.deepEqual(shape(site(MIRRORED, answers('mirror 9.9.9'), { choice: beam, mirror: 'mirror 9.9.9' })), [false, true, null, ['mirror-build-unqualified']]);
});

test('a Mirror assignment outside the adapter\'s contract refuses on both paths; the qualified build routes Mirror on both', () => {
  const offContract = { ...beam, provider: 'openrouter' };
  for (const fixed of [CODEX, MIRRORED]) {
    const refused = site(fixed, answers(MIRROR_BUILD), { choice: offContract });
    assert.deepEqual(shape(refused), [false, true, null, ['mirror-provider-unqualified']], fixed.harness);
    // Drift beside the contract breach is still a refusal: the fallback covers build drift alone.
    const both = site(fixed, answers('mirror 9.9.9'), { choice: offContract, mirror: 'mirror 9.9.9' });
    assert.deepEqual(shape(both), [false, true, null, ['mirror-build-unqualified', 'mirror-provider-unqualified']], fixed.harness);
    const routed = site(fixed, answers(MIRROR_BUILD), { choice: beam });
    assert.deepEqual([routed.routed, routed.refused, routed.executed], [true, false, beam], fixed.harness);
  }
});
