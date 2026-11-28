#!/usr/bin/env node
// MEMORY's read-only snapshot, pure lenses, cap band and topic viewer. The shell owns its temporary cache, and this
// draws into it: `draw --snapshot <file> --cache <dir> --lens <lens> --cols <n> [--step next|prev]` writes the lens
// order (<dir>/lenses), every lens (rows.<lens>, header.<lens>), every row's preview at the pane's width
// (preview.<id>, then pwidth) and the lens on screen (lens, rows, header), so the view's tab, shift-tab and preview
// are sh over those files (ops_view.sh lens and task), not a zsh and a node per key (docs/research/ops-latency.md).
// rows, header, next and preview stay as the keys' fallback for a file the draw did not leave.
import { existsSync, readFileSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { memoryDir } from '../plugin/lib/claude-paths.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { parseFrontMatter, matchesClosely } from '../plugin/scripts/memory-topic-validator.mjs';
import { parseRow } from '../plugin/scripts/memory-row-validator.mjs';
import { wrap, cut, textCols, listWidth, paneWidth } from './backlog_view.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { paint } from './style.mjs';

const CAP_BYTES = 25 * 1024, CAP_LINES = 200;
const LABELS = { loaded: 'Loaded', inbox: 'Inbox', attention: 'Attention', archive: 'Archive', proposal: 'Proposal' };
const GUIDANCE = 'No MEMORY.md index. Write the topic file in the memory folder with front matter (name, description, metadata.type), then queue its row with orbit memory inbox-add. See docs/MEMORY.md step 1.';
const flat = value => String(value ?? '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim();
const linesOf = text => text.split('\n');

/** Read Markdown and committed change dates only. Missing folders and unreadable/escaping files stay absent. */
export function readMemorySnapshot(dir, { staleMonths = 6, now = new Date().toISOString() } = {}) {
  const files = {}, lastChanges = {};
  const scan = prefix => {
    let entries;
    try { entries = readdirSync(containedPath(dir, prefix || '.'), { withFileTypes: true }); } catch { return; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const file = prefix + entry.name;
      if (/[\x00-\x1f\x7f]/.test(file)) continue;
      if (entry.isDirectory() && entry.name === '_archive' && !prefix) { scan('_archive/'); continue; }
      if (!file.endsWith('.md')) continue;
      try {
        const path = containedPath(dir, file);
        if (statSync(path).isFile()) files[file] = { text: readFileSync(path, 'utf8') };
      } catch { /* Display dangling links; never follow a link outside memory. */ }
    }
  };
  scan('');
  const git = args => spawnSync('git', ['--no-optional-locks', '-C', dir, '-c', 'core.quotepath=false', ...args],
    { encoding: 'utf8', timeout: 5000, maxBuffer: 8 * 1024 * 1024 });
  const top = git(['rev-parse', '--show-toplevel']);
  let ownRepo = false;
  try { ownRepo = top.status === 0 && realpathSync(top.stdout.trim()) === realpathSync(dir); } catch { /* Missing folder. */ }
  if (ownRepo) {
    const history = git(['log', '--format=%cI', '--name-only', '--', '.']);
    if (history.status === 0) {
      let date;
      for (const line of history.stdout.split('\n')) {
        if (/^\d{4}-\d{2}-\d{2}T/.test(line)) date = line;
        else if (date && Object.hasOwn(files, line) && !lastChanges[line]) lastChanges[line] = date;
      }
    }
    // A local edit is not "unchanged for N months". Untracked topics already have no committed date.
    const changed = git(['diff', '--name-only', 'HEAD', '--', '.']);
    if (changed.status === 0) for (const file of changed.stdout.trim().split('\n')) {
      if (files[file]) { delete lastChanges[file]; files[file].uncommitted = true; }
    }
  }
  return { dir, files, lastChanges, staleMonths, now };
}

function metadata(text) {
  const front = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!front) return {};
  try { const data = parseFrontMatter(front[1]); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; }
  catch { return {}; }
}

function indexRows(text) {
  let section = 'Unsectioned';
  return linesOf(text).flatMap((raw, i) => {
    const line = raw.replace(/\r$/, '');
    const heading = line.match(/^## (.+)/);
    if (heading) section = flat(heading[1]);
    const strict = parseRow(line);
    const loose = line.match(/^(?:- |\| )?\[([^\]]*)\]\(([^)]+\.md)\)(?:\s*-\s*(.*))?/);
    if (!loose) return [];
    return [{ section, line: i + 1, name: strict?.name ?? loose[1], file: (strict?.file ?? loose[2]).replace(/^`|`$/g, ''), hook: strict?.hook ?? loose[3] ?? '', priority: strict?.priority ?? 'normal' }];
  });
}

