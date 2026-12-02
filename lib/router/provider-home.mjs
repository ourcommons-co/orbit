// Provider metadata only: no credential copying and no edits to the operator's Codex or Antigravity home.
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { workerPaths } from '../antigravity-adapter.mjs';
import { codexHooksStep } from '../codex-hooks.mjs';

const DEFAULT_ORBIT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');

/** Idempotent preparation of a dedicated OpenAI Codex worker home: creates the directory and installs Orbit's Codex hooks. */
export function prepareOpenaiHome({ home, check = false, env = process.env, orbit = DEFAULT_ORBIT, trust = true } = {}) {
  const userHome = env.HOME || homedir();
  home = resolve(home ?? join(userHome, '.orbit', 'router', 'workers', 'openai'));
  const operator = resolve(env.CODEX_HOME || join(userHome, '.codex'));
  const canonical = p => existsSync(p) ? realpathSync(p) : p;
  if (canonical(home) === canonical(operator)) throw new Error('OpenAI requires a dedicated worker home, separate from the operator Codex home');
  const file = join(home, 'hooks.json');
  const existed = existsSync(home);
  if (!check && !existed) mkdirSync(home, { recursive: true, mode: 0o700 });
  const hooks = codexHooksStep({ check, home: userHome, codexHome: home, orbit, env, trust });
  if (hooks.status === 'FAIL' || hooks.status === 'manual') throw new Error(hooks.detail);
  const writes = hooks.status === 'set' || hooks.status === 'would' ? [file] : [];
  const status = check ? (writes.length || !existed ? 'would-prepare' : 'present') : (writes.length || !existed ? 'prepared' : 'present');
  return { home, file, status, writes, hooks };
}

/** The one setting Antigravity needs to use GEMINI_API_KEY (docs/install, "Using a Gemini API key"). */
export const googleSettings = () => ({ modelProvider: 'gemini' });

/** The settings for a subscription-signed-in Antigravity worker home (no `modelProvider: "gemini"` override). */
export const googleSubSettings = () => ({});

function prepareAntigravityHome({ home, check = false, env = process.env, defaultName, wanted, validateCurrent, guidance }) {
  const operator = env.HOME || homedir();
  home = resolve(home ?? join(operator, '.orbit', 'router', 'workers', defaultName));
  const canonical = p => existsSync(p) ? realpathSync(p) : p;
  if (canonical(home) === canonical(resolve(operator)) || (existsSync(join(home, '.gemini')) && canonical(join(home, '.gemini')) === canonical(join(operator, '.gemini'))))
    throw new Error('Antigravity requires a dedicated worker home, separate from the operator home');
  const file = workerPaths(home).settings;
  if (existsSync(file)) {
    let current = null;
    try { current = JSON.parse(readFileSync(file, 'utf8')); } catch { /* reported below */ }
    if (!validateCurrent(current)) throw new Error(`existing Antigravity settings differ: ${file}; ${guidance ?? 'review it explicitly'}`);
    return { home, file, status: 'present', writes: [], settings: current };
  }
  if (!check) { mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); writeAtomic(file, `${JSON.stringify(wanted, null, 2)}\n`); }
  return { home, file, status: check ? 'would-prepare' : 'prepared', writes: [file], settings: wanted };
}

/**
 * The Antigravity worker home: a HOME of its own whose only file is the settings that select the Gemini API. No key,
 * sign-in or keychain is copied or linked into it, and an existing settings file that differs is the operator's to
 * review, never overwritten. The operator's own HOME, by any path, is refused: agy would read their sign-in there.
 */
export function prepareGoogleHome({ home, check = false, env = process.env } = {}) {
  return prepareAntigravityHome({
    home, check, env, defaultName: 'google', wanted: googleSettings(),
    validateCurrent: current => JSON.stringify(current) === JSON.stringify(googleSettings()),
  });
}

/**
 * The Antigravity subscription worker home: a dedicated HOME where the operator signs in once with their Google AI
 * Pro/Ultra account (`HOME=<dir> agy`), without `modelProvider: "gemini"` so API keys never hijack subscription quota.
 */
export function prepareGoogleSubHome({ home, check = false, env = process.env } = {}) {
  return prepareAntigravityHome({
    home, check, env, defaultName: 'google-sub', wanted: googleSubSettings(),
    validateCurrent: current => Boolean(current && typeof current === 'object' && !Array.isArray(current) && current.modelProvider !== 'gemini'),
    guidance: 'a subscription worker home must not set modelProvider to "gemini"',
  });
}
