#!/usr/bin/env python3
"""Drive the real BACKLOG viewer; one o, one Escape, ten seconds for each phase.

The phases are readiness (until o is sent), opening (until the view has the
file and Escape is sent) and escape (until the view returns and the child
exits). Each has its own deadline, so slow progress across all three cannot
spend one shared clock, a stall still fails within its phase, and the whole run
is bounded by three deadlines and one second of teardown (T-MVOB8MOJ54IP).
BACKLOG_PTY_DEADLINE (seconds) shortens each phase's deadline for failure-mode tests.
BACKLOG_PTY_OUTPUT_FIRST collects a fragmented return marker before input decisions.
BACKLOG_PTY_ECHO_UNREAD collects the fixture's Opened line before sending o.
"""
import json
import os
from open_view_processes import fork
import select
import signal
import struct
import sys
import termios
import time
import fcntl


pid, fd = fork()
if pid == 0:
    os.execvp('zsh', ['zsh', '-f', '-c', sys.argv[1]])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 30, 120, 0, 0))
budget = float(os.environ.get('BACKLOG_PTY_DEADLINE') or 10)
start = phase_start = time.monotonic()
phase, deadline = 'readiness', start + budget
output = b''
sent = opened = escaped = False
status = None
events = []
last_flags = None
ordered = os.environ.get('BACKLOG_PTY_ORDERED')
output_first = os.environ.get('BACKLOG_PTY_OUTPUT_FIRST')
echo_unread = os.environ.get('BACKLOG_PTY_ECHO_UNREAD')
released = False
eof = False


def trace(event, flags):
    events.append({'event': event, 'seconds': round(time.monotonic() - start, 4),
                   'canonical': bool(flags & termios.ICANON), 'echo': bool(flags & termios.ECHO)})


def begin(name):
    global phase, phase_start, deadline
    phase, phase_start = name, time.monotonic()
    deadline = phase_start + budget


try:
    while time.monotonic() < deadline:
        flags = termios.tcgetattr(fd)[3]
        if flags != last_flags:
            trace('termios', flags)
            last_flags = flags
        # The producer has already started before fzf. Let it finish only after
        # fzf owns raw mode, forcing the saved-termios restoration race.
        if ordered and not released and not flags & (termios.ICANON | termios.ECHO):
            with open(os.path.join(ordered, 'producer-release'), 'w'):
                pass
            released = True
            trace('producer-released', flags)
        if select.select([fd], [], [], 0.05)[0]:
            try:
                chunk = os.read(fd, 1 if output_first else 65536)
            except OSError:
                chunk = b''
            eof = not chunk
            output += chunk
        # Fixture-only ordering: shell writes can reach the master in separate
        # reads even after STOP/CONT. Collect the whole return line before the
        # ordinary refusal/input logic, with byte reads forcing fragmentation.
        if output_first and b'STILL_OPEN\r\n' not in output:
            assert not eof, 'output-first fixture ended before its return marker'
            continue
        assert escaped or b'STILL_OPEN' not in output, 'view returned before Escape'
        # Collect the fixture output before sending o: publication order does
        # not guarantee read boundaries. Sending and refusing in one iteration
        # leaves the canonical-mode echo unread until the SIGKILL teardown.
        if echo_unread and b'Opened fixture\r\n' not in output:
            assert not eof, 'echo-unread fixture ended before its Opened line'
            continue
        if not sent and b'o open file' in output:
            if ordered:
                if not os.path.exists(os.path.join(ordered, 'producer-exited')):
                    continue
                with open(os.path.join(ordered, 'producer-exited')) as result:
                    assert result.read().strip() == '0', 'controlled producer failed'
                flags = termios.tcgetattr(fd)[3]
                trace('producer-exited', flags)
                assert not flags & (termios.ICANON | termios.ECHO), 'producer restored canonical/echo mode beneath fzf'
            os.write(fd, b'o')
            sent = True
            trace('send-o', flags)
            begin('opening')
        if sent and not opened and b'Opened ' in output and os.path.exists(os.environ['OPENED']):
            flags = termios.tcgetattr(fd)[3]
            assert not flags & (termios.ICANON | termios.ECHO), 'view left raw mode before Escape'
            done, child_status = os.waitpid(pid, os.WNOHANG)
            if done:
                status = child_status
            assert not done, 'view exited on o'
            opened = True
            trace('opened-and-viewer', termios.tcgetattr(fd)[3])
            os.write(fd, b'\x1b')
            escaped = True
            trace('send-escape', termios.tcgetattr(fd)[3])
            begin('escape')
        if status is None:
            done, child_status = os.waitpid(pid, os.WNOHANG)
            if done:
                status = child_status
        # Reaping and draining are separate: exit can precede our final PTY read.
        if status is not None and eof:
            break
    assert opened and escaped and b'STILL_OPEN' in output, f'PTY deadline or incomplete viewer/escape sequence in the {phase} phase'
    assert status is not None, 'child did not exit within the PTY deadline'
    assert os.waitstatus_to_exitcode(status) == 0, f'child exit: {os.waitstatus_to_exitcode(status)}'
    trace('escape-complete', termios.tcgetattr(fd)[3])
    print('VIEW_REMAINED_OPEN')
    print(json.dumps(events))
except BaseException:
    now = time.monotonic()
    print(json.dumps({'sent': sent, 'opened': opened, 'escaped': escaped, 'phase': phase,
                      'elapsed': round(now - start, 4), 'phase_elapsed': round(now - phase_start, 4),
                      'last_progress': events[-1] if events else None,
                      'events': events, 'output': output.decode('utf-8', 'replace')}), file=sys.stderr)
    raise
finally:
    # Keep reading while reaping. On macOS a session killed while a child is
    # mid-exec stays exiting until the master drains its unread output (such as
    # the echo of o), so a blocking waitpid that never reads waits forever.
    # Teardown ends at the phase's deadline, or one second after it if it ran out there.
    if status is None:
        done, child_status = os.waitpid(pid, os.WNOHANG)
        if not done:
            teardown = max(deadline, time.monotonic() + 1)
            drained = False
            kill_error = None
            try:
                os.killpg(pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError) as error:
                # macOS returns EPERM for an exiting session's group. Accept that
                # race only if the child can actually be reaped before teardown ends.
                kill_error = error
            while not done and time.monotonic() < teardown:
                if not drained and select.select([fd], [], [], 0.05)[0]:
                    try:
                        drained = not os.read(fd, 65536)
                    except OSError:
                        drained = True
                elif drained:
                    time.sleep(0.01)
                done, child_status = os.waitpid(pid, os.WNOHANG)
            if not done:
                if kill_error:
                    raise kill_error
                raise AssertionError('child did not exit after SIGKILL within the PTY deadline')
        print(json.dumps({'event': 'pty-cleanup', 'pid': pid, 'reaped': True,
                          'seconds': round(time.monotonic() - start, 4)}), file=sys.stderr)
    os.close(fd)
