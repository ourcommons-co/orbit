#!/usr/bin/env node
// memory-inbox-add.mjs: the ONLY sanctioned way for an agent to queue a row
// for the Claude auto-memory index.
//
// MEMORY.md is read-only to agents (the plugin's hooks/memory-index-guard.sh blocks
// direct writes to it and to MEMORY.inbox.md). New learnings go:
//   1. topic file in the memory dir            (you write it as before)
//   2. orbit memory inbox-add ...              (this: validated, locked upsert)
//   3. inbox-add commits both in the memory repo (this: the topic and the inbox, named, nothing else)
// With --topic-file, an edit to a topic the live index already links is STAGED, not published: the draft goes to
// _staged/<file> (STAGED_DIR) and the live body, the one the operator approved, stays byte-equal until the swap
// installs the staged copy (memory-swap.mjs, on a placed row whose staged sha256 the proposal recorded). A second
// edit before the swap replaces the staged copy. A topic the index does not link is published live, as before:
// nothing reads it until a row is placed. The commit then names the staged copy and the inbox.
// /memory-consolidate drains the inbox into MEMORY.proposed.md; the operator swaps it in.
// Claude Code creates the memory folder without git: the first add makes it its own repository
// (memory-init.mjs), committing what is already there by name, so step 3 and the swap have one.
// Orbit never creates the folder: a folder that does not exist is refused before the gate lock is taken
// (acquiring the lock would create it), so a capture under another HOME, a fresh clone or a second
// device fails loudly instead of stranding the lesson in a store no session loads.
// A failed step 3 leaves the row queued: a warning names the git command the caller must run, and the exit is 0.
// A topic body (below the front matter) that names no source (a task id, a pull request, a run id or a repository
// path) is still added: one warning on stderr asks for the citation, in the body and never in the hook.
//
// Usage:
//   orbit memory inbox-add --section <Feedback|Procedural|Reference|Episodic|Project>
//        --file <topic.md> --name "<short name>" --hook "<when to open it, <= 80 chars>"
//        [--priority high|normal|low] (default normal; retention, not landing speed)
//        [--memory-dir <dir>] [--lock-retries N] [--lock-delay-ms N]
//        [--topic-file <worktree draft>] publishes the validated topic as well as its row (staged when the index links it).
// Exit codes: 0 added/updated (possibly with warnings) · 1 row validation or usage
// error · 2 capture refusal (including invalid priority) or lock failure · 3 write error (a failed first commit of the memory
// repository included). On any non-zero exit
// the inbox is byte-identical.
//
// Concurrency: the lock is published by writing a private temp file holding the
// owner record and hard-linking it to MEMORY.inbox.lock (atomic; EEXIST when any
// lock exists; a reader never sees a partial file). A holder whose pid answers
// kill(pid, 0) is alive; ESRCH means dead and the lock is displaced with a rename
// so only one contender wins the takeover.
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hostname } from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  INBOX_FILE, INDEX_FILE, SECTIONS, STAGED_DIR, indexedFiles, renderInbox, validateInboxText, validateRow, priorityError,
  DATE_RE, PR_RE, SHA_RE, CLOSED_RE,
} from './memory-row-validator.mjs';
import { validateTopic } from './memory-topic-validator.mjs';
import { describe as describeRepo, ensureMemoryRepo, git } from './memory-init.mjs';
import { withLock, writeAtomic } from '../lib/state.mjs';
import { containedPath } from '../lib/paths.mjs';
import { memoryDir as repoMemoryDir } from '../lib/claude-paths.mjs';

export const LOCK_FILE = 'MEMORY.inbox.lock';
// This repository's auto-memory folder, derived from the checkout (../lib/claude-paths.mjs).
const DEFAULT_MEMORY_DIR = repoMemoryDir();
const DEFAULT_RETRIES = 40;
const DEFAULT_DELAY_MS = 50;

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function pidIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code !== 'ESRCH'; }
}

