// Local stop state only: no program/config load belongs on this gate's path.
// Owner class is attribution, not authentication; see docs/OPS-MENU.md.
import { appendFileSync, existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { acquireActivation } from './update-gate.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';

export const SCOPES = ['pull', 'update', 'refresh'];
export const LONG_BLOCK_MS = 24 * 60 * 60 * 1000;
export const freezeFile = (home = homedir()) => join(home, '.config', 'orbit', 'freezes.json');
export const freezeLog = (home = homedir()) => join(home, '.config', 'orbit', 'freeze-events.jsonl');
const text = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 4096 && !/[\x00-\x1f\x7f]/.test(v);
const date = v => text(v) && Number.isFinite(Date.parse(v));
const holderValid = h => h && Number.isSafeInteger(h.pid) && h.pid > 0 && date(h.started_at) && (h.pgid === undefined || h.pgid === h.pid);

export function validateFreeze(r) {
  if (!r || !text(r.id) || !SCOPES.includes(r.scope) || !['operator', 'agent'].includes(r.owner)
    || !text(r.reason) || !(r.project === null || (text(r.project) && isAbsolute(r.project))) || !date(r.created_at)
    || typeof r.holder_bound !== 'boolean'
    || (r.owner === 'agent' ? !holderValid(r.holder) : r.holder !== null || r.holder_bound)
    || (r.holder_bound ? r.expires_at !== null : !date(r.expires_at) || Date.parse(r.expires_at) <= Date.parse(r.created_at))) {
    throw new Error('invalid freeze record');
  }
  return r;
}

/** Exact process identity, including zombie/reuse detection. Failed observations stay unknown. */
export function processHolder(pid, { probe = spawnSync, env = process.env } = {}) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('holder PID must be a positive integer');
  const r = probe('ps', ['-o', 'stat=,lstart=', '-p', String(pid)], { encoding: 'utf8', timeout: 3000, env: { ...env, LC_ALL: 'C' } });
  if (r.status !== 0) {
    try { process.kill(pid, 0); } catch (e) { if (e.code === 'ESRCH') return { state: 'dead' }; }
    return { state: 'unknown' };
  }
  const [state, ...start] = r.stdout.trim().split(/\s+/);
  if (state.startsWith('Z')) return { state: 'dead' };
  const at = Date.parse(start.join(' '));
  return Number.isFinite(at) ? { state: 'alive', pid, started_at: new Date(at).toISOString() } : { state: 'unknown' };
}

/** A detached worker's group outlives its leader. Unknown ps results fail closed.
 * A reused leader PID cannot belong to the original group (the OS reserves live group IDs). */
export function groupHolder(holder, { probe = spawnSync, env = process.env } = {}) {
  const leader = processHolder(holder.pid, { probe, env });
  if (leader.state === 'alive' && leader.started_at !== holder.started_at) return { state: 'dead' };
  const r = probe('ps', ['-axo', 'pgid=,stat='], { encoding: 'utf8', timeout: 3000, env: { ...env, LC_ALL: 'C' } });
  if (r.status !== 0 || !r.stdout?.trim()) return { state: 'unknown' };
  const rows = r.stdout.trim().split('\n').map(line => line.trim().split(/\s+/));
  if (rows.some(([pgid, stat]) => !/^\d+$/.test(pgid) || !stat)) return { state: 'unknown' };
  return rows.some(([pgid, stat]) => Number(pgid) === holder.pgid && !stat.startsWith('Z'))
    ? { state: 'alive', started_at: holder.started_at } : { state: 'dead' };
}
const holderKey = h => h.pgid ? `group:${h.pgid}:${h.started_at}` : h.pid;

