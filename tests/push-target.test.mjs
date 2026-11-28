import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pushTarget, isOriginDestination } from '../plugin/lib/push-target.mjs';
import { validBranch } from '../plugin/lib/config.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
test('R15: origin aliases, file URLs and dot paths cannot bypass push comparison', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-push-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const remote = join(dir, 'remote.git'); mkdirSync(remote); symlinkSync(remote, join(dir, 'alias'));
  assert.equal(spawnExited('git', ['init', '-q', dir]).status, 0); hermeticGit(dir);
  assert.equal(spawnExited('git', ['-C', dir, 'remote', 'add', 'origin', remote]).status, 0);
  for (const target of [remote + '/.', './remote.git', join(dir, 'alias'), pathToFileURL(remote).href]) assert.equal(isOriginDestination(target, dir), true, target);
  assert.equal(isOriginDestination(join(dir, 'other'), dir), false);
  assert.equal(pushTarget('git@example.invalid:team/repo.git'), pushTarget('https://example.invalid/team/repo'));
});
test('R15: config branch names reject options and invalid git refs', () => {
  for (const b of ['-main', 'a..b', 'a//b', 'a.lock', '.hidden', 'HEAD', 'main/']) assert.equal(validBranch(b), false, b);
  for (const b of ['main', 'release/v1.2', 'feature-a']) assert.equal(validBranch(b), true, b);
});
