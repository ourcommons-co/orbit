// store.mjs: Morse's durable state (docs/MORSE.md, "Broker and state"). One project's journal, journal.jsonl under
// <main>/.orbit/morse/, is the store of record: append-only, every append made under one lock (one writer at a time),
// fsynced, and each record numbered. A transaction is one line (a batch line when it holds several records), so a crash
// keeps all of it or none. Past COMPACT_BYTES the reduced state, pruned of settled history, is written as checkpoint.json
// and the journal starts again from the next record; records at or below the checkpoint's are skipped, so a crash between
// the two writes loses nothing. The messages and questions pruned are first appended to messages.jsonl, the bounded
// message log (lib/morse/messages.mjs). snapshot.json is the reduced state again, for readers outside Node.
//
// A torn last line (a writer killed mid-append) is cut back before the next append; an unreadable line anywhere else, a
// gap in the numbering, or a record of a version this Morse does not know, is an error. Unreadable state is never read as
// an empty queue. Spec: tests/morse-broker.test.mjs.
import { closeSync, constants, existsSync, fstatSync, fsyncSync, ftruncateSync, lstatSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { withHeldLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { COMPACT_BYTES, MAX_JOURNAL_BYTES } from './contracts.mjs';
import { appendMessageLog, logLimits, prunedRecords } from './messages.mjs';
import { stateWithHostExit } from './process.mjs';
// Storage evolves separately from worker wire contracts. v1 readers reject v2 even after compaction.
export const JOURNAL_VERSION = 2;
const supportedVersion = (v) => v === 1 || v === JOURNAL_VERSION;

export const JOURNAL = 'journal.jsonl';
export const SNAPSHOT = 'snapshot.json';
export const CHECKPOINT = 'checkpoint.json';
const LOCK = 'journal.lock';
/** The journal is folded into the checkpoint once it is this large (lib/morse/contracts.mjs). */
export { COMPACT_BYTES };

export class MorseStateError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export const isVersionError = error => error instanceof MorseStateError && error.code === 'version';

/** Morse's folder for a project: ORBIT_MORSE_DIR when set (tests, a sandboxed reader), else <main>/.orbit/morse. */
export const morseDir = (main, env = process.env) => resolve(env.ORBIT_MORSE_DIR || join(main, '.orbit', 'morse'));

/**
 * The journal's records, in order, batch lines flattened: { records, torn }. torn is the byte offset a torn last line
 * starts at, or null. The numbering runs on without a gap from the first record, which a checkpoint may put above 1.
 */
export function readJournal(dir) {
  const file = join(dir, JOURNAL);
  let raw;
  try {
    const stat = lstatSync(file);
    if (!stat.isFile()) throw new MorseStateError('corrupt', `${file} is not a regular file`);
    if (stat.size > MAX_JOURNAL_BYTES) throw new MorseStateError('corrupt', `${file} is larger than ${MAX_JOURNAL_BYTES} bytes`);
    raw = readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return { records: [], torn: null };
    throw e instanceof MorseStateError ? e : new MorseStateError('unreadable', `${file}: ${e.message}`);
  }
  const records = [];
  let offset = 0, torn = null;
  const lines = raw.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], last = i === lines.length - 1;
    if (last && line === '') break;
    let record = null;
    try { record = JSON.parse(line); } catch { /* judged below */ }
    if (!record || typeof record !== 'object') {
      if (last) { torn = offset; break; }   // no newline after it: a write that never finished
      throw new MorseStateError('corrupt', `${file}: line ${i + 1} is not a record; inspect it before Morse runs again`);
    }
    if (!supportedVersion(record.v)) throw new MorseStateError('version', `${file}: line ${i + 1} is version ${record.v}; this Morse reads version ${JOURNAL_VERSION}`);
    if (last) { torn = offset; break; }    // parsed, but its newline never landed: also unfinished
    const inner = record.type === 'batch' ? record.records : [record];
    if (!Array.isArray(inner) || !inner.length) throw new MorseStateError('corrupt', `${file}: line ${i + 1} is an empty batch`);
    for (const r of inner) {
      if (!supportedVersion(r?.v)) throw new MorseStateError('version', `${file}: line ${i + 1} holds a record of version ${r?.v}; this Morse reads version ${JOURNAL_VERSION}`);
      const expected = records.length ? records.at(-1).seq + 1 : r.seq;
      if (!Number.isSafeInteger(r.seq) || r.seq < 1 || r.seq !== expected) throw new MorseStateError('corrupt', `${file}: line ${i + 1} holds record ${r.seq}, expected ${expected}`);
      records.push(r);
    }
    offset += Buffer.byteLength(line) + 1;
  }
  return { records, torn };
}

