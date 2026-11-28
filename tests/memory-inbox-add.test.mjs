// Executable spec for plugin/scripts/memory-inbox-add.mjs and the shared validator.
// Hermetic: every test builds its own fake memory
// directory under tmpdir; the live ~/.claude memory directory is never touched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, linkSync, cpSync, symlinkSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  validateRow, validateInboxText, renderRow, SECTIONS, ROW_MAX_BYTES, HOOK_MAX_CHARS, INBOX_FILE,
} from '../plugin/scripts/memory-row-validator.mjs';
import { addInboxRow, LOCK_FILE } from '../plugin/scripts/memory-inbox-add.mjs';
import { preflight } from '../plugin/scripts/memory-swap.mjs';
import { removeTree } from './helpers/remove-tree.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

// Every add makes the fake memory folder its own git repository (plugin/scripts/memory-init.mjs), so git
// needs an identity and must run no hooks: one hermetic global config for the whole file, inherited by
// every spawned CLI and by the in-process API tests.
const GIT_HOME = mkdtempSync(join(tmpdir(), 'oc-inbox-git-'));
writeFileSync(join(GIT_HOME, 'gitconfig'), '[user]\n\tname = memory-inbox-add test\n\temail = memory-inbox-add-test@example.invalid\n'
  + '[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n[core]\n\thooksPath = /dev/null\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
for (const k of Object.keys(process.env)) if (k.startsWith('GIT_')) delete process.env[k];
process.env.GIT_CONFIG_GLOBAL = join(GIT_HOME, 'gitconfig');
process.env.GIT_CONFIG_NOSYSTEM = '1';
/** A child's environment: hermeticEnv, this file's git identity, then extra. */
const childEnv = (extra = {}) => hermeticEnv({ GIT_CONFIG_GLOBAL: process.env.GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM: '1', ...extra });
process.on('exit', () => rmSync(GIT_HOME, { recursive: true, force: true }));

const CLI = new URL('../plugin/scripts/memory-inbox-add.mjs', import.meta.url).pathname;

function fakeMemDir() {
  const base = mkdtempSync(join(tmpdir(), 'oc-inbox-'));
  const dir = join(base, '.claude/projects/-Users-someone-project/memory');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'procedural-a.md'), topic('a', 'Avoid trusting an unverified assumption'));
  writeFileSync(join(dir, 'procedural-b.md'), topic('b', 'Prefer a small reversible experiment'));
  writeFileSync(join(dir, 'feedback-c.md'), topic('c', 'Explain uncertain results clearly'));
  return { base, dir };
}
const goodRow = (dir, over = {}) => ({ section: 'Procedural', file: 'procedural-a.md', name: 'a', hook: 'when a happens', dir, ...over });
const inboxText = (dir) => (existsSync(join(dir, INBOX_FILE)) ? readFileSync(join(dir, INBOX_FILE), 'utf8') : null);
const run = (dir, args) => spawnExited(process.execPath, [CLI, '--memory-dir', dir, ...args], {
  encoding: 'utf8', env: childEnv({ HOME: join(dir, '../../../..'), CLAUDE_CONFIG_DIR: join(dir, '../../..') }),
});
// The fixture body cites a task id, so only the citation tests below see the body-citation warning.
const topic = (name, description, body = 'Lesson body, from T-AAAAAAAAAAAA.') => `---\nname: ${JSON.stringify(name)}\ndescription: ${JSON.stringify(description)}\nmetadata:\n  type: feedback\n---\n${body}\n`;
const capture = (dir, extra = []) => run(dir, ['--section', 'Feedback', '--file', 'feedback-c.md', '--name', 'c', '--hook', 'when explaining results', ...extra]);

// A unit drafts inside its worktree; only inbox-add writes the destination memory folder.
test('cli: topic-file publishes a worktree lesson and queues its row under temporary HOME', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = join(base, 'worktree-lesson.md');
  const text = topic('Uncertain assumptions', 'Check uncertainty before acting');
  writeFileSync(source, text);
  const result = spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
    '--section', 'Feedback', '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain'], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(dir, 'lesson.md'), 'utf8'), text);
  assert.match(inboxText(dir), /\[Assumptions\]\(lesson.md\) - when uncertain/);
  assert.equal(readFileSync(source, 'utf8'), text);
  writeFileSync(source, topic('Uncertain assumptions', 'Check a claim before relying on it'));
  const updated = spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
    '--section', 'Feedback', '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain'], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(updated.status, 0, updated.stderr);
  assert.equal(readFileSync(join(dir, 'lesson.md'), 'utf8'), readFileSync(source, 'utf8'));
  assert.equal((inboxText(dir).match(/lesson\.md/g) ?? []).length, 1, 'updates retain one row');
});

for (const [label, text, hook, code] of [
  ['malformed topic', '# Missing front matter\n', 'when uncertain', 2],
  ['transient hook', topic('Assumptions', 'Check uncertainty'), 'see PR #123', 2],
]) test(`cli: topic-file refuses ${label} without altering the topic or inbox`, t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  assert.equal(capture(dir).status, 0);
  const before = inboxText(dir);
  const old = readFileSync(join(dir, 'feedback-c.md'), 'utf8');
  const source = join(base, 'draft.md');
  writeFileSync(source, text);
  const result = spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
    '--section', 'Feedback', '--file', 'feedback-c.md', '--name', 'Assumptions', '--hook', hook], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(result.status, code, result.stderr);
  assert.equal(inboxText(dir), before);
  assert.equal(readFileSync(join(dir, 'feedback-c.md'), 'utf8'), old);
});

// The hook is the compressed index and may name no date or PR; the body is the evidence and should name its source.
// A body without one is a warning, never a refusal: an older lesson copied from a conversation may have none to name.
const CITATION_WARNING = /^memory-inbox-add: warning: lesson\.md: the topic body names no source; cite the task id, pull request, run id or repository path/m;
test('inbox-add warns when the topic body names no source', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = join(base, 'draft.md');
  writeFileSync(source, topic('Assumptions', 'Check uncertainty before acting', 'Check the claim first; it saved a round of review.'));
  const result = spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
    '--section', 'Feedback', '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain'], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(inboxText(dir), /\[Assumptions\]\(lesson.md\) - when uncertain/, 'the row is still added');
  assert.ok(existsSync(join(dir, 'lesson.md')), 'the topic is still published');
  assert.match(result.stderr, CITATION_WARNING);
  assert.equal(result.stderr.trim().split('\n').length, 1, 'one warning line');
  // The same body already in the memory folder, without --topic-file, warns the same way.
  const inPlace = run(dir, ['--section', 'Feedback', '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain']);
  assert.equal(inPlace.status, 0, inPlace.stderr);
  assert.match(inPlace.stderr, CITATION_WARNING);
});

