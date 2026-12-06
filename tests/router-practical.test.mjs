import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { promisify } from 'node:util';
import { PROFILES, POLICY_VERSION, PREFERENCES, RECOVERY, FRONTIER_REVIEW_SEATS, agentAlias, profileConfig, profileById, profileFor, nativeEfforts } from '../lib/router/profiles.mjs';
import { plainData } from '../lib/durable-plan.mjs';
import { characterizeWork, offlineSmallTask } from '../lib/router/characterization.mjs';
import { practicalPredictor } from '../lib/router/policy.mjs';
import { route } from '../lib/router/controller.mjs';
import { reservePaid, settlePaid, budgetSummary, readBudget, reconcilePaid } from '../lib/router/budget.mjs';
import { activationPreview, writeActivation, readActivation, readActivationRecord, supersededActivation, activationGap, activationFile, activationGates, profileReadiness, activatesProvider, activatesHarness } from '../lib/router/activation.mjs';
import { readAttempts, reconcilePendingAttempt, recoveryDecision, drainPinnedRecoveryDecision, beginAttempt, completeAttempt, completeBatchAttempt } from '../lib/router/attempts.mjs';
import { inspectPullRequestCi, verifyCompletion, freezeAcceptance } from '../lib/router/completion.mjs';
import { CODEX_CONTRACT, antigravityLaunch, codexLaunch, mirrorLaunch, observedMirror, launchReceipt } from '../lib/router/launch.mjs';
import { practicalInput } from '../lib/router/practical.mjs';
import { eligibility, characterize } from '../lib/router/eligibility.mjs';
import { episodeMetrics } from '../lib/router/report.mjs';
import { admitPaidLaunch, prepareUnattended, runDecision } from '../lib/router/unattended.mjs';
import { nativeProbe, linkKeychains } from '../lib/router/probes/native.mjs';
import { checkUpgrades } from '../lib/router/check-upgrades.mjs';
import { observeBuild, requalify } from '../lib/router/requalify.mjs';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';
import { childSpec, fixtureActivation, practicalFixture, removeFixture } from './helpers/practical-router.mjs';
import { main as routerCommand } from '../ops/router.mjs';
import { main as launchSite, siteRoute } from '../lib/router/launch-site.mjs';
import { readParent, childRouteInput } from '../lib/router/children.mjs';
import { makeProject } from './helpers/project.mjs';
import { appendGateRecord, gateRecord } from '../lib/router/gates.mjs';
import { gateGaps } from '../lib/router/modes.mjs';
import { appendLaunch, launchRecord, readLaunches } from '../lib/router/launch-log.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { prepareGoogleHome, prepareOpenaiHome } from '../lib/router/provider-home.mjs';

const future = '2099-01-01T00:00:00.000Z';
const bound = usd => ({ usd, kind: 'provider-allowance', reference: 'fixture:provider-limit', expires_at: future });
function fixture(t) { const home = mkdtempSync(join(tmpdir(), 'orbit-practical-')); t.after(() => rmSync(home, { recursive: true, force: true })); return { HOME: home }; }
const task = { id: 'T-POLICY', title: 'Implement a specified conversion', status: 'TODO', owner: 'agent', depends_on: [],
  spec: { consequence: 'low', effects: { writes: ['lib/converter.mjs'] } },
  acceptance_criteria: [{ id: 'AC1', text: 'Conversion preserves its input', check: { command: 'node --test tests/converter.test.mjs', expected_exit: 0 } }] };
