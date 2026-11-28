#!/usr/bin/env python3
"""Drive help and its callers on an isolated terminal; each key waits for fresh output or a snapshot.

The PTY session is recorded in OPEN_VIEW_SESSIONS (open_view_processes.py) when that is set, so its owner outlives
this driver and ends what fzf starts in other process groups (BF-MVRMUA5IV34F). Each listed key, then shell exit,
gets its own 25 s wait; only sending a key renews it, never incidental output. Thus the run is bounded by
(len(keys) + 1) waits plus 2 s of teardown. spec['timeout'] (seconds) shortens each wait for failure-mode tests.
"""
import fcntl
import json
import os
from open_view_processes import fork
import select
import signal
import struct
import sys
import termios
import time

spec = json.loads(sys.argv[1])
pid, fd = fork()
if pid == 0:
    os.execvp('zsh', ['zsh', '-f', '-c', spec['script']])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 32, 140, 0, 0))
output, cursor, sent, status = b'', 0, 0, None
budget = spec.get('timeout') or 25
started = step_started = time.monotonic()
deadline = step_started + budget
events = []


def timing():
    now = time.monotonic()
    return {'step_index': sent, 'elapsed': round(now - started, 4),
            'step_elapsed': round(now - step_started, 4)}


try:
    while time.monotonic() < deadline:
        if select.select([fd], [], [], 0.02)[0]:
            try:
                chunk = os.read(fd, 65536)
            except OSError:
                chunk = b''
            output += chunk
        if sent < len(spec['keys']):
            key = spec['keys'][sent]
            ready = False
            if 'after' in key:
                found = output.find(key['after'].encode(), cursor)
                if found >= 0:
                    cursor = found + len(key['after'].encode())
                    ready = True
            else:
                try:
                    with open(spec['log']) as stream:
                        ready = len(stream.readlines()) >= key['snapshots']
                except FileNotFoundError:
                    pass
            if ready:
                assert not termios.tcgetattr(fd)[3] & (termios.ICANON | termios.ECHO), 'picker lost raw input'
                os.write(fd, key['send'].encode())
                events.append({'event': 'send-key', **timing(), 'key': key})
                sent += 1
                step_started = time.monotonic()
                deadline = step_started + budget
        done, result = os.waitpid(pid, os.WNOHANG)
        if done:
            status = result
            break
    assert sent == len(spec['keys']), 'PTY deadline or missing key ' + repr(spec['keys'][sent:])
    assert status is not None, 'PTY deadline exceeded'
    assert os.waitstatus_to_exitcode(status) == 0, 'shell failed'
    assert termios.tcgetattr(fd)[3] & termios.ICANON, 'terminal was not restored'
except BaseException:
    sys.stderr.write(output.decode('utf-8', 'replace') + '\n')
    print(json.dumps({'event': 'pty-failure', **timing(),
                      'expected': spec['keys'][sent] if sent < len(spec['keys']) else 'shell exit',
                      'last_progress': events[-1] if events else None, 'events': events}), file=sys.stderr)
    raise
finally:
    try:
        if status is None:
            try:
                os.killpg(pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                # An exiting group can disappear (or return EPERM on macOS); require a successful reap below.
                pass
            end = time.monotonic() + 2
            while time.monotonic() < end:
                if select.select([fd], [], [], 0.02)[0]:
                    try:
                        os.read(fd, 65536)
                    except OSError:
                        pass
                done, result = os.waitpid(pid, os.WNOHANG)
                if done:
                    status = result
                    break
            assert status is not None, 'PTY child did not exit after SIGKILL within teardown deadline'
        print(json.dumps({'event': 'pty-cleanup', 'pid': pid, 'reaped': True}), file=sys.stderr)
    finally:
        os.close(fd)
print(output.decode('utf-8', 'replace'))
print(json.dumps({'event': 'pty-complete', **timing(), 'events': events}))
