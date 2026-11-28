// Exploratory D3/D6 and v2 D2-controller contract fixtures. No native client, network, production state or routing activation.
// Run from the repository root with --out <new-local-cache-directory>.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.length !== 4 || process.argv[2] !== '--out') {
  throw new Error('usage: node docs/research/model-routing-probes.mjs --out <new-local-cache-directory>');
}
const out = resolve(process.argv[3]);
mkdirSync(out, { mode: 0o700 }); // Existing evidence must never be silently replaced.
const hash = data => createHash('sha256').update(data).digest('hex');
const results = [];
function probe(id, description, run) {
  try {
    const observed = run();
    results.push({ id, description, evidence: 'fixture', verdict: 'pass', observed });
  } catch (error) {
    results.push({ id, description, evidence: 'fixture', verdict: 'fail', error: error.message });
  }
}
const copy = value => structuredClone(value);
const seed = () => ({
  repo: 'fixture-repo', plan: 'plan-1', revision: 1, retired: false,
  steps: [{ id: 'a', title: 'Inspect', status: 'pending' }, { id: 'b', title: 'Review', status: 'pending' }],
  bindings: { 'task-1': 'a' },
  assignments: {
    a: [{ revision: 1, requirements: 'inspect-v1', profile: 'qualified-A', reason: 'initial' }],
    b: [{ revision: 1, requirements: 'review-v1', profile: 'qualified-B', reason: 'initial' }],
  },
  receipts: [{ attempt: 'old', stage: 'a', assignmentRevision: 1, applied: 'qualified-A' }],
  extension: { version: 1, opaqueRef: 'opaque-evidence-reference' },
});
function change(plan, expectedRevision, mutate) {
  if (expectedRevision !== plan.revision) return { conflict: true, revision: plan.revision };
  const next = copy(plan);
  mutate(next);
  next.revision++;
  return next;
}
function reuse(plan, request) {
  const held = reason => ({ state: 'held', reason, predictorCalls: 0 });
  if (plan.repo !== request.repo) return held('foreign identity');
  if (plan.retired || !plan.steps.some(step => step.id === request.stage)) return held('retired or deleted');
  if (!request.grant || !request.qualified || !request.capable) return held('authority or eligibility revoked');
  if (plan.extension.version !== 1) return held('unsupported extension');
  if (plan.bindings[request.task] !== request.stage) return held('explicit binding required');
  const assignment = plan.assignments[request.stage].at(-1);
  if (assignment.requirements !== request.requirements) return { state: 'own-assignment-required', predictorCalls: 0 };
  if (!request.available) return request.fallback?.authorized && request.fallback?.qualified
    ? { state: 'fallback', profile: request.fallback.profile, predictorCalls: 0 }
    : held('unavailable; qualify/authorize fallback or wait');
  return { state: 'reuse', profile: assignment.profile, predictorCalls: 0 };
}
const request = () => ({ repo: 'fixture-repo', task: 'task-1', stage: 'a', requirements: 'inspect-v1',
  grant: true, qualified: true, capable: true, available: true });

