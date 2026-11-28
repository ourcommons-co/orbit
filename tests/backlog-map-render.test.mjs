// The blocker map drawn (ops/backlog_map_render.mjs), from the graph facts ops/backlog_map.mjs gives
// (tests/backlog-map.test.mjs). Accuracy is the point: a render that drops an edge or reads a waiting task as
// actionable misleads the operator. Pinned here:
//   golden files      the whole map text (banners, table, flow) of five fixtures at 80 and 56 columns
//                     (tests/fixtures/backlog-map/; UPDATE_GOLDEN=1 rewrites them)
//   quadrant table    each blocker in its cell, with ready to start / blocked on <ids> / in a cycle; an empty cell —
//   flow property     over the fixtures and generated graphs (random DAGs and random graphs with cycles, up to 200
//                     tasks): every edge exactly once, as a drawn line (checked on the painted text) or as a label in
//                     its waiting task's box; layers, borders, folds and lines that cannot be misread
//   mermaid           every edge exactly once, cycles dashed and amber, blockers by quadrant
//   speed             a 200-task generated backlog stays within a calibrated budget; a 10× slowdown fails
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockerMap } from '../ops/backlog_map.mjs';
import { BOX, bannerLines, cols, flowLayout, flowText, mapPreview, mapText, mermaid, quadrantTable, startText } from '../ops/backlog_map_render.mjs';
import { FIXTURES, randomRows, row } from './helpers/backlog-map-fixtures.mjs';

const OP = { operator: 'operator' };
const GOLDEN = fileURLToPath(new URL('./fixtures/backlog-map/', import.meta.url));
const facts = (rows) => blockerMap(rows, OP);
const key = ([a, b]) => `${a} > ${b}`;
const uniq = (xs) => [...new Set(xs)].sort();

// ── golden files ──

test('golden files: the whole map of each fixture at 80 and 56 columns, every line within the width', () => {
  for (const [name, rows] of Object.entries(FIXTURES)) {
    for (const width of [80, 56]) {
      const text = `${mapText(facts(rows), rows, width)}\n`;
      for (const l of text.split('\n')) assert.ok(cols(l) <= width, `${name} at ${width}: ${l}`);
      const file = join(GOLDEN, `${name}-${width}.txt`);
      if (process.env.UPDATE_GOLDEN) { mkdirSync(GOLDEN, { recursive: true }); writeFileSync(file, text); }
      assert.equal(text, readFileSync(file, 'utf8'), `${name} at ${width} (UPDATE_GOLDEN=1 rewrites it)`);
    }
  }
});

test('every render opens with the cycle banner, naming the ring in order and saying one depends_on must be broken', () => {
  const rows = FIXTURES.cycle, f = facts(rows);
  const banner = '⟳ CYCLE  T-MUV6RLHEOLBT → T-MUV6RLKD8PQX → T-MUV6RLN440EX → T-MUV6RLHEOLBT';
  assert.deepEqual(bannerLines(f, 80), [banner, '  none of these can start: one depends_on must be broken']);
  assert.ok(mapText(f, rows, 80).startsWith(`${banner}\n`));
  assert.ok(mapPreview(f, rows, 'T-MUV6RLPVTLJG', 80).startsWith(`${banner}\n`));
  assert.match(mermaid(f, rows).slice(0, 2).join('\n'), /^flowchart TD\n {2}cycle_0\[\["⟳ CYCLE {2}T-MUV6RLHEOLBT → T-MUV6RLKD8PQX → T-MUV6RLN440EX → T-MUV6RLHEOLBT<br\/>none of these can start: one depends_on must be broken"\]\]$/);
  // at a narrow width the ring wraps before an arrow, under the first id
  const narrow = bannerLines(f, 40);
  assert.deepEqual(narrow.slice(0, 3), ['⟳ CYCLE  T-MUV6RLHEOLBT → T-MUV6RLKD8PQX', '         → T-MUV6RLN440EX', '         → T-MUV6RLHEOLBT']);
  assert.deepEqual(bannerLines(facts(FIXTURES.diamond), 80), [], 'no cycle, no banner');
});

