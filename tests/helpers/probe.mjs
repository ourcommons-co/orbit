// R5 of docs/research/test-reliability.md: a probe answers alive, dead or unknown, never one of two. Every test that
// asks whether a process still runs asks here: probe for a command-line pattern, readPs and exited for a pid
// (tests/static-safety.test.mjs refuses a raw pgrep or ps call), a file another process reads is published whole
// through publish(), and a reader that has to wait polls readParsed (the static rule refuses a parse guarded only by
// existsSync).
import { spawnSync } from 'node:child_process';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { hermeticEnv } from './hermetic-env.mjs';

// LC_ALL=C on the probe's own environment only: under a UTF-8 locale macOS pgrep's regex fails with exit 3 when any
// unrelated process has non-UTF-8 argv (T-MV46V1SL0M3S, T-MVG3L1RLO06J), and ps prints a process name's own bytes
// instead of their meta notation (BF-MVTBA7Z52YA5).
const byteLocale = (env) => ({ ...env, LC_ALL: 'C' });

/**
 * probe(pattern): the processes whose full command line matches pattern (pgrep -f), read from env at call time.
 * -> { state, pids, detail }: alive with its pids on exit 0 and a list of pids; dead only on exit 1 with nothing
 * printed; unknown on anything else (exit 2 or 3, a signal, a failed spawn, output that is not pids, an error on
 * stderr). detail is the whole reading, for the caller's failure message.
 */
export function probe(pattern, { env = hermeticEnv() } = {}) {
  const r = spawnSync('pgrep', ['-f', pattern], { encoding: 'utf8', env: byteLocale(env) });
  const stdout = r.stdout ?? '', stderr = r.stderr ?? '';
  const detail = JSON.stringify({ status: r.status, signal: r.signal, error: r.error?.message, stdout, stderr });
  const lines = stdout.split('\n').filter(Boolean);
  if (r.status === 0 && lines.length && lines.every((line) => /^\d+$/.test(line))) {
    return { state: 'alive', pids: lines.map(Number), detail };
  }
  if (r.status === 1 && !stdout && !stderr) return { state: 'dead', pids: [], detail };
  return { state: 'unknown', pids: [], detail };
}

// ps fields that are counts: a row whose value is not digits is not a ps row.
const COUNT_FIELDS = new Set(['pid', 'ppid', 'pgid', 'uid', 'sess', 'tpgid']);
// psRow(line, fields): the row as an object keyed by field, or null when the line is not one. Fields are split on
// whitespace; the last field takes the rest of the line as ps printed it, so command= and lstart= keep their spaces.
function psRow(line, fields) {
  const row = {};
  let rest = line.trim();
  for (const [i, field] of fields.entries()) {
    if (i === fields.length - 1) { row[field] = rest; break; }
    const m = /^(\S+)\s+(.*)$/.exec(rest);
    if (!m) return null;
    row[field] = m[1]; rest = m[2];
  }
  if (!rest) return null;
  return fields.every((field) => !COUNT_FIELDS.has(field) || /^\d+$/.test(row[field])) ? row : null;
}

/**
 * readPs(pids, { fields }): ps -o <fields>= -p <pids> (every process with pids null), read from env at call time
 * under LC_ALL=C. -> { state, rows, detail }: alive with one row per listed process (psRow) on exit 0 and output that
 * is rows; dead only on exit 1 with nothing printed for a pid list; unknown on anything else (a failed spawn, a
 * signal, a nonzero exit with stderr, output that is not rows, a listing of every process that failed). A zombie is
 * alive to ps, with a stat starting with Z: exited() reads it as ended. detail is the whole reading.
 */
