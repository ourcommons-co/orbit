#!/usr/bin/env node
// worktree_footprint.mjs: how many files each worktree holds (docs/OPS-MENU.md, WORKTREES).
//
// Every file a worktree's install creates, and every file `wt clean` later deletes, is a file event that macOS's
// fseventsd, Spotlight and Time Machine each consume. This counts them, so the volume can be measured before and
// after a change to a project's newWorktree command (ORBIT_WORKTREE_INSTALL, docs/CONFIG.md) and checked again later.
// Per worktree: the files under its node_modules folders (any folder of that name, at any depth: what an install
// writes) and all its files (what a clean deletes). A file is anything that is not a folder, symlinks included;
// symlinks are never followed. Read-only: it reads folders by path and runs no git in them.
//
//   node worktree_footprint.mjs [--repo <main checkout>] [--json] [<worktree>...]
//
// With no worktree, every linked worktree of the repository (git worktree list in the main checkout; the main
// checkout itself is left out). `wt footprint` runs it for the loaded project.
//
// Exit: 0 counted, 1 a named worktree is missing (the others are still counted), 2 usage.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/** Count the files under dir: { files, node_modules_files }, never following a symlink. Unreadable folders are skipped. */
export function countFiles(dir) {
  let files = 0, modules = 0;
  const stack = [[dir, false]];
  while (stack.length) {
    const [d, inModules] = stack.pop();
    let entries;
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.isDirectory()) stack.push([join(d, e.name), inModules || e.name === 'node_modules']);
      else { files++; if (inModules) modules++; }
    }
  }
  return { files, node_modules_files: modules };
}

/** The linked worktrees of the repository whose main checkout is main (git worktree list), main itself left out. */
export function linkedWorktrees(main) {
  const r = spawnSync('git', ['-C', main, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git worktree list failed in ${main}: ${(r.stderr || '').trim()}`);
  const paths = r.stdout.split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));
  return paths.slice(1);
}

/** The footprint of each path: { worktrees: [{ path, files, node_modules_files }], missing: [path], total }. */
export function footprint(paths) {
  const worktrees = [], missing = [];
  for (const p of paths) {
    let dir = null;
    try { dir = statSync(p).isDirectory() ? realpathSync(p) : null; } catch { /* missing */ }
    if (!dir) { missing.push(p); continue; }
    worktrees.push({ path: dir, ...countFiles(dir) });
  }
  const sum = (k) => worktrees.reduce((n, w) => n + w[k], 0);
  return { worktrees, missing, total: { worktrees: worktrees.length, node_modules_files: sum('node_modules_files'), files: sum('files') } };
}

const tilde = (p, home = homedir()) => (p.startsWith(`${home}/`) ? `~/${p.slice(home.length + 1)}` : p);

/** The text report: one line per worktree, then the total. */
export function footprintText({ worktrees, total }) {
  const w = Math.max(String(total.node_modules_files).length, 'node_modules'.length);
  const f = Math.max(String(total.files).length, 'files'.length);
  const row = (a, b, c) => `${String(a).padStart(w)}  ${String(b).padStart(f)}  ${c}`;
  return [row('node_modules', 'files', 'worktree'),
    ...worktrees.map((x) => row(x.node_modules_files, x.files, tilde(x.path))),
    row(total.node_modules_files, total.files, `total (${total.worktrees} worktree${total.worktrees === 1 ? '' : 's'})`)].join('\n') + '\n';
}

export function main(argv, { out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s), env = process.env } = {}) {
  let parsed;
  try { parsed = parseArgs({ args: argv, allowPositionals: true, options: { repo: { type: 'string' }, json: { type: 'boolean' } } }); }
  catch (e) { err(`wt footprint: ${e.message}\nusage: wt footprint [--json] [<worktree>...]\n`); return 2; }
  const { values, positionals } = parsed;
  let paths = positionals.map((p) => resolve(p));
  if (!paths.length) {
    const repo = values.repo || env.ORBIT_MAIN;
    if (!repo || !existsSync(repo)) { err('wt footprint: name a worktree, or run it in an adopted project (--repo <main checkout>)\n'); return 2; }
    try { paths = linkedWorktrees(repo); } catch (e) { err(`wt footprint: ${e.message}\n`); return 1; }
  }
  const result = footprint(paths);
  for (const p of result.missing) err(`wt footprint: ${p} is missing (no such folder)\n`);
  out(values.json ? `${JSON.stringify(result, null, 2)}\n` : footprintText(result));
  return result.missing.length ? 1 : 0;
}

const isMain = (() => { try { return Boolean(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1]); } catch { return false; } })();
if (isMain) process.exitCode = main(process.argv.slice(2));
