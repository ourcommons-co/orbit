// The Router's handout, boundary, eligibility, characterization and admission contract (docs/ROUTER.md): the design
// baseline's proposed tests T01, T02, T05–T08, T23 and T24, over hand-built tasks, roster rows and qualification records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { makeProject } from './helpers/project.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { readUsage } from '../chain/usage.mjs';
import { promotion } from '../lib/router/acceptance.mjs';
import { POLICY_VERSION, profileById, profileConfig } from '../lib/router/profiles.mjs';
import { characterizeWork } from '../lib/router/characterization.mjs';
import { launchEnd } from '../lib/router/launch-log.mjs';
import { route } from '../lib/router/controller.mjs';
import { CONSEQUENCES, DECLARED, admission, characterize, coversConsequence, handoutReasons } from '../lib/router/eligibility.mjs';
import { OPUS, FABLE, SOL, ASTRA, LOW, task, request, qual, ctx, ledger, unreachable, scoring, codes, excludedCodes } from './helpers/router-fixture.mjs';
import { MODELS } from '../chain/harnesses.mjs';

test('T01: routing happens only after the handout checks; a recorded assignment is revalidated with no prediction', () => {
  const fresh = route(request(), ctx({ predictor: unreachable }));
  assert.equal(fresh.outcome, 'selected');
  assert.equal(fresh.operation, 'select');
  assert.deepEqual(fresh.choice, { ...OPUS, effort: null });
  assert.equal(fresh.predictor.called, false, 'one eligible configuration needs no predictor');
  assert.equal(fresh.receipt, null, 'a decision is not a launch receipt');

  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], predictor: unreachable });
  const repeat = route(request({ binding: { ...SOL, effort: null } }), two);
  assert.equal(repeat.outcome, 'reused');
  assert.equal(repeat.operation, 'revalidate');
  assert.deepEqual(repeat.choice, { ...SOL, effort: null });
  assert.equal(repeat.predictor.called, false);
  const stale = route(request({ binding: { ...SOL, effort: null } }), { ...two, availability: { claude: 'available', codex: 'exhausted' } });
  assert.equal(stale.outcome, 'held', 'an assignment no longer eligible holds rather than switching');
  assert.equal(stale.choice, null);

  const rows = new Map([['EN-DEP00000001', { id: 'EN-DEP00000001', status: 'IN_PROGRESS' }]]);
  const blocked = route(request({ task: task({ depends_on: ['EN-DEP00000001', 'EN-GONE0000001'] }) }), ctx({ rows, predictor: unreachable }));
  assert.equal(blocked.outcome, 'refused');
  assert.equal(blocked.stage, 'handout');
  assert.deepEqual(codes(blocked.reasons), ['dependency-unmet', 'dependency-unknown']);
  assert.equal(blocked.eligible, null, 'refused before any eligibility is computed');

  const held = route(request(), ctx({ holds: [{ task: 'EN-ROUTER00001', holder: 'session-b' }, { task: 'EN-ROUTER00001', holder: 'session-a' }] }));
  assert.deepEqual([held.stage, ...codes(held.reasons)], ['handout', 'competing-work'], 'only another session\'s hold competes');
  const operator = route(request({ task: task({ owner: 'operator', status: 'DONE' }) }), ctx());
  assert.deepEqual(codes(operator.reasons), ['task-not-open', 'task-owner']);
});