/** Missing state is empty; malformed, inaccessible or unsupported state is an automation stop. */
export function readFreezes({ home = homedir() } = {}) {
  const file = freezeFile(home);
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'));
    if (state?.version !== 1 || !Array.isArray(state.records)) throw new Error('invalid freeze store');
    state.records.forEach(validateFreeze);
    if (new Set(state.records.map(r => r.id)).size !== state.records.length) throw new Error('duplicate freeze ID');
    return { records: state.records, errors: [] };
  } catch (e) {
    if (e.code === 'ENOENT') {
      try { lstatSync(file); } catch (missing) {
        if (missing.code === 'ENOENT') return { records: [], errors: [] };
      }
      // A dangling symlink is an unreadable existing record, not an absent store.
    }
    let since = null;
    try { since = statSync(file).mtime.toISOString(); } catch { /* age unknown; still blocks automation */ }
    return { records: [], errors: [{ id: 'unreadable', reason: `freeze state unreadable: ${e.message}`, created_at: since }] };
  }
}

/** Pure gate. holders uses PID keys for processes and group:PID:start keys for groups; observations are never guessed booleans. */
export function freezeDecision({ records = [], errors = [], holders = {}, scope, project = null, allProjects = false, mode = 'automatic', now = Date.now() }) {
  if (!SCOPES.includes(scope) || !['automatic', 'press', 'dispatch'].includes(mode)) throw new Error('invalid freeze gate scope or mode');
  const blocks = mode === 'automatic' ? [...errors] : [];
  for (const r of records) {
    if (r.scope !== scope || (!allProjects && r.project !== null && r.project !== project)) continue;
    if (mode !== 'automatic' && !(r.owner === 'operator' && scope === 'pull')) continue;
    if (!r.holder_bound && Date.parse(r.expires_at) <= now) continue;
    if (r.holder) {
      const observed = holders[holderKey(r.holder)];
      if (observed?.state === 'dead' || (observed?.state === 'alive' && observed.started_at !== r.holder.started_at)) continue;
      // Unknown liveness cannot release a surviving worker's freeze.
    }
    blocks.push(r);
  }
  return { blocked: blocks.length > 0, blocks };
}

/** Pure long-block report: callers can display it without rereading programs or sending messages. */
export function longBlocks(blocks, { now = Date.now(), limitMs = LONG_BLOCK_MS } = {}) {
  if (!Number.isFinite(limitMs) || limitMs < 0) throw new Error('invalid long-block limit');
  return blocks.filter(r => date(r.created_at) && now - Date.parse(r.created_at) > limitMs)
    .map(r => ({ ...r, age_ms: now - Date.parse(r.created_at) }));
}

export function describeFreeze(r) {
  if (r.id === 'unreadable') return r.reason;
  return `freeze ${r.id}: ${r.owner}${r.holder ? ` ${r.holder.pgid ? 'group' : 'pid'} ${r.holder.pid} started ${r.holder.started_at}` : ''}, ${r.scope}, ${r.project ?? 'machine'}: ${r.reason}; until ${r.holder_bound ? 'holder exits (no expiry)' : r.expires_at}`;
}

/** Remove dead holder-bound and expired freezes atomically. Unknown liveness stays conservatively intact. */
export function pruneDeadFreezes({ home = homedir(), now = Date.now(), probe = spawnSync, env = process.env } = {}) {
  const file = freezeFile(home);
  if (!existsSync(file)) return [];
  return withLock(`${file}.lock`, () => {
    const state = readFreezes({ home });
    if (state.errors.length) return [];
    const kept = [], pruned = [], holders = {};
    for (const r of state.records) {
      if (!r.holder_bound && Date.parse(r.expires_at) <= now) { pruned.push(r.id); continue; }
      if (r.holder) {
        const key = holderKey(r.holder);
        if (!holders[key]) holders[key] = r.holder.pgid ? groupHolder(r.holder, { probe, env }) : processHolder(r.holder.pid, { probe, env });
        const obs = holders[key];
        if (obs.state === 'dead' || (obs.state === 'alive' && obs.started_at !== r.holder.started_at)) {
          pruned.push(r.id); continue;
        }
      }
      kept.push(r);
    }
    if (pruned.length) {
      appendFileSync(freezeLog(home), `${JSON.stringify({ event: 'gc', at: new Date(now).toISOString(), count: pruned.length, ids: pruned })}\n`, { mode: 0o600 });
      writeAtomic(file, `${JSON.stringify({ version: 1, records: kept }, null, 2)}\n`);
    }
    return pruned;
  });
}

