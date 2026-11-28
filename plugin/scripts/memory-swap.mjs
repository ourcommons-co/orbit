#!/usr/bin/env node
// memory-swap.mjs: swaps a reviewed /memory-consolidate proposal into the Claude
// auto-memory folder. It replaces running the swap command
// text written in MEMORY.proposed.summary.md: from the summary it reads ONLY the
// inbox snapshot SHA-256 and the date, by strict regex, and never executes or
// passes any of its text to a shell. Every git and lint call is an argument array.
//
// Order (the plugin's commands/memory-consolidate.md step 6, pinned by SWAP_STEPS):
//   check the inbox hash, archive the index, archive the drained inbox, install
//   the proposal and its archive list, empty the inbox, git add the six named
//   paths (never -A), git commit.
//
// Staged edits. memory-inbox-add.mjs stages an edit to an indexed topic as _staged/<file> instead of replacing the
// approved body. /memory-consolidate reads each staged body and writes MEMORY.proposed.dispositions.json: every
// inbox row's disposition (placed, archived, dropped) and the sha256 of the staged body it read. The swap parses that
// list strictly, rechecks every staged hash under the inbox lock with the inbox hash, and moves topic files inside
// the same steps: check-inbox-hash also checks the staged hashes; archive-index also copies each live body a placed
// staged body replaces to _archive/<topic>.<date>.topic.md; archive-drained-inbox also moves the staged body of an
// archived or dropped row to _archive/<topic>.<date>.staged.md; install-proposal first moves each placed staged body
// over its live file. The commit names those paths with the six. A staged body with no disposition, one the proposal
// did not read or one changed since is refused with nothing changed. With nothing staged the swap is as before.
//
// It changes nothing and exits non-zero when no proposal is waiting, the summary
// does not parse, the inbox hash differs from the snapshot, a staged body has no
// matching disposition or hash, the proposal fails
// memory-index-lint --strict --index-only, an archive target already exists, the
// folder is not its own git work tree, there is no terminal to read the operator's typed
// confirmation from (an agent's Bash tool), or the confirmation is not "swap"
// ("swap live" while a project run, program lane or dispatched agent is live).
// The confirmation is read from /dev/tty, never from stdin, so piped text cannot
// confirm. The swap is the operator's alone: run by hand or from Ops MEMORY's swap.
//
// Usage:
//   orbit memory swap [--dir <memory folder>]
// Exit codes: 0 swapped · 1 refused, nothing changed · 2 usage error ·
// 3 a step failed after files began to move (the old index, and every live topic body
// a staged one replaced, stay in _archive/; the error names each topic file moved).
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync, constants, copyFileSync, existsSync, linkSync, lstatSync, openSync, readFileSync, readdirSync,
  readSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DISPOSITIONS_FILE, INBOX_FILE, STAGED_DIR, indexedFiles, validateInboxText } from './memory-row-validator.mjs';
import { mainCheckout, memoryDir } from '../lib/claude-paths.mjs';
import { collect } from '../../ops/agent_holds.mjs';
import { holdBinds } from '../../ops/backlog_view.mjs';
import { batchRunsDir, readBatchRuns } from '../../ops/batch_claims.mjs';
import { runIsLive } from '../../chain/run.mjs';

import { acquireStateLock, writeAtomic } from '../lib/state.mjs';
import { containedPath } from '../lib/paths.mjs';

export const PROPOSAL_FILES = Object.freeze(['MEMORY.proposed.md', '_archive/ARCHIVE.proposed.md', 'MEMORY.proposed.summary.md']);
export const SUMMARY_FILE = 'MEMORY.proposed.summary.md';
export { DISPOSITIONS_FILE, STAGED_DIR };
export const DISPOSITIONS = Object.freeze(['placed', 'archived', 'dropped']);
export const INBOX_CHANGED = 'inbox changed since the proposal; re-run /memory-consolidate';
export const NO_TERMINAL = 'no terminal to read a typed confirmation from (stdin is not a terminal or /dev/tty cannot be opened). '
  + 'The swap is the operator\'s alone: run it by hand from a terminal, or from Ops MEMORY\'s swap. Nothing changed.';