test('D5 fresh routing cannot reclaim an in-progress task', t => {
  const root = makeProject(), home = join(root, 'home');
  mkdirSync(home);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const req = request({ task: task({ status: 'IN_PROGRESS' }) });
  const own = { task: req.task.id, holder: req.caller.session };
  const binding = { ...OPUS, effort: null };
  const decide = (request, holds, extra = {}) => JSON.parse(execFileSync(process.execPath,
    ['--input-type=module', '-e', `
      import { readFileSync } from 'node:fs';
      import { route } from ${JSON.stringify(new URL('../lib/router/controller.mjs', import.meta.url).href)};
      import { handOut } from ${JSON.stringify(new URL('../ops/hand_out.mjs', import.meta.url).href)};
      const { request, context } = JSON.parse(readFileSync(0, 'utf8'));
      let calls = 0;
      context.predictor = configs => { calls++; return configs[0]; };
      const decision = route(request, context);
      console.log(JSON.stringify({ decision, calls, handout: handOut(request.task) }));
    `], { cwd: root, env: hermeticEnv({ HOME: home }), encoding: 'utf8',
      input: JSON.stringify({ request, context: ctx({ holds, qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], ...extra }) }) }));
  for (const [name, request, holds] of [
    ['fresh request', req, []],
    ['binding alone', { ...req, binding }, []],
    ['another task', req, [{ ...own, task: 'EN-OTHER00001' }]],
    ['another caller', req, [{ ...own, holder: 'session-b' }]],
    ['missing identity', { ...req, caller: { authorized: true } }, [{ task: req.task.id }]],
    ['empty identity', { ...req, caller: { authorized: true, session: '' } }, [{ ...own, holder: '' }]],
    ['unauthorized caller', { ...req, caller: { ...req.caller, authorized: false } }, [own]],
    ['unread holds', { ...req, binding }, null],
  ]) {
    const { decision, calls, handout } = decide(request, holds);
    assert.equal(handout.free, false, name);
    assert.ok(codes(handout.reasons).includes('in_progress'), name);
    assert.equal(decision.outcome, 'refused', name);
    assert.equal(decision.stage, 'handout', name);
    assert.ok(codes(decision.reasons).includes('task-in-progress'), name);
    assert.equal(decision.eligible, null, name);
    assert.equal(decision.choice, null, name);
    assert.equal(decision.predictor.called, false, name);
    assert.equal(calls, 0, name);
  }
  const continued = decide({ ...req, binding }, [own]);
  assert.equal(continued.decision.outcome, 'reused');
  assert.deepEqual(continued.decision.choice, binding);
  assert.equal(continued.calls, 0);
  assert.equal(decide(req, [own]).decision.outcome, 'selected', 'verified ownership permits routing');
  const stale = decide({ ...req, binding }, [own], { availability: { claude: 'exhausted', codex: 'available' } });
  assert.equal(stale.decision.outcome, 'held', 'ownership does not bypass binding eligibility');
  assert.equal(stale.calls, 0);
  const competed = decide({ ...req, binding }, [own, { ...own, holder: 'session-b' }]);
  assert.deepEqual(codes(competed.decision.reasons), ['competing-work']);
  assert.equal(competed.calls, 0);
  const fresh = decide(request(), []);
  assert.equal(fresh.handout.free, true);
  assert.equal(fresh.decision.outcome, 'selected');
  assert.equal(fresh.calls, 1, 'a free TODO reaches prediction');
});

test('handout distinguishes the launcher and a competitor and still exempts the matching caller session', () => {
  const req = request();
  const holds = [
    { task: req.task.id, holder: 'claude:42', launcher: true },
    { task: req.task.id, holder: 'someone-else' },
    { task: req.task.id, holder: req.caller.session, launcher: true },
  ];
  assert.deepEqual(handoutReasons(req, { holds }), [
    { code: 'agent-launcher', detail: 'an agent session cannot launch this: claude:42 is the session asking, not competing work; hand the operator the list' },
    { code: 'competing-work', detail: `${req.task.id} is held by someone-else` },
  ]);
});

