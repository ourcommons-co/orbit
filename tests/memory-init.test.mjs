// Executable spec for plugin/scripts/memory-init.mjs: the step that makes the Claude auto-memory folder
// its own git repository. Claude Code creates the folder without git; `orbit memory inbox-add` runs this
// before its first write and /memory-consolidate runs `orbit memory init` before reading history, so the
// swap's `not-git` preflight (plugin/scripts/memory-swap.mjs) never needs a hand-made `git init`.
// Hermetic: every folder is under a temp dir; every git call gets HOME, GIT_CONFIG_GLOBAL and
// CLAUDE_CONFIG_DIR under it, so nothing can resolve or touch the real memory folder.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { removeTree } from './helpers/remove-tree.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { COMMIT_MESSAGE, committablePaths, ensureMemoryRepo, isOwnRepo } from '../plugin/scripts/memory-init.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const SCRIPT = fileURLToPath(new URL('../plugin/scripts/memory-init.mjs', import.meta.url));

function gitEnv(base, { identity = true } = {}) {
  const env = hermeticEnv();
  const gitconfig = join(base, 'gitconfig');
  writeFileSync(gitconfig, (identity
    ? '[user]\n\tname = memory-init test\n\temail = memory-init-test@example.invalid\n'
    : '[user]\n\tuseConfigOnly = true\n')
    + '[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n[core]\n\thooksPath = /dev/null\n'
    + '[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
  mkdirSync(join(base, 'claude-config'), { recursive: true });
  return { ...env, HOME: base, CLAUDE_CONFIG_DIR: join(base, 'claude-config'), GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1' };
}
const git = (dir, env, args) => execFileSync('git', ['-C', dir, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const toplevel = (dir, env) => { try { return git(dir, env, ['rev-parse', '--show-toplevel']); } catch { return null; } };
const tree = (dir, env) => git(dir, env, ['ls-tree', '-r', '--name-only', 'HEAD']).split('\n').filter(Boolean).sort();

/** A memory folder as Claude Code and a few sessions leave it: topics, an index, an inbox, an archive, and noise. */
function makeFolder(t, { identity = true, files = true } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'oc-memory-init-'));
  t.after(() => removeTree(base));
  const env = gitEnv(base, { identity });
  const dir = join(base, '.claude/projects/-Users-someone-project/memory');
  mkdirSync(dir, { recursive: true });
  if (files) {
    for (const [f, name] of [['feedback-alpha.md', 'alpha'], ['procedural-beta.md', 'beta']]) {
      writeFileSync(join(dir, f), `---\nname: ${name}\ndescription: ${name} lesson\nmetadata:\n  type: ${f.split('-')[0]}\n---\nbody of ${name}\n`);
    }
    writeFileSync(join(dir, 'MEMORY.md'), '# Project: Cross-Session Memory\n');
    writeFileSync(join(dir, 'MEMORY.inbox.md'), '# Inbox\n');
    mkdirSync(join(dir, '_archive'));
    writeFileSync(join(dir, '_archive/MEMORY.2026-09-22.md'), '# an older archived index\n');
    writeFileSync(join(dir, 'a topic with spaces.md'), '---\nname: spaced\n---\n');
    // noise that must stay out of the first commit
    writeFileSync(join(dir, '.MEMORY.inbox.md.4242.tmp'), 'stray temp file\n');
    writeFileSync(join(dir, 'draft.tmp'), 'stray temp file\n');
    writeFileSync(join(dir, 'MEMORY.inbox.lock'), '{"pid":1}\n');
    writeFileSync(join(dir, 'MEMORY.inbox.lock.stale.1.2.3'), '{}\n');
    mkdirSync(join(dir, 'MEMORY.inbox.lock.gate'));
    mkdirSync(join(dir, '.orbit-write-abc123'));
    writeFileSync(join(dir, '.orbit-write-abc123/value'), 'half-written\n');
    writeFileSync(join(dir, '.DS_Store'), 'finder noise\n');
    mkdirSync(join(dir, 'empty-folder'));
    symlinkSync('feedback-alpha.md', join(dir, 'alias.md'));
  }
  return { base, dir, env };
}
const EXPECTED_TREE = ['MEMORY.inbox.md', 'MEMORY.md', '_archive/MEMORY.2026-09-22.md', 'a topic with spaces.md', 'feedback-alpha.md', 'procedural-beta.md'];

test('committablePaths names every regular file by its relative path and skips temp, lock, dot and linked entries', (t) => {
  const { dir } = makeFolder(t);
  assert.deepEqual(committablePaths(dir), EXPECTED_TREE);
});

test('a folder without a repository becomes its own, with one commit naming what was there', (t) => {
  const { dir, env } = makeFolder(t);
  assert.equal(isOwnRepo(dir, env), false);
  const r = ensureMemoryRepo(dir, { env });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.created, true);
  assert.deepEqual(r.committed, EXPECTED_TREE);
  assert.equal(isOwnRepo(dir, env), true);
  assert.equal(toplevel(dir, env), realpathSync(dir));
  assert.equal(git(dir, env, ['rev-list', '--count', 'HEAD']), '1');
  assert.deepEqual(tree(dir, env), EXPECTED_TREE);
  assert.equal(git(dir, env, ['log', '-1', '--format=%s']), COMMIT_MESSAGE);
  assert.equal(git(dir, env, ['status', '--porcelain=v1', '--untracked-files=no']), '', 'nothing left staged or modified');
  assert.match(git(dir, env, ['status', '--porcelain=v1']), /^\?\? MEMORY\.inbox\.lock$/m, 'the noise stays untracked');
});

test('a folder that is already its own repository is left exactly as it is, with or without a commit', (t) => {
  const { dir, env } = makeFolder(t);
  git(dir, env, ['init', '-q']); hermeticGit(dir);
  git(dir, env, ['add', '--', 'feedback-alpha.md']);
  git(dir, env, ['commit', '-q', '-m', 'one topic']);
  const head = git(dir, env, ['rev-parse', 'HEAD']);
  const status = git(dir, env, ['status', '--porcelain=v1', '-uall']);
  const r = ensureMemoryRepo(dir, { env });
  assert.deepEqual(r, { ok: true, created: false, dir });
  assert.equal(git(dir, env, ['rev-parse', 'HEAD']), head);
  assert.equal(git(dir, env, ['status', '--porcelain=v1', '-uall']), status);
  const bare = makeFolder(t);
  git(bare.dir, bare.env, ['init', '-q']); hermeticGit(bare.dir);
  assert.deepEqual(ensureMemoryRepo(bare.dir, { env: bare.env }), { ok: true, created: false, dir: bare.dir });
  assert.throws(() => git(bare.dir, bare.env, ['rev-parse', '--verify', 'HEAD']), 'no commit was added to a repository without one');
});

test('a folder inside another repository\'s work tree gets a repository of its own; the parent is untouched', (t) => {
  const { base, dir, env } = makeFolder(t);
  git(base, env, ['init', '-q']); hermeticGit(base);
  git(base, env, ['add', '.']);
  git(base, env, ['commit', '-q', '-m', 'a dotfiles repository holding the memory folder']);
  const parentHead = git(base, env, ['rev-parse', 'HEAD']);
  assert.equal(isOwnRepo(dir, env), false, 'the parent owns it to begin with');
  const r = ensureMemoryRepo(dir, { env });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.created, true);
  assert.equal(toplevel(dir, env), realpathSync(dir));
  assert.deepEqual(tree(dir, env), EXPECTED_TREE);
  assert.equal(git(base, env, ['rev-parse', 'HEAD']), parentHead);
});

