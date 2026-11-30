// The compiled order (T-MW4MLL84RR5K; ops/plan_compile.mjs, docs/DRAIN.md "The compiled order"): the compiler and search
// over hand-built rows in the shape `orbit drain` passes, then `orbit drain <id> --check` as a child process over the
// scratch project of tests/helpers/drain-fixture.mjs. A spec here only ever changes what --check prints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXPANSION_BUDGET, beside, compile, globsOverlap, renderDomain, renderProblem, search } from '../ops/plan_compile.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';

const row = (id, depends_on = [], spec = null) => ({ id, depends_on, spec });
const path = (ref, extra = {}) => ({ kind: 'path', ref, ...extra });
const output = (ref) => ({ kind: 'path', ref, ac: ['AC1'] });
const solve = (input) => search(compile({ exists: () => true, ...input }));
const independent = (n) => Array.from({ length: n }, (_, i) => row(`T-${String(i).padStart(2, '0')}`));

// ── the actions ──

test('an action: pre is its inputs, unmet dependencies, capabilities and live overlaps; add is its outputs and Success', () => {
  const { actions, init } = compile({
    exists: (ref) => ref === 'ops/drain.mjs', done: (id) => id === 'T-DONE', live: ['T-LIVE'],
    tasks: [
      row('T-A', ['T-DONE', 'T-DEP'], {
        inputs: [path('ops/drain.mjs'), { kind: 'interface', ref: 'orbit plan validate' }],
        outputs: [output('ops/a.mjs'), { kind: 'doc', ref: 'docs/A.md#check', ac: ['AC2'] }, { kind: 'interface', ref: 'orbit a', ac: ['AC1'] }],
        effects: { writes: ['ops/a*.mjs'] }, capabilities: { required: ['gh-api'] },
      }),
      row('T-DEP'),
      row('T-LIVE', [], { effects: { writes: ['ops/**'] }, outputs: [output('ops/live.mjs')] }),
    ],
  });
  const a = actions.find((x) => x.task === 'T-A');
  assert.deepEqual(a.pre.sort(), ['Available(interface:orbit plan validate)', 'Available(path:ops/drain.mjs)', 'Capability(gh-api)', 'Clear(T-LIVE)', 'Success(T-DEP)', 'Success(T-DONE)']);
  assert.deepEqual(a.add, ['Available(path:ops/a.mjs)', 'Available(path:docs/A.md)', 'Available(interface:orbit a)', 'Success(T-A)']);
  assert.deepEqual(actions.find((x) => x.task === 'T-LIVE'), { task: 'T-LIVE', live: true, pre: [], add: ['Available(path:ops/live.mjs)', 'Success(T-LIVE)', 'Clear(T-LIVE)'] });
  for (const fact of ['Success(T-DONE)', 'Available(path:ops/drain.mjs)', 'Available(interface:orbit plan validate)', 'Capability(gh-api)']) assert.ok(init.includes(fact), fact);
  assert.ok(!init.includes('Success(T-DEP)'));
});

test('a task with no spec, or a custom backlog\'s string spec, compiles with its depends_on only and says so', () => {
  const problem = compile({ tasks: [row('T-A', ['T-B']), row('T-B'), row('T-C', [], 'free text')] });
  assert.deepEqual(problem.no_spec, ['T-A', 'T-B', 'T-C']);
  assert.deepEqual(problem.actions.map((a) => a.pre), [['Success(T-B)'], [], []]);
  assert.deepEqual(search(problem).order, ['T-B', 'T-A', 'T-C']);
});

// ── the order ──

test('the order puts a dependency first and otherwise keeps the priority it was given', () => {
  assert.deepEqual(solve({ tasks: [row('T-C', ['T-B']), row('T-X'), row('T-B')] }).order, ['T-X', 'T-B', 'T-C']);
  assert.deepEqual(solve({ tasks: [row('T-X'), row('T-A'), row('T-B', ['T-A'])] }).order, ['T-X', 'T-A', 'T-B']);
});

test('a spec orders what depends_on leaves free: an input another task outputs waits for that task', () => {
  const consumer = row('T-A', [], { inputs: [{ kind: 'fixture', ref: 'tests/made.json' }] });
  const producer = row('T-B', [], { outputs: [output('tests/made.json')] });
  assert.deepEqual(solve({ tasks: [consumer, producer], exists: () => false }).order, ['T-B', 'T-A']);
});

test('an input already at the base needs nothing from the task that also writes it', () => {
  const consumer = row('T-A', [], { inputs: [path('ops/x.mjs')] });
  const writer = row('T-B', [], { outputs: [output('ops/x.mjs')] });
  assert.deepEqual(solve({ tasks: [consumer, writer] }).order, ['T-A', 'T-B']);
});