for (const [label, body] of [
  ['a task id', 'Seen while closing EN-MW1D2UMZQP9U: check the claim first.'],
  ['a pull request number', 'The review on #1614 asked for the refusal to come before the lock.'],
  ['a run id', 'Run 2026-11-04-1 lost a lesson when the capture refused.'],
  ['a repository path', 'The gate lives in plugin/scripts/memory-inbox-add.mjs and reads the body too.'],
]) test(`inbox-add adds silently when the topic body names ${label}`, t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = join(base, 'draft.md');
  writeFileSync(source, topic('Assumptions', 'Check uncertainty before acting', body));
  const result = spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
    '--section', 'Feedback', '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain'], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '', 'no warning when the body cites its source');
  assert.match(inboxText(dir), /\[Assumptions\]\(lesson.md\) - when uncertain/);
});

test('a body citation never licenses a hook or name that breaks the hook rules', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = join(base, 'draft.md');
  writeFileSync(source, topic('Assumptions', 'Check uncertainty before acting', 'Seen while closing EN-MW1D2UMZQP9U.'));
  for (const [flag, value, rule] of [['--hook', 'after PR #1614 landed', /hook contains a PR reference/], ['--hook', 'since 2026-11-04', /hook contains a date/],
    ['--name', 'Assumptions (merged)', /name contains a closed-work or status marker/]]) {
    const args = { '--hook': 'when uncertain', '--name': 'Assumptions', [flag]: value };
    const result = spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
      '--section', 'Feedback', '--file', 'lesson.md', '--name', args['--name'], '--hook', args['--hook']], {
      encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
    });
    assert.notEqual(result.status, 0, `${flag} ${value} is still refused`);
    assert.match(result.stderr, rule);
    assert.ok(!existsSync(join(dir, 'lesson.md')), 'nothing is published');
  }
  assert.equal(inboxText(dir), null, 'the inbox is untouched');
});

test('cli: topic-file cannot escape memory or publish into a malformed inbox', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = join(base, 'draft.md');
  writeFileSync(source, topic('Assumptions', 'Check uncertainty'));
  const invoke = file => spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
    '--section', 'Feedback', '--file', file, '--name', 'Assumptions', '--hook', 'when uncertain'], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(invoke('../escape.md').status, 1);
  assert.ok(!existsSync(join(dir, '..', 'escape.md')));
  assert.equal(inboxText(dir), null);
  writeFileSync(join(dir, INBOX_FILE), 'garbage\n');
  const result = invoke('lesson.md');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(inboxText(dir), 'garbage\n');
  assert.ok(!existsSync(join(dir, 'lesson.md')));
});

test('cli: topic-file refuses a topic symlink to the curated index without writes', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = join(base, 'draft.md');
  writeFileSync(source, topic('Assumptions', 'Check uncertainty'));
  writeFileSync(join(dir, 'MEMORY.md'), '# Curated index\n');
  symlinkSync('MEMORY.md', join(dir, 'lesson.md'));
  const result = spawnExited(process.execPath, [CLI, '--memory-dir', dir, '--topic-file', source,
    '--section', 'Feedback', '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain'], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(result.status, 2, result.stderr);
  assert.equal(readFileSync(join(dir, 'MEMORY.md'), 'utf8'), '# Curated index\n');
  assert.equal(inboxText(dir), null);
});

