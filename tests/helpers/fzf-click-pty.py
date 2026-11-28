#!/usr/bin/env python3
"""Click on a word a terminal program drew, on a pseudo-terminal of its own (tests/ops-ui.test.mjs).

fzf-click-pty.py <steps-json> <command...>: each step is one of
  {"wait": text}                       wait until the screen shows text
  {"click": word, "where": "last"}     an SGR left press and release on the word's first cell; "last" takes the
                                       bottom-most match (a footer), "first" the top-most (a header)
  {"send": keys}                       type keys (escapes such as \\x1b and \\r are decoded)
The screen is a small terminal model: printable text, CR, LF, backspace, cursor moves (CSI A B C D G d H f), erase (CSI
K and J), the alternate screen and saved cursors; other sequences are skipped. Each step has its own deadline
(CLICK_PTY_STEP_TIMEOUT, default 15 s). The window is CLICK_PTY_COLS x CLICK_PTY_ROWS (100 x 30). It prints one JSON
object: {"status", "missed", "output", "screen"}: the exit status (124 when the command outlived the last deadline), the
first step that could not be done, everything the terminal received, and the screen's last text. OPEN_VIEW_SESSIONS
records the session for the caller's teardown, as tests/helpers/pty-run.py does.
"""
import codecs
import fcntl
import json
import os
import re
import select
import signal
import struct
import sys
import termios
import time
from open_view_processes import fork

steps, cmd = json.loads(sys.argv[1]), sys.argv[2:]
timeout = float(os.environ.get('CLICK_PTY_STEP_TIMEOUT', '15'))
COLS, ROWS = int(os.environ.get('CLICK_PTY_COLS', '100')), int(os.environ.get('CLICK_PTY_ROWS', '30'))
pid, fd = fork()
if pid == 0:
    os.execvp(cmd[0], cmd)
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', ROWS, COLS, 0, 0))


class Screen:
    def __init__(self):
        self.grid = [[' '] * COLS for _ in range(ROWS)]
        self.row = self.col = 0
        self.saved = (0, 0)
        self.pending = ''
        self.decoder = codecs.getincrementaldecoder('utf-8')('replace')

    def put(self, ch):
        if self.col >= COLS:
            self.col = 0
            self.newline()
        self.grid[self.row][self.col] = ch
        self.col += 1

    def newline(self):
        if self.row == ROWS - 1:
            self.grid = self.grid[1:] + [[' '] * COLS]
        else:
            self.row += 1

    def clamp(self):
        self.row = max(0, min(ROWS - 1, self.row))
        self.col = max(0, min(COLS - 1, self.col))

    def csi(self, params, final):
        nums = [int(p) if p.isdigit() else 0 for p in params.lstrip('?').split(';')] if params else []
        n = (nums[0] if nums and nums[0] else 1)
        if final == 'A': self.row -= n
        elif final == 'B': self.row += n
        elif final == 'C': self.col += n
        elif final == 'D': self.col -= n
        elif final == 'G': self.col = n - 1
        elif final == 'd': self.row = n - 1
        elif final in 'Hf':
            self.row = (nums[0] if nums and nums[0] else 1) - 1
            self.col = (nums[1] if len(nums) > 1 and nums[1] else 1) - 1
        elif final == 'K':
            mode = nums[0] if nums else 0
            line = self.grid[self.row]
            span = range(self.col, COLS) if mode == 0 else range(0, self.col + 1) if mode == 1 else range(COLS)
            for c in span: line[c] = ' '
        elif final == 'J':
            mode = nums[0] if nums else 0
            if mode == 2 or mode == 3:
                self.grid = [[' '] * COLS for _ in range(ROWS)]
            elif mode == 0:
                for c in range(self.col, COLS): self.grid[self.row][c] = ' '
                for r in range(self.row + 1, ROWS): self.grid[r] = [' '] * COLS
        elif final in 'hl' and params in ('?1049', '?47', '?1047'):
            self.grid = [[' '] * COLS for _ in range(ROWS)]
        self.clamp()

    def feed(self, data):
        text = self.pending + self.decoder.decode(data)
        self.pending = ''
        i = 0
        while i < len(text):
            ch = text[i]
            if ch == '\x1b':
                rest = text[i:]
                m = re.match(r'\x1b\[([0-9;?<>=]*)[ -/]*([@-~])', rest)
                if m:
                    self.csi(m.group(1), m.group(2)); i += m.end(); continue
                m = re.match(r'\x1b\][^\x07\x1b]*(\x07|\x1b\\)', rest)
                if m:
                    i += m.end(); continue
                if len(rest) >= 2 and rest[1] == '7': self.saved = (self.row, self.col); i += 2; continue
                if len(rest) >= 2 and rest[1] == '8': self.row, self.col = self.saved; i += 2; continue
                if len(rest) >= 2 and rest[1] in '()*+':
                    if len(rest) < 3:
                        self.pending = rest; return
                    i += 3; continue
                # a sequence cut between reads (a CSI with no final byte yet, an OSC with no terminator, a lone ESC):
                # keep it for the next chunk, so its tail is never drawn as text
                if len(rest) < 2 or re.match(r'\x1b\[[0-9;?<>=]*[ -/]*$', rest) or re.match(r'\x1b\][^\x07\x1b]*(\x1b)?$', rest):
                    self.pending = rest; return
                i += 2; continue
            if ch == '\r': self.col = 0
            elif ch == '\n': self.newline()
            elif ch == '\b': self.col = max(0, self.col - 1)
            elif ch >= ' ': self.put(ch)
            i += 1

    def text(self):
        return '\n'.join(''.join(r).rstrip() for r in self.grid)

    def find(self, word, where):
        rows = range(ROWS - 1, -1, -1) if where == 'last' else range(ROWS)
        for r in rows:
            line = ''.join(self.grid[r])
            for m in re.finditer(re.escape(word), line):
                before = line[m.start() - 1] if m.start() else ' '
                after = line[m.end()] if m.end() < COLS else ' '
                if not (before.isalnum() or after.isalnum()):   # the whole word, not part of another
                    return r, m.start()
        return None


