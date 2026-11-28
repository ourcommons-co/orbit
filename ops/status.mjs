#!/usr/bin/env node
// Read-only status. Never fetch, reconcile, cache, lock, or initialise state.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadProject, mainCheckout, projects, topLevel, readConfig } from '../plugin/lib/config.mjs';
import { landerState } from '../plugin/lib/lander-state.mjs';
import { pullRequests, liveRuns, strandedTasks, renderStatus, routerStatus, morseHarnesses, morseStatus, lapsedQualifications, morseUpdateSteps } from '../lib/status.mjs';
import { readActivationRecord } from '../lib/router/activation.mjs';

const unavailable = error => ({ unavailable: error.message || String(error) });
const attempt = fn => { try { return fn(); } catch (error) { return unavailable(error); } };

function readPrs(root) {
  const limit = 1000;
  const r = spawnSync('gh', ['pr', 'list', '--state', 'open', '--author', '@me', '--limit', String(limit),
    '--json', 'number,title,headRefName,statusCheckRollup'], {
    cwd: root, encoding: 'utf8', timeout: 20_000, maxBuffer: 16 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(r.error?.message || r.stderr?.trim() || `gh exited ${r.status}`);
  const rows = pullRequests(JSON.parse(r.stdout));
  if (rows.length >= limit) throw new Error(`PR list reached its ${limit}-item limit; the complete list is unavailable`);
  return rows;
}

// The lander's state on this machine, and, only when none is running here, the ready-to-land pull requests waiting on
// it and the remote lease (a lander on another machine shows only there). Absent when landing.authority is not lander.
function readLander(root, main) {
  if (loadProject(root).landing?.authority !== 'lander') return undefined;
  const local = landerState(join(process.env.ORBIT_STATE_DIR ? resolve(process.env.ORBIT_STATE_DIR) : join(main, '.orbit'), 'land'));
  const lander = { state: local.state, since: local.since, stop_requested: local.stop_requested };
  if (local.detail) lander.detail = local.detail;
  if (local.state === 'running') return lander;
  lander.waiting = attempt(() => {
    const r = spawnSync('gh', ['pr', 'list', '--state', 'open', '--label', 'ready-to-land', '--limit', '1000', '--json', 'number'], {
      cwd: root, encoding: 'utf8', timeout: 20_000, maxBuffer: 16 * 1024 * 1024,
    });
    if (r.status !== 0) throw new Error(r.error?.message || r.stderr?.trim() || `gh exited ${r.status}`);
    return JSON.parse(r.stdout).length;
  });
  const lease = spawnSync('git', ['ls-remote', 'origin', 'refs/orbit/land-lease'], { cwd: root, encoding: 'utf8', timeout: 20_000 });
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

/**
 * Morse's state for a project (lib/status.mjs, morseStatus), or undefined when the project does not enable it: by its
 * `morse.enabled` key, or by the local setup Start Morse saves, unless the key is false. Reads the journal and this
 * machine's qualifications and asks the installed clients their version; writes nothing, not even the version cache.
 */
export async function readMorse(main, { env = process.env, home = env.HOME ?? homedir(), now = Date.now() } = {}) {
  const configured = readConfig(main)?.morse;
  if (configured?.enabled === false) return undefined;
  const { morseDir, readState } = await import('../lib/morse/store.mjs');
  const { state, error } = readState(morseDir(main, env));
  if (error) return configured?.enabled === true ? morseStatus({ error }) : undefined;
  if (configured?.enabled !== true && state?.settings?.enabled !== true) return undefined;
  const [{ hostLive }, { grantProblem }, { morseConfig }, { readQualifications }, { clientVersion }, { hostProcessAlive }] = await Promise.all([
    import('../lib/morse/host.mjs'), import('../lib/morse/grant.mjs'), import('../lib/morse/session.mjs'),
    import('../lib/morse/capabilities.mjs'), import('../lib/morse/client-version.mjs'), import('../lib/morse/process.mjs')]);
  const cfg = morseConfig(main, env);
  const versions = Object.fromEntries(morseHarnesses(cfg.codex).map(h => [h, clientVersion(h, { env, home, cwd: main, cache: false })]));
  const processAlive = hostProcessAlive(state?.host);
  return morseStatus({ state, processAlive, live: hostLive(state, { now, isAlive: () => processAlive }), stage: cfg.stage,
    grantProblem: state?.grant ? grantProblem(state, { now }) : null, versions, probes: readQualifications(home), codex: cfg.codex });
}

/**
 * The steps `orbit update` ends with for Morse (lib/status.mjs, morseUpdateSteps), over every registered project that
 * enables it: none when no project does. `began` is when the update started, `moved` whether it moved the checkout.
 * Reads only: it changes no Morse state.
 */
export async function morseUpdateReport({ began, moved, check, env = process.env, home = env.HOME ?? homedir() }) {
  // A shell's ORBIT_MORSE_DIR names one project's folder; each project here reads its own.
  const { ORBIT_MORSE_DIR: _ignored, ...own } = env;
  const rows = [];
  for (const main of projects(env, home)) {
    const project = main === home || main.startsWith(`${home}/`) ? `~${main.slice(home.length)}` : main;
    try {
      const morse = await readMorse(main, { env: own, home });
      if (morse) rows.push({ project, morse });
    } catch (error) { rows.push({ project, morse: unavailable(error) }); }
  }
  if (!rows.length) return [];
  const { readQualifications } = await import('../lib/morse/capabilities.mjs');
  const { clientVersion } = await import('../lib/morse/client-version.mjs');
  const probes = readQualifications(home);
  const versions = Object.fromEntries([...new Set(probes.map(p => p.harness))].map(h => [h, clientVersion(h, { env, home, cache: false })]));
  return morseUpdateSteps({ projects: rows, moved, began, check, lapsed: lapsedQualifications(probes, versions) });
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
      // A missing log is not evidence that an initialised run has ended.
      readFileSync(join(root, e.name, 'log.jsonl'), 'utf8');
      return [read(e.name)];
    } catch (error) { return [{ kind, id: e.name, ...unavailable(error) }]; }
  });
}