export const emptyState = () => ({
  v: JOURNAL_VERSION, seq: 0,
  host: { generation: 0, pid: null, state: 'stopped', started: null, stopped: null, reason: null, beat: null, interval: null },
  activity: [], turns: {}, guidance: {}, discussions: {}, conversations: {}, settings: null, evidence: {},
  sessions: {}, messages: {}, questions: {}, actions: {}, grant: null, transfers: {}, usage: [], launches: {},
});

const at = (r) => r.at;

/** Apply one record to state, in place. Every check happened before the record was written; replay trusts the journal. */
export function apply(state, r) {
  const d = r.data;
  state.activity ??= []; state.turns ??= {}; state.guidance ??= {}; state.discussions ??= {}; state.conversations ??= {}; state.evidence ??= {};
  const q = d?.id ? state.questions[d.id] : null;
  switch (r.type) {
    case 'host.started': state.host = { identity: d.identity ?? null, stage: d.stage ?? null, provider: d.provider ?? null, generation: d.generation, pid: d.pid, state: 'running', started: at(r), stopped: null, reason: null, beat: at(r), interval: d.interval ?? null }; break;
    case 'host.heartbeat': if (state.host.state === 'running' && state.host.generation === d.generation) state.host.beat = at(r); break;
    case 'host.stopped': if (state.host.generation === d.generation) Object.assign(state.host, { state: 'stopped', stopped: at(r), reason: d.reason }); break;
    case 'session.enrolled':
      for (const s of Object.values(state.sessions)) {
        if (s.ref.id !== d.ref.id) continue;
        if (s.status === 'active') Object.assign(s, { status: 'retired', ended: at(r), reason: 'reenrolled' });
        delete s.resumable;
      }
      state.sessions[d.ref.incarnation] = { ref: d.ref, token_hash: d.token_hash, status: 'active', reason: null };
      break;
    case 'session.retired': if (state.sessions[d.incarnation]) Object.assign(state.sessions[d.incarnation], { status: 'retired', ended: at(r), reason: d.reason, ...(d.resumable ? { resumable: true } : {}) }); break;
    case 'message.accepted': state.messages[d.message.id] = { message: d.message, delivery: 'pending', delivered: null, via: null }; break;
    case 'message.delivered': if (state.messages[d.id]) Object.assign(state.messages[d.id], { delivery: 'delivered', delivered: at(r), via: d.via }); break;
    case 'question.opened':
      state.questions[d.question.id] = { question: d.question, revision: 0, state: 'open', proposals: [], decision: null, delivery: 'none', receipts: [], corrections: [], escalation: null, attempts: 0, closed: null };
      break;
    case 'question.attempted': if (q) q.attempts += 1; break;
    case 'question.proposed': if (q) { q.proposals.push({ ...d.proposal, at: at(r) }); if (q.state === 'open') q.state = 'proposed'; } break;
    case 'question.escalated': if (q) { q.escalation = { reason: d.reason, at: at(r) }; if (['open', 'proposed'].includes(q.state)) q.state = 'escalated'; } break;
    case 'question.decided':
      if (q) { q.decision = { revision: d.revision, by: d.by, answers: d.answers, proposal: d.proposal ?? null, guidance_revision: d.guidance_revision ?? '0', ...(d.derived_from ? { derived_from: d.derived_from } : {}), at: at(r) }; q.state = 'decided'; q.delivery = 'pending'; }
      break;
    case 'question.receipt':
      if (q && q.decision?.revision === d.revision) {
        q.receipts.push({ revision: d.revision, ...d.receipt });
        const stage = d.receipt.stage;
        q.delivery = stage === 'accepted' ? q.delivery : stage === 'observed' ? q.delivery : stage;
        if (stage === 'applied') { q.state = 'resolved'; q.closed = at(r); }
      }
      break;
    case 'question.corrected':
      if (q) { q.corrections.push({ from: q.decision, reason: d.reason, at: at(r) }); q.revision = d.revision; q.decision = null; q.delivery = 'none'; q.state = 'open'; q.closed = null; }
      break;
    case 'question.revised': if (q) { q.revision = d.revision; q.question = { ...q.question, validity: d.validity }; if (q.decision && q.delivery !== 'applied') { q.decision = null; q.delivery = 'none'; q.state = 'open'; } } break;
    case 'question.closed': if (q) { q.state = d.state; q.closed = at(r); q.escalation = q.escalation ?? (d.reason ? { reason: d.reason, at: at(r) } : null); q.close_reason = d.reason; q.closed_by = d.by; } break;
    case 'action.intended': state.actions[d.id] = { ...d, state: 'intended', receipt: null, intended: at(r) }; break;
    case 'action.completed': if (state.actions[d.id]) Object.assign(state.actions[d.id], { state: d.outcome, receipt: d.receipt }); break;
    case 'action.checked': {
      const a = state.actions[d.id];
      if (a) { a.checks = (a.checks ?? 0) + 1; if (d.escalation) Object.assign(a, { state: 'escalated', escalation: { reason: d.escalation, at: at(r) } }); }
      break;
    }
    case 'grant.set': state.grant = { ...d.grant, revoked: null }; break;
    case 'grant.revoked': if (state.grant && state.grant.id === d.id) state.grant.revoked = { at: at(r), reason: d.reason }; break;
    case 'usage.recorded': state.usage.push({ at: at(r), turns: d.turns, usd: r.v === 1 && d.usd === 0 ? null : d.usd ?? null, question: d.question ?? null }); break;
    case 'turn.started':
      state.turns[d.id] = { ...d, at: at(r), state: 'running' };
      state.usage.push({ at: at(r), turns: 1, usd: null, turn: d.id, question: d.question ?? null });
      if (d.question && state.questions[d.question]) state.questions[d.question].attempts += 1;
      break;
    case 'turn.finished': {
      const turn = state.turns[d.id];
      if (turn) Object.assign(turn, d, { state: 'finished', finished: at(r) });
      const usage = state.usage.find(u => u.turn === d.id);
      if (usage) Object.assign(usage, { usd: d.usd ?? null, usage: d.usage ?? null });
      break;
    }
    case 'guidance.recorded': state.guidance[d.note.id] = d.note; break;
    case 'guidance.withdrawn': Object.assign(state.guidance[d.id], { withdrawn: at(r), reason: d.reason, superseded_by: d.superseded_by ?? null }); break;
    case 'discussion.created': state.discussions[d.id] = { ...d, created: at(r) }; break;
    // The operator's conversation queue (lib/morse/discussion.mjs): a message waits here until a reasoning turn is free.
    case 'conversation.queued': state.conversations[d.id] = { ...d, seq: r.seq, queued: at(r), state: 'queued', turn: null, started: null, finished: null, error: null }; break;
    case 'conversation.started': if (state.conversations[d.id]) Object.assign(state.conversations[d.id], { state: 'started', turn: d.turn, started: at(r) }); break;
    case 'conversation.cancelled': if (state.conversations[d.id]) Object.assign(state.conversations[d.id], { state: 'cancelled', finished: at(r), error: d.reason }); break;
    case 'conversation.finished': if (state.conversations[d.id]) Object.assign(state.conversations[d.id], { state: d.error ? 'failed' : 'replied', finished: at(r), error: d.error ?? null }); break;
    case 'settings.saved': state.settings = { ...d, at: at(r) }; break;
    case 'evidence.exported': for (const id of d.ids) delete state.evidence[id]; break;
    case 'transfer.recorded': state.transfers[d.ticket.id] = d.ticket; break;
    case 'launch.recorded': state.launches[d.id] = { ...d, at: at(r) }; break;
    default: throw new MorseStateError('version', `record ${r.seq} (version ${r.v}) has type ${r.type}, which this Morse does not know`);
  }
  // Bounded activity survives journal compaction. Exportable evidence stays until acknowledged.
  if (!['usage.recorded', 'evidence.exported'].includes(r.type)) {
    const event = { id: String(r.seq), type: r.type, at: r.at, data: structuredClone(d) };
    // Credentials are never part of activity or reporting.
    if (r.type === 'session.enrolled') event.data = { ref: d.ref };
    // The operator's message stays in the journal and its discussion, not in the activity trail.
    if (r.type === 'conversation.queued') event.data = { id: d.id, discussion: d.discussion };
    state.activity.push(event);
    state.activity = state.activity.slice(-500);
    if (/^(turn\.|question\.|grant\.|guidance\.)/.test(r.type)) state.evidence[event.id] = event;
  }
  state.v = JOURNAL_VERSION;
  state.seq = r.seq;
  return state;
}

