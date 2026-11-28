import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { extraMaps, selectAffected, staticImportCoverage } from '../ops/test_affected.mjs';

const root = resolve(import.meta.dirname, '..');

test('a changed test file selects the scanners that read every test file', () => {
  const { tests } = selectAffected(['tests/brand-new.test.mjs'], {});
  for (const scanner of ['tests/chain-env-isolation.test.mjs', 'tests/child-status.test.mjs', 'tests/env-isolation.test.mjs', 'tests/static-safety.test.mjs', 'tests/no-clock-coordination.test.mjs', 'tests/review-inventory.test.mjs']) {
    assert.ok(tests.includes(scanner), scanner);
  }
  assert.deepEqual(selectAffected(['docs/not-a-real-page.md'], {}).tests, ['tests/operator-docs.test.mjs'], 'a top-level docs edit selects operator-docs');
  assert.deepEqual(selectAffected(['docs/research/not-a-real-study.md'], {}).tests, [], 'docs/research edits do not trigger operator-docs');
});

test('Orbit carries zero hand-maintained review-coverage-extra JSON files', () => {
  assert.equal(existsSync(resolve(root, 'tests/fixtures/review-coverage-extra')), false);
  assert.deepEqual(extraMaps(root), []);
});

test('staticImportCoverage automatically routes real Orbit modules to their importing and spawning tests', () => {
  const map = staticImportCoverage(root);
  const check = (file, expectedTests) => {
    const selected = map[file] ?? [];
    for (const t of expectedTests) {
      assert.ok(selected.includes(t), `${file}: expected staticImportCoverage to select ${t}, got ${JSON.stringify(selected)}`);
    }
  };
  check('chain/program.mjs', ['tests/program.test.mjs', 'tests/program-boundary.test.mjs', 'tests/program-check.test.mjs', 'tests/start.test.mjs']);
  check('lib/adopt.mjs', ['tests/adopt.test.mjs', 'tests/agent-deck-recovery.test.mjs']);
  check('lib/yolo.mjs', ['tests/unblock.test.mjs']);
  check('ops/activity.mjs', ['tests/ops-ui.test.mjs']);
  check('plugin/lib/autonomy.mjs', ['tests/autonomy-flags.test.mjs']);
  check('tests/helpers/child-status.mjs', ['tests/backlog-cli.test.mjs']);
  check('tests/helpers/ops-fixture.mjs', ['tests/ops-test-affected.test.mjs']);
  check('ops/templates.mjs', ['tests/templates.test.mjs', 'tests/yolo-briefs.test.mjs', 'tests/backlog-cli.test.mjs']);
  check('ops/task_brief.mjs', ['tests/templates.test.mjs', 'tests/backlog-cli.test.mjs']);
  check('ops/test_affected.mjs', ['tests/ops-test-affected.test.mjs', 'tests/test-affected.test.mjs', 'tests/review-inventory.test.mjs']);
});
