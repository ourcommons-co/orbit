#!/usr/bin/env node
// headroom.mjs: how much room the machine and the account have for one more agent lane, read, never guessed.
//
// Three shared resources bound how many agents one machine runs under one account: the device (memory, CPU, the
// per-user process table), the model allowance every session on the account draws on (Claude's five-hour and
// weekly windows, and Codex's windows), and CI through the GitHub API pool and the runners. This is the sensor:
// one reading per resource, each `{ value: null, reason }` when it cannot be read, and `judgeHeadroom`, the pre-flight's verdict
// on them (chain/ready.mjs adds it to `orbit chain ready`, so `orbit chain start` refuses on a block).
//
//   memory        macOS: the kernel's pressure level (`kern.memorystatus_vm_pressure_level`: 1 normal, 2 warn,
//                 4 critical) and the reclaimable pages from vm_stat (inactive, speculative, purgeable). Free
//                 memory and load average are the wrong signals there. Linux: a level from MemAvailable as a
//                 share of MemTotal (under 20% warn, under 10% critical).
//   cpu_idle_pct  idle share of all CPUs over a short sample.
//   gpu           busiest device utilisation from macOS IOAccelerator or Linux nvidia-smi, advisory only.
//   processes     the user's process count against the per-user limit (kern.maxprocperuid; Linux's soft
//                 "Max processes"; null when unlimited).
//   sessions      active Claude Code sessions for the user on the machine: the records of Claude Code's own
//                 per-process registry (`~/.claude/sessions/<pid>.json`, interactive and `claude -p` alike;
//                 ops/tab_status.mjs reads the same files) whose pid is alive, less the daemon's pre-warmed
//                 `spare` and records `idle` for over `sessionsIdleMinutes` (both reported beside the count,
//                 never in it: neither sends requests). An unreadable registry is unknown, never zero. Program
//                 admission holds a second lane at `sessionsHoldCount` (five: the account's 429 knee,
//                 docs/PROGRAM.md section 6); the first lane is never held.
//   github        the core REST pool, through ops/tokens.mjs's sixty-second `gh api rate_limit` cache.
//   actions       this month's Actions spend against its budget, through ops/tokens.mjs's fifteen-minute billing
//                 cache, for the machine file's github.enterprise or github.org; unknown without one, or when the
//                 last reading is over ACTIONS_MAX_AGE old. A budget spent with usage stopped means ci-ok cannot pass:
//                 the organization's, or a repository budget naming this checkout's origin. The allowance warns
//                 against github.includedUsd, and never blocks.
//   claude        the five-hour and weekly windows, from the rate-limit cache Orbit's status line writes
//                 or the newer account fetch (ops/tokens.mjs reads both).
//   codex         the newer account fetch or local rollout windows, also through ops/tokens.mjs.
//   ci            queued and in-progress workflow runs on the repository (`gh run list`), cached sixty seconds;
//                 a cached-only read older than CI_MAX_AGE (ten minutes) reads unknown, shown "CI stale <age>".
//
// A null reading warns `headroom-unknown` and never blocks, so a Linux runner or a machine without `gh` still runs
// the pre-flight. Thresholds are a project's `chain.headroom` over DEFAULT_THRESHOLDS (docs/CONFIG.md).
//
// Usage: orbit chain headroom [--json] [--cached] [--line [--compact]]
//   --provider claude|codex scopes model verdicts/advice to a lane, never inferred from the supervisor model.
//   Without it this is an account overview: each model verdict is tagged with its provider.
//   --cached reads GitHub and CI from their caches only, never running gh (the Ops BATCH pane);
//   --line prints one line, --compact each resource's state alone (the pane's, so it changes only with the
//   verdict). Exit: 0 no block, 1 a block, 2 usage.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { cpus, homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { writeAtomic } from "../plugin/lib/state.mjs";
import { actionsBilling, allowanceOf, billingMonth, billingScope, claudePlan, codexLimits, githubLimits, loadConfig, paths as tokenPaths, repositoryBudget, usd } from "../ops/tokens.mjs";
import { projectRepo } from "../ops/github_read_mcp.mjs";
import { planCacheFile } from "../ops/plan-limits.mjs";
import { CHAIN, REPO_ROOT } from "./plan-check.mjs";
import { HARNESSES, HARNESS_IDS, WINDOWED_HARNESS_IDS, isHarness, modelProviders } from "./harnesses.mjs";

