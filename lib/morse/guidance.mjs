// Operator guidance is separate from fallible discussion summaries and worker-supplied evidence.
import { createHash, randomUUID } from 'node:crypto';
import { transact } from './store.mjs';

export const GUIDANCE_LIMIT = 4000;
export const activeNotes = (state, task = null, now = Date.now()) => Object.values(state.guidance ?? {})
  .filter(n => !n.withdrawn && (!n.until || Date.parse(n.until) > now) && (!n.task || n.task === task))
  .sort((a, b) => a.id.localeCompare(b.id));
export function guidanceFor(state, task = null, now = Date.now()) {
  const notes = activeNotes(state, task, now);
  const serialized = JSON.stringify(notes);
  if (serialized.length > GUIDANCE_LIMIT) throw new Error('Applicable guidance exceeds 4,000 characters; consolidate it before reasoning');
  return { notes, serialized, revision: notes.length ? createHash('sha256').update(serialized).digest('hex') : '0' };
}

function invalidate(state, emit, now) {
  for (const q of Object.values(state.questions)) {
    const rev = guidanceFor(state, q.question.task, now).revision;
    if (q.decision?.by === 'morse' && q.delivery === 'pending' && (q.decision.guidance_revision ?? '0') !== rev) {
      emit('question.revised', { id: q.question.id, revision: q.revision + 1, validity: q.question.validity });
    }
  }
}
export const refreshGuidance = (dir, now = new Date()) => transact(dir, (state, emit) => invalidate(state, emit, +now), { now });

/** How a note ends, chosen each time one is saved: at a date, with its task, or only when withdrawn. */
export const EXPIRY_CHOICES = Object.freeze(['date', 'task', 'never']);

/**
 * Whom a note was drafted from: `{ discussion, turn }`, a Morse reply in a named discussion, or null when the operator
 * typed it. Either way the note is the operator's own (`by: operator`) and passes the same conflict review.
 */
function checkedSource(derivedFrom) {
  if (derivedFrom === null || derivedFrom === undefined) return null;
  const keys = Object.keys(derivedFrom ?? {});
  if (typeof derivedFrom !== 'object' || keys.length !== 2 || !/^discussion-[a-f0-9-]+$/.test(derivedFrom.discussion ?? '') || !/^[\w.:-]{1,160}$/.test(derivedFrom.turn ?? ''))
    throw new Error('derived_from names a discussion and one of its turns: { discussion, turn }');
  return { discussion: derivedFrom.discussion, turn: derivedFrom.turn };
}

/**
 * Save a standing guidance note. `until` is the expiry choice, which every save makes explicitly: an ISO time in the
 * future, `task` (for this task: the note needs a `task` and applies only to that task's questions), or `never` (until
 * withdrawn). Nothing is open-ended by default. `derivedFrom` records the conversation reply a note was drafted from,
 * or null.
 */
export function addNote(dir, { text, task = null, until, replaces = [], derivedFrom = null, now = new Date() }) {
  if (typeof text !== 'string' || !text.trim() || text.length > GUIDANCE_LIMIT) throw new Error('Guidance needs nonempty text of at most 4,000 characters');
  if (task !== null && !/^[\w-]{1,128}$/.test(task)) throw new Error('Invalid guidance task');
  if (until === undefined || until === null || until === '') throw new Error('Choose when this guidance ends: a date (an ISO time), task (for this task) or never (until withdrawn)');
  const expiry = until === 'never' ? 'never' : until === 'task' ? 'task' : 'date';
  if (expiry === 'task' && !task) throw new Error('Guidance for this task needs its task');
  if (expiry === 'date' && (!Number.isFinite(Date.parse(until)) || Date.parse(until) <= +now)) throw new Error('Guidance expiry must be in the future');
  const derived_from = checkedSource(derivedFrom);
  return transact(dir, (state, emit) => {
    const note = { id: `note-${randomUUID()}`, by: 'operator', text: text.trim(), task, until: expiry === 'date' ? until : null, expiry, derived_from, created: now.toISOString() };
    for (const id of replaces) {
      if (!state.guidance[id] || state.guidance[id].withdrawn) throw new Error('Replacement names inactive or unknown guidance');
      emit('guidance.withdrawn', { id, reason: 'Explicit operator replacement', superseded_by: note.id });
    }
    emit('guidance.recorded', { note });
    // Project notes must fit alongside every task's applicable notes, not just this view.
    for (const scope of new Set([null, ...Object.values(state.guidance).map(n => n.task)])) guidanceFor(state, scope, +now);
    invalidate(state, emit, +now);
    return note;
  }, { now });
}

export function withdrawNote(dir, id, reason, { now = new Date() } = {}) {
  if (!reason?.trim()) throw new Error('Withdrawal needs a reason');
  return transact(dir, (state, emit) => {
    if (!state.guidance[id]) throw new Error('Unknown guidance');
    if (!state.guidance[id].withdrawn) emit('guidance.withdrawn', { id, reason });
    invalidate(state, emit, +now);
  }, { now });
}