export function checkFreezes({ home = homedir(), scope, project = null, allProjects = false, mode = 'automatic', now = Date.now(), limitMs = LONG_BLOCK_MS } = {}) {
  const state = readFreezes({ home }), holders = {};
  let hasStale = false;
  for (const r of state.records) {
    if (!r.holder_bound && Date.parse(r.expires_at) <= now) { hasStale = true; continue; }
    if (r.holder && r.scope === scope && (allProjects || r.project === null || r.project === project)
      && mode === 'automatic' && (r.holder_bound || Date.parse(r.expires_at) > now)) {
      const key = holderKey(r.holder);
      if (!holders[key]) holders[key] = r.holder.pgid ? groupHolder(r.holder) : processHolder(r.holder.pid);
      const obs = holders[key];
      if (obs.state === 'dead' || (obs.state === 'alive' && obs.started_at !== r.holder.started_at)) hasStale = true;
    }
  }
  const decision = freezeDecision({ ...state, holders, scope, project, allProjects, mode, now });
  if (hasStale && !state.errors.length) {
    // Best-effort inline GC so dead PIDs never accumulate across checks; read-only stores stay non-fatal.
    try { pruneDeadFreezes({ home, now }); } catch { /* ignore read-only or lock contention during check */ }
  }
  return { ...decision, notices: longBlocks(decision.blocks, { now, limitMs }).map(r => `long block (${Math.floor(r.age_ms / 3600000)}h): ${describeFreeze(r)}`) };
}

function mutate(home, fn) {
  return withLock(`${freezeFile(home)}.lock`, () => {
    const state = readFreezes({ home });
    if (state.errors.length) throw new Error(state.errors[0].reason);
    const { records, event, result } = fn(state.records);
    // Audit intent before changing authority. A failed log write must never silently lift a freeze.
    appendFileSync(freezeLog(home), `${JSON.stringify(event)}\n`, { mode: 0o600 });
    writeAtomic(freezeFile(home), `${JSON.stringify({ version: 1, records }, null, 2)}\n`);
    return result;
  });
}

export function setFreeze(options) {
  const release = options.scope === 'update' ? acquireActivation({ home: options.home, env: options.env }) : null;
  try { return setFreezeActivated(options); } finally { release?.(); }
}

function setFreezeActivated({ home = homedir(), scope, project = null, owner, reason, expires_at = null, holder = null, holder_bound = false, now = Date.now() }) {
  const record = validateFreeze({ id: randomUUID(), scope, project, owner, reason, expires_at, holder, holder_bound, created_at: new Date(now).toISOString() });
  if (holder) {
    const actual = processHolder(holder.pid);
    if (!(holder.pgid && actual.state === 'dead') && (actual.state !== 'alive' || actual.started_at !== holder.started_at)) throw new Error('holder is dead, changed or unreadable');
  }
  return mutate(home, records => ({ records: [...records, record], result: record, event: { event: 'set', at: record.created_at, record } }));
}

export function liftFreeze({ home = homedir(), id, owner, holder = null, confirmation, now = Date.now() }) {
  return mutate(home, records => {
    const record = records.find(r => r.id === id);
    if (!record) throw new Error(`unknown freeze ${id}`);
    if (owner === 'operator') {
      if (confirmation !== `lift ${id}`) throw new Error(`typed override required: --confirm 'lift ${id}'`);
    } else if (owner !== 'agent' || record.owner !== 'agent' || !holder || holder.pid !== record.holder.pid || holder.started_at !== record.holder.started_at) {
      throw new Error('only the owning agent or the operator command can lift this freeze');
    } else {
      const actual = processHolder(holder.pid);
      if (actual.state !== 'alive' || actual.started_at !== holder.started_at) throw new Error('owning holder is no longer live');
    }
    return { records: records.filter(r => r.id !== id), result: record,
      event: { event: owner === 'operator' ? 'override' : 'lift', at: new Date(now).toISOString(), owner, holder, confirmation, record } };
  });
}
