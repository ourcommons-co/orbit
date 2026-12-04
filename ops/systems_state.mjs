// systems_state.mjs: read-only, zero-network local snapshot of Orbit's background & operator systems
// for Ops HOME (SYSTEMS and NEEDS YOU) and menu_state.mjs. Never fetches, writes, or throws.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { LONG_BLOCK_MS, longBlocks, readFreezes } from '../lib/freeze.mjs';
import { POLICY_VERSION, SUPERSEDED_POLICIES } from '../lib/router/profiles.mjs';
import { routerStatus } from '../lib/status.mjs';
import { staleMintFailure } from '../lib/pm-notices.mjs';
import { landerState } from '../plugin/lib/lander-state.mjs';

const DAY_MS = 86_400_000;
const HEALTH_STALE_MS = 2 * DAY_MS;
const CRASH_LOOKBACK_MS = 7 * DAY_MS;
export const HEADLESS_SILENT_MS = 20 * 60_000;

const canon = (p) => { try { return realpathSync(p); } catch { return resolve(p); } };
const stateDirOf = (main, env = process.env) => (env?.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit'));

function readJsonStrict(file) {
  if (!existsSync(file)) return { ok: false, missing: true, value: null, error: null };
  try {
    return { ok: true, missing: false, value: JSON.parse(readFileSync(file, 'utf8')), error: null };
  } catch (e) {
    return { ok: false, missing: false, value: null, error: e.message || String(e) };
  }
}

function projectConfig(main) {
  const res = readJsonStrict(join(main, '.orbit', 'config.json'));
  return res.ok && res.value && typeof res.value === 'object' && !Array.isArray(res.value) ? res.value : null;
}

/** Read `~/.config/orbit/maintain/{schedule,projects,outcomes}.json` for `main`. */
export function maintainState(main, { env = process.env, now = Date.now() } = {}) {
  const base = { optedIn: false, enrolled: false, cadence: null, refusal: null, error: null };
  if (!main) return base;
  const home = env.HOME || homedir();
  const dir = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'orbit', 'maintain');

  const sched = readJsonStrict(join(dir, 'schedule.json'));
  if (!sched.ok && !sched.missing) return { ...base, error: `schedule unreadable: ${sched.error}` };
  const cadence = typeof sched.value?.cadence === 'string' && sched.value.cadence && sched.value.cadence !== 'off'
    ? sched.value.cadence : null;
  const optedIn = Boolean(cadence);

  const proj = readJsonStrict(join(dir, 'projects.json'));
  if (!proj.ok && !proj.missing) return { ...base, optedIn, cadence, error: `projects unreadable: ${proj.error}` };
  const target = canon(main);
  const enrolled = proj.value?.version === 1 && Array.isArray(proj.value.projects)
    && proj.value.projects.some((p) => typeof p === 'string' && canon(p) === target);

  const out = readJsonStrict(join(dir, 'outcomes.json'));
  if (!out.ok && !out.missing) return { ...base, optedIn, enrolled, cadence, error: `outcomes unreadable: ${out.error}` };
  let refusal = null;
  if (out.value?.version === 1 && out.value.projects && typeof out.value.projects === 'object') {
    for (const [k, v] of Object.entries(out.value.projects)) {
      if (v && typeof v === 'object' && canon(k) === target) {
        const sinceMs = Date.parse(v.since);
        const ageMs = Number.isFinite(sinceMs) && now >= sinceMs ? now - sinceMs : 0;
        refusal = {
          result: typeof v.result === 'string' && v.result.trim() ? v.result.trim() : 'pull refused',
          since: typeof v.since === 'string' ? v.since : null,
          ageHours: Math.floor(ageMs / 3_600_000),
          longBlock: Number.isFinite(sinceMs) && now - sinceMs > LONG_BLOCK_MS,
        };
        break;
      }
    }
  }
  const au = readJsonStrict(join(dir, 'auto-update.json'));
  const auState = readJsonStrict(join(dir, 'auto-update-state.json'));
  const autoUpdate = au.ok && au.value?.version === 1 && au.value.enabled
    ? {
        enabled: true,
        cadence: au.value.cadence ?? null,
        allBrew: Boolean(au.value.all_brew),
        lastRun: auState.value?.last_run ?? null,
        refusal: auState.value?.refusal ?? null,
        deferred: auState.value?.deferred ?? null,
      }
    : null;

  return { optedIn, enrolled, cadence, refusal, ...(autoUpdate ? { autoUpdate } : {}), error: null };
}

