import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deepseekCredit, routerUsage } from '../ops/router-usage.mjs';
import { budgetFile, reservePaid, settlePaid } from '../lib/router/budget.mjs';
import { atLimit, headroomSnapshot, judge, renderPane } from '../ops/tokens.mjs';
import { recordJevUsage } from '../lib/router/jev-meter.mjs';
import { renderHome } from '../ops/for_you.mjs';

const now = Date.UTC(2026, 10, 9, 12);
function fixture(t) {
  const HOME = mkdtempSync(join(tmpdir(), 'router-usage-'));
  t.after(() => rmSync(HOME, { recursive: true, force: true }));
  return { HOME, DEEPSEEK_API_KEY: 'fixture-private-key' };
}
const reply = (available = true, balance = '9.98') => ({ ok: true, json: async () => ({ is_available: available,
  balance_infos: [{ currency: 'USD', total_balance: balance }], secret: 'must-not-persist' }) });

test('balance reads are bounded, secret-free, currency-labelled and shared by concurrent panes', async t => {
  const env = fixture(t); let calls = 0, resolve;
  const fetcher = async (url, options) => {
    calls++; assert.equal(url, 'https://api.deepseek.com/user/balance');
    assert.equal(options.headers.Authorization, 'Bearer fixture-private-key');
    assert.equal(options.redirect, 'error'); assert.ok(options.signal);
    await new Promise(r => { resolve = r; }); return reply();
  };
  const first = deepseekCredit({ env, now, fetcher });
  assert.match((await deepseekCredit({ env, now, fetcher })).summary, /unknown/);
  resolve(); const good = await first;
  assert.equal(good.summary, 'USD 9.98 credit remaining');
  assert.deepEqual(good.windows, [], 'remaining balance has no invented percentage denominator');
  assert.equal((await deepseekCredit({ env, now: now + 1000, fetcher })).summary, good.summary);
  assert.equal(calls, 1);
  const saved = readFileSync(join(env.HOME, '.cache/orbit/deepseek-credit.json'), 'utf8');
  assert.doesNotMatch(saved, /fixture-private-key|must-not-persist|Authorization/);
});

test('failed refresh retains explicitly stale credit, throttles failures, and never leaks an old account balance', async t => {
  const env = fixture(t); let failures = 0;
  await deepseekCredit({ env, now, fetcher: async () => reply(false, '0') });
  const failed = async () => { failures++; throw new Error('secret in remote error'); };
  const result = await deepseekCredit({ env, now: now + 900000, fetcher: failed });
  assert.match(result.summary, /USD 0.00.*stale/); assert.deepEqual(result.windows, []);
  await deepseekCredit({ env, now: now + 900001, fetcher: failed }); assert.equal(failures, 1);
  const changed = await deepseekCredit({ env: { ...env, DEEPSEEK_API_KEY: 'another-key' }, now: now + 900002, fetcher: failed });
  assert.match(changed.summary, /unknown/); assert.doesNotMatch(changed.summary, /0.00|secret/);
});

test('disabled fetch, missing credentials and malformed balances do not fabricate readings', async t => {
  const env = fixture(t); let calls = 0;
  const fetcher = async () => { calls++; return reply(true, ''); };
  await deepseekCredit({ env, now, minutes: 0, fetcher });
  await deepseekCredit({ env: { HOME: env.HOME }, now, fetcher }); assert.equal(calls, 0);
  assert.match((await deepseekCredit({ env, now, fetcher })).summary, /unknown/);
  assert.equal(calls, 1);
});

test('provider refusal is a stop; account credit never becomes a local spend percentage', async t => {
  const env = fixture(t);
  const p = { name: 'deepseek', ...await deepseekCredit({ env, now, fetcher: async () => reply(false, '0') }) };
  assert.equal(judge([p]).level, 'stop');
});

