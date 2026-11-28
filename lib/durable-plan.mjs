// Version 1 data contract. No provider execution, selection policy or filesystem access.
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

export const LIMITS = Object.freeze({ record: 8 * 1024 * 1024, input: 256 * 1024, snapshot: 256 * 1024, text: 4096, steps: 256, revisions: 2048, stepResult: 512 });
// Shared by free-text producers and the strict durable validator. Unicode mode matches only lone surrogates.
const unsafeText = /[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u;
/** Lossy display/context text only: preserve newlines and whole code points within the UTF-16 text bound. */
export function boundedText(value, limit = LIMITS.text) {
  const cap = Math.min(limit, LIMITS.text);
  let out = '';
  for (const point of String(value)) {
    const safe = unsafeText.test(point) ? ' ' : point;
    if (out.length + safe.length > cap) break;
    out += safe;
  }
  return out;
}
export class PlanError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export const fail = (message, code = 'invalid') => { throw new PlanError(code, message); };
const need = (condition, message, code) => { if (!condition) fail(message, code); };
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const same = isDeepStrictEqual;
const clone = x => structuredClone(x);
const integer = n => Number.isSafeInteger(n) && n > 0;
const token = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,199}$/.test(x);
// A model id may carry a bracketed context suffix, as Orbit's roster ids do (chain/harnesses.mjs: claude-opus-5-5[1m]).
const modelId = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/@+\-[\]]{0,199}$/.test(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
function keys(x, allowed, required = allowed) {
  need(object(x), 'expected an object');
  need(Object.keys(x).every(k => allowed.includes(k)), 'unknown field; use a versioned extension');
  need(required.every(k => Object.hasOwn(x, k)), `required fields: ${required.join(', ')}`);
}
function list(x, max = 256) { need(Array.isArray(x) && x.length <= max, `expected an array of at most ${max} entries`); }
function unique(values) { need(new Set(values).size === values.length, 'duplicate identity'); }

/** Bound all JSON, including opaque extensions; nothing here is executable or trusted prompt text. */
export function plainData(value, limit = LIMITS.input) {
  need(Buffer.byteLength(JSON.stringify(value) ?? '') <= limit, 'record exceeds byte limit');
  let nodes = 0;
  function walk(x, depth, path) {
    need(depth <= 20 && ++nodes <= 30000, 'record exceeds structural limit');
    if (typeof x === 'string') {
      need(x.length <= LIMITS.text, `${path}: text exceeds ${LIMITS.text} characters (UTF-16 units)`);
      need(!unsafeText.test(x), `${path}: text contains a disallowed control character, bidi control or lone surrogate`);
    } else if (Array.isArray(x)) { list(x, LIMITS.revisions); x.forEach((v, i) => walk(v, depth + 1, `${path}[${i}]`)); }
    else if (object(x)) {
      need([Object.prototype, null].includes(Object.getPrototypeOf(x)), 'expected plain JSON');
      for (const [k, v] of Object.entries(x)) {
        need(!['__proto__', 'constructor', 'prototype'].includes(k) && k.length <= 200, 'unsafe object key');
        const field = /^[A-Za-z_$][\w$]*$/.test(k) ? `${path === '$' ? '' : path + '.'}${k}` : `${path}[${JSON.stringify(k)}]`;
        walk(k, depth + 1, `${field} (key)`); walk(v, depth + 1, field);
      }
    } else need(x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)), 'expected JSON data');
  }
  walk(value, 0, '$');
  return value;
}
function writer(x) {
  keys(x, ['provider', 'session_id']);
  need(token(x.provider) && token(x.session_id), 'writer requires provider and session_id');
}
function binding(x) {
  keys(x, ['kind', 'id']);
  need(['task', 'run', 'initiative'].includes(x.kind) && token(x.id), 'invalid task/run/initiative binding');
}
const bindingKey = x => `${x.kind}:${x.id}`;
const writerKey = x => JSON.stringify([x.provider, x.session_id]);
function source(x) {
  keys(x, ['kind', 'ref']);
  need(token(x.kind) && text(x.ref), 'source requires kind and ref');
}
function goal(x) { keys(x, ['text', 'source']); need(text(x.text), 'goal text is required'); source(x.source); }
function profile(x) {
  keys(x, ['provider', 'model', 'effort', 'model_provider', 'profile_id'], ['provider', 'model', 'effort']);
  need(token(x.provider) && modelId(x.model) && (x.effort === null || token(x.effort)), 'invalid model/effort profile');
  for (const field of ['model_provider', 'profile_id']) need(x[field] === undefined || token(x[field]), `invalid profile ${field}`);
}
function native(x) {
  keys(x, ['provider', 'session_id', 'task_id']);
  need(Object.values(x).every(token), 'invalid native task identity');
}
function extensions(x) {
  need(object(x), 'extensions must be an object');
  for (const [name, ext] of Object.entries(x)) {
    need(token(name) && object(ext) && integer(ext.version), 'extension requires name and positive version');
  }
}
// The inputs a revision cites (docs/DURABLE-PLAN.md#planfence). Optional: earlier records have none. Null cites nothing.
const sha256 = x => x === null || (typeof x === 'string' && /^[a-f0-9]{64}$/.test(x));
function citations(x) {
  keys(x, ['task_file_sha', 'deps', 'base_sha', 'kind_template_sha', 'pack_revision']);
  need(sha256(x.task_file_sha) && sha256(x.kind_template_sha) && sha256(x.pack_revision), 'invalid derived_from sha');
  need(x.base_sha === null || (typeof x.base_sha === 'string' && /^[a-f0-9]{40,64}$/.test(x.base_sha)), 'invalid derived_from base_sha');
  need(x.deps === null || (object(x.deps) && Object.entries(x.deps).every(([id, status]) => token(id) && (status === null || token(status)))), 'invalid derived_from deps');
}
// What admitted an assignment's configuration and on whose authority it is qualified. Optional: earlier records have none.
const ASSIGNMENT_LABELS = ['admission', 'qualification_authority', 'qualification_reference'];
function assignment(x, p) {
  const stored = ['plan_id', 'step_id', 'step_revision', 'plan_revision', 'decision_revision', 'binding', 'scope', 'role', 'requested', 'mode', 'operator_lock', 'acceptance_ref', 'policy_ref', 'qualification_ref', 'input_refs', 'recovery_refs', 'provenance', 'reason'];
  keys(x, [...stored, ...ASSIGNMENT_LABELS], stored);
  const step = p.steps.find(s => s.id === x.step_id);
  need(x.plan_id === p.plan_id && step && integer(x.step_revision) && x.step_revision <= step.semantic_revision, 'foreign or invalid assignment identity');
  need(integer(x.plan_revision) && x.plan_revision <= p.revision && integer(x.decision_revision), 'invalid assignment revision');
  binding(x.binding);
  need(p.bindings.some(b => same(b, x.binding)), 'foreign assignment binding');
  for (const key of ['scope', 'role', 'acceptance_ref', 'policy_ref', 'qualification_ref', 'reason']) need(text(x[key]), `assignment ${key} is required`);
  for (const key of ASSIGNMENT_LABELS) need(x[key] === undefined || text(x[key]), `invalid assignment ${key}`);
  need(['fixed', 'automatic', 'override'].includes(x.mode) && typeof x.operator_lock === 'boolean', 'invalid assignment mode/lock');
  profile(x.requested); source(x.provenance);
  for (const k of ['input_refs', 'recovery_refs']) { list(x[k]); need(x[k].every(text), 'invalid reference'); }
}
function receipt(x, p, assignments) {
  keys(x, ['attempt_id', 'dispatch_key', 'step_id', 'decision_revision', 'receipt_ref', 'actual', 'observation']);
  need(token(x.attempt_id) && token(x.dispatch_key) && text(x.receipt_ref), 'invalid execution receipt reference');
  need(assignments.some(a => a.step_id === x.step_id && a.decision_revision === x.decision_revision), 'receipt references unknown assignment');
  need(['confirmed', 'unknown', 'mismatch'].includes(x.observation), 'invalid receipt observation');
  if (x.actual !== null) profile(x.actual);
  need(x.actual !== null || x.observation === 'unknown', 'unknown actual cannot be confirmed');
}

