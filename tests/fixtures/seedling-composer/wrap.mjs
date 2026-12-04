// Run from the repository root. Types 70 characters, one key at a time, into the line editor behind _ops_vared in
// an 80-column PTY and reports after which character zsh sends its wrap sequence: a space, a carriage return and
// erase-to-end-of-line. raw is the prompt as the callers pass it; marked writes the bold as %B and %b (proposed).
// The xterm-ghostty rows need Ghostty's terminal description, found through TERMINFO; without it they are left out.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onTty } from '../../helpers/ops-menu-pty.mjs';
import { spawnExited } from '../../helpers/child-status.mjs';

const WRAP = ' \r\x1b[K';
const text = Array.from({ length: 70 }, (_, i) => i + 1).join(' ').slice(0, 70);
const listed = term => spawnExited('infocmp', [term], { stdio: 'ignore' }).status === 0;

function trace(term, prompt) {
  const cleanup = [];
  try {
    const { raw, base } = onTty({ after: fn => cleanup.push(fn) }, `
      stty rows 24 cols 80
      ${prompt === 'marked' ? "OPS_BOLD='%B' OPS_RESET='%b'" : ''}
      _ops_vared "\${OPS_BOLD}description:\${OPS_RESET} "
      print -rn -- "$REPLY" > "$TMPDIR/result"
    `, [...[...text].map((key, i) => [0.03, key, i ? '' : '\x1b[?2004h']), [0.1, '\r', '']],
    { TERM: term, FORCE_COLOR: '1', ...(process.env.TERMINFO ? { TERMINFO: process.env.TERMINFO } : {}) }, { raw: true });
    // The text is echoed a key at a time, so the characters drawn before the first wrap are those typed before it.
    // zsh draws the first key, steps back over it and draws it again: a character followed by a backspace is dropped.
    const drawn = raw.slice(raw.indexOf('description:'));
    const before = drawn.slice(0, drawn.indexOf(WRAP)).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/.\x08/g, '');
    const typed = before.slice(before.indexOf(': ') + 2);
    return { term, prompt, wrapAfter: text.startsWith(typed.slice(-10), typed.length - 10) ? typed.length : -1,
      bytes: readFileSync(join(base, 'result')).length };
  } finally {
    for (const fn of cleanup.reverse()) fn();
  }
}

const rows = [];
for (const term of ['xterm-256color', 'xterm-ghostty']) {
  if (!listed(term)) continue;
  for (const prompt of ['raw', 'marked']) rows.push(trace(term, prompt));
}
process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
