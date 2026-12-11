// orbit-build.mjs: which Orbit wrote a record: the checkout's commit and the version tag on it (YYYY.MM.DD-N, docs/OPS-MENU.md
// "Orbit's versions"), for launch rows (EN-MXIY5Y9WRBCO) and guard refusals (EN-MXIY5Y53Q87C), so an outcome can be
// tied to the Orbit that produced it. Never throws: an unknown field is null. Memoised per process and root.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const VERSION = /^\d{4}\.\d{2}\.\d{2}-[1-9]\d*$/;
const memo = new Map();

const gitOut = (root, args) => {
  try {
    const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', timeout: 5_000, stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } });
    return r.status === 0 ? r.stdout.trim() : null;
  } catch { return null; }
};

/** { version, sha } of the Orbit checkout at `root` (this module's own by default). */
export function orbitBuild(root = ROOT) {
  if (memo.has(root)) return memo.get(root);
  const sha = gitOut(root, ['rev-parse', 'HEAD']);
  const tags = sha ? (gitOut(root, ['tag', '--points-at', 'HEAD']) ?? '').split('\n').filter((t) => VERSION.test(t)).sort() : [];
  const out = { version: tags.at(-1) ?? null, sha: sha && /^[0-9a-f]{40}$/.test(sha) ? sha : null };
  memo.set(root, out);
  return out;
}