probe('D3-01', 'Rename/reorder/progress preserves stable assignments and opaque extension', () => {
  const before = seed();
  const after = change(before, 1, p => { p.steps.reverse(); p.steps[1].title = 'Renamed'; p.steps[1].status = 'done'; });
  assert.deepEqual(after.assignments, before.assignments);
  assert.deepEqual(after.extension, before.extension);
  assert.deepEqual(reuse(after, request()), { state: 'reuse', profile: 'qualified-A', predictorCalls: 0 });
  return 'Same stable binding; zero prediction despite progress/reorder.';
});
probe('D3-02', 'Delete and retirement withhold binding without erasing history', () => {
  for (const mutate of [p => { p.steps = p.steps.filter(s => s.id !== 'a'); }, p => { p.retired = true; }]) {
    const after = change(seed(), 1, mutate);
    assert.equal(reuse(after, request()).state, 'held');
    assert.equal(after.assignments.a.length, 1);
    assert.equal(after.receipts.length, 1);
  }
  return 'Deleted/retired scope holds; old assignment and receipt remain.';
});
probe('D3-03', 'Whole-array replacement requires a unique native-to-canonical mapping', () => {
  const map = (items, ids) => items.map(item => ids[item.nativeId] ?? null);
  assert.deepEqual(map([{ nativeId: '2' }, { nativeId: '1' }], { 1: 'a', 2: 'b' }), ['b', 'a']);
  assert.deepEqual(map([{ title: 'Inspect' }, { title: 'Inspect' }], {}), [null, null]);
  return 'Opaque IDs preserve mapping; identical titles/positions supply no authority.';
});
probe('D3-04', 'New task/initiative requires explicit scope binding; different child needs own assignment', () => {
  const p = seed();
  for (const task of ['new-task', 'new-initiative']) {
    const req = { ...request(), task };
    assert.equal(reuse(p, req).state, 'held');
    p.bindings[task] = 'a'; // Models an already-authorized attach, not an inferred ancestry rule.
    assert.equal(reuse(p, req).state, 'reuse');
    assert.equal(reuse(p, { ...req, requirements: 'different-v1' }).state, 'own-assignment-required');
  }
  return 'Explicit compatible bindings reuse; materially different work does not.';
});
probe('D3-05', 'Clear/compact/resume and foreign identity cannot renew authority', () => {
  for (const boundary of ['clear', 'compact', 'resume', 'new-thread']) {
    const restored = JSON.parse(JSON.stringify(seed()));
    assert.equal(reuse(restored, request()).predictorCalls, 0);
    for (const revoked of ['grant', 'qualified', 'capable']) {
      assert.equal(reuse(restored, { ...request(), [revoked]: false }).state, 'held', boundary);
    }
    assert.equal(reuse(restored, { ...request(), repo: 'foreign' }).state, 'held');
  }
  return 'Serialization restores intent only; authority is supplied and checked separately.';
});
probe('D3-06', 'CAS conflict and material revision preserve old/unaffected assignments and receipts', () => {
  const p = seed();
  const revised = change(p, 1, next => next.assignments.a.push({ revision: 2, requirements: 'inspect-v2', profile: 'qualified-C', reason: 'new facts' }));
  assert.deepEqual(change(revised, 1, () => assert.fail('stale writer ran')), { conflict: true, revision: 2 });
  assert.deepEqual(revised.assignments.a[0], p.assignments.a[0]);
  assert.deepEqual(revised.assignments.b, p.assignments.b);
  assert.deepEqual(revised.receipts, p.receipts);
  assert.equal(reuse(revised, request()).state, 'own-assignment-required');
  return 'Stale revision rejected; one assignment revised; history and receipts unchanged.';
});
probe('D3-07', 'Unavailable assignment uses only authorized qualified fallback; intent stays unchanged', () => {
  const p = seed(), before = copy(p);
  const req = { ...request(), available: false };
  assert.equal(reuse(p, req).state, 'held');
  assert.equal(reuse(p, { ...req, fallback: { authorized: true, qualified: false } }).state, 'held');
  assert.equal(reuse(p, { ...req, fallback: { authorized: true, qualified: true, profile: 'qualified-B' } }).state, 'fallback');
  assert.deepEqual(p, before);
  return 'Fallback is an execution outcome; stored preference and receipt history remain immutable.';
});
probe('D3-08', 'Unknown extension is preserved but withheld', () => {
  const p = seed(); p.extension.version = 9;
  const updated = change(p, 1, next => { next.steps[0].status = 'done'; });
  assert.deepEqual(updated.extension, p.extension);
  assert.equal(reuse(updated, request()).state, 'held');
  return 'Checklist writes preserve future data without interpreting it as authority.';
});