test('every line fits its width: a banner at 24, a type-coded id wrapped in a cell, emoji in a title, a 20-column preview', () => {
  const cyc = facts(FIXTURES.cycle);
  for (const width of [24, 30]) for (const l of bannerLines(cyc, width)) assert.ok(cols(l) <= width, `${width}: ${l}`);
  // after <ids> wraps under a two-column indent: a 16-column word must be cut again for it (it overflowed the cell)
  const rows = [row('NF-MUW3YPSJPFTT', 'a', { points: 1 }), row('T-MUV5SC56O328', 'b', { points: 1 }),
    row('T-MUV5TF88XFS5', 'c', { points: 1, depends_on: ['NF-MUW3YPSJPFTT', 'T-MUV5SC56O328'] }), row('T-MUV5TS985YMO', 'd', { depends_on: ['T-MUV5TF88XFS5'] })];
  for (const width of [54, 55, 56]) for (const l of quadrantTable(facts(rows), width)) assert.equal(cols(l), width, `${width}: ${l}`);
  // ✅ ❌ ⚡ ⭐ are two columns wide on screen, so the borders stay put
  const emoji = [row('T-EMOJI0000001', '✅ Fix ⚡ the ❌ build ⭐ now ✅✅✅✅✅✅'), row('T-EMOJI0000002', '⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐', { depends_on: ['T-EMOJI0000001'] })];
  for (const l of mapText(facts(emoji), emoji, 60).split('\n')) assert.ok(cols(l) <= 60, l);
  const flowLines = flowText(flowLayout(facts(emoji), emoji, 60));
  assert.ok(flowLines.length && flowLines.filter((l) => /^[┃│]/.test(l)).every((l) => cols(l) === BOX), 'every box line 24 columns');
  // a pane narrower than a box: the table alone, saying so
  for (const width of [20, 23]) {
    const out = mapPreview(cyc, FIXTURES.cycle, 'T-MUV6RLPVTLJG', width).split('\n');
    for (const l of out) assert.ok(cols(l) <= width, `${width}: ${l}`);
    assert.match(out.join(' '), /the flow needs 24 columns/);
  }
  assert.deepEqual(mapText(facts([row('T-ALONE0000001', 'alone')]), [], 30).split('\n'), ['nothing waits on another open', 'task: no blockers to map']);
});

// ── the quadrant table ──

const ID = '(?:[A-Z]{1,2})-[0-9A-Z]{12}';
/** Where each blocker sits in a table: id -> { section: 1 major, 2 minor, 3 cycle; col: 0 easy, 1 hard; lines }. */
function cellsOf(table) {
  const out = new Map();
  let section = -1;
  const open = [];   // per column, the entry being read
  for (const line of table) {
    if (/^[┌├└]/.test(line)) { section++; open.length = 0; continue; }
    line.split('│').slice(2, -1).forEach((c, col) => {
      const m = c.slice(1).match(new RegExp(`^(?:▶ )?(${ID})\\s*$`));
      if (m) { open[col] = { section, col, lines: [] }; out.set(m[1], open[col]); return; }
      if (!c.trim()) { open[col] = null; return; }
      open[col]?.lines.push(c.trim());
    });
  }
  return out;
}

