// morse_home.mjs: the pieces HOME and the Morse console are drawn from (docs/MORSE.md, "Operator surfaces").
// One pure view model over Morse's reduced state, and three renderers over that model:
//   statusLine  one line, for the HOME header or a pane's footer
//   homeBlock   HOME's MORSE section, as { full, compact } like HOME's other blocks (ops/for_you.mjs renderHome)
//   consolePane the Morse console: what needs you, what Morse is doing, what happened, and the side channel
//   needsYouItems  Morse's entries in HOME's NEEDS YOU list, in that list's own item shape
//   receiptLine    one question's receipts: asked ─ suggested ─ decided ─ delivered ─ applied
//   messagesPane   MESSAGES: every message, question and answer on record (lib/morse/messages.mjs exchanges), read only
// Nothing here reads a file, starts a reasoning turn or writes a record. Reading Morse is free and never interrupts it:
// the side channel only reports whether a message could be sent now, and why not. Spec: tests/morse-home.test.mjs.
import { operatorView, sessionStatus, transferWaits } from '../lib/morse/attention.mjs';
import { hostLive, staleAfterMs } from '../lib/morse/host.mjs';
import { grantProblem } from '../lib/morse/grant.mjs';
import { currentSuggestion } from '../lib/morse/answers.mjs';
import { conversationWaits, queuedMessages, questionTurnsPending } from '../lib/morse/discussion.mjs';
import { ACTION_CLASSES, DEFAULT_CONVERSATION_RESERVE, OPERATOR_CLASSES } from '../lib/morse/contracts.mjs';
import { palette, paint, reset, sgr, spinner, taskLink } from './style.mjs';
import { textCols } from './markdown_view.mjs';
import { fitRow } from './menu_sections.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const STAGES = { observe: 'suggestions only', answer: 'answers delegated questions', coordinate: 'coordinates work', transfer: 'coordinates transfers' };
/** Host health as hostHealth labels it, each with its glyph and role: the glyph carries the meaning under NO_COLOR. */
export const STATUS = {
  Running: { key: 'running', glyph: '●', role: 'ok', word: 'running' },
  Starting: { key: 'starting', glyph: '⠿', role: 'spinner', word: 'starting' },
  Stopped: { key: 'stopped', glyph: '○', role: 'dim', word: 'stopped' },
  Unresponsive: { key: 'unresponsive', glyph: '⚠', role: 'warn', word: 'unresponsive' },
  'Status unavailable': { key: 'unavailable', glyph: '✗', role: 'fail', word: 'status unavailable' },
  'Not started': { key: 'off', glyph: '·', role: 'dim', word: 'not started' },
};

const flat = s => String(s ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
const age = (ms) => ms < MIN ? `${Math.max(0, Math.round(ms / 1000))}s` : ms < 90 * MIN ? `${Math.round(ms / MIN)}m` : ms < 36 * HOUR ? `${Math.round(ms / HOUR)}h` : `${Math.round(ms / DAY)}d`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Host health without touching the process table: the journal's own liveness rule (hostLive). */
function pureHealth(state, now) {
  if (!state?.host || state.host.state !== 'running') return { label: 'Stopped', reason: state?.host?.reason ?? null };
  return hostLive(state, { now }) ? { label: 'Running', reason: null } : { label: 'Unresponsive', reason: 'Host heartbeat is overdue' };
}

function grantOf(state, now) {
  const g = state?.grant;
  if (!g) return { key: 'none', role: 'dim', text: 'no grant', revision: null };
  const revision = g.revision ?? null;
  if (g.revoked) return { key: 'revoked', role: 'fail', text: 'grant revoked', revision };
  const until = g.valid_until ? Date.parse(g.valid_until) : null;
  if (until !== null && until <= now) return { key: 'expired', role: 'fail', text: 'grant expired', revision, until: g.valid_until };
  if (until !== null && until - now < DAY) return { key: 'expiring', role: 'warn', text: `grant ends in ${age(until - now)}`, revision, workers: g.limits?.workers ?? null };
  return { key: 'active', role: 'ok', text: until === null ? 'grant active' : `grant to ${new Date(until).toISOString().slice(0, 10)}`, revision, workers: g.limits?.workers ?? null };
}

/** m:ss for what is running now; ages past an hour. */
const elapsed = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : age(ms); };

/** The activity NOW's `earlier` row names, each as a few words; ticks, heartbeats and enrolments are not actions. */
const EARLIER = {
  'turn.finished': (d) => (d.error ? 'a reasoning turn stopped early' : 'finished a reasoning turn'),
  'conversation.finished': (d) => (d.error ? 'your message got no reply' : 'replied to you'),
  'question.proposed': (d) => `suggested ${Object.values(d.proposal?.answers ?? {}).map(flat).join(' / ')}`,
  'question.decided': (d) => (d.by === 'operator' ? 'saved your answer' : 'answered under the grant'),
  'question.receipt': (d) => `answer ${flat(d.receipt?.stage)}`,
  'transfer.recorded': (d) => `transfer ${flat(d.ticket?.id)} ${flat(d.ticket?.state)}`,
  'message.accepted': (d) => (d.message?.from === 'morse' ? `sent ${shortAddress(d.message.to)} a ${flat(d.message.kind)}` : null),
  'guidance.recorded': () => 'recorded your guidance',
};

/**
 * What Morse is doing now, from the journal alone: a reasoning turn running before its deadline (lib/morse/turns.mjs),
 * else idle until the next tick (`host.beat` + `host.interval`). Ticks and deliveries are not journaled, so NOW never
 * claims them. `earlier` is the last two finished actions in the activity trail.
 */
function nowOf(state, running, now) {
  const earlier = [];
  for (const e of [...(state.activity ?? [])].reverse()) {
    const text = EARLIER[e.type]?.(e.data ?? {});
    if (text) earlier.push({ at: clock(e.at).slice(0, 5), text });
    if (earlier.length === 2) break;
  }
  const h = state.host ?? {};
  if (running) {
    const q = running.question ? state.questions?.[running.question]?.question : null;
    const about = running.purpose === 'conversation' ? 'your message · advice only' : running.purpose === 'question' ? (q?.task ?? 'a question') : flat(running.purpose);
    return { busy: true, kind: running.purpose, about, text: `busy · considering ${about}`, since: elapsed(now - Date.parse(running.at)), earlier, turn: running };
  }
  if (h.state !== 'running') return { busy: false, kind: 'stopped', text: 'the host is stopped · questions come to you', since: null, earlier };
  const beat = Date.parse(h.beat ?? h.started ?? '');
  if (Number.isFinite(beat) && now - beat > staleAfterMs(h.interval)) return { busy: false, kind: 'overdue', text: `no heartbeat for ${age(now - beat)} · the host may be stuck`, since: null, earlier };
  const next = Number.isFinite(beat) ? Math.max(0, Math.round((beat + (Number(h.interval) > 0 ? h.interval : 30) * 1000 - now) / 1000)) : null;
  return { busy: false, kind: 'idle', text: `idle between ticks${next === null ? '' : ` · next tick in ${next}s`}`, since: null, earlier };
}

/** The host's heartbeat: how long since it was seen, and whether that is past hostLive's limit (two ticks and a turn). */
function heartbeatOf(state, now) {
  const h = state.host ?? {};
  if (h.state !== 'running') return null;
  const beat = Date.parse(h.beat ?? h.started ?? '');
  if (!Number.isFinite(beat)) return null;
  return { ago: age(now - beat), ms: now - beat, overdue: now - beat > staleAfterMs(h.interval), after: age(staleAfterMs(h.interval)), pid: h.pid ?? null };
}

/**
 * Whether a message to Morse would run now, and why not. Conversation is advice and shares one reasoning slot with
 * question triage (lib/morse/turns.mjs), but it is never refused for being busy: it queues (lib/morse/discussion.mjs),
 * behind a running turn, workers' questions and the turns kept for them. `busy` and `queues` say why it would wait and,
 * where it can be known, when a turn frees; `blocked` is only an unreadable journal, no Morse or a grant problem.
 */
export function talkState(state, { now = Date.now(), error = null, reserve = DEFAULT_CONVERSATION_RESERVE, live = null } = {}) {
  if (error) return { key: 'blocked', reason: 'Morse records cannot be read' };
  if (!state) return { key: 'blocked', reason: 'Start Morse for this project first' };
  const problem = grantProblem(state, { now });
  if (problem) return { key: 'blocked', reason: problem };
  const turn = Object.values(state.turns ?? {}).find(t => t.state === 'running' && Date.parse(t.deadline) > now);
  if (turn) return { key: 'busy', reason: `Morse is considering a ${flat(turn.purpose)} request; a message queues behind it` };
  const queued = queuedMessages(state).length;
  if (queued) return { key: 'queues', reason: `${plural(queued, 'message')} queued ahead; yours run after worker questions` };
  const waits = conversationWaits(state, { now, reserve, live: live ?? hostLive(state, { now }) });
  if (waits) return { key: 'queues', reason: `${waits.reason}${waits.resumes ? `; talking resumes at ${clock(waits.resumes).slice(0, 5)}` : ''}`, resumes: waits.resumes ?? null };
  return { key: 'ready', reason: null };
}

/** The five receipts of one question, each true once it holds; closed without an answer stops the trail. */
export const RECEIPTS = ['asked', 'suggested', 'decided', 'delivered', 'applied'];
export function receiptsOf(state, q, now = Date.now()) {
  const suggested = Boolean(q.decision?.proposal) || (q.proposals ?? []).some(p => p.action === 'answer') || Boolean(currentSuggestion(state, q, now));
  return { asked: true, suggested, decided: Boolean(q.decision), delivered: ['delivered', 'applied'].includes(q.delivery), applied: q.delivery === 'applied',
    closed: ['closed', 'cancelled', 'stale'].includes(q.state) };
}

/**
 * Who wrote a block of text, so the console keeps the lanes visibly apart (operator decision, 2026-11-18): the
 * operator, Morse advising in conversation, Morse suggesting an answer, or a worker whose text is unverified.
 */
export const AUTHORS = Object.freeze({ you: 'you', advice: 'Morse · advice', suggestion: 'Morse · suggestion', worker: 'worker · unverified' });

/**
 * What Morse's decisions read, counted from the journal: the grant's revision, the guidance in force and the decisions
 * on record. Never a discussion: conversation is read by conversation only (docs/MORSE.md, "The lane rule").
 */
export function decisionsRead(state, now = Date.now()) {
  return { grant: state?.grant?.revision ?? null,
    guidance: Object.values(state?.guidance ?? {}).filter(n => !n.withdrawn && !(n.until && Date.parse(n.until) <= now)).length,
    decisions: Object.values(state?.questions ?? {}).filter(q => q.decision || q.corrections?.length).length };
}
export const decisionsReadLine = (d) => `decisions read: ${d.grant === null ? 'no grant' : `grant r${d.grant}`} · ${plural(d.guidance, 'guidance note')} · ${plural(d.decisions, 'decision')} · never discussions`;

