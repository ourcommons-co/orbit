// codex.mjs: Morse's Codex app-server bridge (docs/MORSE.md, "Codex"; https://learn.chatgpt.com/docs/app-server). For a
// session Orbit runs under `codex app-server`, Orbit is the client: each server request for user input becomes a Morse
// question, correlated by its thread, turn, item and request id, and its decided answer is sent back while the request is
// still pending. Approval requests (a command, a file change, a permission) are permission questions: only the operator
// decides them, and their response carries the operator's decision alone. A request the server clears (serverRequest/
// resolved before a reply, the turn ending, or the process exiting) closes its question as stale, and no late reply is
// sent to it. A request's isBlocking:false is not a promise the turn ends unanswered, so it is handled as any other.
//
// The user-input response, { answers: { <question id>: { answers: [<label>] } } }, is the envelope codex-cli 0.169.0
// accepted (docs/research/morse-codex-app-server.md). Answering stays documented, not qualified, in the registry
// (chain/harnesses.mjs MORSE_CAPABILITIES): Morse's own answer is sent only where capability('codex', 'app-server',
// 'answer') is supported for the session's enrolled client version. Elsewhere the question is handed to the operator,
// and only the operator's decision goes back. A secret question never enters the journal: it is noted and left to the
// server, unanswered. Spec: tests/morse-codex.test.mjs.
import { homedir } from 'node:os';
import { ask, authenticate, complete, escalate, intend, recordReceipt, revise } from './broker.mjs';
import { capability, readQualifications } from './capabilities.mjs';
import { receipt } from './contracts.mjs';
import { load } from './store.mjs';

export const USER_INPUT = Object.freeze(['item/tool/requestUserInput', 'tool/requestUserInput']);
export const APPROVALS = Object.freeze({
  'item/commandExecution/requestApproval': (p) => `Codex asks to run ${JSON.stringify(p.command ?? '(no command)')}${p.cwd ? ` in ${p.cwd}` : ''}${p.reason ? `: ${p.reason}` : ''}`,
  'item/fileChange/requestApproval': (p) => `Codex asks to change files${p.grantRoot ? ` under ${p.grantRoot}` : ''}${p.reason ? `: ${p.reason}` : ''}`,
  'item/permissions/requestApproval': (p) => `Codex asks for more permissions${p.reason ? `: ${p.reason}` : ''}: ${JSON.stringify(p.permissions ?? p.requested ?? {}).slice(0, 400)}`,
});
const DECISIONS = ['accept', 'decline'];
const str = (x) => (x === undefined || x === null ? null : String(x).slice(0, 128).replace(/[^\w.:@+-]/g, '-'));

/** Whether Morse may answer for this session: answering is supported for its enrolled client version ({ supported, fallback }). */
export function answering(dir, credential, { home = homedir() } = {}) {
  let ref = null;
  try { ref = authenticate(load(dir).state, credential); } catch { /* an unenrolled session answers nothing */ }
  return capability('codex', 'app-server', 'answer', { version: ref?.version ?? null, probes: readQualifications(home) });
}

/**
 * A bridge for one app-server connection: { onMessage(message), pump(), pending(), close(reason) }. `reply(message)`
 * writes one JSON-RPC message to the server. `credential` is the enrolled session's token; `home` holds the machine's
 * qualifications; `note(text)` hears what the bridge declines.
 */
