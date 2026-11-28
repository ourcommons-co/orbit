// contracts.mjs: Morse's versioned public contracts (docs/MORSE.md, "Contracts"). Each validator names every fault and
// returns { ok: true, value } or { ok: false, errors }; nothing here reads or writes state. The records are closed: an
// unknown key is refused, so a newer Morse's record is never half-read by an older one. Task, execution, ownership and
// terminal identity stay separate fields: a tab or a pid is never an address.
import { plainData } from '../durable-plan.mjs';

export const CONTRACT_VERSION = 1;
/** One message's body, as JSON. Larger evidence travels as references. The run inbox's own limit (lib/inbox.mjs). */
export const MAX_BODY_BYTES = 4096;
export const PROVIDERS = Object.freeze(['claude', 'codex', 'mirror']);
export const LAUNCH_MODES = Object.freeze(['interactive', 'headless', 'app-server', 'acp', 'exec']);
/** The intake classes, most urgent first (docs/MORSE.md, "Triage"). */
export const CLASSES = Object.freeze(['failure', 'ownership', 'permission', 'scope', 'decision', 'clarification', 'information']);
/** The classes only the operator decides, whatever a grant says. */
export const OPERATOR_CLASSES = Object.freeze(['failure', 'permission']);
export const MESSAGE_KINDS = Object.freeze(['notice', 'status', 'report', 'question', 'answer', 'help']);
/** What a grant may allow Morse to do; `launch` and `transfer` are the coordinate and transfer stages. */
export const ACTION_CLASSES = Object.freeze(['answer-clarification', 'answer-decision', 'reprioritize', 'revise-scope', 'launch', 'transfer', 'ownership-coordination']);
export const QUESTION_STATES = Object.freeze(['open', 'proposed', 'escalated', 'decided', 'resolved', 'closed', 'cancelled', 'stale']);
export const DELIVERY_STATES = Object.freeze(['none', 'pending', 'delivered', 'applied', 'failed', 'uncertain']);
export const TRANSFER_STATES = Object.freeze(['requested', 'pausing', 'stopped', 'assigned', 'acknowledged', 'aborted']);
/** A queued operator message (lib/morse/discussion.mjs): waiting, running, or settled one of three ways. */
export const CONVERSATION_STATES = Object.freeze(['queued', 'started', 'replied', 'failed', 'cancelled']);
/** The most messages one discussion holds queued, and the longest a message may be. */
export const MAX_QUEUED_PER_DISCUSSION = 5;
export const MAX_MESSAGE_CHARS = 6000;
/** Reasoning turns an hour kept back for questions: conversation waits rather than leave fewer (morse.conversationReserve). */
export const DEFAULT_CONVERSATION_RESERVE = 5;
/** The stores' bounds: the journal is folded into its checkpoint at COMPACT_BYTES and refused past MAX_JOURNAL_BYTES. */
export const COMPACT_BYTES = 4 * 1024 * 1024;
export const MAX_JOURNAL_BYTES = 64 * 1024 * 1024;
/** One named discussion's transcript, after which another is started (lib/morse/discussion.mjs). */
export const MAX_DISCUSSION_BYTES = 2_000_000;

const TOKEN = /^[\w.:@+-]{1,128}$/;
const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x) => typeof x === 'string' && x.trim().length > 0;
export const token = (x) => typeof x === 'string' && TOKEN.test(x);
const time = (x) => typeof x === 'string' && Number.isFinite(Date.parse(x));
const nullable = (ok) => (x) => x === null || ok(x);
const revision = (x) => Number.isSafeInteger(x) && x >= 0;

/** Check `value` against a closed shape: { key: [required, predicate, what] }. */
function shape(value, fields, name) {
  if (!object(value)) return [`${name} must be an object`];
  const errors = Object.keys(value).filter((k) => !Object.hasOwn(fields, k)).map((k) => `${name}.${k} is not a ${name} key`);
  for (const [k, [required, ok, what]] of Object.entries(fields)) {
    if (!Object.hasOwn(value, k)) { if (required) errors.push(`${name}.${k} is missing`); continue; }
    if (!ok(value[k])) errors.push(`${name}.${k} must be ${what}`);
  }
  return errors;
}

