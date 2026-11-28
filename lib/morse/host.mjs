// host.mjs: the Morse host, one running generation per project (docs/MORSE.md, "Host"). Each tick bridges the run
// inboxes, reconciles actions left unsettled (lib/morse/reconcile.mjs), then takes the waiting questions most urgent first:
// a question for the operator, or one the grant does not cover, is escalated; a question answered before on the same task
// is answered the same way; anything else gets one bounded reasoning turn, whose proposal the host checks before it
// decides anything. At the coordinate stage it then wakes at most one exited app-server Codex session that has unread
// messages (lib/morse/wake.mjs) and launches at most one eligible task (lib/morse/schedule.mjs). Last it runs at most one
// queued operator message (lib/morse/discussion.mjs), so conversation never goes before a worker. Stopping
// Morse returns every waiting question to the operator and leaves workers, their worktrees and the journal alone.
// Spec: tests/morse-host.test.mjs.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { appendEnvelope, orbitNotice, readInbox, READ_FILE } from '../inbox.mjs';
import { alive } from '../../plugin/lib/worktree-owner.mjs';
import { askBridged, BrokerRefusal, decide, escalate, propose, recordAttempt, recordReceipt, send, unsettled } from './broker.mjs';
import { ACTION_FOR, authorize, budgetAllows } from './grant.mjs';
import { answersFit, reason, TURN_TIMEOUT_MS } from './reasoning.mjs';
import { load, transact } from './store.mjs';
import { knownAnswer, queue } from './triage.mjs';
import { reserveTurn, finishTurn } from './turns.mjs';
import { currentSuggestion } from './answers.mjs';
import { guidanceFor, refreshGuidance } from './guidance.mjs';
import { applyHostExit, HOST_EXIT, hostExit, processBirth } from './process.mjs';
import { reconcileAction } from './reconcile.mjs';
import { CONTRACT_VERSION } from './contracts.mjs';
import { wakeNext } from './wake.mjs';

/** What Morse may do, by delivery stage (docs/MORSE.md, "Stages"). Each stage includes the ones before it. */
export const STAGES = Object.freeze(['observe', 'answer', 'coordinate', 'transfer']);
export const stageAllows = (stage, needed) => STAGES.indexOf(stage) >= STAGES.indexOf(needed);

/** The default seconds between ticks, which a generation records so readers know how often it beats. */
export const DEFAULT_INTERVAL = 30;

/**
 * How old a heartbeat may be before its host is taken for gone: two intervals and a whole reasoning turn, since the host
 * beats once at the start of each tick and a tick may hold one turn.
 */
export const staleAfterMs = (interval) => 2 * (Number(interval) > 0 ? Number(interval) : DEFAULT_INTERVAL) * 1000 + TURN_TIMEOUT_MS;

/**
 * Whether a host is there to answer: the journal says running, its process is alive, and its heartbeat is fresh. A host
 * that ended without recording its stop (a killed terminal, a crash) still reads `running` in the journal; this is what
 * every reader of the host's state asks instead (the Claude hook, `orbit morse status`, FOR YOU).
 */
export function hostLive(state, { now = Date.now(), isAlive = alive } = {}) {
  const h = state?.host;
  if (h?.state !== 'running' || !Number.isSafeInteger(h.pid) || !isAlive(h.pid)) return false;
  const beat = Date.parse(h.beat ?? h.started);
  return Number.isFinite(beat) && +now - beat <= staleAfterMs(h.interval);
}

/**
 * Start a host generation: { generation }. Refused while another generation's process is alive; a generation whose
 * process has ended (or whose pid now belongs to another process) is taken over, one higher. `interval` is the seconds
 * between its ticks; `identity` is the process's birth (process.mjs), `stage` the stage it runs at.
 * An owned launch supplies `authorize`, rechecked under the journal lock before it may register.
 */
export function startHost(dir, { pid = process.pid, isAlive = alive, identity = processBirth(pid), stage = null, provider = null, interval = DEFAULT_INTERVAL, authorize = null, now = new Date() } = {}) {
  let folded = false;
  const result = transact(dir, (state, emit) => {
    if (authorize && !authorize()) throw new BrokerRefusal('superseded', 'The owned Morse launch was stopped or replaced before registration');
    const h = state.host;
    if (h.state === 'running') {
      const alive = isAlive(h.pid) && (!h.identity || processBirth(h.pid) === h.identity);
      if (alive && h.pid !== pid) throw new BrokerRefusal('running', `Morse is already running (generation ${h.generation}, pid ${h.pid})`);
      const stopped = applyHostExit(state, hostExit(dir), alive);
      if (stopped !== state) {
        emit('host.stopped', { generation: h.generation, reason: stopped.host.reason });
        folded = true;
      }
    }
    const generation = h.generation + 1;
    emit('host.started', { generation, pid, identity, stage, provider, interval });
    return { generation };
  }, { now });
  // Only discard the note after the batch is durable. A leftover note cannot match the new generation.
  if (folded) {
    try { rmSync(join(dir, HOST_EXIT), { force: true }); } catch { /* the journal already carries the stop */ }
  }
  return result;
}

