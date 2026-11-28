// Shared plan observations (docs/OPS-MENU.md, "PLAN: the agent tab's durable plan"; docs/DURABLE-PLAN.md). One
// collector projects every worktree's canonical plan record (lib/durable-plan-store.mjs) into a bounded summary the
// in-tab view renders: goal, live steps, current step, what changed since the previous revision, bindings, PR text
// and the latest routing intent and receipt per stage. It is a disposable projection: the record stays authority,
// rebuilding this cache cannot lose it, and nothing here writes, scans a transcript or touches the network.
//
// Reads are bounded by the store's limits and reuse the last projection while a record's identity stamp is
// unchanged. A record that stops validating (foreign identity, an unsupported version, corrupt bytes, an oversized
// file) keeps the last good projection marked stale, with the error; a worktree that never had one is `none`.
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { LIMITS, PlanError, readBoundedJson, validateLedger } from './durable-plan-store.mjs';
import { routingState } from './durable-plan.mjs';

export const PLAN_PROJECTION_VERSION = 1;
const hash = x => createHash('sha256').update(x).digest('hex');
export const stamp = st => `${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`;
const real = p => { try { return realpathSync(p); } catch { return null; } };

/** The record path the store would use for this identity: the same hashes, no Git call, no directory creation. */
export function recordPath(identity, home = homedir()) {
  const base = real(home) ?? home;
  return join(base, '.local', 'state', 'orbit', 'plans', hash(identity.repository), hash(identity.worktree), 'record.json');
}

/**
 * A worktree's canonical identity from the repository's common directory and its `.git` marker alone: a directory
 * is the main worktree, a `gitdir:` file names a linked one. No `git -C <worktree>` runs, so the collector never
 * reads as working there (ops/agent_holds.mjs).
 */
export function worktreeIdentity(repository, path) {
  const worktree = real(path);
  if (!worktree) throw new PlanError('invalid', 'worktree is gone');
  const marker = join(worktree, '.git');
  const st = lstatSync(marker);
  if (st.isSymbolicLink()) throw new PlanError('invalid', 'symlink Git ownership marker');
  let git_dir;
  if (st.isDirectory()) git_dir = real(marker);
  else {
    const m = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(marker, 'utf8').slice(0, 4096));
    if (!m) throw new PlanError('invalid', 'unreadable Git worktree marker');
    git_dir = real(m[1].startsWith('/') ? m[1] : join(worktree, m[1]));
  }
  if (!git_dir) throw new PlanError('invalid', 'missing Git directory');
  if (git_dir !== repository && !git_dir.startsWith(`${join(repository, 'worktrees')}/`)) throw new PlanError('invalid', 'foreign Git directory');
  return { repository, worktree, git_dir };
}

const profile = p => (p ? { provider: p.provider, model: p.model, effort: p.effort ?? null } : null);

/** What changed between two revisions of one plan: named steps, never a bare count. */
export function diffRevisions(previous, plan) {
  if (!previous || previous.plan_id !== plan.plan_id) return { from: null, operation: plan.event.operation, added: [], removed: [], reordered: false, renamed: [], status: [], goal: false, new: true };
  const live = p => p.steps.filter(s => s.status !== 'deleted');
  const before = live(previous), after = live(plan);
  const was = new Map(before.map(s => [s.id, s]));
  const added = after.filter(s => !was.has(s.id)).map(s => s.id);
  const removed = before.filter(s => !after.some(x => x.id === s.id)).map(s => s.id);
  const kept = after.filter(s => was.has(s.id));
  const order = before.filter(s => after.some(x => x.id === s.id)).map(s => s.id);
  return {
    from: previous.revision, operation: plan.event.operation, added, removed,
    reordered: JSON.stringify(kept.map(s => s.id)) !== JSON.stringify(order),
    renamed: kept.filter(s => s.text !== was.get(s.id).text).map(s => s.id),
    status: kept.filter(s => s.status !== was.get(s.id).status).map(s => ({ id: s.id, from: was.get(s.id).status, to: s.status })),
    semantic: kept.filter(s => s.semantic_revision !== was.get(s.id).semantic_revision).map(s => s.id),
    goal: previous.goal.text !== plan.goal.text || previous.goal.source.ref !== plan.goal.source.ref,
    new: false,
  };
}

/** Routing intent and receipts per live stage, as recorded: states are advisory and never execution eligibility. */
export function projectRouting(plan) {
  const r = plan.extensions?.routing;
  if (!r) return null;
  if (r.version !== 1) return { version: r.version, supported: false, stages: [], withheld: [], receipts: 0 };
  const stages = [];
  for (const s of plan.steps.filter(x => x.status !== 'deleted')) {
    const a = r.assignments.findLast(x => x.step_id === s.id);
    if (!a) continue;
    const receipt = r.receipts.findLast(x => x.step_id === s.id) ?? null;
    stages.push({
      step_id: s.id, current: s.id === plan.current_step, state: routingState(plan, s.id),
      requested: profile(a.requested), decision_revision: a.decision_revision, plan_revision: a.plan_revision, step_revision: a.step_revision,
      mode: a.mode, operator_lock: a.operator_lock, provenance: { kind: a.provenance.kind, ref: a.provenance.ref }, scope: a.scope, role: a.role,
      binding: { kind: a.binding.kind, id: a.binding.id }, policy_ref: a.policy_ref, qualification_ref: a.qualification_ref, acceptance_ref: a.acceptance_ref, reason: a.reason,
      receipt: receipt ? { attempt_id: receipt.attempt_id, dispatch_key: receipt.dispatch_key, decision_revision: receipt.decision_revision, receipt_ref: receipt.receipt_ref, actual: profile(receipt.actual), observation: receipt.observation } : null,
    });
  }
  const withheld = [...new Set(r.assignments.map(a => a.step_id).filter(id => plan.steps.find(s => s.id === id)?.status === 'deleted'))];
  return { version: 1, supported: true, stages, withheld, receipts: r.receipts.length };
}

