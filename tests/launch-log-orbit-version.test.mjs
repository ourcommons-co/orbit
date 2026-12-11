// Every launch row names the Orbit that wrote it (lib/router/launch-log.mjs, plugin/lib/orbit-build.mjs, EN-MXIY5Y9WRBCO),
// so a regression after an `orbit update` can be told from one after a model change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchRecord } from '../lib/router/launch-log.mjs';
import { orbitBuild } from '../plugin/lib/orbit-build.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const context = { config: { router: { mode: 'shadow' } }, mode: 'shadow', main_mode: 'shadow', mode_source: 'main' };
const FIXED = { harness: 'claude', model: 'claude-opus-5-5', effort: null };

test('a launch row carries orbit: { version, sha } from the build that wrote it', () => {
  const row = launchRecord({ context, fixed: FIXED, site: 'headless', task: 'T-RECORD', id: 'l1', build: () => ({ version: '2026.12.11-1', sha: 'a'.repeat(40) }) });
  assert.deepEqual(row.orbit, { version: '2026.12.11-1', sha: 'a'.repeat(40) });
});

test('an unknown or failing build leaves null fields and never stops the row', () => {
  assert.deepEqual(launchRecord({ context, fixed: FIXED, site: 'headless', id: 'l2', build: () => ({}) }).orbit, { version: null, sha: null });
  assert.deepEqual(launchRecord({ context, fixed: FIXED, site: 'headless', id: 'l3', build: () => { throw new Error('no git'); } }).orbit, { version: null, sha: null });
});

test('orbitBuild reads the commit and the version tag on it, ignoring other tags', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'orbit-build-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim();
  git('init', '-q'); hermeticGit(repo);
  writeFileSync(join(repo, 'f'), 'x');
  git('add', 'f'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-q', '-m', 'x');
  const untagged = orbitBuild(repo);
  assert.equal(untagged.version, null);
  assert.equal(untagged.sha, git('rev-parse', 'HEAD'));
  const tagged = join(repo, 'tagged');
  execFileSync('git', ['clone', '-q', '--no-hardlinks', repo, tagged]); hermeticGit(tagged);
  execFileSync('git', ['-C', tagged, 'tag', 'not-a-version']);
  execFileSync('git', ['-C', tagged, 'tag', '2026.12.10-1']);
  execFileSync('git', ['-C', tagged, 'tag', '2026.12.10-2']);
  assert.deepEqual(orbitBuild(tagged), { version: '2026.12.10-2', sha: untagged.sha });
  assert.deepEqual(orbitBuild(join(repo, 'missing')), { version: null, sha: null });
});
