import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs, { readFileSync, linkSync } from 'node:fs';
import { transition, validatePlan, routingState } from '../lib/durable-plan.mjs';
import { readPlan, writePlan, validateLedger, planPaths, readBoundedJson } from '../lib/durable-plan-store.mjs';
import { fixture, actor, task, createInput, assignmentInput, firstCreate, mutation } from './helpers/durable-plan-fixture.mjs';

const identity = { repository: '/fixture/.git', worktree: '/fixture/work', git_dir: '/fixture/.git/worktrees/work' };
const initial = () => transition(null, 'create', createInput(), { identity, revision: 1, branch: 'fixture', planId: 'plan-fixture' });
const change = (p, op, data) => transition(p, op, { writer: actor, reason: 'Explicit revision', ...data }, { identity, revision: p.revision + 1 });
const check = (r, code = 0) => { assert.equal(r.status, code, r.stderr); return code === 0 ? JSON.parse(r.stdout) : r; };

test('goal provenance, current step, bindings and append-only revisions survive a fresh disk read', t => {
  const f = fixture(t), options = { cwd: f.worktree, home: f.home, expectedRevision: 0 };
  const a = writePlan('create', createInput(), options).plan;
  const b = writePlan('update', { writer: actor, reason: 'Build verified', steps: [{ id: 'build', text: 'Build', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'in_progress' }] }, { ...options, planId: a.plan_id, expectedRevision: 1 }).plan;
  const read = readPlan({ ...options, history: true }).revisions;
  assert.deepEqual(read, [a, b]);
  assert.deepEqual(b.goal, createInput().goal); assert.deepEqual(b.bindings, [task]);
  assert.equal(b.current_step, 'verify'); assert.equal(b.parent_revision, 1);
});

test('canonical worktrees with punctuation-colliding names remain isolated and inherited foreign Git facts are ignored', t => {
  const f = fixture(t);
  const a = check(f.cli(firstCreate, createInput())).plan;
  const b = check(f.cli(firstCreate, createInput(), f.other, { GIT_DIR: '/not/a/repo', GIT_WORK_TREE: f.worktree, ORBIT_MAIN: f.worktree })).plan;
  assert.equal(a.identity.repository, b.identity.repository);
  assert.notEqual(a.identity.worktree, b.identity.worktree);
  assert.notEqual(planPaths(a.identity, { home: f.home }).record, planPaths(b.identity, { home: f.home }).record);
  assert.equal(check(f.cli(['show', '--json'])).plan.plan_id, a.plan_id);
  assert.equal(check(f.cli(['show', '--json'], undefined, f.other)).plan.plan_id, b.plan_id);
});

test('concurrent actual CLI revision writers commit exactly one revision and reject the stale loser', async t => {
  const f = fixture(t), created = check(f.cli(firstCreate, createInput())), p = created.plan;
  const inputs = ['first', 'second', 'third', 'fourth'].map(pr => ({ writer: actor, reason: `Set ${pr}`, pr }));
  const results = await Promise.all(inputs.map(input => f.concurrent(mutation('update', p), input)));
  assert.equal(results.filter(r => r.status === 0).length, 1);
  for (const r of results.filter(r => r.status !== 0)) { assert.equal(r.status, 3, r.stderr); assert.match(r.stderr, /stale|conflict/); }
  const history = check(f.cli(['history', '--json'])).revisions;
  assert.equal(history.length, 2); assert.deepEqual(history[0], p);
  assert.equal(JSON.parse(readFileSync(created.record, 'utf8')).revisions.length, 2);
  assert.match(check(f.cli(mutation('update', p), inputs[0]), 3).stderr, /latest revision 2/);
});

