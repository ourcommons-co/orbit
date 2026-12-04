// PlanFence (docs/DURABLE-PLAN.md#planfence): the inputs each revision cites, `orbit plan validate` over them, and
// the amendment refusals only the CLI applies. Every CLI case runs bin/orbit on a scratch repository and temporary HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fixture, actor, createInput, firstCreate, mutation } from './helpers/durable-plan-fixture.mjs';
import { changedInputs, refuseAmendment, refuseRepeatedSteps } from '../lib/durable-plan-fence.mjs';
import { writePlan } from '../lib/durable-plan-store.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const parsed = r => { assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
const taskFile = ({ kind = 'feature', title = 'Fixture', depends = '[T-DEP]', status = 'TODO', criterion = '', body = 'The work.' } = {}) =>
  `---\nid: T-FIXTURE\ntitle: "${title}"\nstatus: ${status}\nowner: agent\nkind: ${kind}\ndepends_on: ${depends}\nacceptance_criteria:\n  - id: AC1\n    text: It works.\n${criterion}---\n\n${body}\n`;
const depFile = status => `---\nid: T-DEP\ntitle: "Dep"\nstatus: ${status}\n---\n\nDep.\n`;

function project(t) {
  const f = fixture(t), dir = join(f.worktree, 'docs', 'backlog');
  mkdirSync(dir, { recursive: true });
  f.task = text => writeFileSync(join(dir, 't-fixture.md'), text);
  f.dep = status => writeFileSync(join(dir, 't-dep.md'), depFile(status));
  f.task(taskFile()); f.dep('TODO');
  f.validate = (flags = []) => f.cli(['validate', '--json', ...flags]);
  f.create = () => parsed(f.cli(firstCreate, createInput()));
  return f;
}
function state(r, status, name) {
  assert.equal(r.status, status, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.state, name);
  return out;
}
const fenced = (r, pattern) => { assert.equal(r.status, 3, r.stderr); assert.match(r.stderr, /fence/); assert.match(r.stderr, pattern); };
const steps = (...rows) => rows.map(([id, status, text = id]) => ({ id, text, status }));

test('create records all five cited inputs, and later revisions carry them unchanged', t => {
  const f = project(t);
  f.git(['update-ref', 'refs/remotes/origin/staging', 'HEAD'], f.worktree);
  const { plan } = f.create();
  assert.match(plan.derived_from.task_file_sha, /^[a-f0-9]{64}$/);
  assert.deepEqual(plan.derived_from.deps, { 'T-DEP': 'TODO' });
  assert.equal(plan.derived_from.base_sha, f.git(['rev-parse', 'HEAD'], f.worktree));
  assert.equal(plan.derived_from.kind_template_sha, sha(readFileSync('templates/kinds/feature.md')));
  const pack = 'packs/implement-feature.md';
  assert.equal(plan.derived_from.pack_revision, existsSync(pack) ? sha(readFileSync(pack)) : null);
  const next = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'Progress', pr: 'pr:1' })).plan;
  assert.deepEqual(next.derived_from, plan.derived_from);
});

test('a plan bound to no task cites what it can read and validates current', t => {
  const f = project(t), input = createInput();
  input.bindings = [{ kind: 'run', id: 'R-1' }];
  const { plan } = parsed(f.cli(firstCreate, input));
  assert.deepEqual(plan.derived_from, { task_file_sha: null, deps: null, base_sha: null, kind_template_sha: null, pack_revision: null });
  state(f.validate(), 0, 'current');
});

test('malformed bindings stay an invalid-input refusal, not a local I/O failure', t => {
  const f = project(t);
  for (const bindings of ['task:T-FIXTURE', [null], [{ kind: 'task', id: ['T-FIXTURE'] }]]) {
    const r = f.cli(firstCreate, { ...createInput(), bindings });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /invalid/);
  }
});

test('validate passes while the inputs match, exits 3 naming the change once, then blocks on the second mismatch', t => {
  const f = project(t);
  f.create();
  assert.equal(state(f.validate(), 0, 'current').changed.length, 0);
  f.task(taskFile({ body: 'Different work.' }));
  const first = state(f.validate(), 3, 'replan-required');
  assert.deepEqual(first.changed.map(c => c.input), ['task_file_sha']);
  const second = state(f.validate(), 5, 'blocked');
  assert.deepEqual(second.changed.map(c => c.input), ['task_file_sha']);
  assert.equal(second.consecutive, 2);
  state(f.validate(), 5, 'blocked');
});

