#!/usr/bin/env node
// pretype.mjs: the commands the Ops menu's views tell the operator to run by hand, one per row, for `p`
// (docs/OPS-MENU.md, "Keys and glossary"). `p` leaves the menu and places the row's command on the next prompt
// (print -z) to read, edit and submit; nothing is run. Each command is built from Orbit's own row ids and ids that
// match ID, never from a task's, worker's or agent's text: a ticket that does not match gives no command. A row with
// none shows no `p` hint.
//
//   node pretype.mjs table <cache>          "<row id>\t<command>" for every Ops menu row that has one (<cache>/pretype.tsv)
//   node pretype.mjs row <cache> <row id>   that row's command, or nothing (exit 1)
//   node pretype.mjs pick <cache> <row id>  p's transform: a row with a command is written to <cache>/pretype.pick and
//                                           fzf told to accept; any other row, nothing (p does nothing there)
//
// UNBLOCK answers inside /unblock and MERGE QUEUE's fix is the project's own merge-status text, so neither has one.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cachedItem } from './for_you.mjs';
import { morseCommand } from './morse_row.mjs';

/** An id a command may carry: Orbit's own shapes (a Morse ticket, a task id), nothing a shell would read. */
export const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

/** The command for one row (an Ops menu row id), or null. `snapshot` is FOR YOU's for_you.json. */
export function pretypeCommand(rowId, { snapshot = null, now = Date.now() } = {}) {
  const abort = (ticket) => (ID.test(String(ticket ?? '')) ? `orbit morse transfer abort ${ticket}` : null);
  if (rowId === '__stranded__') return 'wt stranded';
  if (rowId === '__morse__') return morseCommand('status');
  if (rowId === '__worktrees__') {
    // WORKTREES' transfer: only when exactly one is waiting, so the command names the one its pane shows.
    const transfers = (snapshot?.items ?? []).filter((i) => i.kind === 'morse-transfer' && cachedItem(snapshot, i.id, now));
    return transfers.length === 1 ? abort(transfers[0].morseId) : null;
  }
  if (String(rowId).startsWith('__for_you_morse_')) {
    const item = cachedItem(snapshot, rowId, now);
    return item?.kind === 'morse-transfer' ? abort(item.morseId) : null;
  }
  return null;
}

/** Every row with a command, for the menu's footer and `p`: [[rowId, command]]. */
export function pretypeTable(rowIds, options = {}) {
  return rowIds.map((id) => [id, pretypeCommand(id, options)]).filter(([, cmd]) => cmd);
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const menuRows = (cache) => { try { return readFileSync(join(cache, 'menu.on'), 'utf8').split('\n').map((l) => l.split('\t')[0]).filter(Boolean); } catch { return []; } };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, cache, rowId] = process.argv.slice(2);
  const options = { snapshot: readJson(join(cache ?? '', 'for_you.json')), now: Number(process.env.OPS_NOW_MS) || Date.now() };
  if (command === 'table' && cache) {
    process.stdout.write(pretypeTable(menuRows(cache), options).map(([id, cmd]) => `${id}\t${cmd}\n`).join(''));
  } else if (command === 'pick' && cache && rowId) {
    // p in the menu: a row with a command is recorded for the menu to pretype once fzf exits, and fzf accepts
    if (pretypeCommand(String(rowId).split('\t')[0], options)) {
      writeFileSync(join(cache, 'pretype.pick'), `${String(rowId).split('\t')[0]}\n`);
      process.stdout.write('accept\n');
    }
  } else if (command === 'row' && cache && rowId) {
    const cmd = pretypeCommand(String(rowId).split('\t')[0], options);
    if (!cmd) process.exit(1);
    process.stdout.write(`${cmd}\n`);
  } else {
    process.stderr.write('usage: node pretype.mjs table <cache> | row <cache> <row id> | pick <cache> <row id>\n');
    process.exit(2);
  }
}
