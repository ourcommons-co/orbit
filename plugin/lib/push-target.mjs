// Compare origin destinations independently of remote aliases and local path spelling.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolvePath } from './installed.mjs';
export function pushTarget(value, cwd = process.cwd()) {
  if (/[\r\n\0]/.test(value)) throw new Error('invalid push destination');
  if (value.startsWith('file://')) return `file:${resolvePath(fileURLToPath(value), cwd)}`;
  const scp = /^(?:[^/@:]+@)?([^/:]+):(.+)$/.exec(value); // safety-allow: regular-expression match, no child process
  if (scp && !value.includes('://')) return `remote:${scp[1].toLowerCase()}/${scp[2].replace(/^\/+|\/+$/g, '').replace(/\.git$/, '')}`;
  if (value.includes('://')) {
    const u = new URL(value);
    return `remote:${u.hostname.toLowerCase()}${u.port ? ':' + u.port : ''}/${decodeURIComponent(u.pathname).replace(/^\/+|\/+$/g, '').replace(/\.git$/, '')}`;
  }
  return `file:${resolvePath(value, cwd)}`;
}
export function isOriginDestination(target, cwd = process.cwd()) {
  const r = spawnSync('git', ['remote', 'get-url', '--push', '--all', 'origin'], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('cannot read origin push destinations');
  const key = pushTarget(target, cwd);
  return r.stdout.trim().split('\n').some(v => pushTarget(v, cwd) === key);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.stdout.write(isOriginDestination(process.argv[2]) ? 'yes' : 'no'); }
  catch { process.stderr.write('pre-push: cannot verify push destination\n'); process.exitCode = 1; }
}
