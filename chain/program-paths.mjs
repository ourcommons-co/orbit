import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { containedPath } from '../plugin/lib/paths.mjs';

export function mainCheckout(root) {
  const r = spawnSync('git', ['-C', root, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('cannot find the main checkout');
  return path.dirname(r.stdout.trim());
}
export function programsDir(root) {
  return process.env.CHAIN_PROGRAMS_DIR ? path.resolve(process.env.CHAIN_PROGRAMS_DIR) : path.join(mainCheckout(root), '.orbit', 'programs');
}
export function programDir(id, root) {
  if (typeof id !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(id)) throw new Error('bad program id');
  return containedPath(root, id);
}
