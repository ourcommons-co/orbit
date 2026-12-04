// Ops → TOKENS (docs/OPS-MENU.md, "TOKENS"): ops/tokens.mjs gathers every model and GitHub budget into one pane
// and writes the row's "<level> <provider> <pct>". Every source here is a fixture under a temporary HOME: Codex
// rollouts, Claude Code transcripts, the status line's rate-limit file, a fake gh and the machine file's command
// providers. The menu row itself (ops_view.sh, ops_menu.zsh): ops-tooling.test.mjs.
import './helpers/ansi-env.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { exited, readParsed } from './helpers/probe.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { atLimit, billingScope, build, claudePlan, claudeUsage, codexLimits, commandProvider, githubLimits, headroomSnapshot, judge, loadConfig, renderPane, repositoryBudget } from '../ops/tokens.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const TOKENS = fileURLToPath(new URL('../ops/tokens.mjs', import.meta.url));
const COMMAND_CLOCK = fileURLToPath(new URL('./helpers/tokens-command-clock.mjs', import.meta.url));
const HOUR = 3600_000;
const plain = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

function world(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-tokens-')));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const home = join(base, 'home'), bin = join(base, 'bin');
  mkdirSync(home); mkdirSync(bin);
  // gh is named outright: on Linux /bin is /usr/bin, where the runner's real gh lives
  const env = withoutOrbitEnv({ HOME: home, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, FORCE_COLOR: '1' });
  env.ORBIT_TOKENS_GH = join(bin, 'gh');
  return {
    base, home, bin, env,
    codex: join(home, '.codex', 'sessions'),
    projects: join(home, '.claude', 'projects'),
    cache: join(home, '.cache', 'orbit'),
    config: join(home, '.config', 'orbit', 'tokens.json'),
  };
}
const write = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); return file; };
const jsonl = (rows) => `${rows.map((r) => JSON.stringify(r)).join('\n')}\n`;
const touch = (file, ms) => { const d = new Date(ms); utimesSync(file, d, d); };

// A Codex rollout under root/YYYY/MM/DD, its token_count events carrying the given rate_limits.
function rollout(w, name, limits, { at = Date.now() } = {}) {
  const d = new Date(at), day = [String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')];
  const file = join(w.codex, ...day, `rollout-${name}.jsonl`);
  const rows = [{ timestamp: d.toISOString(), type: 'session_meta', payload: { cwd: '/x' } }];
  for (const rl of limits) rows.push({ timestamp: d.toISOString(), type: 'event_msg', payload: { type: 'token_count', info: null, rate_limits: rl } });
  write(file, jsonl(rows));
  touch(file, at);
  return file;
}
const LIMITS = (primary, secondary = null) => ({ limit_id: 'codex', primary, secondary, credits: null, plan_type: 'pro' });

// A Claude Code assistant entry: usage per message; one message can span several entries with the same id.
const usage = (n) => ({ input_tokens: n, cache_creation_input_tokens: n, cache_read_input_tokens: n, output_tokens: n });
const assistant = (id, at, n, extra = {}) => ({
  type: 'assistant', timestamp: new Date(at).toISOString(), requestId: `req_${id}`, uuid: `${id}-${Math.random()}`,
  message: { id, model: 'claude-x', role: 'assistant', usage: usage(n), content: [] }, ...extra,
});

// A command that outlasts the real five-second command deadline. The tests that run it hold that deadline's timer
// (t.mock.timers), so the delay proves the deadline is the controlled one; a real hung command has its own test.
const OUTLASTS_DEADLINE = 'sleep 6';   // clock-allow: six seconds past the real 5 s deadline, held by the mocked timer (BF-MV82D6415KS5)

// A fake gh: logs every call, answers rate_limit and the three billing endpoints from files the test writes.
function fakeGh(w, { rateLimit, billing = null, billingFail = null, budgetPages = {}, fail = null, delay = false, hang = false } = {}) {
  const log = join(w.base, 'gh.log');
  write(join(w.base, 'rate_limit.json'), JSON.stringify(rateLimit ?? {}));
  for (const name of ['summary', 'budgets', 'usage']) {
    const file = join(w.base, `${name}.json`);
    if (billing) write(file, JSON.stringify(billing[name])); else rmSync(file, { force: true });
  }
  for (const [page, answer] of Object.entries(budgetPages)) {
    write(join(w.base, `budgets-page-${page}.json`), typeof answer === 'string' ? answer : JSON.stringify(answer));
  }
  const gh = join(w.bin, 'gh');
  writeFileSync(gh, `#!/bin/sh
echo "$*" >> '${log}'
${delay && fail ? OUTLASTS_DEADLINE : ''}
${fail ? `echo '${fail}' >&2; exit 1` : ''}
${hang ? 'while :; do sleep 60; done' : ''}
refuse() { echo '${billingFail ?? 'HTTP 404: Not Found'}' >&2; exit 1; }
case "$*" in
  "api rate_limit") ${delay ? OUTLASTS_DEADLINE + ';' : ''} cat '${join(w.base, 'rate_limit.json')}' ;;
  "api enterprises/octo-ent/settings/billing/usage/summary?"*|"api organizations/acme/settings/billing/usage/summary?"*) [ -f '${join(w.base, 'summary.json')}' ] && cat '${join(w.base, 'summary.json')}' || refuse ;;
  "api enterprises/octo-ent/settings/billing/budgets"|"api organizations/acme/settings/billing/budgets") [ -f '${join(w.base, 'budgets.json')}' ] && cat '${join(w.base, 'budgets.json')}' || refuse ;;
  "api enterprises/octo-ent/settings/billing/budgets?page="*|"api organizations/acme/settings/billing/budgets?page="*)
    page="\${2##*?page=}"
    [ -f '${w.base}/budgets-page-'"$page"'.json' ] && cat '${w.base}/budgets-page-'"$page"'.json' || refuse ;;
  "api enterprises/octo-ent/settings/billing/usage?"*|"api organizations/acme/settings/billing/usage?"*) [ -f '${join(w.base, 'usage.json')}' ] && cat '${join(w.base, 'usage.json')}' || refuse ;;
  *) exit 1 ;;
esac
`);
  chmodSync(gh, 0o755);
  return { calls: () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) : []) };
}
// One month's billing answers: the summary (a non-Actions product that must not count), the budget list and the usage
// rows across two fixture repositories. `net: 0` is a month inside its included minutes.
const BILLING = ({ budget = 100, prevent = false, sku = 'actions', scope = 'enterprise', net = 61 } = {}) => {
  const macos = net === 61 ? 40.5 : net / 2, linux = net === 61 ? 20.25 : net / 2, storage = net === 61 ? 0.25 : 0;
  const row = (s, n, extra = {}) => ({ product: 'Actions', sku: s, grossAmount: n + 10, discountAmount: 10, netAmount: n, ...extra });
  return {
    summary: { timePeriod: { year: 2027, month: 1 }, usageItems: [row('actions_linux', linux), row('actions_macos', macos), row('actions_storage', storage),
      { product: 'Packages', sku: 'packages_storage', grossAmount: 999, discountAmount: 0, netAmount: 999 }] },
    budgets: { budgets: [{ budget_product_sku: 'packages', budget_scope: scope, budget_amount: 1, prevent_further_usage: true },
      { budget_product_sku: sku, budget_scope: scope, budget_amount: budget, prevent_further_usage: prevent }], has_next_page: false },
    usage: { usageItems: [row('actions_macos', macos, { repositoryName: 'alpha' }), row('actions_linux', linux - 15, { repositoryName: 'alpha' }),
      row('actions_linux', 15, { repositoryName: 'beta' }), row('actions_storage', storage, { repositoryName: 'alpha' }),
      { product: 'Packages', sku: 'packages_storage', netAmount: 999, repositoryName: 'gamma' }] },
  };
};
const RATE = (coreLeft = 4000, gqlLeft = 4900) => ({ resources: {
  core: { limit: 5000, remaining: coreLeft, reset: Math.floor(Date.now() / 1000) + 1800 },
  graphql: { limit: 5000, remaining: gqlLeft, reset: Math.floor(Date.now() / 1000) + 1800 },
} });

// These CLI cases assert provider/pane semantics; the separate timeout cases use real clocks.
const run = (w, args, env = {}) => spawnExited(process.execPath, ['--import', COMMAND_CLOCK, TOKENS, ...args], { env: { ...w.env, ...env }, encoding: 'utf8' });

// ── AC1: Codex ──

test('codex: the newest token_count event gives the primary and secondary windows, used percent and reset', (t) => {
  const w = world(t);
  const reset = Math.floor(Date.now() / 1000) + 3 * 3600;
  rollout(w, 'old', [LIMITS({ used_percent: 10, window_minutes: 300, resets_at: reset })], { at: Date.now() - 2 * HOUR });
  rollout(w, 'new', [
    LIMITS({ used_percent: 20, window_minutes: 300, resets_at: reset }),
    LIMITS({ used_percent: 42, window_minutes: 300, resets_at: reset }, { used_percent: 86, window_minutes: 10080, resets_at: reset + 86400 }),
  ]);
  const p = codexLimits({ root: w.codex });
  assert.equal(p.status, 'ok');
  assert.deepEqual(p.windows.map((x) => [x.label, x.pct, x.resets_at]), [['5h', 42, reset * 1000], ['7d', 86, (reset + 86400) * 1000]]);
});

test('codex: rate_limits null, or no rollout at all, is "no data", never an error or 0%', (t) => {
  const w = world(t);
  const none = codexLimits({ root: w.codex });
  assert.equal(none.status, 'nodata');
  assert.deepEqual(none.windows, []);
  rollout(w, 'apikey', [null, null]);
  const nulls = codexLimits({ root: w.codex });
  assert.equal(nulls.status, 'nodata');
  assert.deepEqual(nulls.windows, []);
  assert.equal(judge([nulls], { warn: 80, stop: 95 }).level, 'none', 'no data never reads as a level');
});

test('codex: a window whose reset has passed shows no percentage, not the stale one', (t) => {
  const w = world(t);
  rollout(w, 'stale', [LIMITS({ used_percent: 99, window_minutes: 300, resets_at: Math.floor(Date.now() / 1000) - 60 })]);
  const p = codexLimits({ root: w.codex });
  assert.equal(p.windows[0].pct, null);
  assert.match(p.windows[0].note, /reset/);
});

test('BF-MUW2X8XJZ6GA: a full Codex 7d plan window with 26984.22 credits is warn, not stop', (t) => {
  const w = world(t);
  rollout(w, 'credits', [{
    primary: { used_percent: 100, window_minutes: 10080 },
    credits: { has_credits: true, unlimited: false, balance: '26984.22' },
    rate_limit_reached_type: null,
    spend_control_reached: null,
  }]);
  const p = codexLimits({ root: w.codex });
  assert.deepEqual(p.windows.map(x => [x.label, x.pct]), [['7d', 100]]);
  assert.equal(judge([p]).level, 'warn');
  assert.deepEqual(p.credits, { has_credits: true, unlimited: false, balance: 26984.22 });
  assert.equal(p.rate_limit_reached_type, null);
  assert.equal(p.spend_control_reached, null);
});

test('codex: credit availability and explicit stops come from the newest reading', (t) => {
  const w = world(t);
  const available = { has_credits: true, unlimited: false, balance: '26984.22' };
  for (const [name, extra, level] of [
    ['available', { credits: available }, 'warn'],
    ['unlimited', { credits: { has_credits: true, unlimited: true, balance: null } }, 'warn'],
    ['no credits', { credits: { has_credits: false, unlimited: false, balance: '0' } }, 'stop'],
    ['rate limit reached', { credits: available, rate_limit_reached_type: 'primary' }, 'stop'],
    ['spend control reached', { credits: available, spend_control_reached: { limit: '10' } }, 'stop'],
    ['non-null false spend control', { credits: available, spend_control_reached: false }, 'stop'],
    ['older Codex without credits', {}, 'stop'],
    ['null credits', { credits: null }, 'stop'],
  ]) {
    for (const pct of [94, 95, 100, 105]) {
      rollout(w, 'state', [
        { primary: { used_percent: 100, window_minutes: 10080 }, credits: available },
        { primary: { used_percent: pct, window_minutes: 10080 }, ...extra },
      ]);
      const p = codexLimits({ root: w.codex });
      assert.equal(judge([p]).level, pct < 95 ? 'warn' : level, `${name} at ${pct}%`);
    }
  }
});

test('codex: malformed credit balances are reported as unavailable, never invented amounts', (t) => {
  const w = world(t);
  for (const balance of ['not-a-number', '', ' ', null, {}, true, -1, 'Infinity']) {
    rollout(w, 'bad-balance', [{
      primary: { used_percent: 100, window_minutes: 10080 },
      credits: { has_credits: false, unlimited: false, balance },
    }]);
    const p = codexLimits({ root: w.codex });
    assert.equal(p.credits.balance, null);
    assert.equal(judge([p]).level, 'stop');
    assert.match(plain(renderPane({ providers: [p] })), /credits +balance unavailable/);
  }
});

