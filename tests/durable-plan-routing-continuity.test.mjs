// EN-MVZ2GQPWX1P7 AC2/AC3: a durable plan's stage assignments carried through dispatch (lib/durable-plan-dispatch.mjs,
// `orbit plan route`, headless dispatch). Real plans in a scratch repository and temporary HOME; only the harness is
// stubbed. Reuse never consults the predictor; a revision touches one stage and keeps history; nothing is inherited
// without an explicit binding; stale writers record nothing; a stored decision never routes past the router mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readPlan, writePlan } from '../lib/durable-plan-store.mjs';
import { stageRoute } from '../lib/durable-plan-dispatch.mjs';
import { stageHistory } from '../lib/router/assignments.mjs';
import { siteRoute } from '../lib/router/launch-site.mjs';
import { launch, providerArgs } from '../ops/dispatch_headless.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { fixture, actor } from './helpers/durable-plan-fixture.mjs';
import { OPUS, FABLE, SOL, request, ctx, qual, unreachable, scoring, codes } from './helpers/router-fixture.mjs';
import { MODELS } from '../chain/harnesses.mjs';

const INITIATIVE = { kind: 'initiative', id: 'EN-INITIATIVE1' };
const PASS = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map((g) => [g, { verdict: 'pass', expires_at: '2099-01-01T00:00:00Z' }]));
const refs = { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1', scope: 'initiative acceptance' };
const both = (over = {}) => ctx({ qualifications: [qual(OPUS), qual(FABLE), qual(SOL)], incumbents: [OPUS, FABLE, SOL], ...over });
const lock = (config) => [{ by: 'operator', harness: config.harness, model: config.model }];

/** An initiative plan with two stages, each locked by the operator to a different configuration. */
function initiative(t) {
  const f = fixture(t), at = { cwd: f.worktree, home: f.home };
  writePlan('create', {
    writer: actor, reason: 'initiative plan', goal: { text: 'Deliver the initiative', source: { kind: 'task', ref: INITIATIVE.id } },
    bindings: [INITIATIVE], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }, { id: 'verify', text: 'Verify', status: 'pending', depends_on: ['build'] }],
  }, { ...at, expectedRevision: 0 });
  const route = (stepId, over = {}) => stageRoute({ ...at, stepId, scope: INITIATIVE, request: request(), ctx: both({ predictor: unreachable }), refs, writer: actor, ...over });
  assert.equal(route('build', { request: request({ locks: lock(FABLE) }) }).operation, 'select');
  assert.equal(route('verify', { request: request({ locks: lock(OPUS) }) }).operation, 'select');
  const read = () => readPlan(at).plan;
  return { f, at, route, read };
}
const choiceOf = (r) => `${r.decision.choice?.harness}/${r.decision.choice?.model}`;

test('AC2: two new task dispatches under the initiative reuse each stage\'s own assignment without asking the predictor', (t) => {
  const s = initiative(t);
  const before = s.read();
  for (const dispatch of ['T-FIRST', 'T-SECOND']) {
    const build = s.route('build', { reason: `dispatch ${dispatch}` }), verify = s.route('verify');
    assert.deepEqual([build.outcome, build.operation, choiceOf(build)], ['reused', 'revalidate', `claude/${FABLE.model}`], dispatch);
    assert.deepEqual([verify.outcome, choiceOf(verify)], ['reused', `claude/${OPUS.model}`], dispatch);
    assert.equal(build.decision.outcome, 'reused');
    assert.deepEqual(build.decision.plan, { plan_id: before.plan_id, worktree: before.identity.worktree, step_id: 'build', decision_revision: 1, binding: INITIATIVE, writer: actor });
  }
  assert.equal(s.read().revision, before.revision, 'reuse writes nothing');
});

