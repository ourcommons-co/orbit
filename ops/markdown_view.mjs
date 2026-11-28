#!/usr/bin/env node
// markdown_view.mjs: low-fi Markdown for the Ops text views (docs/OPS-MENU.md, "Markdown in the views").
//
// One renderer the views share, styled with ops/style.mjs's roles (docs/STYLE.md, "Layout"): a heading keeps its #
// marks, bold in the accent role, with a blank line above; **bold** in the bold role, *em* in the info role, a
// `code` span keeps its backticks in the accent role; a link reads as its text with its URL dim after it; list and
// numbered items wrap under their marker; fenced code (its fence lines too) is dim and kept line for line; a table
// is kept line for line; a horizontal rule is a dim line across the width; YAML front matter is dropped. Every other
// line has its hard wrap undone and is wrapped at word boundaries to the width, so no line is wider than the pane: a
// word, code or table line wider than a whole line is split at the width. Under NO_COLOR (or a pipe without
// FORCE_COLOR) it is the same text, plain. No images (one reads as its alt text and path), no table layout.
//
// It also holds the text layout the backlog view drew with (textCols, cut, wrap), so every view measures alike.
//
//   node markdown_view.mjs <file>|- [--width <n>]
//        the file (- reads stdin) rendered at n columns (default 80; under 20 lays out at 20)
//   node markdown_view.mjs --excerpt <heading> [--width <n>] <file>...
//        one line per file: "  <name>  <first line under that heading>", the line plain, dim and cut to n columns
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ansiPattern, ansiPrefix, ansiTokens, linkPattern, reset, roles } from './style.mjs';

// ── The text layout: every line fits the width it is given, so fzf never wraps one again ──

