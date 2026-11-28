// Program reservations outlive member runs. Keep this separate from batchClaims: the program's
// own start checks live runs, and must not refuse the tasks its unfinished stages reserve.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { withLock } from '../plugin/lib/state.mjs';
import { acquireLaunchLock } from '../plugin/lib/launch-lock.mjs';
import { programDir, programsDir } from '../chain/program-paths.mjs';
import { readLog } from '../chain/run.mjs';
import { tasksLeft } from '../chain/program-model.mjs';
import { appendProgramEvent } from '../chain/program.mjs';
import { batchRunsDir, scanBatchClaims } from './batch_claims.mjs';

export const programPhrase = claim => `planned in program ${claim.program}, stage ${claim.stage}`;

function readProgram(dir, records) {
  const state = JSON.parse(readFileSync(join(dir, 'program.json'), 'utf8'));
  if (!Array.isArray(state?.snapshot?.stages)) throw new Error('program.json holds no stages');
  // Missing or partially written logs cannot prove a reservation absent. readLog normally tolerates
  // an incomplete append at the tail, but the dispatch reader must wait for that writer to finish.
  const log = readFileSync(join(dir, 'log.jsonl'), 'utf8');
  if (log.trim() && !log.endsWith('\n')) JSON.parse(log.split('\n').at(-1));
  const entries = readLog(dir);
  for (const stage of state.snapshot.stages) {
    if (typeof stage?.id !== 'string' || !Array.isArray(stage.lanes)) throw new Error('invalid stage snapshot');
    for (const lane of stage.lanes) {
      if (!Array.isArray(lane?.plan_snapshot?.units)) throw new Error(`${stage.id}: lane holds no plan units`);
      for (const unit of lane.plan_snapshot.units) {
        if (!unit?.scope || (!Array.isArray(unit.scope.tasks) && typeof unit.scope.pool !== 'string')
          || (unit.scope.tasks && !unit.scope.tasks.every(t => typeof t === 'string'))) throw new Error(`${stage.id}: invalid task scope`);
      }
    }
  }
  return { dir, state, entries, records };
}

function claimsFor(ctx, program) {
  if (ctx.state.terminal) return [];
  return ctx.state.snapshot.stages.flatMap(stage => {
    if (ctx.entries.some(e => e.event === 'stage-end' && e.stage === stage.id)) return [];
    const lanes = stage.lanes.map(l => ({ units: l.plan_snapshot.units.map(u => ({ tasks: u.scope.tasks ?? [] })) }));
    return tasksLeft(ctx, stage, lanes).map(task => ({ task, program, stage: stage.id }));
  });
}

/** All unfinished stage plans, including stages with no live member. Missing root means no programs;
 * every other read failure is evidence of unknown holds, reported to the view and dispatch guard. */
export function scanProgramClaims(dir, { records = [], statusOf = null } = {}) {
  const claims = {}, errors = {};
  let names;
  try { names = readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name).sort(); }
  catch (e) { if (e.code !== 'ENOENT') errors[dir] = e.message; return { claims, errors }; }
  for (const program of names) {
    try {
      for (const { task, ...claim } of claimsFor(readProgram(programDir(program, dir), records), program)) {
        // BACKLOG list is open rows only; its dependency index also knows closed/archived statuses.
        if (statusOf?.(task) !== 'DONE') (claims[task] ??= []).push(claim);
      }
    } catch (e) { errors[program] = e.message; }
  }
  return { claims, errors };
}

export const programErrors = errors => Object.entries(errors ?? {}).map(([id, why]) => `program ${id}: ${why}`).join('; ');

/** Publish the operator's handoff before launching outside work. Serialize with member starts,
 * then re-read under each program lock. A failed launch leaves an auditable handoff to its worktree. */
export function recordOutsideDispatch(task, { repo, worktree, outsideProgram = false, records = [],
  dir = programsDir(repo), runs = batchRunsDir(repo), at = new Date().toISOString() } = {}) {
  const release = acquireLaunchLock(runs);
  try {
    const scan = scanProgramClaims(dir, { records });
    if (Object.keys(scan.errors).length) throw new Error(programErrors(scan.errors));
    const holds = scan.claims[task] ?? [];
    if (!holds.length) return [];
    if (!outsideProgram) throw new Error(`${holds.map(programPhrase).join('; ')}; use --outside-program`);
    const batch = scanBatchClaims(runs, { root: repo });
    const errors = Object.fromEntries(Object.entries(batch.errors).filter(([id]) => id !== 'launch.lock'));
    if (Object.keys(errors).length) throw new Error(`cannot read live batch claims: ${JSON.stringify(errors)}`);
    if (batch.claims[task]) throw new Error(`${task}: live batch ${batch.claims[task].run} still holds it`);
    const recorded = [];
    for (const program of new Set(holds.map(h => h.program))) {
      const pd = programDir(program, dir);
      withLock(join(pd, 'lock'), () => {
        const ctx = readProgram(pd, records);
        for (const claim of claimsFor(ctx, program).filter(c => c.task === task)) {
          const starting = ctx.entries.find(e => ['run-starting', 'run-started'].includes(e.event) && e.stage === claim.stage
            && !ctx.entries.some(end => end.event === 'start-refused' && end.attempt === e.attempt || end.event === 'run-ended' && end.run_id === e.run_id));
          if (starting) throw new Error(`${programPhrase(claim)}: member ${starting.run_id} is starting or unfinished; stop it first`);
          recorded.push(appendProgramEvent(ctx, 'task-dispatched-outside', { task, stage: claim.stage, worktree: resolve(worktree) }, undefined, at));
        }
      });
    }
    return recorded;
  } finally { release(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values: v, positionals: [task] } = parseArgs({ allowPositionals: true, options: {
      repo: { type: 'string' }, worktree: { type: 'string' }, 'outside-program': { type: 'boolean' },
    } });
    if (!task || !v.repo || !v.worktree) throw new Error('usage: program_claims.mjs <task> --repo <main> --worktree <path> [--outside-program]');
    recordOutsideDispatch(task, { repo: v.repo, worktree: v.worktree, outsideProgram: v['outside-program'] });
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
