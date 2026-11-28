#!/usr/bin/env node
// unblock_queue.mjs: what holds the backlog back, ranked, for /unblock (plugin/commands/unblock.md).
//
// Over the backlog CLI's list, blockers and unblockers --json answers (the ledger backlog_view.mjs loadLedger
// reads; the CLI contract is in docs/CONFIG.md), each hold is one item of one of four kinds:
//
//   blocked       status BLOCKED, with its blocked_reason
//   decision      owner the operator (backlog.operator), and stream resolve_intent or a title starting "Decide"
//                 (BACKLOG's decide group)
//   prerequisite  an open row that a blocked or decision row waits on
//   found         retained cursor discoveries and held program events, asked as mint / decline / covered
//
// An item frees the open rows that wait on it, direct and transitive (the CLI's unblockers). Items that interact,
// one waiting on another or both holding a row that waits on them, are one cluster, asked together so the
// answers stay consistent. Clusters rank by every row their answers free, counted once; within one, the item
// that frees the most comes first. Read-only.
//
//   node unblock_queue.mjs --repo <dir> [--json]
//        the queue: { ok, data: [{ frees, freed, items: [{ id, title, kind, status, owner, stream, reason,
//        holds, frees, freed, tree, answered?: { date, by }, sources?, refs?: [{ id, status }] }] }] } with --json, else as text
import { isMain } from '../lib/is-main.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadLedger } from './backlog_view.mjs';
import { operatorOwner } from './hand_out.mjs';
import { ensureProjectEnv } from './project.mjs';
import { foundItems } from './found.mjs';
import { parseTask } from './backlog_cli.mjs';

const isDecision = (r) => r.stream === 'resolve_intent' || /^decide\b/i.test(r.title ?? '');

// Only actual decision lines in the body count, not inline mentions or fenced examples.
function decisions(body) {
  const lines = [];
  let fence = null;
  for (const raw of String(body ?? '').split('\n')) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(raw)?.[1]; // safety-allow: regular-expression match, no child process
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;
    const line = raw.trim();
    const m = /^(?:\*\*(\d{4}-\d{2}-\d{2})\*\*\s+)?(?:[-*]\s+)?(Operator|Agent) decision \((\d{4}-\d{2}-\d{2})(?:,[^\n]*)?\):\s*\S/.exec(line); // safety-allow: regular-expression match, no child process
    if (!m || /^\s{4}/.test(raw)) continue;
    const [, stamp, by, decisionDate] = m;
    const validDates = [stamp, decisionDate].filter(Boolean).every(value => {
      const date = new Date(`${value}T00:00:00Z`);
      return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
    });
    if (validDates) {
      lines.push({ raw: line, date: decisionDate, by: by.toLowerCase() });
    }
  }
  return lines;
}

const holdState = r => JSON.stringify([r.status ?? null, r.owner ?? 'agent',
  (Array.isArray(r.depends_on) ? r.depends_on : []).map(String).sort(), r.blocked_reason ?? null]);