export function validatePlan(p, identity = p?.identity) {
  plainData(p, LIMITS.snapshot);
  const core = ['version', 'plan_id', 'identity', 'revision', 'parent_revision', 'lifecycle', 'goal', 'steps', 'current_step', 'bindings', 'attachments', 'extensions', 'pr', 'branch', 'writer', 'created_at', 'updated_at', 'event'];
  keys(p, [...core, 'derived_from'], core);
  if (p.derived_from !== undefined) citations(p.derived_from);
  need(p.version === 1 && token(p.plan_id), 'unsupported plan version or invalid plan id');
  keys(p.identity, ['repository', 'worktree', 'git_dir']);
  need(Object.values(p.identity).every(text) && same(p.identity, identity), 'foreign repository/worktree identity');
  need(integer(p.revision) && p.parent_revision === p.revision - 1, 'invalid plan revision');
  need(['active', 'retired'].includes(p.lifecycle), 'invalid lifecycle');
  goal(p.goal); writer(p.writer);
  need(text(p.branch) && (p.pr === null || text(p.pr)), 'invalid branch/PR metadata');
  need([p.created_at, p.updated_at].every(x => typeof x === 'string' && Number.isFinite(Date.parse(x)) && new Date(x).toISOString() === x), 'invalid timestamp');
  keys(p.event, ['operation', 'reason', 'id', 'request_hash']);
  need(['create', 'update', 'attach', 'retire', 'revise', 'receipt', 'status'].includes(p.event.operation) && text(p.event.reason), 'invalid revision event');
  need((p.lifecycle === 'retired') === (p.event.operation === 'retire'), 'lifecycle/event mismatch');
  need((p.event.id === null || token(p.event.id)) && (p.event.request_hash === null || /^[a-f0-9]{64}$/.test(p.event.request_hash)), 'invalid event identity');
  list(p.bindings); need(p.bindings.length > 0, 'a task/run/initiative binding is required');
  p.bindings.forEach(binding); unique(p.bindings.map(bindingKey));
  list(p.attachments);
  p.attachments.forEach(a => { keys(a, ['writer', 'binding']); writer(a.writer); binding(a.binding); need(p.bindings.some(b => same(b, a.binding)), 'foreign attachment binding'); });
  unique(p.attachments.map(a => `${writerKey(a.writer)}:${bindingKey(a.binding)}`));
  need(p.attachments.some(a => same(a.writer, p.writer)), 'writer is not attached');
  list(p.steps, LIMITS.steps); unique(p.steps.map(s => s.id));
  const nativeIds = [];
  for (const s of p.steps) {
    const stored = ['id', 'text', 'status', 'depends_on', 'native_ids', 'semantic_revision', 'requirements_ref'];
    keys(s, [...stored, ...STEP_OUTCOME], stored);
    need(s.result === undefined || s.result === null || (text(s.result) && s.result.length <= LIMITS.stepResult), `step result is short text or a §sha handle, at most ${LIMITS.stepResult} characters`);
    need(s.external_job_id === undefined || s.external_job_id === null || token(s.external_job_id), 'step external_job_id is an identifier such as pr:12');
    need(token(s.id) && text(s.text) && integer(s.semantic_revision) && (s.requirements_ref === null || text(s.requirements_ref)), 'invalid step');
    need(['pending', 'in_progress', 'completed', 'blocked', 'deleted'].includes(s.status), 'invalid step status');
    list(s.depends_on); unique(s.depends_on);
    need(s.depends_on.every(id => id !== s.id && p.steps.some(d => d.id === id)), 'unknown/self dependency');
    list(s.native_ids); s.native_ids.forEach(n => { native(n); nativeIds.push(JSON.stringify([n.provider, n.session_id, n.task_id])); });
  }
  unique(nativeIds);
  const visiting = new Set(), visited = new Set();
  function visit(s) {
    need(!visiting.has(s.id), 'cyclic step dependencies');
    if (visited.has(s.id)) return;
    visiting.add(s.id); s.depends_on.forEach(id => visit(p.steps.find(d => d.id === id)));
    visiting.delete(s.id); visited.add(s.id);
  }
  p.steps.forEach(visit);
  const current = p.steps.filter(s => s.status === 'in_progress');
  need(current.length <= 1 && p.current_step === (current[0]?.id ?? null), 'current_step must match the single in_progress step');
  extensions(p.extensions);
  const r = p.extensions.routing;
  if (r?.version === 1) {
    keys(r, ['version', 'assignments', 'receipts']);
    list(r.assignments, 1024); list(r.receipts, 1024);
    const revisions = new Map();
    for (const a of r.assignments) {
      assignment(a, p);
      need(a.decision_revision === (revisions.get(a.step_id) ?? 0) + 1, 'nonsequential decision revision');
      revisions.set(a.step_id, a.decision_revision);
    }
    r.receipts.forEach(x => receipt(x, p, r.assignments)); unique(r.receipts.map(x => x.attempt_id));
  }
  return p;
}

