// backlog_map_render.mjs: the blocker map drawn (docs/OPS-MENU.md, "BACKLOG"). Pure: every function here draws the
// graph facts backlog_map.mjs's blockerMap returns ({ blockers, edges, cycles }) and the list rows' titles, and
// decides nothing about the graph itself.
//
//   bannerLines   one ⟳ CYCLE banner per ring, naming it in order, and that one depends_on must be broken
//   quadrantTable a box-drawn table: rows major and minor (and cycle, when there is one), columns easy and hard to
//                 clear; each blocker with its id, kind, points freed, title and whether it is ready
//   flowLayout    the top-down flow's geometry: each connected group of tasks laid out on its own, the tasks that
//                 can start at the top, each task one layer below the deepest task it waits on (a cycle broken at
//                 the edge a depth-first search from the startable tasks finds closing it), each layer ordered by
//                 the mean position of its parents; a line between adjacent layers only where it cannot be misread
//                 (one parent fanning out or several merging into one child, not overlapping another line), every
//                 other edge a label in the waiting task's box (↑ <ids>, ⟳ <id> for the edge closing a cycle). Every
//                 edge is accounted for exactly once in its `edges`
//   flowText      that layout painted as text: heavy borders for a blocker, light for a task that only waits,
//                 double for a cycle member
//   mermaid       a top-down Mermaid flowchart of the same facts (map --mermaid)
//   mapText       what backlog_cli.mjs map prints: the banners, the table, then the flow
//   mapPreview    the BACKLOG map lens's preview: the banners, the table and the selected blocker's group, marked ▶
import { cpCols } from './markdown_view.mjs';
import { cycleLoops, MAJOR } from './backlog_map.mjs';

export const BOX = 24;            // a flow box's width, its borders included
const TEXT = BOX - 4;             // the columns of text inside one
const GAP = 2;                    // between two boxes in a row
const GROUP_GAP = 4;              // between two groups side by side
const LABEL = 9;                  // the table's row label column
const NARROW = 54;                // under this the table is one column: two would cut a marked id (▶ and 15)

/** Append v to the list a map keeps under k. */
const push = (map, k, v) => { const l = map.get(k); if (l) l.push(v); else map.set(k, [v]); };
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ── Text widths: every line fits the width it is given ──

/** The columns a string takes on screen. */
export const cols = (s) => {
  const t = String(s);
  if (/^[\x20-\x7e]*$/.test(t)) return t.length;   // plain ASCII: one column each
  let n = 0;
  for (const ch of t) n += cpCols(ch.codePointAt(0));
  return n;
};
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const pad = (s, w) => `${s}${' '.repeat(Math.max(0, w - cols(s)))}`;

/** Cut text to w columns, an ellipsis marking the cut. */
function cut(s, w) {
  const text = flat(s);
  if (cols(text) <= w) return text;
  let out = '', n = 0;
  for (const ch of text) {
    const c = cpCols(ch.codePointAt(0));
    if (n + c > w - 1) break;
    out += ch; n += c;
  }
  return `${out.trimEnd()}…`;
}

/** Wrap text at word boundaries to w columns, the first line led by first, later ones by indent; a word no line holds is cut. */
function wrap(text, w, first = '', indent = '') {
  const lines = [];
  let line = first, empty = true;
  for (const word0 of flat(text).split(' ').filter(Boolean)) {
    let word = cut(word0, Math.max(1, w - cols(lines.length ? indent : first)));
    if (!empty && cols(line) + 1 + cols(word) > w) {
      lines.push(line); line = indent; empty = true;
      word = cut(word0, Math.max(1, w - cols(indent)));   // the new line's lead may be longer than the old one's
    }
    line += empty ? word : ` ${word}`;
    empty = false;
  }
  if (!empty) lines.push(line);
  return lines;
}

/** At most n lines of wrapped text, the last cut with an ellipsis when there is more. */
function clip(text, w, n) {
  const lines = wrap(text, w);
  return lines.length <= n ? lines : [...lines.slice(0, n - 1), cut(lines.slice(n - 1).join(' '), w)];
}

// ── Cycle banners ──

const NO_BLOCKERS = 'nothing waits on another open task: no blockers to map';
const CYCLE_NOTE = 'none of these can start: one depends_on must be broken';