const result = (value, errors) => (errors.length ? { ok: false, errors } : { ok: true, value });
const sized = (value, limit) => {
  try { plainData(value, limit); } catch (e) { return [e.message]; }
  const size = Buffer.byteLength(JSON.stringify(value));
  return size > limit ? [`larger than ${limit} bytes (${size})`] : [];
};

/** Whom a SessionRef can do what for: each field a capability name the harness registry qualified (lib/morse/capabilities.mjs). */
const capabilityList = (x) => Array.isArray(x) && x.every(token);

/**
 * SessionRef: one enrolled session. `id` is Orbit's address for it (morse:<provider>:<native id>); `incarnation` changes
 * on every enrollment, so a restarted process that inherits an id never inherits the earlier incarnation's authority.
 */
export function validateSessionRef(value) {
  return result(value, shape(value, {
    v: [true, (x) => x === CONTRACT_VERSION, `${CONTRACT_VERSION}`],
    id: [true, token, 'a token'],
    project: [true, text, 'the project main checkout'],
    provider: [true, (x) => PROVIDERS.includes(x), PROVIDERS.join(', ')],
    native: [true, token, "the provider's own session id"],
    mode: [true, (x) => LAUNCH_MODES.includes(x), LAUNCH_MODES.join(', ')],
    incarnation: [true, token, 'a token'],
    task: [true, nullable(token), 'a task id or null'],
    run: [true, nullable(token), 'a run id or null'],
    parent: [true, nullable(token), "the parent session's id or null"],
    worktree: [true, nullable(text), 'a path or null'],
    terminal: [true, nullable(text), 'a terminal destination or null'],
    version: [true, nullable(text), 'the client version or null'],
    capabilities: [true, capabilityList, 'a list of capability names'],
    enrolled: [true, time, 'a timestamp'],
  }, 'session'));
}

/** Message: one authenticated, project-bound message through the broker. `from` is set by the broker, never the sender. */
export function validateMessage(value) {
  const errors = shape(value, {
    v: [true, (x) => x === CONTRACT_VERSION, `${CONTRACT_VERSION}`],
    id: [true, token, 'a token'],
    from: [true, token, "the sender's session id, or operator, or morse"],
    to: [true, nullable(token), "a recipient session id, or null when the purpose routes it"],
    purpose: [true, nullable((x) => ['morse', 'operator', 'peer'].includes(x)), 'morse, operator, peer or null'],
    kind: [true, (x) => MESSAGE_KINDS.includes(x), MESSAGE_KINDS.join(', ')],
    body: [true, text, 'nonempty text'],
    correlation: [true, nullable(token), 'a token or null'],
    causation: [true, nullable(token), 'a token or null'],
    task: [true, nullable(token), 'a task id or null'],
    plan_revision: [true, nullable(revision), 'a revision or null'],
    evidence: [true, (x) => Array.isArray(x) && x.length <= 16 && x.every(text), 'at most 16 references'],
    at: [true, time, 'a timestamp'],
  }, 'message');
  if (!errors.length) errors.push(...sized(value, MAX_BODY_BYTES));
  if (!errors.length && value.to === null && value.purpose === null) errors.push('message needs a recipient or a purpose');
  return result(value, errors);
}

const option = (x) => object(x) && text(x.label) && Object.keys(x).every((k) => ['label', 'description'].includes(k)) && (x.description === undefined || typeof x.description === 'string');
const item = (x) => object(x) && text(x.question) && (x.id === undefined || token(x.id)) && (x.header === undefined || typeof x.header === 'string')
  && (x.options === undefined || (Array.isArray(x.options) && x.options.every(option))) && (x.multiSelect === undefined || typeof x.multiSelect === 'boolean')
  && Object.keys(x).every((k) => ['id', 'question', 'header', 'options', 'multiSelect'].includes(k));

/**
 * Question: a blocked worker's question, its original wording and options kept verbatim. `provider_request` is the
 * provider's own identity for the pending request (a Claude tool_use_id, a Codex thread/turn/request id), which a reply
 * must match. `validity` holds what the answer assumes: a plan revision or HEAD that, once changed, makes it stale.
 */