test('an input `from` a dependency waits for it even when the file exists; a spec-less dependency stands in with its landing', () => {
  const input = path('ops/x.mjs', { from: 'T-DEP' });
  const specced = solve({ tasks: [row('T-A', ['T-DEP'], { inputs: [input] }), row('T-DEP', [], { outputs: [output('ops/x.mjs')] })] });
  assert.deepEqual(specced.order, ['T-DEP', 'T-A']);
  const bare = solve({ tasks: [row('T-A', ['T-DEP'], { inputs: [input] }), row('T-DEP')] });
  assert.deepEqual(bare.order, ['T-DEP', 'T-A'], 'no false NOPLAN: a task with no spec cannot list the output');
});

test('a task whose write set overlaps a live run waits for it; a disjoint one and a spec-less live run do not', () => {
  const live = row('T-LIVE', [], { effects: { writes: ['lib/gates/**'] } });
  const tasks = [row('T-OVER', [], { effects: { writes: ['lib/gates/registry.mjs'] } }), row('T-FREE', [], { effects: { writes: ['docs/X.md'] } }), live];
  const found = solve({ tasks, live: ['T-LIVE'] });
  assert.deepEqual(found.order, ['T-FREE', 'T-LIVE', 'T-OVER']);
  const unknown = solve({ tasks: [tasks[0], row('T-LIVE')], live: ['T-LIVE'] });
  assert.deepEqual(unknown.order, ['T-OVER', 'T-LIVE'], 'a run that declares no writes has no overlap to compile');
});

for (const [a, b, overlaps] of [
  ['lib/gates/**', 'lib/gates/registry.mjs', true],
  ['tests/gates*.test.mjs', 'tests/gates-check.test.mjs', true],
  ['tests/gates*.test.mjs', 'tests/gates/deep.test.mjs', false],
  ['lib/*.mjs', 'lib/**/x.mjs', true],
  ['lib/**/x.mjs', 'lib/x.mjs', true],
  ['ops/a?.mjs', 'ops/ab.mjs', true],
  ['ops/a?.mjs', 'ops/a/.mjs', false],
  ['lib/gates/', 'lib/gates/a/b.mjs', true],
  ['./docs/X.md', 'docs/X.md', true],
  ['docs/X.md', 'docs/Y.md', false],
  ['ops/*.mjs', 'lib/*.mjs', false],
]) {
  test(`write sets: ${a} and ${b} ${overlaps ? 'overlap' : 'do not overlap'}`, () => {
    assert.equal(globsOverlap(a, b), overlaps);
    assert.equal(globsOverlap(b, a), overlaps);
  });
}

// ── NOPLAN ──

test('NOPLAN names an input that is not at the base and that no task adds, not the tasks stuck behind it', () => {
  const found = solve({ exists: () => false, tasks: [row('T-A', [], { inputs: [path('ops/gone.mjs')] }), row('T-B', ['T-A'])] });
  assert.equal(found.result, 'NOPLAN');
  assert.deepEqual(found.missing.map((m) => [m.task, m.fact]), [['T-A', 'Available(path:ops/gone.mjs)']]);
  assert.match(found.missing[0].why, /not at the base/);
});

test('NOPLAN names a dependency that is neither DONE nor in the plan', () => {
  const found = solve({ tasks: [row('T-A', ['T-OUT'])] });
  assert.deepEqual(found.missing.map((m) => [m.task, m.fact]), [['T-A', 'Success(T-OUT)']]);
});

test('NOPLAN names an output its `from` task does not list', () => {
  const found = solve({ tasks: [row('T-A', ['T-DEP'], { inputs: [{ kind: 'interface', ref: 'orbit x', from: 'T-DEP' }] }), row('T-DEP', [], { outputs: [output('ops/y.mjs')] })] });
  assert.deepEqual(found.missing.map((m) => m.fact), ['Available(interface:orbit x)']);
});

test('a headless claude compile leaves Capability(browser) unmet', () => {
  const problem = compile({ tasks: [row('T-A', [], { capabilities: { required: ['browser'] } })], provider: 'claude' });
  assert.ok(!problem.init.includes('Capability(browser)'));
  assert.deepEqual(problem.actions[0].pre, ['Capability(browser)']);
  const found = search(problem);
  assert.equal(found.result, 'NOPLAN');
  assert.deepEqual(found.missing.map((m) => [m.task, m.fact]), [['T-A', 'Capability(browser)']]);
});

