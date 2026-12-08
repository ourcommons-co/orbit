import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from './helpers/child-status.mjs';
import {
  BARRIER_FILES, checkScopeEscape, checkWellScoped, effectiveConsequence, globsOverlap, matchesGlob, touchesBarrier,
} from '../lib/task-readiness.mjs';
import { evaluateTripwires, quarantineClosure } from '../lib/tripwires.mjs';
import { specErrors } from '../ops/task-spec.mjs';
import { TEMPLATES } from '../ops/templates.mjs';
import { providerArgs } from '../ops/dispatch_headless.mjs';
import { classify } from '../ops/drain.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

const baseTask = (extra = {}) => ({
  id: 'T-SCOPE0000001', title: 'Well-scoped task', status: 'TODO', owner: 'agent', kind: 'feature', points: 2,
  created: '2026-11-28',
  acceptance_criteria: [{ id: 'AC1', text: 'works', check: { command: 'node --test tests/admission.test.mjs', expected_exit: 0, timeout_s: 30 } }],
  spec: {
    inputs: [{ kind: 'path', ref: 'lib/admission.mjs' }],
    outputs: [{ kind: 'path', ref: 'lib/admission.mjs', ac: ['AC1'] }],
    effects: { writes: ['lib/admission.mjs', 'tests/admission.test.mjs'] },
    capabilities: { required: ['node-tests'] },
    consequence: 'low',
    complexity: 'small',
    autonomy: 'bounded-adapt',
    constraints: ['do not alter external CLI flags'],
    verified_at: '2026-11-28',
  },
  ...extra,
});

test('all 8 zero-LLM well-scoped predicates pass on a clean task and reject each violation', () => {
  const ok = checkWellScoped(baseTask(), { exists: () => true, now: Date.parse('2026-11-29T00:00:00Z'), enforceFreshness: true });
  assert.equal(ok.ok, true, JSON.stringify(ok.reasons));
  assert.equal(ok.consequence.consequence, 'low');

  // 1. Size & write-set cap
  const big = checkWellScoped(baseTask({ points: 5 }));
  assert.ok(big.reasons.some((r) => r.code === 'oversized_points'));
  const tooMany = checkWellScoped(baseTask({ spec: { ...baseTask().spec, effects: { writes: Array.from({ length: 13 }, (_, i) => `lib/f${i}.mjs`) } } }));
  assert.ok(tooMany.reasons.some((r) => r.code === 'writes_cap'));
  const wildcard = checkWellScoped(baseTask({ spec: { ...baseTask().spec, effects: { writes: ['**'] } } }));
  assert.ok(wildcard.reasons.some((r) => r.code === 'writes_too_broad'));

  // 2. Write-set disjointness + BARRIER_FILES serialization
  assert.equal(globsOverlap('lib/router/**', 'lib/router/budget.mjs'), true);
  assert.equal(globsOverlap('lib/admission.mjs', 'lib/freeze.mjs'), false);
  const overlap = checkWellScoped(baseTask(), { liveWrites: [{ task: 'T-LIVE1', writes: ['lib/admission.mjs'] }] });
  assert.ok(overlap.reasons.some((r) => r.code === 'write_overlap'));
  const barrierTask = baseTask({ spec: { ...baseTask().spec, effects: { writes: ['CHANGELOG.md'] } } });
  assert.deepEqual(touchesBarrier(['CHANGELOG.md'], BARRIER_FILES), ['CHANGELOG.md']);
  const barrierBlocked = checkWellScoped(barrierTask, { liveCount: 1 });
  assert.ok(barrierBlocked.reasons.some((r) => r.code === 'barrier_serialization'));
  const barrierAlone = checkWellScoped(barrierTask, { liveCount: 0 });
  assert.equal(barrierAlone.reasons.some((r) => r.code === 'barrier_serialization'), false);

  // 3. Executable fails-first AC checks
  const passesEarly = checkWellScoped(baseTask({ acceptance_criteria: [{ id: 'AC1', text: 'bad', check: { command: 'node --test --test-name-pattern foo' } }] }));
  assert.ok(passesEarly.reasons.some((r) => r.code === 'passes_early_check'));
  const slowCheck = checkWellScoped(baseTask({ acceptance_criteria: [{ id: 'AC1', text: 'slow', check: { command: 'node --test tests/admission.test.mjs', timeout_s: 120 } }] }));
  assert.ok(slowCheck.reasons.some((r) => r.code === 'check_timeout_high'));

  // 4. Input freshness & existence
  const missingInp = checkWellScoped(baseTask(), { exists: () => false });
  assert.ok(missingInp.reasons.some((r) => r.code === 'missing_input'));
  const stale = checkWellScoped(baseTask({ created: '2026-10-01', spec: { ...baseTask().spec, verified_at: '2026-10-01' } }), { now: Date.parse('2026-11-29T00:00:00Z'), enforceFreshness: true });
  assert.ok(stale.reasons.some((r) => r.code === 'stale_spec'));

  // 5. Post-run scope_escape verifier
  const cleanDiff = checkScopeEscape(['lib/admission.mjs', 'backlog/t-scope0000001.md', 'changelog.d/x.md'], ['lib/admission.mjs']);
  assert.equal(cleanDiff.escaped, false);
  const escapedDiff = checkScopeEscape(['lib/admission.mjs', 'plugin/hooks/rule-bypass-guard.mjs'], ['lib/admission.mjs']);
  assert.equal(escapedDiff.escaped, true);
  assert.deepEqual(escapedDiff.files, ['plugin/hooks/rule-bypass-guard.mjs']);

  // 6 & 7. Capabilities & hermetic offline verifiability
  const manual = checkWellScoped(baseTask({ spec: { ...baseTask().spec, capabilities: { required: ['staging-db'] } } }));
  assert.ok(manual.reasons.some((r) => r.code === 'manual_only'));
  const unsup = checkWellScoped(baseTask({ spec: { ...baseTask().spec, capabilities: { required: ['browser'] } } }));
  assert.ok(unsup.reasons.some((r) => r.code === 'capability_unsupported'));

  // 8. Path-derived consequence: high auto-promotion
  const promoted = effectiveConsequence(baseTask({ spec: { ...baseTask().spec, consequence: 'low', effects: { writes: ['lib/router/budget.mjs'] } } }));
  assert.equal(promoted.consequence, 'high');
  assert.equal(promoted.promoted, true);
  assert.equal(matchesGlob('lib/router/**', 'lib/router/budget.mjs'), true);
});