// Claude Code creates the memory folder; Orbit never does (memory-init.mjs). A folder that is absent is refused
// before the gate lock, whose acquisition would otherwise create it (plugin/lib/state.mjs acquireStateLock), so a
// capture under a worker HOME, a fresh clone or a second device fails loudly instead of stranding the lesson in a
// store no session loads. The refusal names the folder and how it is derived, for the row-only and --topic-file
// forms, for an explicit --memory-dir and for the default folder under a HOME that has none.
test('a missing memory folder is refused and not created', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'oc-inbox-absent-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const absent = join(base, 'absent');
  const source = join(base, 'draft.md');
  writeFileSync(source, topic('probe', 'probe lesson'));
  const expectRefusal = (result, label) => {
    assert.notEqual(result.status, 0, `${label}: exits non-zero`);
    assert.match(result.stderr, /memory dir does not exist: \S*absent/, `${label}: names the folder it looked in`);
    assert.match(result.stderr, /HOME \(or CLAUDE_CONFIG_DIR\) and the main checkout/, `${label}: says how the folder is derived`);
    assert.match(result.stderr, /orbit memory dir/, `${label}: says how to see the resolved folder`);
    assert.equal(existsSync(absent), false, `${label}: leaves no folder, lock or repository behind`);
    assert.deepEqual(readdirSync(base).sort(), ['draft.md'], `${label}: writes nothing beside it`);
  };
  const rowFlags = ['--section', 'Reference', '--file', 'probe.md', '--name', 'probe', '--hook', 'When the probe is needed'];
  expectRefusal(run(absent, rowFlags), 'row-only form');
  expectRefusal(run(absent, ['--topic-file', source, ...rowFlags]), '--topic-file form');
  const api = addInboxRow({ memoryDir: absent, topicFile: source, section: 'Reference', file: 'probe.md', name: 'probe', hook: 'When the probe is needed' });
  assert.equal(api.ok, false);
  assert.match(api.errors.join('\n'), /memory dir does not exist/);
  assert.equal(existsSync(absent), false, 'api: leaves no folder behind');

  // The default folder under a HOME that has none: the resolver derives it, nothing created it.
  const home = join(base, 'home');
  mkdirSync(home);
  const orbit = new URL('../bin/orbit', import.meta.url).pathname;
  const env = childEnv({ HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude') });
  const dirResult = spawnExited(orbit, ['memory', 'dir'], { encoding: 'utf8', env });
  assert.equal(dirResult.status, 0, dirResult.stderr);
  const dir = dirResult.stdout.trim();
  assert.ok(dir.startsWith(join(home, '.claude/projects/')), 'default destination is under fixture HOME');
  const result = spawnExited(orbit, ['memory', 'inbox-add', '--topic-file', source, ...rowFlags], { encoding: 'utf8', env });
  assert.notEqual(result.status, 0, 'default folder under a HOME that has none: exits non-zero');
  assert.match(result.stderr, /memory dir does not exist: /);
  assert.ok(result.stderr.includes(dir), 'names the derived folder');
  assert.equal(existsSync(dir), false, 'the derived folder is not created');
  assert.equal(existsSync(join(home, '.claude')), false, 'nothing under the fixture HOME is created');
});

test('orbit memory inbox-add publishes a worktree draft into an existing memory folder under a fresh temporary HOME', t => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-lesson-home-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const source = join(home, 'lesson.md');
  const text = topic('Assumptions', 'Check uncertainty before acting');
  writeFileSync(source, text);
  const orbit = new URL('../bin/orbit', import.meta.url).pathname;
  const env = childEnv({ HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude') });
  const dirResult = spawnExited(orbit, ['memory', 'dir'], { encoding: 'utf8', env });
  assert.equal(dirResult.status, 0, dirResult.stderr);
  const dir = dirResult.stdout.trim();
  assert.ok(dir.startsWith(join(home, '.claude/projects/')), 'default destination is under fixture HOME');
  mkdirSync(dir, { recursive: true });   // as Claude Code does on its first session there; Orbit never creates it
  assert.equal(existsSync(join(dir, '.git')), false, 'fixture memory starts without git, as Claude Code leaves it');
  const result = spawnExited(orbit, ['memory', 'inbox-add', '--topic-file', source, '--section', 'Feedback',
    '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain', '--priority', 'high'], { encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(dir, 'lesson.md'), 'utf8'), text);
  assert.match(inboxText(dir), /\[Assumptions\]\(lesson.md\) - when uncertain/);
  assert.equal(validateInboxText(inboxText(dir), dir).rows[0].priority, 'high');
});

for (const [label, args, priority, suffix] of [
  ['default', [], 'normal', ''],
  ['normal', ['--priority', 'normal'], 'normal', ''],
  ['high', ['--priority', 'high'], 'high', ' <!-- priority: high -->'],
  ['low', ['--priority', 'low'], 'low', ' <!-- priority: low -->'],
]) test(`priority: ${label} survives capture, validation, lint and swap preflight`, t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const result = capture(dir, args);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(inboxText(dir).includes(`- [c](feedback-c.md) - when explaining results${suffix}\n`));
  const parsed = validateInboxText(inboxText(dir), dir);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.rows[0].priority, priority);
  assert.equal(parsed.rows[0].hook, 'when explaining results', 'metadata is not hook text');
  proposalFor(dir);
  writeFileSync(join(dir, 'MEMORY.proposed.md'), `## Feedback\n${parsed.rows[0].text}\n`);
  const lint = spawnExited(new URL('../bin/orbit', import.meta.url).pathname,
    ['memory', 'lint', '--file', join(dir, 'MEMORY.proposed.md'), '--strict', '--json'], {
    encoding: 'utf8', env: childEnv({ HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude') }),
  });
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
  assert.deepEqual(JSON.parse(lint.stdout).inboxErrors, []);
  const pre = preflight({ dir });
  assert.equal(pre.ok, true, pre.message);
});

test('priority: upserts preserve other priorities and untagged legacy rows', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  writeFileSync(join(dir, INBOX_FILE), '## Procedural\n- [a](procedural-a.md) - when a\n');
  assert.equal(capture(dir, ['--priority', 'high']).status, 0);
  assert.equal(run(dir, ['--section', 'Procedural', '--file', 'procedural-b.md', '--name', 'b',
    '--hook', 'when b', '--priority', 'low']).status, 0);
  assert.deepEqual(validateInboxText(inboxText(dir), dir).rows.map(r => [r.file, r.priority]),
    [['feedback-c.md', 'high'], ['procedural-a.md', 'normal'], ['procedural-b.md', 'low']]);
  assert.equal(capture(dir, ['--priority', 'low']).status, 0);
  const rows = validateInboxText(inboxText(dir), dir).rows;
  assert.equal(rows.filter(r => r.file === 'feedback-c.md').length, 1);
  assert.equal(rows.find(r => r.file === 'feedback-c.md').priority, 'low');
  assert.equal(capture(dir).status, 0);
  assert.equal(validateInboxText(inboxText(dir), dir).rows[0].priority, 'normal');
});

for (const priority of ['', 'urgent', 'HIGH', 'high\nnormal']) test(`priority: refuses ${JSON.stringify(priority)} with exit 2 before publishing`, t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  assert.equal(capture(dir).status, 0);
  const before = inboxText(dir), old = readFileSync(join(dir, 'feedback-c.md'), 'utf8');
  const source = join(base, 'draft.md');
  writeFileSync(source, topic('Changed lesson', 'Updated guidance'));
  const result = capture(dir, ['--priority', priority, '--topic-file', source]);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /priority must be one of high, normal, low/);
  assert.equal(inboxText(dir), before);
  assert.equal(readFileSync(join(dir, 'feedback-c.md'), 'utf8'), old);
  assert.equal(addInboxRow({ memoryDir: dir, ...goodRow(dir), priority }).code, 2);
  assert.equal(inboxText(dir), before);
});

test('priority: metadata counts toward row bytes without consuming hook characters', () => {
  const row = goodRow(null, { file: 'a.md', hook: 'x'.repeat(80), priority: 'high' });
  assert.equal(validateRow(row).ok, true);
  assert.equal(validateRow({ ...row, file: 'longer-topic-name.md' }).ok, false);
  assert.equal(validateRow({ ...row, hook: 'x'.repeat(81) }).ok, false);
});

test('priority: hook text cannot impersonate row priority metadata', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const result = capture(dir, ['--hook', 'when explaining <!-- priority: high -->']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /hook.*priority/);
  assert.equal(inboxText(dir), null);
});

// ---------------------------------------------------------------- validator
test('validator: a well-formed row passes and renders under 120 bytes', () => {
  const { dir } = fakeMemDir();
  const v = validateRow(goodRow(dir));
  assert.equal(v.ok, true, v.errors.join('; '));
  assert.equal(v.row, '- [a](procedural-a.md) - when a happens');
  assert.ok(Buffer.byteLength(v.row) <= ROW_MAX_BYTES);
});

