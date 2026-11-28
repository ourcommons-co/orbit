// Executable spec for plugin/scripts/memory-index-lint.mjs.
// Hermetic: builds fake memory directories under tmpdir; never reads the live
// memory directory (every run passes --file explicitly).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INBOX_FILE, INBOX_MAX_ROWS, SECTIONS, ROW_MAX_BYTES } from '../plugin/scripts/memory-row-validator.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const LINT = new URL('../plugin/scripts/memory-index-lint.mjs', import.meta.url).pathname;

function fakeMemDir({ topics = 3 } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'oc-lint-'));
  const dir = join(base, '.claude/projects/-Users-someone-project/memory');
  mkdirSync(dir, { recursive: true });
  const files = [];
  for (let i = 0; i < topics; i++) {
    const f = `procedural-t${i}.md`;
    writeFileSync(join(dir, f), `---\nname: t${i}\n---\nbody`);
    files.push(f);
  }
  const index = ['# Project — Cross-Session Memory', '> Index only', '', '## Procedural', ...files.map((f, i) => `- [t${i}](${f}) - when t${i}`), ''].join('\n');
  writeFileSync(join(dir, 'MEMORY.md'), index);
  return { dir, files };
}
const lint = (args) => spawnExited(process.execPath, [LINT, ...args], { encoding: 'utf8' });
const lintJson = (dir, extra = []) => {
  const r = lint(['--file', join(dir, 'MEMORY.md'), '--json', ...extra]);
  return { r, json: JSON.parse(r.stdout) };
};
function writeInbox(dir, rows) {
  const text = ['# Memory inbox', '', '## Procedural', ...rows, ''].join('\n');
  writeFileSync(join(dir, INBOX_FILE), text);
}