/** The reduced state of a journal's records, from `base` (a checkpoint's state) or the empty state. */
export const reduce = (records, base = emptyState()) => records.reduce(apply, base);

/** The checkpoint: { seq, state } or null. A checkpoint that cannot be read is an error, never an empty state. */
export function readCheckpoint(dir) {
  const file = join(dir, CHECKPOINT);
  let raw;
  try { raw = readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new MorseStateError('unreadable', `${file}: ${e.message}`);
  }
  let c;
  try { c = JSON.parse(raw); } catch { throw new MorseStateError('corrupt', `${file} is not JSON; inspect it before Morse runs again`); }
  if (!supportedVersion(c?.v)) throw new MorseStateError('version', `${file} is version ${c?.v}; this Morse reads version ${JOURNAL_VERSION}`);
  if (!Number.isSafeInteger(c.seq) || !c.state || c.state.seq !== c.seq) throw new MorseStateError('corrupt', `${file} does not hold a state at its seq`);
  return { v: c.v, seq: c.seq, state: c.state };
}

/** The state: the checkpoint, then the journal's later records: { state, torn }. Throws MorseStateError on state it cannot trust. */
export function load(dir) {
  const checkpoint = readCheckpoint(dir);
  const { records, torn } = readJournal(dir);
  if (checkpoint?.v === 1) for (const u of checkpoint.state.usage ?? []) if (u.usd === 0) u.usd = null;
  const base = checkpoint?.seq ?? 0;
  const later = records.filter((r) => r.seq > base);
  if (later.length && later[0].seq !== base + 1) throw new MorseStateError('corrupt', `${join(dir, JOURNAL)} starts at record ${later[0].seq}, but the state ends at ${base}`);
  if (!checkpoint && records.length && records[0].seq !== 1) throw new MorseStateError('corrupt', `${join(dir, JOURNAL)} starts at record ${records[0].seq} with no checkpoint`);
  return { state: reduce(later, checkpoint ? { ...emptyState(), ...structuredClone(checkpoint.state) } : emptyState()), torn };
}

