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
// A Claude login whose access token is past its expiresAt is not sent: the attempt records 'login expired' (Claude Code
// rewrites the keychain item when it next refreshes; Orbit never does). BF-MX3WI4TYVTEF found a 'login refused' on a
// signed-in machine whose same reader, endpoint and keychain item succeeded later: the stored token had lapsed.
// Requests honour the proxy variables (lib/proxy-fetch.mjs), so a session whose only egress is a proxy still reads.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { proxyFetch } from '../lib/proxy-fetch.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { HARNESS_IDS } from '../chain/harnesses.mjs';
import { AGY_CHECKED, findExecutable, workerEnv } from '../lib/antigravity-adapter.mjs';

export const DEFAULT_PLAN_FETCH_MINUTES = 15;
export const planCacheFile = (cache, provider) => join(cache, `${provider}-plan-limits.json`);
const num = (n) => typeof n === 'number' && Number.isFinite(n);
const json = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const span = (seconds) => seconds % 86400 === 0 ? `${seconds / 86400}d` : seconds % 3600 === 0 ? `${seconds / 3600}h` : `${seconds / 60}m`;

/**
 * Return only validated fields, never arbitrary cache fields. Reset expiry is applied by the TOKENS reader. Beside the
 * last good reading (`at` and `windows`; null and [] when there is none) stand the last attempt's `attempted_at` and
 * `error` (null when it succeeded), so a failing read is never silent. Null when the file holds neither.
 */
export function readPlanCache(file) {
  const c = json(file);
  if (!c || typeof c !== 'object') return null;
  const attempt = { attempted_at: num(c.attempted_at) ? c.attempted_at : null, error: safeError(c.error) };
  const good = num(c.at) && Array.isArray(c.windows) && c.windows.length && c.windows.every(w => w && typeof w.label === 'string'
    && /^(\d+(\.\d+)?[dhm])$/.test(w.label) && num(w.pct) && w.pct >= 0 && (w.resets_at === null || num(w.resets_at)));
  if (!good) return attempt.attempted_at === null ? null
    : { at: null, windows: [], credits: null, rate_limit_reached_type: null, spend_control_reached: null, ...attempt };
  const windows = c.windows.map(({ label, pct, resets_at }) => ({ label, pct, resets_at }));
  return { at: c.at, windows, credits: credits(c.credits),
    rate_limit_reached_type: reachedType(c.rate_limit_reached_type),
    spend_control_reached: c.spend_control_reached === true ? true : null, ...attempt };
}
/** An error the fetch itself wrote: a short fixed phrase, never a response body. */
const safeError = (e) => typeof e === 'string' && /^[a-z][a-z ]{0,40}$/.test(e) ? e : null;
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
  const token = c?.claudeAiOauth?.accessToken, expires = c?.claudeAiOauth?.expiresAt;
  return typeof token === 'string' && token ? { token, ...(num(expires) ? { expires_at: expires } : {}) } : null;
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
          // A lapsed access token is refused (401): say so without sending it. Refreshing it is the CLI's, never Orbit's.
          if (num(credential.expires_at) && credential.expires_at <= now) { error = 'login expired'; throw new Error(); }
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

// ---- Antigravity's subscription quota (BF-MX3WI4TYVTEF) --------------------------------------------------------------
// `agy` has no usage subcommand and logs no quota, but its `/usage` slash command (alias `/quota`, "Display model quota
// usage") runs in print mode: `agy -p /usage` under a signed-in subscription home printed, on 1.5.20, one tab-separated
// line per model group and window: `<group>\t<Five Hour|Weekly> Limit Remaining\t<n>%\t<ISO reset>`, the figure what
// REMAINS, an untouched window's reset the epoch. Print mode for /usage is observed, not documented
// (AGY_CHECKED.facts.usage_report), so any other line makes the whole report unreadable: a changed format reads as
// unavailable, never as zero. Only the validated fields are cached, never agy's output.
export const antigravityQuotaFile = (cache) => join(cache, 'antigravity-quota.json');
/** The Router's default subscription worker home (orbit router provider-home --provider google-sub): the only one read. */
export const antigravityWorkerHome = (env = process.env) => join(env.HOME || homedir(), '.orbit', 'router', 'workers', 'google-sub');
const AGY_WINDOWS = { 'Five Hour': '5h', Weekly: '7d' };
const AGY_LINE = /^([^\t]+)\t(Five Hour|Weekly) Limit Remaining\t(\d{1,3})%\t(\S+)$/;
const AGY_DEADLINE_MS = 20_000;