test('missing index file: structured not-found result, exit 0 in non-strict mode, no live fallback', () => {
  const r = lint(['--file', '/definitely/not/here/MEMORY.md', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const json = JSON.parse(r.stdout);
  assert.equal(json.ok, false);
  assert.match(json.error, /not found/);
  assert.match(json.error, /\/definitely\/not\/here\/MEMORY\.md/);
  assert.equal(lint(['--file', '/definitely/not/here/MEMORY.md', '--strict']).status, 1);
});

test('missing and zero-byte inboxes both report zero pending rows and are strict-valid', () => {
  const { dir } = fakeMemDir();
  let { r, json } = lintJson(dir);
  assert.equal(r.status, 0);
  assert.equal(json.inboxRows, 0);
  assert.deepEqual(json.inboxErrors, []);
  writeFileSync(join(dir, INBOX_FILE), '');
  ({ r, json } = lintJson(dir, ['--strict']));
  assert.equal(r.status, 0);
  assert.equal(json.inboxRows, 0);
});

test('one-line output carries the pending-row suffix', () => {
  const { dir, files } = fakeMemDir();
  writeInbox(dir, [`- [x](${files[0]}) - when x`, `- [y](${files[1]}) - when y`]);
  const r = lint(['--file', join(dir, 'MEMORY.md'), '--one-line']);
  assert.equal(r.status, 0);
  assert.match(r.stdout.trim(), /; inbox 2 rows pending$/);
  const counted = lint(['--file', join(dir, 'MEMORY.md'), '--one-line', '--with-counts']);
  assert.equal(counted.status, 0);
  assert.equal(counted.stdout, `2 ${INBOX_MAX_ROWS}\n${r.stdout}`, 'one read supplies the menu count and its human summary');
});

test('strict passes at the inbox limit and fails one past it', () => {
  const { dir } = fakeMemDir({ topics: INBOX_MAX_ROWS + 1 });
  const files = Array.from({ length: INBOX_MAX_ROWS + 1 }, (_, i) => `procedural-t${i}.md`);
  writeInbox(dir, files.slice(0, INBOX_MAX_ROWS).map((f, i) => `- [t${i}](${f}) - when t${i}`));
  let { r, json } = lintJson(dir, ['--strict']);
  assert.equal(json.inboxRows, INBOX_MAX_ROWS);
  assert.equal(r.status, 0, `strict should pass at ${INBOX_MAX_ROWS}: ${r.stdout}`);
  writeInbox(dir, files.map((f, i) => `- [t${i}](${f}) - when t${i}`));
  ({ r, json } = lintJson(dir, ['--strict']));
  assert.equal(json.inboxRows, INBOX_MAX_ROWS + 1);
  assert.equal(r.status, 1, `strict should fail at ${INBOX_MAX_ROWS + 1}`);
  assert.equal(lintJson(dir).r.status, 0, 'non-strict still exits 0');
  // --index-only lets /memory-consolidate verify a PROPOSED index while the
  // live inbox is legitimately over the limit (that is exactly when it drains).
  ({ r, json } = lintJson(dir, ['--strict', '--index-only']));
  assert.equal(r.status, 0, 'strict --index-only ignores the inbox for ok');
  assert.equal(json.indexOnly, true);
  assert.equal(json.inboxRows, INBOX_MAX_ROWS + 1, 'inbox is still reported');
  assert.equal(json.inboxOk, false, 'inbox status is still reported truthfully');
});

test('strict fails on a malformed, over-long, marker-bearing or dangling inbox row', () => {
  const { dir, files } = fakeMemDir();
  const cases = [
    ['garbage', 'not a row at all'],
    ['over 120 B', `- [t0](${files[0]}) - ${'x'.repeat(ROW_MAX_BYTES)}`],
    ['marker', `- [t0](${files[0]}) - RESOLVED last week`],
    ['dangling', '- [gone](procedural-gone.md) - when gone'],
  ];
  for (const [label, row] of cases) {
    writeInbox(dir, [row]);
    const { r, json } = lintJson(dir, ['--strict']);
    assert.equal(r.status, 1, `${label}: strict should fail`);
    assert.ok(json.inboxErrors.length >= 1, `${label}: diagnostics present`);
  }
  writeInbox(dir, [`- [t0](${files[0]}) - when t0`]);
  assert.equal(lintJson(dir, ['--strict']).r.status, 0, 'a valid row is strict-clean');
});

test('main-index orphan computation ignores inbox membership', () => {
  const { dir } = fakeMemDir();
  writeFileSync(join(dir, 'procedural-only-in-inbox.md'), '---\nname: o\n---\nbody');
  writeInbox(dir, ['- [o](procedural-only-in-inbox.md) - when o']);
  const { json } = lintJson(dir);
  assert.ok(json.orphanFiles.includes('procedural-only-in-inbox.md'), 'still an orphan of the main index');
  assert.ok(!json.orphanFiles.includes(INBOX_FILE), 'the inbox itself is never an orphan');
  assert.equal(json.inboxRows, 1);
});

test('inbox priority metadata is validated separately from the hook', () => {
  const { dir, files } = fakeMemDir();
  for (const priority of ['high', 'normal', 'low', 'urgent']) {
    writeInbox(dir, [`- [t0](${files[0]}) - when t0 <!-- priority: ${priority} -->`]);
    const { r, json } = lintJson(dir, ['--strict']);
    assert.equal(r.status, priority === 'urgent' ? 1 : 0, r.stdout);
    if (priority === 'urgent') assert.match(json.inboxErrors.join(' '), /priority must be one of high, normal, low/);
    else assert.deepEqual(json.inboxErrors, []);
  }
});

test('json report exposes the shared-validator section list', () => {
  const { dir } = fakeMemDir();
  const { json } = lintJson(dir);
  assert.deepEqual(json.sections, SECTIONS);
  assert.equal(json.inboxMaxRows, INBOX_MAX_ROWS);
});

// EN-MWYXU6GZ8B8U: an edit to an indexed topic waits in _staged/ for the swap; it is listed, never an orphan or a link.
test('a staged body is neither an orphan topic nor a dangling link', () => {
  const { dir, files } = fakeMemDir();
  mkdirSync(join(dir, '_staged'));
  writeFileSync(join(dir, '_staged', files[0]), '---\nname: t0\n---\nan edit waiting for the swap');
  writeFileSync(join(dir, '_staged', 'lone.md'), '---\nname: lone\n---\nstaged, with no live topic');
  const { r: run, json: r } = lintJson(dir, ['--strict']);
  assert.equal(run.status, 0, run.stdout);
  assert.deepEqual(r.orphanFiles, []);
  assert.deepEqual(r.danglingLinks, []);
  assert.deepEqual(r.stagedFiles, ['lone.md', files[0]].sort());
  assert.equal(r.ok, true);
  const human = lint(['--file', join(dir, 'MEMORY.md')]);
  assert.match(human.stdout, /staged +2: lone\.md, procedural-t0\.md/);
});
