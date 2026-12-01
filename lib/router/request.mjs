// request.mjs: the production `{request, ctx}` a dispatch decides from (docs/ROUTER.md, "The route input";
// T-MW1A1X09E9D6). `routeInput` assembles what `route` (controller.mjs) and `orbit plan route` take from readers the
// caller supplies (ops/router.mjs reads the project's live sources), and reports each source in `sources`. It gathers
// facts and chooses nothing: no predictor is attached, and a source that cannot be read is named as unknown and left
// out of `ctx` (holds as null, which refuses the handout), never filled with a default that could read as a pass.
import { HARNESS_IDS, MODELS } from '../../chain/harnesses.mjs';
import { DECLARED } from './eligibility.mjs';
import { plainData } from '../durable-plan.mjs';

/**
 * The records the Router decides from: the file under .orbit/router/, the entry type, and the command that writes them.
 * The key is the `ctx` field. lib/router/grants.mjs validates each record, on write and on read.
 */
export const STORES = Object.freeze({
  qualifications: Object.freeze({ file: 'qualifications.json', type: 'object', writer: 'orbit router grant qualification' }),
  exceptions: Object.freeze({ file: 'exceptions.json', type: 'object', writer: 'orbit router grant exception' }),
  incumbents: Object.freeze({ file: 'incumbents.json', type: 'object', writer: 'orbit router grant incumbent' }),
  approvedBounds: Object.freeze({ file: 'approved-bounds.json', type: 'string', writer: 'orbit router grant bound' }),
  fallbacks: Object.freeze({ file: 'fallbacks.json', type: 'object', writer: 'orbit router grant fallback' }),
  boundaryQualifications: Object.freeze({ file: 'boundary-qualifications.json', type: 'object', writer: 'orbit router grant boundary' }),
});

const TASK_FIELDS = ['id', 'status', 'owner', 'depends_on', 'tags', 'kind', 'points'];
const DEPENDENCY_FIELDS = ['id', 'status'];
// What gateReport reads of a ledger row. Titles, usage and the rest stay out: the input has a byte limit.
const LEDGER_FIELDS = ['kind', 'harness', 'model', 'outcome', 'first_pass', 'ci_attempts', 'refusals', 'intake_rejections', 'cycle_minutes', 'cycle_source'];
const pick = (row, fields) => Object.fromEntries(fields.filter((f) => row[f] !== undefined).map((f) => [f, row[f]]));

/**
 * `read` holds the readers, each throwing what it could not read: `row(id)` a backlog row, `holds(id)` `{ task, holder }`
 * for live work on the task, `ledger()` the routing ledger's rows, `store(name)` a STORES list, and `availability(harness)`
 * `{ state, as_of }`. Returns `{ request, ctx, sources, unknown }`: `sources` says for each source whether it was read,
 * has no records yet (`none-recorded`) or is `unknown` and why; `unknown` lists the names of the last.
 */
export function routeInput({ taskId, role, boundary = 'manual', session = null, declared = {}, requires = {}, now, read }) {
  const needs = { tools: requires.tools ?? [], permissions: requires.permissions ?? [] };
  const request = { task: { id: taskId }, boundary, caller: { authorized: true, session }, role, declared, requires: needs };
  // Identity and authority are exact values: validate before readers or derived keys can use them.
  plainData({ request });
  const sources = {};
  const unread = (name, detail) => { sources[name] = { status: 'unknown', detail }; };
  const gather = (name, fn, seen) => {
    try { const value = fn(); sources[name] = seen(value); return value; }
    catch (e) { unread(name, e.message); return undefined; }
  };
  const once = () => ({ status: 'read' });
  const counted = (rows) => ({ status: rows.length ? 'read' : 'none-recorded', count: rows.length });

  const row = gather('task', () => read.row(taskId), once);
  const task = row ? pick(row, TASK_FIELDS) : { id: taskId };
  plainData({ request: { task } });
  request.task = task;
  const rows = row ? { [task.id ?? taskId]: pick(row, DEPENDENCY_FIELDS) } : {};
  for (const dep of Array.isArray(task.depends_on) ? task.depends_on : []) {
    const r = gather(`dependency:${dep}`, () => read.row(dep), once);
    if (r) {
      const dependency = pick(r, DEPENDENCY_FIELDS);
      plainData({ ctx: { rows: { [dep]: dependency } } });
      rows[dep] = dependency;
    }
  }

  const ctx = { rows, holds: gather('holds', () => read.holds(taskId), counted) ?? null, roster: MODELS, now };
  sources.roster = { status: 'read', count: MODELS.length };
  for (const name of Object.keys(STORES)) {
    const records = gather(name, () => read.store(name), counted);
    if (records) ctx[name] = records;
  }
  const ledger = gather('ledger', () => read.ledger().filter((r) => r.harness && r.model).map((r) => pick(r, LEDGER_FIELDS)), counted);
  if (ledger) ctx.ledger = ledger;
  ctx.availability = {};
  for (const harness of HARNESS_IDS) {
    const reading = gather(`availability:${harness}`, () => read.availability(harness), (r) => ({ status: 'read', ...r }));
    if (reading) ctx.availability[harness] = reading.state;
  }

  if (!needs.tools.length && !needs.permissions.length) unread('requires', 'the caller declared no tools or permissions, so none is checked against a qualification');
  const undeclared = Object.keys(DECLARED).filter((f) => declared[f] === undefined);
  if (undeclared.length) unread('declared', `the caller did not declare ${undeclared.join(', ')}: the work requires high consequence coverage`);

  return { request, ctx, sources, unknown: Object.keys(sources).filter((name) => sources[name].status === 'unknown') };
}