/** Read eligibility is always advisory; this function can never return launch permission. */
export function routingState(p, stepId, scopeBinding) {
  const s = p.steps.find(x => x.id === stepId), r = p.extensions.routing;
  if (p.lifecycle === 'retired' || !s || s.status === 'deleted') return 'invalidated';
  if (!r) return 'unassigned';
  if (r.version !== 1) return 'unsupported';
  const a = r.assignments.findLast(x => x.step_id === stepId && (!scopeBinding || same(x.binding, scopeBinding)));
  if (!a) return 'unassigned';
  return a.step_revision === s.semantic_revision ? 'needs_revalidation' : 'needs_revision';
}

// What a step produced and the outside job doing it. Optional: earlier records have none, and neither is semantic.
const STEP_OUTCOME = ['result', 'external_job_id'];
function steps(input, old = []) {
  list(input, LIMITS.steps);
  const result = input.map(x => {
    keys(x, ['id', 'text', 'status', 'depends_on', 'native_ids', 'requirements_ref', 'semantic_change', ...STEP_OUTCOME], ['text', 'status']);
    const prior = old.find(s => s.id === x.id);
    need(!prior || prior.status !== 'deleted', 'deleted step id cannot be revived');
    need(x.status !== 'deleted', 'delete a step by omitting it from the full steps array');
    if (x.semantic_change !== undefined) need(typeof x.semantic_change === 'boolean', 'semantic_change must be boolean');
    const dependencies = x.depends_on ?? prior?.depends_on ?? [];
    const requirements = Object.hasOwn(x, 'requirements_ref') ? x.requirements_ref : prior?.requirements_ref ?? null;
    const changed = !!prior && (x.semantic_change === true || !same(dependencies, prior.depends_on) || requirements !== prior.requirements_ref);
    const nativeIds = [...(prior?.native_ids ?? [])];
    for (const n of x.native_ids ?? []) if (!nativeIds.some(a => same(a, n))) nativeIds.push(n);
    const outcome = {};
    for (const key of STEP_OUTCOME) if (Object.hasOwn(x, key) || prior?.[key] !== undefined) outcome[key] = Object.hasOwn(x, key) ? x[key] : prior[key];
    return { id: x.id ?? randomUUID(), text: x.text, status: x.status, depends_on: dependencies, native_ids: nativeIds, semantic_revision: (prior?.semantic_revision ?? 1) + Number(changed), requirements_ref: requirements, ...outcome };
  });
  // Tombstones keep native IDs and assignment references; position and title never infer identity.
  for (const s of old) if (!result.some(x => x.id === s.id)) result.push({ ...s, status: 'deleted' });
  return result;
}