/** True when `orbit maintain` is scheduled for `main` and has no open pull refusal or error. */
export function maintainAutoActive(main, env = process.env) {
  const m = maintainState(main, { env });
  return Boolean(m.optedIn && m.enrolled && !m.refusal && !m.error);
}

/** Read `<state>/health/scorecard.json` strictly read-only. */
export function healthState(main, { env = process.env, now = Date.now() } = {}) {
  if (!main) return { present: false, status: 'absent', date: null, stale: false, warnings: [], unavailable: null };
  const file = join(stateDirOf(main, env), 'health', 'scorecard.json');
  const res = readJsonStrict(file);
  if (res.missing) return { present: false, status: 'absent', date: null, stale: false, warnings: [], unavailable: null };
  if (!res.ok) return { present: true, status: 'unavailable', date: null, stale: false, warnings: [], unavailable: res.error || 'unreadable health scorecard' };
  const card = res.value;
  if (!card || typeof card !== 'object' || Array.isArray(card) || typeof card.date !== 'string') {
    return { present: true, status: 'unavailable', date: null, stale: false, warnings: [], unavailable: 'malformed health scorecard' };
  }
  const dateMs = Date.parse(`${card.date}T00:00:00Z`);
  const stale = Number.isFinite(dateMs) && now - dateMs > HEALTH_STALE_MS;
  const telemetryPct = card.telemetry?.completeness_pct ?? null;
  const duplicates = card.telemetry?.shared_session_duplicates ?? 0;
  const escalations = card.drain?.human_escalations ?? 0;
  const quarantined = card.drain?.quarantined_tasks ?? 0;
  const tripwires = card.drain?.tripwire_fires ?? 0;
  const longBlockCount = card.hygiene?.long_blocks ?? 0;
  const socratesRatio = card.socrates?.mean_incorporation_ratio ?? null;

  const warnings = [];
  if (card.telemetry?.status === 'warn') {
    if (telemetryPct != null && telemetryPct < (card.telemetry?.target_pct ?? 95)) {
      warnings.push(`telemetry ${telemetryPct}% (<${card.telemetry?.target_pct ?? 95}%)`);
    }
    if (duplicates > 0) warnings.push(`${duplicates} shared-session dup`);
  }
  if (card.drain?.status === 'warn') {
    warnings.push(`${escalations} drain escalations/7d`);
  }
  if (quarantined > 0) warnings.push(`${quarantined} quarantined`);
  if (card.hygiene?.status === 'warn') {
    if (card.hygiene?.freeze_errors > 0) warnings.push('freeze store unreadable');
    else if (longBlockCount > 0) warnings.push(`${longBlockCount} long-blocked freeze`);
  }
  if (card.socrates?.status === 'warn' && socratesRatio != null) {
    warnings.push(`socrates incorporation ${Math.round(socratesRatio * 100)}%`);
  }

  return {
    present: true,
    status: card.status === 'warn' ? 'warn' : 'ok',
    date: card.date,
    stale,
    telemetryPct,
    duplicates,
    escalations,
    quarantined,
    tripwires,
    longBlocks: longBlockCount,
    socratesRatio,
    warnings,
    unavailable: null,
  };
}

/** Lander summary when `landing.authority === 'lander'`; null otherwise. Zero network. */
export function landerStateSummary(main, { env = process.env, config = null } = {}) {
  if (!main) return null;
  const cfg = config ?? projectConfig(main);
  if (cfg?.landing?.authority !== 'lander') return null;
  const dir = join(stateDirOf(main, env), 'land');
  const local = landerState(dir);
  let held = null;
  let pause = null;
  if (existsSync(dir)) {
    try {
      const heldRecords = readdirSync(dir)
        .filter((f) => /^b-.*\.json$/.test(f))
        .map((f) => readJsonStrict(join(dir, f)).value)
        .filter((r) => r && r.state === 'held' && (r.mode ?? 'land') === 'land')
        .sort((a, b) => Date.parse(b.created ?? '') - Date.parse(a.created ?? ''));
      if (heldRecords.length) {
        const h = heldRecords[0];
        held = {
          batch: h.id ?? 'unknown',
          reason: h.hold_reason ?? 'held',
          waiting: h.waiting ?? h.prs?.length ?? 0,
          heldAt: h.held_at ?? null,
        };
      }
    } catch { /* ignore unreadable directory listing; local.state already covers failures */ }
    const p = readJsonStrict(join(dir, 'pause.json'));
    if (p.ok && p.value && typeof p.value === 'object') {
      pause = {
        pct: Number.isFinite(p.value.pct) ? p.value.pct : null,
        since: typeof p.value.since === 'string' ? p.value.since : null,
        waiting: Array.isArray(p.value.ready) ? p.value.ready.length : 0,
        reason: typeof p.value.reason === 'string' ? p.value.reason : 'spending pause',
      };
    }
  }
  return {
    state: local.state,
    since: local.since ?? null,
    stopRequested: Boolean(local.stop_requested),
    detail: local.detail ?? null,
    held,
    pause,
  };
}