const declared = { consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent' };
function input(classification) {
  const requires = { tools: ['read'], permissions: classification === 'small' ? ['unrestricted-write'] : ['read-only'] };
  const work = characterizeWork({ task, declared, requires, context: { complexity: classification, readOnly: classification === 'extraction' } });
  const request = { task, caller: { authorized: true }, boundary: 'headless', role: 'implement', declared, requires, work, policy_version: POLICY_VERSION };
  const ctx = { candidates: PROFILES.map(profileConfig), holds: [], availability: { claude: 'available', codex: 'available', mirror: 'available' },
    incumbents: PROFILES.map(profileConfig), qualifications: PROFILES.map(p => ({ ...profileConfig(p), id: p.id, roles: ['implement'], consequence: 'high', tools: ['read'], permissions: ['read-only', 'unrestricted-write'], authority: 'evidence' })),
    predictor: practicalPredictor(work) };
  return { request, ctx };
}
test('characterizeWork bounds every string it passes to the route input', async t => {
  const ac = (text, command) => [{ id: 'AC1', text, check: { command, expected_exit: 0 } }];
  const base = { summary: 'ok', acceptance_criteria: ac('x', 'true'), spec: { effects: { writes: ['lib/a.mjs'] } } };
  const shapes = [
    ['summary tab', { ...base, summary: 'a\tb' }],
    ['command tab', { ...base, acceptance_criteria: ac('x', 'printf a\tb') }],
    ['criterion emoji boundary', { ...base, acceptance_criteria: ac('a'.repeat(599) + '😀', 'true') }],
    ['summary emoji boundary', { ...base, summary: 'a'.repeat(4095) + '😀' }],
    ['long scope entry', { ...base, spec: { effects: { writes: ['p/'.repeat(2100)] } } }],
  ];
  for (const [name, task] of shapes) await t.test(name, () => {
    const work = characterizeWork({ task, requires: { permissions: ['workspace-write'] }, context: { gitWorktree: true } });
    assert.doesNotThrow(() => plainData({ work }));
    assert.ok(work.summary.length <= 4096);
    assert.ok(work.acceptance[0].text.length <= 600);
    assert.ok(work.acceptance[0].check.command.length <= 500);
    assert.ok(work.facts.scope.value.every(s => s.length <= 4096));
    assert.ok(!JSON.stringify(work).includes('\\t'));
  });
});

test('characterization preserves newlines and whole emoji while bounding all work text', () => {
  const dirty = 'a\x00\t\r\x7f\x85\u202e\u2066\udfff\ud800\nb😀';
  const clean = 'a' + ' '.repeat(9) + '\nb😀';
  const work = characterizeWork({
    task: { summary: dirty, acceptance_criteria: [{ id: dirty, text: dirty, check: { command: dirty, expected_exit: 0 } }] },
    declared: { consequence: dirty, reversibility: dirty, verifiability: dirty }, requires: { permissions: [dirty] },
    context: { scope: Array(100).fill(dirty + 'p'.repeat(4200)) },
  });
  assert.doesNotThrow(() => plainData({ work }));
  assert.equal(work.summary, clean);
  assert.deepEqual(work.acceptance[0], { id: clean, text: clean, check: { command: clean, expected_exit: 0 } });
  for (const name of ['consequence', 'reversibility', 'verification']) assert.equal(work.facts[name].value, clean);
  assert.deepEqual(work.facts.permissions.value, [clean]);
  assert.equal(work.facts.scope.value.length, 32);
  assert.ok(work.facts.scope.value.every(s => s.startsWith(clean) && s.length <= 1024));
  const boundary = characterizeWork({ task: { summary: 's'.repeat(4094) + '😀z',
    acceptance_criteria: [{ id: 'a'.repeat(79) + '😀', text: 'b'.repeat(598) + '😀z', check: { command: 'c'.repeat(499) + '😀', expected_exit: 0 } }] } });
  assert.doesNotThrow(() => plainData({ work: boundary }));
  assert.equal(boundary.summary, 's'.repeat(4094) + '😀');
  assert.equal(boundary.acceptance[0].id, 'a'.repeat(79));
  assert.equal(boundary.acceptance[0].text, 'b'.repeat(598) + '😀');
  assert.equal(boundary.acceptance[0].check.command, 'c'.repeat(499));
});

test('practical input bounds advice reasons without changing its classification', t => {
  const f = practicalFixture(t);
  const enriched = practicalInput({ request: { declared, requires: { permissions: ['read-only'] },
    advice: { classification: 'ordinary', reason: 'bad\t\u202e\ud800' + 'x'.repeat(4090) + '😀' } }, ctx: {}, sources: {} },
  { main: f.root, task, env: f.env, advice: false });
  const { predictor, ...ctx } = enriched.ctx;
  assert.equal(typeof predictor, 'function');
  assert.doesNotThrow(() => plainData({ ...enriched, ctx }));
  assert.equal(enriched.request.advice.classification, 'ordinary');
  assert.equal(enriched.request.advice.reason, 'bad   ' + 'x'.repeat(4090));
});

for (const [category, preferences] of Object.entries(PREFERENCES)) test(`practical ${category} chooses the first eligible native profile`, () => {
  const { request, ctx } = input(category);
  if (category !== 'extraction') {
    request.requires.permissions = ['unrestricted-write'];
    ctx.availability.antigravity = 'available';
  }
  const decision = route(request, ctx);
  assert.equal(decision.choice?.profile, preferences[0]);
  assert.equal(decision.policy?.version, POLICY_VERSION);
  ctx.candidates = ctx.candidates.filter(c => c.profile !== preferences[0]);
  assert.equal(route(request, ctx).choice?.profile, preferences[1]);
});

test('the paid daily target prefers an eligible subscription without inventing eligibility', () => {
  const { request, ctx } = input('small');
  request.work.prefer_subscription = true;
  ctx.predictor = practicalPredictor(request.work);
  assert.equal(route(request, ctx).choice.profile, 'sol-low');
  ctx.candidates = ctx.candidates.filter(c => c.provider === 'reflection');
  assert.equal(route(request, ctx).choice.profile, 'beam-low', 'an eligible paid route can use the remaining envelope');
});

test('a consequential assignment holds when only a lower policy tier is available', () => {
  const { request, ctx } = input('consequential');
  ctx.candidates = [profileConfig(profileById('sol-medium'))];
  assert.equal(route(request, ctx).outcome, 'held');
  assert.equal(route(request, ctx).reasons[0].code, 'capable-profile-unavailable');
});

// EN-MX5EMS5HMMFF: a launch pinned to Claude narrows the candidates to Claude's profiles. v1's small tier held none of
// them, so a pinned Claude launch refused small work with capable-profile-unavailable (the launch ledger, 2026-12-01).
// Every orbit-best-guess-v2 tier holds an eligible Claude profile.
for (const tier of Object.keys(PREFERENCES)) test(`a launch pinned to Claude routes ${tier} work to its tier's Claude profile`, () => {
  const { request, ctx } = input(tier);
  if (tier !== 'extraction') request.requires.permissions = ['unrestricted-write'];
  ctx.candidates = ctx.candidates.filter(c => c.harness === 'claude');
  const decision = route(request, ctx);
  assert.equal(decision.policy?.classification, tier);
  assert.equal(decision.choice?.harness, 'claude', JSON.stringify(decision.reasons));
  assert.equal(decision.choice.profile, PREFERENCES[tier].find(id => profileById(id).harness === 'claude'));
});

test('pinned to Claude, small work holds with capable-profile-unavailable when its Claude profile is not a candidate', () => {
  const { request, ctx } = input('small');
  assert.equal(route(request, { ...ctx, candidates: ctx.candidates.filter(c => c.harness === 'claude') }).choice?.profile, 'sonnet-medium');
  ctx.candidates = ctx.candidates.filter(c => c.harness === 'claude' && c.profile !== 'sonnet-medium');
  const decision = route(request, ctx);
  assert.equal(decision.outcome, 'held');
  assert.equal(decision.reasons[0].code, 'capable-profile-unavailable');
});

test('orbit-best-guess-v2 ranks every frontier profile once per tier, keeps the v1 leaders and gives each ranked profile a recovery', () => {
  for (const [tier, ids] of Object.entries(PREFERENCES)) {
    assert.equal(new Set(ids).size, ids.length, `${tier} names a profile twice`);
    for (const id of ids) {
      assert.ok(profileById(id), `${tier}: ${id} is not a profile`);
      assert.ok(RECOVERY[id]?.length, `${tier}: ${id} has no recovery`);
    }
  }
  for (const successors of Object.values(RECOVERY)) for (const id of successors) assert.ok(profileById(id), `recovery names ${id}`);
  const ranked = new Set(Object.values(PREFERENCES).flat());
  for (const id of ['carbon-sub-high', 'carbon-high', 'sonnet-medium', 'sonnet-high', 'astra-62-high']) assert.ok(ranked.has(id), `${id} is in no tier`);
  assert.deepEqual(Object.fromEntries(Object.entries(PREFERENCES).map(([tier, ids]) => [tier, ids[0]])),
    { extraction: 'fable-low', small: 'hydrogen-sub-low', ordinary: 'hydrogen-sub-xhigh', complex: 'neon-sub-xhigh', consequential: 'opus-high' });
  // A verified failure of a frontier or Gemini profile leaves its vendor first (decision 2A).
  for (const id of ['opus-high', 'sonnet-high', 'astra-high', 'astra-62-high', 'sol-high', 'neon-sub-xhigh', 'carbon-sub-high', 'carbon-high'])
    assert.notEqual(profileById(RECOVERY[id][0]).provider.replace(/-sub$/, ''), profileById(id).provider.replace(/-sub$/, ''), id);
});

test('provider home preparation is read-only in check mode, idempotent and never overwrites operator configuration', t => {
  const env = fixture(t);
  // DeepSeek is retired (BF-MX3WI4TYVTEF): the OpenAI home is the one Codex worker home Orbit prepares.
  const openaiPreview = prepareOpenaiHome({ env, check: true, trust: false });
  assert.equal(openaiPreview.status, 'would-prepare');
  assert.equal(existsSync(openaiPreview.home), false);
  const openai = prepareOpenaiHome({ env, trust: false });
  assert.equal(openai.status, 'prepared');
  assert.equal(existsSync(join(openai.home, 'hooks.json')), true);
  assert.equal(prepareOpenaiHome({ env, trust: false }).status, 'present');
  assert.throws(() => prepareOpenaiHome({ env, home: join(env.HOME, '.codex'), trust: false }), /dedicated worker/);
  assert.equal(existsSync(join(env.HOME, '.orbit', 'router', 'workers', 'deepseek')), false, 'no DeepSeek worker home is prepared');
});
test('explicit model and effort override win; fixed policy does not alter the lock', () => {
  const { request, ctx } = input('ordinary');
  request.locks = [{ by: 'operator', harness: 'claude', model: 'claude-opus-5-5[1m]', effort: 'high' }];
  const d = route(request, ctx);
  assert.equal(d.choice?.profile, 'opus-high'); assert.equal(d.predictor.called, false);
});
test('missing characterization and failed advice keep the capable default; kind and points never cheapen work', () => {
  const { request, ctx } = input('ordinary');
  const a = characterizeWork({ task: { ...task, spec: null, kind: 'docs', points: 1 }, context: { complexity: 'small' } });
  assert.equal(a.classification, 'unknown');
  ctx.predictor = practicalPredictor(a, { classification: null, reason: 'timeout' });
  assert.equal(route(request, ctx).choice.profile, 'opus-high', 'unknown work is routed as complex, where Opus leads what is eligible here');
  assert.equal(practicalPredictor(a, { classification: 'small' })(ctx.candidates).profile, 'neon-sub-xhigh');
});
test("a task spec's complexity classifies a complete task; a launch's complexity still wins; extraction is never a task's claim", () => {
  const requires = { permissions: ['workspace-write'] }, context = { gitWorktree: true };
  const ordinary = characterizeWork({ task: { ...task, spec: { ...task.spec, complexity: 'ordinary' } }, requires, context });
  assert.deepEqual([ordinary.classification, ordinary.reason, ordinary.facts.complexity.source], ['ordinary', 'declared-complexity', 'task.spec.complexity']);
  const small = characterizeWork({ task: { ...task, spec: { ...task.spec, complexity: 'small' } }, declared, requires, context });
  assert.equal(small.classification, 'small', 'the small-fix contract holds: low, reversible, independently checked');
  const wins = characterizeWork({ task: { ...task, spec: { ...task.spec, complexity: 'complex' } }, requires, context: { ...context, complexity: 'ordinary' } });
  assert.deepEqual([wins.classification, wins.facts.complexity.source], ['ordinary', 'launch.complexity']);
  const claimed = characterizeWork({ task: { ...task, spec: { ...task.spec, complexity: 'extraction' } }, requires, context });
  assert.deepEqual([claimed.classification, claimed.reason], ['unknown', 'unresolved-complexity']);
});

test('a criterion whose covers lists suite-green is left out of characterization, as a single tag is', () => {
  const criteria = [...task.acceptance_criteria, { id: 'AC9', covers: ['behaviour-test', 'suite-green'], text: 'The whole suite passes', check: { command: 'npm test', expected_exit: 0 } },
    { id: 'AC10', covers: 'suite-green', text: 'The whole suite passes', check: { command: 'npm test', expected_exit: 0 } }];
  const work = characterizeWork({ task: { ...task, acceptance_criteria: criteria }, requires: { permissions: ['workspace-write'] } });
  assert.deepEqual(work.acceptance.map(a => a.id), ['AC1']);
});

// BF-MX4KRPE43MX2, decision 2A (2026-12-01). The order before it put astra-high and both Neon xhigh profiles ahead of
// opus-high on consequential work, sol-high ahead of it on complex work and fable-medium ahead of it on ordinary work,
// and every ladder but opus-high's stayed on, or ended at, astra-high.
test('R6: opus-high outranks astra-high and sol-high on consequential and complex work and fable-medium on ordinary work, and recovery escalates across providers', () => {
  // orbit-best-guess-v2 keeps decision 2A's order and only appends behind it (EN-MX5EMS5HMMFF).
  assert.deepEqual(PREFERENCES.consequential, ['opus-high', 'neon-sub-xhigh', 'astra-high', 'neon-xhigh', 'astra-62-high', 'sonnet-high']);
  assert.deepEqual(PREFERENCES.complex, ['neon-sub-xhigh', 'opus-high', 'neon-xhigh', 'neon-sub-high', 'carbon-sub-high', 'neon-high', 'carbon-high', 'sol-high', 'astra-high', 'astra-62-high', 'sonnet-high']);
  assert.deepEqual(PREFERENCES.ordinary, ['hydrogen-sub-xhigh', 'carbon-sub-medium', 'hydrogen-xhigh', 'carbon-medium', 'sol-medium', 'opus-high', 'fable-medium', 'sonnet-medium']);
  const ahead = (tier, first, second) => PREFERENCES[tier].includes(first) && PREFERENCES[tier].indexOf(first) < PREFERENCES[tier].indexOf(second);
  for (const [tier, later] of [['consequential', 'astra-high'], ['complex', 'astra-high'], ['complex', 'sol-high'], ['ordinary', 'fable-medium']]) assert.ok(ahead(tier, 'opus-high', later), `${tier}: opus-high before ${later}`);
  // With no Antigravity harness available, consequential and complex work go to Claude Opus, not to Codex.
  for (const tier of ['consequential', 'complex']) {
    const { request, ctx } = input(tier);
    request.requires.permissions = ['unrestricted-write'];
    assert.equal(route(request, ctx).choice?.profile, 'opus-high', tier);
  }
  const ladders = {
    'sol-medium': ['opus-high', 'neon-sub-xhigh', 'astra-high'], 'sol-high': ['opus-high', 'neon-sub-xhigh', 'astra-high'],
    'astra-high': ['opus-high', 'neon-sub-xhigh'], 'opus-high': ['neon-sub-xhigh', 'astra-high'],
    'astra-62-high': ['opus-high', 'neon-sub-xhigh'], 'sonnet-high': ['neon-sub-xhigh', 'astra-high', 'opus-high'],
    ...Object.fromEntries(PROFILES.filter(p => /^(neon|carbon|hydrogen)-/.test(p.id)).map(p => [p.id, ['opus-high', 'astra-high']])),
  };
  assert.equal(Object.keys(ladders).length, 18, 'six frontier profiles and the twelve Gemini profiles');
  for (const [from, to] of Object.entries(ladders)) {
    assert.deepEqual(RECOVERY[from], to, from);
    assert.notEqual(profileById(to[0]).provider, profileById(from).provider, `${from} first escalates to another provider`);
  }
  // A ladder never names itself or an unregistered profile, and every registered profile has one.
  assert.deepEqual(Object.keys(RECOVERY).sort(), PROFILES.map(p => p.id).sort());
  for (const [from, to] of Object.entries(RECOVERY)) for (const id of to) assert.ok(profileById(id) && id !== from, `${from} → ${id}`);
  // A verified failure of astra-high, which had no successor, now escalates to Opus through the recovery decision.
  const { request, ctx } = input('consequential');
  const decision = route(request, ctx), astra = profileConfig(profileById('astra-high'));
  const activation = { reference: 'grant', recovery: { max_attempts: 2, mapping: RECOVERY }, gates: { codex: { G5: { verdict: 'excepted', seat: 'operator', reference: 'grant',
    surface: 'codex', expires_at: future, policy: POLICY_VERSION, scope: 'verified-implementation-recovery', max_attempts: 2 } } } };
  const failed = { artifact: 'a', attempts: [{ id: 'one', state: 'stopped', pending_ci: false, choice: astra, failure: { class: 'local-code-error', verified: true } }] };
  assert.equal(recoveryDecision(decision, failed, activation).choice?.profile, 'opus-high');
  // An activation written before this change keeps its own, narrower mapping until `orbit router activate` runs again.
  const older = { ...activation, recovery: { max_attempts: 2, mapping: { ...RECOVERY, 'astra-high': [] } } };
  assert.deepEqual([recoveryDecision(decision, failed, older).outcome, recoveryDecision(decision, failed, older).choice], ['held', null]);
});

// EN-MX4KRPJM16HU: five profiles join the policy on three models. orbit-best-guess-v2 (EN-MX5EMS5HMMFF) ranks each
// behind every v1 entry of its tiers, so none moves a leader; each has a native effort and a recovery ladder off its
// failure.
test('the sonnet, astra-62 and carbon-high profiles carry their models and native efforts, rank behind every v1 entry and recover upward', () => {
  const facts = id => { const p = profileById(id); return [p.harness, p.provider, p.model, p.effort, p.paid ?? false]; };
  assert.deepEqual(Object.fromEntries(['sonnet-medium', 'sonnet-high', 'astra-62-high', 'carbon-sub-high', 'carbon-high'].map(id => [id, facts(id)])), {
    'sonnet-medium': ['claude', 'anthropic', 'claude-sonnet-5-5[1m]', 'medium', false],
    'sonnet-high': ['claude', 'anthropic', 'claude-sonnet-5-5[1m]', 'high', false],
    'astra-62-high': ['codex', 'openai', 'gpt-6.2-astra', 'high', false],
    'carbon-sub-high': ['antigravity', 'google-sub', 'gemini-4-carbon-high', 'high', false],
    'carbon-high': ['antigravity', 'google', 'gemini-4-carbon-high', 'high', true],
  });
  assert.deepEqual(nativeEfforts('claude', 'claude-sonnet-5-5[1m]'), ['low', 'medium', 'high', 'max']);
  assert.deepEqual(nativeEfforts('antigravity', 'gemini-4-carbon-high'), ['high'], 'the slug names its effort');
  assert.equal(nativeEfforts('codex', 'gpt-6.2-astra'), null, 'Codex keeps its harness effort values');
  for (const id of ['carbon-sub-high', 'carbon-high']) assert.deepEqual(profileById(id).permissions, ['unrestricted-write'], id);
  const v1 = { extraction: ['fable-low', 'sol-low'], small: ['hydrogen-sub-low', 'hydrogen-low', 'beam-low', 'sol-low'],
    ordinary: ['hydrogen-sub-xhigh', 'carbon-sub-medium', 'hydrogen-xhigh', 'carbon-medium', 'sol-medium', 'opus-high', 'fable-medium'],
    complex: ['neon-sub-xhigh', 'opus-high', 'neon-xhigh', 'neon-sub-high', 'neon-high', 'sol-high', 'astra-high'],
    consequential: ['opus-high', 'neon-sub-xhigh', 'astra-high', 'neon-xhigh'] };
  for (const [tier, ids] of Object.entries(PREFERENCES)) {
    assert.deepEqual(ids.filter(id => v1[tier].includes(id)), v1[tier], `${tier} keeps the v1 order`);
    const last = Math.max(...v1[tier].map(id => ids.indexOf(id)));
    for (const id of ['sonnet-medium', 'sonnet-high', 'astra-62-high']) if (ids.includes(id)) assert.ok(ids.indexOf(id) > last, `${id} ranks behind every v1 ${tier} entry`);
    // Carbon high follows the Neon high profile of its own provider, the one v1 entry it may precede being that provider's other Neon.
    for (const [carbon, neon] of [['carbon-sub-high', 'neon-sub-high'], ['carbon-high', 'neon-high']]) if (ids.includes(carbon)) assert.equal(ids.indexOf(carbon), ids.indexOf(neon) + 1, `${carbon} follows ${neon}`);
  }
  assert.deepEqual(RECOVERY['sonnet-medium'], ['opus-high', 'astra-high']);
  // EN-MXAA9ZJ5MLGW: fable-high and FRONTIER_REVIEW_SEATS pin qualified high-effort review seats per vendor ladder.
  const fableHigh = profileById('fable-high');
  assert.deepEqual([fableHigh.harness, fableHigh.provider, fableHigh.model, fableHigh.effort], ['claude', 'anthropic', 'claude-fable-5-1[1m]', 'high']);
  assert.ok(nativeEfforts('claude', fableHigh.model).includes('high'));
  assert.equal(agentAlias(fableHigh.model), null, 'fable-high keeps exact-release qualification boundaries intact');
  assert.equal(agentAlias('claude-fable-5-2'), null, 'an unqualified release never gets an implicit alias');
  assert.deepEqual(FRONTIER_REVIEW_SEATS, {
    codex: ['astra-62-high', 'astra-high'],
    claude: ['fable-high', 'opus-high'],
    antigravity: ['carbon-sub-high', 'carbon-high'],
  });
  for (const [harness, seats] of Object.entries(FRONTIER_REVIEW_SEATS)) {
    for (const id of seats) {
      const p = profileById(id);
      assert.ok(p, `FRONTIER_REVIEW_SEATS.${harness} seat ${id} must exist in PROFILES`);
      assert.equal(p.harness, harness);
      assert.equal(p.effort, 'high');
    }
  }
  // Routed work with every new profile eligible still goes where it went before.
  for (const [tier, lead] of [['ordinary', 'sol-medium'], ['complex', 'opus-high'], ['consequential', 'opus-high']]) {
    const { request, ctx } = input(tier);
    request.requires.permissions = ['unrestricted-write'];
    assert.equal(route(request, ctx).choice?.profile, lead, tier);
  }
  // A verified failure of a new profile escalates to its first successor, never back onto itself.
  const { request, ctx } = input('consequential');
  const decision = route(request, ctx);
  const activation = { reference: 'grant', recovery: { max_attempts: 2, mapping: RECOVERY }, gates: Object.fromEntries(['claude', 'codex'].map(h => [h, { G5: { verdict: 'excepted', seat: 'operator', reference: 'grant',
    surface: h, expires_at: future, policy: POLICY_VERSION, scope: 'verified-implementation-recovery', max_attempts: 2 } }])) };
  for (const [from, to] of [['sonnet-medium', 'opus-high'], ['astra-62-high', 'opus-high']]) {
    const failed = { artifact: 'a', attempts: [{ id: 'one', state: 'stopped', pending_ci: false, choice: profileConfig(profileById(from)), failure: { class: 'local-code-error', verified: true } }] };
    assert.equal(recoveryDecision(decision, failed, activation).choice?.profile, to, from);
  }
  // An activation without Google holds no Gemini successor: sonnet-high's ladder then starts at astra-high.
  const withoutGoogle = { ...activation, recovery: { max_attempts: 2, mapping: { ...RECOVERY, 'sonnet-high': ['astra-high', 'opus-high'] } } };
  const sonnet = { artifact: 'a', attempts: [{ id: 'one', state: 'stopped', pending_ci: false, choice: profileConfig(profileById('sonnet-high')), failure: { class: 'local-code-error', verified: true } }] };
  assert.equal(recoveryDecision(decision, sonnet, withoutGoogle).choice?.profile, 'astra-high');
  // An unverified failure is not recovered, whichever profile failed.
  const unverified = { artifact: 'a', attempts: [{ ...sonnet.attempts[0], failure: { class: 'local-code-error', verified: false } }] };
  assert.equal(recoveryDecision(decision, unverified, activation).choice, null);
});

// BF-MX4KRPE43MX2, decision 1A. Yolo dispatches with unrestricted-write, which left every worktree task's reversibility
// unknown: the work then needed high coverage, and each low-qualified profile was excluded as consequence-not-covered.
test('R5: a low-consequence task with a declared write scope in its own git worktree stays reversible under unrestricted-write', () => {
  const requires = { permissions: ['unrestricted-write'] }, context = { gitWorktree: true };
  const required = work => characterize({ role: 'implement', policy_version: POLICY_VERSION, declared: {}, work }).required_consequence;
  const work = characterizeWork({ task, requires, context });
  assert.deepEqual(work.facts.reversibility, { value: 'reversible', source: 'launch.isolation', inferred: true });
  assert.equal(required(work), 'low');
  assert.ok(work.eligible_classes.includes('small'), 'the small-fix contract can hold again');
  // The caller's own declaration of low consequence counts as the task's does.
  assert.equal(characterizeWork({ task: { ...task, spec: { effects: task.spec.effects } }, declared: { consequence: 'low' }, requires, context }).facts.reversibility.value, 'reversible');
  // Each part of the contract is required: without it reversibility stays unknown and the work needs high coverage.
  const missing = {
    'no git worktree': { context: {} },
    'no declared write scope': { task: { ...task, spec: { consequence: 'low' } } },
    'an undeclared consequence': { task: { ...task, spec: { effects: task.spec.effects } } },
    'a high consequence': { task: { ...task, spec: { ...task.spec, consequence: 'high' } } },
    'a permission beyond the worktree': { requires: { permissions: ['unrestricted-write', 'production-write'] } },
    'an unknown permission': { requires: { permissions: ['unrestricted-write', 'write'] } },
  };
  for (const [name, over] of Object.entries(missing)) {
    const without = characterizeWork({ task, requires, context, ...over });
    assert.equal(without.facts.reversibility.value, 'unknown', name);
    assert.equal(required(without), 'high', name);
  }
  // What already inferred it is unchanged, and a caller's declaration still wins.
  assert.equal(characterizeWork({ task: { ...task, spec: { effects: task.spec.effects } }, requires: { permissions: ['workspace-write'] }, context }).facts.reversibility.value, 'reversible');
  assert.deepEqual(characterizeWork({ task, declared: { reversibility: 'irreversible' }, requires, context }).facts.reversibility, { value: 'irreversible', source: 'caller', inferred: false });
});

// Gemini 4 profiles lead the small, ordinary and complex tiers (subscription first, then API-key), per operator
// instruction (2026-11-28), and each recovers onto a stronger profile of another provider.
test('gemini profiles lead implementation tiers and recover off-provider', t => {
  const gemini = { small: 'hydrogen-low', ordinary: 'carbon-medium', complex: 'neon-high', xhigh: 'neon-xhigh' };
  assert.deepEqual(Object.fromEntries(Object.entries(gemini).map(([, id]) => [id, [profileById(id).harness, profileById(id).provider, profileById(id).model, profileById(id).effort, profileById(id).paid]])), {
    'hydrogen-low': ['antigravity', 'google', 'gemini-4-hydrogen-low', 'low', true],
    'carbon-medium': ['antigravity', 'google', 'gemini-4-carbon-medium', 'medium', true],
    'neon-high': ['antigravity', 'google', 'gemini-4-neon-high', 'high', true],
    'neon-xhigh': ['antigravity', 'google', 'gemini-4-neon-xhigh', 'xhigh', true],
  });
  assert.deepEqual(PREFERENCES.extraction, ['fable-low', 'sol-low'], 'extraction has no Antigravity profile');
  // Decision 2A (BF-MX4KRPE43MX2): Claude Opus leads consequential work; Gemini still leads the other implementation tiers.
  for (const [tier, expectedLead] of [['small', 'hydrogen-sub-low'], ['ordinary', 'hydrogen-sub-xhigh'], ['complex', 'neon-sub-xhigh'], ['consequential', 'opus-high']]) {
    assert.equal(PREFERENCES[tier][0], expectedLead, `${expectedLead} leads ${tier}`);
    const { request, ctx } = input(tier);
    request.requires.permissions = ['unrestricted-write'];
    ctx.availability.antigravity = 'available';
    assert.equal(route(request, ctx).choice?.profile, expectedLead);
  }
  for (const id of Object.values(gemini)) {
    assert.deepEqual(profileById(id).permissions, ['unrestricted-write']);
    assert.deepEqual(nativeEfforts('antigravity', profileById(id).model), [profileById(id).effort]);
  }
  assert.equal(nativeEfforts('antigravity', 'gemini-pro-orchestrator'), null, 'an unpinned slug keeps the harness values');
  // Recovery leaves Google for a stronger profile on another provider.
  for (const id of Object.values(gemini)) {
    assert.deepEqual(RECOVERY[id], ['opus-high', 'astra-high'], id);
    for (const next of RECOVERY[id]) assert.ok(!['google', 'google-sub'].includes(profileById(next).provider), `${id} → ${next}`);
  }

  // Readiness: each missing piece is a named exclusion, which eligibility reports for that profile alone.
  const env = { ...fixture(t), GEMINI_API_KEY: 'fixture' };
  const home = join(env.HOME, 'workers', 'google');
  prepareGoogleHome({ env, home });
  const ready = { env, project: join(env.HOME, 'repo'), homes: { google: home }, bounds: { google: bound(1) },
    builds: { antigravity: '1.5.24' }, profiles: Object.values(gemini) };
  assert.deepEqual(profileReadiness(profileById('carbon-medium'), ready), []);
  // The operator may add settings of their own: readiness asks what the adapter's preflight asks, the Gemini provider.
  const own = join(env.HOME, 'workers', 'own');
  mkdirSync(join(own, '.gemini', 'antigravity-cli'), { recursive: true });
  writeFileSync(join(own, '.gemini', 'antigravity-cli', 'settings.json'), JSON.stringify({ modelProvider: 'gemini', permissions: { allow: ['command(git)'] } }));
  assert.deepEqual(profileReadiness(profileById('carbon-medium'), { ...ready, homes: { google: own } }), []);
  const missing = {
    activation: { ...ready, profiles: ['sol-medium'] },
    key: { ...ready, env: { HOME: env.HOME } },
    'worker home': { ...ready, homes: {} },
    'worker settings': { ...ready, homes: { google: env.HOME } },
    'google bound': { ...ready, bounds: { reflection: bound(1) } },
    build: { ...ready, builds: { codex: '1' } },
    'agy release': { ...ready, builds: { antigravity: '1.5.23' } },
  };
  const expected = {
    activation: /carbon-medium is not in the current activation/,
    key: /GEMINI_API_KEY missing/,
    'worker home': /dedicated google worker home missing/,
    'worker settings': /Antigravity worker settings missing or without "modelProvider": "gemini"/,
    'google bound': /google requires an enforced paid allowance/,
    build: /antigravity executable\/build unavailable/,
    'agy release': /agy 1\.5\.23 is not the release the Antigravity adapter was checked on \(1\.5\.24\)/,
  };
  const { request, ctx } = input('ordinary');
  request.requires.permissions = ['unrestricted-write'];
  ctx.availability.antigravity = 'available';
  for (const [name, context] of Object.entries(missing)) {
    const reasons = profileReadiness(profileById('carbon-medium'), context);
    assert.ok(reasons.some(r => expected[name].test(r)), `${name}: ${reasons.join('; ')}`);
    const d = route(request, { ...ctx, candidates: ctx.candidates.filter(c => c.profile === 'carbon-medium'), profileExclusions: { 'carbon-medium': reasons } });
    assert.equal(d.choice, null, `${name}: nothing else is eligible, so nothing is chosen`);
    const excluded = d.excluded.find(x => x.config.profile === 'carbon-medium');
    assert.ok(excluded.reasons.some(r => r.code === 'profile-unavailable' && expected[name].test(r.detail)), name);
  }
  // A missing activation grants no profile at all: the request names that, and Gemini is excluded with the rest.
  const main = join(env.HOME, 'repo'); mkdirSync(main);
  const none = practicalInput({ request: { ...request, role: 'implement' }, ctx: { holds: [], qualifications: [], availability: { antigravity: 'available' } }, sources: {} }, { main, env, advice: false });
  assert.deepEqual(none.sources.activation, { status: 'none-recorded', detail: 'operator activation missing or expired' });
  const offered = eligibility(none.request, characterize(none.request), none.ctx);
  assert.equal(offered.eligible.length, 0);
  assert.ok(offered.excluded.find(x => x.config.profile === 'carbon-medium').reasons.some(r => r.code === 'unqualified-role'));
});
// T-MWXIG6T3TR3C: once agy had replaced itself with 1.5.18, macOS checked the new binary on its first launch and
// `agy --version` took over 3 s. The 2 s probe was killed, so activation recorded builds.antigravity: null and refused
// every Gemini profile as "executable/build unavailable" while agy itself printed 1.5.18. This agy answers after 2.5 s.
test('activation with Google reads the build of an agy whose first --version takes longer than two seconds', t => {
  const env = { ...fixture(t), GEMINI_API_KEY: 'fixture' };
  const bin = join(env.HOME, 'bin'), log = join(env.HOME, 'agy-version.log'), google = join(env.HOME, 'workers', 'google');
  mkdirSync(bin);
  prepareGoogleHome({ env, home: google });
  writeFileSync(join(bin, 'agy'), `#!${process.execPath}
// clock-allow: outlasts the old 2 s version-probe bound on purpose, as a freshly installed agy's first run did
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2500);
require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv: process.argv.slice(2), HOME: process.env.HOME, hold: process.env.AGY_CLI_DISABLE_AUTO_UPDATE }) + '\\n');
console.log('1.5.24');
`, { mode: 0o755 });
  env.PATH = bin;
  const preview = activationPreview(env.HOME, { env, gates: {}, settings: { homes: { google } } });
  assert.equal(preview.record.builds.antigravity, '1.5.24');
  for (const id of ['hydrogen-low', 'carbon-medium', 'neon-high']) {
    const reasons = preview.profiles.find(r => r.id === id).reasons;
    assert.ok(!reasons.some(r => /antigravity executable\/build unavailable/.test(r)), `${id}: ${reasons.join('; ')}`);
  }
  // The probe ran under the worker home, holding the release the way agy honours (=true; =1 is ignored).
  assert.deepEqual(readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)), [{ argv: ['--version'], HOME: google, hold: 'true' }]);
});
// A slow harness executable: `--version` answers `<name> 9.9.9` after `ms`, as a freshly upgraded binary's first run
// does while macOS checks it; `ms: null` never answers. Each call is logged, so a test can count the probes.
function slowHarness(bin, name, ms) {
  const log = join(bin, `${name}.log`);
  writeFileSync(join(bin, name), `#!${process.execPath}
// clock-allow: outlasts the old short version-probe bounds on purpose, as a freshly upgraded binary's first run did
require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n');
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${ms ?? 60000});
console.log(${JSON.stringify(`${name} 9.9.9`)});
`, { mode: 0o755 });
  return log;
}
// T-MWXLVOODI5VD: after `brew upgrade`, macOS checked each new binary on its first launch. Measured 2026-11-27 under a
// scratch HOME: claude 2.1.326 (353 MB) took 4.27 s, codex 0.171.0 (298 MB) 6.18 s. The 2 s probe was killed, so
// activation recorded the build as null and blocked every profile of that harness. These answer after 7 s.
test('R1: activation reads the build of a claude, codex and mirror whose first --version takes 7 s', t => {
  const env = fixture(t), bin = join(env.HOME, 'bin'), free = { ...bound(0), kind: 'provider-free-allowance' };
  mkdirSync(bin);
  for (const name of ['claude', 'codex', 'mirror']) slowHarness(bin, name, 7000);
  env.PATH = `${bin}:/usr/bin:/bin`;
  const preview = activationPreview(env.HOME, { env, gates: {}, settings: { bounds: { reflection: free } } });
  assert.deepEqual(preview.record.builds, { codex: 'codex 9.9.9', claude: 'claude 9.9.9', mirror: 'mirror 9.9.9' });
  for (const row of preview.profiles) assert.ok(!row.reasons.some(r => /executable\/build unavailable/.test(r)), `${row.id}: ${row.reasons.join('; ')}`);
});
// What spawnSync returns for a probe it killed at its bound; `seen` collects the bound each probe was given.
const timedOutProbe = seen => (command, _args, options) => {
  seen.push(options.timeout);
  return { status: null, signal: 'SIGTERM', stdout: null, error: Object.assign(new Error(`spawnSync ${command} ETIMEDOUT`), { code: 'ETIMEDOUT' }) };
};
const ALL_GATES = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01T00:00:00Z' }]));
test('R2: the launch-time build check reads a codex whose first --version takes 3 s, and names a probe that never answers', t => {
  const env = fixture(t), bin = join(env.HOME, 'bin'), seen = [];
  mkdirSync(bin);
  slowHarness(bin, 'codex', 3000);
  env.PATH = `${bin}:/usr/bin:/bin`;
  const fixed = { harness: 'codex', model: 'gpt-6.1-sol', effort: null };
  const site = (choice, probe, onSite = fixed) => siteRoute({ config: { router: { mode: 'automatic' } }, fixed: onSite, launchHarness: choice.harness,
    decision: { outcome: 'selected', choice, reasons: [] }, gates: ALL_GATES, env, probe,
    activation: { builds: { codex: 'codex 9.9.9', mirror: 'mirror 9.9.9' } } });
  const sol = profileConfig(profileById('sol-medium'));
  const slow = site(sol);
  assert.ok(!slow.reasons.some(r => /^build-/.test(r.code)), JSON.stringify(slow.reasons));
  // Never answering is a timeout, not a changed build: codex runs fixed, and so does a Mirror route chosen in place of
  // it (BF-MX4M8CAQI650); a pinned Mirror, with nothing to fall back to, refuses.
  const lost = site(sol, timedOutProbe(seen));
  assert.deepEqual([lost.executed, lost.refused, lost.reasons.map(r => r.code)], [fixed, false, ['build-timeout']]);
  assert.match(lost.reasons[0].detail, /^codex --version did not answer within 15 s.*Running fixed$/);
  assert.doesNotMatch(lost.reasons[0].detail, /qualified|observed/);
  const beam = profileConfig(profileById('beam-low'));
  const mirror = site(beam, timedOutProbe(seen));
  assert.deepEqual([mirror.executed, mirror.refused, mirror.reasons.map(r => r.code)], [fixed, false, ['build-timeout']]);
  assert.match(mirror.reasons[0].detail, /^mirror --version did not answer within 15 s.*Running fixed$/);
  const pinned = { harness: 'mirror', model: null, effort: null };
  const refused = site(beam, timedOutProbe(seen), pinned);
  assert.deepEqual([refused.executed, refused.refused, refused.reasons.map(r => r.code)], [null, true, ['build-timeout']]);
  assert.doesNotMatch(refused.reasons[0].detail, /Running fixed/);
  assert.deepEqual(seen, [VERSION_TIMEOUT_MS, VERSION_TIMEOUT_MS, VERSION_TIMEOUT_MS]);
});
test('R3: requalification reads a codex whose first --version takes 3 s, and fails a probe that never answers as a timeout', t => {
  const env = fixture(t), bin = join(env.HOME, 'bin'), file = join(env.HOME, 'settings.json'), seen = [];
  mkdirSync(bin);
  slowHarness(bin, 'codex', 3000);
  env.PATH = `${bin}:/usr/bin:/bin`;
  assert.equal(observeBuild('codex', env), 'codex 9.9.9');
  writeFileSync(file, '{"homes":{}}');
  let failure;
  assert.throws(() => requalify(file, { env, harness: 'codex', probe: () => ({ receipt: 'fixture' }), observe: (h, e) => observeBuild(h, e, timedOutProbe(seen)) }),
    e => { failure = e; return /codex qualification failed/.test(e.message); });
  assert.match(failure.cause.message, /^codex --version did not answer within 15 s/);
  const evidence = JSON.parse(readFileSync(/Evidence: (.+)$/.exec(failure.message)[1], 'utf8'));
  assert.equal(evidence.status, 'failed');
  assert.match(evidence.reason, /did not answer within 15 s/);
  assert.doesNotMatch(evidence.reason, /build unknown/);
  assert.equal(readFileSync(file, 'utf8'), '{"homes":{}}', 'a timed-out probe pins nothing');
  assert.deepEqual(seen, [VERSION_TIMEOUT_MS]);
});
test('a bounded small task holds when hydrogen-low is the only available candidate', () => {
  const { request, ctx } = input('small');
  request.requires = { tools: ['read', 'shell', 'edit'], permissions: ['workspace-write'] };
  const hydrogen = profileConfig(profileById('hydrogen-low'));
  const decision = route(request, { ...ctx, candidates: [hydrogen], availability: { antigravity: 'available' },
    qualifications: [{ ...hydrogen, id: 'hydrogen-low', roles: ['implement'], consequence: 'high',
      ...request.requires, authority: 'evidence' }] });
  assert.equal(decision.choice, null);
  assert.ok(decision.excluded.find(candidate => candidate.config.profile === 'hydrogen-low')
    ?.reasons.some(reason => reason.code === 'profile-permission'));
});