function acquireLock(dir, { retries, delayMs, pid = process.pid, isAlive = pidIsAlive }) {
  const lockPath = join(dir, LOCK_FILE);
  const stamp = `${pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  const staged = join(dir, `.${LOCK_FILE}.${stamp}`);
  writeFileSync(staged, JSON.stringify({ pid, host: hostname(), at: new Date().toISOString() }), { flag: 'wx', mode: 0o600 });
  try {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        linkSync(staged, lockPath);
        return { ok: true, release: () => { try { rmSync(lockPath, { force: true }); } catch { /* ignore */ } } };
      } catch (e) {
        if (e.code !== 'EEXIST') return { ok: false, error: `cannot publish lock: ${e.message}` };
      }
      // someone holds it: alive -> wait; dead -> displace and retry immediately
      let holder = null;
      try { holder = JSON.parse(readFileSync(lockPath, 'utf8')); } catch { holder = null; }
      if (holder && isAlive(holder.pid)) {
        if (attempt === retries) return { ok: false, error: `lock ${lockPath} held by live pid ${holder.pid} after ${retries} retries` };
        sleepMs(delayMs);
        continue;
      }
      if (!holder || (holder.host && holder.host !== hostname()) || !Number.isInteger(holder.pid) || holder.pid <= 0) {
        return { ok: false, error: 'unreadable or foreign inbox lock; inspect before removing it' };
      }
      const parked = `${lockPath}.stale.${stamp}`;
      try { renameSync(lockPath, parked); rmSync(parked, { force: true }); } catch { /* another contender displaced it first */ }
    }
    return { ok: false, error: `lock ${lockPath} not acquired` };
  } finally {
    rmSync(staged, { force: true });
  }
}

const shellWord = (w) => (/^[\w./:@%+=-]+$/.test(w) ? w : `'${w.replaceAll("'", "'\\''")}'`);

/**
 * Commit the topic (its live path, or its staged copy) and the inbox, naming both and nothing else. Returns a warning,
 * or null when committed or unchanged.
 */
function commitQueued(dir, file, topicRel = file) {
  const paths = ['--', topicRel, INBOX_FILE];
  const commit = ['commit', '-q', '-m', `memory-inbox-add: queue ${file}`, ...paths];
  let r = git(dir, ['add', ...paths]);
  if (r.status === 0) {
    r = git(dir, ['diff', '--cached', '--quiet', ...paths]);
    if (r.status === 0) return null;
    if (r.status === 1) r = git(dir, commit);
    if (r.status === 0) return null;
  }
  const command = (args) => ['git', '-C', dir, ...args].map(shellWord).join(' ');
  return `the row is queued, but its commit failed: ${r.stderr.trim()}\nthe caller must commit it in the memory repository:\n  ${command(['add', ...paths])} && ${command(commit)}`;
}

// What a topic body may name as the source of its lesson: a backlog task id, a pull request, a chain or drain
// run id, or a repository path. The hook is the compressed index and may carry none of these (the row validator
// refuses dates and PR numbers there); the body is the evidence, and a body that names no source leaves a later
// reader, or an Einstein run, with no way back to the run or task behind it.
const FRONT_MATTER_RE = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
export const SOURCE_RES = {
  'a task id': /\b[A-Z]{1,4}-[A-Z0-9]{12}\b/,
  'a pull request': /(?:^|[^\w&])#\d+\b|\b(?:PR|PRs|pull request)\s?#?\d+\b/i,
  'a run id': /\b(?:19|20)\d{2}-\d{2}-\d{2}-\d+\b/,
  'a repository path': /(?:^|[\s(`'"])(?:[\w.-]+\/)+[\w.-]+\.[A-Za-z0-9]{1,8}\b/,
};

/** The advisory warning for a topic body that names no source, or null when it names one. Never refuses. */
export function bodyCitationWarning(file, text) {
  const body = text.replace(FRONT_MATTER_RE, '');
  if (Object.values(SOURCE_RES).some(re => re.test(body))) return null;
  return `${file}: the topic body names no source; cite the task id, pull request, run id or repository path the lesson came from, in the body (never in the hook)`;
}

/**
 * Whether a published draft for `file` is staged rather than written live: its live body exists and the live index
 * links it (the operator approved that body), or an earlier edit is already staged (one body under review at a time).
 */
function stagesEdit(memoryDir, file, topicPath) {
  if (existsSync(join(memoryDir, STAGED_DIR, file))) return true;
  if (!existsSync(topicPath)) return false; // an index row with no body yet: publishing it live is the repair
  const indexPath = join(memoryDir, INDEX_FILE);
  return existsSync(indexPath) && indexedFiles(readFileSync(indexPath, 'utf8')).has(file);
}

