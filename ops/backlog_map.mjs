// backlog_map.mjs: the blocker map's graph facts, which upstream blocker to clear first (docs/CONFIG.md, "The
// built-in backlog"). Every renderer (backlog_map_render.mjs: the quadrant table, the top-down flow, the cycle
// banners and Mermaid) draws from what blockerMap returns and decides nothing of its own.
//
// Pure, over backlog CLI list --json rows (the contract's rows, so any project's CLI gets it). The facts:
//   edges     every [blocker, waiter] pair between open rows (waiter's depends_on names blocker), deduplicated,
//             a task waiting on itself left out
//   cycles    the strongly connected groups of more than one task (Tarjan), each in ring order when one ring runs
//             through all of it; none of their tasks can start until one depends_on is broken
//   blockers  every open task other open tasks wait on, ranked on two axes. Impact is the points of every open task
//             waiting on it, directly or transitively, each counted once and an unpointed one as 1, never counting
//             or passing through a task in a cycle (clearing a blocker frees none of them); at MAJOR or above it is
//             major. Effort is easy or hard. A task in a cycle is not clearable: it leaves the four quadrants for
//             the cycle bucket, its impact the work waiting behind its whole cycle. Each blocker also has a state, the
//             lenses' words: ready (TODO, every dependency done), blocked (status BLOCKED or DEFERRED, or an unmet
//             dependency: an open task, in waits_on, or with statusOf one the caller reports not DONE), flight
//             (IN_PROGRESS or IN_REVIEW, its flight phrase saying so) or cycle.
//
// Each blocker is of a kind: decision (a spec decision), signoff (the operator's sign-off or final review),
// pick_option (a pick from recommended options), build (work to do) or external. Kind and effort come from the
// task's optional `unblock: { kind, effort }` field, each half on its own; what the field leaves out is inferred:
// stream resolve_intent or a title starting "Decide" is decision/hard; owner the operator (backlog.operator) is
// signoff/easy; status BLOCKED with no unmet dependency is external/hard; anything else is build, easy at 2 points or
// fewer (or none) and hard above.
//
// Blockers come ordered major-easy, major-hard, minor-easy, minor-hard, cycle, within each ready, blocked, in flight,
// then by impact: the first frees the most work for the least effort, and nothing holds it. `backlog_cli.mjs map`
// prints it, and the BACKLOG view's map lens shows it (with the live scan's in-flight tasks laid over the states).
import { dependencySatisfied, projectWait } from './hand_out.mjs';
import { operatorOwner } from './hand_out.mjs';

export const KINDS = ['decision', 'signoff', 'pick_option', 'build', 'external'];
export const EFFORTS = ['easy', 'hard'];
export const MAJOR = 5;
export const QUADRANTS = ['major-easy', 'major-hard', 'minor-easy', 'minor-hard'];
/** The rank order of the buckets: the four quadrants, then the cycle bucket. */
export const BUCKETS = [...QUADRANTS, 'cycle'];
/** The states, in rank order within a quadrant; a cycle's members are all 'cycle'. */
export const STATES = ['ready', 'blocked', 'flight', 'cycle'];
const FLIGHT = { IN_PROGRESS: 'in progress', IN_REVIEW: 'in review' };

const weight = (r) => (Number.isInteger(r?.points) && r.points > 0 ? r.points : 1);
/** Append v to the list a map keeps under k. */
const push = (map, k, v) => { const l = map.get(k); if (l) l.push(v); else map.set(k, [v]); };
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** A blocker's { kind, effort, source: { kind, effort } }, each 'field' or 'inferred'. open: the open task ids. */
export function classify(row, { operator = operatorOwner(), open = new Set() } = {}) {
  const field = row.unblock && typeof row.unblock === 'object' ? row.unblock : {};
  let inferred;
  if (row.stream === 'resolve_intent' || /^decide\b/i.test(row.title ?? '')) inferred = ['decision', 'hard'];
  else if (row.owner === operator) inferred = ['signoff', 'easy'];
  else if (row.status === 'BLOCKED' && !(row.depends_on ?? []).some((d) => open.has(d))) inferred = ['external', 'hard'];
  else inferred = ['build', (row.points ?? 0) <= 2 ? 'easy' : 'hard'];
  const kind = KINDS.includes(field.kind) ? field.kind : null;
  const effort = EFFORTS.includes(field.effort) ? field.effort : null;
  return { kind: kind ?? inferred[0], effort: effort ?? inferred[1], source: { kind: kind ? 'field' : 'inferred', effort: effort ? 'field' : 'inferred' } };
}

