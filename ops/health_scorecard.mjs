#!/usr/bin/env node
// health_scorecard.mjs: deterministic, zero-LLM BAU health scorecard rollup from local project state.
//
// Aggregates four post-remediation checkpoints without network or LLM calls:
//   - Day 15 hygiene: dead-PID freeze / stale-state counters and active/long-blocked freezes
//   - Day 45 telemetry: >= 95% non-null usage/pr/ci_attempts/outcome and 0 shared-session duplicates over the last 40 agent-executed
//     DONE closes (a session or run in actuals)
//   - Day 75 drain: < 2 human escalations per 7 days, tripwire fires, and quarantined tasks under <state>/drain/
//   - Socrates precision: mean diff-incorporation ratio across recorded Socrates reviews
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheByHarness, cacheWarning } from '../lib/cache-rate.mjs';
import { LONG_BLOCK_MS, longBlocks, readFreezes } from '../lib/freeze.mjs';
import { parseDispositions, verifyIncorporation } from '../lib/socrates-incorporation.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { backlogOf, ledger } from './backlog_cli.mjs';

export const TELEMETRY_WINDOW = 40;
export const TELEMETRY_TARGET_PCT = 95;
export const ESCALATION_WEEKLY_LIMIT = 2;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const TRIPWIRE_CODES = new Set([
  'repeated_failure',
  'high_churn_no_progress',
  'protected_scope_escape',
  'token_velocity_exceeded',
  'silent_or_wedged',
]);

/** Resolve the project's Orbit state directory (<main>/.orbit unless ORBIT_STATE_DIR is set). */
export function stateDirOf(main, env = process.env) {
  return env?.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit');
}

export const scorecardFile = (stateDir) => join(stateDir, 'health', 'scorecard.json');
export const scorecardHistoryFile = (stateDir) => join(stateDir, 'health', 'scorecard-history.jsonl');

const utcDate = (ms) => new Date(ms).toISOString().slice(0, 10);

function readJsonSafe(file) {
  if (!existsSync(file)) return { ok: false, missing: true, value: null, error: null };
  try {
    return { ok: true, missing: false, value: JSON.parse(readFileSync(file, 'utf8')), error: null };
  } catch (e) {
    return { ok: false, missing: false, value: null, error: e.message || String(e) };
  }
}

function readJsonLines(file) {
  if (!existsSync(file)) return { rows: [], malformed: 0 };
  let raw;
  try { raw = readFileSync(file, 'utf8'); } catch { return { rows: [], malformed: 1 }; }
  const rows = [];
  let malformed = 0;
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try { rows.push(JSON.parse(trimmed)); } catch { malformed += 1; }
  }
  return { rows, malformed };
}

/**
 * The closes telemetry judges: the newest `window` DONE tasks an agent executed (a session or run in their actuals),
 * by created, then id. A WONTFIX close or an umbrella closed by hand records no PR or CI, so it is not counted.
 */
export function telemetryCloses(all, window = TELEMETRY_WINDOW) {
  return all
    .filter((r) => r.status === 'DONE' && (r.actuals?.session || r.actuals?.run))
    .sort((a, b) => String(a.created ?? '').localeCompare(String(b.created ?? '')) || String(a.id).localeCompare(String(b.id)))
    .slice(-window);
}