/** Router activation summary when `router.mode === 'automatic'`; null otherwise. Zero network. */
export function routerStateSummary(main, { env = process.env, now = Date.now(), config = null } = {}) {
  if (!main) return null;
  const cfg = config ?? projectConfig(main);
  if (cfg?.router?.mode !== 'automatic') return null;
  const home = env.HOME || homedir();
  const file = join(home, '.orbit', 'router', `activation-${createHash('sha256').update(main).digest('hex').slice(0, 24)}.json`);
  const res = readJsonStrict(file);
  let rec = null;
  if (res.missing) {
    rec = null;
  } else if (!res.ok) {
    rec = { unavailable: res.error || 'unreadable activation record' };
  } else {
    const r = res.value;
    const valid = r && r.policy === POLICY_VERSION && r.project === main && r.seat === 'operator'
      && Array.isArray(r.profiles) && r.grants && r.gates && r.reference
      && typeof r.expires_at === 'string' && Number.isFinite(Date.parse(r.expires_at));
    rec = valid ? r : SUPERSEDED_POLICIES.includes(r?.policy) ? { superseded: r.policy } : { unavailable: 'invalid activation record' };
  }
  const st = routerStatus('automatic', rec, { now });
  const expiresMs = st?.expires_at ? Date.parse(st.expires_at) : NaN;
  const daysLeft = Number.isFinite(expiresMs) ? Math.max(0, Math.ceil((expiresMs - now) / DAY_MS)) : null;
  return {
    state: st?.state ?? 'none',
    expiresAt: st?.expires_at ?? null,
    daysLeft,
    detail: st?.detail ?? null,
  };
}

/** Active & long-blocked freezes affecting `main` (or machine-wide) from `~/.config/orbit/freezes.json`. */
export function freezeStateSummary(main, { env = process.env, now = Date.now() } = {}) {
  const home = env.HOME || homedir();
  const state = readFreezes({ home });
  const target = main ? canon(main) : null;
  const active = state.records.filter((r) => {
    if (r.project !== null && target && canon(r.project) !== target) return false;
    return r.holder_bound || Date.parse(r.expires_at) > now;
  });
  const long = longBlocks(active, { now, limitMs: LONG_BLOCK_MS }).map((r) => ({
    id: r.id,
    scope: r.scope,
    reason: r.reason,
    ageHours: Math.floor(r.age_ms / 3_600_000),
  }));
  return {
    active: active.length,
    longBlocks: long,
    errors: state.errors.map((e) => e.reason),
  };
}

