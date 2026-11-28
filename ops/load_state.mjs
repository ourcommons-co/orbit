// Read-only local BATCH/program projection. No status command, reconciliation, account reader or dispatch.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { projects, mainCheckout, readConfig } from '../plugin/lib/config.mjs';
import { ARCHIVE, readTasks } from './backlog_cli.mjs';
import { parseTask, TASK_FILE } from '../lib/backlog-source.mjs';
import { pidAlive, readLog, runIsLive, unitsEnded } from '../chain/run.mjs';
import { activeHolds, laneLimit, laneState } from '../chain/program-model.mjs';

const dirs = dir => {
  try { return readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
};

/** Normalised programs: {id, limit, stages:[{lanes:[{units, blocked}]}], completed}.
 * Unit identities include the main checkout, run and unit number, so retries/polls do not add samples.
 * Kinds come from task front matter, including archives. Mixed/pool/missing kinds stay unknown.
 */
export function readLoadState({ root = process.env.CHAIN_REPO_ROOT || process.env.ORBIT_MAIN || process.cwd(),
  env = process.env, home = env.HOME || homedir(), at = Date.now(), isAlive = pidAlive } = {}) {
  const programs = [], units = [], errors = [], roots = new Set();
  const current = mainCheckout(root);
  if (current) roots.add(current);
  try { for (const project of projects(env, home)) { const main = mainCheckout(project); if (main) roots.add(main); } }
  catch (e) { errors.push(e.message); }
  for (const main of roots) {
    try {
      const key = createHash('sha256').update(main).digest('hex').slice(0, 16);
      const runRoot = main === current && env.CHAIN_RUNS_DIR ? resolve(env.CHAIN_RUNS_DIR) : join(main, '.orbit/chain');
      const programRoot = main === current && env.CHAIN_PROGRAMS_DIR ? resolve(env.CHAIN_PROGRAMS_DIR) : join(main, '.orbit/programs');
      // A unit's kind is its tasks' front matter. Only the tasks units name are read, each from the file its id
      // names (open, archived, or one folder down in the archive): parsing every task of every adopted backlog on
      // each LOAD poll was the larger part of a poll (docs/research/machine-throttle.md). An id that names no task
      // file (a backlog with another naming) falls back to one read of them all.
      const backlog = readConfig(main)?.backlog, kinds = new Map(), dir = backlog?.dir ? resolve(main, backlog.dir) : null;
      let every = null, folders = null;
      const kindFor = id => {
        if (kinds.has(id)) return kinds.get(id);
        const name = `${String(id).toLowerCase()}.md`;
        let kind;
        if (dir && TASK_FILE.test(name)) {
          folders ??= ['', ARCHIVE, ...dirs(join(dir, ARCHIVE)).map(sub => join(ARCHIVE, sub))];
          for (const sub of folders) {
            let text;
            try { text = readFileSync(join(dir, sub, name), 'utf8'); } catch (e) { if (['ENOENT', 'ENOTDIR'].includes(e.code)) continue; throw e; }
            const fm = parseTask(text).fm;
            if (fm?.id === id) { kind = fm.kind; break; }
          }
        } else if (dir) {
          every ??= new Map(readTasks({ root: main, dir }).filter(task => task.fm).map(task => [task.fm.id, task.fm.kind]));
          kind = every.get(id);
        }
        kinds.set(id, kind);
        return kind;
      };
      const kindOf = u => {
        const kindsHere = (u.scope?.tasks ?? []).map(kindFor);
        return kindsHere.length && kindsHere.every(k => k && k === kindsHere[0]) ? kindsHere[0] : 'unknown';
      };
      // Read raw runs: claim readers require a healthy member program and can omit a still-running tree.
      const runs = [];
      for (const runId of dirs(runRoot)) {
        try {
          const run = JSON.parse(readFileSync(join(runRoot, runId, 'run.json'), 'utf8'));
          if (!Array.isArray(run?.plan_snapshot?.units)) throw new Error('run.json holds no plan');
          runs.push({ runId, run, plan: run.plan_snapshot, entries: readLog(join(runRoot, runId)) });
        } catch (e) { errors.push(`${key}/${runId}: ${e.message}`); }
      }
      const live = (r, programEntries = []) => runIsLive(r.entries, { run: r.run, runId: r.runId ?? r.run_id,
        programEntries, isAlive, sessions: join(home, '.claude/sessions') });
      const makeUnit = (plan, n, runId) => ({ id: `${key}/${runId}/${n}`, run: runId, unit: n,
        plan_unit: plan.units[n - 1].id, kind: kindOf(plan.units[n - 1]), running: false });
      const completed = [], running = new Map();
      for (const r of runs) {
        for (const end of r.entries.filter(e => e.event === 'unit-end')) {
          const start = r.entries.find(e => e.event === 'unit-start' && e.unit === end.unit);
          const minutes = (Date.parse(end.ts) - Date.parse(start?.ts)) / 60000;
          if (minutes > 0 && r.plan.units[end.unit - 1]) completed.push({ ...makeUnit(r.plan, end.unit, r.runId), duration_min: minutes });
        }
        // A worker may still run after its supervisor stops. Track the process, not the supervisor's liveness.
        for (const launch of r.entries.filter(e => e.event === 'agent-launched')) {
          const mine = r.entries.filter(e => e.session_id === launch.session_id);
          const start = mine.findLast(e => e.event === 'unit-start') ?? launch;
          if (!r.plan.units[start.unit - 1] || mine.some(e => ['handover-ready', 'stop', 'agent-killed', 'ack-timeout'].includes(e.event))
            || mine.some(e => e.event === 'unit-end' && e.unit === start.unit) || !isAlive(launch.pid, launch.ts)) continue;
          const u = { ...makeUnit(r.plan, start.unit, r.runId), running: true, pid: launch.pid,
            launched_at: launch.ts, started_at: Date.parse(start.ts) };
          running.set(u.id, u);
        }
      }
      units.push(...running.values());
      // readHold removes expired files; forecasts must only read them.
      let hold = null;
      if (existsSync(join(runRoot, 'HOLD'))) {
        try { hold = JSON.parse(readFileSync(join(runRoot, 'HOLD'), 'utf8')); } catch { hold = {}; }
        if (!hold || typeof hold !== 'object') hold = {};
        if (Date.parse(hold.until) <= at) hold = null;
      }
      const held = !!hold;
      const laneUnits = (plan, runId, first = 1, ended = []) => plan.units.flatMap((_, i) => {
        const n = i + 1;
        if (n < first || ended.includes(n)) return [];
        const u = makeUnit(plan, n, runId);
        return [running.get(u.id) ?? u];
      }).slice(0, Math.max(0, (plan.limits?.unit_cap ?? plan.units.length) - ended.length));
      const consumed = new Set();
      for (const id of dirs(programRoot)) {
        if (!existsSync(join(programRoot, id, 'program.json'))) continue;
        try {
          const dir = join(programRoot, id), state = JSON.parse(readFileSync(join(dir, 'program.json'), 'utf8'));
          const entries = readLog(dir);
          const members = runs.filter(r => r.run.program === id).sort((a, b) => {
            const order = runId => entries.findLastIndex(e => e.run_id === runId);
            return order(a.runId) - order(b.runId);
          }).map(r => {
            const event = entries.findLast(e => e.run_id === r.runId && e.stage != null && e.lane != null);
            const stage = event ? state.snapshot.stages.find(s => s.id === event.stage)
              : state.snapshot.stages.find(s => s.lanes.some(l => l.plan === r.run.plan));
            if (!stage) throw new Error(`member ${r.runId} has no program lane`);
            return { ...r, run_id: r.runId, stage: stage.id, lane: event?.lane ?? stage.lanes.findIndex(l => l.plan === r.run.plan),
              stopFile: existsSync(join(runRoot, r.runId, 'STOP')) };
          });
          const ctx = { dir, state, entries, runs: members, hold, stopFile: existsSync(join(dir, 'STOP')),
            authorised: existsSync(join(dir, 'authorisation.md')) };
          for (const r of ctx.runs) consumed.add(r.run_id);
          const stopped = ctx.state.terminal || ctx.stopFile || held || !ctx.authorised;
          const programHeld = activeHolds(ctx.entries).some(e => e.scope === 'program' && e.effective === 'now');
          const stages = ctx.state.snapshot.stages.filter(s => !ctx.entries.some(e => e.event === 'stage-end' && e.stage === s.id));
          const projection = stages.map((stage, si) => ({ lanes: stage.lanes.map((lane, index) => {
            const state = laneState(ctx, stage, index, { at, isAlive });
            const member = ctx.runs.filter(r => r.stage === stage.id && r.lane === index).at(-1);
            const runId = member?.run_id ?? `${id}/${stage.id}/${index}`;
            const ended = state.units.filter(u => u.disposition !== 'open').map(u => u.unit);
            const ownRunning = [...running.values()].filter(u => ctx.runs.some(r => r.run_id === u.run && r.stage === stage.id && r.lane === index));
            const blocked = !!(stopped || programHeld || state.holds.length || state.freezes.length || state.pending.length
              || state.retry || state.response || member?.stopFile || (member && !live(member, ctx.entries) && !state.startable));
            const pending = laneUnits(lane.plan_snapshot, runId, member?.run.first_unit ?? 1, ended);
            const ids = new Set(ownRunning.map(u => u.unit));
            return { units: [...ownRunning, ...pending.filter(u => !ids.has(u.unit))], blocked };
          }), held_after: activeHolds(ctx.entries).some(e => e.effective === 'after-stage' && e.stage === stage.id), current: si === 0 }));
          programs.push({ id: `${key}/${id}`, limit: laneLimit(ctx.entries, ctx.state.snapshot.limits.lanes), stages: projection, completed });
        } catch (e) { errors.push(`${key}/${id}: ${e.message}`); }
      }
      for (const r of runs.filter(r => !consumed.has(r.runId))) {
        const active = [...running.values()].filter(u => u.run === r.runId);
        if (!active.length && !live(r)) continue;
        const pending = laneUnits(r.plan, r.runId, r.run.first_unit ?? 1, unitsEnded(r.entries));
        const ids = new Set(active.map(u => u.id));
        // A member whose program is unreadable cannot promise another dispatch.
        const blocked = held || !!r.run.program || !live(r) || existsSync(join(runRoot, r.runId, 'STOP'))
          || r.entries.some(e => e.event === 'freeze');
        programs.push({ id: `${key}/${r.runId}`, limit: 1, completed,
          stages: [{ lanes: [{ units: [...active, ...pending.filter(u => !ids.has(u.id))], blocked }] }] });
      }
      // Completed units still teach duration when there is no active run/program.
      if (!programs.some(p => p.id.startsWith(`${key}/`))) programs.push({ id: key, limit: 1, stages: [], completed });
    } catch (e) { errors.push(`${main}: ${e.message}`); }
  }
  // Corrupt/obsolete program state cannot hide a process that we actually found running.
  const projected = new Set(programs.flatMap(p => p.stages.flatMap(s => s.lanes.flatMap(l => l.units.map(u => u.id)))));
  for (const u of units) if (!projected.has(u.id)) programs.push({ id: u.id, limit: 1, completed: [],
    stages: [{ lanes: [{ units: [u], blocked: true }] }] });
  return { programs, units, errors };
}