function monthsSince(date, now) {
  if (!date || !now) return null;
  const from = new Date(date), to = new Date(now);
  if (!Number.isFinite(+from) || !Number.isFinite(+to)) return null;
  return Math.max(0, (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth() - (to.getUTCDate() < from.getUTCDate() ? 1 : 0));
}

/** All operator-visible facts, derived from supplied text and dates; no filesystem or git calls. */
export function buildMemoryView({ files = {}, lastChanges = {}, staleMonths = 6, now = null, dir = '' } = {}) {
  const text = files['MEMORY.md']?.text ?? '';
  const lines = linesOf(text);
  const lineCount = text ? lines.length - (text.endsWith('\n') ? 1 : 0) : 0;
  let cumulative = 0, cutLine = lineCount;
  // Match memory-index-lint's conservative whole-line cut exactly.
  for (let i = 0; i < lines.length; i++) {
    cumulative += Buffer.byteLength(lines[i], 'utf8') + 1;
    if (cumulative > CAP_BYTES || i + 1 > CAP_LINES) { cutLine = i; break; }
  }
  const entities = [];
  const entity = (row, lens) => {
    const content = files[row.file];
    const meta = metadata(content?.text ?? '');
    const result = { ...row, id: String(entities.length), lens, name: flat(row.name || meta.name || basename(row.file)), hook: flat(row.hook),
      type: flat(meta.metadata?.type) || 'unknown', description: flat(meta.description) || 'unknown', topicName: flat(meta.name),
      text: content?.text ?? null, size: content ? Buffer.byteLength(content.text, 'utf8') : null,
      lastChange: lastChanges[row.file] ?? null, uncommitted: content?.uncommitted ?? false, reasons: [] };
    entities.push(result); return result;
  };
  const index = indexRows(text).map(row => entity(row, 'loaded'));
  const inbox = indexRows(files['MEMORY.inbox.md']?.text ?? '').map(row => entity(row, 'inbox'));
  const linked = new Set(index.map(row => row.file));
  const topics = Object.keys(files).filter(f => !f.includes('/') && !/^MEMORY(?:\.|$)/i.test(f)).sort();
  const orphan = topics.filter(f => !linked.has(f)).map(file => entity({ file, section: 'Unindexed' }, 'attention'));
  const allTopics = [...index, ...orphan];
  for (const row of allTopics) {
    if (row.lens === 'loaded' && row.line > cutLine) row.reasons.push('✗ past the cut');
    if (row.text === null) row.reasons.push('✗ dangling link');
    if (!linked.has(row.file)) row.reasons.push('· orphan file (no row)');
    if ([...row.hook].length > 80) row.reasons.push('· hook over 80 chars');
    const months = monthsSince(row.lastChange, now);
    if (row.lastChange && months !== null && months >= staleMonths) row.reasons.push(`· stale: unchanged ${months} months`);
    const meta = metadata(row.text ?? '');
    for (const other of topics) {
      if (other === row.file) continue;
      const peer = metadata(files[other].text);
      if (matchesClosely(meta.name, peer.name) || matchesClosely(meta.description, peer.description)) row.reasons.push(`· near-duplicate of ${flat(peer.name) || other}`);
    }
  }
  // Inbox rows carry the same topic diagnostics plus their own hook/link facts, but are not loaded rows.
  for (const row of inbox) {
    row.reasons = [...(allTopics.find(r => r.file === row.file)?.reasons ?? [])].filter(r => r !== '✗ past the cut');
    if (row.text === null && !row.reasons.includes('✗ dangling link')) row.reasons.push('✗ dangling link');
    if ([...row.hook].length > 80 && !row.reasons.includes('· hook over 80 chars')) row.reasons.push('· hook over 80 chars');
  }
  const archive = Object.keys(files).filter(f => f.startsWith('_archive/') && f !== '_archive/ARCHIVE.proposed.md').sort()
    .map(file => entity({ file, section: 'Archive' }, 'archive'));
  const waiting = Object.hasOwn(files, 'MEMORY.proposed.md');
  const proposal = waiting ? indexRows(files['MEMORY.proposed.md'].text).map(row => entity(row, 'proposal')) : [];
  if (waiting) for (const file of ['MEMORY.proposed.summary.md', '_archive/ARCHIVE.proposed.md']) {
    if (files[file]) proposal.push(entity({ file, name: basename(file), section: 'Proposal' }, 'proposal'));
  }
  const seen = new Set();
  const attention = [...allTopics, ...inbox].flatMap(row => row.reasons.map(reason => ({ ...row, reason }))).filter(row => {
    const key = JSON.stringify([row.file, row.reason]);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
  return { dir, entities, index, inbox, archive, proposal, attention,
    hasIndex: Object.hasOwn(files, 'MEMORY.md'), lenses: ['loaded', 'inbox', 'attention', 'archive', ...(waiting ? ['proposal'] : [])],
    cap: { bytes: Buffer.byteLength(text, 'utf8'), lines: lineCount, cutLine, droppedRows: index.filter(r => r.line > cutLine).length } };
}

export function lensRows(view, lens) {
  if (lens === 'loaded') return view.index.filter(r => r.line <= view.cap.cutLine);
  return view[lens] ?? [];
}
export function nextLens(view, lens, direction = 1) {
  const i = Math.max(0, view.lenses.indexOf(lens));
  return view.lenses[(i + direction + view.lenses.length) % view.lenses.length];
}
export function capBand(view) {
  const bar = fraction => { const n = Math.max(0, Math.min(10, Math.round(fraction * 10))); return '█'.repeat(n) + '░'.repeat(10 - n) + '●'; };
  const { bytes, lines, cutLine, droppedRows } = view.cap;
  return [`Index ${bar(bytes / CAP_BYTES)} ${(bytes / 1024).toFixed(1)}/25 KB`, `Lines ${bar(lines / CAP_LINES)} ${lines}/200 · ● cut at line ${cutLine}`,
    ...(droppedRows ? [paint('fail', `${droppedRows} rows never loaded`)] : [])].join('\n');
}
export function headerText(view, lens, width = 80) {
  return [...capBand(view).split('\n').flatMap(line => {
    const clean = line.replace(/\x1b\[[0-9;]*m/g, '');
    const parts = wrap(clean, width);
    return clean.includes('rows never loaded') ? parts.map(part => paint('fail', part)) : parts;
  }),
    ...wrap(view.lenses.map(key => key === lens ? `[${LABELS[key]}]` : LABELS[key]).join(' · '), width),
    ...(!view.hasIndex ? wrap(GUIDANCE, width) : [])].join('\n');
}
export function rowsText(view, lens, width = 80) {
  const rows = lensRows(view, lens).map(row => {
    const text = `${row.reason ? `${row.reason} · ` : `${row.section} · `}${lens === 'inbox' ? `priority: ${row.priority} · ` : ''}${row.name} · ${row.hook || row.file}`;
    return `${row.id}\t${flat(text)} ${flat(row.file)}\t${cut(text, width)}`;
  });
  if (!view.hasIndex && lens === 'loaded') rows.unshift(`help\t${GUIDANCE}\t${cut('No MEMORY.md index · Write the topic file (docs/MEMORY.md step 1)', width)}`);
  return rows.join('\n');
}
function topicText(view, id, width, full) {
  const row = view.entities.find(r => r.id === id);
  if (!row) return wrap(id === 'help' ? GUIDANCE : 'No topic selected in this lens.', width).join('\n');
  const head = [`Section: ${row.section}`, `Name: ${row.name}`, `Hook: ${row.hook || 'none'}`, ...(row.priority ? [`Priority: ${row.priority}`] : []), `Type: ${row.type}`, `Description: ${row.description}`,
    `Size: ${row.size === null ? 'unknown' : `${row.size} bytes`}`, `Last change (git): ${row.lastChange ?? (row.uncommitted ? 'uncommitted changes' : 'unknown (no commit)')}`,
    `File: ${row.file}`, ...row.reasons, ''];
  const body = row.text === null ? ['No readable topic: the link is missing or outside the memory folder.'] : (full ? linesOf(row.text) : linesOf(row.text).slice(0, 12));
  return [...head.flatMap(line => wrap(line, width)), ...body.flatMap(line => {
    const parts = [];
    let part = '', columns = 0;
    // Preserve source indentation and spacing; only soft-wrap at the available columns.
    for (const ch of line.replace(/\t/g, '    ').replace(/[\x00-\x1f\x7f-\x9f]/g, '')) {
      const size = textCols(ch);
      if (columns + size > width && part) { parts.push(part); part = ''; columns = 0; }
      part += ch; columns += size;
    }
    parts.push(part); return parts;
  })].join('\n');
}
export const previewText = (view, id, width = 80) => topicText(view, id, width, false);
export const fullText = (view, id, width = 80) => topicText(view, id, width, true);

/**
 * Draw the view into its cache folder and return the lens on screen. The lens is the one asked for (a lens the view
 * no longer has, Proposal after a swap, is Loaded), stepped by a lens key's fallback (step next or prev, as nextLens
 * steps). Every draw writes the lens order (lenses: the lenses a key can reach, so a Proposal drawn before a swap took
 * it stays unreachable), every lens (rows.<lens>, header.<lens>), every row's preview at the pane's width
 * (preview.<id>, the help row's too) and that width
 * (pwidth, written after them, so a reader never matches the new width to a preview drawn for the old one), then the
 * lens on screen (lens, rows, header): what ops_view.sh lens and task serve with sh alone. A swap's refusal
 * (<dir>/swap-refusal) ends every header, so it outlives the redraw. cols is the terminal's width, as the list and
 * pane widths derive from it (listWidth, paneWidth). Only the cache is written, never the memory folder
 * (memory-workflow-contract.test.mjs: the swap and the inbox CLI are the index's only writers).
 */
export function drawMemoryView(view, dir, { lens = 'loaded', cols = 80, step = null } = {}) {
  lens = view.lenses.includes(lens) ? lens : 'loaded';
  if (step === 'next' || step === 'prev') lens = nextLens(view, lens, step === 'next' ? 1 : -1);
  const width = listWidth(Number(cols) || 80), pane = paneWidth(cols);
  const refusal = existsSync(join(dir, 'swap-refusal')) ? readFileSync(join(dir, 'swap-refusal'), 'utf8') : '';
  const rows = l => { const text = rowsText(view, l, width); return text ? `${text}\n` : ''; };
  const header = l => `${headerText(view, l, width)}\n${refusal}`;
  for (const l of view.lenses) { writeAtomic(join(dir, `rows.${l}`), rows(l)); writeAtomic(join(dir, `header.${l}`), header(l)); }
  writeAtomic(join(dir, 'lenses'), `${view.lenses.join('\n')}\n`);
  for (const id of [...view.entities.map(row => row.id), ...(view.hasIndex ? [] : ['help'])]) writeAtomic(join(dir, `preview.${id}`), `${previewText(view, id, pane)}\n`);
  writeAtomic(join(dir, 'pwidth'), `${pane}\n`);
  writeAtomic(join(dir, 'lens'), `${lens}\n`);
  writeAtomic(join(dir, 'rows'), rows(lens));
  writeAtomic(join(dir, 'header'), header(lens));
  return lens;
}

function main(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: Object.fromEntries(['dir', 'snapshot', 'lens', 'id', 'width', 'direction', 'repo', 'cols', 'cache', 'step'].map(k => [k, { type: 'string' }])) });
  let staleMonths = 6;
  if (values.repo) staleMonths = loadProject(values.repo).memory.staleMonths;
  const snapshot = values.snapshot ? JSON.parse(readFileSync(values.snapshot, 'utf8')) : readMemorySnapshot(values.dir ?? process.env.OPS_MEMORY_DIR ?? memoryDir(), { staleMonths });
  if (positionals[0] === 'snapshot') return JSON.stringify(snapshot);
  const view = buildMemoryView(snapshot), lens = view.lenses.includes(values.lens) ? values.lens : 'loaded';
  const width = values.cols ? listWidth(Number(values.cols) || 80) : Math.max(10, Number(values.width) || 80);
  switch (positionals[0]) {
    case 'rows': return rowsText(view, lens, width);
    case 'header': return headerText(view, lens, width);
    case 'next': return nextLens(view, lens, Number(values.direction) || 1);
    case 'preview': return previewText(view, values.id, width);
    case 'full': return fullText(view, values.id, width);
    case 'draw':
      if (!values.cache) throw new Error('draw needs --cache <dir>');
      return drawMemoryView(view, values.cache, { lens, cols: Number(values.cols) || 80, step: values.step });
    default: throw new Error('usage: memory_view.mjs snapshot|rows|header|next|preview|full|draw [--dir folder] [--snapshot file] [--lens lens] [--id id] [--width columns] [--cache dir --cols columns [--step next|prev]]');
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(main(process.argv.slice(2))); }
  catch (error) { console.error(`MEMORY: ${error.message}`); process.exitCode = 1; }
}
