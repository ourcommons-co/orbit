// candidate.mjs: a research prototype for docs/research/project-memory-delivery.md (RS-MWYQGMYGSYXB). PROPOSED, not
// shipped: nothing in Orbit imports this file, and every name in it is a proposal the note's "Recommended contract"
// describes. It exists so fixture.test.mjs can run the smallest candidate against the current memory code.
//
// The candidate: a read-only resolver names the memory repository's approved revision (the operator's newest swap), an
// exporter copies the index and the topics it links, at that revision, into the task's worktree (.orbit/memory/, beside
// dispatch's .orbit/pack.md), and a bounded pointer tells the session where they are. It writes nothing in the memory
// folder and changes no writer.
//
// What "approved" means: since EN-MWYXU6GZ8B8U the writer stages an edit to an indexed lesson in _staged/ and the swap
// installs it, in its own commit, only for a placed row whose staged sha256 the proposal recorded. So the body at a
// swap commit is the one the operator approved: one the swap installed, or one already approved at the swap before.
// A body that changed since the previous approval without the swap committing it, for a lesson that approval already
// indexed, came from somewhere else (a store's history from before staging, or a direct write committed by hand): it
// is `unverified` and left out. An edit queued before a swap that kept the old row no longer produces one: the swap
// archived its staged body and the live body stayed.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { INBOX_FILE, parseRow, validateInboxText } from '../../../plugin/scripts/memory-row-validator.mjs';
import { isOwnRepo } from '../../../plugin/scripts/memory-init.mjs';

export const SNAPSHOT_DIR = '.orbit/memory';
export const MANIFEST_FILE = 'MANIFEST.json';
export const INDEX_FILE = 'MEMORY.md';
// An approval is a swap. Every swap (plugin/scripts/memory-swap.mjs, or its commands run by hand) adds the index it
// replaced and the inbox it drained under _archive/, in the commit that installs the new index. A commit that queues a row
// or a topic (memory-inbox-add.mjs) or holds a proposal (MEMORY.proposed.md, _archive/ARCHIVE.proposed.md) adds neither.
// The index path itself is not used: a swap whose proposed index equals the live one leaves MEMORY.md unchanged, and the
// first commit of a folder (memory-init.mjs, which an agent's first capture can trigger) holds an index nobody approved.
export const APPROVAL_PATHS = Object.freeze(['_archive/MEMORY.*.md']);
const STAGED_DIR = '_staged';
export const LIMITS = Object.freeze({ indexBytes: 25_000, topicBytes: 16_000, totalBytes: 256_000, pointerBytes: 700 });

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const GIT_VARS = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_PREFIX'];
const gitEnv = (env) => Object.fromEntries(Object.entries(env).filter(([name]) => !GIT_VARS.includes(name)));
/** git on the memory repository: stdout as a Buffer, or null when the command fails. Reads only. */
function git(dir, args, env) {
  try { return execFileSync('git', ['-C', dir, ...args], { env: gitEnv(env), stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 8 << 20 }); }
  catch { return null; }
}

/**
 * The memory repository's approved revision. { state, revision?, dirty? }, state one of:
 *   missing      the folder does not exist (Claude Code has not created it, another home, a fresh clone)
 *   unversioned  the folder is not its own git repository yet (orbit memory init makes it one)
 *   unapproved   the repository holds no swap yet (an index committed by its first commit is not one), or no index
 *   approved     `revision` is the newest commit that adds a file on APPROVAL_PATHS; `dirty` says the live index
 *                differs from that commit's, by an uncommitted edit or a later commit made by hand
 */
export function approvedRevision({ memoryDir, env = process.env }) {
  if (!existsSync(memoryDir)) return { state: 'missing' };
  if (!isOwnRepo(memoryDir, env)) return { state: 'unversioned' };
  const revision = git(memoryDir, ['log', '-1', '--diff-filter=A', '--format=%H', '--', ...APPROVAL_PATHS], env)?.toString().trim();
  if (!revision || git(memoryDir, ['cat-file', '-e', `${revision}:${INDEX_FILE}`], env) === null) return { state: 'unapproved' };
  const dirty = git(memoryDir, ['diff', '--quiet', revision, '--', INDEX_FILE], env) === null;
  return { state: 'approved', revision, dirty };
}

