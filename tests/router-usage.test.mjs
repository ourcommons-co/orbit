import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import * as usageModule from '../ops/router-usage.mjs';
import { routerUsage } from '../ops/router-usage.mjs';
import { budgetFile, reservePaid, settlePaid } from '../lib/router/budget.mjs';
import { headroomSnapshot, judge, renderPane } from '../ops/tokens.mjs';
import { renderHome } from '../ops/for_you.mjs';
import { main as routerCommand } from '../ops/router.mjs';

const now = Date.UTC(2026, 10, 9, 12);
// The operator's DeepSeek key is still in the environment: since DeepSeek's retirement (BF-MX3WI4TYVTEF) nothing reads it.
function fixture(t) {
  const HOME = mkdtempSync(join(tmpdir(), 'router-usage-'));
  t.after(() => rmSync(HOME, { recursive: true, force: true }));
  return { HOME, DEEPSEEK_API_KEY: 'fixture-private-key' };
}
const bound = (usd = 30) => ({ kind: 'provider-allowance', usd, reference: 'fixture', expires_at: new Date(now + 86400000).toISOString() });

test('TOKENS has no DeepSeek or Beam row and reads no provider balance', async t => {
  const env = fixture(t);
  assert.equal(Object.hasOwn(usageModule, 'deepseekCredit'), false);
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (...args) => { calls.push(args); throw new Error('no request expected'); };
  t.after(() => { globalThis.fetch = realFetch; });
  assert.deepEqual(await routerUsage({ env, now }), [], 'an empty ledger is no row at all');
  reservePaid({ id: 'beam-run', project: '/fixture', provider: 'reflection', bound: bound(), env, now });
  const providers = await routerUsage({ env, now });
  assert.deepEqual(providers.map(p => p.name), ['router'], 'Beam\'s dollars are in the paid budget, with no row of its own');
  assert.deepEqual(calls, [], 'no request leaves the machine');
  assert.equal(existsSync(join(env.HOME, '.cache/orbit/deepseek-credit.json')), false);
  const pane = renderPane({ providers }, { width: 160, now });
  assert.doesNotMatch(pane, /DeepSeek|Beam/);
});

test('router usage separates settled dollars, unknown exposure and local-day preference from the total ceiling', async t => {
  const env = fixture(t), yesterday = now - 86400000;
  reservePaid({ id: 'pending', project: '/fixture', provider: 'reflection', bound: bound(), env, now: yesterday });
  reservePaid({ id: 'settled', project: '/fixture', provider: 'typesafe', bound: bound(1), env, now });
  settlePaid('settled', 0.003, { env, now });
  const before = readFileSync(budgetFile(env), 'utf8');
  const providers = await routerUsage({ env, now });
  const budget = providers.find(p => p.name === 'router');
  assert.equal(budget.windows[0].used, 30.003, 'yesterday unresolved exposure remains charged today');
  assert.equal(budget.windows[0].pct, 120); assert.equal(budget.windows[1].pct, 40);
  assert.equal(judge([budget]).level, 'warn', 'the day target is a preference, not a stop');
  const data = { providers }, rendered = renderPane(data, { width: 160, now });
  assert.match(rendered, /Router paid budget/);
  assert.equal(budget.summary, undefined, 'the router\'s bars say its spend; no second line repeats it');
  assert.match(budget.windows[1].spend, /^\$30.003 of \$75.00 · 1 usage unknown$/);
  const snapshot = headroomSnapshot(data, now);
  assert.equal(snapshot.providers.find(p => p.name === 'router').windows[0].spend, '$30.003 of $25.00');
  assert.equal(readFileSync(budgetFile(env), 'utf8'), before, 'view never settles or modifies usage');
});

test('missing and corrupt ledgers draw no paid-budget row rather than a zero-use claim', async t => {
  const env = fixture(t);
  assert.deepEqual(await routerUsage({ env, now }), []);
  mkdirSync(dirname(budgetFile(env)), { recursive: true }); writeFileSync(budgetFile(env), '{');
  assert.deepEqual(await routerUsage({ env, now }), []);
});

// AC2 and AC4(e): a reservation DeepSeek left in the ledger is still counted, shown and settled.
test('a legacy DeepSeek reservation still counts in the paid budget and is shown and settled by orbit router usage', async t => {
  const env = fixture(t);
  reservePaid({ id: 'legacy', project: '/fixture', provider: 'deepseek', profile: 'flash-low', bound: bound(9.98), env, now });
  const [budget] = await routerUsage({ env, now });
  assert.equal(budget.name, 'router');
  assert.equal(budget.windows[0].used, 9.98);
  assert.match(budget.windows[1].spend, /1 usage unknown/);
  let out = '', err = '';
  const io = { env: { HOME: env.HOME }, now, cwd: env.HOME, out: s => { out += s; }, err: s => { err += s; } };
  assert.equal(routerCommand(['usage', 'show'], io), 0, err);
  const shown = JSON.parse(out);
  assert.equal(shown.reservations.legacy.provider, 'deepseek');
  assert.equal(shown.reservations.legacy.state, 'reserved');
  out = '';
  assert.equal(routerCommand(['usage', 'settle', '--id', 'legacy', '--usd', '0.42', '--reference', 'provider invoice'], io), 0, err);
  assert.equal(JSON.parse(out).status, 'settled');
  const [after] = await routerUsage({ env, now });
  assert.equal(after.windows[0].used, 0.42);
  assert.doesNotMatch(after.windows[1].spend, /unknown/);
});

test('HOME draws the Router paid budget in its paid group: bars with the at-limit text, no repeated summary row', async t => {
  const env = fixture(t);
  reservePaid({ id: 'r', project: '/fixture', provider: 'reflection', env, now, bound: bound(20) });
  const providers = (await routerUsage({ env, now })).map(p => ({ ...p, at_limit: { outcome: 'falls-back', text: 'then subscriptions' } }));
  const text = renderHome({ capturedAt: now }, { tokensHeadroom: headroomSnapshot({ providers }, now) }, { now, width: 140, height: 200 })
    .replace(/\x1b\[[0-9;]*m/g, '');
  const limits = text.slice(text.indexOf('LIMITS'));
  assert.match(limits, /\n  paid\n  ● router +day +█+░* +80%  \$20.00 of \$25.00 · then subscriptions\n +total +█+░+ +27%  \$20.00 of \$75.00 · 1 usage unknown/);
  assert.doesNotMatch(limits, /deepseek|beam/i);
  assert.equal((limits.match(/^\s+. router\s/gm) ?? []).length, 1, 'the router has one row, its bars');
});