/** The report as model groups, each with its windows ({ label, pct used, resets_at or null }); throws on any other line. */
export function parseAgyUsage(text) {
  const groups = [];
  const lines = String(text ?? '').split(/\r?\n/).map(l => l.trimEnd()).filter(Boolean);
  if (!lines.length) throw new Error('empty usage report');
  for (const line of lines) {
    const m = AGY_LINE.exec(line); // safety-allow: regular-expression match
    const remaining = m ? Number(m[3]) : NaN, reset = m ? Date.parse(m[4]) : NaN;
    if (!m || remaining > 100 || !num(reset) || !/^\d{4}-\d{2}-\d{2}T/.test(m[4])) throw new Error('unrecognised usage report');
    const name = m[1].trim();
    let group = groups.find(g => g.name === name);
    if (!group) groups.push(group = { name, windows: [] });
    const label = AGY_WINDOWS[m[2]];
    if (group.windows.some(w => w.label === label)) throw new Error('unrecognised usage report');
    // An untouched window carries the epoch as its reset: no reset, not a reset long past.
    group.windows.push({ label, pct: 100 - remaining, resets_at: reset <= 0 ? null : reset });
  }
  for (const g of groups) g.windows.sort((a, b) => (a.label === '5h' ? 0 : 1) - (b.label === '5h' ? 0 : 1));
  if (!groups.some(g => g.name === 'Gemini Models')) throw new Error('unrecognised usage report');
  return groups;
}

/** The cache's validated reading: { at, groups, attempted_at, error }, at and groups null and [] with no good one; null when empty. */
export function readAntigravityQuota(file) {
  const c = json(file);
  if (!c || typeof c !== 'object') return null;
  const attempt = { attempted_at: num(c.attempted_at) ? c.attempted_at : null, error: safeError(c.error) };
  const window = w => w && ['5h', '7d'].includes(w.label) && num(w.pct) && w.pct >= 0 && w.pct <= 100 && (w.resets_at === null || num(w.resets_at));
  const good = num(c.at) && Array.isArray(c.groups) && c.groups.length && c.groups.every(g => g && typeof g.name === 'string' && g.name
    && g.name.length <= 80 && Array.isArray(g.windows) && g.windows.length && g.windows.every(window));
  if (!good) return attempt.attempted_at === null ? null : { at: null, groups: [], ...attempt };
  return { at: c.at, groups: c.groups.map(g => ({ name: g.name, windows: g.windows.map(({ label, pct, resets_at }) => ({ label, pct, resets_at })) })), ...attempt };
}

/** Run `agy -p /usage` in the worker home, killing its whole process group past the deadline. */
function runAgyUsage(command, env, cwd, timeoutMs) {
  return new Promise((done) => {
    let child, out = '', settled = false, timer = null;
    const finish = (r) => { if (settled) return; settled = true; clearTimeout(timer); done(r); };
    try { child = spawn(command, ['-p', '/usage'], { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch { finish({ error: 'agy could not start' }); return; }
    timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } finish({ error: 'agy timed out' }); }, timeoutMs);
    child.stdout.on('data', d => { out += d; if (out.length > 64 * 1024) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } finish({ error: 'unrecognised usage report' }); } });
    child.on('error', () => finish({ error: 'agy could not start' }));
    child.on('close', (code) => finish(code === 0 ? { stdout: out } : { error: 'agy exited with an error' }));
  });
}

/**
 * Read the Google subscription quota at most once per `minutes` (0 disables), across simultaneous pane processes: the
 * interval is claimed under a lock before agy starts, so a failure or a killed pane throttles too. Runs nothing when the
 * worker home is absent. A failed read keeps the last good reading and records why. All failures are inert.
 */
export async function fetchAntigravityQuota({ env = process.env, now = Date.now(), minutes = DEFAULT_PLAN_FETCH_MINUTES,
  cache = join(env.HOME || homedir(), '.cache', 'orbit'), timeoutMs = AGY_DEADLINE_MS } = {}) {
  const home = antigravityWorkerHome(env);
  if (!num(minutes) || minutes <= 0 || !existsSync(home)) return;
  const file = antigravityQuotaFile(cache), lock = `${file}.lock`;
  const fresh = () => { const c = json(file); return num(c?.attempted_at ?? c?.at) && now - (c.attempted_at ?? c.at) < minutes * 60_000; };
  let locked = false;
  try {
    if (fresh()) return;
    mkdirSync(cache, { recursive: true });
    try { if (now - statSync(lock).mtimeMs > 60_000) unlinkSync(lock); } catch { /* absent */ }
    closeSync(openSync(lock, 'wx', 0o600)); locked = true;
    if (fresh()) return;
    const previous = readAntigravityQuota(file);
    const kept = previous?.at ? { at: previous.at, groups: previous.groups } : { at: null, groups: [] };
    const save = (reading, error) => writeAtomic(file, `${JSON.stringify({ ...reading, attempted_at: now, error })}\n`);
    save(kept, 'read interrupted'); // reserves the interval even if the pane process is killed
    // The subscription's own environment: its HOME, the update hold, and no Gemini key that could move it to the API.
    const childEnv = workerEnv(env, home, { authMode: 'subscription' });
    const command = findExecutable(childEnv);
    if (!command) { save(kept, 'agy not found'); return; }
    const r = await runAgyUsage(command, childEnv, home, timeoutMs);
    if (r.error) { save(kept, r.error); return; }
    let groups;
    try { groups = parseAgyUsage(r.stdout); } catch (e) { save(kept, e.message); return; }
    save({ at: now, groups }, null);
  } catch { /* An unwritable cache or another pane's lock must never break Ops. */ }
  finally { if (locked) { try { unlinkSync(lock); } catch { /* gone */ } } }
}

export const AGY_USAGE_COMMAND = `${AGY_CHECKED.command} -p /usage`;