/** Compare decision introduction with state changes, including same-day and uncommitted changes. */
function answeredHold(repo, row) {
  if (!row.file) return null; // Custom CLIs without task files cannot prove the history.
  const path = relative(resolve(repo), resolve(repo, row.file));
  if (!path || isAbsolute(path) || path === '..' || path.startsWith('../')) return null;
  const git = args => spawnSync('git', ['--literal-pathspecs', ...args], { cwd: repo, encoding: 'utf8' });
  let current;
  try { current = parseTask(readFileSync(resolve(repo, path), 'utf8')); } catch { return null; }
  if (!current.fm || String(current.fm.id) !== row.id) return null;
  const notes = decisions(current.body);
  const latest = notes.reduce((a, b) => !a || b.date >= a.date ? b : a, null);
  if (!latest) return null;
  const count = notes.filter(d => d.raw === latest.raw).length;
  const state = holdState(current.fm);
  // Keep both parents of merges: an answer followed by a state change on a branch
  // must not become a fresh answer merely because the branch was merged.
  const history = git(['rev-list', '--topo-order', '--full-history', '--parents', 'HEAD', '--', path]);
  if (history.status !== 0 || !history.stdout.trim()) return null;
  const ancestry = new Map(history.stdout.trim().split('\n').map(line => {
    const [sha, ...parents] = line.split(' ');
    return [sha, parents];
  }));
  const checked = new Map();
  let shallow;
  const fresh = sha => {
    if (checked.has(sha)) return checked.get(sha);
    const version = git(['show', `${sha}:${path}`]);
    if (version.status !== 0) return false;
    const previous = parseTask(version.stdout);
    if (!previous.fm) return false;
    // A new note in the same change as the state is an answer to that state.
    if (decisions(previous.body).filter(d => d.raw === latest.raw).length < count) return true;
    if (holdState(previous.fm) !== state) return false;
    const parents = ancestry.get(sha);
    if (!parents) return false;
    if (!parents.length && shallow === undefined) {
      const result = git(['rev-parse', '--is-shallow-repository']);
      shallow = result.status !== 0 || result.stdout.trim() !== 'false';
    }
    const answer = parents.length ? parents.every(fresh) : !shallow;
    checked.set(sha, answer);
    return answer;
  };
  return fresh(ancestry.keys().next().value) ? { date: latest.date, by: latest.by } : null;
}

/** The open rows that wait on id, as an indented text tree ("<id>  <title>"); a row met twice is shown once. */
function treeOf(id, waitersOf, titleOf) {
  const lines = [];
  const seen = new Set([id]);
  const walk = (at, depth) => {
    for (const w of waitersOf.get(at) ?? []) {
      if (seen.has(w)) continue;
      seen.add(w);
      lines.push(`${'  '.repeat(depth)}${w}  ${titleOf(w)}`);
      walk(w, depth + 1);
    }
  };
  walk(id, 0);
  return lines;
}

/** The ranked clusters of holds: [{ frees, freed, items }]. Empty when nothing is held. */
export function queue(ledger, { operator = operatorOwner() } = {}) {
  const rows = new Map(ledger.rows.map((r) => [r.id, r]));
  const titleOf = (id) => rows.get(id)?.title ?? '(not an open task)';
  const freedBy = new Map(ledger.unblockers.map((u) => [u.id, [...(u.direct ?? []), ...(u.transitive ?? [])].map((x) => x.id).sort()]));
  const waitersOf = new Map();
  for (const r of ledger.rows) for (const d of r.depends_on ?? []) if (rows.has(d)) waitersOf.set(d, [...(waitersOf.get(d) ?? []), r.id]);

  const items = new Map();
  for (const r of ledger.rows) {
    if (r.status === 'BLOCKED') items.set(r.id, { kind: 'blocked', reason: r.blocked_reason ?? 'status BLOCKED' });
    else if (r.owner === operator && isDecision(r)) items.set(r.id, { kind: 'decision', reason: null });
  }
  for (const id of [...items.keys()]) {
    for (const d of rows.get(id).depends_on ?? []) {
      if (!rows.has(d) || (items.has(d) && items.get(d).kind !== 'prerequisite')) continue;
      const p = items.get(d) ?? { kind: 'prerequisite', reason: null, holds: [] };
      p.holds.push(id);
      items.set(d, p);
    }
  }
  const all = [...items].map(([id, it]) => {
    const r = rows.get(id);
    const freed = freedBy.get(id) ?? [];
    return { id, title: r.title, kind: it.kind, status: r.status, owner: r.owner, stream: r.stream, reason: it.reason,
      holds: (it.holds ?? []).sort(), frees: freed.length, freed, tree: treeOf(id, waitersOf, titleOf) };
  });

  // Clusters: one waits on another (it is in the other's freed rows), or they free a row in common.
  const parent = new Map(all.map((i) => [i.id, i.id]));
  const find = (id) => (parent.get(id) === id ? id : find(parent.get(id)));
  for (const a of all) for (const b of all) {
    if (a.id >= b.id) continue;
    if (a.freed.includes(b.id) || b.freed.includes(a.id) || a.freed.some((x) => b.freed.includes(x))) parent.set(find(a.id), find(b.id));
  }
  const clusters = new Map();
  for (const i of all) clusters.set(find(i.id), [...(clusters.get(find(i.id)) ?? []), i]);
  const byItem = (a, b) => b.frees - a.frees || (a.id < b.id ? -1 : 1);
  return [...clusters.values()].map((members) => {
    const freed = [...new Set(members.flatMap((i) => i.freed))].sort();
    return { frees: freed.length, freed, items: members.sort(byItem) };
  }).sort((a, b) => b.frees - a.frees || b.items.length - a.items.length || (a.items[0].id < b.items[0].id ? -1 : 1));
}

