// Bounded replay of an investigator-written falsifier command (`orbit einstein outcomes --replay`). The command is
// untrusted text: it runs only under a Seatbelt profile of its own (no network, no write outside its run folder, no
// reach into other processes or LaunchServices), with a wall-clock timeout over its whole process group, an output
// cap and a minimal environment. Anything that cannot be bounded is recorded `not run — <reason>`, never guessed.
import { spawn } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, realpathSync, rmSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readScheduleState } from './einstein_schedule.mjs';

export const REPLAY_DEFAULTS = { timeoutSeconds: 60, outputBytes: 65536 };
export const SANDBOX_EXEC = '/usr/bin/sandbox-exec';
// Host credentials a read-only probe never needs; denied so a reading cannot carry them into the pool.
const SECRET_PATHS = ['.ssh', '.aws', '.gnupg', '.netrc', '.npmrc', '.docker', '.kube', '.config/gh', '.config/gcloud', 'Library/Keychains'];
// The only Mach services a shell, git or node probe needs: user lookup, notifications and logging.
const MACH_SERVICES = ['com.apple.system.opendirectoryd.libinfo', 'com.apple.system.notification_center', 'com.apple.system.logger', 'com.apple.logd'];

const quote = path => JSON.stringify(path);

/** The Seatbelt profile one replay runs under: reads allowed except credentials under homes, writes only under runDir. */
export function replayProfile({ runDir, homes = [] }) {
  return ['(version 1)', '(allow default)',
    '(deny network*)',
    '(deny file-write*)',
    `(allow file-write* (subpath ${quote(runDir)}))`,
    '(allow file-write-data (literal "/dev/null") (literal "/dev/zero"))',
    ...(homes.length ? [`(deny file-read* ${homes.flatMap(home => SECRET_PATHS.map(p => `(subpath ${quote(join(home, p))})`)).join(' ')})`] : []),
    // Denying Mach lookups keeps a probe from asking launchd, LaunchServices or another app to act outside the profile.
    '(deny mach-lookup)',
    `(allow mach-lookup ${MACH_SERVICES.map(s => `(global-name ${quote(s)})`).join(' ')})`,
    '(deny process-info* (target others))', '(deny signal (target others))',
    '(deny appleevent-send)', '(deny lsopen)'].join('\n');
}

/** The containment this platform offers, or null with why: only macOS's sandbox-exec bounds a replay today. */
export function containment(platform = process.platform) {
  if (platform !== 'darwin') return { executable: null, why: `containment unavailable on ${platform}` };
  if (!existsSync(SANDBOX_EXEC)) return { executable: null, why: `containment unavailable: ${SANDBOX_EXEC} is missing` };
  return { executable: SANDBOX_EXEC, why: null };
}

/**
 * Run one falsifier command from cwd under the replay profile. Resolves { exit, reading }: exit is the command's
 * exit code (`signal <name>` when a signal of its own ended it), or null when it was not run or was stopped at a
 * limit, and reading then says `not run — <reason>`.
 */
export function replayCommand(command, { cwd, runDir, limits = REPLAY_DEFAULTS, env = process.env, platform = process.platform, signal = null }) {
  const { executable, why } = containment(platform);
  if (!executable) return Promise.resolve({ exit: null, reading: `not run — ${why}` });
  const writable = realpathSync(runDir);
  const scratch = mkdtempSync(join(writable, '.replay-'));
  // Both the environment's HOME and the account's own: an absolute path must not reach the real credentials either.
  let account = null;
  try { account = userInfo().homedir; } catch { /* no passwd entry: HOME alone */ }
  const homes = [...new Set([env.HOME, account].filter(Boolean).map(h => (existsSync(h) ? realpathSync(h) : h)))];
  // A minimal environment: no credential, token or Orbit variable reaches the command.
  const childEnv = { PATH: env.PATH ?? '/usr/bin:/bin:/usr/sbin:/sbin', HOME: env.HOME ?? '', LANG: env.LANG ?? 'en_US.UTF-8', TERM: 'dumb', TMPDIR: scratch };
  return new Promise(resolve => {
    const child = spawn(executable, ['-p', replayProfile({ runDir: writable, homes }), '/bin/sh', '-c', command],
      { cwd, env: childEnv, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let bytes = 0, stopped = null, killTimer = null, settled = false;
    const kill = signal => { try { process.kill(-child.pid, signal); } catch { /* the group already ended */ } };
    const stop = reason => {
      if (stopped) return;
      stopped = reason; kill('SIGTERM');
      killTimer = setTimeout(() => kill('SIGKILL'), 2000);
    };
    const deadline = setTimeout(() => stop('timeout'), limits.timeoutSeconds * 1000);
    const interrupt = () => stop('interrupted');
    signal?.addEventListener('abort', interrupt, { once: true });
    if (signal?.aborted) interrupt();
    const take = chunk => {
      bytes += chunk.length;
      if (bytes > limits.outputBytes) { stop(`output over ${limits.outputBytes} bytes`); return; }
      chunks.push(chunk);
    };
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline); clearTimeout(killTimer); kill('SIGKILL');
      signal?.removeEventListener('abort', interrupt);
      rmSync(scratch, { recursive: true, force: true });
      resolve(result);
    };
    child.stdout.on('data', take); child.stderr.on('data', take);
    child.on('error', e => finish({ exit: null, reading: `not run — containment unavailable: ${e.message}` }));
    child.on('close', (code, killed) => {
      if (stopped) return finish({ exit: null, reading: `not run — ${stopped}` });
      const output = Buffer.concat(chunks).toString('utf8');
      // sandbox-exec's own refusal (a nested sandbox, a profile the kernel rejects) is containment failing, not the command.
      if (code === 71 && /^sandbox-exec: /m.test(output)) return finish({ exit: null, reading: `not run — containment unavailable: ${output.trim().split('\n')[0]}` });
      finish({ exit: code ?? `signal ${killed}`, reading: output });
    });
  });
}

/**
 * At a drain's end, start `einstein outcomes --replay` detached when the Einstein schedule records a cadence. Returns
 * whether it started. The spawn is injectable (tests/fixtures/drain/drain-recording-spawn.mjs).
 */
export function replayAfterDrain(main, { drain, reason, state, env = process.env } = {}, { spawn: start = spawn } = {}) {
  let schedule = null;
  try { schedule = readScheduleState(join(state, 'schedule.json'), 'Einstein schedule'); } catch { return false; }
  if (!schedule) return false;
  mkdirSync(state, { recursive: true });
  const log = openSync(join(state, 'drain-end.log'), 'a');
  try {
    appendFileSync(log, `${new Date().toISOString()} drain ${drain} ended (${reason}): starting einstein outcomes --replay\n`);
    const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('CHAIN_')));
    const child = start(process.execPath, [fileURLToPath(new URL('./einstein.mjs', import.meta.url)), 'outcomes', '--replay'],
      { cwd: main, env: childEnv, detached: true, stdio: ['ignore', log, log] });
    child.on?.('error', () => {});
    child.unref?.();
  } finally { closeSync(log); }
  return true;
}