test('a record replaced by a concurrent commit while it is being read is read, not refused as untrusted', t => {
  const f = fixture(t), options = { cwd: f.worktree, home: f.home, expectedRevision: 0 };
  const created = writePlan('create', createInput(), options);
  const open = fs.openSync;
  let replacement;
  t.mock.method(fs, 'openSync', (...args) => {
    const fd = open(...args);
    if (args[0] === created.record && !replacement) {
      replacement = true; // The writer also reads the record: intercept only the outer read.
      replacement = writePlan('update', { writer: actor, reason: 'Concurrent commit', pr: 'pr:2' },
        { ...options, planId: created.plan.plan_id, expectedRevision: 1 }).plan;
      assert.equal(fs.fstatSync(fd).nlink, 0);
    }
    return fd;
  });
  const ledger = readBoundedJson(created.record, undefined, { privateMode: true });
  assert.deepEqual(ledger.revisions, [created.plan, replacement]);
  validateLedger(ledger, created.plan.identity);
});

// T-MX9U7FATXA67: lstat resolves the path, then reads the inode's attributes; a rename landing between the two
// returns the replaced inode with nlink 0 (seen on Linux and macOS). A plan hook reading outside the writer lock
// printed "untrusted plan path" for it. The seam replays that: lstat keeps naming the replaced inode until the open.
test('a record replaced between its lstat and its open is read, not refused as an untrusted plan path', t => {
  const f = fixture(t), options = { cwd: f.worktree, home: f.home, expectedRevision: 0 };
  const created = writePlan('create', createInput(), options);
  const lstat = fs.lstatSync, open = fs.openSync;
  let replaced, replacement, writing = false, opened = false;
  t.mock.method(fs, 'lstatSync', (...args) => {
    if (args[0] !== created.record || writing || opened) return lstat(...args);
    if (!replaced) {
      const fd = open(created.record, fs.constants.O_RDONLY);
      writing = true;
      try {
        replacement = writePlan('update', { writer: actor, reason: 'Concurrent commit', pr: 'pr:2' },
          { ...options, planId: created.plan.plan_id, expectedRevision: 1 }).plan;
        replaced = fs.fstatSync(fd);
      } finally { writing = false; fs.closeSync(fd); }
      assert.equal(replaced.nlink, 0);
    }
    return replaced;
  });
  t.mock.method(fs, 'openSync', (...args) => { if (args[0] === created.record && !writing) opened = true; return open(...args); });
  const ledger = readBoundedJson(created.record, undefined, { privateMode: true });
  assert.ok(replaced, 'the seam ran');
  assert.deepEqual(ledger.revisions, [created.plan, replacement]);
  validateLedger(ledger, created.plan.identity);
});

test('a replaced record does not excuse a foreign or group-writable path: lstat nlink 0 still checks the rest', t => {
  const f = fixture(t);
  const created = writePlan('create', createInput(), { cwd: f.worktree, home: f.home, expectedRevision: 0 });
  const lstat = fs.lstatSync;
  for (const [field, value] of [['mode', 0o100620], ['uid', process.getuid() + 1]]) {
    t.mock.method(fs, 'lstatSync', (...args) => {
      const s = lstat(...args);
      if (args[0] !== created.record) return s;
      return Object.assign(Object.create(Object.getPrototypeOf(s)), s, { nlink: 0, [field]: value });
    });
    assert.throws(() => readBoundedJson(created.record, undefined, { privateMode: true }), /untrusted plan path/, field);
    fs.lstatSync.mock.restore();
  }
});

test('continuous record replacement bounds rereads and closes every opened snapshot', t => {
  const f = fixture(t), options = { cwd: f.worktree, home: f.home, expectedRevision: 0 };
  const created = writePlan('create', createInput(), options);
  const open = fs.openSync, snapshots = [], descriptors = [];
  let latest = created.plan, writing = false;
  t.mock.method(fs, 'openSync', (...args) => {
    const fd = open(...args);
    if (args[0] === created.record && !writing) {
      assert.ok(snapshots.length < 3, 'reader must stop after three opens');
      descriptors.push(fd);
      snapshots.push(latest);
      writing = true;
      try {
        latest = writePlan('update', { writer: actor, reason: 'Concurrent commit', pr: `pr:${latest.revision}` },
          { ...options, planId: latest.plan_id, expectedRevision: latest.revision }).plan;
      } finally { writing = false; }
      assert.equal(fs.fstatSync(fd).nlink, 0);
    }
    return fd;
  });
  const ledger = readBoundedJson(created.record, undefined, { privateMode: true });
  assert.equal(snapshots.length, 3);
  assert.deepEqual(ledger.revisions, snapshots);
  validateLedger(ledger, created.plan.identity);
  for (const fd of descriptors) assert.throws(() => fs.fstatSync(fd), { code: 'EBADF' });
});

