// Session actuals for ordinary task closure. BATCH owns its separate run/unit accounting.
import { closeSync, openSync, readdirSync, readFileSync, readSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { jsonLines, codexTranscript } from '../chain/codex.mjs';
import { readUsage } from '../chain/usage.mjs';
import { measureContext, transcriptCandidates } from '../chain/context-pct.mjs';
import { claudeHome, mainCheckout } from '../plugin/lib/claude-paths.mjs';
import { operatorSession } from '../plugin/lib/worktree-owner.mjs';
import { validRunId } from '../plugin/lib/paths.mjs';
import { dispatchDir } from './dispatch_headless.mjs';
import { MIRROR_SESSION_ID, mirrorActuals, mirrorDir, mirrorSession, recordForSession } from './mirror_dispatch.mjs';
import { antigravityRunUsage } from '../chain/antigravity.mjs';

export const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The session ids a harness assigns: Claude's, Codex's and Antigravity's are UUIDs, Mirror's a 32-hex conversation id. */
export const HARNESS_SESSION_ID = Object.freeze({ claude: SESSION_ID, codex: SESSION_ID, mirror: MIRROR_SESSION_ID, antigravity: SESSION_ID });
export const SESSION_HARNESSES = Object.freeze(Object.keys(HARNESS_SESSION_ID));
export const USAGE_FIELDS = ['input', 'cache_creation', 'cache_read', 'output'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const read = file => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const samePath = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };

/** Pure translation of a harness transcript into actuals; missing measurements stay absent. */
export function sessionActuals(provider, session, text) {
  const actuals = { session, harness: provider };
  const context = measureContext(provider, text);
  if (context) actuals.context_pct = context.pct;
  const events = [...jsonLines(text)];
  let usage = {};
  const modelOf = model => { if (typeof model === 'string' && model.trim()) actuals.model = model; };
  if (provider === 'claude') {
    const measured = readUsage(text);
    if (!measured) return actuals;
    modelOf(measured.model);
    const usages = events.filter(e => e.type === 'assistant' && e.message?.usage && e.message.model !== '<synthetic>').map(e => e.message.usage);
    const keys = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'];
    // The shared reader treats absent fields as zero and skips malformed messages. Neither is evidence
    // for a task's actuals: retain only counters observed throughout, and no totals if a message was invalid.
    const valid = usages.every(u => keys.every(k => u[k] === undefined || count(u[k])));
    const known = valid ? USAGE_FIELDS.filter((_, i) => usages.every(u => count(u[keys[i]]))) : [];
    if (known.length === 4 && Number.isFinite(measured.cost_usd) && measured.cost_usd >= 0) actuals.cost_usd = measured.cost_usd;
    usage = Object.fromEntries(known.filter(k => count(measured.tokens[k])).map(k => [k, measured.tokens[k]]));
  } else {
    modelOf(events.findLast(e => e.type === 'turn_context' && e.payload?.model)?.payload.model);
    const snapshots = events.filter(e => e.type === 'event_msg' && e.payload?.type === 'token_count' && e.payload.info?.total_token_usage);
    const usages = snapshots.length ? [snapshots.at(-1).payload.info.total_token_usage]
      : events.filter(e => e.type === 'turn.completed').map(e => e.usage);
    const cached = u => u?.cached_input_tokens ?? u?.cache_read_input_tokens;
    // Codex reports no cache-creation counter. Its input includes cache reads; without the cache count,
    // uncached input is unknown too. Never assign a dollar price to Codex's subscription tokens.
    // The BATCH reader requires both input and output. Closure preserves independently readable buckets,
    // taking the latest cumulative rollout snapshot, or summing completed turns from the headless stream.
    const buckets = usages.map(u => {
      const cache = cached(u), cacheKnown = count(cache) && (!count(u?.input_tokens) || cache <= u.input_tokens);
      return { input: cacheKnown && count(u?.input_tokens) ? u.input_tokens - cache : null,
        cache_read: cacheKnown ? cache : null, output: u?.output_tokens };
    });
    for (const key of ['input', 'cache_read', 'output']) {
      if (buckets.length && buckets.every(u => count(u[key]))) {
        const total = buckets.reduce((sum, u) => sum + u[key], 0);
        if (count(total)) usage[key] = total;
      }
    }
  }
  if (Object.keys(usage).length) actuals.usage = usage;
  return actuals;
}

/** Allocate only counters not already recorded on other tasks of this session. Missing or regressed
 * counters are unknown; context is a reading at closure rather than an additive measurement.
 * On shared sessions (previous.length > 0), stamps cost_attribution: 'shared-session' and never
 * falls back to full cumulative session cost when delta attribution cannot be isolated. */
export function sessionGrowth(actuals, previous) {
  const result = { ...actuals };
  const remaining = (value, values) => {
    if (!Number.isFinite(value) || values.some(v => !Number.isFinite(v) || v < 0)) return undefined;
    const delta = value - values.reduce((sum, v) => sum + v, 0);
    return Number.isFinite(delta) && delta >= 0 ? delta : undefined;
  };
  delete result.cost_usd;
  const cost = remaining(actuals.cost_usd, previous.map(a => a.cost_usd));
  if (cost !== undefined) result.cost_usd = cost;
  else if (previous.length > 0 && actuals.cost_usd !== undefined) result.cost_attribution = 'shared-session';
  delete result.usage;
  const usage = {};
  for (const key of USAGE_FIELDS) {
    const delta = remaining(actuals.usage?.[key], previous.map(a => a.usage?.[key]));
    if (count(delta)) usage[key] = delta;
  }
  if (Object.keys(usage).length) result.usage = usage;
  return result;
}

// Claude projects directories inside isolated router worker homes (~/.orbit/router/workers/<name>/.claude/projects).
export function workerClaudeTranscripts(session, env = process.env) {
  if (!SESSION_ID.test(session ?? '')) return [];
  const home = env.HOME || homedir();
  const workersDir = join(home, '.orbit', 'router', 'workers');
  const out = [];
  let workers = [];
  try { workers = readdirSync(workersDir, { withFileTypes: true }); } catch { return out; }
  for (const w of workers) {
    if (!w.isDirectory()) continue;
    const projects = join(workersDir, w.name, '.claude', 'projects');
    let dirs = [];
    try { dirs = readdirSync(projects, { withFileTypes: true }); } catch { continue; }
    for (const d of dirs) {
      if (d.isDirectory()) out.push(join(projects, d.name, `${session}.jsonl`));
    }
  }
  return out;
}

/** Read the final on-disk transcript text for a provider/session across primary and worker homes, falling back to log. */
export function transcriptForSession(provider, session, { cwd = process.cwd(), main = mainCheckout(cwd), env = process.env, log = '' } = {}) {
  const files = provider === 'claude'
    ? [...transcriptCandidates(session, { cwd, main, env }), ...workerClaudeTranscripts(session, env)]
    : [codexTranscript(session, env)];
  return files.map(read).find(Boolean) || log || '';
}

/** Dispatch history can outlive its worktree or transcript. In an interactive close, any launch for
 * another (or unknown) worker makes attribution unknown rather than crediting the closer. */
function anotherWorker(env, cwd, task, at, warn) {
  if (!task) return false;
  try {
    const root = dispatchDir({ env, cwd });
    let names;
    try { names = readdirSync(root); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
    for (const name of names) {
      if (!validRunId(name)) continue;
      let run;
      try { run = JSON.parse(read(join(root, name, 'run.json'))); } catch { continue; }
      if (run?.task !== task) continue;
      let session = run.session;
      if (!session && run.provider === 'codex') {
        session = [...jsonLines(read(join(root, name, 'events.jsonl')))].find(e => e.type === 'thread.started')?.thread_id;
      }
      if (run.provider !== at.provider || session !== at.session) {
        warn('task has another dispatch worker; closing without new actuals');
        return true;
      }
    }
    return false;
  } catch {
    warn('dispatch history unavailable; actuals unknown');
    return true;
  }
}

/** Resolve a headless launch by task and worktree, never by the newest session in a shared directory. */
function headlessSession(env, cwd, task) {
  if (!validRunId(env.ORBIT_DISPATCH_RUN)) return null;
  const dir = join(dispatchDir({ env, cwd }), env.ORBIT_DISPATCH_RUN);
  let run;
  try { run = JSON.parse(read(join(dir, 'run.json'))); } catch { return null; }
  if (run?.task !== task || !samePath(run.worktree, cwd) || !SESSION_HARNESSES.includes(run.provider)) return null;
  // Use this dispatch's immutable identity, not the worktree's latest interactive/resume record, which a later
  // dispatch may replace. The shared Mirror reader owns native usage decoding.
  if (run.provider === 'mirror') return MIRROR_SESSION_ID.test(run.session ?? '')
    ? { provider: 'mirror', session: run.session, record: run } : null;
  // Antigravity's monitor records the conversation id its stream names; the usage is in that stream.
  if (run.provider === 'antigravity') return SESSION_ID.test(run.session ?? '')
    ? { provider: 'antigravity', session: run.session, log: read(join(dir, 'events.jsonl')), model: run.launched?.model ?? null } : null;
  const log = read(join(dir, 'events.jsonl'));
  // Codex exec names its thread in the event stream; the managed app-server client records it in run.json.
  const session = run.provider === 'claude' || run.codex_mode === 'app-server' ? run.session
    : [...jsonLines(log)].find(e => e.type === 'thread.started')?.thread_id;
  return typeof session === 'string' && SESSION_ID.test(session) ? { provider: run.provider, session, log } : null;
}

/** Read the current session at close time. A telemetry failure reports unknowns and never blocks closure. */
export function dispatchedActuals({ env = process.env, cwd = process.cwd(), task, warn = message => console.error(`backlog: ${message}`) } = {}) {
  let at;
  if (env.ORBIT_DISPATCH_RUN) {
    try { at = headlessSession(env, cwd, task); } catch { /* missing state or repository */ }
    if (!at) { warn('dispatch record does not match this task/worktree or has no session; actuals unknown'); return null; }
  } else {
    const claude = operatorSession(env);
    if (claude && SESSION_ID.test(claude.session)) at = { provider: 'claude', session: claude.session };
    else if (SESSION_ID.test(env.CODEX_THREAD_ID ?? '')) at = { provider: 'codex', session: env.CODEX_THREAD_ID };
    else {
      // Mirror: the launch record its environment names, else this worktree's own record while Mirror's lock holds
      // the worktree (ops/mirror_dispatch.mjs); its usage comes from Mirror's agent store, not a transcript.
      let found = null;
      try { found = mirrorSession({ env, cwd }); } catch { /* not a repository, or no record */ }
      if (!found) return null;
      at = { provider: 'mirror', session: found.record.session, record: found.record };
    }
  }
  if (!env.ORBIT_DISPATCH_RUN && anotherWorker(env, cwd, task, at, warn)) return null;
  if (at.provider === 'antigravity') {
    const usage = antigravityRunUsage(at.log, at.model);
    if (!usage) { warn(`session usage unavailable for antigravity ${at.session}; closing with unknown measurements`); return { session: at.session, harness: 'antigravity' }; }
    return { session: at.session, harness: 'antigravity', model: usage.model, usage: usage.tokens, cost_usd: usage.cost_usd };
  }
  if (at.provider === 'mirror') {
    const actuals = mirrorActuals(at.record, { env, warn });
    if (!actuals.usage) warn(`session usage unavailable for mirror ${at.session}; closing with unknown measurements`);
    return actuals;
  }
  const text = transcriptForSession(at.provider, at.session, { cwd, main: mainCheckout(cwd), env, log: at.log || '' });
  const actuals = sessionActuals(at.provider, at.session, text);
  if (!actuals.usage && actuals.cost_usd === undefined) warn(`session usage unavailable for ${at.provider} ${at.session}; closing with unknown measurements`);
  return actuals;
}

const HEAD_CHUNK = 64 * 1024, HEAD_LIMIT = 4 * 1024 * 1024;

/** The first parseable top-level `timestamp` in a transcript's complete lines, as epoch milliseconds, or null. */
export function firstTimestamp(text) {
  for (const e of jsonLines(text)) {
    const at = typeof e.timestamp === 'string' ? Date.parse(e.timestamp) : NaN;
    if (Number.isFinite(at)) return at;
  }
  return null;
}

/** When a transcript's session began: its first timestamp, read from the head of the file (a transcript runs to
 * megabytes, the first timestamped line sits within its first few), or null without one. */
export function transcriptStart(file) {
  let fd;
  try { fd = openSync(file, 'r'); } catch { return null; }
  try {
    const decoder = new StringDecoder('utf8'), buf = Buffer.alloc(HEAD_CHUNK);
    let tail = '';
    for (let pos = 0; pos < HEAD_LIMIT;) {
      const n = readSync(fd, buf, 0, buf.length, pos);
      if (!n) return firstTimestamp(tail + decoder.end());
      pos += n;
      const text = tail + decoder.write(buf.subarray(0, n)), cut = text.lastIndexOf('\n') + 1;
      const at = firstTimestamp(text.slice(0, cut));
      if (at !== null) return at;
      tail = text.slice(cut);
    }
    return null;
  } catch { return null; } finally { closeSync(fd); }
}

/**
 * When each closed task's dispatched session began, for the routing ledger's landed cycle: `(id, actuals)` gives the
 * first timestamp in the session's transcript, or null without one. Claude: the folders closure reads (the main
 * checkout's and cwd's), then any projects folder named for one of the task's worktrees, whose branch carries the
 * task id (task_brief.mjs); Codex: the session's rollout.
 */
export function sessionStarts({ main, cwd, env = process.env }) {
  const projects = join(claudeHome(env), 'projects');
  let folders = null;
  const worktreeFolders = (id) => {
    if (folders === null) { try { folders = readdirSync(projects); } catch { folders = []; } }
    const token = `-${String(id).toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    return folders.filter((f) => f.includes(`${token}-`) || f.endsWith(token)).map((f) => join(projects, f));
  };
  let mirrorRoot;
  return (id, { harness, session } = {}) => {
    if (harness === 'mirror') {
      // Mirror keeps no transcript Orbit reads for a start time; the launch record's own start is the session's.
      if (!MIRROR_SESSION_ID.test(session ?? '')) return null;
      try { mirrorRoot ??= mirrorDir({ env, cwd: main }); } catch { return null; }
      const at = Date.parse(recordForSession(mirrorRoot, session)?.started ?? '');
      return Number.isFinite(at) ? at : null;
    }
    if (!SESSION_ID.test(session ?? '')) return null;
    const files = harness === 'claude'
      ? [...transcriptCandidates(session, { main, cwd, env }), ...worktreeFolders(id).map((dir) => join(dir, `${session}.jsonl`)), ...workerClaudeTranscripts(session, env)]
      : harness === 'codex' ? [codexTranscript(session, env)] : [];
    for (const file of files) {
      const at = file ? transcriptStart(file) : null;
      if (at !== null) return at;
    }
    return null;
  };
}
