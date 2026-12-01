// gates.mjs: the operator's gate records (docs/ROUTER.md, "Operator modes"; docs/plans/model-routing.md, "Gates and
// activation"). A record is the operator's statement about a gate's evidence, kept as one line of a private,
// append-only file in the main checkout. Nothing here rewrites a line: a later record replaces an earlier one for
// its gate, which is also how a record is withdrawn. An exception is a line of the same file, the operator's statement
// that G2, G3 or G4 goes without its evidence: verdict `excepted`, a reference in place of evidence, never a pass. Who
// may record is the command's rule (ops/router.mjs).
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXCEPTABLE_GATES, exceptedGates, gateGaps, isException } from './modes.mjs';

export const GATES = Object.freeze(['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7']);
export const VERDICTS = Object.freeze(['pass', 'fail', 'inconclusive']);

export const routerDir = (main) => join(main, '.orbit', 'router');
export const gateStore = (main) => join(routerDir(main), 'gates.jsonl');

const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;

/** An ISO date or zoned date-time in milliseconds, or NaN. V8 rolls 02-31 into March, so the day is checked too. */
export function instant(text) {
  if (typeof text !== 'string' || !ISO.test(text)) return NaN;
  const day = text.slice(0, 10), start = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(start.getTime()) && start.toISOString().startsWith(day) ? Date.parse(text) : NaN;
}

const validStatement = (r) => (r.verdict === 'excepted' ? isException(r.gate, r)
  : VERDICTS.includes(r.verdict) && typeof r.evidence === 'string' && r.evidence.trim() !== '');
const validRow = (r) => r !== null && typeof r === 'object' && GATES.includes(r.gate) && validStatement(r)
  && !Number.isNaN(instant(r.expires_at)) && (r.surface === null || (typeof r.surface === 'string' && r.surface !== ''));

/** What a record and an exception share, or a throw with the reason. A date means 00:00 UTC on it, as Date.parse reads it. */
function scope({ expires, surface, now }) {
  const at = instant(expires);
  if (Number.isNaN(at)) throw new Error(`--expires takes a date (YYYY-MM-DD) or a zoned ISO time, not ${expires}`);
  if (at <= now) throw new Error(`--expires ${expires} has passed`);
  if (surface !== null && !surface.trim()) throw new Error('--surface names a surface');
  return { expires_at: new Date(at).toISOString(), surface, recorded_at: new Date(now).toISOString(), seat: 'operator' };
}

/** Build a record, or throw with the reason it cannot be recorded. */
export function gateRecord({ gate, verdict, evidence, expires, surface = null, now = Date.now() }) {
  if (!GATES.includes(gate)) throw new Error(`${gate} is not a gate: ${GATES.join(', ')}`);
  if (!VERDICTS.includes(verdict)) throw new Error(`${verdict} is not a verdict: ${VERDICTS.join(', ')}`);
  if (typeof evidence !== 'string' || !evidence.trim()) throw new Error('--evidence names what the verdict rests on');
  return { gate, verdict, evidence, ...scope({ expires, surface, now }) };
}

/** Build an exception, or throw with the reason it cannot be recorded. G1 is the proof the controls work, so it keeps needing a pass. */
export function gateException({ gate, reference, expires, surface, now = Date.now() }) {
  if (!GATES.includes(gate)) throw new Error(`${gate} is not a gate: ${GATES.join(', ')}`);
  if (gate === 'G1') throw new Error('G1 cannot be excepted: it is the proof the controls work');
  if (!EXCEPTABLE_GATES.includes(gate)) throw new Error(`${gate} cannot be excepted: only G2, G3 and G4 can`);
  if (typeof reference !== 'string' || !reference.trim()) throw new Error('--reference names what the exception rests on');
  if (typeof surface !== 'string') throw new Error('--surface names the surface the exception covers');
  return { gate, verdict: 'excepted', reference, ...scope({ expires, surface, now }) };
}

