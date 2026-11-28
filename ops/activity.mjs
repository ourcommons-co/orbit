#!/usr/bin/env node
// Project-aware activity records and a read-only browser. Legacy logs remain readable.
import { roles, undim } from './style.mjs';
import { appendFileSync, closeSync, constants, fchmodSync, lstatSync, openSync, readFileSync, statSync } from 'node:fs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// Persist useful diagnostics without retaining common credential formats. Live output stays unchanged.
export function redactActivity(text) {
  return text.replace(/(\b(?:api[_-]?key|access[_-]?token|password|secret|authorization)\s*[:=]\s*)(?:Bearer\s+)?[^\s,;]+/gi, '$1[redacted]')
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
    .replace(/\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[redacted]@');
}

export function appendActivity(file, text, { rotate = false } = {}) {
  withLock(`${file}.lock`, () => {
    // O_NOFOLLOW also rejects dangling links; never truncate an unrelated symlink target.
    const fd = openSync(file, constants.O_CREAT | constants.O_APPEND | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
    try { fchmodSync(fd, 0o600); appendFileSync(fd, redactActivity(text)); }
    finally { closeSync(fd); }
    if (rotate && statSync(file).size > 2000000) {
      if (lstatSync(file).isSymbolicLink()) throw new Error('activity log became a symlink');
      writeAtomic(file, readFileSync(file).subarray(-1000000));
    }
  });
}

export function readActivity(text) {
  const entries = [], byId = new Map();
  let legacy = null;
  const get = (id) => {
    if (!byId.has(id)) {
      const entry = { id, project: 'unknown project', main: '', output: [], partial: true, complete: false };
      entries.push(entry); byId.set(id, entry);
    }
    return byId.get(id);
  };
  for (const line of text.split('\n')) {
    const f = line.split('\t');
    if (f[0] === '▶') {
      const id = f[3] || `legacy-${entries.length}`;
      const e = get(id);
      Object.assign(e, { time: f[1], label: f[2], partial: false, project: f[4] || 'unknown project', main: f[5] || '' });
      legacy = f[3] ? null : e;
    } else if (f[0] === '■') {
      const e = f[7] ? get(f[7]) : legacy || get(`legacy-${entries.length}`);
      Object.assign(e, { time: f[1], label: f[2], rc: Number(f[3]), seconds: Number(f[4]), result: f[5], outcome: f[6] || '', complete: true });
      if (f[8]) e.project = f[8];
      if (f[9]) e.main = f[9];
      legacy = null;
    } else if (f[0] === '│' && f[1]) get(f[1]).output.push(f.slice(2).join('\t'));
    else if (legacy && line) legacy.output.push(line);
  }
  return entries;
}

const plainField = s => String(s ?? '').replace(/[\t\r\n\x1b]/g, ' ');
export function activitySummary(e) {
  const mark = !e.complete ? '…' : e.rc || e.outcome === 'failed' ? '✗' : e.result === 'cancelled' || e.outcome === 'cancelled' ? '↩' : e.outcome === 'not-performed' || e.result === 'viewed' ? '○' : '✓';
  const result = !e.complete ? 'running / incomplete' : e.rc ? `exit ${e.rc}${e.result ? ` · ${e.result}` : ''}` : e.result || 'done';
  const s = e.seconds || 0, duration = s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
  return `${e.time?.slice(0, 16) || '?'}  ${mark} ${(e.label || 'action').padEnd(14)} ${duration.padStart(7)}  ${result}${e.partial ? ' · partially retained' : ''}`;
}

export function activityRows(entries, main = '') {
  return entries.filter(e => !main || e.main === main).reverse().map(e =>
    `${e.id}\t${plainField(e.project)} · ${plainField(e.main)} · ${plainField(activitySummary(e))}`).join('\n') || '__empty__\tNo actions in this scope. Press a for all projects (including legacy records).';
}

export function activityDetail(entries, id) {
  const e = entries.find(e => e.id === id);
  if (!e) return 'No retained action selected. The log may have rotated; refresh to select another.';
  return [`${e.project}${e.main ? ` · ${e.main}` : ''}`, activitySummary(e), e.partial ? 'Earlier output was not retained.' : '', '', ...e.output].join('\n');
}

// gutter(chunk, state, now): what the Ops pane shows for one chunk of an action's output, and the state the
// next chunk continues from. Each line gets a 9-column gutter, a dim HH:MM:SS when the second differs from
// the last stamped line's and blank when it is the same; a line whose first non-blank bytes are not an escape
// is plain child output and is dimmed to its newline, a line that styles itself is left as it is. Nothing is
// held back: a chunk's last line with no newline yet (a prompt) goes out as it is, behind its gutter and never
// dimmed, so the terminal is never left dim between chunks, and the next chunk continues that line with no second gutter.
// A lone \r (a redrawn progress line) re-draws the line's gutter so the text after it keeps its column.
const DIM = roles.dim, UNDIM = undim;
export function gutter(chunk, state = {}, now = new Date()) {
  const d = new Date(now), pad = n => String(n).padStart(2, '0');
  const stamp = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  let { time = '', mid = false, lead = '' } = state, dim = false, out = '';
  for (let i = 0; i < chunk.length;) {
    if (!mid) {
      lead = stamp === time ? ' '.repeat(9) : `${DIM}${stamp}${UNDIM} `;
      time = stamp; mid = true;
      const nl = chunk.indexOf('\n', i), body = nl < 0 ? '' : chunk.slice(i, nl).replace(/\r$/, '');
      dim = body.trim() !== '' && !body.trimStart().startsWith('\x1b');
      out += lead + (dim ? DIM : '');
    }
    const k = chunk.slice(i).search(/[\r\n]/);
    if (k < 0) { out += chunk.slice(i); break; }
    const at = i + k, end = chunk.startsWith('\r\n', at) ? '\r\n' : chunk[at];
    out += chunk.slice(i, at);
    if (end === '\r') out += `\r${lead}${dim ? DIM : ''}`;
    else { out += (dim ? UNDIM : '') + end; mid = false; dim = false; }
    i = at + end.length;
  }
  return { out, state: { time, mid, lead } };
}

function read(file) { try { return readActivity(readFileSync(file, 'utf8')); } catch { return []; } }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, file, arg = ''] = process.argv.slice(2);
  // Keep a blocked input read cancellable before there is any writer lock to release.
  const input = cmd === 'append' ? readFileSync(0, 'utf8') : '';
  // Listeners defer termination until synchronous writes finish and withLock's finally releases the lock.
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(signal, () => process.exit(code));
  if (cmd === 'record') {
    // Echo immediately so prompts remain interactive; log whole lines with their action id. On a terminal
    // the echo carries the timestamp gutter and dims plain child output (gutter); the log keeps the raw lines.
    process.stdin.setEncoding('utf8');
    let view = {};
    process.stdin.on('data', chunk => {
      if (!process.stdout.isTTY) return process.stdout.write(chunk);
      const g = gutter(chunk, view); view = g.state; process.stdout.write(g.out);
    });
    let pending = '';
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      pending += `│\t${plainField(arg)}\t${line}\n`;
      if (pending.length >= 65536) { appendActivity(file, pending); pending = ''; }
    }
    if (pending) appendActivity(file, pending);
  } else if (cmd === 'append') {
    appendActivity(file, input, { rotate: arg === 'rotate' });
  } else if (cmd === 'rows') console.log(activityRows(read(file), arg));
  else if (cmd === 'detail') console.log(activityDetail(read(file), arg));
  else if (cmd === 'pane') {
    const entries = read(file);
    console.log("Leaves the menu for this pane's shell, scrollback intact. Type ops to come back.");
    console.log(`\nEvery action's output also goes to the Ops activity log:\n${file}`);
    if (!entries.length) console.log('\nNo actions logged yet.');
    else {
      console.log('\nLatest');
      for (const e of entries.filter(e => e.complete).slice(-Number(arg || 8))) console.log(`  ${activitySummary(e)}${e.main ? ` · ${e.project}` : ''}`);
      const last = entries.at(-1);
      console.log(`\nLast output (${last.label || 'action'})`);
      for (const line of last.output.slice(-15)) console.log(`  ${line}`);
    }
  } else { console.error('usage: activity.mjs record|rows|detail|pane <log> [id|main|count]'); process.exitCode = 2; }
  // A synchronous command needs an event-loop turn to deliver a signal queued during its write.
  await new Promise(resolve => setImmediate(resolve));
}
