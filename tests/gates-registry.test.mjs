// The gate registry and decide() (T-MW4MLK980RH3, docs/GATES.md). One named test per rule over hand-built states in the
// shapes a caller passes; the ledger assertions read the file a later reader (Einstein, an audit replay) reads, under a
// temporary HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GATE_IDS, GATE_MODES, validate } from '../plugin/lib/config.mjs';
import { decide, decisionsFile, gateMode } from '../lib/gates/decide.mjs';
import { GATES, evaluate, inputsHash, repeatRate } from '../lib/gates/registry.mjs';

function tempEnv(t) {
  const HOME = mkdtempSync(join(tmpdir(), 'orbit-gates-registry-'));
  t.after(() => rmSync(HOME, { recursive: true, force: true }));
  return { HOME };
}
const rows = (env) => readFileSync(decisionsFile(env), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
const answer = (gate, state) => { const { verdict, layer, rule } = evaluate(gate, state); return { verdict, layer, rule }; };
const byRule = (verdict, rule) => ({ verdict, layer: 'rule', rule });

test('every gate has 2-5 described options, a canonical order over them, rules naming them, a null model, a fallback and a truth source', () => {
  assert.deepEqual(Object.keys(GATES).sort(), ['ci-failure-class', 'macos-only-class', 'needs-socrates', 'risk-tier', 'stuck-worker']);
  for (const [id, gate] of Object.entries(GATES)) {
    const names = Object.keys(gate.options);
    assert.ok(names.length >= 2 && names.length <= 5, `${id}: ${names.length} options`);
    for (const name of names) assert.ok(gate.options[name].length > 0, `${id}.${name} has no description`);
    assert.deepEqual([...gate.canonical_order].sort(), [...names].sort(), id);
    assert.ok(gate.rules.length > 0, id);
    for (const rule of gate.rules) {
      assert.ok(names.includes(rule.verdict), `${id}/${rule.id}`);
      assert.equal(typeof rule.when, 'function', `${id}/${rule.id}`);
      assert.ok(rule.says.length > 0, `${id}/${rule.id}`);
    }
    assert.equal(gate.model, null, id);
    assert.ok(['deterministic', 'socrates', 'operator'].includes(gate.fallback.kind), id);
    assert.ok(names.includes(gate.fallback.verdict), id);
    assert.ok(gate.truth_source.length > 0, id);
  }
});

test('the config names the same gates as the registry', () => {
  assert.deepEqual([...GATE_IDS].sort(), Object.keys(GATES).sort());
});

test('ci-failure-class: every failing test on the quarantine list is a flake', () => {
  assert.deepEqual(answer('ci-failure-class', { failing_tests: ['a'], quarantined_tests: ['a', 'b'] }), byRule('flake', 'all-quarantined'));
});

test('ci-failure-class: every failing test failing on the tip too is pre-existing', () => {
  assert.deepEqual(answer('ci-failure-class', { failing_tests: ['a', 'b'], tip_failing_tests: ['a', 'b'] }), byRule('pre-existing', 'all-fail-on-tip'));
});

test('ci-failure-class: a runner-acquire error is infrastructure, ahead of any test rule', () => {
  assert.deepEqual(answer('ci-failure-class', { runner_acquire_error: true, failing_tests: ['a'], quarantined_tests: ['a'] }), byRule('infrastructure', 'runner-acquire-error'));
});

test('ci-failure-class: a failing test this diff adds is a regression', () => {
  assert.deepEqual(answer('ci-failure-class', { failing_tests: ['q', 'new'], quarantined_tests: ['q'], added_tests: ['new'] }), byRule('regression', 'new-test-fails'));
});

test('ci-failure-class: a failure a rule covers only in part abstains to the operator, never reading as a flake', () => {
  const partial = { failing_tests: ['q', 'real'], quarantined_tests: ['q'], tip_failing_tests: ['q'] };
  const { verdict, q, layer, abstained } = evaluate('ci-failure-class', partial);
  assert.deepEqual({ verdict, q, layer, abstained }, { verdict: 'abstain', q: null, layer: 'fallback', abstained: true });
  assert.equal(GATES['ci-failure-class'].fallback.kind, 'operator');
});

test('ci-failure-class: no failing tests at all match no rule, however full the lists', () => {
  assert.equal(evaluate('ci-failure-class', { failing_tests: [], quarantined_tests: ['a'], tip_failing_tests: ['a'] }).verdict, 'abstain');
});

test('macos-only-class: every failing test in the Darwin timing quarantine is a timing flake; another failure abstains', () => {
  assert.deepEqual(answer('macos-only-class', { failing_tests: ['a'], darwin_quarantined_tests: ['a'] }), byRule('timing-flake', 'all-timing-quarantined'));
  assert.equal(evaluate('macos-only-class', { failing_tests: ['a', 'b'], darwin_quarantined_tests: ['a'] }).verdict, 'abstain');
});

test('risk-tier: an irreversible route is high whatever the diff', () => {
  assert.deepEqual(answer('risk-tier', { route_class: 'irreversible', lines_changed: 1 }), byRule('high', 'irreversible-route'));
});

test('risk-tier: a touched hub file is high', () => {
  assert.deepEqual(answer('risk-tier', { paths: ['bin/orbit'], hub_files: ['bin/orbit'], lines_changed: 1 }), byRule('high', 'touches-hub-file'));
});

test('risk-tier: two red rounds are high', () => {
  assert.deepEqual(answer('risk-tier', { prior_red_rounds: 2, lines_changed: 1 }), byRule('high', 'two-red-rounds'));
});

test('risk-tier: the diff bands split at 100 and 500 lines', () => {
  assert.deepEqual(answer('risk-tier', { lines_changed: 100 }), byRule('low', 'small-diff'));
  assert.deepEqual(answer('risk-tier', { lines_changed: 101 }), byRule('medium', 'middling-diff-or-one-red-round'));
  assert.deepEqual(answer('risk-tier', { lines_changed: 500 }), byRule('medium', 'middling-diff-or-one-red-round'));
  assert.deepEqual(answer('risk-tier', { lines_changed: 501 }), byRule('high', 'large-diff'));
});

test('risk-tier: one red round lifts a small diff to medium', () => {
  assert.deepEqual(answer('risk-tier', { lines_changed: 5, prior_red_rounds: 1 }), byRule('medium', 'middling-diff-or-one-red-round'));
});

test('risk-tier: with no diff size the gate answers high, its deterministic fallback, and does not abstain', () => {
  const { verdict, layer, abstained } = evaluate('risk-tier', {});
  assert.deepEqual({ verdict, layer, abstained }, { verdict: 'high', layer: 'fallback', abstained: false });
});

test('needs-socrates: the detector\'s additive verdict suppresses Socrates, its changes-pinned does not', () => {
  assert.deepEqual(answer('needs-socrates', { append_detector: 'additive' }), byRule('additive-only', 'detector-additive'));
  assert.deepEqual(answer('needs-socrates', { append_detector: 'changes-pinned' }), byRule('changes-pinned', 'detector-changes-pinned'));
});

test('needs-socrates: an unknown or absent detector verdict abstains to Socrates', () => {
  for (const state of [{ append_detector: 'unknown' }, {}]) {
    const { verdict, layer, abstained } = evaluate('needs-socrates', state);
    assert.deepEqual({ verdict, layer, abstained }, { verdict: 'abstain', layer: 'fallback', abstained: true });
  }
  assert.equal(GATES['needs-socrates'].fallback.kind, 'socrates');
});

test('stuck-worker: an RRR of 0.5 over 3 or more cause entries reroutes the family, ahead of the attempts rule', () => {
  assert.equal(repeatRate(['first', 'fix round', 'fix round', 'fix round']), 0.5);
  assert.deepEqual(answer('stuck-worker', { causes: ['first', 'fix round', 'fix round', 'fix round'], attempts: 2 }), byRule('reroute-family', 'causes-repeat'));
});

test('stuck-worker: the RRR rule needs 3 entries and 0.5', () => {
  assert.deepEqual(answer('stuck-worker', { causes: ['fix round', 'fix round'], attempts: 1 }), byRule('retry-same', 'attempts-left'));
  assert.deepEqual(answer('stuck-worker', { causes: ['first', 'fix round', 'fix round'], attempts: 1 }), byRule('retry-same', 'attempts-left'));
});

test('stuck-worker: two attempts go to the operator', () => {
  assert.deepEqual(answer('stuck-worker', { causes: ['first'], attempts: 2 }), byRule('route-operator', 'two-attempts'));
});

test('stuck-worker: with no attempt count the gate abstains to the operator rather than retrying', () => {
  const { verdict, layer, abstained } = evaluate('stuck-worker', { causes: 'not a list' });
  assert.deepEqual({ verdict, layer, abstained }, { verdict: 'route-operator', layer: 'fallback', abstained: true });
});

test('a state that is not an object reaches each gate\'s fallback; an unknown gate throws', () => {
  for (const [id, gate] of Object.entries(GATES)) {
    for (const state of [null, undefined, 'text', 3, ['a']]) {
      const { verdict, layer } = evaluate(id, state);
      assert.deepEqual({ verdict, layer }, { verdict: gate.fallback.verdict, layer: 'fallback' }, id);
    }
  }
  assert.throws(() => evaluate('no-such-gate', {}), /unknown gate: no-such-gate/);
  assert.throws(() => evaluate('constructor', {}), /unknown gate: constructor/);
});

test('decide returns the verdict and appends one row per decision, with the ledger\'s fields', (t) => {
  const env = tempEnv(t);
  const state = { failing_tests: ['a'], quarantined_tests: ['a'] };
  const now = new Date('2026-11-08T00:00:00.000Z');
  const first = decide('ci-failure-class', state, { env, now });
  assert.deepEqual(first, {
    verdict: 'flake', q: 1, layer: 'rule', rule: 'all-quarantined', policy_version: GATES['ci-failure-class'].policy_version,
    canonical_order: GATES['ci-failure-class'].canonical_order, abstained: false, mode: 'audit', ledger_error: null,
  });
  decide('needs-socrates', { append_detector: 'unknown' }, { env, now });
  assert.ok(decisionsFile(env).endsWith(join('.config', 'orbit', 'gates', 'decisions.jsonl')));
  assert.deepEqual(rows(env), [
    { at: now.toISOString(), gate: 'ci-failure-class', mode: 'audit', layer: 'rule', rule: 'all-quarantined', verdict: 'flake', q: 1, abstained: false, policy_version: GATES['ci-failure-class'].policy_version, inputs_hash: inputsHash(state) },
    { at: now.toISOString(), gate: 'needs-socrates', mode: 'audit', layer: 'fallback', rule: null, verdict: 'abstain', q: null, abstained: true, policy_version: GATES['needs-socrates'].policy_version, inputs_hash: inputsHash({ append_detector: 'unknown' }) },
  ]);
});

test('the ledger holds a hash of the state, not the state; the hash ignores key order and sees a changed value', (t) => {
  const env = tempEnv(t);
  decide('risk-tier', { paths: ['secret/path.mjs'], lines_changed: 5 }, { env });
  assert.doesNotMatch(readFileSync(decisionsFile(env), 'utf8'), /secret/);
  assert.equal(inputsHash({ a: 1, b: { c: 2, d: 3 } }), inputsHash({ b: { d: 3, c: 2 }, a: 1 }));
  assert.notEqual(inputsHash({ a: 1 }), inputsHash({ a: 2 }));
});

test('a truth the caller already holds is in the row; without one the row has no truth field', (t) => {
  const env = tempEnv(t);
  decide('stuck-worker', { attempts: 1 }, { env, truth: 'retry-same' });
  decide('stuck-worker', { attempts: 1 }, { env });
  const [known, later] = rows(env);
  assert.equal(known.truth, 'retry-same');
  assert.equal(Object.hasOwn(later, 'truth'), false);
});

test('audit is the default for a project with no modes, and in audit the ledger row is all decide leaves behind', (t) => {
  const env = tempEnv(t);
  for (const project of [null, {}, { gates: null }, { gates: { backends: {} } }, { gates: { modes: { 'risk-tier': 'enforce' } } }]) {
    assert.equal(gateMode(project, 'ci-failure-class'), 'audit');
  }
  assert.equal(decide('ci-failure-class', { runner_acquire_error: true }, { env }).mode, 'audit');
  const written = [];
  const walk = (dir) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else written.push(path); } };
  walk(env.HOME);
  assert.deepEqual(written, [decisionsFile(env)]);
});

