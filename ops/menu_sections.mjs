#!/usr/bin/env node
// Pure grouping/navigation over tab-separated menu rows; CLI reads only supplied caches.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { textCols } from './markdown_view.mjs';
import { ansiTokens, ansiPrefix, linkClose, linkPattern, sgr } from './style.mjs';

export const sections = [
  ['home', 'HOME', ['__home__']],
  ['work', 'WORK', ['__backlog__', '__mint__', '__brainstorm__', '__einstein__', '__aristotle__', '__morse__', '__batch__', '__drain__', '__unblock__']],
  ['maintain', 'MAINTAIN', ['__pull__', '__worktrees__', '__mq__', '__refresh__', '__memory__', '__diagrams__', '__stranded__', '__update__', '__rollback__']],
  ['config', 'CONFIG', ['__tokens__', '__load__', '__keep_awake__', '__terminal__', '__yolo__']],
];
export const rowId = row => row.split('\t', 1)[0];
export const isSeparator = id => /^__(?:sep|spacer)_/.test(id);
export const parseRows = text => text.split('\n').filter(row => row.includes('\t') && rowId(row));
const read = path => { try { return readFileSync(path, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return ''; throw e; } };

/** Preserve SGR sequences, cut from the right by cells, and close any open role. */
export function fitRow(label, width) {
  if (!width || textCols(label) <= width) return label;
  let out = '', used = 0;
  for (const token of label.match(ansiTokens) ?? []) {
    const n = textCols(token);
    if (used + n > width - 1) break;
    out += token; used += n;
  }
  // A cut inside a link closes it, as a cut inside colour resets it: nothing after the row stays linked.
  const openLinks = (out.match(linkPattern) ?? []).filter((s) => s !== linkClose).length - (out.match(linkPattern) ?? []).filter((s) => s === linkClose).length;
  return out.trimEnd() + '…' + (label.includes(ansiPrefix) ? `${ansiPrefix}0m` : '') + (openLinks > 0 ? linkClose : '');
}

/** Attention rows are opaque: their IDs, formatting and width belong to the producer. */
export function groupRows(rows, attention = [], { width = 0, height = 0, palette = {} } = {}) {
  const colour = (role, bold = false) => {
    const hex = palette[role];
    if (!hex) return '';
    const rgb = hex.replace('#', '').match(/../g).map(n => parseInt(n, 16));
    return sgr(`${bold ? '1;' : ''}38;2;${rgb.join(';')}`);
  };
  const reset = Object.keys(palette).length ? sgr('0') : '';
  const groups = sections.map(([id, label, members], index) => ({ id, label, digit: index + 1,
    rows: members.flatMap(key => rows.filter(row => rowId(row) === key)),
  }));
  if (attention.length) groups.splice(1, 0, { id: 'for_you', label: 'FOR YOU', rows: attention });
  const spacers = height >= groups.reduce((n, group) => n + group.rows.length + 1, 0) + groups.length - 1;
  return groups.flatMap((group, index) => {
    const count = group.id === 'for_you' ? `  ${group.rows.length} waiting` : '';
    const left = `  ${colour(group.id === 'for_you' ? 'input' : 'info', true)}${group.label}${reset}${colour('dim')}${count}${reset} `;
    const right = group.digit ? ` ${colour('dim')}key ${reset}${colour('accent', true)}${group.digit}${reset}` : '';
    const rule = '─'.repeat(Math.max(1, (width || 60) - textCols(left + right)));
    const divider = `__sep_${group.id}__\t${fitRow(left + colour('border') + rule + reset + right, width)}`;
    return [ ...(index && spacers ? [`__spacer_${group.id}__\t `] : []), divider,
      ...group.rows.map(row => group.id === 'for_you' ? row : `${rowId(row)}\t${fitRow(row.slice(row.indexOf('\t') + 1), width)}`) ];
  });
}

export function sectionPosition(rows, digit, unavailable = []) {
  const section = sections[Number(digit) - 1];
  if (!section) return 0;
  const start = rows.findIndex(row => rowId(row) === `__sep_${section[0]}__`);
  if (start < 0) return 0;
  for (let i = start + 1; i < rows.length; i++) {
    const id = rowId(rows[i]);
    if (id.startsWith('__sep_')) break;
    if (!isSeparator(id) && !unavailable.includes(id)) return i + 1;
  }
  return 0;
}

/** Only numeric positions or fixed verbs leave this boundary; data is never action text. */
export function navigation(rows, { mode = 'focus', id = '', position = 0, direction = 1, unavailable = [] } = {}) {
  const ids = rows.map(rowId);
  const current = ids.indexOf(id);
  const valid = i => i >= 0 && i < ids.length && !isSeparator(ids[i]);
  if (mode === 'accept') return current >= 0 && valid(current) && !unavailable.includes(id)
    ? id === '__home__' ? 'refresh-preview' : 'accept' : '';
  if (current >= 0 && valid(current)) return '';
  const start = current >= 0 ? current : Math.max(0, Number(position) - 1);
  for (let i = start; i >= 0 && i < ids.length; i += direction) if (valid(i)) return `pos(${i + 1})`;
  const work = sectionPosition(rows, 2, unavailable);
  if (current < 0 && work) return `pos(${work})`;
  for (let i = start - direction; i >= 0 && i < ids.length; i -= direction) if (valid(i)) return `pos(${i + 1})`;
  return '';
}

/** When a selected ID disappears, prefer its next surviving neighbour in the old list. */
export function reloadTarget(previous, next, id, unavailable = []) {
  if (next.some(row => rowId(row) === id)) return '';
  const ids = next.map(rowId), start = previous.findIndex(row => rowId(row) === id);
  for (const row of previous.slice(start + 1)) {
    const key = rowId(row), index = ids.indexOf(key);
    if (index >= 0 && !isSeparator(key) && !unavailable.includes(key)) return key;
  }
  const work = sectionPosition(next, 2, unavailable);
  return work ? rowId(next[work - 1]) : ids.find(key => !isSeparator(key) && !unavailable.includes(key)) || '';
}

export function keyHints(width = 0, help = false) {
  const fits = parts => !width || textCols('↑↓ move · ' + parts.join(' · ')) <= width;
  const parts = ['enter run', '1-4 section', ...(help ? ['? keys & glossary'] : []), 'a activity', 'esc terminal'];
  while (!fits(parts) && ['esc terminal', 'a activity'].includes(parts.at(-1))) parts.pop();
  if (help) {
    for (const hint of ['? keys & glossary', '? help', '?']) {
      parts[2] = hint;
      if (fits(parts)) return parts.join(',');
    }
    return fits(['enter run', '?']) ? 'enter run,?' : '?';
  }
  while (parts.length > 1 && !fits(parts)) parts.pop();
  return parts.join(',');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, cache, arg, id, position, snapshot] = process.argv.slice(2);
  let output = '';
  if (command === 'group') {
    const palette = process.env.NO_COLOR ? {} : Object.fromEntries(['info', 'input', 'accent', 'border', 'dim'].map(role => [role, process.env[`OPS_HEX_${role.toUpperCase()}`]]).filter(([, value]) => value));
    output = groupRows(parseRows(readFileSync(0, 'utf8')), cache ? parseRows(read(`${cache}/for_you.rows`)) : [], {
      width: Number(process.env.OPS_LIST_COLUMNS) || 0, height: Number(process.env.OPS_LIST_LINES) || 0, palette,
    }).join('\n');
  } else if (command === 'keys') output = keyHints(Number(cache) || 0, arg === '1');
  else {
    const rows = parseRows(read(snapshot || `${cache}/menu.on`));
    const unavailable = parseRows(read(`${cache}/unavailable`)).map(rowId);
    if (command === 'reload-target') output = reloadTarget(rows, parseRows(read(`${cache}/menu.on`)), arg, unavailable);
    else if (command === 'pick') {
      const pos = sectionPosition(rows, arg, unavailable);
      if (pos) output = `pos(${pos})`;
    } else if (command === 'navigate') {
      const target = arg === 'restore' ? read(`${cache}/menu.restore`).trimEnd() : '';
      const index = target ? rows.findIndex(row => rowId(row) === target && !isSeparator(target) && !unavailable.includes(target)) : -1;
      const fallback = target ? sectionPosition(rows, 2, unavailable) : 0;
      output = index >= 0 ? `pos(${index + 1})` : fallback ? `pos(${fallback})`
        : navigation(rows, { mode: arg, id: target ? '' : id, position: target ? 1 : position,
          direction: /up|prev|backward/.test(process.env.FZF_ACTION || '') ? -1 : 1, unavailable });
    }
    else throw new Error(`unknown menu sections command: ${command}`);
  }
  if (output) process.stdout.write(output + '\n');
}