/** The view model every Morse surface draws from. Pure: state, clock and (optionally) process health are injected. */
export function morseModel(state, { error = null, health = null, now = Date.now(), recent = 6, verified = null, reserve = DEFAULT_CONVERSATION_RESERVE } = {}) {
  const talk = talkState(state, { now, error, reserve });
  if (error || !state) {
    const label = error ? 'Status unavailable' : 'Not started';
    return { status: { ...STATUS[label], reason: error ?? null }, stage: null, grant: grantOf(null, now), budget: null, thinking: null, heartbeat: null, now: null,
      needs: [], handling: 0, sessions: { connected: 0, unconnected: 0 }, sessionList: [], transfers: [], waits: [], guidance: 0, trails: [], recent: [], talk, queue: [], upNext: [], decisions: decisionsRead(null, now) };
  }
  const h = health ?? pureHealth(state, now);
  const view = operatorView(null, { state, now, health: h, verified });
  const stageKey = state.settings?.stage ?? state.host?.stage ?? 'observe';
  const u = view.usage;
  const pct = u.limit ? Math.round(u.turns / u.limit * 100) : 0;
  const running = Object.values(state.turns ?? {}).find(t => t.state === 'running' && Date.parse(t.deadline) > now);
  const askerOf = q => `${q.provider ?? 'worker'} · ${q.task ?? 'project'}`;
  const needs = [
    ...view.failures.map(f => ({ id: f.id, kind: 'failure', urgent: true, glyph: '✗', role: 'fail', text: `${flat(f.kind)} ${flat(f.state)} · ${flat(f.target ?? '')}`.trim(), detail: flat(f.reason) })),
    ...view.questions.filter(q => q.operator).map(q => ({ id: q.id, kind: 'question', urgent: q.authority === 'operator' || q.class === 'failure',
      glyph: '✋', role: 'input', text: `${askerOf(q)} · ${flat(q.items[0]?.question)}`, age: age(now - Date.parse(q.opened)),
      author: AUTHORS.worker, task: q.task ?? null, permission: q.class === 'permission',
      suggestion: q.recommendation && q.authority !== 'operator' ? Object.values(q.recommendation.answers).map(flat).join(' / ') : null,
      detail: q.recommendation ? flat(q.recommendation.rationale) : flat(q.label) })),
    ...view.transfers.map(t => ({ id: t.id, kind: 'transfer', urgent: false, glyph: '⇄', role: 'accent', text: `transfer ${flat(t.state)} · ${flat(t.worktree)}`, detail: flat(t.reason) })),
  ];
  const grant = grantOf(state, now);
  // An expired or revoked grant answers nothing: renewing it is the operator's, so it stands in NEEDS YOU (SPEC.md, example 11).
  if (['expired', 'revoked'].includes(grant.key)) needs.unshift({ id: 'grant', kind: 'grant', urgent: true, glyph: '✗', role: 'fail', text: 'renew or replace the grant · Morse answers nothing until then',
    detail: `${grant.key === 'expired' ? `grant r${grant.revision} expired ${String(grant.until).slice(0, 10)}` : `grant r${grant.revision} revoked`} · questions go to FOR YOU` });
  const asking = new Set(view.questions.filter(q => q.operator).map(q => q.session));
  const moving = new Set(view.transfers.flatMap(t => [t.predecessor, t.successor]));
  return {
    status: { ...(STATUS[h.label] ?? STATUS['Status unavailable']), reason: h.reason ?? null },
    stage: { key: stageKey, text: STAGES[stageKey] ?? stageKey },
    grant,
    budget: { turns: u.turns, limit: u.limit, pct, usd: u.usd, dollarLimit: u.dollarLimit, atLimit: u.limit > 0 && u.turns >= u.limit, role: pct >= 100 ? 'fail' : pct >= 80 ? 'warn' : 'ok' },
    thinking: running ? { purpose: flat(running.purpose), question: running.question ?? null, for: age(now - Date.parse(running.at)) } : null,
    heartbeat: heartbeatOf(state, now),
    now: nowOf(state, running, now),
    needs,
    handling: view.questions.filter(q => !q.operator).length,
    // The enrolled sessions as the console's rail and SESSIONS list them: asking you, in a transfer, live, or enrolled.
    sessionList: view.sessions.filter(s => s.connected).map(s => {
      const glyph = asking.has(s.id) ? ['✋', 'input', 'asking you'] : moving.has(s.id) ? ['⇄', 'accent', 'in a transfer'] : s.verified ? ['●', 'ok', null] : ['○', 'dim', null];
      return { id: s.id, short: shortAddress(s.id), provider: s.provider, mode: s.mode, task: s.task ?? null, worktree: s.worktree ?? null, enrolled: s.enrolled ?? null,
        glyph: glyph[0], role: glyph[1], word: glyph[2] ?? sessionStatus(s).replace(/^./, c => c.toLowerCase()), status: sessionStatus(s).replace(/^./, c => c.toLowerCase()), asking: asking.has(s.id),
        receives: [s.boundaryMessages ? 'notices at turn boundaries' : null, s.interactiveAnswer ? 'answers' : null].filter(Boolean).join(' · ') || 'nothing from Morse' };
    }),
    transfers: view.transfers,
    waits: transferWaits(state, { now, after: 0 }),
    sessions: {
      verified: verified ? view.sessions.filter(s => s.verified).length : null,
      connected: view.sessions.filter(s => s.connected).length,
      unconnected: view.sessions.filter(s => !s.connected).length,
    },
    guidance: Object.values(state.guidance ?? {}).filter(n => !n.withdrawn && !(n.until && Date.parse(n.until) <= now)).length,
    trails: Object.values(state.questions ?? {}).sort((a, b) => Date.parse(b.question.opened) - Date.parse(a.question.opened)).slice(0, 3)
      .map(q => ({ id: q.question.id, task: q.question.task ?? 'project', text: flat(q.question.items[0]?.question), at: q.question.opened, receipts: receiptsOf(state, q, now) })),
    recent: view.activity.slice(-recent).reverse().map(e => ({ at: e.at, ago: age(now - Date.parse(e.at)), type: e.type, text: flat(e.text) })),
    talk,
    // The conversation queue (lib/morse/discussion.mjs), and what runs next: workers' questions first, then yours.
    queue: queuedMessages(state).map((c, i) => ({ id: c.id, discussion: c.discussion, position: i + 1, text: flat(c.text), age: age(now - Date.parse(c.queued)) })),
    upNext: [...questionTurnsPending(state, { now, live: hostLive(state, { now }) }).map(id => { const q = state.questions[id].question;
      return { kind: 'question', text: `question · ${shortAddress(q.session)} · ${flat(q.task ?? 'project')}` }; }),
    ...queuedMessages(state).map(c => ({ kind: 'you', text: `you · “${flat(c.text).slice(0, 40)}${flat(c.text).length > 40 ? '…' : ''}”` }))],
    decisions: decisionsRead(state, now),
  };
}

// ── rendering ── palette roles only; every state also has its glyph.
const rgb = role => `38;2;${palette[role].slice(1).match(/../g).map(v => parseInt(v, 16)).join(';')}`;
const tint = (role, text) => paint(rgb(role), text);
const bold = (role, text) => paint(`1;${rgb(role)}`, text);
const dot = tint('dim', ' · ');
const spread = (left, right, width) => {
  const gap = right ? width - textCols(left) - textCols(right) : -1;
  return gap >= 2 ? `${left}${' '.repeat(gap)}${right}` : left;
};
const fit = (line, width) => fitRow(line, width);
const heading = (title, right, width) => spread(bold('info', title), right ? tint('dim', right) : '', width);
const meter = (b, cells = 10) => {
  const n = Math.min(cells, Math.round(Math.min(b.pct, 100) / 100 * cells));
  return tint(b.role, '▌'.repeat(n)) + tint('border', '░'.repeat(cells - n));
};

/** One line: `📨 MORSE · ● running · suggestions only · 2 need you · 4/20 turns`. Parts drop from the right to fit. */
export function statusLine(m, { width = 80 } = {}) {
  const parts = [`${tint(m.status.role, m.status.glyph)} ${tint(m.status.key === 'running' ? 'secondary' : m.status.role, m.status.word)}`];
  if (m.stage) parts.push(tint('secondary', m.stage.text));
  if (m.needs.length) parts.push(bold('input', `${m.needs.length} need${m.needs.length === 1 ? 's' : ''} you`));
  if (m.thinking) parts.push(tint('spinner', `⠿ considering ${m.thinking.purpose}`));
  if (m.budget) parts.push(tint(m.budget.role, `${m.budget.turns}/${m.budget.limit} turns`));
  const head = `📨 ${bold('info', 'MORSE')}`;
  while (parts.length > 1 && textCols([head, ...parts].join(dot)) > width) parts.pop();
  return fit([head, ...parts].join(dot), width);
}

/** HOME's MORSE section. Compact is the one-line tally HOME collapses to in a short pane. */
export function homeBlock(m, { width = 80, rows = 3 } = {}) {
  const right = m.status.key === 'off' ? 'MORSE row to start' : [m.stage?.text, m.grant.text].filter(Boolean).join(' · ');
  const head = spread(`${bold('info', 'MORSE')}  ${tint(m.status.role, m.status.glyph)} ${tint('secondary', m.status.word)}`, tint('dim', right), width);
  const lines = [head];
  if (m.status.reason && m.status.key !== 'running') lines.push(`  ${tint('dim', m.status.reason)}`);
  for (const n of m.needs.slice(0, rows)) {
    const left = `  ${tint(n.role, n.glyph)} ${n.text}`;
    lines.push(spread(left, tint('dim', [n.suggestion ? `suggests ${n.suggestion}` : '', n.age].filter(Boolean).join(' · ')), width));
  }
  if (m.needs.length > rows) lines.push(`  ${tint('dim', `+ ${m.needs.length - rows} more · MORSE`)}`);
  const doing = [m.thinking ? tint('spinner', `⠿ considering ${m.thinking.purpose} · ${m.thinking.for}`) : '',
    m.handling ? tint('secondary', `${plural(m.handling, 'question')} in hand`) : '',
    tint('secondary', plural(m.sessions.connected, 'enrolled session'))].filter(Boolean);
  if (m.budget) lines.push(spread(`  ${doing.join(dot)}`, `${meter(m.budget, 8)} ${tint('dim', `${m.budget.turns}/${m.budget.limit}/h`)}`, width));
  const tally = [m.status.word, m.needs.length ? `${m.needs.length} need you` : '', m.thinking ? 'considering' : '',
    m.budget ? `${m.sessions.connected} enrolled` : ''].filter(Boolean);
  while (tally.length > 1 && textCols(`MORSE  ${m.status.glyph} ${tally.join(' · ')}`) > width) tally.pop();
  return { full: lines.map(l => fit(l, width)), compact: [fit(spread(bold('info', 'MORSE'), tint(m.needs.length ? 'input' : 'dim', `${m.status.glyph} ${tally.join(' · ')}`), width), width)] };
}