export const DEFAULT_THRESHOLDS = Object.freeze({
  claudeBlockPct: 100, codexBlockPct: 100, claudeWarnPct: 80, codexWarnPct: 80, processesBlockPct: 50, cpuIdleWarnPct: 10, githubWarnPct: 20,
  gpuWarnPct: 90,
  macosConcurrency: 5, // hosted macOS jobs at once: five on Free, Pro and Team, 50 on Enterprise Cloud
  ciWarnRuns: 4, // one under macosConcurrency; thresholdsFrom derives it from a project's own limit
  sessionsHoldCount: 5, // one to four Claude sessions saw 429s in under 1% of session-minutes, six or more in 14%
  sessionsIdleMinutes: 10, // a session idle this long is waiting for the operator, not sending requests
  actionsWarnPct: 80, actionsBlock: true, // a spent budget with usage stopped blocks; false makes it a warning
});
export const thresholdsFrom = (own = {}) => {
  const t = { ...DEFAULT_THRESHOLDS, ...(own ?? {}) };
  return own?.ciWarnRuns === undefined ? { ...t, ciWarnRuns: Math.max(1, t.macosConcurrency - 1) } : t;
};

export const CI_TTL = 60_000;
// The oldest cached CI reading a cachedOnly reader (program admission, the Ops pane) trusts: ten refreshes missed.
// Older, it reads unknown with its age (`stale_ms`), so a reading GitHub has long contradicted never holds admission.
export const CI_MAX_AGE = 10 * CI_TTL;
// The oldest Actions reading the verdict trusts: a budget raised since must not leave an old block standing.
export const ACTIONS_MAX_AGE = 3600_000;
const LEVELS = { 1: "normal", 2: "warn", 4: "critical" };
const none = (reason) => ({ value: null, reason });
const isNone = (r) => r === null || r === undefined || (typeof r === "object" && "value" in r && r.value === null);
const lastLine = (s) => String(s || "").trim().split("\n").filter(Boolean).pop() || "";
const age = (ms) => (ms < 3600_000 ? `${Math.round(ms / 60_000)}m` : `${Math.round(ms / 3600_000)}h`);
const spendText = (a) => `${a.repo ? `${a.repo} ` : ""}${Number.isFinite(a.budget) ? `${usd(a.net)} of ${usd(a.budget)}` : usd(a.net)}`;
const allowanceText = (a) => (Number.isFinite(a.allowance?.pct) ? `, allowance ${a.allowance.pct}%` : a.allowance?.covered > 0 ? `, allowance covered ${usd(a.allowance.covered)}` : "");
const allowanceWarns = (a, t) => Number.isFinite(a.allowance?.pct) && a.allowance.pct >= t.actionsWarnPct;
const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z") : null);

export function spawnRunner(cmd, args, { cwd, env } = {}) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 10_000, env: env ? { ...process.env, ...env } : undefined });
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr || r.error?.message || "" };
}

export function readMemory({ platform = process.platform, sh = spawnRunner, readFile = (f) => readFileSync(f, "utf8") } = {}) {
  if (platform === "darwin") {
    const r = sh("sysctl", ["-n", "kern.memorystatus_vm_pressure_level"]);
    if (r.code !== 0) return none(`sysctl kern.memorystatus_vm_pressure_level: ${lastLine(r.stderr) || `exit ${r.code}`}`);
    const level = Number(r.stdout.trim());
    if (!LEVELS[level]) return none(`kern.memorystatus_vm_pressure_level read ${JSON.stringify(r.stdout.trim())}, not a level`);
    const vm = sh("vm_stat", []);
    const page = Number(/page size of (\d+) bytes/.exec(vm.stdout)?.[1]) || null; // safety-allow: regular-expression match, no child process
    const pages = (name) => Number(new RegExp(`^Pages ${name}:\\s+(\\d+)`, "m").exec(vm.stdout)?.[1] ?? NaN); // safety-allow: regular-expression match, no child process
    const reclaimable = ["inactive", "speculative", "purgeable"].map(pages).reduce((a, b) => a + b, 0);
    const readable = vm.code === 0 && Number.isFinite(reclaimable) && page > 0;
    return { level, name: LEVELS[level], reclaimable_pages: readable ? reclaimable : null, page_size: page,
      ...(!readable ? { reclaimable_reason: `vm_stat: ${lastLine(vm.stderr) || "no page size or reclaimable pages"}` } : {}), source: "kern.memorystatus_vm_pressure_level" };
  }
  if (platform === "linux") {
    let text;
    try { text = readFile("/proc/meminfo"); } catch (e) { return none(`/proc/meminfo: ${e.message}`); }
    const kb = (k) => Number(new RegExp(`^${k}:\\s+(\\d+) kB`, "m").exec(text)?.[1] ?? NaN); // safety-allow: regular-expression match, no child process
    const total = kb("MemTotal"), avail = kb("MemAvailable");
    if (!(total > 0) || !Number.isFinite(avail)) return none("/proc/meminfo has no MemTotal and MemAvailable");
    const pct = Math.round((avail / total) * 100);
    const level = pct < 10 ? 4 : pct < 20 ? 2 : 1;
    return { level, name: LEVELS[level], available_pct: pct, available_bytes: avail * 1024, total_bytes: total * 1024, source: "/proc/meminfo MemAvailable" };
  }
  return none(`no memory reading on ${platform}`);
}