function commandOfPid(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  const r = spawnSync('ps', ['-ww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 });
  if (r.status === 0) return r.stdout.trim();
  try { process.kill(pid, 0); return undefined; } catch (e) { return e.code === 'ESRCH' ? null : undefined; }
}

/** Running, silent (>20m), and recent crashed (<7d) headless dispatches under `<state>/dispatch/`. */
export function headlessStateSummary(main, { env = process.env, now = Date.now(), silentMs = HEADLESS_SILENT_MS, probe = commandOfPid } = {}) {
  const out = { running: [], silent: [], crashed: [] };
  if (!main) return out;
  const root = join(stateDirOf(main, env), 'dispatch');
  if (!existsSync(root)) return out;
  let names = [];
  try { names = readdirSync(root); } catch { return out; }
  for (const name of names) {
    const dir = join(root, name);
    let st;
    try { st = statSync(dir); } catch { continue; }
    if (!st.isDirectory()) continue;
    // Exited runs need no ps check.
    if (existsSync(join(dir, 'exit.json')) || existsSync(join(dir, 'final.md'))) continue;
    const run = readJsonStrict(join(dir, 'run.json')).value;
    if (!run || typeof run !== 'object') continue;
    let last = 0;
    try {
      for (const f of readdirSync(dir)) {
        try { last = Math.max(last, statSync(join(dir, f)).mtimeMs); } catch { /* in flight */ }
      }
    } catch { /* vanished */ }
    const cmd = probe(run.pid);
    if (cmd === undefined) continue;
    const base = {
      id: run.id ?? name,
      task: run.task ?? null,
      provider: run.provider ?? null,
      started: run.started ?? null,
      worktree: run.worktree ?? null,
    };
    if (!cmd || !cmd.includes(dir)) {
      const startedMs = Date.parse(run.started ?? '');
      if (Number.isFinite(startedMs) && now - startedMs > CRASH_LOOKBACK_MS) continue;
      out.crashed.push({ ...base, state: 'crashed' });
    } else {
      const quiet = now - (last || now);
      if (quiet >= silentMs) {
        out.silent.push({ ...base, state: 'silent', silentMinutes: Math.floor(quiet / 60_000) });
      } else {
        out.running.push({ ...base, state: 'running' });
      }
    }
  }
  const byNewest = (a, b) => String(b.started ?? '').localeCompare(String(a.started ?? ''));
  out.running.sort(byNewest);
  out.silent.sort(byNewest);
  out.crashed.sort(byNewest);
  return out;
}

/** Running and failed/crashed background PM mint jobs under `<state>/pm/mints/`, stale failures left out. Zero network. */
export function pmMintsStateSummary(main, { env = process.env, probe = commandOfPid } = {}) {
  const out = { running: [], failed: [] };
  if (!main) return out;
  const root = join(stateDirOf(main, env), 'pm', 'mints');
  if (!existsSync(root)) return out;
  let names = [];
  try { names = readdirSync(root); } catch { return out; }
  const jobs = [];
  for (const name of names) {
    const dir = join(root, name);
    let st;
    try { st = statSync(dir); } catch { continue; }
    if (!st.isDirectory()) continue;
    const job = readJsonStrict(join(dir, 'job.json')).value;
    if (job && typeof job === 'object') jobs.push({ name, job });
  }
  for (const { name, job } of jobs) {
    const base = { id: job.id ?? name, title: job.title ?? name, mode: job.mode ?? 'single', startedAt: job.startedAt ?? null, error: job.error ?? null };
    if (job.status === 'failed' || job.status === 'crashed') {
      // A dry-run probe, or a failure a later mint of the same slug landed past, needs nobody.
      if (!staleMintFailure(job, jobs.map((j) => j.job))) out.failed.push({ ...base, status: job.status });
    } else if (job.status === 'running') {
      const cmd = Number.isInteger(job.pid) ? probe(job.pid) : null;
      if (cmd === null) out.failed.push({ ...base, status: 'crashed', error: base.error || 'monitor exited unexpectedly' });
      else out.running.push({ ...base, status: 'running' });
    }
  }
  const byNewest = (a, b) => String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? ''));
  out.running.sort(byNewest);
  out.failed.sort(byNewest);
  return out;
}

/** Read cached 3rd-party tools status and upgrade history strictly read-only (zero network). */
export function toolsState({ env = process.env, now = Date.now() } = {}) {
  const home = env.HOME || homedir();
  const cacheFile = join(env.XDG_CACHE_HOME || join(home, '.cache'), 'orbit', 'tools-status.json');
  const stateFile = join(home, '.local', 'state', 'orbit', 'tools', 'state.json');
  const cached = readJsonStrict(cacheFile);
  const state = readJsonStrict(stateFile);
  if (cached.missing && state.missing) {
    return { present: false, checkedAt: null, stale: false, outdatedCount: 0, blockedCount: 0, nonOrbitOutdatedBrew: 0, lastUpgrade: null };
  }
  const checkedMs = Date.parse(cached.value?.checkedAt || '');
  const stale = Number.isFinite(checkedMs) && now - checkedMs > DAY_MS;
  return {
    present: true,
    checkedAt: cached.value?.checkedAt ?? null,
    stale,
    outdatedCount: Number(cached.value?.outdatedCount) || 0,
    blockedCount: Number(cached.value?.blockedCount) || 0,
    nonOrbitOutdatedBrew: Array.isArray(cached.value?.nonOrbitOutdatedBrew) ? cached.value.nonOrbitOutdatedBrew.length : 0,
    lastUpgrade: state.value?.lastUpgrade ?? null,
  };
}

/** Collect every local systems signal in one read-only pass (zero network). */
export function collectSystemsState(main, { env = process.env, now = Date.now(), probe = commandOfPid } = {}) {
  const cfg = main ? projectConfig(main) : null;
  return {
    version: 1,
    capturedAt: now,
    maintain: maintainState(main, { env, now }),
    health: healthState(main, { env, now }),
    tools: toolsState({ env, now }),
    lander: landerStateSummary(main, { env, config: cfg }),
    router: routerStateSummary(main, { env, now, config: cfg }),
    freezes: freezeStateSummary(main, { env, now }),
    headless: headlessStateSummary(main, { env, now, probe }),
    pmMints: pmMintsStateSummary(main, { env, probe }),
  };
}
