// launch-ledger.mjs: routing-ledger rows derived from Orbit's own launch records, for a project whose backlog CLI does
// not answer `ledger --json` (docs/ROUTER.md, "The route input"; docs/ADAPTER.md). One row per finished headless run
// in <state>/dispatch/<run>/ (run.json, exit.json, evidence.json), joined to the drain attempt that launched it, to the
// merge on the base branch that landed a branch carrying its task's token, and to the task's kind and points read
// through the project adapter's loadBacklogRecords (chain/backlog_records.mjs when there is none). The rows keep
// ops/backlog_ledger.mjs's shape. A field Orbit does not record (first pass, CI rounds, refusals) is null, never
// zero, and outcome is the launch's own (`landed`, `ended`, `failed`), never an objective `accepted`.
//
// A run folder that cannot be read is skipped and named in `skipped`, never fatal. Run as a script with the main
// checkout's path, it prints `{ ok: true, data: rows, skipped }`, the backlog CLI's answer shape.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { projectAdapter } from '../../chain/ready.mjs';
import { carriesToken, taskToken } from '../../ops/backlog_view.mjs';
import { readConfig } from '../../plugin/lib/config.mjs';
import { isMain } from '../is-main.mjs';

const text = v => (typeof v === 'string' && v.trim() ? v : null);
const finite = v => typeof v === 'number' && Number.isFinite(v);
const count = v => Number.isInteger(v) && v >= 0;
const DRAIN_OUTCOMES = ['landed', 'ended', 'failed', 'refused'];

/** A JSON file: its value, undefined when it is absent, or a thrown error naming what is wrong. */
function readOptional(file) {
  let body;
  try { body = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return undefined; throw e; }
  return JSON.parse(body);
}
const readLines = file => {
  try { return readFileSync(file, 'utf8').split('\n').flatMap(l => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); }
  catch { return []; }
};

/** <state>: ORBIT_STATE_DIR, else the main checkout's .orbit. */
export const stateDir = (main, env = process.env) => env.ORBIT_STATE_DIR || join(main, '.orbit');

/**
 * The finished runs under <state>/dispatch as { id, task, provider, started, worktree, exit_code, ended, model,
 * cost_usd, usage }, and the folders skipped as { run, why }. A run still going (no exit.json) is neither.
 */
export function readRuns(state) {
  const root = join(state, 'dispatch'), runs = [], skipped = [];
  if (!existsSync(root)) return { runs, skipped };
  for (const name of readdirSync(root).sort()) {
    const dir = join(root, name);
    try { if (!statSync(dir).isDirectory()) continue; } catch { continue; }
    try {
      const run = readOptional(join(dir, 'run.json'));
      if (run === undefined) throw new Error('no run.json');
      if (!run || typeof run !== 'object' || !text(run.task)) throw new Error('run.json names no task');
      const exit = readOptional(join(dir, 'exit.json'));
      if (exit === undefined) continue;
      const evidence = readOptional(join(dir, 'evidence.json')) ?? {};
      runs.push({ id: text(run.id) ?? name, task: run.task, provider: text(run.provider) ?? text(evidence.provider), started: text(run.started),
        worktree: text(run.worktree), exit_code: Number.isInteger(exit?.code) ? exit.code : null, ended: text(exit?.ended) ?? text(evidence.ended),
        model: text(evidence.model), cost_usd: finite(evidence.cost_usd) ? evidence.cost_usd : null, usage: evidence.usage ?? null });
    } catch (e) { skipped.push({ run: name, why: e.message }); }
  }
  return { runs, skipped };
}

/** Every drain's attempt rows under <state>/drain. */
export function readAttempts(state) {
  const root = join(state, 'drain');
  if (!existsSync(root)) return [];
  return readdirSync(root).flatMap(name => readLines(join(root, name, 'attempts.jsonl')));
}

