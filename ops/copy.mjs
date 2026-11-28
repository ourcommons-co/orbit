#!/usr/bin/env node
// copy.mjs: y copies a row's main value to the clipboard (OSC 52), with no mouse selection (docs/OPS-MENU.md, "Keys and
// glossary"). Only to a terminal: the sequence goes to /dev/tty, and nothing is written when that is not a terminal.
// A credential-shaped value is refused (the activity log's redaction rule, ops/activity.mjs), and every outcome is a
// one-line toast (docs/STYLE.md, "Toasts").
//
//   node copy.mjs value <label> [text...]       copy the text (stdin when none), confirming with the label
//   node copy.mjs for-you <cache> <row id>      an Ops menu row: a FOR YOU Morse question's text, else the command
//                                               p would pretype there (ops/pretype.mjs)
// --fzf first prints the toast as fzf actions, ahead of the picker's hints (OPS_FZF_HINTS), for a transform binding.
import { closeSync, openSync, readFileSync, writeSync } from 'node:fs';
import { isatty } from 'node:tty';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { redactActivity } from './activity.mjs';
import { cachedItem } from './for_you.mjs';
import { pretypeCommand } from './pretype.mjs';
import { clipboardSequence, clipboardText } from './style.mjs';

/** A credential-shaped value: one the activity log would redact. */
export const credentialShaped = (text) => redactActivity(String(text)) !== String(text);

/** The toast for copying `value` under `label`, and the text to place (null when nothing is copied). */
export function copyPlan(label, value) {
  const raw = String(value ?? '');
  if (!raw.trim()) return { text: null, toast: '○ nothing to copy on this row' };
  if (credentialShaped(raw)) return { text: null, toast: '✗ not copied: it looks like a credential' };
  const { text, cut } = clipboardText(raw);
  const name = String(label ?? '').replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ').trim() || 'text';
  return { text, toast: `✓ copied ${name.length > 40 ? `${name.slice(0, 39)}…` : name}${cut ? ' (first 64 KB)' : ''}` };
}

/** Write the copy sequence to the terminal at `path`; false when it is not a terminal (or cannot be opened). */
export function writeClipboard(text, path = '/dev/tty') {
  let fd;
  try {
    fd = openSync(path, 'w');
    if (!isatty(fd)) return false;
    writeSync(fd, clipboardSequence(text));
    return true;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** Copy `value` and return the toast. */
export function copy(label, value, { write = writeClipboard } = {}) {
  const plan = copyPlan(label, value);
  if (plan.text === null) return plan.toast;
  return write(plan.text) ? plan.toast : '✗ not copied: no terminal to copy through';
}

/** FOR YOU's copy value for a row: a Morse question's text (each item's question, one per line), while still fresh. */
export function forYouValue(snapshot, rowId, now = Date.now()) {
  const item = cachedItem(snapshot, rowId, now);
  if (item?.kind !== 'morse') return { label: '', value: '' };
  return { label: `question ${item.morseId}`, value: (item.items ?? []).map((i) => i.question).filter(Boolean).join('\n') };
}

/** The toast as fzf actions: shown in the footer, ahead of the picker's own hints. */
export const fzfToast = (toast, hints = process.env.OPS_FZF_HINTS ?? '') => `change-footer:${[toast, hints].filter(Boolean).join(' · ')}`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const fzf = args[0] === '--fzf' && args.shift();
  const [command, a, ...rest] = args;
  let toast;
  if (command === 'value') toast = copy(a, rest.length ? rest.join(' ') : readFileSync(0, 'utf8'));
  else if (command === 'for-you') {
    let snapshot = null;
    try { snapshot = JSON.parse(readFileSync(join(a, 'for_you.json'), 'utf8')); } catch { /* no snapshot: nothing to copy */ }
    const rowId = String(rest[0] ?? '').split('\t')[0], now = Number(process.env.OPS_NOW_MS) || Date.now();
    let { label, value } = forYouValue(snapshot, rowId, now);
    // A row whose view tells the operator a command to run (p pretypes it) copies that command.
    if (!value) { value = pretypeCommand(rowId, { snapshot, now }) ?? ''; label = value ? 'command' : ''; }
    toast = copy(label, value);
  } else {
    process.stderr.write('usage: node copy.mjs [--fzf] value <label> [text...] | for-you <cache> <row id>\n');
    process.exit(2);
  }
  process.stdout.write(`${fzf ? fzfToast(toast) : toast}\n`);
}