test('a record with a second hard link is refused as untrusted', t => {
  const f = fixture(t);
  const created = writePlan('create', createInput(), { cwd: f.worktree, home: f.home, expectedRevision: 0 });
  const open = fs.openSync;
  t.mock.method(fs, 'openSync', (...args) => {
    const fd = open(...args);
    if (args[0] === created.record) linkSync(created.record, `${created.record}.link`);
    return fd;
  });
  assert.throws(() => readBoundedJson(created.record, undefined, { privateMode: true }), /untrusted record/);
  assert.equal(fs.statSync(created.record).nlink, 2);
  assert.throws(() => readBoundedJson(created.record, undefined, { privateMode: true }), /untrusted plan path/);
});

test('bounded input accepts readable files but refuses group/world write access', t => {
  const f = fixture(t), file = `${f.root}/input.json`;
  fs.writeFileSync(file, '{}');
  fs.chmodSync(file, 0o644);
  assert.deepEqual(readBoundedJson(file), {});
  assert.throws(() => readBoundedJson(file, undefined, { privateMode: true }), /untrusted plan path/);
  fs.chmodSync(file, 0o600);
  assert.deepEqual(readBoundedJson(file, undefined, { privateMode: true }), {});
  for (const mode of [0o620, 0o602]) {
    fs.chmodSync(file, mode);
    assert.throws(() => readBoundedJson(file), /untrusted plan path/);
  }
});

test('bounded input rechecks write permissions on the opened file and closes it on refusal', async t => {
  for (const mode of [0o620, 0o602]) await t.test(mode.toString(8), t => {
    const f = fixture(t), file = `${f.root}/input.json`;
    fs.writeFileSync(file, '{}', { mode: 0o600 });
    const open = fs.openSync;
    let opened;
    t.mock.method(fs, 'openSync', (...args) => {
      const fd = open(...args);
      if (args[0] === file) {
        opened = fd;
        fs.fchmodSync(fd, mode);
      }
      return fd;
    });
    assert.throws(() => readBoundedJson(file), /untrusted record/);
    assert.throws(() => fs.fstatSync(opened), { code: 'EBADF' });
  });
});

test('rename and reorder keep stable native ids and assignments; deletion retains a tombstone without remapping by title', () => {
  let p = initial();
  p = change(p, 'update', { steps: [{ id: 'build', text: 'Build', status: 'in_progress', native_ids: [{ provider: 'claude', session_id: 'native-one', task_id: '7' }] }, { id: 'verify', text: 'Verify', status: 'pending' }] });
  p = change(p, 'revise', { assignments: [assignmentInput(), assignmentInput('verify')] });
  const r = structuredClone(p.extensions.routing);
  p = change(p, 'update', { steps: [{ id: 'verify', text: 'Check results', status: 'pending' }, { id: 'build', text: 'Implement', status: 'completed' }] });
  assert.deepEqual(p.extensions.routing, r); assert.equal(p.steps[1].native_ids[0].task_id, '7');
  assert.equal(routingState(p, 'build', task), 'needs_revalidation');
  p = change(p, 'update', { steps: [{ id: 'verify', text: 'Check results', status: 'pending' }, { text: 'Implement', status: 'pending' }] });
  assert.equal(p.steps.find(s => s.id === 'build').status, 'deleted');
  assert.equal(routingState(p, 'build'), 'invalidated');
  assert.equal(routingState(p, p.steps[1].id), 'unassigned');
  assert.deepEqual(p.extensions.routing, r);
  assert.throws(() => change(p, 'update', { steps: [{ id: 'build', text: 'Build', status: 'pending' }] }), /cannot be revived/);
});