test('quadrant table: rows major and minor, columns easy and hard; each blocker in its cell with id, kind, points freed, title and whether it can start', () => {
  const where = { 'major-easy': [1, 0], 'major-hard': [1, 1], 'minor-easy': [2, 0], 'minor-hard': [2, 1], cycle: [3, 0] };
  for (const [name, rows] of Object.entries(FIXTURES)) {
    const f = facts(rows);
    for (const width of [80, 56]) {
      const table = quadrantTable(f, width);
      for (const l of table) assert.equal(cols(l), width, `${name} at ${width}: ${l}`);
      assert.match(table[1], /^│ +│ easy to clear +│ hard to clear +│$/);
      const cells = cellsOf(table);
      assert.deepEqual([...cells.keys()].sort(), f.blockers.map((b) => b.id).sort(), `${name}: every blocker, once`);
      for (const b of f.blockers) {
        const c = cells.get(b.id);
        assert.deepEqual([c.section, c.col], where[b.quadrant], `${name} ${b.id} in its cell`);
        const text = c.lines.join(' ').replace(/\s+/g, ' ');
        assert.ok(text.startsWith(`${b.kind} · frees ${b.impact} `), `${name} ${b.id}: ${text}`);
        assert.ok(text.endsWith(startText(b)), `${name} ${b.id} ends with ${startText(b)}: ${text}`);
        if (b.state !== 'ready') assert.doesNotMatch(text, /ready to start/, `${b.id} waits, so it never reads as actionable`);
      }
    }
  }
  // the states, and an empty cell
  const f = facts(FIXTURES.cycle);
  assert.deepEqual(f.blockers.map(startText), ['ready to start', 'in a cycle', 'in a cycle', 'in a cycle']);
  assert.equal(startText(facts(FIXTURES.diamond).blockers.find((b) => b.id === 'T-MUW1GN5X4RIQ')), 'blocked on T-MUV5KYG5H3L3');
  // a hold by status says so, with its reason; a started blocker says it is in flight and what it still waits on
  const held = [row('T-MUV6RLVEZQB6', 'held', { status: 'BLOCKED', blocked_reason: 'vendor' }), row('T-MUV6RLY7JL8N', 'deferred, waits', { status: 'DEFERRED', depends_on: ['T-MUV6RLVEZQB6'] }),
    row('T-MUV6RLZ00001', 'started, waits', { status: 'IN_REVIEW', depends_on: ['T-MUV6RLY7JL8N'] }), row('T-MUV6RLZ00002', 'waits', { depends_on: ['T-MUV6RLZ00001'] })];
  assert.deepEqual(Object.fromEntries(facts(held).blockers.map((b) => [b.id, startText(b)])),
    { 'T-MUV6RLVEZQB6': 'blocked: vendor', 'T-MUV6RLY7JL8N': 'deferred; blocked on T-MUV6RLVEZQB6', 'T-MUV6RLZ00001': 'in flight: in review, blocked on T-MUV6RLY7JL8N' });
  const table = quadrantTable(f, 80);
  assert.match(table[3], /^│ major +│ — +│ — +│$/, 'nothing major: both cells —');
  assert.match(table.find((l) => l.startsWith('│ cycle')), /^│ cycle +│ T-MUV6RLHEOLBT +│$/, 'the cycle row spans both columns');
  assert.match(table.at(-1), /^└─+┴─+┘$/);
  assert.deepEqual(quadrantTable(facts([row('T-ALONE0000001', 'alone')]), 80), ['nothing waits on another open task: no blockers to map']);
  // too narrow for two columns of ids: one column, a heading per quadrant, every blocker under its own
  for (const width of [40, 30]) {
    const narrow = quadrantTable(facts(FIXTURES.mixed), width);
    for (const l of narrow) assert.equal(cols(l), width, l);
    const heads = narrow.map((l, i) => [l, i]).filter(([l]) => /^│ (major|minor|cycle)/.test(l));
    assert.equal(heads.length, 4);
    for (const b of facts(FIXTURES.mixed).blockers) {
      const at = narrow.findIndex((l) => l.startsWith(`│ ${b.id} `));
      const head = heads.filter(([, i]) => i < at).at(-1)[0];
      const [size, effort] = b.quadrant.split('-');
      assert.ok(head.startsWith(`│ ${size}`) && (width < 34 || head.includes(`${effort} to clear`)), `${b.id} under ${head}`);
    }
  }
  // marked: the preview's selected blocker
  assert.ok(quadrantTable(f, 80, { mark: 'T-MUV6RLPVTLJG' }).some((l) => l.includes('│ ▶ T-MUV6RLPVTLJG ')));
});

// ── the flow: every edge exactly once ──

const BORDER = { blocker: '┏', waiter: '┌', list: '┌', cycle: '╔' };
const BAR = new Set([...'─│┼┤├┴┘└┬┐┌']);