/** Key hints drop whole pairs from the right to fit, never cut mid-word; `esc back` is kept while anything fits. */
const hints = (parts, width) => {
  const keep = [...parts];
  while (keep.length > 1 && textCols(keep.join(' · ')) > width) keep.splice(keep.length - 2, 1);
  return keep.join(' · ');
};
/** HOME's NEEDS YOU takes Morse as one item per kind, urgent when any entry is the operator's alone (ops/for_you.mjs needsYou). */
export function needsYouItems(m) {
  const questions = m.needs.filter(n => n.kind === 'question'), failures = m.needs.filter(n => n.kind === 'failure');
  const items = [];
  if (failures.length) items.push({ urgent: true, glyph: '✗', role: 'fail', text: `Morse · ${plural(failures.length, 'action')} to check`, view: 'MORSE' });
  if (questions.length) {
    const yours = questions.filter(n => n.urgent).length;
    items.push({ urgent: yours > 0, glyph: '✋', role: 'input', text: `Morse · ${plural(questions.length, 'question')} need${questions.length === 1 ? 's' : ''} you${yours ? ` · ${yours} only you can decide` : ''}`, view: 'MORSE' });
  }
  if (m.status.key === 'unavailable') items.push({ urgent: true, glyph: '✗', role: 'fail', text: `Morse · ${m.status.word}`, view: 'MORSE' });
  return items;
}

/** One question's receipts in a line: filled where it holds, open where it does not yet. */
export function receiptLine(receipts) {
  if (receipts.closed) return tint('dim', '● asked ─ closed without a current answer');
  return RECEIPTS.map(r => tint(receipts[r] ? 'ok' : 'dim', `${receipts[r] ? '●' : '○'} ${r}`)).join(tint('dim', ' ─ '));
}

// ── MESSAGES: every message, question and answer Morse has a record of (lib/morse/messages.mjs exchanges) ──

/** A session address as a short name: `morse:claude:7c21…` reads `claude:7c21`; operator and morse stay as they are. */
export const shortAddress = (a) => { const m = String(a ?? '').match(/^morse:([^:]+):(.+)$/); return m ? `${m[1]}:${m[2].slice(0, 4)}` : flat(a ?? '-'); };
const KIND_ROLE = { ask: 'input', answer: 'ok', question: 'input', help: 'input', message: 'secondary', notice: 'secondary' };
const kindOf = (r) => (r.delivery === 'failed' ? { glyph: '✗ ', role: 'fail', text: 'failed' } : { glyph: '', role: KIND_ROLE[r.kind] ?? 'dim', text: r.kind });

/** The MESSAGES rows in the order given (oldest first), filtered by session (sender or recipient) and task: { id, label, detail, row }. */
export function messageRows(rows, { now = Date.now(), filter = {} } = {}) {
  return rows.filter(r => (!filter.session || r.from === filter.session || r.to === filter.session) && (!filter.task || r.task === filter.task))
    .map(r => ({ id: r.id, row: r, label: `${new Date(r.at).toISOString().slice(11, 16)}  ${shortAddress(r.from)} → ${shortAddress(r.to)}  ${kindOf(r).glyph}${kindOf(r).text}  ${flat(r.task ?? '-')}  ${age(now - Date.parse(r.at))}`,
      detail: [`${r.kind.toUpperCase()} · ${r.at} · ${r.id}`, `from ${flat(r.from)} (stamped by the broker)`, `to ${flat(r.to ?? '-')}`, `task ${flat(r.task ?? '-')}`,
        `BODY · ${Buffer.byteLength(r.body ?? '')} bytes`, flat(r.body), ...(r.why ? ['WHY', flat(r.why)] : []), 'RECEIPTS', flat(r.receipt),
        ...(r.trail ?? []).map(x => `${x.stage} ${x.at}${x.via ? ` via ${flat(x.via)}` : ''}`)].join('\n') }));
}

/** Word-wrap plain text into lines of at most `width` cells. */
const wrap = (text, width) => {
  const out = []; let line = '';
  for (const word of flat(text).split(' ')) {
    if (!word) continue;
    if (line && textCols(`${line} ${word}`) > width) { out.push(line); line = ''; }
    line = line ? `${line} ${word}` : word;
    while (textCols(line) > width) { out.push(line.slice(0, width)); line = line.slice(width); }
  }
  if (line) out.push(line);
  return out.length ? out : [''];
};
const pad = (s, n) => { const w = textCols(s.replace(/\x1b\[[0-9;]*m/g, '')); return w >= n ? s : s + ' '.repeat(n - w); };

const shortId = (id) => { const s = flat(id); return s.length > 9 ? `${s.slice(0, 8)}…` : s; };
const clock = (iso) => (iso ? new Date(iso).toISOString().slice(11, 19) : '');

/**
 * An exchange's receipt trail: the stages it passes, filled where they hold (as receiptLine draws a question's), then the
 * times. A message is sent ─ delivered; an answer decided ─ delivered ─ applied; a question asked ─ answered.
 */
function receiptTrail(r, width = 80) {
  if (r.delivery === 'failed') return [tint('fail', `✗ ${flat(r.receipt)}`)];
  if (r.delivery === 'superseded') return [tint('dim', `○ ${flat(r.receipt)}`)];
  const at = (stage) => r.trail?.find(x => x.stage === stage);
  const stages = r.kind === 'answer' ? [['decided', true], ['delivered', Boolean(at('delivered') || at('applied'))], ['applied', Boolean(at('applied'))]]
    : r.kind === 'ask' ? [['asked', true], [flat(r.receipt), !['open', 'proposed', 'escalated'].includes(r.receipt)]]
      : [['sent', true], ['delivered', r.delivery === 'delivered']];
  const glyphs = stages.map(([s, held]) => tint(held ? 'ok' : 'dim', `${held ? '●' : '○'} ${s}`)).join(tint('dim', ' ─ '));
  // The times, one receipt never split across lines: lines break between receipts.
  const lines = [];
  for (const entry of (r.trail ?? []).map(x => `${x.stage} ${clock(x.at)}${x.via ? ` via ${flat(x.via)}` : ''}`)) {
    if (lines.length && textCols(`${lines.at(-1)} · ${entry}`) <= width) lines[lines.length - 1] += ` · ${entry}`;
    else lines.push(entry);
  }
  return [glyphs, ...lines.map(l => tint('dim', l))];
}

/** One exchange's detail: who, to whom, its task, its body as data, why (an answer's rationale) and its receipts. */
function messageDetail(r, width, { spaced = true } = {}) {
  if (!r) return [tint('dim', 'nothing selected')];
  const field = (k, v) => `${tint('info', k.padEnd(8))} ${v}`;
  const gap = spaced ? [''] : [];
  return [`${bold('info', r.kind.toUpperCase())}${tint('dim', ` · ${clock(r.at)} · ${shortId(r.id)}`)}`,
    field('from', `${tint('spinner', shortAddress(r.from))} ${tint('dim', '(stamped by the broker)')}`),
    field('to', tint('warn', flat(r.to ?? '-'))),
    field('task', flat(r.task ?? '-')),
    ...(r.question ? [field('answers', shortId(r.question))] : []),
    ...gap,
    `${bold('info', 'BODY')}${tint('dim', ` · ${Buffer.byteLength(r.body ?? '')} bytes of 4 KB`)}`,
    ...wrap(r.body, Math.max(8, width - 2)).map(l => `  ${l}`),
    ...(r.why ? [...gap, bold('info', 'WHY'), ...wrap(r.why, Math.max(8, width - 2)).map(l => `  ${tint('secondary', l)}`)] : []),
    ...gap,
    bold('info', 'RECEIPTS'),
    ...receiptTrail(r, width - 2).map(l => `  ${l}`)];
}

/**
 * The MESSAGES view: a header with the log's size against its cap and the filter, one row per exchange (time, sender →
 * recipient, kind, task), newest first, the selected one's detail (beside the list from 100 columns, below it under),
 * and the keys. `selected` counts from the newest.
 * Read only; drawn from the records it is given, so redrawing reads nothing. `older` is true when rows older than the
 * live journal are in the message log and not loaded yet. Bounded to width × height.
 */
/** The exchange MESSAGES shows as selected (newest first, as messagesPane draws them), or null with none: what y copies. */
export function selectedExchange(rows, selected = 0, { now = Date.now(), filter = {} } = {}) {
  const shown = messageRows(rows, { now, filter }).reverse();
  return shown.length ? shown[Math.min(Math.max(0, selected ?? 0), shown.length - 1)].row : null;
}

export function messagesPane(rows, { width = 80, height = 24, selected = null, filter = {}, now = Date.now(), log = null, older = false, notice = null } = {}) {
  // Newest first, as the artboard draws it; older records sit below, then the message log past them.
  const shown = messageRows(rows, { now, filter }).reverse();
  const index = shown.length ? Math.min(Math.max(0, selected ?? 0), shown.length - 1) : -1;
  const filterText = `filter: ${filter.session ? shortAddress(filter.session) : 'all sessions'} · ${filter.task ? flat(filter.task) : 'all tasks'}`;
  const logText = log ? ` · log ${log.size} of ${log.capText}` : '';
  const head = [spread(`📨 ${bold('info', 'MORSE')}${dot}${bold('info', 'MESSAGES')}${tint('dim', ` · read only · ${plural(shown.length, 'exchange')}${logText}`)}`, tint('dim', filterText), width), tint('border', '─'.repeat(width))];
  const foot = [tint('border', '─'.repeat(width)), ...(notice ? [fit(flat(notice), width)] : []),
    tint('dim', hints(['↑↓ move', '/ filter', 'f session', 'k task', ...(shown.length ? ['y copy'] : []), ...(older ? ['pgdn older'] : []), 'esc back'], width))];
  const room = Math.max(0, height - head.length - foot.length);
  const side = width >= 100;
  const listWidth = side ? Math.floor(width * 0.58) : width;
  const detailWidth = side ? width - listWidth - 3 : width;
  const cols = { time: 7, addr: Math.max(8, Math.min(15, Math.floor((listWidth - 22) / 3))) };
  const rowLine = (s, i) => {
    const r = s.row, k = kindOf(r), mark = i === index ? tint('accent', '▶ ') : '  ';
    const line = `${mark}${tint(i === index ? 'accent' : 'dim', new Date(r.at).toISOString().slice(11, 16))}  ${tint('spinner', pad(shortAddress(r.from), cols.addr))}${tint('dim', '→ ')}${tint('secondary', pad(shortAddress(r.to), cols.addr))}${tint(k.role, pad(`${k.glyph}${k.text}`, 9))}${flat(r.task ?? '-')}`;
    return fit(line, listWidth);
  };
  const header = tint('dim', fit(`  time   ${'from'.padEnd(cols.addr)}  ${'to'.padEnd(cols.addr)}${'kind'.padEnd(9)}task`, listWidth));
  // Stacked, the list takes up to half the room: its header, at least one row (or the empty line) and the older note.
  const listRoom = side ? room : Math.min(room, Math.max(2, Math.min(Math.max(shown.length, 1) + 1 + (older ? 1 : 0), Math.floor(room / 2))));
  const visible = Math.max(0, listRoom - 1 - (older ? 1 : 0));
  const start = Math.max(0, Math.min(index - visible + 1, shown.length - visible));
  const list = [header, ...(shown.length ? shown.slice(start, start + visible).map((s, i) => rowLine(s, start + i)) : [`  ${tint('ok', '✓')} ${tint('secondary', 'no messages on record')}`]),
    ...(older ? [tint('dim', fit('  older than the live journal: pgdn reads the message log', listWidth))] : [])];
  const detail = messageDetail(index >= 0 ? shown[index].row : null, detailWidth, { spaced: side }).map(l => fit(l, detailWidth));
  let body;
  if (side) {
    body = Array.from({ length: room }, (_, i) => `${pad(list[i] ?? '', listWidth)} ${tint('border', '│')} ${detail[i] ?? ''}`);
  } else {
    body = [...list.slice(0, listRoom), ...(room > listRoom ? [tint('border', '─'.repeat(width))] : []), ...detail].slice(0, room);
  }
  return [...head, ...body, ...foot].slice(0, Math.max(0, height)).map(l => fit(l, width)).join('\n') + '\n';
}

/** The lane bar: talk is advice, answer and guidance write records and always pass through a review screen. */
export const LANES = [{ key: 't', lane: 'talk', glyph: '›', text: 'talk' }, { key: 'enter', lane: 'answer', glyph: '✋', text: 'answer' }, { key: 'g', lane: 'guidance', glyph: '≡', text: 'guidance' }];
export function laneBar(active = 'talk', width = 80, focus = 'm focus HOME') {
  const parts = LANES.map(l => l.lane === active ? bold('accent', `[${l.glyph} ${l.text} ${l.key}]`) : tint('secondary', ` ${l.glyph} ${l.text} ${tint('dim', l.key)} `));
  return fit(spread(parts.join(' '), focus ? tint('accent', focus) : '', width), width);
}

/**
 * The pending question a talk message names, by its id or its task, or null: { id, task }. The console says the
 * message does not answer it and offers the answer lane; the message itself stays a message (AC6, EN-MWLHOZK9WX26).
 */
export function namesQuestion(text, state) {
  const words = new Set(String(text ?? '').toUpperCase().split(/[^A-Z0-9-]+/).filter(Boolean));
  const said = String(text ?? '');
  for (const q of Object.values(state?.questions ?? {})) {
    if (!['open', 'proposed', 'escalated'].includes(q.state)) continue;
    const task = q.question.task;
    if (said.includes(q.question.id) || (task && (words.has(task.toUpperCase()) || [...words].some(w => w.length >= 6 && task.toUpperCase().startsWith(w) && /^[A-Z]+-[A-Z0-9]+/.test(w)))))
      return { id: q.question.id, task: task ?? null };
  }
  return null;
}

/** The talk lane's caption, always on while it shows: talk is advice and writes no record. */
export const TALK_CAPTION = 'advice only · records nothing · changes no grant, rule or answer';

// ── the console (T-MWRO4WZKCKM5; design/handoffs/T-MWRO4WZKCKM5, artboards 2a and 1b) ──
// Conversation first: the header and its heartbeat, the NOW strip, the view bar, the stream beside a rail (NEEDS YOU,
// SESSIONS, KEYS), and the composer with its three lanes. Each piece is pure over the model, the journal state and the
// console's own UI state (ops/morse_console.mjs keeps that), and bounded to its width.

const rgbOf = (hex) => hex.slice(1).match(/../g).map(v => parseInt(v, 16)).join(';');
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)/g;
const plainText = (s) => String(s).replace(ANSI, '');
const padCols = (s, n) => `${s}${' '.repeat(Math.max(0, n - textCols(s)))}`;
const toRight = (s, width) => `${' '.repeat(Math.max(0, width - textCols(s)))}${s}`;
const hhmm = (iso) => clock(iso).slice(0, 5);
// Task ids link to their task file (ops/style.mjs taskLink): only the id Orbit put first in a row, never worker text.
const linkTask = (text, task, links) => (task && String(text).includes(task) ? String(text).replace(task, taskLink(task, links)) : text);

