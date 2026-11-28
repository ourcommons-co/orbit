// The blocker map's graph facts (ops/backlog_map.mjs): every open task other open tasks wait on, with what kind of
// blocker it is, how hard it is to clear and how much work clearing it frees, plus every edge between open tasks and
// every cycle. Pure, over backlog CLI list --json rows. The renderers that draw them: tests/backlog-map-render.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockerMap, BUCKETS, classify, cycleLoops, KINDS, MAJOR, stronglyConnected } from '../ops/backlog_map.mjs';
import { FIXTURES } from './helpers/backlog-map-fixtures.mjs';

const OP = { operator: 'operator' };
const row = (id, f = {}) => ({ id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', points: 3, depends_on: [], blocked_reason: null, ...f });
/** A blocker and one row waiting on it, so it is on the map. */
const blocking = (b) => [b, row(`${b.id}W`, { depends_on: [b.id] })];
const one = (b, rows = []) => blockerMap([...blocking(b), ...rows], OP).blockers.find((r) => r.id === b.id);

test('each kind is inferred from stream, owner, status and points when the task has no unblock field', () => {
  const cases = [
    [row('T-DECIDESTREAM', { stream: 'resolve_intent', owner: 'operator' }), 'decision', 'hard'],
    [row('T-DECIDETITLE0', { title: 'Decide the wire format' }), 'decision', 'hard'],
    [row('T-SIGNOFF00001', { owner: 'operator', stream: 'needs_operator' }), 'signoff', 'easy'],
    [row('T-EXTERNAL0001', { status: 'BLOCKED', blocked_reason: 'the vendor' }), 'external', 'hard'],
    [row('T-BUILDSMALL01', { points: 2 }), 'build', 'easy'],
    [row('T-BUILDBIG0001', { points: 3 }), 'build', 'hard'],
    [row('T-BUILDNOPTS01', { points: null }), 'build', 'easy'],
  ];
  for (const [r, kind, effort] of cases) {
    assert.deepEqual(classify(r, { ...OP, open: new Set() }), { kind, effort, source: { kind: 'inferred', effort: 'inferred' } }, r.id);
    const m = one(r);
    assert.deepEqual([m.kind, m.effort], [kind, effort], `${r.id} on the map`);
  }
  // BLOCKED but waiting on an open task: the hold is that task, so it is build work, not external
  const dep = row('T-UPSTREAM0001');
  assert.equal(classify(row('T-BLOCKEDDEP01', { status: 'BLOCKED', blocked_reason: 'x', depends_on: [dep.id] }), { ...OP, open: new Set([dep.id]) }).kind, 'build');
});

test('the unblock field wins, each half on its own; every kind can be set there, pick_option only there', () => {
  for (const kind of KINDS) {
    const m = one(row(`T-FIELD${kind.slice(0, 7).toUpperCase().padEnd(7, '0')}`, { unblock: { kind, effort: 'easy' } }));
    assert.deepEqual([m.kind, m.effort, m.source], [kind, 'easy', { kind: 'field', effort: 'field' }], kind);
  }
  const half = one(row('T-HALFFIELD001', { points: 8, unblock: { kind: 'pick_option' } }));
  assert.deepEqual([half.kind, half.effort, half.source], ['pick_option', 'hard', { kind: 'field', effort: 'inferred' }]);
});

test('impact sums the points of every open task waiting on it, directly or transitively, an unpointed one counting 1', () => {
  const rows = [
    row('T-ROOT0000001'),
    row('T-DIRECT00001', { points: 2, depends_on: ['T-ROOT0000001'] }),
    row('T-DIRECT00002', { points: null, depends_on: ['T-ROOT0000001'] }),
    row('T-TRANSITIVE1', { points: 5, depends_on: ['T-DIRECT00001', 'T-DIRECT00002'] }),
    row('T-LONER000001'),
  ];
  const m = blockerMap(rows, OP).blockers;
  const root = m.find((r) => r.id === 'T-ROOT0000001');
  assert.equal(root.impact, 2 + 1 + 5, 'a task reached twice counts once');
  assert.equal(root.major, root.impact >= MAJOR);
  assert.equal(MAJOR, 5);
  assert.deepEqual(m.map((r) => r.id).sort(), ['T-DIRECT00001', 'T-DIRECT00002', 'T-ROOT0000001'], 'only tasks something waits on');
  assert.equal(root.waiters, undefined, 'no waiters tree: it kept each task once and so dropped edges; the edges are the facts now');
});

test('rows come ordered major-easy, major-hard, minor-easy, minor-hard, then by impact', () => {
  const waiters = (id, pts) => row(`${id}W`, { points: pts, depends_on: [id] });
  const rows = [
    row('T-MINORHARD01', { points: 5 }), waiters('T-MINORHARD01', 1),
    row('T-MINOREASY01', { points: 1 }), waiters('T-MINOREASY01', 2),
    row('T-MAJORHARD01', { points: 5 }), waiters('T-MAJORHARD01', 8),
    row('T-MAJOREASY01', { points: 1 }), waiters('T-MAJOREASY01', 5),
    row('T-MAJOREASY02', { points: 2 }), waiters('T-MAJOREASY02', 8),
  ];
  const m = blockerMap(rows, OP).blockers;
  assert.deepEqual(m.map((r) => [r.id, r.quadrant, r.impact]), [
    ['T-MAJOREASY02', 'major-easy', 8],
    ['T-MAJOREASY01', 'major-easy', 5],
    ['T-MAJORHARD01', 'major-hard', 8],
    ['T-MINOREASY01', 'minor-easy', 2],
    ['T-MINORHARD01', 'minor-hard', 1],
  ]);
});

test('the facts: edges are every [blocker, waiter] pair between open rows, deduplicated; a diamond keeps both join edges', () => {
  const f = blockerMap(FIXTURES.diamond, OP);
  assert.deepEqual(Object.keys(f), ['blockers', 'edges', 'cycles']);
  assert.deepEqual(f.edges, [
    ['T-MUV5KYG5H3L3', 'T-MUV5RY7D8T3N'],
    ['T-MUV5KYG5H3L3', 'T-MUW1GN5X4RIQ'],
    ['T-MUV5RY7D8T3N', 'EN-MUW22U84KBL5'],
    ['T-MUW1GN5X4RIQ', 'EN-MUW22U84KBL5'],
  ], 'both of the join\'s edges, the one from T-RIGHT included');
  assert.deepEqual(f.cycles, []);
  // a repeated dependency, a task waiting on itself and a dependency on no open row add no edge
  const rows = [row('T-AAAAAAAAAAAA'), row('T-BBBBBBBBBBBB', { depends_on: ['T-AAAAAAAAAAAA', 'T-AAAAAAAAAAAA', 'T-BBBBBBBBBBBB', 'T-DONE00000000'] })];
  assert.deepEqual(blockerMap(rows, OP).edges, [['T-AAAAAAAAAAAA', 'T-BBBBBBBBBBBB']]);
  // each blocker says whether it is ready, or blocked on the open tasks it waits on
  const by = Object.fromEntries(f.blockers.map((b) => [b.id, [b.state, b.waits_on]]));
  assert.deepEqual(by, { 'T-MUV5KYG5H3L3': ['ready', []], 'T-MUV5RY7D8T3N': ['blocked', ['T-MUV5KYG5H3L3']], 'T-MUW1GN5X4RIQ': ['blocked', ['T-MUV5KYG5H3L3']] });
  assert.equal(f.blockers.find((b) => b.id === 'T-MUV5KYG5H3L3').impact, 3 + 8 + 3, 'the join counted once');
});

test('state: ready only for a TODO blocker every dependency of which is done; BLOCKED, DEFERRED and an unmet dependency off the list are blocked; started is in flight; ready ranks first in its quadrant', () => {
  const waiter = (id, on) => row(id, { depends_on: [on], points: 8 });
  const rows = [
    row('T-READY0000001'), waiter('T-W00000000001', 'T-READY0000001'),
    row('T-HELD00000001', { status: 'BLOCKED', blocked_reason: 'vendor API not live' }), waiter('T-W00000000002', 'T-HELD00000001'),
    row('T-DEFER0000001', { status: 'DEFERRED' }), waiter('T-W00000000003', 'T-DEFER0000001'),
    row('T-STARTED00001', { status: 'IN_PROGRESS' }), waiter('T-W00000000004', 'T-STARTED00001'),
    row('T-REVIEW000001', { status: 'IN_REVIEW' }), waiter('T-W00000000005', 'T-REVIEW000001'),
    row('T-ONGONE000001', { depends_on: ['T-WONTFIX00001', 'T-DONE00000001'] }), waiter('T-W00000000006', 'T-ONGONE000001'),
    row('T-ONOPEN000001', { depends_on: ['T-READY0000001'] }), waiter('T-W00000000007', 'T-ONOPEN000001'),
  ];
  const statusOf = (id) => ({ 'T-WONTFIX00001': 'WONTFIX', 'T-DONE00000001': 'DONE' })[id] ?? rows.find((r) => r.id === id)?.status ?? null;
  const f = blockerMap(rows, { ...OP, statusOf });
  const by = Object.fromEntries(f.blockers.map((b) => [b.id, [b.state, b.waits_on, b.flight ?? null, b.blocked_reason ?? null]]));
  assert.deepEqual(by, {
    'T-READY0000001': ['ready', [], null, null],
    'T-HELD00000001': ['blocked', [], null, 'vendor API not live'],
    'T-DEFER0000001': ['blocked', [], null, null],
    'T-STARTED00001': ['flight', [], 'in progress', null],
    'T-REVIEW000001': ['flight', [], 'in review', null],
    'T-ONGONE000001': ['blocked', ['T-WONTFIX00001'], null, null],
    'T-ONOPEN000001': ['blocked', ['T-READY0000001'], null, null],
  });
  // without statusOf (a CLI's rows alone) a dependency off the list is taken as met: the open rows are all it knows
  assert.deepEqual(blockerMap(rows, OP).blockers.find((b) => b.id === 'T-ONGONE000001').waits_on, []);
  assert.equal(blockerMap(rows, OP).blockers.find((b) => b.id === 'T-ONGONE000001').state, 'ready');
  // within a quadrant: ready, blocked, in flight, then by impact, then id; T-HELD is external (hard), the rest build
  assert.deepEqual(f.blockers.map((b) => [b.id, b.quadrant, b.state]), [
    ['T-READY0000001', 'major-hard', 'ready'],
    ['T-DEFER0000001', 'major-hard', 'blocked'], ['T-HELD00000001', 'major-hard', 'blocked'], ['T-ONGONE000001', 'major-hard', 'blocked'], ['T-ONOPEN000001', 'major-hard', 'blocked'],
    ['T-REVIEW000001', 'major-hard', 'flight'], ['T-STARTED00001', 'major-hard', 'flight'],
  ]);
  assert.equal(f.blockers[0].impact, 8 + 3 + 8, 'T-READY frees its waiter and T-ONOPEN with its waiter');
});

test('the facts: a three-task cycle with a fourth task behind it yields one cycle of three, in ring order', () => {
  const f = blockerMap(FIXTURES.cycle, OP);
  assert.deepEqual(f.cycles, [['T-MUV6RLHEOLBT', 'T-MUV6RLKD8PQX', 'T-MUV6RLN440EX']], 'each waits on the one before it, the first on the last');
  assert.ok(f.edges.some(([a, b]) => a === 'T-MUV6RLN440EX' && b === 'BF-MUW2X8XJZ6GA'), 'the fourth task, behind it');
  assert.deepEqual(cycleLoops(f.cycles[0], f.edges), [f.cycles[0]], 'one ring runs through all three');
  // Tarjan on its own: two rings sharing a task are one group; a task alone is a group of one
  const next = new Map([['A', ['B']], ['B', ['A', 'C']], ['C', ['B']], ['D', ['A']]]);
  assert.deepEqual(stronglyConnected(['A', 'B', 'C', 'D'], next).map((g) => g.sort()).sort(), [['A', 'B', 'C'], ['D']]);
  // that group has no ring through all three: the banner names the fewest shortest rings that take in every member
  const rows = [row('T-AAAAAAAAAAAA', { depends_on: ['T-BBBBBBBBBBBB'] }), row('T-BBBBBBBBBBBB', { depends_on: ['T-AAAAAAAAAAAA', 'T-CCCCCCCCCCCC'] }),
    row('T-CCCCCCCCCCCC', { depends_on: ['T-BBBBBBBBBBBB'] })];
  const g = blockerMap(rows, OP);
  assert.equal(g.cycles.length, 1);
  assert.deepEqual([...g.cycles[0]].sort(), ['T-AAAAAAAAAAAA', 'T-BBBBBBBBBBBB', 'T-CCCCCCCCCCCC']);
  assert.deepEqual(cycleLoops(g.cycles[0], g.edges), [['T-AAAAAAAAAAAA', 'T-BBBBBBBBBBBB'], ['T-CCCCCCCCCCCC', 'T-BBBBBBBBBBBB']], 'each ring from the first member not yet named');
});

test('a task in a cycle is not clearable: the cycle bucket, last; its impact counts toward no other blocker', () => {
  const f = blockerMap(FIXTURES.cycle, OP);
  assert.deepEqual(BUCKETS, ['major-easy', 'major-hard', 'minor-easy', 'minor-hard', 'cycle']);
  assert.deepEqual(f.blockers.map((b) => [b.id, b.quadrant, b.state, b.impact]), [
    ['T-MUV6RLPVTLJG', 'minor-easy', 'ready', 0],
    ['T-MUV6RLHEOLBT', 'cycle', 'cycle', 5],
    ['T-MUV6RLKD8PQX', 'cycle', 'cycle', 5],
    ['T-MUV6RLN440EX', 'cycle', 'cycle', 5],
  ], 'the feeder frees nothing (all it frees is stuck in the ring); each ring member frees what waits behind the ring');
  // before: each member ranked major · hard and clearable, and the feeder major for the ring's points
  for (const b of f.blockers.filter((x) => x.state === 'cycle')) assert.ok(!['major-easy', 'major-hard', 'minor-easy', 'minor-hard'].includes(b.quadrant));
  // a blocker whose waiter waits on it by another path too still counts what is past the ring only through other paths
  const rows = [...FIXTURES.cycle, row('T-MUV6RLPVBEHI', { points: 4, depends_on: ['T-MUV6RLPVTLJG'] })];
  assert.equal(blockerMap(rows, OP).blockers.find((b) => b.id === 'T-MUV6RLPVTLJG').impact, 4);
});
