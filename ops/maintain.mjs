#!/usr/bin/env node
// orbit maintain: one opt-in, machine-wide maintenance tick (docs/OPS-MENU.md, "orbit maintain: automatic PULL").
// Each tick runs Ops PULL's own automatic path (_ops_pull --automatic: the automatic freeze gate, the clean and
// on-base checks, the fetch, then the launch.lock recheck and fast-forward) for every opted-in project, and records
// what changed or why it refused in the Ops activity log. A tick that changes nothing, and a refusal already
// recorded, write nothing; a refusal that outlasts the long-block limit is recorded once more as a long block.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { devCopyStep } from '../lib/adopt.mjs';
import { checkFreezes, describeFreeze, LONG_BLOCK_MS, pruneDeadFreezes } from '../lib/freeze.mjs';
import { sendUpdateNotice, transactionNotice } from '../lib/update-notice.mjs';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { installedBehind } from '../plugin/lib/installed-behind.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { appendActivity } from './activity.mjs';
import { backlogOf } from './backlog_cli.mjs';
import { installSchedule, ORBIT, readScheduleState } from './einstein_schedule.mjs';
import { computeHealthScorecard, readHealthScorecard, scorecardCurrent, stateDirOf, writeHealthScorecard } from './health_scorecard.mjs';
import { reconcileBacklog } from './reconcile_actuals.mjs';

export const LABEL = 'org.orbit.maintain';
export const CADENCE = 'quarter-hourly';
export const AUTO_UPDATE_CADENCES = Object.freeze({ '6h': 6 * 3_600_000, daily: 24 * 3_600_000 });
const UP_TO_DATE = 'already up to date';

export function maintainPaths(env = process.env, home = env.HOME || homedir()) {
  const dir = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'orbit', 'maintain');
  return {
    dir,
    schedule: join(dir, 'schedule.json'),
    projects: join(dir, 'projects.json'),
    outcomes: join(dir, 'outcomes.json'),
    autoUpdate: join(dir, 'auto-update.json'),
    autoUpdateState: join(dir, 'auto-update-state.json'),
    lock: join(dir, 'state.lock'),
    activity: env.OPS_ACTIVITY_LOG || join(home, '.cache', 'ops', 'activity.log'),
  };
}

// Missing is empty; anything else unreadable stops the tick rather than guessing which projects opted in.
function readJson(file, check, what) {
  if (!existsSync(file)) return null;
  const value = JSON.parse(readFileSync(file, 'utf8'));
  if (value?.version !== 1 || !check(value)) throw new Error(`invalid ${what}: ${file}`);
  return value;
}
const readProjects = p => readJson(p.projects, v => Array.isArray(v.projects) && v.projects.every(x => typeof x === 'string'), 'maintenance projects')?.projects ?? [];
const readOutcomes = p => readJson(p.outcomes, v => v.projects && typeof v.projects === 'object', 'maintenance outcomes')?.projects ?? {};
const readAutoUpdate = p => readJson(p.autoUpdate, v => typeof v.enabled === 'boolean' && Object.hasOwn(AUTO_UPDATE_CADENCES, v.cadence), 'auto-update config');
const readAutoUpdateState = p => readJson(p.autoUpdateState, v => typeof v === 'object', 'auto-update state') ?? { version: 1 };
const writeProjects = (p, projects) => writeAtomic(p.projects, `${JSON.stringify({ version: 1, projects }, null, 2)}\n`);
const writeAutoUpdate = (p, cfg) => writeAtomic(p.autoUpdate, `${JSON.stringify({ version: 1, ...cfg }, null, 2)}\n`);
const writeAutoUpdateState = (p, state) => writeAtomic(p.autoUpdateState, `${JSON.stringify({ version: 1, ...state }, null, 2)}\n`);