export async function status(root = topLevel()) {
  if (!root) {
    const missing = { unavailable: 'current directory is not inside a git repository' };
    return { prs: missing, runs: missing, stranded: missing };
  }
  const main = mainCheckout(root);
  if (!main) {
    const missing = { unavailable: 'cannot find the main checkout' };
    return { prs: missing, runs: missing, stranded: missing };
  }
  // Pin discovery before loading chain modules, whose root is resolved on import.
  process.env.CHAIN_REPO_ROOT = root;
  const runRoot = process.env.CHAIN_RUNS_DIR || join(main, '.orbit', 'chain');
  const programRoot = process.env.CHAIN_PROGRAMS_DIR || join(main, '.orbit', 'programs');
  process.env.CHAIN_RUNS_DIR = runRoot;
  process.env.CHAIN_PROGRAMS_DIR = programRoot;
  // Applies to both the personal PR query and the stranded scanner's GitHub enrichment.
  process.env.GH_PROMPT_DISABLED = '1';
  process.env.GH_NO_UPDATE_NOTIFIER = '1';
  const prs = attempt(() => readPrs(root));
  let runs;
  try {
    const { loadRun, runIsLive, unitsEnded, pidAlive } = await import('../chain/run.mjs');
    const { loadProgram, programStatus } = await import('../chain/program.mjs');
    const { programState } = await import('./program_watch.mjs');
    const at = Date.now();
    const batches = readStates(runRoot, 'batch', 'run.json', id => {
      const ctx = loadRun(id);
      return { run_id: id, batch: ctx.plan.batch, units_done: unitsEnded(ctx.entries),
        live: runIsLive(ctx.entries, { run: ctx.run, runId: id, root }) };
    });
    const programs = readStates(programRoot, 'program', 'program.json', id => {
      const ctx = loadProgram(id, { dir: join(programRoot, id), runRoot, at, readOnly: true });
      for (const run of ctx.runs) {
        if (run.run.run_id) readFileSync(join(run.dir, 'log.jsonl'), 'utf8');
      }
      // queryProgram's admission observations can extract backlog files into a temporary
      // directory. This summary needs local lifecycle state, not admission advice.
      const value = programStatus(ctx, { at, isAlive: pidAlive, readings: { at }, root });
      return { ...value, state: programState(value, { entries: ctx.entries }).name };
    });
    runs = liveRuns(batches, programs);
  } catch (error) { runs = unavailable(error); }
  let stranded;
  try {
    const project = loadProject(root);
    // Stale shell exports must not select a different project's backlog or base.
    process.env.ORBIT_BASE = project.base;
    process.env.ORBIT_BACKLOG_DIR = project.backlog?.dir ?? '';
    const { scanStranded } = await import('./stranded_tasks.mjs');
    stranded = strandedTasks(scanStranded(root, { strict: true }));
  } catch (error) { stranded = unavailable(error); }
  const lander = attempt(() => readLander(root, main));
  const router = (() => {
    try {
      const mode = readConfig(main)?.router?.mode;
      return routerStatus(mode, mode === 'automatic' ? attempt(() => readActivationRecord(main)) : null);
    } catch (error) { return routerStatus('automatic', unavailable(error)); }
  })();
  let morse;
  try { morse = await readMorse(main); } catch (error) { morse = unavailable(error); }
  const versions = await readVersions(root);
  return { prs, runs, stranded, ...(lander ? { lander } : {}), ...(router ? { router } : {}), ...(morse ? { morse } : {}), ...(versions ? { versions } : {}) };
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