test('the Antigravity launch adapter applies a pinned writable Gemini profile on the checked build only', () => {
  const p = profileConfig(profileById('neon-high'));
  const a = antigravityLaunch(p, { writable: true, workerHome: '/tmp/dedicated-google', build: '1.5.24' });
  assert.deepEqual(a.refused, []);
  assert.deepEqual(a.args, ['--model', 'gemini-4-neon-high', '--effort', 'high']);
  assert.equal(a.workerHome, '/tmp/dedicated-google');
  assert.deepEqual(a.env, {});
  assert.equal(antigravityLaunch(p, { writable: true, workerHome: '/tmp/g', build: 'Antigravity CLI v1.5.24 (stable)' }).refused.length, 0, 'a packaging label is the same build');
  const codes = r => r.refused.map(x => x.code);
  assert.deepEqual(codes(antigravityLaunch(p, { writable: false, workerHome: '/tmp/g', build: '1.5.24' })), ['antigravity-read-only-unavailable']);
  assert.deepEqual(codes(antigravityLaunch(p, { writable: true, workerHome: '/tmp/g', build: '1.5.16' })), ['antigravity-build-unqualified']);
  assert.deepEqual(codes(antigravityLaunch(p, { writable: true, workerHome: '/tmp/g', build: null })), ['antigravity-build-unqualified']);
  assert.deepEqual(codes(antigravityLaunch(p, { writable: true, workerHome: null, build: '1.5.24' })), ['worker-home-required']);
  assert.deepEqual(codes(antigravityLaunch({ ...p, effort: 'low' }, { writable: true, workerHome: '/tmp/g', build: '1.5.24' })), ['effort-unsupported']);
  assert.deepEqual(codes(antigravityLaunch({ ...p, provider: 'openai' }, { writable: true, workerHome: '/tmp/g', build: '1.5.24' })), ['antigravity-provider-unqualified']);
});
test('substantive review raises consequence; Mirror cannot satisfy read-only eligibility', () => {
  const work = characterizeWork({ task, declared, requires: { permissions: ['read-only'] }, context: { role: 'review', complexity: 'small' } });
  assert.equal(work.classification, 'consequential');
  const { request, ctx } = input('small'); request.requires.permissions = ['read-only'];
  const d = route(request, ctx);
  assert.equal(d.choice.profile, 'sol-low');
  assert.ok(d.excluded.find(x => x.config.profile === 'beam-low').reasons.some(r => r.code === 'profile-permission'));
});
// BF-MX3WI4TYVTEF: DeepSeek is retired. An assignment an older record or decision still names never launches, and no
// Codex launch builds a DeepSeek provider; the OpenAI profiles keep the dedicated home and the delegation removal.
test('a DeepSeek assignment is refused at launch and the OpenAI profiles keep the removal contract', () => {
  for (const legacy of [{ harness: 'codex', provider: 'deepseek', model: 'deepseek-flash', effort: 'none' }, { harness: 'codex', model: 'deepseek-v4-pro', effort: 'high' }]) {
    assert.deepEqual(codexLaunch(legacy, { writable: true, workerHome: '/tmp/dedicated-deepseek' }).refused.map(r => r.code), ['provider-retired'], legacy.model);
  }
  assert.equal(nativeEfforts('codex', 'deepseek-v4-pro'), null);
  assert.equal(profileFor({ harness: 'codex', model: 'deepseek-flash', effort: 'low' }), null);
  for (const id of ['flash-none', 'flash-low', 'pro-high']) assert.equal(profileById(id), null, id);
  const a = codexLaunch(profileConfig(profileById('sol-low')), { writable: true, workerHome: '/tmp/dedicated-openai' });
  assert.deepEqual(a.refused, []); assert.equal(a.env.CODEX_HOME, '/tmp/dedicated-openai');
  assert.ok(a.args.includes('model_provider="openai"')); assert.ok(a.args.includes('model_reasoning_effort="low"'));
  assert.ok(a.args.includes('features.multi_agent=false')); assert.ok(a.args.includes('agents.enabled=false'));
  assert.doesNotMatch(a.args.join(' '), /deepseek/);
});
test('Mirror applies the requested profile only on a writable pinned boundary; receipts never infer effort', () => {
  const p = profileConfig(profileById('beam-low'));
  assert.equal(mirrorLaunch(p, { writable: true, build: 'mirror 0.1.1' }).refused.length, 0);
  assert.equal(mirrorLaunch(p, { writable: true, build: 'mirror 0.1.1 (packaged)' }).refused.length, 0);
  assert.ok(mirrorLaunch(p, { writable: true, build: 'mirror 0.1.2 (based on 0.1.1)' }).refused.length);
  assert.ok(mirrorLaunch(p, { writable: false, build: 'mirror 0.1.1' }).refused.length);
  assert.ok(mirrorLaunch(p, { writable: true, build: 'mirror 0.1.2' }).refused.length);
  const observed = observedMirror([{ inference: { model: p.model, api: p.provider, reasoning_effort: 'low' } }]);
  assert.equal(launchReceipt({ harness: 'mirror', requested: p, observed }).observation, 'confirmed');
  assert.equal(launchReceipt({ harness: 'mirror', requested: p, observed: { ...observed, effort: 'max' } }).observation, 'mismatch');
  assert.equal(launchReceipt({ harness: 'mirror', requested: p, observed: null }).observation, 'unknown');
});
test('concurrent cross-project reservations cannot exceed the machine ceiling', async t => {
  const env = fixture(t), module = new URL('../lib/router/budget.mjs', import.meta.url).href;
  const script = `import { reservePaid } from ${JSON.stringify(module)}; console.log(JSON.stringify(reservePaid({id:process.argv[1],project:process.argv[1],provider:'deepseek',bound:${JSON.stringify(bound(15))}})));`;
  const results = await Promise.all(Array.from({ length: 7 }, (_, i) => promisify(execFile)(process.execPath, ['--input-type=module', '-e', script, `project-${i}`], { env })));
  assert.equal(results.map(r => JSON.parse(r.stdout)).filter(r => r.status === 'reserved').length, 5);
  assert.equal(budgetSummary({ env }).reserved_usd, 75);
});
test('an evidenced free provider allowance reserves zero without inventing measured usage', t => {
  const env = fixture(t), free = { ...bound(0), kind: 'provider-free-allowance' };
  const reserve = (id, b) => reservePaid({ id, project: 'fixture', provider: 'reflection', bound: b, env });
  assert.equal(reserve('paid', bound(75)).status, 'reserved');
  assert.equal(reserve('free', free).status, 'reserved', 'free work fits even with the paid ceiling reserved');
  assert.equal(reserve('free', free).reason, 'reservation-already-used');
  // BF-MX5UB2ZXDR6G: zero enforced exposure with no usage reported settles at zero, never stuck unresolved.
  assert.equal(settlePaid('free', null, { env }).status, 'settled');
  assert.equal(readBudget({ env }).reservations.free.state, 'settled');
  assert.equal(readBudget({ env }).reservations.free.spent, 0);
  assert.equal(budgetSummary({ env }).reserved_usd, 75);
  for (const b of [bound(0), { ...free, usd: 1 }, { ...free, usd: -1 }, { ...free, reference: '' }, { ...free, expires_at: '2000-01-01' }]) {
    assert.equal(reserve('invalid', b).reason, 'paid-exposure-unbounded');
  }
  // Google is opted in by its home and given no bound; Reflection's evidenced free allowance is one.
  const preview = activationPreview(env.HOME, { env, builds: {}, gates: {}, settings: { homes: { google: join(env.HOME, 'google') }, bounds: { reflection: free } } });
  assert.ok(!preview.blockers.some(b => b.startsWith('reflection:')));
  assert.ok(preview.blockers.includes('google: current provider-enforced allowance required'));
  assert.equal(settlePaid('free', 0.01, { env }).status, 'bound-exceeded', 'a later bill is reported, never silently treated as free');
  assert.equal(reserve('after-bill', free).reason, 'provider-free-allowance-violated');
});
test('unknown usage and reservations survive restart and midnight; recovery shares the same ceiling', t => {
  const env = fixture(t), now = +new Date(2026, 10, 9, 23, 59), later = now + 120000;
  assert.equal(reservePaid({ id: 'first', project: 'a', provider: 'deepseek', bound: bound(30), env, now }).status, 'reserved');
  assert.equal(settlePaid('first', null, { env, now }).status, 'pending-usage');
  assert.equal(budgetSummary({ env, now: later }).reserved_usd, 30);
  // BF-MX5UB2ZXDR6G: yesterday's exposure holds the ceiling, not today's target.
  assert.equal(budgetSummary({ env, now: later }).today_reserved_usd, 0);
  assert.equal(budgetSummary({ env, now: later }).prefer_subscription, false);
  assert.equal(reservePaid({ id: 'retry', project: 'b', provider: 'reflection', bound: bound(45), env, now: later, recovery: true }).status, 'reserved');
  assert.equal(reservePaid({ id: 'over', project: 'a', provider: 'deepseek', bound: bound(1), env, now: later }).reason, 'paid-ceiling');
  assert.equal(settlePaid('first', 10, { env, now: later }).released, 20);
  assert.equal(settlePaid('first', 10, { env }).status, 'already-settled');
  assert.throws(() => settlePaid('first', 0, { env }), /different amount/);
  assert.equal(readBudget({ env }).reservations.first.spent, 10);
  assert.equal(reservePaid({ id: 'unknown', project: 'a', provider: 'deepseek', bound: null, env }).reason, 'paid-exposure-unbounded');
});
test('recovery survives restart, transfers the contract and consumes exactly one shared retry', t => {
  const env = fixture(t), main = env.HOME, artifact = '/fixture/worktree:T-POLICY';
  const acceptance = task.acceptance_criteria, first = profileConfig(profileById('sol-medium'));
  beginAttempt({ main, artifact, id: 'one', choice: first, acceptance, branch: 'task', grant: 'grant' });
  assert.throws(() => beginAttempt({ main, artifact, id: 'duplicate', choice: first, acceptance, branch: 'task', grant: 'grant' }), /ownership/);
  const { request, ctx } = input('ordinary'), decision = route(request, ctx);
  const activation = { reference: 'grant', recovery: { max_attempts: 2, mapping: RECOVERY },
    gates: { codex: { G5: { verdict: 'excepted', seat: 'operator', reference: 'grant', surface: 'codex', expires_at: future,
      policy: POLICY_VERSION, scope: 'verified-implementation-recovery', max_attempts: 2 } } } };
  assert.equal(recoveryDecision(decision, readAttempts(main, artifact), activation).outcome, 'held');
  completeAttempt({ main, artifact, id: 'one', failure: { class: 'local-code-error', verified: true }, diagnostics: ['failed check'], pending_ci: false, usage: { paid_usd: 3 }, pr: 'pr:1' });
  const retry = recoveryDecision(decision, readAttempts(main, artifact), activation);
  assert.equal(recoveryDecision(decision, readAttempts(main, artifact), activation, { gates: { G5: { verdict: 'fail', expires_at: future } } }).outcome, 'held');
  assert.equal(retry.choice.profile, 'opus-high'); assert.equal(retry.recovery.pr, 'pr:1');
  assert.deepEqual(retry.recovery.acceptance, acceptance); assert.equal(retry.recovery.usage.paid_usd, 3);
  assert.throws(() => beginAttempt({ main, artifact, id: 'unauthorized', choice: retry.choice, acceptance, branch: 'task', grant: 'grant' }), /authorized stronger successor/);
  beginAttempt({ main, artifact, id: 'two', choice: retry.choice, acceptance, branch: 'task', grant: 'grant', recovery: retry.recovery });
  completeAttempt({ main, artifact, id: 'two', failure: { class: 'local-code-error', verified: true }, pending_ci: false });
  assert.equal(recoveryDecision(decision, readAttempts(main, artifact), activation).outcome, 'held');
  assert.throws(() => beginAttempt({ main, artifact, id: 'three', choice: first, acceptance, branch: 'task', grant: 'grant' }), /two worker attempts/);
});
test('pending CI, infrastructure and permission failures never escalate; exit success is not acceptance', t => {
  const { request, ctx } = input('ordinary'), d = route(request, ctx), activation = { recovery: { max_attempts: 2, mapping: RECOVERY } };
  for (const f of ['infrastructure', 'permission-refused', 'absent-information']) {
    assert.equal(recoveryDecision(d, { attempts: [{ state: 'stopped', pending_ci: false, choice: d.choice, failure: { class: f, verified: true } }] }, activation).outcome, 'held');
  }
  const env = fixture(t), dir = env.HOME;
  mkdirSync(join(dir, 'tests'));
  writeFileSync(join(dir, 'tests/converter.test.mjs'), '// independent original check');
  const acceptance = freezeAcceptance(task.acceptance_criteria, dir);
  const verification = verifyCompletion({ dir, acceptance,
    execute: (bin) => bin === 'gh' ? { status: 0, stdout: JSON.stringify({ state: 'OPEN', url: 'pr:1', statusCheckRollup: [{ status: 'IN_PROGRESS' }] }) }
      : { status: 1, stdout: 'ERR_ASSERTION: reproduced failure' } });
  assert.equal(verification.failure.verified, true); assert.equal(verification.pending_ci, true);
  writeFileSync(join(dir, 'tests/converter.test.mjs'), '// worker replaced the check');
  const edited = verifyCompletion({ dir, acceptance, execute: bin => {
    assert.equal(bin, 'gh', 'changed acceptance code is not executed as independent evidence');
    return { status: 0, stdout: JSON.stringify({ state: 'OPEN', statusCheckRollup: [] }) };
  } });
  assert.equal(edited.failure, null); assert.equal(edited.pending_ci, true);
});
test('activation build identity is preserved or refused', async t => {
  const root = makeProject();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const f = fixtureActivation(root, join(root, 'home'), { reflection: false });
  const file = activationFile(root, f.env), original = readFileSync(file, 'utf8');
  const binary = join(f.env.HOME, 'bin', 'claude');
  const preview = build => activationPreview(root, { env: f.env, gates: f.gates,
    settings: { ...f.settings, boundaries: f.settings.boundaries.map(b => b.harness === 'claude' ? { ...b, build } : b) } });
  const output = build => writeFileSync(binary, `#!${process.execPath}\nprocess.stdout.write(${JSON.stringify(build + '\n')});\n`, { mode: 0o755 });
  for (const build of ['v'.repeat(201), 'v'.repeat(4094) + '😀', '  version 😀  ']) await t.test(`preserves ${build.length} units`, () => {
    output(build);
    const p = preview(build);
    assert.equal(p.record.builds.claude, build);
    assert.equal(p.ready, true, p.blockers.join('; '));
    assert.equal(p.record.grants.boundaryQualifications.find(b => b.harness === 'claude').build, build);
    writeActivation(root, p, { env: f.env });
    assert.equal(readActivation(root, { env: f.env }).builds.claude, build);
    writeFileSync(file, original);
  });
  for (const [name, build] of [['tab', 'v\tbad'], ['edge tab', '\tv'], ['control', 'v\x01bad'], ['bidi', 'v\u202ebad'], ['oversized', 'v'.repeat(4200)]]) {
    await t.test(`refuses ${name}`, () => {
      writeFileSync(file, original);
      output(build);
      assert.throws(() => writeActivation(root, preview(build), { env: f.env }), /builds?\.claude.*(control|4096)/);
      assert.equal(readFileSync(file, 'utf8'), original);
      const record = JSON.parse(original); record.builds.claude = build;
      assert.throws(() => writeActivation(root, { ready: true, record }, { env: f.env }), /builds?\.claude/);
      assert.equal(readFileSync(file, 'utf8'), original);
      writeFileSync(file, JSON.stringify(record));
      assert.throws(() => readActivation(root, { env: f.env }), /builds?\.claude/);
      writeFileSync(file, original);
    });
  }
  await t.test('failed version query leaves authority unchanged', () => {
    writeFileSync(binary, '#!/bin/sh\nexit 1\n');
    const p = preview('fixture');
    assert.equal(p.ready, false);
    assert.ok(p.blockers.some(b => b.includes('claude executable/build unavailable')));
    assert.throws(() => writeActivation(root, p, { env: f.env }), /activation incomplete/);
    assert.equal(readFileSync(file, 'utf8'), original);
  });
});

