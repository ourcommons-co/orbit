// Account plan usage, best effort, never an admission gate. Undocumented endpoints verified 2026-10-07:
// Claude Code 2.1.285's bundled fetchUtilization/auth/schema code:
//   GET https://api.anthropic.com/api/oauth/usage
//   Authorization: Bearer <claudeAiOauth.accessToken>, anthropic-beta: oauth-2025-04-20,
//   Content-Type: application/json. five_hour / seven_day: { utilization (percent), resets_at (ISO) }.
// Codex 0.160.0 and openai/codex's codex-rs/backend-client/src/client.rs (headers, usage payload mapping):
//   https://github.com/openai/codex/blob/main/codex-rs/backend-client/src/client.rs
//   https://github.com/openai/codex/blob/main/codex-rs/backend-client/src/client/rate_limit_resets.rs
//   GET https://chatgpt.com/backend-api/wham/usage
//   Authorization: Bearer <tokens.access_token>, ChatGPT-Account-Id: <tokens.account_id>, User-Agent: codex-cli.
//   rate_limit.{primary_window,secondary_window}: { used_percent, limit_window_seconds, reset_at,
//   reset_after_seconds }; credits: { has_credits, unlimited, balance }; rate_limit_reached_type: { kind },
//   spend_control: { reached }. Only these fields are consumed; raw bodies and credentials are never persisted.
// at is the last GOOD reading; attempted_at throttles failures too. No refresh-token exchange, retries or logs.
// Requests honour the proxy variables (lib/proxy-fetch.mjs), so a session whose only egress is a proxy still reads.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { proxyFetch } from '../lib/proxy-fetch.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { HARNESS_IDS } from '../chain/harnesses.mjs';

export const DEFAULT_PLAN_FETCH_MINUTES = 15;
export const planCacheFile = (cache, provider) => join(cache, `${provider}-plan-limits.json`);
const num = (n) => typeof n === 'number' && Number.isFinite(n);
const json = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const span = (seconds) => seconds % 86400 === 0 ? `${seconds / 86400}d` : seconds % 3600 === 0 ? `${seconds / 3600}h` : `${seconds / 60}m`;

/** Return only a validated reading, never arbitrary cache fields. Reset expiry is applied by the TOKENS reader. */
export function readPlanCache(file) {
  const c = json(file);
  if (!num(c?.at) || !Array.isArray(c.windows) || !c.windows.length) return null;
  if (!c.windows.every(w => w && typeof w.label === 'string' && /^(\d+(\.\d+)?[dhm])$/.test(w.label)
    && num(w.pct) && w.pct >= 0 && (w.resets_at === null || num(w.resets_at)))) return null;
  const windows = c.windows.map(({ label, pct, resets_at }) => ({ label, pct, resets_at }));
  return { at: c.at, windows, credits: credits(c.credits),
    rate_limit_reached_type: reachedType(c.rate_limit_reached_type),
    spend_control_reached: c.spend_control_reached === true ? true : null };
}
function credits(c) {
  if (!c || typeof c !== 'object') return null;
  const balance = typeof c.balance === 'string' && c.balance.trim() ? Number(c.balance) : c.balance;
  return { has_credits: c.has_credits === true, unlimited: c.unlimited === true, balance: num(balance) && balance >= 0 ? balance : null };
}
// Only an indication is needed to prevent the credits display overriding a vendor refusal.
const reachedType = (v) => v == null ? null : 'limit_reached';

// Each harness's vendor account endpoint, keyed by the registry's ids (chain/harnesses.mjs): the URL, the request
// headers beside the bearer token, the CLI login to read, how the body's windows read ({ label, pct, reset }, null
// for an absent window; normalize validates them) and the extra fields kept. A harness without a row has no fetch.
const accounts = {
  claude: {
    endpoint: 'https://api.anthropic.com/api/oauth/usage',
    headers: () => ({ 'anthropic-beta': 'oauth-2025-04-20', 'Content-Type': 'application/json' }),
    credentials: readClaudeCredentials,
    windows: (body) => [['five_hour', '5h'], ['seven_day', '7d']].map(([key, label]) => {
      const w = body[key];
      return w == null ? null : { label, pct: w.utilization, reset: w.resets_at === null ? null : typeof w.resets_at === 'string' ? Date.parse(w.resets_at) : NaN };
    }),
    extras: () => ({}),
  },
  codex: {
    endpoint: 'https://chatgpt.com/backend-api/wham/usage',
    headers: (credential) => ({ 'User-Agent': 'codex-cli', ...(typeof credential.account === 'string' && credential.account ? { 'ChatGPT-Account-Id': credential.account } : {}) }),
    credentials: readCodexCredentials,
    windows: (body, now) => ['primary_window', 'secondary_window'].map((key) => {
      const w = body.rate_limit?.[key];
      if (w == null) return null;
      if (!num(w.limit_window_seconds) || w.limit_window_seconds <= 0) throw new Error();
      return { label: span(w.limit_window_seconds), pct: w.used_percent, reset: num(w.reset_at) ? w.reset_at * 1000 : num(w.reset_after_seconds) ? now + w.reset_after_seconds * 1000 : NaN };
    }),
    extras: (body) => ({ credits: credits(body.credits), rate_limit_reached_type: reachedType(body.rate_limit_reached_type),
      spend_control_reached: body.spend_control?.reached === true ? true : null }),
  },
};

