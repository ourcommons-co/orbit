// Authoritative private state, independent of the disposable backlog observer.
import fs from 'node:fs';
import { resolve, join, dirname, sep, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { LIMITS, PlanError, fail, plainData, validatePlan, transition } from './durable-plan.mjs';
import { changedInputs } from './durable-plan-fence.mjs';
import { derivedFrom, hermeticGitEnv } from './durable-plan-lineage.mjs';

const hash = x => createHash('sha256').update(x).digest('hex');
const equal = isDeepStrictEqual;
const uid = () => process.getuid();
function stat(path) {
  try { return fs.lstatSync(path); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
// replaced: lstat resolves the path, then reads the inode, so a rename landing between the two returns the replaced
// inode with nlink 0 (Linux and macOS). Only a check followed by open and fstat may accept that: fstat re-checks.
function trusted(path, directory = false, privateMode = true, replaced = false) {
  const s = stat(path);
  if (!s || s.isSymbolicLink() || (directory ? !s.isDirectory() : !s.isFile()) || s.uid !== uid() ||
    (s.mode & (privateMode ? 0o077 : 0o022)) || (!directory && s.nlink !== 1 && !(replaced && s.nlink === 0))) fail('untrusted plan path: expected owned, private, non-symlink storage');
  return s;
}

/** Resolve Git itself, ignoring inherited project and Git overrides. No config or provider mutation. */
export function planIdentity(cwd = process.cwd()) {
  const env = hermeticGitEnv();
  const git = (args, optional = false) => {
    try { return execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], { cwd, env, encoding: 'utf8', timeout: 5000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd(); }
    catch (e) { if (optional && e.status === 1) return null; fail('cannot establish canonical Git worktree ownership'); }
  };
  const worktree = fs.realpathSync(git(['rev-parse', '--show-toplevel']));
  if (stat(join(worktree, '.git'))?.isSymbolicLink()) fail('symlink Git ownership marker');
  const git_dir = fs.realpathSync(git(['rev-parse', '--absolute-git-dir']));
  const repository = fs.realpathSync(resolve(cwd, git(['rev-parse', '--git-common-dir'])));
  const registered = git(['worktree', 'list', '--porcelain', '-z']).split('\0').some(x => x === `worktree ${worktree}`);
  if (!registered) fail('unregistered or foreign Git worktree');
  if (git_dir !== repository) {
    if (dirname(git_dir) !== join(repository, 'worktrees')) fail('foreign Git directory');
    const backlink = join(git_dir, 'gitdir');
    if (stat(backlink)?.isSymbolicLink() || fs.readFileSync(backlink, 'utf8').trim() !== join(worktree, '.git')) fail('foreign Git worktree backlink');
  } else if (git_dir !== join(worktree, '.git')) fail('foreign Git directory');
  const identity = { repository, worktree, git_dir };
  plainData(identity);
  return { identity, branch: git(['symbolic-ref', '--quiet', '--short', 'HEAD'], true) ?? `detached:${git(['rev-parse', '--short', 'HEAD'])}` };
}

/** Resolve the HOME boundary once (macOS /var aliases are legitimate); reject links below it. */
export function planPaths(identity, { home = homedir(), create = false } = {}) {
  const base = fs.realpathSync(home);
  if (!isAbsolute(base) || stat(base)?.uid !== uid()) fail('plan HOME must be owned by this user');
  let path = base;
  const parts = ['.local', 'state', 'orbit', 'plans', hash(identity.repository), hash(identity.worktree)];
  for (let i = 0; i < parts.length; i++) {
    path = join(path, parts[i]);
    if (!stat(path)) {
      if (!create) return { directory: join(base, ...parts), record: join(base, ...parts, 'record.json'), lock: join(base, ...parts, 'writer.lock') };
      try {
        fs.mkdirSync(path, { mode: 0o700 });
        const parent = fs.openSync(dirname(path), fs.constants.O_RDONLY);
        try { fs.fsyncSync(parent); } finally { fs.closeSync(parent); }
      } catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
    // Shared HOME ancestors may be 0755, but must never be writable by another user.
    const s = trusted(path, true, i >= 3);
    if (s.mode & 0o022) fail('untrusted writable plan ancestor');
  }
  return { directory: path, record: join(path, 'record.json'), lock: join(path, 'writer.lock') };
}

export function readBoundedJson(file, limit = LIMITS.input, { privateMode = false } = {}) {
  // Public input may be readable by others, but must never be writable by them.
  // Walk before normalizing '..': link/../file must not hide a symlink (including a dangling one).
  const path = isAbsolute(file) ? file : `${process.cwd()}${sep}${file}`;
  let part = sep;
  for (const name of path.split(sep).filter(Boolean)) {
    if (name === '.') continue;
    if (name === '..') { part = dirname(part); continue; }
    part = join(part, name);
    if (stat(part)?.isSymbolicLink()) fail('symlink input/record path refused');
  }
  const full = part;
  for (let attempt = 0; attempt < 3; attempt++) {
    trusted(full, false, privateMode, true); // a concurrent commit may replace the record: fstat decides
    const fd = fs.openSync(full, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const s = fs.fstatSync(fd);
      if (!s.isFile() || s.uid !== uid() || s.nlink > 1 || (s.mode & (privateMode ? 0o077 : 0o022))) fail('untrusted record');
      // Rename publication leaves an open, complete snapshot with no links, not a hard link.
      // Prefer a newer revision, but keep the final snapshot if writers replace all three opens.
      if (s.nlink === 0 && attempt < 2) continue;
      if (s.size > limit) fail('record exceeds byte limit');
      const buffer = Buffer.alloc(limit + 1);
      let count = 0, n;
      while ((n = fs.readSync(fd, buffer, count, buffer.length - count, null)) > 0) {
        count += n; if (count > limit) fail('record exceeds byte limit');
      }
      try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, count))); }
      catch { fail('corrupt JSON record'); }
    } finally { fs.closeSync(fd); }
  }
}