test('NOPLAN names a capability the route lacks and the catalogue does not have; a route with it plans', () => {
  const browser = [row('T-A', [], { capabilities: { required: ['browser'] } })];
  assert.equal(solve({ tasks: [row('T-A', [], { capabilities: { required: ['plugin-hooks'] } })], provider: 'claude' }).result, 'ORDER');
  assert.deepEqual(solve({ tasks: browser, provider: 'codex' }).missing.map((m) => m.fact), ['Capability(browser)']);
  assert.deepEqual(solve({ tasks: [row('T-A', [], { capabilities: { required: ['teleport'] } })] }).missing.map((m) => m.fact), ['Capability(teleport)']);
});

test('NOPLAN on a cycle names each stuck fact and says it is a cycle', () => {
  const found = solve({ exists: () => false, tasks: [
    row('T-A', [], { inputs: [path('b.mjs')], outputs: [output('a.mjs')] }),
    row('T-B', [], { inputs: [path('a.mjs')], outputs: [output('b.mjs')] }),
  ] });
  assert.equal(found.result, 'NOPLAN');
  assert.deepEqual(found.missing.map((m) => [m.task, m.fact]), [['T-A', 'Available(path:b.mjs)'], ['T-B', 'Available(path:a.mjs)']]);
  assert.match(found.missing[0].why, /cycle/);
});

// ── LIMIT ──

test('the budget is 2,048 expansions: eleven independent tasks finish inside it, and twelve report LIMIT', () => {
  assert.equal(EXPANSION_BUDGET, 2048);
  const inside = solve({ tasks: independent(11) });
  assert.equal(inside.result, 'ORDER');
  assert.ok(inside.expansions <= EXPANSION_BUDGET);
  assert.deepEqual(solve({ tasks: independent(12) }), { result: 'LIMIT', expansions: 2048, budget: 2048 });
});

test('LIMIT comes from the budget it is given, before NOPLAN can be certified', () => {
  const tasks = [...independent(3), row('T-STUCK', ['T-OUT'])];
  assert.equal(search(compile({ tasks }), { budget: 1 }).result, 'LIMIT');
  assert.equal(search(compile({ tasks })).result, 'NOPLAN');
});

// ── beside the launch order ──

test('beside: the same launches in the same order agree; another order, a held launch and no plan do not', () => {
  const problem = compile({ exists: () => true, live: ['T-LIVE'], tasks: [
    row('T-A'), row('T-B'), row('T-OVER', [], { effects: { writes: ['x'] } }), row('T-LIVE', [], { effects: { writes: ['x'] } }),
  ] });
  const found = search(problem);
  assert.deepEqual(found.order, ['T-A', 'T-B', 'T-LIVE', 'T-OVER']);
  assert.deepEqual(beside(problem, found, ['T-A', 'T-B']), { agrees: true, held: [] });
  assert.equal(beside(problem, found, ['T-B', 'T-A']).agrees, false);
  assert.deepEqual(beside(problem, found, ['T-A', 'T-OVER']), { agrees: false, held: [{ task: 'T-OVER', facts: ['Clear(T-LIVE)'] }] });
  assert.equal(beside(problem, { result: 'LIMIT' }, []).agrees, false);
});

// ── the text ──

test('the domain and problem text name every fact and action, tell like-named facts apart, and mark a spec-less task', () => {
  const problem = compile({ exists: () => false, tasks: [
    row('T-A', ['T-B'], { inputs: [path('a/b.mjs')], outputs: [output('a-b.mjs')] }), row('T-B'),
  ] });
  const domain = renderDomain(problem, 'en-x'), text = renderProblem(problem, 'en-x');
  assert.match(domain, /\(define \(domain en-x\)/);
  assert.match(domain, /\(:action land-t-a ; T-A\n {4}:parameters \(\)\n {4}:precondition \(and \(.*\) \(.*\)\)\n {4}:effect \(and \(.*\) \(.*\)\)/);
  assert.match(domain, /\(available-path-a-b-mjs\) ; Available\(path:a-b\.mjs\)/);
  assert.match(domain, /\(available-path-a-b-mjs-2\) ; Available\(path:a\/b\.mjs\)/);
  assert.match(domain, /No spec, compiled from depends_on only: T-B/);
  assert.match(text, /\(:domain en-x\)/);
  assert.match(text, /\(capability-node-tests\) ; Capability\(node-tests\)/);
  assert.match(text, /\(:goal \(and \(success-t-a\) \(success-t-b\)\)\)/);
});

// ── orbit drain <id> --check ──

const planDir = (p) => join(p.main, '.orbit', 'plan', p.en.toLowerCase());
const checkJson = async (p, args = []) => {
  const r = await p.drain(['--check', '--json', ...args]);
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

/** Give a fixture task a spec on the base. JSON is YAML, and a docs task's AC1 must be named by an output. */
function specify(p, specs) {
  for (const [key, spec] of Object.entries(specs)) {
    const file = join(p.main, 'backlog', `${p.ids[key].toLowerCase()}.md`);
    writeFileSync(file, readFileSync(file, 'utf8').replace('acceptance_criteria:', `spec: ${JSON.stringify(spec)}\nacceptance_criteria:`));
  }
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'the specs');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
}

test('--check prints the compiled order beside the launch order, writes its text and starts nothing', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'x' }, { key: 'a' }, { key: 'b', deps: ['a'] }] });
  const r = await p.drain(['--check']);
  assert.equal(r.status, 0, r.stderr);
  const [a, b, x] = [p.ids.a, p.ids.b, p.ids.x];
  assert.ok(r.stdout.includes(`would launch: ${a}, ${x}\n`), r.stdout);
  assert.ok(r.stdout.includes(`compiled order: ${a}, ${x}, ${b} (shadow: launches nothing differently, agrees with would launch)\n`), r.stdout);
  assert.ok(r.stdout.includes(`no spec, compiled from depends_on only: ${a}, ${x}, ${b}`), r.stdout);
  assert.match(readFileSync(join(planDir(p), 'domain.pddl'), 'utf8'), new RegExp(`:action land-${a.toLowerCase()}`));
  assert.match(readFileSync(join(planDir(p), 'problem.pddl'), 'utf8'), /:goal/);
  assert.deepEqual(p.calls('dispatch'), []);
  assert.equal(existsSync(p.dir), false, 'the drain\'s own state folder stays unmade');
  assert.equal(p.git('-C', p.main, 'status', '--porcelain').trim(), '', 'the text is under the ignored state folder');
});

