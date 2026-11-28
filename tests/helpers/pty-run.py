#!/usr/bin/env python3
# pty-run.py <marker> <reply> <command...>: run a command on a pseudo-terminal of its own, as the shell under the Ops
# menu has one, and answer it from the test. Once the command's output holds <marker>, <reply> is typed on the
# terminal; both are written with escapes (\x1b, \r, \n). All the output, with the terminal's echo, goes to stdout,
# and the exit status is the command's (124 when it still runs after $OPS_PTY_TIMEOUT seconds, default 60).
# OPEN_VIEW_SESSIONS records the session for caller teardown even if this driver is killed. The zsh
# prompt tests use it: a real vared reads a terminal, and a test must never read the operator's.
# OPS_PTY_WAIT_NONCANONICAL=1 also waits for ICANON to clear (read -k/ZLE), within the same deadline.
# Leave it unset for canonical line prompts. OPS_PTY_TRACE=1 records the one input's size and terminal mode.
import os
from open_view_processes import fork
import select
import signal
import sys
import termios
import time


def escaped(s):
    return s.encode('utf-8').decode('unicode_escape').encode('latin-1')


marker, reply, cmd = escaped(sys.argv[1]), escaped(sys.argv[2]), sys.argv[3:]
timeout = float(os.environ.get('OPS_PTY_TIMEOUT', '60'))
wait_noncanonical = os.environ.get('OPS_PTY_WAIT_NONCANONICAL') == '1'
trace = os.environ.get('OPS_PTY_TRACE') == '1'
pid, fd = fork()
if pid == 0:
    os.execvp(cmd[0], cmd)


def read_chunk():
    try:
        return os.read(fd, 65536)
    except OSError:  # EIO: the terminal's last process has closed it
        return b''


out, fed, status, deadline = b'', False, None, time.monotonic() + timeout
canonical = None
while time.monotonic() < deadline:
    # A printed prompt can precede read -k's terminal setup. Canonical processing
    # can consume Ctrl-D, so poll the real mode even when no further output arrives.
    if not fed and marker in out:
        if wait_noncanonical or trace:
            try:
                canonical = bool(termios.tcgetattr(fd)[3] & termios.ICANON)
            except termios.error:  # an exited slave may no longer expose its mode
                canonical = None
        if not wait_noncanonical or canonical is False:
            written = os.write(fd, reply)
            fed = True
            if trace:
                mode = int(canonical) if canonical is not None else 'unknown'
                print(f'pty-run: input bytes={written} canonical={mode}', file=sys.stderr, flush=True)
    ready, _, _ = select.select([fd], [], [], 0.2)
    if ready:
        chunk = read_chunk()
        if chunk:
            out += chunk
            continue
        time.sleep(0.05)
    done, st = os.waitpid(pid, os.WNOHANG)
    if done == pid:
        status = st
        while select.select([fd], [], [], 0.2)[0]:  # whatever the terminal still holds
            chunk = read_chunk()
            if not chunk:
                break
            out += chunk
        break
if status is None:
    waiting = 'child exit' if fed else ('noncanonical terminal' if marker in out else 'output marker')
    mode = int(canonical) if canonical is not None else 'unknown'
    print(f'PTY deadline exceeded after {timeout:g}s; waiting for {waiting}; '
          f'marker_seen={int(marker in out)} input_sent={int(fed)} canonical={mode}', file=sys.stderr, flush=True)
    # macOS can leave a killed session exiting until its unread PTY echo is
    # drained. Kill the group, then keep reading while polling a bounded reap.
    teardown, drained, kill_error = time.monotonic() + 1, False, None
    try:
        os.killpg(pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError) as error:
        # An exiting group can report EPERM; only accept it if reaping succeeds.
        kill_error = error
    while status is None and time.monotonic() < teardown:
        if not drained and select.select([fd], [], [], 0.05)[0]:
            chunk = read_chunk()
            drained = not chunk
            out += chunk
        elif drained:
            time.sleep(0.01)
        done, st = os.waitpid(pid, os.WNOHANG)
        if done == pid:
            status = st
    if status is None:
        raise AssertionError('PTY deadline exceeded; child did not exit after SIGKILL within teardown deadline') from kill_error
    code = 124
elif os.WIFEXITED(status):
    code = os.WEXITSTATUS(status)
else:
    code = 128 + os.WTERMSIG(status)
os.close(fd)
sys.stdout.buffer.write(out)
sys.stdout.flush()
sys.exit(code)
