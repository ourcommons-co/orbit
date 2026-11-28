// aristotle_brake.mjs: what a brake is, per provider, and the manifest a brake launch is fed (docs/ARISTOTLE.md).
//
// A brake is a question an execution agent has asked and not yet had answered: Claude's AskUserQuestion tool call
// without its tool_result, Codex's request_user_input call without its function_call_output, or a turn that
// completed on a question (its last line ends in "?", the rule ops/tab_status.mjs uses for Codex). Arbitrary idle
// text is never a brake. The transcript is read by its absolute path, never by entering the worktree.
//
// The manifest freezes everything the launcher needs at the moment of the click: parent identity (provider,
// session, brake id, terminal), the exact brake text and options, the task and its dated decisions, the landed
// base SHA, the diff stat, bounded transcript rows and pointers. ops/aristotle.mjs turns it into the host digest.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { endsOnQuestion } from './tab_status.mjs';

export const MANIFEST_VERSION = 1;
const DECISION = /^(?:Agent|Operator) decision \((\d{4}-\d{2}-\d{2})[^)]*\):\s*(.+)$/;
const TASK_BRANCH = /(?:^|\/)([A-Z]{1,4}-[A-Z0-9]{12})(?:-|$)/i;

/** JSON rows of a transcript or rollout; unparsable lines are skipped, the newest `keep` rows are returned. */
export function parseRows(text, keep = 4096) {
  const rows = [];
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch { /* an incomplete tail or a non-JSON line */ }
  }
  return rows.slice(-keep);
}

const blocks = m => (Array.isArray(m?.content) ? m.content : []);
function askText(questions) {
  const list = Array.isArray(questions) ? questions : [];
  const text = list.map(q => [q?.header, q?.question].filter(x => typeof x === 'string' && x).join(': ')).filter(Boolean).join('\n\n');
  const options = list.flatMap((q, i) => (Array.isArray(q?.options) ? q.options : []).map(o => (typeof o === 'string' ? o : o?.label)).filter(l => typeof l === 'string' && l).map(l => (list.length > 1 ? `${i + 1}. ${l}` : l)));
  return { text, options };
}

/** Claude: the last AskUserQuestion without a tool_result, else a final assistant message that ends on a question. */
export function claudeBrake(rows) {
  const answered = new Set();
  for (const r of rows) for (const b of blocks(r.message)) if (b?.type === 'tool_result' && b.tool_use_id) answered.add(b.tool_use_id);
  let last = null;
  for (const r of rows) {
    if (r.type !== 'assistant') continue;
    for (const b of blocks(r.message)) if (b?.type === 'tool_use' && b.name === 'AskUserQuestion' && !answered.has(b.id)) {
      const { text, options } = askText(b.input?.questions);
      if (text) last = { id: b.id, kind: 'ask', text, options };
    }
  }
  if (last) return last;
  const tail = [...rows].reverse().find(r => ['assistant', 'user'].includes(r.type) && blocks(r.message).some(b => ['text', 'tool_use', 'tool_result'].includes(b?.type)));
  if (tail?.type !== 'assistant') return null;
  const text = blocks(tail.message).filter(b => b.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n');
  if (!text || blocks(tail.message).some(b => b.type === 'tool_use') || !endsOnQuestion(text)) return null;
  return { id: tail.message?.id ?? tail.uuid ?? 'final-question', kind: 'question', text, options: [] };
}

/** Codex: the last request_user_input without its output, else a completed turn whose last message asks. */
export function codexBrake(rows) {
  const answered = new Set();
  for (const r of rows) if (r.type === 'response_item' && r.payload?.type === 'function_call_output' && r.payload.call_id) answered.add(r.payload.call_id);
  let last = null, turn = null;
  for (const r of rows) {
    const p = r.payload ?? {};
    if (r.type === 'response_item' && p.type === 'function_call' && p.name === 'request_user_input' && !answered.has(p.call_id)) {
      let questions = [];
      try { questions = JSON.parse(p.arguments ?? '{}').questions ?? []; } catch { questions = []; }
      const { text, options } = askText(questions);
      if (text) last = { id: p.call_id, kind: 'ask', text, options };
    }
    if (r.type === 'event_msg' && p.type === 'task_started') turn = null;
    if (r.type === 'event_msg' && p.type === 'task_complete') turn = typeof p.last_agent_message === 'string' && endsOnQuestion(p.last_agent_message) ? { id: `turn-${p.turn_id ?? r.timestamp ?? 'last'}`, kind: 'question', text: p.last_agent_message, options: [] } : null;
    if (r.type === 'event_msg' && p.type === 'turn_aborted') turn = null;
  }
  return last ?? turn;
}

export function currentBrake(provider, rows) {
  if (provider === 'claude') return claudeBrake(rows);
  if (provider === 'codex') return codexBrake(rows);
  throw new Error('unknown brake provider');
}

/** The parent's own session identity and working directory as the transcript records them. */
export function transcriptIdentity(provider, rows) {
  if (provider === 'claude') {
    const row = rows.find(r => typeof r.sessionId === 'string' && r.sessionId);
    return row ? { session: row.sessionId, cwd: typeof row.cwd === 'string' ? row.cwd : null } : null;
  }
  const meta = rows.find(r => r.type === 'session_meta' && r.payload?.id);
  return meta ? { session: meta.payload.id, cwd: typeof meta.payload.cwd === 'string' ? meta.payload.cwd : null } : null;
}

/** Dated decision lines of a task body: `Agent decision (date...)` and `Operator decision (date...)`. */
export function decisionsOf(text) {
  return String(text).split('\n').flatMap(line => { const m = DECISION.exec(line.trim()); return m ? [{ date: m[1], text: m[2].trim().slice(0, 2000) }] : []; }).slice(0, 100); // safety-allow: regular-expression match
}

export const taskIdOf = branch => { const m = TASK_BRANCH.exec(String(branch ?? '')); return m ? m[1].toUpperCase() : null; }; // safety-allow: regular-expression match

function git(main, args, env) {
  const r = spawnSync('git', args, { cwd: main, env, encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 22 });
  return r.status === 0 ? r.stdout : null;
}

/** The branch checked out at `worktree`, from `git worktree list --porcelain` in the main checkout. */
export function worktreeBranch(main, worktree, env) {
  const text = git(main, ['worktree', 'list', '--porcelain'], env) ?? '';
  let path = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('worktree ')) path = line.slice(9);
    else if (line.startsWith('branch ') && path && worktree && resolve(path) === resolve(worktree)) return line.slice(7).replace(/^refs\/heads\//, '');
  }
  return null;
}

