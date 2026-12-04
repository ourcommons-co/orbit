import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { extraMaps, selectAffected, staticImportCoverage, suitePreloadCoverage, suitePreloads } from '../ops/test_affected.mjs';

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
  check('chain/run.mjs', ['tests/run.test.mjs', 'tests/start.test.mjs']);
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

// BF-MX4DKULVG5DN: T-MW1GF6V6T2MA's scratch mutations broke each module and saw the paired test fail, yet the
// depth-four closure selected none of these pairs. The closure now follows every static edge.
const MEASURED_EXECUTORS = [
  ['lib/router/profiles.mjs', 'tests/agent-deck.test.mjs'],
  ['chain/mirror.mjs', 'tests/agent-deck.test.mjs'],
  ['ops/mirror_progress.mjs', 'tests/agent-deck.test.mjs'],
  ['plugin/lib/rule-guard.mjs', 'tests/agent-deck.test.mjs'],
  ['lib/ui-design.mjs', 'tests/antigravity-adapter.test.mjs'],
  ['lib/seedling-intake.mjs', 'tests/antigravity-adapter.test.mjs'],
  ['lib/router/codex-controls.mjs', 'tests/aristotle-research.test.mjs'],
  ['plugin/lib/installed.mjs', 'tests/aristotle-brief.test.mjs'],
];

test('measured transitive executors are selected beyond depth four', t => {
  const staticCoverage = staticImportCoverage(root);
  for (const [module, executor] of MEASURED_EXECUTORS) {
    const { tests, unmapped } = selectAffected([module], {}, null, [], { staticCoverage });
    assert.ok(tests.includes(executor), `${module}: expected ${executor}, got ${JSON.stringify(tests)}`);
    assert.deepEqual(unmapped, [], module);
  }
  // A six-edge chain, past the old cap, routes its deepest module; a module no test reaches stays unselected.
  const dir = mkdtempSync(join(tmpdir(), 'orbit-affected-depth-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
  write('tests/deep.test.mjs', "import '../lib/d1.mjs';\n");
  for (let i = 1; i < 6; i++) write(`lib/d${i}.mjs`, `import './d${i + 1}.mjs';\n`);
  write('lib/d6.mjs', 'export const deepest = 6;\n');
  write('lib/orphan.mjs', 'export const orphan = 1;\n');
  const deep = staticImportCoverage(dir);
  for (let i = 1; i <= 6; i++) assert.deepEqual(deep[`lib/d${i}.mjs`], ['tests/deep.test.mjs'], `lib/d${i}.mjs`);
  assert.equal(deep['lib/orphan.mjs'], undefined);
  assert.deepEqual(selectAffected(['lib/orphan.mjs'], {}, null, [], { staticCoverage: deep }),
    { tests: ['tests/static-safety.test.mjs'], unmapped: ['lib/orphan.mjs'] }, 'an unrelated module selects no executor');
});

test('suitePreloads reads relative --import and --require preloads from the test script and refuses a malformed package.json', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-affected-preload-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
  assert.deepEqual(suitePreloads(dir), [], 'no package.json, no preloads');
  assert.deepEqual(suitePreloadCoverage(dir), {});
  for (const file of ['tests/helpers/a.mjs', 'tests/helpers/b.cjs', 'tests/helpers/c.mjs', 'tests/x.test.mjs']) write(file, '\n');
  write('tests/helpers/a.mjs', "import '../../lib/boot.mjs';\n");
  write('lib/boot.mjs', '\n');
  write('package.json', JSON.stringify({ scripts: { test:
    'node --import ./tests/helpers/a.mjs -r ./tests/helpers/b.cjs --require="./tests/helpers/c.mjs" --import tsx --import ./missing.mjs --import ../outside.mjs --test' } }));
  assert.deepEqual(suitePreloads(dir), ['tests/helpers/a.mjs', 'tests/helpers/b.cjs', 'tests/helpers/c.mjs']);
  assert.deepEqual(suitePreloadCoverage(dir)['lib/boot.mjs'], ['tests/x.test.mjs']);
  write('package.json', JSON.stringify({ scripts: { lint: 'eslint' } }));
  assert.deepEqual(suitePreloads(dir), [], 'no test script, no preloads');
  write('package.json', '{broken');
  assert.throws(() => suitePreloads(dir), /package\.json/);
});