export function readPs(pids, { fields = ['pid'], env = hermeticEnv() } = {}) {
  const list = pids == null ? [] : [pids].flat().map(String);
  const args = ['-ww', '-o', fields.map((field) => `${field}=`).join(','), ...(list.length ? ['-p', list.join(',')] : ['-A'])];
  const r = spawnSync('ps', args, { encoding: 'utf8', env: byteLocale(env) });
  const stdout = r.stdout ?? '', stderr = r.stderr ?? '';
  const detail = JSON.stringify({ args, status: r.status, signal: r.signal, error: r.error?.message, stdout, stderr });
  const rows = stdout.split('\n').filter((line) => line.trim()).map((line) => psRow(line, fields));
  if (r.status === 0 && rows.length && rows.every(Boolean)) return { state: 'alive', rows, detail };
  if (r.status === 1 && list.length && !stdout && !stderr) return { state: 'dead', rows: [], detail };
  return { state: 'unknown', rows: [], detail };
}

/**
 * exited(pid): true once ps no longer lists pid, or lists it as a zombie (ended, not yet reaped); false while it
 * runs. An unknown reading throws with its detail, never read as either.
 */
export function exited(pid, { env = hermeticEnv() } = {}) {
  const reading = readPs(pid, { fields: ['stat'], env });
  if (reading.state === 'dead') return true;
  if (reading.state === 'alive') return reading.rows[0].stat.startsWith('Z');
  throw new Error(`ps reading for pid ${pid} is unknown, not dead or alive: ${reading.detail}`);
}

/**
 * waitForExit(pattern): poll until nothing matches. Dead resolves; unknown rejects at once, never read as absence;
 * a match still alive after `tries` probes rejects with ps's listing of it.
 */
export async function waitForExit(pattern, { tries = 40, intervalMs = 50, what = 'process', env = hermeticEnv() } = {}) {
  for (let i = 1; ; i++) {
    const reading = probe(pattern, { env });
    if (reading.state === 'dead') return;
    if (reading.state === 'unknown') throw new Error(`${what} probe for ${pattern} is unknown, not dead: ${reading.detail}`);
    if (i >= tries) throw new Error(`${what} matching ${pattern} survived ${tries} probes: ${listing(reading.pids, env)}`);
    await sleep(intervalMs);
  }
}

function listing(pids, env) {
  const r = spawnSync('ps', ['-ww', '-o', 'pid=,command=', '-p', pids.join(',')], { encoding: 'utf8', env: byteLocale(env) });
  return r.status === 0 ? r.stdout.trim() : `pids ${pids.join(' ')} (ps: ${JSON.stringify({ status: r.status, stderr: r.stderr })})`;
}

let published = 0;
/**
 * publish(file, content): replace file whole. The content goes to a sibling first (same directory, so the rename is
 * atomic), then over file: a reader sees the old file or the new one, never part. write(next, content) does the
 * write, so a test can hold it open; a failed write removes the sibling and leaves file as it was.
 */
export function publish(file, content, { write = writeFileSync } = {}) {
  const next = join(dirname(file), `.${basename(file)}.${process.pid}.${++published}.next`);
  try {
    write(next, content);
    renameSync(next, file);
  } catch (error) {
    rmSync(next, { force: true });
    throw error;
  }
}

/**
 * readParsed(file, parse = JSON.parse): parse(text) of the file's whole content, or null while the file is absent or
 * parse rejects it with a SyntaxError: a writer replacing it in place may be mid-write, and the poll that called this
 * reads again. Any other error is thrown. The poll fails on its own deadline, naming what it waited for, so a file
 * that never parses is reported there and never read as a verdict. Only a parse that rejects a partial text makes
 * the poll sound: Number and parseInt accept a prefix of a pid as a pid, so a pid file read with
 * readParsed(file, Number) is published whole (publish(), or a sibling write and a rename), and null means absent.
 */
export function readParsed(file, parse = JSON.parse) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  try { return parse(text); } catch (error) { if (error instanceof SyntaxError) return null; throw error; }
}

/** jsonLines(text): one value per non-empty line of a JSON Lines file; a partial last line fails the whole parse. */
export const jsonLines = (text) => text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