/**
 * Upsert one pending row. Returns { ok, row, errors?, code }.
 * code: 0 ok · 1 row validation · 2 capture refusal or lock · 3 write.
 */
function addLockedInboxRow({ memoryDir = DEFAULT_MEMORY_DIR, section, file, name, hook, priority = 'normal', topicText, lockRetries = DEFAULT_RETRIES, lockDelayMs = DEFAULT_DELAY_MS } = {}) {
  const v = validateRow({ section, file, name, hook, priority, dir: topicText === undefined ? memoryDir : null });
  if (!v.ok) {
    const transient = typeof hook === 'string' && [DATE_RE, PR_RE, SHA_RE, CLOSED_RE].some(re => re.test(hook));
    return { ok: false, code: transient ? 2 : 1, errors: v.errors };
  }
  const topicPath = containedPath(memoryDir, file);
  const stagedRel = `${STAGED_DIR}/${file}`;
  if (topicText !== undefined) {
    for (const p of [topicPath, join(memoryDir, STAGED_DIR), join(memoryDir, stagedRel)]) {
      try {
        if (lstatSync(p).isSymbolicLink()) return { ok: false, code: 2, errors: [`topic destination may not be a symlink: ${p}`] };
      } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
  }
  const topic = validateTopic({ dir: memoryDir, file, text: topicText });
  if (!topic.ok) return { ok: false, code: 2, errors: topic.errors };
  const citation = bodyCitationWarning(file, topicText === undefined ? readFileSync(topicPath, 'utf8') : topicText);
  if (citation) topic.warnings.push(citation);

  const lock = acquireLock(memoryDir, { retries: lockRetries, delayMs: lockDelayMs });
  if (!lock.ok) return { ok: false, code: 2, errors: [lock.error] };
  try {
    const inboxPath = join(memoryDir, INBOX_FILE);
    const current = existsSync(inboxPath) ? readFileSync(inboxPath, 'utf8') : '';
    const parsed = validateInboxText(current, memoryDir);
    // A malformed inbox is refused, not silently rewritten: dangling rows and
    // garbage lines need a human (or /memory-consolidate) to look at them.
    const blocking = parsed.errors.filter((e) => !/duplicate pending row for/.test(e.message));
    if (blocking.length) {
      return { ok: false, code: 1, errors: blocking.map((e) => `${INBOX_FILE}:${e.line}: ${e.message}`) };
    }
    const bySection = new Map(SECTIONS.map((s) => [s, []]));
    for (const r of parsed.rows) {
      if (r.file === file) continue; // replaced below, wherever it sat
      bySection.get(r.section).push({ name: r.name, file: r.file, hook: r.hook, priority: r.priority });
    }
    bySection.get(section).push({ name, file, hook, priority });
    const next = renderInbox(bySection);
    // The folder becomes its own git repository before its first write (memory-init.mjs); one that
    // already is stays as it is. A failure refuses the add with the inbox and the topic untouched.
    const repo = ensureMemoryRepo(memoryDir);
    if (!repo.ok) return { ok: false, code: 3, errors: [repo.error] };
    // Read under the lock: only the swap changes the index, and it takes this lock too.
    const staged = topicText !== undefined && stagesEdit(memoryDir, file, topicPath);
    const dest = staged ? containedPath(memoryDir, stagedRel) : topicPath;
    let previousTopic, published = false;
    try {
      if (topicText !== undefined) {
        previousTopic = existsSync(dest) ? readFileSync(dest) : null;
        if (staged) mkdirSync(join(memoryDir, STAGED_DIR), { recursive: true });
        writeAtomic(dest, topicText);
        published = true;
      }
      writeAtomic(containedPath(memoryDir, INBOX_FILE), next);
    } catch (e) {
      const errors = [`write failed: ${e.message}`];
      if (published) {
        try {
          if (previousTopic === null) rmSync(dest);
          else writeAtomic(dest, previousTopic);
        } catch (rollback) { errors.push(`topic rollback failed: ${rollback.message}`); }
      }
      return { ok: false, code: 3, errors };
    }
    const uncommitted = commitQueued(memoryDir, file, staged ? stagedRel : file);
    const warnings = uncommitted ? [...(topic.warnings ?? []), uncommitted] : topic.warnings;
    return { ok: true, code: 0, row: v.row, inbox: inboxPath, warnings, repo, staged: staged ? dest : null };
  } finally {
    lock.release();
  }
}

/**
 * The refusal for a memory folder that is not there, before anything takes a lock in it. Claude Code creates the
 * folder when a session first runs in the project; Orbit never does, so a capture that resolves a folder nobody
 * uses must fail where the caller can see it, not publish into a store no session loads.
 */
function missingMemoryDirErrors(dir) {
  return [
    `memory dir does not exist: ${dir}`,
    'Orbit derives the memory folder from HOME (or CLAUDE_CONFIG_DIR) and the main checkout, and never creates it: '
      + 'Claude Code does, on its first session in the project. A session under another home, a fresh clone or a second '
      + 'device resolves a different folder; `orbit memory dir` prints the one this capture would use.',
  ];
}

// The gate serialises stale-lock recovery with publication, for both inbox writes and swaps.
export function addInboxRow(options = {}) {
  const dir = options.memoryDir ?? DEFAULT_MEMORY_DIR;
  const invalidPriority = priorityError(options.priority === undefined ? 'normal' : options.priority);
  if (invalidPriority) return { ok: false, code: 2, errors: [invalidPriority] };
  // Before the gate lock: acquiring it creates its parent (plugin/lib/state.mjs acquireStateLock), which is this folder.
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return { ok: false, code: 1, errors: missingMemoryDirErrors(dir) };
  try {
    for (const key of ['lockRetries', 'lockDelayMs']) {
      if (options[key] !== undefined && (!Number.isInteger(options[key]) || options[key] < 0 || options[key] > 60000)) throw new Error(`invalid ${key}`);
    }
    containedPath(dir, INBOX_FILE);
    containedPath(dir, LOCK_FILE);
    return withLock(join(dir, `${LOCK_FILE}.gate`), () => addLockedInboxRow({ ...options,
      topicText: options.topicFile === undefined ? undefined : readFileSync(options.topicFile, 'utf8'),
    }));
  } catch (e) { return { ok: false, code: 2, errors: [e.message] }; }
}

function parseArgs(argv) {
  const out = {};
  const allowed = new Set(['section', 'file', 'name', 'hook', 'priority', 'topic-file', 'memory-dir', 'lock-retries', 'lock-delay-ms']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._err = `unexpected argument: ${a}`; break; }
    const key = a.slice(2);
    if (!allowed.has(key)) { out._err = `unknown option: ${a}`; break; }
    const val = argv[i + 1];
    if (val === undefined || val.startsWith('--')) { out._err = `missing value for --${key}`; break; }
    out[key] = val;
    i++;
  }
  return out;
}

