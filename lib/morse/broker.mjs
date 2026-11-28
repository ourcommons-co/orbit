// broker.mjs: Morse's broker, every change to its state as one checked transaction on the journal (lib/morse/store.mjs;
// docs/MORSE.md, "Broker"). Intake is acknowledged only once it is in the journal. A sender is who its token says: the
// broker stamps `from`, so a worker cannot speak as another worker, as Morse or as the operator. A question has two
// separate states, its decision and its delivery, and is resolved only on evidence that the provider applied the answer,
// or when the operator closes it. Spec: tests/morse-broker.test.mjs.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { CONTRACT_VERSION, MINT_OPTIONS, receipt, validateMessage, validateMintProposal, validateProposal, validateQuestion, validateReceipt, validateSessionRef } from './contracts.mjs';
import { transact } from './store.mjs';
import { classify } from './triage.mjs';
import { answersFit, submissionToken } from './answers.mjs';
import { ACTION_FOR, authorize } from './grant.mjs';
import { guidanceFor } from './guidance.mjs';

export class BrokerRefusal extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const refuse = (code, message) => { throw new BrokerRefusal(code, message); };
const hash = (secret) => createHash('sha256').update(secret).digest('hex');
const id = (prefix) => `${prefix}-${randomUUID()}`;

/** Orbit's address for a session: morse:<provider>:<native id>. */
export const sessionAddress = (provider, native) => `morse:${provider}:${native}`;

/**
 * Enroll one session: { ref, token }. Each enrollment is a new incarnation with a new token, and retires the session's
 * earlier incarnation, so a process that restarts under the same id holds no authority until it enrolls again.
 */
export function enroll(dir, { project, provider, native, mode, task = null, run = null, parent = null, worktree = null, terminal = null, version = null, capabilities = [], now = new Date() }) {
  const secret = randomBytes(24).toString('base64url');
  const ref = { v: CONTRACT_VERSION, id: sessionAddress(provider, native), project, provider, native, mode, incarnation: `inc-${randomUUID()}`, task, run, parent, worktree, terminal, version, capabilities, enrolled: now.toISOString() };
  const checked = validateSessionRef(ref);
  if (!checked.ok) refuse('invalid', checked.errors.join('; '));
  return transact(dir, (state, emit) => {
    if (parent && !Object.values(state.sessions).some((s) => s.ref.id === parent && s.status === 'active')) refuse('unknown-parent', `parent ${parent} is not an enrolled session`);
    emit('session.enrolled', { ref, token_hash: hash(secret) });
    return { ref, token: `${ref.incarnation}.${secret}` };
  }, { now });
}

/** The active session a token belongs to, or a refusal. The token names its incarnation; only its secret proves it. */
export function authenticate(state, credential, { project = null } = {}) {
  const [incarnation, secret] = String(credential ?? '').split('.');
  const s = incarnation && secret ? state.sessions[incarnation] : null;
  if (!s || s.token_hash !== hash(secret)) refuse('unauthenticated', 'not an enrolled session: the token does not match an enrollment');
  if (s.status !== 'active') refuse('stale', `incarnation ${incarnation} of ${s.ref.id} is ${s.status} (${s.reason}): enroll again`);
  if (project && s.ref.project !== project) refuse('wrong-project', `${s.ref.id} is enrolled in ${s.ref.project}, not ${project}`);
  return s.ref;
}

/** The session's active incarnation by address, or null. */
export const activeSession = (state, address) => Object.values(state.sessions).find((s) => s.ref.id === address && s.status === 'active')?.ref ?? null;

/** An exited app-server thread can still receive mail for a wake. Only its latest incarnation owns the mailbox. */
export function messageRecipient(state, address) {
  const session = Object.values(state.sessions).findLast(s => s.ref.id === address);
  return session && (session.status === 'active' || session.resumable) ? session.ref : null;
}

