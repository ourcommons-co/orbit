#!/usr/bin/env node
// orbit diagrams: a project's architecture diagrams, checked and rendered by the project's own command, with no model.
//
//   orbit diagrams [list] [--json]                 each diagram and its last check
//   orbit diagrams check [--scheduled] [--json]    run `<command> check <rules>` for each diagram; record the result
//   orbit diagrams open <id> [--print]             run `<command> render <rules>` and open the HTML it prints
//   orbit diagrams schedule daily|weekly|off [--check]   the scheduled check (launchd on macOS, cron on Linux)
//   orbit diagrams rows                            the DIAGRAMS view's rows: <id><TAB><label · state>
//
// The project names the command and its diagrams in .orbit/config.json `diagrams` (docs/CONFIG.md, docs/DIAGRAMS.md).
// The contract: `check <rules>` exits 0 when the committed diagram matches the code and 1 when it is stale (any other
// exit is an error), with a one-line summary as its last stdout line; `render <rules>` exits 0 and prints the HTML
// file's absolute path as its last stdout line. Orbit runs neither a model nor the network itself.
//
// State lives in <main>/.orbit/diagrams/ (ORBIT_STATE_DIR moves it): status.json, status.txt (the row's preview),
// row ("<level><TAB><label>", read by the Ops row with no Node start), check-log.jsonl (one line per check) and
// schedule.json.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { devCopyStep } from '../lib/adopt.mjs';
import { mainCheckout, readConfig } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { ORBIT, installSchedule } from './einstein_schedule.mjs';

const CHECK_TIMEOUT_MS = 180_000;
const sq = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
const lastLine = text => String(text ?? '').trim().split('\n').filter(Boolean).pop() ?? '';

export const diagramsStateDir = (main, env = process.env) => join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'diagrams');

/** The project's `diagrams` config, or null when it has none. */
export function diagramsConfig(main) {
  const d = readConfig(main)?.diagrams;
  return d && typeof d.command === 'string' && Array.isArray(d.items) && d.items.length ? d : null;
}

