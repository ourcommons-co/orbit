// The caller owns the PTY session even after the driver exits or spawnSync kills it.
// Register cleanup in place of scratch removal, or compose it into an existing process owner's removal hook.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { hermeticEnv } from './hermetic-env.mjs';
import { ended, spawnExited } from './child-status.mjs';

export function ptyRunFixture(base, { remove = dir => rmSync(dir, { recursive: true, force: true }) } = {}) {
  const sessions = join(base, 'pty-sessions');
  const env = (extra = hermeticEnv()) => ({ ...extra, OPEN_VIEW_SESSIONS: sessions });
  const cleanup = ({ env: extra = {} } = {}) => {
    const result = spawnExited('python3', [join(import.meta.dirname, 'open_view_processes.py'), sessions], {
      encoding: 'utf8', timeout: 10000, env: hermeticEnv(extra),
    });
    assert.equal(result.status, 0, `PTY session cleanup: ${ended(result)}`);
    remove(base);
  };
  const run = (args, options = {}) => spawnSync('python3', [join(import.meta.dirname, 'pty-run.py'), ...args], {
    ...options, env: env(options.env),
  });
  // env also supports asynchronous spawn callers without changing their I/O or timeout handling.
  return { env, run, cleanup };
}