const DAY = 24 * 3_600_000;
/**
 * The state without settled history, for a checkpoint: questions resolved, closed or stale over 30 days ago (a
 * resolved one stays that long for reuse), delivered messages and settled actions over 7 days, retired sessions over 7
 * days, finished transfers over 30 days, usage and settled conversation messages over 2 days, and all but the last 500
 * launches. A queued conversation message stays until it runs or is cancelled.
 */
export function prune(state, now = Date.now()) {
  const old = (iso, days) => iso && now - Date.parse(iso) > days * DAY;
  const out = structuredClone(state);
  for (const [id, q] of Object.entries(out.questions)) if (['resolved', 'closed', 'cancelled', 'stale'].includes(q.state) && old(q.closed, 30)) delete out.questions[id];
  for (const [id, m] of Object.entries(out.messages)) if (m.delivery === 'delivered' && old(m.delivered, 7)) delete out.messages[id];
  for (const [id, a] of Object.entries(out.actions)) if (['applied', 'failed'].includes(a.state) && old(a.receipt?.at ?? a.intended, 7)) delete out.actions[id];
  const waitingMail = new Set(Object.values(out.messages).filter(m => m.delivery === 'pending').map(m => m.message.to));
  for (const [id, s] of Object.entries(out.sessions)) {
    if (s.status === 'retired' && old(s.ended ?? s.ref.enrolled, 7) && !(s.resumable && waitingMail.has(s.ref.id))) delete out.sessions[id];
  }
  for (const [id, t] of Object.entries(out.transfers)) if (['acknowledged', 'aborted'].includes(t.state) && old(t.acknowledged ?? t.requested, 30)) delete out.transfers[id];
  for (const [id, turn] of Object.entries(out.turns ?? {})) if (old(turn.at, 2) && turn.state === 'finished') delete out.turns[id];
  for (const [id, c] of Object.entries(out.conversations ?? {})) if (['replied', 'failed', 'cancelled'].includes(c.state) && old(c.finished, 2)) delete out.conversations[id];
  out.usage = out.usage.filter((u) => !old(u.at, 2));
  out.launches = Object.fromEntries(Object.entries(out.launches).sort((a, b) => a[1].at.localeCompare(b[1].at)).slice(-500));
  return out;
}

