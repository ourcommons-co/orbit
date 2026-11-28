// Observational use of the maps since the routed consultation step landed: not the A/B's verdict, which needs the
// arms. Counts, per half (project map, design map), how many merged pull requests queried, found and applied an
// entry by their PR-body `## Design map` record (querying itself is read from the log, not the free-text Queries
// line), and how the query log's sessions used the CLI and MCP tools.
//
//   node use.mjs --merged <gh pr list --json number,mergedAt,body,headRefName> --log <designMap.log> [--since <date>]
//       --backlog <dir>                 count and print use.json
//   node use.mjs                        recount the committed use.json and check the report carries its block
//   node use.mjs [...] --markdown       print the block only
//
// A project-map code is `PH` + 20 hex + `-S<n>-...`; every other code is a design-map (book) code. `applied` is as the
// agent recorded it: the stage-3 rule needs a blinded judge to confirm it against the diff, so these are claims.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
export const PROJECT_CODE = /^PH[0-9A-F]{20}-S\d+-/;
const HALVES = ['project', 'design'];
const KINDS = ['bugfix', 'feature', 'refactor', 'hook', 'ops-view'];

const median = xs => {
  const v = [...xs].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const pct = (k, n) => (n ? `${(100 * k / n).toFixed(0)}%` : 'n/a');

/** The `## Design map` record of one PR body: queried halves, found and applied codes per half, or null without one. */
export function record(body) {
  const m = (body ?? '').match(/(?:^|\n)## Design map[ \t]*\n([\s\S]*?)(?=\n## |(?![\s\S]))/);
  if (!m) return null;
  const lines = m[1].split('\n').map(l => l.trim()).filter(l => l.startsWith('- ')).map(l => l.slice(2));
  const out = { lines: lines.length, not_applicable_only: lines.length > 0 && lines.every(l => /not applicable/.test(l)) };
  for (const h of HALVES) out[h] = { applied: 0, not_applicable: 0, none_found: 0 };
  for (const l of lines) {
    const none = l.match(/^none found \(([^)]*)\)/);
    if (none) { out[/project/.test(none[1]) ? 'project' : 'design'].none_found++; continue; }
    const v = l.match(/^([^:]+): (applied|not applicable):/);
    if (!v) continue;
    out[PROJECT_CODE.test(v[1]) ? 'project' : 'design'][v[2] === 'applied' ? 'applied' : 'not_applicable']++;
  }
  return out;
}

const kindOf = (branch, backlog) => {
  const id = branch?.match(/^feat\/([a-z]+-[a-z0-9]+)/)?.[1];
  if (!id || !backlog) return null;
  for (const dir of [backlog, join(backlog, 'archive')]) {
    const file = join(dir, `${id}.md`);
    if (existsSync(file)) return readFileSync(file, 'utf8').match(/^kind:\s*(\S+)/m)?.[1] ?? null;
  }
  return null;
};

const logHalf = r => r.parameters?.map ?? r.parameters?.source ?? (r.parameters?.domain ? 'design' : 'design');

export function count({ merged, log, since = '2026-10-26', backlog = null }) {
  const prs = merged.filter(p => p.mergedAt >= since);
  const rows = { merged: prs.length, with_record: 0, not_applicable_only: 0, applied_any: 0, by_half: {}, by_kind: {} };
  for (const h of HALVES) rows.by_half[h] = { applied: 0, not_applicable: 0, none_found: 0, prs_applied: 0, prs_none_found: 0 };
  for (const p of prs) {
    const r = record(p.body);
    if (!r) continue;
    rows.with_record++;
    if (r.not_applicable_only) rows.not_applicable_only++;
    const kind = kindOf(p.headRefName, backlog) ?? 'unknown';
    const k = rows.by_kind[kind] ??= { prs: 0, applied_project: 0, applied_design: 0 };
    k.prs++;
    let any = false;
    for (const h of HALVES) {
      const b = rows.by_half[h];
      b.applied += r[h].applied; b.not_applicable += r[h].not_applicable; b.none_found += r[h].none_found;
      if (r[h].applied) { b.prs_applied++; k[`applied_${h}`]++; any = true; }
      if (r[h].none_found) b.prs_none_found++;
    }
    if (any) rows.applied_any++;
  }
  const perSession = {};
  const tools = {};
  const halves = { project: 0, design: 0, all: 0 };
  for (const r of log) {
    perSession[r.session_id] = (perSession[r.session_id] ?? 0) + 1;
    tools[r.tool] = (tools[r.tool] ?? 0) + 1;
    const h = logHalf(r);
    halves[h in halves ? h : 'design']++;
  }
  const sizes = Object.values(perSession);
  return {
    since, through: prs.map(p => p.mergedAt).sort().at(-1)?.slice(0, 10) ?? null, pull_requests: rows,
    query_log: { rows: log.length, sessions: sizes.length, median_per_session: median(sizes), max_per_session: Math.max(0, ...sizes), by_tool: tools, by_half: halves,
      first: log.map(r => r.ts).sort()[0]?.slice(0, 10) ?? null, last: log.map(r => r.ts).sort().at(-1)?.slice(0, 10) ?? null },
    kinds_eligible: KINDS,
  };
}

export function renderMarkdown(u) {
  const p = u.pull_requests, q = u.query_log;
  const lines = [`Merged pull requests ${u.since} to ${u.through}: ${p.merged}; with a \`## Design map\` record: ${p.with_record} (${pct(p.with_record, p.merged)}); record entirely \`not applicable\`: ${p.not_applicable_only}; at least one \`applied\` line: ${p.applied_any} (${pct(p.applied_any, p.with_record)} of records).`, ''];
  lines.push('| Half | PRs with an `applied` line | `applied` lines | `not applicable` lines | PRs with `none found` |', '|---|---:|---:|---:|---:|');
  for (const h of HALVES) { const b = p.by_half[h]; lines.push(`| ${h} map | ${b.prs_applied} (${pct(b.prs_applied, p.with_record)}) | ${b.applied} | ${b.not_applicable} | ${b.prs_none_found} |`); }
  lines.push('', '| Kind | PRs with a record | Applied a project entry | Applied a design entry |', '|---|---:|---:|---:|');
  for (const [k, v] of Object.entries(p.by_kind).sort()) lines.push(`| ${k} | ${v.prs} | ${v.applied_project} (${pct(v.applied_project, v.prs)}) | ${v.applied_design} (${pct(v.applied_design, v.prs)}) |`);
  lines.push('', `Query log ${q.first} to ${q.last}: ${q.rows} rows in ${q.sessions} sessions (median ${q.median_per_session} per session, max ${q.max_per_session}); by tool: ${Object.entries(q.by_tool).sort().map(([k, v]) => `${k} ${v}`).join(', ')}; by half: project ${q.by_half.project}, design ${q.by_half.design}, both ${q.by_half.all}.`);
  return lines.join('\n');
}

const main = () => {
  const argv = process.argv.slice(2);
  const flag = name => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
  let u;
  if (flag('--merged')) {
    const log = readFileSync(flag('--log'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
    u = count({ merged: read(flag('--merged')), log, since: flag('--since') ?? undefined, backlog: flag('--backlog') });
    if (argv.includes('--json')) { console.log(JSON.stringify(u, null, 2)); return; }
  } else u = read(join(root, 'use.json'));
  const markdown = renderMarkdown(u);
  console.log(markdown);
  if (argv.includes('--markdown') || flag('--merged')) return;
  const report = readFileSync(join(root, '..', 'design-map-consultation-ab.md'), 'utf8');
  assert.ok(report.includes(markdown), 'the report\'s use block differs from the committed use record');
  console.log('\nPASS: the committed use record and the report agree.');
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
