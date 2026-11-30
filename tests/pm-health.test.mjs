import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { MEMORY_INDEX_CAP_BYTES, PACK_MAX_BYTES, collectPmHealth, inspectAutoMemory, inspectPacks, renderPmHealth } from '../lib/pm-health.mjs';

function makeHealthFixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-health-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const main = join(base, 'repo');
  const ideas = join(base, 'ideas');
  const wt = join(base, 'wt');
  mkdirSync(home, { recursive: true });
  mkdirSync(main, { recursive: true });
  mkdirSync(ideas, { recursive: true });
  mkdirSync(wt, { recursive: true });

  assert.equal(spawnExited('git', ['init', '-b', 'main', main], { encoding: 'utf8' }).status, 0); hermeticGit(main);
  mkdirSync(join(main, '.orbit'), { recursive: true });
  mkdirSync(join(main, 'ops'), { recursive: true });
  mkdirSync(join(main, 'packs'), { recursive: true });
  writeFileSync(join(main, 'ops', 'real.mjs'), 'export const ok = true;\n');
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify({
    orbit: 1,
    name: 'health-app',
    branches: { base: 'main', protected: ['main'] },
    paths: { worktrees: wt, ideas },
  }, null, 2));
  assert.equal(spawnExited('git', ['-C', main, 'add', '.'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'init'], { encoding: 'utf8' }).status, 0);

  return { base, home, main, ideas };
}

test('pm-health detects auto-memory cap violations, broken repo refs, oversized packs, and stale idea notes', (t) => {
  const { home, main, ideas } = makeHealthFixture(t);
  const env = { HOME: home, ORBIT_IDEAS: ideas, ORBIT_PERSONAL_SYNC: 'off' };

  // Write an oversized Claude auto-memory file with one valid ref and one broken ref
  const mem = inspectAutoMemory(main, { env, home });
  assert.equal(mem.present, false);

  const slug = realpathSync(main).replace(/[^a-zA-Z0-9-]/g, '-');
  const memDir = join(home, '.claude', 'projects', slug, 'memory');
  mkdirSync(memDir, { recursive: true });
  writeFileSync(join(memDir, 'MEMORY.md'), `Refs: \`ops/real.mjs\` and \`ops/missing_gone.mjs\`\n${'x'.repeat(MEMORY_INDEX_CAP_BYTES + 100)}\n`);
  writeFileSync(join(memDir, 'topic-a.md'), '# Topic A\n');

  const memAfter = inspectAutoMemory(main, { env, home });
  assert.equal(memAfter.present, true);
  assert.equal(memAfter.overCap, true);
  assert.equal(memAfter.topicFiles, 1);
  assert.deepEqual(memAfter.brokenRefs, ['ops/missing_gone.mjs']);

  // Oversized pack
  writeFileSync(join(main, 'packs', 'huge.md'), 'p'.repeat(PACK_MAX_BYTES + 50));
  const packs = inspectPacks(main);
  assert.equal(packs.count, 1);
  assert.equal(packs.oversized.length, 1);

  // Stale exploring idea note
  writeFileSync(join(ideas, '2026-09-01-stale.md'), '# Stale idea\n\nStatus: exploring\n');

  const h = collectPmHealth(main, { env, home, now: Date.now() + 45 * 86_400_000 });
  assert.equal(h.status, 'warn');
  assert.ok(h.warnings.some((w) => w.includes('25 KiB')));
  assert.ok(h.warnings.some((w) => w.includes('missing repo path')));
  assert.ok(h.warnings.some((w) => w.includes('knowledge pack')));
  assert.ok(h.warnings.some((w) => w.includes('untouched >30d')));

  const text = renderPmHealth(h);
  assert.match(text, /Orbit Health · health-app · WARN/);
  assert.match(text, /Memory & Harness Hygiene:/);
});