test('T02: a child request through an unqualified boundary is unsupported, with no applied settings', () => {
  const child = request({ boundary: 'child', child: { harness: 'claude', mechanism: 'native' } });
  const none = route(child, ctx({ builds: { claude: '2.1.309' }, predictor: unreachable }));
  assert.equal(none.outcome, 'unsupported');
  assert.equal(none.coverage, 'unsupported');
  assert.deepEqual(codes(none.reasons), ['child-boundary-unqualified']);
  assert.equal(none.choice, null);
  assert.equal(none.receipt, null);

  const record = { harness: 'claude', mechanism: 'native', build: '2.1.309', status: 'qualified' };
  const otherBuild = route(child, ctx({ builds: { claude: '2.1.310' }, boundaryQualifications: [record] }));
  assert.equal(otherBuild.outcome, 'unsupported', 'a build change drops the qualification');
  const codexManaged = route(request({ boundary: 'child', child: { harness: 'codex', mechanism: 'native' } }),
    ctx({ builds: { codex: '0.166.0' }, boundaryQualifications: [{ ...record, harness: 'codex', mechanism: 'managed', build: '0.166.0' }] }));
  assert.equal(codexManaged.outcome, 'unsupported', 'a managed qualification does not cover native children');
  const covered = route(child, ctx({ builds: { claude: '2.1.309' }, boundaryQualifications: [record] }));
  assert.deepEqual([covered.outcome, covered.coverage], ['selected', 'child']);

  assert.deepEqual(codes(route(request({ boundary: 'tab' }), ctx()).reasons), ['boundary-undeclared']);
  assert.deepEqual(codes(route(request({ caller: { authorized: false } }), ctx()).reasons), ['caller-unauthorized']);
});

test('D5 child selection matches the qualified harness', async t => {
  const root = makeProject(), home = join(root, 'home');
  mkdirSync(home);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const child = request({ boundary: 'child', child: { harness: 'claude', mechanism: 'native' } });
  const config = model => ({ ...model, effort: null });
  const record = { harness: 'claude', mechanism: 'native', build: 'fixture-build', status: 'qualified' };
  const context = ctx({ builds: { claude: record.build, codex: record.build }, boundaryQualifications: [record],
    qualifications: [OPUS, FABLE, SOL, ASTRA].map(model => qual(model)), incumbents: [OPUS, FABLE, SOL, ASTRA] });
  // Exercise the exported controller in a scratch repository/HOME. The predictor is a local stub; no harness runs.
  const decide = (req, candidates, mode = 'first', extra = {}) => JSON.parse(execFileSync(process.execPath,
    ['--input-type=module', '-e', `
      import { readFileSync } from 'node:fs';
      import { route } from ${JSON.stringify(new URL('../lib/router/controller.mjs', import.meta.url).href)};
      const { request, context, mode, codex } = JSON.parse(readFileSync(0, 'utf8'));
      let offered = null;
      context.predictor = configs => { offered = configs; return mode === 'codex' ? codex : configs[0]; };
      console.log(JSON.stringify({ decision: route(request, context), offered }));
    `], { cwd: root, env: hermeticEnv({ HOME: home }), encoding: 'utf8',
      input: JSON.stringify({ request: req, context: { ...context, candidates: candidates.map(config), ...extra }, mode, codex: config(SOL) }) }));
  const unsupported = ({ decision }) => {
    assert.equal(decision.outcome, 'unsupported');
    assert.equal(decision.coverage, 'unsupported');
    assert.equal(decision.choice, null);
    assert.equal(decision.receipt, null);
    assert.ok(codes(decision.reasons).includes('child-harness-mismatch'));
  };
  for (const [name, req, candidates, mode] of [
    ['single candidate', child, [SOL]],
    ['operator lock', { ...child, locks: [{ by: 'operator', ...SOL }] }, [OPUS, SOL]],
    ['model-only lock', { ...child, locks: [{ by: 'operator', model: SOL.model }] }, [OPUS, SOL]],
    ['predictor', child, [OPUS, FABLE, SOL], 'codex'],
    ['only mismatched candidates', child, [SOL, ASTRA]],
    ['recorded binding', { ...child, binding: config(SOL) }, [OPUS, SOL]],
    ['plan units', { ...child, plan: { units: [{ ...request(), id: 'unit' }] } }, [SOL]],
  ]) await t.test(name, () => unsupported(decide(req, candidates, mode)));

  await t.test('matching children and mechanism qualifications', () => {
    const matching = decide(child, [OPUS, SOL]);
    assert.deepEqual([matching.decision.outcome, matching.decision.coverage, matching.decision.choice], ['selected', 'child', config(OPUS)]);
    assert.equal(matching.offered, null, 'excluded harnesses cannot force prediction');
    const predicted = decide(child, [OPUS, FABLE, SOL]);
    assert.deepEqual(predicted.offered, [config(OPUS), config(FABLE)], 'the predictor only sees the qualified harness');
    assert.equal(predicted.decision.outcome, 'selected');
    const managedCodex = decide({ ...child, child: { harness: 'codex', mechanism: 'managed' } }, [OPUS, SOL], 'first',
      { boundaryQualifications: [{ ...record, harness: 'codex', mechanism: 'managed' }] }).decision;
    assert.deepEqual([managedCodex.outcome, managedCodex.coverage, managedCodex.choice], ['selected', 'child', config(SOL)]);
    const unavailable = decide(child, [OPUS], 'first', { availability: { claude: 'exhausted' } }).decision;
    assert.equal(unavailable.outcome, 'refused', 'a matching harness still needs capacity');
    assert.deepEqual(excludedCodes(unavailable, OPUS), ['unavailable']);
    const bothQualified = decide(child, [SOL], 'first',
      { boundaryQualifications: [record, { ...record, harness: 'codex' }] });
    unsupported(bothQualified);
    for (const [mechanism, other] of [['managed', 'native'], ['native', 'managed']]) {
      const req = { ...child, child: { harness: 'claude', mechanism } };
      const uncovered = decide(req, [OPUS], 'first', { boundaryQualifications: [{ ...record, mechanism: other }] }).decision;
      assert.deepEqual([uncovered.outcome, uncovered.coverage, uncovered.choice, ...codes(uncovered.reasons)],
        ['unsupported', 'unsupported', null, 'child-boundary-unqualified']);
      const covered = decide(req, [OPUS], 'first', { boundaryQualifications: [{ ...record, mechanism }] }).decision;
      assert.deepEqual([covered.outcome, covered.coverage], ['selected', 'child']);
    }
  });
});

