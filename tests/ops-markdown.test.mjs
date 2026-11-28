import './helpers/no-chain-env.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { cut, excerpt, paragraphs, renderMarkdown, textCols } from '../ops/markdown_view.mjs';
import { fullText, previewText } from '../ops/backlog_view.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = join(import.meta.dirname, '..');
const cli = join(root, 'ops/markdown_view.mjs');
const read = (f) => readFileSync(join(root, f), 'utf8');
const plain = (s) => String(s).replace(/\x1b\[[0-9;]*m/g, '');
const lines = (s) => s.replace(/\n$/, '').split('\n');
const body = (src, name) => src.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`defines ${name}()`);
// The CLI on stdin, so a test can choose the colour: FORCE_COLOR=1 styles a pipe, NO_COLOR wins over it.
const run = (text, args = [], env = {}) => {
  const r = spawnExited(process.execPath, [cli, '-', ...args], { input: text, encoding: 'utf8', env: hermeticEnv({ NO_COLOR: '', FORCE_COLOR: '1', ...env }) });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
const SGR = { bold: '\x1b[1m', accent: '\x1b[36m', info: '\x1b[34m', dim: '\x1b[38;2;115;122;162m', reset: '\x1b[0m' };

const DOC = [
  '---',
  'id: T-FIXTURE00001',
  'title: front matter the views never show',
  '---',
  '# The title',
  'A paragraph the file wrapped',
  'by hand, with **bold words**, *one em*, `a code span` and a [link](https://example.invalid/page).',
  '',
  '## A section',
  '- an item whose text is long enough that it has to wrap under its marker at forty columns',
  '  and a continuation line',
  '2. a numbered item',
  '',
  '```bash',
  'echo   kept   as   it   is',
  '```',
  '',
  '| a | b |',
  '| --- | --- |',
  '| 1 | 2 |',
  '',
  '---',
  'after the rule',
].join('\n');

test('renderMarkdown: front matter dropped, headings with a blank line above, inline markers to their roles, links as text then URL', () => {
  const out = lines(renderMarkdown(DOC, { width: 40 }));
  assert.ok(!out.some((l) => /front matter|T-FIXTURE/.test(l)), 'YAML front matter is dropped');
  assert.equal(out[0], '# The title', 'a heading keeps its level marks; the first line has no blank above');
  const section = out.indexOf('## A section');
  assert.ok(section > 0 && out[section - 1] === '', 'a later heading has a blank line above');
  const para = out.slice(1, section - 1).join(' ');
  assert.equal(para, 'A paragraph the file wrapped by hand, with bold words, one em, `a code span` and a link (https://example.invalid/page).',
    'hard wraps undone; ** and * give way to their roles, a code span keeps its backticks, a link reads as text then URL');
  for (const l of out) assert.ok(textCols(l) <= 40, `${textCols(l)} > 40: ${l}`);
});

test('renderMarkdown: list and numbered items wrap under their marker; fenced code and tables are kept line for line; a rule is a line', () => {
  const out = lines(renderMarkdown(DOC, { width: 40 }));
  const item = out.findIndex((l) => l.startsWith('- an item'));
  assert.ok(item > 0);
  assert.match(out[item + 1], /^ {2}\S/, 'the item\'s later lines sit under its text');
  assert.ok(out.slice(item, item + 4).join(' ').includes('forty columns and a continuation line'), 'its continuation line joins it');
  assert.ok(out.includes('2. a numbered item'));
  for (const l of ['```bash', 'echo   kept   as   it   is', '```', '| a | b |', '| --- | --- |', '| 1 | 2 |']) assert.ok(out.includes(l), `kept as is: ${l}`);
  const rule = out.findIndex((l) => /^─+$/.test(l));
  assert.equal(textCols(out[rule]), 40, 'a horizontal rule spans the width');
  assert.equal(out[rule + 1], 'after the rule');
  // a rule's marks are never a list item, and a --- after the first line is no front matter
  assert.match(renderMarkdown('text\n\n* * *\n\nmore', { width: 30 }), /^text\n\n─{30}\n\nmore\n$/);
});

test('renderMarkdown styles with the style module\'s roles, and under NO_COLOR is the same text, plain', () => {
  const styled = run(DOC, ['--width', '60']);
  assert.ok(styled.includes(`${SGR.bold}${SGR.accent}#${SGR.reset}`), 'a heading is bold in the accent role');
  assert.ok(styled.includes(`${SGR.bold}bold${SGR.reset} ${SGR.bold}words${SGR.reset}`), '**bold** in the bold role, word by word');
  assert.ok(styled.includes(`${SGR.info}one${SGR.reset}`), '*em* in the info role');
  assert.ok(styled.includes(`${SGR.accent}\`a${SGR.reset}`), 'a code span in the accent role');
  assert.ok(styled.includes(`link ${SGR.dim}(https://example.invalid/page).${SGR.reset}`) || styled.includes(`link ${SGR.dim}(https://example.invalid/page)${SGR.reset}`), 'the URL dim after the link text');
  assert.ok(styled.includes(`${SGR.dim}echo   kept   as   it   is${SGR.reset}`), 'fenced code dim');
  assert.match(styled, /\x1b\[38;2;115;122;162m─+\x1b\[0m/, 'the rule dim');
  assert.ok(!styled.includes(`${SGR.dim}| a | b |`), 'a table is left as it is');
  const bare = run(DOC, ['--width', '60'], { NO_COLOR: '1' });
  assert.doesNotMatch(bare, /\x1b/, 'NO_COLOR: no escape at all');
  assert.equal(bare, plain(styled), 'NO_COLOR: the plain wrapped text');
});

test('the width edge cases: a word longer than the width is split whole and its style survives the split; a width under 20 is 20', () => {
  const long = `see \`${'x'.repeat(50)}\` here`;
  for (const out of [renderMarkdown(long, { width: 24 }), run(long, ['--width', '24'])]) {
    for (const l of lines(out)) {
      assert.ok(textCols(l) <= 24, `${textCols(l)} > 24: ${l}`);
      assert.doesNotMatch(l.replace(/\x1b\[[0-9;]*m/g, ''), /\x1b/, `no escape cut in two: ${JSON.stringify(l)}`);
    }
    assert.equal(plain(out).replace(/\s+/g, ''), long.replace(/\s+/g, ''), 'no character lost or added');
  }
  const styled = lines(run(long, ['--width', '24']));
  for (const l of styled.filter((x) => plain(x).includes('x'))) assert.match(l, /\x1b\[36m[`x]+\x1b\[0m/, `each piece of the split word carries its role, opened and closed: ${JSON.stringify(l)}`);
  const narrow = renderMarkdown('one two three four five six seven eight nine ten eleven twelve', { width: 5 });
  assert.ok(lines(narrow).every((l) => textCols(l) <= 20) && lines(narrow).some((l) => textCols(l) > 5), 'under 20 it lays out at 20');
  assert.equal(renderMarkdown('', { width: 40 }), '', 'nothing renders as nothing');
});

test('paragraphs keeps the backlog view\'s blocks and adds the Markdown ones', () => {
  assert.deepEqual(paragraphs('a\nb\n\n- c\n  d\n- e\n\n\nf').map((b) => [b.kind, b.text]),
    [['para', 'a b'], ['blank', ''], ['item', 'c d'], ['item', 'e'], ['blank', ''], ['para', 'f']]);
  assert.deepEqual(paragraphs('text\n## head\nmore\n---\n| t |').map((b) => b.kind), ['para', 'heading', 'para', 'rule', 'table'],
    'a heading, a rule and a table each end the paragraph before them');
});

test('excerpt: the first line under a heading, rendered, plain and cut to the width', () => {
  const note = '# Levy reminders\n\n## Verdict\n\n**ready**: mint it as [one task](https://example.invalid/t) for the levy run\n\n## Decisions\n- x\n';
  assert.equal(excerpt(note, 'Verdict', 80), 'ready: mint it as one task (https://example.invalid/t) for the levy run');
  assert.equal(excerpt(note, 'Verdict', 20), 'ready: mint it as o…');
  assert.equal(excerpt(note, 'Socrates', 40), '', 'no such section: no excerpt');
  const dir = mkdtempSync(join(tmpdir(), 'orbit-markdown-'));
  try {
    writeFileSync(join(dir, '2026-10-11-levy.md'), note);
    writeFileSync(join(dir, '2026-10-12-bare.md'), '# Bare\n');
    const r = spawnExited(process.execPath, [cli, '--excerpt', 'Verdict', '--width', '20', join(dir, '2026-10-11-levy.md'), join(dir, '2026-10-12-bare.md')],
      { encoding: 'utf8', env: hermeticEnv({ NO_COLOR: '1' }) });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '  2026-10-11-levy  ready: mint it as o…\n  2026-10-12-bare  \n', 'one line per note: its name, then its excerpt');
    const f = spawnExited(process.execPath, [cli, join(dir, '2026-10-11-levy.md'), '--width', '40'], { encoding: 'utf8', env: hermeticEnv({ NO_COLOR: '1' }) });
    assert.equal(f.status, 0, f.stderr);
    assert.match(f.stdout, /^# Levy reminders\n\n## Verdict\n\nready: mint it as one task\n/, 'a file renders whole');
    const missing = spawnExited(process.execPath, [cli, join(dir, 'gone.md')], { encoding: 'utf8' });
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /gone\.md/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the backlog view\'s preview and full view render the summary through the module', () => {
  const row = { id: 'T-MD0000000001', type: 'T', status: 'TODO', owner: 'agent', stream: 'implement', title: 'markdown', depends_on: [],
    summary: 'First **bold** paragraph with a [link](https://example.invalid).\n\n## Detail\nSecond.', acceptance_criteria: [] };
  const ledger = { rows: [row], actionable: [], blockers: [], unblockers: [] };
  const full = plain(fullText(row, ledger, 80));
  assert.ok(full.includes('First bold paragraph with a link (https://example.invalid).'));
  assert.match(full, /\n\n## Detail\nSecond\./);
  const preview = plain(previewText(row, ledger, 80));
  assert.ok(preview.includes('First bold paragraph with a link (https://example.invalid).'));
  assert.doesNotMatch(preview, /Detail/, 'the preview keeps to the first paragraph');
});

test('every Markdown view\'s zsh only pipes the module\'s output (source)', () => {
  const menu = read('ops/ops_menu.zsh'), agents = read('ops/agents.zsh');
  const review = body(menu, '_ops_memory_review');
  assert.match(review, /node "\$OPS_DIR\/markdown_view\.mjs" "\$mem\/MEMORY\.proposed\.summary\.md" --width /, 'the memory review renders the summary');
  assert.doesNotMatch(review, /cat "\$mem\/MEMORY\.proposed\.summary\.md"/, 'not cat');
  assert.match(review, /local -x FORCE_COLOR=\$\{FORCE_COLOR-1\}/, 'styled through the viewer\'s pipe');
  const brainstorm = menu.match(/^ {4}__brainstorm__\)\n([\s\S]*?);;$/m)?.[1] ?? assert.fail('the __brainstorm__ preview');
  assert.match(brainstorm, /node "\$OPS_DIR\/markdown_view\.mjs" --excerpt Verdict --width 40 \$\{notes\[1,6\]\}/, 'recent ideas: one excerpt line per note');
  assert.doesNotMatch(brainstorm, /grep -m1 -A1 '\^## Verdict'/, 'no grep excerpt');
  const stranded = body(agents, '_wt_stranded');
  assert.match(stranded, /--preview="printf '%s\\n\\n' \{2\}; \[ \{3\} = __no_file__ \] \|\| node \$\{\(q\)OPS_DIR\}\/markdown_view\.mjs \{3\} --width \\\$FZF_PREVIEW_COLUMNS"/,
    'NOT LANDED previews the task file through the module');
});


test('every width helper counts a wide emoji as two and a text glyph as one', async () => {
  const { cols } = await import('../ops/backlog_map_render.mjs');
  const { visibleWidth } = await import('../ops/clean_view.mjs');
  for (const measure of [textCols, cols, visibleWidth]) {
    for (const glyph of '✋📨⌚⏰⚡✅❌❓➕⭐⏳界🌀') assert.equal(measure(glyph), 2, `${measure.name}: ${glyph}`);
    for (const glyph of '●○⏸≡›▶✓✗⠿→') assert.equal(measure(glyph), 1, `${measure.name}: ${glyph}`);
    for (const glyph of ['\u0301', '\u200d', '\ufe0f']) assert.equal(measure(glyph), 0, measure.name);
    assert.equal(measure('✋\ufe0f'), 2, measure.name);
  }
});


test('wide emoji clipping and styled word and code folding stay inside their cell budget', () => {
  assert.equal(cut('✋✋✋', 5), '✋✋…');
  assert.equal(cut('✋✋', 4), '✋✋');
  for (const source of ['**' + '✋'.repeat(25) + '**', '```\n' + '✋'.repeat(25) + '\n```']) {
    const rows = lines(plain(renderMarkdown(source, { width: 20 })));
    assert.ok(rows.some(row => row.includes('✋')), 'the overlong content is retained');
    for (const row of rows) assert.ok([...row].reduce((n, ch) => n + (ch === '✋' ? 2 : 1), 0) <= 20, row);
  }
});
