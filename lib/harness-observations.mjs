// Incremental native readers retain derived touches and byte cursors, never conversation archives.
import { closeSync, fstatSync, openSync, readSync, statSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { claudeTouches, claudeRefusals, codexTouches, codexThread, observeTurn, collect, liveProcs, psProcs, format } from '../ops/agent_holds.mjs';
import { endsOnQuestion } from '../ops/tab_status.mjs';
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex');
/** How long a session's transcript folders are reused before every project folder is probed again: the cadence of
 * process discovery (`associationsVerifiedAt`), so a transcript in a second folder shows within that same window. */
export const LOCATE_MS = 10000;
const stamp = st => `${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`;
const empty = (provider, st) => ({ provider, inode: `${st.dev}:${st.ino}`, identity: null, offset: 0, pending: '', fence: '',
  turnAt: 0, turnError: false, thread: null, activity: null, asks: [], touches: {}, calls: {}, refused: [], error: null, model: null, requests: [] });
function addTouches(state, touches) {
  for (const touch of touches) {
    // An undated touch cannot be superseded safely by a dated one.
    const key = JSON.stringify([touch.path, touch.how, touch.at === 0]);
    if (!state.touches[key] || state.touches[key].at <= touch.at) state.touches[key] = touch;
  }
}
function reduce(state, line) {
  let row;
  try { row = JSON.parse(line); } catch { state.turnError = true; state.error = 'malformed native transcript record'; state.activity = null; return; }
  if (state.provider === 'jev') {
    if (Object.values(row.reranker ?? {}).includes('jev') || row.jev_fallback) {
      state.requests.push({ id: row.request_id ?? null, model: row.model ?? null, state: row.error ? 'failed' : 'complete',
        cost: row.cost_usd ?? null, evidence: { timestamp: row.ts ?? null, latencyMs: row.latency_ms ?? null, reranker: row.reranker, fallback: row.jev_fallback ?? null }, error: row.error ?? null });
      state.requests = state.requests.slice(-64);
    }
    return;
  }
  observeTurn(state, row, state.provider);
  if (state.provider === 'claude') {
    state.model = row.message?.model ?? state.model;
    const refused = claudeRefusals(line);
    for (const id of refused) { delete state.calls[id]; if (!state.refused.includes(id)) state.refused.push(id); }
    for (const block of Array.isArray(row.message?.content) ? row.message.content : []) {
      if (block.type === 'tool_use' && block.id && !state.refused.includes(block.id)) {
        state.calls[block.id] = claudeTouches(JSON.stringify({ ...row, message: { ...row.message, content: [block] } }));
      } else if (block.type === 'tool_result' && !refused.has(block.tool_use_id)) {
        addTouches(state, state.calls[block.tool_use_id] ?? []); delete state.calls[block.tool_use_id];
      }
    }
    return;
  }
  if (row.type === 'session_meta') state.thread = codexThread(line);
  const payload = row.payload ?? {};
  if (row.type === 'turn_context') state.model = payload.model ?? state.model;
  if (row.type === 'event_msg') {
    if (payload.type === 'task_started') state.activity = 'working';
    if (payload.type === 'task_complete') { state.activity = endsOnQuestion(payload.last_agent_message) ? 'waiting' : 'done'; state.asks = []; }
    if (payload.type === 'turn_aborted') { state.activity = 'interrupted'; state.asks = []; }
  }
  if (row.type === 'response_item') {
    if (payload.type === 'function_call' && payload.name === 'request_user_input') state.asks.push(payload.call_id);
    if (payload.type === 'function_call_output') state.asks = state.asks.filter(id => id !== payload.call_id);
  }
  addTouches(state, codexTouches(line));
}
export class TranscriptObservations {
  constructor(db = null, { now = Date.now } = {}) {
    this.db = db; this.now = now; this.cursors = new Map(); this.seen = new Set(); this.lastSeen = new Map(); this.locations = new Map(); this.stats = { bytes: 0, records: 0, resets: 0, locates: 0 };
    if (db) {
      db.exec('CREATE TABLE IF NOT EXISTS harness_cursors (path TEXT PRIMARY KEY, body TEXT NOT NULL)'); // safety-allow: SQLite statement
      for (const r of db.prepare('SELECT * FROM harness_cursors').all()) { this.cursors.set(r.path, JSON.parse(r.body)); this.lastSeen.set(r.path, now()); }
    }
  }
  read(path, provider, via = '') {
    if (!['claude', 'codex', 'jev'].includes(provider)) throw new Error('unsupported native transcript provider');
    const st = statSync(path); this.seen.add(path); this.lastSeen.set(path, this.now());
    if (!st.isFile()) throw new Error('transcript is not a regular file');
    let state = this.cursors.get(path), changed = state?.identity !== stamp(st);
    if (changed) {
      const fd = openSync(path, 'r');
      try {
        const read = (at, length) => { const bytes = Buffer.alloc(length), n = readSync(fd, bytes, 0, length, at); this.stats.bytes += n; return bytes.subarray(0, n); };
        const reset = !state || state.provider !== provider || state.turnAt === undefined || state.inode !== `${st.dev}:${st.ino}` || st.size <= state.offset ||
          fingerprint(read(Math.max(0, state.offset - 256), Math.min(state.offset, 256))) !== state.fence;
        if (reset) { state = empty(provider, st); this.stats.resets++; }
        // Stage a copy: a disappearing/replaced/truncated source cannot publish a half-updated cursor.
        else state = structuredClone(state);
        let pending = Buffer.from(state.pending, 'base64');
        const deadline = this.now() + 25000;
        while (state.offset < st.size) {
          if (this.now() > deadline) throw new Error('transcript indexing deadline exceeded');
          const bytes = read(state.offset, Math.min(65536, st.size - state.offset));
          if (!bytes.length) throw new Error('transcript truncated during read');
          state.offset += bytes.length; pending = Buffer.concat([pending, bytes]);
          let end;
          while ((end = pending.indexOf(10)) >= 0) {
            const line = pending.subarray(0, end).toString('utf8'); pending = pending.subarray(end + 1);
            if (line.trim()) { reduce(state, line); this.stats.records++; }
          }
          if (pending.length > 8 << 20) throw new Error('native transcript record exceeds reader bound');
        }
        if (stamp(fstatSync(fd)) !== stamp(st) || stamp(statSync(path)) !== stamp(st)) throw new Error('transcript changed while reading');
        state.pending = pending.toString('base64');
        state.fence = fingerprint(read(Math.max(0, state.offset - 256), Math.min(state.offset, 256)));
        state.identity = stamp(st); state.changedAt = this.now();
        this.cursors.set(path, state);
        this.db?.prepare('INSERT OR REPLACE INTO harness_cursors VALUES (?, ?)').run(path, JSON.stringify(state));
      } finally { closeSync(fd); }
    }
    let activity = state.error ? null : state.activity;
    if (activity === 'working' && state.asks.length) activity = 'waiting';
    return { turnAt: state.turnAt, turnError: state.turnError || Boolean(state.pending), requests: state.requests ?? [], thread: state.thread, model: state.model, status: activity === 'interrupted' ? 'done' : activity,
      presentationStatus: activity === 'done' ? 'idle' : activity,
      touches: [...Object.values(state.touches), ...Object.values(state.calls).flat()].map(t => ({ ...t, via })),
      revision: state.identity, verifiedAt: this.now(), changedAt: state.changedAt, error: state.error };
  }
  /**
   * The project folders that hold a session's transcript. Probing every folder for every session on every collection
   * was three quarters of a collection's CPU on a machine with thousands of project folders
   * (docs/research/machine-throttle.md), so the folders found are reused for `LOCATE_MS` and only then probed again.
   * A session with no transcript yet is probed each time, so its first one shows without that wait.
   */
  folders(projects, session, list) {
    const key = `${projects}\0${session}`, now = this.now(), known = this.locations.get(key);
    if (known?.dirs.length && now - known.at < LOCATE_MS) { known.asked = now; return known.dirs; }
    const dirs = list().filter(dir => existsSync(join(projects, dir, `${session}.jsonl`)));
    this.locations.set(key, { dirs, at: now, asked: now }); this.stats.locates++;
    return dirs;
  }
  prune() {
    for (const [key, known] of this.locations) if (this.now() - known.asked >= 30000) this.locations.delete(key);
    for (const path of this.cursors.keys()) if (this.now() - (this.lastSeen.get(path) ?? 0) >= 30000) { this.cursors.delete(path); this.seen.delete(path); this.lastSeen.delete(path); this.db?.prepare('DELETE FROM harness_cursors WHERE path = ?').run(path); }
  }
}
export function observationEnvelope(agent, holds, observedAt, revision = null) {
  return { harness: agent.tool, model: agent.model ?? null, session: agent.session ?? null,
    process: { pid: agent.pid, started: agent.processStarted ?? agent.started },
    repository: agent.repository ?? null, worktrees: [...new Set([...holds.filter(h => h.key === agent.key).map(h => h.wt), ...(agent.associated ?? [])])],
    activity: agent.tool === 'mirror' || agent.sourceError ? 'unknown' : agent.status || 'unknown', presentationActivity: agent.sourceError ? null : agent.status === 'working' || agent.status === 'waiting' ? agent.status : agent.presentationStatus ?? agent.status ?? 'unknown', presence: 'running',
    sourceRevision: revision, observedAt, capabilities: { activity: ['claude', 'codex'].includes(agent.tool), ownership: agent.tool !== 'jev' }, error: agent.sourceError ?? null };
}
export function retrievalObservation(record, observedAt) {
  return { harness: 'jev', model: record.model ?? null, session: null, process: null, repository: record.repository ?? null, worktrees: [],
    kind: 'retrieval-request', activity: record.state ?? 'unknown', sourceRevision: record.id ?? null, observedAt,
    capabilities: { activity: false, ownership: false }, evidence: record.evidence ?? null, cost: record.cost ?? null, error: record.error ?? null };
}
export class HarnessObservations {
  constructor(db = null, { env = process.env, now = Date.now, discover = liveProcs, sample = env => env.OPS_PROCS ? JSON.parse(readFileSync(env.OPS_PROCS, 'utf8')) : psProcs(env) } = {}) {
    this.env = env; this.now = now; this.discover = discover; this.sample = sample;
    this.transcripts = new TranscriptObservations(db, { now }); this.procs = []; this.discoveredAt = 0; this.sampledAt = 0;
    this.stats = { discoveries: 0, samples: 0, collections: 0 }; this.generation = 0;
    if (db) db.exec('CREATE TABLE IF NOT EXISTS harness_observations (repo TEXT PRIMARY KEY, body TEXT NOT NULL)'); // safety-allow: SQLite statement
    this.db = db;
  }
  processes() {
    const now = this.now();
    if (!this.discoveredAt || now - this.discoveredAt >= 10000) {
      this.procs = this.discover(this.env); this.discoveredAt = now; this.sampledAt = now; this.stats.discoveries++;
    } else if (now - this.sampledAt >= 2000) {
      const present = this.sample(this.env); this.stats.samples++; this.sampledAt = now;
      const old = new Map(this.procs.map(p => [`${p.pid}:${p.started}`, p]));
      this.procs = present.map(p => ({ ...old.get(`${p.pid}:${p.started}`), ...p }));
    }
    return this.procs;
  }
  collect(main, worktrees) {
    const observedAt = this.now(); this.stats.collections++;
    const value = collect({ main, worktrees, env: this.env, processes: this.processes(), transcripts: this.transcripts, now: Math.floor(observedAt / 1000) });
    const holds = [...value.holds.values()];
    const keys = new Set(holds.map(h => h.key));
    for (const a of value.agents.values()) if (worktrees.some(w => a.cwd === w || a.cwd?.startsWith(`${w}/`))) keys.add(a.key);
    for (const a of value.agents.values()) if (keys.has(a.key) && a.parent) keys.add(a.parent);
    value.agents = new Map([...value.agents].filter(([key]) => keys.has(key)));
    const agents = [...value.agents.values()];
    const pids = new Set(agents.map(a => a.pid));
    const byPid = new Map(value.processes.map(p => [p.pid, p]));
    for (const pid of [...pids]) { let p = byPid.get(pid); const seen = new Set(); while (p && !seen.has(p.pid)) { seen.add(p.pid); pids.add(p.pid); p = byPid.get(p.ppid); } }
    for (const p of value.processes) if (worktrees.some(w => p.cwd === w || p.cwd?.startsWith(`${w}/`))) pids.add(p.pid);
    value.processes = value.processes.filter(p => pids.has(p.pid));
    const observations = agents.map(a => observationEnvelope({ ...a, repository: main, associated: worktrees.filter(w => a.cwd === w || a.cwd?.startsWith(`${w}/`)) }, holds, observedAt, a.sourceRevision));
    // Mirror's recorded launches qualify presence only; token counts never imply working/waiting.
    const mirrorRoot = join(main, '.orbit', 'mirror');
    if (existsSync(mirrorRoot)) for (const name of readdirSync(mirrorRoot)) {
      try {
        const file = join(mirrorRoot, name, 'record.json'), record = JSON.parse(readFileSync(file, 'utf8'));
        if (!worktrees.includes(record.worktree) || observations.some(o => o.harness === 'mirror' && o.process?.pid === record.pid)) continue;
        const p = this.procs.find(p => p.pid === record.pid);
        const ended = ['ended', 'failed'].includes(record.phase);
        observations.push({ harness: 'mirror', model: record.model ?? null, session: record.session ?? null,
          process: { pid: record.pid ?? null, started: p?.started ?? null }, repository: main, worktrees: [record.worktree], activity: 'unknown',
          presence: ended ? 'exited' : !p ? 'unknown' : /(?:^|\/)mirror(?:\s|$)/.test(p.args) && p.started * 1000 <= Date.parse(record.started) ? 'running' : 'unknown',
          sourceRevision: stamp(statSync(file)), observedAt, capabilities: { activity: false, ownership: false }, error: null });
      } catch (e) { observations.push({ harness: 'mirror', repository: main, activity: 'unknown', presence: 'unknown', observedAt, error: e.message, capabilities: { activity: false, ownership: false } }); }
    }
    try {
      const config = JSON.parse(readFileSync(join(main, '.orbit/config.json'), 'utf8'));
      const log = config.designMap?.log;
      if (log) {
        const file = log.startsWith('~/') ? join(this.env.HOME, log.slice(2)) : log.startsWith('/') ? log : join(main, log);
        if (existsSync(file)) for (const row of this.transcripts.read(file, 'jev').requests) observations.push(retrievalObservation({ ...row, repository: main }, observedAt));
      }
    } catch (error) { observations.push(retrievalObservation({ repository: main, error: error.message }, observedAt)); }
    const result = { schemaVersion: 1, generation: ++this.generation, observedAt, state: 'fresh', observations, records: format(value), processVerifiedAt: this.sampledAt, associationsVerifiedAt: this.discoveredAt,
      processes: value.processes, diagnostics: { ...this.stats, ...this.transcripts.stats } };
    this.db?.prepare('INSERT OR REPLACE INTO harness_observations VALUES (?, ?)').run(main, JSON.stringify(result));
    return result;
  }
}
