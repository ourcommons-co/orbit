#!/usr/bin/env node
// unblock.mjs: the worktree an /unblock session works in (plugin/commands/unblock.md), cut by the BACKLOG
// view's ctrl-u key (backlog.zsh) in the project's main checkout:
//
//   node unblock.mjs --root <worktrees>
//
// It cuts chore/refresh-unblock-<YYYY-MM-DD> from fresh origin/<base> into <worktrees>/chore-refresh-unblock-
// <YYYY-MM-DD>, as backlog_mint.mjs cuts a mint's, and prints { "branch", "worktree" } as JSON. A second run the
// same day fetches and reports any lag, reusing the branch and worktree as they are to keep answers. Progress goes
// to stderr.
import { reason } from '../lib/child-reason.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadProject, shq } from '../plugin/lib/config.mjs';

const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${reason(r)}`);
  return r.stdout.trim();
};
const hasBranch = (cwd, b) => spawnSync('git', ['-C', cwd, 'show-ref', '-q', '--verify', `refs/heads/${b}`]).status === 0;

/** Today, as YYYY-MM-DD in local time. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The worktree that has branch checked out, or null. */
function worktreeOf(main, branch) {
  for (const record of git(main, 'worktree', 'list', '--porcelain').split('\n\n')) {
    const lines = record.split('\n');
    if (lines.includes(`branch refs/heads/${branch}`)) {
      return { path: lines.find((line) => line.startsWith('worktree ')).slice(9),
        locked: lines.some((line) => line === 'locked' || line.startsWith('locked ')) };
    }
  }
  return null;
}

/** The day's chore/refresh-unblock-<date> branch and worktree, cut or reused: { branch, worktree }. */
export const cutUnblockWorktree = ({ main, root, base, date = today() }) => cutDayWorktree({ main, root, base, branch: `chore/refresh-unblock-${date}` });

/** A read-only decision shared by the cutter and UNBLOCK's dry run. */
export function planDayWorktree({ root, base, branch, heldWorktree = null, branchExists = false, pathExists = false }) {
  const worktree = heldWorktree || join(root, branch.replace(/\//g, '-'));
  if (!heldWorktree && pathExists) throw new Error(`${worktree} exists but does not have ${branch} checked out: move it aside first`);
  return { branch, worktree, action: heldWorktree ? 'reuse-worktree' : branchExists ? 'reuse-branch' : 'cut', from: `origin/${base}` };
}

/** Gather local facts only; never fetch, create a directory or change refs. */
export function dayWorktreePlan({ main, root, base, branch }) {
  const held = worktreeOf(main, branch);
  return { ...planDayWorktree({ root, base, branch, heldWorktree: held?.path,
    branchExists: hasBranch(main, branch), pathExists: existsSync(join(root, branch.replace(/\//g, '-'))) }),
    locked: held?.locked ?? false };
}

/**
 * REFRESH's reuse of its day branch (cutDayWorktree's freshen): fetch origin/<base>, then fast-forward the branch
 * to it, or refuse saying why. A worktree with uncommitted changes is refused naming the files, and a branch with
 * a commit that is not on origin/<base> naming the commit: neither is moved, and a refused reuse creates nothing.
 */
function freshenDayWorktree({ main, root, base, branch, plan }) {
  const { worktree } = plan, from = `origin/${base}`;
  process.stderr.write(`fetching ${from}…\n`);
  git(main, 'fetch', '-q', 'origin', base);
  if (plan.action === 'reuse-worktree') {
    // Untracked files count: a fast-forward must not land on them, and the checks must not run beside them.
    const dirty = git(worktree, 'status', '--porcelain').split('\n').filter(Boolean).map((l) => l.trim().replace(/^\S+\s+/, ''));
    if (dirty.length) {
      throw new Error(`${worktree} (${branch}) has uncommitted changes: ${dirty.slice(0, 10).join(', ')}${dirty.length > 10 ? ` and ${dirty.length - 10} more` : ''}. ` +
        `REFRESH brings a reused day branch to fresh ${from} first and will not do that over them: commit, move or remove them, then run REFRESH again`);
    }
  }
  const unlanded = git(main, 'log', '--format=%h %s', `${from}..${branch}`).split('\n').filter(Boolean);
  if (unlanded.length) {
    const one = unlanded.length === 1, it = one ? 'it' : 'them';
    const discard = plan.action === 'reuse-worktree' ? `git -C ${worktree} reset --hard ${from}` : `git -C ${main} branch -D ${branch}`;
    throw new Error(`${branch} has ${one ? 'a commit that is' : `${unlanded.length} commits that are`} not on ${from}: ${unlanded.join('; ')}. ` +
      `REFRESH will not fold ${it} into a new pull request: land ${it} (push ${branch} and merge its pull request) or discard ${it} (${discard}), then run REFRESH again`);
  }
  if (plan.action === 'reuse-branch') {
    mkdirSync(root, { recursive: true });
    git(main, 'worktree', 'add', '-q', worktree, branch);
  }
  // No commit of its own, so the branch is an ancestor of origin/<base>: this only ever moves it forward.
  git(worktree, 'merge', '-q', '--ff-only', from);
  return { branch, worktree };
}

/** Check origin without moving the day's branch or losing access to answers when offline. */
function reportDayBranchBehind({ main, base, branch }) {
  const from = `origin/${base}`;
  process.stderr.write(`fetching ${from}…\n`);
  try {
    git(main, 'fetch', '-q', 'origin', base);
  } catch (e) {
    process.stderr.write(`fetch failed: ${e.message.replace(/\s+/g, ' ')}; ${branch} may be behind ${from}; nothing was moved\n`);
    return;
  }
  const behind = Number(git(main, 'rev-list', '--count', `${branch}..${from}`));
  if (behind > 0) process.stderr.write(`${branch} is behind ${from} by ${behind} ${behind === 1 ? 'commit' : 'commits'}; nothing was moved\n`);
}

/**
 * A day's branch and its worktree <root>/<branch with / as ->, cut from fresh origin/<base> with no upstream, or
 * reused as they are when the branch already exists (checked out again if its worktree was removed): /unblock's
 * reuse, which fetches and reports lag without moving the day's answers. REFRESH's chore/refresh-<date> (backlog_refresh.mjs) is cut the same
 * way but passes freshen: true, so its reuse is brought to fresh origin/<base> first, or refused when the worktree
 * has uncommitted changes or the branch has a commit that is not on origin/<base> (freshenDayWorktree).
 */
export function cutDayWorktree({ main, root, base, branch, freshen = false }) {
  const plan = dayWorktreePlan({ main, root, base, branch });
  const { worktree } = plan;
  if (plan.action === 'reuse-worktree' && !existsSync(worktree)) {
    const arg = /^[A-Za-z0-9_./-]+$/.test(worktree) ? worktree : shq(worktree);
    const unlock = plan.locked ? `git worktree unlock ${arg}, then ` : '';
    throw new Error(`${worktree} (${branch}) is registered but its folder is missing: run ${unlock}git worktree prune from ${main}, then retry`);
  }
  if (freshen && plan.action !== 'cut') return freshenDayWorktree({ main, root, base, branch, plan });
  if (plan.action !== 'cut') reportDayBranchBehind({ main, base, branch });
  if (plan.action === 'reuse-worktree') return { branch, worktree };
  mkdirSync(root, { recursive: true });
  if (plan.action === 'reuse-branch') {
    git(main, 'worktree', 'add', '-q', worktree, branch);
    return { branch, worktree };
  }
  process.stderr.write(`fetching origin/${base}…\n`);
  git(main, 'fetch', '-q', 'origin', base);
  git(main, 'worktree', 'add', '-q', '--no-track', '-b', branch, worktree, `origin/${base}`);
  return { branch, worktree };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { root: { type: 'string' } } });
    if (!values.root) throw new Error('usage: unblock.mjs --root <worktrees>');
    const p = loadProject(process.cwd());
    if (!p.backlog) throw new Error("the project's Orbit config has no backlog (docs/CONFIG.md)");
    process.stdout.write(`${JSON.stringify(cutUnblockWorktree({ main: p.main, root: resolve(values.root), base: p.base }))}\n`);
  } catch (e) {
    process.stderr.write(`unblock: ${e.message}\n`);
    process.exit(1);
  }
}
