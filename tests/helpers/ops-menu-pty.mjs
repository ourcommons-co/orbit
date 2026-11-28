// The Ops menu tests' pseudo-terminal: a Python driver runs a zsh script (agents.zsh sourced) on a real PTY, types
// each key once its prompt appears, and reports a deadline, an undelivered key or a failed exit. onTty is its entry
// point for tests/ops-ui.test.mjs and tests/ops-menu-pty-teardown.test.mjs.
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './hermetic-env.mjs';
import { spawnExited } from './child-status.mjs';

const AGENTS = fileURLToPath(new URL('../../ops/agents.zsh', import.meta.url));
const HELPERS = fileURLToPath(new URL('./', import.meta.url));

export const plain = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

// Every [delay, text, prompt] key is relative to fresh output, never PTY startup. After writing
// the entire key, acknowledge it in key-N so an action can wait until its input is actually queued.
// Each key (including its prompt and delay), then shell exit, gets one timeout. Only a complete
// acknowledged write renews it; incidental output and finding a prompt cannot prolong a stalled step.
// keepCr leaves the output's \r alone, for a test of where a line starts. The PTY session is recorded in
// OPEN_VIEW_SESSIONS (tests/helpers/open_view_processes.py) when that is set, so its owner outlives this driver.
export const PTY = `
import json, os, select, signal, sys, time
sys.path.insert(0, ${JSON.stringify(HELPERS)})
from open_view_processes import fork
spec = json.loads(sys.argv[1])
pid, fd = fork()
if pid == 0:
    os.execvpe('zsh', ['zsh', '-f', '-c', spec['script']], {**os.environ, **spec['env']})  # env-allow: the PTY child forwards the environment node built for it
out, keys = b'', spec['keys']
started = step_started = time.monotonic()
deadline, last_progress = step_started + spec['timeout'], None
cursor, sent, due, ended = 0, 0, None, False

def timing():
    now = time.monotonic()
    return {'key_index': sent, 'elapsed': round(now - started, 4),
            'step_elapsed': round(now - step_started, 4)}

while time.monotonic() < deadline:
    if keys and due is None:
        match = out.find(keys[0][2].encode(), cursor)
        if match >= 0:
            cursor = match + len(keys[0][2].encode())
            due = time.monotonic() + keys[0][0]
    if due is not None and time.monotonic() >= due:
        key = keys.pop(0)
        data = key[1].encode()
        while data:
            data = data[os.write(fd, data):]
        with open(os.path.join(spec['env']['TMPDIR'], 'key-' + str(sent)), 'w'):
            pass
        last_progress = {**timing(), 'prompt': key[2]}
        sent, due = sent + 1, None
        step_started = time.monotonic()
        deadline = step_started + spec['timeout']
    if select.select([fd], [], [], 0.02)[0]:
        try:
            d = os.read(fd, 65536)
        except OSError:
            ended = True
            break
        if not d:
            ended = True
            break
        out += d
final_timing = timing()  # Capture the failed step before teardown spends its own bounded time.
status = None
if ended:
    # EOF has already drained the terminal; preserve the ordinary exit wait.
    _, status = os.waitpid(pid, 0)
else:
    teardown, drained, kill_error = time.monotonic() + 1, False, None
    try:
        os.killpg(pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError) as error:
        kill_error = error
    # A blocking wait can deadlock macOS while unread echo keeps the killed
    # session exiting. Drain the master while polling a bounded reap.
    while status is None and time.monotonic() < teardown:
        if not drained and select.select([fd], [], [], 0.05)[0]:
            try:
                d = os.read(fd, 65536)
            except OSError:
                d = b''
            drained = not d
            out += d
        elif drained:
            time.sleep(0.01)
        done, child_status = os.waitpid(pid, os.WNOHANG)
        if done == pid:
            status = child_status
os.close(fd)
sys.stdout.write(out.decode('utf-8', 'replace'))
errors = []
if not ended:
    errors.append('PTY deadline exceeded')
if keys:
    errors.append('undelivered keys: ' + repr(keys))
if status is None:
    errors.append('child did not exit within PTY teardown deadline' + (': ' + str(kill_error) if kill_error else ''))
elif status:
    errors.append('child exit: ' + str(os.waitstatus_to_exitcode(status)))
if errors:
    diagnostic = {'event': 'pty-failure', **final_timing,
                  'expected': keys[0] if keys else 'shell exit', 'last_progress': last_progress}
    sys.stderr.write('; '.join(errors) + '\\n' + json.dumps(diagnostic, separators=(',', ':')) + '\\n')
    sys.exit(1)
`;

