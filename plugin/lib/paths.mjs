// Resolve repo-owned paths without allowing a symlink or '..' to escape the owning directory.
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { resolvePath } from './installed.mjs';

export function containedPath(root, value) {
  if (typeof value !== 'string' || !value || /[\0\r\n]/.test(value) || isAbsolute(value) || value.split(/[\\/]/).includes('..')) {
    throw new Error('must be a relative path without parent traversal or control characters');
  }
  const base = resolvePath(root);
  const target = resolvePath(value, base);
  const rel = relative(base, target);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('path escapes its owning directory through a symlink');
  return resolve(root, value);
}

export const validRunId = id => typeof id === 'string' && /^[A-Za-z0-9._-]+$/.test(id) && id !== '.' && id !== '..';

export function runPath(root, id) {
  if (!validRunId(id)) throw new Error('bad run id');
  return containedPath(root, id);
}