/** The banners every render opens with: per ring, "⟳ CYCLE  T-X → T-Y → T-Z → T-X" (each waits on the one before). */
export function bannerLines(facts, width) {
  const out = [];
  for (const cycle of facts.cycles) {
    for (const ring of cycleLoops(cycle, facts.edges)) {
      const head = '⟳ CYCLE  ';
      const parts = [...ring.slice(1), ring[0]].map((id) => `→ ${id}`);
      // later lines under the first id, or two columns in when that leaves too little room for one
      const indent = ' '.repeat(Math.max(...parts.map(cols)) + cols(head) <= width ? cols(head) : 2);
      let line = `${head}${cut(ring[0], Math.max(1, width - cols(head)))}`;
      for (const part of parts) {
        if (cols(line) + 1 + cols(part) <= width) line += ` ${part}`;
        else { out.push(line); line = `${indent}${cut(part, width - indent.length)}`; }
      }
      out.push(line);
    }
    out.push(...wrap(CYCLE_NOTE, width, '  ', '  '));
  }
  return out;
}

// ── The quadrant table ──

/**
 * A blocker's state in words: ready to start; blocked (on the tasks it waits on, by its status, with its reason);
 * in flight (where, and what it still waits on: not for a second agent); or in a cycle.
 */
export function startText(b) {
  if (b.state === 'cycle') return 'in a cycle';
  if (b.state === 'ready') return 'ready to start';
  const on = b.waits_on?.length ? `blocked on ${b.waits_on.join(', ')}` : '';
  if (b.state === 'flight') return `in flight: ${b.flight}${on ? `, ${on}` : ''}`;
  const by = b.status === 'DEFERRED' ? 'deferred' : b.status === 'BLOCKED' ? `blocked${b.blocked_reason ? `: ${b.blocked_reason}` : ''}` : '';
  return [by, on].filter(Boolean).join('; ');
}

/**
 * The quadrant table's lines, width columns wide: major and minor rows, easy and hard columns, then the cycle row.
 * Under NARROW columns (a narrow preview pane) it is one column with a heading row per quadrant instead.
 */
export function quadrantTable(facts, width, { mark = null } = {}) {
  if (!facts.blockers.length) return wrap(NO_BLOCKERS, width);
  const room = Math.max(24, width - 10 - LABEL);
  const w1 = Math.floor(room / 2), w2 = room - w1;
  const entry = (b, w) => [
    cut(`${b.id === mark ? '▶ ' : ''}${b.id}`, w),
    ...wrap(`${b.kind} · frees ${b.impact}`, w),
    ...clip(b.title ?? '', w, 2),
    ...wrap(startText(b), w, '', '  '),
  ];
  const cell = (list, w) => (list.length ? list.flatMap((b, i) => [...(i ? [''] : []), ...entry(b, w)]) : ['—']);
  const of = (q) => facts.blockers.filter((b) => b.quadrant === q);
  if (width < NARROW) {
    // too narrow for two columns of ids: one column, a heading row per quadrant
    const w = Math.max(16, width - 4);
    const rule = (l, r) => `${l}${'─'.repeat(w + 2)}${r}`;
    const sections = [['major', 'easy'], ['major', 'hard'], ['minor', 'easy'], ['minor', 'hard']]
      .map(([size, effort]) => [`${size} (frees ${size === 'major' ? '≥' : '<'} ${MAJOR}) · ${effort} to clear`, `${size}-${effort}`]);
    if (of('cycle').length) sections.push(['cycle · stuck', 'cycle']);
    const out = [rule('┌', '┐')];
    sections.forEach(([title, q], i) => {
      out.push(`│ ${pad(cut(title, w), w)} │`, rule('├', '┤'), ...cell(of(q), w).map((l) => `│ ${pad(l, w)} │`));
      out.push(i + 1 < sections.length ? rule('├', '┤') : rule('└', '┘'));
    });
    return out;
  }
  const line = (l, r, m, widths) => `${l}${widths.map((w) => '─'.repeat(w + 2)).join(m)}${r}`;
  const block = (label, cells, widths) => {
    const h = Math.max(label.length, ...cells.map((c) => c.length));
    return Array.from({ length: h }, (_, i) => `│ ${pad(label[i] ?? '', LABEL)} │ ${cells.map((c, j) => pad(c[i] ?? '', widths[j])).join(' │ ')} │`);
  };
  const two = [LABEL, w1, w2];
  const out = [line('┌', '┐', '┬', two), ...block([''], [['easy to clear'], ['hard to clear']], [w1, w2])];
  for (const [size, label] of [['major', `frees ≥ ${MAJOR}`], ['minor', `frees < ${MAJOR}`]]) {
    out.push(line('├', '┤', '┼', two), ...block([size, label], [cell(of(`${size}-easy`), w1), cell(of(`${size}-hard`), w2)], [w1, w2]));
  }
  const stuck = of('cycle');
  if (!stuck.length) return [...out, line('└', '┘', '┴', two)];
  const span = w1 + w2 + 3;
  out.push(`├${'─'.repeat(LABEL + 2)}┼${'─'.repeat(w1 + 2)}┴${'─'.repeat(w2 + 2)}┤`);
  out.push(...block(['cycle', 'stuck'], [cell(stuck, span)], [span]), line('└', '┘', '┴', [LABEL, span]));
  return out;
}

