// Pure task parsing and projections. Readers supply bytes and source identity; no subprocesses.
import { parse as parseYaml } from 'yaml';
import { dependencySatisfied } from '../ops/hand_out.mjs';
const FRONT = /^---\n([\s\S]*?)\n---(?:\n|$)/;
const prefixOf = id => String(id).split('-')[0];
export const PARSER_VERSION = 1;
export const TASK_FILE = /^[a-z]{1,3}-[0-9a-z]{12}\.md$/;
export const OPEN = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DEFERRED'];
/** Parse one task file: { fm, body } (fm null when it has no readable front matter). */
export function parseTask(text) {
  const m = FRONT.exec(String(text)); // safety-allow: regular-expression match, no child process
  if (!m) return { fm: null, body: String(text), error: 'no front matter' };
  try {
    const fm = parseYaml(m[1]);
    if (!fm || typeof fm !== 'object' || Array.isArray(fm)) return { fm: null, body: '', error: 'front matter is not a mapping' };
    return { fm, body: String(text).slice(m[0].length).trim() };
  } catch (e) {
    return { fm: null, body: '', error: `front matter is not valid YAML (${e.message.split('\n')[0]})` };
  }
}

/** A task's row, as the backlog CLI contract gives it (docs/CONFIG.md). */
export function rowOf(fm, body, file, cli) {
  const id = String(fm.id);
  return {
    id,
    title: fm.title == null ? '' : String(fm.title),
    type: fm.type == null ? prefixOf(id) : String(fm.type),
    status: fm.status ?? null,
    owner: fm.owner ?? 'agent',
    stream: fm.stream ?? 'implement',
    points: fm.points ?? null,
    depends_on: Array.isArray(fm.depends_on) ? fm.depends_on.map(String) : [],
    blocks: fm.blocks ?? [],
    critical: fm.critical ?? false,
    blocked_reason: fm.blocked_reason ?? null,
    unblock: fm.unblock ?? null,
    route: fm.route ?? null,
    kind: fm.kind ?? null,
    // Explicit topic tags (lower-cased): `ui` makes a task UI-scoped (lib/ui-design.mjs), a canonical design-map
    // domain adds a routed domain (lib/design-map-routing.mjs). Never inferred from the title or summary.
    tags: Array.isArray(fm.tags) ? fm.tags.filter((t) => typeof t === 'string').map((t) => t.toLowerCase()) : [],
    origin: fm.origin ?? null,
    actuals: fm.actuals ?? null,
    summary: body || (fm.summary == null ? '' : String(fm.summary)),
    acceptance_criteria: Array.isArray(fm.acceptance_criteria) ? fm.acceptance_criteria : [],
    spec: fm.spec ?? null,
    defects: fm.defects ?? [],
    branch: fm.branch ?? null,
    created: fm.created == null ? null : String(fm.created),
    file,
    // How a dispatched agent closes the task in its own pull request, and marks a criterion done in its worktree
    // as the work meets it (task_brief.mjs quotes both; a CLI without `ac` gives no mark_with).
    close_with: cli ? `${cli} done ${id}` : null,
    mark_with: cli ? `${cli} ac ${id}` : null,
  };
}


const unmet = (row, statusOf) => row.depends_on.filter((d) => !dependencySatisfied(row, statusOf(d)));

export const actionable = ({ rows, statusOf }) => rows.filter((r) => r.status === 'TODO' && unmet(r, statusOf).length === 0);

/** Open rows held back: [{ id, status, reasons: [{ kind: 'status', detail } | { kind: 'dependency', edges: [{ id, state }] }] }]. */
export function blockers({ rows, statusOf }) {
  const out = [];
  for (const r of rows) {
    const reasons = [];
    if (r.status === 'BLOCKED') reasons.push({ kind: 'status', detail: r.blocked_reason ?? 'status BLOCKED' });
    const edges = unmet(r, statusOf).map((id) => ({ id, state: statusOf(id) === null ? 'unknown' : 'unsatisfied' }));
    if (edges.length) reasons.push({ kind: 'dependency', edges });
    if (reasons.length) out.push({ id: r.id, status: r.status, reasons });
  }
  return out;
}

/** Open rows that other open rows wait on: [{ id, direct: [{ id }], transitive: [{ id }] }]. */
export function unblockers({ rows }) {
  const waiters = new Map();
  for (const r of rows) for (const d of r.depends_on) waiters.set(d, [...(waiters.get(d) ?? []), r.id]);
  const out = [];
  for (const r of rows) {
    const direct = waiters.get(r.id) ?? [];
    if (!direct.length) continue;
    const seen = new Set(direct);
    const queue = [...direct];
    while (queue.length) for (const w of waiters.get(queue.shift()) ?? []) if (!seen.has(w) && w !== r.id) { seen.add(w); queue.push(w); }
    out.push({ id: r.id, direct: direct.map((id) => ({ id })), transitive: [...seen].filter((id) => !direct.includes(id)).map((id) => ({ id })) });
  }
  return out;
}


export function projectRows(all) {
  const statuses = new Map(all.map(r => [r.id, r.status]));
  const ledger = { rows: all.filter(r => OPEN.includes(r.status)), statusOf: id => statuses.get(id) ?? null };
  return { rows: ledger.rows, actionable: actionable(ledger).map(r => r.id), blockers: blockers(ledger), unblockers: unblockers(ledger) };
}