/** A row on a background colour, put back after every reset inside it and filled to `width`. Plain without colour. */
export function onBackground(line, width, colour = palette.band) {
  const fill = ' '.repeat(Math.max(0, width - textCols(line)));
  const on = sgr(`48;2;${rgbOf(colour)}`);
  return on ? `${on}${String(line).split(reset).join(`${reset}${on}`)}${fill}${reset}` : `${line}${fill}`;
}
/** Reverse video in a role while `on`: a waiting question's flash (SPEC.md §5). The glyph and the word carry it without colour. */
const flashed = (role, text, on) => (on ? paint(`1;7;${rgb(role)}`, text) : bold(role, text));

/** What a conversation turn read (lib/morse/discussion.mjs, configuration.reads), as the reply's `read …` row says it. */
export function readsText(r) {
  if (!r) return 'read: not recorded';
  return `read ${[r.grant == null ? 'no grant' : `grant r${r.grant}`, plural(r.guidance ?? 0, 'guidance note'), plural(r.decisions ?? 0, 'decision'),
    r.waiting ? plural(r.waiting, 'waiting question') : null, r.task ?? null, ...(r.sessions ?? []).map(shortAddress), r.attachments ? plural(r.attachments, 'file') : null].filter(Boolean).join(' · ')}`;
}

/** The header: `📨 MORSE · ● running · seen 12s ago`, and the grant's revision on the right (p opens GRANT). */
export function consoleHeader(m, { width = 80, grant: showGrant = true } = {}) {
  const parts = [`${tint(m.status.role, m.status.glyph)} ${tint('secondary', m.status.word)}`];
  if (m.heartbeat) parts.push(tint(m.heartbeat.overdue ? 'fail' : 'dim', `seen ${m.heartbeat.ago} ago`));
  else if (m.status.reason) parts.push(tint('dim', flat(m.status.reason)));
  if (!showGrant) return fit(`📨 ${bold('info', 'MORSE')}${dot}${parts.join(dot)}`, width);
  const g = m.grant ?? { key: 'none' };
  const grant = g.key === 'none' ? tint('dim', 'no grant') : tint(['expired', 'revoked'].includes(g.key) ? 'fail' : 'dim', `grant r${g.revision ?? '?'}${g.key === 'expired' ? ' · expired' : g.key === 'revoked' ? ' · revoked' : ''}`);
  return fit(spread(`📨 ${bold('info', 'MORSE')}${dot}${parts.join(dot)}`, grant, width), width);
}

/**
 * NOW, on its band. Two rows in the console: what Morse is doing, how long, the hour's turns and the day's spend; then
 * `earlier` and the last two finished actions. One row in the MORSE row's preview (1b), with the heartbeat's age.
 */
export function nowStrip(m, { width = 80, rows = 2, frame = 0 } = {}) {
  const n = m.now;
  const glyph = n?.busy ? tint('spinner', spinner[frame % spinner.length]) : tint('dim', '○');
  const doing = `${bold('info', 'NOW')}  ${glyph} ${tint(n?.busy ? 'foreground' : 'secondary', n ? n.text : m.status.word)}${n?.since ? tint('dim', `  ${n.since}`) : ''}`;
  if (rows === 1) {
    const seen = m.heartbeat ? tint(m.heartbeat.overdue ? 'fail' : 'dim', `host seen ${m.heartbeat.ago}`) : '';
    return [onBackground(fit(spread(doing, seen, width), width), width)];
  }
  const b = m.budget;
  const right = b ? `${tint('dim', 'turns ')}${meter(b)} ${tint(b.role, `${b.turns}/${b.limit}`)}  ${tint('dim', b.usd == null ? 'cost unknown' : `$${b.usd.toFixed(2)}/$${b.dollarLimit}`)}` : '';
  const earlier = b?.atLimit ? tint('warn', `at ${b.limit} turns this hour: new turns wait for the hour to roll; questions wait in FOR YOU`)
    : `${tint('dim', 'earlier')}  ${n?.earlier?.length ? n.earlier.map((e, i) => tint(i ? 'dim' : 'secondary', `${e.at}  ${e.text}`)).join('   ') : tint('dim', 'nothing yet')}`;
  return [onBackground(fit(spread(doing, right, width), width), width), onBackground(fit(spread(earlier, tint('dim', 'w details'), width), width), width)];
}

/** The views, each with its key; the selected one in brackets, so it reads without colour too. */
export const VIEWS = Object.freeze([['console', 'c'], ['sessions', 's'], ['messages', 'v'], ['activity', 'a'], ['grant', 'p']]);
export function viewBar(view = 'console', width = 80) {
  const tabs = VIEWS.map(([v, k]) => (v === view ? onBackground(bold('accent', `[${v} ${k}]`), 0, palette.selected) : ` ${tint('secondary', v)} ${tint('dim', k)} `));
  return fit(spread(tabs.join(' '), `${tint('accent', '?')} ${tint('dim', 'keys')}`, width), width);
}

const TRANSFER_WORDS = { requested: 'requested', pausing: 'waiting for the owner to release', stopped: 'stopped', assigned: 'waiting for the successor', acknowledged: 'finished', aborted: 'aborted' };

/**
 * The stream: the discussion's turns and, from the journal, the questions, decisions, Morse's messages to sessions and
 * transfers of the last day, oldest first. `yours` is the ids of questions waiting on the operator. A message that names
 * a question still waiting carries `warn` (namesQuestion): talk never answers it.
 */
export function streamItems(state, turns = [], { now = Date.now(), window = DAY, yours = new Set() } = {}) {
  const items = [];
  const recent = (iso) => Date.parse(iso) >= now - window;
  const asked = Object.fromEntries(turns.map(t => [t.id, t]));
  for (const t of turns) {
    if (t.state === 'cancelled') continue;
    if (t.speaker === 'morse') {
      const from = asked[String(t.id).replace(/-reply$/, '')];
      items.push({ kind: 'morse', id: t.id, at: t.at, text: t.text, reads: (from?.turn && state?.turns?.[from.turn]?.configuration?.reads) || null });
      continue;
    }
    items.push({ kind: 'you', id: t.id, at: t.at, text: t.text, state: t.state, sessions: state?.conversations?.[t.id]?.sessions ?? [], warn: state ? namesQuestion(t.text, state) : null });
    if (t.state === 'pending') items.push({ kind: 'considering', id: `${t.id}-considering`, at: t.at });
  }
  for (const q of Object.values(state?.questions ?? {})) {
    const question = q.question;
    if (!recent(question.opened) && !(q.decision && recent(q.decision.at))) continue;
    const suggestion = currentSuggestion(state, q, now);
    const answer = q.decision ? Object.values(q.decision.answers ?? {}).map(flat).join(' / ') : null;
    const closed = ['closed', 'cancelled', 'stale'].includes(q.state);
    items.push({ kind: 'question', id: question.id, at: question.opened, asker: shortAddress(question.session), task: question.task ?? null, text: flat(question.items?.[0]?.question),
      suggestion: suggestion?.action === 'answer' ? Object.values(suggestion.answers).map(flat).join(' / ') : null,
      status: q.decision ? `${q.decision.by === 'operator' ? 'you' : 'Morse'} answered ${answer}` : closed ? `closed · ${q.state}` : yours.has(question.id) ? 'waiting for you' : 'Morse has it' });
    if (q.decision) items.push({ kind: 'decided', id: `${question.id}-decided`, at: q.decision.at, by: q.decision.by, task: question.task ?? 'project', answer, receipts: receiptsOf(state, q, now) });
  }
  for (const e of Object.values(state?.messages ?? {})) {
    const msg = e.message;
    if (msg.from !== 'morse' || !recent(msg.at)) continue;
    items.push({ kind: 'sent', id: msg.id, at: msg.at, to: shortAddress(msg.to ?? msg.purpose), what: msg.kind, body: flat(msg.body), delivered: e.delivery === 'delivered' });
  }
  for (const t of Object.values(state?.transfers ?? {})) {
    const changed = (state.activity ?? []).findLast(x => x.type === 'transfer.recorded' && x.data?.ticket?.id === t.id)?.at ?? t.requested;
    if (!recent(changed)) continue;
    items.push({ kind: 'transfer', id: t.id, at: changed, text: `transfer ${t.id} ${TRANSFER_WORDS[t.state] ?? t.state} · ${shortAddress(t.predecessor)} → ${shortAddress(t.successor)}` });
  }
  return items.map((x, i) => ({ x, i })).sort((a, b) => (Date.parse(a.x.at) - Date.parse(b.x.at)) || a.i - b.i).map(({ x }) => x);
}

