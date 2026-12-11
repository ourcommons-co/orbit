#!/usr/bin/env node
// Read-only status. Never fetch, reconcile, cache, lock, or initialise state.
import { execFile } from 'node:child_process';
import { accessSync, constants as fsConstants, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { loadProject, mainCheckout, topLevel, readConfig } from '../plugin/lib/config.mjs';
import { landerState } from '../plugin/lib/lander-state.mjs';
import { pullRequests, liveRuns, strandedTasks, renderStatus, routerStatus } from '../lib/status.mjs';
import { readActivationRecord, supersededActivation } from '../lib/router/activation.mjs';
import { readHealthScorecard, stateDirOf } from './health_scorecard.mjs';
import { readLanes, failedLanes } from './lane_status.mjs';
import { toolsState } from './systems_state.mjs';
import { graphqlRefused, myOpenPrsRest, repoFromRemote } from '../lib/gh-rest.mjs';

const execFileAsync = promisify(execFile);
const unavailable = error => ({ unavailable: error.message || String(error) });
const attempt = fn => { try { return fn(); } catch (error) { return unavailable(error); } };
const attemptAsync = async fn => { try { return await fn(); } catch (error) { return unavailable(error); } };

async function runAsync(cmd, args, opts = {}) {
  try {
    const { stdout } = await execFileAsync(cmd, args, { encoding: 'utf8', timeout: 20_000, maxBuffer: 16 * 1024 * 1024, ...opts });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    return { status: typeof error.code === 'number' ? error.code : 1, stdout: error.stdout ?? '', stderr: error.stderr ?? '', error };
  }
}

async function readPrs(root) {
  const limit = 1000;
  const r = await runAsync('gh', ['pr', 'list', '--state', 'open', '--author', '@me', '--limit', String(limit),
    '--json', 'number,title,headRefName,statusCheckRollup'], { cwd: root });
  if (r.status !== 0) {
    // GraphQL refused (a cloud session's GitHub proxy, docs/CLOUD.md): read the same list through REST.
    if (!graphqlRefused(r.stderr)) throw new Error(r.stderr?.trim() || r.error?.message || `gh exited ${r.status}`);
    const remote = await runAsync('git', ['remote', 'get-url', 'origin'], { cwd: root });
    const repo = repoFromRemote(remote.stdout);
    if (!repo) throw new Error(`gh pr list needs GraphQL, which is refused here, and origin names no GitHub repository`);
    return pullRequests(await myOpenPrsRest(args => runAsync('gh', args, { cwd: root }), repo));
  }
  const rows = pullRequests(JSON.parse(r.stdout));
  if (rows.length >= limit) throw new Error(`PR list reached its ${limit}-item limit; the complete list is unavailable`);
  return rows;
}

// The lander's state on this machine, and, only when none is running here, the ready-to-land pull requests waiting on
// it and the remote lease (a lander on another machine shows only there). Absent when landing.authority is not lander.
async function readLander(root, main) {
  if (loadProject(root).landing?.authority !== 'lander') return undefined;
  const local = landerState(join(process.env.ORBIT_STATE_DIR ? resolve(process.env.ORBIT_STATE_DIR) : join(main, '.orbit'), 'land'));
  const lander = { state: local.state, since: local.since, stop_requested: local.stop_requested };
  if (local.detail) lander.detail = local.detail;
  if (local.state === 'running') return lander;
  const [waiting, lease] = await Promise.all([
    attemptAsync(async () => {
      const r = await runAsync('gh', ['pr', 'list', '--state', 'open', '--label', 'ready-to-land', '--limit', '1000', '--json', 'number'], { cwd: root });
      if (r.status !== 0) throw new Error(r.stderr?.trim() || r.error?.message || `gh exited ${r.status}`);
      return JSON.parse(r.stdout).length;
    }),
    runAsync('git', ['ls-remote', 'origin', 'refs/orbit/land-lease'], { cwd: root }),
  ]);
  lander.waiting = waiting;
  lander.remote_lease = lease.status !== 0 ? 'unknown' : lease.stdout.trim() ? 'held' : 'none';
  lander.start = 'orbit land start';
  return lander;
}

// In an Orbit checkout only: why main has no version when its last full run failed (ops/full_run_watch.mjs).
async function readVersions(root) {
  if (!existsSync(join(root, 'ops', 'full_run_watch.mjs')) || !existsSync(join(root, '.github', 'workflows', 'version.yml'))) return undefined;
  try {
    const { readFacts, readHold, runner } = await import('./full_run_watch.mjs');
    const run = runner(root);
    return { hold: readHold(run, readFacts(run)) };
  } catch (error) { return unavailable(error); }
}

function readStates(root, kind, marker, read) {
  let entries;
  try { entries = readdirSync(root, { withFileTypes: true }); }
  catch (error) { return error.code === 'ENOENT' ? [] : [{ kind, ...unavailable(error) }]; }
  return entries.filter(e => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).flatMap(e => {
    try {
      try { statSync(join(root, e.name, marker)); }
      catch (error) {
        if (error.code === 'ENOENT' && !existsSync(join(root, e.name, 'log.jsonl'))) return [];
        throw error;
      }
      // A missing or unreadable log is not evidence that an initialised run has ended (avoid double-reading contents).
      accessSync(join(root, e.name, 'log.jsonl'), fsConstants.R_OK);
      return [read(e.name)];
    } catch (error) { return [{ kind, id: e.name, ...unavailable(error) }]; }
  });
}

export async function status(root = topLevel()) {
  if (!root) {
    const missing = { unavailable: 'current directory is not inside a git repository' };
    return { prs: missing, runs: missing, stranded: missing, lanes: missing };
  }
  const main = mainCheckout(root);
  if (!main) {
    const missing = { unavailable: 'cannot find the main checkout' };
    return { prs: missing, runs: missing, stranded: missing, lanes: missing };
  }
  // Pin discovery before loading chain modules, whose root is resolved on import.
  process.env.CHAIN_REPO_ROOT = root;
  const runRoot = process.env.CHAIN_RUNS_DIR || join(main, '.orbit', 'chain');
  process.env.CHAIN_RUNS_DIR = runRoot;
  // Applies to both the personal PR query and the stranded scanner's GitHub enrichment.
  process.env.GH_PROMPT_DISABLED = '1';
  process.env.GH_NO_UPDATE_NOTIFIER = '1';

  const [prs, runs, stranded, lander, versions] = await Promise.all([
    attemptAsync(() => readPrs(root)),
    (async () => {
      try {
        const { loadRun, runIsLive, unitsEnded } = await import('../chain/run.mjs');
        const batches = readStates(runRoot, 'batch', 'run.json', id => {
          const ctx = loadRun(id);
          return { run_id: id, batch: ctx.plan.batch, units_done: unitsEnded(ctx.entries),
            live: runIsLive(ctx.entries, { run: ctx.run, runId: id, root }) };
        });
        return liveRuns(batches, []);
      } catch (error) { return unavailable(error); }
    })(),
    (async () => {
      try {
        const project = loadProject(root);
        // Stale shell exports must not select a different project's backlog or base.
        process.env.ORBIT_BASE = project.base;
        process.env.ORBIT_BACKLOG_DIR = project.backlog?.dir ?? '';
        const { scanStranded } = await import('./stranded_tasks.mjs');
        return strandedTasks(scanStranded(root, { strict: true }));
      } catch (error) { return unavailable(error); }
    })(),
    attemptAsync(() => readLander(root, main)),
    readVersions(root),
  ]);
  const router = (() => {
    try {
      const mode = readConfig(main)?.router?.mode;
      return routerStatus(mode, mode === 'automatic' ? attempt(() => { const superseded = supersededActivation(main); return superseded ? { superseded } : readActivationRecord(main); }) : null);
    } catch (error) { return routerStatus('automatic', unavailable(error)); }
  })();
  const health = readHealthScorecard(stateDirOf(main, process.env));
  const tools = toolsState({ env: process.env });
  const showTools = tools.present && (tools.outdatedCount > 0 || tools.blockedCount > 0 || tools.nonOrbitOutdatedBrew > 0);
  const outcomes = await readLanes(root);
  const lanes = Array.isArray(outcomes) ? failedLanes(outcomes) : { ...outcomes, rows: (outcomes.rows ?? []).filter(v => v.needs_operator) };
  return { prs, runs, stranded, lanes, ...(lander ? { lander } : {}), ...(router ? { router } : {}), ...(versions ? { versions } : {}), ...(health ? { health } : {}), ...(showTools ? { tools } : {}) };
}

export async function main(argv) {
  let values;
  try { ({ values } = parseArgs({ args: argv, options: { json: { type: 'boolean' } } })); }
  catch (error) { console.error(`orbit status: ${error.message}\nusage: orbit status [--json]`); return 2; }
  const result = await status();
  console.log(values.json ? JSON.stringify(result, null, 2) : renderStatus(result));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