/** Retire exactly this incarnation. A provider hook must prove its credential; a repeated retirement emits nothing. */
export function retire(dir, incarnation, reason, { credential, resumable = false, now = new Date() } = {}) {
  return transact(dir, (state, emit) => {
    if (!state.sessions[incarnation]) refuse('unknown', `no incarnation ${incarnation}`);
    if (credential !== undefined && authenticate(state, credential).incarnation !== incarnation) refuse('unauthenticated', 'the credential belongs to another incarnation');
    const { ref, status } = state.sessions[incarnation];
    if (status !== 'active') return false;
    emit('session.retired', { incarnation, reason, ...(resumable && ref.provider === 'codex' && ref.mode === 'app-server' && ref.run ? { resumable: true } : {}) });
    return true;
  }, { now });
}

/**
 * Send one message: from an enrolled session (credential), from the operator (from: 'operator') or from Morse (from:
 * 'morse'). Peer delivery goes through the broker: the recipient must be active or resumable and in the same project. A repeated
 * message id is accepted once. Returns { id, duplicate }.
 */
export function send(dir, { credential = null, from = null, to = null, purpose = null, kind, body, correlation = null, causation = null, task = null, planRevision = null, evidence = [], messageId = null, now = new Date() }) {
  return transact(dir, (state, emit) => {
    let sender = from;
    let project = null;
    if (credential !== null) { const ref = authenticate(state, credential); sender = ref.id; project = ref.project; task = task ?? ref.task; }
    else if (!['operator', 'morse'].includes(from)) refuse('unauthenticated', 'a message comes from an enrolled session, the operator or Morse');
    if (to !== null) {
      const recipient = messageRecipient(state, to);
      if (!recipient) refuse('unknown-recipient', `${to} is not an active enrolled session or a resumable Codex thread`);
      if (project && recipient.project !== project) refuse('wrong-project', `${to} is in another project`);
    }
    const message = { v: CONTRACT_VERSION, id: messageId ?? id('msg'), from: sender, to, purpose: to ? 'peer' : purpose, kind, body, correlation, causation, task, plan_revision: planRevision, evidence, at: now.toISOString() };
    if (to && sender === 'operator') message.purpose = 'operator';
    const checked = validateMessage(message);
    if (!checked.ok) refuse('invalid', checked.errors.join('; '));
    if (state.messages[message.id]) return { id: message.id, duplicate: true };
    emit('message.accepted', { message });
    return { id: message.id, duplicate: false };
  }, { now });
}

/** A recipient's undelivered messages. */
export const unreadFor = (state, address) => Object.values(state.messages).filter((m) => m.message.to === address && m.delivery === 'pending').map((m) => m.message);

/** Record messages as delivered, and how. */
export function markMessagesDelivered(dir, ids, via, { now = new Date() } = {}) {
  return transact(dir, (state, emit) => { for (const m of ids) if (state.messages[m]?.delivery === 'pending') emit('message.delivered', { id: m, via }); }, { now });
}

/**
 * Open a question from an enrolled session: { id, duplicate, class, authority }. Its class comes from triage, never lower
 * than the sender declared. One provider request opens one question: asking again with the same provider_request returns
 * the question already open.
 */
export function ask(dir, { credential, items, blocked = null, declared = null, channel = 'cli', providerRequest = null, validity = {}, task = null, now = new Date() }) {
  return transact(dir, (state, emit) => {
    const ref = authenticate(state, credential);
    if (providerRequest) {
      const key = JSON.stringify(providerRequest);
      const open = Object.values(state.questions).find((q) => q.question.session === ref.id && JSON.stringify(q.question.provider_request) === key);
      if (open) return { id: open.question.id, duplicate: true, class: open.question.class, authority: open.question.authority };
    }
    const triage = classify({ kind: 'question', items, blocked, declared });
    const question = { v: CONTRACT_VERSION, id: id('q'), session: ref.id, task: task ?? ref.task, items, provider_request: providerRequest, channel, blocked, class: triage.class, authority: triage.authority, validity, opened: now.toISOString() };
    const checked = validateQuestion(question);
    if (!checked.ok) refuse('invalid', checked.errors.join('; '));
    emit('question.opened', { question });
    return { id: question.id, duplicate: false, class: question.class, authority: question.authority };
  }, { now });
}

/**
 * An enrolled session offers a task to mint (orbit morse propose-mint; docs/MORSE.md, "Mint proposals"). It is a
 * question of class scope with the fixed MINT_OPTIONS and authority operator whatever the grant says, so Morse may
 * recommend and never decides it (decide refuses by: morse). The same draft from one session for one origin task is
 * one proposal: offered again while it is open, it returns the first. Stamped with its sender; nothing is minted.
 */