const USAGE = `usage: orbit memory inbox-add --section <${SECTIONS.join('|')}> --file <topic.md> --name "<short name>" --hook "<when to open it, <= 80 chars>" [--priority high|normal|low] [--topic-file <worktree draft>] [--memory-dir <dir>] [--lock-retries N] [--lock-delay-ms N]`;

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const missing = ['section', 'file', 'name', 'hook'].filter((k) => !(k in args));
  if (args._err || missing.length) {
    console.error(args._err ?? `missing: ${missing.map((m) => `--${m}`).join(' ')}`);
    console.error(USAGE);
    return 1;
  }
  const res = addInboxRow({
    memoryDir: args['memory-dir'] ?? DEFAULT_MEMORY_DIR,
    topicFile: args['topic-file'],
    section: args.section, file: args.file, name: args.name, hook: args.hook, priority: args.priority,
    lockRetries: args['lock-retries'] !== undefined ? Number(args['lock-retries']) : DEFAULT_RETRIES,
    lockDelayMs: args['lock-delay-ms'] !== undefined ? Number(args['lock-delay-ms']) : DEFAULT_DELAY_MS,
  });
  if (!res.ok) {
    for (const e of res.errors) console.error(`memory-inbox-add: ${e}`);
    if (res.code === 1) console.error(USAGE);
    return res.code;
  }
  for (const warning of res.warnings ?? []) console.error(`memory-inbox-add: warning: ${warning}`);
  if (res.repo?.created) console.log(describeRepo(res.repo, 'memory-inbox-add'));
  if (res.staged) console.log(`memory-inbox-add: the index links ${args.file}, so the edit is staged in ${res.staged}; the live body stays as approved until the swap installs it`);
  console.log(`memory-inbox-add: queued in ${res.inbox}\n${res.row}`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main());
}