test('--check --json carries the compiled result, and an order specs change differs from the launch order', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'consumer' }, { key: 'producer' }] });
  specify(p, {
    consumer: { inputs: [{ kind: 'fixture', ref: 'made.json' }], outputs: [{ kind: 'doc', ref: 'c.md', ac: ['AC1'] }] },
    producer: { outputs: [{ kind: 'path', ref: 'made.json', ac: ['AC1'] }] },
  });
  const plan = await checkJson(p);
  assert.deepEqual(plan.launch, [p.ids.consumer, p.ids.producer]);
  assert.equal(plan.compiled.result, 'ORDER');
  assert.deepEqual(plan.compiled.order, [p.ids.producer, p.ids.consumer]);
  assert.equal(plan.compiled.agrees, false);
  assert.deepEqual(plan.compiled.held, [{ task: p.ids.consumer, facts: ['Available(path:made.json)'] }]);
  assert.deepEqual(plan.compiled.no_spec, []);
  assert.equal(plan.compiled.domain, join(planDir(p), 'domain.pddl'));

  // Shadow only: the loop launches in its own order, whatever the compiled one says.
  const r = await p.drain(['--workers', '1', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(p.attempts().map((a) => p.key(a.task)), ['consumer', 'producer']);
});

test('--check says NOPLAN and the missing fact, and the launch order stands', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  specify(p, { a: { inputs: [{ kind: 'path', ref: 'ops/gone.mjs' }], outputs: [{ kind: 'doc', ref: 'a.md', ac: ['AC1'] }] } });
  const r = await p.drain(['--check']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(`would launch: ${p.ids.a}\n`), r.stdout);
  assert.ok(r.stdout.includes(`compiled order: NOPLAN, missing Available(path:ops/gone.mjs) for ${p.ids.a} (shadow`), r.stdout);
});

test('--check reads an input at the base, not in the working tree', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  specify(p, { a: { inputs: [{ kind: 'path', ref: 'uncommitted.txt' }], outputs: [{ kind: 'doc', ref: 'a.md', ac: ['AC1'] }] } });
  writeFileSync(join(p.main, 'uncommitted.txt'), 'not on the base\n');
  assert.equal((await checkJson(p)).compiled.result, 'NOPLAN');
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'the input');
  assert.equal((await checkJson(p)).compiled.result, 'ORDER');
});

test('--check leaves browser unmet on headless claude and codex routes', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  specify(p, { a: { capabilities: { required: ['browser'] }, outputs: [{ kind: 'doc', ref: 'a.md', ac: ['AC1'] }] } });
  const claude = (await checkJson(p)).compiled;
  assert.equal(claude.result, 'NOPLAN');
  assert.deepEqual(claude.missing.map((m) => m.fact), ['Capability(browser)']);
  assert.deepEqual((await checkJson(p, ['--provider', 'codex'])).compiled.missing.map((m) => m.fact), ['Capability(browser)']);
});

test('--check reports a plan folder it cannot write, keeps the order and exits 0', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  writeFileSync(join(p.main, '.orbit', 'plan'), 'a file where the folder goes\n');
  const r = await p.drain(['--check']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(`compiled order: ${p.ids.a} (shadow`), r.stdout);
  assert.match(r.stdout, /domain and problem text not written: /);
});