def decoded(s):
    return s.encode('utf-8').decode('unicode_escape').encode('latin-1')


screen, out, missed, status = Screen(), b'', None, None


def pump(wait):
    global out
    ready, _, _ = select.select([fd], [], [], wait)
    if not ready:
        return True
    try:
        chunk = os.read(fd, 65536)
    except OSError:
        return False
    if not chunk:
        return False
    out += chunk
    screen.feed(chunk)
    return True


for index, step in enumerate(steps):
    deadline = time.monotonic() + timeout
    if 'wait' in step:
        while step['wait'] not in screen.text() and time.monotonic() < deadline and pump(0.1):
            pass
        if step['wait'] not in screen.text():
            missed = {'step': index, 'wait': step['wait']}; break
    elif 'click' in step:
        at = None
        while time.monotonic() < deadline:
            at = screen.find(step['click'], step.get('where', 'last'))
            if at or not pump(0.1):
                break
        if not at:
            missed = {'step': index, 'click': step['click']}; break
        r, c = at
        os.write(fd, f'\x1b[<0;{c + 1};{r + 1}M\x1b[<0;{c + 1};{r + 1}m'.encode())
        end = time.monotonic() + float(step.get('pause', 0.5))
        while time.monotonic() < end and pump(0.05):
            pass
    elif 'send' in step:
        os.write(fd, decoded(step['send']))
        end = time.monotonic() + float(step.get('pause', 0.3))
        while time.monotonic() < end and pump(0.05):
            pass

deadline = time.monotonic() + timeout
while time.monotonic() < deadline:
    done, code = os.waitpid(pid, os.WNOHANG)
    if done:
        status = os.waitstatus_to_exitcode(code)
        break
    pump(0.1)
while pump(0.05):
    if not select.select([fd], [], [], 0)[0]:
        break
if status is None:
    try:
        os.killpg(os.getpgid(pid), signal.SIGKILL)
    except OSError:
        pass
    status = 124
print(json.dumps({'status': status, 'missed': missed, 'output': out.decode('utf-8', 'replace'), 'screen': screen.text()}))
