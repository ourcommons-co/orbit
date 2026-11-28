// AC1 and AC6 (T-MVYYJT2CVD48): the in-tab plan view as pure functions over fixture snapshots (ops/durable_plan_view.mjs).
// Goal, named done/current/remaining steps, revision and change, worktree and branch, task ids, PR and check state,
// stale/unavailable/conflict labels; unknown checks never read as passed; terminal controls are escaped; rendering
// writes nothing. With routing observations: requested versus observed model and effort for the current stage,
// provenance and revision, unknown and mismatch, the router/supervisor packet or the explicit evidence gap, and a
// stored preference never shown as applied. The module selects no route.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { fixture, createInput, firstCreate } from './helpers/durable-plan-fixture.mjs';
import { render, safe, ago, changeText, prText, stageLines, packetLines, GLYPH } from '../ops/durable_plan_view.mjs';
import { failurePacket } from '../lib/router/supervisor.mjs';
import { textCols } from '../ops/markdown_view.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const NOW = Date.parse('2026-11-03T12:00:00.000Z');
const plain = s => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
const step = (id, text, status, extra = {}) => ({ id, text, status, depends_on: [], semantic_revision: 1, native: 0, ...extra });
const change = (extra = {}) => ({ from: 6, operation: 'update', added: [], removed: [], reordered: false, renamed: [], status: [], semantic: [], goal: false, new: false, ...extra });

/** A fixture projection: the collector's shape (lib/durable-plan-observations.mjs), hand-built. */
function projection(extra = {}, planExtra = {}) {
  const plan = planExtra === null ? null : {
    plan_id: 'plan-1', revision: 7, parent_revision: 6, lifecycle: 'active', branch: 'feat/research-plan', pr: '#123',
    goal: { text: 'restore the current plan safely', source: { kind: 'task', ref: 'RS-EXAMPLE' } },
    bindings: [{ kind: 'task', id: 'RS-EXAMPLE' }], attachments: [], writer: { provider: 'claude', session_id: 's@1' },
    created_at: '2026-11-03T10:00:00.000Z', updated_at: '2026-11-03T11:59:00.000Z', event: { operation: 'update', reason: 'progress' },
    current_step: 'verify', steps: [step('seed', 'seed read', 'completed'), step('verify', 'verify reset behavior', 'in_progress'), step('compare', 'compare options', 'pending', { depends_on: ['verify'] }), step('write', 'write evidence', 'pending')],
    deleted: 0, revisions: 7, change: change({ added: ['write'] }), routing: null, ...planExtra,
  };
  return { schemaVersion: 1, worktree: '/tmp/wt/research-plan', branch: 'feat/research-plan', head: 'abc1234567890', record: '/tmp/state-root/.local/state/orbit/plans/r/w/record.json',
    state: 'fresh', error: null, sourceRevision: '1:2:3:4:5', verifiedAt: NOW - 20000, observedAt: NOW - 20000, plan, ...extra };
}
const assignment = (extra = {}) => ({ step_id: 'verify', current: true, state: 'needs_revalidation', requested: { provider: 'codex', model: 'qualified-profile', effort: 'high' },
  decision_revision: 2, plan_revision: 5, step_revision: 1, mode: 'fixed', operator_lock: true, provenance: { kind: 'operator', ref: 'decision:one' }, scope: 'task acceptance v1', role: 'implementation',
  binding: { kind: 'task', id: 'RS-EXAMPLE' }, policy_ref: 'policy:v1', qualification_ref: 'qualification:v1', acceptance_ref: 'acceptance:v1', reason: 'chosen', receipt: null, ...extra });
const routing = (stage = assignment(), extra = {}) => ({ version: 1, supported: true, stages: [stage], withheld: [], receipts: stage.receipt ? 1 : 0, ...extra });

