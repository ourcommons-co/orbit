// AC3 (T-MVYYJT2CVD48): one collector projects canonical plans for the in-tab view through the shared observer
// (lib/backlog-state.mjs, ops/backlog_observer.mjs): no per-tab transcript scan, no network, no archive copy.
// The projection summarises the latest revision and what it changed; identity and version gaps leave the last good
// projection marked stale; reads are bounded by the store's limits; a replaced record (the store's atomic rename)
// is re-read; subscribers share one collector and survive its restart; PR checks carry the checked head and time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fixture as planFixture, createInput, firstCreate, mutation, actor, assignmentInput } from './helpers/durable-plan-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { PlanObservations, recordPath, worktreeIdentity, summarize, diffRevisions, selectPlan } from '../lib/durable-plan-observations.mjs';
import { checkPr } from '../ops/durable_plan_view.mjs';
import { LIMITS } from '../lib/durable-plan.mjs';

/** The plan fixture with a minimal adopted config the shared observer validates (no backlog CLI to stub). */
function fixture(t, { liveIndex = true } = {}) {
  const f = planFixture(t);
  writeFileSync(join(f.main, '.orbit/config.json'), JSON.stringify({ orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] }, ...(liveIndex ? {} : { backlog: { liveIndex: { enabled: false } } }) }));
  return f;
}

const ROOT = resolve(import.meta.dirname, '..');
const VIEW = join(ROOT, 'ops/durable_plan_view.mjs');
const parsed = r => { assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };

/** A plan with a routing assignment, a completed step, a renamed one and a new one: three revisions of history. */
function seeded(t) {
  const f = fixture(t);
  let p = parsed(f.cli(firstCreate, createInput())).plan;
  p = parsed(f.cli(mutation('revise', p), { writer: actor, reason: 'Qualified explicit choice', assignments: [assignmentInput()] })).plan;
  p = parsed(f.cli(mutation('update', p), { writer: actor, reason: 'Build done, verify next', steps: [
    { id: 'build', text: 'Build it', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'in_progress' }, { id: 'ship', text: 'Ship', status: 'pending', depends_on: ['verify'] },
  ] })).plan;
  const common = f.git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const wt = { path: f.worktree, head: f.git(['rev-parse', 'HEAD']), branch: 'first' };
  const other = { path: f.other, head: f.git(['rev-parse', 'HEAD']), branch: 'second' };
  return { f, plan: p, common, wt, other, engine: new PlanObservations({ home: f.home }) };
}

test('the projection names the goal, live steps, current step, what the revision changed and the routing stage, never the full history', t => {
  const { f, plan, common, wt, engine } = seeded(t);
  const ledger = JSON.parse(readFileSync(recordPath(worktreeIdentity(common, wt.path), f.home), 'utf8'));
  const s = summarize(ledger);
  assert.equal(s.plan_id, plan.plan_id); assert.equal(s.revision, 3); assert.equal(s.lifecycle, 'active'); assert.equal(s.current_step, 'verify');
  assert.deepEqual(s.steps.map(x => [x.id, x.status]), [['build', 'completed'], ['verify', 'in_progress'], ['ship', 'pending']]);
  assert.deepEqual(s.change, { from: 2, operation: 'update', added: ['ship'], removed: [], reordered: false, renamed: ['build'], status: [{ id: 'build', from: 'in_progress', to: 'completed' }, { id: 'verify', from: 'pending', to: 'in_progress' }], semantic: [], goal: false, new: false });
  assert.equal(s.routing.supported, true); assert.equal(s.routing.stages.length, 1);
  const [stage] = s.routing.stages;
  assert.equal(stage.step_id, 'build'); assert.equal(stage.current, false); assert.equal(stage.state, 'needs_revalidation');
  assert.deepEqual(stage.requested, { provider: 'codex', model: 'fixture-model', effort: 'high' }); assert.equal(stage.receipt, null);
  assert.deepEqual(stage.provenance, { kind: 'operator', ref: 'decision:fixture' });
  assert.ok(!('revisions' in s && Array.isArray(s.revisions)), 'no history array'); assert.equal(s.revisions, 3);
  assert.ok(!JSON.stringify(s).includes('request_hash'), 'store internals are not projected');
  // The first revision is a new plan; a retire is a lifecycle change with no step change.
  assert.equal(diffRevisions(null, ledger.revisions[0]).new, true);
  const o = engine.observe(common, wt);
  assert.equal(o.state, 'fresh'); assert.equal(o.branch, 'first'); assert.equal(o.head, wt.head); assert.equal(o.plan.revision, 3);
  assert.ok(o.record.endsWith('record.json')); assert.ok(o.sourceRevision && o.verifiedAt && o.observedAt);
});

