// attention.mjs: what FOR YOU and WORKTREES show of Morse (docs/MORSE.md, "Operator surfaces"), read from Morse's journal
// alone, so a question stays discoverable while Morse or its provider connection is down. One entry per unresolved
// question; pending transfers and actions needing attention beside them; an unreadable journal is itself an entry, never
// an empty list. Pure over the state; `readAttention` reads it. Spec: tests/morse-attention.test.mjs.
import { join } from 'node:path';
import { morseDir, readState } from './store.mjs';
import { currentSuggestion, submissionToken } from './answers.mjs';
import { needsSettlement } from './broker.mjs';
import { hostHealth } from './process.mjs';
import { hostLive } from './host.mjs';
import { queue } from './triage.mjs';
import { storeSizes } from './messages.mjs';

const WAITING = ['open', 'proposed', 'escalated', 'decided'];

/** A Morse store past its cap, as an action needing attention that names it (lib/morse/messages.mjs storeSizes). */
export const storeFailures = (dir) => {
  try { return storeSizes(dir).filter(s => s.over).map(s => ({ id: `store-${s.store.replace(/\W+/g, '-')}`, kind: 'store', target: s.store, state: 'over its cap', reason: `${s.size}; ${s.limit}` })); }
  catch { return []; }
};

/** Whether an entry needs the operator now: it is theirs, handed to them, Morse is not running (hostLive), or its delivery failed. */
const needsOperator = (q, hostRunning) => q.question.authority === 'operator' || q.state === 'escalated' || !hostRunning
  || (q.state === 'decided' && ['failed', 'uncertain'].includes(q.delivery)) || q.state === 'proposed';

/** The attention summary of one Morse state: { host, questions, transfers, failures, error }. */
export function attentionOf(state, { now = Date.now(), isAlive } = {}) {
  if (!state) return { host: null, questions: [], transfers: [], failures: [], error: null };
  const running = hostLive(state, { now, ...(isAlive ? { isAlive } : {}) });
  const questions = queue(state, { now }).filter((q) => WAITING.includes(q.state) && !(q.state === 'decided' && ['pending', 'delivered'].includes(q.delivery) && running))
    .map((q) => {
      const last = currentSuggestion(state, q, now);
      const session = Object.values(state.sessions).find((s) => s.ref.id === q.question.session && s.status === 'active')?.ref ?? null;
      return { id: q.question.id, revision: q.revision, token: submissionToken(state, q, now), label: questionLabel(q, last, state, now), class: q.question.class, authority: q.question.authority, state: q.state, delivery: q.delivery, task: q.question.task, session: q.question.session,
        provider: session?.provider ?? null, worktree: session?.worktree ?? null, channel: q.question.channel, opened: q.question.opened, blocked: q.question.blocked,
        items: q.question.items.map((i) => ({ ...i, options: (i.options ?? []).map((o) => o.label) })),
        recommendation: last?.action === 'answer' ? { answers: last.answers, rationale: last.rationale, source: last.source } : null,
        escalation: q.escalation?.reason ?? null, operator: needsOperator(q, running) };
    });
  const transfers = Object.values(state.transfers).filter((t) => !['acknowledged', 'aborted'].includes(t.state))
    .map((t) => ({ id: t.id, worktree: t.worktree, state: t.state, predecessor: t.predecessor, successor: t.successor, reason: t.reason }));
  const failures = Object.values(state.actions).filter(needsSettlement)
    .map((a) => ({ id: a.id, kind: a.kind, target: a.target, state: a.state, reason: a.escalation?.reason ?? a.receipt?.reason ?? null }));
  return { host: { state: state.host.state, live: running, generation: state.host.generation, reason: state.host.reason }, questions, transfers, failures, error: null };
}