// ── The top-down flow ──

/**
 * The flow's geometry at width columns: { width, height, boxes, links, edges }.
 *   boxes  [{ key, ids, kind: blocker | waiter | cycle | list, layer, x, y, w, h, lines, marked }]: a list box holds the
 *          tasks that wait only on one parent, with nothing waiting on them, when more of them than fit side by side
 *   links  [{ y, x0, x1, parents, children }]: a drawn line, three rows from y: a stem under each parent's centre,
 *          a bar from x0 to x1, an arrow over each child's centre
 *   edges  [{ from, to, as: line | label | cycle, box }]: every fact edge once, and where it is drawn (box: the key
 *          of the box its waiter is in, which carries the label)
 * group: only the connected group holding that task; mark: the task whose box is marked ▶.
 */
export function flowLayout(facts, rows, width, { group = null, mark = null } = {}) {
  const W = Math.max(BOX, width);
  const perRow = Math.max(1, Math.floor((W + GAP) / (BOX + GAP)));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const blocker = new Map(facts.blockers.map((b, i) => [b.id, { ...b, rank: i }]));
  const inCycle = new Set(facts.cycles.flat());
  const rankOf = (id) => blocker.get(id)?.rank ?? Number.MAX_SAFE_INTEGER;
  const order = (a, b) => rankOf(a) - rankOf(b) || byText(a, b);
  const out = new Map(), inn = new Map();
  for (const [a, b] of facts.edges) { push(out, a, b); push(inn, b, a); }
  for (const list of out.values()) list.sort(order);
  const nodes = [...new Set(facts.edges.flat())].sort(order);
  const key2 = (a, b) => `${a}\n${b}`;

  // the cycle-closing edges: a depth-first search from the tasks that can start, then from any task not yet reached
  const back = new Set(), seen = new Map();
  for (const root of [...nodes.filter((n) => !inn.has(n)), ...nodes]) {
    if (seen.has(root)) continue;
    seen.set(root, 1);
    const stack = [[root, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const succ = out.get(top[0]) ?? [];
      if (top[1] >= succ.length) { seen.set(top[0], 2); stack.pop(); continue; }
      const w = succ[top[1]++];
      if (seen.get(w) === 1) back.add(key2(top[0], w));
      else if (!seen.has(w)) { seen.set(w, 1); stack.push([w, 0]); }
    }
  }
  // the layers: the longest path over the edges left once those are broken
  const indeg = new Map(nodes.map((n) => [n, 0]));
  for (const [a, b] of facts.edges) if (!back.has(key2(a, b))) indeg.set(b, indeg.get(b) + 1);
  const layer = new Map(), queue = nodes.filter((n) => indeg.get(n) === 0);
  for (const n of queue) layer.set(n, 0);
  while (queue.length) {
    const v = queue.shift();
    for (const w of out.get(v) ?? []) {
      if (back.has(key2(v, w))) continue;
      layer.set(w, Math.max(layer.get(w) ?? 0, layer.get(v) + 1));
      indeg.set(w, indeg.get(w) - 1);
      if (indeg.get(w) === 0) queue.push(w);
    }
  }
  // the connected groups (union-find), the one holding the highest-ranked blocker first
  const root = new Map(nodes.map((n) => [n, n]));
  const find = (x) => { while (root.get(x) !== x) { root.set(x, root.get(root.get(x))); x = root.get(x); } return x; };
  for (const [a, b] of facts.edges) { const ra = find(a), rb = find(b); if (ra !== rb) root.set(rb, ra); }
  const groups = new Map();
  for (const n of nodes) push(groups, find(n), n);
  const edgesOf = new Map();   // each group's edges, keyed by its first task
  for (const e of facts.edges) { const g = groups.get(find(e[0])); push(edgesOf, g[0], e); }
  let chosen = [...groups.values()].sort((g, h) => order(g[0], h[0]));
  if (group) chosen = chosen.filter((g) => g.includes(group));

  const edgesOut = [], boxesOut = [], linksOut = [];
  const laid = chosen.map((g) => layGroup(g));
  // groups side by side while they fit, else on the next band; the groups in a band share its rows, each row as
  // tall as its tallest box and each gap as tall as its tallest, so their boxes and lines line up
  const bands = [];
  let cursor = 0;
  for (const lg of laid) {
    if (!bands.length || (cursor > 0 && cursor + lg.width > W)) { bands.push([]); cursor = 0; }
    bands.at(-1).push({ lg, x: cursor });
    cursor += lg.width + GROUP_GAP;
  }
  let bandY = 0;
  for (const band of bands) {
    const rowH = [], gapH = [];
    for (const { lg } of band) {
      lg.rowH.forEach((h, i) => { rowH[i] = Math.max(rowH[i] ?? 0, h); });
      lg.gapH.forEach((h, i) => { gapH[i] = Math.max(gapH[i] ?? 0, h); });
    }
    const rowY = [];
    let y = bandY;
    rowH.forEach((h, i) => { rowY[i] = y; y += h + (i + 1 < rowH.length ? gapH[i] ?? 1 : 0); });
    for (const { lg, x } of band) {
      for (const b of lg.boxes) boxesOut.push({ ...b, x: b.x + x, y: rowY[b.row], h: rowH[b.row], row: undefined });
      for (const l of lg.links) linksOut.push({ ...l, y: rowY[l.row] + rowH[l.row], x0: l.x0 + x, x1: l.x1 + x, parents: l.parents.map((p) => p + x), children: l.children.map((c) => c + x), row: undefined });
      edgesOut.push(...lg.edges);
    }
    bandY = y + 1;
  }
  for (const o of [...boxesOut, ...linksOut]) delete o.row;
  return { width: W, height: bands.length ? bandY - 1 : 0, boxes: boxesOut, links: linksOut, edges: edgesOut };

  function layGroup(g) {
    const gEdges = edgesOf.get(g[0]);
    // fold: the tasks that wait only on one parent, with nothing waiting on them, when more than fit side by side
    const leaves = new Map();
    for (const n of g) if (!out.has(n) && inn.get(n)?.length === 1) push(leaves, inn.get(n)[0], n);
    const folded = new Map(), boxes = new Map();
    for (const [p, list] of leaves) {
      if (list.length <= perRow) continue;
      const key = `list:${p}`;
      for (const n of list) folded.set(n, key);
      boxes.set(key, { key, ids: [...list].sort(order), kind: 'list', layer: layer.get(p) + 1 });
    }
    for (const n of g) if (!folded.has(n)) boxes.set(n, { key: n, ids: [n], kind: inCycle.has(n) ? 'cycle' : blocker.has(n) ? 'blocker' : 'waiter', layer: layer.get(n) });
    const boxOf = (id) => folded.get(id) ?? id;
    const parentsOf = new Map();
    for (const [a, b] of gEdges) {
      if (back.has(key2(a, b))) continue;
      const k = boxOf(b);
      if (!(parentsOf.get(k) ?? []).includes(boxOf(a))) push(parentsOf, k, boxOf(a));
    }
    // the layers in order, each by the mean position of its parents, then into rows of perRow boxes
    const byLayer = [];
    for (const b of boxes.values()) (byLayer[b.layer] ??= []).push(b);
    const rowsOf = [];
    for (const list of byLayer) {
      if (!list) continue;
      const mean = (b) => { const ps = parentsOf.get(b.key) ?? []; return ps.length ? ps.reduce((s, p) => s + boxes.get(p).x, 0) / ps.length : -1; };
      list.sort((a, b) => mean(a) - mean(b) || order(a.ids[0], b.ids[0]));
      list.forEach((b, i) => {
        if (i % perRow === 0) rowsOf.push({ layer: b.layer, boxes: [] });
        b.x = (i % perRow) * (BOX + GAP);
        b.row = rowsOf.length - 1;
        rowsOf.at(-1).boxes.push(b);
      });
    }
    const centre = (b) => b.x + Math.floor(BOX / 2);
    // the lines: between a row and the next layer's first row, a group of edges joined by a shared box, drawn when
    // it has one parent or one child and its bar overlaps no other drawn bar
    const how = new Map();   // fact edge -> 'line'
    const gaps = rowsOf.map(() => []);
    const between = rowsOf.map(() => new Map());   // row -> the edges from it to the next row, by box pair
    for (const [a, b] of gEdges) {
      if (back.has(key2(a, b))) continue;
      const pa = boxes.get(boxOf(a)), cb = boxes.get(boxOf(b));
      if (cb.row !== pa.row + 1 || rowsOf[pa.row].layer + 1 !== cb.layer) continue;
      const pairs = between[pa.row], k = key2(pa.key, cb.key);
      if (!pairs.has(k)) pairs.set(k, [[pa, cb]]);
      pairs.get(k).push([a, b]);
    }
    for (let r = 0; r + 1 < rowsOf.length; r++) {
      const pairs = between[r];
      if (!pairs.size) continue;
      const uf = new Map();
      const find2 = (x) => { while (uf.get(x) !== x) x = uf.get(x); return x; };
      for (const [[pa, cb]] of pairs.values()) {
        for (const k of [`p${pa.key}`, `c${cb.key}`]) if (!uf.has(k)) uf.set(k, k);
        const x = find2(`p${pa.key}`), y = find2(`c${cb.key}`);
        if (x !== y) uf.set(y, x);
      }
      const comps = new Map();
      for (const [[pa, cb], ...facts2] of pairs.values()) {
        const k = find2(`p${pa.key}`);
        const c = comps.get(k) ?? { parents: new Set(), children: new Set(), edges: [] };
        c.parents.add(pa); c.children.add(cb); c.edges.push(...facts2);
        comps.set(k, c);
      }
      const drawable = [...comps.values()].filter((c) => c.parents.size === 1 || c.children.size === 1).map((c) => {
        const xs = [...c.parents, ...c.children].map(centre);
        return { ...c, x0: Math.min(...xs), x1: Math.max(...xs) };
      }).sort((a, b) => a.x1 - b.x1 || a.x0 - b.x0);
      let last = -Infinity;
      for (const c of drawable) {
        if (c.x0 <= last) continue;
        last = c.x1;
        gaps[r].push({ x0: c.x0, x1: c.x1, parents: [...c.parents].map(centre).sort((a, b) => a - b), children: [...c.children].map(centre).sort((a, b) => a - b) });
        for (const [a, b] of c.edges) how.set(key2(a, b), 'line');
      }
    }
    // every other edge a label in its waiting task's box: ↑ <ids>, or ⟳ <id> for the one closing a cycle
    const edges = [], up = new Map(), loop = new Map();
    const add = (m, k, id) => { const l = m.get(k) ?? []; if (!l.includes(id)) l.push(id); m.set(k, l); };
    for (const [a, b] of gEdges) {
      const box = boxOf(b);
      const as = back.has(key2(a, b)) ? 'cycle' : how.get(key2(a, b)) ?? 'label';
      if (as === 'cycle') add(loop, box, a);
      if (as === 'label') add(up, box, a);
      edges.push({ from: a, to: b, as, box });
    }
    // the boxes' text, then the rows' heights and the boxes' places
    const ids = (sym, list) => wrap(list.sort(order).join(', '), TEXT, `${sym} `, '  ');
    for (const b of boxes.values()) {
      const lines = [];
      if (b.kind === 'list') {
        lines.push(`${b.ids.length} waiting tasks`, ...b.ids.map((id) => cut(id, TEXT)));
      } else {
        const id = b.ids[0], info = blocker.get(id);
        lines.push(cut(id, TEXT), ...clip(byId.get(id)?.title ?? '', TEXT, 2));
        if (info) lines.push(cut(`${info.quadrant === 'cycle' ? 'cycle' : info.quadrant.replace('-', '·')} frees ${info.impact}`, TEXT));
      }
      if (up.has(b.key)) lines.push(...ids('↑', up.get(b.key)));
      if (loop.has(b.key)) lines.push(...ids('⟳', loop.get(b.key)));
      b.lines = lines;
      b.marked = mark != null && b.ids.includes(mark);
    }
    const rowH = rowsOf.map((row) => Math.max(...row.boxes.map((b) => b.lines.length + 2)));
    const gapH = rowsOf.slice(1).map((_, r) => (gaps[r].length ? 3 : 1));
    const links = gaps.flatMap((list, r) => list.map((l) => ({ ...l, row: r })));
    const width = Math.max(...rowsOf.map((row) => row.boxes.length * BOX + (row.boxes.length - 1) * GAP));
    const boxList = [...boxes.values()].map(({ key, ids: list, kind, layer: at, x, row, lines, marked }) => ({ key, ids: list, kind, layer: at, x, row, w: BOX, lines, marked }));
    return { width, rowH, gapH, boxes: boxList, links, edges };
  }
}

const BORDERS = {
  blocker: ['┏', '━', '┓', '┃', '┗', '┛'],
  cycle: ['╔', '═', '╗', '║', '╚', '╝'],
  waiter: ['┌', '─', '┐', '│', '└', '┘'],
  list: ['┌', '─', '┐', '│', '└', '┘'],
};
/** The bar's character where a parent's stem (up), a child's arrow (down) and the bar's two sides meet. */
const JOIN = { '1100': '│', '1111': '┼', '1110': '┤', '1101': '├', '1011': '┴', '1010': '┘', '1001': '└',
  '0111': '┬', '0110': '┐', '0101': '┌', '0011': '─', '1000': '│', '0100': '│' };

/** The flow layout painted as text lines. */
export function flowText(layout) {
  if (!layout.boxes.length) return [];
  const grid = Array.from({ length: layout.height }, () => Array(layout.width).fill(' '));
  const put = (x, y, s) => {
    for (const ch of s) {
      const c = cpCols(ch.codePointAt(0));
      if (c === 0) { grid[y][x - 1] += ch; continue; }
      grid[y][x] = ch;
      if (c === 2) grid[y][x + 1] = '';
      x += c;
    }
  };
  for (const b of layout.boxes) {
    const [tl, hz, tr, vt, bl, br] = BORDERS[b.kind];
    put(b.x, b.y, `${tl}${hz.repeat(b.w - 2)}${tr}`);
    for (let i = 0; i < b.h - 2; i++) put(b.x, b.y + 1 + i, `${vt}${i === 0 && b.marked ? '▶' : ' '}${pad(b.lines[i] ?? '', b.w - 4)} ${vt}`);
    put(b.x, b.y + b.h - 1, `${bl}${hz.repeat(b.w - 2)}${br}`);
  }
  for (const l of layout.links) {
    for (const x of l.parents) grid[l.y][x] = '│';
    for (let x = l.x0; x <= l.x1; x++) {
      const k = `${+l.parents.includes(x)}${+l.children.includes(x)}${+(x > l.x0)}${+(x < l.x1)}`;
      grid[l.y + 1][x] = JOIN[k] ?? '─';
    }
    for (const x of l.children) grid[l.y + 2][x] = '▼';
  }
  return grid.map((row) => row.join('').trimEnd());
}

// ── Mermaid ──

const STYLE = {
  'major-easy': 'fill:#fff3e0,stroke:#c62828,stroke-width:3px',
  'major-hard': 'fill:#fff3e0,stroke:#ef6c00,stroke-width:3px',
  'minor-easy': 'fill:#e8f5e9,stroke:#2e7d32,stroke-width:3px',
  'minor-hard': 'fill:#eceff1,stroke:#546e7a,stroke-width:3px',
  inCycle: 'fill:#fff3e0,stroke:#ff9e64,stroke-width:3px,stroke-dasharray:5 5',
  waits: 'fill:#ffffff,stroke:#9e9e9e,stroke-width:1px',
  banner: 'fill:#fff3e0,stroke:#ff9e64,color:#805234',
};
const CLASS = (q) => q.replace(/-(\w)/, (_, c) => c.toUpperCase());

/** The map as a top-down Mermaid flowchart: every edge once, cycle edges dashed and amber, blockers styled by quadrant. */
export function mermaid(facts, rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const blocker = new Map(facts.blockers.map((b) => [b.id, b]));
  const cycleOf = new Map();
  facts.cycles.forEach((c, i) => c.forEach((id) => cycleOf.set(id, i)));
  const used = new Set(), nid = new Map();
  const node = (id) => {
    if (!nid.has(id)) {
      let n = `n_${id.replace(/[^A-Za-z0-9]/g, '_')}`;
      while (used.has(n)) n += '_';
      used.add(n); nid.set(id, n);
    }
    return nid.get(id);
  };
  const esc = (s) => String(s).replace(/#/g, '#35;').replace(/"/g, '#quot;').replace(/</g, '#lt;').replace(/>/g, '#gt;');
  const out = ['flowchart TD'];
  const classes = new Map();
  const tag = (cls, n) => push(classes, cls, n);
  facts.cycles.forEach((cycle, i) => {
    const rings = cycleLoops(cycle, facts.edges).map((ring) => `⟳ CYCLE  ${[...ring, ring[0]].join(' → ')}`);
    out.push(`  cycle_${i}[["${esc(rings.join('<br/>'))}<br/>${esc(CYCLE_NOTE)}"]]`);
    tag('banner', `cycle_${i}`);
  });
  const ranked = [...new Set([...facts.blockers.map((b) => b.id), ...facts.edges.map((e) => e[1]).sort(byText)])];
  for (const id of ranked) {
    const b = blocker.get(id);
    const title = esc(cut(byId.get(id)?.title ?? '', 48));
    if (b) {
      out.push(`  ${node(id)}["${esc(id)}<br/>${title}<br/>${b.quadrant === 'cycle' ? 'cycle' : b.quadrant.replace('-', '·')} · frees ${b.impact}"]`);
      tag(b.quadrant === 'cycle' ? 'inCycle' : CLASS(b.quadrant), node(id));
    } else {
      out.push(`  ${node(id)}("${esc(id)}<br/>${title}")`);
      tag('waits', node(id));
    }
  }
  const amber = [];
  facts.edges.forEach(([a, b], i) => {
    const inCycle = cycleOf.has(a) && cycleOf.get(a) === cycleOf.get(b);
    out.push(`  ${node(a)} ${inCycle ? '-.->' : '-->'} ${node(b)}`);
    if (inCycle) amber.push(i);
  });
  for (const [q, style] of Object.entries(STYLE)) {
    const cls = q.includes('-') ? CLASS(q) : q;
    if (!classes.has(cls)) continue;
    out.push(`  classDef ${cls} ${style}`, `  class ${classes.get(cls).join(',')} ${cls}`);
  }
  if (amber.length) out.push(`  linkStyle ${amber.join(',')} stroke:#ff9e64,stroke-width:2px,stroke-dasharray:5 5`);
  return out;
}

// ── The whole map ──

const LEGEND = '┏┓ blocker · ┌┐ only waits · ╔╗ in a cycle · ▼ waits on the box above · ↑ also waits on · ⟳ waits on, closing a cycle';

/** The flow's heading and legend, wrapped to width. */
const flowHead = (width) => [...wrap('top-down flow: the ready tasks at the top, each under the deepest task it waits on', width), ...wrap(LEGEND, width, '', '  ')];

/** What backlog_cli.mjs map prints: the cycle banners, the quadrant table, then the flow, as text lines. */
export function mapText(facts, rows, width = 80) {
  if (!facts.blockers.length) return wrap(NO_BLOCKERS, width).join('\n');
  const banners = bannerLines(facts, width);
  return [...banners, ...(banners.length ? [''] : []), ...quadrantTable(facts, width), '', ...flowHead(width), '',
    ...flowText(flowLayout(facts, rows, width))].join('\n');
}

/**
 * The map lens's preview of one blocker: the banners, the table and that blocker's group of the flow, it marked ▶.
 * A pane narrower than a flow box gets the table alone, and a line saying so.
 */
export function mapPreview(facts, rows, id, width) {
  const banners = bannerLines(facts, width);
  const flow = width < BOX ? wrap(`the flow needs ${BOX} columns`, width)
    : [...flowHead(width), '', ...flowText(flowLayout(facts, rows, width, { group: id, mark: id }))];
  return [...banners, ...(banners.length ? [''] : []), ...quadrantTable(facts, width, { mark: id }), '', ...flow].join('\n');
}
