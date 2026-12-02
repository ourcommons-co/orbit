import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import rows from './fixtures/seedling-composer/returned.json' with { type: 'json' };

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const report = read('docs/research/seedling-composer.md');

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
    id, rc, bytes: Buffer.byteLength(text), hex: Buffer.from(text).toString('hex'),
  })));
  assert.match(report, /^Reproduction: not obtained/m);
  for (const result of ['northsouth', '1,132 bytes', 'first line!\\nsecond line', 'upper\\nlower']) {
    assert.ok(report.includes(result), result);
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

test('each named follow-up resolves to its backlog task, including after archival', () => {
  const lines = report.match(/^Follow-up: .*$/gm) ?? [];
  assert.ok(lines.length > 0);
  for (const line of lines) {
    const ids = line.match(/\b[A-Z]{1,2}-[A-Z0-9]{12}\b/g) ?? [];
    assert.ok(ids.length > 0, line);
    for (const id of ids) {
      const file = id.toLowerCase() + '.md';
      let task;
      try { task = read('backlog/' + file); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        task = read('backlog/archive/' + file);
      }
      assert.match(task, new RegExp('^id: ' + id + '$', 'm'));
      assert.match(task, /^kind: feature$/m);
      assert.ok(task.includes('from: RS-MW1GTTRI4WX2'));
    }
  }
});
