// batch_claims.mjs: the tasks the live batch runs will take (docs/OPS-MENU.md, "BACKLOG"; docs/BATCH.md).
//
// A task a batch plan's unit names in scope.tasks belongs to that run until the unit ends or is dropped at its
// refresh, though it stays TODO on main with no worktree or agent until the unit's agent starts it. BACKLOG's live
// scan records these claims in live.json, so the view shows such a task in flight (🧩 batch) and the dispatch guard
// refuses a second agent on it.
// Only a live run counts (orbit chain run status's LIVE: its supervisor is still running): plans stay
// under batches/ after a run finishes, and a task a finished or stopped run left TODO is dispatchable again.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readLog, readRunProgramLog, runIsLive, unitsDropped, unitsEnded } from '../chain/run.mjs';

/** The runs dir: CHAIN_RUNS_DIR, else <main checkout>/.orbit/chain, as orbit chain run and the BATCH watch use it. */
export const batchRunsDir = (repo, env = process.env) => (env.CHAIN_RUNS_DIR ? resolve(env.CHAIN_RUNS_DIR) : join(repo, '.orbit', 'chain'));

/**
 * The tasks the live runs will take: {<task id>: {batch, run, unit}}. Given runs ({runId, run, plan,
 * entries, programEntries}, as readBatchRuns gives them) and an injectable isAlive probe, each live run's
 * units from its first unit on, not yet ended, contribute
 * their scope.tasks (a scope.pool unit names none); a finished or stopped run, and an ended or dropped unit,
 * contribute nothing. A task two runs name goes to the first.
 */
export function batchClaims(runs, options = {}) {
  const claims = {};
  for (const r of runs) {
    if (!runIsLive(r.entries, { ...options, run: r.run, runId: r.runId, programEntries: r.programEntries })) continue;
    const ended = new Set([...unitsEnded(r.entries), ...unitsDropped(r.entries)]);
    const first = Number.isInteger(r.run?.first_unit) ? r.run.first_unit : 1;
    r.plan.units.forEach((u, i) => {
      const unit = i + 1;
      if (unit < first || ended.has(unit)) return;
      for (const id of u?.scope?.tasks ?? []) claims[id] ??= { batch: r.plan.batch, run: r.runId, unit };
    });
  }
  return claims;
}

/**
 * Every run under the runs dir, read: {runs, errors: {<run id>: why}}. A run dir it cannot read (no run.json, no
 * plan in it, a bad run or member program log) is skipped and named in errors; a missing runs dir is no runs, and
 * one it cannot list (a file in its place, no permission) is named in errors by its own path, which no run id can be.
 */
export function readBatchRuns(dir, options = {}) {
  const runs = [], errors = {};
  let names;
  try { names = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(); }
  catch (e) {
    if (e.code !== 'ENOENT') errors[resolve(dir)] = `runs root unreadable: ${e.message}`;
    return { runs, errors };
  }
  for (const runId of names) {
    try {
      const run = JSON.parse(readFileSync(join(dir, runId, 'run.json'), 'utf8'));
      if (!Array.isArray(run?.plan_snapshot?.units)) throw new Error('run.json holds no plan');
      runs.push({ runId, run, plan: run.plan_snapshot, entries: readLog(join(dir, runId)), programEntries: readRunProgramLog(run, options) });
    } catch (e) { errors[runId] = e.message; }
  }
  return { runs, errors };
}

/** The live scan's half: {claims, errors} for the runs under dir. */
export function scanBatchClaims(dir, options = {}) {
  const { runs, errors } = readBatchRuns(dir, options);
  return { claims: batchClaims(runs, options), errors };
}
