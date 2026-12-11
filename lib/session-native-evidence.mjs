// Read historical identity from an explicitly selected provider store and workspace.
import { open, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { CONVERSATION_ID, HOSTED_PROVIDERS } from './mirror-adapter.mjs';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const AGENT_ID = /^[a-z0-9][a-z0-9_-]*$/i;
const absolute = path => typeof path === 'string' && isAbsolute(path);
const matches = (pattern, id) => typeof id === 'string' && pattern.test(id);
const unresolved = reason => ({ ok: false, reason });

async function* records(file) {
  if (!(await stat(file)).isFile()) throw new Error('expected a regular evidence file');
  const handle = await open(file, 'r');
  try {
    for await (const line of handle.readLines()) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new SyntaxError('expected an event');
      yield row;
    }
  } finally { await handle.close(); }
}

// A timestamp can select a transcript for display. Binding an identity requires a unique source.
async function uniqueFile(store, paths) {
  if (!paths.length) return unresolved('missing-evidence');
  if (paths.length > 1) return unresolved('ambiguous-evidence');
  const file = await realpath(paths[0]);
  const path = relative(store, file);
  if (path === '..' || path.startsWith('..' + sep)) return unresolved('scope-mismatch');
  return { ok: true, file };
}

async function claude({ store, cwd, nativeId, parentId }) {
  const projects = join(store, 'projects');
  const name = parentId ? join(parentId, 'subagents', `agent-${nativeId}.jsonl`) : `${nativeId}.jsonl`;
  const paths = [];
  for (const folder of await readdir(projects, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    const path = join(projects, folder.name, name);
    try { await stat(path); paths.push(path); }
    catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  const match = await uniqueFile(store, paths);
  if (!match.ok) return match;
  let seen = false;
  for await (const row of records(match.file)) {
    if (row.type !== 'user' && row.type !== 'assistant') continue;
    if (row.sessionId !== (parentId ?? nativeId) || row.cwd !== cwd) return unresolved('record-mismatch');
    const wrongAgent = parentId ? row.agentId !== nativeId : row.agentId || row.isSidechain;
    if (wrongAgent) return unresolved('record-mismatch');
    seen = true;
  }
  if (!seen) return unresolved('missing-evidence');
  return { ok: true, sources: [match.file], lineage: parentId ? 'child' : 'root', parentId };
}

async function codex({ store, cwd, nativeId }) {
  const sessions = join(store, 'sessions');
  const entries = await readdir(sessions, { recursive: true, withFileTypes: true });
  const paths = entries.filter(e => e.name.startsWith('rollout-') && e.name.endsWith(`-${nativeId}.jsonl`))
    .map(e => join(e.parentPath, e.name));
  const match = await uniqueFile(store, paths);
  if (!match.ok) return match;
  for await (const row of records(match.file)) {
    const meta = row.payload;
    if (row.type !== 'session_meta' || meta?.id !== nativeId || meta.cwd !== cwd) return unresolved('record-mismatch');
    const subagent = meta.source?.subagent;
    const parents = [meta.parent_thread_id, subagent?.thread_spawn?.parent_thread_id].filter(id => id != null);
    if (parents.some(id => !matches(UUID, id) || id === nativeId || id !== parents[0])) return unresolved('record-mismatch');
    let lineage = 'unknown';
    if (parents.length || subagent) lineage = 'child';
    else if (['cli', 'exec', 'vscode'].includes(meta.source)) lineage = 'root';
    return { ok: true, sources: [match.file], lineage, parentId: parents[0] ?? null };
  }
  return unresolved('missing-evidence');
}

async function mirror({ store, cwd, nativeId, recordFile = null, hostedProvider = null }) {
  if (hostedProvider != null && (typeof hostedProvider !== 'string' || !Object.hasOwn(HOSTED_PROVIDERS, hostedProvider))) {
    return unresolved('invalid-scope');
  }
  // A hand-started (receiptless) conversation has no Orbit launch record: Mirror's own store is the only witness.
  const receiptless = recordFile == null;
  let record = null;
  if (!receiptless) {
    if (!absolute(recordFile) || hostedProvider == null) return unresolved('invalid-scope');
    record = JSON.parse(await readFile(recordFile, 'utf8'));
    const host = HOSTED_PROVIDERS[hostedProvider];
    if (record?.harness !== 'mirror' || record.provider !== hostedProvider || record.worktree !== cwd
      || record.session !== nativeId || typeof record.model !== 'string' || !record.model.trim()
      || (record.api != null && record.api !== host.api) || (record.endpoint != null && record.endpoint !== host.endpoint)) {
      return unresolved('record-mismatch');
    }
  }
  // The resume reader uses the latest message. Check every distinct recorded workspace/model for this ID.
  const { DatabaseSync } = await import('node:sqlite');
  if (!(await stat(store)).isFile()) throw new Error('expected a regular Mirror store');
  const db = new DatabaseSync(store, { readOnly: true });
  try {
    const rows = db.prepare('SELECT DISTINCT cwd, model FROM cli_user_messages WHERE conversation_id = ? LIMIT 2').all(nativeId);
    if (!rows.length) return unresolved('missing-evidence');
    if (rows.length > 1) return unresolved('ambiguous-evidence');
    if (rows[0].cwd !== cwd || typeof rows[0].model !== 'string' || !rows[0].model.trim()) return unresolved('record-mismatch');
    if (!receiptless && rows[0].model !== record.model) return unresolved('record-mismatch');
  } finally { db.close(); }
  // cli.db records cwd and model, never the hosted route: only a launch record verifies a host, so a receiptless
  // result names none, whatever host the caller supplied.
  if (receiptless) return { ok: true, sources: [store], lineage: 'unknown', parentId: null };
  return { ok: true, sources: [recordFile, store], hostedProvider, lineage: 'unknown', parentId: null };
}

// Antigravity keeps no local conversation store Orbit can read: only a launch's stream (run.json and events.jsonl in
// its runDir) witnesses a conversation ID. Without that stream, a hand-started conversation cannot be verified.
async function antigravity({ store, cwd, nativeId, runDir = null }) {
  if (runDir == null) return unresolved('unsupported-evidence');
  if (!absolute(runDir)) return unresolved('invalid-scope');
  const recordFile = join(runDir, 'run.json'), events = join(runDir, 'events.jsonl');
  for (const file of [recordFile, events]) {
    try { await stat(file); } catch (err) { if (err.code === 'ENOENT') return unresolved('unsupported-evidence'); throw err; }
  }
  const run = JSON.parse(await readFile(recordFile, 'utf8'));
  if (run?.provider !== 'antigravity' || run.worktree !== cwd || !absolute(run.route?.workerHome)
    || await realpath(run.route.workerHome) !== store || (run.session != null && run.session !== nativeId)) {
    return unresolved('record-mismatch');
  }
  let seen = false;
  for await (const row of records(events)) {
    if (!['init', 'step_update', 'result'].includes(row.event)) continue;
    const payload = row[row.event];
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return unresolved('malformed-evidence');
    if (row.event === 'init' && payload.cwd != null && payload.cwd !== cwd) return unresolved('record-mismatch');
    for (const id of [row.conversation_id, payload.conversation_id]) {
      if (id == null) continue;
      if (id !== nativeId) return unresolved('record-mismatch');
      seen = true;
    }
  }
  if (!seen) return unresolved('missing-evidence');
  return { ok: true, sources: [recordFile, events], lineage: 'unknown', parentId: null };
}

const readers = { claude, codex, mirror, antigravity };

/** Verify one provider-native key. All paths are explicit; see docs/PROVIDERS.md for the provider-specific inputs. */
export async function readNativeSessionEvidence(query = {}) {
  const { provider, store, cwd, nativeId, parentId = null } = query ?? {};
  if (typeof provider !== 'string' || !Object.hasOwn(readers, provider)) return unresolved('unsupported-provider');
  if (!absolute(store) || !absolute(cwd) || (parentId !== null && provider !== 'claude')) return unresolved('invalid-scope');
  const shape = provider === 'mirror' ? CONVERSATION_ID : parentId !== null ? AGENT_ID : UUID;
  if (!matches(shape, nativeId) || (parentId !== null && !matches(UUID, parentId))) return unresolved('invalid-id');
  try {
    const canonicalStore = await realpath(store);
    const result = await readers[provider]({ ...query, store: canonicalStore, parentId });
    return result.ok ? { ...result, provider, store: canonicalStore, cwd, nativeId } : result;
  } catch (err) {
    if (err.code === 'ENOENT') return unresolved('missing-evidence');
    return unresolved(err instanceof SyntaxError ? 'malformed-evidence' : 'unreadable-evidence');
  }
}