test('AC2: an explicit binding inherits; unrelated work and an unbound initiative do not', (t) => {
  const s = initiative(t);
  // A new, unrelated initiative has its own plan (another worktree): it inherits nothing and decides for itself.
  const other = { kind: 'initiative', id: 'EN-OTHER00001' }, elsewhere = { cwd: s.f.other, home: s.f.home };
  writePlan('create', { writer: actor, reason: 'unrelated initiative', goal: { text: 'Other work', source: { kind: 'task', ref: other.id } }, bindings: [other], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] }, { ...elsewhere, expectedRevision: 0 });
  let consulted = false;
  const fresh = s.route('build', { ...elsewhere, scope: other, ctx: both({ predictor: (c) => { consulted = true; return scoring({ [SOL.model]: 3 })(c); } }) });
  assert.equal(fresh.operation, 'select');
  assert.equal(consulted, true, 'unrelated work decides for itself');
  assert.equal(choiceOf(fresh), `codex/${SOL.model}`);
  // The initiative still reuses its own choice: the unrelated decision is not shared back.
  assert.equal(choiceOf(s.route('build')), `claude/${FABLE.model}`);
  // The initiative's binding named from the other plan is not one that plan carries: nothing crosses over.
  assert.deepEqual(codes(s.route('build', { ...elsewhere }).reasons), ['scope-unbound']);
  const unbound = s.route('build', { scope: { kind: 'initiative', id: 'EN-NOTBOUND01' } });
  assert.deepEqual([unbound.outcome, codes(unbound.reasons)], ['held', ['scope-unbound']]);
});

