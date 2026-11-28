#!/usr/bin/env node
// claude-paths.mjs: where Claude Code keeps a checkout's files, derived from the checkout and the
// home folder instead of one machine's username.
//
// Claude Code names a project's folder under ~/.claude/projects after a directory, with every
// character that is not a letter or digit replaced by "-": /Users/someone/project becomes
// -Users-someone-project, and a worktree under .claude/worktrees/ becomes ...--claude-worktrees-....
// A session's transcript sits in the folder of its working directory; auto-memory sits in the
// main checkout's folder, for every worktree of the repository. CLAUDE_CONFIG_DIR, when set,
// replaces ~/.claude, as it does for Claude Code itself.
//
// Usage (prints one path; dir defaults to the current directory):
//   node claude-paths.mjs memory-dir [dir]      the auto-memory folder of dir's repository
//   node claude-paths.mjs project-dir [dir]     the projects folder of dir's main checkout
//   node claude-paths.mjs slug [dir]            the folder name alone
//   node claude-paths.mjs main-checkout [dir]   the main checkout's path
import { readdirSync, statSync, openSync, closeSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";


/** ~/.claude, or CLAUDE_CONFIG_DIR when set. */
export function claudeHome(env = process.env) {
  return env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
}

/** Find a session by id across project folders, without walking unrelated contents.
 * A failed read of the selected match is unknown, never evidence of inactivity.
 */
export function claudeTranscript(session, env = process.env) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(session ?? '')) return null;
  const projects = join(claudeHome(env), 'projects');
  let newest = null;
  try {
    for (const folder of readdirSync(projects)) {
      const transcript = join(projects, folder, `${session}.jsonl`);
      try {
        const stat = statSync(transcript);
        if (stat.isFile() && (!newest || stat.mtimeMs > newest.mtimeMs)) newest = { transcript, mtimeMs: stat.mtimeMs };
      } catch { /* missing or inaccessible candidate */ }
    }
  } catch { return null; }
  if (!newest) return null;
  const subagents = [];
  const subdir = join(dirname(newest.transcript), session, 'subagents');
  let names;
  try { names = readdirSync(subdir); }
  catch (err) { if (err.code !== 'ENOENT') return null; names = []; }
  try {
    closeSync(openSync(newest.transcript, 'r'));
    for (const name of names.sort()) {
      if (!name.endsWith('.jsonl')) continue;
      const path = join(subdir, name);
      const stat = statSync(path);
      if (!stat.isFile()) continue;
      closeSync(openSync(path, 'r'));
      subagents.push(path);
      newest.mtimeMs = Math.max(newest.mtimeMs, stat.mtimeMs);
    }
    return { transcript: newest.transcript, subagents, changed_at: new Date(newest.mtimeMs).toISOString() };
  } catch { return null; }
}

/** The folder name Claude Code gives a directory under ~/.claude/projects. */
export function projectSlug(dir) {
  return resolve(dir).replace(/[^a-zA-Z0-9]/g, "-");
}

/** The main checkout of the repository holding `from` (a worktree resolves to its main checkout). */
export function mainCheckout(from = process.cwd()) {
  const r = spawnSync("git", ["-C", from, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" });
  if (r.status !== 0 || !r.stdout.trim()) return resolve(from);
  return dirname(r.stdout.trim());
}

/** ~/.claude/projects/<slug of dir>. */
export function projectDir(dir = mainCheckout(), env = process.env) {
  return join(claudeHome(env), "projects", projectSlug(dir));
}

/** This repository's auto-memory folder: the main checkout's projects folder, then memory/. */
export function memoryDir({ from = process.cwd(), env = process.env } = {}) {
  return join(projectDir(mainCheckout(from), env), "memory");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, dir] = process.argv.slice(2);
  const from = dir ? resolve(dir) : process.cwd();
  const out = {
    "memory-dir": () => memoryDir({ from }),
    "project-dir": () => projectDir(mainCheckout(from)),
    slug: () => projectSlug(mainCheckout(from)),
    "main-checkout": () => mainCheckout(from),
  }[cmd];
  if (!out) {
    process.stderr.write("usage: node claude-paths.mjs memory-dir [dir] | project-dir [dir] | slug [dir] | main-checkout [dir]\n");
    process.exit(1);
  }
  process.stdout.write(`${out()}\n`);
}