function normalize(provider, body, now) {
  const windows = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
  const account = accounts[provider];
  for (const w of account.windows(body, now)) {
    if (w == null) continue;
    if (!num(w.pct) || w.pct < 0 || (w.reset !== null && !num(w.reset))) throw new Error();
    windows.push({ label: w.label, pct: w.pct, resets_at: w.reset });
  }
  if (!windows.length) throw new Error();
  return { at: now, windows, ...account.extras(body) };
}

const keychain = (service, account) => new Promise(resolve => {
  execFile('/usr/bin/security', ['find-generic-password', '-a', account, '-w', '-s', service],
    { encoding: 'utf8', timeout: 2000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      try { resolve(err ? null : JSON.parse(stdout)); } catch { resolve(null); }
    });
});

/** Read the CLI's login, never invoke a CLI or refresh its credentials. Dependencies keep tests off the keychain. */
export async function readCredentials(provider, { env = process.env, platform = process.platform, readKeychain = keychain } = {}) {
  const home = env.HOME || homedir();
  return accounts[provider] ? accounts[provider].credentials({ env, home, platform, readKeychain }) : null;
}

async function readCodexCredentials({ env, home }) {
  const t = json(join(env.CODEX_HOME || join(home, '.codex'), 'auth.json'))?.tokens;
  return typeof t?.access_token === 'string' && t.access_token ? { token: t.access_token, account: t.account_id } : null;
}

async function readClaudeCredentials({ env, home, platform, readKeychain }) {
  const configDir = (env.CLAUDE_SECURESTORAGE_CONFIG_DIR ?? env.CLAUDE_CONFIG_DIR ?? '').normalize('NFC');
  let c;
  // Compare with the OS user's home, not homedir() (which follows HOME in child processes).
  // A temporary HOME must never consult the operator's keychain, even on a macOS test runner.
  if (platform === 'darwin' && (home === userInfo().homedir || readKeychain !== keychain)) {
    const suffix = configDir ? `-${createHash('sha256').update(configDir).digest('hex').slice(0, 8)}` : '';
    let account = env.USER || userInfo().username;
    if (!/^[a-zA-Z0-9._-]+$/.test(account)) account = 'claude-code-user';
    c = await readKeychain(`Claude Code-credentials${suffix}`, account);
  }
  if (!c?.claudeAiOauth?.accessToken) c = json(join(configDir || join(home, '.claude'), '.credentials.json'));
  const token = c?.claudeAiOauth?.accessToken;
  return typeof token === 'string' && token ? { token } : null;
}

/** Fetch once per provider per interval, including across simultaneous pane processes. All failures are inert. */
export async function fetchPlanLimits({ env = process.env, now = Date.now(), minutes = DEFAULT_PLAN_FETCH_MINUTES,
  cache = join(env.HOME || homedir(), '.cache', 'orbit'), fetch: request = proxyFetch,
  credentialReader = readCredentials, timeoutMs = 5000 } = {}) {
  if (!num(minutes) || minutes <= 0) return;
  await Promise.all(HARNESS_IDS.map(async provider => {
    const account = accounts[provider];
    if (!account) return;
    const file = planCacheFile(cache, provider), lock = `${file}.lock`;
    const fresh = () => { const c = json(file); return num(c?.attempted_at ?? c?.at) && now - (c.attempted_at ?? c.at) < minutes * 60_000; };
    let locked = false, timer, controller;
    try {
      if (fresh()) return;
      mkdirSync(cache, { recursive: true });
      try { if (now - statSync(lock).mtimeMs > 60_000) unlinkSync(lock); } catch { /* absent */ }
      closeSync(openSync(lock, 'wx', 0o600)); locked = true;
      if (fresh()) return;
      const previous = readPlanCache(file) || { at: null, windows: [] };
      const save = (reading, error) => writeAtomic(file, `${JSON.stringify({ ...reading, attempted_at: now, error })}\n`);
      save(previous, 'fetch interrupted'); // reserves the interval even if the pane process is killed
      let error = 'credential unavailable';
      try {
        controller = new AbortController();
        const deadline = new Promise((_, reject) => { timer = setTimeout(() => {
          error = 'request timed out'; controller.abort(); reject(new Error());
        }, timeoutMs); });
        const reading = await Promise.race([deadline, (async () => {
          const credential = await credentialReader(provider, { env });
          if (!credential?.token) throw new Error();
          controller.signal.throwIfAborted();
          error = 'request failed';
          const headers = { Authorization: `Bearer ${credential.token}`, Accept: 'application/json', ...account.headers(credential) };
          const response = await request(account.endpoint, { headers, signal: controller.signal, redirect: 'error' });
          if (!response.ok) { error = response.status === 401 || response.status === 403 ? 'login refused' : 'usage endpoint refused request'; throw new Error(); }
          error = 'unexpected usage body';
          return normalize(provider, await response.json(), now);
        })()]);
        save(reading, null);
      } catch { save(previous, error); }
    } catch { /* Missing/unwritable cache, another fetch's lock, or any dependency failure must never break Ops. */ }
    finally {
      clearTimeout(timer);
      if (locked) { try { unlinkSync(lock); } catch { /* gone */ } }
    }
  }));
}