test('validate --check previews without creating, advancing or clearing fence state', t => {
  const f = project(t), { record } = f.create();
  const count = join(dirname(record), 'fence-state.json');
  f.task(taskFile({ body: 'Changed.' }));
  for (let i = 0; i < 2; i++) state(f.validate(['--check']), 3, 'replan-required');
  assert.equal(existsSync(count), false);
  state(f.validate(), 3, 'replan-required');
  const before = readFileSync(count);
  state(f.validate(['--check']), 5, 'blocked');
  assert.deepEqual(readFileSync(count), before);
  f.task(taskFile());
  state(f.validate(['--check']), 0, 'current');
  assert.deepEqual(readFileSync(count), before);
  state(f.validate(), 0, 'current');
  assert.equal(existsSync(count), false);
  assert.equal(f.validate(['--check', '--check']).status, 2);
});

test('every changed input is named: task file, dependency status, base, kind template and pack', t => {
  const f = project(t);
  f.git(['update-ref', 'refs/remotes/origin/staging', 'HEAD'], f.worktree);
  f.create();
  f.dep('DONE');
  f.task(taskFile({ kind: 'bugfix', depends: '[T-DEP, T-NEW]' }));
  f.git(['commit', '--allow-empty', '-m', 'moved'], f.main);
  f.git(['update-ref', 'refs/remotes/origin/staging', 'main'], f.worktree);
  f.git(['merge', '--ff-only', 'main'], f.worktree);
  const out = state(f.validate(), 3, 'replan-required');
  assert.deepEqual(out.changed.map(c => c.input).sort(), ['base_sha', 'deps.T-DEP', 'deps.T-NEW', 'kind_template_sha', 'pack_revision', 'task_file_sha']);
  assert.deepEqual(out.changed.find(c => c.input === 'deps.T-DEP'), { input: 'deps.T-DEP', cited: 'TODO', current: 'DONE' });
  const human = f.cli(['validate']);
  assert.equal(human.status, 5);
  assert.match(human.stdout, /blocked/); assert.match(human.stdout, /deps\.T-DEP: TODO -> DONE/);
});

function committedProject(t) {
  const f = project(t);
  f.git(['add', 'docs/backlog'], f.worktree);
  f.git(['commit', '-m', 'task inputs'], f.worktree);
  f.git(['update-ref', 'refs/remotes/origin/staging', 'HEAD'], f.worktree);
  return f;
}

test('committed branch investigation, decisions and write scope keep the fork-point citation and clear stale strikes', t => {
  const f = committedProject(t), { record } = f.create();
  const progress = taskFile({ body: 'The work.\n\n## Investigation\nReproduced.\n\nAgent decision: keep the existing pattern.' })
    .replace('depends_on:', 'spec: { effects: { writes: [lib/fix.mjs] } }\ndepends_on:');
  f.task(progress);
  state(f.validate(), 3, 'replan-required');
  const count = join(dirname(record), 'fence-state.json');
  assert.ok(existsSync(count));
  f.git(['add', 'docs/backlog/t-fixture.md'], f.worktree);
  f.git(['commit', '-m', 'execution progress'], f.worktree);
  assert.equal(f.git(['status', '--porcelain', '--', 'docs/backlog/t-fixture.md'], f.worktree), '');
  assert.deepEqual(state(f.validate(), 0, 'current').changed, []);
  assert.equal(existsSync(count), false);
});

test('tracked staged and unstaged task edits, and deletion, still spend two strikes', t => {
  const f = committedProject(t);
  f.create();
  for (const edit of [
    () => f.task(taskFile({ body: 'Uncommitted work.' })),
    () => { f.task(taskFile({ body: 'Staged work.' })); f.git(['add', 'docs/backlog/t-fixture.md'], f.worktree); },
    () => rmSync(join(f.worktree, 'docs/backlog/t-fixture.md')),
  ]) {
    edit();
    assert.ok(state(f.validate(), 3, 'replan-required').changed.some(c => c.input === 'task_file_sha'));
    state(f.validate(), 5, 'blocked');
    f.git(['restore', '--source=HEAD', '--staged', '--worktree', 'docs/backlog/t-fixture.md'], f.worktree);
    state(f.validate(), 0, 'current');
  }
});