/** Record that a running generation is still there: { beat }, false when that generation is no longer the one running. */
export function heartbeat(dir, { generation, now = new Date() }) {
  return transact(dir, (state, emit) => {
    if (state.host.state !== 'running' || state.host.generation !== generation) return { beat: false };
    emit('host.heartbeat', { generation });
    return { beat: true };
  }, { now });
}

/**
 * Stop Morse: the running generation stops, and each question still waiting for a decision goes back to the operator
 * (unless `handBack` is false). Nothing is killed, unlocked or deleted. Returns { returned }: the questions handed back.
 * With `generation`, only that generation, while running, stops: a superseded or already stopped host changes nothing.
 */
export function stopHost(dir, { reason = 'stopped by the operator', generation = null, handBack = true, now = new Date() } = {}) {
  return transact(dir, (state, emit) => {
    if (generation !== null && (state.host.generation !== generation || state.host.state !== 'running')) return { returned: [] };
    if (state.host.state === 'running') emit('host.stopped', { generation: state.host.generation, reason });
    const returned = [];
    if (!handBack) return { returned };
    for (const q of Object.values(state.questions)) {
      if (['open', 'proposed'].includes(q.state)) { emit('question.escalated', { id: q.question.id, reason: `Morse stopped: ${reason}` }); returned.push(q.question.id); }
    }
    return { returned };
  }, { now });
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const textOf = (envelope) => envelope.parts.filter((p) => p.kind === 'text').map((p) => p.text).join(' ');

/** The headless runs under a dispatch folder: [{ dir, run }]. */
export function runsUnder(root) {
  let names;
  try { names = readdirSync(root); } catch { return []; }
  return names.flatMap((name) => {
    const dir = join(root, name), run = readJson(join(dir, 'run.json'));
    return run?.id === name && typeof run.task === 'string' ? [{ dir, run: { id: run.id, task: run.task, session: run.session ?? null, provider: run.provider ?? 'claude', worktree: run.worktree ?? null } }] : [];
  });
}

/**
 * Bridge the run inboxes into Morse: each clarify and help from a run's worker opens a question (once per message), and
 * each status and report becomes a message to Morse. The inbox stays the run's store of record. Returns { opened, errors }.
 */
export function bridgeInboxes(dir, { project, dispatchRoot, now = new Date() }) {
  const out = { opened: [], errors: [] };
  for (const { dir: runDir, run } of runsUnder(dispatchRoot)) {
    const { rows, error } = readInbox(runDir, run);
    if (error) { out.errors.push(`${run.id}: ${error}`); continue; }
    for (const e of rows) {
      if (e.from === 'orbit') continue;
      try {
        if (['clarify', 'help'].includes(e.kind)) {
          const r = askBridged(dir, { project, run, provider: run.provider, envelope: e, items: [{ question: textOf(e).slice(0, 2000) }], now });
          if (!r.duplicate) out.opened.push(r.id);
        } else {
          send(dir, { from: 'morse', purpose: 'morse', kind: e.kind === 'report' ? 'report' : 'status', body: `${run.task} (${run.id}): ${textOf(e)}`.slice(0, 3000), task: run.task, messageId: `inbox-${e.messageId}`.slice(0, 128), now });
        }
      } catch (err) { out.errors.push(`${run.id} ${e.messageId}: ${err.message}`); }
    }
  }
  return out;
}

/**
 * Deliver decided answers to inbox questions, as Orbit notices in the asking run's inbox, and mark applied those the run
 * has read (its inbox-read.json names the notice). Returns { delivered, applied, errors }.
 */
export function deliverInboxAnswers(dir, { dispatchRoot, now = new Date() }) {
  refreshGuidance(dir);
  const out = { delivered: [], applied: [], errors: [] };
  const { state } = load(dir);
  const runs = new Map(runsUnder(dispatchRoot).map((r) => [r.run.id, r]));
  for (const q of Object.values(state.questions)) {
    if (q.question.channel !== 'inbox' || q.state !== 'decided' || !q.decision) continue;
    const at = runs.get(q.question.provider_request?.run);
    if (!at) continue;
    const messageId = `morse-${q.question.id}-r${q.decision.revision}`.slice(0, 128);
    try {
      if (q.delivery === 'pending') {
        const say = `Morse answered your question (${q.question.id}): ${Object.values(q.decision.answers).join(' / ')}${q.decision.by === 'operator' ? ' (the operator\'s answer)' : ''}`;
        const r = appendEnvelope(at.dir, at.run, orbitNotice({ run: at.run, messageId, say: say.slice(0, 2000), provenance: `morse:${q.decision.by}`, now }));
        if (!r.ok) throw new Error(r.errors.join('; '));
        recordReceipt(dir, q.question.id, q.decision.revision, 'delivered', 'inbox', { evidence: messageId, now });
        out.delivered.push(q.question.id);
      } else if (q.delivery === 'delivered') {
        const read = readJson(join(at.dir, READ_FILE))?.read ?? [];
        const row = read.find((r) => r.messageId === messageId);
        if (row) { recordReceipt(dir, q.question.id, q.decision.revision, 'applied', 'inbox', { evidence: `read ${row.at} by ${row.delivery}`, now }); out.applied.push(q.question.id); }
      }
    } catch (e) { out.errors.push(`${q.question.id}: ${e.message}`); }
  }
  return out;
}

/** Recent decisions on record, for a turn's context: the same task's resolved questions, newest first. */
function decisionsFor(state, task, limit = 8) {
  return Object.values(state.questions)
    .filter((q) => q.state === 'resolved' && q.decision && (!task || q.question.task === task))
    .sort((a, b) => b.closed.localeCompare(a.closed)).slice(0, limit)
    .map((q) => ({ question: q.question.items.map((i) => i.question), answers: q.decision.answers, by: q.decision.by, at: q.closed }));
}

/**
 * One tick of the host: { handled: [{ id, outcome, reason }], bridged, delivered }. `deps` carries what the host reads
 * from elsewhere: taskOf(id) the backlog row, impact(id) how many tasks wait on it, reasonFn the reasoning turn,
 * reconcile(action) an unsettled action's settlement (lib/morse/reconcile.mjs by default), dispatchRoot the run folders
 * to bridge and reconcile launches against, and launch() the coordinate stage's one launch per tick, after the questions
 * (lib/morse/schedule.mjs launchNext), whose result is reported with them. Before that launch, at the coordinate stage
 * with a dispatchRoot, the tick wakes at most one exited app-server Codex session for its unread messages
 * (lib/morse/wake.mjs wakeNext), under the same admission and ceiling: the grant's workers, or `cap` (the project's drain
 * cap) when lower. `wakeEnv` is the wake process's environment. Last, once questions, launches and deliveries are done,
 * `converse({ generation, now })` starts at most one queued operator message (lib/morse/discussion.mjs
 * drainConversation), which waits while a question could still take a turn; its outcome is reported with the rest.
 */
export async function tick(dir, { generation, project, stage = 'observe', dispatchRoot = null, taskOf = () => null, impact = () => 0, reasonFn = reason, reconcile = null, launch = null, converse = null, cap = null, wakeEnv = process.env, now = () => new Date(), maxTurns = 1 } = {}) {
  refreshGuidance(dir, now());
  const handled = [];
  heartbeat(dir, { generation, now: now() });
  const bridged = dispatchRoot ? bridgeInboxes(dir, { project, dispatchRoot, now: now() }) : { opened: [], errors: [] };
  const current = (s) => s.host.state === 'running' && s.host.generation === generation;
  const superseded = () => ({ handled: [{ id: null, outcome: 'superseded', reason: `generation ${generation} is not running` }], bridged, delivered: null });
  const before = load(dir).state;
  if (!current(before)) return superseded();
  // Settle what an earlier tick or generation left unknown before acting again, so nothing is done twice.
  const settle = reconcile ?? ((a) => reconcileAction(dir, a, { dispatchRoot, now: now() }));
  for (const a of unsettled(before)) {
    try { const r = await settle(a); if (r) handled.push(r); } catch (e) { handled.push({ id: a.id, outcome: 'unreconciled', reason: e.message }); }
  }
  let turns = 0;
  const { state } = load(dir);
  if (!current(state)) return superseded();
  for (const entry of queue(state, { now: +now(), impact })) {
    const q = entry.question, id = q.id;
    if (!['open', 'proposed'].includes(entry.state)) continue;
    const done = (outcome, why) => handled.push({ id, outcome, reason: why });
    try {
      if (q.validity?.expires && Date.parse(q.validity.expires) <= +now()) { escalate(dir, id, `expired at ${q.validity.expires}`, { now: now() }); done('escalated', 'expired'); continue; }
      if (q.authority === 'operator') { escalate(dir, id, `a ${q.class} question is the operator's`, { now: now() }); done('escalated', q.class); continue; }
      const action = ACTION_FOR[q.class] ?? null;
      const task = q.task ? taskOf(q.task) : null;
      const allowed = action ? authorize(state, { action, questionClass: q.class, task, now: +now() }) : { ok: false, reason: `Morse takes no ${q.class} question` };
      if (!allowed.ok) { escalate(dir, id, allowed.reason, { now: now() }); done('escalated', allowed.reason); continue; }
      const guidance = guidanceFor(state, q.task, +now());
      const current = currentSuggestion(state, entry, +now());
      if (current && !stageAllows(stage, 'answer')) { done('waiting', 'your decision on the current suggestion'); continue; }
      const known = knownAnswer(state, entry, +now());
      let proposal;
      if (current) { const { identity: _identity, at: _at, ...valid } = current; proposal = valid; }
      else if (known && answersFit(entry, known.answers).ok) {
        proposal = { v: CONTRACT_VERSION, question: id, question_revision: entry.revision, action: 'answer', answers: known.answers, rationale: 'the same question on this task was answered and applied before', evidence: known.evidence, alternatives: [], grant_revision: state.grant.revision, guidance_revision: guidance.revision, source: 'rule' };
      } else {
        if (turns >= maxTurns) { done('waiting', 'one reasoning turn per tick'); continue; }
        const limit = state.grant.limits.reasoning_attempts ?? 2;
        if (entry.attempts >= limit) { escalate(dir, id, `${entry.attempts} reasoning attempts without an answer`, { now: now() }); done('escalated', 'attempts'); continue; }
        const budget = budgetAllows(state, { now: +now() });
        if (!budget.ok) { done('waiting', budget.reason); continue; }
        turns += 1;
        const turnId = reserveTurn(dir, { purpose: 'question', question: id, generation, now: now() });
        let r;
        try { r = await reasonFn({ entry, task, grant: state.grant, guidance, decisions: decisionsFor(state, q.task) }); }
        catch (e) { r = { error: e.message, usd: null }; }
        finishTurn(dir, turnId, { ...r, result: r.proposal ?? null, now: now() });
        if (r.proposal) r.proposal.guidance_revision ??= guidance.revision;
        if (r.error || !r.proposal) { done('failed-turn', r.error ?? 'no proposal'); continue; }
        proposal = r.proposal;
      }
      propose(dir, id, proposal, { generation, now: now() });
      if (proposal.action === 'escalate') { escalate(dir, id, `Morse recommends the operator decide: ${proposal.rationale}`, { now: now() }); done('escalated', 'recommended'); continue; }
      const fit = answersFit(entry, proposal.answers);
      if (!fit.ok) { escalate(dir, id, `the proposed answer does not fit: ${fit.reason}`, { now: now() }); done('escalated', fit.reason); continue; }
      const recheck = authorize(load(dir).state, { action, questionClass: q.class, task: q.task ? taskOf(q.task) : null, grantRevision: proposal.grant_revision, now: +now() });
      if (!recheck.ok) { escalate(dir, id, recheck.reason, { now: now() }); done('escalated', recheck.reason); continue; }
      if (!stageAllows(stage, 'answer')) { done('proposed', 'observe stage: shown to the operator, not applied'); continue; }
      decide(dir, { qid: id, by: 'morse', answers: proposal.answers, expectedRevision: proposal.question_revision, proposal, generation, now: now() });
      done('decided', proposal.source);
    } catch (e) {
      if (e instanceof BrokerRefusal && e.code === 'superseded') { done('superseded', e.message); break; }
      done('error', e.message);
    }
  }
  if (dispatchRoot && stageAllows(stage, 'coordinate') && current(load(dir).state)) {
    try {
      const ceiling = Math.min(load(dir).state.grant?.limits?.workers ?? 0, cap ?? Infinity);
      handled.push(...wakeNext(dir, { root: dispatchRoot, ceiling, taskOf, env: wakeEnv, now: now() }));
    } catch (e) { handled.push({ id: null, outcome: 'wake-error', reason: e.message }); }
  }
  if (launch && stageAllows(stage, 'coordinate')) {
    try { const r = await launch(); if (r) handled.push(r); } catch (e) { handled.push({ id: null, outcome: 'launch-error', reason: e.message }); }
  }
  const delivered = dispatchRoot ? deliverInboxAnswers(dir, { dispatchRoot, now: now() }) : null;
  if (converse && current(load(dir).state)) {
    try { const r = await converse({ generation, now }); if (r) handled.push(r); } catch (e) { handled.push({ id: null, outcome: 'conversation-error', reason: e.message }); }
  }
  return { handled, bridged, delivered };
}
