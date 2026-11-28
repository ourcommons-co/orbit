// The installed harness build, in Router's format: the full trimmed `--version` stdout.
// Hooks run in separate processes, so cache successful and non-timeout failed reads on disk, by resolved binary and mtime.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from '../harness-version.mjs';

const MAX_OUTPUT_BYTES = 8192;

/**
 * Best effort only: an absent, failing or hanging client returns null and never prevents enrollment. `cache: false`
 * still reads the cache but never writes it, for a read-only caller (`orbit status`).
 */
export function clientVersion(harness, { env = process.env, home = homedir(), cwd = process.cwd(), cache = true,
  run = spawnSync, say = s => process.stderr.write(`morse: ${s}\n`) } = {}) {
  if (!['claude', 'codex', 'mirror'].includes(harness)) return null;
  try {
    let binary = null;
    for (const dir of (env.PATH ?? '/usr/bin:/bin').split(delimiter)) {
      const candidate = resolve(cwd, dir, harness);
      try {
        if (!statSync(candidate).isFile()) continue;
        accessSync(candidate, constants.X_OK);
        binary = realpathSync(candidate);
        break;
      } catch { /* try the next PATH entry */ }
    }
    if (!binary) return null;
    const mtime = statSync(binary).mtimeMs;
    const file = join(home, '.config', 'orbit', 'morse', 'client-versions', `${createHash('sha256').update(binary).digest('hex')}.json`);
    try {
      const cached = JSON.parse(readFileSync(file, 'utf8'));
      if (cached.binary === binary && cached.mtime === mtime
        && ((cached.version === null && cached.format === 2) || (typeof cached.version === 'string' && cached.version.trim() === cached.version && cached.version.length > 0 && cached.version.length <= MAX_OUTPUT_BYTES))) return cached.version;
    } catch { /* an absent or malformed cache is a miss */ }
    const observed = run(binary, ['--version'], { env, cwd, encoding: 'utf8', timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: MAX_OUTPUT_BYTES });
    // A timeout is transient; old null caches cannot distinguish it from an ordinary failure.
    if (versionTimedOut(observed)) { say(versionTimeoutDetail(harness)); return null; }
    const version = !observed.error && observed.status === 0 ? observed.stdout.trim() || null : null;
    if (statSync(binary).mtimeMs !== mtime) return null; // an update during the read cannot qualify either build
    if (cache) try { writeAtomic(file, `${JSON.stringify({ format: 2, binary, mtime, version })}\n`); } catch { /* cache failure is not enrollment failure */ }
    return version;
  } catch { return null; }
}