test('codex: the pane and actual menu row say on credits in amber and retain the window and reading time', (t) => {
  const w = world(t);
  const view = fileURLToPath(new URL('../ops/ops_view.sh', import.meta.url));
  for (const [credits, label] of [
    [{ has_credits: true, unlimited: false, balance: '26984.22' }, /credits +27\.0K left/],
    [{ has_credits: true, unlimited: true, balance: null }, /credits +unlimited/],
  ]) {
    rollout(w, 'display', [{ primary: { used_percent: 100, window_minutes: 10080 }, credits }], { at: Date.now() - HOUR });
    const rowFile = join(w.base, 'tokens.row');
    const r = run(w, ['--pane', '--width=80', '--row-file', rowFile]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(plain(r.stdout), /Codex +on credits · rollout 1h ago/);
    assert.match(plain(r.stdout), /7d +█+ +100%[^\n]*\n +credits/);
    assert.match(plain(r.stdout), label);
    assert.match(r.stdout, /\x1b\[1;38;2;224;175;104m● Codex +on credits/);
    const row = plain(readFileSync(rowFile, 'utf8')).trim();
    assert.equal(row, 'warn codex on credits');
    const menu = spawnExited('sh', [view, 'rows', '0', '0', 'on', '0', '', '', '', '', row], { encoding: 'utf8' });
    assert.equal(menu.status, 0, menu.stderr);
    assert.match(plain(menu.stdout), /TOKENS · codex on credits\n/);
    assert.match(menu.stdout, /\x1b\[1;38;2;224;175;104m📊 {2}TOKENS · codex on credits\x1b\[0m/);
  }
});

test('judge: Codex on credits cannot hide a stopped provider; below a full window it still shows percent', () => {
  const codex = { name: 'codex', credits: { has_credits: true, unlimited: false, balance: 20 }, windows: [{ pct: 100 }] };
  const github = { name: 'github', windows: [{ pct: 96 }] };
  for (const providers of [[codex, github], [github, codex]]) {
    assert.deepEqual(judge(providers), { level: 'stop', provider: 'github', pct: 96 });
  }
  assert.deepEqual(judge([codex]), { level: 'warn', provider: 'codex', pct: 100, on_credits: true });
  assert.deepEqual(judge([{ ...codex, windows: [{ pct: 95 }] }]), { level: 'warn', provider: 'codex', pct: 95 });
  assert.deepEqual(judge([{ ...codex, windows: [{ pct: 79 }] }]), { level: 'ok', provider: 'codex', pct: 79 });
  assert.equal(judge([codex], { warn: 100, stop: 100 }).level, 'warn');
  assert.equal(judge([{ ...codex, windows: [{ pct: null }] }]).level, 'none');
});

// ── AC2: Claude Code transcripts ──

test('claude: usage over 5 hours and 7 days, each message once, synthetic skipped, against the budget or as a raw count', (t) => {
  const w = world(t);
  const now = Date.now();
  write(join(w.projects, '-repo', 's1.jsonl'), jsonl([
    { type: 'user', timestamp: new Date(now - HOUR).toISOString(), message: { role: 'user', content: 'hi' } },
    assistant('msg_a', now - HOUR, 100),
    assistant('msg_a', now - HOUR, 100),                       // the same message, a second content block
    assistant('msg_b', now - 2 * 86400_000, 1000),             // in 7 days, not 5 hours
    assistant('msg_c', now - 9 * 86400_000, 99999),            // older than 7 days
    { ...assistant('msg_s', now - HOUR, 5000), message: { id: 'msg_s', model: '<synthetic>', usage: usage(5000) } },
  ]) + 'a line cut off mid-write {"type":"assist\n');
  // a subagent transcript and a resumed session repeating msg_a
  write(join(w.projects, '-repo', 's1', 'subagents', 'agent-1.jsonl'), jsonl([assistant('msg_d', now - HOUR, 10, { isSidechain: true })]));
  write(join(w.projects, '-repo-wt', 's2.jsonl'), jsonl([assistant('msg_a', now - HOUR, 100)]));
  const raw = claudeUsage({ projects: w.projects, now });
  assert.equal(raw.status, 'ok');
  assert.deepEqual(raw.windows.map((x) => [x.label, x.used, x.pct]), [['5h', 440, null], ['7d', 4440, null]]);
  const budgeted = claudeUsage({ projects: w.projects, now, budgets: { '5h': 880, '7d': 44400 } });
  assert.deepEqual(budgeted.windows.map((x) => [x.label, x.used, x.limit, x.pct]), [['5h', 440, 880, 50], ['7d', 4440, 44400, 10]]);
});

test('claude: kept per-transcript counts give the same totals, and only a transcript that changed is read again', (t) => {
  const w = world(t), now = Date.now(), cacheFile = join(w.cache, 'tokens-usage.json');
  const a = write(join(w.projects, '-repo', 'a.jsonl'), jsonl([assistant('msg_a', now - HOUR, 100), assistant('msg_b', now - 2 * 86400_000, 1000)]));
  const b = write(join(w.projects, '-repo-wt', 'b.jsonl'), jsonl([assistant('msg_a', now - HOUR, 100), assistant('msg_c', now - HOUR, 10)]));
  const whole = new Date(Math.floor(now / 1000) * 1000); utimesSync(a, whole, whole);   // a time utimes can set again exactly
  const used = (o = {}) => claudeUsage({ projects: w.projects, now, cacheFile, ...o }).windows.map(x => x.used);
  const full = claudeUsage({ projects: w.projects, now }).windows.map(x => x.used);
  assert.deepEqual(full, [440, 4440]); assert.ok(!existsSync(cacheFile), 'no cache file is asked for, none is written');
  assert.deepEqual(used(), full); const first = readFileSync(cacheFile, 'utf8');
  assert.deepEqual(Object.keys(JSON.parse(first).files).sort(), [a, b].sort());
  // Unchanged transcripts are not read: with their bytes replaced but size and time kept, the kept counts answer.
  writeFileSync(a, 'x'.repeat(statSync(a).size)); utimesSync(a, whole, whole);
  assert.deepEqual(used(), full); assert.equal(readFileSync(cacheFile, 'utf8'), first, 'nothing changed, nothing rewritten');
  // A transcript that grew is read again, and the totals follow.
  writeFileSync(a, jsonl([assistant('msg_a', now - HOUR, 100), assistant('msg_b', now - 2 * 86400_000, 1000), assistant('msg_e', now - HOUR, 5)]));
  assert.deepEqual(used(), [460, 4460]);
  // A message that leaves the week leaves the totals without a re-read; a removed transcript leaves the cache.
  assert.deepEqual(used({ now: now + 5.5 * 86400_000 }), [0, 460]);
  rmSync(b); assert.deepEqual(used(), [420, 4420]); assert.deepEqual(Object.keys(JSON.parse(readFileSync(cacheFile, 'utf8')).files), [a]);
  // A damaged or foreign cache is a full read, never an error.
  writeFileSync(cacheFile, '{"version":99,"files":{}}'); assert.deepEqual(used(), [420, 4420]);
  writeFileSync(cacheFile, 'not json'); assert.deepEqual(used(), [420, 4420]);
});

test('claude: an old transcript file is not read at all, and no transcripts is no data', (t) => {
  const w = world(t);
  assert.equal(claudeUsage({ projects: w.projects }).status, 'nodata');
  const f = write(join(w.projects, '-repo', 'old.jsonl'), jsonl([assistant('msg_x', Date.now() - HOUR, 7)]));
  touch(f, Date.now() - 8 * 86400_000);   // its mtime says nothing in it can be in the window
  assert.equal(claudeUsage({ projects: w.projects }).status, 'nodata');
});

test('claude plan: the status line\'s rate_limits, when Orbit\'s status line has saved them, are the real plan windows', (t) => {
  const w = world(t);
  const file = join(w.cache, 'claude-rate-limits.json');
  assert.equal(claudePlan({ file }), null, 'nothing saved: no provider');
  const reset = Math.floor(Date.now() / 1000) + 3600;
  write(file, JSON.stringify({ at: Math.floor(Date.now() / 1000), rate_limits: {
    five_hour: { used_percentage: 37.4, resets_at: reset }, seven_day: { used_percentage: 61, resets_at: reset + 86400 },
  } }));
  const p = claudePlan({ file });
  assert.deepEqual(p.windows.map((x) => [x.label, x.pct, x.resets_at]), [['5h', 37.4, reset * 1000], ['7d', 61, (reset + 86400) * 1000]]);
});

test('the status line saves the rate_limits Claude Code gives it, and passes on without them', (t) => {
  const w = world(t);
  if (spawnSync('sh', ['-c', 'command -v jq']).status !== 0) return t.skip('jq is not installed here');
  const sl = fileURLToPath(new URL('../claude/statusline-throttled.sh', import.meta.url));
  const jq = spawnSync('sh', ['-c', 'command -v jq'], { encoding: 'utf8' }).stdout.trim();
  const env = { ...w.env, PATH: `${dirname(jq)}:${w.env.PATH}`, TMPDIR: w.base };
  const input = { session_id: 's1', rate_limits: { five_hour: { used_percentage: 12, resets_at: 1 } } };
  const before = Math.floor(Date.now() / 1000);
  const r = spawnExited('bash', [sl], { input: JSON.stringify(input), env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const saved = JSON.parse(readFileSync(join(w.cache, 'claude-rate-limits.json'), 'utf8'));
  assert.deepEqual(saved.rate_limits, input.rate_limits);
  assert.ok(saved.at >= before && saved.at <= Date.now() / 1000, `saved at ${saved.at}, within the run`);
  rmSync(join(w.cache, 'claude-rate-limits.json'));
  assert.equal(spawnExited('bash', [sl], { input: JSON.stringify({ session_id: 's1' }), env, encoding: 'utf8' }).status, 0);
  assert.ok(!existsSync(join(w.cache, 'claude-rate-limits.json')), 'no rate_limits, nothing saved');
});

// ── AC3: GitHub ──

// Cache semantics use an explicit age and a controlled deadline clock. The shell and
// its output stay real, but host scheduling cannot consume a command's five seconds.
// The separate hung-command test below deliberately keeps real timers.
const NOW_GH = 1_800_000_000_000;   // 2027-01-15 UTC
const ENT = 'octo-ent';
const billingCalls = (base) => [`api ${base}/settings/billing/usage/summary?year=2027&month=1`, `api ${base}/settings/billing/budgets`, `api ${base}/settings/billing/usage?year=2027&month=1`];
const ENT_CALLS = billingCalls(`enterprises/${ENT}`);
const isBilling = (call) => call.includes('settings/billing');

test('github: core and graphql through a minute-long cache; with no billing scope a hint, no billing call and no login', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const gh = fakeGh(w, { rateLimit: RATE(1000, 4900) });
  const cacheFile = join(w.cache, 'tokens-gh.json');
  const p = await githubLimits({ cacheFile, env: w.env, now: NOW_GH, github: {} });
  assert.equal(p.status, 'ok', p.note);
  assert.deepEqual(p.windows.map((x) => [x.label, x.used, x.limit, x.pct, x.source]), [['core', 4000, 5000, 80, 'gh'], ['graphql', 100, 5000, 2, 'gh']]);
  assert.equal(p.note, 'set github.enterprise or github.org in ~/.config/orbit/tokens.json for Actions spend');
  assert.deepEqual(gh.calls(), ['api rate_limit'], 'no gh api user and no billing call');
  assert.ok(!existsSync(join(w.cache, 'tokens-gh-billing.json')));
  for (const age of [0, 59_999]) {
    assert.deepEqual(await githubLimits({ cacheFile, env: w.env, now: NOW_GH + age, github: {} }), p);
    assert.equal(gh.calls().length, 1, 'within 60 seconds the cache answers');
  }
  write(join(w.base, 'rate_limit.json'), JSON.stringify(RATE(500, 4800)));
  const refreshed = await githubLimits({ cacheFile, env: w.env, now: NOW_GH + 60_000, github: {} });
  assert.equal(refreshed.as_of, NOW_GH + 60_000);
  assert.deepEqual(refreshed.windows.map(x => [x.label, x.used]), [['core', 4500], ['graphql', 200]]);
  assert.deepEqual(gh.calls(), ['api rate_limit', 'api rate_limit']);
  const pane = lines(renderPane({ providers: [refreshed] }, { width: 100, now: NOW_GH }));
  assert.equal(pane[1], '  set github.enterprise or github.org in ~/.config/orbit/tokens.json for Actions spend');
  assert.match(renderPane({ providers: [refreshed] }, { width: 100, now: NOW_GH }), /\x1b\[38;2;115;122;162m {2}set github\.enterprise/, 'one dim line');
});

test('BF-MVWZRR37RAYF AC1: an enterprise\'s Actions spend from the summary, budgets and usage, with the breakdowns', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const gh = fakeGh(w, { rateLimit: RATE(), billing: BILLING() });
  const p = await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github: { enterprise: ENT } });
  assert.deepEqual(gh.calls(), ['api rate_limit', ...ENT_CALLS], 'exactly these calls, in this order');
  const win = p.windows.find(x => x.label === 'actions $');
  assert.deepEqual([win.used, win.limit, win.pct, win.resets_at, win.blocked, win.source, win.as_of], [61, 100, 61, Date.UTC(2027, 1, 1), false, 'billing', NOW_GH]);
  assert.deepEqual(p.actions, { gross: 91, discount: 30, net: 61, budget: 100, blocked: false,
    by_repo: [{ repo: 'alpha', gross: 76, net: 46 }, { repo: 'beta', gross: 25, net: 15 }],
    by_sku: [{ sku: 'actions_macos', gross: 50.5, net: 40.5 }, { sku: 'actions_linux', gross: 30.25, net: 20.25 }, { sku: 'actions_storage', gross: 10.25, net: 0.25 }],
    repo_budgets: [] });
  assert.equal(p.note, undefined, 'a good reading has no note');
});

test('BF-MVWZRR37RAYF AC1: a blocked budget needs prevent_further_usage and net at or over the budget', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const read = async (fixture) => {
    const w = world(t);
    fakeGh(w, { rateLimit: RATE(), billing: fixture });
    return githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github: { enterprise: ENT } });
  };
  const over = await read(BILLING({ budget: 6, prevent: true }));
  assert.equal(over.actions.blocked, true);
  assert.equal(over.windows.find(x => x.label === 'actions $').pct, 1017);
  assert.equal((await read(BILLING({ budget: 61, prevent: true }))).actions.blocked, true, 'at the budget');
  assert.equal((await read(BILLING({ budget: 61.01, prevent: true }))).actions.blocked, false, 'just under it');
  assert.equal((await read(BILLING({ budget: 6, prevent: false }))).actions.blocked, false, 'over, but usage may continue');
  const none = await read(BILLING({ sku: 'packages' }));
  assert.deepEqual([none.actions.budget, none.actions.blocked, none.windows.find(x => x.label === 'actions $').pct], [null, false, null], 'another product\'s budget is not this one');
  const elsewhere = await read(BILLING({ budget: 6, prevent: true, scope: 'repository' }));
  assert.deepEqual([elsewhere.actions.budget, elsewhere.actions.blocked], [null, false], 'a budget at another scope is not this one');
  // GitHub's default for an organization: a $0 budget that stops usage. Runs on included minutes bill nothing.
  const free = await read(BILLING({ budget: 0, prevent: true, net: 0 }));
  assert.deepEqual([free.actions.net, free.actions.budget, free.actions.blocked], [0, 0, false], '$0 of a $0 budget is included minutes, not a spent budget');
  assert.equal((await read(BILLING({ budget: 0, prevent: true }))).actions.blocked, true, 'money past a $0 budget is blocked');
});

test('BF-MVWZRR37RAYF: github.org, and github.billing from a machine file that already has it, read the organization', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const github of [{ org: 'acme' }, { billing: 'acme' }]) {
    const w = world(t);
    const gh = fakeGh(w, { rateLimit: RATE(), billing: BILLING({ scope: 'organization' }) });
    const config = loadConfig(write(w.config, JSON.stringify({ github })));
    assert.deepEqual(config.github, { enterprise: null, org: 'acme' });
    const p = await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github: config.github });
    assert.deepEqual(gh.calls(), ['api rate_limit', ...billingCalls('organizations/acme')]);
    assert.equal(p.actions.budget, 100, 'the budget at organization scope');
  }
});