/** A MintProposal's bounds, in characters (orbit morse propose-mint; docs/MORSE.md, "Mint proposals"). */
export const MINT_LIMITS = Object.freeze({ title: 120, summary: 2000, why: 1000 });
/** A mint proposal's fixed options: only the operator chooses one, whatever the grant says. */
export const MINT_OPTIONS = Object.freeze(['Mint it', 'Edit first', 'Discard']);
const within = (n) => (x) => text(x) && x.length <= n;

/** MintProposal: a draft task an enrolled session offers. It mints nothing: the operator decides, through MINT. */
export function validateMintProposal(value) {
  const errors = shape(value, {
    v: [true, (x) => x === CONTRACT_VERSION, `${CONTRACT_VERSION}`],
    title: [true, within(MINT_LIMITS.title), `a title of 1 to ${MINT_LIMITS.title} characters`],
    summary: [true, within(MINT_LIMITS.summary), `a summary of 1 to ${MINT_LIMITS.summary} characters`],
    why: [true, nullable(within(MINT_LIMITS.why)), `why, up to ${MINT_LIMITS.why} characters, or null`],
    type: [true, nullable((x) => typeof x === 'string' && /^[A-Z]{1,3}$/.test(x)), 'a work type code (EN, BF, NF, ...) or null'],
    origin_task: [true, nullable(token), 'the task it came from, or null'],
  }, 'mint proposal');
  return result(value, errors);
}

export function validateQuestion(value) {
  const errors = shape(value, {
    v: [true, (x) => x === CONTRACT_VERSION, `${CONTRACT_VERSION}`],
    id: [true, token, 'a token'],
    session: [true, token, "the asking session's id"],
    task: [true, nullable(token), 'a task id or null'],
    items: [true, (x) => Array.isArray(x) && x.length >= 1 && x.length <= 4 && x.every(item), '1 to 4 { question, options? } items'],
    provider_request: [true, nullable((x) => object(x) && Object.values(x).every((v) => token(v) || v === null)), 'an object of ids or null'],
    channel: [true, (x) => ['cli', 'claude-hook', 'codex-app-server', 'inbox', 'operator'].includes(x), 'cli, claude-hook, codex-app-server, inbox or operator'],
    blocked: [true, nullable(text), 'the blocked operation, or null'],
    class: [true, (x) => CLASSES.includes(x), CLASSES.join(', ')],
    authority: [true, (x) => ['morse', 'operator'].includes(x), 'morse or operator'],
    validity: [true, (x) => object(x) && Object.keys(x).every((k) => ['plan_revision', 'head', 'expires'].includes(k)), '{ plan_revision?, head?, expires? }'],
    opened: [true, time, 'a timestamp'],
    // a mint proposal's draft (proposeMint): only on a scope question the operator alone decides
    mint: [false, (x) => validateMintProposal(x).ok, 'a MintProposal'],
  }, 'question');
  if (!errors.length && value.mint && (value.class !== 'scope' || value.authority !== 'operator')) errors.push('question.mint: a mint proposal is a scope question for the operator');
  if (!errors.length) errors.push(...sized(value, MAX_BODY_BYTES * 2));
  return result(value, errors);
}

/** DecisionProposal: what the reasoning turn (or a deterministic rule) proposes. It applies nothing by itself. */
export function validateProposal(value) {
  const errors = shape(value, {
    v: [true, (x) => x === CONTRACT_VERSION, `${CONTRACT_VERSION}`],
    question: [true, token, 'the question id'],
    question_revision: [true, revision, 'the question revision it answers'],
    action: [true, (x) => ['answer', 'escalate'].includes(x), 'answer or escalate'],
    answers: [true, (x) => object(x) && Object.values(x).every((v) => typeof v === 'string'), '{ question text: answer }'],
    rationale: [true, text, 'nonempty text'],
    evidence: [true, (x) => Array.isArray(x) && x.every(text), 'a list of references'],
    alternatives: [true, (x) => Array.isArray(x) && x.every(text), 'a list of considered alternatives'],
    grant_revision: [true, nullable(revision), 'the grant revision it relies on, or null'],
    guidance_revision: [false, (x) => typeof x === 'string', 'a guidance revision'],
    source: [true, (x) => ['rule', 'model', 'operator'].includes(x), 'rule, model or operator'],
  }, 'proposal');
  if (!errors.length && value.action === 'answer' && !Object.keys(value.answers).length) errors.push('an answer proposal needs answers');
  return result(value, errors);
}