/** Lay out and paint the flow, then prove it against the facts; returns the layout. */
function checkFlow(rows, width, opts = {}, label = '') {
  const f = facts(rows);
  const L = flowLayout(f, rows, width, opts);
  const text = flowText(L);
  const at = (x, y) => [...(text[y] ?? '')][x] ?? ' ';
  const say = (m) => `${label} at ${width}: ${m}`;
  for (const l of text) assert.ok(cols(l) <= Math.max(width, BOX), say(`line too wide: ${l}`));
  // the edges in scope: all of them, or the chosen group's
  const boxOf = new Map();
  for (const b of L.boxes) for (const id of b.ids) { assert.ok(!boxOf.has(id), say(`${id} in two boxes`)); boxOf.set(id, b); }
  const want = f.edges.filter(([a, b]) => boxOf.has(a) && boxOf.has(b));
  if (!opts.group) assert.equal(want.length, f.edges.length, say('every task on an edge has a box'));
  else for (const [a, b] of f.edges) assert.equal(boxOf.has(a), boxOf.has(b), say(`a group holds both ends of ${a} > ${b}`));
  // exactly once in the layout
  const how = new Map();
  for (const e of L.edges) { const k = key([e.from, e.to]); assert.ok(!how.has(k), say(`${k} twice`)); how.set(k, e); }
  assert.deepEqual([...how.keys()].sort(), want.map(key).sort(), say('the layout accounts for every edge'));
  // no two boxes overlap
  for (const a of L.boxes) for (const b of L.boxes) {
    if (a === b) continue;
    assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, say(`${a.key} overlaps ${b.key}`));
  }
  // each box: its border, its labels read back from the painted text
  const cycleOf = new Map();
  f.cycles.forEach((c, i) => c.forEach((id) => cycleOf.set(id, i)));
  const blockers = new Map(f.blockers.map((b) => [b.id, b]));
  const perRow = Math.max(1, Math.floor((Math.max(width, BOX) + 2) / (BOX + 2)));
  for (const b of L.boxes) {
    const kind = b.ids.length > 1 || b.kind === 'list' ? 'list' : cycleOf.has(b.ids[0]) ? 'cycle' : blockers.has(b.ids[0]) ? 'blocker' : 'waiter';
    assert.equal(b.kind, kind, say(b.key));
    assert.equal(at(b.x, b.y), BORDER[kind], say(`${b.key}'s border`));
    if (kind === 'blocker' || kind === 'cycle') {
      const info = blockers.get(b.ids[0]);
      const q = info.quadrant === 'cycle' ? 'cycle' : info.quadrant.replace('-', '·');
      assert.ok(b.lines.includes(`${q} frees ${info.impact}`), say(`${b.key} shows its quadrant and points freed`));
    }
    const up = [], loop = [];
    let cur = null;
    for (let i = 1; i < b.h - 1; i++) {
      const line = [...(text[b.y + i] ?? '')].slice(b.x + 2, b.x + b.w - 2).join('').trimEnd();
      if (line.startsWith('↑ ')) cur = up; else if (line.startsWith('⟳ ')) cur = loop; else if (!line.startsWith('  ')) cur = null;
      if (cur) cur.push(...line.slice(2).split(',').map((s) => s.trim()).filter(Boolean));
    }
    const mine = L.edges.filter((e) => e.box === b.key);
    assert.deepEqual(uniq(up), uniq(mine.filter((e) => e.as === 'label').map((e) => e.from)), say(`${b.key}'s ↑ labels`));
    assert.deepEqual(uniq(loop), uniq(mine.filter((e) => e.as === 'cycle').map((e) => e.from)), say(`${b.key}'s ⟳ labels`));
    if (kind === 'list') {
      const parents = uniq(b.ids.flatMap((id) => f.edges.filter((e) => e[1] === id).map((e) => e[0])));
      assert.equal(parents.length, 1, say(`${b.key}: its tasks wait on one parent`));
      for (const id of b.ids) {
        assert.equal(f.edges.filter((e) => e[1] === id).length, 1, say(`${id} waits only on it`));
        assert.ok(!f.edges.some((e) => e[0] === id), say(`nothing waits on ${id}`));
      }
      assert.ok(b.ids.length > perRow, say(`${b.key} folds more than fit side by side`));
    }
  }
  // no unfolded parent has more such leaves than fit side by side
  const leaves = new Map();
  for (const [a, b] of want) if (!f.edges.some((e) => e[0] === b) && f.edges.filter((e) => e[1] === b).length === 1 && boxOf.get(b).ids.length === 1) leaves.set(a, (leaves.get(a) ?? 0) + 1);
  for (const [p, n] of leaves) assert.ok(n <= perRow, say(`${p} has ${n} leaves unfolded`));
  // a drawn line, read back from the text: a stem under the parent, an unbroken bar, an arrow over the child
  for (const e of L.edges.filter((x) => x.as === 'line')) {
    const pb = boxOf.get(e.from), cb = boxOf.get(e.to);
    const px = pb.x + Math.floor(BOX / 2), cx = cb.x + Math.floor(BOX / 2), y = pb.y + pb.h;
    assert.equal(cb.y, y + 3, say(`${key([e.from, e.to])}: drawn between adjacent rows`));
    assert.equal(cb.layer, pb.layer + 1, say(`${key([e.from, e.to])}: between adjacent layers`));
    assert.equal(at(px, y), '│', say(`${key([e.from, e.to])}: a stem under its parent`));
    assert.equal(at(cx, y + 2), '▼', say(`${key([e.from, e.to])}: an arrow over its child`));
    for (let x = Math.min(px, cx); x <= Math.max(px, cx); x++) assert.ok(BAR.has(at(x, y + 1)), say(`${key([e.from, e.to])}: the bar at ${x}`));
    assert.ok(L.links.some((l) => l.y === y && l.parents.includes(px) && l.children.includes(cx)), say('its link'));
  }
  // a line cannot be misread: one parent or one child, no two bars in a gap overlapping
  for (const l of L.links) {
    assert.ok(l.parents.length === 1 || l.children.length === 1, say('a link is one-to-many or many-to-one'));
    for (const m of L.links) if (m !== l && m.y === l.y) assert.ok(m.x1 < l.x0 || l.x1 < m.x0, say('two bars overlap'));
  }
  // the layers: a task that can start at the top, each one layer below the deepest task it waits on (the edges that
  // close a cycle left out, and those only ever inside a cycle); every other edge points down
  for (const b of L.boxes) {
    const parents = L.edges.filter((e) => e.box === b.key && e.as !== 'cycle').map((e) => boxOf.get(e.from));
    assert.equal(b.layer, parents.length ? 1 + Math.max(...parents.map((p) => p.layer)) : 0, say(`${b.key}'s layer`));
    if (!f.edges.some((e) => b.ids.includes(e[1]))) assert.equal(b.layer, 0, say(`${b.key} can start: at the top`));
    for (const p of parents) assert.ok(p.y < b.y, say(`${p.key} above ${b.key}`));
  }
  for (const e of L.edges.filter((x) => x.as === 'cycle')) assert.ok(cycleOf.has(e.from) && cycleOf.get(e.from) === cycleOf.get(e.to), say(`${key([e.from, e.to])} closes a cycle`));
  for (const c of f.cycles) {
    const inside = want.filter(([a, b]) => c.includes(a) && c.includes(b));
    if (inside.length) assert.ok(inside.some((e) => how.get(key(e)).as === 'cycle'), say('each cycle is broken at an edge written ⟳'));
  }
  if (opts.mark) assert.ok(L.boxes.some((b) => b.marked && b.ids.includes(opts.mark)) && text.some((l) => l.includes(`▶${opts.mark}`)), say('the mark'));
  return L;
}