test('an Actions budget on a later page still blocks', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const kind of ['enterprise', 'organization']) {
    for (const count of [1, 2, 3, 20]) {
      const w = world(t), fixture = BILLING({ scope: kind, budget: 6, prevent: true });
      const spent = fixture.budgets.budgets[1], budgetPages = {};
      fixture.budgets = { budgets: count === 1 ? [spent] : [], has_next_page: count > 1 };
      for (let page = 2; page <= count; page++) {
        budgetPages[page] = { budgets: page === count ? [spent] : [], ...(page < count ? { has_next_page: true } : {}) };
      }
      const gh = fakeGh(w, { rateLimit: RATE(), billing: fixture, budgetPages });
      const github = kind === 'enterprise' ? { enterprise: ENT } : { org: 'acme' };
      const p = await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github });
      assert.equal(p.actions.budget, 6, `${kind}, page ${count}`);
      assert.equal(p.actions.blocked, true);
      const calls = billingCalls(billingScope(github).path);
      assert.deepEqual(gh.calls().filter(isBilling), [calls[0], calls[1],
        ...Array.from({ length: count - 1 }, (_, i) => `${calls[1]}?page=${i + 2}`), calls[2]]);
    }
  }
  // Only the boolean true continues pagination.
  for (const has_next_page of [false, undefined, 'true', 1]) {
    const w = world(t), fixture = BILLING();
    fixture.budgets.has_next_page = has_next_page;
    const gh = fakeGh(w, { rateLimit: RATE(), billing: fixture });
    await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github: { enterprise: ENT } });
    assert.deepEqual(gh.calls().filter(isBilling), ENT_CALLS);
  }
});

test('a repository Actions budget on a later page still blocks', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t), github = { org: 'acme' };
  const fixture = BILLING({ scope: 'organization' });
  fixture.budgets.has_next_page = true;
  const row = { budget_product_sku: 'actions', budget_scope: 'repository', budget_entity_name: 'alpha', budget_amount: 6, prevent_further_usage: true };
  const gh = fakeGh(w, { rateLimit: RATE(), billing: fixture, budgetPages: {
    2: { budgets: [row], has_next_page: true },
    3: { budgets: [{ ...row, budget_entity_name: 'beta' }], has_next_page: false },
  } });
  const p = await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github });
  assert.equal(p.actions.blocked, false);
  assert.deepEqual(p.actions.repo_budgets, [
    { repo: 'alpha', net: 46, budget: 6, blocked: true }, { repo: 'beta', net: 15, budget: 6, blocked: true },
  ]);
  assert.equal(repositoryBudget(p.actions, billingScope(github), 'acme/alpha').blocked, true);
  assert.equal(p.windows.find(x => x.label === 'repo budget').blocked, true);
  assert.match(plain(renderPane({ providers: [p] }, { width: 140, now: NOW_GH })), /repo budget[^\n]*alpha[^\n]*usage blocked/);
  const calls = billingCalls('organizations/acme');
  assert.deepEqual(gh.calls().filter(isBilling), [calls[0], calls[1], `${calls[1]}?page=2`, `${calls[1]}?page=3`, calls[2]]);
});

test('a failed later budgets page keeps the last good reading', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const mode of ['exit', 'timeout', 'json', 'list', 'bound']) {
    const w = world(t), github = { enterprise: ENT }, cacheFile = join(w.cache, 'tokens-gh.json');
    const read = (now) => githubLimits({ cacheFile, env: w.env, now, github });
    fakeGh(w, { rateLimit: RATE(), billing: BILLING({ budget: 6, prevent: true }) });
    const good = await read(NOW_GH);
    rmSync(join(w.base, 'gh.log'));
    const fixture = BILLING();
    fixture.budgets = { budgets: [], has_next_page: true };
    const budgetPages = mode === 'bound'
      ? Object.fromEntries(Array.from({ length: 19 }, (_, i) => [i + 2, { budgets: [], has_next_page: true }]))
      : mode === 'json' ? { 2: '' } : mode === 'list' ? { 2: {} } : {};
    const gh = fakeGh(w, { rateLimit: RATE(), billing: fixture, budgetPages,
      billingFail: mode === 'timeout' ? 'timed out after 5000 ms' : 'HTTP 403: Must have admin rights' });
    const why = { exit: /HTTP 403/, timeout: /timed out/, json: /printed no JSON/, list: /no budgets/, bound: /20.page/ }[mode];
    const retained = await read(NOW_GH + 3 * HOUR);
    assert.deepEqual(retained.actions, good.actions, mode);
    assert.match(retained.note, /^Actions spend read 3h ago:/);
    assert.match(retained.note, why);
    assert.equal(retained.windows.find(x => x.label === 'actions $').as_of, NOW_GH);
    const expected = [ENT_CALLS[0], ENT_CALLS[1], ...Array.from({ length: mode === 'bound' ? 19 : 1 }, (_, i) => `${ENT_CALLS[1]}?page=${i + 2}`)];
    assert.deepEqual(gh.calls().filter(isBilling), expected, 'no usage or page 21 after failure');
    await read(NOW_GH + 3 * HOUR + 899_000);
    assert.deepEqual(gh.calls().filter(isBilling), expected, 'failed attempts wait 15 minutes');
    await read(NOW_GH + 3 * HOUR + 900_000);
    assert.deepEqual(gh.calls().filter(isBilling), [...expected, ...expected], 'retry at 15 minutes');
    rmSync(join(w.cache, 'tokens-gh-billing.json'));
    const empty = await read(NOW_GH + 4 * HOUR);
    assert.equal(empty.actions, undefined);
    assert.match(empty.note, /^Actions spend unavailable:/);
    assert.match(empty.note, why);
    const pane = plain(renderPane({ providers: [empty] }, { width: 140, now: NOW_GH + 4 * HOUR }));
    assert.match(pane, /Actions spend unavailable:/);
    assert.doesNotMatch(pane, /no budget set|\$0/);
  }
});

test('BF-MVWZRR37RAYF AC3: loadConfig reads the billing scope, refusing what is not a name, the enterprise first', (t) => {
  const w = world(t);
  const file = join(w.base, 'tokens.json');
  const read = (github) => loadConfig(write(file, JSON.stringify({ github })));
  assert.deepEqual(read({ enterprise: ENT }).github, { enterprise: ENT, org: null });
  assert.deepEqual(read({ org: 'acme', billing: 'other' }).github, { enterprise: null, org: 'acme' }, 'the wider key wins over the older one');
  assert.deepEqual(billingScope(read({ enterprise: ENT, org: 'acme' }).github), { kind: 'enterprise', name: ENT, path: `enterprises/${ENT}` });
  assert.deepEqual(billingScope({ org: 'acme' }), { kind: 'organization', name: 'acme', path: 'organizations/acme' });
  assert.equal(billingScope({}), null);
  const bad = read({ enterprise: '../users/x', org: 'a/b', billing: 'c/d' });
  assert.deepEqual(bad.github, { enterprise: null, org: null });
  assert.equal(bad.errors.length, 3);
  assert.deepEqual(read({ includedMinutes: 50000 }).errors, [], 'a machine file that still names includedMinutes loads');
  assert.deepEqual(loadConfig(write(file, '{}')).github, { enterprise: null, org: null });
});

test('BF-MVWZRR37RAYF AC3: billing has its own cache, read at 15:00 and not at 14:59, apart from the 60-second rate_limit cache', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const gh = fakeGh(w, { rateLimit: RATE(), billing: BILLING() });
  const cacheFile = join(w.cache, 'tokens-gh.json'), github = { enterprise: ENT };
  const at = (offset) => githubLimits({ cacheFile, env: w.env, now: NOW_GH + offset, github });
  await at(0);
  assert.ok(existsSync(join(w.cache, 'tokens-gh-billing.json')));
  assert.equal(gh.calls().filter(isBilling).length, 3);
  write(join(w.base, 'summary.json'), JSON.stringify(BILLING({ net: 80 }).summary));
  const at1459 = await at(14 * 60_000 + 59_000);
  assert.equal(at1459.windows.find(x => x.label === 'actions $').used, 61, 'at 14:59 the billing cache answers');
  assert.deepEqual(gh.calls().filter(c => !isBilling(c)), ['api rate_limit', 'api rate_limit'], 'rate_limit is read on its own minute');
  assert.equal(gh.calls().filter(isBilling).length, 3);
  const at1500 = await at(15 * 60_000);
  assert.equal(at1500.windows.find(x => x.label === 'actions $').used, 80, 'at 15:00 it is read again');
  assert.equal(gh.calls().filter(isBilling).length, 6);
  // A changed scope is read at once, and the other scope's figures are not kept.
  fakeGh(w, { rateLimit: RATE(), billing: BILLING({ scope: 'organization' }) });
  const before = gh.calls().filter(isBilling).length;
  await githubLimits({ cacheFile, env: w.env, now: NOW_GH + 15 * 60_000 + 1, github: { org: 'acme' } });
  assert.equal(gh.calls().filter(isBilling).length, before + 3);
});

test('BF-MVWZRR37RAYF AC3: a failed billing read keeps the last good reading with its age and why; without one it is unavailable, never $0', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const gh = fakeGh(w, { rateLimit: RATE(), billingFail: 'HTTP 403: Must have admin rights' });
  const cacheFile = join(w.cache, 'tokens-gh.json'), github = { enterprise: ENT };
  const first = await githubLimits({ cacheFile, env: w.env, now: NOW_GH, github });
  assert.equal(first.status, 'ok');
  assert.equal(first.note, 'Actions spend unavailable: HTTP 403: Must have admin rights');
  assert.equal(first.actions, undefined);
  assert.deepEqual(first.windows.map(x => x.label), ['core', 'graphql'], 'no window, so never $0');
  assert.doesNotMatch(plain(renderPane({ providers: [first] }, { width: 100, now: NOW_GH })), /\$0/);
  assert.equal(gh.calls().filter(isBilling).length, 1, 'stops at the first refusal');
  await githubLimits({ cacheFile, env: w.env, now: NOW_GH + 60_000, github });
  assert.equal(gh.calls().filter(isBilling).length, 1, 'a refusal waits its 15 minutes too');

  fakeGh(w, { rateLimit: RATE(), billing: BILLING({ budget: 6, prevent: true }) });
  const good = await githubLimits({ cacheFile, env: w.env, now: NOW_GH + 15 * 60_000, github });
  assert.equal(good.actions.blocked, true);
  fakeGh(w, { rateLimit: RATE(), billingFail: 'timed out after 5000 ms' });
  const retained = await githubLimits({ cacheFile, env: w.env, now: NOW_GH + 3 * HOUR, github });
  assert.deepEqual(retained.actions, good.actions, 'the last good reading stays');
  assert.equal(retained.note, 'Actions spend read 2h ago: timed out after 5000 ms');
  assert.equal(retained.windows.find(x => x.label === 'actions $').as_of, NOW_GH + 15 * 60_000);
  // A new month starts a new bill: last month's reading says nothing about it, and the read is due at once.
  const nextMonth = Date.UTC(2027, 1, 1, 0, 1);
  const rolled = await githubLimits({ cacheFile, env: w.env, now: nextMonth, github });
  assert.equal(rolled.actions, undefined);
  assert.equal(rolled.note, 'Actions spend unavailable: timed out after 5000 ms');
});

test('BF-MVWZRR37RAYF AC3: bad JSON or a missing list from a billing call is a failed read', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const [name, text, why] of [['summary.json', 'nope', /printed no JSON/], ['budgets.json', '{}', /no budgets/], ['usage.json', '{}', /no usageItems/], ['summary.json', '{}', /no usageItems/]]) {
    const w = world(t);
    fakeGh(w, { rateLimit: RATE(), billing: BILLING() });
    write(join(w.base, name), text);
    const p = await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github: { enterprise: ENT } });
    assert.match(p.note, /^Actions spend unavailable: /);
    assert.match(p.note, why);
  }
});

test('BF-MVWZRR37RAYF AC3: a blocked budget still shows when rate_limit cannot be read', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  fakeGh(w, { rateLimit: RATE(), billing: BILLING({ budget: 6, prevent: true }) });
  write(join(w.cache, 'tokens-gh.json'), JSON.stringify({ at: NOW_GH, rate_limit: null, error: 'HTTP 502' }));
  const p = await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: NOW_GH, github: { enterprise: ENT } });
  assert.equal(p.status, 'ok');
  assert.equal(p.note, 'HTTP 502');
  assert.deepEqual(p.windows.map(x => x.label), ['allowance', 'actions $']);
  assert.equal(judge([p]).level, 'stop');
});

test('BF-MV82D6415KS5: delayed gh still supplies headroom through the cache', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const gh = fakeGh(w, { delay: true, rateLimit: RATE(1000, 4900) });
  const cacheFile = join(w.cache, 'tokens-gh.json');
  const p = await githubLimits({ cacheFile, env: w.env, now: NOW_GH });
  assert.equal(p.status, 'ok', p.note);
  assert.deepEqual(p.windows.map(x => [x.label, x.used, x.limit, x.pct]), [['core', 4000, 5000, 80], ['graphql', 100, 5000, 2]]);
  assert.deepEqual(gh.calls(), ['api rate_limit']);
  const cached = await githubLimits({ cacheFile, env: w.env, now: NOW_GH + 59_999 });
  assert.deepEqual(cached, p);
  assert.equal(gh.calls().length, 1, 'delayed commands do not change the controlled cache age');
});

test('github: a hung command hits the real default deadline and caches the failure', async (t) => {
  const w = world(t);
  fakeGh(w, { hang: true });
  const cacheFile = join(w.cache, 'tokens-gh.json');
  const now = 1_800_000_000_000;
  const p = await githubLimits({ cacheFile, env: w.env, now });
  assert.equal(p.status, 'unavailable');
  assert.equal(p.note, 'timed out after 5000 ms');
  assert.deepEqual(p.windows, []);
  const cached = JSON.parse(readFileSync(cacheFile, 'utf8'));
  assert.equal(cached.at, now);
  assert.equal(cached.rate_limit, null);
  // A working replacement cannot hide the cached error before the TTL expires.
  fakeGh(w, { rateLimit: RATE() });
  assert.deepEqual(await githubLimits({ cacheFile, env: w.env, now: now + 59_999 }), p);
});

test('github: no gh, no auth or a failed call is unavailable in the pane, and the row still renders', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const missing = await githubLimits({ cacheFile: join(w.cache, 'a.json'), env: { ...w.env, PATH: w.bin } });
  assert.equal(missing.status, 'unavailable');
  assert.match(missing.note, /gh/);
  fakeGh(w, { delay: true, fail: 'You are not logged into any GitHub hosts. To log in, run: gh auth login' });
  const noauth = await githubLimits({ cacheFile: join(w.cache, 'b.json'), env: w.env });
  assert.equal(noauth.status, 'unavailable');
  assert.match(noauth.note, /not logged in/);
  rollout(w, 'x', [LIMITS({ used_percent: 50, window_minutes: 300, resets_at: Math.floor(Date.now() / 1000) + 600 })]);
  const row = join(w.base, 'row');
  const r = run(w, ['--pane', '--width=80', '--row-file', row]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /GitHub[^\n]*unavailable/);
  assert.match(plain(r.stdout), /not logged in/);
  assert.equal(readFileSync(row, 'utf8').trim(), 'ok codex 50');
});