/** One stream item as its lines: bubbles for you and Morse, bands for questions, single rows for the rest. */
function itemLines(i, width) {
  const time = tint('dim', hhmm(i.at));
  if (i.kind === 'you') {
    const inner = [...(i.sessions?.length ? [tint('secondary', `+ attached ${i.sessions.map(shortAddress).join(', ')}`)] : []), ...wrap(i.text, Math.max(8, Math.min(64, width - 12))).map(l => tint('foreground', l))];
    const w = Math.min(width, Math.max(...inner.map(textCols)) + 4);
    const state = i.state === 'queued' ? ' · queued' : i.state === 'failed' ? ' · no reply' : '';
    return [...inner.map(l => toRight(onBackground(`  ${l}`, w, palette.selected), width)), toRight(tint('dim', `${AUTHORS.you} · ${hhmm(i.at)}${state}`), width),
      ...(i.warn ? [toRight(`${tint('warn', '⚠')} ${tint('secondary', `${flat(i.warn.task ?? i.warn.id)} is still waiting: talk never answers a question`)}`, width)] : [])];
  }
  if (i.kind === 'morse' || i.kind === 'considering') {
    const thinking = i.kind === 'considering';
    const body = thinking ? [tint('spinner', '⠿ considering your message')] : wrap(i.text, Math.max(8, Math.min(76, width - 4))).map(l => tint('foreground', l));
    const foot = thinking ? null : `${tint('dim', readsText(i.reads))}${tint('dim', ' · ')}${tint('accent', 'd draft guidance')}`;
    const w = Math.min(width, Math.max(...body.map(textCols), foot ? textCols(foot) : 0) + 4);
    const [h, v, role] = thinking ? ['┄', '┆', 'spinner'] : ['─', '│', 'border'];
    const row = (s) => `${tint(role, v)} ${padCols(fit(s, w - 4), w - 4)} ${tint(role, v)}`;
    return [`${bold(thinking ? 'spinner' : 'ok', 'Morse')}${tint('dim', `${thinking ? '' : ` · ${AUTHORS.advice.replace(/^Morse · /, '')}`} · ${hhmm(i.at)}`)}`,
      tint(role, `╭${h.repeat(w - 2)}╮`), ...body.map(row), ...(foot ? [row(foot)] : []), tint(role, `╰${h.repeat(w - 2)}╯`)];
  }
  if (i.kind === 'question') {
    return [spread(`${bold('input', '✋ question')}${tint('dim', ` · ${i.asker} · ${i.task ?? 'project'} · ${AUTHORS.worker}`)}`, time, width),
      ...wrap(i.text, Math.max(8, width - 2)).map(l => `  ${tint('foreground', l)}`),
      `  ${i.suggestion ? `${tint('ok', `↩ ${AUTHORS.suggestion} · ${i.suggestion}`)}  ` : ''}${tint(i.status === 'waiting for you' ? 'input' : 'dim', i.status)}`].map(l => onBackground(fit(l, width), width));
  }
  if (i.kind === 'sent') {
    return [spread(`${tint('spinner', '→')} ${tint('spinner', `Morse to ${i.to}`)}${tint('dim', `  ${i.what}`)}`, `${tint(i.delivered ? 'ok' : 'dim', i.delivered ? '● delivered' : '○ pending')}${tint('dim', ' · ')}${time}`, width),
      ...wrap(i.body, Math.max(8, width - 3)).slice(0, 3).map(l => `   ${tint('secondary', l)}`)];
  }
  if (i.kind === 'transfer') return [spread(`${tint('accent', '⇄')} ${tint('secondary', i.text)}`, time, width)];
  if (i.kind === 'decided') return [spread(`${tint('ok', '✓')} ${tint('secondary', `${i.by === 'operator' ? 'you' : 'Morse'} answered ${i.task}: ${i.answer}`)}`, time, width), `   ${receiptLine(i.receipts)}`];
  return [];
}

/** The stream as tagged lines, { id, n, line }: n is the line within its item (-1 the blank row before it), what scrolling anchors to. */
export function streamLayout(items, { width = 80 } = {}) {
  const out = [];
  for (const i of items) {
    if (out.length) out.push({ id: i.id, n: -1, line: '' });
    itemLines(i, width).forEach((line, n) => out.push({ id: i.id, n, line: fit(line, width) }));
  }
  return out;
}

/**
 * The visible part of the stream, `height` rows. With no anchor it shows the newest; anchored (the operator scrolled
 * up), the anchored line stays the top row whatever arrives below it. Edges with more beyond them are drawn dim.
 */
export function streamWindow(layout, { height = 10, anchor = null } = {}) {
  const bottom = Math.max(0, layout.length - height);
  let start = bottom;
  if (anchor) { const at = layout.findIndex(l => l.id === anchor.id && l.n === anchor.n); if (at >= 0) start = Math.min(at, bottom); }
  const shown = layout.slice(start, start + height).map(l => l.line);
  const atBottom = start >= bottom;
  for (const k of start > 0 ? [0, 1] : []) if (shown[k] !== undefined) shown[k] = tint('dim', plainText(shown[k]));
  for (const k of atBottom ? [] : [shown.length - 1, shown.length - 2]) if (k >= 0 && shown[k] !== undefined) shown[k] = tint('dim', plainText(shown[k]));
  return { lines: [...Array(Math.max(0, height - shown.length)).fill(''), ...shown], start, atBottom };
}

/** The anchor `delta` rows from where the window is now (negative scrolls up), or null back at the newest. */
export function scrollAnchor(layout, { height = 10, anchor = null, delta = 0 } = {}) {
  const { start } = streamWindow(layout, { height, anchor });
  const bottom = Math.max(0, layout.length - height);
  const next = Math.max(0, Math.min(bottom, start + delta));
  return next >= bottom ? null : { id: layout[next].id, n: layout[next].n };
}

/**
 * What the console and the row's preview list under NEEDS YOU: the model's needs less its transfers, which are Morse's
 * to carry (they show in the stream and IN HAND). Transfers come last in `needs`, so a selection index still holds.
 */
const needsOperator = (m) => (m.needs ?? []).filter(n => n.kind !== 'transfer');

/** The rail: NEEDS YOU (flashing while a question waits), the enrolled SESSIONS, and the KEYS that matter most. */
export function rail(m, { width = 40, flash = false, selected = 0, links = {} } = {}) {
  const head = (title, right, alert = false) => [spread(alert ? flashed('input', title, flash) : bold('info', title), right ? tint('dim', right) : '', width), tint('border', '─'.repeat(width))];
  const yours = needsOperator(m);
  const waiting = yours.some(n => n.kind === 'question');
  const needs = m.status.key === 'unavailable' ? [`  ${tint('fail', '✗')} ${tint('secondary', `status unavailable: ${flat(m.status.reason)}`)}`]
    : yours.length ? yours.slice(0, 4).flatMap((n, i) => [`${i === selected ? tint('accent', '▶ ') : '  '}${tint(n.role, n.glyph)} ${linkTask(n.text, n.task, links)}`,
      `     ${tint('dim', [n.permission ? 'permission · only you decide' : n.suggestion ? `suggests ${n.suggestion}` : n.detail, n.age].filter(Boolean).join(' · '))}`])
      : [`  ${tint('ok', '✓')} ${tint('secondary', 'nothing needs you')}`];
  if (yours.length > 4) needs.push(`  ${tint('dim', `+ ${yours.length - 4} more · ↑↓`)}`);
  const list = m.sessionList ?? [];
  const sessions = list.length ? list.slice(0, 6).map(s => `  ${s.asking ? flashed('input', s.glyph, flash) : tint(s.role, s.glyph)} ${(s.asking ? flashed('input', s.short, flash) : tint('info', s.short))}${' '.repeat(Math.max(1, 13 - textCols(s.short)))}${tint('foreground', padCols(flat(s.task ?? 'project').slice(0, 10), 11))}${tint('secondary', s.word)}`)
    : [`  ${tint('dim', '○ no enrolled sessions')}`];
  if (list.length > 6) sessions.push(`  ${tint('dim', `+ ${list.length - 6} more · s all`)}`);
  const keys = [['t', 'talk to Morse'], ['enter', 'answer the selected question'], ['g', 'new guidance'], ['esc', 'back · close the console']].map(([k, t]) => `  ${tint('accent', k.padEnd(6))}${tint('secondary', t)}`);
  const counts = m.sessions?.verified == null ? `${list.length} enrolled` : `${m.sessions.verified} live · ${m.sessions.connected - m.sessions.verified} unverified`;
  return [...head('NEEDS YOU', yours.length ? String(yours.length) : '', waiting), ...needs, '', ...head('SESSIONS', counts), ...sessions, '', ...head('KEYS', '? all'), ...keys].map(l => fit(l, width));
}

/**
 * The composer: the lane chips, then the lane. Talk: the input (t starts it), up to three suggested questions and its
 * caption. Answer: the options with Morse's suggestion marked, then the review that saves the decision. Guidance: the
 * note, then its conflict review. `c` is the console's state for the lane (ops/morse_console.mjs).
 */
