// Run from the repository root on a host with GNU screen, zsh, fzf and node. Each scenario opens the real prompt
// in a detached screen window, types its keys and saves the rows screen shows (its hardcopy) beside the bytes the
// prompt returned. Screen stands in for a terminal here: the rows are what its emulation drew, not a Ghostty window.
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnExited } from '../../helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const NEWLINE = '\x16\n';   // ctrl-v, ctrl-j: the documented way to start a line in the zsh line editor
const UP = '\x1b[A';
const paste = text => `\x1b[200~${text}\x1b[201~`;
// counted(n): "1 2 3 4 ..." cut to n characters, so a row that survives says which part of the text it is.
const counted = n => Array.from({ length: n }, (_, i) => i + 1).join(' ').slice(0, n);

// <route> <term> <prompt>: route menu = through the Ops menu's own pipeline into the activity recorder, direct =
// the same helper with nothing reading its output; term bare = the terminal's description cannot be found;
// prompt marked = the proposed zero-width marking of the prompt's bold codes, raw = as shipped.
const SCENE = `
export HOME=$PWD/home TMPDIR=$PWD/tmp OPS_PROGRESS_TTY=/dev/null VISUAL= EDITOR=
mkdir -p $HOME $TMPDIR
if [[ $2 == bare ]]; then export TERM=unlisted-terminal; unset TERMINFO TERMINFO_DIRS; else export TERM=xterm-256color; fi
source ${JSON.stringify(join(ROOT, 'ops/agents.zsh'))}
[[ $3 == marked ]] && { OPS_BOLD='%B'; OPS_RESET='%b' }
draft=''; [[ -s $PWD/draft ]] && draft=$(<$PWD/draft)
body() {
  if [[ $1 == topic ]]; then REPLY=$(ops_fzf --title 'brainstorm an idea' --prompt topic --mode input -- --ghost='the idea in a few words')
  else _wt_mint_desc Fixture "$draft"; fi
  print -r -- $? > $PWD/rc; print -rn -- "$REPLY" > $PWD/result
}
if [[ $1 == menu ]]; then { body $1 } 2>&1 | node ${JSON.stringify(join(ROOT, 'ops/activity.mjs'))} record $PWD/activity.log fixture
else body $1; fi
print SCENE-END
sleep 120
`;

const pause = seconds => spawnExited('sleep', [String(seconds)]);

function render({ id, route, term = 'listed', prompt = 'raw', draft = '', keys, resize = null, only = /./ }) {
  const dir = mkdtempSync(join(tmpdir(), 'seedling-render-'));
  const session = `seedling-render-${process.pid}-${id}`;
  const screen = (...args) => spawnExited('screen', ['-S', session, '-p', '0', '-X', ...args], { cwd: dir });
  const rows = () => {
    const file = join(dir, 'screen.txt');
    rmSync(file, { force: true });
    screen('hardcopy', file);
    for (let i = 0; i < 20 && !existsSync(file); i += 1) pause(0.05);
    const lines = readFileSync(file, 'utf8').split('\n').map(line => line.replace(/[\x00-\x1f]/g, '').trimEnd().replace(/\d\d:\d\d:\d\d/, 'HH:MM:SS'));
    while (lines.length && !lines.at(-1)) lines.pop();
    return lines.filter(line => only.test(line) || !line);
  };
  // Two equal hardcopies in a row: the prompt has finished drawing what the last key caused.
  const settled = () => {
    let last = null;
    for (let i = 0; i < 30; i += 1) {
      pause(0.2);
      const now = JSON.stringify(rows());
      if (now === last && now !== '[]') return JSON.parse(now);
      last = now;
    }
    throw new Error(`${id}: the screen never settled`);
  };
  try {
    writeFileSync(join(dir, 'scene.zsh'), SCENE);
    writeFileSync(join(dir, 'draft'), draft);
    const started = spawnExited('screen', ['-dmS', session, '-c', '/dev/null', 'zsh', '-f', 'scene.zsh', route, term, prompt], { cwd: dir });
    if (started.status !== 0) throw new Error(`${id}: screen did not start`);
    pause(1);
    settled();
    for (const key of keys) {
      if (key === 'RESIZE') screen('width', '-w', String(resize.cols), String(resize.rows));
      else screen('stuff', key);
      settled();
    }
    const shown = settled();
    screen('stuff', '\r');
    for (let i = 0; i < 50 && !existsSync(join(dir, 'result')); i += 1) pause(0.1);
    const bytes = readFileSync(join(dir, 'result'));
    return { id, rows: shown, rc: Number(readFileSync(join(dir, 'rc'), 'utf8').trim()), bytes: bytes.length, hex: bytes.toString('hex') };
  } finally {
    screen('quit');
    rmSync(dir, { recursive: true, force: true });
  }
}

const wrap = counted(70);
const scenarios = [
  { id: 'wrap-menu', route: 'menu', keys: [wrap] },
  { id: 'wrap-direct', route: 'direct', keys: [wrap] },
  { id: 'wrap-marked', route: 'direct', prompt: 'marked', keys: [wrap] },
  { id: 'edit-earlier-line-menu', route: 'menu', keys: ['north', NEWLINE, 'south', UP, 'X'] },
  { id: 'edit-earlier-line-menu-marked', route: 'menu', prompt: 'marked', keys: ['north', NEWLINE, 'south', UP, 'X'] },
  { id: 'prefill-menu', route: 'menu', draft: 'first line\nsecond line', keys: [NEWLINE, 'third'] },
  { id: 'paste-menu', route: 'menu', keys: [paste(`north\n${counted(200)}\nsouth`)] },
  { id: 'resize-menu', route: 'menu', resize: { cols: 36, rows: 12 }, keys: ['north', NEWLINE, 'south', 'RESIZE', 'X'] },
  { id: 'one-line-editor', route: 'direct', term: 'bare', keys: ['north', NEWLINE, 'south', NEWLINE, counted(70)] },
  // The picker's border is drawn in the line-drawing set, which a hardcopy prints as letters: keep the field's row.
  { id: 'topic-fzf-long', route: 'topic', only: /topic/, keys: [counted(120)] },
];
process.stdout.write(JSON.stringify(scenarios.map(render), null, 2) + '\n');
