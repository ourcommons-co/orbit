import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-pm-parent-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Include file contents and directory entries so new receipts/notices are caught,
// as well as overwrites of the checkpoint. All inspected paths are scratch paths.
function tree(dir) {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => [entry.name, entry.isDirectory()
      ? tree(join(dir, entry.name)) : readFileSync(join(dir, entry.name))]);
}

function runFixtures(state) {
  const result = spawnExited(process.execPath, [
    '--test', '--test-name-pattern=^(pm-snapshot rolls|pm-info inspects|pm-mint batch|pm-notebook)',
    'tests/pm-snapshot.test.mjs', 'tests/pm-mint.test.mjs',
  ], {
    cwd: root,
    env: hermeticEnv({ ORBIT_STATE_DIR: state }),
    encoding: 'utf8',
    timeout: 120_000,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}

test('PM fixtures isolate inherited state', (t) => {
  const parent = scratch(t);
  const state = join(parent, 'state');
  mkdirSync(join(state, 'pm'), { recursive: true });
  writeFileSync(join(state, 'pm', 'last-session.json'),
    JSON.stringify({ sha: 'abc1234', at: '2026-11-30T00:00:00.000Z', provider: 'claude' }));
  const before = tree(parent);
  runFixtures(state);
  assert.deepEqual(tree(parent), before, 'fixtures must not change inherited parent state');
});

test('PM fixtures ignore unavailable parent state', async (t) => {
  for (const mode of ['absent', 'unreadable']) {
    await t.test(mode, (t) => {
      const parent = scratch(t);
      const state = join(parent, 'state');
      if (mode === 'unreadable') {
        // A directory in place of JSON cannot be read as a checkpoint, even as root.
        mkdirSync(join(state, 'pm', 'last-session.json'), { recursive: true });
        writeFileSync(join(state, 'pm', 'last-session.json', 'sentinel'), 'keep me\n');
      }
      const before = tree(parent);
      runFixtures(state);
      assert.deepEqual(tree(parent), before, 'unavailable parent state must stay untouched');
    });
  }
});