test('T05: an unqualified or tool-incompatible candidate is excluded with its reason before scoring', () => {
  const decision = route(request({ requires: { tools: ['shell', 'web'], permissions: ['write'] } }), ctx({
    qualifications: [qual(OPUS), qual(SOL), qual(ASTRA, { tools: ['shell'] })],
    incumbents: [OPUS, SOL, ASTRA],
    predictor: scoring({ 'gpt-6-astra': 0.9, 'gpt-6.1-sol': 0.6, 'claude-opus-5-5[1m]': 0.5 }),
  }));
  assert.equal(decision.predictor.called, true);
  assert.deepEqual(decision.choice, { ...SOL, effort: null }, 'the highest-scoring candidate never reached the predictor');
  assert.deepEqual(excludedCodes(decision, ASTRA), ['tool-missing']);
  assert.deepEqual(excludedCodes(decision, FABLE), ['registered-only', 'unqualified-role']);
  assert.deepEqual(decision.eligible.map(e => e.model).sort(), ['claude-opus-5-5[1m]', 'gpt-6.1-sol']);

  const unsupportedEffort = route(request(), ctx({ qualifications: [qual(OPUS, { effort: 'ultra' })], predictor: unreachable }));
  assert.ok(unsupportedEffort.excluded.some(x => x.config.effort === 'ultra' && codes(x.reasons).includes('effort-unsupported')),
    'an unsupported Claude effort profile is excluded, never translated');
});

test('T06: an empty eligible set, or unknown quota without an approved bound, stops with its exclusions', () => {
  const empty = route(request(), ctx({ qualifications: [], predictor: unreachable }));
  assert.equal(empty.outcome, 'refused');
  assert.deepEqual(codes(empty.reasons), ['no-eligible-candidate']);
  assert.equal(empty.choice, null);
  assert.equal(empty.excluded.length, MODELS.length, 'every roster row is listed with its reasons');
  assert.ok(empty.excluded.every(x => x.reasons.length > 0));

  const unknown = route(request(), ctx({ availability: {}, predictor: unreachable }));
  assert.equal(unknown.outcome, 'refused');
  assert.ok(excludedCodes(unknown, OPUS).includes('availability-unknown'));
  const bounded = route(request(), ctx({ availability: {}, approvedBounds: ['claude'] }));
  assert.equal(bounded.outcome, 'selected', 'an approved bound admits unknown quota');
});

