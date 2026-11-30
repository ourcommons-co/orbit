#!/usr/bin/env node
// PROGRAMS' viewport lives in its temporary cache, independently of fzf's restarted preview process.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ansiPattern, ansiPrefix, ansiTokens, paint, reset } from './style.mjs';
import { shellWord } from './change_probe.mjs';

const SELF = fileURLToPath(import.meta.url);

const MOVES = { up: -1, down: 1, 'wheel-up': -3, 'wheel-down': 3, 'page-up': -1, 'page-down': 1, top: 0, bottom: 0 };

// CLI callers hold the OS flock below. These synchronous operations are atomic within one Node process too.
function transaction(file, fn) {
  let state = {};
  try { state = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  const { next, output } = fn(state);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 });
  renameSync(tmp, file);
  return output;
}

function page(state) {
  const { lines, rows, key } = state, max = Math.max(0, lines.length - rows);
  const offset = state.bottom ? max : Math.min(Math.max(0, state.offset), max);
  const end = Math.min(lines.length, offset + rows);
  const styles = lines.slice(0, offset).join('\n').match(ansiPattern)?.join('') ?? '';
  const indicator = lines.length > rows ? `\n${paint('dim', `${offset + 1}–${end} / ${lines.length}${state.bottom ? ' · following' : ''}`)}` : '';
  return { next: { ...state, key, offset, total: lines.length },
    output: `${reset}${styles}${lines.slice(offset, end).join('\n')}${reset}${indicator}\n` };
}

function cutWord(word, n, visibleWidth) {
  let head = '', w = 0, i = 0;
  const toks = word.match(ansiTokens) ?? [];
  for (; i < toks.length; i++) {
    if (!toks[i].startsWith(ansiPrefix)) { if (w + visibleWidth(toks[i]) > n) break; w += visibleWidth(toks[i]); }
    head += toks[i];
  }
  return [head.includes(ansiPrefix) ? `${head}${reset}` : head, toks.slice(i).join('')];
}

export function wrapLine(text, width, { indent = 0, hang = indent, visibleWidth } = {}) {
  const most = Math.max(0, width - 20), first = Math.min(indent, most), next = Math.min(Math.max(hang, first), Math.max(first, most));
  const lines = [];
  let line = ' '.repeat(first), used = first, gap = '', empty = true;
  const breakLine = () => { lines.push(line); line = ' '.repeat(next); used = next; gap = ''; empty = true; };
  for (const tok of text.split(/( +)/)) {
    if (!tok) continue;
    if (tok.startsWith(' ')) { gap = tok; continue; }
    let word = tok;
    if (!empty && used + gap.length + visibleWidth(word) > width) breakLine();
    while (empty && used + visibleWidth(word) > width) {
      const [head, tail] = cutWord(word, width - used, visibleWidth);
      if (!visibleWidth(head) || !tail) break;
      line += head; breakLine(); word = tail;
    }
    if (!empty) { line += gap; used += gap.length; }
    line += word; used += visibleWidth(word); gap = ''; empty = false;
  }
  lines.push(line);
  return lines;
}

export async function wrapViewportLines(text, width) {
  if (!Number.isInteger(width) || width < 1) return text.replace(/\n$/, '').split('\n');
  const { visibleWidth } = await import('./clean_view.mjs');
  return text.replace(/\n$/, '').split('\n').flatMap(line => {
    if (visibleWidth(line) <= width) return [line];
    const indent = line.replace(ansiPattern, '').match(/^ */)[0].length;
    let remaining = indent;
    const unindented = line.replace(ansiTokens, token => {
      if (token === ' ' && remaining > 0) { remaining--; return ''; }
      return token;
    });
    return wrapLine(unindented, width, { indent, visibleWidth });
  });
}

export async function renderViewport(text, file, key, { height, width }) {
  if (!Number.isInteger(height) || height < 2 || !Number.isInteger(width) || width < 1) return text;
  const lines = await wrapViewportLines(text, width);
  return transaction(file, state => {
    if (state.key !== key) state = { key, offset: 0, bottom: false };
    return page({ ...state, lines, rows: height - 1 });
  });
}

export function moveViewport(file, key, move, only) {
  if (!Object.hasOwn(MOVES, move)) throw new Error(`unknown movement ${move}`);
  if (only && key !== only) {
    const native = { 'wheel-up': 'up', 'wheel-down': 'down', 'page-up': 'page-up', 'page-down': 'page-down' };
    return `preview-${native[move] ?? move}\n`;
  }
  return transaction(file, state => {
    if (state.key !== key) state = { key, offset: 0, bottom: false, rows: 1, total: 0 };
    const max = Math.max(0, state.total - state.rows), current = state.bottom ? max : state.offset;
    const delta = MOVES[move] * (move.startsWith('page-') ? state.rows : 1);
    const offset = move === 'top' ? 0 : move === 'bottom' ? max : Math.min(max, Math.max(0, current + delta));
    const bottom = move === 'bottom' || (MOVES[move] > 0 && offset === max);
    const command = [process.execPath, SELF, 'cached', file, key].map(shellWord).join(' ');
    return { next: { ...state, offset, bottom }, output: state.lines ? `preview(${command})\n` : 'refresh-preview\n' };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2), locked = args[0] === '--locked';
    if (locked) args.shift();
    const [action, file, key, move, only] = args;
    // A real flock is released even if fzf kills a preview. No stale-owner deletion can race another writer.
    if (!locked && file && action !== 'wrap' && !(action === 'move' && only && key !== only)) {
      // A slow producer must not hold the viewport lock while cached movement is available.
      const input = action === 'render' ? readFileSync(0) : undefined;
      const script = 'zmodload zsh/system || exit 2; : >>"$1"; zsystem flock -t 2 -i 0.01 -f viewport_lock "$1" || exit 2; shift; "$@"';
      const child = spawnSync('zsh', ['-f', '-c', script, 'preview-scroll', `${file}.lock`, process.execPath, SELF, '--locked', ...args],
        { stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'], input });
      if (child.error) throw child.error;
      process.exit(child.status ?? 2);
    }
    if (!file || (!key && action !== 'wrap')) throw new Error('needs an action, state file and row key');
    if (action === 'wrap') process.stdout.write((await wrapViewportLines(readFileSync(0, 'utf8'), Number(file))).join('\n') + '\n');
    else if (action === 'render') {
      process.stdout.write(await renderViewport(readFileSync(0, 'utf8'), file, key, {
        height: Number(process.env.FZF_PREVIEW_LINES), width: Number(process.env.FZF_PREVIEW_COLUMNS),
      }));
    } else if (action === 'cached') process.stdout.write(transaction(file, state => {
      if (state.key !== key || !Array.isArray(state.lines)) throw new Error('viewport is not ready');
      return page(state);
    }));
    else if (action === 'move') process.stdout.write(moveViewport(file, key, move, only));
    else throw new Error(`unknown action ${action}`);
  } catch (e) { console.error(`preview_scroll: ${e.message}`); process.exitCode = 2; }
}