/** Pure revision reducer used by the store, with hand-built inputs also usable by future adapters. */
export function transition(previous, operation, input, { identity, revision, branch, time = new Date().toISOString(), planId = randomUUID(), requestHash = null, derivedFrom } = {}) {
  plainData(input); writer(input.writer); need(text(input.reason), 'revision reason is required');
  if (previous) validatePlan(previous, identity);
  const common = ['writer', 'reason', 'event_id'];
  const fields = {
    create: ['goal', 'bindings', 'steps', 'extensions', 'pr'], update: ['goal', 'steps', 'pr', 'replan'],
    attach: ['binding'], retire: [], revise: ['assignments'], receipt: ['receipt'], status: ['status'],
  };
  need(Object.hasOwn(fields, operation), 'unknown operation');
  keys(input, [...common, ...fields[operation]], ['writer', 'reason']);
  let p;
  if (operation === 'create') {
    need(!previous || previous.lifecycle === 'retired', 'an active plan already exists');
    p = { version: 1, plan_id: planId, identity: clone(identity), lifecycle: 'active', goal: clone(input.goal), steps: steps(input.steps), bindings: clone(input.bindings), attachments: [], extensions: clone(input.extensions ?? {}), pr: input.pr ?? null, branch, created_at: time };
    need(Array.isArray(p.bindings) && p.bindings.length > 0, 'a task/run/initiative binding is required');
    need(!p.extensions.routing || p.extensions.routing.version !== 1, 'use revise to record version 1 routing intent');
    need(!p.extensions.status || p.extensions.status.version !== 1, 'use status to record the status block');
    p.attachments = p.bindings.map(b => ({ writer: clone(input.writer), binding: clone(b) }));
    if (derivedFrom) p.derived_from = clone(derivedFrom);
  } else {
    need(previous?.lifecycle === 'active', 'no active plan', 'missing');
    p = clone(previous);
    if (operation !== 'attach') need(p.attachments.some(a => same(a.writer, input.writer)), 'writer is not attached; use orbit plan attach explicitly');
    if (operation === 'update') {
      if (input.goal !== undefined) {
        if (!same(input.goal, p.goal)) for (const s of p.steps) s.semantic_revision++;
        p.goal = clone(input.goal);
      }
      if (input.steps !== undefined) p.steps = steps(input.steps, p.steps);
      if (input.pr !== undefined) p.pr = input.pr;
      need(input.replan === undefined || typeof input.replan === 'boolean', 'replan must be boolean');
      if (input.replan === true && derivedFrom) p.derived_from = clone(derivedFrom);
    } else if (operation === 'attach') {
      binding(input.binding);
      if (!p.bindings.some(b => same(b, input.binding))) p.bindings.push(clone(input.binding));
      const a = { writer: clone(input.writer), binding: clone(input.binding) };
      if (!p.attachments.some(b => same(b, a))) p.attachments.push(a);
    } else if (operation === 'retire') p.lifecycle = 'retired';
    else if (operation === 'status') {
      // One block, replaced whole and never appended to: history holds what it said before.
      need(object(input.status), 'status must be an object');
      p.extensions.status = { ...clone(input.status), version: 1 };
    } else {
      p.extensions.routing ??= { version: 1, assignments: [], receipts: [] };
      const r = p.extensions.routing;
      need(r.version === 1, 'unsupported routing version; preserved without interpretation');
      if (operation === 'revise') {
        list(input.assignments); need(input.assignments.length > 0, 'assignments are required');
        unique(input.assignments.map(a => a.step_id));
        for (const a of input.assignments) {
          const required = ['step_id', 'step_revision', 'binding', 'scope', 'role', 'requested', 'mode', 'operator_lock', 'acceptance_ref', 'policy_ref', 'qualification_ref', 'input_refs', 'recovery_refs', 'provenance'];
          keys(a, [...required, ...ASSIGNMENT_LABELS], required);
          const step = p.steps.find(s => s.id === a.step_id);
          need(step && step.status !== 'deleted' && a.step_revision === step.semantic_revision, 'assignment requires current live step revision');
          const latest = r.assignments.findLast(x => x.step_id === a.step_id);
          r.assignments.push({ ...clone(a), plan_id: p.plan_id, plan_revision: revision, decision_revision: (latest?.decision_revision ?? 0) + 1, reason: input.reason });
        }
      } else {
        need(!r.receipts.some(x => x.attempt_id === input.receipt?.attempt_id), 'attempt receipt is immutable');
        r.receipts.push(clone(input.receipt));
      }
    }
  }
  p.revision = revision; p.parent_revision = revision - 1;
  p.current_step = p.steps.find(s => s.status === 'in_progress')?.id ?? null;
  p.writer = clone(input.writer); p.updated_at = time;
  p.event = { operation, reason: input.reason, id: input.event_id ?? null, request_hash: requestHash };
  return validatePlan(p, identity);
}