test('T07: an exact command may skip a worker; a coverage decision tagged "tests" keeps trusted reasoning', () => {
  const run = route(request({ role: 'run-command', action: { command: 'node --test tests/a.test.mjs' }, tags: ['tests'] }), ctx({ predictor: unreachable }));
  assert.equal(run.outcome, 'command');
  assert.equal(run.choice, null);
  const design = route(request({ role: 'design-tests', action: { command: 'node --test tests/a.test.mjs' }, tags: ['tests'] }), ctx({ predictor: unreachable }));
  assert.equal(design.characterization.path, 'reasoning');
  assert.equal(design.outcome, 'selected');
  assert.deepEqual(design.choice, { ...OPUS, effort: null });
  const noContract = route(request({ role: 'run-command' }), ctx({ qualifications: [qual(OPUS, { roles: ['run-command'] })] }));
  assert.equal(noContract.characterization.path, 'reasoning', 'without the command itself the choice is judgment');
});

test('T08: unknowns are kept and kind, points or prompt length never lower the required consequence', () => {
  const quals = [qual(OPUS), qual(SOL, { consequence: 'low' })];
  const small = request({ task: task({ kind: 'chore', points: 1, title: 'tiny' }), declared: { consequence: 'high' }, text: 'fix it' });
  const big = request({ task: task({ kind: 'feature', points: 13, title: 'a long title'.repeat(20) }), declared: { consequence: 'high' }, text: 'x'.repeat(5000) });
  const a = route(small, ctx({ qualifications: quals, incumbents: [OPUS, SOL] }));
  const b = route(big, ctx({ qualifications: quals, incumbents: [OPUS, SOL] }));
  assert.deepEqual(a, { ...b, task: a.task }, 'kind, points and length change nothing');
  assert.deepEqual(a.characterization.unknowns, ['ambiguity', 'reversibility', 'verifiability']);
  assert.equal(a.characterization.required_consequence, 'high');
  assert.deepEqual(excludedCodes(a, SOL), ['consequence-not-covered']);
  assert.deepEqual(a.choice, { ...OPUS, effort: null });

  assert.equal(characterize(request({ declared: { ...LOW, consequence: undefined } })).required_consequence, 'high', 'one unknown keeps it high');
  const low = route(request({ declared: { ...LOW } }), ctx({ qualifications: quals, incumbents: [OPUS, SOL] }));
  assert.deepEqual(low.eligible.map(e => e.model).sort(), ['claude-opus-5-5[1m]', 'gpt-6.1-sol'], 'only declared low fields admit a low-qualified worker');
  assert.equal(characterize(request({ role: undefined, declared: { ...LOW } })).unknowns.includes('role'), true);
});

test('T23: accepted, CI and cycle evidence without refusal coverage leaves the gate insufficient', () => {
  const incumbentRows = ledger(OPUS, 5);
  const unknownRefusals = [...incumbentRows, ...ledger(ASTRA, 5, { refusals: null })];
  const verdict = admission(ASTRA, 'implement', { incumbents: [OPUS], ledger: unknownRefusals });
  assert.equal(verdict.admitted, false);
  assert.equal(verdict.reason.code, 'gate-insufficient');
  assert.match(verdict.reason.detail, /refusals unknown/);
  const decision = route(request(), ctx({ qualifications: [qual(OPUS), qual(ASTRA)], ledger: unknownRefusals, predictor: unreachable }));
  assert.deepEqual(excludedCodes(decision, ASTRA), ['gate-insufficient'], 'a qualification record does not admit past the gate');

  const observed = admission(ASTRA, 'implement', { incumbents: [OPUS], ledger: [...incumbentRows, ...ledger(ASTRA, 5, { refusals: 0 })] });
  assert.deepEqual([observed.admitted, observed.label, observed.gate.verdict], [true, 'gate', 'pass']);
});