test('flow property: every edge exactly once, as a drawn line or a label, over the fixtures and generated graphs up to 200 tasks', () => {
  for (const [name, rows] of Object.entries(FIXTURES)) for (const width of [80, 56, 120, 24]) checkFlow(rows, width, {}, name);
  let n = 0, withCycles = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const size = seed <= 4 ? 200 : 2 + ((seed * 37) % 120);
    for (const dag of [true, false]) {
      const rows = randomRows(seed, size, { dag, fan: 1 + (seed % 4) });
      for (const width of [80, 56]) { checkFlow(rows, width, {}, `seed ${seed} ${dag ? 'dag' : 'cyclic'} n=${size}`); n++; }
      const f = facts(rows);
      if (f.blockers.length) checkFlow(rows, 60, { group: f.blockers[0].id, mark: f.blockers[0].id }, `seed ${seed} group`);
      if (!dag && f.cycles.length) withCycles++;
    }
  }
  assert.equal(n, 160);
  assert.ok(withCycles >= 20, `most of the cyclic graphs hold cycles (${withCycles} of 40)`);
});

test('flow: the diamond draws both join edges as lines; a cycle is broken at the edge closing it, written ⟳', () => {
  const d = checkFlow(FIXTURES.diamond, 80, {}, 'diamond');
  assert.deepEqual(d.edges.map((e) => e.as), ['line', 'line', 'line', 'line']);
  const c = checkFlow(FIXTURES.cycle, 80, {}, 'cycle');
  assert.deepEqual(c.edges.filter((e) => e.as === 'cycle').map((e) => [e.from, e.to]), [['T-MUV6RLN440EX', 'T-MUV6RLHEOLBT']],
    'the search from the startable task enters the ring at T-MUV6RLHEOLBT, so the edge back to it closes the ring');
  assert.deepEqual(c.boxes.map((b) => [b.ids[0], b.layer, b.kind]), [
    ['T-MUV6RLPVTLJG', 0, 'blocker'], ['T-MUV6RLHEOLBT', 1, 'cycle'], ['T-MUV6RLKD8PQX', 2, 'cycle'], ['T-MUV6RLN440EX', 3, 'cycle'], ['BF-MUW2X8XJZ6GA', 4, 'waiter'],
  ]);
  // a many-to-many group is written as labels: the mixed fixture's two operator tasks and their three waiters
  const m = checkFlow(FIXTURES.mixed, 80, {}, 'mixed');
  const as = Object.fromEntries(m.edges.map((e) => [key([e.from, e.to]), e.as]));
  assert.equal(as['T-MUV5FVRFPVAZ > T-MUV69RE5XV3X'], 'label');
  assert.equal(as['T-MUV6AP7JOOFN > T-MUV69RE5XV3X'], 'label');
  assert.equal(as['T-MUV5FVRFPVAZ > EN-MUW2X90TLNW4'], 'label', 'an edge skipping a layer');
  assert.equal(as['T-MUV5GNL196VU > EN-MUW2X90TLNW4'], 'line');
});

