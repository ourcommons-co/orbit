#!/usr/bin/env node
// tokens.mjs: Ops → TOKENS (docs/OPS-MENU.md, "TOKENS"). How close the operator is to the limits that can stall agent
// work, every provider in one pane. Spec: tests/ops-tokens.test.mjs.
//
//   Claude Code plan    the newer account fetch or status-line reading of its 5-hour and 7-day windows.
//                       claude/statusline-throttled.sh saves the local reading to claude-rate-limits.json.
//   Claude Code         token usage (input, cache creation, cache read, output) summed from the transcripts under
//                       ~/.claude/projects over 5 hours and 7 days, each assistant message once; against the
//                       machine file's budget, or a raw count when none is set (transcripts hold no plan limits).
//   Codex               the newer account fetch or newest rollout token_count event (windows and credits).
//   Antigravity         the Google subscription's model quota, `agy -p /usage` under the Router's google-sub worker
//                       home at most once per planFetchMinutes (ops/plan-limits.mjs); no row without that home.
//   GitHub              `gh api rate_limit` (core, graphql: hourly request ceilings, free) through a cache file read at
//                       most once every 60 seconds, and this month's Actions spend against its budget through its own
//                       cache at most every 15 minutes, for the machine file's github.enterprise or github.org: what
//                       the allowance covered (against github.includedUsd when set), any repository budgets, the
//                       split by repository and runner, and when the allowance and the budget run out at this pace.
//   Router paid budget  the machine-wide paid ledger (ops/router-usage.mjs), when it holds launches.
//   command providers   any the machine file adds: a command printing { name, windows: [...] } JSON.
//
// Budgets belong to accounts, not projects, so the config is a machine file: ~/.config/orbit/tokens.json, or
// $ORBIT_TOKENS_CONFIG. Nothing here is fatal: a source that cannot be read is "no data", "unavailable" or "broken"
// in the pane and the others still render.
//
// Usage: node tokens.mjs [--pane] [--about] [--width=N] [--row-file F] [--json]
//   prints the pane and writes "<level> <provider> <pct>" (or "warn codex on credits") to F, and HOME's
//   compact tokens.headroom.json beside it,
//   or "none" when no provider has a percentage; --about adds the description (the full-screen view's);
//   --json prints what was gathered instead of the pane.
import { paint as stylePaint } from './style.mjs';
import { spawn } from 'node:child_process';
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_PLAN_FETCH_MINUTES, antigravityQuotaFile, antigravityWorkerHome, fetchAntigravityQuota, fetchPlanLimits,
  planCacheFile, readAntigravityQuota, readPlanCache } from './plan-limits.mjs';

import { writeAtomic } from '../plugin/lib/state.mjs';
import { routerUsage } from './router-usage.mjs';

const HOUR = 3600_000, DAY = 24 * HOUR, WEEK = 7 * DAY;
const GH_TTL = 60_000;
// GitHub updates billing at most hourly and the detailed usage report is large: read it at most every 15 minutes.
const GH_BILLING_TTL = 15 * 60_000;
// Resets of one window further apart than this are a disagreement, not the two readings' own timing.
const RESET_DISAGREE = 5 * 60_000;
const GH_OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const DEFAULT_TIMEOUT = 5000;
const TAIL = 1 << 20;   // a rollout's last MB holds its newest token_count events