export function composerLines(c = {}, { width = 80 } = {}) {
  const lane = c.lane ?? 'talk';
  const lines = [tint('border', '─'.repeat(width)), laneBar(lane, width, c.attached?.length ? `+ ${c.attached.map(shortAddress).join(', ')} · ctrl-u detach` : (c.focus ?? ''))];
  if (lane === 'answer' && c.answer) {
    const a = c.answer;
    lines.push(`${tint('secondary', `${a.asker} · ${a.task ?? 'project'} · ${flat(a.text)}`)}  ${tint('dim', AUTHORS.worker)}`);
    if (a.step === 'review') {
      const differs = a.suggestion && a.choice !== a.suggestion ? ` · differs from Morse's suggestion (${a.suggestion})` : a.suggestion ? " · Morse's suggestion" : '';
      lines.push(bold('info', 'REVIEW · this saves a decision'),
        onBackground(`  ${tint('info', 'answer')}  ${bold('foreground', a.choice || '(empty: type an answer first)')}${tint('dim', differs)}`, width),
        ...(a.drafted ? [`  ${tint('dim', "drafted from Morse's reply · saved, it is your answer")}`] : []),
        `  ${tint('info', 'goes to')}  ${tint('secondary', `${a.asker} at its next turn boundary · cannot be unsent once delivered`)}`,
        spread(tint('warn', 'writes a decision'), `${tint('dim', 'esc change')}   ${bold('accent', 'enter save decision')}`, width));
    } else {
      a.options.forEach((o, i) => {
        const row = `${i === a.index ? tint('accent', '▶ ') : '  '}${tint(o.own ? 'dim' : 'foreground', o.label)}${o.suggested ? tint('ok', '  ↩ Morse suggestion') : ''}`;
        lines.push(i === a.index ? onBackground(row, width, palette.selected) : row);
      });
      if (a.step === 'own') lines.push(`${bold('accent', '›')} ${flat(a.own)}${tint('accent', '▏')}`);
      lines.push(tint('warn', 'writes a decision · you review it before it is saved'),
        tint('dim', a.step === 'own' ? 'type your answer, then enter · esc back' : "↑↓ choose · enter review · d use Morse's last reply · esc leave waiting"));
    }
  } else if (lane === 'guidance' && c.guidance) {
    const g = c.guidance;
    if (g.step === 'review') {
      lines.push(bold('info', g.applicable.length ? `REVIEW · ${plural(g.applicable.length, 'note')} already ${g.applicable.length === 1 ? 'applies' : 'apply'} · replace in the full form` : 'REVIEW · no notes apply · Morse reads it from the next decision'),
        `  ${tint('warn', '≡')} ${tint('foreground', flat(g.text))}`, ...g.applicable.slice(0, 3).map(t => `    ${tint('dim', flat(t))}`),
        spread(tint('warn', 'writes standing guidance · cannot widen the grant or a rule'), `${tint('dim', 'esc change')}   ${bold('accent', g.applicable.length ? 'enter full form' : 'enter save guidance')}`, width));
    } else {
      lines.push(`${tint('warn', '≡')} ${flat(g.text)}${tint('accent', '▏')}`, tint('dim', `scope project · until you withdraw it · replaces none · ${g.source}`),
        tint('warn', 'writes standing guidance · cannot widen the grant or a rule'), tint('dim', 'enter review conflicts · ctrl-e full form (task, expiry, replaces) · esc cancel'));
    }
  } else {
    if (c.queue) lines.push(tint('spinner', `⏸ ${c.queue} queued · after the question turn · x cancel`));
    const idle = c.talkKey && c.talkKey !== 'ready' ? `${c.talkKey === 'blocked' ? '·' : '⏸'} ${flat(c.talkReason)}` : 't to talk · ask about the sessions, a task or a question · @id attaches a session';
    lines.push(c.sending ? tint('spinner', '⠿ Morse is considering your message…') : c.typing ? `${bold('accent', '›')} ${flat(c.input)}${tint('accent', '▏')}` : `${bold('accent', '›')} ${tint('dim', idle)}`);
    if ((!c.typing || !c.input) && c.suggestions?.length) lines.push(c.suggestions.slice(0, 3).map((s, i) => `${tint('accent', String(i + 1))} ${tint('secondary', s)}`).join('   '));
    const keys = c.typing ? 'enter send · @id attach · esc stop typing' : c.hint ? `enter answers ${flat(c.hint.task ?? c.hint.id)} · t type · ? keys` : 't type · enter answer · g guidance · ? keys';
    // The caption shortens before the keys give way: talk saying it records nothing is never dropped.
    const caption = textCols(TALK_CAPTION) + textCols(keys) + 2 <= width ? TALK_CAPTION : 'advice only · records nothing';
    lines.push(spread(tint('dim', caption), tint('dim', keys), width));
  }
  if (c.notice) lines.push(tint(c.lane === 'talk' || !c.lane ? 'dim' : 'warn', flat(c.notice)));
  return lines.map(l => fit(l, width));
}

/** `?`: every key, grouped by what it does. Read only. */
export function keysPanel({ width = 48 } = {}) {
  const k = (key, text) => `  ${tint('accent', key.padEnd(7))}${tint('secondary', text)}`;
  return [spread(bold('info', 'KEYS'), tint('dim', 'esc close'), width), tint('border', '─'.repeat(width)),
    bold('info', 'views'), k('c', 'console'), k('s', 'sessions'), k('v', 'messages'), k('a', 'activity'), k('p', 'grant · what Morse may do'), k('w', 'what Morse is doing'),
    k(',', 'the Morse panel'), k('m', 'focus HOME'), k('esc', 'back to console · close'), '',
    bold('info', 'talk · advice, records nothing'), k('t', 'start typing'), k('enter', 'send (while typing)'), k('@id', 'attach a session'), k('1 2 3', 'ask a suggested question'),
    k('n', 'new discussion'), k('o', 'open what the last reply read'), k('pgup', 'scroll up · G the newest'), k('esc', 'stop typing'), '',
    bold('info', 'writes, each after a review'), k('enter', 'answer the selected question'), k('g', 'new guidance'), k('d', 'draft guidance from a reply'), '',
    tint('dim', '? toggles this panel from any view')].map(l => fit(l, width));
}

/** `w`: WHAT MORSE IS DOING: the kind of work, what it is about and reads, its bound, the budget and the host. Read only. */
export function doingPanel(m, { width = 66 } = {}) {
  const n = m.now, t = n?.turn;
  const kind = !n ? m.status.word : n.busy ? (n.kind === 'conversation' ? 'conversation turn · advice' : `reasoning turn · ${n.kind}`) : n.kind;
  const reads = t?.configuration?.reads ? readsText(t.configuration.reads).replace(/^read /, '') : n?.busy ? 'not recorded for this turn' : '—';
  const limit = t ? `bounded at ${age(Date.parse(t.deadline) - Date.parse(t.at))} · ends by ${hhmm(t.deadline)}` : n?.kind === 'idle' ? n.text.replace(/^idle between ticks · ?/, '') || 'the next tick' : '—';
  const field = (k, v) => `${tint('info', k.padEnd(10))}${tint('secondary', v)}`;
  const b = m.budget;
  return [spread(bold('info', 'WHAT MORSE IS DOING'), tint('dim', 'esc close'), width), tint('border', '─'.repeat(width)),
    `${n?.busy ? tint('spinner', '⠿') : tint('dim', '○')} ${tint('foreground', n?.text ?? m.status.word)}${n?.since ? tint('dim', `  ${n.since}`) : ''}`, '',
    field('kind', kind), field('about', n?.about ?? '—'), field('reads', reads), field('limit', limit),
    field('budget', b ? `${b.turns}/${b.limit} turns this hour · ${b.usd == null ? 'cost unknown' : `$${b.usd.toFixed(2)}/$${b.dollarLimit}`} today` : '—'),
    field('host', m.heartbeat ? `heartbeat ${m.heartbeat.ago} ago · overdue after ${m.heartbeat.after}${m.heartbeat.pid ? ` · pid ${m.heartbeat.pid}` : ''}` : m.status.word), '',
    tint('dim', decisionsReadLine(m.decisions ?? decisionsRead(null))),
    tint('dim', 'read only · stopping the host is ctrl-x on the MORSE row')].map(l => fit(l, width));
}

/** What each action class lets Morse do, as GRANT's MAY DECIDE lists it. */
const ACTION_WORDS = { 'answer-clarification': 'clarifications · factual questions a worker asks', 'answer-decision': 'implementation decisions · within the task’s acceptance criteria',
  reprioritize: 'reprioritize the backlog', 'revise-scope': 'scope edits · within the task’s criteria', launch: 'launch eligible tasks · one per tick, under the worker limit',
  transfer: 'worktree transfers · granted with --transfer', 'ownership-coordination': 'ownership and handovers' };

/**
 * GRANT: what Morse may do here, read only. The grant's fields, the action classes it allows, what stays the
 * operator's, its tasks and limits, the revisions still on record, and the commands that change it. `offset` scrolls.
 */