test('AC2: clear and resume reread the plan from disk and reuse the recorded revision', (t) => {
  const s = initiative(t);
  const input = join(s.f.root, 'route.json'), out = join(s.f.root, 'decision.json');
  writeFileSync(input, JSON.stringify({ writer: actor, request: request(), ctx: { ...both(), rows: {} }, refs }));
  for (const session of ['after-clear', 'after-resume']) {
    const r = s.f.cli(['route', '--step', 'verify', '--binding', `${INITIATIVE.kind}:${INITIATIVE.id}`, '--input', input, '--out', out, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const result = JSON.parse(r.stdout);
    assert.deepEqual([result.outcome, result.operation], ['reused', 'revalidate'], session);
    const decision = JSON.parse(readFileSync(out, 'utf8'));
    assert.deepEqual([decision.choice.model, decision.plan.decision_revision], [OPUS.model, 1], session);
  }
});

test('AC3: new facts revise one stage, an operator override revises with provenance, and history is kept', (t) => {
  const s = initiative(t);
  const plan = s.read();
  writePlan('update', { writer: actor, reason: 'requirements changed', steps: [{ id: 'build', text: 'Build', status: 'in_progress', requirements_ref: 'requirements:v2' }, { id: 'verify', text: 'Verify', status: 'pending', depends_on: ['build'] }] },
    { ...s.at, planId: plan.plan_id, expectedRevision: plan.revision });
  const revised = s.route('build', { ctx: both({ predictor: scoring({ [OPUS.model]: 2 }) }) });
  assert.deepEqual([revised.state, revised.operation], ['needs_revision', 'revise']);
  assert.equal(revised.decision.plan.decision_revision, 2);
  assert.deepEqual(stageHistory(s.read(), 'build', INITIATIVE).map((a) => a.decision_revision), [1, 2], 'the earlier decision stays');
  assert.deepEqual(stageHistory(s.read(), 'verify', INITIATIVE).map((a) => a.decision_revision), [1], 'the unaffected stage is untouched');
  const override = s.route('verify', { request: request({ locks: lock(SOL) }) });
  assert.equal(override.operation, 'revise');
  const latest = stageHistory(s.read(), 'verify', INITIATIVE).at(-1);
  assert.deepEqual([latest.requested.model, latest.operator_lock, latest.provenance.kind], [SOL.model, true, 'operator']);
});

// BF-MX88YPWDYZNB: dispatch with --provider codex asks for --harness codex, a harness-only operator lock with the roster
// narrowed to codex. It used to revalidate the recorded claude assignment against codex alone and hold with
// binding-invalid and no-authorized-fallback; it now revises that one stage, and the next pinned dispatch reuses it.
test('BF-MX88YPWDYZNB: --harness codex revises a stage recorded on claude, then reuses the codex assignment', (t) => {
  const s = initiative(t);
  const codex = (over = {}) => both({ roster: MODELS.filter((m) => m.harness === 'codex'), qualifications: [qual(SOL), qual(SOL, { effort: 'high' })], ...over });
  const pinned = request({ locks: [{ by: 'operator', harness: 'codex' }] });
  const revised = s.route('build', { request: pinned, ctx: codex({ predictor: (configs) => configs.find((c) => c.effort === 'high') }) });
  assert.deepEqual([revised.outcome, revised.operation], ['selected', 'revise'], JSON.stringify(revised.reasons));
  assert.ok(!codes(revised.reasons).includes('binding-invalid'));
  const latest = stageHistory(s.read(), 'build', INITIATIVE).at(-1);
  assert.deepEqual([latest.requested, latest.mode, latest.operator_lock, latest.provenance.kind],
    [{ provider: 'codex', model: SOL.model, effort: 'high' }, 'override', true, 'operator']);
  assert.deepEqual(stageHistory(s.read(), 'verify', INITIATIVE).map((a) => a.requested.provider), ['claude'], 'the other stage is untouched');

  const revision = s.read().revision;
  const again = s.route('build', { request: pinned, ctx: codex({ predictor: unreachable }) });   // a call would refuse, not reuse
  assert.deepEqual([again.outcome, again.operation, choiceOf(again)], ['reused', 'revalidate', `codex/${SOL.model}`]);
  assert.equal(s.read().revision, revision, 'a routine pinned continuation writes no revision');

  // Without the pin, a recorded assignment no longer eligible still holds.
  const unpinned = s.route('verify', { ctx: codex({ predictor: unreachable }) });
  assert.deepEqual([unpinned.outcome, codes(unpinned.reasons)], ['held', ['binding-invalid', 'no-authorized-fallback']]);
});

test('AC2: an unavailable selection holds, or runs an already-authorized fallback without changing the recorded intent', (t) => {
  const s = initiative(t);
  const down = both({ predictor: unreachable, availability: { claude: 'unavailable', codex: 'available' } });
  const held = s.route('build', { ctx: down });
  assert.equal(held.outcome, 'held');
  assert.equal(held.decision.choice, null, 'a held stage launches nothing');
  const fallbacks = [{ step_id: 'build', requested: { provider: 'codex', model: SOL.model, effort: null }, authorized_by: 'operator', reference: 'grant:fallback-1' }];
  const fell = s.route('build', { ctx: down, fallbacks });
  assert.deepEqual([fell.outcome, fell.decision.outcome, choiceOf(fell)], ['fallback', 'reused', `codex/${SOL.model}`]);
  assert.equal(stageHistory(s.read(), 'build', INITIATIVE).at(-1).requested.model, FABLE.model, 'the fallback is not the new intent');
});

test('AC3: concurrent dispatches cannot silently reset an assignment, and a retired plan withholds every stage', async (t) => {
  const f = fixture(t), at = { cwd: f.worktree, home: f.home };
  writePlan('create', { writer: actor, reason: 'plan', goal: { text: 'Goal', source: { kind: 'task', ref: INITIATIVE.id } }, bindings: [INITIATIVE], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] }, { ...at, expectedRevision: 0 });
  const input = join(f.root, 'route.json');
  writeFileSync(input, JSON.stringify({ writer: actor, request: request({ locks: lock(FABLE) }), ctx: { ...both(), rows: {} }, refs }));
  const args = ['route', '--step', 'build', '--binding', `${INITIATIVE.kind}:${INITIATIVE.id}`, '--input', input, '--json'];
  const runs = await Promise.all([f.concurrent(args, {}), f.concurrent(args, {})]);
  for (const r of runs) assert.ok([0, 3].includes(r.status), r.stderr);
  const history = stageHistory(readPlan(at).plan, 'build', INITIATIVE);
  assert.ok(history.length >= 1 && history.every((a) => a.requested.model === FABLE.model), 'every recorded decision is the one asked for; none was reset');
  const plan = readPlan(at).plan;
  writePlan('retire', { writer: actor, reason: 'done' }, { ...at, planId: plan.plan_id, expectedRevision: plan.revision });
  const retired = stageRoute({ ...at, planId: plan.plan_id, stepId: 'build', scope: INITIATIVE, request: request(), ctx: both({ predictor: unreachable }), refs, writer: actor });
  assert.deepEqual([retired.outcome, codes(retired.reasons)], ['held', ['stage-invalidated']]);
});

test('AC2: a stored decision never routes past the router mode, and headless dispatch applies it with a separate receipt', async (t) => {
  const track = ownedProcesses(t, '', { remove: () => {} });
  const s = initiative(t);
  const decision = s.route('build').decision;
  // Restoring a decision renews nothing: fixed ignores it and automatic without gate evidence runs fixed.
  const fixed = { harness: 'claude', model: null, effort: null };
  assert.equal(siteRoute({ config: {}, fixed, decision, gates: PASS }).routed, false);
  assert.equal(siteRoute({ config: { router: { mode: 'automatic' } }, fixed, decision, gates: {} }).routed, false);
  // Headless dispatch into a worktree whose project routes automatically, with a stub harness on PATH.
  const config = join(s.f.main, '.orbit', 'config.json');
  writeFileSync(config, JSON.stringify({ ...JSON.parse(readFileSync(config, 'utf8')), router: { mode: 'automatic' } }));
  const bin = join(s.f.root, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 0\n'); chmodSync(join(bin, 'claude'), 0o755);
  // Reap the monitor before the fixture's HOME is removed: freeze publication may still be writing it.
  const state = join(mkdtempSync(join(tmpdir(), 'orbit-dispatch-')), 'dispatch');
  t.after(() => rmSync(dirname(state), { recursive: true, force: true, maxRetries: 5 }));
  const r = launch({ task: 'T-FIRST', provider: 'claude', dir: s.f.other, brief: 'brief', decision, gates: PASS, root: state, say: () => {},
    env: { ...s.f.env, PATH: `${bin}:${process.env.PATH}` } }); // path-allow: the monitor starts the stub harness on this PATH
  track(r.pid);
  const run = JSON.parse(readFileSync(join(r.log, 'run.json'), 'utf8'));
  assert.deepEqual(run.route.assignment, { model: FABLE.model, effort: null });
  const argv = providerArgs('claude', { brief: 'brief', runDir: r.log, route: run.route, session: run.session });
  assert.equal(argv[argv.indexOf('--model') + 1], FABLE.model, 'the launch argument is the stage\'s model');
  assert.match(argv[argv.indexOf('--settings') + 1], /"onFailure":"block"/);
  const exit = join(r.log, 'exit.json');
  for (const end = Date.now() + 30_000; !existsSync(exit) && Date.now() < end;) await sleep(50);
  assert.ok(existsSync(exit), 'the monitor published completion');
  const receipts = s.read().extensions.routing.receipts;
  assert.equal(receipts.length, 1);
  assert.deepEqual([receipts[0].attempt_id, receipts[0].dispatch_key, receipts[0].decision_revision, receipts[0].observation, receipts[0].actual], [r.id, 'T-FIRST', 1, 'unknown', null],
    'the harness produced no observation');
  assert.equal(stageHistory(s.read(), 'build', INITIATIVE).at(-1).requested.model, FABLE.model, 'requested intent is unchanged');
});
