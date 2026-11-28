#!/usr/bin/env node
// memory-init.mjs: makes the Claude auto-memory folder (`orbit memory dir`) its own git repository.
//
// Claude Code creates the folder without git, and the memory loop (the memory docs) needs one: topic
// rows and proposals are committed there, Ops MEMORY reads staleness from its history, and the swap
// (memory-swap.mjs) refuses a folder that is not a git work tree of its own. So the first Orbit command
// that writes the folder runs ensureMemoryRepo first: memory-inbox-add.mjs before its first write, and
// /memory-consolidate through `orbit memory init` before it reads the folder's history. The read-only
// commands (`orbit memory dir`, `orbit memory lint`) never create it.
//
// A folder that is already its own work tree is left as it is, commits or none. Otherwise (no repository,
// or a folder inside another repository's work tree, which the swap refuses too) `git init` makes one and
// a single commit names every regular file already there, path by path, never `-A`: temp files (`*.tmp`,
// `.orbit-write-*`), lock files (`*.lock*`), other dot entries, symlinks and empty folders stay out. When
// that commit fails the new .git is removed again, so the next write reports the same failure instead of
// silently skipping the commit.
//
// Usage:
//   orbit memory init [--dir <memory folder>]
// Exit codes: 0 created, or already its own · 1 refused (missing folder, git failed) · 2 usage error.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryDir as repoMemoryDir } from '../lib/claude-paths.mjs';

export const COMMIT_MESSAGE = 'memory-init: commit the files already in the memory folder';
// Entries the first commit never names: dot entries (temp dirs, stray temp files, .git itself),
// temp files, and the inbox lock with its gate, staged and stale forms.
const SKIP = /^\.|\.tmp$|\.lock(\.|$)/;

// Git must act on the memory folder's own repository, even when called from a git hook.
function gitEnv(env) {
  const out = { ...env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_PREFIX']) delete out[k];
  return out;
}

/** Run git on the memory folder's own repository, every path taken literally. */
export function git(dir, args, env = process.env) {
  const r = spawnSync('git', ['-C', dir, '--literal-pathspecs', ...args], { env: gitEnv(env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.error) return { status: 1, stdout: '', stderr: r.error.message };
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/** True when the folder is a git work tree of its own: the state memory-swap's preflight requires. */
export function isOwnRepo(dir, env = process.env) {
  const top = git(dir, ['rev-parse', '--show-toplevel'], env);
  if (top.status !== 0) return false;
  try { return top.stdout.trim() === realpathSync(dir); } catch { return false; }
}

/** The regular files under the folder worth committing, as sorted paths relative to it. */
export function committablePaths(dir) {
  const out = [];
  const walk = (rel) => {
    for (const ent of readdirSync(rel ? join(dir, rel) : dir, { withFileTypes: true })) {
      if (SKIP.test(ent.name)) continue;
      const path = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(path);
      else if (ent.isFile()) out.push(path);
    }
  };
  walk('');
  return out.sort();
}

/**
 * Make the folder its own git repository unless it already is one. Never creates the folder itself:
 * Claude Code owns its path. Returns { ok: true, created: false, dir } when it already is its own,
 * { ok: true, created: true, dir, committed } after creating it, or { ok: false, error }.
 */
export function ensureMemoryRepo(dir, { env = process.env } = {}) {
  let stat;
  try { stat = statSync(dir); } catch { return { ok: false, error: `memory dir does not exist: ${dir}` }; }
  if (!stat.isDirectory()) return { ok: false, error: `memory dir is not a directory: ${dir}` };
  if (isOwnRepo(dir, env)) return { ok: true, created: false, dir };
  const gitDir = join(dir, '.git');
  if (existsSync(gitDir)) return { ok: false, error: `${gitDir} exists but ${dir} is not a git work tree of its own; inspect it before retrying` };
  const init = git(dir, ['init', '-q'], env);
  if (init.status !== 0) return { ok: false, error: `cannot make ${dir} its own git repository: git init failed: ${init.stderr.trim()}` };
  const committed = committablePaths(dir);
  if (committed.length) {
    const add = git(dir, ['add', '--', ...committed], env);
    const commit = add.status === 0 ? git(dir, ['commit', '-q', '-m', COMMIT_MESSAGE], env) : add;
    if (commit.status !== 0) {
      rmSync(gitDir, { recursive: true, force: true });
      return { ok: false, error: `cannot make ${dir} its own git repository: the first commit failed (the new .git was removed again): ${commit.stderr.trim()}` };
    }
  }
  return { ok: true, created: true, dir, committed };
}

/** The line a command prints after a successful ensureMemoryRepo. */
export function describe(result, prefix) {
  const n = result.committed?.length ?? 0;
  return result.created
    ? `${prefix}: ${result.dir} is now its own git repository (committed ${n} existing file${n === 1 ? '' : 's'})`
    : `${prefix}: ${result.dir} is already its own git repository`;
}

const USAGE = 'usage: orbit memory init [--dir <memory folder>]';

export function main(argv = process.argv.slice(2)) {
  let dir;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir' && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) { dir = argv[++i]; continue; }
    console.error(argv[i] === '--dir' ? 'missing value for --dir' : `unknown option: ${argv[i]}`);
    console.error(USAGE);
    return 2;
  }
  const r = ensureMemoryRepo(dir ?? repoMemoryDir());
  if (!r.ok) { console.error(`memory-init: ${r.error}`); return 1; }
  console.log(describe(r, 'memory-init'));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main());
}
