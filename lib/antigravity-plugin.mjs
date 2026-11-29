// antigravity-plugin.mjs: registers Orbit's Antigravity plugin (plugin/antigravity/orbit/) in the operator's
// personal ~/.gemini/config/plugins.json so interactive `agy` sessions receive the same Orbit guards, worktree
// claims, operations list, yolo rules, and pack delivery as router worker homes.
// install.sh (step agy-plugin) and `orbit update` (lib/adopt.mjs) both apply it.
import { accessSync, constants, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../plugin/lib/state.mjs';

export const STEP = 'agy-plugin';
export const PLUGIN_REL = join('plugin', 'antigravity');
const LABEL = '~/.gemini/config/plugins.json';

/** The plugin root scanned by Antigravity (`<orbit>/plugin/antigravity`). */
export const pluginRoot = (orbit) => resolve(orbit, PLUGIN_REL);

/** True when `agy` is executable on PATH (or under `~/.local/bin`) or `~/.gemini` already exists. */
export function hasAntigravity({ home = homedir(), env = process.env } = {}) {
  if (existsSync(join(home, '.gemini'))) return true;
  const runnable = (file) => {
    try { return statSync(file).isFile() && (accessSync(file, constants.X_OK), true); } catch { return false; }
  };
  if (runnable(join(home, '.local', 'bin', 'agy'))) return true;
  for (const dir of String(env?.PATH ?? '').split(delimiter).filter(Boolean)) {
    if (runnable(join(dir, 'agy'))) return true;
  }
  return false;
}

function isOrbitPluginPath(entryPath) {
  if (typeof entryPath !== 'string' || !entryPath) return false;
  if (basename(entryPath) !== 'antigravity' || basename(dirname(entryPath)) !== 'plugin') return false;
  try {
    const manifest = JSON.parse(readFileSync(join(entryPath, 'orbit', 'plugin.json'), 'utf8'));
    return manifest?.name === 'orbit';
  } catch {
    return false;
  }
}

/**
 * Pure JSON transform for `~/.gemini/config/plugins.json`.
 * Preserves all non-Orbit entries and top-level keys (such as `inherits`).
 * Returns `{ ok: true, changed, replaced, text }` or `{ ok: false, reason }`.
 */
export function withPluginEntry(raw, root) {
  let current = {};
  if (raw !== null && raw !== '') {
    try { current = JSON.parse(raw); } catch { return { ok: false, reason: 'invalid JSON' }; }
    if (!current || typeof current !== 'object' || Array.isArray(current)) {
      return { ok: false, reason: 'top-level value must be a JSON object' };
    }
  }
  if (current.entries !== undefined && !Array.isArray(current.entries)) {
    return { ok: false, reason: '`entries` must be an array' };
  }
  const existing = current.entries ?? [];
  if (existing.some((e) => e && typeof e === 'object' && e.path === root)) {
    return { ok: true, changed: false, replaced: false, text: raw ?? '' };
  }
  let replaced = false;
  const kept = [];
  for (const entry of existing) {
    if (entry && typeof entry === 'object' && isOrbitPluginPath(entry.path)) {
      replaced = true;
      continue;
    }
    kept.push(entry);
  }
  const next = { ...current, entries: [...kept, { path: root }] };
  return { ok: true, changed: true, replaced, text: `${JSON.stringify(next, null, 2)}\n` };
}

/** The step for install.sh's and `orbit update`'s reports: `{ status, step, detail }`. Writes nothing with check. */
export function antigravityPluginStep({ check = false, home = homedir(), orbit, env = process.env }) {
  if (!hasAntigravity({ home, env })) {
    return { status: 'ok', step: STEP, detail: `Antigravity not installed (skipping ${LABEL})` };
  }
  const root = pluginRoot(orbit);
  if (!existsSync(join(root, 'orbit', 'plugin.json'))) {
    if (check) return { status: 'would', step: STEP, detail: `register Orbit's Antigravity plugin in ${LABEL} once the checkout includes it` };
    return { status: 'FAIL', step: STEP, detail: `missing ${join(root, 'orbit', 'plugin.json')}` };
  }
  const dir = join(home, '.gemini', 'config');
  const file = join(dir, 'plugins.json');
  let raw = null;
  try { raw = readFileSync(file, 'utf8'); } catch (e) {
    if (e.code !== 'ENOENT') return { status: 'FAIL', step: STEP, detail: `could not read ${LABEL}: ${e.code}` };
  }
  const res = withPluginEntry(raw, root);
  if (!res.ok) {
    return { status: 'manual', step: STEP, detail: `${LABEL} cannot be updated (${res.reason}): fix it yourself, then re-run` };
  }
  if (!res.changed) {
    return { status: 'ok', step: STEP, detail: `Orbit's Antigravity plugin is registered in ${LABEL}` };
  }
  const verb = raw === null ? 'create' : res.replaced ? 'update' : 'register';
  if (check) {
    return { status: 'would', step: STEP, detail: `${verb} Orbit's Antigravity plugin in ${LABEL} (${root})` };
  }
  try {
    mkdirSync(dir, { recursive: true });
    writeAtomic(file, res.text, { mode: 0o644 });
  } catch (e) {
    return { status: 'FAIL', step: STEP, detail: `could not write ${LABEL}: ${e.code || e.message}` };
  }
  const past = verb === 'create' ? 'created' : verb === 'update' ? 'updated' : 'registered';
  return { status: 'set', step: STEP, detail: `${past} Orbit's Antigravity plugin in ${LABEL} (${root})` };
}

// install.sh: node lib/antigravity-plugin.mjs [--check] <orbit> prints "<status>\t<detail>".
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const orbit = args.filter((a) => a !== '--check')[0] || dirname(dirname(fileURLToPath(import.meta.url)));
  const s = antigravityPluginStep({ check: args.includes('--check'), orbit });
  process.stdout.write(`${s.status}\t${s.detail}\n`);
}