export function proposeMint(dir, { credential, title, summary, why = null, type = null, task = null, now = new Date() }) {
  return transact(dir, (state, emit) => {
    const ref = authenticate(state, credential);
    const mint = { v: CONTRACT_VERSION, title, summary, why, type, origin_task: task ?? ref.task ?? null };
    const checked = validateMintProposal(mint);
    if (!checked.ok) refuse('invalid', checked.errors.join('; '));
    const same = Object.values(state.questions).find((q) => q.question.mint && q.question.session === ref.id && OPEN.includes(q.state)
      && JSON.stringify(q.question.mint) === JSON.stringify(mint));
    if (same) return { id: same.question.id, duplicate: true };
    const items = [{ question: `Mint "${title}"?`, header: 'Mint proposal', options: MINT_OPTIONS.map((label) => ({ label })) }];
    const question = { v: CONTRACT_VERSION, id: id('q'), session: ref.id, task: mint.origin_task, items, provider_request: null, channel: 'cli', blocked: null,
      class: 'scope', authority: 'operator', validity: {}, opened: now.toISOString(), mint };
    const valid = validateQuestion(question);
    if (!valid.ok) refuse('invalid', valid.errors.join('; '));
    emit('question.opened', { question });
    return { id: question.id, duplicate: false };
  }, { now });
}

/**
 * Refuse a write from a host generation that is no longer the running one: a superseded host keeps no authority.
 * `generation` undefined is a caller outside the host (a worker, the operator), which the fence does not apply to.
 */
export function fence(state, generation) {
  if (generation === undefined) return;
  if (state.host.state !== 'running' || state.host.generation !== generation) refuse('superseded', `host generation ${generation} is not running Morse (generation ${state.host.generation}, ${state.host.state})`);
}

const entryOf = (state, qid) => state.questions[qid] ?? refuse('unknown', `no question ${qid}`);
const OPEN = ['open', 'proposed', 'escalated', 'decided'];

/** Record a proposal for a question's current revision. A proposal is advice: it decides nothing. */
export function propose(dir, qid, proposal, { generation, now = new Date() } = {}) {
  const checked = validateProposal(proposal);
  if (!checked.ok) refuse('invalid', checked.errors.join('; '));
  return transact(dir, (state, emit) => {
    fence(state, generation);
    const q = entryOf(state, qid);
    if (proposal.question !== qid || proposal.question_revision !== q.revision) refuse('stale', `the proposal answers revision ${proposal.question_revision}; the question is at ${q.revision}`);
    if (!OPEN.includes(q.state)) refuse('closed', `${qid} is ${q.state}`);
    emit('question.proposed', { id: qid, proposal });
  }, { now });
}

/** Count one reasoning attempt on a question, and the usage it cost. */
export function recordAttempt(dir, qid, { turns = 1, usd = 0, now = new Date() } = {}) {
  return transact(dir, (state, emit) => {
    entryOf(state, qid);
    emit('question.attempted', { id: qid });
    emit('usage.recorded', { turns, usd, question: qid });
  }, { now });
}

/** Hand a question to the operator, with why. */
export function escalate(dir, qid, reason, { now = new Date() } = {}) {
  return transact(dir, (state, emit) => {
    const q = entryOf(state, qid);
    if (!OPEN.includes(q.state)) refuse('closed', `${qid} is ${q.state}`);
    if (q.state !== 'escalated') emit('question.escalated', { id: qid, reason });
  }, { now });
}

/**
 * Accept one decision for a question's revision. Morse's decision needs `expectedRevision` to be current and no decision
 * yet for that revision, and never decides an operator question; a second decision for the same revision is refused, so
 * restarts, duplicates and races accept one. The operator's decision supersedes an unapplied one; over an applied answer it
 * becomes a correction: a new revision, the earlier decision kept in its history. Returns { revision, superseded, corrected }.
 * `derivedFrom` ({ discussion, turn }) records the conversation reply an operator's answer was drafted from: still the
 * operator's own decision, made through its review (ops/morse_panel.mjs respond), never a reply turned into one.
 */