export const NOT_CONFIRMED = 'not confirmed; nothing changed';
export const CONFIRM_WORD = 'swap';
export const LIVE_CONFIRM_WORD = 'swap live';
export const EXIT = Object.freeze({ SWAPPED: 0, REFUSED: 1, USAGE: 2, PARTIAL: 3 });
// The documented order. performSwap runs exactly these, in this order.
export const SWAP_STEPS = Object.freeze([
  'check-inbox-hash',
  'archive-index',
  'archive-drained-inbox',
  'install-proposal',
  'install-archive-list',
  'empty-inbox',
  'git-add',
  'git-commit',
]);

const LINT_SCRIPT = fileURLToPath(new URL('./memory-index-lint.mjs', import.meta.url));
const LOCK_FILE = 'MEMORY.inbox.lock'; // the lock memory-inbox-add.mjs takes to write the inbox
const SHA_LINE_PREFIX = 'test "$(cat MEMORY.inbox.md 2>/dev/null | shasum -a 256 | cut -d\' \' -f1)" = "';
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SHA_LINE_RE = new RegExp(`^[ \\t]*${escapeRe(SHA_LINE_PREFIX)}([0-9a-f]{64})"`, 'gm');
const DATE_LINE_RE = /^[ \t]*cp MEMORY\.md _archive\/MEMORY\.(\d{4}-\d{2}-\d{2})\.md[ \t]*\r?$/gm;

/** A refusal: the swap stops and nothing has changed. */
export class SwapRefusal extends Error {}

function isCalendarDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/**
 * Read the inbox snapshot SHA-256 and the date from the summary's swap block.
 * Each must appear on exactly one line of the mandated shape. Returns { sha, date }.
 */
export function parseSummary(text) {
  if (typeof text !== 'string') throw new SwapRefusal('summary is not text');
  const shas = [...text.matchAll(SHA_LINE_RE)].map((m) => m[1]);
  const dates = [...text.matchAll(DATE_LINE_RE)].map((m) => m[1]);
  if (shas.length !== 1) throw new SwapRefusal(`summary must hold exactly one inbox snapshot line (test "$(cat MEMORY.inbox.md ...)" = "<sha256>"); found ${shas.length}`);
  if (dates.length !== 1) throw new SwapRefusal(`summary must hold exactly one "cp MEMORY.md _archive/MEMORY.<YYYY-MM-DD>.md" line; found ${dates.length}`);
  if (!isCalendarDate(dates[0])) throw new SwapRefusal(`summary date is not a calendar date: ${dates[0]}`);
  return { sha: shas[0], date: dates[0] };
}

const HEX64 = /^[0-9a-f]{64}$/;
const TOPIC_FILE = /^[^\s()/\\\x00-\x1f\x7f]+\.md$/;
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/**
 * Parse the disposition list strictly: a JSON object with exactly `inbox_sha256` (64 lowercase hex) and `rows`, an
 * array of { file, disposition, staged_sha256? } with no other keys, `file` a topic basename listed once,
 * `disposition` one of DISPOSITIONS. Returns { inboxSha, rows: Map(file -> { disposition, sha }) }.
 */