test('task changes merged from origin advance the fork point and still require a replan then block', t => {
  const f = committedProject(t);
  f.git(['merge', '--ff-only', 'first'], f.main);
  f.create();
  f.git(['commit', '--allow-empty', '-m', 'branch work'], f.worktree);
  writeFileSync(join(f.main, 'docs/backlog/t-fixture.md'), taskFile({ body: 'New base requirements.' }));
  f.git(['add', 'docs/backlog/t-fixture.md'], f.main);
  f.git(['commit', '-m', 'changed requirements'], f.main);
  f.git(['update-ref', 'refs/remotes/origin/staging', 'main'], f.worktree);
  f.git(['merge', '--no-edit', 'origin/staging'], f.worktree);
  assert.ok(state(f.validate(), 3, 'replan-required').changed.some(c => c.input === 'task_file_sha'));
  state(f.validate(), 5, 'blocked');
});

test('a moved owner head alone is not a mismatch: only the worktree\'s own fork point counts', t => {
  const f = project(t);
  f.git(['update-ref', 'refs/remotes/origin/staging', 'HEAD'], f.worktree);
  f.create();
  f.git(['commit', '--allow-empty', '-m', 'landed elsewhere'], f.main);
  f.git(['update-ref', 'refs/remotes/origin/staging', 'main'], f.worktree);
  state(f.validate(), 0, 'current');
});

test('ticking a criterion, closing or routing the task is progress, not a changed task file', t => {
  const f = project(t);
  f.create();
  f.task(taskFile({ criterion: '    done: true\n' }));
  state(f.validate(), 0, 'current');
  f.task(taskFile({ status: 'DONE', criterion: '    done: true\n' }).replace('owner: agent', 'owner: operator\nroute: { class: ops, detail: "x" }\nblocked_reason: null\nactuals: { minutes: 1 }'));
  state(f.validate(), 0, 'current');
});

test('a matching validate between two mismatches resets the count', t => {
  const f = project(t);
  f.create();
  f.task(taskFile({ body: 'Changed.' }));
  state(f.validate(), 3, 'replan-required');
  f.task(taskFile());
  state(f.validate(), 0, 'current');
  f.task(taskFile({ body: 'Changed again.' }));
  state(f.validate(), 3, 'replan-required');
});

test('a declared replan cites the current inputs and clears the block; a plain update does not launder them', t => {
  const f = project(t);
  let { plan } = f.create();
  const cited = plan.derived_from;
  f.task(taskFile({ body: 'Changed.' }));
  state(f.validate(), 3, 'replan-required');
  plan = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'Progress only', steps: steps(['build', 'completed', 'Build'], ['verify', 'in_progress', 'Verify']) })).plan;
  assert.deepEqual(plan.derived_from, cited);
  state(f.validate(), 5, 'blocked');
  plan = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'Replanned against the new task', replan: true })).plan;
  assert.notEqual(plan.derived_from.task_file_sha, cited.task_file_sha);
  state(f.validate(), 0, 'current');
  f.task(taskFile({ body: 'Changed twice.' }));
  state(f.validate(), 3, 'replan-required');
});

test('a record from before citations validates as no citations and passes, every time', t => {
  const f = project(t), created = f.create();
  const ledger = JSON.parse(readFileSync(created.record, 'utf8'));
  for (const p of ledger.revisions) delete p.derived_from;
  writeFileSync(created.record, `${JSON.stringify(ledger)}\n`);
  f.task(taskFile({ body: 'Changed.' }));
  for (let i = 0; i < 2; i++) state(f.validate(), 0, 'no-citations');
  const next = parsed(f.cli(mutation('update', created.plan), { writer: actor, reason: 'Progress', pr: 'pr:1' })).plan;
  assert.equal(next.derived_from, undefined);
});

test('a cited task file that disappeared is named as changed, never as a pass', t => {
  const f = project(t);
  f.create();
  rmSync(join(f.worktree, 'docs/backlog/t-fixture.md'));
  const out = state(f.validate(), 3, 'replan-required');
  assert.ok(out.changed.some(c => c.input === 'task_file_sha' && c.current === null));
});

