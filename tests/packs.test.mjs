import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lintPackDir, lintPacks, PACK_MAX_BYTES, parsePack, requiredPacks, sourceLines } from '../ops/packs.mjs';
import { KINDS, TEMPLATES } from '../ops/templates.mjs';
import { YOLO_POINTER } from '../plugin/lib/autonomy.mjs';

const ROOT = join(import.meta.dirname, '..');
const pinned = (name) => parsePack(readFileSync(join(ROOT, 'packs', `${name}.md`), 'utf8')).sections.Pinned.map((rule) => rule.text);
const pack = (pinnedRows = ['- R-aaaa One rule.'], guidanceRows = ['- R-bbbb A preference.']) =>
  `# a pack\n\nWhat it is for.\n\n## Pinned\n\n${pinnedRows.join('\n')}\n\n## Guidance\n\n${guidanceRows.join('\n')}\n`;
const noSource = () => null;

// ── The packs in this repository ──

test('the repository packs: land and one implement pack per kind, and the lint finds nothing', () => {
  assert.deepEqual(lintPackDir(ROOT, KINDS), []);
  assert.deepEqual(requiredPacks(KINDS).sort(), ['land', ...['bugfix', 'docs', 'feature', 'hook', 'ops-view', 'refactor'].map((kind) => `implement-${kind}`)].sort());
});

test('land takes every "How to finish" line of the brief and every merge rule of the drain note', () => {
  const brief = readFileSync(join(ROOT, 'ops/task_brief.mjs'), 'utf8');
  const finish = brief.slice(brief.indexOf("'## How to finish\\n' + ["), brief.indexOf('].map((l) => `- ${l}`)'))
    .split('\n').slice(1).filter((line) => !line.trim().startsWith('//')).join('\n');
  const lines = [...sourceLines('ops/task_brief.mjs', finish)].filter((line) => line.length > 40);
  assert.ok(lines.length >= 6, 'the brief section was found');
  const land = pinned('land');
  for (const line of [...lines, YOLO_POINTER]) assert.ok(land.includes(line), `land pins: ${line.slice(0, 60)}`);
  const note = readFileSync(join(ROOT, 'batches/DRAIN-NOTE.md'), 'utf8');
  // The note's headings pick a landing.authority's lines for a worker (ops/drain.mjs, noteSection): they are not rules.
  const merge = [...sourceLines('batches/DRAIN-NOTE.md', note)].filter((line) => !line.startsWith('Landing your pull request') && !line.startsWith('## '));
  assert.equal(merge.length, 5);
  for (const line of merge) assert.ok(land.includes(line), `land pins: ${line.slice(0, 60)}`);
});

test('each implement pack pins the text of every criterion its kind requires', () => {
  for (const kind of KINDS) {
    const rules = pinned(`implement-${kind}`);
    for (const { tag, text } of TEMPLATES[kind].required) assert.ok(rules.includes(text), `${kind}: ${tag}`);
  }
});

test('implement-bugfix pins systematic-debugging within the SessionStart byte cap and detects template drift', () => {
  const text = readFileSync(join(ROOT, 'packs', 'implement-bugfix.md'), 'utf8');
  const parsed = parsePack(text);
  const p = parsed.sections.Pinned;
  assert.equal(p.length, 8);
  assert.match(p.find((r) => r.id === 'R-ngbq').text, /\$ORBIT_HOME\/plugin\/skills\/systematic-debugging\/SKILL\.md.*boundary\/multi-process.*Claude, Codex, Antigravity/);
  assert.match(p.find((r) => r.id === 'R-imdf').text, /`systematic-debugging` mandatorily before any 2nd hypothesis attempt/);
  assert.ok(parsed.sections.Guidance.some((r) => r.id === 'R-sdbg' && r.text.includes('$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md')));
  // Failure mode: drifting templates/kinds/bugfix.md without updating packs/implement-bugfix.md fails lint.
  const driftedBugfix = readFileSync(join(ROOT, 'templates/kinds/bugfix.md'), 'utf8').replaceAll('systematic-debugging', 'other-skill');
  const errors = lintPacks({ 'implement-bugfix': text }, (src) => (src === 'templates/kinds/bugfix.md' ? driftedBugfix : null));
  assert.ok(errors.some((e) => e === 'implement-bugfix: R-ngbq is not byte-equal to any line of templates/kinds/bugfix.md'), JSON.stringify(errors));
  assert.ok(errors.some((e) => e === 'implement-bugfix: R-imdf is not byte-equal to any line of templates/kinds/bugfix.md'), JSON.stringify(errors));
});