test('a pending-test-only bugbash write set runs alone, under any bugbash.pendingTest.dir', () => {
  const pendingAc = (test) => ({ id: 'AC1', covers: 'regression-test', text: 'repro', check: { command: `node --test ${test} && ! grep -q bugbash-pending ${test}`, expected_exit: 0 } });
  const bugfix = (test) => baseTask({ id: 'BF-PENDING00001', kind: 'bugfix', acceptance_criteria: [pendingAc(test)],
    spec: { ...baseTask().spec, outputs: [{ kind: 'path', ref: test, ac: ['AC1'] }], effects: { writes: [test] } } });
  for (const test of ['tests/bugbash/run-f1.test.mjs', 'qa/pending/run-f1.test.mjs']) {
    // its target files are unknown, so any live worker, with or without write metadata, may collide with it
    assert.ok(checkWellScoped(bugfix(test)).ok, test);
    const busy = checkWellScoped(bugfix(test), { liveWrites: [{ task: 'T-LIVE1', writes: ['lib/other.mjs'] }], liveCount: 1 });
    assert.ok(busy.reasons.some((r) => r.code === 'write_overlap' && /pending reproducer only/.test(r.detail)), `${test}: ${JSON.stringify(busy.reasons)}`);
    assert.ok(checkWellScoped(bugfix(test), { liveCount: 1 }).reasons.some((r) => r.code === 'write_overlap'), test);
    // a live pending-only worker holds back a task whose writes are disjoint from its declared ones
    const behind = checkWellScoped(baseTask(), { liveWrites: [{ task: 'BF-PENDING00001', writes: [test], acceptance_criteria: [pendingAc(test)] }], liveCount: 1 });
    assert.ok(behind.reasons.some((r) => r.code === 'write_overlap' && /BF-PENDING00001/.test(r.detail)), `${test}: ${JSON.stringify(behind.reasons)}`);
  }
  // a bugfix that names its target alongside the pending test runs beside disjoint workers as before
  const named = baseTask({ acceptance_criteria: [pendingAc('tests/bugbash/run-f1.test.mjs')],
    spec: { ...baseTask().spec, effects: { writes: ['lib/admission.mjs', 'tests/bugbash/run-f1.test.mjs'] } } });
  assert.ok(checkWellScoped(named, { liveWrites: [{ task: 'T-LIVE1', writes: ['lib/other.mjs'] }], liveCount: 1 }).ok);
});

