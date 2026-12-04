import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import rows from './fixtures/seedling-composer/returned.json' with { type: 'json' };
import rendered from './fixtures/seedling-composer/rendered.json' with { type: 'json' };
import wraps from './fixtures/seedling-composer/wrap.json' with { type: 'json' };

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const report = read('docs/research/seedling-composer.md');
// A follow-up's file stays in backlog/ when it closes; an older close moved it to the archive.
const task = id => {
  const file = id.toLowerCase() + '.md';
  try { return read('backlog/' + file); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return read('backlog/archive/' + file);
  }
};
const counted = n => Array.from({ length: n }, (_, i) => i + 1).join(' ').slice(0, n);
const hex = text => Buffer.from(text).toString('hex');

test('terminal observations cover the intake paths and their exact returned bytes', () => {
  const cases = [
    ['topic-fzf-paste', 0, 'northsouth'],
    ['topic-fzf-escape', 130, ''],
    ['topic-fzf-empty', 0, ''],
    ['topic-vared-typed', 0, 'north\nsouth'],
    ['mint-vared-long-paste', 0, 'north\n' + 'abcdefgh'.repeat(140) + '\nsouth'],
    ['mint-vared-final-lf', 0, 'top\n\nbottom'],
    ['mint-vared-empty', 0, ''],
    ['mint-recalled-edit-resize', 0, 'first line!\nsecond line'],
    ['mint-editor-save', 0, 'upper\nlower'],
    ['mint-editor-local-save', 0, 'upper\nlower'],
    ['mint-editor-cancel', 1, ''],
  ];
  assert.deepEqual(rows, cases.map(([id, rc, text]) => ({
    id, rc, bytes: Buffer.byteLength(text), hex: hex(text),
  })));
  for (const result of ['northsouth', '1,132 bytes', 'first line!\\nsecond line', 'upper\\nlower']) {
    assert.ok(report.includes(result), result);
  }
});

test('rendered rows show text leaving the screen while every byte is returned', () => {
  const by = Object.fromEntries(rendered.map(row => [row.id, row]));
  const text = counted(70);
  for (const id of ['wrap-menu', 'wrap-direct']) {
    assert.deepEqual([by[id].rc, by[id].hex], [0, hex(text)], id);
    assert.equal(by[id].rows.at(-1), text.slice(59), id);
    assert.ok(!by[id].rows.some(row => row.includes(text.slice(0, 20))), `${id}: the first characters are off screen`);
  }
  assert.equal(by['wrap-marked'].rows.slice(-2).join(''), 'description: ' + text);
  assert.equal(by['wrap-marked'].hex, hex(text));
  // The hint reaches the screen after the prompt only on the menu's route.
  assert.match(by['wrap-menu'].rows[0], /^description: HH:MM:SS Describe it/);
  assert.match(by['wrap-direct'].rows[0], /^Describe it/);
  assert.ok(by['prefill-menu'].rows.some(row => row.startsWith('second lineHH:MM:SS Describe it')));
  assert.equal(by['prefill-menu'].hex, hex('first line\nsecond line\nthird'));
  assert.ok(by['edit-earlier-line-menu'].rows.includes('north' + ' '.repeat(21) + 'X'));
  assert.ok(by['edit-earlier-line-menu-marked'].rows.includes('north' + ' '.repeat(13) + 'X'));
  for (const id of ['edit-earlier-line-menu', 'edit-earlier-line-menu-marked']) assert.equal(by[id].hex, hex('northX\nsouth'));
  const pasted = by['paste-menu'];
  assert.equal(pasted.hex, hex(`north\n${counted(200)}\nsouth`));
  assert.equal(pasted.rows.slice(pasted.rows.indexOf('north')).join(''), 'north' + counted(200) + 'south');
  assert.deepEqual(by['resize-menu'].rows, ['description: north', 'southX']);
  assert.equal(by['resize-menu'].hex, hex('north\nsouthX'));
  const oneLine = by['one-line-editor'];
  assert.equal(oneLine.hex, hex('north\nsouth\n' + text));
  assert.ok(oneLine.rows.some(row => row.startsWith('<')) && !oneLine.rows.some(row => /north|south/.test(row)));
  const topic = by['topic-fzf-long'];
  assert.equal(topic.hex, hex(counted(120)));
  assert.ok(topic.rows[0].includes(counted(120).slice(-68).trimEnd()) && !topic.rows[0].includes(counted(120).slice(-70).trimEnd()));

  // The byte trace: the wrap sequence comes 8 columns early with the prompt as shipped, at the margin when marked.
  assert.ok(wraps.some(row => row.term === 'xterm-256color'));
  for (const row of wraps) assert.deepEqual([row.wrapAfter, row.bytes], [row.prompt === 'raw' ? 59 : 67, 70], JSON.stringify(row));

  assert.match(report, /^Reproduction: obtained in a headless terminal/m);
  for (const claim of ['59 of 70 typed characters', 'after the 59th character', 'the 67th character', '` 24 25 26 2`',
    '21 blank columns', '13 blank columns', 'last 68 characters', 'nobody watched a Ghostty']) {
    assert.ok(report.includes(claim), claim);
  }
});