test('router usage separates settled dollars, unknown exposure and local-day preference from the total ceiling', async t => {
  const env = fixture(t), yesterday = now - 86400000;
  const bound = { kind: 'provider-allowance', usd: 30, reference: 'fixture', expires_at: new Date(now + 86400000).toISOString() };
  reservePaid({ id: 'pending', project: '/fixture', provider: 'reflection', bound, env, now: yesterday });
  reservePaid({ id: 'settled', project: '/fixture', provider: 'typesafe', bound: { ...bound, usd: 1 }, env, now });
  settlePaid('settled', 0.003, { env, now });
  const before = readFileSync(budgetFile(env), 'utf8');
  const providers = await routerUsage({ env, now, minutes: 0 });
  assert.match(providers.find(p => p.name === 'beam').summary, /\$30.00 reserved · 1 usage unknown/);
  assert.match(providers.find(p => p.name === 'jev').summary, /^\$0.00 this month · no allowance set$/, 'Jev reads its meter, not the advice ledger');
  const budget = providers.find(p => p.name === 'router');
  assert.equal(budget.windows[0].used, 30.003, 'yesterday unresolved exposure remains charged today');
  assert.equal(budget.windows[0].pct, 120); assert.equal(budget.windows[1].pct, 40);
  assert.equal(judge([budget]).level, 'warn', 'the day target is a preference, not a stop');
  const data = { providers }, rendered = renderPane(data, { width: 160, now });
  assert.match(rendered, /DeepSeek/); assert.match(rendered, /Beam/); assert.match(rendered, /Jev/);
  assert.match(rendered, /TypeSafe reports no usage/);
  assert.equal(budget.summary, undefined, 'the router\'s bars say its spend; no second line repeats it');
  assert.match(budget.windows[1].spend, /^\$30.003 of \$75.00 · 1 usage unknown$/);
  const snapshot = headroomSnapshot(data, now);
  assert.match(snapshot.providers.find(p => p.name === 'beam').summary, /usage unknown/);
  assert.equal(snapshot.providers.find(p => p.name === 'router').windows[0].spend, '$30.003 of $25.00');
  assert.equal(readFileSync(budgetFile(env), 'utf8'), before, 'view never settles or modifies usage');
});

test('missing and corrupt ledgers remain explicitly unknown rather than a zero-use claim', async t => {
  const env = fixture(t);
  const empty = await routerUsage({ env, now, minutes: 0 });
  assert.match(empty.find(p => p.name === 'beam').summary, /no local router usage recorded/);
  assert.ok(!empty.some(p => p.name === 'router'));
  mkdirSync(dirname(budgetFile(env)), { recursive: true }); writeFileSync(budgetFile(env), '{');
  const broken = await routerUsage({ env, now, minutes: 0 });
  assert.match(broken.find(p => p.name === 'beam').summary, /unavailable.*unreadable/);
  const stated = await routerUsage({ env, now, minutes: 0, accounts: { reflection: { tokens: 1000 } } });
  assert.deepEqual(stated.find(p => p.name === 'beam').windows, [], 'an unreadable ledger draws no zero-use bar');
});

test('a stated DeepSeek budget turns a fresh USD balance into a bar; a stale or unstated one stays words', async t => {
  const env = fixture(t), accounts = { deepseek: { budget_usd: 20 } };
  const [p] = await routerUsage({ env, now, minutes: 15, accounts, fetcher: async () => reply(true, '9.98') });
  assert.equal(p.summary, undefined);
  assert.deepEqual(p.windows, [{ label: 'cr', used: 10.02, limit: 20, pct: 50, spend: '$9.98 left of $20.00', warn_only: true }]);
  assert.equal(p.balances, undefined, 'the cache\'s balances stay out of the snapshot');
  const [stale] = await routerUsage({ env, now: now + 3600000, minutes: 15, accounts, fetcher: async () => { throw new Error('down'); } });
  assert.match(stale.summary, /stale/); assert.deepEqual(stale.windows, []);
  const [plain] = await routerUsage({ env, now, minutes: 15, fetcher: async () => reply(true, '9.98') });
  assert.deepEqual(plain.windows, []);
});