/** The task behind a branch, through the project's backlog CLI (run in the main checkout, never the worktree). */
export function taskRecord({ main, project, branch, env }) {
  const id = taskIdOf(branch);
  const fallback = { title: branch ? `branch ${branch}` : 'no task', decisions: [] };
  if (!id || !project?.backlog?.cli) return fallback;
  const cli = join(main, project.backlog.cli);
  const r = spawnSync(cli.endsWith('.mjs') ? process.execPath : cli, cli.endsWith('.mjs') ? [cli, 'show', id, '--json'] : ['show', id, '--json'], { cwd: main, env, encoding: 'utf8', timeout: 10000, maxBuffer: 1 << 20 });
  if (r.status !== 0) return { ...fallback, title: `${id} (not readable through ${project.backlog.cli})` };
  try {
    const row = JSON.parse(r.stdout), data = row.data ?? row;
    const body = ['summary', 'body', 'text'].map(k => data[k]).find(v => typeof v === 'string') ?? '';
    const path = typeof data.file === 'string' ? resolve(main, data.file) : null;
    const file = path && existsSync(path) && statSync(path).size <= 1 << 20 ? readFileSync(path, 'utf8') : '';
    return { title: typeof data.title === 'string' ? `${id} ${data.title}`.slice(0, 500) : id, decisions: decisionsOf(file || body) };
  } catch { return { ...fallback, title: `${id} (unreadable task row)` }; }
}

/**
 * The frozen brake manifest, or a throw naming why none can be built (no brake, unknown identity). Reads the
 * transcript by absolute path; runs git and the backlog CLI only in the main checkout.
 */
export function brakeManifest({ provider, transcript, main, project = {}, env = process.env, parentSession = null, terminal = null, worktree = null, base = project.base ?? project.branches?.base ?? 'main' }) {
  if (!['claude', 'codex'].includes(provider)) throw new Error('unknown brake provider');
  if (typeof transcript !== 'string' || !transcript.startsWith('/')) throw new Error('transcript must be an absolute path');
  if (!existsSync(transcript) || statSync(transcript).size > 64 * 1024 * 1024) throw new Error('transcript missing or over 64 MiB');
  const rows = parseRows(readFileSync(transcript, 'utf8'));
  const identity = transcriptIdentity(provider, rows);
  if (!identity) throw new Error('transcript names no session');
  if (parentSession && parentSession !== identity.session) throw new Error('stale parent session: the transcript belongs to another session');
  const brake = currentBrake(provider, rows);
  if (!brake) throw new Error('no current brake: the parent has no unanswered question');
  worktree ??= identity.cwd;
  const branch = worktree ? worktreeBranch(main, worktree, env) : null;
  const baseSha = (git(main, ['rev-parse', `origin/${base}`], env) ?? git(main, ['rev-parse', 'HEAD'], env) ?? '0'.repeat(40)).trim();
  const diffStat = branch ? (git(main, ['diff', '--stat', `origin/${base}...${branch}`], env) ?? '') : '';
  const task = taskRecord({ main, project, branch, env });
  return {
    version: MANIFEST_VERSION,
    parent: { provider, session: identity.session, brake: String(brake.id).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 100) },
    terminal, worktree, branch, brakeKind: brake.kind,
    brake: { text: brake.text.slice(0, 60000), options: brake.options.map(o => o.slice(0, 2000)) },
    task, baseSha, diffStat: diffStat.slice(0, 60000),
    transcript: rows.slice(-512), pointers: [transcript],
    createdAt: new Date().toISOString(),
  };
}

/** The live identity of a manifest's parent, re-read for a handback: null when the transcript is gone. */
export function currentIdentity(manifest, { env = process.env } = {}) {
  const transcript = manifest.pointers?.[0];
  if (!transcript || !existsSync(transcript)) return null;
  const rows = parseRows(readFileSync(transcript, 'utf8'));
  const identity = transcriptIdentity(manifest.parent.provider, rows);
  const brake = currentBrake(manifest.parent.provider, rows);
  void env;
  return { provider: manifest.parent.provider, session: identity?.session ?? null, brake: brake ? String(brake.id).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 100) : null };
}
