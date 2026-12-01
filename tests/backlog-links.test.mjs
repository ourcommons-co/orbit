import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { taskPath } from '../ops/backlog_cli.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { localMarkdownErrors, resolveTaskLink } from './helpers/task-links.mjs';

const ACTIVE = 'T-000000000001';
const ARCHIVED = 'T-000000000002';
const MISSING = 'T-000000000003';
const activeFile = 'backlog/t-000000000001.md';
const archivedFile = 'backlog/archive/t-000000000002.md';

function fixture(t) {
  const p = project(t); // adopts via ops-fixture and strips inherited ORBIT_* facts
  const put = (file, text) => {
    mkdirSync(dirname(join(p.main, file)), { recursive: true });
    writeFileSync(join(p.main, file), text);
  };
  put(activeFile, '# Active\n');
  put(archivedFile, `---\nid: ${ARCHIVED}\nstatus: DONE\n---\n# Archived\n`);
  put('docs/guide.md', '# Guide\n');
  put('design/plan.md', '# Plan\n');
  return { ...p, put };
}

test('taskPath finds active and archived ids, prefers active duplicates, and returns null for a missing id', t => {
  const p = fixture(t);
  assert.equal(taskPath(ACTIVE, p.main), join(p.main, activeFile));
  assert.equal(taskPath(ARCHIVED, p.main), join(p.main, archivedFile));
  assert.equal(taskPath(MISSING, p.main), null);
  assert.equal(taskPath('../docs/guide', p.main), null);
  p.put('backlog/t-000000000002.md', '# Current\n');
  assert.equal(taskPath(ARCHIVED, p.main), join(p.main, 'backlog/t-000000000002.md'));
});

test('existing target wins even when the task id or legacy path has another target', t => {
  const p = fixture(t);
  p.put('backlog/t-000000000002.md', '# Different\n');
  p.put('backlog/docs/guide.md', '# Existing\n');
  p.put('README.md', `[Archived](backlog/archive/t-000000000002.md#archived)\n`);
  p.put(archivedFile, '# Archived\n[As written](../docs/guide.md#existing)\n');
  assert.deepEqual(localMarkdownErrors('README.md', p.main), []);
  assert.deepEqual(localMarkdownErrors(archivedFile, p.main), []);
  // A missing anchor on an existing target must not trigger fallback to another file.
  p.put(archivedFile, '# Archived\n[Wrong anchor](../docs/guide.md#guide)\n');
  assert.match(localMarkdownErrors(archivedFile, p.main)[0], /missing heading anchor/);
});

test('task links resolve by id in both directions and validate the resolved target anchor', t => {
  const p = fixture(t);
  p.put('README.md', '[Old active path](backlog/t-000000000002.md#archived)\n[Old archive path](backlog/archive/t-000000000001.md#active)\n');
  assert.deepEqual(localMarkdownErrors('README.md', p.main), []);
  assert.equal(resolveTaskLink('README.md', 'backlog/t-000000000002.md#archived', p.main).target,
    join(p.main, archivedFile));
  p.put('README.md', '[Missing heading](backlog/t-000000000002.md#absent)\n');
  assert.deepEqual(localMarkdownErrors('README.md', p.main), [
    'README.md: [Missing heading](backlog/t-000000000002.md#absent): missing heading anchor backlog/t-000000000002.md#absent',
  ]);
});

test('frozen archive accepts both docs forms, legacy design and archive-relative task links', t => {
  const p = fixture(t);
  p.put(archivedFile, '# Archived\n[Legacy](../docs/guide.md#guide)\n[Current](../../docs/guide.md#guide)\n[Design](../design/plan.md#plan)\n[Task](archive/t-000000000001.md#active)\n[Self](#archived)\n');
  assert.deepEqual(localMarkdownErrors(archivedFile, p.main), []);
  p.put(archivedFile, '[Wrong heading](../docs/guide.md#absent)\n');
  assert.match(localMarkdownErrors(archivedFile, p.main)[0], /missing heading anchor/);
});

test('reopening an archived task through the CLI keeps old task links valid', t => {
  const p = fixture(t);
  p.put('README.md', '[Historical task](backlog/archive/t-000000000002.md#archived)\n');
  const result = p.cli(['status', ARCHIVED, 'TODO', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).data.file, 'backlog/t-000000000002.md');
  assert.equal(taskPath(ARCHIVED, p.main), join(p.main, 'backlog/t-000000000002.md'));
  assert.deepEqual(localMarkdownErrors('README.md', p.main), []);
});

test('an id in neither folder reports the source file and original link text', t => {
  const p = fixture(t);
  p.put(archivedFile, '[Missing task](t-000000000003.md#missing)\n');
  assert.deepEqual(localMarkdownErrors(archivedFile, p.main), [
    `${archivedFile}: [Missing task](t-000000000003.md#missing): broken local link t-000000000003.md#missing`,
  ]);
});

test('legacy fallbacks do not excuse missing links outside archived task files or directory anchors', t => {
  const p = fixture(t);
  p.put('backlog/archive/note.md', '[Not a task](../docs/guide.md)\n');
  assert.deepEqual(localMarkdownErrors('backlog/archive/note.md', p.main), [
    'backlog/archive/note.md: [Not a task](../docs/guide.md): broken local link ../docs/guide.md',
  ]);
  p.put('docs/source.md', '[Missing](../missing.md)\n[Directory](../backlog/#active)\n');
  assert.deepEqual(localMarkdownErrors('docs/source.md', p.main), [
    'docs/source.md: [Missing](../missing.md): broken local link ../missing.md',
    'docs/source.md: [Directory](../backlog/#active): directory link cannot carry anchor ../backlog/#active',
  ]);
});
