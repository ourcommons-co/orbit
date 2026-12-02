#!/usr/bin/env node
// Read-only decision facts, and explicit archive snapshots. Never use the worktree's index for writes.
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { owner } from '../plugin/lib/worktree-owner.mjs';
import { isMain } from '../lib/is-main.mjs';

function git(dir, args, env = {}) {
  const r = spawnSync('git', ['--no-optional-locks', '--git-dir', join(dir, '.git'), '--work-tree', dir, ...args], {
    encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 32 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(r.stderr?.trim() || `git ${args[0]} failed`);
  return r.stdout;
}
const fields = text => text.split('\0').filter(Boolean);

export function decisionFacts(dir, base, branch) {
  const status = fields(git(dir, ['status', '--porcelain=v1', '-z', '--untracked-files=all']));
  let changed = 0, untracked = 0;
  for (let i = 0; i < status.length; i++) {
    if (status[i].startsWith('??')) untracked++;
    else { changed++; if (/R|C/.test(status[i].slice(0, 2))) i++; }
  }
  const index = git(dir, ['rev-parse', '--git-path', 'index']).trim();
  let editedAt = lstatSync(index).mtimeMs / 1000;
  for (const file of fields(git(dir, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']))) {
    let stat;
    try { stat = lstatSync(join(dir, file)); }
    catch (e) {
      if (e.code !== 'ENOENT') throw e;
      // A whole tracked directory may have been deleted; its nearest surviving parent's mtime records that change.
      let parent = dirname(join(dir, file));
      for (;;) {
        try { stat = lstatSync(parent); break; }
        catch (error) { if (error.code !== 'ENOENT' || parent === dir) throw error; parent = dirname(parent); }
      }
    }
    editedAt = Math.max(editedAt, stat.mtimeMs / 1000);
  }
  const remote = branch && git(dir, ['for-each-ref', '--format=%(refname)', `refs/remotes/origin/${branch}`])
    .split('\n').includes(`refs/remotes/origin/${branch}`);
  return { editedAt, commitAt: Number(git(dir, ['log', '-1', '--format=%ct'])),
    ahead: Number(git(dir, ['rev-list', '--count', `${base}..HEAD`])), remote: Boolean(remote), changed, untracked };
}

function snapshotTree(dir) {
  const paths = fields(git(dir, ['worktree', 'list', '--porcelain', '-z']))
    .filter(field => field.startsWith('worktree ')).map(field => field.slice(9));
  if (!paths.includes(dir) || dir === paths[0]) throw new Error('archive requires a registered linked worktree');
  if (paths.some(path => path !== dir && (path.startsWith(`${dir}/`) || (path !== paths[0] && dir.startsWith(`${path}/`))))) {
    throw new Error('cannot archive nested worktrees');
  }
  const temp = mkdtempSync(join(tmpdir(), 'orbit-wt-index-'));
  const env = { GIT_INDEX_FILE: join(temp, 'index') };
  try {
    // Gitlinks, including ones staged but not committed, cannot be archived recursively.
    for (const args of [['ls-tree', '-rz', 'HEAD'], ['ls-files', '--stage', '-z']]) {
      if (fields(git(dir, args)).some(row => row.startsWith('160000 '))) throw new Error('cannot archive a worktree holding a submodule');
    }
    git(dir, ['read-tree', 'HEAD'], env);
    git(dir, ['add', '-A', '--', '.'], env);
    if (fields(git(dir, ['ls-files', '--stage', '-z'], env)).some(row => row.startsWith('160000 '))) {
      throw new Error('cannot archive an embedded repository or submodule');
    }
    return git(dir, ['write-tree'], env).trim();
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

export function archiveSnapshot(dir, branch, head) {
  if (!branch || git(dir, ['symbolic-ref', '--short', 'HEAD']).trim() !== branch) throw new Error('archive requires an unchanged branch');
  if (git(dir, ['rev-parse', 'HEAD']).trim() !== head) throw new Error('HEAD changed before snapshot');
  const tree = snapshotTree(dir);
  const commit = git(dir, ['commit-tree', tree, '-p', head, '-m', `Orbit archive of ${branch}`]).trim();
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  const ref = `refs/orbit/archive/${branch}/${date}-${commit.slice(0, 12)}`;
  git(dir, ['update-ref', '--no-deref', ref, commit, '']);
  return ref;
}

export function verifySnapshot(dir, ref, branch, head) {
  if (git(dir, ['rev-parse', 'HEAD']).trim() !== head || git(dir, ['symbolic-ref', '--short', 'HEAD']).trim() !== branch) {
    throw new Error('HEAD or branch changed after snapshot');
  }
  if (git(dir, ['rev-parse', `${ref}^`]).trim() !== head || git(dir, ['rev-parse', `${ref}^{tree}`]).trim() !== snapshotTree(dir)) {
    throw new Error('files changed after snapshot; worktree kept');
  }
}

if (isMain(import.meta.url)) {
  const [command, dir, branch, head] = process.argv.slice(2);
  try {
    if (command === 'lock-kind') console.log(owner({ locked: dir }).kind);
    else if (command === 'facts') console.log(`DETAIL\t${dir}\t${JSON.stringify(decisionFacts(dir, head, branch))}`);
    else if (command === 'archive') console.log(archiveSnapshot(dir, branch, head));
    else if (command === 'verify') verifySnapshot(dir, process.argv[6], branch, head);
    else if (command === 'list') {
      for (const row of git(dir, ['for-each-ref', '--format=%(refname)\t%(objectname)', 'refs/orbit/archive/']).trim().split('\n').filter(Boolean)) {
        const [ref, commit] = row.split('\t'), name = ref.slice('refs/orbit/archive/'.length), split = name.lastIndexOf('/');
        console.log(`${name.slice(split + 1)}\t${name.slice(0, split)}\t${commit}\t${ref}`);
      }
    } else throw new Error('unknown snapshot command');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
