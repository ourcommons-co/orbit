#!/usr/bin/env python3
"""Trace real PROGRAMS rows, changed fingerprints and publication in a bounded PTY."""
import fcntl
import json
import os
from open_view_processes import fork
import re
import select
import signal
import struct
import sys
import termios
import time

config = json.loads(sys.argv[1])
pid, fd = fork('PROGRAM_PTY_SESSIONS')
if pid == 0:
    os.execvp('zsh', ['zsh', '-f', '-c', config['script']])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 30, 160, 0, 0))
before = termios.tcgetattr(fd)
started = time.monotonic()
deadline = started + 60
output = ''
events = []
status = None
churn = False
last_churn = 0
observed_generations = {}
acknowledged = set()


def trace():
    try:
        with open(config['trace']) as file:
            return [json.loads(line) for line in file if line.endswith('\n')]
    except FileNotFoundError:
        return []


def pump():
    global output, last_churn
    now = time.monotonic()
    if churn and now - last_churn >= 0.2:
        with open(config['log'], 'a') as file:
            file.write(json.dumps({'event': 'fixture-churn', 'ts': '2026-01-01T00:00:00Z', 'tick': now}) + '\n')
        last_churn = now
    if select.select([fd], [], [], 0.02)[0]:
        try:
            output += os.read(fd, 65536).decode('utf-8', 'replace')
        except OSError as error:
            if error.errno != 5:
                raise
    if config.get('acknowledgement') and config['scenario'] not in ('escape', 'tracked-escape'):
        for row in trace():
            if row['event'] != 'started' or not row['generation']:
                continue
            generation = row['generation']
            observed = observed_generations.setdefault(generation, time.monotonic())
            # Retain >=3600 ms as a minimum stress duration. Only the driver's
            # acknowledgement releases rows, even if it runs two seconds late.
            minimum = 3.6 + (config['driverDelayMs'] / 1000 if generation == 1 else 0)
            if generation not in acknowledged and time.monotonic() - observed >= minimum:
                if generation == 1 and config['scenario'] == 'manual':
                    key(b'\x12')
                    log('pending-key', generation)
                    events.append('ctrl-r while pending')
                acknowledge(generation)
    return re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', output)


def wait_for(expected, condition):
    end = min(deadline, time.monotonic() + 10)
    while time.monotonic() < end:
        text = pump()
        failure = next((r for r in trace() if r['event'] == 'acknowledgement-error'), None)
        if failure:
            raise AssertionError(failure['message'])
        if condition(text):
            events.append(expected)
            return
    raise AssertionError('missing generation/transition: ' + expected + '\ntrace: ' +
                         json.dumps(trace()) + '\nrecent terminal: ' + repr(output[-1800:]))


def raw():
    return not termios.tcgetattr(fd)[3] & (termios.ICANON | termios.ECHO)


def key(value):
    assert raw(), 'producer restored terminal modes beneath fzf'
    os.write(fd, value)


def log(event, generation):
    with open(config['trace'], 'a') as file:
        file.write(json.dumps({'event': event, 'generation': generation, 'at': int(time.time() * 1000)}) + '\n')


def acknowledge(generation, cancel=False):
    if not config.get('acknowledgement'):
        return
    acknowledged.add(generation)
    if config['missingAcknowledgement']:
        return
    path = config['acknowledgement'] + '-' + str(generation)
    log('driver-acknowledged', generation)
    with open(path + '.next', 'w') as file:
        file.write('cancel' if cancel else 'publish')
    os.replace(path + '.next', path)


def escape():
    global status, churn
    churn = False
    key(b'\x1b')
    events.append('Escape sent')
    if config['scenario'] in ('escape', 'tracked-escape'):
        acknowledge(1, cancel=True)

    def exited(text):
        global status
        if status is None:
            done, child_status = os.waitpid(pid, os.WNOHANG)
            if done:
                status = child_status
        return status is not None and 'PICKER_RETURNED' in text

    wait_for('Escape returned', exited)
    assert os.waitstatus_to_exitcode(status) == 0
    after = termios.tcgetattr(fd)
    for attrs in (before, after):
        attrs[3] &= ~getattr(termios, 'PENDIN', 0)
    assert after == before, 'Escape did not restore terminal attributes'
    events.append('terminal restored')


try:
    wait_for('INITIAL', lambda text: 'INITIAL' in text)
    if config['scenario'] == 'unchanged':
        wait_for('two unchanged ticks', lambda _: len([r for r in trace() if r['event'] == 'probe']) >= 3)
        assert [r['generation'] for r in trace() if r['event'] == 'started'] == [0]
        assert all(not r['changed'] for r in [r for r in trace() if r['event'] == 'probe'][1:])
    else:
        # No selected row: --track cannot hide cancellation by blocking input.
        if config['scenario'] != 'tracked-escape':
            key(b'REFRESH_')
            wait_for('no matching row', lambda text: 'MATCHES:0' in text)
        churn = True
        if config['scenario'] == 'pending-probe':
            wait_for('probe pending', lambda _: any(r['event'] == 'probe-pending' for r in trace()))
            key(b'\x12')
        wait_for('generation 1 started', lambda _: any(r['event'] == 'started' and r['generation'] == 1 for r in trace()))
        if config['scenario'] in ('escape', 'tracked-escape'):
            pass
        else:
            wait_for('REFRESH_G1', lambda text: 'REFRESH_G1' in text)
            if config['scenario'] != 'pending-probe':
                key(b'\x15G2$')
                if config['scenario'] == 'manual':
                    key(b'\x12')
                    events.append('ctrl-r after publication')
                wait_for('REFRESH_G2', lambda text: 'REFRESH_G2' in text)
    escape()
    print(json.dumps({'events': events, 'trace': trace()}))
except BaseException:
    print(json.dumps({'events': events, 'trace': trace()}), file=sys.stderr)
    raise
finally:
    if status is None:
        # Let fzf tear down its reload/preview groups before killing the shell.
        try:
            os.write(fd, b'\x1b')
        except OSError:
            pass
        end = time.monotonic() + 2
        done = False
        churn = False
        while not done and time.monotonic() < end:
            pump()
            done, status = os.waitpid(pid, os.WNOHANG)
        if not done:
            try:
                os.killpg(pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass
            end = time.monotonic() + 2
            while not done and time.monotonic() < end:
                pump()
                done, status = os.waitpid(pid, os.WNOHANG)
            assert done, 'PTY child did not exit within teardown deadline'
    os.close(fd)