export function parseDispositions(text) {
  let doc;
  try { doc = JSON.parse(text); } catch (e) { throw new SwapRefusal(`not JSON: ${e.message}`); }
  const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!plain(doc)) throw new SwapRefusal('must be a JSON object');
  const keys = Object.keys(doc).sort();
  if (keys.join() !== 'inbox_sha256,rows') throw new SwapRefusal(`must hold exactly "inbox_sha256" and "rows"; found ${JSON.stringify(keys)}`);
  if (typeof doc.inbox_sha256 !== 'string' || !HEX64.test(doc.inbox_sha256)) throw new SwapRefusal('"inbox_sha256" must be 64 lowercase hex digits');
  if (!Array.isArray(doc.rows)) throw new SwapRefusal('"rows" must be an array');
  const rows = new Map();
  doc.rows.forEach((row, i) => {
    const at = `rows[${i}]`;
    if (!plain(row)) throw new SwapRefusal(`${at} must be an object`);
    const extra = Object.keys(row).filter((k) => !['file', 'disposition', 'staged_sha256'].includes(k));
    if (extra.length) throw new SwapRefusal(`${at} has unknown keys ${JSON.stringify(extra)}`);
    const { file, disposition, staged_sha256: sha } = row;
    if (typeof file !== 'string' || !TOPIC_FILE.test(file) || /^MEMORY(\.|$)/i.test(file)) throw new SwapRefusal(`${at}.file must be a topic basename ending in .md; got ${JSON.stringify(file)}`);
    if (!DISPOSITIONS.includes(disposition)) throw new SwapRefusal(`${at}.disposition must be one of ${DISPOSITIONS.join(', ')}; got ${JSON.stringify(disposition)}`);
    if (sha !== undefined && (typeof sha !== 'string' || !HEX64.test(sha))) throw new SwapRefusal(`${at}.staged_sha256 must be 64 lowercase hex digits`);
    if (rows.has(file)) throw new SwapRefusal(`${file} is listed twice`);
    rows.set(file, { disposition, sha: sha ?? null });
  });
  return { inboxSha: doc.inbox_sha256, rows };
}

/** Where a live topic body replaced by a placed staged body is kept. */
export const replacedBodyPath = (file, date) => `_archive/${file.replace(/\.md$/, '')}.${date}.topic.md`;
/** Where the staged body of an archived or dropped row is kept. */
export const unplacedBodyPath = (file, date) => `_archive/${file.replace(/\.md$/, '')}.${date}.staged.md`;