/** The idle share of all CPUs over a short sample, or null. */
export async function readCpu({ cpuTimes = cpus, sampleMs = 250 } = {}) {
  const sum = (list) => list.reduce((a, c) => ({ idle: a.idle + c.times.idle, all: a.all + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, all: 0 });
  const first = cpuTimes();
  if (!first?.length) return none("no CPU times");
  await sleep(sampleMs);
  const a = sum(first), b = sum(cpuTimes());
  const all = b.all - a.all;
  return all > 0 ? Math.round(((b.idle - a.idle) / all) * 100) : none("the CPU sample was empty");
}

/** Busiest GPU, with per-device readings. GPU utilisation is advisory, never a block. */
export function readGpu({ platform = process.platform, sh = spawnRunner } = {}) {
  const command = platform === "darwin" ? "ioreg" : platform === "linux" ? "nvidia-smi" : null;
  if (!command) return none(`no GPU reading on ${platform}`);
  const args = platform === "darwin" ? ["-r", "-d", "1", "-c", "IOAccelerator"]
    : ["--query-gpu=utilization.gpu,memory.used,memory.total", "--format=csv,noheader,nounits"];
  const r = sh(command, args);
  if (r.code !== 0) return none(`${command}: ${lastLine(r.stderr) || `exit ${r.code}`}`);
  let devices;
  if (platform === "darwin") {
    devices = [...r.stdout.matchAll(/"PerformanceStatistics"\s*=\s*\{([^}]*)\}/g)].map(m => {
      const value = /"Device Utilization %"\s*=\s*(\d+(?:\.\d+)?)\s*(?:,|$)/.exec(m[1]); // safety-allow: regular-expression match, no child process
      return { utilization_pct: value ? Number(value[1]) : NaN };
    });
  } else {
    devices = r.stdout.trim().split("\n").filter(l => l.trim()).map(line => {
      const cells = line.split(",").map(s => s.trim());
      if (cells.length !== 3 || cells.some(s => !/^\d+(?:\.\d+)?$/.test(s))) return { utilization_pct: NaN };
      const [utilization_pct, memory_used_mib, memory_total_mib] = cells.map(Number);
      return { utilization_pct, memory_used_mib, memory_total_mib };
    });
  }
  if (!devices.length || devices.some(d => !Number.isFinite(d.utilization_pct) || d.utilization_pct < 0 || d.utilization_pct > 100
    || (d.memory_total_mib !== undefined && (!(d.memory_total_mib > 0) || d.memory_used_mib > d.memory_total_mib))))
    return none(`${command}: unparseable GPU utilisation or memory reading`);
  return { utilization_pct: Math.max(...devices.map(d => d.utilization_pct)), devices, source: command };
}

export function readProcesses({ platform = process.platform, sh = spawnRunner, uid = process.getuid?.(), readFile = (f) => readFileSync(f, "utf8") } = {}) {
  const ps = sh("ps", ["-U", String(uid), "-o", "pid="]);
  if (ps.code !== 0) return none(`ps: ${lastLine(ps.stderr) || `exit ${ps.code}`}`);
  const count = ps.stdout.split("\n").filter((l) => l.trim()).length;
  if (platform === "darwin") {
    const r = sh("sysctl", ["-n", "kern.maxprocperuid"]);
    if (r.code !== 0 || !/^\d+$/.test(r.stdout.trim())) return none(`sysctl kern.maxprocperuid: ${lastLine(r.stderr) || r.stdout.trim() || `exit ${r.code}`}`);
    return { count, limit: Number(r.stdout.trim()) };
  }
  let limits;
  try { limits = readFile("/proc/self/limits"); } catch (e) { return none(`/proc/self/limits: ${e.message}`); }
  const soft = /^Max processes\s+(\S+)/m.exec(limits)?.[1]; // safety-allow: regular-expression match, no child process
  if (!soft) return none("/proc/self/limits has no Max processes");
  return { count, limit: soft === "unlimited" ? null : Number(soft) };
}

/** The process is running (EPERM: it is, only not ours to signal). */
const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
/** Claude Code's session registry for this user: `$CLAUDE_CONFIG_DIR` or `~/.claude`, then `sessions`. */
export const sessionsDir = (env = process.env) => path.join(env.CLAUDE_CONFIG_DIR || path.join(homedir(), ".claude"), "sessions");

/**
 * Active Claude Code sessions: the registry's `<pid>.json` records whose pid is alive (`stale` counts the rest, left
 * by sessions that ended without cleaning up). A live record is reported, not counted, when it is the daemon's
 * pre-warmed `spare: true` (`spare`) or has been `status: "idle"` for over `idleMinutes` by its `statusUpdatedAt`
 * (`idle`). A missing status or a malformed or future timestamp counts, so an unknown never lowers the count. A record
 * without a pid or that does not parse is ignored.
 */