const limits = (x) => object(x) && Object.entries(x).every(([k, v]) => ['workers', 'reasoning_turns_per_hour', 'reasoning_attempts', 'usd_per_day'].includes(k) && Number.isFinite(v) && v >= 0);

/**
 * Grant: the operator's machine-checked delegation to Morse. Host code enforces it at every action; a revoked or expired
 * grant, an excluded task or an action class it does not list is refused whatever the reasoning turn proposes.
 */
export function validateGrant(value) {
  return result(value, shape(value, {
    v: [true, (x) => x === CONTRACT_VERSION, `${CONTRACT_VERSION}`],
    id: [true, token, 'a token'],
    revision: [true, (x) => Number.isSafeInteger(x) && x > 0, 'a revision above 0'],
    project: [true, text, 'the project main checkout'],
    objective: [true, text, 'nonempty text'],
    allowed: [true, (x) => Array.isArray(x) && x.every((a) => ACTION_CLASSES.includes(a)), `a list of ${ACTION_CLASSES.join(', ')}`],
    excluded: [true, (x) => Array.isArray(x) && x.every(token), 'a list of task ids'],
    only: [false, (x) => Array.isArray(x) && x.every(token), 'a list of task ids'],
    limits: [true, limits, '{ workers, reasoning_turns_per_hour, reasoning_attempts, usd_per_day }'],
    scope_editing: [true, (x) => typeof x === 'boolean', 'a boolean'],
    delegated_classes: [true, (x) => Array.isArray(x) && x.every((c) => CLASSES.includes(c) && !OPERATOR_CLASSES.includes(c)), 'classes Morse may decide (never failure or permission)'],
    valid_until: [true, nullable(time), 'a timestamp or null'],
    granted: [true, time, 'a timestamp'],
    by: [true, (x) => x === 'operator', 'operator'],
  }, 'grant'));
}

/** TransferTicket: a cooperative worktree handover. `expected` is the ownership generation (the lock reason) it replaces. */
export function validateTicket(value) {
  return result(value, shape(value, {
    v: [true, (x) => x === CONTRACT_VERSION, `${CONTRACT_VERSION}`],
    id: [true, token, 'a token'],
    worktree: [true, text, 'a worktree path'],
    predecessor: [true, token, "the owning session's id"],
    successor: [true, token, "the successor session's id"],
    expected: [true, text, 'the lock reason it replaces'],
    state: [true, (x) => TRANSFER_STATES.includes(x), TRANSFER_STATES.join(', ')],
    writer_stop: [true, nullable(object), 'writer-stop evidence or null'],
    snapshot: [true, nullable(object), 'the handoff snapshot or null'],
    acknowledged: [true, nullable(time), 'a timestamp or null'],
    reason: [true, nullable(text), 'why it is pending or aborted, or null'],
    requested: [true, time, 'a timestamp'],
  }, 'ticket'));
}

/** Receipt: what was accepted, delivered, applied or observed, with the provider's evidence or the failure's reason. */
export function validateReceipt(value) {
  return result(value, shape(value, {
    stage: [true, (x) => ['accepted', 'delivered', 'applied', 'observed', 'failed', 'uncertain'].includes(x), 'accepted, delivered, applied, observed, failed or uncertain'],
    via: [true, text, 'the channel'],
    evidence: [true, nullable(text), 'provider evidence or null'],
    reason: [true, nullable(text), 'a failure reason or null'],
    at: [true, time, 'a timestamp'],
  }, 'receipt'));
}

/** The receipt for one stage, `at` now. */
export const receipt = (stage, via, { evidence = null, reason = null, now = new Date() } = {}) => ({ stage, via, evidence, reason, at: now.toISOString() });