/**
 * The lessons whose body at `revision` the operator did not approve: indexed at the approval before it, changed since
 * then, and not committed by the swap at `revision` itself.
 */
function unapprovedBodies(memoryDir, revision, env) {
  const previous = git(memoryDir, ['log', '-2', '--diff-filter=A', '--format=%H', '--', ...APPROVAL_PATHS], env)?.toString().trim().split('\n')[1];
  if (!previous) return new Set();
  const indexed = (git(memoryDir, ['show', `${previous}:${INDEX_FILE}`], env)?.toString('utf8') ?? '').split('\n').map(parseRow).filter(Boolean).map((r) => r.file);
  const swapped = new Set(git(memoryDir, ['show', '--no-renames', '--name-only', '--format=', revision], env)?.toString().split('\n').filter(Boolean) ?? []);
  const blob = (rev, file) => git(memoryDir, ['rev-parse', '--verify', '-q', `${rev}:${file}`], env)?.toString().trim() ?? null;
  return new Set(indexed.filter((file) => topicName(file) && !swapped.has(file) && blob(previous, file) !== blob(revision, file)));
}

/** Keep the copy out of git status, as dispatch does for the pack (lib/pack-delivery.mjs): a local exclude, no project file. */
function excludeFromStatus(worktree, env) {
  const run = (...args) => spawnSync('git', ['-C', worktree, ...args], { env: gitEnv(env), encoding: 'utf8' });
  if (run('check-ignore', '-q', `${SNAPSHOT_DIR}/${INDEX_FILE}`).status !== 1) return;   // ignored already, or not a repository
  const exclude = run('rev-parse', '--path-format=absolute', '--git-path', 'info/exclude').stdout.trim();
  mkdirSync(dirname(exclude), { recursive: true });
  appendFileSync(exclude, `\n${SNAPSHOT_DIR}/\n`);
}

const topicName = (file) => /^[A-Za-z0-9][A-Za-z0-9._-]*\.md$/.test(file) && file !== INDEX_FILE && file !== INBOX_FILE;

/**
 * Copy the approved index and the topics it links into <worktree>/.orbit/memory/, with a manifest. Returns
 * { state: 'delivered', manifest } or { state } with the resolver's state, 'empty' (an index with no rows) or
 * 'oversize' (an index over the loader's cap): in each of those nothing is written and an older snapshot is removed,
 * so a session never reads a copy nobody can name the revision of.
 */