/** The strongly connected groups of a graph (Tarjan's algorithm, iterative): arrays of ids. next: id -> ids. */
export function stronglyConnected(ids, next) {
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], out = [];
  let n = 0;
  for (const root of ids) {
    if (index.has(root)) continue;
    const work = [[root, 0]];
    index.set(root, n); low.set(root, n); n++; stack.push(root); onStack.add(root);
    while (work.length) {
      const top = work[work.length - 1];
      const [v, i] = top;
      const succ = next.get(v) ?? [];
      if (i < succ.length) {
        top[1]++;
        const w = succ[i];
        if (!index.has(w)) {
          index.set(w, n); low.set(w, n); n++; stack.push(w); onStack.add(w);
          work.push([w, 0]);
        } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
        continue;
      }
      work.pop();
      if (work.length) { const u = work[work.length - 1][0]; low.set(u, Math.min(low.get(u), low.get(v))); }
      if (low.get(v) === index.get(v)) {
        const group = [];
        let w;
        do { w = stack.pop(); onStack.delete(w); group.push(w); } while (w !== v);
        out.push(group);
      }
    }
  }
  return out;
}

/** A cycle's members in ring order (each waits on the one before it, the first on the last) when such a ring
 *  runs through all of them, from the lowest id; else the members sorted. Bounded, so a dense group stays cheap. */
function ringOrder(members, next) {
  const inside = new Set(members);
  const sorted = [...members].sort(byText);
  const start = sorted[0];
  const path = [start], used = new Set([start]);
  let budget = 20000;
  const walk = (v) => {
    if (--budget < 0) return false;
    const succ = (next.get(v) ?? []).filter((w) => inside.has(w));
    if (path.length === members.length) return succ.includes(start);
    for (const w of succ) {
      if (used.has(w)) continue;
      used.add(w); path.push(w);
      if (walk(w)) return true;
      used.delete(w); path.pop();
    }
    return false;
  };
  return walk(start) ? path : sorted;
}

/**
 * The rings a cycle's banner names: one ring through every member when there is one (its ring order), else the
 * fewest shortest rings that together take in every member. Each ring is ids in order, each waiting on the one
 * before it and the first on the last. edges: the map's [blocker, waiter] pairs.
 */
export function cycleLoops(cycle, edges) {
  const inside = new Set(cycle);
  const next = new Map();
  for (const [a, b] of edges) if (inside.has(a) && inside.has(b)) push(next, a, b);
  const isRing = cycle.every((id, i) => (next.get(id) ?? []).includes(cycle[(i + 1) % cycle.length]));
  if (isRing) return [cycle];
  const loops = [], covered = new Set();
  for (const s of [...cycle].sort(byText)) {
    if (covered.has(s)) continue;
    // the shortest ring through s: breadth first from s back to s
    const prev = new Map([[s, null]]);
    const queue = [s];
    let closing = null;
    while (queue.length && closing == null) {
      const v = queue.shift();
      for (const w of [...(next.get(v) ?? [])].sort(byText)) {
        if (w === s) { closing = v; break; }
        if (!prev.has(w)) { prev.set(w, v); queue.push(w); }
      }
    }
    const ring = [];
    for (let v = closing; v != null; v = prev.get(v)) ring.unshift(v);
    loops.push(ring);
    for (const v of ring) covered.add(v);
  }
  return loops;
}

/** Blockers in rank order: bucket, state, impact (most first), id. Stable over equal keys. */
export function rankBlockers(blockers) {
  return [...blockers].sort((a, b) => BUCKETS.indexOf(a.quadrant) - BUCKETS.indexOf(b.quadrant) || STATES.indexOf(a.state) - STATES.indexOf(b.state) || b.impact - a.impact || byText(a.id, b.id));
}