/** Text on one line: tabs and line breaks as spaces. */
export const flat = (s) => String(s ?? '').replace(/[\t\n\r]+/g, ' ');
// Merged W/F intervals from Unicode 17.0 EastAsianWidth.txt (ambiguous characters use one cell).
// Source: https://www.unicode.org/Public/17.0.0/ucd/EastAsianWidth.txt
// Unicode data terms: https://www.unicode.org/terms_of_use.html
const wideRanges = [
  [0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x23e9, 0x23ec],
  [0x23f0, 0x23f0], [0x23f3, 0x23f3], [0x25fd, 0x25fe], [0x2614, 0x2615],
  [0x2630, 0x2637], [0x2648, 0x2653], [0x267f, 0x267f], [0x268a, 0x268f],
  [0x2693, 0x2693], [0x26a1, 0x26a1], [0x26aa, 0x26ab], [0x26bd, 0x26be],
  [0x26c4, 0x26c5], [0x26ce, 0x26ce], [0x26d4, 0x26d4], [0x26ea, 0x26ea],
  [0x26f2, 0x26f3], [0x26f5, 0x26f5], [0x26fa, 0x26fa], [0x26fd, 0x26fd],
  [0x2705, 0x2705], [0x270a, 0x270b], [0x2728, 0x2728], [0x274c, 0x274c],
  [0x274e, 0x274e], [0x2753, 0x2755], [0x2757, 0x2757], [0x2795, 0x2797],
  [0x27b0, 0x27b0], [0x27bf, 0x27bf], [0x2b1b, 0x2b1c], [0x2b50, 0x2b50],
  [0x2b55, 0x2b55], [0x2e80, 0x2e99], [0x2e9b, 0x2ef3], [0x2f00, 0x2fd5],
  [0x2ff0, 0x303e], [0x3041, 0x3096], [0x3099, 0x30ff], [0x3105, 0x312f],
  [0x3131, 0x318e], [0x3190, 0x31e5], [0x31ef, 0x321e], [0x3220, 0x3247],
  [0x3250, 0xa48c], [0xa490, 0xa4c6], [0xa960, 0xa97c], [0xac00, 0xd7a3],
  [0xf900, 0xfaff], [0xfe10, 0xfe19], [0xfe30, 0xfe52], [0xfe54, 0xfe66],
  [0xfe68, 0xfe6b], [0xff01, 0xff60], [0xffe0, 0xffe6], [0x16fe0, 0x16fe4],
  [0x16ff0, 0x16ff6], [0x17000, 0x18cd5], [0x18cff, 0x18d1e], [0x18d80, 0x18df2],
  [0x1aff0, 0x1aff3], [0x1aff5, 0x1affb], [0x1affd, 0x1affe], [0x1b000, 0x1b122],
  [0x1b132, 0x1b132], [0x1b150, 0x1b152], [0x1b155, 0x1b155], [0x1b164, 0x1b167],
  [0x1b170, 0x1b2fb], [0x1d300, 0x1d356], [0x1d360, 0x1d376], [0x1f004, 0x1f004],
  [0x1f0cf, 0x1f0cf], [0x1f18e, 0x1f18e], [0x1f191, 0x1f19a], [0x1f200, 0x1f202],
  [0x1f210, 0x1f23b], [0x1f240, 0x1f248], [0x1f250, 0x1f251], [0x1f260, 0x1f265],
  [0x1f300, 0x1f320], [0x1f32d, 0x1f335], [0x1f337, 0x1f37c], [0x1f37e, 0x1f393],
  [0x1f3a0, 0x1f3ca], [0x1f3cf, 0x1f3d3], [0x1f3e0, 0x1f3f0], [0x1f3f4, 0x1f3f4],
  [0x1f3f8, 0x1f43e], [0x1f440, 0x1f440], [0x1f442, 0x1f4fc], [0x1f4ff, 0x1f53d],
  [0x1f54b, 0x1f54e], [0x1f550, 0x1f567], [0x1f57a, 0x1f57a], [0x1f595, 0x1f596],
  [0x1f5a4, 0x1f5a4], [0x1f5fb, 0x1f64f], [0x1f680, 0x1f6c5], [0x1f6cc, 0x1f6cc],
  [0x1f6d0, 0x1f6d2], [0x1f6d5, 0x1f6d8], [0x1f6dc, 0x1f6df], [0x1f6eb, 0x1f6ec],
  [0x1f6f4, 0x1f6fc], [0x1f7e0, 0x1f7eb], [0x1f7f0, 0x1f7f0], [0x1f90c, 0x1f93a],
  [0x1f93c, 0x1f945], [0x1f947, 0x1f9ff], [0x1fa70, 0x1fa7c], [0x1fa80, 0x1fa8a],
  [0x1fa8e, 0x1fac6], [0x1fac8, 0x1fac8], [0x1facd, 0x1fadc], [0x1fadf, 0x1faea],
  [0x1faef, 0x1faf8], [0x20000, 0x2fffd], [0x30000, 0x3fffd],
];
/** Columns a code point takes: 0 for a combining mark or joiner, 2 for Unicode W/F, else 1. */
export function cpCols(cp) {
  if (cp < 0x300) return 1; // ASCII and Latin: the common path on every rendered row.
  if ((cp >= 0x300 && cp <= 0x36f) || (cp >= 0x200b && cp <= 0x200f) || cp === 0xfe0f) return 0;
  let lo = 0, hi = wideRanges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const [first, last] = wideRanges[mid];
    if (cp < first) hi = mid - 1;
    else if (cp > last) lo = mid + 1;
    else return 2;
  }
  return 1;
}
/** The columns a string takes on screen, its ANSI codes left out. */
export const textCols = (s) => [...String(s).replace(linkPattern, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')].reduce((n, ch) => n + cpCols(ch.codePointAt(0)), 0);
const plain = (s) => String(s).replace(ansiPattern, '');

/** Cut plain text to width columns, an ellipsis marking the cut. */
export function cut(s, width) {
  const text = flat(s);
  if (textCols(text) <= width) return text;
  let out = '', n = 0;
  for (const ch of text) {
    const w = cpCols(ch.codePointAt(0));
    if (n + w > width - 1) break;
    out += ch; n += w;
  }
  return `${out.trimEnd()}…`;
}

/**
 * The head of a styled word that fits room columns, and the rest: escapes take no columns, and a style still open
 * at the cut is closed on the head and opened again on the rest, so each line carries its own.
 */
function splitStyled(word, room, force) {
  const toks = word.match(ansiTokens) ?? [];
  let head = '', w = 0, open = '', i = 0;
  for (; i < toks.length; i += 1) {
    const t = toks[i];
    if (t.startsWith(ansiPrefix)) { head += t; open = t === reset || t === `${ansiPrefix}m` ? '' : open + t; continue; }
    const c = cpCols(t.codePointAt(0));
    if (w + c > room && !(force && w === 0)) break;
    head += t; w += c;
  }
  return w ? { head: open ? `${head}${reset}` : head, rest: `${open}${toks.slice(i).join('')}` } : null;
}

/** Wrap text at word boundaries to width columns; later lines start with indent. A word wider than a line is split. */
export function wrap(text, width, indent = '', first = '') {
  const lines = [];
  let line = first, n = textCols(first), empty = true;   // empty: no word on this line yet
  const room = Math.max(1, width - textCols(indent));
  const push = () => { lines.push(line.trimEnd()); line = indent; n = textCols(indent); empty = true; };
  for (let word of flat(text).split(' ').filter(Boolean)) {
    const need = textCols(word) + (empty ? 0 : 1);
    if (n + need <= width) { line += empty ? word : ` ${word}`; n += need; empty = false; continue; }
    if (!empty) push();
    while (textCols(word) > Math.max(room, width - n)) {   // only a word no whole line holds is split
      const piece = splitStyled(word, width - n, empty);
      if (!piece) { push(); continue; }
      line += piece.head; word = piece.rest; push();
    }
    if (n + textCols(word) > width) push();
    line += word; n += textCols(word); empty = false;
  }
  if (!empty || line.trim()) lines.push(line.trimEnd());
  return lines.length ? lines : [first.trimEnd()];
}

/** Split a line kept as it is (code, a table row) at width columns, only where it must be. */
function fold(text, width) {
  const out = [];
  let cur = '', n = 0;
  for (const ch of text) {
    const c = cpCols(ch.codePointAt(0));
    if (n + c > width && cur) { out.push(cur); cur = ''; n = 0; }
    cur += ch; n += c;
  }
  out.push(cur);
  return out;
}

// ── The blocks ──

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const TABLE = /^\s*\|/;
const QUOTE = /^\s*>\s?/;

/**
 * Markdown's blocks, the hard wrap undone: [{ kind, text, lead, level }], kind one of para, item, quote, heading,
 * code, table, rule, blank. A blank line ends a paragraph, a list item starts a new block (its continuation lines
 * join it), a heading, rule or table line ends the block before it, and a fenced code block keeps its lines.
 */
export function paragraphs(text) {
  const out = [];
  let cur = null, fence = false;
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (/^\s*```/.test(line)) { fence = !fence; cur = null; out.push({ kind: 'code', text: line }); continue; }
    if (fence) { out.push({ kind: 'code', text: line }); continue; }
    if (!line.trim()) { cur = null; if (out.length && out.at(-1).kind !== 'blank') out.push({ kind: 'blank', text: '' }); continue; }
    const heading = line.match(HEADING);
    if (heading) { cur = null; out.push({ kind: 'heading', level: heading[1].length, text: heading[2] }); continue; }
    if (RULE.test(line)) { cur = null; out.push({ kind: 'rule', text: '' }); continue; }
    if (TABLE.test(line)) { cur = null; out.push({ kind: 'table', text: line }); continue; }
    const item = line.match(LIST_ITEM);
    if (item) { cur = { kind: 'item', lead: `${item[1]}${item[2]} `, text: line.slice(item[0].length) }; out.push(cur); continue; }
    const quote = line.match(QUOTE);
    if (quote && cur?.kind !== 'quote') { cur = { kind: 'quote', lead: '> ', text: line.slice(quote[0].length).trim() }; out.push(cur); continue; }
    const rest = quote ? line.slice(quote[0].length).trim() : line.trim();
    if (cur) cur.text += ` ${rest}`;
    else { cur = { kind: 'para', text: rest }; out.push(cur); }
  }
  while (out.at(-1)?.kind === 'blank') out.pop();
  return out;
}

// ── Inline: the markers give way to the style module's roles ──

/** Each space-separated word in the named roles, so a line break between words leaves no style open. */
const tint = (text, ...names) => {
  const on = names.map((n) => roles[n]).join('');
  return on ? text.split(' ').map((w) => (w ? `${on}${w}${reset}` : w)).join(' ') : text;
};
/** A whole line in a role: code and rules are never split between words. */
const paintLine = (text, name) => (roles[name] && text ? `${roles[name]}${text}${reset}` : text);

// A styled piece is held out of the later passes (a URL's underscores are no em) behind a private-use placeholder.
const OPEN = String.fromCharCode(0xe000), CLOSE = String.fromCharCode(0xe001);
const HELD = new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g');

/** One block's text with its inline Markdown styled: code spans, links and images, bold, em. */
export function inline(text) {
  const held = [];
  const hold = (s) => `${OPEN}${held.push(s) - 1}${CLOSE}`;
  let s = String(text ?? '')
    .replace(/(`+)(.+?)\1(?!`)/g, (m) => hold(tint(m, 'accent')))
    .replace(/!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (m, label, url) => (label && label !== url ? `${label} ${hold(tint(`(${url})`, 'dim'))}` : hold(url)))
    .replace(/<((?:https?|mailto):[^>\s]+)>/g, (m, url) => hold(url))
    .replace(/\*\*(?=\S)(.+?)\*\*/g, (m, b) => tint(b, 'bold'))
    .replace(/(^|\W)__(?=\S)(.+?)__(?!\w)/g, (m, pre, b) => `${pre}${tint(b, 'bold')}`)
    .replace(/(^|[^\w*])\*([^\s*](?:[^*]*?[^\s*])?)\*(?![\w*])/g, (m, pre, e) => `${pre}${tint(e, 'info')}`)
    .replace(/(^|\W)_([^\s_](?:[^_]*?[^\s_])?)_(?!\w)/g, (m, pre, e) => `${pre}${tint(e, 'info')}`);
  while (s.includes(OPEN)) s = s.replace(HELD, (m, i) => held[Number(i)]);
  return s;
}

/** Lay blocks out at width: a list item's later lines under its text, code and table lines split only if they must be. */
export function layout(blocks, width) {
  const lines = [];
  for (const b of blocks) {
    if (b.kind === 'blank') lines.push('');
    else if (b.kind === 'code') lines.push(...fold(b.text, width).map((l) => paintLine(l, 'dim')));
    else if (b.kind === 'table') lines.push(...fold(b.text, width));
    else if (b.kind === 'rule') lines.push(paintLine('─'.repeat(width), 'dim'));
    else if (b.kind === 'heading') {
      if (lines.length && lines.at(-1) !== '') lines.push('');
      lines.push(...wrap(tint(plain(inline(`${'#'.repeat(b.level)} ${b.text}`)), 'bold', 'accent'), width));
    } else if (b.kind === 'item' || b.kind === 'quote') lines.push(...wrap(inline(b.text), width, ' '.repeat(textCols(b.lead)), b.lead));
    else lines.push(...wrap(inline(b.text), width));
  }
  return lines;
}

/** Text without its YAML front matter: a first line ---, key: lines, a closing --- (or ...). */
export function withoutFrontMatter(text) {
  const s = String(text ?? '');
  const m = s.match(/^---\r?\n(?:[\w-]+:[^\n]*\n(?:[^\n]*\n)*?)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/);
  return m ? s.slice(m[0].length) : s;
}

/** Markdown rendered at width columns (under 20 lays out at 20), each line ending in a newline; nothing gives ''. */
export function renderMarkdown(text, { width = 80 } = {}) {
  const w = Math.max(20, Number(width) || 80);
  const lines = layout(paragraphs(withoutFrontMatter(text)), w);
  return lines.length ? `${lines.join('\n')}\n` : '';
}

/** The first line under a heading (matched by its text, any level), rendered, plain and cut to width; '' without one. */
export function excerpt(text, heading, width = 40) {
  const src = withoutFrontMatter(text).split('\n');
  const want = String(heading).trim().toLowerCase();
  const at = src.findIndex((l) => l.match(HEADING)?.[2].toLowerCase() === want);
  if (at < 0) return '';
  const level = src[at].match(HEADING)[1].length;
  const end = src.findIndex((l, i) => i > at && (l.match(HEADING)?.[1].length ?? 7) <= level);
  const first = renderMarkdown(src.slice(at + 1, end < 0 ? undefined : end).join('\n'), { width: 10000 }).split('\n').find((l) => l.trim());
  return first ? cut(plain(first).trim(), width) : '';
}

export function main(argv, { stdin = () => readFileSync(0, 'utf8') } = {}) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { width: { type: 'string' }, excerpt: { type: 'string' } } });
  const width = Number(values.width) || (values.excerpt ? 40 : 80);
  if (values.excerpt !== undefined) {
    return positionals.map((f) => {
      let note = '';
      try { note = excerpt(readFileSync(f, 'utf8'), values.excerpt, width); } catch { /* an unreadable note shows no excerpt */ }
      return `  ${basename(f).replace(/\.md$/, '')}  ${paintLine(note, 'dim')}\n`;
    }).join('');
  }
  if (positionals.length !== 1) throw new Error('usage: markdown_view.mjs <file>|- [--width columns] | --excerpt <heading> [--width columns] <file>...');
  return renderMarkdown(positionals[0] === '-' ? stdin() : readFileSync(positionals[0], 'utf8'), { width });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.stdout.write(main(process.argv.slice(2))); }
  catch (error) { console.error(`markdown_view: ${error.message}`); process.exitCode = 1; }
}
