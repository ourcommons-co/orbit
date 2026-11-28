// Managed Codex writers edit only a private checkout. Orbit publishes a bounded patch for independent review.
import { reason } from '../child-reason.mjs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { privateRouterDir } from './gates.mjs';
import { DispatchController } from './dispatch-keys.mjs';

function writerSlot(parent) {
  const worktree = realpathSync(parent.dir);
  const name = createHash('sha256').update(worktree).digest('hex');
  return { worktree, file: join(privateRouterDir(parent.main), 'writers', name + '.json') };
}

// An uncertain owner keeps its slot even after its controller exits. No timer or replacement can steal it.
export function takeWriter(parent, key) {
  const { worktree, file } = writerSlot(parent);
  return withLock(file + '.lock', () => {
    let state;
    try { state = JSON.parse(readFileSync(file, 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (state !== undefined && (!state?.controller?.leases || !Object.hasOwn(state, 'owner')
      || !Number.isSafeInteger(state.controller.leases[worktree]))) throw new Error('unreadable writer lease');
    if (state && state.owner !== null) return null;
    const controller = new DispatchController(state?.controller);
    const token = controller.lease(worktree);
    writeAtomic(file, JSON.stringify({ controller: controller.save(), owner: { parent: parent.id, key, token } }));
    return token;
  });
}

function currentWriter(worktree, file, parent, key, token) {
  const state = JSON.parse(readFileSync(file, 'utf8'));
  if (state.owner?.parent !== parent.id || state.owner.key !== key || state.owner.token !== token
    || new DispatchController(state.controller).write(worktree, token) !== 'written') throw new Error('stale writer lease');
  return state;
}

export function assertWriter(parent, key, token) {
  const { worktree, file } = writerSlot(parent);
  currentWriter(worktree, file, parent, key, token);
}

export function releaseWriter(parent, key, token) {
  const { worktree, file } = writerSlot(parent);
  withLock(file + '.lock', () => {
    const state = currentWriter(worktree, file, parent, key, token);
    writeAtomic(file, JSON.stringify({ ...state, owner: null }));
  });
}

function git(cwd, args, env, encoding = 'utf8') {
  const clean = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding,
    env: { ...clean, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_NO_REPLACE_OBJECTS: '1' },
    timeout: 30000, maxBuffer: 16 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error(`writer snapshot: ${reason({ ...r, stderr: r.stderr?.toString(), stdout: '' })}`);
  return r.stdout;
}

export const patchHash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
export const writerBase = (dir, env) => git(dir, ['rev-parse', '--verify', 'HEAD^{commit}'], env).trim();

// The index, objects and config belong to Orbit, outside the child's writable directory. All extraction and
// publication commands use that explicit git directory, including after the child has edited its checkout.
export function prepareWriter(root, parent, child, env) {
  const workspace = join(root, 'workspace'), database = join(root, 'repository');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  git(root, ['init', '-q', '--template=', '--separate-git-dir', database, workspace], env);
  const args = ['--git-dir', database, '--work-tree', workspace];
  git(root, [...args, 'fetch', '-q', '--no-tags', '--depth=1', parent.dir, child.base_commit], env);
  git(root, [...args, 'checkout', '-q', '--detach', child.base_commit], env);
  const previous = child.history.at(-1);
  if (previous?.patch) {
    if (patchHash(previous.patch) !== previous.patch_hash) throw new Error('predecessor patch changed');
    if (readFileSync(previous.patch).length) git(root, [...args, 'apply', '--index', '--', previous.patch], env);
  }
  return workspace;
}

export function publishPatch(root, child, env) {
  const args = ['--git-dir', join(root, 'repository'), '--work-tree', join(root, 'workspace')];
  git(root, [...args, 'add', '-A'], env);
  const diff = [...args, 'diff', '--cached', '--no-ext-diff', '--no-renames', child.base_commit];
  const paths = git(root, [...diff, '--name-only', '-z'], env).split('\0').filter(Boolean);
  const scope = child.spec.scope.map(p => normalize(p).replace(/\/$/, ''));
  if (paths.some(p => !scope.some(s => s === '.' || p === s || p.startsWith(s + '/')))) throw new Error('writer changed paths outside the declared scope');
  const patch = join(root, 'changes.patch');
  writeAtomic(patch, git(root, [...diff, '--binary', '--full-index', '--no-textconv'], env, null));
  return patch;
}