test('validator: section must be one of the five H0 sections', () => {
  const { dir } = fakeMemDir();
  assert.deepEqual(SECTIONS, ['Feedback', 'Procedural', 'Reference', 'Episodic', 'Project']);
  assert.equal(validateRow(goodRow(dir, { section: 'Semantic' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { section: 'procedural' })).ok, false);
});

test('validator: file must be an existing basename .md that is not an index artefact', () => {
  const { dir } = fakeMemDir();
  assert.equal(validateRow(goodRow(dir, { file: 'missing.md' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { file: 'sub/procedural-a.md' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { file: 'procedural-a.txt' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { file: 'MEMORY.md' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { file: 'MEMORY.inbox.md' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { file: 'MEMORY.proposed.md' })).ok, false);
});

test('validator: hook length, row bytes and forbidden markers', () => {
  const { dir } = fakeMemDir();
  assert.equal(validateRow(goodRow(dir, { hook: 'x'.repeat(HOOK_MAX_CHARS) })).ok, true);
  assert.equal(validateRow(goodRow(dir, { hook: 'x'.repeat(HOOK_MAX_CHARS + 1) })).ok, false);
  // 80 multibyte chars can exceed 120 bytes even though the hook length is legal
  assert.equal(validateRow(goodRow(dir, { hook: 'é'.repeat(80) })).ok, false);
  for (const bad of ['fixed on 2026-09-22', 'see PR #873', 'landed in 11fd07d26', 'RESOLVED after the rewrite', 'merged to staging', 'DONE']) {
    const v = validateRow(goodRow(dir, { hook: bad }));
    assert.equal(v.ok, false, `expected rejection for hook: ${bad}`);
  }
  assert.equal(validateRow(goodRow(dir, { hook: 'Gotcha #12 applies; keep the checkout on its base' })).ok, true);
  assert.equal(validateRow(goodRow(dir, { hook: 'multi\nline' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { hook: '' })).ok, false);
  assert.equal(validateRow(goodRow(dir, { name: 'bad]name' })).ok, false);
});

test('validator: inbox text parses sections and rows; empty text is valid with zero rows', () => {
  const { dir } = fakeMemDir();
  assert.deepEqual(validateInboxText('', dir), { rows: [], errors: [] });
  const text = '# Memory inbox\n\n## Procedural\n- [a](procedural-a.md) - when a happens\n\n## Feedback\n- [c](feedback-c.md) - when c\n';
  const r = validateInboxText(text, dir);
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  assert.deepEqual(r.rows.map((x) => [x.section, x.file]), [['Procedural', 'procedural-a.md'], ['Feedback', 'feedback-c.md']]);
  const bad = validateInboxText('## Procedural\n- [a](procedural-a.md) - when a happens\nnot a row\n- [z](missing.md) - hook\n- [a2](procedural-a.md) - dup\n', dir);
  assert.ok(bad.errors.some((e) => e.line === 3), 'garbage line reported');
  assert.ok(bad.errors.some((e) => e.line === 4 && /does not exist/.test(e.message)), 'dangling link reported');
  assert.ok(bad.errors.some((e) => e.line === 5 && /duplicate/.test(e.message)), 'duplicate reported');
});

// ---------------------------------------------------------------- CLI / upsert
test('cli: first add creates the inbox with the row under its section', () => {
  const { dir } = fakeMemDir();
  const r = run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a happens']);
  assert.equal(r.status, 0, r.stderr);
  const text = inboxText(dir);
  assert.match(text, /^# Memory inbox/);
  assert.match(text, /## Procedural\n- \[a\]\(procedural-a\.md\) - when a happens\n/);
  assert.ok(!existsSync(join(dir, LOCK_FILE)), 'lock released');
});

test('cli: repeated adds for one topic file upsert to exactly one current row, even across sections', () => {
  const { dir } = fakeMemDir();
  assert.equal(run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'first hook']).status, 0);
  assert.equal(run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'second hook']).status, 0);
  assert.equal(run(dir, ['--section', 'Episodic', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'third hook']).status, 0);
  const text = inboxText(dir);
  assert.equal((text.match(/procedural-a\.md/g) ?? []).length, 1);
  assert.match(text, /## Episodic\n- \[a\]\(procedural-a\.md\) - third hook/);
  assert.ok(!/## Procedural/.test(text), 'emptied section heading is dropped');
});

test('cli: unrelated valid rows are preserved and sections keep H0 order', () => {
  const { dir } = fakeMemDir();
  run(dir, ['--section', 'Episodic', '--file', 'procedural-b.md', '--name', 'b', '--hook', 'when b']);
  run(dir, ['--section', 'Feedback', '--file', 'feedback-c.md', '--name', 'c', '--hook', 'when c']);
  run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a']);
  const text = inboxText(dir);
  const order = ['## Feedback', '## Procedural', '## Episodic'].map((h) => text.indexOf(h));
  assert.ok(order[0] < order[1] && order[1] < order[2], text);
  assert.equal(validateInboxText(text, dir).rows.length, 3);
});

test('cli: transient hooks exit 2; ordinary row errors exit 1; both preserve the inbox', () => {
  const { dir } = fakeMemDir();
  run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a']);
  const before = inboxText(dir);
  const r = run(dir, ['--section', 'Procedural', '--file', 'procedural-b.md', '--name', 'b', '--hook', 'fixed in PR #12 on 2026-09-22']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /PR reference|date/);
  assert.equal(inboxText(dir), before);
  const r2 = run(dir, ['--section', 'Procedural', '--file', 'nope.md', '--name', 'n', '--hook', 'h']);
  assert.equal(r2.status, 1);
  assert.match(r2.stderr, /does not exist/);
  assert.equal(inboxText(dir), before);
});

// These catch bypasses of the topic gate, incorrect byte counting and silent duplicate capture.
for (const [label, text, rule] of [
  ['name', '---\ndescription: A lesson\nmetadata: {type: feedback}\n---\n', /name/],
  ['description', '---\nname: c\nmetadata: {type: feedback}\n---\n', /description/],
  ['metadata.type', '---\nname: c\ndescription: A lesson\n---\n', /metadata\.type/],
  ['blank name', topic(' ', 'A lesson'), /name/],
  ['non-string description', '---\nname: c\ndescription: [a, b]\nmetadata: {type: feedback}\n---\n', /description/],
  ['blank type', '---\nname: c\ndescription: A lesson\nmetadata: {type: ""}\n---\n', /metadata\.type/],
  ['body-only metadata', '# Lesson\nname: c\ndescription: A lesson\nmetadata: {type: feedback}\n', /front matter/],
  ['malformed YAML', '---\nname: [\n---\n', /front matter/],
  ['duplicate YAML keys', '---\nname: c\nname: d\ndescription: A lesson\nmetadata: {type: feedback}\n---\n', /front matter/],
  ['201-byte description', topic('c', 'x'.repeat(201)), /200 bytes/],
  ['multibyte description', topic('c', 'é'.repeat(101)), /200 bytes/],
]) test(`capture: refuses ${label} with exit 2 and no writes`, t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  assert.equal(run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a']).status, 0);
  const before = inboxText(dir);
  writeFileSync(join(dir, 'feedback-c.md'), text);
  const r = capture(dir);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, rule);
  assert.equal(inboxText(dir), before);
  assert.equal(readFileSync(join(dir, 'feedback-c.md'), 'utf8'), text);
});

for (const [hook, rule] of [
  ['after 2026-10-11', /date/], ['see abc1234', /SHA/], ['see PR #203', /PR reference/], ['DONE', /status marker/],
]) test(`capture: names the transient hook rule for ${hook}`, t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const r = capture(dir, ['--hook', hook]);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, rule);
  assert.equal(inboxText(dir), null);
});

test('capture: accepts descriptions of exactly 200 UTF-8 bytes, including YAML folded scalars', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  for (const description of ['x'.repeat(200), 'é'.repeat(100)]) {
    writeFileSync(join(dir, 'feedback-c.md'), topic('c', description));
    assert.equal(capture(dir).status, 0);
  }
  writeFileSync(join(dir, 'feedback-c.md'), '---\nname: c\ndescription: >-\n  Explain uncertain\n  results clearly\nmetadata: {type: feedback}\n---\nFrom T-AAAAAAAAAAAA.\n');
  const r = capture(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /warning/i, 'self-updates and unrelated topics do not warn');
});

for (const [field, text] of [
  ['name', topic('Memory capture lesson', 'Something entirely different')],
  ['description', topic('Different title', 'Prefer explicit checks before trusting results')],
  ['near name', topic('Memory capture lessons', 'Something entirely different')],
  ['near description', topic('Different title', 'Prefer explicit checks before trustng results')],
]) test(`capture: similar ${field} warns but queues successfully, even for an unindexed topic`, t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  writeFileSync(join(dir, 'existing.md'), topic('memory capture lesson!', 'Prefer explicit checks before trusting results.'));
  writeFileSync(join(dir, 'feedback-c.md'), text);
  const before = readFileSync(join(dir, 'existing.md'), 'utf8');
  const r = capture(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /warning.*existing\.md/i);
  assert.match(r.stderr, new RegExp(field.replace('near ', '')));
  assert.match(inboxText(dir), /feedback-c\.md/);
  assert.equal(readFileSync(join(dir, 'existing.md'), 'utf8'), before);
});

test('capture: --force is refused as an unknown option, with no bypass or write', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const r = capture(dir, ['--force', 'true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown.*--force/);
  assert.equal(inboxText(dir), null);
});

test('capture: the plugin-only cache resolves YAML from the recorded installed copy', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const cache = join(base, 'cached-plugin');
  cpSync(new URL('../plugin/', import.meta.url), cache, { recursive: true });
  const installed = join(base, 'installed');
  mkdirSync(join(installed, 'node_modules'), { recursive: true });
  writeFileSync(join(installed, 'package.json'), '{}');
  symlinkSync(new URL('../node_modules/yaml', import.meta.url).pathname, join(installed, 'node_modules/yaml'), 'dir');
  const home = join(base, 'home');
  mkdirSync(join(home, '.claude/plugins'), { recursive: true });
  writeFileSync(join(home, '.claude/plugins/known_marketplaces.json'), JSON.stringify({ orbit: { source: { source: 'directory', path: installed } } }));
  const env = childEnv();
  env.HOME = home;
  const args = ['--memory-dir', dir, '--section', 'Feedback', '--file', 'feedback-c.md', '--name', 'c', '--hook', 'when explaining results'];
  // macOS tmpdir's /var is a symlink; use the canonical path for the script's entrypoint check.
  const cachedCli = realpathSync(join(cache, 'scripts/memory-inbox-add.mjs'));
  const r = spawnExited(process.execPath, [cachedCli, ...args], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(inboxText(dir), /feedback-c\.md/);
  const before = inboxText(dir);
  writeFileSync(join(dir, 'feedback-c.md'), '---\nname: c\n---\n');
  const bad = spawnExited(process.execPath, [cachedCli, ...args], { env, encoding: 'utf8' });
  assert.equal(bad.status, 2, bad.stderr);
  assert.match(bad.stderr, /description|metadata\.type/);
  assert.equal(inboxText(dir), before);
});

test('cli: missing required arguments exit 1 with usage and write nothing', () => {
  const { dir } = fakeMemDir();
  const r = run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage|--hook/i);
  assert.equal(inboxText(dir), null);
});

test('cli: a malformed existing inbox is refused rather than silently rewritten', () => {
  const { dir } = fakeMemDir();
  writeFileSync(join(dir, INBOX_FILE), '## Procedural\ngarbage line\n');
  const before = inboxText(dir);
  const r = run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not a row/);
  assert.equal(inboxText(dir), before);
});

test('cli: a zero-byte inbox is treated as empty and written normally', () => {
  const { dir } = fakeMemDir();
  writeFileSync(join(dir, INBOX_FILE), '');
  const r = run(dir, ['--section', 'Reference', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(inboxText(dir), /## Reference\n- \[a\]/);
});

// ---------------------------------------------------------------- locking
test('lock: a live owner causes a bounded failure that leaves the inbox untouched', () => {
  const { dir } = fakeMemDir();
  run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a']);
  const before = inboxText(dir);
  // this test process is alive; publish a lock owned by it exactly as the CLI would
  const tmp = join(dir, '.lock-tmp');
  writeFileSync(tmp, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  linkSync(tmp, join(dir, LOCK_FILE));
  rmSync(tmp);
  const r = run(dir, ['--section', 'Procedural', '--file', 'procedural-b.md', '--name', 'b', '--hook', 'when b', '--lock-retries', '3', '--lock-delay-ms', '20']);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /lock/i);
  assert.equal(inboxText(dir), before);
  assert.ok(existsSync(join(dir, LOCK_FILE)), 'live lock is not displaced');
});

test('lock: a dead owner is recovered and the add proceeds', () => {
  const { dir } = fakeMemDir();
  // spawn a child that exits immediately; its pid is then dead
  const child = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
  const deadPid = Number(child.stdout);
  const tmp = join(dir, '.lock-tmp');
  writeFileSync(tmp, JSON.stringify({ pid: deadPid, at: '2000-01-01T00:00:00.000Z' }));
  linkSync(tmp, join(dir, LOCK_FILE));
  rmSync(tmp);
  const r = run(dir, ['--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(inboxText(dir), /procedural-a\.md/);
  assert.ok(!existsSync(join(dir, LOCK_FILE)), 'lock released after recovery');
});

test('lock: concurrent writers for distinct topics both land', async () => {
  const { dir } = fakeMemDir();
  const spawnOne = (file, name) => new Promise((resolve) => {
    const p = spawn(process.execPath, [CLI, '--memory-dir', dir, '--section', 'Procedural', '--file', file, '--name', name, '--hook', `when ${name}`, '--lock-retries', '200', '--lock-delay-ms', '5'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code) => resolve({ code, err }));
  });
  const results = await Promise.all([spawnOne('procedural-a.md', 'a'), spawnOne('procedural-b.md', 'b'), spawnOne('feedback-c.md', 'c')]);
  for (const r of results) assert.equal(r.code, 0, r.err);
  const parsed = validateInboxText(inboxText(dir), dir);
  assert.equal(parsed.errors.length, 0, JSON.stringify(parsed.errors));
  assert.deepEqual(parsed.rows.map((r) => r.file).sort(), ['feedback-c.md', 'procedural-a.md', 'procedural-b.md']);
  assert.ok(!existsSync(join(dir, LOCK_FILE)));
});

// ---------------------------------------------------------------- programmatic API
test('api: addInboxRow returns the rendered row and never touches MEMORY.md', () => {
  const { dir } = fakeMemDir();
  writeFileSync(join(dir, 'MEMORY.md'), '# index\n');
  const res = addInboxRow({ memoryDir: dir, section: 'Feedback', file: 'feedback-c.md', name: 'c', hook: 'when c' });
  assert.equal(res.ok, true, res.errors?.join('; '));
  assert.equal(res.row, renderRow({ name: 'c', file: 'feedback-c.md', hook: 'when c' }));
  assert.equal(readFileSync(join(dir, 'MEMORY.md'), 'utf8'), '# index\n');
});

test('R9: reject row delimiters, control characters and unreadable lock owners', () => {
  const { base, dir } = fakeMemDir();
  try {
    for (const over of [{ file: 'a).md' }, { name: 'a\rb' }, { hook: 'when\rb' }, { file: 'memory.md' }]) {
      assert.equal(validateRow(goodRow(null, over)).ok, false);
    }
    writeFileSync(join(dir, LOCK_FILE), '{}');
    const r = addInboxRow({ memoryDir: dir, ...goodRow(dir), lockRetries: 0 });
    assert.equal(r.ok, false);
    assert.match(r.errors.join(' '), /unreadable or foreign/);
    assert.equal(readFileSync(join(dir, LOCK_FILE), 'utf8'), '{}');
  } finally { rmSync(base, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- the memory repository
// Claude Code creates the memory folder without git (BF-MV8ZQSK1SVY2). The first Orbit command that
// writes it makes it its own repository, committing what is already there by name, so the swap's
// preflight (plugin/scripts/memory-swap.mjs, `not-git`) accepts the folder without a hand-made `git init`.
function gitEnv(base, { identity = true } = {}) {
  const env = hermeticEnv();
  const gitconfig = join(base, 'gitconfig');
  writeFileSync(gitconfig, (identity
    ? '[user]\n\tname = memory-inbox-add test\n\temail = memory-inbox-add-test@example.invalid\n'
    : '[user]\n\tuseConfigOnly = true\n')
    + '[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n[core]\n\thooksPath = /dev/null\n'
    + '[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
  return { ...env, HOME: base, CLAUDE_CONFIG_DIR: join(base, '.claude'), GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1' };
}
const git = (dir, env, args) => execFileSync('git', ['-C', dir, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const toplevel = (dir, env) => { try { return git(dir, env, ['rev-parse', '--show-toplevel']); } catch { return null; } };
const captureWith = (dir, env) => spawnExited(process.execPath, [CLI, '--memory-dir', dir,
  '--section', 'Feedback', '--file', 'feedback-c.md', '--name', 'c', '--hook', 'when explaining results'], { encoding: 'utf8', env });

/** A proposal over the folder's current inbox, so the swap's preflight reaches its git check. */
function proposalFor(dir) {
  const inbox = existsSync(join(dir, INBOX_FILE)) ? readFileSync(join(dir, INBOX_FILE)) : Buffer.alloc(0);
  const sha = createHash('sha256').update(inbox).digest('hex');
  mkdirSync(join(dir, '_archive'), { recursive: true });
  if (!existsSync(join(dir, 'MEMORY.md'))) writeFileSync(join(dir, 'MEMORY.md'), '# index\n'); // the live index the swap archives
  writeFileSync(join(dir, 'MEMORY.proposed.md'), '# index\n');
  writeFileSync(join(dir, '_archive/ARCHIVE.proposed.md'), '# archive\n');
  writeFileSync(join(dir, 'MEMORY.proposed.summary.md'),
    `test "$(cat MEMORY.inbox.md 2>/dev/null | shasum -a 256 | cut -d' ' -f1)" = "${sha}"\ncp MEMORY.md _archive/MEMORY.2026-10-15.md\n`);
}
const lintOk = () => ({ status: 0, output: '' });

test('R: a memory folder without .git becomes its own repository on the first inbox-add, committing what is there by name', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => removeTree(base));
  const env = gitEnv(base);
  writeFileSync(join(dir, 'MEMORY.md'), '# index\n');
  mkdirSync(join(dir, '_archive'));
  writeFileSync(join(dir, '_archive/MEMORY.2026-09-22.md'), '# an older archived index\n');
  writeFileSync(join(dir, '.MEMORY.inbox.md.4242.tmp'), 'stray temp file\n');
  writeFileSync(join(dir, 'MEMORY.inbox.lock.stale.1.2.3'), '{}\n');
  writeFileSync(join(dir, '.DS_Store'), 'finder noise\n');
  assert.notEqual(toplevel(dir, env), realpathSync(dir), 'the fixture starts as Claude Code leaves it: no repository of its own');
  const r = captureWith(dir, env);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(toplevel(dir, env), realpathSync(dir), 'the folder is now its own git work tree');
  assert.equal(git(dir, env, ['rev-list', '--count', 'HEAD']), '2', 'the files already there, then the queued row');
  assert.deepEqual(git(dir, env, ['ls-tree', '-r', '--name-only', 'HEAD~1']).split('\n').sort(),
    ['MEMORY.md', '_archive/MEMORY.2026-09-22.md', 'feedback-c.md', 'procedural-a.md', 'procedural-b.md'],
    'every file that was there, by name; no temp, lock or dot file');
  assert.deepEqual(git(dir, env, ['show', '--name-only', '--format=', 'HEAD']).split('\n'), ['MEMORY.inbox.md'], 'the queued row, committed by inbox-add');
  assert.match(r.stdout, /its own git repository/);
  proposalFor(dir);
  const pre = preflight({ dir, env, lint: lintOk });
  assert.equal(pre.ok, true, `the swap's preflight no longer refuses: ${pre.reason}: ${pre.message}`);
});

test('R: a memory folder that is already its own repository is not initialised again', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => removeTree(base));
  const env = gitEnv(base);
  git(dir, env, ['init', '-q']); hermeticGit(dir);
  git(dir, env, ['add', '--', 'procedural-a.md']);
  git(dir, env, ['commit', '-q', '-m', 'one topic']);
  const head = git(dir, env, ['rev-parse', 'HEAD']);
  const r = captureWith(dir, env);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(git(dir, env, ['rev-parse', 'HEAD~1']), head, 'only the commit of the topic and its row is added');
  assert.doesNotMatch(r.stdout, /its own git repository/);
  assert.match(git(dir, env, ['status', '--porcelain=v1', '-uall']), /^\?\? procedural-b\.md$/m, 'untracked files stay untracked');
  // a repository with no commit yet is also its own: its first commit is the topic and its row alone
  const fresh = fakeMemDir();
  t.after(() => removeTree(fresh.base));
  const freshEnv = gitEnv(fresh.base);
  git(fresh.dir, freshEnv, ['init', '-q']); hermeticGit(fresh.dir);
  const again = captureWith(fresh.dir, freshEnv);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(git(fresh.dir, freshEnv, ['ls-tree', '-r', '--name-only', 'HEAD']).split('\n'), [INBOX_FILE, 'feedback-c.md']);
  assert.equal(toplevel(fresh.dir, freshEnv), realpathSync(fresh.dir));
});

test('R: a memory folder inside another repository\'s work tree gets its own repository, as the swap requires', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => removeTree(base));
  const env = gitEnv(base);
  git(base, env, ['init', '-q']); hermeticGit(base);
  git(base, env, ['add', '.']);
  git(base, env, ['commit', '-q', '-m', 'dotfiles repository holding the memory folder']);
  const parentHead = git(base, env, ['rev-parse', 'HEAD']);
  assert.equal(toplevel(dir, env), realpathSync(base), 'the fixture starts inside the parent');
  const r = captureWith(dir, env);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(toplevel(dir, env), realpathSync(dir), 'its own work tree now');
  assert.equal(git(dir, env, ['rev-list', '--count', 'HEAD']), '2');
  assert.equal(git(base, env, ['rev-parse', 'HEAD']), parentHead, 'the parent repository is untouched');
  proposalFor(dir);
  const pre = preflight({ dir, env, lint: lintOk });
  assert.equal(pre.ok, true, `: `);
});

test('R: when the first commit cannot be made, inbox-add refuses, leaves the inbox untouched and leaves no half-made repository', t => {
  const { base, dir } = fakeMemDir();
  t.after(() => removeTree(base));
  const env = gitEnv(base, { identity: false });
  const before = inboxText(dir);
  const r = captureWith(dir, env);
  assert.equal(r.status, 3, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stderr, /git repository/);
  assert.equal(inboxText(dir), before);
  assert.ok(!existsSync(join(dir, '.git')), 'no .git left behind, so the next write still commits what is there');
  assert.equal(readFileSync(join(dir, 'feedback-c.md'), 'utf8'), topic('c', 'Explain uncertain results clearly'));
});

// T-MWSJQQWRPI0G: inbox-add commits what it publishes, naming its two paths, so a queued topic is never left untracked.
function memRepo(t) {
  const { base, dir } = fakeMemDir();
  t.after(() => removeTree(base));
  const env = gitEnv(base);
  git(dir, env, ['init', '-q']); hermeticGit(dir);
  git(dir, env, ['add', '--', 'procedural-a.md', 'procedural-b.md', 'feedback-c.md']);
  git(dir, env, ['commit', '-q', '-m', 'the topics']);
  return { base, dir, env, head: () => git(dir, env, ['rev-parse', 'HEAD']), status: () => git(dir, env, ['status', '--porcelain=v1', '-uall']) };
}
const shown = (repo) => git(repo.dir, repo.env, ['show', '--name-only', '--format=%s', 'HEAD']).split('\n').filter(Boolean);
const publishArgs = (repo, source) => [CLI, '--memory-dir', repo.dir, '--topic-file', source,
  '--section', 'Feedback', '--file', 'lesson.md', '--name', 'Assumptions', '--hook', 'when uncertain'];

test('inbox-add commits the published topic and its inbox row by name', t => {
  const repo = memRepo(t);
  const source = join(repo.base, 'draft.md');
  writeFileSync(source, topic('Assumptions', 'Check uncertainty before acting'));
  const before = repo.head();
  const r = spawnExited(process.execPath, publishArgs(repo, source), { encoding: 'utf8', env: repo.env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.equal(repo.status(), '', 'nothing is left uncommitted');
  assert.equal(git(repo.dir, repo.env, ['rev-parse', 'HEAD~1']), before, 'one commit');
  assert.deepEqual(shown(repo), ['memory-inbox-add: queue lesson.md', INBOX_FILE, 'lesson.md']);

  // An unrelated untracked file and an unrelated staged change both stay out of the next commit.
  writeFileSync(join(repo.dir, 'stray.md'), 'not mine\n');
  writeFileSync(join(repo.dir, 'procedural-b.md'), topic('b', 'Edited and staged by another session'));
  git(repo.dir, repo.env, ['add', '--', 'procedural-b.md']);
  writeFileSync(join(repo.dir, 'feedback-c.md'), topic('c', 'Rewritten in the folder by step one'));
  const written = captureWith(repo.dir, repo.env);
  assert.equal(written.status, 0, written.stderr);
  assert.deepEqual(shown(repo), ['memory-inbox-add: queue feedback-c.md', INBOX_FILE, 'feedback-c.md'], 'a topic already in the folder');
  assert.deepEqual(repo.status().split('\n'), ['M  procedural-b.md', '?? stray.md']);
});

test('inbox-add makes no commit and prints no warning when nothing changes', t => {
  const repo = memRepo(t);
  assert.equal(captureWith(repo.dir, repo.env).status, 0);
  const head = repo.head();
  const again = captureWith(repo.dir, repo.env);
  assert.equal(again.status, 0, again.stderr);
  assert.equal(again.stderr, '');
  assert.equal(repo.head(), head);
});

test('a failed commit keeps the queued row, exits 0 and prints the exact command, which then works', t => {
  const repo = memRepo(t);
  const source = join(repo.base, 'draft.md');
  writeFileSync(source, topic('Assumptions', 'Check uncertainty before acting'));
  const head = repo.head();
  const broken = { ...repo.env, GIT_CONFIG_GLOBAL: join(repo.base, 'no-identity') };
  writeFileSync(broken.GIT_CONFIG_GLOBAL, '[user]\n\tuseConfigOnly = true\n');
  const r = spawnExited(process.execPath, publishArgs(repo, source), { encoding: 'utf8', env: broken });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /queued in/);
  assert.match(inboxText(repo.dir), /\[Assumptions\]\(lesson\.md\) - when uncertain/);
  assert.equal(readFileSync(join(repo.dir, 'lesson.md'), 'utf8'), readFileSync(source, 'utf8'));
  assert.equal(repo.head(), head, 'no commit');
  assert.match(r.stderr, /warning: .*commit failed/);
  assert.match(r.stderr, /the caller must commit/);
  const command = r.stderr.split('\n').find((l) => l.trim().startsWith('git -C '));
  assert.ok(command, r.stderr);
  execFileSync('bash', ['-c', command], { env: repo.env });
  assert.equal(repo.status(), '');
  assert.deepEqual(shown(repo), ['memory-inbox-add: queue lesson.md', INBOX_FILE, 'lesson.md']);
});

test('the commit acts on the memory repository even when a git hook sets another one', t => {
  const repo = memRepo(t);
  const other = mkdtempSync(join(tmpdir(), 'oc-inbox-other-'));
  t.after(() => removeTree(other));
  git(other, repo.env, ['init', '-q']); hermeticGit(other);
  const r = captureWith(repo.dir, { ...repo.env, GIT_DIR: join(other, '.git'), GIT_INDEX_FILE: join(other, '.git/index') });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(repo.status(), '');
});

// EN-MWYXU6GZ8B8U: the swap approves rows, so an edit to a topic the live index links must not replace the body the
// operator approved. inbox-add stages it in _staged/<file> until the swap installs it (memory-swap.mjs).
test('an edit to an indexed topic is staged until the swap installs it', t => {
  const repo = memRepo(t);
  // procedural-a.md is indexed (approved); lesson.md is not.
  writeFileSync(join(repo.dir, 'MEMORY.md'), '# Project memory\n\n## Procedural\n- [a](procedural-a.md) - when a happens\n');
  git(repo.dir, repo.env, ['add', '--', 'MEMORY.md']);
  git(repo.dir, repo.env, ['commit', '-q', '-m', 'memory-consolidate: swap in a proposal']);
  const approved = readFileSync(join(repo.dir, 'procedural-a.md'));
  const source = join(repo.base, 'draft.md');
  const edit = (text, file = 'procedural-a.md') => {
    writeFileSync(source, text);
    return spawnExited(process.execPath, [CLI, '--memory-dir', repo.dir, '--topic-file', source,
      '--section', 'Procedural', '--file', file, '--name', 'a', '--hook', 'when a happens'], { encoding: 'utf8', env: repo.env });
  };

  const first = topic('a', 'Avoid trusting an unverified assumption', 'An edited body, from T-BBBBBBBBBBBB.');
  const r = edit(first);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /the edit is staged in .*_staged\/procedural-a\.md/);
  assert.deepEqual(readFileSync(join(repo.dir, 'procedural-a.md')), approved, 'the live, approved body is byte-equal');
  assert.equal(readFileSync(join(repo.dir, '_staged/procedural-a.md'), 'utf8'), first, 'the staged copy holds the draft');
  assert.match(inboxText(repo.dir), /^- \[a\]\(procedural-a\.md\) - when a happens$/m, 'the row is queued');
  assert.deepEqual(shown(repo), ['memory-inbox-add: queue procedural-a.md', INBOX_FILE, '_staged/procedural-a.md'], 'the commit names the staged copy and the inbox');
  assert.equal(repo.status(), '', 'nothing else is written or left uncommitted');

  // A second edit before a swap replaces the staged copy; the live body still has not moved.
  const second = topic('a', 'Avoid trusting an unverified assumption', 'A second edit, from T-CCCCCCCCCCCC.');
  assert.equal(edit(second).status, 0);
  assert.equal(readFileSync(join(repo.dir, '_staged/procedural-a.md'), 'utf8'), second);
  assert.deepEqual(readFileSync(join(repo.dir, 'procedural-a.md')), approved);
  assert.deepEqual(readdirSync(join(repo.dir, '_staged')), ['procedural-a.md'], 'one staged copy per topic');
  assert.equal((inboxText(repo.dir).match(/procedural-a\.md/g) ?? []).length, 1);

  // A topic the index does not link is published live at once, as before.
  const fresh = topic('Fresh lesson', 'A lesson nothing indexes yet');
  const live = edit(fresh, 'lesson.md');
  assert.equal(live.status, 0, live.stderr);
  assert.doesNotMatch(live.stdout, /staged/);
  assert.equal(readFileSync(join(repo.dir, 'lesson.md'), 'utf8'), fresh);
  assert.equal(existsSync(join(repo.dir, '_staged/lesson.md')), false);
  assert.deepEqual(shown(repo), ['memory-inbox-add: queue lesson.md', INBOX_FILE, 'lesson.md']);

  // The lint lists the staged copy and counts it as neither an orphan nor a dangling link.
  const lint = JSON.parse(execFileSync(process.execPath, [new URL('../plugin/scripts/memory-index-lint.mjs', import.meta.url).pathname,
    '--file', join(repo.dir, 'MEMORY.md'), '--json'], { encoding: 'utf8' }));
  assert.deepEqual(lint.stagedFiles, ['procedural-a.md']);
  assert.deepEqual(lint.danglingLinks, []);
  assert.ok(!lint.orphanFiles.some((f) => f.includes('_staged')), JSON.stringify(lint.orphanFiles));
});

test('a staged copy is never written through a symlink', t => {
  const repo = memRepo(t);
  writeFileSync(join(repo.dir, 'MEMORY.md'), '# Project memory\n\n## Procedural\n- [a](procedural-a.md) - when a happens\n');
  const outside = mkdtempSync(join(tmpdir(), 'oc-inbox-outside-'));
  t.after(() => removeTree(outside));
  symlinkSync(outside, join(repo.dir, '_staged'));
  const source = join(repo.base, 'draft.md');
  writeFileSync(source, topic('a', 'Avoid trusting an unverified assumption', 'Edited, from T-BBBBBBBBBBBB.'));
  const before = inboxText(repo.dir);
  const r = spawnExited(process.execPath, [CLI, '--memory-dir', repo.dir, '--topic-file', source,
    '--section', 'Procedural', '--file', 'procedural-a.md', '--name', 'a', '--hook', 'when a happens'], { encoding: 'utf8', env: repo.env });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /may not be a symlink/);
  assert.deepEqual(readdirSync(outside), []);
  assert.equal(inboxText(repo.dir), before);
});
