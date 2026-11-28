"""Exercise a refreshing PROGRAMS preview in a real fzf, with a bounded PTY."""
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

pid, fd = fork('PROGRAM_PTY_SESSIONS')
if pid == 0:
    os.execvp('zsh', ['zsh', '-f', '-c', sys.argv[1]])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 26, 120, 0, 0))
# Each expected transition gets ten seconds, without retries or extensions from
# incidental output. A separate cap bounds the complete multi-step scenario.
started = time.monotonic()
deadline = started + 180
wait_seconds = 10
completed = 0
last_progress = None
screen = [[' '] * 120 for _ in range(26)]
row = col = 0
pending = ''
raw_output = ''
last_output_at = time.monotonic()


def read_screen():
    global pending, row, col, raw_output, last_output_at
    if select.select([fd], [], [], 0.05)[0]:
        try: chunk = os.read(fd, 65536).decode('utf-8', 'replace')
        except OSError as error:
            if error.errno != 5: raise
            chunk = ''
        pending += chunk
        raw_output = (raw_output + chunk)[-4000:]
        if chunk: last_output_at = time.monotonic()
    while pending:
        if pending.startswith('\x1b['):
            match = re.match(r'\x1b\[([0-9;?]*)([ -/]*[@-~])', pending)
            if not match:
                break
            raw, op = match.groups()
            nums = [int(n or 0) for n in raw.lstrip('?').split(';')]
            n = nums[0] or 1
            if op in ('H', 'f'):
                row, col = n - 1, (nums[1] or 1) - 1 if len(nums) > 1 else 0
            elif op == 'G': col = n - 1
            elif op == 'A': row -= n
            elif op == 'B': row += n
            elif op == 'C': col += n
            elif op == 'D': col -= n
            elif op == 'J' and nums[0] == 2:
                screen[:] = [[' '] * 120 for _ in range(26)]
            elif op == 'K' and 0 <= row < 26:
                start = 0 if nums[0] in (1, 2) else max(0, col)
                end = min(120, col + 1) if nums[0] == 1 else 120
                screen[row][start:end] = [' '] * (end - start)
            pending = pending[match.end():]
            row, col = max(0, min(25, row)), max(0, min(119, col))
        elif pending[0] == '\x1b':
            if len(pending) < 2: break
            pending = pending[2:]
        else:
            ch, pending = pending[0], pending[1:]
            if ch == '\r': col = 0
            elif ch == '\n':
                if row == 25: screen.pop(0); screen.append([' '] * 120)
                else: row += 1
            elif ch == '\b': col -= 1
            elif ch >= ' ':
                if 0 <= row < 26 and 0 <= col < 120: screen[row][col] = ch
                col += 1
    return '\n'.join(''.join(line) for line in screen)


def wait_for(expected, condition):
    global completed, last_progress
    wait_started = time.monotonic()
    wait_deadline = min(deadline, wait_started + wait_seconds)
    text = ''
    while time.monotonic() < wait_deadline:
        text = read_screen()
        result = condition(text)
        if result is not None:
            completed += 1
            last_progress = {'expected': expected, 'position': result,
                             'elapsed': round(time.monotonic() - started, 3)}
            return result
    prefix = re.escape(expected.get('key', os.environ['SCROLL_SELECTED'])) + ' '
    visible = re.findall(prefix + r'G(\d+)-LINE-(\d+)', text)
    observed = [{'generation': int(g), 'first': min(int(n) for gen, n in visible if gen == g),
                 'last': max(int(n) for gen, n in visible if gen == g)}
                for g in sorted(set(g for g, _ in visible))]
    print(json.dumps({'event': 'wait-timeout', 'expected': expected, 'observed': observed,
                      'elapsed': round(time.monotonic() - started, 3),
                      'wait_elapsed': round(time.monotonic() - wait_started, 3),
                      'completed': completed, 'last_progress': last_progress}), file=sys.stderr)
    raise AssertionError('PTY did not reach expected condition: ' + json.dumps(expected) +
                         '\n' + text + '\nflags: ' + str(termios.tcgetattr(fd)[3]) +
                         '\nraw: ' + repr(raw_output[-1000:]))