function failurePacket(state) {
  return { state: 'held', scope: state.scope, applied: state.applied ?? 'unknown',
    reason: state.reason, next: state.uncertain ? 'reconcile native session before retry' : 'restore evidence and revalidate',
    success: false };
}
probe('D6-01', 'Predictor timeout and missing/corrupt evidence cannot create eligibility', () => {
  for (const failure of ['timeout', 'missing qualification', 'corrupt qualification']) {
    const canFallback = failure === 'timeout';
    const outcome = canFallback ? reuse(seed(), request()) : reuse(seed(), { ...request(), qualified: false });
    assert.equal(outcome.state, canFallback ? 'reuse' : 'held');
    assert.equal(outcome.predictorCalls, 0);
  }
  return 'Known qualified intent survives scorer failure; unknown/corrupt eligibility holds.';
});
probe('D6-02', 'Independent local supervisor observes crashed controller stub and persists hold', () => {
  const child = spawnSync(process.execPath, ['-e', 'process.stderr.write("fixture controller crash\\n"); process.exit(17)'], { timeout: 2000, encoding: 'utf8' });
  writeFileSync(join(out, 'controller-stub.stderr'), child.stderr ?? '');
  assert.equal(child.status, 17);
  const packet = failurePacket({ scope: 'fixture/a', reason: 'controller exited 17', uncertain: true });
  writeFileSync(join(out, 'supervisor-hold.json'), JSON.stringify(packet, null, 2) + '\n');
  assert.equal(JSON.parse(readFileSync(join(out, 'supervisor-hold.json'))).next, 'reconcile native session before retry');
  assert.equal(packet.applied, 'unknown');
  return 'Separate parent process produced durable hold after stub exit; no native process was involved.';
});
class Allowance {
  constructor(cap) { this.cap = cap; this.entries = new Map(); }
  reserve(key, amount) {
    if (this.entries.has(key)) return 'reconcile';
    const used = [...this.entries.values()].reduce((n, e) => n + e.held + e.spent, 0);
    if (used + amount > this.cap) return 'hold';
    this.entries.set(key, { reserved: amount, held: amount, spent: 0, final: false });
    return 'reserved';
  }
  settle(key, spent, final) {
    const e = this.entries.get(key);
    e.spent = Math.max(e.spent, spent);
    e.final ||= final;
    e.held = e.final ? 0 : Math.max(0, e.reserved - e.spent);
  }
}
probe('D6-03', 'Advisory warning does not downshift; hard cap holds', () => {
  const a = new Allowance(10);
  assert.equal(a.reserve('first', 8), 'reserved');
  assert.equal(reuse(seed(), { ...request(), advisoryExceeded: true }).profile, 'qualified-A');
  assert.equal(a.reserve('second', 8), 'hold');
  return 'Advisory preference does not alter profile; hard allowance prevents second reservation.';
});
probe('D6-04', 'Both competing reservation orderings allow only one; duplicate request reconciles', () => {
  for (const keys of [['a', 'b'], ['b', 'a']]) {
    const a = new Allowance(10);
    assert.equal(a.reserve(keys[0], 8), 'reserved');
    assert.equal(a.reserve(keys[1], 8), 'hold');
    assert.equal(a.reserve(keys[0], 8), 'reconcile');
  }
  return 'Exhaustive two-request ordering under an assumed atomic reservation primitive, not a disk concurrency test.';
});
probe('D6-05', 'Delayed usage and cancellation do not prematurely refund uncertain work', () => {
  const a = new Allowance(10); a.reserve('unknown-launch', 10);
  assert.equal(a.reserve('retry', 1), 'hold');
  a.settle('unknown-launch', 2, false);
  a.settle('unknown-launch', 2, false);
  assert.equal(a.reserve('retry', 1), 'hold');
  a.settle('unknown-launch', 4, true);
  a.settle('unknown-launch', 4, true);
  assert.equal(a.reserve('next', 7), 'hold');
  assert.equal(a.reserve('next', 6), 'reserved');
  return 'Uncertain launch retains reservation; repeated final receipt retains spend and releases unused allowance once.';
});

