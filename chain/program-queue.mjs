// The program queue (docs/PROGRAM.md 8.2): `<programs dir>/queue.json`, the files `program chain` queued and the
// STOP suspension that holds them, plus `queue.jsonl`, its log. Pure over the programs dir; the step that consumes
// the queue is chain/program-chain.mjs. No model calls, no network: the recommendation reads only the program log.
import { existsSync, readFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { surface, surfacesOverlap } from './plan-check.mjs';
import { evaluateProgram } from './program-model.mjs';

export const QUEUE_VERSION = 1;
/** The terminal reasons the operator's STOP produces: `program stop` writes `operator`; a raw STOP file ends `stop-file`. */
export const STOP_REASONS = Object.freeze(['operator', 'stop-file']);
export const RESUME_COMMAND = 'orbit chain program queue resume';
export const INDEPENDENT_TEXT = 'looks independent, safe to resume';

export const queueFile = programsRoot => path.join(programsRoot, 'queue.json');
export const queueLogFile = programsRoot => path.join(programsRoot, 'queue.jsonl');
const emptyQueue = () => ({ queue_version: QUEUE_VERSION, programs: [], suspended: null });

/** The queue as written, or the empty queue when no file exists. A corrupt file throws: the operator inspects it. */
export function readQueue(programsRoot) {
  const file = queueFile(programsRoot);
  if (!existsSync(file)) return emptyQueue();
  const queue = JSON.parse(readFileSync(file, 'utf8'));
  if (!queue || typeof queue !== 'object' || !Array.isArray(queue.programs)) throw new Error(`malformed queue: ${file}`);
  return { ...emptyQueue(), ...queue };
}
export const writeQueue = (programsRoot, queue) => writeAtomic(queueFile(programsRoot), `${JSON.stringify(queue, null, 2)}\n`);

/** Read, change and write the queue under the project lock `init` takes; never nest it inside that lock. */
export function withQueue(programsRoot, fn) {
  return withLock(path.join(programsRoot, 'lock'), () => {
    const queue = readQueue(programsRoot);
    const result = fn(queue);
    writeQueue(programsRoot, queue);
    return result;
  });
}

export function appendQueueEvent(programsRoot, event, fields = {}, ts = new Date().toISOString()) {
  const entry = { ...fields, ts, event };
  appendFileSync(queueLogFile(programsRoot), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
  return entry;
}
export function readQueueLog(programsRoot) {
  const file = queueLogFile(programsRoot);
  return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
}

/**
 * What the operator's STOP covers, from the terminal reason and the STOP file: `program` only when the file's
 * content, trimmed, is exactly `program`; `total` for `program stop` (which writes `operator`), an empty file, a
 * missing file and every other content. Total is the safe default: STOP is the grant's per-project kill switch.
 */
export function stopScope(dir, reason) {
  if (reason !== 'stop-file') return 'total';
  const file = path.join(dir, 'STOP');
  if (!existsSync(file)) return 'total';
  return readFileSync(file, 'utf8').trim() === 'program' ? 'program' : 'total';
}

/**
 * The stopped program's failures and touched surfaces against the queued head: the tasks of its units not accepted,
 * its routed tasks and the units its `health` events name, and its lanes' surfaces with the files its merged pull
 * requests touched (`surface-check.files`), against the head's tasks, their `depends_on` and its lane surfaces.
 * Pure: `{ verdict, text, overlaps, head }`, `independent` with no overlap, else `dependent` naming each.
 */
export function queueRecommendation(ctx, head, { at = Date.now(), isAlive = () => false, root } = {}) {
  if (!head) return { verdict: 'independent', text: INDEPENDENT_TEXT, overlaps: [], head: null };
  const stopped = ctx.state.program, { lanes } = evaluateProgram(ctx, { at, isAlive });
  const failed = new Map();
  const fail = (task, why) => { if (task && !failed.has(task)) failed.set(task, why); };
  for (const l of lanes) for (const u of l.units) if (u.disposition !== 'accepted') for (const t of u.tasks ?? []) fail(t, `${t} not accepted by ${stopped}`);
  for (const r of ctx.runs ?? []) for (const e of r.entries) if (e.event === 'unit-end' && Array.isArray(e.routed)) for (const t of e.routed) fail(t, `${t} routed by ${stopped}`);
  for (const e of ctx.entries) if (e.event === 'health') {
    const lane = lanes.find(l => l.stage === e.stage && l.lane === e.lane);
    for (const u of lane?.units ?? []) if (e.first_unit == null || u.unit === e.first_unit) for (const t of u.tasks ?? []) fail(t, `${t} had health ${e.code} in ${stopped}`);
  }
  const touched = new Set(ctx.state.snapshot.stages.flatMap(s => s.lanes.flatMap(l => l.surfaces ?? [])));
  for (const e of ctx.entries) if (e.event === 'surface-check') for (const f of [...(e.files ?? []), ...(e.outside ?? [])]) touched.add(f);
  const records = new Map((ctx.records ?? []).map(r => [r.id, r]));
  const depends = new Map((head.tasks ?? []).flatMap(t => {
    const row = records.get(t);
    return Array.isArray(row?.depends_on) ? row.depends_on.filter(d => typeof d === 'string' && d).map(d => [d, t]) : [];
  }));
  const overlaps = [];
  for (const t of head.tasks ?? []) if (failed.has(t)) overlaps.push(`task ${failed.get(t)}`);
  for (const [d, t] of depends) if (failed.has(d) && !(head.tasks ?? []).includes(d)) overlaps.push(`task ${t} depends on ${failed.get(d)}`);
  const canonical = value => { try { return surface(value, root); } catch { return null; } };
  for (const s of head.surfaces ?? []) {
    const a = canonical(s);
    if (!a) continue;
    for (const x of touched) {
      const b = canonical(x);
      if (b && surfacesOverlap(a, b)) overlaps.push(`surface ${s} overlaps ${x} touched by ${stopped}`);
    }
  }
  const unique = [...new Set(overlaps)];
  return unique.length ? { verdict: 'dependent', text: `depends on ${unique.join('; ')}, keep suspended`, overlaps: unique, head: head.file }
    : { verdict: 'independent', text: INDEPENDENT_TEXT, overlaps: [], head: head.file };
}

/**
 * The terminal path's suspension: once, under the project lock, with the recommendation for the queued head. A queue
 * already suspended keeps its earlier record (a later ending lifts nothing). Returns the suspension written or kept.
 */
export function suspendQueue(programsRoot, ctx, { reason, at, isAlive, root }) {
  const ts = new Date(at).toISOString();
  const { suspended, head, fresh } = withQueue(programsRoot, queue => {
    if (queue.suspended) return { suspended: queue.suspended, head: queue.programs[0] ?? null, fresh: false };
    const head = queue.programs[0] ?? null;
    queue.suspended = { program: ctx.state.program, reason, scope: 'total', at: ts, recommendation: queueRecommendation(ctx, head, { at, isAlive, root }) };
    return { suspended: queue.suspended, head, fresh: true };
  });
  if (fresh) appendQueueEvent(programsRoot, 'queue-suspended', { program: ctx.state.program, reason, scope: 'total', head: head?.file ?? null, recommendation: suspended.recommendation }, ts);
  return suspended;
}
