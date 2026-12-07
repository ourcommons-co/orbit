// drain-seat.mjs: shared read-only helpers for the drain High-tier independent seat hold (T-MXAAXVHL1WFT).
// Lives in plugin/lib/ so the plugin's rule-bypass guard stays self-contained while ops/drain.mjs, ops/land.mjs,
// ops/land_path.mjs and lib/pm-snapshot.mjs read the exact same durable records and validation rules.
import { accessSync, constants, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readConfig, routerSeatConfig } from './config.mjs';

export const SEAT_VERSION = 1;
export const SEAT_VERDICTS = Object.freeze(['accept', 'reject', 'skipped', 'unavailable']);
export const SEAT_HOLD_REASON = 'seat-hold';
export const SHA40 = /^[0-9a-f]{40}$/i;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const COUNTED_OUTCOMES = new Set(['launching', 'live', 'ended', 'landed']);

/** <state>: $ORBIT_STATE_DIR, else <main>/.orbit. */
export const drainStateRoot = (main, env = process.env) => (
  env?.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit')
);

/** Private seat store directory under the main checkout: <main>/.orbit/router/seat. */
export const seatStoreDir = (main) => join(main, '.orbit', 'router', 'seat');

/** Deterministic seat record path for one (pr, headSha) pair. */
export function seatRecordFile(main, pr, headSha) {
  if (!Number.isSafeInteger(pr) || pr <= 0) throw new Error(`invalid pull request number: ${pr}`);
  if (typeof headSha !== 'string' || !SHA40.test(headSha)) throw new Error(`invalid head SHA: ${headSha}`);
  return join(seatStoreDir(main), `pr-${pr}-${headSha.toLowerCase()}.json`);
}

/** Validate a stored independent seat record object (matches lib/router/seat.mjs validSeatRecord). */
export function isValidSeatRecord(r) {
  return isObject(r)
    && r.version === SEAT_VERSION
    && Number.isSafeInteger(r.pr) && r.pr > 0
    && (r.head_sha === null || (typeof r.head_sha === 'string' && SHA40.test(r.head_sha)))
    && ['high', 'medium', 'routine', 'unknown'].includes(r.tier)
    && SEAT_VERDICTS.includes(r.verdict)
    && Array.isArray(r.findings)
    && typeof r.recorded_at === 'string' && Number.isFinite(Date.parse(r.recorded_at))
    && r.hidden === true;
}

/**
 * Inspect the seat record for an exact (pr, headSha) pair.
 *   { state: 'missing', record: null }                    store or record absent (an older head's record never matches)
 *   { state: 'present', record, file }                    valid record for this exact (pr, headSha)
 *   { state: 'unreadable', record: null, error }          store or record unreadable, corrupt JSON, or schema mismatch
 * Never throws; callers fail closed on 'unreadable' and treat only verdict === 'accept' as accepted.
 */
export function inspectSeatRecord(main, pr, headSha) {
  const num = Number(pr);
  if (!Number.isSafeInteger(num) || num <= 0 || typeof headSha !== 'string' || !SHA40.test(headSha)) {
    return { state: 'unreadable', record: null, error: `invalid pull request (${pr}) or head SHA (${headSha})` };
  }
  const dir = seatStoreDir(main);
  try {
    const st = statSync(dir);
    if (!st.isDirectory()) return { state: 'unreadable', record: null, error: `seat store ${dir} is not a directory` };
    accessSync(dir, constants.R_OK | constants.X_OK);
  } catch (e) {
    if (e.code === 'ENOENT') return { state: 'missing', record: null };
    return { state: 'unreadable', record: null, error: `seat store unreadable (${e.code ?? e.message})` };
  }
  const normalizedHead = headSha.toLowerCase();
  const file = join(dir, `pr-${num}-${normalizedHead}.json`);
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return { state: 'missing', record: null };
    return { state: 'unreadable', record: null, error: `seat record unreadable (${e.code ?? e.message})` };
  }
  let record;
  try { record = JSON.parse(text); } catch (e) {
    return { state: 'unreadable', record: null, error: `corrupt seat record JSON (${e.message})` };
  }
  if (!isValidSeatRecord(record) || record.pr !== num || record.head_sha !== normalizedHead) {
    return { state: 'unreadable', record: null, error: `corrupt seat record schema: ${file}` };
  }
  return { state: 'present', record, file };
}

/** True when the main checkout's .orbit/config.json turns router.seat.enabled on. */
export function seatEnabledFor(main) {
  try {
    const config = readConfig(main);
    return routerSeatConfig(config?.router?.seat).enabled === true;
  } catch {
    return false;
  }
}

/**
 * True when a severity tier requires the drain High-tier hold.
 * Fails closed: only explicit 'routine' and 'medium' are exempt; 'high', 'unknown' and missing/unreadable tiers hold.
 */