test('validate refuses without an active plan, for a retired plan and for unknown options', t => {
  const f = project(t);
  assert.equal(f.validate().status, 4);
  const { plan } = f.create();
  assert.equal(f.cli(['validate', '--wrong']).status, 2);
  const retired = parsed(f.cli(mutation('retire', plan), { writer: actor, reason: 'Done' })).plan;
  assert.equal(f.validate().status, 4);
  assert.equal(f.validate(['--plan', retired.plan_id]).status, 4);
});

test('the mismatch count survives only in a disposable file: corrupt restarts it, unwritable refuses rather than passes', t => {
  const f = project(t), { record } = f.create();
  f.task(taskFile({ body: 'Changed.' }));
  state(f.validate(), 3, 'replan-required');
  const count = join(dirname(record), 'fence-state.json');
  writeFileSync(count, '{');
  state(f.validate(), 3, 'replan-required');
  rmSync(count);
  mkdirSync(join(count, 'blocker'), { recursive: true });
  const r = f.validate();
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /io/);
});

test('an update naming a step id twice is refused with exit 3 and leaves the record unchanged', t => {
  const f = project(t), { plan, record } = f.create(), before = readFileSync(record);
  fenced(f.cli(mutation('update', plan), { writer: actor, reason: 'Again', steps: steps(['build', 'in_progress'], ['verify', 'pending'], ['build', 'pending']) }), /step id build.*twice/);
  assert.deepEqual(readFileSync(record), before);
});

test('an update that only appends at the tail is refused; the same step with a real status change lands', t => {
  const f = project(t), { plan, record } = f.create(), before = readFileSync(record);
  const prior = [['build', 'in_progress', 'Build'], ['verify', 'pending', 'Verify']];
  fenced(f.cli(mutation('update', plan), { writer: actor, reason: 'Amend', steps: steps(...prior, ['note', 'pending', 'Amendment: also do this']) }), /only appends.*rewrite the status block/);
  assert.deepEqual(readFileSync(record), before);
  const next = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'Build done', steps: steps(['build', 'completed', 'Build'], ['verify', 'in_progress', 'Verify'], ['note', 'pending', 'Next thing']) })).plan;
  assert.deepEqual(next.steps.map(s => s.id), ['build', 'verify', 'note']);
});

test('Status or Next held twice is refused on update and on create', t => {
  const f = project(t), input = createInput();
  input.steps[0].text = '## Status\nBuilding';
  input.steps[1].text = '## Status\nVerifying';
  fenced(f.cli(firstCreate, input), /Status.*2 copies/);
  const { plan } = f.create();
  fenced(f.cli(mutation('update', plan), { writer: actor, reason: 'Next twice', goal: { text: 'Ship\n\n## Next\nOne\n\n## next\nTwo', source: plan.goal.source } }), /Next.*2 copies/);
  const single = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'One copy', goal: { text: 'Ship\n\n## Next\nOne', source: plan.goal.source } })).plan;
  assert.match(single.goal.text, /## Next/);
});

test('a pinned section changed without a declaration is refused; semantic_change or replan declares it', t => {
  const f = project(t), input = createInput();
  input.steps[0].text = 'Build\n\n## Pinned\nNever skip CI.\n\n## Notes\nFree text.';
  let { plan } = parsed(f.cli(firstCreate, input));
  const text = body => [{ id: 'build', text: body, status: 'in_progress' }, { id: 'verify', text: 'Verify', status: 'pending' }];
  fenced(f.cli(mutation('update', plan), { writer: actor, reason: 'Silent', steps: text('Build\n\n## Pinned\nSkip CI.\n\n## Notes\nFree text.') }), /pinned section.*build/i);
  fenced(f.cli(mutation('update', plan), { writer: actor, reason: 'Removed', steps: text('Build') }), /pinned section.*build/i);
  plan = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'Outside the section', steps: text('Build\n\n## Pinned\nNever skip CI.\n\n## Notes\nOther text.') })).plan;
  const declared = text('Build\n\n## Pinned\nRun CI twice.');
  declared[0].semantic_change = true;
  plan = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'Declared', steps: declared })).plan;
  assert.equal(plan.steps[0].semantic_revision, 2);
  plan = parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'Replanned', replan: true, steps: text('Build') })).plan;
  assert.equal(plan.steps[0].text, 'Build');
});

test('the fence is the CLI\'s: a native capture through the store may add a step at the tail', t => {
  const f = project(t), { plan } = f.create();
  const r = writePlan('update', { writer: actor, reason: 'Native task created', steps: steps(['build', 'in_progress', 'Build'], ['verify', 'pending', 'Verify'], ['native', 'pending', 'Native']) },
    { cwd: f.worktree, home: f.home, planId: plan.plan_id, expectedRevision: plan.revision });
  assert.equal(r.plan.steps.length, 3);
});

