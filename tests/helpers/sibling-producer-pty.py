#!/usr/bin/env python3
"""Order producer startup, fzf raw mode and producer exit, then type fixture keys."""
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

config = json.loads(sys.argv[1])
pid, fd = fork()
if pid == 0:
    os.execvp('zsh', ['zsh', '-f', '-c', config['script']])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 30, 120, 0, 0))
before = termios.tcgetattr(fd)
started_at = time.monotonic()
startup_hold = config.get('startupHold')
hold_complete = not startup_hold
# The deliberate fixture hold is bounded separately from producer/raw readiness.
# Missing markers still fail; the only extension is the one-time phase transition.
deadline = started_at + 10 + (startup_hold['delayMs'] / 1000 if startup_hold else 0)
output, events = b'', []
publications = config.get('publications', [])
published = []
expected_error = config.get('expectedError')
awaiting_error = False
released = exited = False
sent = 0
eof_released = False
status = None
directory = config['directory']


def raw_flags():
    return not termios.tcgetattr(fd)[3] & (termios.ICANON | termios.ECHO)


try:
    eof = False
    while time.monotonic() < deadline:
        if not hold_complete and os.path.exists(startup_hold['file']):
            hold_complete = True
            deadline = time.monotonic() + 10
        if hold_complete and not released and raw_flags():
            assert os.path.exists(os.path.join(directory, 'started')), 'fzf started before the producer'
            with open(os.path.join(directory, 'release'), 'w'):
                pass
            released = True
            events.append('producer-started-before-raw')
            if publications:
                # Startup is complete only when the producer and raw terminal
                # are both ready. Give the first row its own bounded phase;
                # this one-time transition cannot be renewed by redraws.
                deadline = time.monotonic() + 10
        if select.select([fd], [], [], 0.02)[0]:
            try:
                chunk = os.read(fd, 65536)
            except OSError:
                chunk = b''
            eof = not chunk
            output += chunk
        if not awaiting_error and len(published) < len(publications):
            marker = publications[len(published)]
            if marker.encode() in output:
                # Only the next expected visible publication advances the budget.
                # Spinner redraws, trace files and repeated rows cannot extend it.
                now = time.monotonic()
                published.append({'marker': marker, 'at': round((now - started_at) * 1000)})
                deadline = now + 10
        if expected_error:
            if not awaiting_error and os.path.exists(expected_error['afterFile']):
                # Only an opted-in negative enters this terminal error phase.
                # Its producer's own bounded wait starts at reload readiness,
                # which can be late in the preceding publication phase.
                awaiting_error = True
                deadline = time.monotonic() + 10
                events.append('awaiting-expected-error')
            if awaiting_error:
                try:
                    with open(expected_error['file']) as error_file:
                        message = error_file.read()
                except FileNotFoundError:
                    message = ''
                if message:
                    events.append('expected-error-observed')
                    raise AssertionError(message)
        if released and not exited and os.path.exists(os.path.join(directory, 'exited')):
            with open(os.path.join(directory, 'exited')) as result:
                assert int(result.read()) == config['producerExit'], 'unexpected producer exit'
            assert raw_flags(), 'producer restored canonical/echo mode beneath fzf'
            exited = True
            events.append('producer-exited-after-raw')
        assert sent == len(config['keys']) or b'PICKER_RETURNED' not in output, 'picker returned before input'
        if exited and sent < len(config['keys']):
            key = config['keys'][sent]
            if key['after'].encode() in output and (not key.get('afterFile') or os.path.exists(key['afterFile'])):
                assert raw_flags(), 'picker left raw mode before input'
                if key.get('ready') and config.get('initialEofBarrier') and not eof_released:
                    # Release EOF only after observing the row, then wait for load readiness.
                    os.write(fd, b'\x07')
                    eof_released = True
                    events.append('initial-row-before-eof')
                if not key.get('ready') or key['ready'].encode() in output:
                    if key.get('ready'):
                        events.append('action-ready-' + str(sent))
                    # Fault injection: hold the driver after observing the pending reload.
                    time.sleep(key.get('delayMs', 0) / 1000)
                    os.write(fd, key['send'].encode())
                    if key.get('sentFile'):
                        with open(key['sentFile'], 'w'):
                            pass
                    if config.get('initialEofBarrier') and not eof_released:
                        # Negative control: fzf consumes the action before releasing EOF.
                        os.write(fd, b'\x07')
                        eof_released = True
                        events.append('input-before-eof')
                    events.append('input-' + str(sent))
                    sent += 1
        if status is None:
            done, child_status = os.waitpid(pid, os.WNOHANG)
            if done:
                status = child_status
        if status is not None and eof:
            break
    if expected_error:
        raise AssertionError('PTY deadline awaiting expected error file ' + repr(expected_error['file']) +
                             ' after ' + repr(expected_error['afterFile']))
    assert hold_complete, 'PTY deadline awaiting fixture startup hold marker; no publication observed'
    if publications and not published:
        assert released, 'PTY deadline awaiting producer/raw readiness before first publication'
        raise AssertionError('PTY deadline awaiting first publication ' + repr(publications[0]) +
                             ' after producer/raw readiness; no publication observed')
    assert released and exited, 'producer/raw/exit ordering incomplete'
    if sent < len(config['keys']) and config['keys'][sent].get('ready'):
        key = config['keys'][sent]
        assert key['ready'].encode() in output, (
            'PTY deadline awaiting action readiness ' + repr(key['ready']) + ' after ' + repr(key['after']))
    assert sent == len(config['keys']), (
        'PTY deadline before all keys were sent; awaiting ' + repr(config['keys'][sent]['after']) +
        ('; next publication ' + repr(publications[len(published)]) +
         ', last observed ' + repr(published[-1]['marker'] if published else None)
         if len(published) < len(publications) else ''))
    assert b'PICKER_RETURNED' in output, 'picker did not return after input'
    assert status is not None, 'child did not exit within the PTY deadline'
    assert os.waitstatus_to_exitcode(status) == 0, 'picker shell failed'
    assert not raw_flags(), 'picker did not restore terminal modes on return'
    after = termios.tcgetattr(fd)
    # PENDIN records pending input reprocessing on macOS, not a terminal mode.
    for attrs in (before, after):
        attrs[3] &= ~getattr(termios, 'PENDIN', 0)
    assert after == before, 'picker changed terminal attributes on return'
    events.append('terminal-restored')
    print(json.dumps({'events': events, 'publications': published, 'output': output.decode('utf-8', 'replace')}))
except BaseException:
    print(json.dumps({'events': events, 'publications': published, 'output': output.decode('utf-8', 'replace')}), file=sys.stderr)
    raise
finally:
    if status is None:
        done, child_status = os.waitpid(pid, os.WNOHANG)
        if not done:
            teardown = max(deadline, time.monotonic() + 1)
            try:
                os.killpg(pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass  # Bounded reaping must still succeed if an exiting macOS group refuses.
            drained = False
            while not done and time.monotonic() < teardown:
                if not drained and select.select([fd], [], [], 0.02)[0]:
                    try:
                        drained = not os.read(fd, 65536)
                    except OSError:
                        drained = True
                elif drained:
                    time.sleep(0.01)
                done, child_status = os.waitpid(pid, os.WNOHANG)
            assert done, 'child did not exit after SIGKILL within the PTY deadline'
    os.close(fd)