export function readSessions({ dir = sessionsDir(), alive = pidAlive, readDir = (d) => readdirSync(d), readFile = (f) => readFileSync(f, "utf8"),
  now = Date.now(), idleMinutes = DEFAULT_THRESHOLDS.sessionsIdleMinutes } = {}) {
  let names;
  try { names = readDir(dir); } catch (e) { return none(`Claude sessions: ${dir}: ${e.message}`); }
  let count = 0, idle = 0, spare = 0, stale = 0;
  for (const name of names) {
    if (!/^\d+\.json$/.test(name)) continue;
    let record;
    try { record = JSON.parse(readFile(path.join(dir, name))); } catch { continue; }
    if (!Number.isInteger(record?.pid)) continue;
    let live = false;
    try { live = alive(record.pid); } catch { live = false; }
    const since = record.statusUpdatedAt;
    if (!live) stale += 1;
    else if (record.spare === true) spare += 1;
    else if (record.status === "idle" && Number.isFinite(since) && since <= now && now - since > idleMinutes * 60_000) idle += 1;
    else count += 1;
  }
  return { count, idle, spare, stale, source: dir };
}

/** The core REST pool, through ops/tokens.mjs's cache (gh runs at most once a minute; never with cachedOnly). */
export async function readGithub({ cacheFile, env = process.env, now = Date.now(), cachedOnly = false } = {}) {
  let asOf = now;
  if (cachedOnly) { // read the cache as of its own time, so githubLimits never finds it stale and runs gh
    let cache = null;
    try { cache = JSON.parse(readFileSync(cacheFile, "utf8")); } catch { /* none yet */ }
    if (!Number.isFinite(cache?.at)) return none("GitHub: not read yet (the pane reads only the cache)");
    asOf = cache.at;
  }
  const g = await githubLimits({ cacheFile, env, now: asOf });
  if (g.status !== "ok") return none(`GitHub: ${g.note ?? g.status}`);
  const core = g.windows.find((w) => w.label === "core");
  if (!core) return none("GitHub: no core pool in the rate limit");
  return { remaining: core.limit - core.used, limit: core.limit, reset: iso(core.resets_at) };
}

/**
 * Actions spend against its budget, through ops/tokens.mjs's billing cache (never gh with cachedOnly). repository()
 * says this checkout's owner/name, asked only when a repository budget exists: opening Ops reads this and has a budget
 * of git starts. Its own budget is the reading when it is spent or the tighter, as it is what stops this repository's
 * CI. Any other repository's budget says nothing here. A stopped organization budget speaks first.
 */
export async function readActions({ file, github, env = process.env, now = Date.now(), cachedOnly = false, repository = () => null } = {}) {
  const scope = billingScope(github);
  if (!scope) return none("Actions: no github.enterprise or github.org in the machine file");
  const { reading, error } = await actionsBilling({ file, scope, env, now, cachedOnly });
  if (!reading) return none(`Actions: ${error ?? "not read yet (the pane reads only the cache)"}`);
  if (now - reading.at > ACTIONS_MAX_AGE) return { ...none(`Actions: the last reading is ${age(now - reading.at)} old, over the ${age(ACTIONS_MAX_AGE)} bound${error ? `: ${error}` : ""}`), stale_ms: now - reading.at };
  const exactPct = (b) => (b.budget > 0 ? (b.net / b.budget) * 100 : null);
  const pct = (b) => (exactPct(b) == null ? null : Math.round(exactPct(b)));
  const own = reading.blocked || !reading.repo_budgets?.length ? null : repositoryBudget(reading, scope, repository());
  const chosen = own && (own.blocked || (Number.isFinite(exactPct(own)) && exactPct(own) > (exactPct(reading) ?? -1))) ? own : null;
  const allowance = allowanceOf(reading, github?.includedUsd);
  return { net: (chosen ?? reading).net, budget: (chosen ?? reading).budget, pct: pct(chosen ?? reading), blocked: (chosen ?? reading).blocked, resets_at: iso(billingMonth(now).resets_at),
    ...(chosen ? { repo: chosen.repo } : {}), ...(allowance ? { allowance } : {}) };
}

/** Claude's windows, from the newer account or status-line reading. */
export function readClaude({ file, cacheFile, now = Date.now() } = {}) {
  const p = claudePlan({ file, cacheFile, now });
  if (!p) return none("Claude: no account or status-line rate-limit reading");
  return { windows: p.windows.map((w) => ({ label: w.label, pct: w.pct ?? null, resets_at: iso(w.resets_at) })) };
}

/** Codex uses exactly the same account/rollout selection as TOKENS. */
export function readCodex({ root, cacheFile, now = Date.now() } = {}) {
  const p = codexLimits({ root, cacheFile, now });
  if (p.status !== "ok") return none("Codex: no rate-limit reading");
  return { as_of: p.as_of, windows: p.windows.map(w => ({ label: w.label, pct: w.pct ?? null, resets_at: iso(w.resets_at) })) };
}