test('implement-feature pins socrates-panel within the SessionStart byte cap and detects template drift', () => {
  const text = readFileSync(join(ROOT, 'packs', 'implement-feature.md'), 'utf8');
  const parsed = parsePack(text);
  const p = parsed.sections.Pinned;
  assert.equal(p.length, 8);
  assert.match(p.find((r) => r.id === 'R-spg1').text, /\$ORBIT_HOME\/plugin\/skills\/socrates-panel\/SKILL\.md.*panel check --require-rewrite/);
  assert.ok(parsed.sections.Guidance.some((r) => r.id === 'R-spnl' && r.text.includes('$ORBIT_HOME/plugin/skills/socrates-panel/SKILL.md')));
  // Failure mode: drifting templates/kinds/feature.md without updating packs/implement-feature.md fails lint.
  const driftedFeature = readFileSync(join(ROOT, 'templates/kinds/feature.md'), 'utf8').replaceAll('socrates-panel', 'other-skill');
  const errors = lintPacks({ 'implement-feature': text }, (src) => (src === 'templates/kinds/feature.md' ? driftedFeature : null));
  assert.ok(errors.some((e) => e === 'implement-feature: R-spg1 is not byte-equal to any line of templates/kinds/feature.md'), JSON.stringify(errors));
});

test('bughunt pins the ten rules from docs/research/bugbash-method.md and detects source drift', () => {
  const text = readFileSync(join(ROOT, 'packs', 'bughunt.md'), 'utf8');
  const parsed = parsePack(text);
  assert.equal(parsed.errors.length, 0, JSON.stringify(parsed.errors));
  assert.equal(parsed.sections.Pinned.length, 10);
  assert.equal(parsed.sections.Guidance.length, 5);
  for (const rule of parsed.sections.Pinned) {
    assert.equal(rule.source, 'docs/research/bugbash-method.md');
  }
  // Failure mode: drifting docs/research/bugbash-method.md without updating packs/bughunt.md fails lint.
  const driftedMethod = readFileSync(join(ROOT, 'docs/research/bugbash-method.md'), 'utf8')
    .replace('zero findings is a valid outcome', 'zero findings is an invalid outcome');
  const errors = lintPacks({ bughunt: text }, (src) => (src === 'docs/research/bugbash-method.md' ? driftedMethod : null));
  assert.ok(errors.some((e) => e === 'bughunt: R-bh10 is not byte-equal to any line of docs/research/bugbash-method.md'), JSON.stringify(errors));
});

// ── The lint, over hand-built packs ──

test('a well-formed pack passes, and parsePack gives each rule its id, source and text', () => {
  const text = pack(['- R-aaaa (source: a.md) One rule.'], ['- R-bbbb A preference.']);
  assert.deepEqual(lintPacks({ a: text }, () => '- One rule.\n'), []);
  assert.deepEqual(parsePack(text).sections, {
    Pinned: [{ id: 'R-aaaa', source: 'a.md', text: 'One rule.' }],
    Guidance: [{ id: 'R-bbbb', source: null, text: 'A preference.' }],
  });
});

test('a duplicate id fails, within a pack and across packs', () => {
  assert.deepEqual(lintPacks({ a: pack(['- R-aaaa One.', '- R-aaaa Two.']) }, noSource), ['a: duplicate id R-aaaa (also in a)']);
  assert.deepEqual(lintPacks({ a: pack(), b: pack(['- R-aaaa One.'], ['- R-cccc Other.']) }, noSource), ['b: duplicate id R-aaaa (also in a)']);
});

test('a missing section fails, each by name', () => {
  assert.deepEqual(lintPacks({ a: '# a\n\n## Guidance\n\n- R-bbbb A preference.\n' }, noSource), ['a: missing section "## Pinned"']);
  assert.deepEqual(lintPacks({ a: '# a\n\n## Pinned\n\n- R-aaaa One.\n' }, noSource), ['a: missing section "## Guidance"']);
});

test('a line in a section that is not an id-ed rule fails, and so does a section outside the two', () => {
  for (const row of ['- No id here.', 'Plain prose.', '- R-AAAA Upper case id.', '  - R-aaaa Indented.']) {
    assert.match(lintPacks({ a: pack([row]) }, noSource)[0], /^a: not a rule bullet with an R-id/, row);
  }
  assert.deepEqual(lintPacks({ a: `${pack()}\n## Notes\n\n- anything\n` }, noSource), ['a: unknown section "## Notes"']);
  assert.deepEqual(lintPacks({ a: `${pack()}\n## Pinned\n` }, noSource), ['a: duplicate section "## Pinned"']);
});