// ── T-MW3D1HUOOO2T: the allowance, the gross split, the run-out estimate, repository budgets ──

const NOV = Date.UTC(2026, 10, 1), AT_43 = NOV + 4.3 * 86_400_000, AT_6 = NOV + 6 * 86_400_000, EARLY = NOV + 0.9 * 86_400_000;
// The reported month: gross 268.88, discount 269.29, net 0 against a $200 budget, every repository inside the allowance.
const COVERED = ({ budgets = [{ budget_product_sku: 'actions', budget_scope: 'organization', budget_entity_name: 'acme', budget_amount: 200, prevent_further_usage: true }] } = {}) => {
  const row = (sku, gross, discount, net, extra = {}) => ({ product: 'Actions', sku, grossAmount: gross, discountAmount: discount, netAmount: net, ...extra });
  return {
    summary: { usageItems: [row('actions_macos', 148.64, 148.64, 0), row('actions_linux', 120.23, 120.64, 0), row('actions_storage', 0.01, 0.01, 0)] },
    budgets: { budgets, has_next_page: false },
    usage: { usageItems: [row('Actions macOS', 148.64, 148.64, 0, { repositoryName: 'alpha' }), row('Actions Linux', 100, 100, 0, { repositoryName: 'alpha' }),
      row('Actions Linux', 20.23, 20.64, 0, { repositoryName: 'beta' })] },
  };
};
// Past the allowance: discount 300, net 64 split across two repositories as GitHub reports it.
const PAST = ({ budgets = [], widgets = 50 } = {}) => {
  const row = (sku, gross, discount, net, extra = {}) => ({ product: 'Actions', sku, grossAmount: gross, discountAmount: discount, netAmount: net, ...extra });
  return {
    summary: { usageItems: [row('actions_macos', 198, 154, 44), row('actions_linux', 166, 146, 20)] },
    budgets: { budgets, has_next_page: false },
    usage: { usageItems: [row('Actions macOS', 198, 154, widgets, { repositoryName: 'widgets', organizationName: 'acme' }),
      row('Actions Linux', 166, 146, 64 - widgets, { repositoryName: 'gears', organizationName: 'acme' })] },
  };
};
const readCovered = async (t, { github = { org: 'acme', includedUsd: 300 }, now = AT_43, billing = COVERED(), billingFail = null } = {}) => {
  const w = world(t);
  fakeGh(w, { rateLimit: RATE(), billing: billingFail ? null : billing, billingFail });
  return { w, p: await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now, github }) };
};
const paneOf = (p, now = AT_43, width = 140) => plain(renderPane({ providers: [p], warn: 80, stop: 95 }, { width, now }));
const budgetRow = (over = {}) => ({ budget_product_sku: 'actions', budget_scope: 'repository', budget_entity_name: 'widgets', budget_amount: 50, prevent_further_usage: true, ...over });

test('actions allowance: with github.includedUsd the reported month reads about 90% at warn, not 0%', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { p } = await readCovered(t);
  const win = p.windows.find(x => x.label === 'allowance');
  assert.deepEqual([win.used, win.limit, win.pct, win.blocked], [269.29, 300, 90, undefined]);
  assert.deepEqual(judge([p], { warn: 80, stop: 95 }), { level: 'warn', provider: 'github', pct: 90 });
  const pane = paneOf(p);
  assert.match(pane, /● GitHub {2}90%/);
  assert.match(pane, /allowance +█+░* +90% {2}\$269\.29 of \$300/);
  assert.match(pane, /actions \$ +░+ +0% {2}\$0 of \$200/, 'net against the budget stays as it was');
  assert.equal(p.actions.blocked, false, 'the allowance warns and never blocks');
  assert.equal(headroomSnapshot({ providers: [p], warn: 80, stop: 95 }, AT_43).providers[0].level, 'warn');
});

test('actions allowance: with the key unset the pane states the dollars covered, no percentage, never nothing used', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { p } = await readCovered(t, { github: { org: 'acme' } });
  const win = p.windows.find(x => x.label === 'allowance');
  assert.deepEqual([win.used, win.limit, win.pct], [269.29, null, null]);
  const pane = paneOf(p);
  assert.match(pane, /allowance +\$269\.29 covered/);
  assert.doesNotMatch(pane, /allowance[^\n]*\d%/);
  assert.notEqual(judge([{ ...p, windows: [win] }]).level, 'warn', 'no size, no level');
});

test('actions allowance: spent, it stays a warning (paid usage starts, nothing stops), and an unusable key is named', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { p } = await readCovered(t, { billing: PAST() });
  assert.deepEqual([p.windows.find(x => x.label === 'allowance').pct, judge([p]).level, judge([p]).pct], [100, 'warn', 100]);
  const { p: failed } = await readCovered(t, { billingFail: 'HTTP 403: Must have admin rights' });
  assert.equal(failed.windows.find(x => x.label === 'allowance'), undefined, 'a failed read says nothing about the allowance');
  const w = world(t);
  const read = (github) => loadConfig(write(join(w.base, 'tokens.json'), JSON.stringify({ github })));
  assert.equal(read({ org: 'acme', includedUsd: 300 }).github.includedUsd, 300);
  assert.deepEqual(read({ org: 'acme' }).github, { enterprise: null, org: 'acme' }, 'unset, there is no key');
  for (const bad of [0, -1, '300']) {
    const c = read({ org: 'acme', includedUsd: bad });
    assert.equal(c.github.includedUsd, undefined);
    assert.match(c.errors.join(), /github\.includedUsd must be a positive number/);
  }
});

test('actions gross split: with net 0 everywhere the pane still shows which repository and runner used the allowance', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { p } = await readCovered(t);
  assert.deepEqual(p.actions.by_repo, [{ repo: 'alpha', gross: 248.64, net: 0 }, { repo: 'beta', gross: 20.23, net: 0 }]);
  assert.deepEqual(p.actions.by_sku, [{ sku: 'actions_macos', gross: 148.64, net: 0 }, { sku: 'actions_linux', gross: 120.23, net: 0 }, { sku: 'actions_storage', gross: 0.01, net: 0 }]);
  const pane = paneOf(p);
  assert.match(pane, /top: alpha \$248\.64 · beta \$20\.23\n/);
  assert.match(pane, /runners: macOS \$148\.64 · Linux \$120\.23\n/);
  // Paid usage shows beside what was used, ranked by what was used.
  const { p: past } = await readCovered(t, { billing: PAST({ widgets: 14 }) });
  const paid = paneOf(past);
  assert.match(paid, /top: widgets \$198 \(\$14 net\) · gears \$166 \(\$50 net\)/);
  assert.match(paid, /runners: macOS \$198 \(\$44 net\) · Linux \$166 \(\$20 net\)/);
  // With no budget there is no bar, and the split stays.
  const { p: open } = await readCovered(t, { billing: COVERED({ budgets: [] }) });
  assert.match(paneOf(open), /top: alpha \$248\.64/);
  // A reading cached by the previous version has net alone: it renders until the next read replaces it.
  const old = { ...p, actions: { ...p.actions, by_repo: [{ repo: 'alpha', net: 5 }], by_sku: [{ sku: 'actions_linux', net: 5 }] } };
  assert.match(paneOf(old), /top: alpha \$5\n[^]*runners: Linux \$5\n/);
});

test('actions run-out estimate: from gross per elapsed day, none under a day, none on a failed read', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { p } = await readCovered(t);
  assert.match(paneOf(p), /pace: allowance ends Nov 5 · budget ends Nov [89]\n/);
  const { p: early } = await readCovered(t, { now: EARLY });
  assert.doesNotMatch(paneOf(early, EARLY), /pace:/);
  assert.equal(early.run_out, undefined);
  const { p: failed } = await readCovered(t, { billingFail: 'HTTP 403: Must have admin rights' });
  assert.doesNotMatch(paneOf(failed), /pace:/);
  // A failed read that keeps the last good reading shows the reading and no estimate.
  const { w } = await readCovered(t);
  fakeGh(w, { rateLimit: RATE(), billingFail: 'timed out after 5000 ms' });
  const later = AT_43 + 15 * 60_000;
  const retained = await githubLimits({ cacheFile: join(w.cache, 'tokens-gh.json'), env: w.env, now: later, github: { org: 'acme', includedUsd: 300 } });
  assert.ok(retained.actions, 'the reading stays');
  assert.equal(retained.run_out, undefined);
  assert.doesNotMatch(paneOf(retained, later), /pace:/);
  // The other ends: a slow month lasts, a spent allowance has ended, and without the key only spent usage knows the size.
  const slowBilling = COVERED(); for (const r of slowBilling.summary.usageItems) r.grossAmount /= 10;
  const { p: slow } = await readCovered(t, { billing: slowBilling });
  assert.match(paneOf(slow), /pace: allowance lasts the month · budget lasts the month/);
  const budgets = [{ budget_product_sku: 'actions', budget_scope: 'organization', budget_amount: 200, prevent_further_usage: true }];
  const { p: spent } = await readCovered(t, { billing: PAST({ budgets }), now: AT_6 });
  assert.match(paneOf(spent, AT_6), /pace: allowance ended Nov 5 · budget ends Nov 9/);
  const { p: unsetCovered } = await readCovered(t, { github: { org: 'acme' } });
  assert.doesNotMatch(paneOf(unsetCovered), /pace:/, 'nothing says how large the allowance is');
  const { p: unsetSpent } = await readCovered(t, { github: { org: 'acme' }, billing: PAST({ budgets }), now: AT_6 });
  assert.match(paneOf(unsetSpent, AT_6), /pace: allowance ended Nov 5 · budget ends Nov 9/);
});

test('actions repository budget: read as well as the organization\'s, and the pane says that repository is blocked', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const org = { budget_product_sku: 'actions', budget_scope: 'organization', budget_entity_name: 'acme', budget_amount: 500, prevent_further_usage: false };
  const { p } = await readCovered(t, { billing: PAST({ budgets: [org, budgetRow()] }) });
  assert.equal(p.actions.blocked, false, 'the organization budget stops nothing');
  assert.deepEqual(p.actions.repo_budgets, [{ repo: 'widgets', net: 50, budget: 50, blocked: true }]);
  const win = p.windows.find(x => x.label === 'repo budget');
  assert.deepEqual([win.used, win.limit, win.pct, win.blocked, win.spend], [50, 50, 100, true, 'widgets $50 of $50']);
  assert.match(paneOf(p), /repo budget +█+ +100% {2}widgets \$50 of \$50 {2}usage blocked/);
  assert.equal(judge([p]).level, 'stop');
  // GitHub names the entity by its bare name or as owner/repo (docs: "The repository name, or owner/repo").
  const { p: owned } = await readCovered(t, { billing: PAST({ budgets: [org, budgetRow({ budget_entity_name: 'acme/widgets' })] }) });
  assert.deepEqual(owned.actions.repo_budgets, [{ repo: 'acme/widgets', net: 50, budget: 50, blocked: true }]);
  // Under the amount, usage not stopped, nothing billed to a $0 budget, another product's or an unnamed row: no block.
  const blockedWith = async (row, widgets) => (await readCovered(t, { billing: PAST({ budgets: [org, row], widgets }) })).p.actions.repo_budgets.map(b => b.blocked);
  assert.deepEqual(await blockedWith(budgetRow(), 49), [false]);
  assert.deepEqual(await blockedWith(budgetRow({ prevent_further_usage: false }), 50), [false]);
  assert.deepEqual(await blockedWith(budgetRow({ budget_amount: 0 }), 0), [false]);
  assert.deepEqual(await blockedWith(budgetRow({ budget_product_sku: 'packages' }), 50), []);
  assert.deepEqual(await blockedWith(budgetRow({ budget_entity_name: '' }), 50), []);
  // An organization budget with no row for a repository reads as it did.
  const { p: plainOrg } = await readCovered(t, { billing: PAST({ budgets: [org] }) });
  assert.deepEqual(plainOrg.actions.repo_budgets, []);
  assert.equal(plainOrg.windows.find(x => x.label === 'repo budget'), undefined);
  assert.equal(judge([plainOrg]).level, 'warn', 'the spent allowance alone');
});

// ── AC4: pluggable providers and the machine file ──

test('config: the machine file sets budgets and thresholds, defaulting to 80 and 95; ORBIT_TOKENS_CONFIG points elsewhere', (t) => {
  const w = world(t);
  assert.deepEqual(loadConfig(join(w.base, 'missing.json')), { warn: 80, stop: 95, planFetchMinutes: 15, budgets: {}, providers: [], github: { enterprise: null, org: null }, errors: [] });
  const f = write(join(w.base, 'tokens.json'), JSON.stringify({ warn: 70, stop: 90, budgets: { claude: { '5h': 1000 } }, providers: [{ name: 'x', command: 'true' }] }));
  const c = loadConfig(f);
  assert.equal(c.warn, 70); assert.equal(c.stop, 90);
  assert.deepEqual(c.budgets, { claude: { '5h': 1000 } });
  assert.equal(c.providers.length, 1);
  const bad = loadConfig(write(join(w.base, 'bad.json'), '{ nope'));
  assert.equal(bad.warn, 80);
  assert.match(bad.errors[0], /bad\.json/);
});

// BF-MX3WI4TYVTEF: the machine file's accounts key fed the DeepSeek and Beam rows (and once TypeSafe's); it is retired.
test('config: the retired accounts key is accepted and ignored, so a machine file written for an earlier release loads clean', async (t) => {
  const w = world(t);
  const legacy = { warn: 70, accounts: { deepseek: { budget_usd: 20 }, typesafe: { usd: 10, resets_day: 15 }, reflection: { tokens: 2000000 } } };
  const good = loadConfig(write(join(w.base, 'accounts.json'), JSON.stringify(legacy)));
  assert.deepEqual(good.errors, []);
  assert.equal(good.warn, 70);
  assert.equal(Object.hasOwn(good, 'accounts'), false);
  // Even entries the old validation refused load clean: nothing reads them.
  for (const accounts of [{ deepseek: { budget_usd: 0 }, openai: { usd: 5 } }, [], 'x']) assert.deepEqual(loadConfig(write(join(w.base, 'old.json'), JSON.stringify({ accounts }))).errors, []);
  // Through the pane: no error line, and no DeepSeek or Beam row, with a key still in the environment.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  fakeGh(w, { rateLimit: RATE() });
  write(w.config, JSON.stringify({ ...legacy, planFetchMinutes: 0 }));
  const data = await build({ env: { ...w.env, DEEPSEEK_API_KEY: 'fixture-private-key' }, now: Date.now() });
  assert.deepEqual(data.errors, []);
  assert.deepEqual(data.providers.filter(p => ['deepseek', 'beam'].includes(p.name)), []);
  const pane = plain(renderPane(data, { width: 100 }));
  assert.doesNotMatch(pane, /DeepSeek|Beam|accounts/);
});

