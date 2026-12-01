// hand_out.mjs: Orbit's default rule for whether a backlog row is free to hand out to an agent right now.
//
// One rule, shared by the BATCH chain's fire-time pre-flight (chain/ready.mjs, whose DROP class is this
// rule's "no") and the Ops BACKLOG view's Ready to dispatch lens and in-flight guard. A project replaces it
// with its own by exporting handOut (and HAND_OUT_REASONS) from its adapter (docs/ADAPTER.md).
//
// A row is free when it is open; not BLOCKED or DEFERRED; not owned by the operator (backlog.operator in
// the project's Orbit config: a human's row is theirs to do); every dependency is DONE (or WONTFIX for an initiative-closure); it is not
// IN_PROGRESS or IN_REVIEW; and nothing else holds it (a live agent, another lane's worktree or branch,
// an open PR that declares it: the caller gathers those).
//
// Pure: the caller gathers the holds (git, gh, the agent probes).

/** Whether this row accepts a dependency's recorded status. Missing statuses never satisfy an edge. */
export const dependencySatisfied = (row, status) => status === 'DONE'
  || (status === 'WONTFIX' && Array.isArray(row?.tags) && row.tags.includes('initiative-closure'));

const OPEN = new Set(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DEFERRED']);

/** Why a row is not free, in the order they are checked. */
export const HAND_OUT_REASONS = Object.freeze([
  'not_found', 'closed', 'blocked', 'deferred', 'owned_by_operator', 'unmet_dependencies', 'in_progress', 'in_review', 'held',
]);

/** The backlog owner value that means the human operator (backlog.operator; ORBIT_BACKLOG_OPERATOR). */
export const operatorOwner = (env = process.env) => env.ORBIT_BACKLOG_OPERATOR || 'operator';

/**
 * Judge one row.
 * @param {{id: string, status: string, owner?: string, depends_on?: string[], tags?: string[]} | null} row  a backlog CLI
 *   `list --json` row; null when the id was not found
 * @param {{statusOf?: (id: string) => string | null, holds?: string[]}} context  statusOf answers a
 *   dependency's status; holds names who else has the row, one phrase each
 * @returns {{free: boolean, reasons: {code: string, detail: string}[]}}
 */
export function handOut(row, { statusOf = () => null, holds = [] } = {}) {
  if (!row) return { free: false, reasons: [{ code: 'not_found', detail: 'no such record' }] };
  const reasons = [];
  const add = (code, detail) => reasons.push({ code, detail });
  const operator = operatorOwner();
  if (!OPEN.has(row.status)) add('closed', `status ${row.status}`);
  if (row.status === 'BLOCKED') add('blocked', 'status BLOCKED');
  if (row.status === 'DEFERRED') add('deferred', 'status DEFERRED');
  if (row.owner === operator) add('owned_by_operator', `owner ${operator}`);
  const unmet = (row.depends_on ?? []).filter((d) => !dependencySatisfied(row, statusOf(d)));
  if (unmet.length) add('unmet_dependencies', unmet.map((d) => `${d} ${statusOf(d) ?? 'not found'}`).join(', '));
  if (row.status === 'IN_PROGRESS') add('in_progress', 'status IN_PROGRESS: another lane has started it');
  if (row.status === 'IN_REVIEW') add('in_review', 'status IN_REVIEW: its work is in review');
  for (const h of holds) add('held', h);
  return { free: reasons.length === 0, reasons };
}