test('flow: groups side by side when they fit, the one holding the highest-ranked blocker first; else one under another', () => {
  const rows = [...FIXTURES.diamond, row('T-MUV6RLVEZQB6', 'An external hold', { status: 'BLOCKED', blocked_reason: 'vendor' }), row('T-MUV6RLY7JL8N', 'Waits on it', { depends_on: ['T-MUV6RLVEZQB6'] })];
  const wide = checkFlow(rows, 80, {}, 'two groups');
  const box = (L, id) => L.boxes.find((b) => b.ids.includes(id));
  assert.equal(box(wide, 'T-MUV5KYG5H3L3').x, 0, 'the diamond holds the highest-ranked blocker: first');
  assert.equal(box(wide, 'T-MUV6RLVEZQB6').y, 0, 'the second group beside it');
  assert.ok(box(wide, 'T-MUV6RLVEZQB6').x >= 50);
  const narrow = checkFlow(rows, 56, {}, 'two groups');
  assert.equal(box(narrow, 'T-MUV6RLVEZQB6').x, 0, 'no room: under it');
  assert.ok(box(narrow, 'T-MUV6RLVEZQB6').y > box(narrow, 'EN-MUW22U84KBL5').y);
  // the preview's group: only the chosen task's group, it marked
  const one = checkFlow(rows, 80, { group: 'T-MUV6RLY7JL8N', mark: 'T-MUV6RLVEZQB6' }, 'group');
  assert.deepEqual(one.boxes.map((b) => b.ids[0]), ['T-MUV6RLVEZQB6', 'T-MUV6RLY7JL8N']);
});