test('T24: registration alone is rejected; a scoped exception admits only its scope and is labelled apart from the gate', () => {
  const registered = admission(FABLE, 'implement', { incumbents: [OPUS] });
  assert.deepEqual([registered.admitted, registered.reason.code], [false, 'registered-only']);

  const exceptions = [{ ...ASTRA, roles: ['summarize'], authorized_by: 'operator', reference: 'EN-EXCEPTION01' }];
  const insufficient = [...ledger(OPUS, 5), ...ledger(ASTRA, 2, { refusals: null })];
  const inScope = admission(ASTRA, 'summarize', { incumbents: [OPUS], exceptions, ledger: insufficient });
  assert.equal(inScope.label, 'exception');
  assert.equal(inScope.gate.verdict, 'insufficient', 'the gate verdict stays beside the exception, not replaced by it');
  assert.deepEqual(inScope.exception, { reference: 'EN-EXCEPTION01', authorized_by: 'operator', roles: ['summarize'] });
  const outOfScope = admission(ASTRA, 'implement', { incumbents: [OPUS], exceptions, ledger: insufficient });
  assert.deepEqual([outOfScope.admitted, outOfScope.reason.code], [false, 'exception-out-of-scope']);
  const unauthorized = admission(ASTRA, 'summarize', { incumbents: [OPUS], exceptions: [{ ...exceptions[0], authorized_by: '' }], ledger: insufficient });
  assert.equal(unauthorized.admitted, false, 'an exception needs its authorization');

  const decision = route(request({ role: 'summarize' }), ctx({ qualifications: [qual(ASTRA, { roles: ['summarize'] })], exceptions, ledger: insufficient }));
  assert.deepEqual(decision.eligible, [{ ...ASTRA, effort: null, admission: 'exception', qualification: 'q-gpt-6-astra-default', authority: 'evidence', reference: 'fixture:trial' }]);
  assert.equal(decision.admission.gate.verdict, 'insufficient');
});

test('one consequence scale: what work requires is what a record covers, and anything off it covers nothing', () => {
  assert.deepEqual(DECLARED.consequence.values, CONSEQUENCES);
  assert.deepEqual([coversConsequence('high', 'low'), coversConsequence('low', 'low'), coversConsequence('high', 'high'), coversConsequence('low', 'high')], [true, true, true, false]);
  for (const [held, required] of [['medium', 'low'], [undefined, 'low'], ['high', 'medium'], ['high', undefined]]) assert.equal(coversConsequence(held, required), false, `${held} for ${required}`);
  const medium = route(request({ declared: { ...LOW } }), ctx({ qualifications: [qual(OPUS, { consequence: 'medium' })] }));
  assert.deepEqual(excludedCodes(medium, OPUS), ['consequence-not-covered']);
});

// BF-MX4KRPE43MX2, decision 1A: under yolo every dispatch asks for unrestricted-write, which left reversibility unknown,
// so a profile the activation qualifies for low consequence was excluded from the low-consequence work it is there for.
test('R5: under orbit-best-guess-v1 a low-qualified profile takes low-consequence worktree work under unrestricted-write; without the worktree it is still not covered', () => {
  const hydrogen = profileConfig(profileById('hydrogen-sub-xhigh'));
  const requires = { tools: ['shell'], permissions: ['unrestricted-write'] };
  const row = task({ spec: { consequence: 'low', effects: { writes: ['lib/converter.mjs'] } },
    acceptance_criteria: [{ id: 'AC1', text: 'it converts', check: { command: 'node --test tests/converter.test.mjs', expected_exit: 0 } }] });
  const asked = (context, over = row) => request({ task: over, boundary: 'headless', declared: {}, requires, policy_version: POLICY_VERSION,
    work: characterizeWork({ task: over, requires, context }) });
  const granted = ctx({ candidates: [hydrogen], approvedBounds: ['antigravity'],
    exceptions: [{ ...hydrogen, roles: ['implement'], authorized_by: 'operator', reference: 'fixture:activation' }],
    qualifications: [qual(hydrogen, { effort: hydrogen.effort, consequence: 'low', permissions: ['unrestricted-write'], authority: 'operator-exception' })] });
  const isolated = route(asked({ gitWorktree: true }), granted);
  assert.equal(isolated.characterization.required_consequence, 'low');
  assert.deepEqual([isolated.outcome, isolated.choice], ['selected', hydrogen]);
  for (const [name, decision] of [['no git worktree', route(asked({}), granted)],
    ['an undeclared consequence', route(asked({ gitWorktree: true }, task({ ...row, spec: { effects: row.spec.effects } })), granted)]]) {
    assert.equal(decision.characterization.required_consequence, 'high', name);
    assert.deepEqual([decision.outcome, decision.excluded.map(e => codes(e.reasons))], ['refused', [['consequence-not-covered']]], name);
  }
});