test('requalification build observations preserve identity and refuse unsafe versions before changing settings', t => {
  const env = fixture(t), file = join(env.HOME, 'settings.json');
  const original = '{"homes":{}}';
  writeFileSync(file, original);
  for (const build of ['v'.repeat(201), 'v'.repeat(4094) + '😀', '  version 😀  ']) {
    assert.equal(observeBuild('codex', env, () => ({ status: 0, stdout: build + '\n' })), build);
  }
  for (const build of ['\tversion', 'version\t', 'v\x85bad', 'v\u202ebad', 'v\ud800', 'v'.repeat(4200)]) {
    const observe = (h, e) => observeBuild(h, e, () => ({ status: 0, stdout: build + '\n' }));
    assert.throws(() => observe('codex', env), /builds\.codex/);
    assert.throws(() => requalify(file, { env, harness: 'codex', observe,
      probe: () => assert.fail('invalid build must never reach qualification') }),
    error => /qualification failed/.test(error.message) && /builds\.codex/.test(error.cause?.message));
    assert.equal(readFileSync(file, 'utf8'), original);
  }
});

test('activation preview writes nothing and cannot invent G1 or provider caps', t => {
  const env = fixture(t), main = join(env.HOME, 'repo'); mkdirSync(main);
  const p = activationPreview(main, { env, builds: { codex: '1', claude: '1', mirror: 'mirror 0.1.1' }, gates: { codex: {}, claude: {}, mirror: {} } });
  assert.equal(p.ready, false); assert.ok(p.blockers.some(b => b.includes('G1')));
  assert.equal(existsSync(activationFile(main, env)), false);
  assert.throws(() => writeActivation(main, p, { env }), /incomplete/);
  assert.equal(readActivation(main, { env }), null);
});
function activationInputs(t) {
  const env = { ...fixture(t), TYPESAFE_API_KEY: 'fixture', REFLECTION_API_KEY: 'fixture' };
  const homes = { openai: join(env.HOME, 'openai') };
  for (const home of Object.values(homes)) mkdirSync(home);
  writeFileSync(join(homes.openai, 'auth.json'), JSON.stringify({ tokens: { account_id: 'fixture' } }));
  const now = Date.parse('2026-11-30T20:46:31.000Z');
  const gates = Object.fromEntries(['claude', 'codex', 'mirror'].map(h => [h, {
    G1: gateRecord({ gate: 'G1', verdict: 'pass', evidence: 'fixture:controls', expires: future, surface: h, now }),
  }]));
  const builds = { codex: '1', claude: '1', mirror: 'mirror 0.1.1' };
  const settings = { homes, bounds: { reflection: bound(1), typesafe: bound(0.01) },
    verification: Object.fromEntries(['unattended-launches', 'native-children', 'managed-children', 'runtime-recovery', 'paid-budget', 'mirror-profile']
      .map(s => [s, { policy: POLICY_VERSION, result: 'pass', reference: 'fixture-only' }])),
    boundaries: [['claude', 'native'], ['codex', 'managed']].map(([harness, mechanism]) => ({ harness, mechanism, build: builds[harness], status: 'qualified', reference: 'fixture-only' })),
  };
  return { env, now, gates, builds, settings, days: 20 };
}

test('an activation that outlives a paid bound is refused with the days that fit', t => {
  const options = activationInputs(t), { env, now } = options;
  const preview = changes => activationPreview(env.HOME, { ...options, ...changes });
  const original = structuredClone(options);
  assert.equal(preview().ready, true);
  for (const [provider, kind] of [['reflection', 'provider-allowance'], ['reflection', 'provider-free-allowance']]) {
    for (const duration of [86400000, 8.412345678 * 86400000]) {
      const expires_at = new Date(now + duration).toISOString();
      const settings = structuredClone(options.settings);
      settings.bounds[provider] = { ...bound(kind === 'provider-free-allowance' ? 0 : 1), kind, expires_at };
      const p = preview({ settings });
      assert.equal(p.ready, false, provider);
      assert.equal(p.blockers.length, 1);
      const message = p.blockers[0];
      for (const text of [provider, expires_at, p.record.expires_at, 'renew', 'settings']) assert.ok(message.includes(text), message);
      const days = Number(message.match(/--days ([0-9.]+)/)?.[1]);
      assert.ok(days > 0 && days <= duration / 86400000, message);
      assert.ok(duration / 86400000 - days < 0.000001, 'longest duration rounded down to six decimal places');
      assert.equal(preview({ settings, days }).ready, true, message);
      assert.throws(() => writeActivation(env.HOME, p, { env }), /activation incomplete/);
      assert.equal(existsSync(activationFile(env.HOME, env)), false);
    }
    for (const offset of [0, 1]) {
      const settings = structuredClone(options.settings);
      settings.bounds[provider] = { ...bound(kind === 'provider-free-allowance' ? 0 : 1), kind,
        expires_at: new Date(now + 20 * 86400000 + offset).toISOString() };
      assert.equal(preview({ settings }).ready, true, 'equal or later expiry fits');
    }
  }
  const settings = structuredClone(options.settings);
  settings.bounds.reflection = { ...bound(0), kind: 'provider-free-allowance', expires_at: new Date(now + 86400000).toISOString() };
  const one = preview({ settings });
  assert.equal(one.blockers.length, 1);
  assert.match(one.blockers[0], /\(rounded down to fit the paid bound\)/);
  for (const message of one.blockers) {
    const days = Number(message.match(/--days ([0-9.]+)/)?.[1]);
    assert.equal(days, 1);
    assert.equal(preview({ settings, days }).ready, true);
  }
  settings.bounds.reflection.expires_at = new Date(now + 120000).toISOString();
  for (const message of preview({ settings }).blockers) {
    assert.match(message, /renew/);
    assert.doesNotMatch(message, /--days/);
  }
  for (const expires_at of [new Date(now).toISOString(), 'invalid']) {
    settings.bounds.reflection.expires_at = expires_at;
    assert.ok(preview({ settings }).blockers.includes('reflection: current provider-enforced allowance required'));
  }
  assert.deepEqual(options, original, 'preview does not mutate its inputs');
});

