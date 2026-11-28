import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureChainRun, LIVE_RUN_SENTINEL } from './helpers/ops-chain-run.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

test('Ops fixtures clear inherited chain variables before loading modules or spawning shells', () => {
  // Pin the entry-point boundary even on runners without zsh/Python. Explicit fixture CHAIN_* values can
  // still be supplied later; removing this import must not silently restore the caller's live defaults.
  for (const file of ['ops-tooling.test.mjs', 'ops-ui.test.mjs', 'ops-memory-view.test.mjs']) {
    const source = readFileSync(join(import.meta.dirname, file), 'utf8');
    assert.equal(source.match(/^import .*$/m)?.[0], "import './helpers/no-chain-env.mjs';", file);
  }
});

test('Ops menu fixtures isolate a member session with a non-empty live runs directory', (t) => {
  const runs = mkdtempSync(join(tmpdir(), 'ops-chain-env-'));
  t.after(() => rmSync(runs, { recursive: true, force: true }));
  fixtureChainRun(runs, LIVE_RUN_SENTINEL);
  const snapshot = () => readdirSync(runs, { recursive: true }).sort().map(name => {
    const file = join(runs, name), stat = statSync(file);
    return [name, stat.mtimeMs, stat.isDirectory() ? null : readFileSync(file, 'utf8')];
  });
  const before = snapshot();
  const env = hermeticEnv({ CHAIN_RUNS_DIR: runs, CHAIN_REPO_ROOT: runs,
    CHAIN_RUN_ID: LIVE_RUN_SENTINEL, CHAIN_UNIT: '1', CHAIN_SESSION_ID: 'caller-agent',
    CHAIN_PROGRAM_SESSION_ID: 'caller-program', CHAIN_PROGRAM_LEASE: '7', CHAIN_PLAN: join(runs, 'PLAN.md') });
  delete env.NODE_TEST_CONTEXT;
  const result = spawnExited(process.execPath, ['--test', '--test-name-pattern=menu fixture reads only its own runs',
    'tests/ops-tooling.test.mjs', 'tests/ops-ui.test.mjs'], {
    cwd: join(import.meta.dirname, '..'), env, encoding: 'utf8', timeout: 60_000,
  });
  assert.equal(result.status, 0, `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`);
  assert.deepEqual(snapshot(), before, 'the caller runs are untouched');
});
