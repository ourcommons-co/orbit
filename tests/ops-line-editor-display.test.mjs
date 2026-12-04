import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { onTty, plain } from './helpers/ops-menu-pty.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

const available = command => spawnExited(command, ['--version'], { stdio: 'ignore', env: hermeticEnv() }).status === 0;
const skip = !available('zsh') || !available('python3') ? 'zsh and python3 required for PTY' : false;
const env = { FORCE_COLOR: '1', EDITOR: '', VISUAL: '' };
const text = Array.from({ length: 70 }, (_, i) => i + 1).join(' ').slice(0, 70);
const save = 'print -rn -- "$REPLY" > "$TMPDIR/result"';
const returned = base => readFileSync(join(base, 'result'), 'utf8');

for (const topic of [false, true]) {
  test(`${topic ? 'Seedling topic' : 'MINT description'} wraps at the terminal margin`, { skip }, t => {
    const script = topic ? `
      command() { [[ "$*" == '-v fzf' ]] && return 1; builtin command "$@"; }
      functions[_display_vared]=$functions[_ops_vared]
      _ops_vared() { _display_vared "$@"; ${save}; return 1; }
      _wt_brainstorm
    ` : `_wt_mint_desc Fixture; ${save}`;
    const { raw, base } = onTty(t, `stty rows 24 cols 80\n${script}`,
      [...[...text].map((key, i) => [0.03, key, i ? '' : '\x1b[?2004h']), [0.1, '\r', '']], env, { raw: true });
    assert.equal(returned(base), text);
    const label = topic ? 'brainstorm topic:' : 'description:';
    const drawn = raw.slice(raw.indexOf(label));
    const wrap = drawn.indexOf(' \r\x1b[K');
    assert.ok(wrap >= 0, 'the trace contains a physical wrap');
    const before = plain(drawn.slice(0, wrap)).replace(/.\x08/g, '');
    const typed = before.slice(before.indexOf(': ') + 2);
    assert.equal(typed, text.slice(0, 80 - label.length - 1));
  });
}

for (const draft of ['', 'north\nsouth']) {
  test(`hint precedes the prompt under the menu pipeline (${draft ? 'two-line draft' : 'empty'})`, { skip }, t => {
    // Hold the recorder until input is delivered: ordering cannot depend on its startup speed.
    // Ctrl-L after the edit gives a complete final redraw whose character adjacency is inspectable.
    const { raw, base } = onTty(t, `
      stty rows 24 cols 80
      { _wt_mint_desc Fixture ${draft ? "$'north\\nsouth'" : "''"}; ${save}; } 2>&1 |
        { recorder_deadline=$(( SECONDS + 20 ))
          while [[ ! -f "$TMPDIR/key-0" ]]; do (( SECONDS < recorder_deadline )) || exit 1; sleep 0.01; done
          node "$OPS_DIR/activity.mjs" record "$TMPDIR/log" fixture; }
    `, [[0.2, draft ? '\x1b[A' : '', '\x1b[?2004h'], [0.2, 'X', ''], [0.1, '\x0c', ''], [0.2, '\r', '']], env, { raw: true });
    assert.equal(returned(base), draft ? 'northX\nsouth' : 'X', JSON.stringify(raw));
    const hint = raw.indexOf('Describe it (optional)');
    const prompt = raw.indexOf('description:');
    assert.ok(hint >= 0 && hint < prompt, JSON.stringify(raw));
    assert.ok(raw.indexOf('Set $EDITOR') < prompt, 'the entire hint precedes the editor');
    assert.doesNotMatch(raw.slice(prompt), /Describe it|alt-enter|Set \$EDITOR/);
    const initial = raw.slice(prompt, raw.indexOf('\x1b[?2004h', prompt));
    assert.equal(plain(initial).replace(/\r/g, ''), 'description: ' + draft, 'only the editor draws after the prompt before input');
    const redraw = plain(raw.slice(raw.lastIndexOf('description:')));
    assert.ok(redraw.includes(draft ? 'description: northX' : 'description: X'), JSON.stringify(raw));
    assert.doesNotMatch(raw.slice(prompt), / {13}X/, 'earlier-line edit is not displaced by the prompt width');
  });
}

test('no caller hands the line editor a counted colour code', () => {
  for (const file of ['ops/agents.zsh', 'ops/ops_menu.zsh']) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    if (file === 'ops/agents.zsh') {
      assert.match(source, /prompt="%\{\$\{OPS_BOLD\}%\}.*%\{\$\{OPS_RESET\}%\}"/);
    }
    const calls = source.split('\n').filter(line => /^\s*_ops_vared /.test(line));
    assert.ok(calls.length > 0);
    for (const call of calls) assert.doesNotMatch(call, /\$\{?OPS_/, call);
  }
});

test('literal percent label and starting draft display and return literally', { skip }, t => {
  const { raw, base } = onTty(t, `_ops_vared '100% %B done: ' 'draft 50% %b'; ${save}`,
    [[0.1, '\r', '\x1b[?2004h']], env, { raw: true });
  assert.ok(plain(raw).includes('100% %B done: '), JSON.stringify(raw));
  assert.ok(plain(raw).includes('draft 50% %b'), JSON.stringify(raw));
  assert.equal(returned(base), 'draft 50% %b');
  assert.match(raw, /\x1b\[1m100%/, 'the shared helper retains bold labels');
});

test('failed prompt returns 1 and clears REPLY', { skip }, t => {
  const { base } = onTty(t, `zsh() { return 1; }; REPLY=stale; _ops_vared 'cancel: '; rc=$?; ${save}; [[ $rc == 1 ]]`, [], env);
  assert.equal(returned(base), '');
});

test('no terminal returns 2 and clears REPLY', { skip }, () => {
  const script = `source ${JSON.stringify(new URL('../ops/agents.zsh', import.meta.url).pathname)}; REPLY=stale; _ops_vared 'missing: '; rc=$?; [[ $rc == 2 && -z $REPLY ]]`;
  const r = spawnExited('python3', ['-c', 'import os,sys; os.setsid(); os.execvp("zsh", ["zsh", "-f", "-c", sys.argv[1]])', script], { encoding: 'utf8', env: hermeticEnv() });
  assert.equal(r.status, 0, r.stderr);
});
