// dispatch-keys.mjs: launch reconciliation and dependency release for routed children (docs/ROUTER.md, "Launch
// adapters"; the design baseline, R16 and R20; the D2 controller fixtures in docs/research/model-routing-probes.mjs).
// A logical dispatch key launches at most once: a duplicate request returns the existing launch, a launch whose
// response was lost holds until a native listing reconciles it, and a restarted controller reloads that state. A
// revoked parent cannot mint fresh authority. Writers hold fenced leases, and only an accepted artifact of the required
// revisions releases a successor; exit zero or a task marked done never does. State is plain data the caller persists.
import { reason } from './eligibility.mjs';

const copy = (v) => structuredClone(v);

export class DispatchController {
  constructor(state = { launches: {}, leases: {}, released: {}, edges: {} }) { this.state = copy(state); }

  /** The persisted state, for the caller to write and a restarted controller to load. */
  save() { return copy(this.state); }

  /** Register a recorded decision without launching; restart returns the same logical decision. */
  register(key, { parent, decision }) {
    if (!parent?.active) throw new Error('revoked parent cannot register a child decision');
    this.state.decisions ??= {};
    this.state.decisions[key] ??= copy(decision);
    return copy(this.state.decisions[key]);
  }

  /** Launch `key` under `parent`; `native(key)` starts it and returns `{ session }`, or null when its response is lost. */
  launch(key, { parent, native }) {
    if (!parent?.active) return { action: 'refused', launches: 0, reasons: [reason('parent-revoked', `the parent ${parent?.id ?? '?'} is no longer authorized; no new child authority`)] };
    const prior = this.state.launches[key];
    if (prior) {
      if (prior.state === 'uncertain') return { action: 'reconcile-first', launches: 0, reasons: [reason('launch-uncertain', `${key}'s last launch has no response; reconcile before any retry`)] };
      return { action: 'existing', launches: 0, session: prior.session, reasons: [reason('duplicate-key', `${key} already launched`)] };
    }
    this.state.launches[key] = { state: 'pending', parent: parent.id };
    const response = native(key);
    this.state.launches[key] = response?.session ? { state: 'running', parent: parent.id, session: response.session } : { state: 'uncertain', parent: parent.id };
    return { action: response?.session ? 'launched' : 'uncertain', launches: 1, reasons: [] };
  }

  /** Settle an uncertain launch from the harness's own session listing: adopt the orphan, or confirm absence. */
  reconcile(key, listing = []) {
    const found = listing.find((e) => e.key === key);
    const prior = this.state.launches[key] ?? {};
    this.state.launches[key] = found ? { ...prior, state: 'running', session: found.session } : { ...prior, state: 'absent-confirmed' };
    return this.state.launches[key].state;
  }

  /** A successor may wait on predecessors only without forming a cycle. */
  depend(stage, on) {
    const edges = this.state.edges;
    const reaches = (from, target, seen = new Set()) => from === target || (!seen.has(from) && (seen.add(from), (edges[from] ?? []).some((n) => reaches(n, target, seen))));
    const cyclic = on.filter((p) => reaches(p, stage));
    if (cyclic.length) return { ok: false, reasons: [reason('dependency-cycle', `${stage} on ${cyclic.join(', ')} forms a cycle`)] };
    edges[stage] = [...new Set([...(edges[stage] ?? []), ...on])];
    return { ok: true, reasons: [] };
  }

  /** Fenced writers: each lease supersedes the last; only the newest token writes. */
  lease(worktree) { const token = (this.state.leases[worktree] ?? 0) + 1; this.state.leases[worktree] = token; return token; }
  write(worktree, token) { return token === this.state.leases[worktree] ? 'written' : 'fenced'; }

  /**
   * Release `stage` for its successors from an artifact: `{ inputRevision, assignmentRevision, receiptHash,
   * acceptance }`, where `acceptance` is S5's evaluate() state. Anything short of a provisionally accepted artifact
   * of the expected revisions and receipt, including exit zero or a task marked done, is withheld.
   */
  release(stage, artifact, expected) {
    const why = [];
    if (artifact?.acceptance !== 'provisionally-accepted') why.push(reason('not-accepted', `the artifact's acceptance is ${artifact?.acceptance ?? 'missing'}`));
    if (artifact?.inputRevision !== expected.inputRevision) why.push(reason('stale-input', `input revision ${artifact?.inputRevision ?? '?'} is not ${expected.inputRevision}`));
    if (artifact?.assignmentRevision !== expected.assignmentRevision) why.push(reason('stale-assignment', `assignment revision ${artifact?.assignmentRevision ?? '?'} is not ${expected.assignmentRevision}`));
    if (artifact?.receiptHash !== expected.receiptHash) why.push(reason('receipt-mismatch', 'the artifact names another receipt'));
    if (why.length) return { released: false, reasons: why };
    this.state.released[stage] = { ...artifact };
    return { released: true, reasons: [] };
  }

  /** A successor runs only when every predecessor it depends on is released. */
  ready(stage) { return (this.state.edges[stage] ?? []).every((p) => Object.hasOwn(this.state.released, p)); }
}
