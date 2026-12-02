// Run from the repository root. Each capture reads the returned buffer from a private
// file, so terminal echo, prompts and redraw sequences cannot appear in the result.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onTty } from '../../helpers/ops-menu-pty.mjs';

const zleReady = '\x1b[?2004h';
const paste = text => `\x1b[200~${text}\x1b[201~`;
const topic = "REPLY=$(ops_fzf --title 'brainstorm an idea' --prompt topic --mode input -- --ghost='the idea in a few words')";
const mint = '_wt_mint_desc Fixture';
const recalled = `${mint} $'first line\\nsecond line'`;
const vim = 'vim -Nu NONE -i NONE -n';

function capture(id, command, keys, env = {}, setup = '') {
  const cleanup = [];
  try {
    const { base } = onTty({ after: fn => cleanup.push(fn) }, `
      stty rows 24 cols 80
      ${setup}
      ${command}
      print -r -- $? > "$TMPDIR/rc"
      print -rn -- "$REPLY" > "$TMPDIR/result"
    `, keys, { VISUAL: '', EDITOR: '', ...env });
    const rc = Number(readFileSync(join(base, 'rc'), 'utf8').trim());
    const bytes = readFileSync(join(base, 'result'));
    return { id, rc, bytes: bytes.length, hex: bytes.toString('hex') };
  } finally {
    for (const fn of cleanup.reverse()) fn();
  }
}

const rows = [
  capture('topic-fzf-paste', topic, [[0.1, paste('north\nsouth') + '\r', 'topic']]),
  capture('topic-fzf-escape', topic, [[0.1, '\x1b', 'topic']]),
  capture('topic-fzf-empty', topic, [[0.1, '\r', 'topic']]),
  capture('topic-vared-typed', "_ops_vared 'brainstorm topic: '", [[0, 'north\x16\nsouth\r', zleReady]]),
  capture('mint-vared-long-paste', mint, [[0, paste('north\n' + 'abcdefgh'.repeat(140) + '\nsouth') + '\r', zleReady]]),
  capture('mint-vared-final-lf', mint, [[0, paste('top\n\nbottom\n') + '\r', zleReady]]),
  capture('mint-vared-empty', mint, [[0, '\r', zleReady]]),
  capture('mint-recalled-edit-resize', recalled, [
    [0, '\x01\x02!', zleReady], // Start of last line, back across LF, insert on the first line.
    [0.1, '\r', 'RESIZED'],
  ], {}, `(
    deadline=$(( SECONDS + 10 ))
    while [[ ! -f $TMPDIR/key-0 ]] && (( SECONDS < deadline )); do sleep 0.02; done
    [[ -f $TMPDIR/key-0 ]] || { print -u2 'resize timed out waiting for input'; exit 1; }
    stty rows 12 cols 36 </dev/tty && print -r -- RESIZED >/dev/tty
  ) &`),
  capture('mint-editor-save', mint, [[0.1, 'iupper\rlower\x1b:wq\r', 'Do not change']], { VISUAL: vim, EDITOR: 'false' }),
  capture('mint-editor-local-save', mint, [
    [0.1, 'upper\rlower\x0f', 'WriteOut'], [0.1, '\r', 'File Name to write'], [0.1, '\x18', 'Wrote'],
  ], { EDITOR: 'nano' }),
  capture('mint-editor-cancel', recalled, [[0.1, ':cq\r', 'first line']], { EDITOR: vim }),
];
process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