/** Queued and in-progress runs on the repository, through a sixty-second cache; cachedOnly trusts it up to CI_MAX_AGE. */
export async function readCi({ cacheFile, sh = spawnRunner, main, now = Date.now(), cachedOnly = false } = {}) {
  let cache = null;
  try { cache = JSON.parse(readFileSync(cacheFile, "utf8")); } catch { /* none yet */ }
  if (!(cache && Number.isFinite(cache.at) && now - cache.at < CI_TTL)) {
    if (cachedOnly) {
      if (!Number.isFinite(cache?.at) || !cache.reading) return none("CI: not read yet (the pane reads only the cache)");
      if (now - cache.at > CI_MAX_AGE) return { ...none(`CI: the cached reading is ${age(now - cache.at)} old, over the ${age(CI_MAX_AGE)} bound (the pane reads only the cache)`), stale_ms: now - cache.at };
      return cache.reading;
    }
    const r = sh("gh", ["run", "list", "--limit", "100", "--json", "status"], { cwd: main });
    let reading;
    if (r.code !== 0) reading = none(`CI: gh run list: ${lastLine(r.stderr) || `exit ${r.code}`}`);
    else {
      let runs = null;
      try { runs = JSON.parse(r.stdout); } catch { /* below */ }
      if (!Array.isArray(runs)) reading = none("CI: gh run list printed no list");
      else {
        const n = (set) => runs.filter((x) => set.includes(x?.status)).length;
        reading = { queued: n(["queued", "waiting", "pending", "requested"]), in_progress: n(["in_progress"]) };
      }
    }
    cache = { at: now, reading };
    try { writeAtomic(cacheFile, `${JSON.stringify(cache)}\n`); } catch { /* the next read asks again */ }
  }
  return cache.reading;
}

/** Every reading, through the given readers (each may throw: that resource reads null with why). */
export async function readHeadroom({ at = Date.now(), readers } = {}) {
  const read = async (name, f) => { try { return await f(); } catch (e) { return none(`${name}: ${e.message}`); } };
  return {
    at,
    memory: await read("memory", readers.memory),
    cpu_idle_pct: await read("cpu", readers.cpu),
    gpu: await read("gpu", readers.gpu),
    processes: await read("processes", readers.processes),
    sessions: await read("sessions", readers.sessions),
    github: await read("github", readers.github),
    actions: await read("actions", readers.actions),
    claude: await read("claude", readers.claude),
    codex: await read("codex", readers.codex),
    ci: await read("ci", readers.ci),
  };
}

/** This machine's readers, for the project at `main`. cachedOnly never runs gh. */
export function machineReaders({ main, env = process.env, now = Date.now(), cachedOnly = false, thresholds = thresholdsFrom(CHAIN.headroom) } = {}) {
  const cache = tokenPaths(env).cache || path.join(homedir(), ".cache", "orbit");
  const slug = createHash("sha256").update(path.resolve(main)).digest("hex").slice(0, 12);
  return {
    memory: () => readMemory(),
    cpu: () => readCpu({ sampleMs: cachedOnly ? 100 : 250 }),
    gpu: () => readGpu(),
    processes: () => readProcesses(),
    sessions: () => readSessions({ dir: sessionsDir(env), now, idleMinutes: thresholds.sessionsIdleMinutes }),
    github: () => readGithub({ cacheFile: path.join(cache, "tokens-gh.json"), env, now, cachedOnly }),
    actions: () => readActions({ file: path.join(cache, "tokens-gh-billing.json"), github: loadConfig(tokenPaths(env).config).github, env, now, cachedOnly, repository: () => projectRepo(main, env) }),
    claude: () => readClaude({ file: path.join(cache, "claude-rate-limits.json"), cacheFile: planCacheFile(cache, "claude"), now }),
    codex: () => readCodex({ root: tokenPaths(env).codex, cacheFile: planCacheFile(cache, "codex"), now }),
    ci: () => readCi({ cacheFile: path.join(cache, `headroom-ci-${slug}.json`), main, now, cachedOnly }),
  };
}

/** Most room means the lower of the providers' highest live window percentages. Unknown is never zero. */
export function modelAdvice(r, t = DEFAULT_THRESHOLDS, { provider = null } = {}) {
  if (provider !== null && !isHarness(provider)) throw new TypeError(`headroom provider must be ${HARNESS_IDS.join(" or ")}`);
  const highest = provider => {
    const windows = (r[provider]?.windows ?? []).filter(w => Number.isFinite(w.pct)
      && (!w.resets_at || Date.parse(w.resets_at) > r.at));
    const w = windows.reduce((best, w) => !best || w.pct > best.pct ? w : best, null);
    return { pct: w?.pct ?? null, resets_at: w?.resets_at ?? null };
  };
  // Only a harness with an account window is read, steered to or steered from: a hosted-metered harness (Mirror) has
  // none, so it neither blocks steering nor is advised; its spend is capped at its provider (meteredCaveat).
  const windowed = WINDOWED_HARNESS_IDS;
  const highestOf = Object.fromEntries(windowed.map(id => [id, highest(id)]));
  const warnPct = id => t[`${id}WarnPct`];
  let prefer = null;
  // Steer only when a harness is at its warning threshold, every harness is read, and one has strictly less used.
  if (windowed.some(id => highestOf[id].pct >= warnPct(id)) && windowed.every(id => highestOf[id].pct !== null)) {
    const lowest = windowed.reduce((best, id) => highestOf[id].pct < highestOf[best].pct ? id : best);
    if (windowed.some(id => highestOf[id].pct !== highestOf[lowest].pct)) prefer = lowest;
  }
  // A lane already below its own threshold needs no steering, regardless of the other account.
  const selected = provider && windowed.includes(provider) ? highestOf[provider] : null;
  if (provider && !windowed.includes(provider)) prefer = null;
  if (selected && (selected.pct === null || selected.pct < warnPct(provider))) prefer = null;
  return { ...highestOf, prefer };
}

