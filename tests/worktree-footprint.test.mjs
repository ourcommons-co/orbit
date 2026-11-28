// orbit wt footprint (BF-MVSY10WTO40E, AC1): the files an install writes into a worktree (under its node_modules
// folders) and the files a clean-up deletes (all of them), per worktree and in total, so the file-event volume of
// worktree installs and clean-ups can be measured before and after a change. A scratch main checkout adopts Orbit,
// a linked worktree holds a node_modules of a known file count, and `orbit wt footprint` runs as a child process
// with a temporary HOME; the module runs directly too, so the count holds where zsh is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ORBIT = join(ROOT, 'bin', 'orbit');
const MODULE = join(ROOT, 'ops', 'worktree_footprint.mjs');
const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner); the module run below pins the count';

// node_modules files: 6 at the top (one a symlink, never followed) + 2 in a nested package's node_modules = 8.
// The worktree's own files: notes.txt and .gitignore (tracked), .git (the worktree's link file) and src/app.js.
const MODULE_FILES = 8;
const OWN_FILES = 4;

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'worktree-footprint-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), main = join(base, 'main');
  mkdirSync(home); mkdirSync(main);
  const env = {
    ...withoutOrbitEnv(), HOME: home, PATH: `${dirname(process.execPath)}:${process.env.PATH}`, TMPDIR: base,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), TERM_PROGRAM: '',
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); };
  writeFileSync(join(main, 'notes.txt'), '# fixture\n');
  writeFileSync(join(main, '.gitignore'), '.orbit/\nnode_modules/\n');
  adoptFixture(main, { backlog: false, chain: false });
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  git('-C', main, 'add', 'notes.txt', '.gitignore');
  git('-C', main, 'commit', '-q', '-m', 'fixture');
  const wt = join(base, 'main-wt', 'feat-one');
  git('-C', main, 'worktree', 'add', '-q', '-b', 'feat/one', wt);
  const modules = join(wt, 'node_modules');
  mkdirSync(join(modules, 'left-pad', 'lib'), { recursive: true });
  mkdirSync(join(modules, '.bin'), { recursive: true });
  for (const f of ['left-pad/package.json', 'left-pad/index.js', 'left-pad/lib/pad.js', '.package-lock.json', '.bin/pad.js']) writeFileSync(join(modules, f), 'x\n');
  symlinkSync(join(modules, 'left-pad'), join(modules, 'pad'));   // a link to a folder: one file, not five more
  mkdirSync(join(wt, 'packages', 'a', 'node_modules', 'b'), { recursive: true });
  writeFileSync(join(wt, 'packages', 'a', 'node_modules', 'b', 'index.js'), 'x\n');
  writeFileSync(join(wt, 'packages', 'a', 'node_modules', 'b', 'package.json'), '{}\n');
  mkdirSync(join(wt, 'src'));
  writeFileSync(join(wt, 'src', 'app.js'), 'x\n');
  const orbit = (...args) => spawnExited(ORBIT, ['wt', 'footprint', ...args], { cwd: main, env, encoding: 'utf8', timeout: 60_000 });
  const node = (...args) => spawnExited(process.execPath, [MODULE, ...args], { cwd: main, env, encoding: 'utf8' });
  return { base, home, main, wt, orbit, node };
}

test('orbit wt footprint: counts the files under a worktree\'s node_modules and in all, in text and --json', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const json = fx.orbit('--json');   // no worktree named: every linked worktree of the project, never the main checkout
  assert.equal(json.status, 0, json.stderr + json.stdout);
  const data = JSON.parse(json.stdout);
  assert.deepEqual(data.worktrees, [{ path: fx.wt, files: MODULE_FILES + OWN_FILES, node_modules_files: MODULE_FILES }]);
  assert.deepEqual(data.total, { worktrees: 1, node_modules_files: MODULE_FILES, files: MODULE_FILES + OWN_FILES });
  assert.deepEqual(data.missing, []);
  const text = fx.orbit(fx.wt);
  assert.equal(text.status, 0, text.stderr);
  const lines = text.stdout.trimEnd().split('\n');
  assert.match(lines[0], /^node_modules\s+files\s+worktree$/);
  assert.match(lines[1], new RegExp(`^\\s*${MODULE_FILES}\\s+${MODULE_FILES + OWN_FILES}\\s+${fx.wt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  assert.match(lines[2], new RegExp(`^\\s*${MODULE_FILES}\\s+${MODULE_FILES + OWN_FILES}\\s+total \\(1 worktree\\)$`));
});

test('orbit wt footprint: a missing worktree is reported with exit 1, and the ones that exist are still counted', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const gone = join(fx.base, 'main-wt', 'feat-gone');
  const r = fx.orbit('--json', fx.wt, gone);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, new RegExp(`wt footprint: ${gone.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} is missing \\(no such folder\\)`));
  const data = JSON.parse(r.stdout);
  assert.deepEqual(data.missing, [gone]);
  assert.equal(data.total.node_modules_files, MODULE_FILES);
});

test('worktree_footprint.mjs: the same counts without zsh, a usage error is exit 2, and a file is no worktree', (t) => {
  const fx = fixture(t);
  const r = fx.node('--json', '--repo', fx.main);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).total, { worktrees: 1, node_modules_files: MODULE_FILES, files: MODULE_FILES + OWN_FILES });
  assert.equal(fx.node('--bogus').status, 2);
  const file = fx.node(join(fx.wt, 'notes.txt'));
  assert.equal(file.status, 1, 'a file is not a worktree folder');
  assert.match(file.stderr, /is missing \(no such folder\)/);
});
