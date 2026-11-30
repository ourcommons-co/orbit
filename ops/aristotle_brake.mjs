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
import { existsSync, readFileSync } from 'node:fs';
import { endsOnQuestion } from './tab_status.mjs';

export const MANIFEST_VERSION = 1;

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