const beam = profileConfig(profileById('beam-low'));
const unrestricted = request({ boundary: 'headless', declared: LOW, requires: { tools: ['shell'], permissions: ['unrestricted-write'] } });
const mirrorContext = over => ctx({ candidates: [beam], approvedBounds: ['mirror'],
  qualifications: [qual(beam, { effort: beam.effort, permissions: ['unrestricted-write'] })], ...over });

test('Mirror admission evidence: a qualification and spend grant alone cannot admit an unrestricted dispatch', () => {
  const decision = route(unrestricted, mirrorContext());
  assert.equal(decision.outcome, 'refused');
  assert.deepEqual(decision.excluded.map(e => [e.config, codes(e.reasons)]), [[beam, ['registered-only']]]);
});

test('Mirror admission evidence: a role-scoped exception preserves the insufficient gate verdict', () => {
  const evidence = [...ledger(OPUS, 5), ...ledger(beam, 5, { refusals: null })];
  const exception = { ...beam, roles: ['implement'], authorized_by: 'operator', reference: 'fixture:unrestricted-trial' };
  const decide = exceptions => route(unrestricted, mirrorContext({ ledger: evidence, exceptions }));
  assert.equal(decide([]).excluded[0].reasons[0].code, 'gate-insufficient');
  assert.equal(decide([{ ...exception, roles: ['extract'] }]).excluded[0].reasons[0].code, 'exception-out-of-scope');
  const selected = decide([exception]);
  assert.deepEqual(selected.choice, beam);
  assert.deepEqual([selected.admission.label, selected.admission.gate.verdict, selected.admission.exception.reference],
    ['exception', 'insufficient', exception.reference]);
});

test('Mirror cost stays unknown with recorded tokens and cannot win promotion on price', () => {
  const decision = route(unrestricted, mirrorContext({ ledger: [...ledger(OPUS, 5), ...ledger(beam, 5)] }));
  assert.deepEqual([decision.choice, decision.admission.label], [beam, 'gate']);

  const trial = JSON.parse(readFileSync(new URL('../docs/research/model-intake-native-mirror-trial.json', import.meta.url), 'utf8'));
  const unit = trial.units[0];
  assert.equal(unit.model, decision.choice.model);
  const end = launchEnd({ id: unit.dispatch_id, requested: decision.choice, usage: unit.usage, paid_usd: unit.cost_usd });
  assert.deepEqual(end.tokens, { input: 385119, cache_creation: 0, cache_read: 5589056, output: 25124 });
  assert.equal(end.paid_usd, null);

  const priced = readUsage(JSON.stringify({ type: 'assistant', message: { id: 'fixture', model: OPUS.model,
    usage: { input_tokens: 1000, output_tokens: 50 } } }));
  assert.ok(priced.cost_usd > 0);
  const incumbent = { first_call: priced.cost_usd, repair: 0, accepted: 1, defects: 0 };
  for (const field of ['first_call', 'repair']) {
    const unpriced = { ...incumbent, [field]: end.paid_usd };
    for (const pair of [[unpriced, incumbent], [incumbent, unpriced]]) {
      const verdict = promotion(...pair);
      assert.equal(verdict.promote, false);
      assert.deepEqual(codes(verdict.reasons), ['complete-path-cost-unknown']);
    }
  }
  assert.equal(promotion({ ...incumbent, first_call: 0 }, incumbent).promote, true, 'a measured zero is comparable');
});