test('Jev bars its metered month against a stated allowance and resets on the stated day', async t => {
  const env = fixture(t), at = new Date(2026, 10, 9, 12).getTime();
  recordJevUsage(50_000_000, { env, now: at });
  recordJevUsage(10_000_000, { env, now: new Date(2026, 9, 30).getTime() });
  const plain = (await routerUsage({ env, now: at, minutes: 0 })).find(p => p.name === 'jev');
  assert.equal(plain.summary, '$2.10 this month · no allowance set');
  assert.match(plain.note, /50.0M tokens in 1 requests/);
  const jev = (await routerUsage({ env, now: at, minutes: 0, accounts: { typesafe: { usd: 10, resets_day: 15 } } })).find(p => p.name === 'jev');
  assert.deepEqual(jev.windows, [{ label: 'mo', used: 2.1, limit: 10, pct: 21, spend: '$2.10 of $10.00',
    resets_at: new Date(2026, 10, 15).getTime(), warn_only: true }]);
  const later = (await routerUsage({ env, now: new Date(2026, 10, 20).getTime(), minutes: 0, accounts: { typesafe: { usd: 10 } } })).find(p => p.name === 'jev');
  assert.equal(later.windows[0].resets_at, new Date(2026, 11, 1).getTime());
  assert.equal(atLimit(jev).text, 'then credits');
});

test('Beam counts today\'s settled receipt tokens from 00:00 UTC against a stated daily allowance', async t => {
  const env = fixture(t);
  const bound = { kind: 'provider-free-allowance', usd: 0, reference: 'fixture', expires_at: new Date(now + 86400000).toISOString() };
  for (const [id, at, tokens] of [['old', Date.UTC(2026, 10, 8, 23), 900], ['new', Date.UTC(2026, 10, 9, 1), 300]]) {
    reservePaid({ id, project: '/fixture', provider: 'reflection', bound, env, now: at });
    settlePaid(id, 0, { env, now: at, tokens: { input: 100, cache_creation: 0, cache_read: tokens - 150, output: 50 } });
  }
  const beam = (await routerUsage({ env, now, minutes: 0, accounts: { reflection: { tokens: 1000 } } })).find(p => p.name === 'beam');
  assert.deepEqual(beam.windows, [{ label: 'day', used: 300, limit: 1000, pct: 30, spend: '300 of 1.0K tokens',
    resets_at: Date.UTC(2026, 10, 10), warn_only: true }]);
  assert.match((await routerUsage({ env, now, minutes: 0 })).find(p => p.name === 'beam').summary, /^300 tokens today · \$0.00 settled/);
});

test('HOME draws one row per router provider: bars with the at-limit text, no repeated summary row', async t => {
  const env = fixture(t);
  reservePaid({ id: 'r', project: '/fixture', provider: 'typesafe', env, now,
    bound: { kind: 'provider-allowance', usd: 1, reference: 'fixture', expires_at: new Date(now + 86400000).toISOString() } });
  recordJevUsage(1_000_000, { env, now });
  const providers = await routerUsage({ env, now, minutes: 15, accounts: { deepseek: { budget_usd: 20 }, typesafe: { usd: 1 } },
    fetcher: async () => reply(true, '15.00') });
  const text = renderHome({ capturedAt: now }, { tokensHeadroom: headroomSnapshot({ providers }, now) }, { now, width: 140, height: 200 })
    .replace(/\x1b\[[0-9;]*m/g, '');
  const limits = text.slice(text.indexOf('LIMITS'));
  assert.match(limits, /deepseek\s+cr\s+█+░+\s+25% · \$15.00 left of \$20.00.*then subscriptions/);
  assert.match(limits, /jev\s+mo\s+█*░+\s+4% · \$0.042 of \$1.00 · 1 usage unknown.*then credits/);
  assert.match(limits, /beam\s+no local router usage recorded/);
  assert.equal((limits.match(/^\s+. router\s/gm) ?? []).length, 1, 'the router has one row, its bars');
});
