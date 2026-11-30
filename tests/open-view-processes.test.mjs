// The shared PTY ownership helper (tests/helpers/open_view_processes.py): teardown ends every process in the PTY
// sessions a fixture recorded and proves them gone, without waiting on unrelated processes that come and go
// (T-MVQ64TR85VYV). Each case runs a Python probe over a temporary registry, HOME and scratch folder; an unrelated
// process "exits between ps and getsid" through a controlled getsid, and a logical clock makes the unchanged
// five-second deadline deterministic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const HELPERS = fileURLToPath(new URL('./helpers/', import.meta.url));
const NO_PTY = spawnSync('sh', ['-c', 'command -v python3']).status !== 0;

function probe(t, script) {
  const base = mkdtempSync(join(tmpdir(), 'open-view-processes-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const r = spawnExited('python3', ['-c', `
import os, pathlib, pty, signal, subprocess, sys, time
sys.path.insert(0, sys.argv[1])
import open_view_processes as owner
from ps_probe import read_ps, exited
registry = pathlib.Path(os.environ['OPEN_VIEW_SESSIONS'])
real_monotonic, real_getsid = time.monotonic, os.getsid
def wait_for(predicate, what):
    deadline = real_monotonic() + 5
    while not predicate():
        assert real_monotonic() < deadline, f'waited for {what}'
        time.sleep(0.005)
def publish(path, value):
    path.with_suffix('.new').write_text(value)
    path.with_suffix('.new').replace(path)
def column(pid, name):
    # The fixture's own reading of a process, independent of the helper's snapshot format.
    reading = read_ps(pid, fields=[name], executable='/bin/ps')
    assert reading['state'] == 'alive', reading['detail']
    return reading['rows'][0][name]
def ended_session():
    # A real owned PTY session whose only process has exited and been reaped: nothing owned is left.
    pid, fd = owner.fork()
    if pid == 0: os._exit(0)
    os.waitpid(pid, 0)
    os.close(fd)
    assert registry.read_text() == f'{pid}\\n'
    return pid
${script}
`, HELPERS], { env: hermeticEnv({ HOME: base, TMPDIR: base, OPEN_VIEW_SESSIONS: join(base, 'sessions') }), encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.error?.message || r.stderr);
  return { base, stdout: r.stdout };
}

test('unrelated churn that leads its own session and exits between ps and getsid does not hold an empty owned teardown', { skip: NO_PTY }, t => {
  probe(t, `
ended_session()
sentinel = subprocess.Popen(['/bin/sleep', '60'])
churn, scans = None, 0
original_snapshot = owner.snapshot
def snapshot_with_churn(**options):
    # A busy unrelated session: a fresh detached process on every scan, as a test runner spawns them.
    global churn, scans
    churn = subprocess.Popen(['/bin/sleep', '60'], start_new_session=True)
    assert 's' in column(churn.pid, 'stat') and int(column(churn.pid, 'pgid')) == churn.pid
    rows, query_pid = original_snapshot(**options)
    scans += 1
    by_pid = {int(row.split()[0]): row for row in rows.splitlines()}
    return '\\n'.join(by_pid[p] for p in [churn.pid, sentinel.pid]), query_pid
def getsid_after_exit(pid):
    if churn is not None and pid == churn.pid:
        churn.kill()
        churn.wait(timeout=5)
        raise ProcessLookupError('controlled unrelated exit after enumeration')
    return real_getsid(pid)
owner.snapshot = snapshot_with_churn
owner.os.getsid = getsid_after_exit
owner.time.monotonic = lambda: scans
try:
    owner.end_sessions(registry)
    assert scans == 1, f'an unrelated session leader cannot be owned, yet teardown scanned {scans} times'
    assert sentinel.poll() is None, 'cleanup killed an unrelated sentinel'
finally:
    if churn is not None and churn.poll() is None:
        churn.kill()
        churn.wait(timeout=5)
    sentinel.kill()
    sentinel.wait(timeout=5)
`);
});

test('R5: the Python ownership snapshot runs ps under LC_ALL=C', { skip: NO_PTY }, t => {
  probe(t, `
bin = registry.with_name('bin')
bin.mkdir()
ps = bin / 'ps'
ps.write_text('#!/bin/sh\\n[ "$LC_ALL" = C ] || { echo "wrong ps locale: $LC_ALL" >&2; exit 7; }\\nprintf "123 456 S 123 ??\\\\n"\\n')
ps.chmod(0o755)
os.environ['LC_ALL'] = 'en_US.UTF-8'
original = subprocess.Popen
def fake_ps(args, **kwargs):
    # Redirect only the executable, retaining the helper's own environment and argv.
    kwargs['env'] = {**kwargs.get('env', os.environ), 'PATH': str(bin)}
    return original(['ps', *args[1:]], **kwargs) # probe-allow: redirects the ownership query to the fake ps
owner.subprocess.Popen = fake_ps
rows, query_pid = owner.snapshot()
assert rows.strip() == '123 456 S 123 ??' and query_pid > 0
`);
});

test('R5: Python ps readings distinguish alive, dead and unknown at the executable boundary', { skip: NO_PTY }, t => {
  probe(t, `
from ps_probe import read_ps, exited
bin = registry.with_name('bin')
bin.mkdir()
ps = bin / 'ps'
env = {'PATH': str(bin), 'LC_ALL': 'en_US.UTF-8'}
cases = [
    ('alive', 'echo "4242 S /a command with spaces"', 4242, 'alive', None),
    ('dead', 'exit 1', 4242, 'dead', None),
    ('stderr on exit 1', 'echo "ps: denied" >&2; exit 1', 4242, 'unknown', 'ps: denied'),
    ('usage error', 'echo "ps: illegal option" >&2; exit 64', 4242, 'unknown', 'illegal option'),
    ('not rows', 'echo "not a process row"', 4242, 'unknown', 'not a process row'),
    ('short row', 'echo "4242 S"', 4242, 'unknown', '4242 S'),
    ('mixed rows', 'printf "4242 S command\\\\nbroken\\\\n"', 4242, 'unknown', 'broken'),
    ('row on exit 1', 'echo "4242 S command"; exit 1', 4242, 'unknown', None),
    ('empty success', 'exit 0', 4242, 'unknown', None),
    ('blank success', 'printf " \\\\n"', 4242, 'unknown', None),
    ('blank exit 1', 'printf " \\\\n"; exit 1', 4242, 'unknown', None),
    ('failed whole census', 'exit 1', None, 'unknown', None),
    ('signal', 'kill -KILL $$', 4242, 'unknown', None),
    ('failed spawn', None, 4242, 'unknown', 'No such file'),
]
for why, body, pids, state, diagnostic in cases:
    ps.write_text('#!/missing-ps-interpreter\\n' if body is None else '#!/bin/sh\\n' + body + '\\n')
    ps.chmod(0o755)
    reading = read_ps(pids, fields=['pid', 'stat', 'args'], env=env)
    assert reading['state'] == state, (why, reading)
    assert reading['rows'] == ([{'pid': '4242', 'stat': 'S', 'args': '/a command with spaces'}] if state == 'alive' else []), (why, reading)
    if diagnostic: assert diagnostic in reading['detail'], (why, reading)

ps.write_text('#!/bin/sh\\n[ "$LC_ALL" = C ] || exit 7\\nprintf "4242 S %s\\\\n" "$*"\\n')
ps.chmod(0o755)
for pids, selection in [(4242, '-p 4242'), ([4242, 4243], '-p 4242,4243'), (None, '-A')]:
    reading = read_ps(pids, fields=['pid', 'stat', 'args'], env=env)
    assert reading['state'] == 'alive', reading
    assert reading['rows'][0]['args'] == '-ww -o pid=,stat=,args= ' + selection, reading
assert env['LC_ALL'] == 'en_US.UTF-8', 'the caller locale is unchanged'

for body, expected in [('echo "S+"', False), ('echo "Z+"', True), ('exit 1', True)]:
    ps.write_text('#!/bin/sh\\n' + body + '\\n')
    assert exited(4242, env=env) is expected, body
ps.write_text('#!/bin/sh\\necho "controlled ps failure" >&2; exit 1\\n')
try: exited(4242, env=env)
except RuntimeError as error: assert 'unknown' in str(error) and 'controlled ps failure' in str(error), error
else: raise AssertionError('a failed writer query was accepted as an exit verdict')

ps.write_text('#!/bin/sh\\nexec /bin/sleep 60\\n')
reading = read_ps(4242, env=env, timeout=0.05)
assert reading['state'] == 'unknown' and 'timed out' in reading['detail'], reading
try: os.waitpid(reading['query_pid'], os.WNOHANG)
except ChildProcessError: pass
else: raise AssertionError('the timed-out ps was not reaped')
`);
});

test('R5: Python ps readings agree with real live and reaped processes', { skip: NO_PTY }, t => {
  probe(t, `
reading = read_ps(os.getpid(), fields=['pid', 'stat', 'args'], executable='/bin/ps')
assert reading['state'] == 'alive' and reading['rows'][0]['pid'] == str(os.getpid()), reading
assert not exited(os.getpid(), executable='/bin/ps')
reading = read_ps(None, executable='/bin/ps')
assert reading['state'] == 'alive', reading
assert any(row['pid'] == str(os.getpid()) for row in reading['rows']), reading
child = subprocess.Popen(['/bin/sh', '-c', 'exit 0'])
child.wait(timeout=5)
reading = read_ps(child.pid, executable='/bin/ps')
assert reading['state'] == 'dead' and reading['rows'] == [], reading
assert exited(child.pid, executable='/bin/ps')
`);
});

test('an unrelated job in its own group on a foreign terminal that exits between ps and getsid does not hold an empty owned teardown', { skip: NO_PTY }, t => {
  probe(t, `
ended_session()
control = registry.with_name('control')
control.mkdir()
# A foreign terminal session (not in the registry) whose shell starts each job in its own process group.
leader_code = '''import os, pathlib, sys, time
control, n = pathlib.Path(sys.argv[1]), 0
while True:
    if (control / f'spawn-{n}').exists():
        job = os.fork()
        if job == 0:
            os.setpgid(0, 0)
            os.execv('/bin/sleep', ['/bin/sleep', '60'])
        (control / f'job-{n}.new').write_text(str(job))
        (control / f'job-{n}.new').replace(control / f'job-{n}')
        n += 1
    try: os.waitpid(-1, os.WNOHANG)
    except ChildProcessError: pass
    time.sleep(0.005)
'''
foreign, foreign_fd = pty.fork()
if foreign == 0:
    os.execv(sys.executable, [sys.executable, '-c', leader_code, str(control)])
sentinel = subprocess.Popen(['/bin/sleep', '60'])
job, scans = None, 0
original_snapshot = owner.snapshot
def snapshot_with_job(**options):
    global job, scans
    (control / f'spawn-{scans}').touch()
    wait_for(lambda: (control / f'job-{scans}').exists(), 'the foreign terminal to start a job')
    job = int((control / f'job-{scans}').read_text())
    terminal = column(foreign, 'tty')
    assert terminal.strip('?') and column(job, 'tty') == terminal, 'the job shares the foreign terminal'
    assert 's' not in column(job, 'stat') and int(column(job, 'pgid')) == job, 'the job leads its own group, not a session'
    rows, query_pid = original_snapshot(**options)
    scans += 1
    by_pid = {int(row.split()[0]): row for row in rows.splitlines()}
    return '\\n'.join(by_pid[p] for p in [job, foreign, sentinel.pid]), query_pid
def getsid_after_exit(pid):
    if job is not None and pid == job:
        os.kill(job, signal.SIGKILL)
        raise ProcessLookupError('controlled unrelated exit after enumeration')
    return real_getsid(pid)
owner.snapshot = snapshot_with_job
owner.os.getsid = getsid_after_exit
owner.time.monotonic = lambda: scans
try:
    owner.end_sessions(registry)
    assert scans == 1, f'a live foreign shell proves its terminal unrelated, yet teardown scanned {scans} times'
    assert sentinel.poll() is None, 'cleanup killed an unrelated sentinel'
    os.kill(foreign, 0)   # the foreign session was not ended either
finally:
    owner.os.getsid = real_getsid
    try: os.killpg(real_getsid(foreign), signal.SIGKILL)
    except ProcessLookupError: pass
    os.waitpid(foreign, 0)
    os.close(foreign_fd)
    sentinel.kill()
    sentinel.wait(timeout=5)
`);
});

test('an owned process that forks a writer into a new group and exits during the scan still has the writer found and reaped', { skip: NO_PTY }, t => {
  probe(t, `
release, middle, ready, writer = (registry.with_name(n) for n in ('release', 'middle', 'ready', 'writer'))
# Reap orphans ourselves on Linux, so an ended writer cannot linger as a zombie.
if sys.platform == 'linux':
    import ctypes
    assert ctypes.CDLL(None, use_errno=True).prctl(36, 1, 0, 0, 0) == 0
middle_code = '''import os, pathlib, signal, sys, time
release, ready, writer = map(pathlib.Path, sys.argv[1:])
signal.signal(signal.SIGHUP, signal.SIG_IGN)
ready.touch()
while not release.exists(): time.sleep(0.005)
if os.fork() == 0:
    os.setpgid(0, 0)
    writer.with_suffix('.new').write_text(str(os.getpid()))
    writer.with_suffix('.new').replace(writer)
    while True: time.sleep(0.05)
os._exit(0)
'''
leader, fd = owner.fork()
if leader == 0:
    # The PTY session's leader starts a process in its own group, not a session leader, then exits.
    child = os.fork()
    if child == 0:
        os.setpgid(0, 0)
        # Off the terminal's descriptors, so its revocation when the leader exits cannot stop Python starting.
        devnull = os.open(os.devnull, os.O_RDWR)
        for stdio in (0, 1, 2): os.dup2(devnull, stdio)
        os.execv(sys.executable, [sys.executable, '-c', middle_code, str(release), str(ready), str(writer)])
    publish(middle, str(child))
    while not ready.exists(): time.sleep(0.005)
    os._exit(0)
os.waitpid(leader, 0)
wait_for(middle.exists, 'the owned middle process')
mid = int(middle.read_text())
assert real_getsid(mid) == leader and 's' not in column(mid, 'stat')
sentinel = subprocess.Popen(['/bin/sleep', '60'])
w, scans = None, 0
original_snapshot = owner.snapshot
def reap():
    if sys.platform == 'linux':
        for pid in (mid, w):
            if pid is None: continue
            try: os.waitpid(pid, os.WNOHANG)
            except ChildProcessError: pass
def snapshot_after_handoff(**options):
    global scans
    reap()
    rows, query_pid = original_snapshot(**options)
    scans += 1
    wanted = {mid, sentinel.pid, w}
    return '\\n'.join(row for row in rows.splitlines() if int(row.split()[0]) in wanted), query_pid
def getsid_after_handoff(pid):
    global w
    if pid == mid and w is None:
        # The owned process forks its writer into a new group and exits before its session is read.
        release.touch()
        wait_for(writer.exists, 'the owned writer')
        w = int(writer.read_text())
        assert real_getsid(w) == leader and os.getpgid(w) == w
        raise ProcessLookupError('controlled owned exit after enumeration')
    return real_getsid(pid)
owner.snapshot = snapshot_after_handoff
owner.os.getsid = getsid_after_handoff
owner.time.monotonic = lambda: scans
try:
    owner.end_sessions(registry)
    assert w is not None and scans > 1, 'the vanished owned process must force a rescan'
    reap()
    wait_for(lambda: exited(w, executable='/bin/ps'), 'the writer to end')
    assert sentinel.poll() is None, 'cleanup killed an unrelated sentinel'
finally:
    owner.os.getsid = real_getsid
    for pid in (w, mid):
        if pid is None: continue
        try: os.kill(pid, signal.SIGKILL)
        except ProcessLookupError: pass
    reap()
    os.close(fd)
    sentinel.kill()
    sentinel.wait(timeout=5)
`);
});

test('a missing registry ends nothing and reads no process table', { skip: NO_PTY }, t => {
  probe(t, `
def unread():
    raise AssertionError('a fixture that started no PTY has no process table to read')
owner.snapshot = unread
owner.end_sessions(registry)
assert not registry.exists()
`);
  const cli = spawnExited('python3', [join(HELPERS, 'open_view_processes.py'), join(tmpdir(), 'open-view-processes-none', 'sessions')], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
});

test('a failed process query refuses to report the owned sessions gone', { skip: NO_PTY }, t => {
  probe(t, `
ended_session()
def failed(**options):
    raise subprocess.CalledProcessError(7, ['/bin/ps'], stderr='controlled process table failure')
owner.snapshot = failed
try: owner.end_sessions(registry)
except subprocess.CalledProcessError: pass
else: raise AssertionError('teardown reported absence without reading the process table')
`);
});

test('teardown ends a live owned PTY session and leaves an unrelated sentinel, so scratch can be deleted', { skip: NO_PTY }, t => {
  const { base } = probe(t, `
sentinel = subprocess.Popen(['/bin/sleep', '60'])
pid, fd = owner.fork()
if pid == 0:
    os.execv('/bin/sleep', ['/bin/sleep', '60'])
wait_for(lambda: registry.exists() and registry.read_text() == f'{pid}\\n', 'the owned session record')
try:
    cli = subprocess.Popen([sys.executable, os.path.join(sys.argv[1], 'open_view_processes.py'), str(registry)], stderr=subprocess.PIPE, text=True)
    # Reap the owned child as a fixture's driver would: Linux reports an unreaped zombie's session to getsid.
    status = None
    while status is None and cli.poll() is None:
        done, raw = os.waitpid(pid, os.WNOHANG)
        status = raw if done else None
        time.sleep(0.005)
    _, stderr = cli.communicate(timeout=10)
    assert cli.returncode == 0, stderr
    if status is None: _, status = os.waitpid(pid, 0)
    assert os.WIFSIGNALED(status) and os.WTERMSIG(status) == signal.SIGKILL, status
    assert sentinel.poll() is None, 'cleanup killed an unrelated sentinel'
finally:
    os.close(fd)
    sentinel.kill()
    sentinel.wait(timeout=5)
`);
  assert.equal(existsSync(base), true, 'scratch remains for the fixture to delete after a successful proof');
});
