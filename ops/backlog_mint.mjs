#!/usr/bin/env node
// backlog_mint.mjs: the mint command for Orbit's built-in backlog (commands.mint; docs/CONFIG.md).
//
// Ops → MINT (wt mint) runs it in the project's main checkout:
//
//   node backlog_mint.mjs --root <worktrees> [--type <CODE>] <title>
//   node backlog_mint.mjs --types        the work type codes, "<CODE><TAB><label>", untyped (T) first: MINT's picker
//
// It cuts chore/mint-<slug> from fresh origin/<base> into <worktrees>/chore-mint-<slug> (the chore/mint-
// prefix is what the mint tab's not-landed watch looks for), writes the new task file there with the
// title, the type (its id starts with the code, T untyped by default), its origin and status TODO, uncommitted, and prints { "id", "branch", "worktree" } as JSON. The minting
// session (backlog_mint_brief.mjs) fills the task in, commits it and lands it. Progress goes to stderr.
import { reason } from '../lib/child-reason.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadProject } from '../plugin/lib/config.mjs';
import { backlogOf, create, originOf, TYPES } from './backlog_cli.mjs';
import { topicSlug } from './brainstorm_brief.mjs';
import { DENYLIST } from '../plugin/lib/generality.mjs';

const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${reason(r)}`);
  return r.stdout.trim();
};
const hasBranch = (cwd, b) => spawnSync('git', ['-C', cwd, 'show-ref', '-q', '--verify', `refs/heads/${b}`]).status === 0;

/** The title as a branch slug: lower case, letters and digits joined by -, at most 40 characters. */
export const slugOf = (title, denylist = DENYLIST) => topicSlug(title, denylist, { limit: 40, empty: 'task' });

/**
 * Cut chore/mint-<slug> (or -2, -3, ... when that branch or its folder is taken) from fresh origin/<base> into
 * <root>/chore-mint-<slug>, with no upstream: returns { branch, worktree }. A brainstorm's backlog worktree
 * (brainstorm.mjs) is cut the same way, as chore/mint-brainstorm-<topic slug>.
 */
export function cutMintWorktree({ main, root, slug, base }) {
  let branch = `chore/mint-${slug}`;
  for (let n = 2; hasBranch(main, branch) || existsSync(join(root, branch.replace(/\//g, '-'))); n++) branch = `chore/mint-${slug}-${n}`;
  const worktree = join(root, branch.replace(/\//g, '-'));
  process.stderr.write(`fetching origin/${base}…\n`);
  git(main, 'fetch', '-q', 'origin', base);
  mkdirSync(root, { recursive: true });
  git(main, 'worktree', 'add', '-q', '--no-track', '-b', branch, worktree, `origin/${base}`);
  return { branch, worktree };
}

/** Mint one task, of a type code (null: untyped): returns { id, branch, worktree }. */
export function mint({ main, root, title, base, backlog, type = null }) {
  if (type != null && !Object.hasOwn(TYPES, String(type).toUpperCase())) throw new Error(`--type must be one of ${Object.keys(TYPES).join(', ')}`);
  const { branch, worktree } = cutMintWorktree({ main, root, slug: slugOf(title), base });
  const { id } = create(backlogOf(worktree, { ORBIT_BACKLOG_DIR: backlog.dir, ORBIT_BACKLOG_CLI: backlog.cli }), { title, type, origin: originOf(process.env, main) });
  return { id, branch, worktree };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { root: { type: 'string' }, type: { type: 'string' }, types: { type: 'boolean' } } });
    if (values.types) {
      const { T, ...typed } = TYPES;
      process.stdout.write(`${Object.entries({ T, ...typed }).map(([code, label]) => `${code}\t${label}`).join('\n')}\n`);
      process.exit(0);
    }
    const title = positionals.join(' ').trim();
    if (!values.root || !title) throw new Error('usage: backlog_mint.mjs --root <worktrees> [--type <CODE>] <title>');
    const p = loadProject(process.cwd());
    if (!p.backlog) throw new Error("the project's Orbit config has no backlog (docs/CONFIG.md)");
    process.stdout.write(`${JSON.stringify(mint({ main: p.main, root: resolve(values.root), title, base: p.base, backlog: p.backlog, type: values.type ?? null }))}\n`);
  } catch (e) {
    process.stderr.write(`mint: ${e.message}\n`);
    process.exit(1);
  }
}