test('semantic replans invalidate only affected intent; explicit revisions retain history and unaffected assignments', () => {
  let p = change(initial(), 'revise', { assignments: [assignmentInput(), assignmentInput('verify')] });
  const before = structuredClone(p.extensions.routing.assignments);
  p = change(p, 'update', { steps: [{ id: 'build', text: 'Build different requirements', status: 'pending', semantic_change: true }, { id: 'verify', text: 'Verify', status: 'pending' }] });
  assert.equal(routingState(p, 'build'), 'needs_revision'); assert.equal(routingState(p, 'verify'), 'needs_revalidation');
  assert.throws(() => change(p, 'revise', { assignments: [assignmentInput()] }), /current live step revision/);
  p = change(p, 'revise', { assignments: [{ ...assignmentInput(), step_revision: 2, policy_ref: 'policy:v2', requested: { provider: 'codex', model: 'fixture-other', effort: 'medium' } }] });
  assert.deepEqual(p.extensions.routing.assignments.slice(0, 2), before);
  assert.equal(p.extensions.routing.assignments[2].decision_revision, 2);
  assert.equal(routingState(p, 'build'), 'needs_revalidation');
});

test('requested intent is separate from immutable attempt references and observed actuals', () => {
  let p = change(initial(), 'revise', { assignments: [assignmentInput()] });
  const intent = structuredClone(p.extensions.routing.assignments);
  const receipt = { attempt_id: 'attempt-one', dispatch_key: 'dispatch-one', step_id: 'build', decision_revision: 1, receipt_ref: 'receipt:one', actual: { provider: 'codex', model: 'actual-model', effort: null }, observation: 'mismatch' };
  p = change(p, 'receipt', { receipt });
  assert.deepEqual(p.extensions.routing.assignments, intent); assert.deepEqual(p.extensions.routing.receipts, [receipt]);
  assert.throws(() => change(p, 'receipt', { receipt: { ...receipt, actual: null, observation: 'unknown' } }), /immutable/);
  assert.throws(() => change(p, 'receipt', { receipt: { ...receipt, attempt_id: 'two', decision_revision: 2 } }), /unknown assignment/);
  p = change(p, 'revise', { assignments: [assignmentInput()] });
  assert.deepEqual(p.extensions.routing.receipts, [receipt]);
});

test('a profile records an Orbit roster model id with its bracketed context suffix, and nothing looser', () => {
  const bracketed = { ...assignmentInput(), requested: { provider: 'claude', model: 'claude-opus-5-5[1m]', effort: null } };
  assert.equal(change(initial(), 'revise', { assignments: [bracketed] }).extensions.routing.assignments[0].requested.model, 'claude-opus-5-5[1m]');
  for (const model of ['claude opus', '[1m]', 'model;rm']) {
    assert.throws(() => change(initial(), 'revise', { assignments: [{ ...bracketed, requested: { ...bracketed.requested, model } }] }), /invalid model\/effort profile/);
  }
});

test('explicit new-task/session attachment does not inherit another binding or grant execution authority', () => {
  let p = change(initial(), 'revise', { assignments: [assignmentInput()] });
  const nextTask = { kind: 'task', id: 'T-NEXT' }, nextWriter = { provider: 'mirror', session_id: 'new-session' };
  assert.throws(() => change(p, 'update', { writer: nextWriter, pr: '1' }), /not attached/);
  p = change(p, 'attach', { writer: nextWriter, binding: nextTask });
  assert.equal(routingState(p, 'build', nextTask), 'unassigned');
  assert.equal(routingState(p, 'build', task), 'needs_revalidation');
  assert.throws(() => change(p, 'revise', { assignments: [{ ...assignmentInput(), binding: { kind: 'task', id: 'T-FOREIGN' } }] }), /foreign assignment binding/);
  const restored = validatePlan(JSON.parse(JSON.stringify(p)), identity);
  assert.equal(routingState(restored, 'build', task), 'needs_revalidation');
  assert.equal(change(p, 'update', { writer: { session_id: actor.session_id, provider: actor.provider }, pr: 'pr:2' }).pr, 'pr:2');
});