function telemetryMetrics({ main, env, reconciled = null }) {
  let all;
  try {
    const b = backlogOf(main, env);
    all = ledger(b).all;
  } catch (e) {
    return {
      available: false,
      window: TELEMETRY_WINDOW,
      scanned: 0,
      complete: 0,
      completeness_pct: null,
      shared_session_duplicates: 0,
      target_pct: TELEMETRY_TARGET_PCT,
      status: 'ok',
      detail: e.message || 'backlog unavailable',
    };
  }
  const reconciledById = new Map();
  for (const item of reconciled?.tasks ?? []) {
    if (item?.id && item.actuals && typeof item.actuals === 'object') {
      reconciledById.set(item.id, item.actuals);
    }
  }
  const closed = telemetryCloses(all);
  let complete = 0;
  let sharedSessionDuplicates = 0;
  const paidSessions = new Set();

  for (const row of closed) {
    const rawActuals = reconciledById.get(row.id) ?? row.actuals;
    const a = rawActuals && typeof rawActuals === 'object' ? rawActuals : null;
    if (a && a.usage != null && a.pr != null && a.ci_attempts != null && a.outcome != null) {
      complete += 1;
    }
    if (a?.cost_attribution === 'shared-session') {
      sharedSessionDuplicates += 1;
    } else if (a?.session && a?.harness && a.cost_usd != null) {
      const key = `${a.harness}:${a.session}`;
      if (paidSessions.has(key)) sharedSessionDuplicates += 1;
      else paidSessions.add(key);
    }
  }

  const completenessPct = closed.length > 0 ? Math.round((complete / closed.length) * 1000) / 10 : null;
  const ok = closed.length === 0 || (completenessPct >= TELEMETRY_TARGET_PCT && sharedSessionDuplicates === 0);
  return {
    available: true,
    window: TELEMETRY_WINDOW,
    scanned: closed.length,
    complete,
    completeness_pct: completenessPct,
    shared_session_duplicates: sharedSessionDuplicates,
    target_pct: TELEMETRY_TARGET_PCT,
    status: ok ? 'ok' : 'warn',
  };
}

function hygieneMetrics({ env, now, hygiene }) {
  const home = env?.HOME || homedir();
  const state = readFreezes({ home });
  const active = state.records.filter((r) => r.holder_bound || Date.parse(r.expires_at) > now);
  const longBlocked = longBlocks(active, { now, limitMs: LONG_BLOCK_MS }).length;
  const prunedFreezes = Number.isInteger(hygiene?.pruned_freezes) ? hygiene.pruned_freezes : 0;
  const cleanedState = Number.isInteger(hygiene?.cleaned_state) ? hygiene.cleaned_state : 0;
  const status = state.errors.length > 0 || longBlocked > 0 ? 'warn' : 'ok';
  return {
    pruned_freezes: prunedFreezes,
    cleaned_state: cleanedState,
    active_freezes: active.length,
    long_blocks: longBlocked,
    freeze_errors: state.errors.length,
    status,
  };
}

function withinWindow(iso, cutoffMs) {
  if (!iso) return true;
  const ms = typeof iso === 'number' ? iso : Date.parse(iso);
  return !Number.isFinite(ms) || ms >= cutoffMs;
}