test('compact and full views render goal, named done/current/remaining steps, revision and change, worktree, branch, task ids and PR state', () => {
  const sources = { plan: projection(), pr: { number: 123, head: 'abc1234567890', ci: 'pending', checkedAt: NOW - 20000, error: null } };
  const compact = render(sources, { width: 100, mode: 'compact', now: NOW }).lines.map(plain);
  assert.equal(compact.length, 4);
  assert.match(compact[0], /^Goal: restore the current plan safely · plan r7 · r6→ \+1 step \[write\]$/);
  assert.match(compact[1], /^✓ seed read ▶ verify reset behavior · left: compare options; write evidence$/);
  assert.match(compact[2], /^worktree: research-plan · branch feat\/research-plan · task: RS-EXAMPLE$/);
  assert.match(compact[3], /^PR #123 · head abc1234 · checks pending · checked 20s ago$/);
  const full = render(sources, { width: 100, mode: 'full', now: NOW }).lines.map(plain);
  const text = full.join('\n');
  assert.match(text, /Steps \(1 done, current, 2 left\)/);
  assert.match(text, new RegExp(`${GLYPH.completed} \\[seed\\] seed read`)); assert.match(text, new RegExp(`${GLYPH.in_progress} \\[verify\\] verify reset behavior`));
  assert.match(text, new RegExp(`${GLYPH.pending} \\[compare\\] compare options · after verify`));
  assert.match(text, /source task:RS-EXAMPLE · plan plan-1/); assert.match(text, /^  r7: r6→ \+1 step \[write\]$/m); assert.match(text, /\/tmp\/wt\/research-plan/); assert.match(text, /record \/tmp\/state-root/);
  assert.match(text, /plan r7 · claude · updated 1m ago · observed 20s ago/);
  assert.ok(!/\d+ of \d+/.test(text), 'no bare X of N');
  // Names, not counts, for every change kind.
  assert.equal(changeText(change({ removed: ['a', 'b'], reordered: true, renamed: ['c'], status: [{ id: 'd', from: 'pending', to: 'in_progress' }], goal: true, semantic: ['e'] })),
    'r6→ goal changed · −2 steps [a, b] · reordered · [d] pending→in_progress · renamed [c] · requirements changed [e]');
  assert.equal(changeText(change({ operation: 'attach' })), 'r6→ attach');
  assert.equal(changeText({ new: true, operation: 'create' }), 'new plan');
  assert.equal(changeText({ new: true, operation: 'replace' }), 'new plan (replace)');
});

test('an initial empty plan has no current step; a mid-work replan shows inserted, removed and reordered steps and a retired plan says so', () => {
  const empty = render({ plan: projection({}, { steps: [], current_step: null, change: { new: true, operation: 'create' } }) }, { width: 100, mode: 'compact', now: NOW }).lines.map(plain);
  assert.match(empty[0], /plan r7 · new plan/); assert.match(empty[1], /^✓ none ▶ current not selected · left: none$/);
  const full = render({ plan: projection({}, { steps: [], current_step: null }) }, { width: 100, now: NOW }).lines.map(plain).join('\n');
  assert.match(full, /current step: not selected/); assert.match(full, /Steps \(0 done, no current step, 0 left\)/);
  const replan = render({ plan: projection({}, { change: change({ added: ['write'], removed: ['old'], reordered: true, semantic: ['verify'] }), deleted: 1 }) }, { width: 160, now: NOW }).lines.map(plain).join('\n');
  assert.match(replan, /r6→ \+1 step \[write\] · −1 step \[old\] · reordered · requirements changed \[verify\]/); assert.match(replan, /1 deleted/);
  const retired = render({ plan: projection({}, { lifecycle: 'retired' }) }, { width: 100, mode: 'compact', now: NOW }).lines.map(plain);
  assert.match(retired[0], /· retired$/); assert.match(retired[2], /· retired$/);
  assert.match(render({ plan: projection({}, { steps: [step('a', 'x', 'blocked')], current_step: null }) }, { width: 100, now: NOW }).lines.map(plain).join('\n'), /⊘ \[a\] x \(blocked\)/);
});

test('stale, unavailable, none and conflict labels: branch and backlog association mismatches are visible, never silently resolved', () => {
  const stale = render({ plan: projection({ state: 'stale', error: 'corrupt JSON record', verifiedAt: NOW - 300000 }) }, { width: 120, mode: 'compact', now: NOW }).lines.map(plain);
  assert.match(stale[0], /· STALE$/);
  const staleFull = render({ plan: projection({ state: 'stale', error: 'corrupt JSON record', verifiedAt: NOW - 300000 }) }, { width: 160, now: NOW }).lines.map(plain).join('\n');
  assert.match(staleFull, /STALE: corrupt JSON record \(last good r7, verified 5m ago\)/);
  const unavailable = render({ plan: projection({ state: 'unavailable', error: 'foreign Git directory' }, null) }, { width: 100, now: NOW }).lines.map(plain);
  assert.match(unavailable[0], /^plan unavailable: foreign Git directory$/); assert.match(unavailable[1], /worktree: research-plan · branch feat\/research-plan/);
  assert.deepEqual(render({ plan: projection({ state: 'none' }, null) }, { width: 100, mode: 'compact', now: NOW }).lines, [], 'the status line stays silent without a plan');
  assert.match(render({ plan: projection({ state: 'none' }, null) }, { width: 100, now: NOW }).lines[0], /plan: none for this worktree \(orbit plan create\)/);
  assert.match(render({}, { width: 100, now: NOW }).lines[0], /plan: no observation/);
  const conflict = render({ plan: projection({ branch: 'feat/other' }), backlog: { tasks: ['T-ANOTHER'], state: 'fresh' } }, { width: 200, mode: 'compact', now: NOW }).lines.map(plain);
  assert.match(conflict[2], /plan branch feat\/research-plan ≠ worktree feat\/other · backlog associates T-ANOTHER with this worktree/);
  const degraded = render({ plan: projection(), backlog: { tasks: [], state: 'unavailable', error: 'custom adapter' } }, { width: 200, now: NOW }).lines.map(plain).join('\n');
  assert.match(degraded, /backlog association unavailable: custom adapter/);
  assert.ok(!/≠/.test(render({ plan: projection({ branch: 'detached:abc1234' }) }, { width: 200, mode: 'compact', now: NOW }).lines.join('\n')), 'a detached head is not a branch conflict');
});

test('PR and check state: unknown, missing, offline and an older checked head never read as passed; passed needs the worktree head', () => {
  const plan = projection().plan, head = 'abc1234567890';
  assert.equal(prText(plan, null, head, NOW), 'PR #123 · checks unknown (not checked here)');
  assert.equal(prText({ ...plan, pr: null }, null, head, NOW), 'PR: none recorded · checks unknown (not checked here)');
  assert.equal(prText(plan, { number: 123, head, ci: 'success', checkedAt: NOW - 5000, error: null }, head, NOW), 'PR #123 · head abc1234 · checks passed · checked 5s ago');
  assert.equal(prText(plan, { number: 123, head: 'ffff123456789', ci: 'success', checkedAt: NOW - 5000, error: null }, head, NOW), 'PR #123 · head ffff123 ≠ worktree abc1234 (stale) · checks passed for an older head · checked 5s ago');
  assert.equal(prText(plan, { number: 123, head, ci: 'failure', checkedAt: NOW - 65000, error: null }, head, NOW), 'PR #123 · head abc1234 · checks failed · checked 1m ago');
  assert.equal(prText(plan, { number: 123, head, ci: 'missing', checkedAt: NOW, error: null }, head, NOW), 'PR #123 · head abc1234 · no ci-ok check · checked 0s ago');
  assert.equal(prText(plan, { number: 123, head, ci: 'unknown', checkedAt: NOW, error: null }, head, NOW), 'PR #123 · head abc1234 · checks unknown · checked 0s ago');
  assert.equal(prText(plan, { number: null, head: null, ci: null, checkedAt: NOW, error: 'gh unavailable' }, head, NOW), 'PR #123 · checks unknown (gh unavailable)');
  assert.equal(prText(plan, { number: null, head: null, ci: null, checkedAt: NOW - 1000, error: null }, head, NOW), 'PR #123 · checks unknown (no open PR found, checked 1s ago)');
  for (const ci of ['pending', 'unknown', 'missing', 'cancelled', null, 'weird']) {
    const line = prText(plan, { number: 1, head, ci, checkedAt: NOW, error: null }, head, NOW);
    assert.ok(!/passed/.test(line), `${ci} never passed: ${line}`);
  }
  assert.equal(ago(NOW + 1000, NOW), 'unknown'); assert.equal(ago(null, NOW), 'unknown'); assert.equal(ago(NOW - 90000000, NOW), '1d ago'); assert.equal(ago('2026-11-03T09:00:00.000Z', NOW), '3h ago');
});

test('terminal control text is escaped, lengths are bounded and the geometry holds at narrow and wide widths', () => {
  const nasty = 'red \x1b[31mtext\x1b[0m ‮bidi \x07bell \u0085nel';
  assert.equal(safe(nasty), 'red \\x1b[31mtext\\x1b[0m \\u202ebidi \\x07bell \\x85nel');
  assert.equal(safe('a\tb\nc'), 'a b c'); assert.equal(safe('x'.repeat(5000)).length, 4096);
  const p = projection({ branch: 'feat/\x1b[2J' }, { goal: { text: nasty, source: { kind: 'task', ref: 'T\x1b]0;title\x07' } }, steps: [step('s⁦', 'step \x1b[H text', 'in_progress')], current_step: 's⁦' });
  for (const mode of ['compact', 'full']) {
    const lines = render({ plan: p, pr: { number: 1, head: 'abc', ci: 'pending', checkedAt: NOW, error: 'oops \x1b[31m' } }, { width: 200, mode, now: NOW }).lines;
    const text = lines.join('\n');
    assert.ok(lines.every(l => !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(l)), `${mode}: no raw control`); assert.match(text, /\\x1b\[31m/); assert.match(text, /\\u202e/);
  }
  const wide = render({ plan: projection() }, { width: 200, mode: 'full', now: NOW }).lines;
  assert.ok(wide.every(l => !l.endsWith('…')), 'nothing cut at 200 columns');
  for (const width of [20, 24, 40]) {
    for (const mode of ['compact', 'full']) {
      const out = render({ plan: projection({}, { routing: routing() }), packet: failurePacket({ work: 'T-1', status: 'held', scope: 'routed launch', failure: { code: 'x', detail: 'y'.repeat(300) }, recommendation: 'z' }) }, { width, mode, now: NOW });
      assert.equal(out.width, width);
      assert.ok(out.lines.every(l => textCols(l) <= width), `${mode} at ${width}: every line fits`);
      assert.ok(out.lines.some(l => l.endsWith('…')), `${mode} at ${width}: long lines are cut with an ellipsis`);
      if (mode === 'compact') assert.ok(out.lines.length <= 5, 'the status line segment is at most five lines');
    }
  }
  assert.equal(render({ plan: projection() }, { width: 5, mode: 'compact', now: NOW }).width, 20, 'width is floored at 20');
  assert.equal(render({ plan: projection() }, { width: 10000, mode: 'compact', now: NOW }).width, 400, 'and capped');
  const many = projection({}, { steps: Array.from({ length: 256 }, (_, i) => step(`s${i}`, `step ${i}`, 'pending')), current_step: null });
  assert.ok(render({ plan: many, packet: failurePacket({ work: 'w', status: 'held', scope: 's', failure: { code: 'c', detail: 'd' }, evidence: Array(200).fill('e'), recommendation: 'r' }) }, { width: 80, now: NOW }).lines.length <= 120, 'the full view is bounded');
});

test('routing: requested versus observed for the current stage, provenance and revision, unknown and mismatch; a stored preference is never shown as applied', () => {
  const harness = { harness: 'claude', model: 'claude-opus-5-5', activity: 'working', observedAt: NOW - 5000 };
  const intent = render({ plan: projection({}, { routing: routing() }), harness }, { width: 200, now: NOW }).lines.map(plain).join('\n');
  assert.match(intent, /stage \[verify\]: requested codex\/qualified-profile\/high · r2 fixed locked · operator:decision:one · needs revalidation/);
  assert.match(intent, /applied: unknown \(no execution receipt\)/);
  assert.match(intent, /observed live: claude\/claude-opus-5-5 \(effort not observed\) · working · 5s ago · evidence of a process, not an applied decision/);
  assert.match(intent, /decision: none recorded \(evidence gap: no router or supervisor packet\)/);
  assert.ok(!/applied: codex/.test(intent), 'the requested profile is never presented as applied');
  const compact = render({ plan: projection({}, { routing: routing() }), harness }, { width: 300, mode: 'compact', now: NOW }).lines.map(plain);
  assert.equal(compact.length, 5); assert.match(compact[4], /^stage \[verify\]: requested codex\/qualified-profile\/high · r2 fixed locked · needs revalidation · applied: unknown \(no execution receipt\)$/);
  // Unknown applied effort: a confirmed receipt whose actual effort is null.
  const effortUnknown = render({ plan: projection({}, { routing: routing(assignment({ receipt: { attempt_id: 'a1', dispatch_key: 'd1', decision_revision: 2, receipt_ref: 'receipt:a1', actual: { provider: 'codex', model: 'qualified-profile', effort: null }, observation: 'confirmed' } })) }) }, { width: 200, now: NOW }).lines.map(plain).join('\n');
  assert.match(effortUnknown, /applied: codex\/qualified-profile\/effort unknown · receipt a1 · effort unknown/);
  // An unknown observation stays unknown even with a claimed actual.
  const claimed = render({ plan: projection({}, { routing: routing(assignment({ receipt: { attempt_id: 'a2', dispatch_key: 'd1', decision_revision: 2, receipt_ref: 'r', actual: { provider: 'codex', model: 'qualified-profile', effort: 'high' }, observation: 'unknown' } })) }) }, { width: 200, now: NOW }).lines.map(plain).join('\n');
  assert.match(claimed, /applied: unknown · receipt a2 observation unknown \(claimed codex\/qualified-profile\/high\)/);
  // Mismatch: the receipt's actual differs from the requested profile.
  const mismatch = render({ plan: projection({}, { routing: routing(assignment({ receipt: { attempt_id: 'a3', dispatch_key: 'd1', decision_revision: 2, receipt_ref: 'r', actual: { provider: 'claude', model: 'claude-opus-5-5', effort: 'low' }, observation: 'mismatch' } })) }) }, { width: 200, now: NOW }).lines.map(plain).join('\n');
  assert.match(mismatch, /applied: claude\/claude-opus-5-5\/low · receipt a3 · MISMATCH with requested/);
  // Stale choice after a replan, a withheld assignment for a deleted step, an unsupported version, no assignment.
  const stale = render({ plan: projection({}, { routing: routing(assignment({ state: 'needs_revision' }), { withheld: ['old'] }) }) }, { width: 200, now: NOW }).lines.map(plain).join('\n');
  assert.match(stale, /stale: needs revision after replan/); assert.match(stale, /withheld: assignments for deleted steps \[old\]/);
  assert.match(render({ plan: projection({}, { routing: { version: 2, supported: false, stages: [], withheld: [], receipts: 0 } }) }, { width: 200, now: NOW }).lines.map(plain).join('\n'), /routing: extension v2 unsupported · preserved, nothing eligible/);
  assert.match(render({ plan: projection({}, { routing: routing(assignment({ step_id: 'seed', current: false })) }) }, { width: 200, now: NOW }).lines.map(plain).join('\n'), /stage \[verify\]: no assignment recorded/);
  assert.deepEqual(stageLines(projection().plan, harness, NOW), [], 'an ordinary plan without routing renders no routing section');
  assert.ok(!/Routing|decision:/.test(render({ plan: projection(), harness }, { width: 200, now: NOW }).lines.join('\n')));
  assert.match(render({ plan: projection({}, { routing: routing() }) }, { width: 200, now: NOW }).lines.map(plain).join('\n'), /observed live: no harness observation/);
});

test('the router/supervisor packet renders every fixture state with its reason and next step, or the explicit evidence gap; nothing here recommends or grants', () => {
  const packet = (status, code, detail, extra = {}) => failurePacket({ work: 'T-ROUTE', parent: 'EN-1', step: 'verify', attempt: 'a7', status, scope: 'routed launch', failure: { code, detail }, recommendation: 'reconcile the attempt by its dispatch key and native receipt before any relaunch', ...extra });
  const cases = {
    'qualified fallback': packet('fallback', 'fallback-used', 'the qualified fallback fb-1 covers this request', { applied: { harness: 'claude', model: 'claude-sonnet-5-5', effort: 'medium' }, evidence: ['predictor-timeout: no answer within 2000 ms'] }),
    'predictor unavailable': packet('held', 'predictor-timeout', 'no answer within 2000 ms', { missing: 'a predictor answer or an authorized fallback' }),
    'controller unavailable': packet('held', 'controller-exited', 'the controller 4242 exited without completing'),
    'hard-cap hold': packet('held', 'recovery-cap', '2 of 2 recovery attempts used', { alternatives: ['stop'], exclusions: ['repair: recovery-cap'] }),
    'advisory warning': packet('warning', 'drift-unknown', 'the harness build for claude/claude-opus-5-5@high is not observed; requalify before automatic use', { applied: { harness: 'claude', model: 'claude-opus-5-5', effort: 'high' } }),
    'unknown applied effort': packet('held', 'interception-missing', 'no guard event by the deadline', { applied: { harness: 'codex', model: 'qualified-profile', effort: null } }),
  };
  for (const [name, p] of Object.entries(cases)) {
    const lines = packetLines(p, routing());
    const text = lines.join('\n');
    assert.match(text, new RegExp(`^decision: ${p.status.toUpperCase()} T-ROUTE step verify attempt a7 \\(routed launch\\)`), name);
    assert.match(text, new RegExp(`${p.status === 'warning' ? 'warning' : 'failure'}: ${p.failure.code}: `), name);
    assert.match(text, /next: reconcile the attempt/, name); assert.match(text, /a recommendation is not a launch grant/, name);
    assert.ok(!/launch_grant: true/.test(text));
  }
  assert.match(packetLines(cases['qualified fallback'], routing()).join('\n'), /applied: claude\/claude-sonnet-5-5\/medium/);
  assert.match(packetLines(cases['unknown applied effort'], routing()).join('\n'), /applied: codex\/qualified-profile\/effort unknown/);
  assert.match(packetLines(cases['predictor unavailable'], routing()).join('\n'), /missing: a predictor answer or an authorized fallback/);
  assert.match(packetLines(cases['hard-cap hold'], routing()).join('\n'), /alternative: stop\n  excluded: repair: recovery-cap/);
  assert.match(packetLines(cases['controller unavailable'], routing()).join('\n'), /applied: unknown/);
  assert.match(packetLines({ ...cases['predictor unavailable'], recommendation: null }, routing()).join('\n'), /next: no supported recommendation \(evidence gap\)/);
  assert.deepEqual(packetLines(null, routing()), ['decision: none recorded (evidence gap: no router or supervisor packet)']);
  assert.deepEqual(packetLines(null, null), []);
  const src = readFileSync(join(ROOT, 'ops/durable_plan_view.mjs'), 'utf8');
  assert.ok(!/router\/(controller|assignments|fallback|eligibility)|resolveStage|route\(/.test(src), 'the view imports no selector and selects nothing');
  assert.ok(!/writeFileSync|writePlan|mkdirSync|renameSync/.test(src), 'the view writes nothing');
});

test('rendering writes nothing: the frame command against a real fixture plan leaves the state tree and worktree unchanged', t => {
  const f = fixture(t);
  const r = f.cli(firstCreate, createInput()); assert.equal(r.status, 0, r.stderr);
  const digest = dir => {
    const out = new Map();
    const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) out.set(p, `${statSync(p).mtimeMs} ${createHash('sha256').update(readFileSync(p)).digest('hex')}`); } };
    walk(dir); return out;
  };
  const before = digest(f.root);
  for (const args of [['--once', '--compact', '--no-pr'], ['--once', '--full'], ['--once', '--json']]) {
    const v = spawnExited(process.execPath, [join(ROOT, 'ops/durable_plan_view.mjs'), ...args, '--width', '90', '--cwd', f.worktree], { env: f.env, encoding: 'utf8' });
    assert.equal(v.status, 0, v.stderr); assert.match(v.stdout, /Ship the fixture/);
    assert.ok(!/\x1b\[2J|\x1b\[H/.test(v.stdout), 'a frame never clears a screen');
  }
  const cli = f.cli(['view', '--once', '--compact', '--cwd', f.worktree]);
  assert.equal(cli.status, 0, cli.stderr); assert.match(cli.stdout, /^Goal: Ship the fixture · plan r1 · new plan/);
  assert.deepEqual(digest(f.root), before, 'nothing written');
  const bad = spawnExited(process.execPath, [join(ROOT, 'ops/durable_plan_view.mjs'), '--bogus'], { env: f.env, encoding: 'utf8' });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /unknown option/);
});