test('a mode of enforce in config reaches the caller and the row, for that gate alone', (t) => {
  const env = tempEnv(t);
  const project = { gates: { modes: { 'ci-failure-class': 'enforce' } } };
  assert.equal(decide('ci-failure-class', { runner_acquire_error: true }, { project, env }).mode, 'enforce');
  assert.equal(decide('risk-tier', { lines_changed: 1 }, { project, env }).mode, 'audit');
  assert.deepEqual(rows(env).map((row) => row.mode), ['enforce', 'audit']);
});

test('a ledger that cannot be written leaves the verdict and reports the fault', (t) => {
  const env = tempEnv(t);
  mkdirSync(join(env.HOME, '.config', 'orbit'), { recursive: true });
  writeFileSync(join(env.HOME, '.config', 'orbit', 'gates'), 'a file where the ledger folder belongs');
  const decision = decide('ci-failure-class', { runner_acquire_error: true }, { env });
  assert.equal(decision.verdict, 'infrastructure');
  assert.match(decision.ledger_error, /EEXIST|ENOTDIR/);
  assert.equal(existsSync(decisionsFile(env)), false);
});

test('an unknown gate writes no row', (t) => {
  const env = tempEnv(t);
  assert.throws(() => decide('no-such-gate', {}, { env }), /unknown gate/);
  assert.equal(existsSync(decisionsFile(env)), false);
});

test('config: gates.modes takes a known gate and a known mode, and refuses the rest', () => {
  const base = { orbit: 1, name: 'fixture' };
  const problems = (gates) => validate({ ...base, gates }).map((problem) => (typeof problem === 'string' ? problem : problem.message)).filter((message) => message.startsWith('gates'));
  assert.deepEqual(GATE_MODES, ['audit', 'enforce']);
  assert.deepEqual(problems({ modes: { 'ci-failure-class': 'audit', 'risk-tier': 'enforce' } }), []);
  assert.deepEqual(problems({ modes: { 'risk-tier': 'on' } }), ['gates.modes.risk-tier: one of audit, enforce']);
  assert.deepEqual(problems({ modes: 'audit' }), ['gates.modes: an object: { <gate>: audit | enforce }']);
  assert.equal(problems({ modes: { 'no-such-gate': 'audit' } }).length, 1);
  assert.match(problems({ modes: { 'no-such-gate': 'audit' } })[0], /^gates\.modes\.no-such-gate: unknown/);
});
