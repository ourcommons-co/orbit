import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fetchPlanLimits, planCacheFile, readCredentials } from '../ops/plan-limits.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { PROXY_PASSWORD, PROXY_USER, basic, proxyWorld, runNode } from './helpers/fake-proxy.mjs';

const AT = Date.parse('2026-10-07T12:00:00Z');
const TOKEN = 'fixture-secret-never-persist';
const response = provider => provider === 'claude'
  ? { five_hour: { utilization: 42.5, resets_at: '2026-10-07T17:00:00Z' }, seven_day: { utilization: 80, resets_at: '2026-10-09T00:00:00Z' } }
  : { rate_limit: { primary_window: { used_percent: 31, limit_window_seconds: 18000, reset_at: AT / 1000 + 100 },
    secondary_window: { used_percent: 71, limit_window_seconds: 604800, reset_after_seconds: 500 } },
    credits: { has_credits: true, unlimited: false, balance: '12.5' } };
const put = (f, j) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(j)); };
function world(t) {
  const home = mkdtempSync(join(tmpdir(), 'plan-limits-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cache = join(home, '.cache', 'orbit');
  const options = { env: { HOME: home }, cache, now: AT, credentialReader: async () => ({ token: TOKEN, account: 'fixture-account' }) };
  return { home, cache, options, file: p => planCacheFile(cache, p) };
}
const previous = { at: AT - 16 * 60_000, windows: [{ label: '5h', pct: 22, resets_at: AT + 100000 }] };

for (const provider of ['claude', 'codex']) {
  test(`${provider}: fresh cache skips credentials and requests; stale cache fetches once and normalizes the account windows`, async t => {
    const w = world(t);
    for (const p of ['claude', 'codex']) put(w.file(p), { ...previous, at: AT });
    let calls = 0, reads = 0;
    const options = { ...w.options, credentialReader: async () => { reads++; return { token: TOKEN, account: 'fixture-account' }; },
      fetch: async (url, init) => {
        calls++;
        assert.equal(url, provider === 'claude' ? 'https://api.anthropic.com/api/oauth/usage' : 'https://chatgpt.com/backend-api/wham/usage');
        assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
        assert.equal(init.redirect, 'error');
        if (provider === 'claude') assert.equal(init.headers['anthropic-beta'], 'oauth-2025-04-20');
        else assert.equal(init.headers['ChatGPT-Account-Id'], 'fixture-account');
        return { ok: true, json: async () => ({ ...response(provider), ignored_secret: TOKEN }) };
      } };
    await fetchPlanLimits(options);
    assert.equal(calls, 0); assert.equal(reads, 0);
    put(w.file(provider), previous);
    await Promise.all([fetchPlanLimits(options), fetchPlanLimits(options)]);
    assert.equal(calls, 1); assert.equal(reads, 1);
    const text = readFileSync(w.file(provider), 'utf8'), c = JSON.parse(text);
    assert.equal(c.at, AT); assert.equal(c.error, null);
    assert.deepEqual(c.windows.map(x => [x.label, x.pct]), provider === 'claude' ? [['5h', 42.5], ['7d', 80]] : [['5h', 31], ['7d', 71]]);
    if (provider === 'codex') {
      assert.deepEqual(c.credits, { has_credits: true, unlimited: false, balance: 12.5 });
      assert.equal(c.windows[1].resets_at, AT + 500000);
    }
    assert.ok(!text.includes(TOKEN)); assert.ok(!text.includes('fixture-account'));
    await fetchPlanLimits(options); assert.equal(calls, 1);
  });
  for (const failure of ['401', 'timeout', 'malformed', 'throw', 'missing login']) {
    test(`${provider}: ${failure} preserves the last reading, records a safe error, and throttles the next attempt`, async t => {
      const w = world(t);
      put(w.file(provider), previous);
      put(w.file(provider === 'claude' ? 'codex' : 'claude'), { ...previous, at: AT });
      let calls = 0;
      const options = { ...w.options, timeoutMs: 20,
        ...(failure === 'missing login' ? { credentialReader: async () => null } : {}),
        fetch: async () => {
          calls++;
          if (failure === 'timeout') return new Promise(() => {});
          if (failure === 'throw') throw new Error(TOKEN);
          return { ok: failure !== '401', status: 401, json: async () => failure === 'malformed' ? { five_hour: { utilization: TOKEN }, rate_limit: TOKEN } : response(provider) };
        } };
      await fetchPlanLimits(options);
      const c = JSON.parse(readFileSync(w.file(provider), 'utf8'));
      assert.equal(c.at, previous.at); assert.deepEqual(c.windows, previous.windows);
      assert.ok(c.error); assert.equal(c.attempted_at, AT);
      await fetchPlanLimits(options); assert.equal(calls, failure === 'missing login' ? 0 : 1);
      for (const f of readdirSync(w.cache)) assert.ok(!readFileSync(join(w.cache, f), 'utf8').includes(TOKEN));
    });
  }
}

test('disabled fetching reads no credentials and writes nothing; custom interval controls retries', async t => {
  const w = world(t); let calls = 0;
  const options = { ...w.options, credentialReader: async () => { calls++; return null; } };
  await fetchPlanLimits({ ...options, minutes: 0 }); assert.equal(calls, 0);
  await fetchPlanLimits({ ...options, minutes: 30 }); assert.equal(calls, 2);
  await fetchPlanLimits({ ...options, minutes: 30, now: AT + 20 * 60_000 }); assert.equal(calls, 2);
  await fetchPlanLimits({ ...options, minutes: 30, now: AT + 30 * 60_000 }); assert.equal(calls, 4);
});

test('credential files honor CLI homes; a temporary HOME never touches the real keychain', async t => {
  const w = world(t), env = { HOME: w.home, CODEX_HOME: join(w.home, 'codex'), CLAUDE_CONFIG_DIR: join(w.home, 'claude') };
  put(join(env.CODEX_HOME, 'auth.json'), { tokens: { access_token: TOKEN, account_id: 'fixture-account' } });
  put(join(env.CLAUDE_CONFIG_DIR, '.credentials.json'), { claudeAiOauth: { accessToken: TOKEN } });
  assert.deepEqual(await readCredentials('codex', { env }), { token: TOKEN, account: 'fixture-account' });
  assert.deepEqual(await readCredentials('claude', { env, platform: 'darwin', readKeychain: async () => null }), { token: TOKEN });
  assert.deepEqual(await readCredentials('claude', { env, platform: 'darwin', readKeychain: async service => {
    assert.match(service, /^Claude Code-credentials-[a-f0-9]{8}$/);
    return { claudeAiOauth: { accessToken: 'keychain-fixture' } };
  } }), { token: 'keychain-fixture' });
  assert.equal(await readCredentials('claude', { env: { HOME: join(w.home, 'absent') } }), null);
});

test('child process with a temporary HOME skips the OS keychain (homedir itself follows HOME)', t => {
  const w = world(t);
  const script = `
    import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    let calls = 0;
    childProcess.execFile = (...args) => { calls++; args.at(-1)(new Error('fixture: no keychain')); };
    syncBuiltinESMExports();
    const { readCredentials } = await import(${JSON.stringify(new URL('../ops/plan-limits.mjs', import.meta.url).href)});
    const result = await readCredentials('claude', { env: { HOME: process.env.HOME }, platform: 'darwin' });
    process.stdout.write(JSON.stringify({ calls, missing: result === null }));
  `;
  const r = spawnExited(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...withoutOrbitEnv({ PATH: process.env.PATH }), HOME: w.home }, encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { calls: 0, missing: true });
});

// BF-MVXIJKLGUCDF: the fetch's own transport where the only egress is the proxy in HTTPS_PROXY (a seedling's Claude
// sandbox): a child whose host names never resolve, both account endpoints faked behind tests/helpers/fake-proxy.mjs.
const HOSTS = { claude: 'api.anthropic.com', codex: 'chatgpt.com' };
const proxied = t => proxyWorld(t, { hosts: Object.values(HOSTS), respond: ({ host }) => ({
  headers: { 'content-type': 'application/json' }, body: JSON.stringify(response(host === HOSTS.claude ? 'claude' : 'codex')) }) });
const PROXIED_FETCH = `
  import { fetchPlanLimits } from ${JSON.stringify(new URL('../ops/plan-limits.mjs', import.meta.url).href)};
  await fetchPlanLimits({ env: { HOME: process.env.HOME }, now: ${AT}, credentialReader: async () => ({ token: process.env.FIXTURE_TOKEN, account: 'fixture-account' }) });
`;
async function proxiedFetch(w, proxyEnv) {
  const r = await runNode(PROXIED_FETCH, w.env({ FIXTURE_TOKEN: TOKEN, ...proxyEnv }));
  assert.equal(r.status, 0, r.stderr);
  const caches = Object.fromEntries(Object.keys(HOSTS).map(p => [p, readFileSync(planCacheFile(join(w.dir, '.cache', 'orbit'), p), 'utf8')]));
  for (const text of [r.stdout, r.stderr, ...Object.values(caches)]) for (const secret of [TOKEN, PROXY_PASSWORD]) assert.ok(!text.includes(secret), 'a secret was written');
  return Object.fromEntries(Object.entries(caches).map(([p, text]) => [p, JSON.parse(text)]));
}

test('R2: with HTTPS_PROXY as the only egress, each provider\'s plan-limit fetch reaches its account endpoint through the proxy', async t => {
  const w = await proxied(t);
  const caches = await proxiedFetch(w, { HTTPS_PROXY: w.url });
  assert.deepEqual(Object.fromEntries(Object.entries(caches).map(([p, c]) => [p, [c.error, c.at, c.windows.map(x => [x.label, x.pct])]])),
    { claude: [null, AT, [['5h', 42.5], ['7d', 80]]], codex: [null, AT, [['5h', 31], ['7d', 71]]] });
  assert.deepEqual(w.connects.map(c => c.target).sort(), Object.values(HOSTS).map(h => `${h}:443`).sort());
  for (const c of w.connects) {
    assert.equal(c.auth, basic(PROXY_USER, PROXY_PASSWORD));
    assert.ok(!JSON.stringify(c.headers).includes(TOKEN), 'the proxy saw the login');   // the bearer travels inside the tunnel only
  }
  assert.deepEqual(w.plain, []);
  assert.deepEqual(w.requests.map(q => [q.host, q.method, q.url, q.headers.authorization]).sort(),
    [['api.anthropic.com', 'GET', '/api/oauth/usage', `Bearer ${TOKEN}`], ['chatgpt.com', 'GET', '/backend-api/wham/usage', `Bearer ${TOKEN}`]]);
});

for (const [name, proxyEnv] of [['no proxy variable', () => ({})], ['NO_PROXY naming both endpoints', w => ({ HTTPS_PROXY: w.url, NO_PROXY: Object.values(HOSTS).join(',') })],
  ['a proxy that refuses the tunnel', w => ({ HTTPS_PROXY: w.urlWith('wrong-fixture-password') })]]) {
  test(`${name}: the plan-limit fetch records a safe error and no account endpoint is reached`, async t => {
    const w = await proxied(t);
    const caches = await proxiedFetch(w, proxyEnv(w));
    assert.deepEqual(Object.values(caches).map(c => [c.error, c.at]), [['request failed', null], ['request failed', null]]);
    assert.equal(w.requests.length, 0);
    assert.equal(w.connects.length, name.startsWith('a proxy') ? 2 : 0);
  });
}