export function decide(dir, { qid, by, answers, expectedRevision, proposal = null, generation, token = null, correction = false, derivedFrom = null, now = new Date() }) {
  if (!['morse', 'operator'].includes(by)) refuse('invalid', 'a decision is by morse or operator');
  if (!answers || typeof answers !== 'object' || !Object.keys(answers).length) refuse('invalid', 'a decision needs answers');
  if (derivedFrom !== null && (by !== 'operator' || !/^discussion-[a-f0-9-]+$/.test(derivedFrom?.discussion ?? '') || !/^[\w.:-]{1,160}$/.test(derivedFrom?.turn ?? '')))
    refuse('invalid', 'derived_from is the operator\'s draft source: { discussion, turn }');
  const source = derivedFrom ? { derived_from: { discussion: derivedFrom.discussion, turn: derivedFrom.turn } } : {};
  return transact(dir, (state, emit) => {
    const q = entryOf(state, qid);
    if (token && token !== submissionToken(state, q, +now)) refuse('stale', 'The question, suggestion or delivery changed. Refresh and review before submitting.');
    { const fit = answersFit(q, answers); if (!fit.ok) refuse('invalid', fit.reason); }
    if (by === 'operator' && expectedRevision !== undefined && expectedRevision !== q.revision) refuse('stale', 'The question revision changed');
    if (by === 'morse') {
      if (proposal) { const allowed = authorize(state, { action: ACTION_FOR[q.question.class], questionClass: q.question.class, task: q.question.task ? { id: q.question.task } : null, grantRevision: proposal.grant_revision, now: +now }); if (!allowed.ok) refuse('authority', allowed.reason); }
      if (proposal && (proposal.guidance_revision ?? '0') !== guidanceFor(state, q.question.task, +now).revision) refuse('stale', 'Guidance changed during reasoning');
      if (generation === undefined) refuse('superseded', 'a decision by Morse names the running host generation');
      fence(state, generation);
      if (q.question.authority === 'operator') refuse('authority', `${qid} is a ${q.question.class} question: only the operator decides it`);
      if (q.state === 'escalated') refuse('authority', `${qid} was handed to the operator: ${q.escalation.reason}`);
      if (!OPEN.includes(q.state)) refuse('closed', `${qid} is ${q.state}`);
      if (expectedRevision !== q.revision) refuse('stale', `decided against revision ${expectedRevision}; the question is at ${q.revision}`);
      if (q.decision) refuse('decided', `${qid} revision ${q.revision} already has a decision by ${q.decision.by}`);
      emit('question.decided', { id: qid, revision: q.revision, by, answers, proposal, guidance_revision: guidanceFor(state, q.question.task, +now).revision });
      return { revision: q.revision, superseded: false, corrected: false };
    }
    if (['closed', 'cancelled', 'stale'].includes(q.state)) refuse('closed', `${qid} is ${q.state}`);
    if (q.decision?.by === 'operator' && q.delivery !== 'applied' && JSON.stringify(q.decision.answers) === JSON.stringify(answers)) return { revision: q.revision, superseded: false, corrected: false };
    if (token && ['delivered', 'applied', 'uncertain'].includes(q.delivery) && !correction) refuse('correction', 'The worker may have received this answer; choose Correct answer explicitly');
    if (q.delivery === 'applied' || q.state === 'resolved' || (correction && q.decision)) {
      emit('question.corrected', { id: qid, revision: q.revision + 1, reason: 'the operator answered after an applied answer' });
      emit('question.decided', { id: qid, revision: q.revision, by, answers, proposal, guidance_revision: guidanceFor(state, q.question.task, +now).revision, ...source });
      return { revision: q.revision, superseded: false, corrected: true };
    }
    const superseded = Boolean(q.decision);
    if (superseded) emit('question.revised', { id: qid, revision: q.revision + 1, validity: q.question.validity });
    emit('question.decided', { id: qid, revision: q.revision, by, answers, proposal, guidance_revision: guidanceFor(state, q.question.task, +now).revision, ...source });
    return { revision: q.revision, superseded, corrected: false };
  }, { now });
}

