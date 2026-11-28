// Replay the native macOS invalid-argv error at one executable boundary. Successful
// probes still inspect real processes; no invalid argv leaks into the suite's host.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export function pgrepFixture(t, { error = false } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'ascii-pgrep-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const real = spawnSync('which', ['pgrep'], { encoding: 'utf8' }).stdout.trim();
  assert.ok(real, 'real pgrep is required');
  // The real path and the error switch are baked in: a probe built by hermeticEnv() carries only PATH and LC_ALL.
  writeFileSync(path.join(root, 'pgrep'), `#!/bin/sh
PGREP_REAL="\${PGREP_REAL:-${real}}"
PGREP_FORCE_ERROR="\${PGREP_FORCE_ERROR:-${error ? 1 : 0}}"
if [ "$PGREP_FORCE_ERROR" = 1 ]; then
  echo 'pgrep: Cannot get process list' >&2
  exit 3
fi
if [ "\${LC_ALL:-}" != C ]; then
  echo 'pgrep: Regular expression evaluation error (illegal byte sequence)' >&2
  exit 3
fi
exec "$PGREP_REAL" "$@"
`, { mode: 0o755 });
  const env = { PATH: `${root}${path.delimiter}${process.env.PATH}`, LC_ALL: 'C.UTF-8', PGREP_REAL: real, PGREP_FORCE_ERROR: error ? '1' : '0' }; // path-allow: ps and pkill remain available while the wrapper replays the native pgrep result
  return { root, env, async inEnv(fn) {
    const saved = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
    Object.assign(process.env, env);
    try { return await fn(); }
    finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  } };
}

export async function markedProcess(t, marker, { finishFile = null } = {}) {
  const script = `process.stdout.write('ready\\n'); setTimeout(() => { ${finishFile ? `require('node:fs').writeFileSync(${JSON.stringify(finishFile)}, 'finished');` : ''} process.exit(0); }, ${finishFile ? 1500 : 30000});`;
  const child = spawn(process.execPath, ['-e', script, marker], { stdio: ['ignore', 'pipe', 'pipe'] });
  const closed = once(child, 'close');
  t.after(async () => { child.kill(); await closed; });
  const [ready] = await once(child.stdout, 'data');
  assert.equal(String(ready), 'ready\n');
  return { child, async stop() { child.kill(); await closed; } };
}
