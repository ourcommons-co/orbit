// Read-only discovery intake for /unblock. Cursors come from HEAD; held program events are machine-local.
import { reason } from '../lib/child-reason.mjs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { loadProject } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { programsDir } from '../chain/program-paths.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { readTasks } from './backlog_cli.mjs';

const key = text => text.trim().replace(/\s+/g, ' ').toLowerCase();
const nonempty = text => typeof text === 'string' && text.trim() !== '';

// Whole statements only: prefixes such as "none of the fixtures" still describe work.
function noDiscovery(text) {
  const statement = key(text).replace(/[.!?,;:]+$/, '').trim();
  return /^(?:none(?: else| in unit \d+| \(unit \d+\))?|nothing|no discoveries|n\/a)$/.test(statement)
    || /^none\. routed: none\. minted: none \(plan `mint: none`\)$/.test(statement);
}

function git(repo, ...args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`found sweep: git ${args[0]} failed: ${reason(r)}`);
  return r.stdout;
}

function directories(dir) {
  try { return readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort(); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
}

function decisions(file, tasks) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  try {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows) || rows.some(r => !nonempty(r?.found) || !['decline', 'mint', 'covered'].includes(r.decision)
      || (r.decision === 'mint' && !nonempty(r.task)))) throw new Error('expected an array of {found, decision: decline|mint|covered, task (for mint or covered)}');
    for (const r of rows.filter(r => r.decision === 'covered')) {
      if (!nonempty(r.task)) throw new Error(`covered task must be nonempty; got ${JSON.stringify(r.task)}`);
      if (!Array.isArray(r.sources) || !r.sources.length || !r.sources.every(nonempty)) {
        throw new Error(`covered sources must be a nonempty list of sources; got ${JSON.stringify(r.sources)}`);
      }
      if (tasks && !tasks.has(r.task)) throw new Error(`covered task is unknown: ${JSON.stringify(r.task)}`);
    }
    return rows;
  } catch (e) { throw new Error(`${file}: ${e.message}`); }
}

/** Pending discoveries, deduplicated by case/whitespace and carrying every source for operator review. */
export function foundItems(repo, rows = []) {
  const p = loadProject(repo, { fromMain: false });
  const backlog = p.backlog;
  if (!backlog) return [];
  const backlogDir = containedPath(repo, backlog.dir);
  const builtin = builtinBacklog(repo, backlog);
  const tasks = new Map(rows.map(r => [r.id, r.status]));
  const titles = new Set(rows.filter(r => nonempty(r.title)).map(r => key(r.title)));
  // The built-in ledger's list is open-only; archived tasks count as already minted too.
  if (builtin) for (const t of readTasks({ root: repo, dir: backlogDir })) {
    if (!t.fm?.id) continue;
    tasks.set(t.fm.id, t.fm.status);
    if (nonempty(t.fm.title)) titles.add(key(t.fm.title));
  }
  const answered = new Set(decisions(join(backlogDir, 'found-decisions.json'), builtin ? tasks : null).map(r => key(r.found)));
  const found = new Map();
  const add = (text, source) => {
    if (!nonempty(text) || noDiscovery(text) || titles.has(key(text)) || answered.has(key(text))) return;
    const k = key(text);
    if (!found.has(k)) found.set(k, { id: `found-${createHash('sha256').update(k).digest('hex').slice(0, 16)}`,
      title: text.trim().replace(/\s+/g, ' '), kind: 'found', sources: [], refs: [], status: null, owner: null, stream: null,
      reason: null, holds: [], frees: 0, freed: [], tree: [] });
    const item = found.get(k);
    if (!item.sources.includes(source)) item.sources.push(source);
    for (const id of new Set(text.match(/\b[A-Z]{1,4}-[A-Z0-9]{12}\b/g) ?? [])) {
      if (!item.refs.some(ref => ref.id === id)) item.refs.push({ id, status: tasks.get(id) ?? 'unknown' });
    }
  };
  const plans = p.chain?.plans ?? 'batches';
  const files = git(repo, 'ls-tree', '-r', '--name-only', '-z', 'HEAD', '--', plans).split('\0').filter(Boolean);
  for (const file of files) {
    const rel = relative(plans, file).split('/');
    if (rel.length !== 2 || rel[1] !== 'CURSOR.md') continue;
    for (const [n, line] of git(repo, 'show', `HEAD:${file}`).split('\n').entries()) {
      const match = /^- Found: (.+)$/.exec(line); // safety-allow: regular-expression match, no child process
      if (match) add(match[1], `${file}:${n + 1}`);
    }
  }
  const programs = programsDir(repo);
  for (const name of directories(programs)) {
    const file = containedPath(programs, `${name}/log.jsonl`);
    let text;
    try { text = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    // Only complete lines: a live writer may currently be appending the final event.
    for (const [n, line] of text.split('\n').slice(0, -1).entries()) {
      if (!line.trim()) continue;
      let event;
      try { event = JSON.parse(line); } catch (e) { throw new Error(`${file}:${n + 1}: ${e.message}`); }
      if (event.event !== 'found-held') continue;
      if (!Array.isArray(event.items) || event.items.some(t => !nonempty(t))) throw new Error(`${file}:${n + 1}: invalid found-held items`);
      for (const text of event.items) add(text, `${file}:${n + 1}`);
    }
  }
  return [...found.values()];
}