/**
 * Record one delivery stage for a question's decided revision: delivered, applied, failed or uncertain. A receipt for a
 * revision that is no longer the decided one is refused, so an old answer's late application never resolves a new one.
 */
export function recordReceipt(dir, qid, revision, stage, via, { evidence = null, reason = null, now = new Date() } = {}) {
  const r = receipt(stage, via, { evidence, reason, now });
  const checked = validateReceipt(r);
  if (!checked.ok) refuse('invalid', checked.errors.join('; '));
  return transact(dir, (state, emit) => {
    const q = entryOf(state, qid);
    if (['closed', 'cancelled', 'stale'].includes(q.state)) refuse('closed', 'The question is closed; this receipt cannot reopen it');
    if (!q.decision || q.decision.revision !== revision) refuse('stale', `${qid} has no decision at revision ${revision}`);
    if (q.delivery === 'applied') return { duplicate: true };
    emit('question.receipt', { id: qid, revision, receipt: r });
    return { duplicate: false };
  }, { now });
}

/**
 * Mark a question's assumptions changed (its plan revision moved, its provider request was cleared): a new revision,
 * and an unapplied decision is dropped. With stale: true the question is closed as stale instead, for a request the
 * provider no longer holds.
 */
export function revise(dir, qid, { validity = null, stale = false, reason, now = new Date() }) {
  return transact(dir, (state, emit) => {
    const q = entryOf(state, qid);
    if (!OPEN.includes(q.state)) return { revision: q.revision, changed: false };
    if (stale) { emit('question.closed', { id: qid, state: 'stale', by: 'morse', reason }); return { revision: q.revision, changed: true }; }
    emit('question.revised', { id: qid, revision: q.revision + 1, validity: validity ?? q.question.validity });
    return { revision: q.revision + 1, changed: true };
  }, { now });
}

/** Close a question: by the operator (closed), or cancelled by its asker. */
export function close(dir, qid, { by, reason, credential = null, token = null, now = new Date() }) {
  return transact(dir, (state, emit) => {
    const q = entryOf(state, qid);
    if (token && token !== submissionToken(state, q, +now)) refuse('stale', 'The question or delivery changed. Refresh before closing it.');
    if (token && ['delivered', 'applied', 'uncertain'].includes(q.delivery)) refuse('correction', 'The worker may have received the answer; choose an explicit correction.');
    if (by === 'session') {
      const ref = authenticate(state, credential);
      if (ref.id !== q.question.session) refuse('not-yours', `${qid} was asked by ${q.question.session}`);
    } else if (!['operator', 'observed'].includes(by)) refuse('invalid', 'a question is closed by the operator, cancelled by its asker, or closed on what an adapter observed');
    if (!OPEN.includes(q.state)) return { changed: false };
    emit('question.closed', { id: qid, state: by === 'session' ? 'cancelled' : 'closed', by, reason });
    return { changed: true };
  }, { now });
}

/**
 * Record an action's intent before the external call that carries it out: { id, existing }. The idempotency key finds
 * an action already intended, whose outcome the caller then reconciles instead of acting again.
 */
export function intend(dir, { kind, target, key, params = {}, now = new Date() }) {
  return transact(dir, (state, emit) => {
    const existing = Object.values(state.actions).find((a) => a.key === key);
    if (existing) return { id: existing.id, existing };
    const actionId = id('act');
    emit('action.intended', { id: actionId, kind, target, key, params });
    return { id: actionId, existing: null };
  }, { now });
}

/** Record an action's outcome: applied, failed, or uncertain (the call's result is unknown until reconciled). */
export function complete(dir, actionId, outcome, receiptValue, { now = new Date(), launch = null } = {}) {
  if (!['applied', 'failed', 'uncertain'].includes(outcome)) refuse('invalid', 'an outcome is applied, failed or uncertain');
  return transact(dir, (state, emit) => {
    const a = state.actions[actionId] ?? refuse('unknown', `no action ${actionId}`);
    if (a.receipt?.via === 'operator') return;
    if (a.state !== outcome) {
      if (a.state === 'applied') refuse('settled', `${actionId} was already applied`);
      emit('action.completed', { id: actionId, outcome, receipt: receiptValue });
    }
    if (launch) emit('launch.recorded', launch);
  }, { now });
}