/**
 * Sessions waiting on a worktree transfer (lib/morse/transfer.mjs): the owner while the ticket is `pausing` (asked to
 * pause and release), the successor once it is `assigned` (waiting to acknowledge). The wait runs from the ticket's
 * latest `transfer.recorded` in the activity trail, else from its request. Only waits of `after` ms or longer, oldest
 * first: { ticket, state, session, from, task, worktree, since, minutes }.
 */
export function transferWaits(state, { now = Date.now(), after = 10 * 60_000 } = {}) {
  const changed = {};
  for (const e of state?.activity ?? []) if (e.type === 'transfer.recorded' && e.data?.ticket?.id) changed[e.data.ticket.id] = e.at;
  const sessionOf = (id) => Object.values(state?.sessions ?? {}).find((s) => s.ref.id === id && s.status === 'active')?.ref ?? null;
  return Object.values(state?.transfers ?? {}).flatMap((t) => {
    const waiting = t.state === 'pausing' ? t.predecessor : t.state === 'assigned' ? t.successor : null;
    const since = changed[t.id] ?? t.requested;
    const ms = +now - Date.parse(since ?? '');
    if (!waiting || !Number.isFinite(ms) || ms < after) return [];
    return [{ ticket: t.id, state: t.state, session: waiting, from: waiting === t.successor ? t.predecessor : t.successor, task: sessionOf(waiting)?.task ?? null,
      worktree: t.worktree, since, minutes: Math.floor(ms / 60_000) }];
  }).sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
}

/**
 * One read of a project's Morse: { attention, state, error }, the attention summary and the reduced state it came from,
 * so a collection that needs both (FOR YOU's rows and HOME's MORSE block) reads the journal once. Never throws.
 */
export function readMorse(main, { env = process.env, now = Date.now() } = {}) {
  if (!main) return { attention: attentionOf(null), state: null, error: null };
  const dir = morseDir(main, env);
  const { state, error } = readState(dir);
  if (error) return { attention: { host: null, questions: [], transfers: [], failures: [], error }, state: null, error };
  const view = attentionOf(state, { now });
  return { attention: { ...view, failures: [...view.failures, ...storeFailures(dir)] }, state, error: null };
}

/** The attention summary for a project's main checkout. Never throws: an unreadable journal comes back as `error`. */
export const readAttention = (main, options = {}) => readMorse(main, options).attention;

export const journalOf = (main, env = process.env) => join(morseDir(main, env), 'journal.jsonl');

/** Human states are labels only; decision and delivery protocol fields remain unchanged. */
export function questionLabel(q, suggestion = null, state = null, now = Date.now()) {
  if (['closed', 'cancelled', 'stale'].includes(q.state)) return 'Closed without a current answer';
  if (['failed', 'uncertain'].includes(q.delivery)) return 'Could not confirm receipt';
  if (['applied', 'delivered'].includes(q.delivery)) return q.delivery === 'applied' ? 'Received' : 'Delivered · Waiting for confirmation';
  if (q.decision) return 'Saved · Waiting for worker';
  if (suggestion) return 'Morse suggests an answer · Needs you';
  if (q.state === 'escalated' || q.question.authority === 'operator') return 'This needs your decision';
  if (Object.values(state?.turns ?? {}).some(t => t.question === q.question.id && t.state === 'running' && Date.parse(t.deadline) > now)) return 'Morse is considering the question';
  return state?.host?.state === 'stopped' ? 'Morse is stopped · This needs your decision' : 'Waiting for Morse';
}