test('two bindings keep their own latest routing state on the same step', () => {
  const nextTask = { kind: 'task', id: 'T-NEXT' };
  let p = change(initial(), 'attach', { binding: nextTask });
  for (const binding of [task, nextTask]) p = change(p, 'revise', { assignments: [{ ...assignmentInput(), binding }] });
  for (const binding of [task, nextTask]) assert.equal(routingState(p, 'build', binding), 'needs_revalidation');
  assert.equal(routingState(p, 'build', { kind: 'task', id: 'T-FOREIGN' }), 'unassigned');

  p = change(p, 'update', { steps: [{ id: 'build', text: 'Changed requirements', status: 'in_progress', semantic_change: true }] });
  p = change(p, 'revise', { assignments: [{ ...assignmentInput(), step_revision: 2 }] });
  assert.equal(routingState(p, 'build', task), 'needs_revalidation');
  assert.equal(routingState(p, 'build', nextTask), 'needs_revision', 'another binding cannot refresh stale intent');
  assert.equal(routingState(p, 'build'), 'needs_revalidation', 'unscoped reads still use the latest step decision');
});

test('unknown extensions and unsupported routing versions survive unrelated updates without interpretation', () => {
  const input = createInput(); input.extensions = { future: { version: 3, refs: ['opaque:one'], detail: { accepted: false } }, routing: { version: 9, opaque_ref: 'future-routing:1' } };
  let p = transition(null, 'create', input, { identity, revision: 1, branch: 'fixture' });
  const ext = structuredClone(p.extensions);
  p = change(p, 'update', { pr: 'pr:42' });
  assert.deepEqual(p.extensions, ext); assert.equal(routingState(p, 'build'), 'unsupported');
  assert.throws(() => change(p, 'revise', { assignments: [assignmentInput()] }), /unsupported routing version/);
  assert.throws(() => change(p, 'update', { extensions: {} }), /unknown field/);
});

test('retirement followed by new task creates a fresh plan identity and preserves all old revisions', t => {
  const f = fixture(t);
  const a = check(f.cli(firstCreate, createInput())).plan;
  const retired = check(f.cli(mutation('retire', a), { writer: actor, reason: 'Task accepted independently of checklist' })).plan;
  assert.equal(retired.lifecycle, 'retired'); assert.equal(retired.steps[0].status, 'in_progress');
  check(f.cli(['show', '--json']), 4);
  const next = createInput(); next.bindings = [{ kind: 'task', id: 'T-NEXT' }];
  const b = check(f.cli(mutation('create', retired), next)).plan;
  assert.notEqual(a.plan_id, b.plan_id); assert.equal(b.revision, 3);
  assert.deepEqual(check(f.cli(['history', '--plan', a.plan_id, '--json'])).revisions, [a, retired]);
  assert.deepEqual(b.extensions, {});
});

test('failed replacement leaves the previous plan active; successful replacement retires and creates atomically', t => {
  const f = fixture(t), created = check(f.cli(firstCreate, createInput())), p = created.plan;
  const bytes = readFileSync(created.record);
  check(f.cli(mutation('replace', p), { ...createInput(), goal: null }), 2);
  assert.deepEqual(readFileSync(created.record), bytes);
  const next = check(f.cli(mutation('replace', p), createInput())).plan;
  const ledger = JSON.parse(readFileSync(created.record));
  assert.deepEqual(ledger.revisions.map(x => x.lifecycle), ['active', 'retired', 'active']);
  assert.notEqual(next.plan_id, p.plan_id);
});