/** Ops' activity-log record (ops_menu.zsh _ops_run): a start line, the output and an end line, one action id. */
function record(file, { label, rc, seconds, result, output, project, main }) {
  const stamp = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.toTimeString().slice(0, 8)}`;
  const plain = s => String(s).replace(/[\t\r\n]/g, ' ');
  const id = `maintain.${process.pid}.${Date.now().toString(36)}`, now = new Date(), name = plain(project), at = plain(main);
  const lines = output.split('\n').filter(Boolean).map(line => `│\t${id}\t${line}`);
  appendActivity(file, [`▶\t${stamp(new Date(now - seconds * 1000))}\t${label}\t${id}\t${name}\t${at}`, ...lines,
    `■\t${stamp(now)}\t${label}\t${rc}\t${seconds}\t${plain(result)}\t\t${id}\t${name}\t${at}`].join('\n') + '\n', { rotate: true });
}

const head = (main, env) => spawnSync('git', ['-C', main, 'rev-parse', 'HEAD'], { env, encoding: 'utf8' }).stdout?.trim() || null;

/** PULL's automatic path in the project's own environment, with no terminal to prompt on. */
async function pullOne(main, env) {
  const scratch = mkdtempSync(join(tmpdir(), 'orbit-maintain-')), resultFile = join(scratch, 'result');
  // Each project loads its own ORBIT_* facts from its config; inherited ones may name another project.
  const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('ORBIT_') && !k.startsWith('CHAIN_')));
  Object.assign(childEnv, { ORBIT_HOME: ORBIT, ORBIT_MAIN: main, OPS_RESULT_FILE: resultFile, OPS_PROGRESS_TTY: '/dev/null' });
  const t0 = Date.now();
  try {
    // detached: a new session with no controlling terminal, so the stale index-lock question is never asked.
    const child = spawn('zsh', ['-f', '-c', 'source "$1/ops/agents.zsh" && _ops_pull --automatic', 'orbit-maintain', ORBIT],
      { cwd: main, env: childEnv, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', c => { output += c; });
    child.stderr.on('data', c => { output += c; });
    const rc = await new Promise(done => { child.once('error', e => { output += `${e.message}\n`; done(127); }); child.once('close', code => done(code ?? 1)); });
    const written = existsSync(resultFile) ? readFileSync(resultFile, 'utf8').trim() : '';
    const result = written.includes('\t') ? written.slice(written.indexOf('\t') + 1) : written;
    return { rc, result: result || (rc ? `not pulled: exit ${rc}` : 'done'), output, seconds: Math.floor((Date.now() - t0) / 1000) };
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}

const STALE_STATE_MS = 7 * 24 * 60 * 60 * 1000;

/** Remove stale snapshot and rate-probe files older than maxAgeMs under ~/.config/orbit/. */
export function cleanStaleState({ env = process.env, home = env.HOME || homedir(), now = Date.now(), maxAgeMs = STALE_STATE_MS } = {}) {
  const orbitDir = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'orbit');
  const removed = [];
  const pruneOlder = (dir, match) => {
    if (!existsSync(dir)) return;
    let names;
    try { names = readdirSync(dir); } catch { return; }
    for (const name of names) {
      if (!match(name)) continue;
      const full = join(dir, name);
      try {
        const st = statSync(full);
        if (st.isFile() && now - st.mtimeMs > maxAgeMs) { rmSync(full, { force: true }); removed.push(full); }
      } catch { /* vanished or unreadable */ }
    }
  };
  pruneOlder(join(orbitDir, 'worktree-snap'), () => true);
  pruneOlder(orbitDir, name => /^\.rate\./.test(name));
  return removed;
}

/** Run `orbit update --automatic` detached with no controlling terminal. */
async function runAutoUpdateCommand({ allBrew = false, env, orbit = ORBIT }) {
  const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('ORBIT_') && !k.startsWith('CHAIN_')));
  for (const k of ['ORBIT_BREW', 'ORBIT_NPM', 'ORBIT_CLAUDE', 'ORBIT_CODEX', 'ORBIT_AGY', 'ORBIT_GHOSTTY_RUNNING', 'ORBIT_GHOSTTY_APP', 'ORBIT_TOOLS', 'ORBIT_OSACOMPILE', 'ORBIT_DECK_APP', 'ORBIT_TMUTIL', 'ORBIT_ALLOW_DEV_COPY']) {
    if (env[k] !== undefined) childEnv[k] = env[k];
  }
  Object.assign(childEnv, { ORBIT_HOME: orbit, OPS_PROGRESS_TTY: '/dev/null' });
  const args = [join(orbit, 'ops', 'update.mjs'), '--automatic', ...(allBrew ? ['--all-brew'] : [])];
  const t0 = Date.now();
  const child = spawn(process.execPath, args, { cwd: env.HOME || homedir(), env: childEnv, detached: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let report = { steps: [], journal: null };
  child.on('message', message => { report = message; });
  let output = '';
  child.stdout.on('data', c => { output += c; });
  child.stderr.on('data', c => { output += c; });
  const rc = await new Promise(done => {
    child.once('error', e => { output += `${e.message}\n`; done(127); });
    child.once('close', code => done(code ?? 1));
  });
  const { steps, journal } = report;
  const changed = steps.some(s => s.status === 'set');
  const completed = steps.some(s => s.step === 'health' && s.status === 'ok');
  const summary = steps.find(s => s.status === 'FAIL') ?? steps.find(s => s.status === 'set' || s.status === 'manual');
  const result = summary ? `${summary.status} ${summary.step}: ${summary.detail}`
    : rc === 0 ? UP_TO_DATE : output.trim() || `update failed: exit ${rc}`;
  const notice = transactionNotice({ steps, journal, orbit, env });
  return { rc, changed, completed, result, output, notice, seconds: Math.floor((Date.now() - t0) / 1000) };
}

async function runAutoUpdatePhase({ p, env, home, now, limitMs, runUpdate = runAutoUpdateCommand }) {
  const cfg = readAutoUpdate(p);
  if (!cfg?.enabled) return null;
  const state = readAutoUpdateState(p);
  const intervalMs = AUTO_UPDATE_CADENCES[cfg.cadence] || AUTO_UPDATE_CADENCES['6h'];
  const lastMs = Date.parse(state.last_run || '');
  const elapsed = !Number.isFinite(lastMs) || now() - lastMs >= intervalMs;
  const behind = installedBehind({ cachedOnly: true, env, home, now: now() });
  const orbitBehind = behind?.target && Number.isInteger(behind.behind) && behind.behind > 0 && !behind.blocked;
  if (!elapsed && !orbitBehind) {
    return { enabled: true, ran: false, skipped: 'not-due', next_due: new Date(lastMs + intervalMs).toISOString() };
  }

  const recordOutcome = ({ rc, changed, result, output = '', seconds = 0, completed = false, blockedSince = now() }) => {
    let recorded = null;
    withLock(p.lock, () => {
      const cur = readAutoUpdateState(p);
      const last = cur.refusal;
      const next = { ...cur };
      delete next.deferred; // older ticks deferred on advisory live-work records
      if (rc === 0 || (rc === 3 && completed)) {
        delete next.refusal;
        next.last_run = new Date(now()).toISOString();
        next.last_rc = rc;
        next.last_result = result;
        if (changed) recorded = 'updated';
      } else {
        next.last_rc = rc;
        next.last_result = result;
        const same = last?.result === result;
        const since = new Date(same ? Math.min(Date.parse(last.since), blockedSince) : blockedSince).toISOString();
        const refusal = { result, since, noticed: same && last.noticed };
        if (!refusal.noticed && now() - Date.parse(refusal.since) > limitMs) {
          refusal.noticed = true;
          recorded = 'long-block';
        } else if (!same) recorded = 'refused';
        next.refusal = refusal;
      }
      if (recorded) {
        const hours = next.refusal ? Math.floor((now() - Date.parse(next.refusal.since)) / 3_600_000) : 0;
        record(p.activity, {
          label: 'UPDATE (automatic)',
          rc,
          seconds,
          output,
          project: 'orbit',
          main: ORBIT,
          result: recorded === 'long-block' ? `long block (${hours}h): ${result}` : result,
        });
      }
      writeAutoUpdateState(p, next);
    });
    if (recorded === 'long-block') sendUpdateNotice(`Automatic update blocked for over ${limitMs / 3_600_000}h. ${result}`, env);
    return recorded;
  };

  const frozen = checkFreezes({ scope: 'update', allProjects: true, home, mode: 'automatic', now: now(), limitMs });
  if (frozen.blocked) {
    const reason = frozen.blocks.map(describeFreeze).join('; ');
    const blockedSince = Math.min(now(), ...frozen.blocks.map(r => Date.parse(r.created_at)).filter(Number.isFinite));
    const recorded = recordOutcome({ rc: 1, changed: false, result: reason, blockedSince });
    return { enabled: true, ran: false, blocked: true, result: reason, recorded };
  }

  const exec = await runUpdate({ allBrew: Boolean(cfg.all_brew), env, orbit: ORBIT });
  const recorded = recordOutcome(exec);
  if (exec.notice) sendUpdateNotice(exec.notice, env);
  return { enabled: true, ran: true, rc: exec.rc, changed: Boolean(exec.changed), result: exec.result, recorded };
}

export async function tick({ env = process.env, now = Date.now, limitMs = LONG_BLOCK_MS, autoClean = true, scorecard = true, autoUpdate = true, reconcile = reconcileBacklog, runUpdate } = {}) {
  const p = maintainPaths(env);
  if (!readScheduleState(p.schedule, 'maintenance schedule')) return { opted_in: false, projects: [] };
  const home = env.HOME || homedir();
  let prunedFreezes = 0;
  try { prunedFreezes = pruneDeadFreezes({ home, now: now(), env }).length; } catch { /* unreadable store still fails closed in pullOne */ }
  const cleanedState = autoClean ? cleanStaleState({ env, home, now: now() }).length : 0;
  const listed = readProjects(p);
  const rows = [];
  for (const main of listed) {
    const before = head(main, env);
    const run = existsSync(join(main, '.orbit', 'config.json')) ? await pullOne(main, env)
      : { rc: 1, result: 'not pulled: the project is gone or no longer adopted', output: '', seconds: 0 };
    const pulled = run.rc === 0 && run.result !== UP_TO_DATE;
    const row = { main, rc: run.rc, result: run.result, moved: before !== head(main, env), recorded: null };
    // The outcome store is read and written under one short lock; the pull itself ran outside it.
    withLock(p.lock, () => {
      const outcomes = readOutcomes(p), last = outcomes[main];
      if (run.rc === 0) {
        delete outcomes[main];
        if (pulled) row.recorded = 'pulled';
      } else if (last?.result !== run.result) {
        outcomes[main] = { result: run.result, since: new Date(now()).toISOString(), noticed: false };
        row.recorded = 'refused';
      } else if (!last.noticed && now() - Date.parse(last.since) > limitMs) {
        last.noticed = true;
        row.recorded = 'long-block';
      }
      if (row.recorded) {
        const hours = last ? Math.floor((now() - Date.parse(last.since)) / 3600000) : 0;
        record(p.activity, { label: 'PULL (automatic)', rc: run.rc, seconds: run.seconds, output: run.output, project: basename(main), main,
          result: row.recorded === 'long-block' ? `long block (${hours}h): ${run.result}` : run.result });
      }
      if ((row.recorded && row.recorded !== 'pulled') || (run.rc === 0 && last)) writeAtomic(p.outcomes, `${JSON.stringify({ version: 1, projects: outcomes }, null, 2)}\n`);
    });
    rows.push(row);
  }
  const scorecards = [];
  if (scorecard) {
    const today = new Date(now()).toISOString().slice(0, 10);
    for (const main of listed) {
      if (!existsSync(join(main, '.orbit', 'config.json'))) continue;
      const stateDir = stateDirOf(main, env);
      const existing = readHealthScorecard(stateDir);
      if (scorecardCurrent(existing, today)) {
        scorecards.push({ main, date: today, skipped: true });
        continue;
      }
      let reconciled = false;
      let reconcileReport = null;
      try {
        const b = backlogOf(main, env);
        // Never mutate tracked backlog files on the main checkout during an automatic tick;
        // feed the in-memory reconciled actuals directly into the health scorecard instead.
        reconcileReport = reconcile(b, { last: 40, dryRun: true, env });
        reconciled = true;
      } catch { /* non-fatal offline, missing gh, or absent backlog */ }
      try {
        const card = computeHealthScorecard({
          main,
          env,
          now: now(),
          stateDir,
          hygiene: { pruned_freezes: prunedFreezes, cleaned_state: cleanedState },
          reconciled: reconcileReport,
        });
        writeHealthScorecard(stateDir, card);
        scorecards.push({ main, date: card.date, status: card.status, reconciled, skipped: false });
      } catch (e) {
        scorecards.push({ main, date: today, error: e.message || String(e), reconciled, skipped: false });
      }
    }
  }
  const autoUpdateResult = autoUpdate ? await runAutoUpdatePhase({ p, env, home, now, limitMs, runUpdate }) : null;
  return {
    opted_in: true,
    projects: rows,
    pruned_freezes: prunedFreezes,
    cleaned_state: cleanedState,
    scorecards,
    ...(autoUpdateResult ? { auto_update: autoUpdateResult } : {}),
  };
}

function schedule(cadence, { check, env, platform }) {
  const p = maintainPaths(env), home = env.HOME || homedir();
  const variables = { PATH: env.PATH, ...(env.XDG_CONFIG_HOME ? { XDG_CONFIG_HOME: env.XDG_CONFIG_HOME } : {}) };
  // Linux shares Einstein's crontab lock: both rewrite the one user crontab.
  return installSchedule({ cadence, check, label: LABEL, marker: ` # orbit-maintain:${LABEL}`, args: ['maintain', '--tick'],
    workingDirectory: home, home, variables, stateFile: p.schedule,
    lockFile: platform === 'linux' ? join(home, '.cache', 'orbit', 'einstein-crontab.lock') : join(p.dir, 'schedule.lock') }, { env, platform });
}

