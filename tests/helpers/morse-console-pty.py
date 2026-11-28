#!/usr/bin/env python3
"""Drive a command on a pseudo-terminal of its own through scripted steps (tests/morse-console.test.mjs).

morse-console-pty.py <steps-json> <command...>: each step is {"wait": text, "send": keys}. The driver waits until the
output written since the previous step holds `wait`, then types `send` (escapes such as \\x1b and \\r are decoded), so a
step never matches a screen drawn before the keys that should have changed it. A step's "touch" names a file made once
its keys are typed, for a command that waits until its input is queued. Each step has its own deadline
(MORSE_PTY_STEP_TIMEOUT seconds, default 15). The window is MORSE_PTY_COLS x MORSE_PTY_ROWS (100 x 40). It prints one
JSON object: {"status", "missed", "output"}: the command's exit status (124 when it outlived the last step's deadline),
the first step whose text never came (or null), and everything the terminal showed. OPEN_VIEW_SESSIONS records the
session for the caller's teardown, as tests/helpers/pty-run.py does.
"""
import fcntl
import json
import os
import select
import signal
import struct
import sys
import termios
import time
from open_view_processes import fork


def decoded(s):
    return s.encode('utf-8').decode('unicode_escape').encode('latin-1')


steps, cmd = json.loads(sys.argv[1]), sys.argv[2:]
step_timeout = float(os.environ.get('MORSE_PTY_STEP_TIMEOUT', '15'))
cols, rows = int(os.environ.get('MORSE_PTY_COLS', '100')), int(os.environ.get('MORSE_PTY_ROWS', '40'))
pid, fd = fork()
if pid == 0:
    if os.environ.get('MORSE_PTY_OPOST') == 'off':
        mode = termios.tcgetattr(0)
        mode[1] = (mode[1] | termios.ONLCR) & ~termios.OPOST
        termios.tcsetattr(0, termios.TCSANOW, mode)
    os.execvp(cmd[0], cmd)
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))


def read_some(wait):
    ready, _, _ = select.select([fd], [], [], wait)
    if not ready:
        return b''
    try:
        return os.read(fd, 65536)
    except OSError:  # EIO: the terminal's last process has closed it
        return None


out, mark, missed, status = b'', 0, None, None
for index, step in enumerate(steps):
    want = step['wait'].encode('utf-8')
    deadline = time.monotonic() + step_timeout
    while want not in out[mark:] and time.monotonic() < deadline:
        chunk = read_some(0.1)
        if chunk is None:
            break
        out += chunk
    if want not in out[mark:]:
        missed = {'step': index, 'wait': step['wait']}
        break
    mark = len(out)
    time.sleep(float(step.get('pause', 0.15)))
    os.write(fd, decoded(step.get('send', '')))
    if 'touch' in step:
        open(step['touch'], 'w').close()

deadline = time.monotonic() + step_timeout
while time.monotonic() < deadline:
    done, code = os.waitpid(pid, os.WNOHANG)
    if done:
        status = os.waitstatus_to_exitcode(code)
        break
    chunk = read_some(0.1)
    if chunk:
        out += chunk
while True:
    chunk = read_some(0.05)
    if not chunk:
        break
    out += chunk
if status is None:
    try:
        os.killpg(os.getpgid(pid), signal.SIGKILL)
    except OSError:
        pass
    status = 124
print(json.dumps({'status': status, 'missed': missed, 'output': out.decode('utf-8', 'replace')}))