test('steps carry result and external_job_id: kept when omitted, cleared by null, no semantic change, bad values refused', t => {
  const f = project(t);
  let { plan } = f.create();
  const row = extra => ({ writer: actor, reason: 'Result', steps: [{ id: 'build', text: 'Build', status: 'completed', ...extra }, { id: 'verify', text: 'Verify', status: 'in_progress' }] });
  plan = parsed(f.cli(mutation('update', plan), row({ result: '§0a1b2c3 tests green', external_job_id: 'pr:1171' }))).plan;
  assert.equal(plan.steps[0].result, '§0a1b2c3 tests green');
  assert.equal(plan.steps[0].external_job_id, 'pr:1171');
  assert.equal(plan.steps[0].semantic_revision, 1);
  assert.equal(Object.hasOwn(plan.steps[1], 'result'), false);
  plan = parsed(f.cli(mutation('update', plan), row({}))).plan;
  assert.equal(plan.steps[0].result, '§0a1b2c3 tests green');
  plan = parsed(f.cli(mutation('update', plan), row({ result: null, external_job_id: null }))).plan;
  assert.equal(plan.steps[0].result, null);
  for (const bad of [{ result: 12 }, { result: ' ' }, { result: 'x'.repeat(513) }, { external_job_id: 1171 }, { external_job_id: 'has space' }]) {
    const r = f.cli(mutation('update', plan), row(bad));
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /invalid/);
  }
});

test('a malformed derived_from in the ledger is refused, not treated as no citations', t => {
  const f = project(t), { record, plan } = f.create();
  const ledger = JSON.parse(readFileSync(record, 'utf8'));
  ledger.revisions[0].derived_from = { ...plan.derived_from, task_file_sha: 'not-a-sha' };
  writeFileSync(record, `${JSON.stringify(ledger)}\n`);
  const r = f.validate();
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /derived_from/);
});

test('changedInputs compares only what was cited, and names template, pack and dependency deltas', () => {
  const cited = { task_file_sha: 'a', deps: { X: 'TODO', GONE: 'DONE' }, base_sha: null, kind_template_sha: 'k', pack_revision: 'p' };
  const current = { task_file_sha: 'a', deps: { X: 'TODO', NEW: 'TODO' }, base_sha: 'now', kind_template_sha: 'k2', pack_revision: 'p2' };
  assert.deepEqual(changedInputs(cited, current).map(c => c.input), ['deps.GONE', 'deps.NEW', 'kind_template_sha', 'pack_revision']);
  assert.deepEqual(changedInputs({ ...cited, deps: { X: 'TODO' } }, { ...cited, deps: null }).map(c => c.input), ['deps']);
  assert.deepEqual(changedInputs(cited, structuredClone(cited)), []);
});

test('refuseAmendment passes a no-op, a tombstone and a mid-list insertion, the rewrites an append is not', () => {
  const plan = (...rows) => ({ goal: { text: 'Goal' }, steps: rows.map(([id, status]) => ({ id, text: id, status, depends_on: [], native_ids: [], semantic_revision: 1, requirements_ref: null })) });
  const was = plan(['a', 'completed'], ['b', 'pending']);
  const passes = next => assert.doesNotThrow(() => refuseAmendment(was, next, {}));
  passes(plan(['a', 'completed'], ['b', 'pending']));
  passes(plan(['a', 'completed'], ['c', 'pending'], ['b', 'pending']));
  passes(plan(['a', 'completed'], ['c', 'pending'], ['b', 'deleted']));
  assert.throws(() => refuseAmendment(was, plan(['a', 'completed'], ['b', 'pending'], ['c', 'pending']), {}), /only appends/);
  assert.doesNotThrow(() => refuseAmendment(null, plan(['a', 'completed']), {}));
  assert.doesNotThrow(() => refuseRepeatedSteps({ steps: [{ text: 'no id' }, { text: 'no id' }] }));
  assert.throws(() => refuseRepeatedSteps({ steps: [{ id: 'a' }, { id: 'a' }] }), /twice/);
  assert.doesNotThrow(() => refuseRepeatedSteps({ pr: 'pr:1' }));
});