/**
 * What a lane's account windows do not cover: a harness whose model rows name a provider (chain/harnesses.mjs
 * MODELS) can be pointed by a plan's `engine.model_provider` at that provider's account, whose dollars the plan
 * limits read here never show. Null for a harness that selects no provider, or with no lane selected.
 */
export function meteredCaveat(provider) {
  if (provider === null) return null;
  if (!isHarness(provider)) throw new TypeError(`headroom provider must be ${HARNESS_IDS.join(" or ")}`);
  const ids = modelProviders(provider);
  if (!ids.length) return null;
  // A harness with no account window runs every model through a hosted provider: no window to read, the cap at the provider.
  if (HARNESSES[provider].headroom === null) return `${HARNESSES[provider].title} has no account window to read: every unit draws on its hosted provider's account (engine.model_provider: ${ids.join(", ")}), whose dollars are capped at the provider and unknown here`;
  return `${HARNESSES[provider].title} windows are the account's plan limits; a plan naming engine.model_provider (${ids.join(", ")}) draws on that provider's account, which they do not cover: its dollars are capped at the provider and unknown here`;
}

/** Only device verdicts; shared by LOAD and the lane pre-flight. */
export function judgeMachine(r, t = DEFAULT_THRESHOLDS) {
  const block = [], warn = [];
  const B = (code, detail) => block.push({ code, detail }), W = (code, detail) => warn.push({ code, detail });
  const known = key => {
    if (isNone(r[key])) { W("headroom-unknown", r[key]?.reason ?? `${key}: not read`); return false; }
    return true;
  };
  if (known("memory")) {
    const m = r.memory;
    if (m.level >= 4) B("headroom-memory", `memory pressure is ${m.name} (${m.source}): wait for it to ease, or stop a lane`);
    else if (m.level >= 2) W("headroom-memory", `memory pressure is ${m.name} (${m.source})`);
  }
  if (known("cpu_idle_pct") && r.cpu_idle_pct < t.cpuIdleWarnPct) W("headroom-cpu", `CPU ${r.cpu_idle_pct}% idle, under ${t.cpuIdleWarnPct}%`);
  if (known("gpu") && r.gpu.utilization_pct >= t.gpuWarnPct) W("headroom-gpu", `GPU ${r.gpu.utilization_pct}% utilised, at or over ${t.gpuWarnPct}%`);
  if (known("processes") && r.processes.limit) {
    const pct = (r.processes.count / r.processes.limit) * 100;
    if (pct >= t.processesBlockPct) B("headroom-processes", `${r.processes.count} of the user's ${r.processes.limit} processes (${Math.round(pct)}%, at or over ${t.processesBlockPct}%): end some before adding a lane`);
  }
  return { block, warn };
}

/**
 * The pre-flight's verdict on the readings: `{ block, warn }`, each a list of `{ code, detail }`. Pure: the time is
 * the readings' own `at`. `occupied` is the number of lanes already running (program admission passes it; the
 * pre-flight and the CLI judge one start and leave it 0): the session count holds only a second or later lane.
 */