test('the traced functions match the documented capture and viewer boundaries', () => {
  const agents = read('ops/agents.zsh');
  assert.match(agents, /topic=\$\(ops_fzf .*--prompt topic --mode input/);
  assert.match(agents, /_ops_vared .*brainstorm topic:/);
  assert.match(agents, /--bind=enter:accept-or-print-query/);
  assert.match(agents, /_wt_mint_desc "\$title" "\$d_desc"/);
  assert.match(agents, /ed=\$\{VISUAL:-\$EDITOR\}/);
  assert.match(agents, /_ops_vared .*description:.* "\$draft"/);
  assert.match(read('ops/fzf_style.sh'), /input\).*--bind=enter:print-query/);
  assert.match(read('ops/open_file.mjs'), /detached: true/);
  assert.match(read('docs/MORSE.md'), /^# Morse \(retired\)/m);
  assert.match(report, /^Selected: reuse MINT's synchronous local-editor handoff/m);
  assert.match(report, /^## Proposed handoff contract/m);
});

test('the display faults the report names are in the code until their fix task closes', () => {
  // Raw colour codes in a line-editor prompt, the hint printed into the menu's pipe before the prompt, and the
  // pipe itself. Once BF-MX88WSZ3IS4W is DONE these lines may change: the report then describes a past revision.
  const fixed = /^status: DONE$/m.test(task('BF-MX88WSZ3IS4W'));
  const agents = read('ops/agents.zsh');
  const faults = [
    [agents, /_ops_vared "\$\{OPS_BOLD\}description:\$\{OPS_RESET\} " "\$draft"/],
    [agents, /_ops_vared "\$\{OPS_BOLD\}brainstorm topic:\$\{OPS_RESET\} "/],
    [agents, /print -r -- "alt-enter or ctrl-v, then ctrl-j starts a new line.*\n\s+_ops_vared /],
    [read('ops/style.sh'), /^OPS_BOLD=\$OPS_SGR_1$/m],
    [read('ops/style.sh'), /printf '\\033\[%sm' "\$1"/],
    [read('ops/ops_menu.zsh'), /"\$@" \} 2>&1 \| node "\$OPS_DIR\/activity\.mjs" record/],
  ];
  for (const [source, pattern] of faults) assert.ok(fixed || pattern.test(source), String(pattern));
  assert.ok(!/TERMINFO/.test(agents + read('ops/ops_menu.zsh')), 'the report says no Orbit runtime code clears TERMINFO');
});

test('each named follow-up resolves to its backlog task, including after archival', () => {
  const kinds = { 'EN-MX5EV8RBHH6L': 'feature', 'BF-MX88WSZ3IS4W': 'bugfix' };
  const lines = report.match(/^Follow-up: .*$/gm) ?? [];
  const named = lines.flatMap(line => line.match(/\b[A-Z]{1,2}-[A-Z0-9]{12}\b/g) ?? []);
  assert.deepEqual(named.sort(), Object.keys(kinds).sort());
  for (const id of named) {
    const body = task(id);
    assert.match(body, new RegExp('^id: ' + id + '$', 'm'));
    assert.match(body, new RegExp('^kind: ' + kinds[id] + '$', 'm'));
    assert.ok(body.includes('from: RS-MW1GTTRI4WX2'));
  }
});