export function grantPane(state, { width = 80, height = 24, now = Date.now(), offset = 0 } = {}) {
  const head = [`📨 ${bold('info', 'MORSE')}${dot}${bold('info', 'GRANT')}${tint('dim', ' · read only · what Morse may do in this project')}`, tint('border', '─'.repeat(width))];
  const foot = [tint('border', '─'.repeat(width)), tint('dim', hints(['↑↓ scroll', 'stored in .orbit/morse/journal.jsonl', 'esc back to console'], width))];
  const change = ['', bold('info', 'CHANGE IT'), `  ${tint('secondary', 'Only you change the grant, in a terminal. Each change is a new revision; nothing here edits it.')}`,
    `  ${tint('accent', '$')} orbit morse grant project-lead ${tint('dim', '[--workers <n>] [--transfer] [--until <time>]')}`, `  ${tint('accent', '$')} orbit morse grant revoke ${tint('dim', '· Morse then decides nothing')}`];
  const g = state?.grant;
  let body;
  if (!g) body = [`  ${tint('dim', '○ no grant: Morse decides nothing; every question comes to you')}`, ...change];
  else {
    const info = grantOf(state, now);
    const label = (k, v) => `${tint('info', k.padEnd(12))}${v}`;
    const live = info.key === 'expired' ? tint('fail', `✗ expired ${String(g.valid_until).slice(0, 10)}`) : info.key === 'revoked' ? tint('fail', '✗ revoked') : tint('ok', '● live');
    const stage = state.settings?.stage ?? state.host?.stage ?? 'observe';
    const usage = operatorView(null, { state, now }).usage;
    const lim = g.limits ?? {};
    const row = (name, n, cap, shown, note) => {
      const pct = cap ? Math.round(n / cap * 100) : 0, role = pct >= 100 ? 'fail' : pct >= 80 ? 'warn' : 'ok';
      return `  ${tint('secondary', name.padEnd(24))}${meter({ pct, role }, 20)} ${tint(role, padCols(shown, 12))}${tint('dim', note)}`;
    };
    const history = Object.values(state.evidence ?? {}).filter(e => e.type === 'grant.set' && e.data?.grant).map(e => e.data.grant)
      .sort((a, b) => b.revision - a.revision).slice(0, 5).map(h => `  ${tint('dim', String(h.granted).slice(0, 10))}  ${tint('info', `r${h.revision}`.padEnd(4))}${tint('secondary', `${flat(h.objective)}${h.allowed?.includes('transfer') ? ' · transfers allowed' : ''}`)}`);
    body = [label('revision', `${tint('foreground', `r${g.revision}`)}${dot}${live}`), label('objective', tint('foreground', flat(g.objective))),
      label('saved', tint('secondary', `${String(g.granted).replace('T', ' ').slice(0, 16)} by ${g.by === 'operator' ? 'you, from a terminal' : flat(g.by)}`)),
      label('expires', g.valid_until ? tint(info.key === 'expired' ? 'fail' : 'secondary', String(g.valid_until).replace('T', ' ').slice(0, 16)) : tint('secondary', 'no expiry set · lasts until you replace or revoke it')),
      label('stage', tint('secondary', `${stage} · ${STAGES[stage] ?? stage}`)), '',
      spread(bold('info', 'MAY DECIDE'), tint('dim', 'checked before every action'), width),
      ...ACTION_CLASSES.map(a => ((g.allowed ?? []).includes(a) ? `  ${tint('ok', '✓')} ${tint('secondary', ACTION_WORDS[a] ?? a)}` : `  ${tint('dim', `✗ ${ACTION_WORDS[a] ?? a} · not granted`)}`)), '',
      spread(bold('info', 'ALWAYS YOURS'), tint('dim', 'no grant can delegate these'), width),
      `  ${tint('input', '✋')} ${tint('secondary', `${OPERATOR_CLASSES.map(c => `${c}s`).join(' · ')} · mint proposals · anything you routed to yourself`)}`, '',
      bold('info', 'TASKS'), `  ${tint('info', 'excluded'.padEnd(10))}${tint('secondary', g.excluded?.length ? g.excluded.join(' ') : 'none')}`,
      `  ${tint('info', 'only'.padEnd(10))}${tint('secondary', g.only ? (g.only.join(' ') || 'none') : 'not set · the whole eligible backlog')}`, '',
      spread(bold('info', 'LIMITS'), tint('dim', 'used · cap'), width),
      row('reasoning turns / hour', usage.turns, lim.reasoning_turns_per_hour ?? 20, `${usage.turns}/${lim.reasoning_turns_per_hour ?? 20}`, 'rolling'),
      row('spend / day', usage.usd ?? 0, lim.usd_per_day ?? 10, usage.usd == null ? 'unknown' : `$${usage.usd.toFixed(2)}/$${lim.usd_per_day ?? 10}`, 'estimate'),
      `  ${tint('secondary', 'workers'.padEnd(24))}${tint('secondary', `at most ${lim.workers ?? 2}`)}`, `  ${tint('secondary', 'attempts / question'.padEnd(24))}${tint('secondary', `at most ${lim.reasoning_attempts ?? 2}`)}`,
      `  ${tint('dim', 'At a limit Morse keeps running but starts no new turn or launch; its questions wait for you in FOR YOU.')}`, '',
      spread(bold('info', 'HISTORY'), tint('dim', 'newest first · revisions still on record'), width), ...(history.length ? history : [`  ${tint('dim', 'no earlier revision on record')}`]), ...change];
  }
  const room = Math.max(0, height - head.length - foot.length);
  const start = Math.max(0, Math.min(offset, body.length - room));
  return [...head, ...body.slice(start, start + room), ...Array(Math.max(0, room - body.length)).fill(''), ...foot].slice(0, Math.max(0, height)).map(l => fit(l, width));
}

/** One session's exchanges with Morse, newest first: messages either way, its questions and their answers, transfers. */
export function sessionTimeline(state, id, { limit = 5 } = {}) {
  const rows = [];
  for (const e of Object.values(state?.messages ?? {})) {
    const msg = e.message;
    if (msg.to === id && msg.from === 'morse') rows.push([msg.at, tint('spinner', '→'), `Morse sent a ${flat(msg.kind)}: ${flat(msg.body)}`]);
    else if (msg.from === id) rows.push([msg.at, tint('info', '←'), `to ${shortAddress(msg.to ?? msg.purpose)}: ${flat(msg.body)}`]);
  }
  for (const q of Object.values(state?.questions ?? {})) {
    if (q.question.session !== id) continue;
    rows.push([q.question.opened, tint('input', '✋'), `asked: ${flat(q.question.items?.[0]?.question)}`]);
    if (q.decision) rows.push([q.decision.at, tint('info', '←'), `${q.decision.by === 'operator' ? 'you' : 'Morse'} answered: ${Object.values(q.decision.answers ?? {}).map(flat).join(' / ')}`]);
  }
  for (const t of Object.values(state?.transfers ?? {})) if (t.predecessor === id || t.successor === id) rows.push([t.requested, tint('accent', '⇄'), `transfer ${t.id} · ${flat(t.worktree)} · ${TRANSFER_WORDS[t.state] ?? t.state}`]);
  return rows.sort((a, b) => Date.parse(b[0]) - Date.parse(a[0])).slice(0, limit).map(([at, glyph, text]) => `  ${tint('dim', hhmm(at))}  ${glyph} ${tint('secondary', text)}`);
}

/** SESSIONS: the enrolled sessions, the selected one's detail and its TIMELINE. Read only. */
export function sessionsPane(m, state, { width = 80, height = 24, selected = 0 } = {}) {
  const list = m.sessionList ?? [];
  const index = list.length ? Math.min(Math.max(0, selected), list.length - 1) : -1;
  const head = [`📨 ${bold('info', 'MORSE')}${dot}${bold('info', 'SESSIONS')}${tint('dim', ` · read only · ${list.length} enrolled · ${m.sessions?.unconnected ?? 0} not connected`)}`, tint('border', '─'.repeat(width)),
    tint('dim', `    ${'session'.padEnd(13)}${'task'.padEnd(12)}${'state'.padEnd(31)}worktree`)];
  const rows = list.length ? list.map((s, k) => `${k === index ? tint('accent', '▶ ') : '  '}${tint(s.role, s.glyph)} ${tint('info', padCols(s.short, 12))} ${tint('foreground', padCols(flat(s.task ?? 'project').slice(0, 11), 11))} ${tint('secondary', padCols((s.status ?? s.word).slice(0, 30), 30))} ${tint('dim', flat(s.worktree ?? '-'))}`)
    : [`  ${tint('dim', '○ no enrolled sessions')}`];
  const s = list[index];
  const timeline = s ? sessionTimeline(state, s.id) : [];
  const detail = s ? ['', `${bold('info', s.short)}${tint('dim', ` · ${s.provider} ${s.mode ?? ''} · enrolled ${s.enrolled ? hhmm(s.enrolled) : '-'}`)}`,
    ...[['task', s.task ?? 'project'], ['worktree', flat(s.worktree ?? '-')], ['state', s.status && s.status !== s.word ? `${s.word} · ${s.status}` : s.word], ['receives', s.receives]].map(([k, v]) => `  ${tint('info', k.padEnd(10))}${tint('secondary', v)}`),
    '', bold('info', 'TIMELINE'), ...(timeline.length ? timeline : [`  ${tint('dim', '○ nothing exchanged with Morse yet')}`])] : [];
  const foot = [tint('border', '─'.repeat(width)), tint('dim', hints(['↑↓ move', 't ask Morse about it', 'v its messages', 'esc back to console'], width))];
  const room = Math.max(0, height - head.length - foot.length);
  const listRoom = Math.min(rows.length, Math.max(1, room - detail.length));
  const start = Math.max(0, Math.min(index - listRoom + 1, rows.length - listRoom));
  const body = [...rows.slice(start, start + listRoom), ...detail].slice(0, room);
  return [...head, ...body, ...Array(Math.max(0, room - body.length)).fill(''), ...foot].slice(0, Math.max(0, height)).map(l => fit(l, width));
}

/** ACTIVITY: the journal's activity trail, newest first, heartbeats left out. Read only; `offset` scrolls. */
export function activityPane(activity, { width = 80, height = 24, offset = 0 } = {}) {
  const rows = (activity ?? []).filter(e => e.type !== 'host.heartbeat').slice().reverse().map(e => `  ${tint('dim', clock(e.at).slice(0, 8))}  ${tint('secondary', flat(e.text))}`);
  const head = [`📨 ${bold('info', 'MORSE')}${dot}${bold('info', 'ACTIVITY')}${tint('dim', ' · read only · newest first · the last 500 kept')}`, tint('border', '─'.repeat(width))];
  const foot = [tint('border', '─'.repeat(width)), tint('dim', hints(['↑↓ scroll', 'esc back to console'], width))];
  const room = Math.max(0, height - head.length - foot.length);
  const start = Math.max(0, Math.min(offset, rows.length - room));
  const body = rows.length ? rows.slice(start, start + room) : [`  ${tint('dim', 'no activity yet')}`];
  return [...head, ...body, ...Array(Math.max(0, room - body.length)).fill(''), ...foot].slice(0, Math.max(0, height)).map(l => fit(l, width));
}

/**
 * SINCE YOU WERE AWAY: what happened between `since` and now, from the activity trail and the usage records, or null
 * when nothing did. The trail keeps the last 500 events: a gap older than its first says where the record starts.
 */
export function awaySummary(state, since, now = Date.now()) {
  const from = Date.parse(since);
  if (!state || !Number.isFinite(from)) return null;
  const trail = state.activity ?? [];
  const events = trail.filter(e => Date.parse(e.at) > from);
  const partial = trail.length >= 500 && Date.parse(trail[0]?.at) > from ? trail[0].at : null;
  const count = (type, test = () => true) => events.filter(e => e.type === type && test(e.data ?? {})).length;
  const answered = count('question.decided', d => d.by !== 'operator'), applied = count('question.receipt', d => d.receipt?.stage === 'applied');
  const notices = count('message.accepted', d => d.message?.from === 'morse'), delivered = count('message.delivered');
  const transfers = count('transfer.recorded', d => d.ticket?.state === 'acknowledged');
  const failures = count('turn.finished', d => Boolean(d.error)) + count('action.checked', d => d.state === 'failed');
  const joined = count('session.enrolled'), left = count('session.retired');
  const usage = (state.usage ?? []).filter(u => Date.parse(u.at) > from);
  const turns = usage.reduce((n, u) => n + (u.turns ?? 0), 0), usd = usage.some(u => u.usd == null) ? null : usage.reduce((n, u) => n + u.usd, 0);
  if (!answered && !notices && !transfers && !failures && !joined && !left && !turns) return null;
  return { since, now: new Date(now).toISOString(), partial, lines: [
    ...(answered ? [['ok', `Morse answered ${plural(answered, 'question')} under the grant · ${applied} applied`]] : []),
    ...(notices || transfers ? [['ok', `sent ${plural(notices, 'notice')} · ${delivered} delivered · ${plural(transfers, 'transfer')} finished`]] : []),
    ['dim', `${plural(joined, 'session')} joined · ${left} left · ${plural(failures, 'failure')} · ${plural(turns, 'reasoning turn')} · ${usd == null ? 'cost unknown' : `$${usd.toFixed(2)}`}`]] };
}

function awayLines(away, width) {
  const gap = age(Date.parse(away.now) - Date.parse(away.since));
  const head = spread(`${bold('info', 'SINCE YOU WERE AWAY')}  ${tint('dim', `${hhmm(away.since)} → ${hhmm(away.now)} · ${gap}${away.partial ? ` · from ${hhmm(away.partial)} · older activity is not kept` : ''}`)}`, tint('dim', 'x dismiss'), width);
  return [head, ...away.lines.map(([role, text]) => `  ${tint(role, role === 'ok' ? '✓' : '○')} ${tint(role === 'ok' ? 'secondary' : 'dim', text)}`), tint('border', '─'.repeat(width))].map(l => fit(l, width));
}