/** The staged bodies waiting in STAGED_DIR/, by basename. Anything there that is not a regular .md file is refused. */
export function stagedBodies(dir) {
  const d = join(dir, STAGED_DIR);
  let st;
  try { st = lstatSync(d); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  if (!st.isDirectory()) throw new SwapRefusal(`${STAGED_DIR} is not a folder`);
  const out = [];
  for (const ent of readdirSync(d, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue; // a temporary folder of an interrupted atomic write
    if (!ent.isFile() || !TOPIC_FILE.test(ent.name)) throw new SwapRefusal(`${STAGED_DIR}/${ent.name} is not a staged topic body (a regular .md file); move it out before the swap`);
    out.push(ent.name);
  }
  return out.sort();
}

/**
 * The topic moves of this swap, from the staged bodies and the disposition list; throws SwapRefusal when the two do
 * not agree. Each entry: { file, disposition, sha, staged, install?, replaced?, archive? } (paths relative to dir).
 */
function stagedPlan({ dir, sha, date }) {
  const staged = stagedBodies(dir);
  const listPath = join(dir, DISPOSITIONS_FILE);
  if (!existsSync(listPath)) {
    if (staged.length) throw new SwapRefusal(`a staged body has no disposition: ${staged.map((f) => `${STAGED_DIR}/${f}`).join(', ')} wait(s) and the proposal has no ${DISPOSITIONS_FILE}; re-run /memory-consolidate`);
    return { topics: [], listText: null };
  }
  const listText = readFileSync(listPath, 'utf8');
  let list;
  try { list = parseDispositions(listText); } catch (e) { throw new SwapRefusal(`${DISPOSITIONS_FILE}: ${e.message}`); }
  if (list.inboxSha !== sha) throw new SwapRefusal(`${DISPOSITIONS_FILE} was written for inbox ${list.inboxSha}, not the summary's snapshot ${sha}; re-run /memory-consolidate`);
  const inboxPath = join(dir, INBOX_FILE);
  const queued = new Set(validateInboxText(existsSync(inboxPath) ? readFileSync(inboxPath, 'utf8') : '', null).rows.map((r) => r.file));
  const unlisted = [...queued].filter((f) => !list.rows.has(f));
  if (unlisted.length) throw new SwapRefusal(`${DISPOSITIONS_FILE} has no disposition for inbox row(s): ${unlisted.join(', ')}; re-run /memory-consolidate`);
  const stray = [...list.rows.keys()].filter((f) => !queued.has(f));
  if (stray.length) throw new SwapRefusal(`${DISPOSITIONS_FILE} lists file(s) the inbox does not queue: ${stray.join(', ')}; re-run /memory-consolidate`);
  const orphaned = staged.filter((f) => !list.rows.has(f));
  if (orphaned.length) throw new SwapRefusal(`a staged body has no disposition: ${orphaned.map((f) => `${STAGED_DIR}/${f}`).join(', ')}; re-run /memory-consolidate`);
  const proposed = indexedFiles(readFileSync(join(dir, 'MEMORY.proposed.md'), 'utf8'));
  const topics = [];
  for (const [file, row] of list.rows) {
    const rel = `${STAGED_DIR}/${file}`;
    if (!staged.includes(file)) {
      if (row.sha) throw new SwapRefusal(`${DISPOSITIONS_FILE} records a staged body for ${file}, but ${rel} is not there; re-run /memory-consolidate`);
      continue;
    }
    if (!row.sha) throw new SwapRefusal(`the proposal did not read the staged body ${rel} (no staged_sha256 for ${file}); re-run /memory-consolidate`);
    const actual = sha256(readFileSync(join(dir, rel)));
    if (actual !== row.sha) throw new SwapRefusal(`${rel} changed since the proposal (sha256 ${actual}; the proposal read ${row.sha}); re-run /memory-consolidate`);
    const t = { file, disposition: row.disposition, sha: row.sha, staged: rel };
    if (row.disposition === 'placed') {
      if (!proposed.has(file)) throw new SwapRefusal(`${file} is placed in ${DISPOSITIONS_FILE}, but MEMORY.proposed.md does not link it`);
      t.install = file;
      if (existsSync(join(dir, file))) t.replaced = replacedBodyPath(file, date);
    } else {
      t.archive = unplacedBodyPath(file, date);
    }
    topics.push(t);
  }
  return { topics, listText };
}

/** sha256 of the inbox bytes; a missing inbox hashes as empty input, as `cat ... 2>/dev/null | shasum` does. */
export function inboxHash(dir) {
  const p = join(dir, INBOX_FILE);
  return createHash('sha256').update(existsSync(p) ? readFileSync(p) : Buffer.alloc(0)).digest('hex');
}

/** The six paths the commit names, relative to the memory folder. */
export function commitPaths(date) {
  return [
    'MEMORY.md', INBOX_FILE, SUMMARY_FILE,
    `_archive/MEMORY.${date}.md`, `_archive/MEMORY.inbox.${date}.drained.md`, `_archive/ARCHIVE.${date}.md`,
  ];
}

export function commitMessage(date) {
  return `memory-consolidate: swap in ${date} proposal`;
}

// Git must act on the memory folder's own repository, even when called from a git hook.
function gitEnv(env) {
  const out = { ...env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_PREFIX']) delete out[k];
  return out;
}

function git(dir, args, env) {
  return execFileSync('git', ['-C', dir, ...args], { env: gitEnv(env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Read the same run and agent facts as BACKLOG, scoped to this project's checkouts. */
function liveWork(env) {
  const main = mainCheckout(env.ORBIT_MAIN || env.CHAIN_REPO_ROOT || process.cwd());
  const { runs, errors } = readBatchRuns(batchRunsDir(main, env), { root: main });
  if (Object.keys(errors).length) throw new SwapRefusal(`cannot verify a quiet point: ${Object.entries(errors).map(([id, why]) => `${id}: ${why}`).join('; ')}`);
  const live = [];
  for (const r of runs) {
    if (!runIsLive(r.entries, { run: r.run, runId: r.runId, programEntries: r.programEntries, sessions: env.OPS_CLAUDE_SESSIONS })) continue;
    const lane = r.programEntries.findLast(e => e.run_id === r.runId && ['run-started', 'run-starting'].includes(e.event));
    live.push(r.run.program ? `program ${r.run.program} lane ${lane?.stage ?? '?'}/${lane?.lane ?? '?'} (run ${r.runId})` : `run ${r.runId}`);
  }
  const worktrees = git(main, ['worktree', 'list', '--porcelain'], env).split('\n').filter(s => s.startsWith('worktree ')).map(s => s.slice(9));
  // Include main in HOLD resolution too; run/program facts above already supply chain grouping.
  const { agents, holds } = collect({ worktrees, main: '', env });
  const canonical = p => { try { return realpathSync(p); } catch { return resolve(p); } };
  const roots = worktrees.map(canonical);
  for (const a of agents.values()) {
    const cwd = a.cwd && canonical(a.cwd);
    const here = cwd && roots.some(p => cwd === p || cwd.startsWith(`${p}/`));
    if (here || [...holds.values()].some(h => h.key === a.key && holdBinds(h.how, a.status))) live.push(`agent ${a.key}${a.name ? ` (${a.name})` : ''}`);
  }
  return live;
}

function liveRefusal(live) {
  return `waiting for a quiet point; live: ${live.join('; ')}. Type ${LIVE_CONFIRM_WORD} at the terminal to override; later agents may load different memory.`;
}

/** The strict index-only lint of the proposal; returns { status, output }. */
export function runLint(file, env = process.env) {
  const r = spawnSync(process.execPath, [LINT_SCRIPT, '--file', file, '--strict', '--index-only'], { env, encoding: 'utf8' });
  if (r.error) return { status: 1, output: `cannot run memory-index-lint: ${r.error.message}` };
  return { status: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
}

/**
 * Check everything without changing anything. Returns { ok: true, plan } or
 * { ok: false, reason, message }; reasons in check order: no-proposal, summary,
 * inbox-changed, staged, lint, archive-exists, not-git.
 */
export function preflight({ dir, env = process.env, lint = runLint }) {
  const refuse = (reason, message) => ({ ok: false, reason, message });
  try { for (const f of [...PROPOSAL_FILES, 'MEMORY.md', INBOX_FILE, '_archive', LOCK_FILE, STAGED_DIR, DISPOSITIONS_FILE]) containedPath(dir, f); }
  catch (e) { return refuse('unsafe-path', e.message); }
  const missing = PROPOSAL_FILES.filter((f) => !existsSync(join(dir, f)));
  if (missing.length) return refuse('no-proposal', `no proposal waiting in ${dir} (missing ${missing.join(', ')}); run /memory-consolidate first`);
  if (!existsSync(join(dir, 'MEMORY.md'))) return refuse('no-proposal', `no live index to archive: ${join(dir, 'MEMORY.md')}`);

  let parsed;
  try { parsed = parseSummary(readFileSync(join(dir, SUMMARY_FILE), 'utf8')); }
  catch (e) { return refuse('summary', `${SUMMARY_FILE}: ${e.message}`); }
  const { sha, date } = parsed;

  if (inboxHash(dir) !== sha) return refuse('inbox-changed', INBOX_CHANGED);

  let staged;
  try { staged = stagedPlan({ dir, sha, date }); }
  catch (e) { if (e instanceof SwapRefusal) return refuse('staged', e.message); throw e; }
  const { topics, listText } = staged;

  const l = lint(join(dir, 'MEMORY.proposed.md'), env);
  if (l.status !== 0) return refuse('lint', `MEMORY.proposed.md fails memory-index-lint --strict --index-only:\n${l.output}`);

  const archives = [`_archive/MEMORY.${date}.md`, `_archive/MEMORY.inbox.${date}.drained.md`, `_archive/ARCHIVE.${date}.md`,
    ...topics.flatMap((t) => [t.replaced, t.archive].filter(Boolean))];
  const taken = archives.filter((f) => existsSync(join(dir, f)));
  if (taken.length) return refuse('archive-exists', `archive target already exists, never overwritten: ${taken.join(', ')}`);

  const top = spawnSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { env: gitEnv(env), encoding: 'utf8' });
  if (top.status !== 0 || top.stdout.trim() !== realpathSync(dir)) {
    return refuse('not-git', `${dir} is not a git work tree of its own; the memory folder must be its own repository (orbit memory init makes it one)`);
  }
  // A staged body is committed as removed only when git tracks it (a capture whose own commit failed left it untracked).
  const tracked = (rel) => spawnSync('git', ['-C', dir, 'ls-files', '--error-unmatch', '--', rel], { env: gitEnv(env), encoding: 'utf8' }).status === 0;
  const topicPaths = topics.flatMap((t) => [tracked(t.staged) ? t.staged : null, t.install, t.replaced, t.archive].filter(Boolean));
  const proposalHash = createHash('sha256').update(JSON.stringify([...[...PROPOSAL_FILES, 'MEMORY.md'].map(f => readFileSync(join(dir, f), 'utf8')), listText, topics])).digest('hex');
  return { ok: true, plan: { dir, sha, date, proposalHash, topics, commitPaths: [...commitPaths(date), ...topicPaths], message: commitMessage(date) } };
}

/** The lines shown before the confirmation prompt. */
export function describePlan(plan) {
  const d = plan.date;
  return [
    `memory-swap: swap in the ${d} proposal in ${plan.dir}`,
    `  inbox snapshot  ${plan.sha}`,
    `  archive         MEMORY.md -> _archive/MEMORY.${d}.md`,
    `                  ${INBOX_FILE} -> _archive/MEMORY.inbox.${d}.drained.md`,
    `  install         MEMORY.proposed.md -> MEMORY.md`,
    `                  _archive/ARCHIVE.proposed.md -> _archive/ARCHIVE.${d}.md`,
    ...(plan.topics ?? []).flatMap((t) => t.install
      ? [`  install topic   ${t.staged} -> ${t.install} (sha256 ${t.sha})`, ...(t.replaced ? [`                  old body ${t.install} -> ${t.replaced}`] : [])]
      : [`  archive topic   ${t.staged} -> ${t.archive} (${t.disposition}; the live ${t.file} stays)`]),
    `  empty           ${INBOX_FILE} (zero bytes)`,
    `  commit          ${plan.commitPaths.join(' ')}`,
    `                  "${plan.message}"`,
  ];
}

function readTtyLine(fd) {
  const one = Buffer.alloc(1);
  const bytes = [];
  for (;;) {
    let n;
    try { n = readSync(fd, one, 0, 1, null); }
    catch (e) {
      if (e.code === 'EAGAIN') { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); continue; }
      throw e;
    }
    if (n === 0 || one[0] === 0x0a) break;
    bytes.push(one[0]);
  }
  return Buffer.from(bytes).toString('utf8').replace(/\r$/, '');
}

/**
 * The CLI's confirmation: refuses (throws SwapRefusal) unless stdin is a terminal
 * and the controlling terminal opens; then shows the plan and reads one line from
 * the terminal, never stdin. Resolves true for "swap" at a quiet point, or the
 * exact live override string while work is live.
 */
export function terminalConfirm({ out = (s) => process.stdout.write(`${s}\n`), stdinIsTTY = process.stdin.isTTY === true, ttyPath = '/dev/tty' } = {}) {
  return async (plan) => {
    if (!stdinIsTTY) throw new SwapRefusal(NO_TERMINAL);
    let fd;
    try { fd = openSync(ttyPath, 'r'); } catch { throw new SwapRefusal(NO_TERMINAL); }
    try {
      for (const line of describePlan(plan)) out(line);
      const live = plan.live?.length > 0;
      const word = live ? LIVE_CONFIRM_WORD : CONFIRM_WORD;
      out(`Type ${word} and press enter to confirm; anything else cancels:`);
      const answer = readTtyLine(fd);
      return live ? (answer === word ? answer : false) : answer === word;
    } finally {
      closeSync(fd);
    }
  };
}

function pidIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code !== 'ESRCH'; }
}

// Hold memory-inbox-add's own lock from the hash re-check until the swap ends, so
// no row lands between the check and the drain. Published like memory-inbox-add
// (temp file hard-linked into place) so a reader never sees a partial file.
function acquireSwapFileLock(dir, { retries = 20, delayMs = 50 } = {}) {
  const lockPath = join(dir, LOCK_FILE);
  const staged = join(dir, `.${LOCK_FILE}.swap.${process.pid}.${Date.now()}`);
  writeFileSync(staged, JSON.stringify({ pid: process.pid, host: hostname(), at: new Date().toISOString(), by: 'memory-swap' }), { flag: 'wx', mode: 0o600 });
  try {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        linkSync(staged, lockPath);
        return () => rmSync(lockPath, { force: true });
      } catch (e) {
        if (e.code !== 'EEXIST') throw new SwapRefusal(`cannot take the inbox lock ${lockPath}: ${e.message}`);
      }
      let holder = null;
      try { holder = JSON.parse(readFileSync(lockPath, 'utf8')); } catch { holder = null; }
      if (!holder || !pidIsAlive(holder.pid)) {
        throw new SwapRefusal(`stale inbox lock ${lockPath} (holder ${holder ? `pid ${holder.pid}` : 'unreadable'} is not running); remove it if no memory-inbox-add is running, then retry`);
      }
      if (attempt < retries) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);
    }
    throw new SwapRefusal(`inbox lock ${lockPath} is held by a running memory-inbox-add; retry in a moment`);
  } finally {
    rmSync(staged, { force: true });
  }
}

function acquireSwapLock(dir, options) {
  const releaseGate = acquireStateLock(join(dir, `${LOCK_FILE}.gate`));
  try {
    const releaseFile = acquireSwapFileLock(dir, options);
    return () => { try { releaseFile(); } finally { releaseGate(); } };
  } catch (e) { releaseGate(); throw e; }
}

function performSwap(plan, { out, err, env, lint, lock, allowLive }) {
  const { dir, date } = plan;
  const p = (f) => join(dir, f);
  let release = null;
  const topics = plan.topics ?? [];
  const moved = []; // every topic file this swap has written, for a partial failure's report
  const actions = {
    'check-inbox-hash': () => {
      const live = liveWork(env);
      if (live.length && !allowLive) throw new SwapRefusal(liveRefusal(live));
      release = acquireSwapLock(dir, lock);
      const again = preflight({ dir, env, lint });
      if (!again.ok) throw new SwapRefusal(again.message);
      if (again.plan.sha !== plan.sha || again.plan.date !== plan.date || again.plan.proposalHash !== plan.proposalHash) throw new SwapRefusal('the proposal changed after the confirmation; review it again');
    },
    'archive-index': () => {
      copyFileSync(p('MEMORY.md'), p(`_archive/MEMORY.${date}.md`), constants.COPYFILE_EXCL);
      // Every live body a placed staged body will replace is kept first, so the old state can be put back by hand.
      for (const t of topics.filter((x) => x.replaced)) {
        copyFileSync(p(t.install), p(t.replaced), constants.COPYFILE_EXCL);
        moved.push(`${t.install} copied to ${t.replaced}`);
      }
    },
    'archive-drained-inbox': () => {
      const drained = p(`_archive/MEMORY.inbox.${date}.drained.md`);
      if (existsSync(p(INBOX_FILE))) copyFileSync(p(INBOX_FILE), drained, constants.COPYFILE_EXCL);
      else writeFileSync(drained, '', { flag: 'wx' });
      for (const t of topics.filter((x) => x.archive)) {
        renameSync(p(t.staged), p(t.archive));
        moved.push(`${t.staged} -> ${t.archive}`);
      }
    },
    'install-proposal': () => {
      for (const t of topics.filter((x) => x.install)) {
        renameSync(p(t.staged), p(t.install));
        moved.push(`${t.staged} -> ${t.install}`);
      }
      renameSync(p('MEMORY.proposed.md'), p('MEMORY.md'));
    },
    'install-archive-list': () => renameSync(p('_archive/ARCHIVE.proposed.md'), p(`_archive/ARCHIVE.${date}.md`)),
    'empty-inbox': () => writeAtomic(p(INBOX_FILE), ''),
    'git-add': () => git(dir, ['add', '--', ...plan.commitPaths], env),
    'git-commit': () => git(dir, ['commit', '-m', plan.message, '--', ...plan.commitPaths], env),
  };
  const done = [];
  try {
    for (const name of SWAP_STEPS) {
      out(`step ${name}`);
      try {
        actions[name]();
      } catch (e) {
        const why = (e.stderr || e.message || String(e)).toString().trim();
        if (done.length === 0) { // the re-check: no file has moved yet
          err(`memory-swap: ${why}`);
          err('memory-swap: nothing changed');
          return EXIT.REFUSED;
        }
        err(`memory-swap: step ${name} failed: ${why}`);
        err(`memory-swap: steps completed before it: ${done.join(', ')} (of ${SWAP_STEPS.join(', ')})`);
        if (moved.length) {
          err(`memory-swap: topic files moved: ${moved.join('; ')}`);
          err('memory-swap: every live topic body a staged one replaced was copied to _archive/ first; copy it back to undo an install');
        }
        err(`memory-swap: the old index is kept as _archive/MEMORY.${date}.md once archive-index has run; finish or undo the rest by hand in ${dir}`);
        return EXIT.PARTIAL;
      }
      done.push(name);
    }
  } finally {
    if (release) release();
  }
  if (moved.length) out(`memory-swap: topic files moved: ${moved.join('; ')}`);
  out(`memory-swap: swapped in the ${date} proposal and committed ${plan.commitPaths.length} named paths`);
  return EXIT.SWAPPED;
}

/**
 * Preflight, confirm, then swap. `confirm(plan)` resolves true at a quiet point,
 * or LIVE_CONFIRM_WORD when plan.live names live work; it may
 * throw SwapRefusal (the CLI's terminalConfirm does when there is no terminal).
 * Returns an EXIT code.
 */
export async function runSwap({
  dir, confirm,
  out = (s) => process.stdout.write(`${s}\n`), err = (s) => process.stderr.write(`${s}\n`),
  env = process.env, lint = runLint, lock = {},
}) {
  const pre = preflight({ dir, env, lint });
  if (!pre.ok) {
    err(`memory-swap: ${pre.message}`);
    err('memory-swap: nothing changed');
    return EXIT.REFUSED;
  }
  out(`memory-swap: preflight ok: ${pre.plan.date} proposal, inbox snapshot ${pre.plan.sha}`);
  try {
    pre.plan.live = liveWork(env);
  } catch (e) {
    err(`memory-swap: ${e.message}`);
    return EXIT.REFUSED;
  }
  if (pre.plan.live.length) err(`memory-swap: ${liveRefusal(pre.plan.live)}`);
  let answer;
  try {
    answer = await confirm(pre.plan);
  } catch (e) {
    if (!(e instanceof SwapRefusal)) throw e;
    err(`memory-swap: ${e.message}`);
    return EXIT.REFUSED;
  }
  const allowLive = pre.plan.live.length > 0 && answer === LIVE_CONFIRM_WORD;
  if (pre.plan.live.length ? !allowLive : answer !== true) {
    err(`memory-swap: ${NOT_CONFIRMED}`);
    return EXIT.REFUSED;
  }
  return performSwap(pre.plan, { out, err, env, lint, lock, allowLive });
}

const USAGE = 'usage: orbit memory swap [--dir <memory folder>]   (the operator only, from a terminal)';

export async function main(argv = process.argv.slice(2)) {
  let dir = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--help' || argv[i] === '-h') { console.log(USAGE); return EXIT.SWAPPED; }
    if (argv[i] === '--dir' && argv[i + 1] && !argv[i + 1].startsWith('--')) { dir = resolve(argv[++i]); continue; }
    console.error(`memory-swap: unexpected argument: ${argv[i]}`);
    console.error(USAGE);
    return EXIT.USAGE;
  }
  return runSwap({ dir: dir ?? memoryDir(), confirm: terminalConfirm() });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; });
}