test('all 5 deterministic mid-run tripwires trigger accurately and stay silent on healthy runs', () => {
  const healthy = evaluateTripwires({
    failureSignatures: ['err-a', 'err-b'], churnLines: 120, churnEdits: 2, newPassingAssertions: 3,
    touchedFiles: ['lib/admission.mjs'], declaredWrites: ['lib/admission.mjs'],
    tokens: 50_000, points: 2, lastEventAt: Date.parse('2026-11-29T00:05:00Z'), now: Date.parse('2026-11-29T00:10:00Z'), pidAlive: true,
  });
  assert.equal(healthy.tripped, false);

  const tripped = evaluateTripwires({
    failureSignatures: ['AssertionError: x !== y', 'AssertionError: x !== y', 'AssertionError: x !== y'],
    churnLines: 620, churnEdits: 4, newPassingAssertions: 0,
    touchedFiles: ['lib/admission.mjs', '.github/workflows/test.yml'], declaredWrites: ['lib/admission.mjs'],
    tokens: 700_000, points: 2, lastEventAt: Date.parse('2026-11-29T00:00:00Z'), now: Date.parse('2026-11-29T00:25:00Z'), pidAlive: true,
  });
  assert.equal(tripped.tripped, true);
  assert.deepEqual(tripped.trips.map((t) => t.code), [
    'repeated_failure', 'high_churn_no_progress', 'protected_scope_escape', 'token_velocity_exceeded', 'silent_or_wedged',
  ]);
});

test('per-task quarantine closure isolates only the failed task and its downstream depends_on closure, leaving siblings free', () => {
  const acs = [{ id: 'AC1', text: 'x', covers: TEMPLATES.docs.required.map((r) => r.tag), check: { command: 'true' } }];
  const rows = [
    { id: 'T-FAIL', status: 'TODO', owner: 'agent', kind: 'docs', depends_on: [], acceptance_criteria: acs },
    { id: 'T-CHILD', status: 'TODO', owner: 'agent', kind: 'docs', depends_on: ['T-FAIL'], acceptance_criteria: acs },
    { id: 'T-GRANDCHILD', status: 'TODO', owner: 'agent', kind: 'docs', depends_on: ['T-CHILD'], acceptance_criteria: acs },
    { id: 'T-SIBLING', status: 'TODO', owner: 'agent', kind: 'docs', depends_on: [], acceptance_criteria: acs },
  ];
  const closure = quarantineClosure(new Map([['T-FAIL', 'tripwire: repeated_failure']]), rows);
  assert.deepEqual([...closure.keys()].sort(), ['T-CHILD', 'T-FAIL', 'T-GRANDCHILD']);
  assert.equal(closure.has('T-SIBLING'), false);

  const scope = { members: ['T-FAIL', 'T-CHILD', 'T-GRANDCHILD', 'T-SIBLING'], folded: [] };
  const states = classify({
    scope, rows, statusOf: (id) => rows.find((r) => r.id === id)?.status ?? null,
    quarantined: new Map([['T-FAIL', 'tripwire: repeated_failure']]),
  });
  assert.equal(states.get('T-FAIL').state, 'blocked');
  assert.equal(states.get('T-FAIL').reasons[0].code, 'quarantined');
  assert.equal(states.get('T-CHILD').state, 'blocked');
  assert.equal(states.get('T-GRANDCHILD').state, 'blocked');
  assert.equal(states.get('T-SIBLING').state, 'free', 'unrelated sibling remains free and launchable');
});

test('spec.autonomy validates cleanly and renders explicit autonomy guidance in task_brief without affecting legacy briefs', () => {
  assert.deepEqual(specErrors({ kind: 'feature', acceptance_criteria: [{ id: 'AC1', text: 'ok' }], spec: { effects: { writes: ['a.mjs'] }, consequence: 'low', complexity: 'small', autonomy: 'strict-execute', constraints: ['no api changes'], verified_at: '2026-11-28' } }), []);
  assert.match(specErrors({ kind: 'feature', spec: { effects: { writes: ['a.mjs'] }, autonomy: 'yolo-everything' } }).join('\n'), /spec\.autonomy/);

  const row = baseTask();
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'task_brief.mjs'), row.id, 'claude', ROOT, 'feat/x', ROOT, '', 'inside', 'headless'], {
    input: JSON.stringify({ data: [row] }), encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /## Autonomy \(bounded-adapt\)/);
});

test('headless Claude providerArgs supports strictMcp isolation for unattended workers', () => {
  const isolated = providerArgs('claude', { brief: 'B', runDir: '/r', session: 'S', strictMcp: true });
  assert.ok(isolated.includes('--strict-mcp-config'));
  assert.equal(isolated[isolated.indexOf('--strict-mcp-config') + 1], '--mcp-config');
  assert.equal(isolated[isolated.indexOf('--mcp-config') + 1], '{"mcpServers":{}}');

  // Explicit --mcp-config or strictMcp: false preserves caller config
  const explicit = providerArgs('claude', { brief: 'B', runDir: '/r', session: 'S', flags: ['--mcp-config', 'custom.json'], strictMcp: true });
  assert.equal(explicit.includes('--strict-mcp-config'), false);
  const plain = providerArgs('claude', { brief: 'B', runDir: '/r', session: 'S' });
  assert.equal(plain.includes('--strict-mcp-config'), false);
});