/** Run the project's command `<command> <verb> <rules>` in the main checkout. */
export function runProjectCommand(main, command, verb, rules, { env = process.env, timeout = CHECK_TIMEOUT_MS } = {}) {
  const r = spawnSync('sh', ['-c', `${command} ${verb} ${sq(rules)}`], {
    cwd: main, env: { ...env, ORBIT_MAIN: main }, encoding: 'utf8', timeout, maxBuffer: 16 << 20,
  });
  return { status: r.status, signal: r.signal, error: r.error?.code ?? null, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/** A check result as a state: fresh (exit 0), stale (exit 1) or error (anything else, with why). */
export function checkState(r) {
  if (r.status === 0) return { state: 'fresh', summary: lastLine(r.stdout) };
  if (r.status === 1) return { state: 'stale', summary: lastLine(r.stdout) || lastLine(r.stderr) };
  const why = r.error ? `could not run (${r.error})` : r.signal ? `ended by ${r.signal}` : `exit ${r.status}`;
  return { state: 'error', summary: `${why}: ${lastLine(r.stderr) || lastLine(r.stdout)}`.trim() };
}

/** The Ops row ("<level><TAB><label>") for a status: needs when any diagram errored, stale when any is stale. */
export function rowFor(status) {
  const items = Object.values(status?.items ?? {});
  if (!items.length) return 'unchecked\tDIAGRAMS: not checked yet';
  const count = s => items.filter(i => i.state === s).length;
  const n = items.length, errors = count('error'), stale = count('stale');
  const when = status.checked_at ? ` · checked ${status.checked_at.slice(0, 10)}` : '';
  if (errors) return `needs\tDIAGRAMS: ${errors} of ${n} could not be checked${when}`;
  if (stale) return `stale\tDIAGRAMS: ${stale} of ${n} stale${when}`;
  return `fresh\tDIAGRAMS: ${n === 1 ? '1 diagram' : `${n} diagrams`} fresh${when}`;
}

/** Plain-text preview of a status for the row's pane. */
export function statusText(config, status) {
  const lines = ['Architecture diagrams, checked against the code by the project\'s own command (no model).', ''];
  for (const it of config.items) {
    const s = status?.items?.[it.id];
    lines.push(`${s ? s.state.toUpperCase().padEnd(7) : 'UNCHECKED'.padEnd(7)}  ${it.label}  (${it.rules})`);
    if (s?.summary) lines.push(`         ${s.summary}`);
  }
  lines.push('', status?.checked_at ? `Last checked ${status.checked_at}${status.trigger ? ` (${status.trigger})` : ''}.` : 'Not checked yet: c checks now.');
  lines.push('Enter opens a diagram in the browser; c checks every diagram now.');
  return `${lines.join('\n')}\n`;
}

export function readStatus(main, env = process.env) {
  const file = join(diagramsStateDir(main, env), 'status.json');
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

function writeStatus(main, config, status, env) {
  const dir = diagramsStateDir(main, env);
  mkdirSync(dir, { recursive: true });
  writeAtomic(join(dir, 'status.json'), `${JSON.stringify(status, null, 2)}\n`);
  writeAtomic(join(dir, 'status.txt'), statusText(config, status));
  writeAtomic(join(dir, 'row'), `${rowFor(status)}\n`);
  appendFileSync(join(dir, 'check-log.jsonl'), `${JSON.stringify(status)}\n`);
}

/** Check every diagram and record the result. Returns the status written. */
export function checkAll(main, config, { env = process.env, trigger = 'manual', now = () => new Date(), run = runProjectCommand } = {}) {
  const items = {};
  for (const it of config.items) {
    const started = Date.now();
    const result = checkState(run(main, config.command, 'check', it.rules, { env }));
    items[it.id] = { ...result, ms: Date.now() - started };
  }
  const status = { checked_at: now().toISOString(), trigger, items };
  writeStatus(main, config, status, env);
  return status;
}

/** Render one diagram and return the HTML path it printed, checked to be an existing .html file. */
export function renderOne(main, config, id, { env = process.env, run = runProjectCommand } = {}) {
  const it = config.items.find(i => i.id === id);
  if (!it) throw new Error(`no diagram ${id} (known: ${config.items.map(i => i.id).join(', ')})`);
  const r = run(main, config.command, 'render', it.rules, { env });
  if (r.status !== 0) throw new Error(`render ${id} failed: ${lastLine(r.stderr) || lastLine(r.stdout) || `exit ${r.status}`}`);
  const path = lastLine(r.stdout);
  if (!isAbsolute(path) || !path.endsWith('.html') || !existsSync(path) || !statSync(path).isFile()) {
    throw new Error(`render ${id} did not print an existing .html file's absolute path (got ${JSON.stringify(path)})`);
  }
  return realpathSync(path);
}

function openPath(path, { env = process.env, platform = process.platform } = {}) {
  const opener = env.ORBIT_OPENER || (platform === 'darwin' ? 'open' : 'xdg-open');
  const [cmd, ...args] = opener.split(/\s+/).filter(Boolean);
  spawn(cmd, [...args, path], { detached: true, stdio: 'ignore', env }).unref();
}

/** Install, replace or remove the scheduled check for `main` (no dev-copy check: the caller makes it). */
export function installDiagramsSchedule(main, cadence, { check = false, env = process.env, platform = process.platform } = {}) {
  const home = env.HOME || homedir();
  const state = diagramsStateDir(main, env);
  const label = `org.orbit.diagrams.${createHash('sha256').update(main).digest('hex').slice(0, 16)}`;
  return installSchedule({
    cadence, check, label, marker: ` # orbit-diagrams:${label}`, args: ['diagrams', 'check', '--scheduled'], workingDirectory: main, home,
    variables: { PATH: env.PATH ?? '', ORBIT_MAIN: main, ORBIT_STATE_DIR: dirname(state) },
    stateFile: join(state, 'schedule.json'),
    lockFile: platform === 'linux' ? join(home, '.cache', 'orbit', 'crontab.lock') : join(state, 'schedule.lock'),
  }, { env, platform });
}

/**
 * The adopt/update step (lib/adopt.mjs): a project that names diagrams gets the daily check without asking, plus a
 * first check when none has run, so its DIAGRAMS row shows a real badge at once. `orbit diagrams schedule off`
 * records an opt-out (<state>/diagrams/schedule-off) that this step respects; `schedule daily|weekly` clears it.
 * Returns null for a project without diagrams. Never throws: a failure is a warn step.
 */
export function diagramsStep(main, { check = false, env = process.env, platform = process.platform, home = env.HOME || homedir(), run = runProjectCommand } = {}) {
  let config;
  try { config = diagramsConfig(main); } catch { return null; }
  if (!config) return null;
  const where = main.startsWith(`${home}/`) ? `~/${main.slice(home.length + 1)}` : main;
  const state = diagramsStateDir(main, env);
  const n = config.items.length, what = `${n} diagram${n === 1 ? '' : 's'}`;
  if (existsSync(join(state, 'schedule-off'))) return { status: 'ok', step: 'diagrams', detail: `${where}: ${what}, scheduled check off by choice (orbit diagrams schedule daily turns it on)` };
  const scheduled = existsSync(join(state, 'schedule.json'));
  const checked = existsSync(join(state, 'status.json'));
  if (scheduled && checked) return { status: 'ok', step: 'diagrams', detail: `${where}: ${what}, checked on a schedule` };
  if (check) return { status: 'would', step: 'diagrams', detail: `${where}: ${[scheduled ? null : 'schedule the daily diagram check', checked ? null : 'run a first check'].filter(Boolean).join(' and ')} (${what})` };
  try {
    const done = [];
    if (!scheduled) { installDiagramsSchedule(main, 'daily', { env, platform }); done.push('scheduled the daily diagram check'); }
    if (!checked) {
      const status = checkAll(main, config, { env, trigger: 'adopt', run });
      done.push(`first check: ${rowFor(status).split('\t')[1].replace(/^DIAGRAMS: /, '')}`);
    }
    return { status: 'set', step: 'diagrams', detail: `${where}: ${done.join('; ')} (${what}; orbit diagrams schedule off opts out)` };
  } catch (e) {
    return { status: 'warn', step: 'diagrams', detail: `${where}: could not set up the diagram check: ${e.message}` };
  }
}

function scheduleCommand(main, argv, { env, platform }) {
  const [cadence, ...flags] = argv;
  if (!['daily', 'weekly', 'off'].includes(cadence) || flags.some(f => f !== '--check') || flags.length > 1) {
    throw new Error('usage: orbit diagrams schedule daily|weekly|off [--check]');
  }
  const check = flags.includes('--check'), home = env.HOME || homedir();
  if (!check) {
    const refused = devCopyStep({ env, home, orbit: ORBIT });
    if (refused) throw new Error(refused.detail);
  }
  const result = installDiagramsSchedule(main, cadence, { check, env, platform });
  if (!check) {
    const marker = join(diagramsStateDir(main, env), 'schedule-off');
    if (cadence === 'off') { mkdirSync(dirname(marker), { recursive: true }); writeAtomic(marker, `${new Date().toISOString()}\n`); }
    else rmSync(marker, { force: true });
  }
  return result;
}

const USAGE = 'usage: orbit diagrams [list [--json] | check [--scheduled] [--json] | open <id> [--print] | rows | schedule daily|weekly|off [--check]]';

export function main(argv, { env = process.env, platform = process.platform, out = s => process.stdout.write(s), err = s => process.stderr.write(s) } = {}) {
  const [verb = 'list', ...rest] = argv;
  if (verb === '--help' || verb === '-h' || verb === 'help') { out(`${USAGE}\n`); return 0; }
  if (!['list', 'check', 'open', 'rows', 'schedule'].includes(verb)) { err(`${USAGE}\n`); return 2; }
  const repo = mainCheckout(env.ORBIT_MAIN || process.cwd());
  if (!repo) { err('orbit diagrams: not inside a git checkout\n'); return 1; }
  let config;
  try { config = diagramsConfig(repo); } catch (e) { err(`orbit diagrams: ${e.message}\n`); return 1; }
  if (!config) { err('orbit diagrams: this project lists no diagrams (.orbit/config.json `diagrams`, docs/DIAGRAMS.md)\n'); return 1; }
  try {
    if (verb === 'list' || verb === 'rows') {
      const status = readStatus(repo, env);
      if (rest.includes('--json')) { out(`${JSON.stringify({ items: config.items, status }, null, 2)}\n`); return 0; }
      for (const it of config.items) {
        const s = status?.items?.[it.id];
        out(verb === 'rows' ? `${it.id}\t${it.label} · ${s?.state ?? 'not checked'}\n` : `${(s?.state ?? 'unchecked').padEnd(9)} ${it.id}  ${it.label}\n`);
      }
      return 0;
    }
    if (verb === 'check') {
      const status = checkAll(repo, config, { env, trigger: rest.includes('--scheduled') ? 'scheduled' : 'manual' });
      if (rest.includes('--json')) out(`${JSON.stringify(status, null, 2)}\n`);
      else out(statusText(config, status));
      return Object.values(status.items).some(i => i.state !== 'fresh') ? 1 : 0;
    }
    if (verb === 'open') {
      const id = rest.find(a => !a.startsWith('--'));
      if (!id) { err('usage: orbit diagrams open <id> [--print]\n'); return 2; }
      const path = renderOne(repo, config, id, { env });
      if (!rest.includes('--print')) openPath(path, { env, platform });
      out(`${path}\n`);
      return 0;
    }
    const r = scheduleCommand(repo, rest, { env, platform });
    out(r.check ? `${(r.content ?? `would remove ${r.label}`).trimEnd()}\n` : `diagrams check ${r.cadence === 'off' ? 'unscheduled' : `scheduled ${r.cadence}`} (${r.label})\n`);
    return 0;
  } catch (e) { err(`orbit diagrams: ${e.message}\n`); return 1; }
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = main(process.argv.slice(2));