test('at limit: the Router falls back to subscriptions, Antigravity to its other models', () => {
  assert.deepEqual(atLimit({ name: 'router' }), { outcome: 'falls-back', text: 'then subscriptions' });
  assert.deepEqual(atLimit({ name: 'antigravity' }), { outcome: 'falls-back', text: 'then other models' });
  for (const name of ['deepseek', 'beam']) assert.deepEqual(atLimit({ name }), { outcome: 'unknown', text: '' }, `${name} is no router provider`);
});

test('BF-MV87G0PX1TNK: a delayed command still supplies its windows', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const command = write(join(w.bin, 'delayed.sh'), `${OUTLASTS_DEADLINE}\necho '{"windows":[{"label":"month","pct":75}]}'\n`);
  const p = await commandProvider({ name: 'delayed', command: `sh '${command}'` }, { env: w.env });
  assert.equal(p.status, 'ok', p.note);
  assert.deepEqual(p.windows.map(x => [x.label, x.pct]), [['month', 75]]);
});

test('providers: delayed commands print windows, report failures and reject bad JSON while the others still render', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  const good = write(join(w.bin, 'good.sh'), `#!/bin/sh\n${OUTLASTS_DEADLINE}\necho '{"name":"openrouter","windows":[{"label":"month","used":30,"limit":40,"resets_at":"2099-01-01T00:00:00Z"},{"label":"day","used":5},{"label":"pct","used":0,"pct":12}]}'\n`);
  chmodSync(good, 0o755);
  const cfg = write(w.config, JSON.stringify({
    budgets: { openrouter: { day: 10 } },
    providers: [
      { name: 'openrouter', command: good },
      { name: 'failing', command: `${OUTLASTS_DEADLINE}; echo boom >&2; exit 3` },
      { name: 'exit-only', command: `${OUTLASTS_DEADLINE}; exit 3` },
      { name: 'garbled', command: `${OUTLASTS_DEADLINE}; echo not-json` },
    ],
  }));
  const now = Date.now();
  const p = await commandProvider(loadConfig(cfg).providers[0], { budgets: loadConfig(cfg).budgets, env: w.env, now });
  assert.equal(p.status, 'ok');
  assert.deepEqual(p.windows.map((x) => [x.label, x.pct]), [['month', 75], ['day', 50], ['pct', 12]], 'its own pct, else used against its limit, else against the machine file\'s budget');
  assert.equal(p.windows[0].resets_at, Date.parse('2099-01-01T00:00:00Z'));
  const all = await build({ env: w.env, now });
  const by = Object.fromEntries(all.providers.map((x) => [x.name, x]));
  assert.deepEqual(by.openrouter, p);
  for (const name of ['failing', 'exit-only', 'garbled']) {
    assert.equal(by[name].status, 'broken', name);
    assert.deepEqual(by[name].windows, []);
  }
  assert.equal(by.failing.note, 'boom');
  assert.equal(by['exit-only'].note, 'exit 3');
  assert.equal(by.garbled.note, 'printed no JSON');
  assert.deepEqual(all.row, { level: 'ok', provider: 'openrouter', pct: 75 });
  const pane = plain(renderPane(all, { width: 80 }));
  for (const name of ['openrouter', 'failing', 'exit-only', 'garbled']) assert.match(pane, new RegExp(name));
  assert.match(pane, /broken/);
});

test('providers: a real command deadline kills the ready shell and its descendant', async (t) => {
  const w = world(t);
  const leaderFile = join(w.base, 'leader.pid'), childFile = join(w.base, 'child.pid');
  // Each shell publishes its pid by rename, so a reader never sees a prefix of it as another process's pid.
  const announce = file => `echo $$ > '${file}.next' && mv '${file}.next' '${file}'`;
  const childScript = write(join(w.bin, 'child.sh'), `${announce(childFile)}\nexec sleep 60\n`);
  // Hold scheduling, not the timeout callback: start the real requested timer only
  // after both processes exist, so startup contention cannot vacuously prove cleanup.
  let arm;
  const schedule = t.mock.method(globalThis, 'setTimeout', (callback, ms) => {
    arm = () => setTimeout(callback, ms);
  });
  const pending = commandProvider({ name: 'slow', command: `${announce(leaderFile)}; sh '${childScript}' & wait`, timeout_ms: 200 }, { env: w.env });
  schedule.mock.restore();
  const running = pid => !exited(pid); // a zombie has terminated, even before reaping
  const readPid = file => {
    const pid = readParsed(file, Number);
    return Number.isSafeInteger(pid) && pid > 1 ? pid : null;
  };
  const waitFor = async (predicate, message) => {
    const until = performance.now() + 10_000;
    while (!predicate() && performance.now() < until) await sleep(20);
    assert.ok(predicate(), message);
  };
  let deadline;
  try {
    await waitFor(() => readPid(leaderFile) && readPid(childFile), 'both processes acknowledged startup');
    const leader = readPid(leaderFile), child = readPid(childFile);
    assert.ok(running(leader) && running(child), 'shell and descendant are alive before the deadline');
    deadline = arm();
    const p = await pending;
    assert.equal(p.status, 'broken');
    assert.equal(p.note, 'timed out after 200 ms');
    assert.deepEqual(p.windows, []);
    const pane = plain(renderPane({ providers: [p] }, { width: 80 }));
    assert.match(pane, /slow +broken/);
    assert.match(pane, /timed out after 200 ms/);
    await waitFor(() => !running(leader) && !running(child), 'deadline terminates the shell and descendant');
  } finally {
    // Even missing startup acknowledgements must release the held production timer.
    if (!deadline && arm) { deadline = arm(); await pending; }
    clearTimeout(deadline);
    // Failure must not leave the deliberately hung fixture behind.
    const leader = readPid(leaderFile);
    if (leader) {
      try { process.kill(-leader, 'SIGKILL'); } catch { /* already gone */ }
    }
  }
});

// ── AC5 (the row it writes) and the pane ──

test('judge: the worst provider and its level against the warn and stop thresholds', () => {
  const p = (name, ...pcts) => ({ name, status: 'ok', windows: pcts.map((pct, i) => ({ label: `w${i}`, pct })) });
  const th = { warn: 80, stop: 95 };
  assert.deepEqual(judge([p('a', 10, 40), p('b', 79)], th), { level: 'ok', provider: 'b', pct: 79 });
  assert.deepEqual(judge([p('a', 80), p('b', 20)], th), { level: 'warn', provider: 'a', pct: 80 });
  assert.deepEqual(judge([p('a', 96), p('b', 99.6)], th), { level: 'stop', provider: 'b', pct: 100 });
  assert.deepEqual(judge([p('a', null)], th), { level: 'none', provider: null, pct: null });
});

test('the pane lists every provider\'s windows with used %, budget and reset; --row-file writes "<level> <provider> <pct>"', (t) => {
  const w = world(t);
  const reset = Math.floor(Date.now() / 1000) + 2 * 3600;
  rollout(w, 'x', [LIMITS({ used_percent: 91, window_minutes: 300, resets_at: reset }, { used_percent: 30, window_minutes: 10080, resets_at: reset + 86400 })]);
  write(join(w.projects, '-repo', 's.jsonl'), jsonl([assistant('m1', Date.now() - HOUR, 250)]));
  write(w.config, JSON.stringify({ budgets: { claude: { '5h': 10000, '7d': 100000 } } }));
  write(join(w.cache, 'tokens-gh.json'), JSON.stringify({ at: Date.now(), rate_limit: RATE(4500, 5000), login: null, actions: null, error: null }));
  const row = join(w.base, 'row');
  const r = run(w, ['--pane', '--width=72', '--row-file', row]);
  assert.equal(r.status, 0, r.stderr);
  const pane = plain(r.stdout);
  assert.match(pane, /Codex/);
  assert.match(pane, /5h +[█░]+ +91%/);
  assert.match(pane, /7d +[█░]+ +30%/);
  assert.match(pane, /resets /);
  assert.match(pane, /Claude Code[^\n]*\n[^\n]*5h +[█░]+ +10% +1\.0K of 10\.0K tokens/);
  assert.match(pane, /GitHub[^\n]*\n[^\n]*\n[^\n]*API\/hr +[█░]+ +10% +resets /);
  assert.ok(pane.split('\n').every((l) => [...l].length <= 72), 'no line wider than the pane');
  assert.equal(readFileSync(row, 'utf8'), 'warn codex 91\n');
  const stop = run(w, ['--row-file', row], { ORBIT_TOKENS_CONFIG: write(join(w.base, 'strict.json'), JSON.stringify({ warn: 50, stop: 90 })) });
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(readFileSync(row, 'utf8'), 'stop codex 91\n');
});

test('with nothing to read anywhere the row is "none" and the pane says where each source would be', (t) => {
  const w = world(t);
  const row = join(w.base, 'row');
  const r = run(w, ['--pane', '--width=80', '--row-file', row], { PATH: w.bin });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(row, 'utf8'), 'none\n');
  assert.match(plain(r.stdout), /Codex[^\n]*no data/);
  assert.match(plain(r.stdout), /Claude Code[^\n]*no data/);
});