test('a pack of 12,000 bytes fails and one a byte smaller passes, counted in bytes', () => {
  assert.equal(PACK_MAX_BYTES, 12_000);
  const base = pack();
  const sized = (size) => `${'x'.repeat(size - Buffer.byteLength(base) - 1)}\n${base}`;
  assert.equal(Buffer.byteLength(sized(PACK_MAX_BYTES)), PACK_MAX_BYTES);
  assert.deepEqual(lintPacks({ a: sized(PACK_MAX_BYTES - 1) }, noSource), []);
  assert.deepEqual(lintPacks({ a: sized(PACK_MAX_BYTES) }, noSource), ['a: 12000 bytes, not under 12000']);
  const wide = `${'é'.repeat(6_000)}\n${base}`;
  assert.ok(wide.length < PACK_MAX_BYTES);
  assert.match(lintPacks({ a: wide }, noSource)[0], /not under 12000/);
});

test('a Pinned bullet that names a source must equal a line of it, to the byte', () => {
  const text = pack(['- R-aaaa (source: a.md) Merge when green.']);
  assert.deepEqual(lintPacks({ a: text }, () => '- Merge when green.\n'), []);
  for (const drifted of ['- Merge when green!\n', '- merge when green.\n', '- Merge  when green.\n', '- Merge when green. And more.\n']) {
    assert.deepEqual(lintPacks({ a: text }, () => drifted), ['a: R-aaaa is not byte-equal to any line of a.md'], drifted);
  }
});

test('a source that cannot be read fails, naming it; a Pinned bullet naming none and any Guidance bullet are not compared', () => {
  assert.deepEqual(lintPacks({ a: pack(['- R-aaaa (source: gone.md) One.']) }, noSource), ['a: R-aaaa names gone.md, which cannot be read']);
  assert.deepEqual(lintPacks({ a: pack(['- R-aaaa One.'], ['- R-bbbb (source: a.md) Reworded by Einstein.']) }, () => 'The original.\n'), []);
});

test('source lines: a wrapped Markdown item is one line, its marker off, and front-matter text counts', () => {
  const lines = sourceLines('a.md', '---\nrequired:\n  - tag: x\n    text: A required criterion.\n---\n\nA paragraph\nwrapped once.\n\n- A bullet\n  wrapped once.\n1. **Step.** Numbered\n   and wrapped.\n');
  for (const line of ['A required criterion.', 'A paragraph wrapped once.', 'A bullet wrapped once.', '**Step.** Numbered and wrapped.']) assert.ok(lines.has(line), line);
  assert.ok(!lines.has('A bullet'), 'half a wrapped item is not a line');
});

test('source lines: a module line gives its string literals with escapes decoded and ${...} as written', () => {
  const source = [
    "  \"Use the check's result.\",",
    "  'Say \"done\" when it\\'s done.',",
    '  ...(x ? [`Run \\`${task.mark_with} <id>\\` once.`] : []),',
  ].join('\n');
  const lines = sourceLines('a.mjs', source);
  for (const line of ["Use the check's result.", 'Say "done" when it\'s done.', 'Run `${task.mark_with} <id>` once.']) assert.ok(lines.has(line), line);
});

// ── A checkout ──

test('lintPackDir reports a checkout with no packs, and a pack gone from the required set, by name', () => {
  const root = mkdtempSync(join(tmpdir(), 'packs-'));
  try {
    assert.deepEqual(lintPackDir(root, ['feature']), ['land: missing packs/land.md', 'implement-feature: missing packs/implement-feature.md']);
    mkdirSync(join(root, 'packs'));
    writeFileSync(join(root, 'packs/land.md'), pack());
    assert.deepEqual(lintPackDir(root, ['feature']), ['implement-feature: missing packs/implement-feature.md']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('an edit to a source a pack names fails the lint on that checkout, until the pack follows', () => {
  const root = mkdtempSync(join(tmpdir(), 'packs-'));
  try {
    for (const dir of ['packs', 'templates', 'batches']) cpSync(join(ROOT, dir), join(root, dir), { recursive: true });
    mkdirSync(join(root, 'ops'));
    mkdirSync(join(root, 'plugin/lib'), { recursive: true });
    mkdirSync(join(root, 'docs/research'), { recursive: true });
    cpSync(join(ROOT, 'ops/task_brief.mjs'), join(root, 'ops/task_brief.mjs'));
    cpSync(join(ROOT, 'plugin/lib/autonomy.mjs'), join(root, 'plugin/lib/autonomy.mjs'));
    cpSync(join(ROOT, 'docs/research/bugbash-method.md'), join(root, 'docs/research/bugbash-method.md'));
    assert.deepEqual(lintPackDir(root, KINDS), []);
    const note = join(root, 'batches/DRAIN-NOTE.md');
    writeFileSync(note, readFileSync(note, 'utf8').replace('Finish after handoff; do not poll or merge.', 'Poll after handoff.'));
    const errors = lintPackDir(root, KINDS);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^land: R-[0-9a-z]{4} is not byte-equal to any line of batches\/DRAIN-NOTE\.md$/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