/** Where everything is read from; every path follows the given environment's HOME. */
export function paths(env = process.env) {
  const home = env.HOME || homedir();
  return {
    home,
    config: env.ORBIT_TOKENS_CONFIG || join(home, '.config', 'orbit', 'tokens.json'),
    cache: join(home, '.cache', 'orbit'),
    codex: env.OPS_CODEX_SESSIONS || join(env.CODEX_HOME || join(home, '.codex'), 'sessions'),
    projects: join(env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects'),
  };
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const pctOf = (used, limit) => (isNum(used) && isNum(limit) && limit > 0 ? Math.round((used / limit) * 100) : null);
const isPct = (v) => isNum(v) && v > 0 && v <= 100;
/** Epoch seconds, epoch milliseconds or an ISO string -> epoch milliseconds, or null. */
const toMs = (v) => (isNum(v) ? (v < 1e12 ? v * 1000 : v) : typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : null);

/**
 * The machine file: thresholds (80 and 95 when unset), per-provider budgets and command providers. Its `accounts` key
 * is retired and ignored (BF-MX3WI4TYVTEF): DeepSeek's, Reflection's and TypeSafe's stated allowances fed rows that no
 * longer exist, and a file written for an earlier release must still load clean.
 */
export function loadConfig(file) {
  const out = { warn: 80, stop: 95, planFetchMinutes: DEFAULT_PLAN_FETCH_MINUTES, budgets: {}, providers: [],
    github: { enterprise: null, org: null }, errors: [] };
  let j;
  try {
    j = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') out.errors.push(`${file}: ${e.code ? e.message : `not JSON (${e.message})`}`);
    return out;
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) { out.errors.push(`${file}: not a JSON object`); return out; }
  for (const k of ['warn', 'stop']) {
    if (j[k] === undefined) continue;
    if (isPct(j[k])) out[k] = j[k];
    else out.errors.push(`${file}: ${k} must be a percentage above 0, at most 100`);
  }
  if (j.planFetchMinutes !== undefined) {
    if (isNum(j.planFetchMinutes) && j.planFetchMinutes >= 0) out.planFetchMinutes = j.planFetchMinutes;
    else out.errors.push(`${file}: planFetchMinutes must be a non-negative number`);
  }
  if (j.budgets && typeof j.budgets === 'object' && !Array.isArray(j.budgets)) out.budgets = j.budgets;
  if (j.github !== undefined) {
    const g = j.github;
    if (!g || typeof g !== 'object' || Array.isArray(g)) out.errors.push(`${file}: github must be an object`);
    else {
      // github.billing is the older name of github.org: a machine file that has it keeps reading its organization.
      for (const [key, into, what] of [['enterprise', 'enterprise', 'enterprise slug'], ['billing', 'org', 'organization name'], ['org', 'org', 'organization name']]) {
        if (g[key] === undefined) continue;
        if (typeof g[key] === 'string' && GH_OWNER.test(g[key])) out.github[into] = g[key];
        else out.errors.push(`${file}: github.${key} must be a GitHub ${what}`);
      }
      if (g.includedUsd !== undefined) {
        if (isNum(g.includedUsd) && g.includedUsd > 0) out.github.includedUsd = g.includedUsd;
        else out.errors.push(`${file}: github.includedUsd must be a positive number of dollars`);
      }
    }
  }
  for (const p of Array.isArray(j.providers) ? j.providers : []) {
    if (p && typeof p.name === 'string' && p.name && typeof p.command === 'string' && p.command) {
      out.providers.push({ name: p.name, command: p.command, timeout_ms: isNum(p.timeout_ms) && p.timeout_ms > 0 ? p.timeout_ms : DEFAULT_TIMEOUT });
    } else {
      out.errors.push(`${file}: a provider needs a name and a command`);
    }
  }
  return out;
}

/** A window's span in minutes as a label: 300 -> 5h, 10080 -> 7d. */
function span(minutes) {
  if (!isNum(minutes) || minutes <= 0) return 'window';
  if (minutes % 1440 === 0) return `${minutes / 1440}d`;
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes}m`;
}

/** A used percentage and its reset as a window; once the reset has passed the reading says nothing. */
function pctWindow(label, used, resetsAt, now) {
  if (resetsAt && resetsAt <= now) return { label, pct: null, resets_at: resetsAt, note: 'reset since the last reading' };
  return { label, pct: used, resets_at: resetsAt };
}

/** The last token_count event with rate limits in a rollout's tail, or null. */
function lastRateLimits(file, mtimeMs) {
  let text;
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size, len = Math.min(size, TAIL), buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, size - len);
    text = buf.toString('utf8');
  } finally {
    closeSync(fd);
  }
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (!lines[i].includes('"token_count"')) continue;
    let e;
    try { e = JSON.parse(lines[i]); } catch { continue; }
    const rl = e?.payload?.type === 'token_count' ? e.payload.rate_limits : null;
    if (rl && (rl.primary || rl.secondary)) return { rl, at: Date.parse(e.timestamp) || mtimeMs };
  }
  return null;
}

/** Codex: the newer account reading or latest rollout rate limits this week, or "no data". */
export function codexLimits({ root, cacheFile, now = Date.now() }) {
  return newerPlan(codexLocal({ root, now }), cacheFile, 'codex', now);
}
function codexLocal({ root, now }) {
  const base = { name: 'codex', title: 'Codex', windows: [] };
  const files = [];
  const list = (dir) => { try { return readdirSync(dir); } catch { return []; } };
  for (const y of list(root).filter((n) => /^\d{4}$/.test(n))) {
    for (const m of list(join(root, y)).filter((n) => /^\d{2}$/.test(n))) {
      for (const d of list(join(root, y, m)).filter((n) => /^\d{2}$/.test(n))) {
        if (new Date(Number(y), Number(m) - 1, Number(d)).getTime() < now - WEEK - DAY) continue;
        for (const f of list(join(root, y, m, d))) {
          if (!/^rollout-.*\.jsonl$/.test(f)) continue;
          const file = join(root, y, m, d, f);
          try { const { mtimeMs } = statSync(file); if (now - mtimeMs <= WEEK) files.push({ file, mtimeMs }); } catch { /* gone */ }
        }
      }
    }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const { file, mtimeMs } of files.slice(0, 50)) {
    let found;
    try { found = lastRateLimits(file, mtimeMs); } catch { continue; }
    if (!found) continue;
    const windows = [];
    for (const w of [found.rl.primary, found.rl.secondary]) {
      if (!w || !isNum(w.used_percent)) continue;
      const reset = isNum(w.resets_at) ? w.resets_at * 1000 : isNum(w.resets_in_seconds) ? found.at + w.resets_in_seconds * 1000 : null;
      windows.push(pctWindow(span(w.window_minutes), w.used_percent, reset, now));
    }
    if (windows.length) {
      const raw = found.rl.credits;
      let credits = null;
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const balance = typeof raw.balance === 'string' && raw.balance.trim() ? Number(raw.balance) : raw.balance;
        credits = {
          has_credits: raw.has_credits === true,
          unlimited: raw.unlimited === true,
          balance: isNum(balance) && balance >= 0 ? balance : null,
        };
      }
      return {
        ...base, status: 'ok', source: 'rollout', as_of: found.at, windows, credits,
        rate_limit_reached_type: found.rl.rate_limit_reached_type ?? null,
        spend_control_reached: found.rl.spend_control_reached ?? null,
      };
    }
  }
  return { ...base, status: 'nodata', note: files.length ? 'its sessions this week recorded no rate limits' : 'no Codex session this week' };
}

/** Every transcript under projects written in the last week: the sessions, and their subagents' beside them. */
function transcripts(projects, now) {
  const files = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (depth < 3 && e.name !== 'memory') walk(p, depth + 1); continue; }
      if (!e.name.endsWith('.jsonl')) continue;
      try { const st = statSync(p); if (now - st.mtimeMs <= WEEK) files.push({ path: p, size: st.size, mtimeMs: st.mtimeMs }); } catch { /* gone */ }
    }
  };
  walk(projects, 0);
  return files;
}

const USAGE_CACHE_VERSION = 1;
/** The kept per-transcript messages, `{ <path>: { size, mtimeMs, entries: [[key, at, tokens]] } }`; anything unreadable is none. */
function readUsageCache(file) {
  try {
    const j = JSON.parse(readFileSync(file, 'utf8'));
    if (j?.version !== USAGE_CACHE_VERSION || !j.files || typeof j.files !== 'object' || Array.isArray(j.files)) return {};
    return Object.fromEntries(Object.entries(j.files).filter(([, f]) => isNum(f?.size) && isNum(f?.mtimeMs) && Array.isArray(f?.entries)
      && f.entries.every(e => Array.isArray(e) && typeof e[0] === 'string' && isNum(e[1]) && isNum(e[2]))));
  } catch { return {}; }
}
/** One transcript's counted assistant messages, `[key, at, tokens]` each (the largest count per message), or null when it cannot be read. */
function transcriptUsage(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return null; }
  const byMessage = new Map();
  for (const line of text.split('\n')) {
    if (!line.includes('"usage"') || !line.includes('"assistant"')) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const m = e?.message;
    if (e.type !== 'assistant' || !m?.usage || m.model === '<synthetic>') continue;
    const at = Date.parse(e.timestamp);
    if (!isNum(at)) continue;
    const u = m.usage;
    const values = [u.input_tokens ?? 0, u.cache_creation_input_tokens ?? 0, u.cache_read_input_tokens ?? 0, u.output_tokens ?? 0];
    if (!values.every(v => isNum(v) && v >= 0)) continue;
    const tokens = values.reduce((a, b) => a + b, 0);
    const key = m.id || e.requestId || e.uuid || `${file}:${at}`;
    const was = byMessage.get(key);
    if (!was || tokens > was.tokens) byMessage.set(key, { at, tokens });
  }
  return [...byMessage].map(([key, { at, tokens }]) => [key, at, tokens]);
}

/**
 * Claude Code: tokens used over 5 hours and 7 days. A message spans several transcript entries (one per content
 * block) and a resumed session repeats earlier ones, so each message id counts once; synthetic ones carry no usage.
 */
export function claudeUsage({ projects, now = Date.now(), budgets = {}, cacheFile = null }) {
  const base = { name: 'claude', title: 'Claude Code', unit: 'tokens', windows: [] };
  const byMessage = new Map();
  // Each transcript's counted messages are kept by the file's size and modification time, so a poll reads only the
  // transcripts written since the last one: every open menu re-read a week of them every ten seconds
  // (docs/research/machine-throttle.md). The totals are the same as a full read's; nothing is shown older.
  const kept = cacheFile ? readUsageCache(cacheFile) : {}, next = {};
  let changed = false;
  for (const { path: file, size, mtimeMs } of transcripts(projects, now)) {
    const was = kept[file];
    let entries = was && was.size === size && was.mtimeMs === mtimeMs ? was.entries : null;
    if (!entries) {
      const read = transcriptUsage(file);
      if (!read) continue;
      entries = read; changed = true;
    }
    entries = entries.filter(([, at]) => now - at <= WEEK);
    next[file] = { size, mtimeMs, entries };
    for (const [key, at, tokens] of entries) {
      const seen = byMessage.get(key);
      if (!seen || tokens > seen.tokens) byMessage.set(key, { at, tokens });
    }
  }
  if (cacheFile && (changed || Object.keys(kept).length !== Object.keys(next).length)) {
    try { mkdirSync(dirname(cacheFile), { recursive: true }); writeAtomic(cacheFile, `${JSON.stringify({ version: USAGE_CACHE_VERSION, files: next })}\n`); }
    catch { /* a cache that cannot be written costs the next poll a full read, nothing else */ }
  }
  if (!byMessage.size) return { ...base, status: 'nodata', note: 'no Claude Code transcript this week' };
  let h5 = 0, d7 = 0;
  for (const { at, tokens } of byMessage.values()) {
    d7 += tokens;
    if (now - at <= 5 * HOUR) h5 += tokens;
  }
  const window = (label, used) => {
    const limit = isNum(budgets?.[label]) && budgets[label] > 0 ? budgets[label] : null;
    return { label, used, limit, pct: pctOf(used, limit) };
  };
  return { ...base, status: 'ok', windows: [window('5h', h5), window('7d', d7)].map(w => ({ ...w, source: 'transcripts', as_of: now })) };
}

/** Claude Code's real plan limits: the newer account or status-line reading, null until either is available. */
export function claudePlan({ file, cacheFile, now = Date.now() }) {
  return newerPlan(claudeLocal({ file, now }), cacheFile, 'claude', now);
}
function newerPlan(local, cacheFile, provider, now) {
  const cached = readPlanCache(cacheFile), fetched = cached?.windows.length ? cached : null;
  const name = provider === 'claude' ? 'claude-plan' : 'codex', title = provider === 'claude' ? 'Claude Code plan' : 'Codex';
  const chosen = !fetched || (isNum(local?.as_of) && local.as_of >= fetched.at) ? local
    : { ...fetched, name, title, status: 'ok', source: 'account', as_of: fetched.at,
      windows: fetched.windows.map(w => pctWindow(w.label, w.pct, w.resets_at, now)) };
  // The newest account read failed: said beside whatever reading is shown, and alone when there is none.
  const failing = accountFailing(cached, now);
  if (!chosen) return failing ? { name, title, status: 'ok', windows: [], account_read: failing } : chosen;
  const disagree = resetsDisagree(fetched, local, now);
  const { attempted_at: _attempted, error: _error, ...shown } = chosen;
  return { ...shown, windows: chosen.windows.map(w => ({ ...w, source: chosen.source, as_of: chosen.as_of ?? null })),
    ...(disagree.length ? { resets_disagree: disagree } : {}), ...(failing ? { account_read: failing } : {}) };
}
/**
 * The newest attempt's failure, or null. Another pane's fetch in flight writes "fetch interrupted" before it asks, and a
 * machine with no CLI login has no account to read ("credential unavailable"): neither is a read that failed.
 */
function accountFailing(c, now) {
  if (!c?.error || !isNum(c.attempted_at) || c.error === 'credential unavailable') return null;
  if (/interrupted$/.test(c.error) && now - c.attempted_at < 60_000) return null;
  return { error: c.error, attempted_at: c.attempted_at };
}

/**
 * Antigravity: the Google subscription's quota as `agy -p /usage` last reported it (ops/plan-limits.mjs). The row's
 * windows are the Gemini Models group's, 5h then 7d; every other group the report printed is kept in `groups` for the
 * pane. A reading whose reset has passed says nothing; without a good reading the provider is unavailable with the
 * reason, never 0%. No row at all without the Router's google-sub worker home.
 */
export function antigravityQuota({ cacheFile, home, now = Date.now(), minutes = DEFAULT_PLAN_FETCH_MINUTES }) {
  if (!home || !existsSync(home)) return null;
  const base = { name: 'antigravity', title: 'Antigravity', windows: [] };
  const c = readAntigravityQuota(cacheFile);
  const failing = c?.error && isNum(c.attempted_at) && !(/interrupted$/.test(c.error) && now - c.attempted_at < 60_000) ? c.error : null;
  if (!c?.at) {
    const why = failing ?? (!(minutes > 0) ? 'quota read off (planFetchMinutes is 0)' : 'quota not read yet');
    return { ...base, status: 'unavailable', note: why };
  }
  const read = g => g.windows.map(w => ({ ...pctWindow(w.label, w.pct, w.resets_at, now), source: 'agy /usage', as_of: c.at }));
  const gemini = c.groups.find(g => g.name === 'Gemini Models');
  return { ...base, status: 'ok', source: 'agy /usage', as_of: c.at, windows: gemini ? read(gemini) : [],
    groups: c.groups.filter(g => g !== gemini).map(g => ({ name: g.name, windows: read(g) })),
    ...(failing ? { account_read: { error: failing, attempted_at: c.attempted_at } } : {}) };
}
/** The windows whose account and local resets differ. A reset already past is an earlier window, not a disagreement. */
function resetsDisagree(account, local, now) {
  const out = [];
  for (const w of account?.windows ?? []) {
    const other = (local?.windows ?? []).find(x => x.label === w.label);
    if (!isNum(w.resets_at) || !isNum(other?.resets_at) || w.resets_at <= now || other.resets_at <= now) continue;
    if (Math.abs(w.resets_at - other.resets_at) > RESET_DISAGREE) out.push({ label: w.label, account: w.resets_at, local: other.resets_at, local_source: local.source });
  }
  return out;
}
function claudeLocal({ file, now }) {
  let j;
  try { j = JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
  const rl = j?.rate_limits;
  if (!rl || typeof rl !== 'object') return null;
  const windows = [];
  for (const [key, label] of [['five_hour', '5h'], ['seven_day', '7d']]) {
    const w = rl[key];
    if (w && isNum(w.used_percentage)) windows.push(pctWindow(label, w.used_percentage, toMs(w.resets_at), now));
  }
  if (!windows.length) return null;
  return { name: 'claude-plan', title: 'Claude Code plan', status: 'ok', source: 'status line', as_of: toMs(j.at), windows };
}

/** Run a command with a timeout, killing its whole process group when it runs over. */
function runCommand(cmd, args, { env, timeout = DEFAULT_TIMEOUT }) {
  return new Promise((done) => {
    let child, out = '', err = '', settled = false, timer = null;
    const finish = (r) => { if (settled) return; settled = true; clearTimeout(timer); done(r); };
    try {
      child = spawn(cmd, args, { env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      finish({ ok: false, error: e.message });
      return;
    }
    timer = setTimeout(() => {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
      finish({ ok: false, error: `timed out after ${timeout} ms` });
    }, timeout);
    const collect = (kind, d) => {
      if (settled) return;
      if (out.length + err.length + d.length > 4 * 1024 * 1024) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
        finish({ ok: false, error: 'provider output exceeds 4 MiB' });
      } else if (kind === 'out') out += d; else err += d;
    };
    child.stdout.on('data', d => collect('out', d));
    child.stderr.on('data', d => collect('err', d));
    child.on('error', (e) => finish({ ok: false, error: e.code === 'ENOENT' ? `${cmd} not found` : e.message }));
    child.on('close', (code) => finish(code === 0 ? { ok: true, stdout: out } : { ok: false, error: err.trim().split('\n')[0] || `exit ${code}` }));
  });
}

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

/** The calendar month GitHub bills in (UTC): its year, month (1-12) and the instant the next one starts. */
export function billingMonth(now) {
  const d = new Date(now);
  const year = d.getUTCFullYear(), month = d.getUTCMonth() + 1;
  return { year, month, period: `${year}-${String(month).padStart(2, '0')}`, resets_at: Date.UTC(year, month, 1) };
}

/** Dollars as GitHub bills them: whole when whole, else to the cent. */
export const usd = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const cents = (n) => Math.round(n * 100) / 100;

/** What the machine file bills against: the enterprise first, else the organization, else nothing. */
export function billingScope(github = {}) {
  if (github?.enterprise) return { kind: 'enterprise', name: github.enterprise, path: `enterprises/${github.enterprise}` };
  if (github?.org) return { kind: 'organization', name: github.org, path: `organizations/${github.org}` };
  return null;
}

/** Rows' gross and net amounts summed under key(row), most used first (ties by name, so a reading repeats). */
function amountsBy(rows, key, name) {
  const sums = new Map();
  for (const r of rows) {
    const k = key(r);
    if (typeof k !== 'string' || !k) continue;
    const was = sums.get(k) ?? { gross: 0, net: 0 };
    sums.set(k, { gross: was.gross + (isNum(r.grossAmount) ? r.grossAmount : 0), net: was.net + (isNum(r.netAmount) ? r.netAmount : 0) });
  }
  return [...sums].map(([k, { gross, net }]) => ({ [name]: k, gross: cents(gross), net: cents(net) }))
    .sort((a, b) => b.gross - a.gross || b.net - a.net || a[name].localeCompare(b[name]));
}

// A budget that stops usage, reached. GitHub's default organization budget is $0 with usage stopped: nothing billed
// then is included minutes, not spent. GitHub's budgets apply to metered usage, so net is what counts.
const budgetSpent = (b, net) => b?.prevent_further_usage === true && isNum(b?.budget_amount) && net >= b.budget_amount && net > 0;

/**
 * The Actions budgets of single repositories, each against its own net. GitHub's budget_entity_name for one is "the
 * repository name, or owner/repo" (docs.github.com/en/rest/billing/budgets); usage rows name it bare, beside the owner.
 */
function repositoryBudgets(budgets, usageRows) {
  const lower = (v) => String(v ?? '').toLowerCase();
  return budgets.filter(x => x?.budget_product_sku === 'actions' && x?.budget_scope === 'repository'
      && typeof x.budget_entity_name === 'string' && x.budget_entity_name && isNum(x.budget_amount)).map(x => {
    const [name, owner] = lower(x.budget_entity_name).split('/').reverse();
    const net = cents(usageRows.filter(r => lower(r.repositoryName) === name && (!owner || !r.organizationName || lower(r.organizationName) === owner))
      .reduce((n, r) => n + (isNum(r.netAmount) ? r.netAmount : 0), 0));
    return { repo: x.budget_entity_name, net, budget: x.budget_amount, blocked: budgetSpent(x, net) };
  });
}

/** The repository budget naming owner/name, under this billing scope; a bare name is only this organization's own. */
export function repositoryBudget(reading, scope, repository) {
  const [name, owner] = String(repository ?? '').toLowerCase().split('/').reverse();
  if (!name || !owner || (scope?.kind === 'organization' && scope.name.toLowerCase() !== owner)) return null;
  return (reading?.repo_budgets ?? []).find(b => [name, `${owner}/${name}`].includes(b.repo.toLowerCase())) ?? null;
}

/** One month's three billing answers as a reading, or { error } saying which was unusable. */
export function billingReading({ summary, budgets, usage }, kind) {
  if (!Array.isArray(summary?.usageItems)) return { error: 'the billing summary has no usageItems' };
  if (!Array.isArray(budgets?.budgets)) return { error: 'the billing budgets answer has no budgets' };
  if (!Array.isArray(usage?.usageItems)) return { error: 'the billing usage has no usageItems' };
  const actions = (rows) => rows.filter(r => String(r?.product ?? '').toLowerCase() === 'actions');
  const rows = actions(summary.usageItems);
  const sum = (field) => cents(rows.reduce((n, r) => n + (isNum(r[field]) ? r[field] : 0), 0));
  const net = sum('netAmount');
  const b = budgets.budgets.find(x => x?.budget_product_sku === 'actions' && x?.budget_scope === kind);
  const budget = isNum(b?.budget_amount) ? b.budget_amount : null;
  const usageRows = actions(usage.usageItems);
  return { reading: { gross: sum('grossAmount'), discount: sum('discountAmount'), net, budget, blocked: budgetSpent(b, net),
    by_repo: amountsBy(usageRows, r => r.repositoryName, 'repo'), by_sku: amountsBy(rows, r => r.sku, 'sku'),
    repo_budgets: repositoryBudgets(budgets.budgets, usageRows) } };
}

/** The billing answers for a month, all budget pages before usage, stopping at the first failure. */
async function fetchBilling(gh, env, scope, year, month) {
  const answers = {};
  const query = `year=${year}&month=${month}`;
  for (const [name, path] of [['summary', `${scope.path}/settings/billing/usage/summary?${query}`],
    ['budgets', `${scope.path}/settings/billing/budgets`], ['usage', `${scope.path}/settings/billing/usage?${query}`]]) {
    for (let page = 1; ; page++) {
      const r = await runCommand(gh, ['api', page === 1 ? path : `${path}?page=${page}`], { env });
      if (!r.ok) return { error: r.error };
      let answer;
      try { answer = JSON.parse(r.stdout); } catch { return { error: `the billing ${name} printed no JSON` }; }
      if (name !== 'budgets') { answers[name] = answer; break; }
      if (!Array.isArray(answer?.budgets)) return { error: 'the billing budgets answer has no budgets' };
      if (page === 1) answers.budgets = { budgets: [] };
      answers.budgets.budgets.push(...answer.budgets);
      if (answer.has_next_page !== true) break;
      if (page === 20) return { error: 'the billing budgets answer exceeds the 20-page bound' };
    }
  }
  return billingReading(answers, scope.kind);
}

/**
 * Actions billing for a scope, through its own cache file: gh runs when the last attempt, good or not, is 15 minutes
 * old, the month has changed or the scope has, and never with cachedOnly. A failed read keeps the last good reading of
 * this month and says why; { reading: null } means none. A new month is a new bill, so last month's says nothing.
 */
export async function actionsBilling({ file, scope, env = process.env, now = Date.now(), cachedOnly = false }) {
  const { year, month, period } = billingMonth(now);
  let cache = readJson(file);
  if (cache?.scope !== scope.path) cache = null;
  if (!cachedOnly && !(isNum(cache?.at) && now - cache.at < GH_BILLING_TTL && cache.period === period)) {
    const { reading, error } = await fetchBilling(env.ORBIT_TOKENS_GH || 'gh', env, scope, year, month);
    cache = { at: now, period, scope: scope.path, reading: reading ? { ...reading, at: now, period } : cache?.reading ?? null, error: error ?? null };
    try { writeAtomic(file, `${JSON.stringify(cache)}\n`); } catch { /* the next build asks again */ }
  }
  return { reading: cache?.reading?.period === period ? cache.reading : null, error: cache?.error ?? null };
}

const RUNNER = { actions_macos: 'macOS', actions_linux: 'Linux', actions_windows: 'Windows' };
/** The runner split of by_sku, named for the operator: what billed anything and ran a job (storage is no runner). */
const runnerName = (sku) => RUNNER[sku] ?? sku.replace(/^actions_/, '');
const runnerSplit = (bySku = []) => bySku.filter(s => s.net > 0 && s.sku !== 'actions_storage').map(s => [runnerName(s.sku), s.net]);
/** One split row: what it used, and what was billed for it once the allowance no longer covers it. */
function usedText(name, { gross, net }) {
  const used = gross ?? net;
  return `${name} ${usd(used)}${net > 0 && gross !== undefined ? ` (${usd(net)} net)` : ''}`;
}
/** Rows that used or billed anything, most used first: a reading cached before gross was kept holds net alone. */
const usedRows = (rows = []) => rows.filter(r => (r.gross ?? r.net) > 0 || r.net > 0)
  .sort((a, b) => (b.gross ?? b.net) - (a.gross ?? a.net));

/**
 * What the allowance has covered this month, as far as its size is known: { covered, included, pct }, or null when it
 * covered nothing and has no size. The figure is the discount, since that is the allowance actually drawn.
 */
export function allowanceOf(reading, includedUsd) {
  const covered = isNum(reading?.discount) ? reading.discount : 0;
  const included = isNum(includedUsd) ? includedUsd : null;
  if (included === null && covered <= 0) return null;
  return { covered, included, pct: pctOf(covered, included) };
}

/**
 * When the allowance and the budget run out at this month's pace, from gross spend per elapsed day: instants, each past
 * the reset when it lasts the month, null when unknown; or null under a day in, too early to mean anything. The budget
 * draws only once the allowance is gone, so it ends at their sum. With no key, net above 0 means the discount is the
 * whole allowance, so its size shows; before then neither end is known.
 */
export function actionsRunOut(reading, includedUsd, at) {
  const { year, month } = billingMonth(at);
  const start = Date.UTC(year, month - 1, 1), elapsed = at - start;
  if (elapsed < DAY || !isNum(reading?.gross) || reading.gross <= 0) return null;
  const size = isNum(includedUsd) ? includedUsd : reading.net > 0 ? reading.discount : null;
  const instant = (dollars) => Math.round(start + (dollars / reading.gross) * elapsed);
  const allowance_at = size === null ? null : instant(size);
  const budget_at = size === null || !isNum(reading.budget) ? null : instant(size + reading.budget);
  return allowance_at === null ? null : { allowance_at, budget_at };
}

/** One read of GitHub's hourly API pools. */
async function readGithub(env, now) {
  const gh = env.ORBIT_TOKENS_GH || 'gh';
  const rate = await runCommand(gh, ['api', 'rate_limit'], { env });
  if (!rate.ok) return { at: now, rate_limit: null, error: rate.error };
  try { return { at: now, rate_limit: JSON.parse(rate.stdout), error: null }; } catch { return { at: now, rate_limit: null, error: 'gh api rate_limit printed no JSON' }; }
}

/** GitHub headroom: the API pools through cacheFile, gh only when it is a minute old or more; Actions spend beside it. */
export async function githubLimits({ cacheFile, env = process.env, now = Date.now(), github = {} }) {
  const base = { name: 'github', title: 'GitHub', windows: [] };
  let cache = readJson(cacheFile);
  if (!cache || !isNum(cache.at) || !(now - cache.at < GH_TTL)) {
    cache = await readGithub(env, now);
    try { writeAtomic(cacheFile, `${JSON.stringify(cache)}\n`); } catch { /* the next build asks again */ }
  }
  const rateNote = cache.error || !cache.rate_limit ? cache.error || 'no rate limit read' : null;
  const windows = [];
  for (const key of ['core', 'graphql']) {
    const r = cache.rate_limit?.resources?.[key];
    if (!r || !isNum(r.limit) || !isNum(r.remaining)) continue;
    const used = r.limit - r.remaining;
    windows.push({ label: key, used, limit: r.limit, pct: pctOf(used, r.limit), resets_at: toMs(r.reset), source: 'gh', as_of: cache.at });
  }
  const scope = billingScope(github);
  if (!scope) {
    if (rateNote) return { ...base, status: 'unavailable', note: rateNote };
    return { ...base, status: windows.length ? 'ok' : 'unavailable',
      note: windows.length ? 'set github.enterprise or github.org in ~/.config/orbit/tokens.json for Actions spend' : 'gh api rate_limit had no core or graphql', as_of: cache.at, windows };
  }
  const { reading, error } = await actionsBilling({ file: join(dirname(cacheFile), 'tokens-gh-billing.json'), scope, env, now });
  const notes = [rateNote];
  if (!reading) notes.push(`Actions spend unavailable: ${error ?? 'not read yet'}`);
  else if (error) notes.push(`Actions spend read ${age(Math.max(0, now - reading.at))} ago: ${error}`);
  let actions;
  if (reading) {
    const { gross, discount, net, budget, blocked, by_repo, by_sku, repo_budgets = [] } = reading;
    const { resets_at } = billingMonth(now);
    actions = { gross, discount, net, budget, blocked, by_repo, by_sku, repo_budgets };
    const allowance = allowanceOf(reading, github?.includedUsd);
    // No owner: the allowance is no budget, and it warns only, since paid usage starts there and nothing stops.
    if (allowance) windows.push({ label: 'allowance', used: allowance.covered, limit: allowance.included, pct: allowance.pct, warn_only: true, source: 'billing', as_of: reading.at,
      ...(allowance.included === null ? { spend: `${usd(allowance.covered)} covered`, note: 'set github.includedUsd for a percentage' }
        : { spend: `${usd(allowance.covered)} of ${usd(allowance.included)}`, resets_at }) });
    windows.push({ label: 'actions $', used: net, limit: budget, pct: pctOf(net, budget), resets_at, blocked,
      spend: budget === null ? usd(net) : `${usd(net)} of ${usd(budget)}`, owner: scope.name,
      skus: Object.fromEntries(runnerSplit(by_sku)), source: 'billing', as_of: reading.at });
    for (const b of repo_budgets) windows.push({ label: 'repo budget', used: b.net, limit: b.budget, pct: pctOf(b.net, b.budget), resets_at, blocked: b.blocked,
      spend: `${b.repo} ${usd(b.net)} of ${usd(b.budget)}`, owner: b.repo, skus: {}, source: 'billing', as_of: reading.at });
  }
  const note = notes.filter(Boolean).join(' · ') || undefined;
  // A failed read shows the last good reading and no estimate: its pace is as old as it is.
  const run_out = reading && !error ? actionsRunOut(reading, github?.includedUsd, reading.at) : null;
  return { ...base, status: windows.length ? 'ok' : 'unavailable', note, as_of: cache.at, windows, ...(actions ? { actions } : {}), ...(run_out ? { run_out } : {}) };
}

/** A command provider from the machine file: its JSON windows, or "broken" with why. */
export async function commandProvider(p, { budgets = {}, env = process.env, now = Date.now() } = {}) {
  const base = { name: p.name, title: p.name, windows: [] };
  const r = await runCommand('sh', ['-c', p.command], { env, timeout: p.timeout_ms ?? DEFAULT_TIMEOUT });
  if (!r.ok) return { ...base, status: 'broken', note: r.error };
  let j;
  try { j = JSON.parse(r.stdout); } catch { return { ...base, status: 'broken', note: 'printed no JSON' }; }
  if (!j || !Array.isArray(j.windows)) return { ...base, status: 'broken', note: 'its JSON has no windows list' };
  const own = budgets?.[p.name] ?? {};
  const windows = [];
  for (const w of j.windows) {
    if (!w || typeof w.label !== 'string' || !w.label) continue;
    const limit = isNum(w.limit) && w.limit > 0 ? w.limit : isNum(own[w.label]) && own[w.label] > 0 ? own[w.label] : null;
    const pct = isNum(w.pct) ? Math.round(w.pct) : pctOf(w.used, limit);
    windows.push({ label: w.label, used: isNum(w.used) ? w.used : null, limit, pct, resets_at: toMs(w.resets_at), source: 'command', as_of: now });
  }
  return { ...base, title: typeof j.name === 'string' && j.name ? j.name : p.name, status: 'ok', windows };
}

const ROUTER_PROVIDERS = new Set(['router']);
/** What happens when a provider's window reaches 100%: the outcome decides whether to dispatch. */
export function atLimit(p) {
  if (p.name === 'codex') {
    if (p.credits?.has_credits === true) return { outcome: 'credits', text: p.credits.unlimited ? 'then credits · unlimited'
      : isNum(p.credits.balance) ? `then credits · ${num(p.credits.balance)} left` : 'then credits' };
    return { outcome: 'stops', text: 'then stops' };
  }
  if (p.name === 'claude-plan' || p.name === 'claude') return { outcome: 'stops', text: 'then stops' };
  if (ROUTER_PROVIDERS.has(p.name)) return { outcome: 'falls-back', text: 'then subscriptions' };
  // A spent Gemini quota leaves Antigravity's other model groups, and the Router's other providers, to the work.
  if (p.name === 'antigravity') return { outcome: 'falls-back', text: 'then other models' };
  return { outcome: 'unknown', text: '' };
}

/** The compact headroom HOME reads: each provider's windows, its level and its outcome at 100%. No secrets: the
 * same facts the pane shows. Written beside the row file by the menu's existing ten-second build. */
export function headroomSnapshot(data, now = Date.now()) {
  const keep = w => ({ label: w.label, pct: isNum(w.pct) ? w.pct : null, used: isNum(w.used) ? w.used : null,
    limit: isNum(w.limit) ? w.limit : null, resets_at: isNum(w.resets_at) ? w.resets_at : null,
    ...(!w.owner && w.spend ? { spend: w.spend } : {}),
    ...(w.warn_only ? { warn_only: true } : {}),
    ...(w.owner ? { owner: w.owner, blocked: w.blocked === true, spend: w.spend ?? null, skus: w.skus ?? {} } : {}) });
  return { version: 1, at: now, warn: data.warn ?? 80, stop: data.stop ?? 95, providers: (data.providers ?? []).map(p => ({
    name: p.name, title: p.title, status: p.status, note: p.note ?? null, as_of: isNum(p.as_of) ? p.as_of : null,
    ...(p.summary ? { summary: p.summary } : {}),
    ...(p.account_read ? { account_read: { error: p.account_read.error, attempted_at: p.account_read.attempted_at } } : {}),
    level: judge([p], data).level, at_limit: atLimit(p), windows: (p.windows ?? []).map(keep),
  })) };
}

/** The row: the highest severity, then percentage. Codex credits can keep a full plan running. */
export function judge(providers, { warn = 80, stop = 95 } = {}) {
  let worst = null;
  const severity = { ok: 0, warn: 1, stop: 2 };
  for (const p of providers) {
    const pcts = (p.windows ?? []).map(w => w.pct).filter(isNum);
    // A spent budget that stops usage is a stop whatever the thresholds; past a $0 budget it has no percentage.
    const blocked = (p.windows ?? []).some(w => w.blocked === true);
    if (!pcts.length && !blocked) continue;
    const pct = Math.round(Math.max(...pcts, ...(blocked ? [100] : [])));
    // A warn_only window can raise the row to warn and never to stop: nothing stops when it fills.
    const hard = Math.round(Math.max(...(p.windows ?? []).filter(w => !w.warn_only).map(w => w.pct).filter(isNum)));
    // has_credits is Codex's availability decision; balance is only a display amount.
    // Explicit stops take precedence, even when the snapshot still has a positive balance.
    const canUseCredits = p.name === 'codex' && p.credits?.has_credits === true
      && p.rate_limit_reached_type == null && p.spend_control_reached == null;
    const onCredits = canUseCredits && pct >= 100;
    const level = blocked ? 'stop' : hard >= stop ? (canUseCredits ? 'warn' : 'stop') : onCredits || pct >= warn ? 'warn' : 'ok';
    const candidate = { level, provider: p.name, pct, ...(onCredits ? { on_credits: true } : {}) };
    if (!worst || severity[level] > severity[worst.level] || (level === worst.level && pct > worst.pct)) worst = candidate;
  }
  return worst ?? { level: 'none', provider: null, pct: null };
}

/** Everything the pane shows: the machine file, then every provider, local files first. */
export async function build({ env = process.env, now = Date.now(), planFetch = {} } = {}) {
  const at = paths(env);
  const config = loadConfig(at.config);
  // Ops already builds this pane in a background process on launch and every ten seconds.
  // The account fetches share that build, with their own much longer, cross-process interval.
  await Promise.all([fetchPlanLimits({ ...planFetch, env, now, cache: at.cache, minutes: config.planFetchMinutes }),
    fetchAntigravityQuota({ ...planFetch.antigravity, env, now, cache: at.cache, minutes: config.planFetchMinutes })]);
  const local = [
    claudePlan({ file: join(at.cache, 'claude-rate-limits.json'), cacheFile: planCacheFile(at.cache, 'claude'), now }),
    claudeUsage({ projects: at.projects, now, budgets: config.budgets.claude, cacheFile: join(at.cache, 'tokens-usage.json') }),
    codexLimits({ root: at.codex, cacheFile: planCacheFile(at.cache, 'codex'), now }),
    antigravityQuota({ cacheFile: antigravityQuotaFile(at.cache), home: antigravityWorkerHome(env), now, minutes: config.planFetchMinutes }),
  ].filter(Boolean);
  const remote = await Promise.all([
    githubLimits({ cacheFile: join(at.cache, 'tokens-gh.json'), env, now, github: config.github }),
    routerUsage({ env, now }),
    ...config.providers.map((p) => commandProvider(p, { budgets: config.budgets, env, now })),
  ]);
  const providers = [...local, ...remote.flat()];
  return { config: at.config.replace(at.home, '~'), warn: config.warn, stop: config.stop, errors: config.errors, providers, row: judge(providers, config) };
}

const num = (n) => (n < 1e3 ? String(n) : n < 1e6 ? `${(n / 1e3).toFixed(1)}K` : n < 1e9 ? `${(n / 1e6).toFixed(1)}M` : `${(n / 1e9).toFixed(1)}B`);
const pad = (n) => String(n).padStart(2, '0');
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A run-out instant in words, on GitHub's UTC billing calendar: ended, ends on a day, or lasts the month. */
function runOutText(name, ms, now) {
  if (!isNum(ms)) return '';
  const { resets_at } = billingMonth(now);
  if (ms >= resets_at) return `${name} lasts the month`;
  const d = new Date(ms);
  return `${name} ${ms <= now ? 'ended' : 'ends'} ${MONTH[d.getUTCMonth()]} ${d.getUTCDate()}`;
}
/** A time near now, either side: the clock within a day, the weekday and clock within a week, else the date. */
function when(ms, now) {
  const d = new Date(ms), clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (Math.abs(ms - now) < DAY) return clock;
  if (Math.abs(ms - now) < WEEK) return `${WEEKDAY[d.getDay()]} ${clock}`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Time left in its two largest units: 1d 19h, 3h 5m, 45m. */
function timeLeft(ms) {
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d ? `${d}d ${h % 24}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
const COLOR = { stop: 'boldFail', warn: 'boldWarn', ok: '32', none: 'dim' };
const BAR = { stop: 'fail', warn: 'warn', ok: '32' };
const STALE = 10 * 60_000;   // a reading older than this says how old it is
const MAX_BAR = 60;
/** The full-screen view's description (enter); the menu's preview has no room for it. */
const ABOUT = 'How close you are to the limits that can stall agent work: Claude Code\'s plan and token use, Codex\'s rate '
  + 'limits, Antigravity\'s Google subscription quota, the Router\'s paid budget, GitHub\'s API and Actions headroom, and any '
  + 'provider the machine file adds (~/.config/orbit/tokens.json: '
  + 'budgets, thresholds, commands). Each bar fills to its window\'s used percentage. Read from local files while the '
  + 'menu is open, gh at most once a minute and billing every 15; a reading more than 10 minutes old says how old it is. '
  + 'API/hr is GitHub\'s hourly request ceilings for the token: free, with nothing to use up.';

const cells = (s) => [...s].length;
/** One line from [text, colour] parts, cut to width columns with a closing … when it runs over. */
function paint(parts, width) {
  const total = parts.reduce((n, [t]) => n + cells(t), 0);
  let room = total > width ? Math.max(width - 1, 0) : width, out = '';
  for (const [t, color] of parts) {
    if (room <= 0) break;
    const s = [...t].slice(0, room).join('');
    room -= cells(s);
    if (s) out += color ? stylePaint(color, s) : s;
  }
  return total > width ? `${out}…` : out;
}
/** How long ago, in its largest whole unit: 45m, 3h, 2d. */
function age(ms) {
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60);
  return m < 60 ? `${m}m` : h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
}
const POOLS = { core: 'REST/hr', graphql: 'GraphQL/hr' };
/**
 * The rows a provider draws. GitHub's hourly API pools cost nothing and are nothing to use up, so they stay one dim
 * line under what costs money until either nears its ceiling, then both show in full. The data keeps core and graphql.
 */
function paneWindows(p, warn) {
  const windows = p.windows ?? [];
  if (p.name !== 'github') return windows;
  const isPool = (w) => POOLS[w.label] && isNum(w.pct);
  const pools = windows.filter(isPool), others = windows.filter(w => !isPool(w));
  if (!pools.length) return others;
  if (pools.some(w => w.pct >= warn)) return [...others, ...pools.map(w => ({ ...w, label: POOLS[w.label] }))];
  const resets = pools.map(w => w.resets_at).filter(isNum);
  return [...others, { label: 'API/hr', pct: Math.max(...pools.map(w => w.pct)), resets_at: resets.length ? Math.min(...resets) : null, dim: true }];
}
/** Words filled into lines of at most width columns. */
function wrap(text, width) {
  const out = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (cur && cells(cur) + 1 + cells(word) > width) { out.push(cur); cur = word; } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * The pane: each provider a header (level mark, title, state, and a stale reading's age) and a line per window,
 * a blank line between providers, then the legend. A window with a percentage has a bar, one width for the whole
 * pane and sized to it, coloured by the thresholds; one without shows its amount. Nothing is wider than width.
 * about adds the description, for the full-screen view.
 */
export function renderPane(data, { width = 80, now = Date.now(), about = false } = {}) {
  const out = [];
  const line = (...parts) => out.push(paint(parts.filter(([t]) => t), width));
  const providers = data.providers ?? [];
  const warn = data.warn ?? 80, stop = data.stop ?? 95;
  const detail = (p, w) => {
    const unit = p.unit ? ` ${p.unit}` : '';
    const amount = w.spend ?? (isNum(w.used) ? (isNum(w.limit) ? `${num(w.used)} of ${num(w.limit)}${unit}` : `${num(w.used)}${unit}`) : '');
    const reset = w.resets_at ? `resets ${when(w.resets_at, now)}${w.resets_at > now ? ` (${timeLeft(w.resets_at - now)})` : ''}` : '';
    return [amount, w.blocked ? 'usage blocked' : '', reset, w.note].filter(Boolean).join('  ');
  };
  // the columns: "  <label>  <bar> <pct>  <amount  reset>", the label as wide as the widest, the bar what is left
  // Every window drawn: a provider's own, then those of the other model groups it reports (Antigravity).
  const drawn = (p) => [...paneWindows(p, warn), ...(p.groups ?? []).flatMap(g => g.windows ?? [])];
  const labelW = Math.min(12, Math.max(4, ...providers.flatMap((p) => [...drawn(p).map((w) => cells(w.label)), p.credits ? 7 : 0])));
  const lead = 2 + labelW + 2;
  // A spent budget's 1003% is wider than the usual column: every percentage takes the widest one's room.
  const pctW = Math.max(4, ...providers.flatMap((p) => drawn(p).filter((w) => isNum(w.pct)).map((w) => cells(`${w.pct}%`))));
  const avail = Math.max(width - lead - 1 - pctW, 0);
  const detailW = Math.max(0, ...providers.flatMap((p) => drawn(p).filter((w) => isNum(w.pct)).map((w) => cells(detail(p, w)))));
  const minBar = Math.min(avail, Math.max(8, Math.floor(avail / 3)));
  const barW = Math.max(minBar, Math.min(MAX_BAR, avail - 2 - detailW));
  const label = (text) => `  ${text.padEnd(labelW)}  `;
  // Under the budget's row: the pace, and who used it, kept whether or not the budget has a bar.
  const actionsLines = (p) => {
    if (!p.actions) return;
    const pace = [runOutText('allowance', p.run_out?.allowance_at, now), runOutText('budget', p.run_out?.budget_at, now)].filter(Boolean);
    const top = usedRows(p.actions.by_repo).slice(0, 3).map(r => usedText(r.repo, r));
    const runners = usedRows(p.actions.by_sku).filter(s => s.sku !== 'actions_storage').map(s => usedText(runnerName(s.sku), s));
    if (pace.length) line([`${' '.repeat(lead)}pace: ${pace.join(' · ')}`, 'dim']);
    if (top.length) line([`${' '.repeat(lead)}top: ${top.join(' · ')}`, 'dim']);
    if (runners.length) line([`${' '.repeat(lead)}runners: ${runners.join(' · ')}`, 'dim']);
  };

  providers.forEach((p, i) => {
    if (i) out.push('');
    const { level, pct, on_credits: onCredits } = judge([p], data);
    const ok = p.status === 'ok';
    const state = ok ? (level !== 'none' ? (onCredits ? 'on credits' : `${pct}%`) : p.summary ? 'usage' : p.windows?.length ? 'no budget set' : 'no data')
      : p.status === 'nodata' ? 'no data' : p.status;
    const mark = p.status === 'broken' ? '✗' : ok && level !== 'none' ? '●' : '○';
    const color = p.status === 'broken' ? 'fail' : ok ? COLOR[level] : 'dim';
    const stale = isNum(p.as_of) && (p.source || now - p.as_of > STALE) ? ` · ${p.source || 'read'} ${age(Math.max(0, now - p.as_of))} ago` : '';
    line([`${mark} ${p.title}  ${state}`, color], [stale, 'dim']);
    if (p.summary) line([`  ${p.summary}`, '']);
    if (p.note) line([`  ${p.note}`, 'dim']);
    // A failing account read is said under its plan, whatever reading is shown beside it (BF-MX3WI4TYVTEF).
    if (p.account_read) {
      const what = p.name === 'antigravity' ? 'quota read failing' : 'account read failing';
      line([`  ${what} ${age(Math.max(0, now - p.account_read.attempted_at))}: ${p.account_read.error}`, '33']);
    }
    for (const r of p.resets_disagree ?? []) line([`  resets disagree: account ${when(r.account, now)} · ${r.local_source} ${when(r.local, now)} (${r.label})`, '33']);
    const drawWindow = (w) => {
      const d = detail(p, w);
      if (!isNum(w.pct)) {
        line([d ? label(w.label) : `  ${w.label}`, ''], [d, isNum(w.used) ? '' : 'dim']);   // a note alone is dim
        if (w.label === 'actions $') actionsLines(p);
        return;
      }
      const lvl = judge([{ ...p, windows: [w] }], data).level;
      const fill = w.pct <= 0 ? 0 : w.pct >= 100 ? barW : Math.min(barW - 1, Math.max(1, Math.round((w.pct / 100) * barW)));
      const shown = ` ${`${w.pct}%`.padStart(pctW)}`;
      const beside = d && lead + barW + cells(shown) + 2 + cells(d) <= width;
      const ink = w.dim ? 'dim' : BAR[lvl], words = w.dim ? 'dim' : w.blocked ? BAR.stop : '';
      line([label(w.label), w.dim ? 'dim' : ''], ['█'.repeat(fill), ink], ['░'.repeat(barW - fill), 'dim'], [shown, ink], [beside ? `  ${d}` : '', words]);
      if (d && !beside) line([`${' '.repeat(lead)}${d}`, words]);
      if (w.label === 'actions $') actionsLines(p);
    };
    for (const w of paneWindows(p, warn)) drawWindow(w);
    // The other model groups a provider reports, each under its name: shown, never judged (the row is the first group's).
    for (const g of p.groups ?? []) {
      line([`  ${g.name}`, 'dim']);
      for (const w of g.windows ?? []) drawWindow({ ...w, dim: true });
    }
    if (p.credits) {
      const amount = p.credits.unlimited ? 'unlimited' : isNum(p.credits.balance) ? `${num(p.credits.balance)} left` : 'balance unavailable';
      line([`${label('credits')}${amount}`, '']);
    }
  });
  out.push('');
  // the legend: what the colours mean, then the machine file where it fits
  const where = ` · ${data.config ?? 'tokens.json'}`;
  const legend = `yellow from ${warn}%, amber from ${stop}%`;
  line(['yellow', 'warn'], [` from ${warn}%, `, 'dim'], ['amber', 'fail'], [` from ${stop}%${cells(legend + where) <= width ? where : ''}`, 'dim']);
  for (const e of data.errors ?? []) line([e, '33']);
  if (about) { out.push(''); for (const l of wrap(ABOUT, width)) line([l, '']); }
  return `${out.join('\n')}\n`;
}

async function main(argv) {
  let json = false, about = false, width = process.stdout.columns || 80, rowFile = null;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--pane') continue;   // the pane is the default output; the menu names it, as with mergeStatus --pane
    if (a === '--json') json = true;
    else if (a === '--about') about = true;
    else if (a.startsWith('--width=')) width = Number(a.slice(8)) || width;
    else if (a === '--row-file') rowFile = argv[++i];
    else if (a.startsWith('--row-file=')) rowFile = a.slice(11);
    else { process.stderr.write('usage: node tokens.mjs [--pane] [--about] [--width=N] [--row-file F] [--json]\n'); return 2; }
  }
  const data = await build();
  if (rowFile) {
    const { level, provider, pct, on_credits: onCredits } = data.row;
    writeAtomic(resolve(rowFile), level === 'none' ? 'none\n' : `${level} ${provider} ${onCredits ? 'on credits' : pct}\n`);
    writeAtomic(join(dirname(resolve(rowFile)), 'tokens.headroom.json'), `${JSON.stringify(headroomSnapshot(data))}\n`);
  }
  process.stdout.write(json ? `${JSON.stringify(data, null, 2)}\n` : renderPane(data, { width, about }));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
