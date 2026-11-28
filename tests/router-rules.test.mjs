import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { MODELS } from '../chain/harnesses.mjs';
import { route } from '../lib/router/controller.mjs';
import { boundedPredictor } from '../lib/router/data-boundary.mjs';
import { rulesPredictor } from '../lib/router/rules.mjs';
import { validate, DECLARED as CONFIG_DECLARED } from '../plugin/lib/config.mjs';
import { DECLARED as ROUTER_DECLARED } from '../lib/router/eligibility.mjs';
import { OPUS, SOL, FABLE, LOW, request, ctx, qual } from './helpers/router-fixture.mjs';

const orbit = join(process.cwd(), 'bin', 'orbit');

test('T49: all declared fields low chooses the first eligible preference', () => {
  const matrix = {
    version: 'rules:v1',
    rows: [
      { role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: SOL.harness, model: SOL.model, effort: null }] },
    ],
  };
  const predictor = rulesPredictor(matrix, 'implement', LOW);
  const eligible = [{ harness: OPUS.harness, model: OPUS.model, effort: null }, { harness: SOL.harness, model: SOL.model, effort: null }];
  assert.deepEqual(predictor(eligible), { harness: SOL.harness, model: SOL.model, effort: null });
});

test('T49: a matrix row naming a configuration outside the eligible set is skipped, never added', () => {
  const matrix = {
    version: 'rules:v1',
    rows: [
      { role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: FABLE.harness, model: FABLE.model, effort: null }, { harness: SOL.harness, model: SOL.model, effort: null }] },
    ],
  };
  const predictor = rulesPredictor(matrix, 'implement', LOW);
  const eligible = [{ harness: OPUS.harness, model: OPUS.model, effort: null }, { harness: SOL.harness, model: SOL.model, effort: null }];
  assert.deepEqual(predictor(eligible), { harness: SOL.harness, model: SOL.model, effort: null });
});

test('T49: one field undeclared keeps the incumbent', () => {
  const declared = { ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent' };
  const matrix = { version: 'rules:v1', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: SOL.harness, model: SOL.model, effort: null }] }] };
  const predictor = rulesPredictor(matrix, 'implement', declared);
  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], predictor });
  const d = route(request({ declared }), two);
  assert.deepEqual(d.choice, { ...OPUS, effort: null });
  assert.equal(d.predictor.called, false);
});

test('T49: one field high keeps the incumbent', () => {
  const declared = { ...LOW, ambiguity: 'high' };
  const matrix = { version: 'rules:v1', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: SOL.harness, model: SOL.model, effort: null }] }, { role: 'implement', consequence: 'low', ambiguity: 'high', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: SOL.harness, model: SOL.model, effort: null }] }] };
  const predictor = rulesPredictor(matrix, 'implement', declared);
  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], predictor });
  const d = route(request({ declared }), two);
  assert.deepEqual(d.choice, { ...OPUS, effort: null });
  assert.equal(d.predictor.called, false);
});

test('T49: kind, points, text and prompt length change nothing', () => {
  const matrix = { version: 'rules:v1', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: SOL.harness, model: SOL.model, effort: null }] }] };
  const predictor = rulesPredictor(matrix, 'implement', LOW);
  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], predictor });
  const a = route(request({ declared: LOW, task: { id: 'EN-ROUTER00001', status: 'TODO', owner: 'agent', depends_on: [], kind: 'feature', points: 5 } }), two);
  const b = route(request({ declared: LOW, task: { id: 'EN-ROUTER00001', status: 'TODO', owner: 'agent', depends_on: [], kind: 'docs', points: 1 }, prompt: 'short' }), two);
  assert.deepEqual(a.choice, b.choice);
  assert.equal(a.predictor.called, true);
});

test('T49: no matching row keeps the incumbent', () => {
  const matrix = { version: 'rules:v1', rows: [{ role: 'design', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: SOL.harness, model: SOL.model, effort: null }] }] };
  const predictor = rulesPredictor(matrix, 'implement', LOW);
  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], predictor });
  const d = route(request({ declared: LOW }), two);
  assert.deepEqual(d.choice, { ...OPUS, effort: null });
  assert.equal(d.predictor.called, true);
  assert.deepEqual(d.reasons.map(r => r.code), ['trusted-incumbent']);
});