/**
 * The map's graph facts: { blockers, edges, cycles }.
 *   blockers: [{ id, title, status, owner, points, kind, effort, source, impact, major, quadrant, state, waits_on,
 *             blocked_reason, flight }], ranked; quadrant one of BUCKETS, state one of STATES, waits_on the unmet
 *             dependencies (open tasks, and with statusOf any not DONE), flight the phrase of a started one
 *   edges:    [[blocker, waiter]], sorted
 *   cycles:   [[id, ...]], each a strongly connected group of more than one task, in ring order when it is a ring
 * statusOf(id), when given, says what a dependency off the list is (the CLI's ledger, or the view's blockers query);
 * without it the open rows are all the map knows, and such a dependency is taken as met.
 */
export function blockerMap(rows, { operator = operatorOwner(), statusOf = null, waitFacts, typedWaits = true } = {}) {
  if (typedWaits) rows = rows.map(r => r.pending_waits ? r : projectWait(r, { statusOf: statusOf ?? (() => null), waitFacts }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const open = new Set(byId.keys());
  const waitersOf = new Map(), depsOf = new Map(), edges = [], seen = new Set();
  for (const r of rows) {
    for (const d of r.depends_on ?? []) {
      if (!byId.has(d) || d === r.id || seen.has(`${d}\n${r.id}`)) continue;
      seen.add(`${d}\n${r.id}`);
      edges.push([d, r.id]);
      push(waitersOf, d, r.id);
      push(depsOf, r.id, d);
    }
  }
  edges.sort((a, b) => byText(a[0], b[0]) || byText(a[1], b[1]));
  for (const list of [...waitersOf.values(), ...depsOf.values()]) list.sort(byText);

  const nodes = [...new Set(edges.flat())].sort(byText);
  const cycles = stronglyConnected(nodes, waitersOf).filter((g) => g.length > 1).map((g) => ringOrder(g, waitersOf))
    .sort((a, b) => byText([...a].sort(byText)[0], [...b].sort(byText)[0]));
  const cycleOf = new Map();
  cycles.forEach((c, i) => c.forEach((id) => cycleOf.set(id, i)));

  // the work waiting behind some tasks: every open task reachable through waiters, never through a cycle member
  const freed = (starts) => {
    const reached = new Set(), queue = [];
    for (const s of starts) for (const w of waitersOf.get(s) ?? []) if (!cycleOf.has(w) && !reached.has(w)) { reached.add(w); queue.push(w); }
    while (queue.length) {
      for (const w of waitersOf.get(queue.shift()) ?? []) if (!cycleOf.has(w) && !reached.has(w)) { reached.add(w); queue.push(w); }
    }
    return [...reached].reduce((s, w) => s + weight(byId.get(w)), 0);
  };

  const blockers = [];
  for (const id of waitersOf.keys()) {
    const r = byId.get(id);
    const c = classify(r, { operator, open });
    const inCycle = cycleOf.has(id);
    const impact = freed(inCycle ? cycles[cycleOf.get(id)] : [id]);
    const major = impact >= MAJOR;
    // what it waits on: the open tasks, and any other dependency the caller reports not done, in the row's order
    const waits_on = [...new Set((r.depends_on ?? []).filter((d) => d !== id && (open.has(d) || (statusOf && !dependencySatisfied(r, statusOf(d))))))];
    const state = inCycle ? 'cycle' : FLIGHT[r.status] ? 'flight' : waits_on.length || r.status === 'BLOCKED' || r.status === 'DEFERRED' ? 'blocked' : 'ready';
    blockers.push({
      id, title: r.title, status: r.status, owner: r.owner, points: r.points ?? null, ...c, impact, major,
      quadrant: inCycle ? 'cycle' : `${major ? 'major' : 'minor'}-${c.effort}`,
      state, waits_on, ...(r.pending_waits ? { pending_waits: r.pending_waits } : {}), blocked_reason: r.blocked_reason ?? null, flight: FLIGHT[r.status] ?? null,
    });
  }
  return { blockers: rankBlockers(blockers), edges, cycles };
}
