// delivery_map.mjs: an initiative's delivery map, rendered on demand from the backlog (T-MW01MM8NMOZQ).
//
// An initiative is a task, by convention an EN- file, whose members are the tasks it references: every id in its
// `depends_on` and every task file its body links to (`[T-X](t-x.md)`, `[T-X](archive/t-x.md)`, or any path that
// ends in a task file name). The map is derived each time it is asked for, from the members' own front matter, so no
// document commits a status snapshot of the initiative and closing a member edits nothing shared: a close edits the
// member's file, a membership change edits the initiative's file once. Pure: the CLI (backlog_cli.mjs delivery-map)
// reads the files and prints what this returns.
import { basename } from 'node:path';

const TASK_LINK = /\]\(([^)\s]+?\.md)\)/g;
const TASK_NAME = /^([a-z]{1,3})-([0-9a-z]{12})\.md$/i;

/** The member ids an initiative's front matter and body name, in reference order, each with how it is a member. */
export function memberIds(fm, body) {
  const via = new Map();
  const add = (id, how) => { const key = String(id).toUpperCase(); if (!via.has(key)) via.set(key, new Set()); via.get(key).add(how); };
  for (const id of Array.isArray(fm?.depends_on) ? fm.depends_on : []) add(id, 'depends_on');
  for (const m of String(body ?? '').matchAll(TASK_LINK)) {
    const name = TASK_NAME.exec(basename(m[1])); // safety-allow: regular-expression match, no child process
    if (name) add(`${name[1]}-${name[2]}`, 'link');
  }
  return [...via].map(([id, hows]) => ({ id, via: [...hows] }));
}

/**
 * The delivery map of one initiative over the tasks it can see: tasks is every task row (backlog/ and
 * backlog/archive/), each at least { id, title, status, points, depends_on, summary, archived, file } (rowOf's shape;
 * summary is the body the links are read from). Returns null when
 * the initiative is not among them; otherwise { id, title, status, members, missing, counts } where each member is
 * its row's id, title, status, points, depends_on, archived and file plus `via`, a member found in neither folder
 * is listed under `missing` (and as a member with status null), and counts tallies members by status.
 */
export function deliveryMap(initiativeId, tasks) {
  const byId = new Map(tasks.map((t) => [String(t.id).toUpperCase(), t]));
  const initiative = byId.get(String(initiativeId ?? '').toUpperCase());
  if (!initiative) return null;
  const members = memberIds(initiative, initiative.summary ?? '').map(({ id, via }) => {
    const t = byId.get(id);
    return t
      ? { id, title: t.title ?? '', status: t.status ?? null, points: t.points ?? null, depends_on: t.depends_on ?? [], archived: Boolean(t.archived), file: t.file ?? null, via }
      : { id, title: null, status: null, points: null, depends_on: [], archived: false, file: null, via };
  });
  const missing = members.filter((m) => m.file === null).map((m) => m.id);
  const counts = {};
  for (const m of members) if (m.status) counts[m.status] = (counts[m.status] ?? 0) + 1;
  return { id: initiative.id, title: initiative.title ?? '', status: initiative.status ?? null, members, missing, counts };
}

/** The map as text: the initiative's line, one aligned row per member, the status tally and any missing member. */
export function deliveryMapText(map) {
  const head = `${map.id}  ${map.status ?? '-'}  ${map.title}`;
  if (!map.members.length) return `${head}\n(no member tasks: nothing in depends_on and no task file linked)`;
  const rows = map.members.map((m) => [m.id, m.file === null ? 'missing' : m.status ?? '-', m.points == null ? '-' : String(m.points), m.title ?? '(in neither backlog/ nor backlog/archive/)', m.depends_on.length ? m.depends_on.join(', ') : '-']);
  const widths = [0, 1, 2].map((i) => Math.max(...rows.map((r) => r[i].length)));
  const lines = rows.map((r) => `  ${r[0].padEnd(widths[0])}  ${r[1].padEnd(widths[1])}  ${r[2].padStart(widths[2])}  ${r[3]}${r[4] === '-' ? '' : `  (after ${r[4]})`}`);
  const tally = Object.entries(map.counts).map(([s, n]) => `${n} ${s}`).join(', ');
  const foot = [`${map.members.length} member${map.members.length === 1 ? '' : 's'}${tally ? `: ${tally}` : ''}`];
  if (map.missing.length) foot.push(`missing: ${map.missing.join(', ')} (in neither backlog/ nor backlog/archive/)`);
  return [head, ...lines, ...foot].join('\n');
}
