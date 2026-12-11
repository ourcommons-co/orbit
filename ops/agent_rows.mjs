// WORKTREES joins project workspaces to execution identities. A folder can host several
// sessions and a shared daemon PID can represent several roots. Neither is a session ID.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/is-main.mjs';
import { runIsLive } from '../chain/run-state.mjs';
import { mirrorArgv } from './mirror_dispatch.mjs';

const active = new Set(['blocked', 'waiting', 'working', 'running', 'idle']);
const finished = new Set(['done', 'completed', 'failed', 'stopped', 'cancelled', 'canceled', 'error']);
const within = (cwd, dir) => cwd === dir || cwd?.startsWith(dir + '/');
const liveRun = new Set(['running', 'silent', 'unknown']);
// Linked worktrees made inside the main checkout. A path under one of these that no registered
// worktree claims is a deleted worktree, never part of the main checkout.
const nestedHomes = ['.claude/worktrees', '.worktrees'];

async function runRows(main, state) {
  const { listRuns } = await import('./dispatch_headless.mjs');
  const { batchRunsDir, readBatchRuns } = await import('./batch_claims.mjs');
  const records = [];
  try {
    for (const run of listRuns(join(state, 'dispatch'))) {
      let outcome;
      if (run.state === 'exited') {
        try { outcome = JSON.parse(readFileSync(join(run.log, 'exit.json'), 'utf8')); } catch { /* final message alone */ }
      }
      const result = outcome?.signal || outcome?.state === 'interrupted' ? 'interrupted'
        : outcome?.failure || ['failed', 'refused'].includes(outcome?.state) ? 'failed'
        : run.exit_code === 0 ? 'done' : run.exit_code != null ? 'failed' : 'exited';
      records.push(['RUN', { ...run, state: run.state === 'exited' ? result : run.state }]);
    }
  } catch { records.push(['UNAVAILABLE', 'dispatch']); }
  const batches = readBatchRuns(batchRunsDir(main), { root: main });
  if (Object.keys(batches.errors).length) records.push(['UNAVAILABLE', 'BATCH']);
  for (const { entries, run, runId, programEntries, plan } of batches.runs) {
    if (!runIsLive(entries, { run, runId, programEntries, root: main })) continue;
    const launched = new Map();
    for (const event of entries) {
      if (event.event === 'agent-launched' || event.event === 'recovery-launched') launched.set(event.unit, event);
      if (event.event === 'unit-end' || event.event === 'unit-dropped') launched.delete(event.unit);
    }
    for (const [unit, e] of launched) records.push(['UNIT', {
      run: runId, unit, provider: e.provider || 'claude', session: e.agent_session_id || e.session_id,
      pid: e.pid, tasks: plan.units[unit - 1]?.scope?.tasks ?? [],
    }]);
  }
  return records;
}

const beneath = (pid, root, processes) => {
  const seen = new Set();
  for (let p = String(pid); p && !seen.has(p); p = processes.get(p)) {
    if (p === String(root)) return true;
    seen.add(p);
  }
  return false;
};

