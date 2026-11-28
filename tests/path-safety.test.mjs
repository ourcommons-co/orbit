import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { containedPath, runPath } from '../plugin/lib/paths.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { readTasks } from '../ops/backlog_cli.mjs';

test('R4: config, backlog and run paths reject traversal and escaping symlinks', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-paths-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'repo'); mkdirSync(root);
  symlinkSync(dir, join(root, 'outside'));
  for (const p of ['../escape', '/absolute', 'outside/new', 'a\nother']) assert.throws(() => containedPath(root, p));
  for (const id of ['.', '..', '../escape', 'outside']) assert.throws(() => runPath(root, id));
  assert.equal(containedPath(root, 'new/child'), join(root, 'new/child'));
  const config = { orbit: 1, name: 'demo', branches: { base: 'main', protected: ['main'] }, backlog: { dir: 'outside', cli: 'cli' } };
  assert.ok(validate(config, { root }).some(e => e.includes('backlog.dir: path escapes')));
  writeFileSync(join(dir, 'target'), 'private');
  symlinkSync(join(dir, 'target'), join(root, 't-123456789abc.md'));
  assert.throws(() => readTasks({ root, dir: root }), /escapes/);
});