/** Up to three questions worth asking now: the waiting question, a session waiting on a transfer, what changed. */
export function suggestedQuestions(m, { since = null } = {}) {
  const out = [];
  const q = m.needs.find(n => n.kind === 'question' && n.task);
  if (q) out.push(q.suggestion ? `why ${q.suggestion} for ${q.task}?` : `what does ${q.task} need from me?`);
  const w = (m.waits ?? [])[0];
  if (w) out.push(`why is ${shortAddress(w.session)} waiting?`);
  if (since) out.push(`what changed since ${hhmm(since)}?`);
  return out.slice(0, 3);
}

/**
 * The Morse console, bounded to width × height: the header, NOW, the view bar, then the selected view. In the console
 * view, the stream (with the away summary pinned above it) beside the rail, or an overlay (`?` keys, `w` doing) in the
 * rail's place, and the composer; under 100 columns the rail gives way to a NEEDS YOU line. Other views pass their
 * `body` lines. `talk` is the composer's state, `stream` { items, anchor, fresh } the stream's (fresh: new items since
 * the operator scrolled up); with no `stream`, the items are built from `talk.turns`.
 */
export const consolePane = (m, opts = {}) => consoleFrame(m, opts).text;

/** The console's frame: its text, and the stream's layout and height, which the console scrolls by (scrollAnchor). */
export function consoleFrame(m, opts = {}) {
  const { width = 80, height = 24, view = 'console', frame = 0, flash = false, selected = null, links = {}, talk = null, stream = null, overlay = null, away = null, body = null } = opts;
  const t = talk ?? {};
  let top = [consoleHeader(m, { width }), ...nowStrip(m, { width, frame }), viewBar(view, width)];
  if (view !== 'console') {
    const room = Math.max(0, height - top.length);
    return { text: [...top, ...(body ?? []).slice(0, room)].slice(0, Math.max(0, height)).map(l => fit(l, width)).join('\n') + '\n', layout: [], streamHeight: 0, bodyHeight: room };
  }
  const comp = composerLines({ lane: opts.lane ?? 'talk', typing: t.typing, input: t.input, sending: t.sending, notice: t.notice, hint: t.hint, focus: t.focus, attached: t.attached,
    suggestions: opts.suggestions ?? [], queue: m.queue?.length ?? 0, talkKey: m.talk?.key, talkReason: m.talk?.reason, answer: opts.answer, guidance: opts.guidance }, { width });
  // Short panes give up NOW's second row, then NOW, before the stream goes below three rows; the composer stays.
  if (height - top.length - comp.length < 3) top = [top[0], top[1], top[3]];
  if (height - top.length - comp.length < 3) top = [top[0]];
  const bodyH = Math.max(0, height - top.length - comp.length);
  const railW = width >= 100 ? Math.max(30, Math.min(52, Math.round(width * 0.32))) : 0;
  const sideW = overlay && width >= 60 ? Math.min(overlay === 'doing' ? 66 : 48, width - 24) : railW;
  const streamW = sideW ? width - sideW - 3 : width;
  const yours = needsOperator(m);
  const questions = yours.filter(n => n.kind === 'question').length;
  // Narrow: NEEDS YOU as one line above the stream, flashing as the rail would.
  const narrow = railW ? [] : [m.status.key === 'unavailable' ? `${tint('fail', '✗')} ${tint('secondary', `status unavailable: ${flat(m.status.reason)}`)}`
    : yours.length ? `${flashed('input', `NEEDS YOU ${yours.length}`, flash && questions > 0)} ${tint(yours[selected ?? 0]?.role ?? 'input', yours[selected ?? 0]?.glyph ?? '✋')} ${linkTask(yours[selected ?? 0]?.text ?? '', yours[selected ?? 0]?.task, links)}`
      : `${tint('ok', '✓')} ${tint('secondary', 'nothing needs you')}`].map(l => fit(l, streamW));
  const pinned = away ? awayLines(away, streamW) : [];
  const items = stream?.items ?? streamItems(null, t.turns ?? []);
  const discussion = spread(tint('dim', items.length ? `discussion · since ${hhmm(items[0].at)}` : 'no discussion yet · t starts one'), tint('dim', 'n new discussion'), streamW);
  const streamH = Math.max(0, bodyH - narrow.length - pinned.length - 1);
  const layout = streamLayout(items, { width: streamW });
  const win = streamWindow(layout, { height: streamH, anchor: stream?.anchor ?? null });
  if (!win.atBottom && win.lines.length) {
    const pill = onBackground(tint('accent', ` ↓ latest${stream?.fresh ? ` · ${stream.fresh} new` : ''} · G `), 0, palette.selected);
    win.lines[win.lines.length - 1] = toRight(pill, streamW);
  }
  const left = [...narrow, ...pinned, fit(discussion, streamW), ...win.lines].slice(0, bodyH);
  const side = !sideW ? [] : overlay === 'help' ? keysPanel({ width: sideW }) : overlay === 'doing' ? doingPanel(m, { width: sideW }) : rail(m, { width: sideW, flash, selected: selected ?? 0, links });
  const rows = Array.from({ length: bodyH }, (_, i) => (sideW ? `${padCols(left[i] ?? '', streamW)} ${tint('border', '│')} ${side[i] ?? ''}` : (left[i] ?? '')));
  // Too short for even the composer: the header gives way first.
  const lines = [...top, ...rows, ...comp];
  return { text: lines.slice(Math.max(0, lines.length - Math.max(0, height))).map(l => fit(l, width)).join('\n') + '\n', layout, streamHeight: streamH, bodyHeight: bodyH };
}

/**
 * The MORSE row's preview (1b; 1c for the other states): the header, the grant, NOW's one row, then NEEDS YOU, IN HAND,
 * SESSIONS and RECENT, and the row's keys. Bounded to width × height.
 */
export function morsePreview(m, { width = 80, height = 30 } = {}) {
  const head = consoleHeader(m, { width, grant: false });
  const off = ['stopped', 'off'].includes(m.status.key);
  const grantRow = `   ${tint(m.grant.key === 'expired' || m.grant.key === 'revoked' ? 'fail' : 'dim', m.grant.key === 'none' ? 'no grant' : m.grant.key === 'expired'
    ? `grant r${m.grant.revision} expired ${String(m.grant.until).slice(0, 10)} · retries never renew it` : `grant r${m.grant.revision}${m.grant.workers ? ` · ${plural(m.grant.workers, 'worker')}` : ''}`)}`;
  const section = (title, right) => spread(bold('info', title), right ? tint('dim', right) : '', width);
  const yours = needsOperator(m);
  const needs = [section('NEEDS YOU', yours.length ? String(yours.length) : ''), ...(m.status.key === 'unavailable' ? [`  ${tint('fail', '✗')} ${tint('secondary', `status unavailable: ${flat(m.status.reason)}`)}`]
    : yours.length ? yours.slice(0, 3).flatMap(n => [spread(`  ${tint(n.role, n.glyph)} ${n.text}`, tint('dim', n.age ?? ''), width),
      ...(n.permission ? [`    ${tint('warn', '⚠')} ${tint('secondary', 'permission · only you decide · Morse never answers these')}`] : n.suggestion ? [`    ${tint('ok', '↩')} ${tint('secondary', `${AUTHORS.suggestion} · ${n.suggestion}`)}`] : n.detail ? [`    ${tint('dim', n.detail)}`] : [])])
      : [`  ${tint('ok', '✓')} ${tint('secondary', 'nothing needs you')}`])];
  const b = m.budget;
  const inHand = off ? [section('WHILE STOPPED'), `  ${tint('secondary', 'every question goes to FOR YOU; nothing is answered for you')}`, `  ${tint('secondary', 'workers and the journal stay · talking to Morse still works')}`]
    : [section('IN HAND', b ? `${b.turns}/${b.limit} turns this hour${b.usd == null ? ' · cost unknown' : ` · $${b.usd.toFixed(2)}/$${b.dollarLimit}`}` : ''),
      ...(m.transfers ?? []).slice(0, 2).map(x => spread(`  ${tint('accent', '⇄')} ${tint('secondary', `transfer ${flat(x.state)} · ${flat(x.worktree)}`)}`, tint('dim', `${shortAddress(x.predecessor)} → ${shortAddress(x.successor)}`), width)),
      ...(m.handling ? [`  ${tint('secondary', `${plural(m.handling, 'question')} Morse is handling`)}`] : []),
      `  ${tint('dim', decisionsReadLine(m.decisions ?? decisionsRead(null)))}`];
  const list = m.sessionList ?? [];
  const sessions = [section('SESSIONS', `${list.length} enrolled · s all`), ...(list.length ? list.slice(0, 3).map(s => `  ${tint(s.role, s.glyph)} ${tint('info', padCols(s.short, 12))} ${tint('secondary', padCols(s.word, 22))} ${tint('foreground', flat(s.task ?? 'project'))}`) : [`  ${tint('dim', '○ no enrolled sessions')}`]),
    ...(list.length > 3 ? [`  ${tint('dim', `+ ${list.length - 3} more`)}`] : [])];
  const recent = [section('RECENT', 'a all activity'), ...(m.trails ?? []).slice(0, 1).flatMap(x => [`  ${tint('secondary', `${x.task} · ${x.text}`)}`, `    ${receiptLine(x.receipts)}`]),
    ...((m.recent ?? []).length ? m.recent.slice(0, 2).map(e => `  ${tint('dim', e.ago.padStart(4))}  ${tint('secondary', e.text)}`) : (m.trails ?? []).length ? [] : [`  ${tint('dim', 'no activity yet')}`])];
  const keys = m.status.key === 'off' ? ['enter open console', 'ctrl-s set up Morse', 'v messages'] : off ? ['enter open console', 'ctrl-s start in the background', 'v messages'] : ['enter open console', 'v messages', 'ctrl-x stop host'];
  const foot = [tint('border', '─'.repeat(width)), keys.map(k => { const [key, ...rest] = k.split(' '); return `${tint('accent', key)} ${tint('dim', rest.join(' '))}`; }).join(tint('dim', ' · '))];
  const blocks = [needs, inHand, sessions, recent];
  const top = [head, grantRow, ...nowStrip(m, { width, rows: 1 })];
  const room = Math.max(0, height - top.length - foot.length);
  // A short pane drops RECENT, then SESSIONS: what needs you and what Morse holds stay.
  for (const drop of [3, 2]) if (blocks.flatMap((x, i) => [...(i ? [''] : []), ...x]).length > room) blocks[drop] = [];
  const middle = blocks.filter(x => x.length).flatMap((x, i) => [...(i ? [''] : []), ...x]).slice(0, room);
  return [...top, ...middle, ...foot].slice(0, Math.max(0, height)).map(l => fit(l, width)).join('\n') + '\n';
}