export function codexBridge({ dir, credential, reply, home = homedir(), note = () => {}, now = () => new Date() }) {
  const pending = new Map();   // request id → { qid, kind, items, turn, sent: revision | null, action }
  const gate = answering(dir, credential, { home });

  function open(message, kind, items) {
    const p = message.params ?? {};
    const request = { thread: str(p.threadId), turn: str(p.turnId), item: str(p.itemId), request: str(message.id) };
    const r = ask(dir, { credential, items, channel: 'codex-app-server', providerRequest: request, declared: kind === 'approval' ? 'permission' : null, now: now() });
    pending.set(String(message.id), { qid: r.id, kind, items, method: message.method, turn: request.turn, sent: null, action: null });
    if (kind === 'input' && !gate.supported && !r.duplicate) escalate(dir, r.id, `Morse does not answer Codex app-server questions here: ${gate.fallback}`, { now: now() });
    return r;
  }

  function onMessage(message) {
    if (!message || typeof message !== 'object') return null;
    if (message.id !== undefined && USER_INPUT.includes(message.method)) {
      const questions = Array.isArray(message.params?.questions) ? message.params.questions.slice(0, 4) : [];
      if (questions.some((q) => q?.isSecret)) { note(`Codex asked a secret question (request ${message.id}): Morse carries no secret, so it stays unanswered`); return null; }
      const items = questions.map((q) => ({ ...(q.id ? { id: str(q.id) } : {}), question: String(q.question ?? '').slice(0, 1000), ...(q.header ? { header: String(q.header).slice(0, 60) } : {}),
        ...(Array.isArray(q.options) && q.options.length ? { options: q.options.slice(0, 8).map((o) => ({ label: String(o.label ?? '').slice(0, 200), ...(o.description ? { description: String(o.description).slice(0, 400) } : {}) })) } : {}) }));
      if (!items.length || !items.every((i) => i.question)) return null;
      return open(message, 'input', items);
    }
    if (message.id !== undefined && Object.hasOwn(APPROVALS, message.method)) {
      return open(message, 'approval', [{ question: APPROVALS[message.method](message.params ?? {}).slice(0, 1000), options: DECISIONS.map((label) => ({ label })) }]);
    }
    if (message.method === 'serverRequest/resolved') {
      const at = pending.get(String(message.params?.requestId));
      if (!at) return null;
      pending.delete(String(message.params.requestId));
      if (at.sent !== null) {
        recordReceipt(dir, at.qid, at.sent, 'applied', 'codex-app-server', { evidence: `serverRequest/resolved ${message.params.requestId}`, now: now() });
        if (at.action) complete(dir, at.action, 'applied', receipt('applied', 'codex-app-server', { evidence: 'serverRequest/resolved', now: now() }), { now: now() });
      } else revise(dir, at.qid, { stale: true, reason: 'the server cleared the request before an answer', now: now() });
      return null;
    }
    if (message.method === 'turn/completed') {
      const turn = str(message.params?.turn?.id);
      for (const [id, at] of pending) {
        if (at.turn !== turn || at.sent !== null) continue;
        pending.delete(id);
        revise(dir, at.qid, { stale: true, reason: `the turn ended (${message.params?.turn?.status ?? 'completed'}) before an answer`, now: now() });
      }
    }
    return null;
  }

  /** The response a decision makes, or null when it cannot be expressed for this request. */
  function responseFor(at, decision) {
    if (at.kind === 'approval') {
      const choice = decision.answers[at.items[0].question];
      if (decision.by !== 'operator' || !DECISIONS.includes(choice)) return null;
      return at.method === 'item/permissions/requestApproval' ? (choice === 'decline' ? { permissions: {} } : null) : { decision: choice };
    }
    if (!gate.supported && decision.by !== 'operator') return null;
    const answers = {};
    for (const item of at.items) {
      const a = decision.answers[item.question];
      if (typeof a !== 'string') return null;
      answers[item.id ?? item.question] = { answers: [a] };   // the request names no multi-select: a label with a comma is one label
    }
    return { answers };
  }

  /** Send each decided answer whose request is still pending, once per decision revision. Returns the question ids sent. */
  function pump() {
    const { state } = load(dir);
    const sent = [];
    for (const [id, at] of pending) {
      const q = state.questions[at.qid];
      if (!q?.decision || q.state !== 'decided' || at.sent === q.decision.revision) continue;
      const result = responseFor(at, q.decision);
      if (!result) continue;
      const { id: action, existing } = intend(dir, { kind: 'codex-reply', target: at.qid, key: `codex-reply:${at.qid}:${q.decision.revision}`, params: { request: id }, now: now() });
      if (existing && existing.state !== 'intended') continue;
      try {
        reply({ id: Number.isNaN(Number(id)) ? id : Number(id), result });
        at.sent = q.decision.revision;
        at.action = action;
        recordReceipt(dir, at.qid, q.decision.revision, 'delivered', 'codex-app-server', { evidence: `response to request ${id}`, now: now() });
        sent.push(at.qid);
      } catch (e) {
        complete(dir, action, 'uncertain', receipt('uncertain', 'codex-app-server', { reason: e.message, now: now() }), { now: now() });
        recordReceipt(dir, at.qid, q.decision.revision, 'uncertain', 'codex-app-server', { reason: e.message, now: now() });
      }
    }
    return sent;
  }

  /** The connection is over: every request still waiting for its answer closes as stale, and nothing is sent later. */
  function close(reason = 'the app-server connection ended') {
    for (const [id, at] of pending) {
      pending.delete(id);
      if (at.sent !== null) continue;
      try { revise(dir, at.qid, { stale: true, reason: `${reason} (request ${id})`, now: now() }); } catch { /* closed meanwhile */ }
    }
  }

  return { onMessage, pump, close, pending: () => [...pending.entries()].map(([id, at]) => ({ id, ...at })) };
}
