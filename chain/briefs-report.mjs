#!/usr/bin/env node
// Compare recorded unit outcomes by the brief bytes published at launch. Local, read only.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { containedPath, runPath } from '../plugin/lib/paths.mjs';
import { mainCheckout, topLevel } from '../plugin/lib/config.mjs';

function lines(file) {
  try { return readFileSync(file, 'utf8').split('\n').filter(line => line.trim()).map(line => JSON.parse(line)); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
}
const numeric = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
function median(values) {
  const sorted = values.filter(numeric).sort((a, b) => a - b), n = sorted.length;
  return n ? (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2 : null;
}

const round = value => Math.round(value * 1000) / 1000;
const SETTLED = new Set(['landed', 'ended']);   // a launch with an outcome: live, refused and never-launched rows have none yet

/** Drain outcomes by the pack revision of each task's first attempt. A task's retries are one family; pass^k is pass@1 to the k. */
export function drainOutcomes(state, since) {
  let dirs;
  try { dirs = readdirSync(path.join(state, 'drain'), { withFileTypes: true }); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return []; }
  const families = new Map();
  for (const dir of dirs.filter(d => d.isDirectory())) {
    for (const row of lines(path.join(state, 'drain', dir.name, 'attempts.jsonl')).filter(a => SETTLED.has(a.outcome))) {
      if (!families.has(row.task)) families.set(row.task, []);
      families.get(row.task).push(row);
    }
  }
  const packOf = new Map(lines(path.join(state, 'pack-delivery.jsonl')).map(d => [d.run, d]));
  const groups = new Map();
  for (const [task, rows] of families) {
    rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    if (since !== undefined && !(Date.parse(rows[0].at) >= since)) continue;
    const { pack = null, pack_sha = null } = packOf.get(rows[0].run) ?? {};
    const key = JSON.stringify([pack, pack_sha]);
    if (!groups.has(key)) groups.set(key, { pack, pack_sha, tasks: [], attempt_details: [], attempts: 0, landed: 0, first: 0 });
    const group = groups.get(key);
    group.tasks.push(task);
    group.attempts += rows.length;
    for (const row of rows) {
      group.attempt_details.push({ task, attempt: row.attempt, run: row.run, outcome: row.outcome,
        brief_digest: row.brief_digest ?? null, skill_loads: row.skill_loads ?? null });
    }
    if (rows.some(a => a.outcome === 'landed')) group.landed++;
    if (rows[0].outcome === 'landed') group.first++;
  }
  return [...groups.keys()].sort().map(key => {
    const { first, tasks, ...group } = groups.get(key), pass = first / tasks.length;
    return { ...group, families: tasks.length, pass_at_1: round(pass), pass_k: Object.fromEntries([1, 2, 3].map(k => [k, round(pass ** k)])), tasks: tasks.sort() };
  });
}

// Only publish paths to files that exist; do not search for a different session's log.
function traceFile(dir, name) {
  if (!name) return 'unknown';
  const file = containedPath(dir, name);
  try { return statSync(file).isFile() ? file : 'unknown'; }
  catch (e) { if (['ENOENT', 'ENOTDIR'].includes(e.code)) return 'unknown'; throw e; }
}

function report({ since }) {
  const root = process.env.CHAIN_REPO_ROOT ?? topLevel(process.cwd()) ?? process.cwd();
  const runs = process.env.CHAIN_RUNS_DIR ?? path.join(mainCheckout(root), '.orbit/chain');
  const versions = new Map();
  let dirs;
  try { dirs = readdirSync(runs, { withFileTypes: true }); }
  catch (e) { if (e.code !== 'ENOENT') throw e; dirs = []; }
  for (const dir of dirs.filter(d => d.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const at = runPath(runs, dir.name);
    let run;
    try { run = JSON.parse(readFileSync(path.join(at, 'run.json'), 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    let currentUnit;
    const entries = lines(path.join(at, 'log.jsonl')).map(e => {
      if (['agent-launched', 'unit-start', 'unit-end'].includes(e.event) && Number.isInteger(e.unit)) currentUnit = e.unit;
      return e.event === 'supervisor-stop' ? { ...e, event: 'stop', unit: currentUnit } : e;
    });
    const program = [];
    const units = [...new Set(entries.filter(e => ['unit-end', 'stop'].includes(e.event) && Number.isInteger(e.unit) && e.unit > 0).map(e => e.unit))];
    for (const unit of units.sort((a, b) => a - b)) {
      const endAt = entries.findLastIndex(e => e.event === 'unit-end' && e.unit === unit), end = entries[endAt];
      const stopAt = entries.findLastIndex(e => e.event === 'stop' && e.unit === unit), stop = entries[stopAt];
      const acceptance = program.findLast(e => e.event === 'unit-accepted' && e.run_id === dir.name && e.unit === unit
        && (!end?.pr || e.pr === end.pr));
      const landed = end && entries.findLast(e => e.event === 'pr-landed' && e.unit === unit && e.pr === end.pr);
      const accepted = end && (end.merge_sha || acceptance || landed);
      if (!accepted && !stop) continue; // queued or still running: no outcome yet
      const outcome = accepted ? 'accepted' : 'stopped';
      const outcomeTime = accepted ? acceptance?.ts ?? landed?.ts ?? end.ts : stop.ts;
      if (since !== undefined && !(Date.parse(outcomeTime) >= since)) continue;
      const before = entries.slice(0, accepted ? endAt : stopAt);
      const worker = before.findLast(e => e.unit === unit && ['unit-start', 'agent-launched'].includes(e.event));
      const session = accepted ? end.session_id : worker?.session_id ?? stop.session_id;
      // A continued unit shares its earlier launch. A supervisor-written stop instead
      // belongs to the last launch of that unit, never a later recovery or successor.
      const launch = before.findLast(e => e.event === 'agent-launched' && session && e.session_id === session)
        ?? before.findLast(e => e.event === 'agent-launched' && e.unit === unit);
      const briefs = launch?.briefs ? Object.fromEntries(['agent', 'unit', 'supervisor'].map(k => [k, launch.briefs[k] ?? null])) : null;
      const key = JSON.stringify(briefs);
      if (!versions.has(key)) versions.set(key, { briefs, units: [] });
      const matchingEnd = end && (accepted || end.session_id === launch?.session_id) ? end : null;
      const previous = matchingEnd && entries.slice(0, endAt).findLast(e => e.event === 'unit-end' && e.session_id === end.session_id);
      const from = previous ? previous.cost_usd : 0;
      const cost = numeric(matchingEnd?.cost_usd) && numeric(from) && matchingEnd.cost_usd >= from ? Math.round((matchingEnd.cost_usd - from) * 100) / 100 : null;
      const opened = before.findLast(e => e.event === 'pr-opened' && e.unit === unit && e.session_id === launch?.session_id);
      versions.get(key).units.push({ run: dir.name, unit, outcome, ts: outcomeTime,
        pr: matchingEnd?.pr ?? acceptance?.pr ?? opened?.pr ?? 'unknown', run_dir: at,
        handover: traceFile(at, `handover-${unit}.md`),
        // Continued units use the log opened by their original launch, even across unit numbers.
        agent_log: traceFile(at, launch?.session_id ? `agent-${launch.unit}-${launch.session_id}.log` : null),
        ci_attempts: matchingEnd?.ci_attempts ?? acceptance?.ci_attempts ?? null, cost_usd: cost,
        routes: matchingEnd?.routed?.length ?? 0, reason: outcome === 'stopped' ? stop.reason : null });
    }
  }
  const main = process.env.ORBIT_STATE_DIR ? null : mainCheckout(root);   // null outside git: no drains to read
  const state = process.env.ORBIT_STATE_DIR ?? (main && path.join(main, '.orbit'));
  return { drains: state ? drainOutcomes(state, since) : [], versions: [...versions.values()].map(group => ({ ...group, unit_count: group.units.length,
    accepted: group.units.filter(u => u.outcome === 'accepted').length,
    median_ci_attempts: median(group.units.map(u => u.ci_attempts)), median_cost_usd: median(group.units.map(u => u.cost_usd)),
    stops: group.units.filter(u => u.outcome === 'stopped').length, routes: group.units.reduce((n, u) => n + u.routes, 0),
  })) };
}

const cell = value => String(value ?? 'unknown').replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ');
function markdown(result, units) {
  const header = ['agent', 'unit', 'supervisor', 'unit_count', 'accepted', 'median_ci_attempts', 'median_cost_usd', 'stops', 'routes', 'units'];
  const rows = result.versions.map(g => [...['agent', 'unit', 'supervisor'].map(k => g.briefs?.[k]), g.unit_count, g.accepted,
    g.median_ci_attempts, g.median_cost_usd, g.stops, g.routes, g.units.map(u => `${u.run}:${u.unit} (${u.outcome})`).join(', ')]);
  const table = (head, body) => [head, head.map(() => '---'), ...body].map(row => `| ${row.map(cell).join(' | ')} |`);
  const detailHeader = ['run', 'unit', 'outcome', 'pr', 'run_dir', 'handover', 'agent_log'];
  const versionRows = units ? result.versions.flatMap((group, i) => [
    ...table(header, [rows[i]]), '',
    ...table(detailHeader, group.units.map(u => detailHeader.map(k => u[k]))), '',
  ]) : table(header, rows);
  const drainHeader = ['pack', 'pack_sha', 'families', 'attempts', 'landed', 'pass@1', 'pass^1', 'pass^2', 'pass^3', 'tasks'];
  const drainRows = result.drains.map(g => [g.pack, g.pack_sha, g.families, g.attempts, g.landed, g.pass_at_1, g.pass_k[1], g.pass_k[2], g.pass_k[3], g.tasks.join(', ')]);
  return ['Brief versions (observations, not measured effects; missing values are unknown).', '', ...versionRows,
    ...(drainRows.length ? ['', 'Drain outcomes by pack revision (a task and its retries are one family; pass^k is pass@1 to the k).', '', ...table(drainHeader, drainRows)] : [])].join('\n');
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { since: { type: 'string' }, json: { type: 'boolean' }, units: { type: 'boolean' } } });
  if (positionals.length) throw new Error('usage: orbit chain briefs-report [--since <YYYY-MM-DD>] [--units] [--json]');
  let since;
  if (values.since !== undefined) {
    since = Date.parse(`${values.since}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.since) || !Number.isFinite(since) || new Date(since).toISOString().slice(0, 10) !== values.since) {
      throw new Error('--since must be a valid YYYY-MM-DD date (UTC)');
    }
  }
  const result = report({ since });
  console.log(values.json ? JSON.stringify(result, null, 2) : markdown(result, values.units));
} catch (e) { console.error(e.message); process.exitCode = 1; }
