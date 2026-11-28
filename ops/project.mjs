// project.mjs: the project facts the Ops helpers read, and the project's adapter.
//
// The shell layer (agents.zsh, _orbit_load) exports the project's resolved Orbit config as ORBIT_*
// variables before it runs a helper, so the helpers read them from the environment rather than each
// loading the config again. A helper run by hand outside the shell falls back to loading the config of
// the repository it is given (--repo), then of the current directory.
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { mainCheckout, optionalProject } from '../plugin/lib/config.mjs';

/** The project's base branch: every worktree is cut from origin/<base> and work lands there. */
export const baseBranch = (env = process.env) => env.ORBIT_BASE || 'main';
/** The remote-tracking ref of the base branch. */
export const trunkRef = (env = process.env) => `origin/${baseBranch(env)}`;
/** The folder holding the backlog's task files, relative to the repository ('' when it has no backlog). */
export const backlogDir = (env = process.env) => env.ORBIT_BACKLOG_DIR ?? '';
/** The backlog CLI, relative to the repository ('' when it has no backlog). */
export const backlogCli = (env = process.env) => env.ORBIT_BACKLOG_CLI ?? '';

/**
 * Whether ORBIT_MAIN scopes the environment's snapshot to a Git repository other than the one holding `repo`.
 * A linked worktree of the same repository, or a snapshot with no ORBIT_MAIN (unscoped), is not foreign.
 */
export function foreignSnapshot(repo, env = process.env) {
  const from = repo || process.cwd();
  return Boolean(env.ORBIT_MAIN) && resolve(env.ORBIT_MAIN) !== resolve(from) && mainCheckout(env.ORBIT_MAIN) !== mainCheckout(from);
}

/**
 * Fill missing facts from the repository holding `repo`. A snapshot scoped by ORBIT_MAIN to another Git
 * repository is replaced as a group; same-repository (including linked worktrees) and unscoped overrides
 * are preserved. A repository without a config keeps the defaults; an invalid config throws.
 */
const FACTS = ['ORBIT_BASE', 'ORBIT_BACKLOG_DIR', 'ORBIT_BACKLOG_CLI', 'ORBIT_ADAPTER', 'ORBIT_BACKLOG_OPERATOR', 'ORBIT_IDEAS', 'ORBIT_PROJECT'];
export function ensureProjectEnv(repo, env = process.env) {
  const from = repo || process.cwd();
  const foreign = foreignSnapshot(from, env);
  if (!foreign && FACTS.every((k) => env[k] !== undefined)) return env;
  {
    const r = optionalProject(from);
    if (foreign) for (const k of ['ORBIT_MAIN', ...FACTS]) delete env[k];
    if (!r) return env;
    env.ORBIT_MAIN ??= r.main;
    env.ORBIT_BASE ??= r.base;
    env.ORBIT_BACKLOG_DIR ??= r.backlog?.dir ?? '';
    env.ORBIT_BACKLOG_CLI ??= r.backlog?.cli ?? '';
    env.ORBIT_ADAPTER ??= r.adapter ?? '';
    env.ORBIT_BACKLOG_OPERATOR ??= r.backlog?.operator ?? '';
    env.ORBIT_IDEAS ??= r.ideas;
    env.ORBIT_PROJECT ??= r.name;
  }
  return env;
}

/**
 * The project's adapter module (docs/ADAPTER.md): the functions Orbit asks the project for in code, over
 * Orbit's generic defaults. ORBIT_ADAPTER names it (an absolute path); none means the defaults alone.
 */
export async function loadAdapter(defaults = {}, env = process.env) {
  const file = env.ORBIT_ADAPTER;
  if (!file) return { ...defaults };
  if (!existsSync(file)) throw new Error(`the project's adapter ${file} does not exist`);
  const mod = await import(pathToFileURL(file).href);
  return { ...defaults, ...Object.fromEntries(Object.entries(mod).filter(([, v]) => v !== undefined)) };
}