test('flow: tasks that wait only on one parent, with nothing waiting on them, fold into one list box when more than fit side by side', () => {
  const at80 = checkFlow(FIXTURES.wide, 80, {}, 'wide');
  const list = at80.boxes.filter((b) => b.kind === 'list');
  assert.equal(list.length, 1);
  assert.equal(list[0].ids.length, 7);
  assert.equal(list[0].lines[0], '7 waiting tasks');
  // three such tasks fit side by side at 80: no fold; at 56 only two do
  const three = [...FIXTURES.wide.slice(0, 4)];
  assert.equal(checkFlow(three, 80, {}, 'three').boxes.filter((b) => b.kind === 'list').length, 0);
  assert.equal(checkFlow(three, 56, {}, 'three').boxes.filter((b) => b.kind === 'list').length, 1);
  // the four chain parts wrap onto two rows: only the last row's part draws its line to the join, the rest are labels
  const join = at80.edges.filter((e) => e.to === 'T-MUW5P4R0JOIN');
  assert.deepEqual(join.map((e) => [e.from, e.as]), [['T-MUW5P4R00001', 'label'], ['T-MUW5P4R00002', 'label'], ['T-MUW5P4R00003', 'label'], ['T-MUW5P4R00004', 'line']]);
});

// ── Mermaid ──