test('a worktree without a record is none, an unchanged record is reused without a read, a replaced record is re-read', t => {
  const { f, plan, common, wt, other, engine } = seeded(t);
  let snap = engine.collect(common, [wt, other]);
  assert.equal(snap.state, 'fresh'); assert.equal(snap.generation, 1);
  assert.deepEqual(snap.plans.map(p => p.state), ['fresh', 'none']);
  assert.equal(selectPlan(snap, f.worktree).plan.plan_id, plan.plan_id); assert.equal(selectPlan(snap, f.other).plan, null);
  const reads = engine.stats.reads;
  snap = engine.collect(common, [wt, other]);
  assert.equal(engine.stats.reads, reads); assert.equal(engine.stats.reuses, 1); assert.equal(snap.generation, 2);
  // The store commits by rename: a new identity stamp, one more bounded read, the new revision.
  parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'ship it', steps: [{ id: 'build', text: 'Build it', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'completed' }, { id: 'ship', text: 'Ship', status: 'in_progress' }] }));
  snap = engine.collect(common, [wt, other]);
  assert.equal(engine.stats.reads, reads + 1); assert.equal(selectPlan(snap, f.worktree).plan.revision, 4); assert.equal(selectPlan(snap, f.worktree).plan.current_step, 'ship');
  assert.ok(engine.stats.bytes <= 2 * statSync(selectPlan(snap, f.worktree).record).size + 65536, 'bytes read stay near the record size');
});

test('identity and version gaps, corrupt bytes and an oversized record produce stale or unavailable state, keep the last good plan and stay within the read bound', t => {
  const { f, common, wt, other, engine } = seeded(t);
  const record = recordPath(worktreeIdentity(common, wt.path), f.home);
  const good = engine.observe(common, wt);
  // Identity gap: another worktree's record copied under this one's key is foreign, never shown as that worktree's plan.
  const foreign = recordPath(worktreeIdentity(common, other.path), f.home);
  mkdirSync(join(foreign, '..'), { recursive: true, mode: 0o700 });
  copyFileSync(record, foreign); chmodSync(foreign, 0o600);
  const stolen = engine.observe(common, other);
  assert.equal(stolen.state, 'unavailable'); assert.equal(stolen.plan, null); assert.match(stolen.error, /foreign/);
  // Version gap: an unsupported ledger version keeps the last good projection, marked stale.
  const bytes = readFileSync(record, 'utf8');
  writeFileSync(record, bytes.replace('"version":1', '"version":2'));
  let o = engine.observe(common, wt);
  assert.equal(o.state, 'stale'); assert.equal(o.plan.revision, good.plan.revision); assert.match(o.error, /unsupported|foreign/); assert.equal(o.verifiedAt, good.verifiedAt);
  // Corrupt bytes: the same.
  writeFileSync(record, bytes); truncateSync(record, 40);
  o = engine.observe(common, wt);
  assert.equal(o.state, 'stale'); assert.equal(o.plan.revision, good.plan.revision); assert.match(o.error, /corrupt/);
  // Oversized: refused by size before any read; the read bound is the store's record limit.
  const read = engine.stats.reads, counted = engine.stats.bytes;
  truncateSync(record, LIMITS.record + 1);
  o = engine.observe(common, wt);
  assert.equal(o.state, 'stale'); assert.match(o.error, /byte limit/); assert.equal(engine.stats.reads, read); assert.equal(engine.stats.bytes, counted);
  // Restored bytes: fresh again, from one read.
  writeFileSync(record, bytes);
  o = engine.observe(common, wt);
  assert.equal(o.state, 'fresh'); assert.equal(o.error, null); assert.equal(o.plan.revision, good.plan.revision);
  const snap = engine.collect(common, [wt, other]);
  assert.equal(snap.state, 'stale', 'one degraded worktree degrades the snapshot'); assert.equal(snap.diagnostics.degraded, 1);
});

