// A scratch world for /handoff subprocess tests: a temporary CLAUDE_CONFIG_DIR, HOME and a PATH holding only the
// clipboard stand-ins a test writes, so no real clipboard tool runs. Saves run the real save script with the
// clipboard trace preload, which records each probe's subprocess result (never its input).
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectSlug } from '../../plugin/lib/claude-paths.mjs';
import { spawnExited } from './child-status.mjs';

const ORBIT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
export const SAVE = join(ORBIT, 'plugin', 'scripts', 'handoff-save.mjs');
export const LOAD = join(ORBIT, 'plugin', 'hooks', 'handoff-load.mjs');
const CLIPBOARD_TRACE = join(ORBIT, 'tests', 'helpers', 'handoff-clipboard-trace.mjs');
export const HANDOFF = '## Goal\nShip the thing.\n\n## Next steps\n1. npm test\n';

export function world(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-handoff-')));
  t.after(() => { chmodTree(base); rmSync(base, { recursive: true, force: true, maxRetries: 3 }); });
  const claude = join(base, 'claude'), bin = join(base, 'bin'), repo = join(base, 'repo'), tree = join(base, 'repo', '.claude', 'worktrees', 'x');
  for (const d of [claude, bin, repo, tree]) mkdirSync(d, { recursive: true });
  const env = { HOME: base, PATH: bin, CLAUDE_CONFIG_DIR: claude };
  const dir = (cwd) => join(claude, 'projects', projectSlug(cwd));
  const file = (cwd, name = 'handoff.md') => join(dir(cwd), name);
  return { base, claude, bin, repo, tree, env, dir, file };
}

// Restores write and search permission a test removed, so cleanup can delete the scratch tree.
function chmodTree(base) {
  for (const d of [join(base, 'claude'), join(base, 'claude', 'projects')]) {
    try { chmodSync(d, 0o755); } catch { /* absent */ }
  }
  try {
    for (const name of readdirSync(join(base, 'claude', 'projects'))) chmodSync(join(base, 'claude', 'projects', name), 0o755);
  } catch { /* absent */ }
}

/** Runs the real save script; extra args (for example --cwd) go after it, env overrides the world's. */
export function save(w, cwd, { input = HANDOFF, args = [], env = {} } = {}) {
  const trace = join(w.base, 'clipboard-probes.jsonl');
  writeFileSync(trace, '');
  const result = spawnExited(process.execPath, ['--import', CLIPBOARD_TRACE, SAVE, ...args], {
    cwd, input, env: { ...w.env, ...env, ORBIT_TEST_CLIPBOARD_TRACE: trace }, encoding: 'utf8',
  });
  result.clipboard = readFileSync(trace, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
  return result;
}

/** Runs the real loader as Claude Code's SessionStart(clear) hook would, with the payload on stdin. */
export const clear = (w, cwd) => spawnExited(process.execPath, [LOAD], {
  input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'clear', session_id: 's2', cwd }), env: w.env, encoding: 'utf8',
});

/** The loader's read-only status of the handoff for cwd. */
export function status(w, cwd) {
  const r = spawnExited(process.execPath, [LOAD, '--status', '--cwd', cwd], { env: w.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

/** The hook's JSON output, or null when it wrote nothing. */
export function hookOutput(r) {
  assert.equal(r.status, 0, r.stderr);
  if (!r.stdout.trim()) return null;
  return JSON.parse(r.stdout);
}

export function fakeClipboard(w, name, body, mode = 0o755) {
  const p = join(w.bin, name);
  writeFileSync(p, `#!/bin/sh\n${body}\n`);
  chmodSync(p, mode);
  return p;
}

/** True when this process ignores file permission bits (root), so a denied-write fixture cannot deny. */
export const ignoresPermissions = () => process.getuid?.() === 0;