// Shared by the command and Ops pane/dry run, including discovery-only queues.
export async function loadQueue(repo, dir) {
  const ledger = await loadLedger(repo, dir, { authoritative: true });
  const q = queue(ledger), found = foundItems(repo, ledger.rows);
  const rows = new Map(ledger.rows.map(r => [r.id, r]));
  for (const item of q.flatMap(c => c.items)) {
    const answered = answeredHold(repo, rows.get(item.id));
    if (answered) item.answered = answered;
  }
  if (found.length) q.push({ kind: 'found', frees: 0, freed: [], items: found });
  return q;
}

/** The queue as text, for a person or the /unblock session. */
export function queueText(q) {
  if (!q.length) return 'nothing holds the backlog back: no BLOCKED rows and no decisions waiting on the operator';
  const holds = q.flatMap(c => c.items).filter(i => i.kind !== 'found');
  const found = q.flatMap(c => c.items).filter(i => i.kind === 'found').length;
  const header = `${holds.length} holds · ${holds.filter(i => !i.answered).length} to answer · frees ${new Set(q.flatMap(c => c.freed)).size}${found ? ` · ${found} found` : ''}`;
  return [header, ...q.map((c, n) => [
    `${n + 1}. frees ${c.frees} · ${c.items.length} ${c.kind === 'found' ? 'discoveries' : 'holds'} · ${c.items.filter(i => !i.answered).length} to answer`,
    ...c.items.flatMap((i) => [
      `   ${i.id}  ${i.kind}  frees ${i.frees}  ${i.title}`,
      i.answered ? `      answered: ${i.answered.date} by ${i.answered.by}` : null,
      i.kind === 'found' ? `      sources: ${i.sources.join(', ')}` : null,
      i.refs?.length ? `      refs: ${i.refs.map(r => `${r.id} (${r.status})`).join(', ')}` : null,
      i.reason ? `      why: ${i.reason}` : null,
      i.holds.length ? `      held rows waiting on it: ${i.holds.join(', ')}` : null,
      ...(i.tree.length ? ['      frees:', ...i.tree.map((l) => `        ${l}`)] : []),
    ].filter((l) => l !== null)),
  ].join('\n'))].join('\n\n');
}

async function main(argv) {
  const { values: v } = parseArgs({ args: argv, options: { repo: { type: 'string' }, json: { type: 'boolean' } } });
  const repo = v.repo ?? process.cwd();
  ensureProjectEnv(repo);
  const dir = mkdtempSync(join(tmpdir(), 'orbit-unblock-'));
  try {
    const q = await loadQueue(repo, dir);
    return v.json ? JSON.stringify({ ok: true, data: q }) : queueText(q);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (isMain(import.meta.url)) {
  main(process.argv.slice(2)).then((out) => process.stdout.write(`${out}\n`), (e) => {
    if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify({ ok: false, error: e.message })}\n`);
    process.stderr.write(`unblock_queue: ${e.message}\n`);
    process.exit(1);
  });
}