export function validateLedger(ledger, identity) {
  if (!ledger || ledger.version !== 1 || !equal(Object.keys(ledger).sort(), ['identity', 'revisions', 'version']) || !equal(ledger.identity, identity)) fail('unsupported or foreign plan ledger');
  if (!Array.isArray(ledger.revisions) || ledger.revisions.length > LIMITS.revisions) fail('invalid revision history');
  let previous;
  const retired = new Set();
  for (const p of ledger.revisions) {
    validatePlan(p, identity);
    if (p.revision !== (previous?.revision ?? 0) + 1) fail('broken revision history');
    if (p.plan_id !== previous?.plan_id) {
      if (previous?.lifecycle === 'active' || retired.has(p.plan_id) || p.event.operation !== 'create' || p.lifecycle !== 'active') fail('broken plan lifetime');
    } else {
      if (previous.lifecycle !== 'active' || p.event.operation === 'create') fail('retired identity cannot be revived');
      if (p.created_at !== previous.created_at || p.branch !== previous.branch) fail('changed plan origin');
      for (const s of previous.steps) {
        const next = p.steps.find(x => x.id === s.id);
        if (!next || next.semantic_revision < s.semantic_revision || (s.status === 'deleted' && next.status !== 'deleted') ||
          !s.native_ids.every(n => next.native_ids.some(x => equal(x, n)))) fail('lost stable step history');
      }
      for (const field of ['bindings', 'attachments']) if (!previous[field].every(x => p[field].some(n => equal(n, x)))) fail('lost ownership history');
      for (const [name, value] of Object.entries(previous.extensions)) {
        const next = p.extensions[name];
        if (name === 'routing' && value.version === 1) {
          if (next?.version !== 1 || !['assignments', 'receipts'].every(k => equal(next[k].slice(0, value[k].length), value[k]))) fail('changed immutable routing history');
        } else if (name === 'status' && value.version === 1) {
          if (next?.version !== 1) fail('lost the status block');
        } else if (!equal(next, value)) fail('changed opaque extension');
      }
    }
    if (p.lifecycle === 'retired') retired.add(p.plan_id);
    previous = p;
  }
  return ledger;
}

function load(paths, identity) {
  if (!stat(paths.record)) return { version: 1, identity, revisions: [] };
  return validateLedger(readBoundedJson(paths.record, LIMITS.record, { privateMode: true }), identity);
}
export function readPlan({ cwd, home, planId, history = false } = {}) {
  const { identity } = planIdentity(cwd);
  const paths = planPaths(identity, { home });
  const ledger = load(paths, identity);
  const latest = ledger.revisions.at(-1);
  const id = planId ?? (latest?.lifecycle === 'active' ? latest.plan_id : null);
  const revisions = ledger.revisions.filter(p => p.plan_id === id);
  if (!revisions.length) fail('no active plan (or unknown plan id)', 'missing');
  return { record: paths.record, ...(history ? { revisions } : { plan: revisions.at(-1) }) };
}

function commit(paths, ledger) {
  const bytes = `${JSON.stringify(ledger)}\n`;
  if (Buffer.byteLength(bytes) > LIMITS.record) fail('record exceeds byte limit; preserve history and use a new worktree');
  const temporary = join(paths.directory, `.write-${randomUUID()}`);
  let fd;
  try {
    fd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); fs.closeSync(fd); fd = undefined;
    if (stat(paths.record)) trusted(paths.record);
    fs.renameSync(temporary, paths.record); // Single visibility point for active state AND history.
    const dir = fs.openSync(paths.directory, fs.constants.O_RDONLY);
    try { fs.fsyncSync(dir); } catch { fail('commit may have succeeded; reread plan before retrying (directory sync failed)', 'uncertain'); }
    finally { fs.closeSync(dir); }
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (stat(temporary)) fs.unlinkSync(temporary);
  }
}