test('an empty folder becomes a repository with no commit, since nothing is there to commit', (t) => {
  const { dir, env } = makeFolder(t, { files: false });
  const r = ensureMemoryRepo(dir, { env });
  assert.deepEqual(r, { ok: true, created: true, dir, committed: [] });
  assert.equal(toplevel(dir, env), realpathSync(dir));
  assert.throws(() => git(dir, env, ['rev-parse', '--verify', 'HEAD']));
});

test('a missing folder, or a file in its place, is refused and nothing is created', (t) => {
  const { base, env } = makeFolder(t, { files: false });
  const missing = join(base, 'no-such-memory');
  const r = ensureMemoryRepo(missing, { env });
  assert.equal(r.ok, false);
  assert.match(r.error, /does not exist/);
  assert.ok(!existsSync(missing), 'never creates the folder itself: Claude Code owns its slug');
  const file = join(base, 'a-file');
  writeFileSync(file, '');
  assert.equal(ensureMemoryRepo(file, { env }).ok, false);
  assert.ok(!existsSync(join(base, '.git')), 'no repository appeared beside it');
});

test('when the first commit fails, the half-made repository is removed and the failure is reported', (t) => {
  const { dir, env } = makeFolder(t, { identity: false });
  const r = ensureMemoryRepo(dir, { env });
  assert.equal(r.ok, false);
  assert.match(r.error, /commit/);
  assert.match(r.error, /email|identity|user\.useConfigOnly/i, 'git\'s own reason is passed on');
  assert.ok(!existsSync(join(dir, '.git')), 'rolled back, so the next attempt still commits what is there');
  assert.deepEqual(committablePaths(dir), EXPECTED_TREE, 'the files are untouched');
});

test('cli: orbit memory init --dir creates once, reports already on a second run, refuses a missing folder and a bad option', (t) => {
  const { base, dir, env } = makeFolder(t);
  const run = (args) => spawnExited(process.execPath, [SCRIPT, ...args], { env, encoding: 'utf8' });
  const first = run(['--dir', dir]);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /is now its own git repository/);
  assert.match(first.stdout, /6 existing files/);
  assert.deepEqual(tree(dir, env), EXPECTED_TREE);
  const second = run(['--dir', dir]);
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /already its own git repository/);
  assert.equal(git(dir, env, ['rev-list', '--count', 'HEAD']), '1');
  const missing = run(['--dir', join(base, 'no-such-memory')]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /does not exist/);
  const usage = run(['--dir']);
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /usage: orbit memory init/);
  assert.equal(run(['--bogus', 'x']).status, 2);
});