export function tierRequiresHold(tier) {
  const normalized = typeof tier === 'string' ? tier.trim().toLowerCase() : '';
  return normalized !== 'routine' && normalized !== 'medium';
}

/** Fast check: does <state>/drain exist and hold at least one drain folder (or fail to read)? */
export function hasAnyDrainState(main, { env = process.env } = {}) {
  const root = join(drainStateRoot(main, env), 'drain');
  try {
    const entries = readdirSync(root, { withFileTypes: true });
    return entries.some((e) => e.isDirectory());
  } catch (e) {
    return e.code !== 'ENOENT';
  }
}

/**
 * Durable drain membership check over <state>/drain/* (AC6).
 * Matches a pull request by PR number or branch against each drain's durable `drain.json` (`member_prs`)
 * and by branch against `attempts.jsonl` (for launches whose PR was opened before the loop's next tick).
 * Returns `{ member, matches, unreadable }`.
 */
export function findDrainMembership(main, { pr = null, branch = null } = {}, { env = process.env } = {}) {
  const root = join(drainStateRoot(main, env), 'drain');
  const prNum = pr != null && /^[1-9]\d*$/.test(String(pr).replace(/^#/, '')) ? Number(String(pr).replace(/^#/, '')) : null;
  const branchName = typeof branch === 'string' && branch.trim() ? branch.trim() : null;
  let dirs;
  try {
    dirs = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch (e) {
    if (e.code === 'ENOENT') return { member: false, matches: [], unreadable: [] };
    return { member: false, matches: [], unreadable: [{ path: root, error: e.code ?? e.message }] };
  }
  const matches = [];
  const unreadable = [];
  const seen = new Set();
  const addMatch = (m) => {
    const key = `${m.drain}:${m.task ?? ''}:${m.pr ?? ''}:${m.branch ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    matches.push(m);
  };

  for (const name of dirs) {
    const dir = join(root, name);
    const metaFile = join(dir, 'drain.json');
    try {
      const text = readFileSync(metaFile, 'utf8');
      const meta = JSON.parse(text);
      if (!isObject(meta)) throw new Error('drain.json is not an object');
      const drainId = typeof meta.id === 'string' && meta.id ? meta.id : name;
      const memberPrs = meta.member_prs;
      if (isObject(memberPrs)) {
        for (const [k, entry] of Object.entries(memberPrs)) {
          if (!isObject(entry)) continue;
          const entryPr = Number.isSafeInteger(entry.pr) && entry.pr > 0 ? entry.pr : (/^[1-9]\d*$/.test(k) ? Number(k) : null);
          const entryBranch = typeof entry.branch === 'string' && entry.branch.trim() ? entry.branch.trim() : null;
          if ((prNum !== null && entryPr === prNum) || (branchName !== null && entryBranch === branchName)) {
            addMatch({
              drain: drainId,
              task: typeof entry.task === 'string' ? entry.task : null,
              pr: entryPr ?? prNum,
              branch: entryBranch ?? branchName,
              head_sha: typeof entry.head_sha === 'string' ? entry.head_sha : null,
              source: 'member_prs',
            });
          }
        }
      }
    } catch (e) {
      if (e.code !== 'ENOENT') unreadable.push({ path: metaFile, error: e.message });
    }

    if (branchName !== null) {
      const attemptsFile = join(dir, 'attempts.jsonl');
      try {
        const text = readFileSync(attemptsFile, 'utf8');
        for (const line of text.split('\n')) {
          if (!line.trim()) continue;
          let row;
          try { row = JSON.parse(line); } catch { continue; }
          if (!isObject(row) || !COUNTED_OUTCOMES.has(row.outcome)) continue;
          if (row.branch === branchName) {
            addMatch({
              drain: name,
              task: typeof row.task === 'string' ? row.task : null,
              pr: prNum,
              branch: branchName,
              head_sha: null,
              source: 'attempts',
            });
          }
        }
      } catch (e) {
        if (e.code !== 'ENOENT') unreadable.push({ path: attemptsFile, error: e.message });
      }
    }
  }
  return { member: matches.length > 0, matches, unreadable };
}

/** Path where `orbit land` records pull requests currently held by `seat-hold` (AC7). */
export const landSeatHoldsPath = (main, env = process.env) => join(drainStateRoot(main, env), 'land', 'seat-holds.json');

/** Read the lander's current `seat-hold` records: `{ holds: Record<string, object>, error: string|null }`. */
export function readLandSeatHolds(main, { env = process.env } = {}) {
  const file = landSeatHoldsPath(main, env);
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return { holds: {}, error: null };
    return { holds: {}, error: e.message };
  }
  try {
    const parsed = JSON.parse(text);
    if (!isObject(parsed)) return { holds: {}, error: `${file}: not a JSON object` };
    return { holds: parsed, error: null };
  } catch (e) {
    return { holds: {}, error: `${file}: ${e.message}` };
  }
}
