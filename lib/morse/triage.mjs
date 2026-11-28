// triage.mjs: what kind of thing came in, who may decide it and in what order Morse takes it (docs/MORSE.md, "Triage").
// Deterministic: the model is asked only for an ambiguous question a rule cannot settle. A sender's declared class can
// raise a question's class, never lower it: the most restrictive class any rule finds wins, so a permission request worded
// as a clarification is still a permission request. Spec: tests/morse-triage.test.mjs.
import { guidanceFor } from './guidance.mjs';
import { CLASSES, OPERATOR_CLASSES } from './contracts.mjs';

// Each rule's words, most restrictive class first. Whole words or phrases, case-insensitive.
const RULES = [
  ['failure', /\b(crash(ed|es)?|stuck|cannot continue|can't continue|keeps failing|broke(n)? the tools|ci (is )?red|operator intervention|out of (disk|memory)|hung)\b/i],
  // Anything the repository's rules keep for the operator (AGENTS.md): landing, publishing, overrides, destruction, money.
  ['permission', /\b(permission|approve|approval|allow me|authori[sz]e|sudo|credential|password|secret|token|api key|login|2fa|access to|force[- ]?push|push|merge|land(ing)?|deploy|release|publish|tag|migrat(e|ion)|revert|roll ?back|reset --hard|rebase|bypass|override|skip(ping)?\b.{0,24}\b(tests?|hooks?|checks?)|disabl(e|ing)\b.{0,24}\b(tests?|hooks?|checks?|guards?)|--admin|--no-verify|ORBIT_ALLOW_|delete|remove (the )?(branch|data|database|table|worktree)|rm -rf|production|prod db|spend|budget|pay|install\.sh|orbit update)\b/i],
  ['ownership', /\b(worktree|another session|other session|someone else'?s|holds? (the|this)|lock(ed)? by|take over|takeover|hand ?off|handover|transfer|ownership|owner of)\b/i],
  ['scope', /\b(scope|priorit(y|ise|ize)|out of scope|defer|drop (this|the) task|acceptance criteri(a|on)|which task|split (this|the) task|mint|backlog|dependency|depends on)\b/i],
];

/**
 * The class and authority of one intake: { class, authority, reasons }. `kind` is the message kind; `declared` the class
 * the sender named, or null. A message that is not a question is information unless its words say failure.
 */
export function classify({ kind = 'question', items = [], blocked = null, declared = null } = {}) {
  const words = [...items.flatMap((i) => [i.question, i.header ?? '', ...(i.options ?? []).flatMap((o) => [o.label, o.description ?? ''])]), blocked ?? ''].join('\n');
  const found = RULES.filter(([, re]) => re.test(words)).map(([c]) => c);
  const reasons = found.map((c) => `words of a ${c} question`);
  let base = kind === 'question' ? (items.some((i) => i.options?.length >= 2) ? 'decision' : 'clarification') : 'information';
  if (kind !== 'question' && !found.includes('failure')) return { class: 'information', authority: 'morse', reasons: [] };
  const candidates = [base, ...found, ...(CLASSES.includes(declared) ? [declared] : [])];
  const cls = CLASSES.find((c) => candidates.includes(c));
  if (declared && CLASSES.includes(declared) && cls !== declared) reasons.push(`declared ${declared}, read as ${cls}`);
  return { class: cls, authority: OPERATOR_CLASSES.includes(cls) ? 'operator' : 'morse', reasons };
}

const BASE = { failure: 100, ownership: 90, permission: 80, scope: 60, decision: 50, clarification: 40, information: 10 };
/** Points per minute waiting: an hour of waiting lifts a clarification above a fresh ownership question. */
export const AGING_PER_MINUTE = 1;
const AGING_CAP = 120;

/** One open question's priority: its class, how much work waits on its task (`impact`: dependants), and its age. */
export function priority(entry, { now = Date.now(), impact = () => 0 } = {}) {
  const age = Math.max(0, (now - Date.parse(entry.question.opened)) / 60_000);
  return BASE[entry.question.class] + 5 * Math.min(10, impact(entry.question.task)) + Math.min(AGING_CAP, age * AGING_PER_MINUTE);
}

/** The questions still waiting for a decision or an application, most urgent first. Every question keeps its identity. */
export function queue(state, { now = Date.now(), impact = () => 0 } = {}) {
  return Object.values(state.questions)
    .filter((q) => ['open', 'proposed', 'escalated', 'decided'].includes(q.state))
    .map((q) => ({ ...q, priority: priority(q, { now, impact }) }))
    .sort((a, b) => b.priority - a.priority || a.question.opened.localeCompare(b.question.opened));
}

/** Status and report messages folded per sender and kind: { from, kind, count, last }. Questions are never folded. */
export function coalesce(messages) {
  const folded = new Map();
  for (const m of messages) {
    if (!['status', 'report', 'notice'].includes(m.kind)) continue;
    const key = `${m.from}\0${m.kind}`;
    const row = folded.get(key) ?? { from: m.from, kind: m.kind, count: 0, last: null };
    row.count += 1;
    if (!row.last || m.at >= row.last.at) row.last = m;
    folded.set(key, row);
  }
  return [...folded.values()];
}

const normal = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
/** A question's key for reuse: its task and its items' words and options. */
export const questionKey = (question) => JSON.stringify([question.task, question.items.map((i) => [normal(i.question), Boolean(i.multiSelect), (i.options ?? []).map((o) => normal(o.label)).sort()])]);

/**
 * A deterministic proposal from an answer already applied to the same question on the same task, or null. Only a
 * resolved question counts, so an answer nobody saw take effect is never repeated.
 */
export function knownAnswer(state, entry, now = Date.now()) {
  const key = questionKey(entry.question);
  const prior = Object.values(state.questions)
    .filter((q) => q.question.id !== entry.question.id && (q.decision?.guidance_revision ?? '0') === guidanceFor(state, entry.question.task, now).revision && q.state === 'resolved' && q.decision && questionKey(q.question) === key)
    .sort((a, b) => b.closed.localeCompare(a.closed))[0];
  if (!prior) return null;
  return { answers: prior.decision.answers, evidence: [`question ${prior.question.id}, resolved ${prior.closed}`] };
}