test('native event retries are idempotent but changed payload, foreign plan and retired event replay are refused', t => {
  const f = fixture(t), p = check(f.cli(firstCreate, createInput())).plan;
  const input = { writer: actor, reason: 'Successful native event', event_id: 'event-one', pr: 'pr:1' };
  const a = check(f.cli(mutation('update', p), input));
  const bytes = readFileSync(a.record);
  assert.equal(check(f.cli(mutation('update', p), input)).replayed, true);
  assert.deepEqual(readFileSync(a.record), bytes);
  check(f.cli(mutation('update', p), { ...input, pr: 'pr:2' }), 3);
  check(f.cli(mutation('update', { ...p, plan_id: 'foreign' }), input), 3);
  check(f.cli(mutation('retire', a.plan), { writer: actor, reason: 'Retire' }));
  check(f.cli(mutation('update', p), input), 3);
});

test('invalid graphs, duplicate native mappings, unsupported versions and foreign identities fail closed', () => {
  const p = initial();
  assert.throws(() => validatePlan({ ...p, version: 2 }), /unsupported/);
  assert.throws(() => validatePlan(p, { ...identity, worktree: '/foreign' }), /foreign/);
  assert.throws(() => change(p, 'update', { steps: [{ id: 'a', text: 'A', status: 'pending', depends_on: ['b'] }, { id: 'b', text: 'B', status: 'pending', depends_on: ['a'] }] }), /cyclic/);
  const native_ids = [{ provider: 'codex', session_id: 's', task_id: '1' }];
  assert.throws(() => change(p, 'update', { steps: [{ id: 'a', text: 'A', status: 'pending', native_ids }, { id: 'b', text: 'B', status: 'pending', native_ids }] }), /duplicate identity/);
});

test('goal, requirement and dependency revisions invalidate intent while a stale assignment CAS preserves bytes', t => {
  let p = change(initial(), 'revise', { assignments: [assignmentInput(), assignmentInput('verify')] });
  const goalChanged = change(p, 'update', { goal: { text: 'New requirement', source: { kind: 'task', ref: 'requirements:v2' } } });
  for (const id of ['build', 'verify']) assert.equal(routingState(goalChanged, id), 'needs_revision');
  const dependencyChanged = change(p, 'update', { steps: [{ id: 'build', text: 'Build', status: 'pending' }, { id: 'verify', text: 'Verify', status: 'pending', depends_on: [] }] });
  assert.equal(routingState(dependencyChanged, 'verify'), 'needs_revision');
  const requirementChanged = change(p, 'update', { steps: [{ id: 'build', text: 'Build', status: 'pending', requirements_ref: 'req:2' }, { id: 'verify', text: 'Verify', status: 'pending' }] });
  assert.equal(routingState(requirementChanged, 'build'), 'needs_revision');
  const f = fixture(t), created = check(f.cli(firstCreate, createInput()));
  p = check(f.cli(mutation('revise', created.plan), { writer: actor, reason: 'Assign', assignments: [assignmentInput()] })).plan;
  const bytes = readFileSync(created.record);
  check(f.cli(mutation('revise', created.plan), { writer: actor, reason: 'Stale decision', assignments: [assignmentInput()] }), 3);
  assert.deepEqual(readFileSync(created.record), bytes);
  assert.equal(p.extensions.routing.assignments.length, 1);
});

test('ledger validation rejects dropped steps and rewritten receipt/assignment history', () => {
  const a = initial(), b = change(a, 'revise', { assignments: [assignmentInput()] });
  const c = change(b, 'update', { pr: 'pr:1' });
  const ledger = { version: 1, identity, revisions: [a, b, c] };
  assert.deepEqual(validateLedger(ledger, identity), ledger);
  const lost = structuredClone(ledger); lost.revisions[2].steps.pop();
  assert.throws(() => validateLedger(lost, identity), /lost stable step/);
  const rewritten = structuredClone(ledger); rewritten.revisions[2].extensions.routing.assignments[0].policy_ref = 'policy:forged';
  assert.throws(() => validateLedger(rewritten, identity), /immutable routing history/);
});

test('detached HEAD worktrees keep canonical ownership and explicit branch metadata', t => {
  const f = fixture(t); f.git(['checkout', '--detach'], f.worktree);
  const p = check(f.cli(firstCreate, createInput())).plan;
  assert.equal(p.identity.worktree, f.worktree); assert.match(p.branch, /^detached:/);
});