test('worktreeIdentity never runs git in the worktree and refuses a symlinked or foreign marker', t => {
  const { f, common, wt } = seeded(t);
  const id = worktreeIdentity(common, wt.path);
  assert.equal(id.repository, common); assert.equal(id.worktree, f.worktree); assert.ok(id.git_dir.startsWith(join(common, 'worktrees/')));
  const main = worktreeIdentity(common, f.main);
  assert.equal(main.git_dir, common);
  const src = readFileSync(join(ROOT, 'lib/durable-plan-observations.mjs'), 'utf8');
  assert.ok(!/execFile|spawn|child_process/.test(src), 'the collector starts no process');
  assert.ok(!/node:net|node:http|fetch\(/.test(src), 'the collector touches no network');
  const rogue = join(f.root, 'rogue'); mkdirSync(rogue); writeFileSync(join(rogue, '.git'), `gitdir: ${f.root}\n`);
  assert.throws(() => worktreeIdentity(common, rogue), /foreign/);
});

function run(args, env, { stream = false } = {}) {
  const child = spawn(process.execPath, [join(ROOT, 'ops/backlog_state.mjs'), ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  if (stream) return child;
  return new Promise((res, rej) => {
    let out = '', err = ''; child.stdout.on('data', b => out += b); child.stderr.on('data', b => err += b);
    child.on('exit', code => code ? rej(new Error(err)) : res(JSON.parse(out))); child.on('error', rej);
  });
}
const nextLine = (child, pred, ms = 15000) => new Promise((res, rej) => {
  let buffer = ''; const timer = setTimeout(() => rej(new Error(`no matching line within ${ms} ms: ${buffer.slice(-400)}`)), ms);
  const onData = b => {
    buffer += b;
    for (;;) {
      const i = buffer.indexOf('\n'); if (i < 0) return;
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      let value; try { value = JSON.parse(line); } catch { continue; }
      if (pred(value)) { clearTimeout(timer); child.stdout.off('data', onData); res(value); return; }
    }
  };
  child.stdout.on('data', onData);
});

test('two subscribers share one collector and both see a revision; the collector restarts with the same authority; no transcript or archive is read', async t => {
  const { f, plan, wt } = seeded(t);
  const env = { ...f.env, ORBIT_BACKLOG_READ_TEST: process.env.ORBIT_BACKLOG_READ_TEST ?? '' };
  if (!env.ORBIT_BACKLOG_READ_TEST) delete env.ORBIT_BACKLOG_READ_TEST;
  const first = await run(['plan', '--json', '--repo', f.worktree], env);
  const owner = first.owner;
  t.after(() => { try { process.kill(owner.pid, 'SIGTERM'); } catch { /* ended */ } });
  assert.equal(first.state, 'fresh'); assert.equal(selectPlan(first, f.worktree).plan.revision, 3);
  assert.equal(selectPlan(first, f.other).state, 'none');
  const a = run(['plan', '--json', '--watch', '--repo', f.worktree], env, { stream: true });
  const b = run(['plan', '--json', '--watch', '--repo', f.other], env, { stream: true });
  t.after(() => { a.kill(); b.kill(); });
  await Promise.all([nextLine(a, v => v.generation), nextLine(b, v => v.generation)]);
  const seen = Promise.all([nextLine(a, v => selectPlan(v, f.worktree)?.plan?.revision === 4), nextLine(b, v => selectPlan(v, f.worktree)?.plan?.revision === 4)]);
  parsed(f.cli(mutation('update', plan), { writer: actor, reason: 'ship it', steps: [{ id: 'build', text: 'Build it', status: 'completed' }, { id: 'verify', text: 'Verify', status: 'completed' }, { id: 'ship', text: 'Ship', status: 'in_progress' }] }));
  const [va, vb] = await seen;
  assert.equal(va.owner.token, owner.token); assert.equal(vb.owner.token, owner.token, 'one collector fans out to both tabs');
  assert.equal(selectPlan(va, f.worktree).plan.current_step, 'ship');
  // Collector restart: the disposable owner goes; the next request starts another, with the record's revision intact.
  process.kill(owner.pid, 'SIGTERM');
  for (let i = 0; i < 100; i++) { try { process.kill(owner.pid, 0); await new Promise(r => setTimeout(r, 50)); } catch { break; } }
  const again = await run(['plan', '--json', '--repo', f.worktree], env);
  t.after(() => { try { process.kill(again.owner.pid, 'SIGTERM'); } catch { /* ended */ } });
  assert.notEqual(again.owner.token, owner.token); assert.equal(selectPlan(again, f.worktree).plan.revision, 4);
  assert.equal(again.generation, 1, 'a fresh collector, not a copied cache');
  const observer = readFileSync(join(ROOT, 'ops/backlog_observer.mjs'), 'utf8');
  const planBlock = observer.slice(observer.indexOf('async function planRefresh'), observer.indexOf('function invalidate('));
  assert.ok(!/transcript|\.jsonl|archive/.test(planBlock), 'the plan collector reads no transcript or archive');
  assert.match(observer, /\['plan', 'plan-watch'\]/);
});

test('a PR check carries the checked head, ci state and observation time; offline or missing gh is an error, never a guess', () => {
  const now = 1_700_000_000_000;
  const rows = JSON.stringify([{ number: 123, headRefOid: 'abc1234def', statusCheckRollup: [{ name: 'ci-ok', status: 'COMPLETED', conclusion: 'SUCCESS' }] }]);
  const calls = [];
  const ok = checkPr('/tmp', 'feat/x', { now, run: (cmd, args, opts) => { calls.push([cmd, args, opts.cwd]); return rows; } });
  assert.deepEqual(ok, { number: 123, head: 'abc1234def', ci: 'unknown', checkedAt: now, error: null }, 'the view command parses ci only through lib/status when loaded: standalone it stays unknown');
  assert.deepEqual(calls[0][0], 'gh'); assert.ok(calls[0][1].includes('--head') && calls[0][1].includes('feat/x'));
  const offline = checkPr('/tmp', 'feat/x', { now, run: () => { throw Object.assign(new Error('spawn gh ENOENT'), { code: 'ENOENT' }); } });
  assert.equal(offline.ci, null); assert.equal(offline.head, null); assert.equal(offline.error, 'gh unavailable'); assert.equal(offline.checkedAt, now);
  const failed = checkPr('/tmp', 'feat/x', { now, run: () => { throw new Error('exit 1'); } });
  assert.match(failed.error, /offline|not authenticated/);
  const none = checkPr('/tmp', 'feat/x', { now, run: () => '[]' });
  assert.equal(none.number, null); assert.equal(none.error, null); assert.equal(none.checkedAt, now);
  assert.match(checkPr('/tmp', 'detached:abc', { now, run: () => rows }).error, /no branch/);
  const view = spawnExited(process.execPath, [VIEW, '--once', '--json', '--cwd', ROOT], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: '/nonexistent-home-for-plan-view' } });
  assert.equal(view.status, 0, view.stderr);
  assert.ok(!/gh /.test(view.stderr), 'a once frame never calls gh');
});