/** Write all of `text` at the end of fd, then fsync: a short write is retried, never left half-made. */
function appendAll(fd, text) {
  const buf = Buffer.from(text);
  let at = fstatSync(fd).size, done = 0;
  while (done < buf.length) { const n = writeSync(fd, buf, done, buf.length - done, at); done += n; at += n; }
  fsyncSync(fd);
}

/**
 * Run fn(state, emit) under the journal lock and append what it emitted as one line. emit(type, data) applies the record
 * to `state` at once, so fn sees its own changes; fn may throw to append nothing. A torn tail is cut back first. Returns
 * fn's result. The snapshot is rewritten after the append; a snapshot that fails to write leaves the journal correct.
 */
export function transact(dir, fn, { now = new Date() } = {}) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return withHeldLock(join(dir, LOCK), () => {
    const { state, torn } = load(dir);
    const pending = [];
    const emit = (type, data) => {
      const record = { v: JOURNAL_VERSION, seq: state.seq + 1, at: now.toISOString(), type, data };
      apply(state, record);
      pending.push(record);
      return record;
    };
    const out = fn(state, emit);
    if (!pending.length) return out;
    const line = pending.length === 1 ? pending[0] : { v: JOURNAL_VERSION, seq: pending[0].seq, at: now.toISOString(), type: 'batch', records: pending };
    const file = join(dir, JOURNAL);
    const fd = openSync(file, constants.O_RDWR | constants.O_CREAT | constants.O_NOFOLLOW, 0o600);
    let size;
    try {
      if (torn !== null) ftruncateSync(fd, torn);
      appendAll(fd, `${JSON.stringify(line)}\n`);
      size = fstatSync(fd).size;
    } finally { closeSync(fd); }
    if (size > (Number(process.env.ORBIT_MORSE_COMPACT_BYTES) || COMPACT_BYTES)) {
      const kept = prune(state, +now);
      // The messages and questions about to be pruned go to the message log first (lib/morse/messages.mjs). Should that
      // write fail, the journal is left whole and the next append compacts again: a record is never only pruned.
      let logged = true;
      try { appendMessageLog(dir, prunedRecords(state, kept, now), logLimits(dir), now); } catch { logged = false; }
      if (logged) {
        writeAtomic(join(dir, CHECKPOINT), `${JSON.stringify({ v: JOURNAL_VERSION, seq: kept.seq, state: kept })}\n`);
        const j = openSync(file, constants.O_RDWR | constants.O_NOFOLLOW);
        try { ftruncateSync(j, 0); fsyncSync(j); } finally { closeSync(j); }
      }
    }
    try { writeAtomic(join(dir, SNAPSHOT), `${JSON.stringify({ ...state, written: now.toISOString() })}\n`); } catch { /* the journal holds it */ }
    return out;
  }, { waitMs: 15_000 });
}

/**
 * What a surface reads: the journal reduced, without the lock (an append is one write, and a torn tail is skipped).
 * Never throws: { state, error }, state null with no journal yet or when it cannot be trusted, and error saying which.
 */
export function readState(dir) {
  try {
    if (!existsSync(join(dir, JOURNAL)) && !existsSync(join(dir, CHECKPOINT))) return { state: null, error: null };
    const { state } = load(dir);
    return { state: stateWithHostExit(dir, state), error: null };
  } catch (e) { return { state: null, error: e.message }; }
}
