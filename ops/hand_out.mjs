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

const remoteKind = kind => kind === 'pr' || kind === 'ci-run';
const validDay = ref => typeof ref === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ref)
  && Number.isFinite(Date.parse(ref)) && new Date(ref).toISOString().startsWith(ref + 'T');

/** The same schema is checked by lint and the reader, including before any gh request. */
export function validWait(wait) {
  if (!wait || typeof wait !== 'object' || Array.isArray(wait)) return false;
  const { kind, ref, repo } = wait;
  if (Object.keys(wait).some(k => !['kind', 'ref'].includes(k) && !(k === 'repo' && remoteKind(kind)))) return false;
  if (remoteKind(kind)) return (repo === undefined || (typeof repo === 'string' && /^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i.test(repo)))
    && (typeof ref === 'string' || Number.isSafeInteger(ref)) && /^[1-9]\d*$/.test(ref);
  if (kind === 'task') return typeof ref === 'string' && /^[A-Z]{1,3}-[A-Z0-9]{12}$/.test(ref);
  if (kind === 'date') return validDay(ref);
  return kind === 'operator' && typeof ref === 'string' && ref.trim().length > 0;
}

export const waitLabel = ({ kind, ref, repo }) => `${kind} ${repo ? repo + '#' : ''}${ref}`;

/** Project a stored row for one read. A caller re-reading a projection starts from the recorded status. */
export function projectWait(row, context = {}) {
  if (!row || !Object.hasOwn(row, 'waits_for')) return row;
  const stored = row.stored_status ?? row.status;
  if (!OPEN.has(stored)) return row;
  const { statusOf = () => null, waitFacts = {}, today = new Date().toISOString().slice(0, 10) } = context;
  const pending = [];
  if (!Array.isArray(row.waits_for)) pending.push('invalid waits_for');
  else for (const wait of row.waits_for) {
    if (!validWait(wait)) { pending.push('invalid waits_for entry'); continue; }
    const label = waitLabel(wait);
    const resolved = remoteKind(wait.kind) ? waitFacts[label] === true
      : wait.kind === 'task' ? statusOf(wait.ref) === 'DONE'
      : wait.kind === 'date' && validDay(today) && today >= wait.ref;
    if (!resolved) pending.push(label);
  }
  const status = ['TODO', 'BLOCKED'].includes(stored) ? (pending.length ? 'BLOCKED' : 'TODO') : stored;
  return { ...row, stored_status: stored, status, pending_waits: pending };
}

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
export function handOut(row, context = {}) {
  const { statusOf = () => null, holds = [] } = context;
  if (context.typedWaits !== false && (!row?.pending_waits || context.waitFacts !== undefined)) row = projectWait(row, context);
  if (!row) return { free: false, reasons: [{ code: 'not_found', detail: 'no such record' }] };
  const reasons = [];
  const add = (code, detail) => reasons.push({ code, detail });
  const operator = operatorOwner();
  if (!OPEN.has(row.status)) add('closed', `status ${row.status}`);
  if (context.typedWaits !== false && row.pending_waits?.length) add('blocked', `waiting for ${row.pending_waits.join(', ')}`);
  else if (row.status === 'BLOCKED') add('blocked', 'status BLOCKED');
  if (row.status === 'DEFERRED') add('deferred', 'status DEFERRED');
  if (row.owner === operator) add('owned_by_operator', `owner ${operator}`);
  const unmet = (row.depends_on ?? []).filter((d) => !dependencySatisfied(row, statusOf(d)));
  if (unmet.length) add('unmet_dependencies', unmet.map((d) => `${d} ${statusOf(d) ?? 'not found'}`).join(', '));
  if (row.status === 'IN_PROGRESS') add('in_progress', 'status IN_PROGRESS: another lane has started it');
  if (row.status === 'IN_REVIEW') add('in_review', 'status IN_REVIEW: its work is in review');
  for (const h of holds) add('held', h);
  return { free: reasons.length === 0, reasons };
}