// callerTimeout: derive the outer bound from the finite key list plus shell exit, with five seconds for Python
// startup, the driver's one-second teardown and scheduling. An explicit override still tests caller cancellation.
// Teardown ends every process in the recorded PTY session, whatever its process group, and proves them gone
// before scratch is deleted; a failed ownership query keeps scratch.
export function onTty(t, script, keys = [], env = {}, { keepCr = false, raw = false, timeout = 25, callerTimeout = (keys.length + 1) * timeout * 1000 + 5000, readyFile = null, startupTimeout = 10000 } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-ui-tty-')));
  const sessions = join(base, 'pty-sessions');
  t.after(() => {
    const cleanup = spawnExited('python3', [join(HELPERS, 'open_view_processes.py'), sessions], {
      encoding: 'utf8', timeout: 10000,
    });
    assert.equal(cleanup.status, 0, cleanup.error?.message || cleanup.stderr);
    rmSync(base, { recursive: true, force: true });
  });
  const full = [
    // Reproduce descheduling at startup and logging boundaries without saturating the host.
    `command sleep ${Number(process.env.OPS_UI_TEST_START_DELAY || 0)}`,
    `source ${JSON.stringify(AGENTS)}`,
    ...(process.env.OPS_UI_TEST_NODE_DELAY ? [`node() { command sleep ${Number(process.env.OPS_UI_TEST_NODE_DELAY)}; command node "$@"; }`] : []),
    script,
  ].join('\n');
  const driverArgs = ['-c', PTY, JSON.stringify({ script: full, keys, timeout, env: {
    TERM: 'xterm-256color', HOME: base, TMPDIR: base, OPS_PROGRESS_TTY: '/dev/null', OPS_ACTIVITY_LOG: join(base, 'activity.log'),
    OPS_MEMORY_DIR: join(base, 'memory'), ...env } })];
  let r;
  if (!readyFile) {
    r = spawnExited('python3', driverArgs, { encoding: 'utf8', timeout: callerTimeout,
      env: hermeticEnv({ OPEN_VIEW_SESSIONS: sessions }) });
  } else {
    // Gate the caller kill on observed writer readiness, while retaining an
    // independent bound for failed startup. The orchestrator runs the driver
    // asynchronously, waits for readyFile up to startupTimeout, then arms
    // callerTimeout only after readiness.
    const orchestrator = `
      const { spawn } = require('child_process');
      const fs = require('fs');
      const readyFile = process.argv[1];
      const startupTimeout = Number(process.argv[2]);
      const callerTimeout = Number(process.argv[3]);
      const py = process.argv[4];
      const args = JSON.parse(process.argv[5]);
      (async () => {
        const child = spawn(py, args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let stdout = '', stderr = '';
        child.stdout.on('data', d => { stdout += d; });
        child.stderr.on('data', d => { stderr += d; });
        const ready = await new Promise(resolve => {
          const deadline = Date.now() + startupTimeout;
          const check = () => {
            if (fs.existsSync(readyFile)) resolve(true);
            else if (Date.now() >= deadline) resolve(false);
            else setTimeout(check, 10);
          };
          check();
        });
        if (!ready) {
          try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { try { child.kill('SIGKILL'); } catch (e2) {} }
          await new Promise(resolve => child.on('exit', () => resolve()));
          process.stderr.write(stderr);
          process.stderr.write('PTY startup failed: preview writer not ready: ' + readyFile + '\\n');
          process.exit(1);
        }
        let killedByCaller = false;
        const timer = setTimeout(() => {
          killedByCaller = true;
          try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { try { child.kill('SIGKILL'); } catch (e2) {} }
        }, callerTimeout);
        const exit = await new Promise(resolve => child.on('exit', (code, signal) => resolve({ code, signal })));
        clearTimeout(timer);
        process.stdout.write(stdout);
        process.stderr.write(stderr);
        if (killedByCaller) process.exit(1);
        process.exit(exit.code == null ? 1 : exit.code);
      })().catch(err => { process.stderr.write(String(err) + '\\n'); process.exit(1); });
    `;
    r = spawnExited('node', ['-e', orchestrator, readyFile, String(startupTimeout), String(callerTimeout), 'python3', JSON.stringify(driverArgs)], {
      encoding: 'utf8', timeout: startupTimeout + callerTimeout + 10000,
      env: hermeticEnv({ OPEN_VIEW_SESSIONS: sessions }) });
  }
  assert.equal(r.status, 0, `${r.stderr}\n${r.stdout}`);
  return { out: keepCr ? plain(r.stdout) : plain(r.stdout).replace(/\r/g, '\n'), raw: raw ? r.stdout.replace(/\r\n/g, '\n') : undefined, base };
}