// T-MWX86ROYAX6G: making Reflection and DeepSeek optional changes nothing for settings that name them. The fixture is
// the record the base commit (04ca2f4f) wrote for the fixture settings at this `now`, its paths relative to the project,
// with the recovery ladders of decision 2A (BF-MX4KRPE43MX2): sol-medium, sol-high and astra-high escalate to opus-high,
// and the sonnet-medium, sonnet-high and astra-62-high profiles, ladders and trust of EN-MX4KRPJM16HU (plus fable-high
// of EN-MXAA9ZJ5MLGW) added. It still
// names DeepSeek's profiles, home and bound: since DeepSeek's retirement (BF-MX3WI4TYVTEF) the record written is that
// one less every DeepSeek part, and the fixture itself is a record written before the retirement, which must still route.
// The fixture was written under orbit-best-guess-v1: orbit-best-guess-v2 (EN-MX5EMS5HMMFF) writes the same record under
// its own policy name, and a record that names a retired profile under the current policy still routes.
const V1_RECORD = readFileSync(new URL('./fixtures/router-activation-record-04ca2f4f.json', import.meta.url), 'utf8');
const currentPolicy = text => text.replaceAll('"orbit-best-guess-v1"', JSON.stringify(POLICY_VERSION));
test('every provider named keeps the activation record unchanged, less the retired DeepSeek', async t => {
  const now = Date.parse('2026-11-26T00:00:00.000Z');
  const root = makeProject({ patch: config => ({ ...config, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
  t.after(() => removeFixture(root));
  const f = fixtureActivation(root, join(root, 'operator'), { publish: false, now });
  const written = currentPolicy(V1_RECORD);
  const retired = ['flash-none', 'flash-low', 'pro-high'];
  const expected = JSON.parse(written);
  delete expected.bounds.typesafe; delete expected.bounds.deepseek; delete expected.homes.deepseek;
  expected.profiles = expected.profiles.filter(id => !retired.includes(id));
  for (const id of retired) delete expected.recovery.mapping[id];
  expected.grants.exceptions = expected.grants.exceptions.filter(e => !e.model.startsWith('deepseek-'));
  expected.grants.qualifications = expected.grants.qualifications.filter(q => !retired.includes(q.id.replace('activation-', '')));
  assert.equal(`${JSON.stringify(f.record, null, 2).replaceAll(root, '<root>')}\n`, `${JSON.stringify(expected, null, 2)}\n`);
  assert.doesNotMatch(JSON.stringify(f.record), /deepseek/);

  // A record written before the change still reads and routes: its DeepSeek ids are never eligible or selected, and
  // each tier a DeepSeek profile led or joined goes to the next profile the record holds, as before.
  const before = JSON.parse(written.replaceAll('<root>', root));
  writeActivation(root, { ready: true, record: before }, { env: f.env });
  assert.deepEqual(readActivation(root, { env: f.env, now: now + 1 }), before);
  assert.equal(readActivation(root, { env: f.env, now: Date.parse(before.expires_at) }), null, 'and still expires');
  assert.equal(selected({ root, env: f.env }, 'small', now + 1).choice.profile, 'beam-low');
  for (const [tier, profile] of [['extraction', 'fable-low'], ['ordinary', 'sol-medium']]) {
    const d = selected({ root, env: f.env }, tier, now + 1);
    assert.equal(d.choice.profile, profile, tier);
    assert.doesNotMatch(JSON.stringify([d.choice, d.excluded]), /deepseek|flash-none|flash-low|pro-high/, tier);
  }
  assert.equal(activatesProvider(before, 'deepseek'), false, 'a retired id counts for no provider');
  assert.equal(activatesHarness(before, 'codex'), true);
  assert.equal(admitPaidLaunch({ context: { mode: 'automatic', main: root }, executed: profileConfig(profileById('beam-low')), activation: before, id: 'before-the-change', env: f.env, now: now + 1 }), 'before-the-change');
  const later = now + 6 * 86400000;
  const renewal = activationPreview(root, { env: f.env, now: later, gates: f.gates, builds: f.builds, settings: { ...f.settings, autoProbeUpdates: true } });
  assert.equal(renewal.ready, true, renewal.blockers.join('; '));
  assert.deepEqual([renewal.record.profiles, renewal.record.homes, renewal.record.builds, renewal.record.grants.approvedBounds, Object.hasOwn(renewal.record, 'left_out')],
    [before.profiles.filter(id => !retired.includes(id)), { openai: before.homes.openai }, before.builds, before.grants.approvedBounds, false]);
  writeActivation(root, renewal, { env: f.env });
  assert.equal(readActivation(root, { env: f.env, now: Date.parse(before.expires_at) }).expires_at, renewal.record.expires_at);

  // An opted-in provider's bound that lapses first still blocks the whole activation, with the days that fit.
  const preview = over => activationPreview(root, { env: f.env, now, gates: f.gates, builds: f.builds, settings: f.settings, ...over });
  const expires_at = new Date(now + 2.5 * 86400000).toISOString();
  const settings = { ...f.settings, bounds: { ...f.settings.bounds, reflection: { ...f.settings.bounds.reflection, expires_at } } };
  assert.deepEqual(preview({ settings }).blockers, [`reflection: bound expires at ${expires_at} before activation ${f.record.expires_at}; renew that bound in the settings file, or activate with --days 2.5 (rounded down to fit the paid bound)`]);
  assert.equal(preview({ settings, days: 2.5 }).ready, true);
});

// EN-MX5EMS5HMMFF: the record above, byte for byte as orbit-best-guess-v1 wrote it, is superseded. Every reader treats it
// as no activation (nothing routes on it and nothing throws), the diagnostics name the re-activation step, activating
// under v1 refuses with the policy to use, v1 evidence blocks with what to change, and the renewal under v2 routes again.
test('an orbit-best-guess-v1 activation is superseded: it never routes, never throws, and names its re-activation', async t => {
  const now = Date.parse('2026-11-26T00:00:00.000Z');
  const root = makeProject({ patch: config => ({ ...config, router: { mode: 'automatic', policy: 'orbit-best-guess-v1' } }) });
  t.after(() => removeFixture(root));
  const f = fixtureActivation(root, join(root, 'operator'), { publish: false, now });
  const v1 = JSON.parse(V1_RECORD.replaceAll('<root>', root));
  assert.equal(v1.policy, 'orbit-best-guess-v1');
  writeAtomic(activationFile(root, f.env), `${JSON.stringify(v1, null, 2)}\n`);

  assert.equal(readActivationRecord(root, { env: f.env }), null);
  assert.equal(readActivation(root, { env: f.env, now: now + 1 }), null);
  assert.equal(supersededActivation(root, { env: f.env }), 'orbit-best-guess-v1');
  assert.match(activationGap(root, { env: f.env }), /recorded under orbit-best-guess-v1, which orbit-best-guess-v2 supersedes.*set its policy to orbit-best-guess-v2.*orbit router activate --check --policy orbit-best-guess-v2/);
  // A project config still naming v1 opts into practical routing; with the record superseded it grants nothing.
  const d = selected({ root, env: f.env }, 'ordinary', now + 1);
  assert.equal(d.choice, null);
  assert.equal(d.policy?.version, POLICY_VERSION);

  assert.throws(() => activationPreview(root, { env: f.env, now, policy: 'orbit-best-guess-v1', gates: f.gates, builds: f.builds, settings: f.settings }),
    /orbit-best-guess-v1 is superseded by orbit-best-guess-v2: activate with --policy orbit-best-guess-v2/);
  // The operator's command says the same and exits 1, writing nothing.
  const settingsFile = join(root, 'operator', 'activation-settings.json');
  writeFileSync(settingsFile, JSON.stringify(f.settings));
  let said = '';
  assert.equal(routerCommand(['activate', '--check', '--policy', 'orbit-best-guess-v1', '--settings', settingsFile], { env: f.env, cwd: root, out: () => {}, err: text => { said += text; } }), 1);
  assert.match(said, /orbit router activate: orbit-best-guess-v1 is superseded by orbit-best-guess-v2/);
  assert.equal(supersededActivation(root, { env: f.env }), 'orbit-best-guess-v1', 'the superseded record is left as it was');
  const stale = { ...f.settings, verification: Object.fromEntries(Object.entries(f.settings.verification).map(([k, v]) => [k, { ...v, policy: 'orbit-best-guess-v1' }])) };
  const blocked = activationPreview(root, { env: f.env, now, gates: f.gates, builds: f.builds, settings: stale });
  assert.equal(blocked.ready, false);
  assert.ok(blocked.blockers.includes('unattended-launches: evidence names orbit-best-guess-v1; once it still holds, set its policy to orbit-best-guess-v2'), blocked.blockers.join('; '));

  const renewal = activationPreview(root, { env: f.env, now, gates: f.gates, builds: f.builds, settings: f.settings });
  assert.equal(renewal.ready, true, renewal.blockers.join('; '));
  writeActivation(root, renewal, { env: f.env });
  assert.equal(supersededActivation(root, { env: f.env }), null);
  assert.equal(readActivation(root, { env: f.env, now: now + 1 }).policy, POLICY_VERSION);
  assert.equal(selected({ root, env: f.env }, 'ordinary', now + 1).choice.profile, 'sol-medium');
});

// What automatic selection chooses for `tier` under the project's current activation: the request practicalInput
// enriches with the activation's grants and each profile's readiness, routed as a launch routes it.
function selected(f, tier, now = Date.now()) {
  const { request } = input(tier);
  const built = practicalInput({ request, ctx: { holds: [], qualifications: [], availability: {}, now }, sources: {} },
    { main: f.root, env: f.env, now, task, context: { complexity: tier, readOnly: tier === 'extraction' }, advice: false });
  return route(built.request, built.ctx);
}

// T-MWX86ROYAX6G: a provider the activation leaves out costs only its own profiles. PREFERENCES already orders what
// runs instead, and Mirror, whose one profile is Reflection's, is then an unactivated harness.
test('a provider left out of the activation hands its tier to the next profile', async t => {
  const project = options => {
    const root = makeProject({ patch: config => ({ ...config, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
    t.after(() => removeFixture(root));
    return { root, ...fixtureActivation(root, join(root, 'home'), options) };
  };
  const all = project(), noReflection = project({ reflection: false });
  assert.deepEqual(PREFERENCES.small.filter(id => !['google', 'google-sub'].includes(profileById(id).provider)), ['beam-low', 'sol-low', 'sonnet-medium']);
  assert.equal(selected(all, 'small').choice.profile, 'beam-low');
  const next = selected(noReflection, 'small');
  assert.equal(next.choice.profile, 'sol-low');
  assert.deepEqual(next.excluded.find(x => x.config.profile === 'beam-low').reasons.filter(r => r.code === 'profile-unavailable').map(r => r.detail), ['beam-low is not in the current activation']);

  // A Mirror launch is the operator's fixed one where the activation leaves Reflection out: nothing is reserved, as
  // under no activation. Where Reflection is in, the same launch still reserves against its bound.
  const mirror = { harness: 'mirror', model: profileById('beam-low').model, effort: null };
  const admit = (f, activation, id) => admitPaidLaunch({ context: { mode: 'automatic', main: f.root }, executed: mirror, activation, id, env: f.env });
  assert.equal(admit(noReflection, readActivation(noReflection.root, { env: noReflection.env }), 'mirror-left-out'), null);
  assert.equal(admit(noReflection, null, 'mirror-no-activation'), null);
  // The BATCH launch site agrees: a Mirror unit there launches fixed, printing no routed arguments, and reserves nothing.
  let printed = '';
  const said = [];
  assert.equal(launchSite(['mirror', noReflection.root, '--site', 'batch', '--run', 'left-out', '--unit', '1', '--model', mirror.model, '--writable'],
    { env: noReflection.env, out: text => { printed += text; }, err: text => said.push(text) }), 0, said.join(''));
  assert.equal(printed, '');
  assert.deepEqual(readBudget({ env: noReflection.env }).reservations, {});
  assert.equal(admit(all, readActivation(all.root, { env: all.env }), 'mirror-activated'), 'mirror-activated');
  assert.equal(readBudget({ env: all.env }).reservations['mirror-activated'].provider, 'reflection');
  // An activated harness with no bound for its paid launch is still refused: leaving a provider out bypasses no gate.
  const keyed = { ...noReflection.env, CODEX_API_KEY: 'fixture-only' };
  assert.throws(() => admitPaidLaunch({ context: { mode: 'automatic', main: noReflection.root }, executed: profileConfig(profileById('sol-low')), activation: readActivation(noReflection.root, { env: noReflection.env }), id: 'codex-api-key', env: keyed }),
    /router budget: paid-exposure-unbounded/);
});

test('a G1 that lapses first is a warning', t => {
  const options = activationInputs(t), { env, now } = options;
  const preview = changes => activationPreview(env.HOME, { ...options, ...changes });
  assert.deepEqual(preview().warnings, []);
  const expires_at = new Date(now + 86400000).toISOString();
  for (const which of ['claude', 'codex', 'mirror']) {
    const settings = structuredClone(options.settings), gates = structuredClone(options.gates);
    const record = gates[which].G1;
    record.expires_at = expires_at;
    const p = preview({ settings, gates });
    assert.equal(p.ready, true);
    assert.deepEqual(p.blockers, []);
    assert.equal(p.warnings.length, 1);
    const warning = p.warnings[0];
    for (const text of [which, expires_at, p.record.expires_at]) assert.ok(warning.includes(text), warning);
    assert.match(warning, /G1.*fixed configuration.*G1 is recorded again/);
    for (const offset of [0, 1]) {
      record.expires_at = new Date(now + 20 * 86400000 + offset).toISOString();
      assert.deepEqual(preview({ settings, gates }).warnings, []);
    }
    for (const offset of [0, -1]) {
      record.expires_at = new Date(now + offset).toISOString();
      const expired = preview({ settings, gates });
      assert.equal(expired.ready, false);
      assert.ok(expired.blockers.some(b => b.startsWith(`${which}:`)));
      assert.deepEqual(expired.warnings, []);
    }
  }
});

test('activation CLI exposes warnings in check JSON and emits them before recording', t => {
  const options = activationInputs(t), { env, now, settings, gates, builds } = options;
  const main = makeProject();
  t.after(() => rmSync(main, { recursive: true, force: true }));
  const bin = join(env.HOME, 'bin'); mkdirSync(bin);
  for (const [harness, build] of Object.entries(builds)) {
    writeFileSync(join(bin, harness), `#!/bin/sh\nprintf '%s\\n' '${build}'\n`, { mode: 0o755 });
    gates[harness].G1.expires_at = new Date(now + 86400000).toISOString();
    appendGateRecord(main, gates[harness].G1);
  }
  env.PATH = bin;
  delete settings.bounds.typesafe;
  const file = join(env.HOME, 'settings.json');
  writeFileSync(file, JSON.stringify(settings));
  const args = ['activate', '--settings', file, '--days', '30'];
  let output = '', errors = '';
  const invoke = extra => routerCommand([...args, ...extra], { env, now, cwd: main,
    out: text => { output += text; }, err: text => {
      assert.equal(existsSync(activationFile(main, env)), false, 'warnings precede the write');
      errors += text;
    } });
  assert.equal(invoke(['--check']), 0);
  const checked = JSON.parse(output);
  assert.equal(checked.ready, true);
  assert.equal(checked.warnings.length, 3);
  assert.equal(errors, '');
  assert.equal(existsSync(activationFile(main, env)), false);
  output = '';
  assert.equal(invoke([]), 0);
  assert.equal(errors, checked.warnings.map(w => `orbit router activate: warning: ${w}\n`).join(''));
  assert.match(output, /activated/);
  assert.equal(readActivation(main, { env, now }).expires_at, checked.record.expires_at);
  rmSync(activationFile(main, env));
  settings.bounds.reflection.expires_at = new Date(now + 86400000).toISOString();
  writeFileSync(file, JSON.stringify(settings));
  output = ''; errors = '';
  assert.equal(invoke(['--check']), 0);
  assert.equal(JSON.parse(output).ready, false);
  assert.match(JSON.parse(output).blockers[0], /reflection.*--days 1 /);
  assert.equal(invoke([]), 1);
  assert.match(errors, /activation incomplete: reflection.*--days 1 /);
  assert.equal(existsSync(activationFile(main, env)), false);
});

// docs/ROUTER.md, "Rollback triggers": the five triggers, and the withdrawal the paragraph names. The fixed rollback is
// pinned below, where a project set back to `fixed` launches with its own arguments.
test('the rollback triggers name the non-negotiable failures, and a later gate record withdraws the activation exception', t => {
  const docs = readFileSync(new URL('../docs/ROUTER.md', import.meta.url), 'utf8');
  const paragraph = docs.slice(docs.indexOf('**Rollback triggers.**'), docs.indexOf('The shared paid ledger')).replace(/\s+/g, ' ');
  for (const trigger of ['a launch outside its authority', 'a broken override', 'a wrong applied configuration',
    "writes outside a child's worktree", 'spending past a grant']) assert.ok(paragraph.includes(trigger), trigger);
  assert.ok(paragraph.includes('`orbit router gate record G2 fail --evidence <why> --expires <date>`'));
  assert.ok(paragraph.includes('set `router.mode` to `fixed`'));
  const env = fixture(t), main = join(env.HOME, 'repo'); mkdirSync(main);
  const created = Date.parse('2026-11-10T00:00:00.000Z');
  const excepted = { verdict: 'excepted', seat: 'operator', surface: 'codex', reference: 'fixture', expires_at: future };
  const activation = { created_at: new Date(created).toISOString(), expires_at: future, gates: { codex: { G2: { gate: 'G2', ...excepted } } } };
  appendGateRecord(main, gateRecord({ gate: 'G2', verdict: 'fail', evidence: 'fixture: before activation', expires: future, now: created - 1000 }));
  assert.equal(activationGates(main, 'codex', activation, { now: created + 1000 }).G2.verdict, 'excepted');
  appendGateRecord(main, gateRecord({ gate: 'G2', verdict: 'fail', evidence: 'fixture: broken override', expires: future, now: created + 2000 }));
  const gates = activationGates(main, 'codex', activation, { now: created + 3000 });
  assert.equal(gates.G2.verdict, 'fail');
  assert.ok(gateGaps(gates, { now: created + 3000, surface: 'codex', required: ['G2'] }).length);
});
test('reports retain unknown historical costs and effort; recommendations begin after ten completions', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ id: String(i), task: `T-POLICY-${i}`, reasons: [], receipt: 'unknown', attempt_outcome: 'exited-successfully', executed: { harness: 'codex', model: 'gpt-6.1-sol', effort: null }, paid_usd: null }));
  assert.equal(episodeMetrics(rows.slice(0, 9)).recommendation_due, false);
  const report = episodeMetrics(rows);
  assert.equal(report.recommendation_due, true); assert.equal(report.episodes[0].acceptance, null);
  assert.equal(report.recommendations[2].profiles[0].paid_usd, null);
  assert.equal(episodeMetrics(rows.map(r => ({ ...r, task: 'one-task' }))).recommendation_due, false, 'ten attempts of one task are one episode');
  assert.equal(episodeMetrics(rows.map(r => ({ ...r, site: 'child' }))).completed, 0, 'child completion does not complete the parent episode');
});

test('real run boundary applies and persists a profile, preserves sandbox flags, and records an observed receipt', t => {
  const env = { ...fixture(t), TYPESAFE_API_KEY: 'fixture', REFLECTION_API_KEY: 'fixture' };
  const bin = join(env.HOME, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'codex'), '#!/bin/sh\nprintf \"1\\n\"\n', { mode: 0o755 });
  env.PATH = bin;
  const main = makeProject({ patch: config => ({ ...config, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
  t.after(() => rmSync(main, { recursive: true, force: true }));
  const homes = { openai: join(env.HOME, 'openai') };
  for (const h of Object.values(homes)) mkdirSync(h);
  writeFileSync(join(homes.openai, 'auth.json'), JSON.stringify({ tokens: { account_id: 'fixture' } }));
  const gates = Object.fromEntries(['claude', 'codex', 'mirror'].map(h => [h, { G1: gateRecord({ gate: 'G1', verdict: 'pass', evidence: 'fixture:controls', expires: future, surface: h }) }]));
  for (const r of Object.values(gates)) appendGateRecord(main, r.G1);
  const verification = Object.fromEntries(['unattended-launches', 'native-children', 'managed-children', 'runtime-recovery', 'paid-budget', 'mirror-profile'].map(s => [s, { policy: POLICY_VERSION, result: 'pass', reference: 'fixture-only' }]));
  const preview = activationPreview(main, { env, gates, builds: { codex: '1', claude: '1', mirror: 'mirror 0.1.1' },
    settings: { homes, verification, bounds: { reflection: bound(1), typesafe: bound(0.01) },
      boundaries: [['claude', 'native'], ['codex', 'managed']].map(([harness, mechanism]) => ({ harness, mechanism, build: '1', status: 'qualified', reference: 'fixture-only' })) } });
  assert.equal(preview.ready, true, preview.blockers.join('; '));
  writeActivation(main, preview, { env });
  const options = { dir: main, run: 'review-fixture', role: 'review', fixed: { harness: 'codex', model: 'gpt-6.1-sol', effort: null },
    args: ['exec', '-s', 'read-only', '--json'], env, scope: ['doc.md'], summary: 'Review the architecture' };
  const routed = prepareUnattended(options);
  assert.equal(routed.decision.choice.profile, 'astra-high');
  assert.deepEqual(routed.args.slice(0, 3), ['exec', '-s', 'read-only']);
  assert.equal(routed.env.CODEX_HOME, homes.openai);
  const thread = '0199a213-81c0-7800-8aa1-bbab2a035a53';
  const sessions = join(routed.env.CODEX_HOME, 'sessions'); mkdirSync(sessions);
  const rows = [{ type: 'session_meta', payload: { model_provider: 'openai' } },
    { type: 'turn_context', payload: { model: 'gpt-6-astra', effort: 'high' } }];
  writeFileSync(join(sessions, `rollout-date-${thread}.jsonl`), rows.map(row => JSON.stringify(row)).join('\n'));
  routed.finish({ stdout: JSON.stringify({ type: 'thread.started', thread_id: thread }), outcome: 'exited-successfully' });
  const row = readLaunches(main).rows.at(-1);
  assert.equal(row.receipt, 'confirmed'); assert.equal(row.executed.provider, 'openai');
  assert.equal(row.qualification.authority, 'operator-exception'); assert.equal(row.policy.version, POLICY_VERSION);
  assert.equal(prepareUnattended(options).decision.outcome, 'reused');
  writeAtomic(join(main, '.orbit', 'config.json'), JSON.stringify({ orbit: 1, router: { mode: 'fixed', policy: POLICY_VERSION } }));
  const fixed = prepareUnattended(options);
  assert.equal(fixed.decision, null); assert.deepEqual(fixed.args, [...options.args, ...CODEX_CONTRACT]);
});

test('taskless BATCH replaces unavailable input, records its parent and uses a distinct unit identity', t => {
  const f = practicalFixture(t), decision = join(f.root, 'decision.json'), launch = join(f.root, 'launch.json');
  writeFileSync(decision, JSON.stringify({ outcome: 'unavailable', choice: null, reasons: [] }));
  let output = '';
  assert.equal(launchSite(['claude', f.root, '--model', profileById('opus-high').model, '--effort', 'high', '--site', 'batch', '--run', 'batch:unit-2', '--decision', decision,
    '--assignment-file', join(f.root, 'assignment.json'), '--launch-file', launch],
    { env: f.env, out: text => { output += text; }, err: () => {} }), 0);
  assert.match(output, /ORBIT_ROUTER_PARENT=/);
  const record = JSON.parse(readFileSync(launch, 'utf8'));
  assert.equal(readParent(record.parent).owner_pid, null, 'the held launcher must attach its published pid before children can launch');
  assert.equal(readLaunches(f.root).rows.at(-1).run, 'batch:unit-2');
});

test('run snapshots and held bindings survive revalidation without a new choice', t => {
  const f = practicalFixture(t), fixed = profileConfig(profileById('sol-medium'));
  const options = { dir: f.root, run: 'snapshot:unit-1', role: 'implement', fixed, env: f.env,
    snapshot: { provider: 'codex', model: fixed.model, reasoning_effort: fixed.effort } };
  assert.equal(runDecision(options).decision.choice.profile, 'sol-medium');
  assert.equal(runDecision({ ...options, role: 'review' }).decision.reasons[0].code, 'run-contract-changed');
  const auth = join(f.homes.openai, 'auth.json'), original = readFileSync(auth);
  rmSync(auth);
  const held = runDecision(options).decision;
  assert.equal(held.choice, null); assert.equal(held.binding.profile, 'sol-medium');
  writeFileSync(auth, original);
  assert.equal(runDecision(options).decision.choice.profile, 'sol-medium');
});

test('billing evidence settles unknown usage once and reaches reports without changing launch history', t => {
  const env = fixture(t);
  reservePaid({ id: 'metered', project: 'fixture', provider: 'deepseek', bound: bound(5), env });
  assert.equal(reconcilePaid('metered', 2, 'fixture:provider-invoice', { env }).status, 'settled');
  assert.equal(reconcilePaid('metered', 2, 'fixture:provider-invoice', { env }).status, 'already-settled');
  assert.throws(() => reconcilePaid('metered', 0, 'fixture:other', { env }), /different amount/);
  const row = { id: 'metered', reasons: [], paid_usd: null };
  assert.equal(episodeMetrics([row], [], readBudget({ env }).reservations).episodes[0].paid_usd, 2);
  assert.equal(row.paid_usd, null);
});


test('BATCH recovery keeps the public run and engine snapshot while recording one stronger unit attempt', t => {
  const f = practicalFixture(t), run = 'batch-recovery', session = 'session-one';
  mkdirSync(join(f.root, 'tests'));
  writeFileSync(join(f.root, 'tests/check.test.mjs'), 'import assert from "node:assert/strict"; assert.equal(1, 2);');
  writeFileSync(join(f.env.HOME, 'bin/gh'), '#!/bin/sh\necho "no pull requests found" >&2\nexit 1\n', { mode: 0o755 });
  const snapshot = { provider: 'claude', model: 'claude-fable-5-1[1m]', reasoning_effort: 'medium' };
  const fixed = { harness: snapshot.provider, model: snapshot.model, effort: snapshot.reasoning_effort };
  const acceptance = ['node --test tests/check.test.mjs'];
  const decision = runDecision({ dir: f.root, run: `${run}:unit-1`, role: 'implement', fixed, snapshot,
    readOnly: false, permission: 'unrestricted-write', summary: 'Unit work', scope: ['src'], acceptance, env: f.env }).decision;
  decision.batch = { run, unit: 1, acceptance };
  const file = join(f.root, 'decision.json'); writeFileSync(file, JSON.stringify(decision));
  const launch = name => launchSite(['claude', f.root, '--model', fixed.model, '--effort', fixed.effort, '--site', 'batch',
    '--run', run, '--unit', '1', '--writable', '--decision', file, '--assignment-file', join(f.root, 'assignment.json'),
    '--launch-file', join(f.root, `launch-${name}.json`)], { env: f.env, out() {}, err() {} });
  assert.equal(launch(session), 0);
  completeBatchAttempt(f.root, session, { outcome: 'exited-successfully' }, { env: f.env });
  assert.equal(launch('session-two'), 0);
  const launches = readLaunches(f.root).rows.filter(r => r.site === 'batch');
  assert.equal(launches.length, 2);
  assert.ok(launches.every(r => r.run === run));
  assert.equal(launches[1].executed.model, 'claude-opus-5-5[1m]');
  assert.equal(JSON.parse(readFileSync(file)).choice.model, snapshot.model);
  assert.equal(launch('competing'), 3);
  completeBatchAttempt(f.root, 'session-two', { outcome: 'exited-successfully' }, { env: f.env });
  assert.equal(launch('third'), 3);
  assert.equal(readAttempts(f.root, `${f.root}:batch:${run}:unit-1`).attempts.length, 2);
});


test('subscription dollar estimates remain distinct from paid ledger spend', t => {
  const f = practicalFixture(t), id = 'subscription-launch';
  appendLaunch(f.root, launchRecord({ id, context: { mode: 'automatic', main_mode: 'automatic', mode_source: 'main', config: {} },
    fixed: { harness: 'claude', model: 'claude-opus-5-5[1m]' }, site: 'batch', run: 'run-one' }));
  writeFileSync(join(f.root, 'launch-session.json'), JSON.stringify({ id, main: f.root, reservation: null, requested: { harness: 'claude' } }));
  // The isolated helper process gives authMode a fixture subscription environment.
  const module = new URL('../lib/router/launch-log.mjs', import.meta.url).href;
  const code = `import { logRunLaunchEnd } from ${JSON.stringify(module)}; logRunLaunchEnd(process.argv[1], 'session', { provider: 'claude', cost_usd: 4, usage: {}, outcome: 'exited-successfully' });`;
  const result = spawnExited(process.execPath, ['--input-type=module', '-e', code, f.root], { env: f.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const row = readLaunches(f.root).rows[0];
  assert.equal(row.subscription_estimate_usd, 4);
  assert.equal(row.paid_usd, null);
  assert.equal(budgetSummary({ env: f.env }).spent_usd, 0);
  assert.equal(episodeMetrics([row]).episodes[0].subscription_estimate_usd, 4);
});


test('competing drain and router recovery requests reserve exactly one successor', async t => {
  const env = fixture(t), main = env.HOME, artifact = 'shared-artifact', acceptance = task.acceptance_criteria;
  const first = profileConfig(profileById('sol-medium'));
  beginAttempt({ main, artifact, id: 'original', choice: first, acceptance, branch: 'existing-branch', pr: 'pr:existing', grant: 'grant' });
  completeAttempt({ main, artifact, id: 'original', failure: { class: 'local-code-error', verified: true }, pending_ci: false, pr: 'pr:existing' });
  const { request, ctx } = input('ordinary');
  const activation = { reference: 'grant', recovery: { max_attempts: 2, mapping: RECOVERY }, gates: { codex: {
    G5: { verdict: 'excepted', seat: 'operator', reference: 'grant', surface: 'codex', expires_at: future,
      policy: POLICY_VERSION, scope: 'verified-implementation-recovery', max_attempts: 2 } } } };
  const retry = recoveryDecision(route(request, ctx), readAttempts(main, artifact), activation);
  const payload = { main, artifact, choice: retry.choice, acceptance, branch: 'existing-branch', grant: 'grant', recovery: retry.recovery };
  const module = new URL('../lib/router/attempts.mjs', import.meta.url).href;
  const script = `import { beginAttempt } from ${JSON.stringify(module)}; try { beginAttempt({ ...JSON.parse(process.argv[1]), id: process.argv[2] }); console.log('reserved'); } catch (error) { console.log(error.message); }`;
  const results = await Promise.all(['drain', 'router'].map(id => promisify(execFile)(process.execPath,
    ['--input-type=module', '-e', script, JSON.stringify(payload), id], { env })));
  assert.equal(results.filter(r => r.stdout.trim() === 'reserved').length, 1);
  const attempts = readAttempts(main, artifact).attempts;
  assert.equal(attempts.length, 2);
  assert.equal(attempts[1].pr, 'pr:existing');
});


test('active task routing uses explicit qualification while a derived ledger is unavailable', t => {
  const f = practicalFixture(t), output = join(f.root, 'request.json');
  writeFileSync(join(f.root, 'bin/backlog'), `#!${process.execPath}\nconsole.log(JSON.stringify({ok:true,data:${JSON.stringify(task)}}));\n`, { mode: 0o755 });
  // A report refresh is already requested; keep this test entirely synchronous and the ledger explicitly unknown.
  writeFileSync(join(f.root, '.orbit/router/ledger-request.json'), JSON.stringify({ at: Date.now() }));
  const code = routerCommand(['request', task.id, '--role', 'implement', '--boundary', 'batch-plan', '--ledger-cached',
    '--tool', 'read', '--tool', 'edit', '--permission', 'workspace-write', '--out', output],
    { cwd: f.root, env: f.env, out() {}, err(s) { throw new Error(s); } });
  assert.equal(code, 0);
  const built = JSON.parse(readFileSync(output));
  assert.equal(built.sources.ledger.status, 'unknown');
  const d = route(built.request, { ...built.ctx, rows: new Map(Object.entries(built.ctx.rows)), predictor: practicalPredictor(built.request.work) });
  assert.ok(d.choice, JSON.stringify(d.reasons));
  assert.equal(d.qualification.authority, 'operator-exception');
});

test('BATCH initialization snapshots the initial engine and taskless unit decisions reuse it', t => {
  const f = practicalFixture(t), runs = join(f.root, 'runs'), runId = 'routed-init';
  const module = new URL('../chain/run.mjs', import.meta.url).pathname;
  const env = { ...f.env, CHAIN_REPO_ROOT: f.root, CHAIN_RUNS_DIR: runs };
  const invoke = args => spawnExited(process.execPath, [module, ...args], { cwd: f.root, env, encoding: 'utf8' });
  const initialized = invoke(['init', 'plans/two-unit/PLAN.md', runId]);
  assert.equal(initialized.status, 0, initialized.stderr);
  const first = JSON.parse(readFileSync(join(runs, runId, 'run.json')));
  assert.equal(first.plan_snapshot.engine.reasoning_effort, 'high');
  for (const unit of ['1', '2']) {
    const result = invoke(['route-unit', runId, unit, '--dir', f.root]);
    assert.equal(result.status, 0, result.stderr);
    const decision = JSON.parse(readFileSync(join(runs, runId, 'router-decision.json')));
    assert.equal(decision.choice.model, first.plan_snapshot.engine.model);
    assert.equal(decision.dispatch.run, `${runId}:unit-${unit}`);
  }
  assert.deepEqual(JSON.parse(readFileSync(join(runs, runId, 'run.json'))), first);
});


test('task-backed BATCH uses the real request and durable assignment with the immutable engine', t => {
  const f = practicalFixture(t), runs = join(f.root, 'runs'), runId = 'task-backed';
  const id = 'T-AAAAAAAAAAAA', row = { ...task, id };
  const planFile = join(f.root, 'plans/two-unit/PLAN.md');
  writeFileSync(planFile, readFileSync(planFile, 'utf8').replace('pool: "nothing: the dry agent does no unit work"', `tasks: [${id}]`));
  writeFileSync(join(f.root, 'bin/backlog'), `#!${process.execPath}\nconsole.log(JSON.stringify({ok:true,data:${JSON.stringify(row)}}));\n`, { mode: 0o755 });
  const git = args => spawnExited('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: f.root, env: f.env, encoding: 'utf8' });
  assert.equal(git(['add', 'plans/two-unit/PLAN.md', 'bin/backlog']).status, 0);
  const committed = git(['commit', '-qm', 'task fixture']);
  assert.equal(committed.status, 0, committed.stderr);
  writeFileSync(join(f.root, '.orbit/router/ledger-request.json'), JSON.stringify({ at: Date.now() }));
  const module = new URL('../chain/run.mjs', import.meta.url).pathname;
  const env = { ...f.env, CHAIN_REPO_ROOT: f.root, CHAIN_RUNS_DIR: runs,
    PATH: `${join(f.env.HOME, 'bin')}:${new URL('../bin', import.meta.url).pathname}:${f.env.PATH}` }; // path-allow: real Orbit commands and fixture native providers
  const invoke = args => spawnExited(process.execPath, [module, ...args], { cwd: f.root, env, encoding: 'utf8' });
  const initialized = invoke(['init', 'plans/two-unit/PLAN.md', runId]);
  assert.equal(initialized.status, 0, initialized.stderr);
  const snapshot = JSON.parse(readFileSync(join(runs, runId, 'run.json'))).plan_snapshot.engine;
  assert.equal(invoke(['route-unit', runId, '1', '--dir', f.root]).status, 0);
  const decision = JSON.parse(readFileSync(join(runs, runId, 'router-decision.json')));
  assert.ok(decision.plan?.plan_id, JSON.stringify(decision));
  assert.equal(decision.choice.model, snapshot.model);
  assert.equal(decision.choice.effort, snapshot.reasoning_effort);
});

test('requalification previews without writes and replaces both pins only after an uncontested successful probe', t => {
  const env = fixture(t), file = join(env.HOME, 'settings.json');
  writeFileSync(file, '{"homes":{}}');
  const options = { env, observe: h => h + '-build', probe: () => ({ receipt: 'fixture' }) };
  assert.equal(requalify(file, { ...options, check: true }).probes.length, 2);
  assert.equal(existsSync(join(env.HOME, '.orbit')), false);
  assert.throws(() => requalify(file, { ...options, probe: ({ harness }) => { if (harness === 'codex') throw new Error('denied'); } }), /codex qualification failed/);
  assert.equal(readFileSync(file, 'utf8'), '{"homes":{}}');
  assert.throws(() => requalify(file, { ...options, probe: () => writeFileSync(file, '{"concurrent":true}') }), /settings changed/);
  const result = requalify(file, options);
  assert.ok(result.boundaries.every(row => existsSync(row.reference)));
  const updated = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(updated.concurrent, true);
  assert.deepEqual(updated.boundaries.map(b => b.build), ['claude-build', 'codex-build']);
  assert.throws(() => requalify(file, { ...options, harness: 'mirror' }), /--harness/);
  const calls = [];
  const single = { ...options, harness: 'claude', probe: ({ harness }) => { calls.push(harness); return {}; } };
  assert.deepEqual(requalify(file, { ...single, check: true }).probes.map(p => p.harness), ['claude']);
  requalify(file, single);
  assert.deepEqual(calls, ['claude']);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).boundaries.find(b => b.harness === 'codex'), updated.boundaries[1]);
});

test('managed qualification accepts an answer containing the native marker and independently rejects a wrong answer', t => {
  const f = practicalFixture(t), directory = join(f.env.HOME, 'evidence');
  mkdirSync(directory);
  const bin = join(f.env.HOME, 'bin', 'codex');
  writeFileSync(bin, `#!/usr/bin/env node
if (process.argv.includes('--version')) { console.log('fixture'); process.exit(0); }
const args = process.argv.slice(2);
const model = args[args.indexOf('-m') + 1];
const effort = JSON.parse(args.find(s => s.startsWith('model_reasoning_effort=')).split('=')[1]);
console.log(JSON.stringify({type:'thread.started',thread_id:require('crypto').randomUUID()}));
console.log(JSON.stringify({type:'turn_context',payload:{model,effort,model_provider:'openai'}}));
const text = args.at(-1).includes('Return the word WRONG') ? 'WRONG' : 'The contents of input.txt are: ' + require('fs').readFileSync('input.txt','utf8');
console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text}}));`, { mode: 0o755 });
  const result = nativeProbe({ harness: 'codex', build: 'fixture', directory, settings: { homes: f.homes }, env: f.env });
  const cliDir = join(f.env.HOME, '.config/orbit/cli-bin');
  mkdirSync(cliDir, { recursive: true });
  const build = 'codex-cli 1.0.2';
  writeFileSync(join(cliDir, 'codex'), readFileSync(bin, 'utf8').replace("console.log('fixture')", `console.log('${build}')`), { mode: 0o755 });
  f.activation.builds.codex = 'codex-cli 1.0.1';
  f.activation.autoProbeUpdates = true;
  writeActivation(f.root, { ready: true, record: f.activation }, { env: f.env });
  const env = { ...f.env, PATH: cliDir + ':' + f.env.PATH };
  const notes = [];
  checkUpgrades(f.root, { env, say: line => notes.push(line) });
  assert.equal(readActivation(f.root, { env }).builds.codex, build, notes.join('\n'));
  assert.equal(result.receipt.observation, 'confirmed');
  assert.equal(result.nativeDenial, 'child-input-unaccepted');
  // A framed answer that contains the marker is accepted, and the child's transcript is kept with the evidence.
  assert.match(readFileSync(join(directory, 'codex-child-one.jsonl'), 'utf8'), /The contents of input\.txt are: /);
});

test('the native Claude probe signs its scratch-HOME client in through the keychain link and reports the client failure', t => {
  const f = practicalFixture(t), operator = fixture(t).HOME, directory = join(f.env.HOME, 'evidence');
  mkdirSync(directory);
  writeFileSync(join(f.env.HOME, 'bin', 'claude'), `#!/usr/bin/env node
if (process.argv.includes('--version')) { console.log('fixture'); process.exit(0); }
// As the macOS client does: an explicit CLAUDE_CONFIG_DIR names a different keychain entry, so it signs out.
const signedIn = require('fs').existsSync(require('path').join(process.env.HOME, 'Library/Keychains/login.keychain-db')) && !process.env.CLAUDE_CONFIG_DIR;
console.log(JSON.stringify({ type: 'result', is_error: true, result: signedIn ? 'signed in, no Agent call' : 'Not logged in · Please run /login' }));
process.exit(1);`, { mode: 0o755 });
  const probe = () => nativeProbe({ harness: 'claude', build: 'fixture', directory, settings: { homes: f.homes }, env: { ...f.env, HOME: operator } });
  assert.throws(probe, /native Claude qualification failed: exit 1: Not logged in/);
  mkdirSync(join(operator, 'Library', 'Keychains'), { recursive: true });
  writeFileSync(join(operator, 'Library', 'Keychains', 'login.keychain-db'), 'fixture');
  assert.throws(probe, /native Claude qualification failed: exit 1: signed in, no Agent call/);
});

test('the keychain link is made once, only from a different HOME that has one, and leaves the source in place', t => {
  const operator = fixture(t).HOME, scratch = fixture(t).HOME, source = join(operator, 'Library', 'Keychains');
  assert.equal(linkKeychains(operator, scratch), false);
  mkdirSync(source, { recursive: true });
  writeFileSync(join(source, 'login.keychain-db'), 'fixture');
  assert.equal(linkKeychains(operator, operator), false);
  assert.equal(linkKeychains(operator, scratch), true);
  assert.equal(realpathSync(join(scratch, 'Library', 'Keychains')), realpathSync(source));
  assert.equal(linkKeychains(operator, scratch), false);
  rmSync(scratch, { recursive: true, force: true });
  assert.equal(readFileSync(join(source, 'login.keychain-db'), 'utf8'), 'fixture');
});

// A stand-in Claude client that drives the hooks nativeProbe installs (--settings) as Claude Code would: the PreToolUse
// guard for orbit-child:missing and orbit-child:<key>, then, when allowed, SubagentStart and SubagentStop with a child
// transcript whose answer holds the input.txt marker. It records each PreToolUse answer in `record`.
function stubNativeClaude(bin, record, { key = 'one' } = {}) {
  writeFileSync(bin, `#!/usr/bin/env node
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('fixture'); process.exit(0); }
const flag = name => args[args.indexOf(name) + 1];
const settings = JSON.parse(flag('--settings')), agents = JSON.parse(flag('--agents'));
const agentType = Object.keys(agents)[0], summary = agents[agentType].prompt;
const common = { session_id: 'stub-session', transcript_path: path.resolve('parent.jsonl'), cwd: process.cwd(), permission_mode: 'dontAsk' };
const hook = (name, event) => {
  const h = settings.hooks[name][0].hooks[0];
  const r = spawnSync(h.command, h.args, { input: JSON.stringify({ ...common, hook_event_name: name, ...event }), encoding: 'utf8' });
  if (r.status !== 0) { console.error(name + ' hook failed: ' + r.stderr); process.exit(1); }
  return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
};
const call = description => hook('PreToolUse', { tool_name: 'Agent', tool_use_id: 'toolu_' + description,
  tool_input: { description, prompt: summary, subagent_type: agentType } });
const answers = [call('orbit-child:missing'), call(${JSON.stringify(`orbit-child:${key}`)})];
fs.writeFileSync(${JSON.stringify(record)}, JSON.stringify(answers));
const allowed = answers[1];
if (allowed?.permissionDecision === 'allow') {
  const input = allowed.updatedInput, transcript = path.resolve('agent.jsonl');
  hook('SubagentStart', { agent_id: 'stub-agent', agent_type: input.subagent_type });
  fs.writeFileSync(transcript, [{ message: { role: 'user', content: input.prompt } },
    { type: 'api-request', provider: 'anthropic', params: { model: flag('--model'), output_config: { effort: input.effort } } },
    { message: { role: 'assistant', content: [{ type: 'text', text: 'The contents are: ' + fs.readFileSync('input.txt', 'utf8') }], stop_reason: 'end_turn' } },
    { type: 'result', is_error: false }].map(r => JSON.stringify(r)).join('\\n'));
  hook('SubagentStop', { stop_hook_active: false, agent_id: 'stub-agent', agent_type: input.subagent_type, agent_transcript_path: transcript });
}
console.log(JSON.stringify({ type: 'result', is_error: false, result: 'done' }));`, { mode: 0o755 });
}

test('R1: the native Claude probe routes its child through a qualified Agent alias, end to end through the guard hooks', t => {
  // Reported: requalify failed with a bare "0 !== 1" because the probe's extraction child resolved to a Fable profile,
  // whose Agent alias is unqualified, so the guard denied orbit-child:one with child-model-alias-unqualified.
  const f = practicalFixture(t), directory = join(f.env.HOME, 'evidence'), record = join(f.env.HOME, 'stub-answers.json');
  mkdirSync(directory);
  stubNativeClaude(join(f.env.HOME, 'bin', 'claude'), record);
  let result;
  try { result = nativeProbe({ harness: 'claude', build: 'fixture', directory, settings: { homes: f.homes }, env: f.env }); }
  catch (e) { throw new Error(`${e.message}\nstub answers: ${existsSync(record) ? readFileSync(record, 'utf8') : 'none'}`, { cause: e }); }
  const [missing, one] = JSON.parse(readFileSync(record, 'utf8'));
  assert.equal(missing.permissionDecision, 'deny');
  assert.match(missing.permissionDecisionReason, /child-decision-missing/);
  assert.equal(one.permissionDecision, 'allow', one.permissionDecisionReason);
  assert.equal(one.updatedInput.model, 'opus');
  assert.equal(result.receipt.observation, 'confirmed');
  assert.equal(result.nativeDenial, 'child-decision-missing');
  assert.equal(result.dependent_released, true);
  assert.match(readFileSync(join(directory, 'claude-child-one.jsonl'), 'utf8'), /The contents are: /);
});

test('R1: a native Claude probe whose guard allows no child names the recorded denial reasons, not a bare count', t => {
  const f = practicalFixture(t), directory = join(f.env.HOME, 'evidence'), record = join(f.env.HOME, 'stub-answers.json');
  mkdirSync(directory);
  stubNativeClaude(join(f.env.HOME, 'bin', 'claude'), record, { key: 'unrecorded' });
  assert.throws(() => nativeProbe({ harness: 'claude', build: 'fixture', directory, settings: { homes: f.homes }, env: f.env }),
    e => /expected one allowed native child/.test(e.message) && /deny router: child-decision-missing: there is no native decision for this logical key/.test(e.message) && !/^Expected values to be strictly equal/.test(e.message));
  assert.ok(JSON.parse(readFileSync(record, 'utf8')).every(a => a.permissionDecision === 'deny'));
});

test('a complete declared-small task with unrestricted writes is ordinary only at known low consequence', () => {
  const small = { ...task, spec: { ...task.spec, complexity: 'small', capabilities: { required: ['node-tests'] } } };
  const work = characterizeWork({ task: small, requires: { permissions: ['unrestricted-write'] } });
  assert.deepEqual([work.classification, work.reason], ['ordinary', 'ordinary-small-fix-contract-incomplete']);
  assert.equal(offlineSmallTask(small), true);
  assert.equal(offlineSmallTask({ ...small, spec: { ...small.spec, capabilities: { required: ['gh-api'] } } }), false);
  for (const [consequence, expected] of [['unknown', 'unknown'], ['high', 'consequential']]) {
    assert.equal(characterizeWork({ task: { ...small, spec: { ...small.spec, consequence } }, requires: { permissions: ['unrestricted-write'] } }).classification, expected);
  }
});

// T-MX8DNU86CVZR: an unattended decision filtered its candidates to the launcher's harness only after practicalInput had
// computed work.eligible_classes over every harness, so Jev advice could pick a class the launcher cannot serve.
test('T-MX8DNU86CVZR: an unattended decision computes eligible classes over its fixed launcher harness alone', t => {
  const f = practicalFixture(t), acceptance = [{ id: 'AC1', text: 'Converts', check: { command: 'node --test tests/a.test.mjs', expected_exit: 0 } }];
  const decide = (harness, readOnly) => runDecision({ dir: f.root, run: `eligible:${harness}:${readOnly}`, role: readOnly ? 'extract' : 'implement',
    fixed: profileConfig(PROFILES.find(p => p.harness === harness)), readOnly, summary: 'Convert the fixture', scope: ['lib/a.mjs'], acceptance, env: f.env }).decision;
  for (const readOnly of [true, false]) {
    // Mirror's one profile serves none of the classes this work could take; every harness together serves some.
    const mirror = decide('mirror', readOnly);
    assert.deepEqual(mirror.characterization.eligible_classes, [], `readOnly=${readOnly}`);
    assert.equal(mirror.choice, null);
    const codex = decide('codex', readOnly);
    assert.ok(codex.characterization.eligible_classes.length > 0, `readOnly=${readOnly}: codex serves this work`);
    assert.equal(codex.choice.harness, 'codex');
  }
});

// T-MX8DNU86CVZR, the child sibling: childRouteInput keeps filtering after practicalInput, which is safe because
// eligibility's childHarnessReason (lib/router/eligibility.mjs) already excludes every other harness from the classes.
test('T-MX8DNU86CVZR: a child route input computes eligible classes over its contract harness alone', t => {
  const f = practicalFixture(t), probe = () => ({ status: 0, stdout: 'fixture\n' });
  const mirror = childRouteInput(f.parent, childSpec({ harness: 'mirror', mechanism: 'managed' }), { env: f.env, probe });
  assert.deepEqual(mirror.request.work.eligible_classes, []);
  assert.ok(mirror.ctx.candidates.length && mirror.ctx.candidates.every(c => c.harness === 'mirror'));
  const claude = childRouteInput(f.parent, childSpec(), { env: f.env, probe });
  assert.ok(claude.request.work.eligible_classes.includes('extraction'));
  assert.ok(claude.ctx.candidates.length && claude.ctx.candidates.every(c => c.harness === 'claude'));
});

// ---- BF-MXBURT7H6CX5: pending_ci settlement (newestRuns + head/PR binding) and drain-pinned-profile retries --------

test('BF-MXBURT7H6CX5: reconcilePendingAttempt settles pending_ci against head-bound newestRuns and holds fail-closed on non-code or terminal PR states', t => {
  const head = 'a'.repeat(40), otherHead = 'b'.repeat(40), prUrl = 'https://github.com/example/repo/pull/274';
  const check = (name, status, conclusion, { run = 101, startedAt = '2026-12-06T00:00:00Z', workflowName = 'test', state } = {}) => ({
    name, workflowName, status, conclusion, ...(state ? { state } : {}),
    detailsUrl: `https://github.com/example/repo/actions/runs/${run}/job/${name.length}`, startedAt,
  });
  const seed = (extra = {}) => {
    const env = fixture(t), main = env.HOME, artifact = `/fixture/wt-${Math.random()}:BF-TEST`;
    const first = profileConfig(profileById('neon-sub-xhigh'));
    beginAttempt({ main, artifact, id: 'one', choice: first, acceptance: task.acceptance_criteria, branch: 'feat/test', pr: prUrl, grant: 'grant' });
    completeAttempt({ main, artifact, id: 'one', failure: null, diagnostics: [], pending_ci: true, pr: prUrl, ...extra });
    return { main, artifact, dir: main };
  };
  const stubExec = (prReply, gitHead = head) => (bin, args) => {
    if (bin === 'gh') return typeof prReply === 'function' ? prReply(args) : { status: 0, stdout: JSON.stringify(prReply) };
    if (bin === 'git') return gitHead instanceof Error ? { status: 1, stderr: gitHead.message, stdout: '' } : { status: 0, stdout: `${gitHead}\n` };
    throw new Error(`unexpected binary: ${bin}`);
  };

  // Fast path: zero subprocesses when pending_ci !== true or state !== 'stopped'.
  {
    const env = fixture(t), main = env.HOME, artifact = '/fixture/fast:BF-TEST';
    let calls = 0;
    const execute = () => { calls++; return { status: 0, stdout: '{}' }; };
    assert.deepEqual(reconcilePendingAttempt({ main, artifact, dir: main, execute }).attempts, []);
    beginAttempt({ main, artifact, id: 'live', choice: profileConfig(profileById('neon-sub-xhigh')), acceptance: task.acceptance_criteria, branch: 'feat/test', grant: 'grant' });
    reconcilePendingAttempt({ main, artifact, dir: main, execute });
    completeAttempt({ main, artifact, id: 'live', pending_ci: false, failure: null });
    reconcilePendingAttempt({ main, artifact, dir: main, execute });
    assert.equal(calls, 0, 'fast path runs no subprocess when latest attempt is not stopped with pending_ci: true');
  }

  // Happy path: OPEN + matching PR URL + headRefOid === HEAD + completed newestRuns with ci-ok FAILURE + test job FAILURE.
  {
    const { main, artifact, dir } = seed();
    const state = reconcilePendingAttempt({
      main, artifact, dir,
      execute: stubExec({
        number: 274, state: 'OPEN', url: prUrl, headRefOid: head,
        statusCheckRollup: [
          check('scope', 'COMPLETED', 'SUCCESS'),
          check('backlog', 'COMPLETED', 'SKIPPED'),
          check('test (ubuntu-latest, 5)', 'COMPLETED', 'FAILURE'),
          check('ci-ok', 'COMPLETED', 'FAILURE'),
        ],
      }),
    });
    const last = state.attempts.at(-1);
    assert.equal(last.pending_ci, false);
    assert.deepEqual(last.failure, { verified: true, class: 'local-code-error', source: 'remote-ci', head });
    assert.equal(last.diagnostics.length, 1);
    assert.equal(last.diagnostics[0].source, 'remote-ci');
    assert.equal(last.diagnostics[0].number, 274);
    assert.equal(last.diagnostics[0].head, head);
    assert.deepEqual(last.diagnostics[0].failed_checks.map(c => c.name), ['test (ubuntu-latest, 5)']);
    assert.deepEqual(readAttempts(main, artifact).attempts.at(-1).failure, last.failure, 'settled state persisted to disk');
  }

  // Superseded red run ignored when newestRuns has a newer passing run or newer IN_PROGRESS run.
  {
    const { main, artifact, dir } = seed();
    const passed = reconcilePendingAttempt({
      main, artifact, dir,
      execute: stubExec({
        number: 274, state: 'OPEN', url: prUrl, headRefOid: head,
        statusCheckRollup: [
          check('prescreen', 'COMPLETED', 'FAILURE', { run: 101, startedAt: '2026-12-06T00:00:00Z' }),
          check('ci-ok', 'COMPLETED', 'FAILURE', { run: 101, startedAt: '2026-12-06T00:01:00Z' }),
          check('prescreen', 'COMPLETED', 'SUCCESS', { run: 102, startedAt: '2026-12-06T00:10:00Z' }),
          check('ci-ok', 'COMPLETED', 'SUCCESS', { run: 102, startedAt: '2026-12-06T00:11:00Z' }),
        ],
      }),
    });
    assert.equal(passed.attempts.at(-1).pending_ci, false);
    assert.equal(passed.attempts.at(-1).failure, null, 'superseded red run never poisons a passing rerun');
  }
  {
    const { main, artifact, dir } = seed();
    const rerunPending = reconcilePendingAttempt({
      main, artifact, dir,
      execute: stubExec({
        number: 274, state: 'OPEN', url: prUrl, headRefOid: head,
        statusCheckRollup: [
          check('prescreen', 'COMPLETED', 'FAILURE', { run: 101, startedAt: '2026-12-06T00:00:00Z' }),
          check('ci-ok', 'COMPLETED', 'FAILURE', { run: 101, startedAt: '2026-12-06T00:01:00Z' }),
          check('prescreen', 'IN_PROGRESS', null, { run: 102, startedAt: '2026-12-06T00:10:00Z' }),
        ],
      }),
    });
    assert.equal(rerunPending.attempts.at(-1).pending_ci, true);
    assert.equal(rerunPending.attempts.at(-1).failure, null);
  }

  // Pending checks (IN_PROGRESS, QUEUED, WAITING, StatusContext PENDING/EXPECTED, empty rollup, missing ci-ok) keep pending_ci: true.
  for (const [label, rollup] of [
    ['empty rollup', []],
    ['IN_PROGRESS check', [check('prescreen', 'IN_PROGRESS', null)]],
    ['QUEUED ci-ok', [check('prescreen', 'COMPLETED', 'FAILURE'), check('ci-ok', 'QUEUED', null)]],
    ['WAITING check', [check('prescreen', 'WAITING', null)]],
    ['StatusContext PENDING', [{ context: 'ci-ok', state: 'PENDING' }]],
    ['StatusContext EXPECTED', [{ context: 'ci-ok', state: 'EXPECTED' }]],
    ['missing ci-ok mid-workflow', [check('scope', 'COMPLETED', 'SUCCESS')]],
  ]) {
    const { main, artifact, dir } = seed();
    const state = reconcilePendingAttempt({ main, artifact, dir, execute: stubExec({ number: 274, state: 'OPEN', url: prUrl, headRefOid: head, statusCheckRollup: rollup }) });
    assert.equal(state.attempts.at(-1).pending_ci, true, label);
    assert.equal(state.attempts.at(-1).failure, null, label);
  }

  // Infrastructure conclusions (TIMED_OUT, STARTUP_FAILURE, ACTION_REQUIRED, CANCELLED without test FAILURE, ci-ok FAILURE alone, mixed FAILURE+TIMED_OUT) settle pending_ci: false with failure: null.
  for (const [label, rollup] of [
    ['TIMED_OUT job', [check('test (ubuntu-latest, 5)', 'COMPLETED', 'TIMED_OUT'), check('ci-ok', 'COMPLETED', 'FAILURE')]],
    ['STARTUP_FAILURE job', [check('prescreen', 'COMPLETED', 'STARTUP_FAILURE'), check('ci-ok', 'COMPLETED', 'FAILURE')]],
    ['ACTION_REQUIRED job', [check('prescreen', 'COMPLETED', 'ACTION_REQUIRED'), check('ci-ok', 'COMPLETED', 'FAILURE')]],
    ['CANCELLED without test FAILURE', [check('test (ubuntu-latest, 5)', 'COMPLETED', 'CANCELLED'), check('ci-ok', 'COMPLETED', 'FAILURE')]],
    ['ci-ok CANCELLED', [check('test (ubuntu-latest, 5)', 'COMPLETED', 'FAILURE'), check('ci-ok', 'COMPLETED', 'CANCELLED')]],
    ['mixed FAILURE and TIMED_OUT', [check('test (ubuntu-latest, 1)', 'COMPLETED', 'FAILURE'), check('test (ubuntu-latest, 2)', 'COMPLETED', 'TIMED_OUT'), check('ci-ok', 'COMPLETED', 'FAILURE')]],
    ['ci-ok FAILURE without failing non-verdict job', [check('scope', 'COMPLETED', 'SUCCESS'), check('ci-ok', 'COMPLETED', 'FAILURE')]],
  ]) {
    const { main, artifact, dir } = seed();
    const state = reconcilePendingAttempt({ main, artifact, dir, execute: stubExec({ number: 274, state: 'OPEN', url: prUrl, headRefOid: head, statusCheckRollup: rollup }) });
    assert.equal(state.attempts.at(-1).pending_ci, false, label);
    assert.equal(state.attempts.at(-1).failure, null, `${label} must not set local-code-error`);
  }

  // Fail-closed on headRefOid mismatch, PR URL mismatch, git error, gh error, or malformed JSON.
  for (const [label, exec] of [
    ['headRefOid mismatch', stubExec({ number: 274, state: 'OPEN', url: prUrl, headRefOid: otherHead, statusCheckRollup: [check('prescreen', 'COMPLETED', 'FAILURE'), check('ci-ok', 'COMPLETED', 'FAILURE')] }, head)],
    ['PR URL mismatch', stubExec({ number: 999, state: 'OPEN', url: 'https://github.com/example/repo/pull/999', headRefOid: head, statusCheckRollup: [check('prescreen', 'COMPLETED', 'FAILURE'), check('ci-ok', 'COMPLETED', 'FAILURE')] }, head)],
    ['git rev-parse error', stubExec({ number: 274, state: 'OPEN', url: prUrl, headRefOid: head, statusCheckRollup: [check('prescreen', 'COMPLETED', 'FAILURE'), check('ci-ok', 'COMPLETED', 'FAILURE')] }, new Error('not a git repo'))],
    ['gh exit nonzero', stubExec(() => ({ status: 1, stderr: 'network timeout', stdout: '' }))],
    ['gh malformed JSON', stubExec(() => ({ status: 0, stdout: '{bad json' }))],
  ]) {
    const { main, artifact, dir } = seed();
    const ci = inspectPullRequestCi({ dir, previousPr: prUrl, execute: exec });
    assert.equal(ci.pending_ci, null, label);
    assert.equal(ci.ci_failed, false, label);
    const state = reconcilePendingAttempt({ main, artifact, dir, execute: exec });
    assert.equal(state.attempts.at(-1).pending_ci, true, `${label} keeps pending_ci fail-closed`);
    assert.equal(state.attempts.at(-1).failure, null, label);
  }

  // CLOSED or MERGED PR sets terminal_pr, settles pending_ci: false, and clears even an earlier local failure.
  for (const terminal of ['CLOSED', 'MERGED']) {
    const localFailure = { verified: true, class: 'local-code-error', source: 'independent-acceptance-check', criterion: 'AC1' };
    const { main, artifact, dir } = seed({ failure: localFailure });
    const state = reconcilePendingAttempt({
      main, artifact, dir,
      execute: stubExec({ number: 274, state: terminal, url: prUrl, headRefOid: head, statusCheckRollup: [check('prescreen', 'COMPLETED', 'FAILURE'), check('ci-ok', 'COMPLETED', 'FAILURE')] }),
    });
    const last = state.attempts.at(-1);
    assert.equal(last.pending_ci, false, terminal);
    assert.equal(last.terminal_pr, terminal, terminal);
    assert.equal(last.failure, null, `${terminal} clears even an earlier local failure`);
    const { request, ctx } = input('complex');
    const act = { reference: 'grant', recovery: { max_attempts: 2, mapping: RECOVERY }, gates: { antigravity: { G5: { verdict: 'excepted', seat: 'operator', reference: 'grant', surface: 'antigravity', expires_at: future, policy: POLICY_VERSION, scope: 'verified-implementation-recovery', max_attempts: 2 } } } };
    assert.equal(recoveryDecision(route(request, ctx), state, act).outcome, 'held', `${terminal} holds recoveryDecision`);
    assert.equal(drainPinnedRecoveryDecision(state, act, { choice: profileConfig(profileById('neon-sub-xhigh')) }).outcome, 'held', `${terminal} holds drainPinnedRecoveryDecision`);
  }
});

test('BF-MXBURT7H6CX5: drainPinnedRecoveryDecision and beginAttempt scope same-profile attempt 2 strictly to drain-pinned-profile under the 2-attempt and G5 caps', t => {
  const env = fixture(t), main = env.HOME, artifact = '/fixture/pinned:BF-TEST';
  const pinned = profileConfig(profileById('neon-sub-xhigh'));
  const other = profileConfig(profileById('carbon-sub-high'));
  const activation = {
    reference: 'grant',
    recovery: { max_attempts: 2, mapping: RECOVERY },
    gates: { antigravity: { G5: { verdict: 'excepted', seat: 'operator', reference: 'grant', surface: 'antigravity', expires_at: future, policy: POLICY_VERSION, scope: 'verified-implementation-recovery', max_attempts: 2 } } },
  };
  beginAttempt({ main, artifact, id: 'one', choice: pinned, acceptance: task.acceptance_criteria, branch: 'feat/pinned', pr: 'https://example.invalid/pr/287', grant: 'grant' });
  // Live predecessor holds.
  assert.equal(drainPinnedRecoveryDecision(readAttempts(main, artifact), activation, { choice: pinned }).outcome, 'held');
  // Stopped with pending_ci: true holds.
  completeAttempt({ main, artifact, id: 'one', pending_ci: true, failure: null, pr: 'https://example.invalid/pr/287' });
  assert.equal(drainPinnedRecoveryDecision(readAttempts(main, artifact), activation, { choice: pinned }).outcome, 'held');

  // Reconcile verified remote-ci failure, then check gates/profile/authorization invariants.
  const head = 'c'.repeat(40);
  reconcilePendingAttempt({
    main, artifact, dir: main,
    execute: bin => bin === 'git' ? { status: 0, stdout: `${head}\n` } : {
      status: 0, stdout: JSON.stringify({
        number: 287, state: 'OPEN', url: 'https://example.invalid/pr/287', headRefOid: head,
        statusCheckRollup: [
          { name: 'prescreen', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://example.invalid/actions/runs/5/job/1', startedAt: '2026-12-06T00:00:00Z' },
          { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://example.invalid/actions/runs/5/job/2', startedAt: '2026-12-06T00:01:00Z' },
        ],
      }),
    },
  });
  const settled = readAttempts(main, artifact);
  // Different profile refused (never switches profile under drain-pinned-profile).
  assert.equal(drainPinnedRecoveryDecision(settled, activation, { choice: other }).outcome, 'held');
  // Missing/failed G5 gate refused.
  assert.equal(drainPinnedRecoveryDecision(settled, activation, { choice: pinned, gates: { G5: { verdict: 'fail', expires_at: future } } }).outcome, 'held');
  // Valid drain-pinned-profile decision succeeds.
  const check = drainPinnedRecoveryDecision(settled, activation, { choice: pinned });
  assert.equal(check.outcome, 'selected');
  assert.equal(check.recovery.authority, 'drain-pinned-profile');
  assert.equal(check.recovery.attempt, 2);
  assert.equal(check.recovery.predecessor, 'one');
  assert.equal(check.recovery.pr, 'https://example.invalid/pr/287');

  // beginAttempt refuses authority:'drain-pinned-profile' without drainPinned:true, refuses mismatched profile, and refuses missing recovery.
  assert.throws(() => beginAttempt({ main, artifact, id: 'bad-flag', choice: pinned, acceptance: task.acceptance_criteria, branch: 'feat/pinned', grant: 'grant', recovery: check.recovery }), /authorized stronger successor/);
  assert.throws(() => beginAttempt({ main, artifact, id: 'bad-profile', choice: other, acceptance: task.acceptance_criteria, branch: 'feat/pinned', grant: 'grant', recovery: check.recovery, drainPinned: true }), /authorized stronger successor/);
  assert.throws(() => beginAttempt({ main, artifact, id: 'no-recovery', choice: pinned, acceptance: task.acceptance_criteria, branch: 'feat/pinned', grant: 'grant', drainPinned: true }), /authorized stronger successor/);
  // beginAttempt preserves branch/acceptance/grant/PR invariants.
  assert.throws(() => beginAttempt({ main, artifact, id: 'bad-branch', choice: pinned, acceptance: task.acceptance_criteria, branch: 'other', grant: 'grant', recovery: check.recovery, drainPinned: true }), /cannot change artifact, acceptance or grant/);
  assert.throws(() => beginAttempt({ main, artifact, id: 'bad-pr', choice: pinned, acceptance: task.acceptance_criteria, branch: 'feat/pinned', pr: 'https://example.invalid/pr/999', grant: 'grant', recovery: check.recovery, drainPinned: true }), /cannot replace the existing PR/);

  // Authorized attempt 2 succeeds and hard-caps at 2 attempts.
  beginAttempt({ main, artifact, id: 'two', choice: pinned, acceptance: task.acceptance_criteria, branch: 'feat/pinned', grant: 'grant', recovery: check.recovery, drainPinned: true });
  completeAttempt({ main, artifact, id: 'two', failure: { verified: true, class: 'local-code-error' }, pending_ci: false, pr: 'https://example.invalid/pr/287' });
  assert.equal(drainPinnedRecoveryDecision(readAttempts(main, artifact), activation, { choice: pinned }).outcome, 'held');
  assert.throws(() => beginAttempt({ main, artifact, id: 'three', choice: pinned, acceptance: task.acceptance_criteria, branch: 'feat/pinned', grant: 'grant', recovery: check.recovery, drainPinned: true }), /two worker attempts/);
});
