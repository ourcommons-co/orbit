// The operator opts a main checkout into fixed service names. Credentials never enter a route record.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { mainCheckout } from '../../plugin/lib/config.mjs';

const services = new Map([
  ['deepseek', 'DEEPSEEK_API_KEY'], ['reflection', 'REFLECTION_API_KEY'], ['typesafe', 'TYPESAFE_API_KEY'],
  // The one variable Antigravity reads in API-key mode; GOOGLE_API_KEY has no effect there (lib/antigravity-adapter.mjs).
  ['google', 'GEMINI_API_KEY'],
]);

/** The environment variable, and Keychain service, that holds `provider`'s key; null for a provider with none. */
export const providerService = provider => services.get(provider) ?? null;

export function providerKey(provider, options) {
  return projectKey(services.get(provider), options);
}

// Separate from the inference provider's key and from the operator's ambient gh login.
export const ANTIGRAVITY_PUSH_SERVICE = 'ORBIT_ANTIGRAVITY_GITHUB_TOKEN';
export const antigravityPushToken = options => projectKey(ANTIGRAVITY_PUSH_SERVICE, options);

function projectKey(service, { env = process.env, main, dir, presenceOnly = false, platform = process.platform, run = spawnSync } = {}) {
  if (!service) return null;
  if (env[service]) return env[service].trim() ? (presenceOnly || env[service]) : null;
  if (platform !== 'darwin' || !env.HOME) return null;
  try {
    const projects = JSON.parse(readFileSync(join(env.HOME, '.config/orbit/router-keychains.json'), 'utf8'));
    main ??= dir && mainCheckout(dir);
    if (typeof main !== 'string' || !isAbsolute(main) || !Object.hasOwn(projects, main)) return null;
    const account = projects[main];
    if (typeof account !== 'string' || !account.trim()) return null;
    const args = ['find-generic-password', '-a', account, '-s', service];
    if (!presenceOnly) args.push('-w');
    const result = run('/usr/bin/security', args, { env, encoding: 'utf8', timeout: 2000,
      killSignal: 'SIGKILL', maxBuffer: 16384, stdio: ['ignore', presenceOnly ? 'ignore' : 'pipe', 'ignore'] });
    if (result.status !== 0) return null;
    return presenceOnly || result.stdout.replace(/\r?\n$/, '') || null;
  } catch { return null; }
}

// Only the process for the selected provider receives a Keychain value. Explicit launch environments win.
export function providerEnv(provider, env, location) {
  const service = services.get(provider);
  if (!service || env[service]) return env;
  const key = providerKey(provider, { ...location, env });
  return key ? { ...env, [service]: key } : env;
}