test('T49: no eligible preference keeps the incumbent', () => {
  const matrix = { version: 'rules:v1', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: FABLE.harness, model: FABLE.model, effort: null }] }] };
  const predictor = rulesPredictor(matrix, 'implement', LOW);
  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], predictor });
  const d = route(request({ declared: LOW }), two);
  assert.deepEqual(d.choice, { ...OPUS, effort: null });
  assert.equal(d.predictor.called, true);
  assert.deepEqual(d.reasons.map(r => r.code), ['trusted-incumbent']);
});

test('T49: no incumbent eligible refuses with no-incumbent', () => {
  const matrix = { version: 'rules:v1', rows: [] };
  const predictor = rulesPredictor(matrix, 'implement', LOW);
  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [], exceptions: [{ ...OPUS, roles: ['implement'], authorized_by: 'operator', reference: 'grant:1' }, { ...SOL, roles: ['implement'], authorized_by: 'operator', reference: 'grant:1' }], predictor });
  const d = route(request({ declared: LOW }), two);
  assert.equal(d.outcome, 'refused');
  assert.equal(d.choice, null);
  assert.deepEqual(d.reasons.map(r => r.code), ['no-incumbent']);
});

test('T49: with no matrix the decision is unchanged', () => {
  const two = ctx({ qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL] });
  const d = route(request({ declared: LOW }), two);
  assert.deepEqual([d.outcome, d.stage, d.choice.model, d.predictor.called], ['selected', 'choice', OPUS.model, false]);
  assert.deepEqual(d.reasons.map(r => r.code), ['trusted-incumbent']);
});

test('malformed matrix is refused by the config validator', () => {
  const minimal = { orbit: 1, name: 'demo', branches: { base: 'main', protected: ['main'] } };
  const R = (rules) => validate({ ...minimal, router: { rules } });
  // bare array
  assert.ok(R([{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'x', effort: null }] }]).length > 0);
  // matrix/rules/entries in place of rows
  assert.ok(R({ version: 'v', matrix: [] }).length > 0);
  assert.ok(R({ version: 'v', rules: [] }).length > 0);
  assert.ok(R({ version: 'v', entries: [] }).length > 0);
  // when/if/condition/match
  for (const key of ['when', 'if', 'condition', 'match']) {
    assert.ok(R({ version: 'v', rows: [{ [key]: {}, role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'x', effort: null }] }] }).length > 0, key);
  }
  // preferences and other prefer spellings
  for (const key of ['preferences', 'preferred', 'choices', 'candidates']) {
    assert.ok(R({ version: 'v', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', [key]: [{ harness: 'codex', model: 'x', effort: null }] }] }).length > 0, key);
  }
  // string preferences
  assert.ok(R({ version: 'v', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: ['codex/x'] }] }).length > 0);
  // provider/engine/id/name
  for (const key of ['provider', 'engine', 'id', 'name']) {
    assert.ok(R({ version: 'v', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ [key]: 'codex', model: 'x', effort: null }] }] }).length > 0, key);
    assert.ok(R({ version: 'v', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', [key]: 'x', effort: null }] }] }).length > 0, key);
  }
  // unknown keys
  assert.ok(R({ version: 'v', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'x', effort: null }], extra: 1 }] }).length > 0);
  assert.ok(R({ version: 'v', foo: 1, rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'x', effort: null }] }] }).length > 0);
  // missing fields / non-low
  for (const field of ['consequence', 'ambiguity', 'reversibility', 'verifiability']) {
    const row = { role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'x', effort: null }] };
    delete row[field];
    assert.ok(R({ version: 'v', rows: [row] }).length > 0, 'missing ' + field);
    const row2 = { ...row, [field]: 'high' };
    // reset field to a non-low declared value
    if (field === 'reversibility') row2[field] = 'irreversible';
    if (field === 'verifiability') row2[field] = 'none';
    assert.ok(R({ version: 'v', rows: [row2] }).length > 0, 'non-low ' + field);
  }
  assert.ok(R({ version: 'v', rows: [{ consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'x', effort: null }] }] }).length > 0); // missing role
  // not-a-matrix / missing version / rows
  assert.ok(R('not-a-matrix').length > 0);
  assert.ok(R({ rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'x', effort: null }] }] }).length > 0); // missing version
  assert.ok(R({ version: 'v' }).length > 0); // missing rows
  const valid = R({ version: 'v', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'gpt-6.1-sol', effort: null }] }] });
  assert.deepEqual(valid, []);
});