/** The folder holds machine-local router state, private and out of Git whatever the project ignores. */
export function privateRouterDir(main) {
  const dir = routerDir(main), ignore = join(dir, '.gitignore');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  if (!existsSync(ignore)) writeFileSync(ignore, '*\n', { mode: 0o600 });
  return dir;
}

/** Append one JSON line to a private file. A torn last line stays as it is; the new one starts on a line of its own. */
export function appendPrivateLine(file, row) {
  const torn = existsSync(file) && !/(^|\n)$/.test(readFileSync(file, 'utf8'));
  appendFileSync(file, `${torn ? '\n' : ''}${JSON.stringify(row)}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
}

/** Append one record. */
export function appendGateRecord(main, record) {
  privateRouterDir(main);
  appendPrivateLine(gateStore(main), record);
}

/**
 * Each gate's latest record, as modes.gateGaps reads them: `{ gates, unreadable }`. With `surface`, a gate's latest is
 * its last record naming that surface or none; failing that its last record at all, which gateGaps refuses for the
 * mismatch. A line that cannot be read might have said anything about any gate, so it hides every record before it:
 * they count again only once recorded again. `unreadable` is the last such line's number, or null. `surfaces` are the
 * ones the records still counting name. A missing store is no records; any other read error throws.
 */
export function readGates(main, { surface = null } = {}) {
  let text;
  try { text = readFileSync(gateStore(main), 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return { gates: {}, unreadable: null, surfaces: [] };
    throw e;
  }
  const applies = (r) => !surface || !r.surface || r.surface === surface;
  let gates = {}, unreadable = null, surfaces = new Set();
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    let row = null;
    try { row = JSON.parse(line); } catch { /* unreadable: handled below */ }
    if (!validRow(row)) { gates = {}; surfaces = new Set(); unreadable = i + 1; return; }
    if (row.surface) surfaces.add(row.surface);
    if (applies(row) || !gates[row.gate] || !applies(gates[row.gate])) gates[row.gate] = row;
  });
  return { gates, unreadable, surfaces: [...surfaces].sort() };
}

/** The store's records for an automatic launch on `surface`; `warn` says when an unreadable line is costing a gate. */
export function storeGates(main, surface, warn = () => {}) {
  const { gates, unreadable } = readGates(main, { surface });
  if (unreadable && gateGaps(gates, { surface }).length) warn(`router: gate-store-unreadable: line ${unreadable} of ${gateStore(main)} cannot be read; records before it do not count until recorded again`);
  return gates;
}

/** A surface no record names, for what a launch anywhere else would get. */
const ANY_OTHER = '\0';

/**
 * `orbit router gate show`: every gate's latest record, whether gateGaps counts it as current, automatic's gaps and its
 * current exceptions. Without `surface` a gate's latest may come from any surface, so what a launch would get is answered
 * per surface in `automatic_by_surface`, whenever a record names one; its `surface: null` row is every other surface.
 */
export function gateView(main, { surface = null, now = Date.now() } = {}) {
  const { gates, unreadable, surfaces } = readGates(main, { surface });
  const answer = (at) => {
    const on = { now, surface: at ?? ANY_OTHER }, { gates: theirs } = readGates(main, { surface: on.surface });
    return { surface: at, automatic_gaps: gateGaps(theirs, on), automatic_excepted: exceptedGates(theirs, on) };
  };
  return { ...surfaceGateView(gates, { now, surface }), store: gateStore(main), surface, unreadable,
    automatic_by_surface: !surface && surfaces.length ? [...surfaces, null].map(answer) : [] };
}

export function surfaceGateView(gates, { now, surface }) {
  const gaps = new Set(gateGaps(gates, { now, surface, required: GATES }));
  return { automatic_gaps: gateGaps(gates, { now, surface }), automatic_excepted: exceptedGates(gates, { now, surface }),
    gates: GATES.map((gate) => ({ gate, record: gates[gate] ?? null, current: !gaps.has(gate) })) };
}
