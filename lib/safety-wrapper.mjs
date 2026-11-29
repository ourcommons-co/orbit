// safety-wrapper.mjs: harness-agnostic OS/git safety boundaries shared across Claude, Codex, and any other headless
// worker (PR-8). Enforces host secret stripping, installed-copy / main-checkout target validation, and protected-path
// guards without relying on Claude-only plugin hooks.
import { existsSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { where } from '../plugin/lib/installed.mjs';
import { matchesGlob } from './task-readiness.mjs';

/** Host-only cloud, database, deployment, payment, and signing credentials stripped from unattended worker envs. */
export const SENSITIVE_HOST_ENV_PATTERNS = Object.freeze([
  /^AWS_(?:SECRET_ACCESS_KEY|SESSION_TOKEN)$/i,
  /^SUPABASE_(?:SERVICE_ROLE_KEY|ACCESS_TOKEN|DB_PASSWORD)$/i,
  /^(?:DATABASE|POSTGRES|PG|MYSQL|REDIS|MONGO)_URL$/i,
  /^STRIPE_(?:SECRET|RESTRICTED|WEBHOOK)_/i,
  /^(?:NPM|VERCEL|NETLIFY|FLY_API|CLOUDFLARE_API|SLACK_BOT|DOCKER|PYPI|NUGET)_/i,
  /^NPM_TOKEN$/i,
  /^KUBECONFIG$/i,
  /^GOOGLE_APPLICATION_CREDENTIALS$/i,
  /_(?:PRIVATE_KEY|SIGNING_KEY)$/i,
]);

/** Paths an unattended worker may not modify unless explicitly allowed. */
export const PROTECTED_WORKER_PATHS = Object.freeze([
  '.githooks/**',
  '.github/workflows/**',
  'plugin/lib/installed.mjs',
  '.orbit/config.json',
]);

/**
 * Strip host-only secrets from a worker environment unless explicitly allowlisted via `allowlist` or
 * `env.ORBIT_WORKER_ENV_ALLOW` (comma-separated key names). Returns `{ env, stripped }`.
 */
export function sanitizeWorkerEnv(env = process.env, { allowlist = [] } = {}) {
  const allowed = new Set([
    ...allowlist,
    ...String(env.ORBIT_WORKER_ENV_ALLOW ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  ]);
  const cleaned = {};
  const stripped = [];
  for (const [k, v] of Object.entries(env)) {
    if (!allowed.has(k) && SENSITIVE_HOST_ENV_PATTERNS.some((rx) => rx.test(k))) {
      stripped.push(k);
      continue;
    }
    cleaned[k] = v;
  }
  return { env: cleaned, stripped };
}

/**
 * Validate a worker's target directory before spawning: refuses missing/non-directory paths, the machine's installed
 * copy of Orbit, and the repository's main checkout when `main` is supplied.
 */
export function validateWorkerTarget(worktree, { main = null, installedRoot = null, env = process.env } = {}) {
  if (typeof worktree !== 'string' || !worktree.trim()) {
    return { ok: false, code: 'invalid_target', detail: 'worktree path is required' };
  }
  const abs = resolve(worktree);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) {
    return { ok: false, code: 'missing_target', detail: `worktree directory does not exist: ${abs}` };
  }
  const real = realpathSync(abs);
  if (installedRoot && existsSync(installedRoot)) {
    const realInstalled = realpathSync(installedRoot);
    if (real === realInstalled || real.startsWith(`${realInstalled}/`)) {
      return { ok: false, code: 'installed_copy', detail: `refusing to launch worker in installed copy: ${real}` };
    }
  } else {
    const loc = where(real, env);
    if (loc.kind === 'installed') {
      return { ok: false, code: 'installed_copy', detail: `refusing to launch worker in installed copy: ${real}` };
    }
  }
  if (main && existsSync(main)) {
    const realMain = realpathSync(main);
    if (real === realMain) {
      return { ok: false, code: 'main_checkout', detail: `refusing to launch worker directly in main checkout: ${real}` };
    }
  }
  return { ok: true, code: null, detail: null };
}

/**
 * Check a list of repository-relative file paths against protected worker paths (`.githooks/**`,
 * `.github/workflows/**`, `plugin/lib/installed.mjs`, `.orbit/config.json`). Returns `{ ok, blocked }`.
 */
export function guardProtectedPaths(files = [], { allowed = [], patterns = PROTECTED_WORKER_PATHS } = {}) {
  const blocked = [];
  for (const raw of files) {
    const file = String(raw).replace(/^\.\//, '');
    if (!file) continue;
    if (allowed.some((g) => matchesGlob(g, file))) continue;
    if (patterns.some((g) => matchesGlob(g, file))) blocked.push(file);
  }
  return { ok: blocked.length === 0, blocked };
}