/** The edges a Mermaid chart draws, as task ids: [{ from, to, dashed }], and its other facts. */
function parseMermaid(lines) {
  const ids = new Map();
  for (const l of lines) { const m = l.match(/^ {2}(n_\w+)[[(]"([^<"]+)<br\/>/); if (m) ids.set(m[1], m[2]); }
  const edges = lines.map((l) => l.match(/^ {2}(\w+) (-->|-\.->) (\w+)$/)).filter(Boolean).map((m) => ({ from: ids.get(m[1]), to: ids.get(m[3]), dashed: m[2] === '-.->' }));
  const amber = (lines.find((l) => l.startsWith('  linkStyle ')) ?? '').match(/^ {2}linkStyle ([\d,]+) stroke:#ff9e64/)?.[1].split(',').map(Number) ?? [];
  const classes = {};
  for (const l of lines) { const m = l.match(/^ {2}class (\S+) (\w+)$/); if (m) for (const n of m[1].split(',')) classes[ids.get(n) ?? n] = m[2]; }
  return { ids, edges, amber, classes };
}

test('map --mermaid: a top-down flowchart with every edge exactly once, cycles dashed and amber, blockers styled by quadrant', () => {
  const graphs = [...Object.entries(FIXTURES), ...[1, 2, 3].flatMap((s) => [[`dag ${s}`, randomRows(s, 120)], [`cyclic ${s}`, randomRows(s, 120, { dag: false })]])];
  for (const [name, rows] of graphs) {
    const f = facts(rows);
    const lines = mermaid(f, rows);
    assert.equal(lines[0], 'flowchart TD', name);
    const m = parseMermaid(lines);
    assert.deepEqual(m.edges.map((e) => key([e.from, e.to])).sort(), f.edges.map(key).sort(), `${name}: every edge exactly once`);
    const cycleOf = new Map();
    f.cycles.forEach((c, i) => c.forEach((id) => cycleOf.set(id, i)));
    m.edges.forEach((e, i) => {
      const inCycle = cycleOf.has(e.from) && cycleOf.get(e.from) === cycleOf.get(e.to);
      assert.equal(e.dashed, inCycle, `${name}: ${key([e.from, e.to])} dashed only inside a cycle`);
      assert.equal(m.amber.includes(i), inCycle, `${name}: ${key([e.from, e.to])} amber only inside a cycle`);
    });
    const want = { 'major-easy': 'majorEasy', 'major-hard': 'majorHard', 'minor-easy': 'minorEasy', 'minor-hard': 'minorHard', cycle: 'inCycle' };
    for (const b of f.blockers) assert.equal(m.classes[b.id], want[b.quadrant], `${name}: ${b.id} styled by quadrant`);
    for (const id of new Set(f.edges.flat())) if (!f.blockers.some((b) => b.id === id)) assert.equal(m.classes[id], 'waits', `${name}: ${id} plain`);
    assert.equal(lines.filter((l) => /^ {2}cycle_\d+\[\["⟳ CYCLE/.test(l)).length, f.cycles.length, `${name}: a banner per cycle`);
  }
  const lines = mermaid(facts(FIXTURES.cycle), FIXTURES.cycle);
  assert.ok(lines.includes('  classDef inCycle fill:#fff3e0,stroke:#ff9e64,stroke-width:3px,stroke-dasharray:5 5'));
  // a title cannot break the chart: quotes and angle brackets become Mermaid's entity codes
  const odd = [row('T-QUOTE0000001', 'Say "no" to <b> & #1'), row('T-QUOTE0000002', 'x', { depends_on: ['T-QUOTE0000001'] })];
  assert.ok(mermaid(facts(odd), odd).some((l) => l.includes('Say #quot;no#quot; to #lt;b#gt; & #35;1')));
});

// ── speed ──

// Independent fixed work: a render regression must not also increase its own budget. JSON round trips exercise
// allocation/string work without calling the graph or renderer. Interleaving best-of-ten samples discounts pauses
// from other suite processes on both sides; a slower runner increases both times instead of tripping a fixed 20 ms.
const calibrationRows = Array.from({ length: 1000 }, (_, i) => ({ id: i, title: `Calibration row ${i}`, parents: [i - 1, i - 2] }));
function calibrateRender() {
  let result;
  for (let i = 0; i < 10; i++) result = JSON.parse(JSON.stringify(calibrationRows));
  return result;
}
function measureRender(render) {
  const time = (work) => { const start = performance.now(); work(); return performance.now() - start; };
  for (let i = 0; i < 5; i++) { calibrateRender(); render(); } // warm both before measuring
  const calibration = [], rendering = [];
  for (let i = 0; i < 10; i++) {
    calibration.push(time(calibrateRender));
    rendering.push(time(render));
  }
  const renderMs = Math.min(...rendering), calibrationMs = Math.min(...calibration);
  return { renderMs, calibrationMs, ratio: renderMs / calibrationMs };
}
function assertRenderSpeed({ renderMs, calibrationMs, ratio }) {
  // Measured locally: 5.56 ms render / 2.42 ms calibration = 2.30×. An 8× limit leaves about 3.5× margin,
  // unlike the old 20 ms limit that failed at 22 ms in CI. The ten-render fixture below must still be rejected.
  assert.ok(ratio < 8, `render budget exceeded: ${renderMs.toFixed(2)} ms / ${calibrationMs.toFixed(2)} ms calibration = ${ratio.toFixed(2)}× (limit 8×)`);
}
const speedRows = randomRows(7, 200, { dag: false });
const renderForSpeed = () => { const f = facts(speedRows); return [mapText(f, speedRows, 80), mermaid(f, speedRows)]; };

test('rendering a 200-task generated backlog (facts, table, flow and Mermaid) stays within the calibrated budget', (t) => {
  const measurement = measureRender(renderForSpeed);
  t.diagnostic(`render ${measurement.renderMs.toFixed(2)} ms; calibration ${measurement.calibrationMs.toFixed(2)} ms; ratio ${measurement.ratio.toFixed(2)}× / 8×`);
  assertRenderSpeed(measurement);
});

test('the calibrated render budget rejects an order-of-magnitude slowdown', (t) => {
  // Repeating real rendering ten times adds actual work, rather than asserting against invented timing numbers.
  const measurement = measureRender(() => { for (let i = 0; i < 10; i++) renderForSpeed(); });
  t.diagnostic(`slowed render ${measurement.renderMs.toFixed(2)} ms; calibration ${measurement.calibrationMs.toFixed(2)} ms; ratio ${measurement.ratio.toFixed(2)}× / 8×`);
  assert.throws(() => assertRenderSpeed(measurement), { code: 'ERR_ASSERTION', message: /render budget exceeded/ });
});