function drainMetrics({ stateDir, now }) {
  const drainRoot = join(stateDir, 'drain');
  const cutoff = now - WEEK_MS;
  let humanEscalations = 0;
  let tripwireFires = 0;
  let malformed = 0;
  const cacheItems = [];
  const quarantined = new Set();

  if (existsSync(drainRoot)) {
    let entries = [];
    try { entries = readdirSync(drainRoot, { withFileTypes: true }); } catch { malformed += 1; }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = join(drainRoot, entry.name);
      const drainDoc = readJsonSafe(join(dir, 'drain.json'));
      if (!drainDoc.ok && !drainDoc.missing) malformed += 1;
      const drainTs = drainDoc.value?.last_tick ?? drainDoc.value?.updated_at ?? drainDoc.value?.started ?? null;

      // A drain's tripwire quarantine (lib/drain-tripwires.mjs) is kept under tripwires.quarantined.
      const quarantinedDoc = drainDoc.value?.quarantined ?? drainDoc.value?.tripwires?.quarantined;
      if (drainDoc.ok && quarantinedDoc && withinWindow(drainTs, cutoff)) {
        const q = quarantinedDoc;
        if (Array.isArray(q)) {
          for (const item of q) {
            const id = typeof item === 'string' ? item : item?.task ?? item?.id;
            const at = typeof item === 'object' ? (item?.at ?? item?.ts ?? drainTs) : drainTs;
            if (id && withinWindow(at, cutoff)) quarantined.add(String(id));
          }
        } else if (typeof q === 'object') {
          for (const [id, info] of Object.entries(q)) {
            const at = typeof info === 'object' ? (info?.at ?? info?.ts ?? drainTs) : drainTs;
            if (withinWindow(at, cutoff)) quarantined.add(String(id));
          }
        }
      }

      for (const a of readJsonLines(join(dir, 'attempts.jsonl')).rows) {
        if (!a || typeof a !== 'object' || !a.run_dir || !withinWindow(a.ended ?? a.at, cutoff)) continue;
        const usage = readJsonSafe(join(a.run_dir, 'evidence.json')).value?.usage;
        if (usage) cacheItems.push({ harness: a.provider, usage });
      }

      for (const logName of ['log.jsonl', 'events.jsonl']) {
        const parsed = readJsonLines(join(dir, logName));
        malformed += parsed.malformed;
        for (const row of parsed.rows) {
          if (!row || typeof row !== 'object') continue;
          const ts = row.ts ?? row.at ?? row.timestamp ?? drainTs;
          if (!withinWindow(ts, cutoff)) continue;
          const kind = String(row.event ?? row.type ?? row.kind ?? '');
          const code = String(row.code ?? row.reason ?? '');
          if (/escalat|needs_human|human_escalation/i.test(kind) || row.action === 'escalate' || /human_escalation/i.test(code)) {
            humanEscalations += 1;
          }
          if (/tripwire/i.test(kind) || TRIPWIRE_CODES.has(code) || (Array.isArray(row.trips) && row.trips.length > 0)) {
            tripwireFires += 1;
          }
          if (/quarantin/i.test(kind) || row.step === 'quarantine' || code === 'quarantined') {
            const id = row.task ?? row.task_id ?? row.id ?? `${entry.name}:${quarantined.size}`;
            quarantined.add(String(id));
          }
        }
      }
    }
  }

  const cache = cacheByHarness(cacheItems);
  const cacheWarn = cacheWarning(cache);
  return {
    window_days: 7,
    human_escalations: humanEscalations,
    escalation_weekly_limit: ESCALATION_WEEKLY_LIMIT,
    tripwire_fires: tripwireFires,
    quarantined_tasks: quarantined.size,
    cache_hit_rate: cache,
    ...(cacheWarn ? { cache_warning: cacheWarn } : {}),
    malformed_records: malformed,
    status: humanEscalations < ESCALATION_WEEKLY_LIMIT && !cacheWarn ? 'ok' : 'warn',
  };
}

function scoreSocratesRecord(rec) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  if (rec.incorporation && typeof rec.incorporation === 'object') {
    const accepted = Number(rec.incorporation.accepted);
    const verified = Array.isArray(rec.incorporation.verified)
      ? rec.incorporation.verified.length
      : Number(rec.incorporation.verified);
    if (Number.isFinite(accepted) && accepted >= 0 && Number.isFinite(verified) && verified >= 0) {
      return { accepted, verified: Math.min(verified, accepted) };
    }
  }
  const dispositions = Array.isArray(rec.dispositions)
    ? rec.dispositions
    : (typeof rec.dispositions_markdown === 'string' ? parseDispositions(rec.dispositions_markdown) : null);
  if (!dispositions) return null;
  const changed = Array.isArray(rec.changed_files) ? rec.changed_files : [];
  const res = verifyIncorporation(dispositions, changed);
  return { accepted: res.accepted, verified: res.verified.length };
}