/** Lock is never stolen by age/PID: crash recovery is an explicit operator action. */
export function writePlan(operation, input, { cwd, home, planId, expectedRevision, fence } = {}) {
  plainData(input);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) fail('expected revision is required');
  const { identity, branch } = planIdentity(cwd);
  const paths = planPaths(identity, { home, create: true });
  try { fs.mkdirSync(paths.lock, { mode: 0o700 }); }
  catch (e) {
    if (e.code === 'EEXIST') fail('writer conflict: lock held; reread and retry, or inspect abandoned writer.lock', 'conflict');
    throw e;
  }
  try {
    fs.writeFileSync(join(paths.lock, 'owner.json'), `${JSON.stringify({ pid: process.pid, started_at: new Date().toISOString() })}\n`, { mode: 0o600, flag: 'wx' });
    const ledger = load(paths, identity), previous = ledger.revisions.at(-1);
    const requestHash = hash(JSON.stringify({ operation, input, planId, expectedRevision }));
    if (input.event_id) {
      const replay = ledger.revisions.find(p => p.plan_id === planId && p.event.id === input.event_id && equal(p.writer, input.writer));
      if (replay) {
        if (replay.event.request_hash !== requestHash) fail('event id conflict: event already has different content', 'conflict');
        if (previous.plan_id !== replay.plan_id || previous.lifecycle !== 'active') fail('event belongs to retired plan', 'conflict');
        return { record: paths.record, plan: previous, replayed: true };
      }
    }
    if ((previous?.revision ?? 0) !== expectedRevision || (previous && previous.plan_id !== planId) || (!previous && planId)) {
      fail(`stale plan: latest revision ${previous?.revision ?? 0}, plan ${previous?.plan_id ?? 'none'}; reread before retrying`, 'stale');
    }
    if (operation !== 'create' && operation !== 'replace' && previous?.lifecycle !== 'active') fail('no active plan', 'missing');
    if (operation === 'replace') {
      if (previous?.lifecycle !== 'active') fail('replace requires an active plan');
      const retired = transition(previous, 'retire', { writer: input.writer, reason: input.reason }, { identity, revision: previous.revision + 1 });
      ledger.revisions.push(retired);
    }
    const plan = transition(ledger.revisions.at(-1), operation === 'replace' ? 'create' : operation, input, {
      identity, branch, revision: (ledger.revisions.at(-1)?.revision ?? 0) + 1, requestHash,
      // A citation changes only with a declared plan: progress keeps the inputs the plan was derived from.
      derivedFrom: ['create', 'replace'].includes(operation) ? derivedFrom(identity, input.bindings)
        : operation === 'update' && input.replan === true ? derivedFrom(identity, previous.bindings) : undefined,
    });
    fence?.(operation === 'update' ? previous : null, plan, input);
    ledger.revisions.push(plan);
    validateLedger(ledger, identity);
    commit(paths, ledger);
    return { record: paths.record, plan, replayed: false };
  } finally {
    fs.rmSync(join(paths.lock, 'owner.json'), { force: true });
    fs.rmdirSync(paths.lock);
  }
}

/**
 * `orbit plan validate`: compare the active plan's citation with the current inputs. The count of consecutive
 * mismatches is a disposable file beside the record, never a revision, so a check moves nobody's compare-and-swap;
 * losing it costs one more replan-required, and failing to write it refuses rather than passes.
 * check previews the next verdict without writing or clearing disposable state.
 */
export function validateCitations({ cwd, home, planId, check = false } = {}) {
  const { identity } = planIdentity(cwd);
  const { record, plan } = readPlan({ cwd, home, planId });
  if (plan.lifecycle !== 'active') fail('plan is retired; only an active plan validates', 'missing');
  const summary = { plan_id: plan.plan_id, revision: plan.revision };
  if (plan.derived_from === undefined) return { ...summary, state: 'no-citations', changed: [], consecutive: 0 };
  const changed = changedInputs(plan.derived_from, derivedFrom(identity, plan.bindings));
  const file = join(dirname(record), 'fence-state.json'), citation = hash(JSON.stringify(plan.derived_from));
  if (!changed.length) {
    if (!check) fs.rmSync(file, { force: true, recursive: true });
    return { ...summary, state: 'current', changed, consecutive: 0 };
  }
  let seen = null;
  try { seen = readBoundedJson(file, 4096, { privateMode: true }); } catch { /* costs one more replan-required */ }
  const consecutive = (seen?.plan_id === plan.plan_id && seen?.citation === citation && Number.isSafeInteger(seen.consecutive) ? seen.consecutive : 0) + 1;
  if (!check) {
    const temporary = join(dirname(record), `.write-${randomUUID()}`);
    try {
      fs.writeFileSync(temporary, `${JSON.stringify({ plan_id: plan.plan_id, citation, consecutive })}\n`, { mode: 0o600, flag: 'wx' });
      fs.renameSync(temporary, file);
    } finally { fs.rmSync(temporary, { force: true }); }
  }
  return { ...summary, state: consecutive === 1 ? 'replan-required' : 'blocked', changed, consecutive };
}

export { PlanError, LIMITS };
