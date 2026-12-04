// Shared TokyoNight palette and terminal vocabulary; shell parity is pinned in ops-ui.test.mjs.
import { readFileSync } from 'node:fs';
export const palette = {
  accent: '#7dcfff', ok: '#9ece6a', warn: '#e0af68', fail: '#ff9e64', input: '#f7768e', info: '#7aa2f7', dim: '#737aa2',
  foreground: '#c0caf5', secondary: '#a9b1d6', selected: '#292e42', spinner: '#bb9af7', border: '#3b4261',
  band: '#16161e',   // a background band (the Morse console's NOW strip and question events), drawn as SGR 48
};
export const glyphs = { phase: '▸', ok: '✓', fail: '✗', idle: '○', warn: '⚠', pointer: '▶' };
export const spinner = [...'⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'];
// Keep output detection independent of the palette and literal SGR compatibility helpers.
const colour = !process.env.NO_COLOR && (process.env.FORCE_COLOR === undefined
  ? Boolean(process.stdout.isTTY)
  : process.env.FORCE_COLOR !== '0');
export const sgr = code => colour ? `\x1b[${code}m` : '';
export const roles = Object.fromEntries(Object.entries({
  accent: '36', ok: '32', warn: '38;2;224;175;104', fail: '38;2;255;158;100', input: '38;2;247;118;142',
  boldInput: '1;38;2;247;118;142', boldFail: '1;38;2;255;158;100', boldWarn: '1;38;2;224;175;104', info: '34', dim: '38;2;115;122;162', bold: '1', reverse: '7',
}).map(([name, code]) => [name, sgr(code)]));
export const reset = sgr('0'), undim = sgr('22;39');
export const secondary = sgr('38;2;169;177;214');
// Named roles follow the palette; numeric SGR arguments (including '2' faint) stay literal.
export const paint = (code, text) => `${Object.hasOwn(roles, code) ? roles[code] : sgr(code)}${text}${reset}`;
// Read only when requested: most views use the roles but never display the wordmark.
export const wordmark = () => `${roles.accent}${readFileSync(new URL('../assets/wordmark.txt', import.meta.url), 'utf8').trimEnd()}${reset}`;
// Recognition does not depend on NO_COLOR: incoming styled text still has zero-width escapes, SGR and OSC 8 links alike.
export const ansiPattern = /\x1b\[[0-9;]*m|\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)/g;
export const ansiTokens = /\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;]*m|[\s\S]/gu;
export const ansiPrefix = '\x1b[';

// OSC 8 hyperlinks (docs/STYLE.md, "Links"): Ghostty opens one on Cmd+click and previews it on hover. They are made
// only for colour terminal output (including explicitly signalled fzf panes), only to https and file URLs, and never
// from a URL in worker, agent or task text. The visible text and its cell width are unchanged (textCols and fitRow
// read a link as zero-width), so every width rule holds.
const osc8 = (url) => `\x1b]8;;${url}\x1b\\`;
/** The sequence that ends a link: fitRow appends it when it cuts a row inside one. */
export const linkClose = osc8('');
/**
 * A desktop notification (OSC 777 notify): Ghostty shows it, even while its window is focused, and a click focuses the
 * terminal that wrote it. Control characters and the field separator `;` are removed from both parts.
 */
export const notifySequence = (title, body) => {
  const clean = (s) => String(s ?? '').replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ').replace(/;/g, ',').replace(/\s+/g, ' ').trim();
  return `\x1b]777;notify;${clean(title)};${clean(body)}\x07`;
};
/** The most text one copy places on the clipboard, in UTF-8 bytes. */
export const CLIPBOARD_MAX = 64 * 1024;
/**
 * The text a copy places: control characters removed (newline and tab kept, so a body keeps its lines), cut at
 * CLIPBOARD_MAX bytes on a character boundary. Returns { text, cut }.
 */
export const clipboardText = (value) => {
  let text = String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
  const cut = Buffer.byteLength(text) > CLIPBOARD_MAX;
  if (cut) text = Buffer.from(text).subarray(0, CLIPBOARD_MAX).toString('utf8').replace(/�$/, '');
  return { text, cut };
};
/** Write `text` (already clipboardText's) to the system clipboard (OSC 52, clipboard c); Ghostty allows it by default. */
export const clipboardSequence = (text) => `\x1b]52;c;${Buffer.from(String(text)).toString('base64')}\x07`;
/** Every OSC 8 sequence in a string, for width counting (zero cells). */
export const linkPattern = /\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)/g;
/** A colour terminal or an Ops preview rendered for one. Machine output stays plain. */
export const linksOn = (stream = process.stdout) => colour && !process.env.NO_COLOR && !process.argv.includes('--json')
  && (Boolean(stream?.isTTY) || process.env.ORBIT_LINKS === '1');
/** An Orbit task id: a type prefix and its base-36 stamp (backlog/README.md). */
export const TASK_ID = /^[A-Z]{1,3}-[A-Z0-9]{8,16}$/;
const SAFE_URL = /^(?:https:\/\/[A-Za-z0-9.-]+\/|file:\/\/\/)[^\s\x00-\x1f\x7f-\x9f"<>\\^`{|}]*$/;
/** `text` as a link to `url`, or `text` unchanged when links are off or the URL is not an https or file URL. */
export function link(text, url, { on = linksOn() } = {}) {
  if (!on || typeof url !== 'string' || !SAFE_URL.test(url)) return text;
  return `${osc8(url)}${text}${linkClose}`;
}
/** A GitHub `owner/name` from a remote URL (https or ssh), or null. */
export const githubRepo = (remote) => String(remote ?? '').match(/github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/)?.[1] ?? null;
const fileUrl = (path) => `file://${String(path).split('/').map(encodeURIComponent).join('/')}`;
/**
 * A task id linked to its backlog file: on the project's GitHub remote (`repo`, owner/name) at the default branch, else
 * as a file:// link into the main checkout (`main`). Anything that is not a task id stays plain.
 */
export function taskLink(id, { repo = null, main = null, on } = {}) {
  if (!TASK_ID.test(String(id))) return String(id ?? '');
  const file = `backlog/${String(id).toLowerCase()}.md`;
  const url = repo ? `https://github.com/${repo}/blob/HEAD/${file}` : main ? fileUrl(`${main.replace(/\/$/, '')}/${file}`) : null;
  return url ? link(String(id), url, { on }) : String(id);
}
/** A pull request number linked to its GitHub page; `#<n>` plain without a GitHub remote. */
export function prLink(n, { repo = null, on } = {}) {
  const text = `#${n}`;
  return repo && /^\d{1,9}$/.test(String(n)) ? link(text, `https://github.com/${repo}/pull/${n}`, { on }) : text;
}
/**
 * A repository path linked as a file:// URL: an absolute one (a worktree Orbit recorded) as it is, a relative one
 * into the main checkout (`main`). A path with `..` or control characters stays plain.
 */
export function pathLink(path, { main = null, on, text = null } = {}) {
  const p = String(path ?? ''), shown = text ?? p;
  if (!p || p.split('/').includes('..') || /[\x00-\x1f\x7f]/.test(p)) return shown;
  const absolute = p.startsWith('/') ? p : main ? `${main.replace(/\/$/, '')}/${p}` : null;
  return absolute ? link(shown, fileUrl(absolute), { on }) : shown;
}
export const shellBold = colour ? '\\033[1m' : '';
export const shellReset = colour ? '\\033[0m' : '';