test('the DECLARED copy in plugin/lib/config.mjs matches lib/router/eligibility.mjs', () => {
  assert.deepEqual(CONFIG_DECLARED, ROUTER_DECLARED);
});

test('boundedPredictor does not leak the admission label to a service', () => {
  const { OPUS: O, FABLE: F } = { OPUS, FABLE };
  const matrix = null;
  const calls = [];
  const service = { fields: ['role', 'eligible'], predict: (input) => { calls.push(input); return F; } };
  const predictor = boundedPredictor(service, request({ declared: LOW }), {});
  const two = ctx({ qualifications: [qual(OPUS), qual(FABLE)], incumbents: [OPUS, FABLE], predictor });
  route(request({ declared: LOW }), two);
  assert.ok(calls.length > 0);
  for (const e of calls[0].eligible) assert.deepEqual(Object.keys(e), ['harness', 'model', 'effort']);
});

test('orbit plan route holds on an invalid matrix', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-route-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), main = join(root, 'main'), wt = join(root, 'wt');
  mkdirSync(home); mkdirSync(main);
  const env = hermeticEnv();
  env.HOME = home; env.XDG_CONFIG_HOME = join(home, '.config'); env.GIT_CONFIG_NOSYSTEM = '1';
  const git = (args, cwd = main) => { const r = spawnExited('git', args, { cwd, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); };
  git(['init', '-b', 'main']); hermeticGit(main, { env }); git(['config', 'user.name', 'Fixture']); git(['config', 'user.email', 'fixture@example.test']);
  git(['commit', '--allow-empty', '-m', 'fixture']);
  const config = { orbit: 1, name: 'fixture', description: 'x', branches: { base: 'main', protected: ['main'], prefixes: ['fix'] }, router: { mode: 'shadow', rules: { rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'gpt-6.1-sol', effort: null }] }] } } };
  mkdirSync(join(main, '.orbit'), { recursive: true });
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify(config, null, 2));
  git(['add', '-A']); git(['commit', '-m', 'adopt']);
  git(['worktree', 'add', '-b', 'first', wt]);
  const createInput = { writer: { provider: 'codex', session_id: 'session-one' }, reason: 'Initial explicit plan', goal: { text: 'Ship', source: { kind: 'task', ref: 'T-FIXTURE' } }, bindings: [{ kind: 'task', id: 'T-FIXTURE' }], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] };
  writeFileSync(join(wt, 'create.json'), JSON.stringify(createInput));
  const create = spawnExited(orbit, ['plan', 'create', '--expected-revision', '0', '--input', './create.json', '--json'], { cwd: wt, env, encoding: 'utf8' });
  assert.equal(create.status, 0, create.stderr);
  const plan = JSON.parse(create.stdout).plan;
  const OPUS = { harness: 'claude', model: 'claude-opus-5-5[1m]' };
  const SOL = { harness: 'codex', model: 'gpt-6.1-sol' };
  const qual = (config, over = {}) => ({ id: `q-${config.model}`, ...config, effort: null, roles: ['implement'], consequence: 'high', tools: ['shell'], permissions: ['write'], policy_version: 'p1', ...over });
  const input = {
    request: { task: { id: 'T-FIXTURE', status: 'TODO', owner: 'agent', depends_on: [] }, boundary: 'manual', caller: { authorized: true, session: 'session-a' }, role: 'implement', declared: { consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent' }, requires: { tools: ['shell'], permissions: ['write'] } },
    ctx: { rows: {}, holds: [], roster: MODELS, qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], exceptions: [], ledger: [], availability: { claude: 'available', codex: 'available' }, now: Date.parse('2026-11-03T00:00:00Z') },
    writer: { provider: 'codex', session_id: 'session-one' },
    refs: { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1', scope: 'fixture acceptance' },
    fallbacks: [],
    reason: 'dispatch applies the stage assignment',
  };
  writeFileSync(join(wt, 'route-input.json'), JSON.stringify(input));
  const r = spawnExited(orbit, ['plan', 'route', '--plan', plan.plan_id, '--step', 'build', '--binding', 'task:T-FIXTURE', '--input', './route-input.json', '--json'], { cwd: wt, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.outcome, 'held');
  assert.ok(out.reasons.some(x => x.code === 'invalid-config'));
});

test('orbit plan route as a child process over a scratch project with a matrix', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-route-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), main = join(root, 'main'), wt = join(root, 'wt');
  mkdirSync(home); mkdirSync(main);
  const env = hermeticEnv();
  env.HOME = home; env.XDG_CONFIG_HOME = join(home, '.config'); env.GIT_CONFIG_NOSYSTEM = '1';
  const git = (args, cwd = main) => {
    const r = spawnExited('git', args, { cwd, env, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
  };
  git(['init', '-b', 'main']); hermeticGit(main, { env }); git(['config', 'user.name', 'Fixture']); git(['config', 'user.email', 'fixture@example.test']);
  git(['commit', '--allow-empty', '-m', 'fixture']);
  const config = { orbit: 1, name: 'fixture', description: 'x', branches: { base: 'main', protected: ['main'], prefixes: ['fix'] }, router: { mode: 'shadow', rules: { version: 'rules:v1', rows: [{ role: 'implement', consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent', prefer: [{ harness: 'codex', model: 'gpt-6.1-sol', effort: null }] }] } } };
  mkdirSync(join(main, '.orbit'), { recursive: true });
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify(config, null, 2));
  git(['add', '-A']); git(['commit', '-m', 'adopt']);
  git(['worktree', 'add', '-b', 'first', wt]);
  // create plan
  const createInput = { writer: { provider: 'codex', session_id: 'session-one' }, reason: 'Initial explicit plan', goal: { text: 'Ship', source: { kind: 'task', ref: 'T-FIXTURE' } }, bindings: [{ kind: 'task', id: 'T-FIXTURE' }], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }] };
  writeFileSync(join(wt, 'create.json'), JSON.stringify(createInput));
  const create = spawnExited(orbit, ['plan', 'create', '--expected-revision', '0', '--input', './create.json', '--json'], { cwd: wt, env, encoding: 'utf8' });
  assert.equal(create.status, 0, create.stderr);
  const plan = JSON.parse(create.stdout).plan;
  // route input
  const OPUS = { harness: 'claude', model: 'claude-opus-5-5[1m]' };
  const SOL = { harness: 'codex', model: 'gpt-6.1-sol' };
  const qual = (config, over = {}) => ({ id: `q-${config.model}`, ...config, effort: null, roles: ['implement'], consequence: 'high', tools: ['shell'], permissions: ['write'], policy_version: 'p1', ...over });
  const input = {
    request: { task: { id: 'T-FIXTURE', status: 'TODO', owner: 'agent', depends_on: [] }, boundary: 'manual', caller: { authorized: true, session: 'session-a' }, role: 'implement', declared: { consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent' }, requires: { tools: ['shell'], permissions: ['write'] } },
    ctx: { rows: {}, holds: [], roster: MODELS, qualifications: [qual(OPUS), qual(SOL)], incumbents: [OPUS, SOL], exceptions: [], ledger: [], availability: { claude: 'available', codex: 'available' }, now: Date.parse('2026-11-03T00:00:00Z') },
    writer: { provider: 'codex', session_id: 'session-one' },
    refs: { acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1', scope: 'fixture acceptance' },
    fallbacks: [],
    reason: 'dispatch applies the stage assignment',
  };
  writeFileSync(join(wt, 'route-input.json'), JSON.stringify(input));
  const r = spawnExited(orbit, ['plan', 'route', '--plan', plan.plan_id, '--step', 'build', '--binding', 'task:T-FIXTURE', '--input', './route-input.json', '--json'], { cwd: wt, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.outcome, 'selected');
  assert.deepEqual(out.decision.choice, { harness: 'codex', model: 'gpt-6.1-sol', effort: null });
  // policy_ref recorded
  const found = spawnExited('find', [join(home, '.local', 'state', 'orbit', 'plans'), '-name', 'record.json'], { env, encoding: 'utf8' });
  const recFile = found.stdout.trim().split('\n').pop();
  const rec = JSON.parse(readFileSync(recFile, 'utf8'));
  const assignment = rec.revisions.at(-1).extensions.routing.assignments[0];
  assert.equal(assignment.policy_ref, 'rules:v1');
});