def view(generation, first=None, last=None, key=None):
    key = key or os.environ['SCROLL_SELECTED']

    def position(text):
        prefix = re.escape(key) + ' '
        lines = [int(n) for n in re.findall(prefix + r'G' + str(generation) + r'-LINE-(\d+)', text)]
        if lines and (first is None or min(lines) == first) and (last is None or max(lines) == last) and time.monotonic() - last_output_at >= 0.08:
            return min(lines), max(lines)
        return None

    return wait_for({'generation': generation, 'first': first, 'last': last, 'key': key}, position)


def publish(generation, count):
    with open(os.environ['SCROLL_PANE'], 'w') as pane:
        pane.write(''.join(f'G{generation}-LINE-{i:03d}\n' for i in range(count)))


def selected():
    wait_for({'selected': os.environ['SCROLL_SELECTED']},
             lambda text: True if '▶ ' + os.environ['SCROLL_SELECTED'] in text else None)


status = None
escape_sent = False
try:
    view(1, first=0, key='other')
    os.write(fd, b'\x1b[B')
    selected()
    view(1, first=0)
    for first in range(1, 31):
        os.write(fd, b'\x1b[1;2B')
        before = view(1, first=first)
    publish(2, 100)
    with open(os.environ['SCROLL_ROWS'], 'w') as rows:
        key = os.environ['SCROLL_SELECTED']
        rows.write(f'{key}\t{key}\nother\tother\n')
    os.write(fd, b'\x12')
    after = view(2)
    assert after[0] == before[0], f'refresh reset scroll from {before} to {after}'
    selected()
    assert not termios.tcgetattr(fd)[3] & (termios.ICANON | termios.ECHO), 'refresh producer restored canonical/echo mode beneath fzf'
    current = after
    page_rows = before[1] - before[0] + 1
    while current[1] != 99:
        os.write(fd, b'\x1b[6;2~')
        current = view(2, first=min(current[0] + page_rows, 100 - page_rows))
    publish(3, 120)
    os.write(fd, b'\x12')
    view(3, last=119)
    publish(4, 8)
    os.write(fd, b'\x12')
    view(4, first=0, last=7)
    os.write(fd, b'\x1b')
    escape_sent = True

    def exited(_text):
        global status
        done, child_status = os.waitpid(pid, os.WNOHANG)
        if done:
            status = child_status
            assert os.waitstatus_to_exitcode(status) == 0
            return True
        return None

    wait_for({'exit': 'Escape'}, exited)
    print('SCROLL_AND_BOTTOM_SURVIVED')
    print(json.dumps({'completed': completed, 'elapsed': round(time.monotonic() - started, 3)}))
finally:
    try:
        if status is None:
            done, child_status = os.waitpid(pid, os.WNOHANG)
            if not done:
                # fzf owns separate preview process groups. Let it cancel them
                # before killing the PTY shell group, which cannot reach them.
                graceful = time.monotonic() + 2
                if not escape_sent:
                    try: os.write(fd, b'\x1b')
                    except OSError as error:
                        if error.errno != 5: raise
                    escape_sent = True
                while not done and time.monotonic() < graceful:
                    read_screen()
                    done, child_status = os.waitpid(pid, os.WNOHANG)
            if not done:
                teardown = time.monotonic() + 2
                try: os.killpg(pid, signal.SIGKILL)
                except (ProcessLookupError, PermissionError): pass
                # Drain while reaping: macOS can keep a killed session exiting
                # until its unread PTY output has been consumed.
                while not done and time.monotonic() < teardown:
                    read_screen()
                    done, child_status = os.waitpid(pid, os.WNOHANG)
                assert done, 'PTY child did not exit after SIGKILL within teardown deadline'
            status = child_status
        print(json.dumps({'event': 'pty-cleanup', 'pid': pid, 'reaped': True}), file=sys.stderr)
    finally:
        os.close(fd)
