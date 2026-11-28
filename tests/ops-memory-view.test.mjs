import './helpers/no-chain-env.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as memory from '../ops/memory_view.mjs';
import { validate, resolveConfig } from '../plugin/lib/config.mjs';
import { textCols, listWidth, paneWidth } from '../ops/backlog_view.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { ptyRunFixture } from './helpers/pty-run.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { sampleCalibration, timed as timedRaw, timedCalibrated, assertBudget } from './helpers/latency-calibration.mjs';
import { exited, spawnExited } from './helpers/child-status.mjs';

const root = join(import.meta.dirname, '..');
const cli = join(root, 'ops/memory_view.mjs');
const plain = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const topic = (name, description = 'when the service needs a restart') => `---\nname: ${name}\ndescription: ${description}\nmetadata:\n  type: procedural\n---\n` + Array.from({ length: 20 }, (_, i) => `topic line ${i + 1}`).join('\n') + '\n';
const fixture = (t, files, parent) => {
  const dir = mkdtempSync(join(parent ?? tmpdir(), 'orbit-memory-view-'));
  if (!parent) t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) { mkdirSync(join(dir, file, '..'), { recursive: true }); writeFileSync(join(dir, file), text); }
  return dir;
};
const build = (files, options = {}) => memory.buildMemoryView({ files: Object.fromEntries(Object.entries(files).map(([f, text]) => [f, { text }])), ...options });
const names = (view, lens) => memory.lensRows(view, lens).map(r => r.name);
const git = (dir, args, date) => {
  const r = spawnExited('git', ['-C', dir, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', ...args],
    { encoding: 'utf8', env: hermeticEnv({ GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }) });
  assert.equal(r.status, 0, r.stderr); return r.stdout;
};
const digest = dir => {
  const hash = createHash('sha256');
  const walk = (base, prefix = '') => { for (const f of readdirSync(base, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = `${prefix}${f.name}`; hash.update(rel);
    if (f.isDirectory()) walk(join(base, f.name), `${rel}/`); else if (f.isFile()) hash.update(readFileSync(join(base, f.name)));
  } }; walk(dir); return hash.digest('hex');
};

test('the cap band and Loaded lens follow both loader cuts, including UTF-8 bytes', t => {
  for (const [label, index, loaded] of [
    ['lines', '# Index\n## Procedural\n- [first](first.md) - when starting\n' + '\n'.repeat(197) + '- [last](last.md) - when stopping\n', ['first']],
    ['bytes', '# Index\n## Procedural\n- [first](first.md) - when starting\n' + 'é'.repeat(12800) + '\n- [last](last.md) - when stopping\n', ['first']],
    ['under', '# Index\n## Procedural\n- [first](first.md) - when starting\n- [last](last.md) - when stopping\n', ['first', 'last']],
  ]) {
    const dir = fixture(t, { 'MEMORY.md': index, 'first.md': topic('first'), 'last.md': topic('last', 'a different description') });
    const snapshot = memory.readMemorySnapshot(dir);
    const view = memory.buildMemoryView(snapshot);
    assert.deepEqual(names(view, 'loaded'), loaded, label);
    const lint = spawnExited(process.execPath, [join(root, 'plugin/scripts/memory-index-lint.mjs'), '--file', join(dir, 'MEMORY.md'), '--json'], { encoding: 'utf8' });
    assert.equal(lint.status, 0, lint.stderr);
    const facts = JSON.parse(lint.stdout);
    assert.equal(view.cap.cutLine, facts.cap.cutLine, label);
    assert.equal(view.cap.droppedRows, facts.droppedRows, label);
    const band = plain(memory.capBand(view));
    assert.match(band, /Index [█░]+● [\d.]+\/25 KB/);
    assert.match(band, /Lines [█░]+● \d+\/200/);
    if (loaded.length === 1) assert.match(band, /1 rows never loaded/); else assert.doesNotMatch(band, /rows never loaded/);
  }
});

test('all five lenses select their rows and Proposal exists only while an index waits', () => {
  const files = { 'MEMORY.md': '## Reference\n- [live](live.md) - when live\n', 'live.md': topic('live'),
    'MEMORY.inbox.md': '## Procedural\n- [pending](pending.md) - when pending\n', 'pending.md': topic('pending', 'unrelated inbox detail'),
    '_archive/ARCHIVE.old.md': '# archived list\n', '_archive/old.md': topic('old'),
    'MEMORY.proposed.md': '## Reference\n- [proposed](live.md) - when proposed\n', 'MEMORY.proposed.summary.md': '# proposal\n', '_archive/ARCHIVE.proposed.md': '# proposed archive\n' };
  const view = build(files);
  assert.deepEqual(view.lenses, ['loaded', 'inbox', 'attention', 'archive', 'proposal']);
  assert.deepEqual(names(view, 'loaded'), ['live']);
  assert.deepEqual(names(view, 'inbox'), ['pending']);
  assert.deepEqual(names(view, 'archive'), ['ARCHIVE.old.md', 'old']);
  assert.deepEqual(names(view, 'proposal'), ['proposed', 'MEMORY.proposed.summary.md', 'ARCHIVE.proposed.md']);
  assert.equal(memory.nextLens(view, 'loaded', -1), 'proposal');
  assert.equal(memory.nextLens(view, 'proposal', 1), 'loaded');
  delete files['MEMORY.proposed.md'];
  const absent = build(files);
  assert.deepEqual(absent.lenses, ['loaded', 'inbox', 'attention', 'archive']);
  assert.deepEqual(memory.lensRows(absent, 'proposal'), []);
  assert.equal(memory.nextLens(absent, 'archive', 1), 'loaded');
});

test('Attention emits one tagged row per reason; staleness defaults to six months and can be changed', () => {
  const files = { 'MEMORY.md': '## Procedural\n- [restart](restart.md) - ' + 'x'.repeat(81) + '\n- [missing](missing.md) - when missing\n' + '\n'.repeat(200) + '- [dropped](dropped.md) - when dropped\n',
    'restart.md': topic('restart service'), 'copy.md': topic('Restart Service!'), 'dropped.md': topic('dropped', 'unique detail') };
  const view = build(files, { lastChanges: { 'restart.md': '2026-03-12T00:00:00Z' }, now: '2026-10-12T00:00:00Z' });
  const reasons = memory.lensRows(view, 'attention').map(r => r.reason);
  for (const reason of ['✗ past the cut', '✗ dangling link', '· orphan file (no row)', '· hook over 80 chars', '· stale: unchanged 7 months', '· near-duplicate of Restart Service!']) assert.ok(reasons.includes(reason), reason);
  assert.equal(memory.lensRows(view, 'attention').filter(r => r.file === 'restart.md').length, 3);
  const configured = build(files, { lastChanges: { 'restart.md': '2026-03-12T00:00:00Z' }, now: '2026-10-12T00:00:00Z', staleMonths: 8 });
  assert.ok(memory.lensRows(configured, 'attention').every(r => !r.reason.includes('stale')));
});

test('Inbox shows each priority in rows and previews without adding metadata to hooks', () => {
  const view = build({ 'MEMORY.md': '# Index\n',
    'MEMORY.inbox.md': '## Feedback\n- [a](a.md) - when a <!-- priority: high -->\n'
      + '- [b](b.md) - when b\n- [c](c.md) - when c <!-- priority: low -->\n'
      + '- [d](d.md) - when d <!-- priority: normal -->\n',
    'a.md': topic('a'), 'b.md': topic('b'), 'c.md': topic('c'), 'd.md': topic('d') });
  const rows = memory.lensRows(view, 'inbox');
  assert.deepEqual(rows.map(r => r.priority), ['high', 'normal', 'low', 'normal']);
  assert.deepEqual(rows.map(r => r.hook), ['when a', 'when b', 'when c', 'when d']);
  for (const row of rows) {
    assert.match(plain(memory.rowsText(view, 'inbox')).split('\n').find(line => line.startsWith(`${row.id}\t`)),
      new RegExp(`priority: ${row.priority}`));
    assert.match(memory.previewText(view, row.id), new RegExp(`Priority: ${row.priority}`));
  }
});

test('preview wraps all metadata and twelve topic lines; full view reads every line and missing links explain why', () => {
  const view = build({ 'MEMORY.md': '## Procedural\n- [restart](restart.md) - when starting the very long service name\n- [missing](missing.md) - when missing\n', 'restart.md': topic('restart service') }, { lastChanges: { 'restart.md': '2026-09-12T00:00:00Z' } });
  const row = memory.lensRows(view, 'loaded')[0];
  const preview = memory.previewText(view, row.id, 26);
  for (const value of ['Section: Procedural', 'Name: restart', 'Hook: when starting', 'Type: procedural', 'Description:', 'Size:', 'Last change (git):', '2026-09-12']) assert.ok(preview.includes(value), value);
  assert.ok(preview.split('\n').every(line => textCols(line) <= 26));
  assert.match(preview, /topic line 6/); // six front-matter lines + six content lines
  assert.doesNotMatch(preview, /topic line 7/);
  assert.match(memory.fullText(view, row.id, 26), /topic line 20/);
  assert.match(memory.previewText(view, memory.lensRows(view, 'loaded')[1].id, 80), /✗ dangling link/);
  assert.match(memory.fullText(view, memory.lensRows(view, 'loaded')[1].id, 80), /No readable topic/);
});

test('no index gives useful startup guidance, even when the directory does not exist', t => {
  const dir = fixture(t, {});
  const view = memory.buildMemoryView(memory.readMemorySnapshot(join(dir, 'absent')));
  assert.match(memory.headerText(view, 'loaded', 80), /No MEMORY.md index/);
  assert.match(memory.rowsText(view, 'loaded'), /Write the topic file/);
  assert.match(memory.previewText(view, 'help', 80), /name, description, metadata.type/);
  assert.match(memory.fullText(view, 'help', 80), /docs\/MEMORY.md step 1/);
});

test('snapshot and every browser command read without changing the memory repo; escaping links stay unreadable', t => {
  const dir = fixture(t, { 'MEMORY.md': '## Procedural\n- [live](live.md) - when live\n- [escape](escape.md) - when escaping\n', 'live.md': topic('live') });
  git(dir, ['init', '-q', '-b', 'main']); git(dir, ['config', 'maintenance.auto', 'false']); git(dir, ['config', 'gc.auto', '0']);
  git(dir, ['add', '.']); git(dir, ['commit', '-qm', 'fixture'], '2026-02-12T00:00:00Z');
  const outside = fixture(t, { 'outside.md': 'outside content must not be read' });
  symlinkSync(join(outside, 'outside.md'), join(dir, 'escape.md'));
  const before = digest(dir);
  const snapshot = memory.readMemorySnapshot(dir);
  assert.equal(new Date(snapshot.lastChanges['live.md']).toISOString(), '2026-02-12T00:00:00.000Z');
  assert.equal(snapshot.files['escape.md'], undefined);
  const view = memory.buildMemoryView(snapshot);
  for (const lens of view.lenses) {
    memory.rowsText(view, lens); memory.headerText(view, lens, 40);
    for (const r of memory.lensRows(view, lens)) { memory.previewText(view, r.id, 30); memory.fullText(view, r.id, 30); }
  }
  const env = hermeticEnv({ OPS_MEMORY_DIR: dir }); delete env.NO_COLOR;
  const cache = fixture(t, {});
  for (const command of ['snapshot', 'rows', 'header', 'preview', 'full', 'next', 'draw']) {
    const r = spawnExited(process.execPath, [cli, command, '--id', '0', '--lens', 'attention', '--cache', cache, '--cols', '120'], { encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /outside content/);
  }
  for (const file of readdirSync(cache)) assert.doesNotMatch(readFileSync(join(cache, file), 'utf8'), /outside content/, file);
  assert.equal(digest(dir), before);
});

test('memory.staleMonths is validated and resolved, with six months as the default', () => {
  const config = { orbit: 1, name: 'demo', branches: { base: 'main', protected: ['main'] } };
  assert.equal(resolveConfig(config, '/fixture').memory.staleMonths, 6);
  config.memory = { staleMonths: 9 };
  assert.deepEqual(validate(config), []);
  assert.equal(resolveConfig(config, '/fixture').memory.staleMonths, 9);
  for (const value of [0, -1, 1.5, '6', null]) { config.memory.staleMonths = value; assert.ok(validate(config).some(e => e.startsWith('memory.staleMonths:'))); }
  config.memory = { staleMonth: 6 }; assert.ok(validate(config).some(e => e.startsWith('memory.staleMonth:')));
});

const NO_ZSH = spawnSync('zsh', ['--version']).status !== 0;
test('MEMORY wiring binds browsing and existing actions, preserving proposal o and typed swap', () => {
  const source = readFileSync(join(root, 'ops/ops_menu.zsh'), 'utf8');
  const body = source.match(/^_ops_memory\(\) \{[\s\S]*?^\}/m)[0];
  // The browser filters on typed text, so its actions are chords: a bare c, r or s fired while filtering. Each action
  // has a ctrl chord, which every terminal delivers, beside the alt chord that needs Option-as-Alt (BF-MV8ZQSFVSX1Y:
  // in Ghostty's `macos-option-as-alt = left` the right Option key typed ç, so the operator's presses did nothing).
  for (const key of ['tab:transform', 'shift-tab:transform', 'enter:execute', 'alt-c:execute', 'alt-r:execute', 'alt-s:execute',
    'ctrl-t:trigger(alt-c)', 'ctrl-v:trigger(alt-r)', 'ctrl-s:trigger(alt-s)']) assert.ok(body.includes(key), key);
  assert.match(body, /--keys='enter read topic,ctrl-t alt-c consolidate,ctrl-v alt-r review,ctrl-s alt-s swap,tab next lens,shift-tab previous lens,ctrl-r rescan,esc back'/);
  for (const key of ['ctrl-t', 'ctrl-v', 'ctrl-s', 'ctrl-r']) assert.equal(body.match(new RegExp(`--bind="${key}:`, 'g'))?.length, 1, `${key} is bound once, to one action`);
  assert.doesNotMatch(body, /--bind="[crs]:/);
  assert.match(body, /FZF_PREVIEW_COLUMNS/);
  assert.match(source, /o:transform-header:node .*open_file\.mjs --bar --memory-root/);
  assert.match(source, /memory-swap\.mjs.*--dir/);
});

test('real zsh opens the Loaded browser against OPS_MEMORY_DIR and renders full topics read-only', { skip: NO_ZSH }, t => {
  const dir = fixture(t, { 'MEMORY.md': '## Reference\n- [fixture topic](fixture.md) - when investigating\n', 'fixture.md': topic('fixture topic', 'a fixture description') });
  const before = digest(dir);
  const shell = `source "$OPS_DIR/ops_menu.zsh"\nsource "$OPS_DIR/style.sh"\nops_result() { :; }\nfzf() { :; }\nops_fzf() { printf 'ARGS:%s\\n' "$@" >> "$MEM_TEST_CACHE/calls"; cat >> "$MEM_TEST_CACHE/calls"; return 130; }\n_ops_memory\n_ops_memory_open "$MEM_TEST_CACHE" 0`;
  const cache = fixture(t, { 'snapshot.json': JSON.stringify(memory.readMemorySnapshot(dir)) });
  const r = spawnExited('zsh', ['-f', '-c', shell], { encoding: 'utf8', env: hermeticEnv({ OPS_DIR: join(root, 'ops'), ORBIT_HOME: root, ORBIT_MAIN: root, OPS_MEMORY_DIR: dir, MEM_TEST_CACHE: cache }), timeout: 10000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const output = readFileSync(join(cache, 'calls'), 'utf8');
  assert.match(plain(output), /Loaded/);
  assert.match(plain(output), /fixture topic/);
  assert.match(plain(output), /topic line 20/);
  assert.match(output, /--preview=sh .*ops_view\.sh task .* \|\| node .*memory_view\.mjs preview/);
  assert.equal(digest(dir), before);
});

test('Attention includes an invalid inbox hook even for a topic already in the index', () => {
  const view = build({ 'MEMORY.md': '## Reference\n- [live](live.md) - when live\n', 'live.md': topic('live'),
    'MEMORY.inbox.md': '## Reference\n- [live](live.md) - ' + 'x'.repeat(81) + '\n' });
  const rows = memory.lensRows(view, 'attention').filter(row => row.reason === '· hook over 80 chars');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].file, 'live.md');
});

test('local topic edits suppress stale commit dates and preview reports the uncommitted change', t => {
  const dir = fixture(t, { 'MEMORY.md': '## Reference\n- [live](live.md) - when live\n', 'live.md': topic('live') });
  git(dir, ['init', '-q', '-b', 'main']); hermeticGit(dir); git(dir, ['add', '.']); git(dir, ['commit', '-qm', 'fixture'], '2026-02-12T00:00:00Z');
  writeFileSync(join(dir, 'live.md'), topic('live', 'updated now'));
  const view = memory.buildMemoryView(memory.readMemorySnapshot(dir));
  assert.ok(memory.lensRows(view, 'attention').every(row => !row.reason.includes('stale')));
  assert.match(memory.previewText(view, '0', 80), /uncommitted changes/);
});

test('real zsh lens transforms wrap backwards and forwards before reloading rows and header', { skip: NO_ZSH }, t => {
  const dir = fixture(t, { 'MEMORY.md': '## Reference\n- [live](live.md) - when live\n', 'live.md': topic('live'), '_archive/old.md': '# history\n' });
  const cache = fixture(t, { 'snapshot.json': JSON.stringify(memory.readMemorySnapshot(dir)), lens: 'loaded\n' });
  const shell = `source "$OPS_DIR/ops_menu.zsh"\n_ops_memory_rows "$MEM_TEST_CACHE" prev\ncat "$MEM_TEST_CACHE/lens" "$MEM_TEST_CACHE/header" "$MEM_TEST_CACHE/rows"\n_ops_memory_rows "$MEM_TEST_CACHE" next\ncat "$MEM_TEST_CACHE/lens" "$MEM_TEST_CACHE/header" "$MEM_TEST_CACHE/rows"`;
  const r = spawnExited('zsh', ['-f', '-c', shell], { encoding: 'utf8', env: hermeticEnv({ OPS_DIR: join(root, 'ops'), ORBIT_HOME: root, ORBIT_MAIN: root, OPS_MEMORY_DIR: dir, MEM_TEST_CACHE: cache }), timeout: 10000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.match(plain(r.stdout), /archive\n[\s\S]*\[Archive\][\s\S]*old.md/);
  assert.match(plain(r.stdout), /loaded\n[\s\S]*\[Loaded\][\s\S]*Reference · live/);
  assert.match(r.stdout, /transform-header\(cat .+\)\+reload-sync\(cat .+\)\+refresh-preview/);
});

test('MEMORY swap keeps the live refusal in the browser bar after alt-s refreshes', { skip: NO_ZSH }, t => {
  const base = mkdtempSync(join(tmpdir(), 'memory-swap-pty-'));
  const terminal = ptyRunFixture(base);
  t.after(terminal.cleanup);
  const sha = createHash('sha256').update('').digest('hex');
  const dir = fixture(t, { 'MEMORY.md': '## Reference\n- [live](live.md) - when live\n', 'live.md': topic('live'),
    'MEMORY.proposed.md': '## Reference\n- [live](live.md) - when live\n', '_archive/ARCHIVE.proposed.md': '# archive\n',
    'MEMORY.proposed.summary.md': `test "$(cat MEMORY.inbox.md 2>/dev/null | shasum -a 256 | cut -d' ' -f1)" = "${sha}"\ncp MEMORY.md _archive/MEMORY.2026-10-05.md\n` }, base);
  const project = fixture(t, { '.orbit/config.json': JSON.stringify({ orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] } }) }, base);
  git(dir, ['init', '-q']); hermeticGit(dir); git(project, ['init', '-q']); hermeticGit(project);
  const cache = fixture(t, { 'snapshot.json': JSON.stringify(memory.readMemorySnapshot(dir)), lens: 'loaded\n' }, base);
  const facts = fixture(t, { 'procs.json': '[]', 'runs/browser-run/run.json': JSON.stringify({ plan_snapshot: { units: [] } }),
    'runs/browser-run/log.jsonl': JSON.stringify({ event: 'supervisor-start', pid: process.pid, ts: new Date().toISOString() }) + '\n' }, base);
  const before = digest(dir);
  const shell = 'source "$OPS_DIR/ops_menu.zsh"\nops_result() { :; }\n_ops_memory_swap "$MEM_TEST_CACHE" || :\n_ops_memory_rows "$MEM_TEST_CACHE" refresh';
  const r = spawnExited('zsh', ['-f', '-c', shell], { encoding: 'utf8', env: { ...withoutOrbitEnv(), OPS_DIR: join(root, 'ops'),
    ORBIT_HOME: root, ORBIT_MAIN: project, OPS_MEMORY_DIR: dir, MEM_TEST_CACHE: cache, CHAIN_RUNS_DIR: join(facts, 'runs'),
    OPS_PROCS: join(facts, 'procs.json'), OPS_CLAUDE_SESSIONS: join(facts, 'sessions'), OPS_CLAUDE_PROJECTS: join(facts, 'projects') }, timeout: 10000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(join(cache, 'header'), 'utf8'), /quiet point.*browser-run.*swap live/);
  assert.equal(digest(dir), before);

  // A real terminal still reaches the prompt through tee, with the live names visible first.
  const pty = exited(terminal.run(['Type swap live', 'swap\\n', 'zsh', '-f', '-c', shell],
    { encoding: 'utf8', env: { ...withoutOrbitEnv(), OPS_DIR: join(root, 'ops'), ORBIT_HOME: root, ORBIT_MAIN: project,
      OPS_MEMORY_DIR: dir, MEM_TEST_CACHE: cache, CHAIN_RUNS_DIR: join(facts, 'runs'), OPS_PROCS: join(facts, 'procs.json'),
      OPS_CLAUDE_SESSIONS: join(facts, 'sessions'), OPS_CLAUDE_PROJECTS: join(facts, 'projects'), OPS_PTY_TIMEOUT: '8' }, timeout: 12000 }));
  assert.equal(pty.status, 0, pty.stdout + pty.stderr);
  assert.match(pty.stdout, /browser-run[\s\S]*Type swap live[\s\S]*not confirmed/);
  assert.match(readFileSync(join(cache, 'header'), 'utf8'), /quiet point.*browser-run.*swap live/);
  assert.equal(digest(dir), before);
});

test('topic previews and full views preserve code indentation and internal whitespace', () => {
  const content = 'def example():\n    value = "two  spaces"\n    return value\n';
  const view = build({ 'MEMORY.md': '## Reference\n- [code](code.md) - when coding\n', 'code.md': content });
  assert.ok(memory.fullText(view, '0', 80).includes(content.trimEnd()));
  assert.ok(memory.previewText(view, '0', 80).includes(content.trimEnd()));
});

test('the narrow cap band retains its measurements and every lens name without clipping', () => {
  const view = build({ 'MEMORY.md': '## Reference\n- [live](live.md) - when live\n', 'live.md': topic('live') });
  const header = plain(memory.headerText(view, 'loaded', 26));
  assert.ok(header.split('\n').every(line => textCols(line) <= 26));
  for (const value of ['/25 KB', '2/200', 'cut at line 2', '[Loaded]', 'Inbox', 'Attention', 'Archive']) assert.ok(header.replace(/\s+/g, ' ').includes(value), value);
});

test('narrow rows retain the whole topic name and hook as searchable hidden fields', () => {
  const view = build({ 'MEMORY.md': '## Reference\n- [a long topic name with unique ending](live.md) - when investigating the incident\n', 'live.md': topic('live') });
  const row = memory.rowsText(view, 'loaded', 12).split('\t');
  assert.ok(row[1].includes('unique ending'));
  assert.ok(row[1].includes('when investigating the incident'));
  assert.ok(textCols(row[2]) <= 12);
  const source = readFileSync(join(root, 'ops/ops_menu.zsh'), 'utf8').match(/^_ops_memory\(\) \{[\s\S]*?^\}/m)[0];
  assert.match(source, /--with-nth=3\.\. --nth=2/);
});

// ── The drawn files, the sh serving and the fallback (EN-MVPY97X8S26W; the budgets of docs/OPS-MENU.md, MEMORY) ──
// A lens key was `transform:source agents.zsh; _ops_memory_rows … next` (a zsh sourcing the shell layer, then node, per
// key, with fzf holding the input meanwhile) and the preview a node start per row (docs/research/ops-latency.md).
// Now every draw (the first, ctrl-r, a resize, a lens key's fallback) leaves every lens and every row's preview in the
// view cache, and tab, shift-tab and the preview are ops_view.sh lens and task over those files, as BACKLOG's are.
// The timing case follows tests/ops-latency.test.mjs: the median of at least 20 runs, the baseline printed beside
// it, with independent Node controls bracketing every shell sample (idle: under 100 ms).

const VIEW_SH = join(root, 'ops/ops_view.sh');
const BUDGET = { lens: 60, preview: 60 };   // ms; the operator's BACKLOG budgets of 2026-10-27
const RUNS = 25;
const ms = x => `${x.toFixed(1)} ms`;
const timed = (n, cmd, args, env = hermeticEnv()) => timedRaw(n, cmd, args, { env });
const measured = (n, cmd, args, env) => timedCalibrated(n, cmd, args, { env });
const report = (path, baseline, result, budget) =>
  console.log(`  ${path}: baseline ${ms(baseline.median)} (min ${ms(baseline.min)}) → ${ms(result.median)} (min ${ms(result.min)}, max ${ms(result.max)}), budget ${budget} ms ×${result.calibration.scale}; control ${ms(result.calibration.nodeStart)}, normalized ${ms(result.calibration.normalizedMedian)}`);
/** A node first on PATH that records the call and fails: the served paths must never reach it. */
function nodeShim(t) {
  const dir = fixture(t, {}), bin = join(dir, 'bin'), log = join(dir, 'node-calls.log');
  mkdirSync(bin); writeFileSync(join(bin, 'node'), `#!/bin/sh\nprintf '%s\\n' "$*" >> ${JSON.stringify(log)}\nexit 97\n`, { mode: 0o755 });
  return { env: hermeticEnv({ PATH: `${bin}:${process.env.PATH}` }), calls: () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []) }; // path-allow: sh, sed and awk render the cached memory view while node is a refusal stub
}
const fiveLenses = () => ({ 'MEMORY.md': '## Reference\n- [live](live.md) - when live\n- [other](other.md) - when other\n', 'live.md': topic('live'), 'other.md': topic('other', 'another description entirely'),
  'MEMORY.inbox.md': '## Procedural\n- [pending](pending.md) - when pending <!-- priority: high -->\n', 'pending.md': topic('pending', 'unrelated inbox detail'),
  '_archive/ARCHIVE.old.md': '# archived list\n', '_archive/old.md': topic('old'),
  'MEMORY.proposed.md': '## Reference\n- [proposed](live.md) - when proposed\n', 'MEMORY.proposed.summary.md': '# proposal\n', '_archive/ARCHIVE.proposed.md': '# proposed archive\n' });
const read = (dir, file) => readFileSync(join(dir, file), 'utf8');

test('draw leaves every lens, every row\'s preview at the pane width and the lens order in the view cache', t => {
  const files = fiveLenses();
  const view = build(files);
  const cache = fixture(t, { lens: 'loaded\n' });
  assert.equal(memory.drawMemoryView(view, cache, { lens: 'loaded', cols: 200 }), 'loaded');
  assert.deepEqual(read(cache, 'lenses'), 'loaded\ninbox\nattention\narchive\nproposal\n');
  assert.equal(read(cache, 'pwidth'), `${paneWidth(200)}\n`);
  assert.equal(paneWidth(200), 118, 'the pane width ops_fzf gives a 200-column terminal (as _ops_pane_width)');
  for (const lens of view.lenses) {
    const rows = memory.rowsText(view, lens, listWidth(200));
    assert.equal(read(cache, `rows.${lens}`), rows ? `${rows}\n` : '', lens);
    assert.equal(read(cache, `header.${lens}`), `${memory.headerText(view, lens, listWidth(200))}\n`, lens);
  }
  assert.ok(view.entities.length >= 6);
  for (const row of view.entities) assert.equal(read(cache, `preview.${row.id}`), `${memory.previewText(view, row.id, 118)}\n`, row.id);
  assert.equal(read(cache, 'lens'), 'loaded\n');
  assert.equal(read(cache, 'rows'), read(cache, 'rows.loaded'));
  assert.equal(read(cache, 'header'), read(cache, 'header.loaded'));
  // a lens key's fallback steps the lens as nextLens does and draws it on screen; a swap refusal ends every header
  writeFileSync(join(cache, 'swap-refusal'), 'memory-swap: refused for the test\n');
  assert.equal(memory.drawMemoryView(view, cache, { lens: 'loaded', cols: 200, step: 'prev' }), 'proposal');
  assert.equal(read(cache, 'lens'), 'proposal\n');
  assert.equal(read(cache, 'rows'), read(cache, 'rows.proposal'));
  for (const lens of view.lenses) assert.ok(read(cache, `header.${lens}`).endsWith(`${memory.headerText(view, lens, listWidth(200))}\nmemory-swap: refused for the test\n`), lens);
  assert.ok(read(cache, 'header').endsWith('memory-swap: refused for the test\n'));
  // the swap took the proposal: the next draw normalises the lens back to Loaded, and the lens order no longer reaches
  // the Proposal files it drew before (the draw deletes nothing: memory-workflow-contract.test.mjs)
  delete files['MEMORY.proposed.md'];
  assert.equal(memory.drawMemoryView(build(files), cache, { lens: 'proposal', cols: 200 }), 'loaded');
  assert.equal(read(cache, 'lenses'), 'loaded\ninbox\nattention\narchive\n');
  assert.equal(read(cache, 'lens'), 'loaded\n');
  assert.ok(existsSync(join(cache, 'rows.proposal')));
  const back = spawnExited('sh', [VIEW_SH, 'lens', cache, 'prev'], { encoding: 'utf8' });
  assert.equal(back.status, 0, back.stderr);
  assert.equal(read(cache, 'lens'), 'archive\n');
  // no index: the help row's preview is drawn too
  const bare = build({});
  memory.drawMemoryView(bare, cache, { lens: 'loaded', cols: 200 });
  assert.match(read(cache, 'preview.help'), /name, description, metadata.type/);
  assert.match(read(cache, 'rows.loaded'), /^help\t/);
});

test('sibling timing calibration follows rising load after calibration', () => {
  for (const budget of [BUDGET.lens, BUDGET.preview]) {
    const samples = Array.from({ length: RUNS }, () => ({ elapsed: budget * 1.2, before: 180, after: 180 }));
    assertBudget({ median: budget * 1.2, calibration: sampleCalibration({ initial: 78, samples }) }, budget, 'later contention');
  }
});

test('sibling timing calibration rejects an idle overrun after falling load', () => {
  for (const budget of [BUDGET.lens, BUDGET.preview]) {
    const samples = Array.from({ length: RUNS }, () => ({ elapsed: budget * 1.2, before: 78, after: 78 }));
    assert.throws(() => assertBudget({ median: budget * 1.2, calibration: sampleCalibration({ initial: 250, samples }) }, budget, 'later idle'), /exceeds/);
  }
});

test('sibling timing calibration rejects missing, malformed and failed MEMORY controls', () => {
  const rows = () => Array.from({ length: RUNS }, () => ({ elapsed: 72, before: 78, after: 78 }));
  assert.throws(() => assertBudget({ median: 72, calibration: sampleCalibration({ samples: rows() }) }, BUDGET.preview, 'idle MEMORY'), /exceeds/);
  for (const samples of [undefined, [], Array(RUNS)]) assert.throws(() => sampleCalibration({ samples }), /timing calibration/);
  for (const key of ['before', 'after']) for (const value of [undefined, NaN, 0, '180']) {
    const samples = rows(); samples[12][key] = value;
    assert.throws(() => sampleCalibration({ samples }), /finite positive/);
  }
  let call = 0;
  assert.throws(() => timedCalibrated(RUNS, 'sh', [], {}, () => ({ median: 180,
    last: { status: call++ === 2 ? 1 : 0 } })), /calibration subprocess failed/);
});

test('tab, shift-tab and the preview are sh over the drawn files, in under 60 ms with no node; the fallback covers the rest', t => {
  // the wiring: the lens keys and the preview try ops_view.sh first and fall back to memory_view.mjs
  const body = readFileSync(join(root, 'ops/ops_menu.zsh'), 'utf8').match(/^_ops_memory\(\) \{[\s\S]*?^\}/m)[0];
  assert.match(body, /--bind="tab:transform:\$view lens \$\{\(q\)c\} next \|\| \{ \$src; _ops_memory_rows \$\{\(q\)c\} next; \}"/);
  assert.match(body, /--bind="shift-tab:transform:\$view lens \$\{\(q\)c\} prev \|\| \{ \$src; _ops_memory_rows \$\{\(q\)c\} prev; \}"/);
  assert.match(body, /--preview="\$view task \$\{\(q\)c\} \{1\} \\\$FZF_PREVIEW_COLUMNS \|\| node \$\{\(q\)OPS_DIR\}\/memory_view\.mjs preview --snapshot \$\{\(q\)c\}\/snapshot\.json --id \{1\} --width \\\$FZF_PREVIEW_COLUMNS"/);
  const viewSrc = readFileSync(VIEW_SH, 'utf8');
  for (const fn of ['lens', 'task']) assert.doesNotMatch(viewSrc.match(new RegExp(`^${fn}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))[1], /\bnode\b/, `${fn} starts no node`);
  // a drawn cache: sixty loaded topics, an inbox, an archive and a proposal, drawn as the view's first draw does
  const dir = fixture(t, Object.fromEntries([['MEMORY.md', '## Procedural\n' + Array.from({ length: 60 }, (_, i) => `- [topic ${i}](t${i}.md) - when thing ${i} happens`).join('\n') + '\n'],
    ...Array.from({ length: 60 }, (_, i) => [`t${i}.md`, topic(`topic ${i}`, `unique description ${i} of the topic`)]),
    ['MEMORY.inbox.md', '## Feedback\n- [pending](t3.md) - when pending\n'], ['_archive/old.md', '# history\n'],
    ['MEMORY.proposed.md', '## Procedural\n- [topic 1](t1.md) - when proposed\n']]));
  const cache = fixture(t, { 'snapshot.json': JSON.stringify(memory.readMemorySnapshot(dir)), lens: 'loaded\n' });
  const env = hermeticEnv({ OPS_MEMORY_DIR: dir });
  const draw = (...args) => spawnExited(process.execPath, [cli, 'draw', '--snapshot', join(cache, 'snapshot.json'), '--cache', cache, '--cols', '200', ...args], { encoding: 'utf8', env });
  const t0 = performance.now();
  const first = draw('--lens', 'loaded');
  assert.equal(first.status, 0, first.stderr);
  console.log(`  MEMORY first draw (60 topics; every lens and preview): ${ms(performance.now() - t0)}`);
  const pane = read(cache, 'pwidth').trim();
  assert.equal(pane, '118');
  const shim = nodeShim(t);
  // the lens keys: the fallback path (node draw --step) is the baseline; where zsh is, the former transform too
  const baseline = timed(5, process.execPath, [cli, 'draw', '--snapshot', join(cache, 'snapshot.json'), '--cache', cache, '--cols', '200', '--lens', 'loaded', '--step', 'next'], env);
  assert.equal(baseline.last.status, 0, baseline.last.stderr);
  if (!NO_ZSH) {
    const former = timed(5, 'zsh', ['-f', '-c', `source "$OPS_DIR/agents.zsh"; _ops_memory_rows "$1" next`, 'zsh', cache], { ...env, OPS_DIR: join(root, 'ops'), ORBIT_HOME: root, ORBIT_MAIN: root, FZF_COLUMNS: '200' });
    assert.equal(former.last.status, 0, former.last.stderr);
    console.log(`  MEMORY lens switch, the fallback as fzf runs it (zsh sourcing agents.zsh, then memory_view.mjs draw): ${ms(former.median)}`);
  }
  writeFileSync(join(cache, 'lens'), 'loaded\n');
  const next = measured(RUNS, 'sh', [VIEW_SH, 'lens', cache, 'next'], shim.env);
  assert.equal(next.last.status, 0, next.last.stderr);
  const prev = measured(RUNS, 'sh', [VIEW_SH, 'lens', cache, 'prev'], shim.env);
  assert.equal(prev.last.status, 0, prev.last.stderr);
  report('MEMORY lens switch, tab (memory_view.mjs draw --step next → ops_view.sh lens)', baseline, next, BUDGET.lens);
  report('MEMORY lens switch, shift-tab', baseline, prev, BUDGET.lens);
  assertBudget(next, BUDGET.lens, 'next');
  assertBudget(prev, BUDGET.lens, 'prev');
  // what a key shows: the lens it stepped to in the drawn order (Proposal included while it waits), wrapping both ways
  writeFileSync(join(cache, 'lens'), 'loaded\n');
  const step = how => { const r = spawnExited('sh', [VIEW_SH, 'lens', cache, how], { encoding: 'utf8', env: shim.env }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const seen = [];
  for (let i = 0; i < 5; i++) { step('next'); seen.push(read(cache, 'lens').trim()); }
  assert.deepEqual(seen, ['inbox', 'attention', 'archive', 'proposal', 'loaded']);
  assert.equal(step('prev'), `transform-header(cat '${cache}/header.proposal')+reload-sync(cat '${cache}/rows.proposal')+refresh-preview`);
  assert.equal(step('prev'), `transform-header(cat '${cache}/header.archive')+reload-sync(cat '${cache}/rows.archive')+refresh-preview`);
  assert.equal(read(cache, 'rows.loaded').trim().split('\n').length, 60);
  assert.equal(read(cache, 'rows.loaded'), spawnSync(process.execPath, [cli, 'rows', '--snapshot', join(cache, 'snapshot.json'), '--lens', 'loaded', '--cols', '200'], { encoding: 'utf8', env }).stdout, 'the drawn rows are what the fallback draws at that width');
  // the preview: served from the draw at the pane width, the same text the fallback draws
  const id = memory.lensRows(memory.buildMemoryView(JSON.parse(read(cache, 'snapshot.json'))), 'loaded')[7].id;
  const previewBaseline = timed(5, process.execPath, [cli, 'preview', '--snapshot', join(cache, 'snapshot.json'), '--id', id, '--width', pane], env);
  assert.equal(previewBaseline.last.status, 0, previewBaseline.last.stderr);
  const served = measured(RUNS, 'sh', [VIEW_SH, 'task', cache, id, pane], shim.env);
  assert.equal(served.last.status, 0, served.last.stderr);
  assert.equal(served.last.stdout, previewBaseline.last.stdout);
  assert.match(served.last.stdout, /Name: topic 7/);
  report('MEMORY row preview (memory_view.mjs preview → ops_view.sh task)', previewBaseline, served, BUDGET.preview);
  assertBudget(served, BUDGET.preview, 'served');
  assert.deepEqual(shim.calls(), [], 'no node ran in any served key or preview');
  // the fallback: a cache the draw has not left (no lenses, no rows.<lens>), another pane width, an id with no file
  const cold = fixture(t, { lens: 'inbox\n' });
  const r = spawnExited('sh', [VIEW_SH, 'lens', cold, 'next'], { encoding: 'utf8', env: shim.env });
  assert.equal(`${r.status} ${r.stdout}`, '1 '); assert.equal(read(cold, 'lens'), 'inbox\n');
  for (const [args, why] of [[[id, String(Number(pane) + 1)], 'another width'], [['999', pane], 'no such preview'], [['../x', pane], 'a path, not an id'], [['', pane], 'no id']]) {
    const f = spawnExited('sh', [VIEW_SH, 'task', cache, ...args], { encoding: 'utf8', env: shim.env });
    assert.equal(`${f.status} ${f.stdout}`, '1 ', `${why}: nothing, exit 1, so the binding falls back to memory_view.mjs`);
  }
  // the fallback for the same keys gives the same answers, and a draw writes only the cache
  const before = digest(dir);
  const fb = spawnExited(process.execPath, [cli, 'preview', '--snapshot', join(cache, 'snapshot.json'), '--id', id, '--width', String(Number(pane) + 1)], { encoding: 'utf8', env });
  assert.equal(fb.status, 0); assert.match(fb.stdout, /Name: topic 7/);
  assert.equal(draw('--lens', 'archive', '--step', 'next').stdout.trim(), 'proposal');
  assert.equal(read(cache, 'lens'), 'proposal\n');
  assert.equal(digest(dir), before);
});