/** The base branch's pull-request merges, `Merge pull request #<n> from <owner>/<branch>`, as { pr, branch, at }. */
export function readMerges(main, base, env = process.env) {
  const r = spawnSync('git', ['log', '--merges', '--first-parent', '--format=%cI%x09%s', base], { cwd: main, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return [];
  return r.stdout.split('\n').flatMap(l => {
    const m = /^(\S+)\t[Mm]erge pull request #(\d+) from [^/\s]+\/(\S+)/.exec(l); // safety-allow: regular-expression match, no child process
    return m ? [{ at: Date.parse(m[1]), pr: Number(m[2]), branch: m[3] }] : [];
  });
}

/**
 * The ledger rows. `runs` from readRuns, `attempts` from readAttempts, `merges` from readMerges, `records` the
 * backlog's records ({ id, title?, kind, points?, type?, origin? }). Pure.
 */
export function launchLedgerRows({ runs, attempts = [], merges = [], records = [] }) {
  const byId = new Map(records.map(r => [String(r.id).toUpperCase(), r]));
  const attemptOf = new Map(attempts.filter(a => a?.run).map(a => [a.run, a]));
  const startOf = run => Date.parse(run.started ?? '');
  // A merge of a branch carrying the task's token lands the task's latest run started before it.
  const landed = new Map();
  for (const m of [...merges].sort((a, b) => a.at - b.at)) {
    const before = runs.filter(r => startOf(r) <= m.at && (attemptOf.get(r.id)?.branch ? attemptOf.get(r.id).branch === m.branch : carriesToken(m.branch, taskToken(r.task))));
    const run = before.sort((a, b) => startOf(b) - startOf(a))[0];
    if (run && !landed.has(run.id)) landed.set(run.id, m);
  }
  return runs.map(run => {
    const task = byId.get(run.task.toUpperCase()) ?? null, attempt = attemptOf.get(run.id) ?? null;
    const started = startOf(run), merge = landed.get(run.id) ?? null;
    const said = DRAIN_OUTCOMES.includes(attempt?.outcome) ? attempt.outcome : null;
    const outcome = said ?? (merge ? 'landed' : run.exit_code !== null && run.exit_code !== 0 ? 'failed' : null);
    const cycle = merge ? Math.round((merge.at - started) / 60000) : null;
    return {
      id: task ? String(task.id) : run.task, title: text(task?.title), type: task?.type ?? null, kind: task?.kind ?? null,
      points_mint: null, points: count(task?.points) ? task.points : null, origin_by: text(task?.origin?.by),
      run: run.id, run_date: finite(started) ? new Date(started).toISOString().slice(0, 10) : null, unit: null,
      harness: run.provider, harness_inferred: false, model: run.model, reason: null,
      pr: merge?.pr ?? null, outcome, outcome_source: said ? 'drain' : outcome ? 'launch' : null,
      first_pass: null, ci_attempts: null, refusals: null, intake_rejections: null,
      cycle_minutes: cycle, cycle_source: cycle === null ? null : 'landed', cost_usd: run.cost_usd,
      usage: run.usage, throttled: null, exit_code: run.exit_code, source: 'launches',
    };
  });
}

/** The rows for the main checkout `main`, from its state folder, its base branch and its backlog records. */
export async function launchLedger(main, { env = process.env } = {}) {
  const config = readConfig(main) ?? {};
  const state = stateDir(main, env), { runs, skipped } = readRuns(state);
  let records = [];
  try { records = await (await projectAdapter(main)).loadBacklogRecords(main, config.backlog?.dir ?? null); }
  catch (e) { skipped.push({ run: null, why: `backlog records: ${e.message}` }); }
  const rows = launchLedgerRows({ runs, attempts: readAttempts(state), merges: readMerges(main, config.branches?.base ?? 'main', env), records });
  return { rows, skipped };
}

if (isMain(import.meta.url)) {
  launchLedger(resolve(process.argv[2] ?? '.'))
    .then(({ rows, skipped }) => process.stdout.write(`${JSON.stringify({ ok: true, data: rows, skipped })}\n`))
    .catch(e => { process.stdout.write(`${JSON.stringify({ ok: false, code: 'ERROR', message: e.message })}\n`); process.exitCode = 1; });
}
