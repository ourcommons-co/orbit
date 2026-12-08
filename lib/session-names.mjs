#!/usr/bin/env node
// Project-local persistent session names and exact lookup over verified native provider evidence.
// Stores a private binding index at <stateDir>/sessions/bindings.json (dir 0700, file 0600),
// synchronized with plugin/lib/state.mjs recoverable locking (withHeldLock) and writeAtomic.
import { spawnSync } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { isMain } from './is-main.mjs';
import { CONVERSATION_ID } from './mirror-adapter.mjs';
import { operatorHelp } from './operator-help.mjs';
import { readNativeSessionEvidence } from './session-native-evidence.mjs';
import { CONFIG_FILE, readConfig } from '../plugin/lib/config.mjs';
import { withHeldLock, writeAtomic } from '../plugin/lib/state.mjs';
import { operatorSession } from '../plugin/lib/worktree-owner.mjs';

export const STORE_VERSION = 1;
export const SESSIONS_SUBDIR = 'sessions';
export const BINDINGS_FILE = 'bindings.json';
export const BINDINGS_LOCK = 'bindings.lock';
export const SESSION_NAME_RE = /^[a-z]+-[a-z]+(?:-(?:[2-9]|[1-9]\d+))?$/;

const WORD_RE = /^[a-z]+$/;
const UUID_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const AGENT_ID_RE = /^[a-z0-9][a-z0-9_-]*$/i;
const RUN_TOKEN_RE = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
const PROVIDERS = new Set(['claude', 'codex', 'mirror', 'antigravity']);
const RECORD_STATUSES = new Set(['pending', 'bound', 'conflict', 'superseded', 'withdrawn']);
const CONFLICT_REASONS = new Set(['record-mismatch', 'ambiguous-evidence', 'scope-mismatch', 'malformed-evidence']);

export const ADJECTIVES = Object.freeze([
  'amber', 'brisk', 'calm', 'clear', 'cool', 'crisp', 'deft', 'dusk',
  'even', 'fair', 'faint', 'firm', 'fond', 'fresh', 'gentle', 'glad',
  'gold', 'good', 'grand', 'green', 'hale', 'keen', 'kind', 'late',
  'lean', 'light', 'lively', 'lone', 'lucid', 'mild', 'mint', 'misty',
  'neat', 'noble', 'open', 'pale', 'plain', 'plumb', 'prime', 'pure',
  'quick', 'quiet', 'rare', 'ready', 'rich', 'rosy', 'safe', 'sage',
  'sharp', 'shy', 'silky', 'sleek', 'slow', 'smart', 'smooth', 'soft',
  'solid', 'sound', 'spare', 'spry', 'still', 'stout', 'sunny', 'warm',
]);

export const NOUNS = Object.freeze([
  'acorn', 'alder', 'aspen', 'aster', 'basin', 'bay', 'birch', 'bloom',
  'bough', 'brook', 'cairn', 'cedar', 'chalk', 'cliff', 'cloud', 'clover',
  'coast', 'coral', 'cove', 'crane', 'creek', 'crest', 'daisy', 'dell',
  'dune', 'elm', 'ember', 'fern', 'field', 'finch', 'fjord', 'flint',
  'frost', 'glade', 'glen', 'gorse', 'grain', 'grove', 'haven', 'hazel',
  'heath', 'heron', 'hill', 'holly', 'inlet', 'iris', 'knoll', 'larch',
  'lark', 'laurel', 'leaf', 'ledge', 'lilac', 'linden', 'lotus', 'maple',
  'marsh', 'meadow', 'moss', 'oak', 'olive', 'otter', 'pine', 'willow',
]);

export const DEFAULT_VOCABULARY = Object.freeze({ adjectives: ADJECTIVES, nouns: NOUNS });

export class SessionStoreError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SessionStoreError';
    this.code = code;
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const cmpText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const isConflictReason = (reason) => CONFLICT_REASONS.has(reason);
const isoTime = (now = new Date()) => (now instanceof Date ? now : new Date(now)).toISOString();

