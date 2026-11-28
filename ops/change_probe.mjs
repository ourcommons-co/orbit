// The change probe behind Program status's and Run history's fzf tick (docs/OPS-MENU.md, "PROGRAMS: plan and
// track work"): a fingerprint of the files a view is drawn from, by path, mtime and size, compared with the last
// one in a stamp file. The tick reloads the view only when it changed, so an idle view keeps its scroll and never
// shows fzf's loading label. Node's own modules only: the watchers answer --changed before loading their views.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const subdirs = dir => {
  try { return readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort(); }
  catch { return []; }
};

/** One "<path> <mtime> <size>" line per file that exists, in the order given. */
export function fingerprint(files) {
  return files.flatMap(file => {
    try { const s = statSync(file); return [`${file} ${s.mtimeMs} ${s.size}`]; } catch { return []; }
  }).join('\n');
}

/** Run history's sources: every run's log.jsonl and run.json. */
export function runFiles(runs) {
  return subdirs(runs).flatMap(run => ['log.jsonl', 'run.json'].map(f => path.join(runs, run, f)));
}

/**
 * Program status's sources: each program's program.json and log.jsonl, and the log.jsonl of each run whose
 * run.json names one of those programs (a member run).
 */
export function programFiles(programs, runs) {
  const ids = new Set(subdirs(programs));
  const members = subdirs(runs).filter(run => {
    try { return ids.has(JSON.parse(readFileSync(path.join(runs, run, 'run.json'), 'utf8')).program); }
    catch { return false; }
  });
  return [...[...ids].flatMap(id => ['program.json', 'log.jsonl'].map(f => path.join(programs, id, f))),
    ...members.map(run => path.join(runs, run, 'log.jsonl'))];
}

/** The tick's answer, pure: `action` when the fingerprint differs from the last one, '' when nothing changed. */
export const changeAction = (last, now, action) => (last === now ? '' : action);

/** Compare `now` with the stamp file and write it back when it changed: the action to print, or ''. */
export function probe(stamp, now, action) {
  let last = null;
  try { last = readFileSync(stamp, 'utf8'); } catch { /* no stamp yet: the first probe reloads */ }
  const out = changeAction(last, now, action);
  if (out) writeFileSync(stamp, now);
  return out;
}

/** A word for sh inside an fzf action: single-quoted. */
export const shellWord = s => `'${String(s).replace(/'/g, `'\\''`)}'`;

// A changed fingerprint admits work; it does not mean the previous rows have loaded.
// PROGRAMS' load binding rearms these triggers after publication. bg-cancel also
// invalidates a probe already in flight when a manual refresh takes ownership.
export const reloadAction = draw => `unbind(every(3))+unbind(ctrl-r)+bg-cancel+reload-sync(${draw.map(shellWord).join(' ')} --rows)+refresh-preview`;
