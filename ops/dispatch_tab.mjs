#!/usr/bin/env node
// dispatch_tab.mjs: the durable exit record of an interactive dispatch (EN-MWEN51OK3GDY). The tab wrapper
// (_agent_launch in agents.zsh) runs this first in its exit path, whether or not the tab watcher lives, so an agent
// that ended in a tab leaves its exit code somewhere a later reader finds it (lib/lane-outcomes.mjs).
//
//   node dispatch_tab.mjs record --state <dir> --task <id> --worktree <dir> --provider <tool> --code <n>
//                                [--started <epoch seconds>] [--shell <pid>] [--session <id>]
//       write <state>/dispatch-tab/<launch id>.json atomically: { id, task, worktree, provider, session, exit_code,
//       signal, started, ended }. The launch id is <task id, lower case>-<UTC start stamp>-<the shell's pid>, the shape
//       of a headless run's id. An exit code above 128 is the shell's reading of a signal (128 + its number); the
//       code is kept as it was and the signal named beside it. Prints the record's path.
import { constants } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../plugin/lib/state.mjs';

const HERE = fileURLToPath(import.meta.url);
const signalOf = (code) => (code > 128 ? Object.entries(constants.signals).find(([, n]) => n === code - 128)?.[0] ?? null : null);

/** Write one exit record; returns its path. */
export function recordExit({ state, task, worktree, provider, session = null, code, started = null, shell = process.ppid, now = new Date() }) {
  if (!state || !task || !worktree || !provider) throw new Error('record needs --state, --task, --worktree and --provider');
  if (!Number.isInteger(code)) throw new Error('--code takes the exit code, an integer');
  const start = Number.isFinite(started) && started > 0 ? new Date(started * 1000) : now;
  const id = `${task.toLowerCase()}-${start.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${shell}`;
  const file = join(resolve(state), 'dispatch-tab', `${id}.json`);
  writeAtomic(file, `${JSON.stringify({ id, task, worktree: resolve(worktree), provider, session: session || null, exit_code: code,
    signal: signalOf(code), started: start.toISOString(), ended: now.toISOString() }, null, 2)}\n`);
  return file;
}

function main(argv) {
  const [cmd, ...args] = argv;
  const opt = (name) => { const i = args.indexOf(name); return i === -1 ? undefined : args[i + 1]; };
  if (cmd !== 'record') {
    process.stderr.write('usage: dispatch_tab.mjs record --state <dir> --task <id> --worktree <dir> --provider <tool> --code <n> [--started <epoch seconds>] [--shell <pid>] [--session <id>]\n');
    process.exitCode = 2;
    return;
  }
  console.log(recordExit({ state: opt('--state'), task: opt('--task'), worktree: opt('--worktree'), provider: opt('--provider'), session: opt('--session'),
    code: Number(opt('--code') ?? NaN), started: Number(opt('--started') ?? NaN), shell: opt('--shell') ?? process.ppid }));
}

if (process.argv[1] && resolve(process.argv[1]) === HERE) {
  try { main(process.argv.slice(2)); }
  catch (e) { process.stderr.write(`dispatch-tab: ${e.message}\n`); process.exitCode = 1; }
}