function lstatOrNull(path) {
  try { return lstatSync(path); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}

/** Resolve realpath for existing paths or the nearest existing ancestor for non-existent paths. */
export function canonicalPath(p, base = process.cwd()) {
  if (typeof p !== 'string' || !p.trim()) throw new SessionStoreError('invalid-argument', 'expected a non-empty path');
  const abs = isAbsolute(p) ? p : resolve(base, p);
  try { return realpathSync.native(abs); } catch { /* climb to nearest existing ancestor */ }
  const parts = abs.split(sep);
  for (let i = parts.length - 1; i >= 1; i--) {
    try { return resolve(realpathSync.native(parts.slice(0, i).join(sep) || sep), ...parts.slice(i)); }
    catch { /* keep climbing */ }
  }
  return resolve(abs);
}

function withinDir(path, root) {
  return path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
}

function resolveMainCheckout(from) {
  const r = spawnSync('git', ['-C', from, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  if (r.status !== 0 || !r.stdout.trim()) return null;
  return canonicalPath(dirname(r.stdout.trim()));
}

function readAdoptedProjectName(main) {
  const config = readConfig(main);
  if (!config) return null;
  return typeof config.name === 'string' && config.name.trim() ? config.name.trim() : null;
}

/** Resolve the shared project state directory and binding-store file paths. */
export function resolveProjectState({ cwd = process.cwd(), project = null, stateDir = null, env = process.env } = {}) {
  const baseCwd = canonicalPath(cwd);
  if (stateDir !== null && stateDir !== undefined) {
    if (!isNonEmptyString(stateDir)) throw new SessionStoreError('invalid-argument', '--state requires a directory path');
    const resolved = canonicalPath(resolve(baseCwd, stateDir));
    let main = null;
    let projectName = null;
    if (basename(resolved) === '.orbit' && existsSync(join(dirname(resolved), CONFIG_FILE))) {
      main = canonicalPath(dirname(resolved));
      try { projectName = readAdoptedProjectName(main); } catch { /* explicit --state may inspect without config */ }
    }
    return sessionStorePaths(resolved, { main, projectName });
  }
  if (project !== null && project !== undefined) {
    if (!isNonEmptyString(project)) throw new SessionStoreError('invalid-argument', '--project requires a directory path');
    const target = resolve(baseCwd, project);
    const main = resolveMainCheckout(target);
    if (!main) throw new SessionStoreError('unadopted-project', `${target} is not inside a git repository`);
    if (!existsSync(join(main, CONFIG_FILE))) {
      throw new SessionStoreError('unadopted-project', `${main} has not adopted Orbit (no ${CONFIG_FILE})`);
    }
    const projectName = readAdoptedProjectName(main);
    return sessionStorePaths(join(main, '.orbit'), { main, projectName });
  }
  if (isNonEmptyString(env?.ORBIT_STATE_DIR)) {
    const resolved = canonicalPath(resolve(baseCwd, env.ORBIT_STATE_DIR));
    let main = null;
    let projectName = null;
    if (basename(resolved) === '.orbit' && existsSync(join(dirname(resolved), CONFIG_FILE))) {
      main = canonicalPath(dirname(resolved));
      try { projectName = readAdoptedProjectName(main); } catch { /* ignore unreadable config when ORBIT_STATE_DIR is explicit */ }
    } else {
      const detected = resolveMainCheckout(baseCwd);
      if (detected && canonicalPath(join(detected, '.orbit')) === resolved && existsSync(join(detected, CONFIG_FILE))) {
        main = detected;
        try { projectName = readAdoptedProjectName(main); } catch { /* ignore */ }
      }
    }
    return sessionStorePaths(resolved, { main, projectName });
  }
  const main = resolveMainCheckout(baseCwd);
  if (!main) throw new SessionStoreError('unadopted-project', `${baseCwd} is not inside a git repository`);
  if (!existsSync(join(main, CONFIG_FILE))) {
    throw new SessionStoreError('unadopted-project', `${main} has not adopted Orbit (no ${CONFIG_FILE})`);
  }
  const projectName = readAdoptedProjectName(main);
  return sessionStorePaths(join(main, '.orbit'), { main, projectName });
}

/** Paths for the session binding index and its recoverable lock inside a shared project state dir. */
export function sessionStorePaths(stateDir, { main = null, projectName = null } = {}) {
  const canonicalState = canonicalPath(stateDir);
  const sessionsDir = join(canonicalState, SESSIONS_SUBDIR);
  return {
    stateDir: canonicalState,
    sessionsDir,
    file: join(sessionsDir, BINDINGS_FILE),
    lock: join(sessionsDir, BINDINGS_LOCK),
    main,
    projectName,
  };
}

function projectSummary(paths) {
  return {
    name: paths.projectName ?? null,
    main: paths.main ?? null,
    stateDir: paths.stateDir,
  };
}

function validateNativeIdShape({ provider, nativeId, parentId = null }) {
  if (typeof provider !== 'string' || !PROVIDERS.has(provider)) return 'unsupported-provider';
  if (parentId !== null && parentId !== undefined && provider !== 'claude') return 'invalid-scope';
  if (parentId !== null && parentId !== undefined && (typeof parentId !== 'string' || !UUID_RE.test(parentId))) return 'invalid-id';
  const pattern = provider === 'mirror' ? CONVERSATION_ID : (parentId !== null && parentId !== undefined) ? AGENT_ID_RE : UUID_RE;
  if (typeof nativeId !== 'string' || !pattern.test(nativeId)) return 'invalid-id';
  return null;
}

/** Canonical scoped native key for one provider conversation (or Claude parent-scoped child). */
export function nativeKeyOf({ provider, store, nativeId, parentId = null } = {}) {
  const shapeErr = validateNativeIdShape({ provider, nativeId, parentId });
  if (shapeErr) throw new SessionStoreError(shapeErr, `invalid native identity (${shapeErr})`);
  if (typeof store !== 'string' || !isAbsolute(store)) {
    throw new SessionStoreError('invalid-scope', 'store must be an absolute path');
  }
  const canonicalStore = canonicalPath(store);
  const parentScope = provider === 'claude' ? (parentId ?? null) : null;
  return JSON.stringify([provider, canonicalStore, parentScope, nativeId]);
}

function normalizeVocabulary(vocabulary = DEFAULT_VOCABULARY) {
  if (!isPlainObject(vocabulary) || !Array.isArray(vocabulary.adjectives) || !Array.isArray(vocabulary.nouns)) {
    throw new SessionStoreError('invalid-argument', 'vocabulary must provide adjectives and nouns arrays');
  }
  const clean = (list, label) => {
    const out = [];
    const seen = new Set();
    for (const word of list) {
      if (typeof word !== 'string' || !WORD_RE.test(word)) {
        throw new SessionStoreError('invalid-argument', `vocabulary.${label} words must be lowercase ASCII letters`);
      }
      if (!seen.has(word)) { seen.add(word); out.push(word); }
    }
    if (!out.length) throw new SessionStoreError('invalid-argument', `vocabulary.${label} must not be empty`);
    return out;
  };
  return { adjectives: clean(vocabulary.adjectives, 'adjectives'), nouns: clean(vocabulary.nouns, 'nouns') };
}

/**
 * Allocate the next unused spoken name: lowercase `adjective-noun`, probing unused pairs on collision,
 * and overflowing to `adjective-noun-2`, `-3`, ... only once every base pair is exhausted.
 */
export function allocateName(usedNames, { vocabulary = DEFAULT_VOCABULARY, pickIndex = (n) => randomInt(0, n) } = {}) {
  const { adjectives, nouns } = normalizeVocabulary(vocabulary);
  const used = usedNames instanceof Set ? usedNames : new Set(usedNames ?? []);
  const total = adjectives.length * nouns.length;
  const rawStart = Number(pickIndex(total));
  if (!Number.isFinite(rawStart)) throw new SessionStoreError('invalid-argument', 'pickIndex must return a finite number');
  const start = ((Math.trunc(rawStart) % total) + total) % total;
  for (let suffix = 1; ; suffix++) {
    for (let step = 0; step < total; step++) {
      const idx = (start + step) % total;
      const adj = adjectives[Math.floor(idx / nouns.length)];
      const noun = nouns[idx % nouns.length];
      const candidate = suffix === 1 ? `${adj}-${noun}` : `${adj}-${noun}-${suffix}`;
      if (!used.has(candidate)) return candidate;
    }
  }
}

function checkPrivateEntry(path, { directory = false } = {}) {
  const st = lstatOrNull(path);
  if (!st) return null;
  if (st.isSymbolicLink()) throw new SessionStoreError('untrusted-store', `refusing symlinked session store path: ${path}`);
  if (directory ? !st.isDirectory() : !st.isFile()) {
    throw new SessionStoreError('untrusted-store', `unexpected session store entry type: ${path}`);
  }
  if (typeof process.getuid === 'function' && st.uid !== process.getuid()) {
    throw new SessionStoreError('untrusted-store', `session store path is not owned by current user: ${path}`);
  }
  if (st.mode & 0o022) {
    throw new SessionStoreError('untrusted-store', `session store path is group/world writable: ${path}`);
  }
  return st;
}

function ensurePrivateSessionsDir(paths) {
  const existing = checkPrivateEntry(paths.sessionsDir, { directory: true });
  if (!existing) {
    mkdirSync(paths.sessionsDir, { recursive: true, mode: 0o700 });
    chmodSync(paths.sessionsDir, 0o700);
    checkPrivateEntry(paths.sessionsDir, { directory: true });
  }
}

function emptyStore(namespace) {
  return { version: STORE_VERSION, namespace, usedNames: [], records: {} };
}

function validateStore(data, file = BINDINGS_FILE) {
  if (!isPlainObject(data) || data.version !== STORE_VERSION) {
    throw new SessionStoreError('corrupt-store', `${file}: unsupported or malformed session binding store`);
  }
  if (!isNonEmptyString(data.namespace)) {
    throw new SessionStoreError('corrupt-store', `${file}: missing store namespace`);
  }
  if (!Array.isArray(data.usedNames)) {
    throw new SessionStoreError('corrupt-store', `${file}: usedNames must be an array`);
  }
  const used = new Set();
  for (const name of data.usedNames) {
    if (typeof name !== 'string' || !SESSION_NAME_RE.test(name) || used.has(name)) {
      throw new SessionStoreError('corrupt-store', `${file}: invalid or duplicate usedName ${JSON.stringify(name)}`);
    }
    used.add(name);
  }
  if (!isPlainObject(data.records)) {
    throw new SessionStoreError('corrupt-store', `${file}: records must be an object`);
  }
  const boundKeys = new Set();
  const launchRefs = new Set();
  for (const [key, rec] of Object.entries(data.records)) {
    if (!SESSION_NAME_RE.test(key) || !isPlainObject(rec) || rec.name !== key) {
      throw new SessionStoreError('corrupt-store', `${file}: invalid record entry ${JSON.stringify(key)}`);
    }
    if (!used.has(key)) {
      throw new SessionStoreError('corrupt-store', `${file}: record ${key} missing from usedNames`);
    }
    if (!RECORD_STATUSES.has(rec.status)) {
      throw new SessionStoreError('corrupt-store', `${file}: record ${key} has invalid status ${JSON.stringify(rec.status)}`);
    }
    if (rec.launchRef !== null && rec.launchRef !== undefined) {
      if (!isNonEmptyString(rec.launchRef) || launchRefs.has(rec.launchRef)) {
        throw new SessionStoreError('corrupt-store', `${file}: invalid or duplicate launchRef on ${key}`);
      }
      launchRefs.add(rec.launchRef);
    }
    if (rec.status === 'bound') {
      if (!isNonEmptyString(rec.nativeKey) || !PROVIDERS.has(rec.provider) || !isNonEmptyString(rec.store)
        || !isNonEmptyString(rec.nativeId) || !isNonEmptyString(rec.cwd) || !isNonEmptyString(rec.boundAt)) {
        throw new SessionStoreError('corrupt-store', `${file}: bound record ${key} is missing required identity fields`);
      }
      if (boundKeys.has(rec.nativeKey)) {
        throw new SessionStoreError('corrupt-store', `${file}: duplicate bound nativeKey on ${key}`);
      }
      boundKeys.add(rec.nativeKey);
    }
    if (rec.status === 'superseded') {
      if (!isNonEmptyString(rec.supersededBy) || !Object.hasOwn(data.records, rec.supersededBy)) {
        throw new SessionStoreError('corrupt-store', `${file}: superseded record ${key} references missing winner`);
      }
    }
  }
  return data;
}

/** Read and validate the project's session binding store without mutating disk. */
export function readStore(paths) {
  checkPrivateEntry(paths.sessionsDir, { directory: true });
  const st = checkPrivateEntry(paths.file, { directory: false });
  if (!st) return emptyStore(paths.stateDir);
  let parsed;
  try { parsed = JSON.parse(readFileSync(paths.file, 'utf8')); }
  catch (err) { throw new SessionStoreError('corrupt-store', `${paths.file}: invalid JSON (${err.message})`); }
  return validateStore(parsed, paths.file);
}

function writeStore(paths, store) {
  validateStore(store, paths.file);
  ensurePrivateSessionsDir(paths);
  checkPrivateEntry(paths.file, { directory: false });
  writeAtomic(paths.file, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
}

function withStoreLock(paths, fn, lockOptions) {
  ensurePrivateSessionsDir(paths);
  return withHeldLock(paths.lock, fn, lockOptions);
}

function findBoundByKey(store, key) {
  return Object.values(store.records).find((r) => r.status === 'bound' && r.nativeKey === key) ?? null;
}

function findByLaunchRef(store, launchRef) {
  if (!isNonEmptyString(launchRef)) return null;
  return Object.values(store.records).find((r) => r.launchRef === launchRef) ?? null;
}

function comparePendingOrder(a, b) {
  return cmpText(a.reservedAt ?? '', b.reservedAt ?? '')
    || cmpText(a.launchRef ?? '', b.launchRef ?? '')
    || cmpText(a.name, b.name);
}

function cloneRecord(rec) {
  return structuredClone(rec);
}

/**
 * Reserve an unused spoken name before native evidence is available (e.g. fresh Claude `--session-id`
 * preallocation, `SessionStart` before `<uuid>.jsonl` has a turn, or late-ID provider launches).
 * Keeps used names permanently reserved and distinguishes `pending` from verified `bound` records.
 */
export function reserveSession({
  cwd = process.cwd(),
  project = null,
  stateDir = null,
  env = process.env,
  launchRef = null,
  provider = null,
  store: providerStore = null,
  nativeId = null,
  parentId = null,
  hostedProvider = null,
  recordFile = null,
  runDir = null,
  sessionCwd = null,
  task = null,
  mode = 'fresh',
  vocabulary = DEFAULT_VOCABULARY,
  pickIndex,
  now = new Date(),
  lockOptions,
} = {}) {
  if (mode !== 'fresh' && mode !== 'resume') {
    throw new SessionStoreError('invalid-argument', `mode must be 'fresh' or 'resume', got ${JSON.stringify(mode)}`);
  }
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const ref = launchRef ?? (mode === 'fresh' ? `launch-${randomUUID()}` : null);
  if (ref !== null && !isNonEmptyString(ref)) {
    throw new SessionStoreError('invalid-argument', 'launchRef must be a non-empty string');
  }
  if (provider !== null && !PROVIDERS.has(provider)) {
    return { ok: false, status: 'unresolved', reason: 'unsupported-provider', namespace: paths.stateDir };
  }
  if (providerStore !== null && (typeof providerStore !== 'string' || !isAbsolute(providerStore))) {
    return { ok: false, status: 'unresolved', reason: 'invalid-scope', namespace: paths.stateDir };
  }
  let provisionalKey = null;
  if (nativeId !== null) {
    if (!provider || !providerStore) {
      return { ok: false, status: 'unresolved', reason: 'invalid-scope', namespace: paths.stateDir };
    }
    const shapeErr = validateNativeIdShape({ provider, nativeId, parentId });
    if (shapeErr) return { ok: false, status: 'unresolved', reason: shapeErr, namespace: paths.stateDir };
    provisionalKey = nativeKeyOf({ provider, store: providerStore, nativeId, parentId });
  } else if (parentId !== null) {
    return { ok: false, status: 'unresolved', reason: 'invalid-scope', namespace: paths.stateDir };
  }

  const canonicalStore = providerStore ? canonicalPath(providerStore) : null;
  const canonicalWorktree = sessionCwd ? canonicalPath(sessionCwd) : null;
  const canonicalRecordFile = recordFile ? canonicalPath(recordFile) : null;
  const canonicalRunDir = runDir ? canonicalPath(runDir) : null;
  const at = isoTime(now);

  return withStoreLock(paths, () => {
    const data = readStore(paths);
    const existingByRef = ref ? findByLaunchRef(data, ref) : null;
    if (existingByRef) {
      if (existingByRef.status === 'pending') {
        if (provisionalKey && existingByRef.provisionalKey && existingByRef.provisionalKey !== provisionalKey) {
          existingByRef.status = 'conflict';
          existingByRef.conflict = {
            reason: 'reservation-key-mismatch',
            expected: existingByRef.provisionalKey,
            observed: provisionalKey,
            at,
          };
          writeStore(paths, data);
          return {
            ok: false,
            status: 'conflict',
            reason: 'reservation-key-mismatch',
            record: cloneRecord(existingByRef),
            namespace: paths.stateDir,
          };
        }
        if (provisionalKey && !existingByRef.provisionalKey) {
          existingByRef.provisionalKey = provisionalKey;
          existingByRef.provider = provider;
          existingByRef.store = canonicalStore;
          existingByRef.nativeId = nativeId;
          existingByRef.parentId = parentId ?? null;
          if (hostedProvider) existingByRef.hostedProvider = hostedProvider;
          if (canonicalWorktree) existingByRef.cwd = canonicalWorktree;
          if (canonicalRecordFile) existingByRef.recordFile = canonicalRecordFile;
          if (canonicalRunDir) existingByRef.runDir = canonicalRunDir;
          if (task && !existingByRef.task) existingByRef.task = task;
          writeStore(paths, data);
        }
        const competing = provisionalKey
          ? Object.values(data.records).filter((r) => r.status === 'pending' && r.provisionalKey === provisionalKey)
          : [];
        return {
          ok: true,
          status: 'pending',
          reused: true,
          contended: competing.length > 1,
          record: cloneRecord(existingByRef),
          namespace: paths.stateDir,
        };
      }
      if (existingByRef.status === 'bound') {
        return { ok: true, status: 'bound', reused: true, record: cloneRecord(existingByRef), namespace: paths.stateDir };
      }
      if (existingByRef.status === 'superseded') {
        const winner = data.records[existingByRef.supersededBy];
        return {
          ok: true,
          status: 'bound',
          reused: true,
          settled: true,
          supersededName: existingByRef.name,
          record: cloneRecord(winner),
          namespace: paths.stateDir,
        };
      }
      return {
        ok: false,
        status: existingByRef.status,
        reason: existingByRef.status === 'conflict' ? (existingByRef.conflict?.reason ?? 'conflict') : 'reservation-withdrawn',
        record: cloneRecord(existingByRef),
        namespace: paths.stateDir,
      };
    }

    if (provisionalKey) {
      const existingBound = findBoundByKey(data, provisionalKey);
      if (existingBound) {
        return { ok: true, status: 'bound', reused: true, record: cloneRecord(existingBound), namespace: paths.stateDir };
      }
    }

    if (mode === 'resume') {
      return { ok: false, status: 'missing', reason: 'no-existing-binding', namespace: paths.stateDir };
    }

    const name = allocateName(data.usedNames, { vocabulary, pickIndex });
    data.usedNames.push(name);
    const record = {
      name,
      status: 'pending',
      launchRef: ref,
      launchRefs: [ref],
      nativeKey: null,
      provisionalKey,
      provider: provider ?? null,
      store: canonicalStore,
      nativeId: nativeId ?? null,
      parentId: parentId ?? null,
      lineage: 'unknown',
      hostedProvider: hostedProvider ?? null,
      cwd: canonicalWorktree,
      recordFile: canonicalRecordFile,
      runDir: canonicalRunDir,
      sources: [],
      task: task ?? null,
      reservedAt: at,
      boundAt: null,
      settledAt: null,
      supersededBy: null,
      conflict: null,
    };
    data.records[name] = record;
    writeStore(paths, data);
    const competing = provisionalKey
      ? Object.values(data.records).filter((r) => r.status === 'pending' && r.provisionalKey === provisionalKey)
      : [];
    return {
      ok: true,
      status: 'pending',
      reused: false,
      contended: competing.length > 1,
      record: cloneRecord(record),
      namespace: paths.stateDir,
    };
  }, lockOptions);
}

/**
 * Verify exact native provider evidence and atomically bind (or converge onto) one canonical spoken name
 * for that scoped native key. Any losing concurrent reservation settles deterministically without recycling
 * its already-published name.
 */
export async function bindSession({
  cwd = process.cwd(),
  project = null,
  stateDir = null,
  env = process.env,
  launchRef = null,
  provider,
  store: providerStore,
  nativeId,
  parentId = null,
  hostedProvider = null,
  recordFile = null,
  runDir = null,
  sessionCwd = cwd,
  task = null,
  vocabulary = DEFAULT_VOCABULARY,
  pickIndex,
  now = new Date(),
  lockOptions,
} = {}) {
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const canonicalSessionCwd = isNonEmptyString(sessionCwd) && isAbsolute(sessionCwd) ? canonicalPath(sessionCwd) : sessionCwd;
  const query = {
    provider,
    store: providerStore,
    cwd: canonicalSessionCwd,
    nativeId,
    parentId,
    ...(hostedProvider !== null ? { hostedProvider } : {}),
    ...(recordFile !== null ? { recordFile } : {}),
    ...(runDir !== null ? { runDir } : {}),
  };
  const verified = await readNativeSessionEvidence(query);
  const at = isoTime(now);

  if (!verified.ok) {
    if (verified.reason === 'missing-evidence') {
      if (isNonEmptyString(launchRef)) {
        const data = readStore(paths);
        const existing = findByLaunchRef(data, launchRef);
        if (existing?.status === 'pending') {
          return {
            ok: false,
            status: 'pending',
            reason: 'missing-evidence',
            record: cloneRecord(existing),
            namespace: paths.stateDir,
          };
        }
      }
      return { ok: false, status: 'unresolved', reason: 'missing-evidence', namespace: paths.stateDir };
    }
    if (isConflictReason(verified.reason)) {
      let conflictRecord = null;
      if (isNonEmptyString(launchRef)) {
        conflictRecord = withStoreLock(paths, () => {
          const data = readStore(paths);
          const existing = findByLaunchRef(data, launchRef);
          if (existing?.status === 'pending') {
            existing.status = 'conflict';
            existing.conflict = { reason: verified.reason, at };
            writeStore(paths, data);
            return cloneRecord(existing);
          }
          return existing ? cloneRecord(existing) : null;
        }, lockOptions);
      }
      return {
        ok: false,
        status: 'conflict',
        reason: verified.reason,
        ...(conflictRecord ? { record: conflictRecord } : {}),
        namespace: paths.stateDir,
      };
    }
    return { ok: false, status: 'unresolved', reason: verified.reason, namespace: paths.stateDir };
  }

  const key = nativeKeyOf(verified);
  const canonicalRecordFile = recordFile ? canonicalPath(recordFile) : null;
  const canonicalRunDir = runDir ? canonicalPath(runDir) : null;

  return withStoreLock(paths, () => {
    const data = readStore(paths);
    const existingBound = findBoundByKey(data, key);
    const callerRes = isNonEmptyString(launchRef) ? findByLaunchRef(data, launchRef) : null;
    const provisionalMatches = Object.values(data.records)
      .filter((r) => r.status === 'pending' && r.provisionalKey === key);

    if (callerRes?.status === 'pending' && callerRes.provisionalKey && callerRes.provisionalKey !== key) {
      callerRes.status = 'conflict';
      callerRes.conflict = {
        reason: 'reservation-key-mismatch',
        expected: callerRes.provisionalKey,
        observed: key,
        at,
      };
      writeStore(paths, data);
      return {
        ok: false,
        status: 'conflict',
        reason: 'reservation-key-mismatch',
        record: cloneRecord(callerRes),
        ...(existingBound ? { binding: cloneRecord(existingBound) } : {}),
        namespace: paths.stateDir,
      };
    }

    if (existingBound) {
      if ((existingBound.hostedProvider && verified.hostedProvider && existingBound.hostedProvider !== verified.hostedProvider)
        || (existingBound.parentId && verified.parentId && existingBound.parentId !== verified.parentId)) {
        return {
          ok: false,
          status: 'conflict',
          reason: 'binding-metadata-mismatch',
          binding: cloneRecord(existingBound),
          namespace: paths.stateDir,
        };
      }
      if (callerRes && callerRes.status === 'bound' && callerRes.name !== existingBound.name) {
        return {
          ok: false,
          status: 'conflict',
          reason: 'launch-ref-already-bound',
          record: cloneRecord(callerRes),
          binding: cloneRecord(existingBound),
          namespace: paths.stateDir,
        };
      }
      if (callerRes && (callerRes.status === 'conflict' || callerRes.status === 'withdrawn')) {
        return {
          ok: false,
          status: callerRes.status,
          reason: callerRes.status === 'conflict' ? (callerRes.conflict?.reason ?? 'conflict') : 'reservation-withdrawn',
          record: cloneRecord(callerRes),
          binding: cloneRecord(existingBound),
          namespace: paths.stateDir,
        };
      }
      if (callerRes && callerRes.status === 'superseded' && callerRes.supersededBy !== existingBound.name) {
        return {
          ok: false,
          status: 'conflict',
          reason: 'reservation-already-superseded',
          record: cloneRecord(callerRes),
          binding: cloneRecord(existingBound),
          namespace: paths.stateDir,
        };
      }
      const losers = [];
      const seen = new Set();
      for (const cand of [...provisionalMatches, ...(callerRes?.status === 'pending' ? [callerRes] : [])]) {
        if (cand.name === existingBound.name || seen.has(cand.name)) continue;
        seen.add(cand.name);
        losers.push(cand);
      }
      losers.sort(comparePendingOrder);
      let mutated = false;
      for (const loser of losers) {
        loser.status = 'superseded';
        loser.supersededBy = existingBound.name;
        loser.settledAt = at;
        loser.nativeKey = null;
        if (loser.launchRef && !existingBound.launchRefs.includes(loser.launchRef)) {
          existingBound.launchRefs.push(loser.launchRef);
        }
        mutated = true;
      }
      if (isNonEmptyString(launchRef) && !callerRes && !existingBound.launchRefs.includes(launchRef)) {
        existingBound.launchRefs.push(launchRef);
        mutated = true;
      }
      if (!existingBound.parentId && verified.parentId) { existingBound.parentId = verified.parentId; mutated = true; }
      if (existingBound.lineage === 'unknown' && verified.lineage && verified.lineage !== 'unknown') {
        existingBound.lineage = verified.lineage;
        mutated = true;
      }
      if (!existingBound.task && task) { existingBound.task = task; mutated = true; }
      if (JSON.stringify(existingBound.sources) !== JSON.stringify(verified.sources)) {
        existingBound.sources = [...verified.sources];
        mutated = true;
      }
      if (mutated) writeStore(paths, data);
      const alreadySuperseded = callerRes?.status === 'superseded' && callerRes.supersededBy === existingBound.name;
      return {
        ok: true,
        status: 'bound',
        reused: true,
        settled: losers.length > 0 || alreadySuperseded,
        supersededNames: alreadySuperseded ? [callerRes.name, ...losers.map((l) => l.name)] : losers.map((l) => l.name),
        binding: cloneRecord(existingBound),
        evidence: verified,
        namespace: paths.stateDir,
      };
    }

    if (callerRes) {
      if (callerRes.status === 'bound') {
        return {
          ok: false,
          status: 'conflict',
          reason: 'launch-ref-already-bound',
          record: cloneRecord(callerRes),
          namespace: paths.stateDir,
        };
      }
      if (callerRes.status === 'conflict' || callerRes.status === 'withdrawn') {
        return {
          ok: false,
          status: callerRes.status,
          reason: callerRes.status === 'conflict' ? (callerRes.conflict?.reason ?? 'conflict') : 'reservation-withdrawn',
          record: cloneRecord(callerRes),
          namespace: paths.stateDir,
        };
      }
      if (callerRes.status === 'superseded') {
        const winner = data.records[callerRes.supersededBy];
        return {
          ok: false,
          status: 'conflict',
          reason: 'reservation-already-superseded',
          record: cloneRecord(callerRes),
          ...(winner ? { binding: cloneRecord(winner) } : {}),
          namespace: paths.stateDir,
        };
      }
    }

    const candidates = [...provisionalMatches];
    if (callerRes?.status === 'pending' && !candidates.some((c) => c.name === callerRes.name)) {
      candidates.push(callerRes);
    }

    if (candidates.length > 0) {
      candidates.sort(comparePendingOrder);
      const [winner, ...losers] = candidates;
      winner.status = 'bound';
      winner.nativeKey = key;
      winner.provisionalKey = key;
      winner.provider = verified.provider;
      winner.store = verified.store;
      winner.nativeId = verified.nativeId;
      winner.parentId = verified.parentId ?? null;
      winner.lineage = verified.lineage ?? 'unknown';
      winner.hostedProvider = verified.hostedProvider ?? null;
      winner.cwd = verified.cwd;
      winner.recordFile = canonicalRecordFile ?? winner.recordFile ?? null;
      winner.runDir = canonicalRunDir ?? winner.runDir ?? null;
      winner.sources = [...verified.sources];
      winner.task = task ?? winner.task ?? null;
      winner.boundAt = at;
      winner.conflict = null;
      if (!Array.isArray(winner.launchRefs)) winner.launchRefs = winner.launchRef ? [winner.launchRef] : [];
      for (const loser of losers) {
        loser.status = 'superseded';
        loser.supersededBy = winner.name;
        loser.settledAt = at;
        loser.nativeKey = null;
        if (loser.launchRef && !winner.launchRefs.includes(loser.launchRef)) {
          winner.launchRefs.push(loser.launchRef);
        }
      }
      writeStore(paths, data);
      return {
        ok: true,
        status: 'bound',
        reused: false,
        settled: losers.length > 0,
        supersededNames: losers.map((l) => l.name),
        binding: cloneRecord(winner),
        evidence: verified,
        namespace: paths.stateDir,
      };
    }

    const name = allocateName(data.usedNames, { vocabulary, pickIndex });
    data.usedNames.push(name);
    const ref = isNonEmptyString(launchRef) ? launchRef : null;
    const binding = {
      name,
      status: 'bound',
      launchRef: ref,
      launchRefs: ref ? [ref] : [],
      nativeKey: key,
      provisionalKey: key,
      provider: verified.provider,
      store: verified.store,
      nativeId: verified.nativeId,
      parentId: verified.parentId ?? null,
      lineage: verified.lineage ?? 'unknown',
      hostedProvider: verified.hostedProvider ?? null,
      cwd: verified.cwd,
      recordFile: canonicalRecordFile,
      runDir: canonicalRunDir,
      sources: [...verified.sources],
      task: task ?? null,
      reservedAt: at,
      boundAt: at,
      settledAt: null,
      supersededBy: null,
      conflict: null,
    };
    data.records[name] = binding;
    writeStore(paths, data);
    return {
      ok: true,
      status: 'bound',
      reused: false,
      settled: false,
      supersededNames: [],
      binding: cloneRecord(binding),
      evidence: verified,
      namespace: paths.stateDir,
    };
  }, lockOptions);
}

/** Withdraw an unused pending reservation without recycling its already-published spoken name. */
export function withdrawReservation({
  launchRef,
  cwd = process.cwd(),
  project = null,
  stateDir = null,
  env = process.env,
  now = new Date(),
  lockOptions,
} = {}) {
  if (!isNonEmptyString(launchRef)) {
    throw new SessionStoreError('invalid-argument', 'withdrawReservation requires launchRef');
  }
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const at = isoTime(now);
  return withStoreLock(paths, () => {
    const data = readStore(paths);
    const record = findByLaunchRef(data, launchRef);
    if (!record) return { ok: false, status: 'missing', reason: 'unknown-launch-ref', namespace: paths.stateDir };
    if (record.status === 'bound') {
      return { ok: false, status: 'bound', reason: 'already-bound', binding: cloneRecord(record), namespace: paths.stateDir };
    }
    if (record.status === 'withdrawn') {
      return { ok: true, status: 'withdrawn', reused: true, record: cloneRecord(record), namespace: paths.stateDir };
    }
    if (record.status === 'superseded') {
      return { ok: false, status: 'superseded', reason: 'already-settled', record: cloneRecord(record), namespace: paths.stateDir };
    }
    record.status = 'withdrawn';
    record.settledAt = at;
    writeStore(paths, data);
    return { ok: true, status: 'withdrawn', reused: false, record: cloneRecord(record), namespace: paths.stateDir };
  }, lockOptions);
}

/** Explicit resume: verify native evidence and reuse an existing verified binding in this project. */
export async function resumeSession({
  cwd = process.cwd(),
  project = null,
  stateDir = null,
  env = process.env,
  provider,
  store: providerStore,
  nativeId,
  parentId = null,
  hostedProvider = null,
  recordFile = null,
  runDir = null,
  sessionCwd = cwd,
  bindIfMissing = false,
  vocabulary = DEFAULT_VOCABULARY,
  pickIndex,
  now = new Date(),
  lockOptions,
} = {}) {
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const canonicalSessionCwd = isNonEmptyString(sessionCwd) && isAbsolute(sessionCwd) ? canonicalPath(sessionCwd) : sessionCwd;
  const verified = await readNativeSessionEvidence({
    provider,
    store: providerStore,
    cwd: canonicalSessionCwd,
    nativeId,
    parentId,
    ...(hostedProvider !== null ? { hostedProvider } : {}),
    ...(recordFile !== null ? { recordFile } : {}),
    ...(runDir !== null ? { runDir } : {}),
  });
  if (!verified.ok) {
    return {
      ok: false,
      status: isConflictReason(verified.reason) ? 'conflict' : 'unresolved',
      reason: verified.reason,
      namespace: paths.stateDir,
    };
  }
  const key = nativeKeyOf(verified);
  const data = readStore(paths);
  const existing = findBoundByKey(data, key);
  if (existing) {
    if ((existing.hostedProvider && verified.hostedProvider && existing.hostedProvider !== verified.hostedProvider)
      || (existing.parentId && verified.parentId && existing.parentId !== verified.parentId)) {
      return {
        ok: false,
        status: 'conflict',
        reason: 'binding-metadata-mismatch',
        binding: cloneRecord(existing),
        namespace: paths.stateDir,
      };
    }
    return {
      ok: true,
      status: 'bound',
      reused: true,
      binding: cloneRecord(existing),
      evidence: verified,
      namespace: paths.stateDir,
    };
  }
  if (bindIfMissing) {
    return bindSession({
      cwd, project, stateDir, env, provider, store: providerStore, nativeId, parentId,
      hostedProvider, recordFile, runDir, sessionCwd, vocabulary, pickIndex, now, lockOptions,
    });
  }
  return {
    ok: false,
    status: 'missing',
    reason: 'unbound-session',
    evidence: verified,
    namespace: paths.stateDir,
  };
}

// A Mirror conversation verifies either through its Orbit launch record (with its hosted provider) or, receiptless,
// through Mirror's native store alone. Antigravity without a runDir is read too: the reader reports unsupported-evidence.
function canVerifyNatively(record) {
  if (!record.provider || !record.store || !record.cwd || !record.nativeId) return false;
  if (record.provider === 'mirror' && record.recordFile && !record.hostedProvider) return false;
  return true;
}

function recordView(record, overrides = {}) {
  return {
    name: record.name,
    status: record.status,
    recordStatus: record.status,
    launchRef: record.launchRef ?? null,
    launchRefs: Array.isArray(record.launchRefs) ? [...record.launchRefs] : [],
    nativeKey: record.nativeKey ?? null,
    provisionalKey: record.provisionalKey ?? null,
    provider: record.provider ?? null,
    store: record.store ?? null,
    nativeId: record.nativeId ?? null,
    parentId: record.parentId ?? null,
    lineage: record.lineage ?? 'unknown',
    hostedProvider: record.hostedProvider ?? null,
    cwd: record.cwd ?? null,
    sources: Array.isArray(record.sources) ? [...record.sources] : [],
    task: record.task ?? null,
    reservedAt: record.reservedAt ?? null,
    boundAt: record.boundAt ?? null,
    settledAt: record.settledAt ?? null,
    supersededBy: record.supersededBy ?? null,
    conflict: record.conflict ? structuredClone(record.conflict) : null,
    ...overrides,
  };
}

async function evaluateRecord(record, data, { verify = true, overrideCwd = null } = {}) {
  if (record.status === 'pending' && record.provisionalKey) {
    const competing = Object.values(data.records)
      .filter((r) => r.status === 'pending' && r.provisionalKey === record.provisionalKey)
      .map((r) => r.name)
      .sort(cmpText);
    if (competing.length > 1) {
      return recordView(record, {
        status: 'conflict',
        reason: 'conflicting-claims',
        conflictingNames: competing,
        evidence: { ok: false, state: 'conflict', reason: 'conflicting-claims' },
      });
    }
  }
  if (record.status === 'conflict') {
    return recordView(record, {
      status: 'conflict',
      reason: record.conflict?.reason ?? 'conflict',
      evidence: { ok: false, state: 'conflict', reason: record.conflict?.reason ?? 'conflict' },
    });
  }
  if (record.status === 'superseded') {
    const winner = data.records[record.supersededBy];
    return recordView(record, {
      status: 'superseded',
      canonical: winner ? {
        name: winner.name,
        status: winner.status,
        provider: winner.provider,
        store: winner.store,
        nativeId: winner.nativeId,
        parentId: winner.parentId,
      } : null,
      evidence: { ok: true, state: 'settled', supersededBy: record.supersededBy },
    });
  }
  if (record.status === 'withdrawn') {
    return recordView(record, {
      status: 'withdrawn',
      evidence: { ok: false, state: 'withdrawn', reason: 'reservation-withdrawn' },
    });
  }

  if (!verify || !canVerifyNatively(record)) {
    return recordView(record, {
      status: record.status,
      evidence: record.status === 'bound'
        ? { ok: true, state: 'stored', sources: [...record.sources], lineage: record.lineage, parentId: record.parentId }
        : { ok: false, state: 'pending', reason: 'awaiting-native-id' },
    });
  }

  const ev = await readNativeSessionEvidence({
    provider: record.provider,
    store: record.store,
    cwd: overrideCwd ?? record.cwd,
    nativeId: record.nativeId,
    parentId: record.provider === 'claude' ? (record.parentId ?? null) : null,
    ...(record.hostedProvider ? { hostedProvider: record.hostedProvider } : {}),
    ...(record.recordFile ? { recordFile: record.recordFile } : {}),
    ...(record.runDir ? { runDir: record.runDir } : {}),
  });

  if (ev.ok) {
    if (record.status === 'bound'
      && ((record.hostedProvider && ev.hostedProvider && record.hostedProvider !== ev.hostedProvider)
        || (record.parentId && ev.parentId && record.parentId !== ev.parentId))) {
      return recordView(record, {
        status: 'conflict',
        reason: 'record-mismatch',
        evidence: { ok: false, state: 'conflict', reason: 'record-mismatch' },
      });
    }
    return recordView(record, {
      status: record.status,
      evidence: {
        ok: true,
        state: record.status === 'bound' ? 'verified' : 'ready',
        sources: ev.sources,
        lineage: ev.lineage,
        parentId: ev.parentId,
      },
    });
  }

  if (isConflictReason(ev.reason)) {
    return recordView(record, {
      status: 'conflict',
      reason: ev.reason,
      evidence: { ok: false, state: 'conflict', reason: ev.reason },
    });
  }

  if (record.status === 'bound') {
    // Preserve the historical binding name when native files are gone; report what could not be verified.
    return recordView(record, {
      status: 'bound',
      evidence: { ok: false, state: 'missing', reason: ev.reason },
    });
  }

  return recordView(record, {
    status: 'pending',
    evidence: { ok: false, state: 'pending', reason: ev.reason },
  });
}

/** Exact lookup of one bare session name strictly within the selected project's state namespace. */
export async function showSession(name, { cwd = process.cwd(), project = null, stateDir = null, env = process.env, verify = true } = {}) {
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  if (typeof name !== 'string' || !SESSION_NAME_RE.test(name)) {
    return {
      ok: false,
      status: 'invalid',
      reason: 'invalid-name',
      name: name ?? null,
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: null,
    };
  }
  const data = readStore(paths);
  const record = data.records[name];
  if (!record) {
    return {
      ok: false,
      status: 'missing',
      reason: 'unknown-name',
      name,
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: null,
    };
  }
  const session = await evaluateRecord(record, data, { verify });
  const ok = session.status !== 'conflict';
  return {
    ok,
    status: session.status,
    ...(session.reason ? { reason: session.reason } : {}),
    name,
    namespace: paths.stateDir,
    project: projectSummary(paths),
    session,
  };
}

/** List sessions in the selected project's shared state. */
export async function listSessions({
  cwd = process.cwd(),
  project = null,
  stateDir = null,
  env = process.env,
  all = false,
  status = null,
  verify = true,
} = {}) {
  if (status !== null && !RECORD_STATUSES.has(status)) {
    throw new SessionStoreError('invalid-argument', `status must be one of ${[...RECORD_STATUSES].join(', ')}`);
  }
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const data = readStore(paths);
  const raw = Object.values(data.records).sort(comparePendingOrder);
  const evaluated = [];
  for (const rec of raw) evaluated.push(await evaluateRecord(rec, data, { verify }));
  const settled = evaluated.filter((s) => s.status === 'superseded' || s.status === 'withdrawn');
  const active = evaluated.filter((s) => s.status !== 'superseded' && s.status !== 'withdrawn');
  const sessions = status ? evaluated.filter((s) => s.status === status) : (all ? evaluated : active);
  return {
    ok: true,
    namespace: paths.stateDir,
    project: projectSummary(paths),
    sessions,
    settled,
    reservedCount: data.usedNames.length,
  };
}

function homeOf(env) {
  return isNonEmptyString(env?.HOME) ? env.HOME : homedir();
}

function claudeStoreOf(env) {
  return isNonEmptyString(env?.CLAUDE_CONFIG_DIR) ? env.CLAUDE_CONFIG_DIR : join(homeOf(env), '.claude');
}

function codexStoreOf(env) {
  return isNonEmptyString(env?.CODEX_HOME) ? env.CODEX_HOME : join(homeOf(env), '.codex');
}

function mirrorStoreOf(env) {
  return isNonEmptyString(env?.MIRROR_CLI_DB) ? env.MIRROR_CLI_DB : join(homeOf(env), '.mirror', 'cli.db');
}

function readJsonOrNull(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

function collectCallerSignals({ callerCwd, paths, env, caller = null, claudeAncestor = undefined }) {
  const providerSignals = [];
  const mismatches = [];

  if (caller && isPlainObject(caller)) {
    providerSignals.push({
      source: caller.source ?? 'caller',
      provider: caller.provider ?? null,
      store: caller.store ? canonicalPath(caller.store) : null,
      nativeId: caller.nativeId ?? null,
      parentId: caller.parentId ?? null,
      cwd: caller.cwd ? canonicalPath(caller.cwd) : callerCwd,
      hostedProvider: caller.hostedProvider ?? null,
      recordFile: caller.recordFile ? canonicalPath(caller.recordFile) : null,
      runDir: caller.runDir ? canonicalPath(caller.runDir) : null,
      launchRef: caller.launchRef ?? null,
      fallbackLaunchRef: null,
    });
  }

  let ancestor = null;
  if (claudeAncestor !== undefined) {
    ancestor = claudeAncestor;
  } else {
    const sessionsDir = isNonEmptyString(env?.OPS_CLAUDE_SESSIONS)
      ? env.OPS_CLAUDE_SESSIONS
      : join(claudeStoreOf(env), 'sessions');
    if (existsSync(sessionsDir)) {
      ancestor = operatorSession(env);
    }
  }
  if (ancestor?.session) {
    providerSignals.push({
      source: 'claude-ancestor',
      provider: 'claude',
      store: canonicalPath(claudeStoreOf(env)),
      nativeId: ancestor.session,
      parentId: null,
      cwd: callerCwd,
      hostedProvider: null,
      recordFile: null,
      runDir: null,
      launchRef: null,
      fallbackLaunchRef: null,
      pid: ancestor.pid ?? null,
    });
  }

  if (isNonEmptyString(env?.CODEX_THREAD_ID)) {
    providerSignals.push({
      source: 'codex-env',
      provider: 'codex',
      store: canonicalPath(codexStoreOf(env)),
      nativeId: env.CODEX_THREAD_ID.trim(),
      parentId: null,
      cwd: callerCwd,
      hostedProvider: null,
      recordFile: null,
      runDir: null,
      launchRef: null,
      fallbackLaunchRef: null,
    });
  }

  if (isNonEmptyString(env?.ORBIT_DISPATCH_RUN)) {
    const runId = env.ORBIT_DISPATCH_RUN.trim();
    if (RUN_TOKEN_RE.test(runId) && !runId.includes('..')) {
      const dispatchRoot = isNonEmptyString(env?.ORBIT_STATE_DIR)
        ? canonicalPath(resolve(callerCwd, env.ORBIT_STATE_DIR))
        : paths.stateDir;
      const runDir = join(dispatchRoot, 'dispatch', runId);
      const run = dispatchRoot === paths.stateDir ? readJsonOrNull(join(runDir, 'run.json')) : null;
      if (dispatchRoot !== paths.stateDir) {
        mismatches.push({ source: 'dispatch-run', runId, reason: 'caller-workspace-mismatch' });
      } else if (run && run.id === runId && PROVIDERS.has(run.provider) && isNonEmptyString(run.worktree) && isAbsolute(run.worktree)) {
        const runWorktree = canonicalPath(run.worktree);
        if (!withinDir(callerCwd, runWorktree)) {
          mismatches.push({ source: 'dispatch-run', runId, worktree: runWorktree, reason: 'caller-workspace-mismatch' });
        } else {
          const store = run.provider === 'claude' ? canonicalPath(claudeStoreOf(env))
            : run.provider === 'codex' ? canonicalPath(run.route?.workerHome || codexStoreOf(env))
              : run.provider === 'mirror' ? canonicalPath(mirrorStoreOf(env))
                : (isNonEmptyString(run.route?.workerHome) ? canonicalPath(run.route.workerHome) : null);
          providerSignals.push({
            source: 'dispatch-run',
            provider: run.provider,
            store,
            nativeId: isNonEmptyString(run.session) ? run.session : null,
            parentId: null,
            cwd: runWorktree,
            hostedProvider: run.host ?? run.hostedProvider ?? run.route?.hostedProvider ?? null,
            recordFile: isNonEmptyString(run.recordFile) ? canonicalPath(run.recordFile) : null,
            runDir: canonicalPath(runDir),
            launchRef: isNonEmptyString(run.sessionLaunchRef) ? run.sessionLaunchRef : null,
            fallbackLaunchRef: `dispatch:${runId}`,
          });
        }
      }
    }
  }

  if (isNonEmptyString(env?.ORBIT_MIRROR_RECORD)) {
    const recordFile = canonicalPath(resolve(callerCwd, env.ORBIT_MIRROR_RECORD));
    const record = readJsonOrNull(recordFile);
    if (record && record.harness === 'mirror' && isNonEmptyString(record.worktree) && isAbsolute(record.worktree)) {
      const worktree = canonicalPath(record.worktree);
      if (!withinDir(callerCwd, worktree)) {
        mismatches.push({ source: 'mirror-record', recordFile, worktree, reason: 'caller-workspace-mismatch' });
      } else {
        providerSignals.push({
          source: 'mirror-record',
          provider: 'mirror',
          store: canonicalPath(mirrorStoreOf(env)),
          nativeId: isNonEmptyString(record.session) ? record.session : null,
          parentId: null,
          cwd: worktree,
          hostedProvider: record.provider ?? null,
          recordFile,
          runDir: null,
          launchRef: isNonEmptyString(record.sessionLaunchRef) ? record.sessionLaunchRef : null,
          fallbackLaunchRef: null,
        });
      }
    }
  }

  if (isNonEmptyString(env?.CHAIN_RUN_ID) && isNonEmptyString(env?.CHAIN_PROVIDER) && PROVIDERS.has(env.CHAIN_PROVIDER)) {
    const provider = env.CHAIN_PROVIDER;
    let nativeId = null;
    if (provider === 'claude') {
      nativeId = isNonEmptyString(env.CHAIN_SESSION_ID) ? env.CHAIN_SESSION_ID.trim() : null;
    } else if (isNonEmptyString(env.CHAIN_SESSION_FILE) && existsSync(env.CHAIN_SESSION_FILE)) {
      const published = readFileSync(env.CHAIN_SESSION_FILE, 'utf8').trim();
      if (published) nativeId = published;
    }
    const store = provider === 'claude' ? canonicalPath(claudeStoreOf(env))
      : provider === 'codex' ? canonicalPath(codexStoreOf(env))
        : provider === 'mirror' ? canonicalPath(mirrorStoreOf(env))
          : null;
    providerSignals.push({
      source: 'batch-unit',
      provider,
      store,
      nativeId,
      parentId: null,
      cwd: callerCwd,
      hostedProvider: null,
      recordFile: null,
      runDir: null,
      launchRef: null,
      fallbackLaunchRef: isNonEmptyString(env.CHAIN_UNIT) ? `batch:${env.CHAIN_RUN_ID}:${env.CHAIN_UNIT}` : null,
    });
  }

  const launchRefSignal = isNonEmptyString(env?.ORBIT_SESSION_LAUNCH_REF)
    ? { source: 'launch-ref', launchRef: env.ORBIT_SESSION_LAUNCH_REF.trim() }
    : null;

  return { providerSignals, launchRefSignal, mismatches };
}

function signalKey(sig) {
  if (!sig.provider || !sig.store || !sig.nativeId) return { ok: false, key: null, reason: null };
  const err = validateNativeIdShape({ provider: sig.provider, nativeId: sig.nativeId, parentId: sig.parentId });
  if (err) return { ok: false, key: null, reason: err };
  return { ok: true, key: nativeKeyOf(sig), reason: null };
}

/**
 * Identify the calling session from positive caller evidence only (never cwd alone).
 * Distinguishes bound, pending, missing and conflicting evidence.
 */
export async function identifySelf({
  cwd = process.cwd(),
  project = null,
  stateDir = null,
  env = process.env,
  caller = null,
  claudeAncestor = undefined,
} = {}) {
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const callerCwd = canonicalPath(cwd);
  const data = readStore(paths);
  const { providerSignals, launchRefSignal, mismatches } = collectCallerSignals({ callerCwd, paths, env, caller, claudeAncestor });
  const callerSources = [
    ...providerSignals.map((s) => s.source),
    ...(launchRefSignal ? [launchRefSignal.source] : []),
    ...mismatches.map((m) => m.source),
  ];

  if (!providerSignals.length && !launchRefSignal) {
    if (mismatches.length) {
      return {
        ok: false,
        status: 'missing',
        reason: 'caller-workspace-mismatch',
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: null,
        callerSources,
      };
    }
    return {
      ok: false,
      status: 'missing',
      reason: 'no-caller-evidence',
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: null,
      callerSources: [],
    };
  }

  // Validate agreement across multiple provider signals.
  const keyed = [];
  for (const sig of providerSignals) {
    const k = signalKey(sig);
    if (k.reason) {
      return {
        ok: false,
        status: 'conflict',
        reason: k.reason,
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: null,
        callerSources,
      };
    }
    keyed.push({ sig, key: k.key });
  }

  if (keyed.length > 1) {
    const providers = new Set(keyed.map((x) => x.sig.provider).filter(Boolean));
    const keys = new Set(keyed.map((x) => x.key).filter(Boolean));
    if (providers.size > 1 || keys.size > 1) {
      return {
        ok: false,
        status: 'conflict',
        reason: 'conflicting-caller-evidence',
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: null,
        callerSources,
      };
    }
  }

  let refRecord = launchRefSignal ? findByLaunchRef(data, launchRefSignal.launchRef) : null;

  // Bare ORBIT_SESSION_LAUNCH_REF without any provider evidence:
  // can surface a matching pending reservation (or conflict), but never establishes a bound native identity alone.
  if (!keyed.length && launchRefSignal) {
    if (!refRecord) {
      return {
        ok: false,
        status: 'missing',
        reason: 'unknown-launch-ref',
        launchRef: launchRefSignal.launchRef,
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: null,
        callerSources,
      };
    }
    if (refRecord.cwd && !withinDir(callerCwd, refRecord.cwd)) {
      return {
        ok: false,
        status: 'missing',
        reason: 'caller-workspace-mismatch',
        launchRef: launchRefSignal.launchRef,
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: null,
        callerSources,
      };
    }
    const view = await evaluateRecord(refRecord, data, { verify: true });
    if (view.status === 'conflict') {
      return {
        ok: false,
        status: 'conflict',
        reason: view.reason,
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: view,
        callerSources,
      };
    }
    if (view.status === 'pending') {
      return {
        ok: true,
        status: 'pending',
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: view,
        callerSources,
      };
    }
    return {
      ok: false,
      status: 'missing',
      reason: 'insufficient-caller-evidence',
      launchRef: launchRefSignal.launchRef,
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: null,
      callerSources,
    };
  }

  // Merge agreeing provider signals (preferring one that carries a nativeId/runDir/recordFile).
  const primary = keyed.find((x) => x.key) ?? keyed[0];
  const merged = { ...primary.sig };
  for (const { sig } of keyed) {
    if (!merged.store && sig.store) merged.store = sig.store;
    if (!merged.nativeId && sig.nativeId) merged.nativeId = sig.nativeId;
    if (!merged.parentId && sig.parentId) merged.parentId = sig.parentId;
    if (!merged.hostedProvider && sig.hostedProvider) merged.hostedProvider = sig.hostedProvider;
    if (!merged.recordFile && sig.recordFile) merged.recordFile = sig.recordFile;
    if (!merged.runDir && sig.runDir) merged.runDir = sig.runDir;
    if (!merged.launchRef && sig.launchRef) merged.launchRef = sig.launchRef;
    if (!merged.fallbackLaunchRef && sig.fallbackLaunchRef) merged.fallbackLaunchRef = sig.fallbackLaunchRef;
  }
  const activeKey = primary.key;

  // After /clear the process still carries its launch's base reference, while its current conversation was reserved
  // under `${launchRef}#${nativeId}`: the family member holding the caller's own key is that reference's record.
  if (launchRefSignal && refRecord && activeKey) {
    const keyOf = (r) => r.nativeKey ?? r.provisionalKey ?? null;
    if (keyOf(refRecord) !== activeKey) {
      refRecord = launchFamily(data, launchRefSignal.launchRef).find((r) => keyOf(r) === activeKey) ?? refRecord;
    }
  }

  // Cross-check launchRefSignal against the provider signal if both exist.
  if (launchRefSignal && refRecord) {
    if (refRecord.cwd && !withinDir(callerCwd, refRecord.cwd)) {
      return {
        ok: false,
        status: 'conflict',
        reason: 'conflicting-caller-evidence',
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: null,
        callerSources,
      };
    }
    if (activeKey) {
      const winner = refRecord.status === 'superseded' ? data.records[refRecord.supersededBy] : refRecord;
      const refKey = winner?.nativeKey ?? winner?.provisionalKey ?? null;
      if (refKey && refKey !== activeKey) {
        return {
          ok: false,
          status: 'conflict',
          reason: 'conflicting-caller-evidence',
          namespace: paths.stateDir,
          project: projectSummary(paths),
          session: null,
          callerSources,
        };
      }
    }
  }

  if (activeKey) {
    const bound = findBoundByKey(data, activeKey);
    if (bound) {
      const checkCwd = withinDir(callerCwd, bound.cwd) ? bound.cwd : callerCwd;
      const view = await evaluateRecord(bound, data, { verify: true, overrideCwd: checkCwd });
      if (view.status === 'conflict') {
        return {
          ok: false,
          status: 'conflict',
          reason: view.reason,
          namespace: paths.stateDir,
          project: projectSummary(paths),
          session: view,
          callerSources,
        };
      }
      return {
        ok: true,
        status: 'bound',
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: view,
        callerSources,
      };
    }

    const pendingMatches = Object.values(data.records)
      .filter((r) => r.status === 'pending' && r.provisionalKey === activeKey)
      .sort(comparePendingOrder);
    if (pendingMatches.length > 1) {
      const view = await evaluateRecord(pendingMatches[0], data, { verify: false });
      return {
        ok: false,
        status: 'conflict',
        reason: 'conflicting-claims',
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: view,
        callerSources,
      };
    }

    const candidatePending = pendingMatches[0]
      ?? (refRecord?.status === 'pending' ? refRecord : null)
      ?? (merged.launchRef ? findByLaunchRef(data, merged.launchRef) : null)
      ?? (merged.fallbackLaunchRef ? findByLaunchRef(data, merged.fallbackLaunchRef) : null);

    if (candidatePending?.status === 'conflict') {
      const view = await evaluateRecord(candidatePending, data, { verify: false });
      return {
        ok: false,
        status: 'conflict',
        reason: view.reason,
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: view,
        callerSources,
      };
    }

    if (candidatePending?.status === 'pending') {
      const checkCwd = candidatePending.cwd && withinDir(callerCwd, candidatePending.cwd) ? candidatePending.cwd : merged.cwd;
      const ev = canVerifyNatively({ ...merged, cwd: checkCwd })
        ? await readNativeSessionEvidence({
          provider: merged.provider,
          store: merged.store,
          cwd: checkCwd,
          nativeId: merged.nativeId,
          parentId: merged.provider === 'claude' ? (merged.parentId ?? null) : null,
          ...(merged.hostedProvider ? { hostedProvider: merged.hostedProvider } : {}),
          ...(merged.recordFile ? { recordFile: merged.recordFile } : {}),
          ...(merged.runDir ? { runDir: merged.runDir } : {}),
        })
        : { ok: false, reason: 'missing-evidence' };
      if (!ev.ok && isConflictReason(ev.reason)) {
        return {
          ok: false,
          status: 'conflict',
          reason: ev.reason,
          namespace: paths.stateDir,
          project: projectSummary(paths),
          session: recordView(candidatePending, { status: 'conflict', reason: ev.reason, evidence: { ok: false, state: 'conflict', reason: ev.reason } }),
          callerSources,
        };
      }
      const view = recordView(candidatePending, {
        status: 'pending',
        evidence: ev.ok
          ? { ok: true, state: 'ready', sources: ev.sources, lineage: ev.lineage, parentId: ev.parentId }
          : { ok: false, state: 'pending', reason: ev.reason },
      });
      return {
        ok: true,
        status: 'pending',
        namespace: paths.stateDir,
        project: projectSummary(paths),
        session: view,
        callerSources,
      };
    }

    // No binding or pending reservation in this project; still surface native contradictions if present.
    if (canVerifyNatively(merged)) {
      const ev = await readNativeSessionEvidence({
        provider: merged.provider,
        store: merged.store,
        cwd: merged.cwd,
        nativeId: merged.nativeId,
        parentId: merged.provider === 'claude' ? (merged.parentId ?? null) : null,
        ...(merged.hostedProvider ? { hostedProvider: merged.hostedProvider } : {}),
        ...(merged.recordFile ? { recordFile: merged.recordFile } : {}),
        ...(merged.runDir ? { runDir: merged.runDir } : {}),
      });
      if (!ev.ok && isConflictReason(ev.reason)) {
        return {
          ok: false,
          status: 'conflict',
          reason: ev.reason,
          namespace: paths.stateDir,
          project: projectSummary(paths),
          session: null,
          callerSources,
        };
      }
    }

    return {
      ok: false,
      status: 'missing',
      reason: 'unbound-session',
      provider: merged.provider,
      store: merged.store,
      nativeId: merged.nativeId,
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: null,
      callerSources,
    };
  }

  // Provider signal without nativeId yet (e.g. headless Codex/Mirror/Antigravity before ID arrives).
  const lookupRef = launchRefSignal?.launchRef ?? merged.launchRef ?? merged.fallbackLaunchRef;
  const rec = lookupRef ? findByLaunchRef(data, lookupRef) : null;
  if (!rec) {
    return {
      ok: false,
      status: 'missing',
      reason: 'missing-evidence',
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: null,
      callerSources,
    };
  }
  const target = rec.status === 'superseded' ? data.records[rec.supersededBy] : rec;
  const view = await evaluateRecord(target, data, { verify: true });
  if (view.status === 'conflict') {
    return {
      ok: false,
      status: 'conflict',
      reason: view.reason,
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: view,
      callerSources,
    };
  }
  if (view.status === 'bound' || view.status === 'pending') {
    return {
      ok: true,
      status: view.status,
      ...(rec.status === 'superseded' ? { settledFrom: rec.name } : {}),
      namespace: paths.stateDir,
      project: projectSummary(paths),
      session: view,
      callerSources,
    };
  }
  return {
    ok: false,
    status: 'missing',
    reason: view.evidence?.reason ?? 'missing-evidence',
    namespace: paths.stateDir,
    project: projectSummary(paths),
    session: view,
    callerSources,
  };
}

// --- Interactive launches and explicit registration ----------------------------------------------

/** The provider store a session in this environment writes to: the root `readNativeSessionEvidence` takes. */
export function providerStoreOf(provider, env = process.env) {
  if (provider === 'claude') return claudeStoreOf(env);
  if (provider === 'codex') return codexStoreOf(env);
  if (provider === 'mirror') return mirrorStoreOf(env);
  if (provider === 'antigravity') return homeOf(env);   // the worker home is the process's HOME (lib/antigravity-adapter.mjs)
  return null;
}

/** Whether this Codex home runs Orbit's SessionStart hook (lib/codex-hooks.mjs installs it in hooks.json). */
export function codexStartHookInstalled(env = process.env) {
  const hooks = readJsonOrNull(join(codexStoreOf(env), 'hooks.json'))?.hooks?.SessionStart;
  return Array.isArray(hooks) && hooks.some((group) => (group?.hooks ?? [])
    .some((h) => typeof h?.command === 'string' && /codex[\/\\]hooks[\/\\]session-start\.mjs/.test(h.command)));
}

const DIAGNOSTICS = {
  'missing-evidence': ({ provider, nativeId, store }) => `no ${provider} evidence for ${nativeId} in ${store}: the conversation has no recorded turn there, or belongs to another store`,
  'unsupported-evidence': ({ provider }) => provider === 'antigravity'
    ? 'Antigravity keeps no local conversation store Orbit can read: only a launch\'s stream (--run-dir with run.json and events.jsonl) can verify a conversation ID, and a hand-started conversation has none'
    : `${provider} evidence of this kind is not supported`,
  'scope-mismatch': ({ nativeId, store }) => `the evidence for ${nativeId} lies outside ${store}`,
  'record-mismatch': ({ nativeId }) => `the native records for ${nativeId} disagree with the requested workspace or launch (pass --cwd with the conversation's own directory)`,
  'ambiguous-evidence': ({ nativeId }) => `more than one native record claims ${nativeId}`,
  'malformed-evidence': ({ nativeId }) => `the native records for ${nativeId} cannot be parsed`,
  'unreadable-evidence': ({ nativeId }) => `the native records for ${nativeId} cannot be read`,
  'invalid-id': ({ provider, nativeId }) => `${JSON.stringify(nativeId)} is not a ${provider} conversation ID`,
  'invalid-scope': () => 'the provider store, workspace or launch evidence is incomplete',
  'unsupported-provider': ({ provider }) => `unsupported provider ${JSON.stringify(provider)}: use claude, codex, mirror or antigravity`,
};
const diagnose = (reason, facts) => DIAGNOSTICS[reason]?.(facts) ?? reason;

function outcomeOf(result, facts = {}) {
  const record = result.binding ?? result.record ?? null;
  return {
    ok: !!result.ok,
    status: result.status,
    ...(result.reason ? { reason: result.reason, diagnostic: diagnose(result.reason, facts) } : {}),
    name: record?.name ?? null,
    provider: record?.provider ?? facts.provider ?? null,
    nativeId: record?.nativeId ?? facts.nativeId ?? null,
    store: record?.store ?? facts.store ?? null,
    cwd: record?.cwd ?? facts.cwd ?? null,
    launchRef: record?.launchRef ?? null,
    sources: record?.sources ?? [],
    reused: !!result.reused,
  };
}

function launchFamily(data, launchRef) {
  return Object.values(data.records).filter((r) => r.launchRef === launchRef || (r.launchRef ?? '').startsWith(`${launchRef}#`));
}

/**
 * Join the native ID a managed launch's startup hook (or job record) reports to that launch's reservation, then bind
 * once evidence exists. The launch's own ID keeps its reserved name; a different ID under the same launch (/clear,
 * which allocates a new UUID in the same process) is a new conversation and gets a new name; an ID already bound in
 * this project (a resume) keeps its existing name. An unknown launch reference publishes nothing.
 */
export async function attachLaunchSession({
  cwd = process.cwd(), project = null, stateDir = null, env = process.env, launchRef, provider, store: providerStore = null,
  nativeId, parentId = null, sessionCwd = cwd, source = null, now = new Date(), lockOptions, vocabulary, pickIndex,
} = {}) {
  if (!isNonEmptyString(launchRef)) throw new SessionStoreError('invalid-argument', 'attachLaunchSession requires launchRef');
  const store = providerStore ?? providerStoreOf(provider, env);
  const facts = { provider, nativeId, store, cwd: sessionCwd };
  const shapeErr = validateNativeIdShape({ provider, nativeId, parentId });
  if (shapeErr) return outcomeOf({ ok: false, status: 'unresolved', reason: shapeErr }, facts);
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const key = nativeKeyOf({ provider, store, nativeId, parentId });
  const data = readStore(paths);
  const bound = findBoundByKey(data, key);
  if (bound) return outcomeOf({ ok: true, status: 'bound', reused: true, binding: bound }, facts);
  const family = launchFamily(data, launchRef);
  const base = family.find((r) => r.launchRef === launchRef);
  if (!base) return outcomeOf({ ok: false, status: 'missing', reason: 'unknown-launch-ref' }, facts);
  // An inherited reference reaches any CLI started inside a managed session. Only this launch's own provider may use
  // it, and only to claim the reservation's first ID, an ID the launch already holds, or (a genuine /clear) a new ID
  // in the same process. Anything else is a hand-started conversation: it registers explicitly.
  if (base.provider && base.provider !== provider) return outcomeOf({ ok: false, status: 'missing', reason: 'launch-provider-mismatch' }, facts);
  const own = family.find((r) => r.status === 'pending' && r.provisionalKey === key);
  const first = base.status === 'pending' && !base.provisionalKey;
  if (!own && !first && source !== 'clear') return outcomeOf({ ok: false, status: 'missing', reason: 'not-this-launch' }, facts);
  const ref = own?.launchRef ?? (first ? launchRef : `${launchRef}#${nativeId}`);
  // Launch evidence the reservation recorded (a Mirror host, an Antigravity run folder) verifies the binding too.
  const common = { stateDir: paths.stateDir, env, provider, store, nativeId, parentId, sessionCwd, now, lockOptions,
    hostedProvider: base.hostedProvider ?? null, recordFile: base.recordFile ?? null, runDir: base.runDir ?? null,
    ...(vocabulary ? { vocabulary } : {}), ...(pickIndex ? { pickIndex } : {}) };
  const reserved = reserveSession({ ...common, launchRef: ref, task: base.task ?? null });
  if (!reserved.ok) return outcomeOf(reserved, facts);
  const result = await bindSession({ ...common, launchRef: ref });
  if (result.ok) return outcomeOf(result, facts);
  // Not yet verifiable (no turn recorded, or a store Orbit cannot read): the reservation stays pending under its name.
  return { ...outcomeOf({ ...result, record: result.record ?? reserved.record }, facts), status: result.status === 'conflict' ? 'conflict' : 'pending' };
}

/**
 * At a managed launch's end, settle each reservation it made: bind the ones whose native ID has evidence, keep the
 * ones still waiting on evidence pending, and withdraw the ones that never learned a native ID (no hook ran). Names are
 * never recycled either way.
 */
export async function finishLaunch({ cwd = process.cwd(), project = null, stateDir = null, env = process.env, launchRef, now = new Date(), lockOptions } = {}) {
  if (!isNonEmptyString(launchRef)) throw new SessionStoreError('invalid-argument', 'finishLaunch requires launchRef');
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const outcomes = [];
  for (const rec of launchFamily(readStore(paths), launchRef)) {
    if (rec.status !== 'pending') { outcomes.push(outcomeOf({ ok: rec.status === 'bound', status: rec.status, record: rec })); continue; }
    if (!rec.provider || !rec.store || !rec.nativeId) {
      outcomes.push(outcomeOf(withdrawReservation({ stateDir: paths.stateDir, env, launchRef: rec.launchRef, now, lockOptions }), { provider: rec.provider }));
      continue;
    }
    const facts = { provider: rec.provider, nativeId: rec.nativeId, store: rec.store, cwd: rec.cwd };
    const result = await bindSession({
      stateDir: paths.stateDir, env, launchRef: rec.launchRef, provider: rec.provider, store: rec.store, nativeId: rec.nativeId,
      parentId: rec.parentId ?? null, hostedProvider: rec.hostedProvider ?? null, recordFile: rec.recordFile ?? null,
      runDir: rec.runDir ?? null, sessionCwd: rec.cwd, now, lockOptions,
    });
    outcomes.push(result.ok ? outcomeOf(result, facts)
      : { ...outcomeOf({ ...result, record: result.record ?? rec }, facts), status: result.status === 'conflict' ? 'conflict' : 'pending' });
  }
  return { ok: true, namespace: paths.stateDir, launchRef, outcomes };
}

/** Read-only: the binding (or pending reservation) this project holds for one native conversation, or null. */
export function findNativeSession({ cwd = process.cwd(), project = null, stateDir = null, env = process.env, provider, store = null, nativeId, parentId = null } = {}) {
  if (validateNativeIdShape({ provider, nativeId, parentId })) return null;
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const data = readStore(paths);
  const key = nativeKeyOf({ provider, store: store ?? providerStoreOf(provider, env), nativeId, parentId });
  const rec = findBoundByKey(data, key) ?? Object.values(data.records).find((r) => r.status === 'pending' && r.provisionalKey === key);
  return rec ? outcomeOf({ ok: true, status: rec.status, record: rec }) : null;
}

/** The line a session's own startup context shows for its identity. */
export function sessionContextLine(outcome) {
  if (!outcome?.name) return null;
  const lookup = `peers look it up with \`orbit session show ${outcome.name}\``;
  if (outcome.status === 'bound') return `SESSION NAME: ${outcome.name} (${outcome.provider} ${outcome.nativeId}); ${lookup}.`;
  if (outcome.status === 'conflict') return `SESSION NAME: ${outcome.name} is in conflict (${outcome.reason}); Orbit does not treat it as this session's identity.`;
  const why = outcome.reason === 'unsupported-evidence'
    ? 'Orbit cannot verify this provider\'s interactive conversations (unsupported-evidence), so it stays pending'
    : 'pending until the conversation records its first turn';
  return `SESSION NAME: ${outcome.name} (${outcome.provider} ${outcome.nativeId}, ${why}); ${lookup}.`;
}

/**
 * A provider startup hook's view of its session: with this launch's ORBIT_SESSION_LAUNCH_REF, attach the hook's native
 * ID to that launch; without one, only read an existing binding (a resume or an explicit registration). Hand-started
 * sessions are never published here (they register explicitly). Null outside an adopted project or for a malformed ID.
 */
export async function sessionStartIdentity({ provider, nativeId, cwd, source = null, env = process.env, now = new Date() } = {}) {
  if (!isNonEmptyString(cwd) || validateNativeIdShape({ provider, nativeId })) return null;
  try {
    const launchRef = isNonEmptyString(env.ORBIT_SESSION_LAUNCH_REF) ? env.ORBIT_SESSION_LAUNCH_REF.trim() : null;
    let outcome = launchRef
      ? await attachLaunchSession({ cwd, env, launchRef, provider, nativeId, sessionCwd: cwd, source, now })
      : null;
    // No launch of its own (or a reference this conversation may not use): only read what this project already holds.
    if (!outcome || outcome.status === 'missing') outcome = findNativeSession({ cwd, env, provider, nativeId });
    // A resumed conversation an Orbit launch reserved but never bound (its launcher died first) binds now, under that
    // reservation's own reference: this publishes no new name.
    if (outcome?.status === 'pending' && outcome.launchRef && outcome.launchRef !== launchRef) {
      outcome = (await attachLaunchSession({ cwd, env, launchRef: outcome.launchRef, provider, nativeId, sessionCwd: outcome.cwd ?? cwd, now })) ?? outcome;
    }
    // A stored binding is announced only while the native store still agrees with it (as resumeSession checks).
    if (outcome?.status === 'bound') {
      const shown = await showSession(outcome.name, { cwd, env });
      if (shown.status === 'conflict') outcome = { ...outcome, status: 'conflict', reason: shown.reason };
      else if (!shown.session?.evidence?.ok) return null;
    }
    const line = sessionContextLine(outcome);
    return line ? { ...outcome, context: line } : null;
  } catch { return null; }
}

/**
 * Explicit registration of a hand-started conversation (`orbit session register`). Without --provider/--native-id the
 * caller's own evidence (a Claude ancestor's session record, CODEX_THREAD_ID, ...) names it, and a binding is the
 * caller's verified identity. With them, the conversation is verified against that provider's own store and bound,
 * but the binding proves nothing about who asked: self stays unknown unless the caller's evidence names the same key.
 * Takes only the binding index's lock, never a worktree lock.
 */
export async function registerSession({
  cwd = process.cwd(), project = null, stateDir = null, env = process.env, provider = null, nativeId = null, store = null,
  sessionCwd = null, parentId = null, runDir = null, hostedProvider = null, recordFile = null, task = null,
  caller = null, claudeAncestor = undefined, now = new Date(), lockOptions, vocabulary, pickIndex,
} = {}) {
  const paths = resolveProjectState({ cwd, project, stateDir, env });
  const callerCwd = canonicalPath(cwd);
  const explicit = provider !== null || nativeId !== null;
  if (explicit && (!isNonEmptyString(provider) || !isNonEmptyString(nativeId))) {
    throw new SessionStoreError('invalid-argument', 'an explicit registration needs both --provider and --native-id');
  }
  const { providerSignals } = collectCallerSignals({ callerCwd, paths, env, caller, claudeAncestor });
  const callerKeys = new Set();
  const callers = [];
  for (const sig of providerSignals) {
    const k = signalKey(sig);
    if (k.ok) { callerKeys.add(k.key); callers.push(sig); }
  }
  const base = { namespace: paths.stateDir, project: projectSummary(paths) };
  let target;
  if (explicit) {
    target = { provider, nativeId, store: store ?? providerStoreOf(provider, env), cwd: sessionCwd ? canonicalPath(sessionCwd, callerCwd) : callerCwd };
  } else {
    if (!callers.length) {
      return { ok: false, status: 'missing', reason: 'no-caller-evidence', identity: 'self', self: 'unknown', ...base,
        diagnostic: 'this shell carries no evidence of its own conversation; pass --provider and --native-id to register one by its native ID' };
    }
    if (callerKeys.size > 1) {
      return { ok: false, status: 'conflict', reason: 'conflicting-caller-evidence', identity: 'self', self: 'unknown', ...base,
        diagnostic: 'this shell\'s evidence names more than one conversation' };
    }
    const sig = callers[0];
    target = { provider: sig.provider, nativeId: sig.nativeId, store: sig.store, cwd: sessionCwd ? canonicalPath(sessionCwd, callerCwd) : sig.cwd,
      parentId: sig.parentId ?? null, hostedProvider: sig.hostedProvider ?? null, recordFile: sig.recordFile ?? null, runDir: sig.runDir ?? null };
  }
  const result = await bindSession({
    stateDir: paths.stateDir, env, provider: target.provider, store: target.store, nativeId: target.nativeId,
    parentId: target.parentId ?? parentId, sessionCwd: target.cwd, task,
    runDir: target.runDir ?? runDir, hostedProvider: target.hostedProvider ?? hostedProvider, recordFile: target.recordFile ?? recordFile,
    now, lockOptions, ...(vocabulary ? { vocabulary } : {}), ...(pickIndex ? { pickIndex } : {}),
  });
  const outcome = outcomeOf(result, target);
  const boundKey = result.ok ? result.binding.nativeKey : null;
  // An explicit registration proves the target, never the caller: self is verified only when the caller's own,
  // unambiguous evidence names the same conversation, and conflicting caller evidence stays a conflict.
  let self = 'unknown', selfReason = null;
  if (!explicit) self = result.ok ? 'verified' : 'unknown';
  else if (callerKeys.size > 1) { self = 'conflict'; selfReason = 'conflicting-caller-evidence'; }
  else if (boundKey && callerKeys.has(boundKey)) self = 'verified';
  return { ...outcome, identity: explicit ? 'explicit' : 'self', self, ...(selfReason ? { selfReason } : {}), ...base };
}

function formatRegister(r) {
  if (!r.ok) {
    const what = r.nativeId ? `${r.provider} ${r.nativeId}` : 'this session';
    return [`not registered: ${what}: ${r.status} (${r.reason})`, ...(r.diagnostic ? [r.diagnostic] : []), 'self: unknown'].join('\n');
  }
  return [
    `${r.reused ? 'already registered as' : 'registered'} ${r.name}: ${r.provider} ${r.nativeId} in ${r.cwd}`,
    `evidence: ${r.sources.join(', ')}`,
    r.self === 'verified' ? 'self: verified (this is the calling session)'
      : r.self === 'conflict' ? `self: conflict (${r.selfReason}: this shell's evidence names more than one conversation)`
        : 'self: unknown (an explicit native lookup names that conversation, not the caller)',
    `look it up from any worktree of ${r.project?.name ?? r.namespace}: orbit session show ${r.name}`,
  ].join('\n');
}

// --- CLI formatting & entrypoint ----------------------------------------------------------------

function formatSessionRow(s) {
  const parts = [s.name.padEnd(18), s.status.padEnd(10), (s.provider ?? '-').padEnd(11), s.nativeId ?? 'pending'];
  if (s.parentId) parts.push(`parent=${s.parentId}`);
  if (s.task) parts.push(`task=${s.task}`);
  if (s.supersededBy) parts.push(`superseded_by=${s.supersededBy}`);
  if (s.status === 'conflict' && s.reason) parts.push(`conflict=${s.reason}`);
  else if (s.evidence?.state === 'missing') parts.push(`evidence=missing(${s.evidence.reason})`);
  return parts.join('  ');
}

function formatSessionDetail(result) {
  const s = result.session;
  if (!s) {
    return `session${result.name ? ` ${result.name}` : ''}: ${result.status} (${result.reason ?? 'unknown'}) in ${result.project?.name ?? result.namespace}`;
  }
  const lines = [
    `name: ${s.name}`,
    `status: ${s.status}`,
    `project: ${result.project?.name ? `${result.project.name} (${result.namespace})` : result.namespace}`,
    `provider: ${s.provider ?? 'unknown'}`,
    `store: ${s.store ?? 'unknown'}`,
    `native_id: ${s.nativeId ?? 'pending'}`,
    `parent_id: ${s.parentId ?? 'none'}`,
    `lineage: ${s.lineage ?? 'unknown'}`,
    `cwd: ${s.cwd ?? 'unknown'}`,
  ];
  if (s.hostedProvider) lines.push(`hosted_provider: ${s.hostedProvider}`);
  if (s.task) lines.push(`task: ${s.task}`);
  if (s.launchRef) lines.push(`launch_ref: ${s.launchRef}`);
  if (s.supersededBy) lines.push(`superseded_by: ${s.supersededBy}`);
  if (s.conflictingNames?.length) lines.push(`conflicting_names: ${s.conflictingNames.join(', ')}`);
  if (s.evidence) {
    const ev = s.evidence.reason ? `${s.evidence.state} (${s.evidence.reason})` : s.evidence.state;
    lines.push(`evidence: ${ev}`);
  }
  return lines.join('\n');
}

const VALUE_FLAGS = Object.freeze({
  '--status': 'status', '--project': 'project', '--state': 'stateDir', '--provider': 'provider', '--native-id': 'nativeId',
  '--store': 'store', '--cwd': 'sessionCwd', '--run-dir': 'runDir', '--host': 'hostedProvider', '--record-file': 'recordFile',
  '--task': 'task', '--launch-ref': 'launchRef',
});

function parseCliArgs(argv) {
  const opts = { json: false, all: false, preallocate: false, status: null, project: null, stateDir: null };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const eq = a.startsWith('--') ? a.indexOf('=') : -1;
    const flag = eq > 0 ? a.slice(0, eq) : a;
    if (a === '--json') opts.json = true;
    else if (a === '--all') opts.all = true;
    else if (a === '--preallocate') opts.preallocate = true;
    else if (Object.hasOwn(VALUE_FLAGS, flag)) {
      const val = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (!val || (eq < 0 && val.startsWith('--'))) throw new SessionStoreError('invalid-argument', `${flag} requires a value`);
      opts[VALUE_FLAGS[flag]] = val;
    } else if (a.startsWith('-')) {
      throw new SessionStoreError('invalid-argument', `unknown option ${a}`);
    } else {
      pos.push(a);
    }
  }
  if (opts.project !== null && opts.stateDir !== null) {
    throw new SessionStoreError('invalid-argument', 'pass either --project or --state, not both');
  }
  return { opts, pos };
}

const LOOKUP_ONLY = ['provider', 'nativeId', 'store', 'sessionCwd', 'runDir', 'hostedProvider', 'recordFile', 'task', 'launchRef', 'preallocate'];
const extraFlags = (opts, allowed) => LOOKUP_ONLY.filter((k) => !allowed.includes(k) && opts[k] !== undefined && opts[k] !== null && opts[k] !== false);

export async function runCli(argv, { cwd = process.cwd(), env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) {
  if (argv.includes('--help') || argv.includes('-h')) {
    stdout.write(`${operatorHelp('session')}\n`);
    return 0;
  }
  const [sub, ...rest] = argv;
  if (!sub || !['list', 'show', 'self', 'register', 'reserve', 'finish'].includes(sub)) {
    stderr.write('usage: orbit session list|show <name>|self|register [--project <dir> | --state <dir>] [--json]\n');
    return 2;
  }
  let opts, pos;
  try { ({ opts, pos } = parseCliArgs(rest)); }
  catch (e) { stderr.write(`orbit session: ${e.message}\n`); return 2; }
  const allowed = { register: ['provider', 'nativeId', 'store', 'sessionCwd', 'runDir', 'hostedProvider', 'recordFile', 'task'],
    reserve: ['provider', 'nativeId', 'sessionCwd', 'task', 'preallocate'], finish: ['launchRef', 'sessionCwd'] }[sub] ?? [];
  const stray = extraFlags(opts, allowed);
  if (stray.length || (['register', 'reserve', 'finish'].includes(sub) && (opts.all || opts.status !== null || pos.length))) {
    stderr.write(`orbit session ${sub}: unexpected arguments${stray.length ? ` (${stray.join(', ')})` : ''}; see orbit session --help\n`);
    return 2;
  }

  try {
    if (sub === 'register') {
      const result = await registerSession({
        cwd, project: opts.project, stateDir: opts.stateDir, env, provider: opts.provider ?? null, nativeId: opts.nativeId ?? null,
        store: opts.store ?? null, sessionCwd: opts.sessionCwd ?? null, runDir: opts.runDir ?? null,
        hostedProvider: opts.hostedProvider ?? null, recordFile: opts.recordFile ?? null, task: opts.task ?? null,
      });
      if (opts.json) stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else (result.ok ? stdout : stderr).write(`${formatRegister(result)}\n`);
      return result.ok ? 0 : 1;
    }
    if (sub === 'reserve') {
      // Launcher plumbing (ops/agents.zsh): a pending name for a managed fresh launch, as shell-readable lines.
      if (!opts.provider || !PROVIDERS.has(opts.provider)) { stderr.write('orbit session reserve: --provider claude|codex|mirror|antigravity is required\n'); return 2; }
      const sessionCwd = canonicalPath(opts.sessionCwd ?? cwd, cwd);
      const nativeId = opts.nativeId ?? (opts.preallocate && opts.provider === 'claude' ? randomUUID() : null);
      const result = reserveSession({
        cwd: sessionCwd, project: opts.project, stateDir: opts.stateDir, env, provider: opts.provider,
        store: providerStoreOf(opts.provider, env), nativeId, sessionCwd, task: opts.task ?? null,
      });
      if (opts.json) stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else if (result.ok) {
        stdout.write(`name=${result.record.name}\nlaunch_ref=${result.record.launchRef}\n${result.record.nativeId ? `native_id=${result.record.nativeId}\n` : ''}`);
        // A Codex home without Orbit's startup hook cannot show the name in-session: the launcher puts it in the prompt.
        if (opts.provider === 'codex') stdout.write(`hooks=${codexStartHookInstalled(env) ? 'present' : 'absent'}\n`);
      }
      else stderr.write(`orbit session reserve: ${result.status} (${result.reason})\n`);
      return result.ok ? 0 : 1;
    }
    if (sub === 'finish') {
      if (!opts.launchRef) { stderr.write('orbit session finish: --launch-ref is required\n'); return 2; }
      const result = await finishLaunch({ cwd: opts.sessionCwd ? canonicalPath(opts.sessionCwd, cwd) : cwd, project: opts.project, stateDir: opts.stateDir, env, launchRef: opts.launchRef });
      if (opts.json) stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else for (const o of result.outcomes) stdout.write(`session ${o.name}: ${o.status}${o.nativeId ? ` (${o.provider} ${o.nativeId})` : ''}${o.reason && o.status !== 'bound' ? `: ${o.reason}` : ''}\n`);
      return 0;
    }
    if (sub === 'list') {
      if (pos.length) { stderr.write('orbit session list: takes no positional arguments\n'); return 2; }
      const result = await listSessions({ cwd, project: opts.project, stateDir: opts.stateDir, env, all: opts.all, status: opts.status });
      if (opts.json) stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else if (!result.sessions.length) stdout.write(`No sessions recorded in ${result.project.name ?? result.namespace}.\n`);
      else stdout.write(`${result.sessions.map(formatSessionRow).join('\n')}\n`);
      return 0;
    }
    if (sub === 'show') {
      if (opts.all || opts.status !== null) { stderr.write('orbit session show: accepts only <name>, --project, --state and --json\n'); return 2; }
      if (pos.length !== 1) { stderr.write('usage: orbit session show <name> [--project <dir> | --state <dir>] [--json]\n'); return 2; }
      const result = await showSession(pos[0], { cwd, project: opts.project, stateDir: opts.stateDir, env });
      if (result.status === 'invalid') {
        stderr.write(`orbit session show: invalid session name ${JSON.stringify(pos[0])}: expected lowercase adjective-noun (or adjective-noun-2)\n`);
        return 2;
      }
      if (opts.json) stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else (result.ok ? stdout : stderr).write(`${formatSessionDetail(result)}\n`);
      return result.ok ? 0 : 1;
    }
    if (opts.all || opts.status !== null || pos.length) {
      stderr.write('orbit session self: takes no positional arguments (accepts --project, --state, --json)\n');
      return 2;
    }
    const result = await identifySelf({ cwd, project: opts.project, stateDir: opts.stateDir, env });
    if (opts.json) stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else (result.ok ? stdout : stderr).write(`${formatSessionDetail(result)}\n`);
    return result.ok ? 0 : 1;
  } catch (e) {
    stderr.write(`orbit session: ${e.message}\n`);
    return 2;
  }
}

if (isMain(import.meta.url)) {
  process.exitCode = await runCli(process.argv.slice(2));
}
