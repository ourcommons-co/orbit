// pm-notices.mjs: zero-dependency PM background-mint notice store & formatter.
// Imported by Claude, Codex, and Antigravity turn-boundary hooks so PM tool calls
// never load the heavy ops/pm_mint.mjs + lib/pm-snapshot.mjs dependency graph.
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export function mintsRoot(main, env = process.env) {
  const stateDir = env?.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit');
  return join(stateDir, 'pm', 'mints');
}

/** A mint that reached the backlog: landed, or its pull request open or queued. */
export const MINT_LANDED = new Set(['landed', 'pr-open', 'merge-queued', 'lander-queued']);

/**
 * A failed mint receipt that is no longer news: a dry-run probe, or a failure a later mint of the same slug got past.
 * `jobs` is every receipt read beside it.
 */
export function staleMintFailure(job, jobs = []) {
  if (job?.dryRun === true) return true;
  const slug = job?.slug, started = String(job?.startedAt ?? '');
  return typeof slug === 'string' && slug !== '' && jobs.some((j) => j !== job && j?.slug === slug
    && MINT_LANDED.has(j.status) && String(j.startedAt ?? '') > started);
}

function writeAtomicLocal(file, content, mode = 0o600) {
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
  writeFileSync(tmp, content, { mode });
  renameSync(tmp, file);
}

/** Append one completion/failure notice to <state>/pm/mints/notices.jsonl for turn-boundary delivery. */
export function appendPmNotice(main, notice, { env = process.env } = {}) {
  const root = mintsRoot(main, env);
  mkdirSync(root, { recursive: true });
  const file = join(root, 'notices.jsonl');
  const row = {
    id: notice.id || `pm-mint-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`,
    ts: notice.ts || new Date().toISOString(),
    jobId: notice.jobId,
    status: notice.status,
    title: notice.title,
    taskId: notice.taskId ?? null,
    taskIds: notice.taskIds ?? null,
    pr: notice.pr ?? null,
    url: notice.url ?? null,
    error: notice.error ?? null,
  };
  appendFileSync(file, `${JSON.stringify(row)}\n`, { mode: 0o600 });
  return row;
}

/** Read and mark unread PM mint notices for a session (used by Claude/Codex/Antigravity turn-boundary hooks). */
export function consumePmNotices(main, { session = 'default', env = process.env } = {}) {
  if (!main) return [];
  const root = mintsRoot(main, env);
  const file = join(root, 'notices.jsonl');
  if (!existsSync(file)) return [];
  let rows = [];
  try {
    rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => {
      try { return [JSON.parse(l)]; } catch { return []; }
    });
  } catch { return []; }
  if (!rows.length) return [];
  const readFile = join(root, 'notices-read.json');
  let readMap = {};
  try { readMap = JSON.parse(readFileSync(readFile, 'utf8')); } catch { readMap = {}; }
  const seen = new Set(Array.isArray(readMap[session]) ? readMap[session] : []);
  const unread = rows.filter((r) => r?.id && !seen.has(r.id));
  if (!unread.length) return [];
  for (const r of unread) seen.add(r.id);
  readMap[session] = [...seen].slice(-200);
  try { writeAtomicLocal(readFile, `${JSON.stringify(readMap, null, 2)}\n`, 0o600); } catch { /* best effort */ }
  return unread;
}

export function formatPmNotices(notices) {
  if (!notices?.length) return '';
  return notices.map((n) => {
    const ids = n.taskIds?.length ? n.taskIds.join(', ') : (n.taskId || 'no id');
    if (n.status === 'failed' || n.status === 'crashed') {
      return `[orbit-pm] Background mint ${n.jobId} ("${n.title}") ${n.status}: ${n.error || 'see worker.log'}`;
    }
    const prText = n.pr ? ` → PR #${n.pr}${n.url ? ` (${n.url})` : ''}` : '';
    return `[orbit-pm] Background mint ${n.jobId} finished (${n.status}): ${ids} — "${n.title}"${prText}`;
  }).join('\n');
}