/** Each action has an execution identity, rechecked against fresh records before control. */
export function agentRows(facts) {
  const { wts, spaces, main, agents, holds, sessions, runs, units, processes, procs, unavailable } = facts;
  const paths = [...wts, ...spaces, ...(main ? [main] : [])].map(w => w.path).filter(Boolean).sort((a, b) => b.length - a.length);
  const homes = main?.path ? nestedHomes.map(d => join(main.path, d)) : [];
  const owner = cwd => paths.find(path => within(cwd, path) && !(path === main?.path && homes.some(h => within(cwd, h))));
  const tasks = path => wts.find(w => w.path === path)?.tasks ?? [];
  const occupied = new Set(), rows = [];
  const add = row => {
    row.tasks ??= tasks(row.path);
    row.attention = ['blocked', 'waiting'].includes(row.state);
    rows.push(row);
    if (row.live) occupied.add(row.path);
  };
  for (const s of sessions) {
    const path = owner(s.cwd);
    if (!path) continue;
    const mutable = wts.some(w => w.path === path) && !unavailable.length;
    const nested = paths.some(p => p !== path && within(p, path));
    add({ provider: 'claude', mode: 'background', path, id: s.id, identity: s.session || s.id, state: s.state,
      reported: s.reported, detail: s.waiting || s.name, live: !finished.has(s.state), enter: 'attach',
      stop: mutable && active.has(s.state), remove: mutable && !nested && finished.has(s.state) });
  }
  // .orbit/dispatch keeps every run as telemetry. A run that has ended shows here only while its
  // worktree is still registered; after wt clean its history stays in orbit dispatch status.
  const present = path => Boolean(path) && [...wts, ...spaces].some(w => w.path && within(path, w.path));
  for (const r of runs) {
    const live = liveRun.has(r.state);
    if (!live && !present(r.worktree)) continue;
    add({ provider: r.provider || 'unknown', mode: 'headless', path: r.worktree || '', id: r.id,
      tasks: r.task ? [r.task] : [], state: r.state, live, reported: r.last_activity, detail: r.log, enter: 'dispatch status' });
  }

  const unitFor = a => units.find(u => u.provider === a.tool && (u.session && u.session === a.session || beneath(a.pid, u.pid, processes)));
  const seenUnits = new Set();
  for (const a of agents.values()) {
    if (a.tool === 'chain') continue;
    const own = owner(a.cwd), held = [...holds.values()].filter(h => h.key === a.key).map(h => h.wt);
    const pairs = new Set([own, ...held].filter(p => paths.includes(p)));
    const u = unitFor(a);
    const parent = agents.get(a.parent);
    const monitor = runs.find(r => r.provider === a.tool && liveRun.has(r.state)
      && (r.session && r.session === a.session || beneath(a.pid, r.pid, processes)));
    const proc = procs.find(p => p.pid === a.pid);
    const wrapper = procs.find(p => p.pid === proc?.ppid);
    for (const path of pairs) {
      if (monitor?.worktree === path) continue;
      if (a.tool === 'claude' && a.kind === 'bg' && sessions.some(s => owner(s.cwd) === path &&
          (s.session && s.session === a.session || s.pid && s.pid === a.pid))) continue;
      const daemon = a.tool === 'codex' && a.kind === 'bg';
      const mode = u || a.parent ? 'BATCH unit' : daemon ? 'daemon' : a.kind === 'bg' ? 'background' : 'tab';
      const run = u?.run || (parent?.tool === 'chain' ? parent.name : '');
      if (u) seenUnits.add(u);
      const local = mode === 'tab' && a.processStarted && a.cwd === path && wts.some(w => w.path === path)
        && !unavailable.length && ![...agents.values()].some(p => p.parent === a.key)
        && !held.some(p => p !== path);
      const idleCodex = local && a.tool === 'codex' && ['idle', 'done'].includes(a.status)
        && proc?.cwd === path && /^(?:\S*\/)?codex(?:\s|$)/.test(proc.args) && !/\s(?:app-server|exec)(?:\s|$)/.test(proc.args);
      const mirrorExec = local && a.tool === 'mirror' && proc?.cwd === path && mirrorArgv(proc.args)?.includes('exec')
        && wrapper?.cwd === path && /(?:^|\/)mirror_dispatch\.mjs run --dir /.test(wrapper.args);
      // The TUI has no listing protocol. Its per-root session evidence still distinguishes
      // two tasks hosted by the same daemon in the same folder.
      const roots = daemon ? a.sessions.filter(s => owner(s.cwd) === path) : [];
      for (const root of roots.length ? roots : [a]) add({ provider: a.tool, mode, path, id: root.session || a.key,
        key: a.key, identity: String(a.processStarted || ''), state: daemon ? 'unknown' : a.status || 'unknown',
        live: true, run, unit: u?.unit, tasks: u?.tasks?.length ? u.tasks : tasks(path),
        enter: daemon ? 'codex agents' : mode === 'BATCH unit' ? (run ? 'run status' : '') : mode === 'tab' ? 'focus tab' : '',
        stop: Boolean(idleCodex || mirrorExec), stopPid: mirrorExec ? wrapper.pid : a.pid });
    }
  }
  for (const u of units.filter(u => !seenUnits.has(u))) {
    const path = wts.find(w => w.tasks.some(t => u.tasks.includes(t)))?.path || '';
    add({ mode: 'BATCH unit', provider: u.provider, run: u.run, unit: u.unit, tasks: u.tasks, path,
      id: u.session, state: 'unknown', live: true, enter: 'run status' });
  }
  for (const row of rows) {
    // claude rm can delete the session's own worktree. Another live owner keeps it.
    if (!row.remove && !(row.mode === 'tab' && row.stop)) continue;
    const shared = rows.some(other => other !== row && other.live && within(other.path, row.path));
    if (shared) {
      row.remove = false;
      if (row.mode === 'tab') row.stop = false;
    }
  }
  for (const w of wts.filter(w => !occupied.has(w.path))) add({ mode: 'worktree', provider: '', path: w.path, id: '',
    state: unavailable.length ? 'unknown' : 'no live agent', enter: '', worktree: w });
  return rows;
}

export function identity(row) {
  return { mode: row.mode, path: row.mode === 'BATCH unit' ? undefined : row.path, id: row.id, key: row.key, birth: row.identity, run: row.run, unit: row.unit };
}

if (isMain(import.meta.url)) {
  try {
    const [op, ...args] = process.argv.slice(2);
    if (op === 'runs') for (const [tag, value] of await runRows(...args)) console.log(tag + '\t' + (tag === 'UNAVAILABLE' ? value : JSON.stringify(value)));
    if (op === 'status') {
      const listed = JSON.parse(readFileSync(0, 'utf8'));
      const run = (Array.isArray(listed) ? listed : listed.runs).find(r => r.id === args[0]);
      if (!run) throw new Error('Selected dispatch run unavailable');
      const { statusText } = await import('./dispatch_headless.mjs');
      console.log(statusText([run], Date.now(), { rows: [{ ...run, run: run.id }], unavailable: run.lanes_unavailable }));
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
