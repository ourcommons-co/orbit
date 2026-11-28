"""A disposable check tree; its outer reaper also cleans up the red regression."""
import ctypes
import json
import os
import signal
import subprocess
import sys
import time
from ps_probe import read_ps  # Shared LC_ALL=C, alive/dead/unknown reading.


def census(pid):
    reading = read_ps(pid, fields=('pid', 'ppid', 'pgid', 'stat'), executable='/bin/ps')
    if reading['state'] == 'dead':
        return None
    if reading['state'] == 'unknown':
        raise RuntimeError(f"process census is unknown: {reading['detail']}")
    row = reading['rows'][0]
    return dict(pid=int(row['pid']), parent=int(row['ppid']), group=int(row['pgid']), state=row['stat'])


mode, registry = sys.argv[1:3]
if mode == 'worker':
    # This is written by the detached process itself, after setsid has completed.
    with open(registry, 'w') as record:
        json.dump({**census(os.getpid()), 'root': int(sys.argv[3])}, record)
    time.sleep(60)
elif mode in ('check', 'tree', 'complete'):
    root = sys.argv[3] if len(sys.argv) > 3 else str(os.getpid())
    child = subprocess.Popen([sys.executable, __file__, 'check' if mode == 'tree' else 'worker', registry, root],
                             start_new_session=mode != 'complete', stdin=subprocess.DEVNULL,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if mode == 'complete':
        # The driver releases completion only after the worker reports ready.
        # Leave the worker alive in the shell's group for the outer reaper.
        deadline = time.monotonic() + 10
        while not os.path.exists(registry + '.complete'):
            assert time.monotonic() < deadline, 'completion was not released'
            time.sleep(0.01)
        sys.exit(0)
    try:
        child.wait()
    finally:
        child.kill()
        child.wait()
elif mode == 'sentinel':
    time.sleep(60)
elif mode == 'supervise':
    # In Linux containers PID 1 need not reap. Adopt the killed check's orphans
    # here, outside execCheck's tree, so even the red run leaves no zombies.
    if sys.platform == 'linux':
        assert ctypes.CDLL(None, use_errno=True).prctl(36, 1, 0, 0, 0) == 0
    sentinel = subprocess.Popen([sys.executable, __file__, 'sentinel', registry], start_new_session=True)
    driver = subprocess.Popen(sys.argv[3:], env={**os.environ, 'ACCEPTANCE_SENTINEL_PID': str(sentinel.pid)})  # env-allow: the supervisor forwards the environment the test built for it
    try:
        code = driver.wait(timeout=20)
        assert sentinel.poll() is None, 'unrelated sentinel did not survive'
    finally:
        if driver.poll() is None:
            driver.kill()
        driver.wait()
        try:
            owned = []
            if os.path.exists(registry):
                with open(registry) as record:
                    ready = json.load(record)
                # Kill waiting parents first so killing a worker cannot make a
                # parent exit while we are checking that parent's identity.
                owned = list(dict.fromkeys([ready['root'], ready['parent'], ready['pid']]))
            for pid in owned:
                identity_deadline = time.monotonic() + 5
                while True:
                    current = census(pid)
                    if not current or current['state'].startswith('Z'):
                        break
                    # Verify the unique fixture argv, never broadcast to a PGID.
                    reading = read_ps(pid, fields=('stat', 'args'), executable='/bin/ps')
                    if reading['state'] == 'dead':
                        break
                    if reading['state'] == 'unknown':
                        raise RuntimeError(f"process identity is unknown: {reading['detail']}")
                    state, command = reading['rows'][0]['stat'], reading['rows'][0]['args']
                    if state.startswith('Z'):
                        break  # It exited between the census and identity probe.
                    if registry not in command or __file__ not in command:
                        # Even one ps call can see live state then exiting argv
                        # such as '(Python)'. Never signal that ambiguous row.
                        assert time.monotonic() < identity_deadline, command
                        time.sleep(0.01)
                        continue
                    try:
                        os.kill(pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    break
            deadline = time.monotonic() + 5
            while any(census(pid) for pid in owned):
                if sys.platform == 'linux':
                    try:
                        while os.waitpid(-1, os.WNOHANG)[0]:
                            pass
                    except ChildProcessError:
                        pass
                assert time.monotonic() < deadline, 'fixture processes were not reaped'
                time.sleep(0.01)
        finally:
            sentinel.kill()
            sentinel.wait()
        with open(registry + '.reaped', 'w') as record:
            json.dump(owned, record)
    sys.exit(code)
