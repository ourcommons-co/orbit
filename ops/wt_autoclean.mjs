// Launch/drain trigger. Only the short stamp transaction runs in the caller; the detached monitor owns
// the cleaner and its failure reporting, including failures after a drain has exited. No launch lock.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadProject } from '../plugin/lib/config.mjs';
import { acquireHeldLock, writeAtomic } from '../plugin/lib/state.mjs';

const SELF = fileURLToPath(import.meta.url);
const fail = (file, phase, detail) => {
  if (!file) return;
  try { appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), event: 'cleanup-failed', phase, detail })}\n`); }
  catch { /* Cleanup must never fail its caller, even if its log is unavailable. */ }
};

export function triggerCleanup(main, { force = false, logFile = '', phase = 'launch', env = process.env } = {}) {
  let release, fd;
  try {
    const project = loadProject(main, { home: env.HOME, warn: () => {} });
    if (project.worktreesConfig.autoClean === false) return;
    main = realpathSync(project.main);
    const key = createHash('sha256').update(main).digest('hex');
    const dir = join(env.HOME, '.cache', 'orbit', 'wt-clean', key);
    mkdirSync(dir, { recursive: true });
    // Another launch holding this tiny transaction already supplies the trigger; never wait for it.
    try { release = acquireHeldLock(join(dir, 'stamp.lock'), { waitMs: 0 }); }
    catch { if (!force) return; } // A drain end bypasses a launch's short stamp transaction too.
    const stamp = join(dir, 'started');
    let started = 0;
    try { started = Number(readFileSync(stamp, 'utf8')); } catch { /* first run */ }
    const now = Date.now();
    if (!force && now >= started && now - started < 600_000) return;
    fd = openSync(join(dir, 'cleanup.log'), 'a', 0o600);
    writeAtomic(stamp, `${now}\n`);
    // nohup preserves the monitor through terminal closure; all output belongs to the user's cache.
    const child = spawn('nohup', [process.execPath, SELF, '--run', main, logFile, phase], {
      cwd: main, env, detached: true, stdio: ['ignore', fd, fd],
    });
    child.on('error', e => fail(logFile, phase, e.message));
    child.unref();
  } catch (e) { fail(logFile, phase, e.message); }
  finally {
    try { if (fd !== undefined) closeSync(fd); release?.(); }
    catch (e) { fail(logFile, phase, e.message); }
  }
}

const END_MAX_PASSES = 20;

function run(main, logFile, phase) {
  process.on('SIGHUP', () => {});
  // This process boundary also reports ENOENT on hosts without zsh. The command itself is unchanged.
  const reportFailure = detail => { process.stderr.write(`${detail}\n`); fail(logFile, phase, detail); };
  const runPass = (pass) => {
    let out = '', done = false;
    const child = spawn('zsh', ['-f', '-c', "trap '' HUP; exec orbit wt clean --unattended"], {
      cwd: main, stdio: ['ignore', phase === 'end' ? 'pipe' : 1, 2],
    });
    if (child.stdout) {
      child.stdout.on('data', chunk => {
        out += chunk;
        process.stdout.write(chunk);
      });
    }
    child.on('error', e => {
      if (done) return;
      done = true;
      reportFailure(e.message);
    });
    child.on('close', (code, signal) => {
      if (done) return;
      done = true;
      if (code !== 0) {
        reportFailure(`orbit wt clean --unattended exited ${signal ?? code}`);
        return;
      }
      if (phase === 'end' && pass < END_MAX_PASSES) {
        const m = out.match(/removed (\d+), kept \d+, eligible remaining (\d+)/);
        if (m && Number(m[1]) > 0 && Number(m[2]) > 0) runPass(pass + 1);
      }
    });
  };
  runPass(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [arg, main, logFile, phase] = process.argv.slice(2);
  if (arg === '--run') run(main, logFile, phase);
  else triggerCleanup(arg);
}
