// Per-project, per-user scheduling. The host keeps cadence and qualification state outside the pool.
// `installSchedule` is the scheduler itself (a launchd agent or one marked crontab line), shared with the
// project-map refresh (ops/design_map_refresh.mjs); `scheduleMain` is Einstein's command over it.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { devCopyStep } from '../lib/adopt.mjs';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';

// quarter-hourly is the maintenance tick's (ops/maintain.mjs); Einstein's own command offers daily and weekly only.
export const INTERVALS = { 'quarter-hourly': 900000, daily: 86400000, weekly: 604800000 };
const CRON = { 'quarter-hourly': '*/15 * * * *', daily: '0 9 * * *', weekly: '0 9 * * 1' };
export const ORBIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// ops/brainstorm.mjs's shell quoting, kept local: that module's brief reads process.argv at import time, which a
// scheduler loaded from the chain runtime must not do.
const sq = s => { s = String(s); return /^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`; };
const xml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

/** The cadence a `schedule.json` records, with its interval, or null when the schedule is off. */
export function readScheduleState(file, what = 'schedule') {
  if (!existsSync(file)) return null;
  const value = JSON.parse(readFileSync(file, 'utf8'));
  if (!Object.hasOwn(INTERVALS, value?.cadence)) throw new Error(`invalid ${what} state`);
  return { ...value, intervalMs: INTERVALS[value.cadence] };
}
export const scheduleState = state => readScheduleState(join(state, 'schedule.json'), 'Einstein schedule');

/**
 * Install, replace or remove one per-user scheduled job. `label` names the launchd agent and marks the crontab line;
 * `args` follow the installed `orbit` binary; `variables` is the job's environment; `stateFile` records the cadence
 * (removed by `off`), and is written first so a scheduler failure restores it. `check` prints the job without writing.
 */
export function installSchedule({ cadence, check = false, label, marker = ` # ${label}`, args, workingDirectory, variables, stateFile, lockFile, home, command = join(ORBIT, 'bin', 'orbit') }, { env = process.env, platform = process.platform } = {}) {
  if (cadence !== 'off' && !Object.hasOwn(INTERVALS, cadence)) throw new Error(`cadence must be ${Object.keys(INTERVALS).join(', ')} or off`);
  if (!['darwin', 'linux'].includes(platform)) throw new Error('scheduling requires macOS or Linux');
  const file = platform === 'darwin' ? join(home, 'Library', 'LaunchAgents', `${label}.plist`) : null;
  for (const value of [command, home, workingDirectory, ...args, ...Object.values(variables)]) if (typeof value !== 'string' || /[\r\n\0]/.test(value)) throw new Error('scheduler paths and environment must be single-line strings');
  const invoke = (tool, toolArgs, input) => {
    const r = spawnSync(tool, toolArgs, { env, encoding: 'utf8', input, timeout: 30000 });
    if (r.error) throw r.error;
    return r;
  };
  const requireSuccess = (tool, result) => { if (result.status !== 0) throw new Error(`${tool} failed: ${result.stderr.trim() || result.status}`); };
  let content = null;
  if (platform === 'darwin' && cadence !== 'off') {
    content = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n<key>Label</key><string>${label}</string>\n<key>ProgramArguments</key><array>${[command, ...args].map(a => `<string>${xml(a)}</string>`).join('')}</array>\n<key>WorkingDirectory</key><string>${xml(workingDirectory)}</string>\n<key>EnvironmentVariables</key><dict>${Object.entries(variables).map(([k,v]) => `<key>${k}</key><string>${xml(v)}</string>`).join('')}</dict>\n<key>StartInterval</key><integer>${INTERVALS[cadence] / 1000}</integer>\n</dict></plist>\n`;
  } else if (platform === 'linux' && cadence !== 'off') {
    // cron treats percent specially even inside shell quotes. Escape it after shell quoting.
    const shell = `cd ${sq(workingDirectory)} && env ${Object.entries(variables).map(([k,v]) => `${k}=${sq(v)}`).join(' ')} ${sq(command)} ${args.map(sq).join(' ')}`;
    content = `${CRON[cadence]} ${shell.replace(/%/g, '\\%')}${marker}\n`;
  }
  const result = { platform, cadence, label, file, content, state: stateFile, check };
  if (check) return result;
  withLock(lockFile, () => {
    const oldState = existsSync(stateFile) ? readFileSync(stateFile, 'utf8') : null;
    // Prove cadence can be persisted before touching a scheduler. Restore it on scheduler failure.
    if (cadence === 'off') rmSync(stateFile, { force: true });
    else writeAtomic(stateFile, JSON.stringify({ cadence, label, platform })+'\n');
    try {
      if (platform === 'linux') {
        const current = invoke('crontab', ['-l']);
        if (current.status !== 0 && !(current.status === 1 && /no crontab/i.test(current.stderr))) requireSuccess('crontab -l', current);
        const original = current.status === 0 ? current.stdout : '';
        const kept = original.split('\n').filter(line => !line.endsWith(marker)).join('\n');
        const next = kept + (content ? (kept && !kept.endsWith('\n') ? '\n' : '') + content : '');
        if (next !== original) requireSuccess('crontab', invoke('crontab', ['-'], next));
      } else {
        const domain = `gui/${process.getuid()}`, target = `${domain}/${label}`;
        const loaded = invoke('launchctl', ['print', target]);
        if (loaded.status !== 0 && loaded.status !== 1 && !/could not find service|no such process/i.test(loaded.stderr)) requireSuccess('launchctl print', loaded);
        const old = existsSync(file) ? readFileSync(file, 'utf8') : null;
        if (content && loaded.status === 0 && old === content) return;
        if (loaded.status === 0) requireSuccess('launchctl bootout', invoke('launchctl', ['bootout', target]));
        try {
          if (content) {
            writeAtomic(file, content);
            requireSuccess('launchctl bootstrap', invoke('launchctl', ['bootstrap', domain, file]));
          } else rmSync(file, { force: true });
        } catch (e) {
          if (old !== null) writeAtomic(file, old); else rmSync(file, { force: true });
          if (loaded.status === 0 && old !== null) requireSuccess('launchctl restore', invoke('launchctl', ['bootstrap', domain, file]));
          throw e;
        }
      }
    } catch (e) {
      if (oldState !== null) writeAtomic(stateFile, oldState); else rmSync(stateFile, { force: true });
      throw e;
    }
  }, { retries: 1200 });
  return result;
}

export async function scheduleMain(argv, { env = process.env, platform = process.platform } = {}) {
  const [cadence, ...flags] = argv;
  if (!['daily', 'weekly', 'off'].includes(cadence) || flags.some(f => f !== '--check') || flags.length > 1) {
    console.error('usage: orbit einstein schedule daily|weekly|off [--check]'); return 64;
  }
  const check = flags.includes('--check'), home = env.HOME || homedir();
  try {
    if (!check) {
      const refused = devCopyStep({ env, home, orbit: ORBIT });
      if (refused) { console.error(refused.detail); return 1; }
    }
    if (!['darwin', 'linux'].includes(platform)) throw new Error('Einstein scheduling requires macOS or Linux');
    const main = mainCheckout(env.ORBIT_MAIN || process.cwd()), project = loadProject(main);
    const state = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'einstein');
    const label = `org.orbit.einstein.${createHash('sha256').update(main).digest('hex').slice(0, 16)}`;
    const result = installSchedule({
      cadence, check, label, marker: ` # orbit-einstein:${label}`, args: ['einstein', 'run', '--scheduled'], workingDirectory: main, home,
      variables: { PATH: env.PATH, ORBIT_MAIN: main, ORBIT_STATE_DIR: dirname(state), ORBIT_IDEAS: env.ORBIT_IDEAS || project.ideas },
      stateFile: join(state, 'schedule.json'), lockFile: platform === 'linux' ? join(home, '.cache', 'orbit', 'einstein-crontab.lock') : join(state, 'schedule.lock'),
    }, { env, platform });
    console.log(JSON.stringify(result)); return 0;
  } catch (e) { console.error(`einstein schedule: ${e.message}`); return 1; }
}