function socratesMetrics({ stateDir }) {
  const candidates = [];
  let malformed = 0;

  const scanDir = (dir, match) => {
    if (!existsSync(dir)) return;
    let names = [];
    try { names = readdirSync(dir); } catch { malformed += 1; return; }
    for (const name of names.sort()) {
      if (match(name)) candidates.push(join(dir, name));
    }
  };

  scanDir(join(stateDir, 'socrates'), (name) => name.endsWith('.json'));
  const drainRoot = join(stateDir, 'drain');
  if (existsSync(drainRoot)) {
    let entries = [];
    try { entries = readdirSync(drainRoot, { withFileTypes: true }); } catch { malformed += 1; }
    for (const entry of entries) {
      if (entry.isDirectory()) scanDir(join(drainRoot, entry.name), (name) => /^socrates.*\.json$/i.test(name));
    }
  }

  let reviews = 0;
  let acceptedFindings = 0;
  let verifiedFindings = 0;
  const ratios = [];

  for (const file of candidates) {
    const doc = readJsonSafe(file);
    if (!doc.ok) { malformed += 1; continue; }
    const scored = scoreSocratesRecord(doc.value);
    if (!scored) continue;
    reviews += 1;
    acceptedFindings += scored.accepted;
    verifiedFindings += scored.verified;
    if (scored.accepted > 0) ratios.push(scored.verified / scored.accepted);
  }

  const meanRatio = ratios.length > 0
    ? Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 1000) / 1000
    : null;
  const status = ratios.length > 0 && meanRatio < 1 ? 'warn' : 'ok';

  return {
    reviews,
    accepted_findings: acceptedFindings,
    verified_findings: verifiedFindings,
    mean_incorporation_ratio: meanRatio,
    malformed_records: malformed,
    status,
  };
}

/**
 * Compute a deterministic, zero-LLM BAU health scorecard from local project state.
 */
export function computeHealthScorecard({ main, env = process.env, now = Date.now(), hygiene = null, stateDir = null, reconciled = null } = {}) {
  const at = typeof now === 'function' ? now() : now;
  const resolvedState = stateDir ?? stateDirOf(main, env);
  const telemetry = telemetryMetrics({ main, env, reconciled });
  const hygieneOut = hygieneMetrics({ env, now: at, hygiene });
  const drain = drainMetrics({ stateDir: resolvedState, now: at });
  const socrates = socratesMetrics({ stateDir: resolvedState });
  const sections = [telemetry.status, hygieneOut.status, drain.status, socrates.status];
  const status = sections.includes('warn') ? 'warn' : 'ok';
  return {
    version: 1,
    date: utcDate(at),
    generated_at: new Date(at).toISOString(),
    status,
    telemetry,
    hygiene: hygieneOut,
    drain,
    socrates,
  };
}

/**
 * Atomically write <state>/health/scorecard.json and append at most one compact JSONL line per UTC day
 * to <state>/health/scorecard-history.jsonl.
 */
export function writeHealthScorecard(stateDir, scorecard) {
  const file = scorecardFile(stateDir);
  const history = scorecardHistoryFile(stateDir);
  mkdirSync(join(stateDir, 'health'), { recursive: true, mode: 0o700 });
  writeAtomic(file, `${JSON.stringify(scorecard, null, 2)}\n`);

  const existing = readJsonLines(history).rows;
  const alreadyRecorded = existing.some((row) => row?.date === scorecard.date);
  if (!alreadyRecorded) {
    appendFileSync(history, `${JSON.stringify(scorecard)}\n`, { mode: 0o600 });
  }
  return { written: true, history_appended: !alreadyRecorded, file, history_file: history };
}

/**
 * Strictly read-only scorecard loader. Returns null when absent, parsed scorecard when valid,
 * or { unavailable: reason } when unreadable/malformed. Never writes or throws.
 */
export function readHealthScorecard(stateDir) {
  const file = scorecardFile(stateDir);
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || typeof parsed.date !== 'string') {
      return { unavailable: 'malformed health scorecard' };
    }
    return parsed;
  } catch (e) {
    return { unavailable: e.message || 'unreadable health scorecard' };
  }
}

/**
 * Is a stored scorecard today's, so the daily tick can skip it? Not when its telemetry read 0% over scanned closes:
 * that zero came from a window or reconcile the tick has since corrected, so it is recomputed rather than kept all day.
 */
export function scorecardCurrent(existing, today) {
  if (!existing || existing.unavailable || existing.date !== today) return false;
  const t = existing.telemetry;
  return !(t?.scanned > 0 && t.completeness_pct === 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mainDir = process.argv[2] ? resolve(process.argv[2]) : process.cwd();
  const card = computeHealthScorecard({ main: mainDir });
  process.stdout.write(`${JSON.stringify(card, null, 2)}\n`);
}