export const needsSettlement = (a) => ['escalated', 'uncertain', 'failed'].includes(a.state) && a.receipt?.via !== 'operator';

/** Record the operator's judgement and, for a launch, its place in the task's attempt history. */
export function settleAction(dir, actionId, outcome, { reason = null, now = new Date() } = {}) {
  if (!['applied', 'failed'].includes(outcome)) refuse('invalid', 'settle needs an outcome of applied or failed');
  return transact(dir, (state, emit) => {
    const a = state.actions[actionId] ?? refuse('unknown', `no action ${actionId}`);
    if (a.receipt?.via === 'operator') refuse('settled', `${actionId} was already settled by the operator`);
    if (!needsSettlement(a)) refuse('invalid', `${actionId} is ${a.state}. Only escalated, uncertain or failed actions can be settled.`);
    emit('action.completed', { id: a.id, outcome, receipt: receipt(outcome, 'operator', { reason, now }) });
    if (a.kind === 'launch') {
      const attempts = Object.values(state.launches).filter(l => l.task === a.target);
      // launchOne keys each intent as launch:<task>:<attempt>. A failed attempt can already have a record.
      const attempt = a.key.split(':').at(-1);
      const id = `launch-${a.target.toLowerCase()}-${attempt}`;
      const previous = state.launches[id]?.previous ?? attempts.map(l => l.run).filter(Boolean);
      emit('launch.recorded', { id, task: a.target, run: null, outcome: outcome === 'applied' ? 'launched' : 'lost', detail: reason, previous });
    }
  }, { now });
}

/** The actions whose outcome is not known: intended and never completed, or uncertain. Recovery reconciles these. */
export const unsettled = (state) => Object.values(state.actions).filter((a) => a.state === 'intended' || a.state === 'uncertain');

/**
 * Open a question for a headless run from its run inbox (lib/inbox.mjs), whose envelope check is the sender's proof: only
 * the run's own worker writes worker kinds into its folder. The run gets a session record the first time (its address is
 * the run's), with no token handed out, and one inbox message opens one question. Returns ask's result.
 */
export function askBridged(dir, { project, run, provider = 'claude', envelope, items, now = new Date() }) {
  return transact(dir, (state, emit) => {
    const providerRequest = { inbox: envelope.messageId, run: run.id };
    const key = JSON.stringify(providerRequest);
    const open = Object.values(state.questions).find((q) => JSON.stringify(q.question.provider_request) === key);
    if (open) return { id: open.question.id, duplicate: true, class: open.question.class, authority: open.question.authority };
    const native = String(run.session ?? run.id).replace(/[^\w.:@+-]/g, '-');
    // The host replays old run inboxes. A late question still belongs to its run, even after the monitor retired it.
    let ref = Object.values(state.sessions).findLast(s => s.ref.provider === provider && s.ref.run === run.id)?.ref
      ?? activeSession(state, sessionAddress(provider, native));
    if (!ref) {
      ref = { v: CONTRACT_VERSION, id: sessionAddress(provider, native), project, provider, native, mode: 'headless', incarnation: `inc-${randomUUID()}`, task: run.task, run: run.id, parent: null,
        worktree: run.worktree ?? null, terminal: null, version: null, capabilities: ['notice', 'capture', 'answer'], enrolled: now.toISOString() };
      const checked = validateSessionRef(ref);
      if (!checked.ok) refuse('invalid', checked.errors.join('; '));
      emit('session.enrolled', { ref, token_hash: hash(randomBytes(24).toString('base64url')) });
    }
    const triage = classify({ kind: 'question', items, declared: envelope.kind === 'help' ? null : 'clarification' });
    const question = { v: CONTRACT_VERSION, id: id('q'), session: ref.id, task: run.task, items, provider_request: providerRequest, channel: 'inbox', blocked: null, class: triage.class, authority: triage.authority,
      validity: envelope.metadata?.plan_revision ? { plan_revision: envelope.metadata.plan_revision } : {}, opened: now.toISOString() };
    const checked = validateQuestion(question);
    if (!checked.ok) refuse('invalid', checked.errors.join('; '));
    emit('question.opened', { question });
    return { id: question.id, duplicate: false, class: question.class, authority: question.authority };
  }, { now });
}