/** The bounded summary of a validated ledger's latest plan: the view's data, never the full history. */
export function summarize(ledger) {
  const plan = ledger.revisions.at(-1);
  if (!plan) return null;
  const previous = ledger.revisions.findLast(p => p.revision < plan.revision && p.plan_id === plan.plan_id) ?? null;
  const live = plan.steps.filter(s => s.status !== 'deleted');
  return {
    plan_id: plan.plan_id, revision: plan.revision, parent_revision: plan.parent_revision, lifecycle: plan.lifecycle,
    branch: plan.branch, pr: plan.pr, goal: { text: plan.goal.text, source: { kind: plan.goal.source.kind, ref: plan.goal.source.ref } },
    bindings: plan.bindings.map(b => ({ kind: b.kind, id: b.id })),
    attachments: plan.attachments.map(a => ({ provider: a.writer.provider, session_id: a.writer.session_id, binding: `${a.binding.kind}:${a.binding.id}` })),
    writer: { provider: plan.writer.provider, session_id: plan.writer.session_id }, created_at: plan.created_at, updated_at: plan.updated_at,
    event: { operation: plan.event.operation, reason: plan.event.reason },
    current_step: plan.current_step,
    steps: live.map(s => ({ id: s.id, text: s.text, status: s.status, depends_on: [...s.depends_on], semantic_revision: s.semantic_revision, native: s.native_ids.length })),
    deleted: plan.steps.length - live.length, revisions: ledger.revisions.length,
    change: diffRevisions(previous, plan), routing: projectRouting(plan),
  };
}

/**
 * The collector: `collect(common, worktrees)` projects each worktree's record. `worktrees` are `{ path, head,
 * branch }` rows from `git worktree list` (lib/backlog-index.mjs worktreeRecords). Pure over the filesystem it is
 * given: no Git process, no network, no writes.
 */
export class PlanObservations {
  constructor({ home = homedir(), now = Date.now } = {}) {
    this.home = home; this.now = now; this.entries = new Map(); this.generation = 0;
    this.stats = { reads: 0, bytes: 0, reuses: 0, failures: 0 };
  }
  /** One worktree's projection. The last good plan survives a failed read as `stale`. */
  observe(common, wt) {
    const observedAt = this.now();
    const base = { schemaVersion: PLAN_PROJECTION_VERSION, worktree: wt.path, branch: wt.branch ?? null, head: wt.head ?? null, observedAt };
    let identity, record;
    try { identity = worktreeIdentity(common, wt.path); record = recordPath(identity, this.home); }
    catch (e) { this.stats.failures++; return { ...base, record: null, state: 'unavailable', error: e instanceof PlanError ? e.message : 'cannot establish worktree identity', sourceRevision: null, verifiedAt: null, plan: null }; }
    const previous = this.entries.get(record);
    let st;
    try { st = statSync(record); }
    catch (e) {
      if (e.code === 'ENOENT') { this.entries.delete(record); return { ...base, record, state: 'none', error: null, sourceRevision: null, verifiedAt: observedAt, plan: null }; }
      this.stats.failures++;
      return { ...base, record, state: previous?.plan ? 'stale' : 'unavailable', error: 'record unreadable', sourceRevision: previous?.sourceRevision ?? null, verifiedAt: previous?.verifiedAt ?? null, plan: previous?.plan ?? null };
    }
    const revision = stamp(st);
    if (previous && previous.sourceRevision === revision && previous.state === 'fresh') { this.stats.reuses++; return { ...previous, ...base, record, branch: wt.branch ?? null, head: wt.head ?? null }; }
    try {
      if (st.size > LIMITS.record) throw new PlanError('invalid', 'record exceeds byte limit');
      const ledger = validateLedger(readBoundedJson(record, LIMITS.record, { privateMode: true }), identity);
      this.stats.reads++; this.stats.bytes += st.size;
      const entry = { ...base, record, state: 'fresh', error: null, sourceRevision: revision, verifiedAt: observedAt, plan: summarize(ledger) };
      this.entries.set(record, entry);
      return entry;
    } catch (e) {
      this.stats.failures++;
      const error = e instanceof PlanError ? e.message : 'local I/O failed';
      const entry = { ...base, record, state: previous?.plan ? 'stale' : 'unavailable', error, sourceRevision: revision, verifiedAt: previous?.verifiedAt ?? null, plan: previous?.plan ?? null };
      this.entries.set(record, entry);
      return entry;
    }
  }
  collect(common, worktrees) {
    const observedAt = this.now();
    const plans = worktrees.map(wt => this.observe(common, wt));
    for (const key of [...this.entries.keys()]) if (!plans.some(p => p.record === key)) this.entries.delete(key);
    const degraded = plans.filter(p => ['stale', 'unavailable'].includes(p.state)).length;
    return { schemaVersion: PLAN_PROJECTION_VERSION, generation: ++this.generation, repository: common, observedAt, state: degraded ? 'stale' : 'fresh', plans, diagnostics: { ...this.stats, degraded } };
  }
}

/** The projection for one worktree from a snapshot, or an explicit absence. */
export function selectPlan(snapshot, worktree) {
  const path = real(worktree) ?? worktree;
  return snapshot?.plans?.find(p => p.worktree === path) ?? null;
}