const USAGE = 'usage: orbit maintain on [--project <dir>] [--check] | off [--project <dir> | --machine] [--check] | auto-update on [--cadence 6h|daily] [--all-brew] [--check] | auto-update off [--check] | status [--json] | --tick [--no-auto-clean] [--no-scorecard] [--no-auto-update] [--json]';

export async function main(argv = process.argv.slice(2), { env = process.env, platform = process.platform } = {}) {
  let o, verb, rest;
  try {
    ({ values: o, positionals: [verb, ...rest] } = parseArgs({ args: argv, allowPositionals: true, options: {
      tick: { type: 'boolean' }, project: { type: 'string' }, machine: { type: 'boolean' }, check: { type: 'boolean' }, json: { type: 'boolean' },
      cadence: { type: 'string' }, 'all-brew': { type: 'boolean' },
      'no-auto-clean': { type: 'boolean' }, 'no-scorecard': { type: 'boolean' }, 'no-auto-update': { type: 'boolean' } } }));
    const isAutoUpdate = verb === 'auto-update';
    const sub = isAutoUpdate ? rest[0] : null;
    if (isAutoUpdate) {
      if (rest.length !== 1 || !['on', 'off'].includes(sub) || o.tick || o.project || o.machine || o.json || o['no-auto-clean'] || o['no-scorecard'] || o['no-auto-update']) throw new Error('bad arguments');
      if (sub === 'off' && (o.cadence || o['all-brew'])) throw new Error('bad arguments');
      if (o.cadence && !Object.hasOwn(AUTO_UPDATE_CADENCES, o.cadence)) throw new Error('bad arguments');
    } else if (rest.length || (o.tick ? verb : !['on', 'off', 'status'].includes(verb)) || (o.machine && (o.project || verb !== 'off'))
      || (o.project && !['on', 'off'].includes(verb)) || (o.check && !['on', 'off'].includes(verb))
      || o.cadence || o['all-brew']
      || (o['no-auto-clean'] && !o.tick) || (o['no-scorecard'] && !o.tick) || (o['no-auto-update'] && !o.tick)) {
      throw new Error('bad arguments');
    }
  } catch { console.error(USAGE); return 64; }
  const home = env.HOME || homedir(), p = maintainPaths(env);
  try {
    if (!o.check && verb !== 'status') {
      const refused = devCopyStep({ env, home, orbit: ORBIT });
      if (refused) { console.error(`maintain: ${refused.detail}`); return 1; }
    }
    if (o.tick) {
      const result = await tick({ env, autoClean: !o['no-auto-clean'], scorecard: !o['no-scorecard'], autoUpdate: !o['no-auto-update'] });
      if (o.json) console.log(JSON.stringify(result, null, 2));
      else if (!result.opted_in) console.log('maintain: this machine has not opted in (orbit maintain on); nothing to do');
      else {
        for (const r of result.projects) console.log(`${r.main}: ${r.result}`);
        if (result.auto_update) console.log(`auto-update: ${result.auto_update.result || result.auto_update.skipped}`);
      }
      return 0;
    }
    if (verb === 'status') {
      const state = readScheduleState(p.schedule, 'maintenance schedule');
      const auCfg = readAutoUpdate(p);
      const auState = readAutoUpdateState(p);
      const result = {
        opted_in: !!state,
        cadence: state?.cadence ?? null,
        projects: readProjects(p),
        refusals: readOutcomes(p),
        auto_update: auCfg?.enabled
          ? { enabled: true, cadence: auCfg.cadence, all_brew: Boolean(auCfg.all_brew), last_run: auState.last_run ?? null, last_result: auState.last_result ?? null, refusal: auState.refusal ?? null, deferred: auState.deferred ?? null }
          : { enabled: false },
      };
      if (o.json) console.log(JSON.stringify(result, null, 2));
      else {
        console.log(state ? `maintenance tick: on, ${state.cadence}` : 'maintenance tick: off');
        for (const m of result.projects) console.log(`  ${m}${result.refusals[m] ? `: ${result.refusals[m].result} since ${result.refusals[m].since}` : ''}`);
        if (result.auto_update.enabled) {
          const extra = result.auto_update.refusal ? `; refused: ${result.auto_update.refusal.result}` : result.auto_update.deferred ? `; ${result.auto_update.deferred.reason}` : '';
          console.log(`auto-update: on, ${result.auto_update.cadence}${result.auto_update.all_brew ? ' (--all-brew)' : ''}${extra}`);
        } else {
          console.log('auto-update: off');
        }
      }
      return 0;
    }
    if (!['darwin', 'linux'].includes(platform)) throw new Error('the maintenance tick requires macOS or Linux');
    if (verb === 'auto-update') {
      const sub = rest[0];
      const listed = readProjects(p);
      if (sub === 'on') {
        const cfg = { enabled: true, cadence: o.cadence || '6h', all_brew: Boolean(o['all-brew']) };
        const result = schedule(CADENCE, { check: o.check, env, platform });
        if (!o.check) withLock(p.lock, () => writeAutoUpdate(p, cfg));
        console.log(JSON.stringify({ ...result, auto_update: cfg, projects: listed }));
        return 0;
      }
      const result = listed.length ? { cadence: CADENCE, check: !!o.check } : schedule('off', { check: o.check, env, platform });
      if (!o.check) withLock(p.lock, () => {
        rmSync(p.autoUpdate, { force: true });
        rmSync(p.autoUpdateState, { force: true });
      });
      console.log(JSON.stringify({ ...result, auto_update: { enabled: false }, projects: listed }));
      return 0;
    }
    const project = o.machine ? null : mainCheckout(resolve(o.project ?? process.cwd()));
    if (!o.machine && !project) throw new Error('run inside a git project, or give --project <dir> or --machine');
    const listed = readProjects(p);
    if (verb === 'on') {
      loadProject(project);   // refuses a project that has not adopted Orbit
      const projects = listed.includes(project) ? listed : [...listed, project];
      const result = schedule(CADENCE, { check: o.check, env, platform });
      if (!o.check) withLock(p.lock, () => writeProjects(p, [...new Set([...readProjects(p), project])]));
      console.log(JSON.stringify({ ...result, projects }));
      return 0;
    }
    const projects = o.machine ? [] : listed.filter(m => m !== project);
    const keepForAutoUpdate = !o.machine && Boolean(readAutoUpdate(p)?.enabled);
    const result = (projects.length || keepForAutoUpdate) ? { cadence: CADENCE, check: !!o.check } : schedule('off', { check: o.check, env, platform });
    if (!o.check) withLock(p.lock, () => {
      if (projects.length) writeProjects(p, readProjects(p).filter(m => m !== project));
      else { rmSync(p.projects, { force: true }); rmSync(p.outcomes, { force: true }); }
      if (o.machine) { rmSync(p.autoUpdate, { force: true }); rmSync(p.autoUpdateState, { force: true }); }
    });
    console.log(JSON.stringify({ ...result, projects }));
    return 0;
  } catch (e) { console.error(`maintain: ${e.message}`); return 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