export function exportApproved({ memoryDir, worktree, env = process.env, limits = LIMITS, now = new Date() }) {
  const target = join(worktree, SNAPSHOT_DIR);
  const none = (state) => { rmSync(target, { recursive: true, force: true }); return { state }; };
  const approved = approvedRevision({ memoryDir, env });
  if (approved.state !== 'approved') return none(approved.state);
  const { revision } = approved;
  const index = git(memoryDir, ['show', `${revision}:${INDEX_FILE}`], env);
  if (index === null) return none('unapproved');
  if (index.length > limits.indexBytes) return none('oversize');
  const rows = index.toString('utf8').split('\n').map(parseRow).filter(Boolean);
  if (!rows.length) return none('empty');

  const staged = `${target}.staged-${process.pid}`;
  rmSync(staged, { recursive: true, force: true });
  mkdirSync(staged, { recursive: true });
  writeFileSync(join(staged, INDEX_FILE), index);
  const topics = [];
  const unapproved = unapprovedBodies(memoryDir, revision, env);
  let total = index.length, changed = 0;
  for (const row of rows) {
    const entry = { file: row.file, name: row.name };
    const size = topicName(row.file) ? Number(git(memoryDir, ['cat-file', '-s', `${revision}:${row.file}`], env)?.toString().trim() ?? NaN) : NaN;
    if (!topicName(row.file)) entry.state = 'refused';              // a row may not point outside the folder
    else if (!Number.isFinite(size)) entry.state = 'missing';      // indexed, but not committed at the approval
    // Its body changed since the last approval, and this swap did not install it: nobody approved those bytes.
    else if (unapproved.has(row.file)) entry.state = 'unverified';
    else if (size > limits.topicBytes) entry.state = 'oversize';
    else if (total + size > limits.totalBytes) entry.state = 'over-budget';
    else {
      const body = git(memoryDir, ['show', `${revision}:${row.file}`], env);
      writeFileSync(join(staged, row.file), body);
      total += body.length;
      Object.assign(entry, { state: 'ok', bytes: body.length, sha256: sha256(body) });
      // A pending edit: staged for the next swap, or (a direct write) the live file no longer has the approved bytes.
      // Counted, never delivered.
      let live = null;
      try { live = readFileSync(join(memoryDir, row.file)); } catch { /* removed since the approval */ }
      if (existsSync(join(memoryDir, STAGED_DIR, row.file)) || live === null || !live.equals(body)) changed += 1;
    }
    topics.push(entry);
  }
  let pending = 0;
  try { pending = validateInboxText(readFileSync(join(memoryDir, INBOX_FILE), 'utf8'), null).rows.length; } catch { /* no inbox */ }
  const manifest = { v: 1, revision, exported_at: now.toISOString(), index_sha256: sha256(index), bytes: total,
    live_index_differs: approved.dirty, pending_rows: pending, topics_changed_since_approval: changed, topics };
  writeFileSync(join(staged, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);
  rmSync(target, { recursive: true, force: true });
  renameSync(staged, target);
  excludeFromStatus(worktree, env);
  return { state: 'delivered', manifest };
}

/** Whether the worktree's snapshot is still the approved revision: absent, corrupt, stale or current. */
export function snapshotState({ memoryDir, worktree, env = process.env }) {
  const dir = join(worktree, SNAPSHOT_DIR);
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8')); }
  catch (e) { return e.code === 'ENOENT' ? 'absent' : 'corrupt'; }
  try {
    if (sha256(readFileSync(join(dir, INDEX_FILE))) !== manifest.index_sha256) return 'corrupt';
    for (const t of manifest.topics) if (t.state === 'ok' && sha256(readFileSync(join(dir, t.file))) !== t.sha256) return 'corrupt';
  } catch { return 'corrupt'; }
  const approved = approvedRevision({ memoryDir, env });
  return approved.state === 'approved' && approved.revision === manifest.revision ? 'current' : 'stale';
}

/** The bounded section a brief, a session-start hook or a prepended turn carries. '' when nothing was delivered. */
export function memoryPointer(result, limits = LIMITS) {
  if (result?.state !== 'delivered') return '';
  const m = result.manifest;
  const left = m.topics.filter((t) => t.state !== 'ok').length;
  const text = ['## Project memory',
    `This project's curated lessons, as of the operator's last approval of the index (memory revision ${m.revision.slice(0, 12)}), are in \`${SNAPSHOT_DIR}/\` in this worktree. ` +
    `Read \`${SNAPSHOT_DIR}/${INDEX_FILE}\`: one row per lesson, each saying when to open its file. Open the ones that fit this task before you start.` +
    (m.pending_rows || m.topics_changed_since_approval ? ` ${m.pending_rows} row(s) and ${m.topics_changed_since_approval} edited lesson(s) await approval and are not here.` : '') +
    (left ? ` ${left} indexed lesson(s) could not be copied: \`${SNAPSHOT_DIR}/${MANIFEST_FILE}\` says which and why.` : '') +
    ' The copy is read-only: capture a new lesson with `orbit memory inbox-add`.'].join('\n');
  if (Buffer.byteLength(text) > limits.pointerBytes) throw new Error(`memory pointer is ${Buffer.byteLength(text)} bytes, over ${limits.pointerBytes}`);
  return text;
}

/**
 * The brief with the pointer in it exactly once, at its start. Dispatch can be handed a brief that already holds one:
 * a bounded recovery relaunches from the saved brief.md (completeWorker in ops/dispatch_headless.mjs). An older
 * section is dropped first, so a relaunch never carries two, and never keeps one for a copy that was not exported.
 */
export function withMemoryPointer(brief, pointer) {
  const bare = brief.replace(/(^|\n)## Project memory\n[^\n]*\n*/, '$1');
  return pointer ? `${pointer}\n\n${bare}` : bare;
}

/** What a custom brief cannot carry, so a managed instruction block or a hook must: where the copy is, if there is one. */
export const GENERIC_POINTER = `If \`${SNAPSHOT_DIR}/${INDEX_FILE}\` exists in your worktree, it is this project's approved lessons: read it before you start and open the rows that fit your task.`;