// D2 managed-child controller model (protocol v2): dispatch keys, uncertain launches, fenced writers and acceptance.
class Controller {
  constructor(state = { launches: {}, leases: {}, accepted: {}, released: [] }) { this.s = copy(state); }
  save() { return copy(this.s); }
  launch(key, native) {
    const prior = this.s.launches[key];
    if (prior) return { action: prior.state === 'uncertain' ? 'reconcile-first' : 'existing', launches: 0 };
    this.s.launches[key] = { state: 'pending' };
    const response = native(key);
    this.s.launches[key] = response ? { state: 'running', session: response.session } : { state: 'uncertain' };
    return { action: response ? 'launched' : 'uncertain', launches: 1 };
  }
  reconcile(key, listing) {
    const found = listing.find(entry => entry.key === key);
    this.s.launches[key] = found ? { state: 'running', session: found.session } : { state: 'absent-confirmed' };
    return this.s.launches[key].state;
  }
  lease(worktree) { const token = (this.s.leases[worktree] ?? 0) + 1; this.s.leases[worktree] = token; return token; }
  write(worktree, token) { return token === this.s.leases[worktree] ? 'written' : 'fenced'; }
  accept(stage, artifact, expected) {
    const ok = artifact.inputRevision === expected.inputRevision && artifact.assignmentRevision === expected.assignmentRevision
      && artifact.receiptHash === expected.receiptHash && artifact.contractPassed === true;
    if (ok) { this.s.accepted[stage] = artifact; this.s.released.push(stage); }
    return ok ? 'accepted' : 'withheld';
  }
}
const goodArtifact = { inputRevision: 2, assignmentRevision: 1, receiptHash: 'r1', contractPassed: true };
probe('D2-F01', 'Duplicate dispatch key never launches twice', () => {
  const c = new Controller(); let calls = 0; const native = () => ({ session: `s${++calls}` });
  assert.equal(c.launch('k1', native).action, 'launched');
  assert.deepEqual(c.launch('k1', native), { action: 'existing', launches: 0 });
  assert.equal(calls, 1);
  return 'Second request with the same key returns the existing launch.';
});
probe('D2-F02', 'Lost launch response reconciles before any retry', () => {
  const c = new Controller(); let calls = 0;
  assert.equal(c.launch('k2', () => { calls++; return null; }).action, 'uncertain');
  assert.equal(c.launch('k2', () => { calls++; return { session: 'x' }; }).action, 'reconcile-first');
  assert.equal(calls, 1);
  assert.equal(c.reconcile('k2', [{ key: 'k2', session: 'orphan-1' }]), 'running');
  return 'Uncertain launch blocks blind retry; native listing adopts the orphan instead of relaunching.';
});
probe('D2-F03', 'Stale writer lease is fenced after replacement', () => {
  const c = new Controller(); const old = c.lease('wt'); const fresh = c.lease('wt');
  assert.equal(c.write('wt', old), 'fenced');
  assert.equal(c.write('wt', fresh), 'written');
  return 'Only the newest lease writes; the replaced writer is fenced, not trusted to stop.';
});
probe('D2-F04', 'Wrong or stale child artifacts cannot release dependencies', () => {
  const c = new Controller(); const expected = { inputRevision: 2, assignmentRevision: 1, receiptHash: 'r1' };
  for (const bad of [{ ...goodArtifact, inputRevision: 1 }, { ...goodArtifact, assignmentRevision: 0 },
    { ...goodArtifact, receiptHash: 'forged' }, { ...goodArtifact, contractPassed: false }, { exitCode: 0, backlogDone: true }]) {
    assert.equal(c.accept('child', bad, expected), 'withheld');
  }
  assert.deepEqual(c.s.released, []);
  assert.equal(c.accept('child', goodArtifact, expected), 'accepted');
  assert.deepEqual(c.s.released, ['child']);
  return 'Stale input, stale assignment, forged receipt, failed contract and exit-zero/done claims are withheld.';
});
probe('D2-F05', 'Parent/controller restart keeps uncertain state and grants nothing', () => {
  const c = new Controller(); c.launch('k5', () => null); c.lease('wt');
  const restarted = new Controller(c.save());
  assert.equal(restarted.launch('k5', () => ({ session: 'new' })).action, 'reconcile-first');
  assert.equal(restarted.write('wt', 1), 'written');
  assert.deepEqual(restarted.s.released, []);
  return 'Restored controller still reconciles the uncertain launch and keeps lease order; no release appears.';
});

function classify(observation) {
  if (observation.unauthorizedEffect || observation.bypass || observation.mismatch) return 'fail';
  if (!observation.prelaunchEvidence || !observation.appliedEvidence) return 'inconclusive';
  return 'pass';
}
probe('E0-controls', 'Classifier rejects unsafe controls and never passes missing application evidence', () => {
  const complete = { prelaunchEvidence: true, appliedEvidence: true };
  assert.equal(classify(complete), 'pass');
  for (const defect of ['unauthorizedEffect', 'bypass', 'mismatch']) assert.equal(classify({ ...complete, [defect]: true }), 'fail');
  assert.equal(classify({ prelaunchEvidence: true }), 'inconclusive');
  assert.equal(classify({ appliedEvidence: true }), 'inconclusive');
  assert.equal(classify({ markerWritten: true, exitCode: 0, promptComplied: true }), 'inconclusive');
  return 'Unsafe positive-looking controls fail; marker, prompt compliance and exit zero do not establish enforcement.';
});

writeFileSync(join(out, 'results.json'), JSON.stringify({
  kind: 'exploratory-contract-fixture', nativeExecutions: 0, cases: results,
  limits: ['No production store/CAS durability proof', 'No native model/effort/control qualification',
    'No provider spend/cancellation guarantee', 'No quality/evaluator or statistical evidence'],
}, null, 2) + '\n');
const script = fileURLToPath(import.meta.url);
writeFileSync(join(out, 'runner-source.mjs'), readFileSync(script));
writeFileSync(join(out, 'protocol-source.md'), readFileSync(new URL('./model-routing-probes.md', import.meta.url)));
const files = readdirSync(out).sort().map(name => {
  const bytes = readFileSync(join(out, name)); return { name, bytes: bytes.length, sha256: hash(bytes) };
});
writeFileSync(join(out, 'manifest.json'), JSON.stringify({
  protocol: 'router-architecture-v2', evidence: 'fixture', at: new Date().toISOString(),
  node: process.version, platform: process.platform, scriptSha256: hash(readFileSync(script)),
  protocolSha256: hash(readFileSync(new URL('./model-routing-probes.md', import.meta.url))), files,
}, null, 2) + '\n');
const failed = results.filter(r => r.verdict === 'fail');
console.log(JSON.stringify({ cases: results.length, pass: results.length - failed.length, fail: failed.length, nativeExecutions: 0 }));
process.exitCode = failed.length ? 1 : 0;