export function activityText(event) {
  const d = event.data;
  switch (event.type) {
    case 'host.started': return 'Morse is ready. New sessions will connect automatically.';
    case 'host.stopped': return 'Morse stopped. Waiting questions remain available to you.';
    case 'question.opened': return `${d.question.session.split(':')[1] ?? 'Worker'}${d.question.task ? ` working on ${d.question.task}` : ''} asked: ${d.question.items.map(i => i.question).join(' / ')}`;
    case 'question.proposed': return `Morse suggests ${Object.values(d.proposal.answers).join(' / ')}: ${d.proposal.rationale}`;
    case 'question.escalated': return `This needs your decision: ${d.reason}`;
    case 'question.decided': return `${d.by === 'operator' ? 'Your' : "Morse’s"} answer is saved; waiting for the worker to collect it.`;
    case 'question.receipt': return ({ applied: 'The worker received the answer.', delivered: 'Answer delivered; waiting for confirmation.', failed: 'Could not deliver the answer.', uncertain: 'Could not confirm receipt.' })[d.receipt.stage] ?? 'Answer receipt recorded.';
    case 'turn.started': return `Morse is considering a ${d.purpose} request.`;
    case 'turn.finished': return d.error ? `Reasoning could not finish: ${d.error}` : 'Morse finished this reasoning turn.';
    case 'guidance.recorded': return `Standing guidance saved: ${d.note.text}`;
    case 'guidance.withdrawn': return `Guidance withdrawn: ${d.reason}`;
    case 'session.enrolled': return `${d.ref.provider} connected to Morse.`;
    case 'conversation.queued': return 'You sent Morse a message; it runs when a turn is free, after workers\' questions.';
    case 'conversation.started': return 'Morse is considering your message.';
    case 'conversation.cancelled': return `Queued message cancelled: ${d.reason}`;
    case 'conversation.finished': return d.error ? `Your message got no reply: ${d.error}` : 'Morse replied in the discussion.';
    default: return event.type.replaceAll('.', ' ');
  }
}

export function operatorView(dir, { state, error = null, discovered = [], now = Date.now(), health = null, verified = null } = {}) {
  if (error) return { health: { label: 'Status unavailable', reason: error }, questions: [], sessions: [], activity: [], usage: null };
  const attention = attentionOf(state, { now });
  const projection = dir ? { ...attention, failures: [...attention.failures, ...storeFailures(dir)] } : attention;
  const sessions = Object.values(state?.sessions ?? {}).filter(s => s.status === 'active').map(s => ({ ...s.ref, connected: true,
    verified: verified?.has(s.ref.incarnation) ?? null, ask: true, boundaryMessages: s.ref.capabilities.includes('notice'), interactiveAnswer: s.ref.capabilities.includes('answer') }));
  for (const worker of discovered) if (!sessions.some(s => s.provider === worker.provider && s.native === (worker.native ?? worker.session))) sessions.push({ ...worker, connected: false, connection: worker.connection ?? 'Not connected to Morse', recovery: worker.recovery ?? 'Start a new session to connect.' });
  const recent = (state?.usage ?? []).filter(u => now - Date.parse(u.at) < 86_400_000);
  return { ...projection, health: health ?? hostHealth(dir, state, { now }), sessions,
    activity: (state?.activity ?? []).map(e => ({ ...e, text: activityText(e) })),
    usage: { turns: recent.filter(u => now - Date.parse(u.at) < 3_600_000).reduce((n,u) => n + u.turns, 0), limit: state?.grant?.limits.reasoning_turns_per_hour ?? 20,
      usd: recent.some(u => u.usd == null) ? null : recent.reduce((n,u) => n + u.usd, 0), dollarLimit: state?.grant?.limits.usd_per_day ?? 10 } };
}

export function sessionStatus(session) {
  if (!session.connected) return session.connection;
  if (session.verified === null) return 'Enrolled';
  return session.verified ? 'Live at last check' : 'Enrolled · process unverified';
}

/** MORSE's menu pane and `orbit morse overview`: the host's health, the waiting questions and the connected sessions. */
export function overviewText(view) {
  const enrolled = view.sessions.filter(s => s.connected).length;
  return [`Morse · ${view.health.label} · ${view.questions.length} questions · ${enrolled} enrolled session${enrolled === 1 ? '' : 's'}`, ...(view.health.reason ? [view.health.reason] : [])].join('\n');
}