export function judgeHeadroom(r, t = DEFAULT_THRESHOLDS, { provider: laneProvider = null, occupied = 0 } = {}) {
  if (laneProvider !== null && !isHarness(laneProvider)) throw new TypeError(`headroom provider must be ${HARNESS_IDS.join(" or ")}`);
  const block = [], warn = [];
  const B = (code, detail, provider) => block.push({ code, detail, ...(provider ? { provider } : {}) }),
    W = (code, detail, provider) => warn.push({ code, detail, ...(provider ? { provider } : {}) });
  const at = r.at ?? Date.now();
  const known = (key) => {
    if (isNone(r[key])) { W("headroom-unknown", r[key]?.reason ?? `${key}: not read`, isHarness(key) ? key : null); return false; }
    return true;
  };
  const machine = judgeMachine(r, t);
  block.push(...machine.block); warn.push(...machine.warn);
  if (known("sessions") && occupied >= 1 && r.sessions.count >= t.sessionsHoldCount)
    W("headroom-sessions", `${r.sessions.count} live Claude Code sessions (at or over ${t.sessionsHoldCount}) with ${occupied} lane${occupied === 1 ? "" : "s"} running: a second lane would push the account past its 429 knee`);
  if (known("github") && r.github.limit > 0) {
    const pct = (r.github.remaining / r.github.limit) * 100;
    if (pct < t.githubWarnPct) W("headroom-github", `GitHub API: ${r.github.remaining} of ${r.github.limit} left (under ${t.githubWarnPct}%)${r.github.reset ? `, resets ${r.github.reset}` : ""}`);
  }
  if (known("actions")) {
    const a = r.actions;
    const spent = spendText(a), budget = a.repo ? `budget for ${a.repo}` : "budget", resets = a.resets_at ? `, resets ${a.resets_at}` : "";
    if (a.blocked) (t.actionsBlock === false ? W : B)("headroom-actions-budget", `GitHub Actions ${budget} spent: ${spent}, usage blocked; CI cannot run, so no unit can pass ci-ok`);
    else {
      if (Number.isFinite(a.pct) && a.pct >= t.actionsWarnPct) W("headroom-actions-budget", `GitHub Actions ${budget} ${a.pct}% used: ${spent}${resets}`);
      // Earlier than the budget: paid usage starts here, and nothing stops, so it never blocks.
      if (allowanceWarns(a, t)) W("headroom-actions-budget", `GitHub Actions allowance ${a.allowance.pct}% used: ${usd(a.allowance.covered)} of ${usd(a.allowance.included)}${resets}; paid usage starts when it ends`);
    }
  }
  const models = modelAdvice(r, t);
  // A harness with no account window has nothing to read: no unknown warning, no quota verdict (meteredCaveat says why).
  for (const provider of (laneProvider ? [laneProvider] : WINDOWED_HARNESS_IDS).filter(id => WINDOWED_HARNESS_IDS.includes(id))) {
    if (!known(provider)) continue;
    const title = HARNESSES[provider].title;
    const threshold = t[`${provider}WarnPct`];
    const other = models.prefer !== null && models.prefer !== provider ? models.prefer : null;
    const steer = other && models[other].pct < t[`${other}WarnPct`] ? `; route new work to ${HARNESSES[other].title}` : "";
    for (const w of r[provider].windows ?? []) {
      if (w.pct === null || w.pct === undefined) continue;
      const ahead = w.resets_at && Date.parse(w.resets_at) > at;
      if (w.pct >= t[`${provider}BlockPct`] && ahead) B("headroom-quota", `${title} ${w.label} window ${w.pct}% used, resets ${w.resets_at}: no ${title} lane starts before then`, provider);
      else if (w.pct >= threshold) W("headroom-quota", `${title} ${w.label} window ${w.pct}% used${w.resets_at ? `, resets ${w.resets_at}` : ""}${steer}`, provider);
    }
  }
  if (known("ci")) {
    const n = r.ci.queued + r.ci.in_progress;
    if (n >= t.ciWarnRuns) W("headroom-ci", `${r.ci.queued} queued and ${r.ci.in_progress} running workflow runs (at or over ${t.ciWarnRuns}): a new lane's checks will queue`);
  }
  return { block, warn };
}

/**
 * One line of the readings. `compact` (the Ops BATCH pane) gives each resource its state alone (ok, warn, BLOCK or ?),
 * with the detail only where one is short, so the pane changes only when the verdict does.
 */