test('renderPane fits any width and colours a provider by its level', () => {
  const data = { warn: 80, stop: 95, providers: [
    { name: 'codex', title: 'Codex', status: 'ok', windows: [{ label: '5h', pct: 97, resets_at: Date.now() + HOUR }] },
    { name: 'github', title: 'GitHub', status: 'ok', windows: [{ label: 'core', pct: 85, used: 4250, limit: 5000 }] },
  ] };
  const pane = renderPane(data, { width: 30 });
  assert.ok(plain(pane).split('\n').every((l) => [...l].length <= 30), plain(pane));
  assert.match(pane, /\x1b\[1;38;2;255;158;100m[^\n]*Codex/, 'stop: amber');
  assert.match(pane, /\x1b\[1;38;2;224;175;104m[^\n]*GitHub/, 'warn: yellow');
});

// ── AC6: fast enough to leave the menu as quick as it was ──

test('building the pane from local files (gh cached) over a week of transcripts takes under 500 ms', async (t) => {
  const w = world(t);
  const now = Date.now();
  const filler = 'x'.repeat(4000);   // tool results and prompts: the bulk of a real transcript
  for (let day = 0; day < 7; day += 1) {
    for (let s = 0; s < 4; s += 1) {
      const rows = [];
      for (let i = 0; i < 150; i += 1) {
        const at = now - day * 86400_000 - i * 60_000;
        rows.push({ type: 'user', timestamp: new Date(at).toISOString(), message: { role: 'user', content: [{ type: 'tool_result', content: filler }] } });
        rows.push(assistant(`m${day}-${s}-${i}`, at, 50), assistant(`m${day}-${s}-${i}`, at, 50));
      }
      write(join(w.projects, `-repo-${s}`, `d${day}.jsonl`), jsonl(rows));
    }
  }
  for (let i = 0; i < 30; i += 1) rollout(w, `r${i}`, [LIMITS({ used_percent: i, window_minutes: 300, resets_at: Math.floor(now / 1000) + 600 })], { at: now - i * HOUR });
  write(join(w.cache, 'tokens-gh.json'), JSON.stringify({ at: now, rate_limit: RATE(), login: 'octo', actions: null, error: null }));
  await build({ env: w.env, now });   // warm the module's own code paths once, as a second menu open would
  const t0 = performance.now();
  const data = await build({ env: w.env, now });
  renderPane(data, { width: 80 });
  const ms = performance.now() - t0;
  // CI measures the budget separately, without concurrent suite processes competing for the runner.
  t.diagnostic(`token pane: ${ms.toFixed(0)} ms`);
  if (process.env.ORBIT_PERF_CHECK === '1') assert.ok(ms < 500, `${ms.toFixed(0)} ms`);
  assert.equal(data.providers.find((p) => p.name === 'claude').windows[1].used, 7 * 4 * 150 * 200);
});

test('R17: delayed provider output is bounded', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  // Finite oversized output also fails the assertion if the size guard is removed.
  const output = write(join(w.base, 'large.txt'), 'x'.repeat(4 * 1024 * 1024 + 1));
  const command = write(join(w.bin, 'large.sh'), `${OUTLASTS_DEADLINE}\ncat '${output}'\n`);
  const p = await commandProvider({ name: 'large', command: `sh '${command}'` }, { env: w.env });
  assert.equal(p.status, 'broken');
  assert.equal(p.note, 'provider output exceeds 4 MiB');
  assert.deepEqual(p.windows, []);
});

test('R17: malformed token counts never become displayed totals', t => {
  const w = world(t), now = Date.now();
  write(join(w.projects, 'repo', 'usage.jsonl'), jsonl([
    assistant('bad-string', now, '123'), assistant('bad-negative', now, -3), assistant('good', now, 10),
  ]));
  assert.deepEqual(claudeUsage({ projects: w.projects, now }).windows.map(w => w.used), [40, 40]);
});

// ── EN-MUW2X90TLNW4: a preview read in a second ──
// A header per provider (level mark, title, state), a bar per window sized to the width, the legend at the foot,
// a stale reading's age on its header, and the description only in the full-screen view.

const MIN = 60_000, DAY_MS = 24 * HOUR;
const NOW = Date.UTC(2026, 9, 6, 12, 0);
const FIXTURE = () => ({
  config: '~/.config/orbit/tokens.json', warn: 80, stop: 95, errors: [], providers: [
    { name: 'claude-plan', title: 'Claude Code plan', status: 'ok', as_of: NOW - MIN, windows: [
      { label: '5h', pct: 50, resets_at: NOW + 2 * HOUR },
      { label: '7d', pct: 0, resets_at: NOW + 3 * DAY_MS },
    ] },
    { name: 'claude', title: 'Claude Code', unit: 'tokens', status: 'ok', windows: [
      { label: '5h', used: 1_234_567, limit: null, pct: null },
      { label: '7d', used: 40_100_000, limit: null, pct: null },
    ] },
    { name: 'codex', title: 'Codex', status: 'ok', as_of: NOW - 3 * HOUR, windows: [{ label: '5h', pct: 100, resets_at: NOW + HOUR }],
      credits: { has_credits: true, unlimited: false, balance: 26984.22 }, rate_limit_reached_type: null, spend_control_reached: null },
    { name: 'github', title: 'GitHub', status: 'ok', as_of: NOW, windows: [
      { label: 'core', used: 4250, limit: 5000, pct: 85, resets_at: NOW + HOUR },
      { label: 'graphql', used: 4900, limit: 5000, pct: 98 },
    ] },
    { name: 'spare', title: 'Spare', status: 'nodata', note: 'no session this week', windows: [] },
  ],
});
const lines = (s) => plain(s).replace(/\n$/, '').split('\n');
/** The bar on a window line: its filled and empty cells. */
const barOf = (line) => { const m = plain(line).match(/(█*)(░*) +\d+%/u) ?? ['', '', '']; return { full: m[1].length, empty: m[2].length, width: m[1].length + m[2].length }; };
const lineFor = (pane, title, label) => {
  const ls = lines(pane), h = ls.findIndex((l) => new RegExp(`^. ${title}(  |$)`).test(l));
  assert.ok(h >= 0, `a header for ${title}:\n${ls.join('\n')}`);
  const end = ls.findIndex((l, i) => i > h && l === '');
  const hit = ls.slice(h + 1, end < 0 ? undefined : end).find((l) => new RegExp(`^  ${label} `).test(l));
  return hit ?? assert.fail(`${title} has a ${label} line:\n${ls.join('\n')}`);
};

test('preview: each provider is a header (mark, title, state) then a line per window, a blank line between providers', () => {
  for (const width of [50, 80, 120]) {
    const ls = lines(renderPane(FIXTURE(), { width, now: NOW }));
    const headers = ls.filter((l) => /^[●○✗] /.test(l));
    assert.deepEqual(headers.map((l) => l.replace(/ · read .*$/, '')), [
      '● Claude Code plan  50%', '○ Claude Code  no budget set', '● Codex  on credits', '● GitHub  98%', '○ Spare  no data',
    ], `width ${width}`);
    // each header but the first follows a blank line, and the window lines follow their header in order
    for (const h of headers.slice(1)) assert.equal(ls[ls.indexOf(h) - 1], '', `a blank line before ${h}`);
    const plan = ls.indexOf(headers[0]);
    assert.match(ls[plan + 1], /^ {2}5h /);
    assert.match(ls.slice(plan + 2).find((l) => /^ {2}7d /.test(l)) ?? '', /^ {2}7d /);
    assert.match(lineFor(renderPane(FIXTURE(), { width, now: NOW }), 'Codex', 'credits'), /27\.0K left/);
    assert.match(ls[ls.indexOf(headers[4]) + 1], /^ {2}no session this week$/);
  }
});

test('preview: a bar sized to the width, filled to the percentage, then the percentage, the amount and the reset', () => {
  const at = (width) => renderPane(FIXTURE(), { width, now: NOW });
  for (const width of [50, 80, 120]) {
    const pane = at(width);
    const half = barOf(lineFor(pane, 'Claude Code plan', '5h')), none = barOf(lineFor(pane, 'Claude Code plan', '7d')), full = barOf(lineFor(pane, 'Codex', '5h'));
    assert.ok(half.width >= 8, `a bar at width ${width}: ${half.width}`);
    assert.deepEqual([none.full, none.empty], [0, none.width], '0%: nothing filled');
    assert.deepEqual([full.full, full.empty], [full.width, 0], '100%: all filled');
    assert.ok(Math.abs(half.full - half.width / 2) <= 0.5, `50%: half filled (${half.full} of ${half.width})`);
    assert.equal(half.width, full.width, 'every bar in the pane is one width, so they line up');
  }
  assert.ok(barOf(lineFor(at(120), 'GitHub', 'REST/hr')).width > barOf(lineFor(at(80), 'GitHub', 'REST/hr')).width, 'wider pane, wider bar');
  assert.ok(barOf(lineFor(at(80), 'GitHub', 'REST/hr')).width > barOf(lineFor(at(50), 'GitHub', 'REST/hr')).width);
  for (const width of [80, 120]) {
    assert.match(lineFor(at(width), 'GitHub', 'REST/hr'), /^ {2}REST\/hr +█+░+ +85% {2}4\.3K of 5\.0K {2}resets \d\d:\d\d \(1h 0m\)$/, 'percentage, amount, reset after the bar');
    assert.match(lineFor(at(width), 'Claude Code plan', '5h'), /^ {2}5h +█+░+ +50% {2}resets \d\d:\d\d \(2h 0m\)$/);
  }
});

test('preview: a window with no percentage shows its amount and no bar, never a "-" column', () => {
  for (const width of [50, 80, 120]) {
    const pane = renderPane(FIXTURE(), { width, now: NOW });
    assert.match(lineFor(pane, 'Claude Code', '5h'), /^ {2}5h +1\.2M tokens$/);
    assert.match(lineFor(pane, 'Claude Code', '7d'), /^ {2}7d +40\.1M tokens$/);
    assert.doesNotMatch(plain(pane), / {2,}- {2,}/);
  }
});

test('preview: bars coloured green, yellow and amber by the warn and stop thresholds', () => {
  const pane = renderPane(FIXTURE(), { width: 80, now: NOW });
  const raw = (title, label) => pane.split('\n').find((l) => plain(l) === lineFor(pane, title, label));
  assert.match(raw('Claude Code plan', '5h'), /\x1b\[32m█+/, 'under warn: green');
  assert.match(raw('GitHub', 'REST/hr'), /\x1b\[38;2;224;175;104m█+/, 'from warn: yellow');
  assert.match(raw('GitHub', 'GraphQL/hr'), /\x1b\[38;2;255;158;100m█+/, 'from stop: amber');
  assert.match(raw('Codex', '5h'), /\x1b\[38;2;224;175;104m█+/, 'Codex full on credits: yellow, as its header');
  assert.match(pane, /\x1b\[1;38;2;255;158;100m● GitHub {2}98%/, 'the header in its level\'s colour');
});

test('preview: no line is wider than the width it was given (ANSI stripped)', () => {
  for (const width of [30, 50, 80, 120]) {
    for (const about of [false, true]) {
      const ls = lines(renderPane({ ...FIXTURE(), errors: ['~/.config/orbit/tokens.json: not JSON (Unexpected token } in JSON at position 4)'] }, { width, now: NOW, about }));
      for (const l of ls) assert.ok([...l].length <= width, `width ${width}${about ? ' (full view)' : ''}: ${[...l].length} > ${width}: ${l}`);
    }
  }
});

test('preview: a one-line legend in words at the foot; no description paragraph and no raw thresholds line', () => {
  const ls = lines(renderPane(FIXTURE(), { width: 80, now: NOW }));
  assert.equal(ls.at(-1), 'yellow from 80%, amber from 95% · ~/.config/orbit/tokens.json');
  assert.equal(ls.at(-2), '', 'a blank line above it');
  const pane = ls.join('\n');
  assert.doesNotMatch(pane, /How close you are/);
  assert.doesNotMatch(pane, /yellow 80% · amber 95%/);
  assert.equal(lines(renderPane({ ...FIXTURE(), warn: 70, stop: 90 }, { width: 80, now: NOW })).at(-1), 'yellow from 70%, amber from 90% · ~/.config/orbit/tokens.json');
});

test('full-screen view: the description is there, after the providers and the legend; the menu preview prints none', (t) => {
  const full = lines(renderPane(FIXTURE(), { width: 80, now: NOW, about: true }));
  const legend = full.indexOf('yellow from 80%, amber from 95% · ~/.config/orbit/tokens.json');
  const about = full.findIndex((l) => l.startsWith('How close you are to the limits'));
  assert.ok(legend > 0 && about > legend, full.join('\n'));
  assert.match(full.slice(about).join(' '), /budgets, thresholds, commands/);
  // the command line: --about adds it
  const w = world(t);
  assert.match(run(w, ['--pane', '--about', '--width=80'], { ORBIT_TOKENS_GH: join(w.base, 'no-gh') }).stdout, /How close you are to the limits/);
  assert.doesNotMatch(run(w, ['--pane', '--width=80'], { ORBIT_TOKENS_GH: join(w.base, 'no-gh') }).stdout, /How close you are/);
  // the menu: the preview runs tokens.mjs alone and prints no paragraph; enter's view asks for it
  const menu = readFileSync(fileURLToPath(new URL('../ops/ops_menu.zsh', import.meta.url)), 'utf8');
  const fn = (name) => menu.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(name);
  const branch = fn('_ops_preview').match(/^ {4}__tokens__\)\n([\s\S]*?);;/m)?.[1] ?? assert.fail('a __tokens__ branch');
  assert.doesNotMatch(branch, /print/, 'the preview prints no description');
  assert.match(fn('_ops_tokens_view'), /local draw="node \$\{\(q\)OPS_DIR\}\/tokens\.mjs --pane --about /, 'the full view prints it');
});

for (const [mode, env] of [['ANSI fixture', {}], ['NO_COLOR=1', { NO_COLOR: '1' }], ['NO_COLOR=0', { NO_COLOR: '0' }]]) {
  test(`preview: a failed provider reports its error in an isolated ${mode}`, () => {
    const code = `
      import { renderPane } from './tokens.mjs';
      process.stdout.write(renderPane({ providers: [{
        name: 'broken', title: 'Broken provider', status: 'broken', note: 'query failed', windows: [],
      }] }));
    `;
    const r = spawnExited(process.execPath, ['--input-type=module', '-e', code], {
      cwd: dirname(TOKENS), encoding: 'utf8', env: hermeticEnv({ ...env }),
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(plain(r.stdout), /^✗ Broken provider  broken\n  query failed\n/);
    if (mode === 'ANSI fixture') assert.match(r.stdout, /\x1b\[38;2;255;158;100m✗ Broken provider  broken\x1b\[0m/);
    else assert.doesNotMatch(r.stdout, /\x1b\[/);
  });
}

test('preview: a stale reading says how old it is on its header, dim; a fresh one does not', () => {
  const pane = renderPane(FIXTURE(), { width: 80, now: NOW });
  assert.equal(lines(pane).find((l) => l.includes('Codex')), '● Codex  on credits · read 3h ago');
  assert.match(pane, /\x1b\[38;2;115;122;162m · read 3h ago\x1b\[0m/, 'in dim text');
  assert.doesNotMatch(lines(pane).find((l) => l.includes('Claude Code plan')), /read/, 'a minute old: live');
  const aged = (ms) => lines(renderPane({ ...FIXTURE(), providers: [{ ...FIXTURE().providers[3], as_of: NOW - ms }] }, { width: 80, now: NOW }))[0];
  assert.equal(aged(9 * MIN), '● GitHub  98%', 'under 10 minutes: live');
  assert.equal(aged(45 * MIN), '● GitHub  98% · read 45m ago');
  assert.equal(aged(2 * DAY_MS + HOUR), '● GitHub  98% · read 2d ago');
});

for (const provider of ['claude', 'codex']) {
  test(`${provider}: uses the newer account or local reading, labels its source and expires reset windows`, t => {
    const w = world(t), now = Date.now(), reset = now + HOUR;
    const cacheFile = join(w.cache, `${provider}-plan-limits.json`);
    const file = join(w.cache, 'claude-rate-limits.json');
    if (provider === 'claude') write(file, JSON.stringify({ at: now - 1000, rate_limits: { five_hour: { used_percentage: 11, resets_at: reset } } }));
    else rollout(w, 'newer-choice', [LIMITS({ used_percent: 11, window_minutes: 300, resets_at: reset / 1000 })], { at: now - 1000 });
    const read = () => provider === 'claude' ? claudePlan({ file, cacheFile, now }) : codexLimits({ root: w.codex, cacheFile, now });
    write(cacheFile, JSON.stringify({ at: now, windows: [{ label: '5h', pct: 99.6, resets_at: reset }] }));
    assert.equal(read().windows[0].pct, 99.6, 'never round a below-100 vendor reading up to a block');
    assert.equal(read().source, 'account'); assert.equal(read().as_of, now);
    assert.match(plain(renderPane({ providers: [read()] }, { now, width: 100 })), /account .* ago/);
    write(cacheFile, JSON.stringify({ at: now - 2000, windows: [{ label: '5h', pct: 50, resets_at: reset }] }));
    assert.equal(read().windows[0].pct, 11);
    assert.equal(read().source, provider === 'claude' ? 'status line' : 'rollout');
    write(cacheFile, JSON.stringify({ at: now, windows: [{ label: '5h', pct: 100, resets_at: now - 1 }] }));
    assert.equal(read().windows[0].pct, null);
  });
}

test('pane build: fresh account caches never call fetch, and machine config can turn fetching off', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t), now = Date.now();
  fakeGh(w, { rateLimit: RATE() });
  for (const p of ['claude', 'codex']) write(join(w.cache, `${p}-plan-limits.json`), JSON.stringify({ at: now, windows: [{ label: '5h', pct: 35, resets_at: now + HOUR }] }));
  let calls = 0;
  const planFetch = { credentialReader: async () => { calls++; return { token: 'fixture' }; }, fetch: async () => { calls++; throw new Error('no network'); } };
  const data = await build({ env: w.env, now, planFetch });
  assert.equal(calls, 0);
  assert.equal(data.providers.find(p => p.name === 'codex').source, 'account');
  write(w.config, JSON.stringify({ planFetchMinutes: 0 }));
  await build({ env: w.env, now: now + HOUR, planFetch }); assert.equal(calls, 0);
});

// ── HOME's headroom: TOKENS's compact snapshot, written beside the menu's row ──

test('atLimit says what happens at 100%: Codex credits, Claude stops, others unknown', () => {
  assert.deepEqual(atLimit({ name: 'codex', credits: { has_credits: true, balance: 412 } }), { outcome: 'credits', text: 'then credits · 412 left' });
  assert.deepEqual(atLimit({ name: 'codex', credits: { has_credits: true, unlimited: true } }), { outcome: 'credits', text: 'then credits · unlimited' });
  assert.deepEqual(atLimit({ name: 'codex', credits: { has_credits: false, balance: 0 } }), { outcome: 'stops', text: 'then stops' });
  assert.deepEqual(atLimit({ name: 'claude-plan' }), { outcome: 'stops', text: 'then stops' });
  assert.deepEqual(atLimit({ name: 'github' }), { outcome: 'unknown', text: '' });
});

test('headroomSnapshot keeps each window\'s figures, level and outcome, and the Actions spend and runner split', () => {
  const data = { warn: 80, stop: 95, providers: [
    { name: 'codex', title: 'Codex', status: 'ok', credits: { has_credits: true, balance: 5 }, windows: [{ label: '5h', pct: 96, resets_at: 9, note: 'x', source: 'rollout', as_of: 8 }] },
    { name: 'github', title: 'GitHub', status: 'ok', windows: [{ label: 'actions $', used: 1003, limit: 100, pct: 1003, resets_at: 7,
      owner: 'acme', blocked: true, spend: '$1003 of $100', skus: { macOS: 741, Linux: 262 } }] },
    { name: 'x', title: 'x', status: 'broken', note: 'printed no JSON', windows: [] }] };
  const h = headroomSnapshot(data, 123);
  assert.deepEqual([h.version, h.at, h.warn, h.stop], [1, 123, 80, 95]);
  // TOKENS' own judgement: credits keep Codex working, so a full window is warn, not stop.
  assert.deepEqual(h.providers[0], { name: 'codex', title: 'Codex', status: 'ok', note: null, as_of: null, level: 'warn',
    at_limit: { outcome: 'credits', text: 'then credits · 5 left' }, windows: [{ label: '5h', pct: 96, used: null, limit: null, resets_at: 9 }] });
  assert.deepEqual(h.providers[1].windows[0], { label: 'actions $', pct: 1003, used: 1003, limit: 100, resets_at: 7,
    owner: 'acme', blocked: true, spend: '$1003 of $100', skus: { macOS: 741, Linux: 262 } });
  assert.equal(h.providers[1].level, 'stop');
  assert.equal(h.providers[2].note, 'printed no JSON');
});

test('github: the Actions window names its scope and its runners for HOME, storage left out', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t);
  fakeGh(w, { rateLimit: RATE(), billing: BILLING({ scope: 'organization' }) });
  const p = await githubLimits({ cacheFile: join(w.cache, 'gh.json'), env: w.env, now: NOW_GH, github: { org: 'acme' } });
  const win = p.windows.find(x => x.owner);
  assert.deepEqual([win.owner, win.spend, win.skus], ['acme', '$61 of $100', { macOS: 40.5, Linux: 20.25 }]);
});

test('the menu\'s TOKENS build writes tokens.headroom.json beside its row', (t) => {
  const w = world(t);
  rollout(w, 'x', [LIMITS({ used_percent: 50, window_minutes: 300, resets_at: Math.floor(Date.now() / 1000) + 600 })]);
  const row = join(w.base, 'tokens.row.new');
  const r = run(w, ['--pane', '--width=80', '--row-file', row]);
  assert.equal(r.status, 0, r.stderr);
  const h = JSON.parse(readFileSync(join(w.base, 'tokens.headroom.json'), 'utf8'));
  assert.equal(h.version, 1);
  const codex = h.providers.find(p => p.name === 'codex');
  assert.deepEqual([codex.status, codex.windows[0].pct, codex.windows[0].label], ['ok', 50, '5h']);
});

// ── BF-MVWZRR37RAYF: Actions spend, the hourly API pools and where each reset came from ──

const GITHUB = (windows, extra = {}) => ({ name: 'github', title: 'GitHub', status: 'ok', as_of: NOW, windows, ...extra });
const POOLS = (core = 4, graphql = 11) => [
  { label: 'core', used: core * 50, limit: 5000, pct: core, resets_at: NOW + 40 * MIN },
  { label: 'graphql', used: graphql * 50, limit: 5000, pct: graphql, resets_at: NOW + 20 * MIN },
];
const spendWindow = (used, limit, blocked = false) => ({ label: 'actions $', used, limit, pct: limit ? Math.round(used / limit * 100) : null,
  resets_at: Date.UTC(2026, 10, 1), blocked, spend: limit ? `$${used} of $${limit}` : `$${used}` });
const SPEND = (net, budget, blocked = false) => ({ gross: net, discount: 0, net, budget, blocked,
  by_repo: [{ repo: 'alpha', net: 741 }, { repo: 'beta', net: 233 }, { repo: 'gamma', net: 28 }, { repo: 'delta', net: 1 }],
  by_sku: [{ sku: 'actions_macos', net: 741 }, { sku: 'actions_linux', net: 261.98 }, { sku: 'actions_storage', net: 0.5 }] });

test('BF-MVWZRR37RAYF AC4: an in-budget reading: a bar, the amount against the budget, the top repositories and the runner split', () => {
  const p = GITHUB([spendWindow(61, 100)], { actions: SPEND(61, 100) });
  const ls = lines(renderPane({ providers: [p] }, { width: 100, now: NOW }));
  assert.match(ls[1], /^ {2}actions \$ +█+░+ +61% {2}\$61 of \$100 {2}resets \d{4}-\d\d-\d\d \(\d+d \d+h\)$/);
  assert.equal(ls[2].trim(), 'top: alpha $741 · beta $233 · gamma $28', 'the top three by net');
  assert.equal(ls[3].trim(), 'runners: macOS $741 · Linux $261.98', 'runners only: storage is not a runner');
  assert.equal(judge([p]).level, 'ok');
});

test('BF-MVWZRR37RAYF AC4: a blocked reading at 1003% reads usage blocked in amber, and judge says stop whatever the percentage', () => {
  const p = GITHUB([spendWindow(1003, 100, true)], { actions: SPEND(1003, 100, true) });
  const pane = renderPane({ providers: [p] }, { width: 120, now: NOW });
  assert.match(lines(pane)[1], /^ {2}actions \$ +█+ +1003% {2}\$1003 of \$100 {2}usage blocked {2}resets /);
  assert.match(pane, /\x1b\[38;2;255;158;100m {2}\$1003 of \$100 {2}usage blocked/, 'in amber');
  const narrow = renderPane({ providers: [p] }, { width: 80, now: NOW });
  assert.match(lines(narrow)[2], /^ +\$1003 of \$100 {2}usage blocked {2}resets /, 'where it does not fit beside the bar it goes under it');
  assert.match(narrow, /\x1b\[38;2;255;158;100m +\$1003 of \$100 {2}usage blocked/, 'still in amber');
  assert.deepEqual(judge([p]), { level: 'stop', provider: 'github', pct: 1003 });
  const lenient = { warn: 2000, stop: 3000 };
  assert.equal(judge([p], lenient).level, 'stop', 'whatever the thresholds');
  assert.deepEqual(judge([GITHUB([{ ...spendWindow(5, 0, true), pct: null }])]), { level: 'stop', provider: 'github', pct: 100 }, 'money past a $0 budget has no percentage and is still stopped');
  // Only the blocked window is amber: the API pools beside it keep their own colour.
  const beside = renderPane({ providers: [GITHUB([...POOLS(85, 11), spendWindow(1003, 100, true)])] }, { width: 100, now: NOW });
  assert.match(beside.split('\n').find(l => plain(l).startsWith('  REST/hr')), /\x1b\[38;2;224;175;104m█+/);
});

test('BF-MVWZRR37RAYF AC4: a reading with no budget shows the amount alone, with no bar and no percentage', () => {
  const p = GITHUB([spendWindow(1002.98, null)], { actions: { ...SPEND(1002.98, null), by_repo: [], by_sku: [] } });
  const ls = lines(renderPane({ providers: [p] }, { width: 100, now: NOW }));
  assert.match(ls[1], /^ {2}actions \$ +\$1002\.98 {2}resets /);
  assert.doesNotMatch(ls[1], /[█░%]/);
  assert.equal(judge([p]).level, 'none');
  assert.doesNotMatch(ls.join('\n'), /top:|runners:/, 'nothing to break down, no lines');
});

test('BF-MVWZRR37RAYF AC5: below the warn threshold the pools collapse to one dim API/hr line, the higher percentage and the earlier reset', () => {
  const p = GITHUB([...POOLS(4, 11), spendWindow(61, 100)]);
  const pane = renderPane({ warn: 80, stop: 95, providers: [p] }, { width: 100, now: NOW });
  const line = lines(pane).find(l => l.startsWith('  API/hr'));
  assert.match(line, /^ {2}API\/hr +█+░+ +11% {2}resets \d\d:\d\d \(20m\)$/);
  assert.doesNotMatch(plain(pane), /core|graphql|REST\/hr|GraphQL\/hr/i);
  assert.ok(!/\x1b\[32m/.test(pane.split('\n').find(l => plain(l).startsWith('  API/hr'))), 'dim, not green');
  assert.match(pane.split('\n').find(l => plain(l).startsWith('  API/hr')), /\x1b\[38;2;115;122;162m█/);
  assert.ok(lines(pane).findIndex(l => l.startsWith('  actions $')) < lines(pane).indexOf(line), 'what costs money comes first');
  assert.deepEqual(p.windows.slice(0, 2).map(w => w.label), ['core', 'graphql'], 'the data keeps both, for headroom and judge');
  assert.equal(judge([GITHUB(POOLS(79, 11))]).pct, 79);
});

test('BF-MVWZRR37RAYF AC5: from the warn threshold both pools show in full as REST/hr and GraphQL/hr', () => {
  for (const pools of [POOLS(80, 11), POOLS(4, 80)]) {
    const pane = renderPane({ warn: 80, stop: 95, providers: [GITHUB(pools)] }, { width: 100, now: NOW });
    const rest = lines(pane).find(l => l.startsWith('  REST/hr')), gql = lines(pane).find(l => l.startsWith('  GraphQL/hr'));
    assert.match(rest, new RegExp(`${pools[0].pct}% {2}\\S+ of 5\\.0K {2}resets \\d\\d:\\d\\d \\(40m\\)$`));
    assert.match(gql, new RegExp(`${pools[1].pct}% {2}\\S+ of 5\\.0K {2}resets \\d\\d:\\d\\d \\(20m\\)$`));
    assert.doesNotMatch(plain(pane), /API\/hr/);
  }
  const custom = renderPane({ warn: 50, stop: 95, providers: [GITHUB(POOLS(50, 11))] }, { width: 100, now: NOW });
  assert.match(plain(custom), /REST\/hr/, 'the machine file\'s warn threshold, not a fixed one');
  assert.equal(judge([GITHUB(POOLS(96, 11))]).level, 'stop');
});

test('BF-MVWZRR37RAYF AC6: a reset shows its absolute time and the time left, either side of a day', () => {
  const at = (ms) => lines(renderPane({ providers: [{ name: 'x', title: 'X', status: 'ok', windows: [{ label: '5h', pct: 10, resets_at: NOW + ms }] }] }, { width: 100, now: NOW }))[1];
  assert.match(at(DAY_MS + 19 * HOUR), /resets \w{3} \d\d:\d\d \(1d 19h\)$/);
  assert.match(at(DAY_MS), /resets \w{3} \d\d:\d\d \(1d 0h\)$/);
  assert.match(at(DAY_MS - MIN), /resets \d\d:\d\d \(23h 59m\)$/);
  assert.match(at(HOUR), /resets \d\d:\d\d \(1h 0m\)$/);
  assert.match(at(45 * MIN), /resets \d\d:\d\d \(45m\)$/);
  assert.match(at(10 * DAY_MS), /resets \d{4}-\d\d-\d\d \(10d 0h\)$/);
  assert.match(at(-MIN), /resets \d\d:\d\d$/, 'a passed reset has no time left');
});

test('BF-MVWZRR37RAYF AC6: every window in --json carries its source and as_of', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t), now = Date.now(), reset = now + HOUR;
  rollout(w, 'x', [LIMITS({ used_percent: 20, window_minutes: 300, resets_at: Math.floor(reset / 1000) })], { at: now - 1000 });
  write(join(w.cache, 'claude-rate-limits.json'), JSON.stringify({ at: now - 1000, rate_limits: { five_hour: { used_percentage: 10, resets_at: reset } } }));
  write(join(w.cache, 'claude-plan-limits.json'), JSON.stringify({ at: now - 5000, windows: [{ label: '5h', pct: 10, resets_at: reset }] }));
  write(join(w.cache, 'codex-plan-limits.json'), JSON.stringify({ at: now, windows: [{ label: '5h', pct: 20, resets_at: reset }] }));
  write(join(w.projects, '-repo', 's.jsonl'), jsonl([assistant('m1', now - HOUR, 250)]));
  fakeGh(w, { rateLimit: RATE(), billing: BILLING() });
  write(w.config, JSON.stringify({ planFetchMinutes: 0, github: { enterprise: ENT }, providers: [{ name: 'own', command: `echo '{"windows":[{"label":"month","pct":5}]}'` }] }));
  const data = await build({ env: w.env, now });
  const seen = Object.fromEntries(data.providers.flatMap(p => p.windows.map(x => [`${p.name} ${x.label}`, x.source])));
  assert.deepEqual(seen, {
    'claude-plan 5h': 'status line', 'claude 5h': 'transcripts', 'claude 7d': 'transcripts', 'codex 5h': 'account',
    'github core': 'gh', 'github graphql': 'gh', 'github allowance': 'billing', 'github actions $': 'billing', 'own month': 'command',
  });
  for (const p of data.providers) for (const x of p.windows) assert.ok(typeof x.as_of === 'number', `${p.name} ${x.label} has as_of`);
  assert.equal(data.providers.find(p => p.name === 'claude-plan').windows[0].as_of, now - 1000);
  assert.equal(data.providers.find(p => p.name === 'github').windows[0].as_of, now);
  const cli = run(w, ['--json']);
  assert.equal(cli.status, 0, cli.stderr);
  const printed = JSON.parse(cli.stdout);
  for (const p of printed.providers) for (const x of p.windows) assert.ok(x.source && typeof x.as_of === 'number', `--json: ${p.name} ${x.label}`);
});

for (const provider of ['claude', 'codex']) {
  const local = provider === 'claude' ? 'status line' : 'rollout';
  const readings = (t, { accountReset, localReset, accountAt, localAt, now }) => {
    const w = world(t), cacheFile = join(w.cache, `${provider}-plan-limits.json`), file = join(w.cache, 'claude-rate-limits.json');
    write(cacheFile, JSON.stringify({ at: accountAt, windows: [{ label: '5h', pct: 30, resets_at: accountReset }] }));
    if (provider === 'claude') write(file, JSON.stringify({ at: localAt, rate_limits: { five_hour: { used_percentage: 31, resets_at: localReset } } }));
    else rollout(w, 'both', [LIMITS({ used_percent: 31, window_minutes: 300, resets_at: localReset / 1000 })], { at: localAt });
    return provider === 'claude' ? claudePlan({ file, cacheFile, now }) : codexLimits({ root: w.codex, cacheFile, now });
  };

  test(`BF-MVWZRR37RAYF AC6: ${provider}: an account and a ${local} reading more than five minutes apart say so, the newer reset kept`, (t) => {
    const now = Date.now(), base = { now, accountAt: now - 2000, localAt: now - 1000 };
    const reset = now + 3 * HOUR;
    const p = readings(t, { ...base, accountReset: reset, localReset: reset + HOUR });
    assert.equal(p.source, local, 'the local reading is newer');
    assert.equal(p.windows[0].resets_at, reset + HOUR, 'the window keeps the newer reading\'s reset');
    assert.deepEqual(p.resets_disagree, [{ label: '5h', account: reset, local: reset + HOUR, local_source: local }]);
    const note = lines(renderPane({ providers: [p] }, { width: 100, now })).find(l => l.includes('resets disagree'));
    assert.match(note, new RegExp(`^ {2}resets disagree: account \\d\\d:\\d\\d · ${local} \\d\\d:\\d\\d \\(5h\\)$`));
    const newer = readings(t, { now, accountAt: now - 1000, localAt: now - 2000, accountReset: reset, localReset: reset + HOUR });
    assert.equal(newer.source, 'account');
    assert.equal(newer.windows[0].resets_at, reset);
    assert.equal(newer.resets_disagree.length, 1);
  });

  test(`BF-MVWZRR37RAYF AC6: ${provider}: readings within five minutes, or a reset already past, are no disagreement`, (t) => {
    const now = Date.now(), base = { now, accountAt: now - 2000, localAt: now - 1000 };
    const reset = now + 3 * HOUR;
    for (const localReset of [reset, reset + 5 * MIN, reset - 5 * MIN]) {
      const p = readings(t, { ...base, accountReset: reset, localReset });
      assert.equal(p.resets_disagree, undefined, `${localReset - reset} ms apart`);
      assert.doesNotMatch(plain(renderPane({ providers: [p] }, { width: 100, now })), /disagree/);
    }
    assert.equal(readings(t, { ...base, accountReset: reset, localReset: reset + 5 * MIN + 1000 }).resets_disagree.length, 1, 'just over five minutes');
    // The older reading's window has rolled over: the two describe different windows, so neither is wrong.
    assert.equal(readings(t, { ...base, accountAt: now - 6 * HOUR, accountReset: now - HOUR, localReset: reset }).resets_disagree, undefined);
  });
}

// ── BF-MX3WI4TYVTEF AC1: Antigravity's Google subscription quota, from `agy -p /usage` ──

// The four lines `agy` 1.5.20 printed for `/usage` under the subscription worker home (the task body, 2026-12-01).
const AGY_REPORT = [
  'Gemini Models\tWeekly Limit Remaining\t67%\t2026-12-06T05:17:10Z',
  'Gemini Models\tFive Hour Limit Remaining\t95%\t2026-12-01T02:17:10Z',
  'Claude and GPT models\tWeekly Limit Remaining\t100%\t1970-01-01T00:00:00Z',
  'Claude and GPT models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z',
].join('\n') + '\n';
const AGY_NOW = Date.parse('2026-12-01T00:00:00Z');

// A fixture agy on PATH: logs each call (HOME, any Gemini key, argv, cwd) and answers as AGY_MODE says.
function agyWorld(t, { home = true, agy = true } = {}) {
  const w = world(t);
  const workerHome = join(w.home, '.orbit', 'router', 'workers', 'google-sub');
  if (home) mkdirSync(workerHome, { recursive: true });
  const log = join(w.base, 'agy.log'), report = write(join(w.base, 'report.txt'), AGY_REPORT);
  if (agy) write(join(w.bin, 'agy'), `#!/bin/sh
printf '%s|%s|%s|%s\\n' "$HOME" "\${GEMINI_API_KEY:-none}" "$*" "$(pwd)" >> '${log}'
case "$AGY_MODE" in
  fail) echo 'quota unavailable' >&2; exit 1 ;;
  hang) echo $$ > '${join(w.base, 'agy.pid')}'; exec sleep 30 ;;
  unknown) cat '${report}'; printf 'Gemini Models\\tMonthly Limit Remaining\\t50%%\\t2026-12-06T05:17:10Z\\n' ;;
  *) cat '${report}' ;;
esac
`);
  if (agy) chmodSync(join(w.bin, 'agy'), 0o755);
  fakeGh(w, { rateLimit: RATE() });
  write(w.config, JSON.stringify({}));
  const calls = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => { const [HOME, key, argv, cwd] = l.split('|'); return { HOME, key, argv, cwd }; }) : [];
  const env = { ...w.env, GEMINI_API_KEY: 'operator-gemini-key' };
  const quota = async ({ now = AGY_NOW, mode = '', timeoutMs } = {}) => {
    const data = await build({ env: { ...env, AGY_MODE: mode }, now, planFetch: { antigravity: timeoutMs ? { timeoutMs } : {} } });
    return { data, p: data.providers.find(p => p.name === 'antigravity') };
  };
  return { ...w, workerHome, calls, quota, cacheFile: join(w.cache, 'antigravity-quota.json') };
}

test('antigravity: the captured report gives the Gemini 5h and 7d used, keeps every other group, and the epoch is no reset', async (t) => {
  const w = agyWorld(t);
  const { data, p } = await w.quota();
  assert.equal(p.status, 'ok', p.note);
  assert.equal(p.title, 'Antigravity');
  assert.deepEqual(p.windows.map(x => [x.label, x.pct, x.resets_at]), [['5h', 5, Date.parse('2026-12-01T02:17:10Z')], ['7d', 33, Date.parse('2026-12-06T05:17:10Z')]]);
  assert.deepEqual(p.groups.map(g => [g.name, g.windows.map(x => [x.label, x.pct, x.resets_at])]), [['Claude and GPT models', [['5h', 0, null], ['7d', 0, null]]]]);
  // Run once, under the dedicated worker home, with no Gemini key and nothing of the operator's HOME.
  assert.deepEqual(w.calls(), [{ HOME: w.workerHome, key: 'none', argv: '-p /usage', cwd: realpathSync(w.workerHome) }]);
  // Only validated fields reach the cache, never agy's own text.
  const cached = readFileSync(w.cacheFile, 'utf8');
  assert.doesNotMatch(cached, /Limit Remaining|1970/);
  assert.deepEqual(JSON.parse(cached).error, null);
  const pane = plain(renderPane(data, { width: 100, now: AGY_NOW }));
  assert.match(pane, /● Antigravity  33% · agy \/usage 0m ago\n +5h +█[█░]+ +5% +resets \d\d:\d\d \(2h 17m\)\n +7d +█+░+ +33% +resets \w+ \d\d:\d\d \(5d 5h\)\n +Claude and GPT models\n +5h +░+ +0%\n +7d +░+ +0%/);
  const snap = headroomSnapshot(data, AGY_NOW).providers.find(x => x.name === 'antigravity');
  assert.deepEqual([snap.at_limit, snap.windows.map(x => [x.label, x.pct])], [{ outcome: 'falls-back', text: 'then other models' }, [['5h', 5], ['7d', 33]]]);
  assert.equal(JSON.stringify(snap).includes('Claude and GPT'), false, 'HOME is given the Gemini windows only');
});

for (const [name, mode, setup, error] of [
  ['a report with an unknown line', 'unknown', null, 'unrecognised usage report'],
  ['a non-zero exit', 'fail', null, 'agy exited with an error'],
  ['no agy on PATH', '', w => rmSync(join(w.bin, 'agy')), 'agy not found'],
]) test(`antigravity: ${name} is unavailable with its reason, then keeps the last good reading while its reset is ahead`, async (t) => {
  const w = agyWorld(t);
  if (setup) setup(w);
  const first = await w.quota({ mode });
  assert.deepEqual([first.p.status, first.p.note, first.p.windows], ['unavailable', error, []], 'no percentage is invented');
  // A good read, then the same failure an interval later: the reading stays, the failure is named.
  if (setup) write(join(w.bin, 'agy'), `#!/bin/sh\nif [ "$AGY_MODE" = fail ]; then exit 1; fi\nif [ "$AGY_MODE" = unknown ]; then echo 'Gemini Models\tSomething new'; exit 0; fi\ncat '${join(w.base, 'report.txt')}'\n`), chmodSync(join(w.bin, 'agy'), 0o755);
  const later = AGY_NOW + 16 * 60_000;
  assert.equal((await w.quota({ now: later })).p.status, 'ok');
  if (setup) rmSync(join(w.bin, 'agy'));
  const kept = await w.quota({ now: later + 16 * 60_000, mode });
  assert.equal(kept.p.status, 'ok');
  assert.deepEqual(kept.p.windows.map(x => x.pct), [5, 33]);
  assert.deepEqual(kept.p.account_read, { error, attempted_at: later + 16 * 60_000 });
  assert.match(plain(renderPane(kept.data, { width: 100, now: later + 16 * 60_000 })), new RegExp(`Antigravity[^\\n]*\\n  quota read failing 0m: ${error}\\n`));
  // Past its reset the kept 5h window says nothing; the 7d one still does.
  const past = await w.quota({ now: Date.parse('2026-12-01T03:00:00Z'), mode });
  assert.deepEqual(past.p.windows.map(x => [x.label, x.pct]), [['5h', null], ['7d', 33]]);
});

test('antigravity: a read that hangs past the deadline is killed with its process group and named', async (t) => {
  const w = agyWorld(t);
  const { p } = await w.quota({ mode: 'hang', timeoutMs: 1500 });
  assert.deepEqual([p.status, p.note], ['unavailable', 'agy timed out']);
  const pid = readParsed(join(w.base, 'agy.pid'), Number);
  assert.ok(Number.isSafeInteger(pid) && pid > 0, 'the fixture wrote its pid before it hung');
  const alive = () => { if (Number.isSafeInteger(pid) && pid > 0) { try { process.kill(pid, 0); return true; } catch { return false; } } return false; };
  for (let i = 0; i < 40 && alive(); i++) await sleep(50);
  assert.equal(alive(), false, 'the hung agy is gone');
});

test('antigravity: with no worker home there is no row and no process starts', async (t) => {
  const w = agyWorld(t, { home: false });
  const { data, p } = await w.quota();
  assert.equal(p, undefined);
  assert.deepEqual(w.calls(), []);
  assert.equal(existsSync(w.cacheFile), false);
  assert.doesNotMatch(plain(renderPane(data, { width: 100 })), /Antigravity/);
});

test('antigravity: two builds inside one interval start one process; the next interval starts another; 0 turns it off', async (t) => {
  const w = agyWorld(t);
  await Promise.all([w.quota(), w.quota()]);
  assert.equal(w.calls().length, 1);
  await w.quota({ now: AGY_NOW + 10 * 60_000 });
  assert.equal(w.calls().length, 1, 'the interval is claimed before the read');
  await w.quota({ now: AGY_NOW + 15 * 60_000 });
  assert.equal(w.calls().length, 2);
  write(w.config, JSON.stringify({ planFetchMinutes: 0 }));
  const off = await w.quota({ now: AGY_NOW + 60 * 60_000 });
  assert.equal(w.calls().length, 2);
  assert.equal(off.p.status, 'ok', 'the last good reading is still shown');
  rmSync(w.cacheFile);
  const none = await w.quota({ now: AGY_NOW + 60 * 60_000 });
  assert.deepEqual([none.p.status, none.p.note], ['unavailable', 'quota read off (planFetchMinutes is 0)']);
});

// ── BF-MX3WI4TYVTEF AC6: a failing account read is no longer silent ──

test('account read: a failing read is said under its plan beside a newer status-line reading, and reaches HOME', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t), now = Date.now(), reset = now + 3 * 24 * HOUR;
  fakeGh(w, { rateLimit: RATE() });
  write(w.config, JSON.stringify({ planFetchMinutes: 0 }));
  write(join(w.cache, 'claude-plan-limits.json'), JSON.stringify({ at: now - 7 * HOUR, windows: [{ label: '7d', pct: 92, resets_at: now - HOUR }], attempted_at: now - 11 * 60_000, error: 'login refused' }));
  write(join(w.cache, 'claude-rate-limits.json'), JSON.stringify({ at: now - 60_000, rate_limits: { seven_day: { used_percentage: 12, resets_at: reset } } }));
  write(join(w.cache, 'codex-plan-limits.json'), JSON.stringify({ at: null, windows: [], attempted_at: now - 2 * HOUR, error: 'request timed out' }));
  const data = await build({ env: w.env, now });
  const plan = data.providers.find(p => p.name === 'claude-plan'), codex = data.providers.find(p => p.name === 'codex');
  assert.equal(plan.source, 'status line');
  assert.deepEqual(plan.windows.map(x => [x.label, x.pct]), [['7d', 12]]);
  assert.deepEqual(plan.account_read, { error: 'login refused', attempted_at: now - 11 * 60_000 });
  const pane = plain(renderPane(data, { width: 100, now }));
  assert.match(pane, /● Claude Code plan  12% · status line 1m ago\n  account read failing 11m: login refused\n +7d /);
  assert.match(pane, /○ Codex  no data\n  no Codex session this week\n  account read failing 2h: request timed out/);
  const snap = headroomSnapshot(data, now);
  assert.deepEqual(snap.providers.find(p => p.name === 'claude-plan').account_read, { error: 'login refused', attempted_at: now - 11 * 60_000 });
  // A fetch another pane has just begun is not a failure yet.
  write(join(w.cache, 'claude-plan-limits.json'), JSON.stringify({ at: null, windows: [], attempted_at: now - 1000, error: 'fetch interrupted' }));
  assert.equal((await build({ env: w.env, now })).providers.find(p => p.name === 'claude-plan').account_read, undefined);
  // No CLI login is no account to read, not a failing read.
  write(join(w.cache, 'claude-plan-limits.json'), JSON.stringify({ at: null, windows: [], attempted_at: now - 60_000, error: 'credential unavailable' }));
  assert.equal((await build({ env: w.env, now })).providers.find(p => p.name === 'claude-plan').account_read, undefined);
  rmSync(join(w.cache, 'claude-rate-limits.json'));
  assert.equal((await build({ env: w.env, now })).providers.find(p => p.name === 'claude-plan'), undefined, 'no phantom plan row');
});

test('account read: a failing read with no reading left is the plan\'s row, with the cause and no percentage', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(t), now = Date.now();
  fakeGh(w, { rateLimit: RATE() });
  write(w.config, JSON.stringify({ planFetchMinutes: 0 }));
  write(join(w.cache, 'claude-plan-limits.json'), JSON.stringify({ at: null, windows: [], attempted_at: now - 5 * 60_000, error: 'login refused' }));
  const data = await build({ env: w.env, now });
  const plan = data.providers.find(p => p.name === 'claude-plan');
  assert.deepEqual([plan.status, plan.windows, plan.account_read.error], ['ok', [], 'login refused']);
  assert.match(plain(renderPane(data, { width: 100, now })), /○ Claude Code plan  no data\n  account read failing 5m: login refused/);
  assert.equal(judge([plan]).level, 'none', 'no percentage is invented');
});

test('account read: a status-line reading of 0% with its reset ahead is an empty bar, never unavailable', async (t) => {
  const w = world(t), now = Date.now(), reset = now + 6 * 24 * HOUR;
  const file = write(join(w.cache, 'claude-rate-limits.json'), JSON.stringify({ at: now - 60_000, rate_limits: { seven_day: { used_percentage: 0, resets_at: Math.floor(reset / 1000) } } }));
  const plan = claudePlan({ file, cacheFile: join(w.cache, 'claude-plan-limits.json'), now });
  assert.deepEqual(plan.windows.map(x => [x.label, x.pct]), [['7d', 0]]);
  assert.equal(judge([plan]).level, 'ok');
  const pane = plain(renderPane({ providers: [plan] }, { width: 100, now }));
  assert.match(pane, /● Claude Code plan  0% · status line 1m ago\n +7d +░+ +0% +resets /);
  assert.deepEqual(headroomSnapshot({ providers: [plan] }, now).providers[0].windows.map(x => [x.label, x.pct]), [['7d', 0]]);
});