export function headroomLine(r, t = DEFAULT_THRESHOLDS, { compact = false, provider = null } = {}) {
  const v = judgeHeadroom(r, t, { provider });
  const sessions = (s) => { const left = [s.idle && `${s.idle} idle`, s.spare && `${s.spare} spare`].filter(Boolean); return `${s.count}${left.length ? ` (${left.join(", ")})` : ""}`; };
  const unread = (key) => (Number.isFinite(r[key]?.stale_ms) ? `stale ${age(r[key].stale_ms)}` : "?");
  if (compact) {
    const of = { memory: "headroom-memory", cpu_idle_pct: "headroom-cpu", gpu: "headroom-gpu", processes: "headroom-processes", sessions: "headroom-sessions", github: "headroom-github", actions: "headroom-actions-budget", claude: "headroom-quota", codex: "headroom-quota", ci: "headroom-ci" };
    const names = { memory: "memory", cpu_idle_pct: "cpu", gpu: "gpu", processes: "processes", sessions: "sessions", github: "GitHub", actions: "Actions", claude: "Claude", codex: "Codex", ci: "CI" };
    const short = {
      memory: (m) => m.name, cpu_idle_pct: (c) => `${c}% idle`, gpu: g => `${g.utilization_pct}%`, processes: (p) => `${p.count}/${p.limit}`, sessions, github: (g) => `${g.remaining}/${g.limit}`, actions: (a) => `${spendText(a)}${allowanceWarns(a, t) ? allowanceText(a) : ""}`,
      codex: (c) => c.windows.filter(w => w.pct >= t.codexWarnPct).map(w => `${w.label} ${w.pct}%`).join(" "),
      claude: (c) => c.windows.filter((w) => w.pct >= t.claudeWarnPct).map((w) => `${w.label} ${w.pct}%`).join(" "), ci: (c) => `${c.queued + c.in_progress} runs`,
    };
    const state = (key) => {
      if (isNone(r[key])) return `${names[key]} ${unread(key)}`;
      const matches = x => x.code === of[key] && (!isHarness(key) || x.provider === key);
      const level = v.block.some(matches) ? "BLOCK" : v.warn.some(matches) ? "warn" : null;
      if (key === "sessions") return `${names[key]} ${level ? `${level} ` : ""}${sessions(r[key])}`; // the pane reads no occupancy: the count always shows
      return level ? `${names[key]} ${level} ${short[key](r[key])}` : `${names[key]} ok`;
    };
    return [`Headroom  ${v.block.length ? "BLOCK" : v.warn.some((w) => w.code !== "headroom-unknown") ? "warn" : "ok"}`, ...Object.keys(of).filter(key => !provider || !isHarness(key) || key === provider).map(state)].join(" · ");
  }
  const short = v.block.length ? `BLOCK ${[...new Set(v.block.map((b) => b.code))].join(", ")}`
    : v.warn.some((w) => w.code !== "headroom-unknown") ? `warn ${[...new Set(v.warn.filter((w) => w.code !== "headroom-unknown").map((w) => w.code))].join(", ")}` : "ok";
  const part = (key, f) => (isNone(r[key]) ? unread(key) : f(r[key]));
  return [`Headroom  ${short}`,
    `memory ${part("memory", (m) => m.name)}`,
    `cpu ${part("cpu_idle_pct", (c) => `${c}% idle`)}`,
    `gpu ${part("gpu", g => `${g.utilization_pct}%`)}`,
    `processes ${part("processes", (p) => `${p.count}/${p.limit ?? "unlimited"}`)}`,
    `sessions ${part("sessions", sessions)}`,
    `GitHub ${part("github", (g) => `${g.remaining}/${g.limit}`)}`,
    `Actions ${part("actions", (a) => `${spendText(a)}${allowanceText(a)}${a.blocked ? " blocked" : ""}`)}`,
    // A harness without an account window (Mirror) has no line: its spend is capped at its hosted provider.
    ...WINDOWED_HARNESS_IDS.filter(id => !provider || id === provider).map(id => `${HARNESSES[id].title} ${part(id, (c) => c.windows.map((w) => `${w.label} ${w.pct ?? "-"}%`).join(" "))}`),
    ...(provider && !WINDOWED_HARNESS_IDS.includes(provider) ? [`${HARNESSES[provider].title} no account window (capped at its hosted provider)`] : []),
    `CI ${part("ci", (c) => (c.queued ? `${c.queued} queued, ${c.in_progress} running` : `${c.in_progress} running`))}`].join(" · ");
}

async function main(argv) {
  const args = [...argv];
  const index = args.indexOf("--provider");
  const provider = index < 0 ? null : args[index + 1];
  if (index >= 0) args.splice(index, 2);
  const flags = new Set(args);
  if ((provider !== null && !isHarness(provider)) || args.some(a => !["--json", "--cached", "--line", "--compact"].includes(a))) {
    process.stderr.write(`usage: orbit chain headroom [--json] [--provider ${HARNESS_IDS.join("|")}] [--cached] [--line [--compact]]\n`); return 2;
  }
  // The project's main checkout: the repository CHAIN_REPO_ROOT (or the current directory) names, as plan-check reads it.
  const common = spawnRunner("git", ["-C", REPO_ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const root = common.code === 0 ? path.dirname(common.stdout.trim()) : REPO_ROOT;
  const readings = await readHeadroom({ readers: machineReaders({ main: root, cachedOnly: flags.has("--cached") }) });
  const t = thresholdsFrom(CHAIN.headroom);
  const verdict = judgeHeadroom(readings, t, { provider });
  const caveat = meteredCaveat(provider); // only a selected lane has one: the overview names no plan
  if (flags.has("--json")) process.stdout.write(`${JSON.stringify({ readings, thresholds: t, provider, models: modelAdvice(readings, t, { provider }), ...verdict, ...(provider ? { caveat } : {}) }, null, 2)}\n`);
  else if (flags.has("--line")) process.stdout.write(`${headroomLine(readings, t, { compact: flags.has("--compact"), provider })}\n`);
  else {
    process.stdout.write(`${headroomLine(readings, t, { provider })}\n`);
    for (const b of verdict.block) process.stdout.write(`  BLOCK ${b.code.padEnd(20)} ${b.detail}\n`);
    for (const w of verdict.warn) process.stdout.write(`  WARN  ${w.code.padEnd(20)} ${w.detail}\n`);
    if (caveat) process.stdout.write(`  NOTE  ${caveat}\n`);
  }
  return verdict.block.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
