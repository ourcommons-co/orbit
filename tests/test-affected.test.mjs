import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { extraMaps, selectAffected } from '../ops/test_affected.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = resolve(import.meta.dirname, '..');

test('a changed test file selects the scanners that read every test file', () => {
  // Each scanner holds a rule over every test file (raw runners; inherited PATH and fixture repositories; wall-clock
  // pauses; an inherited process.env; CHAIN_* cleared before a chain import): a new test that breaks one fails only in
  // CI unless the selection runs it.
  const { tests } = selectAffected(['tests/brand-new.test.mjs'], {});
  for (const scanner of ['tests/chain-env-isolation.test.mjs', 'tests/child-status.test.mjs', 'tests/env-isolation.test.mjs', 'tests/static-safety.test.mjs', 'tests/no-clock-coordination.test.mjs', 'tests/review-inventory.test.mjs']) {
    assert.ok(tests.includes(scanner), scanner);
  }
  assert.deepEqual(selectAffected(['docs/not-a-real-page.md'], {}).tests, ['tests/operator-docs.test.mjs'], 'a docs-only change selects none of them');
});
const extraDir = 'tests/fixtures/review-coverage-extra';
// The tests that read the standing grant's text from the file `config.chain.standingGrant.file` names.
const standingGrantReaders = ['tests/batch-briefs.test.mjs', 'tests/program-pm-practice.test.mjs'];

function project(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-grant-affected-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo'), home = join(dir, 'home');
  mkdirSync(repo); mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Test\nemail = test@example.invalid\n[commit]\ngpgsign = false\n');
  const git = (...args) => {
    const r = spawnExited('git', args, { cwd: repo, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const write = (file, text) => {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), text);
  };
  const config = adoptFixture(repo, { backlog: false, adapter: false });
  config.chain.programGrant = {
    file: 'batches/PROGRAM-GRANT.md', terms: { atMost: { 'limits.budget_usd': 400 } },
  };
  config.chain.standingGrant = {
    file: 'batches/STANDING-GRANT.md', terms: { atMost: { 'limits.unit_cap': 10 } },
  };
  write('.orbit/config.json', JSON.stringify(config));
  write('batches/PROGRAM-GRANT.md', 'Granted budget: 400.\n');
  write('batches/STANDING-GRANT.md', 'Granted unit cap: 10.\n');
  write('notes.txt', 'Fixture.\n');
  const maps = ['tests/fixtures/review-coverage.json',
    ...readdirSync(join(root, extraDir)).filter(file => file.endsWith('.json')).map(file => `${extraDir}/${file}`)];
  for (const file of maps) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    copyFileSync(join(root, file), join(repo, file));
    const map = JSON.parse(readFileSync(join(root, file), 'utf8'));
    for (const covering of Object.values(map).flat()) write(covering, '// fixture test\n');
  }
  // Keep the reader tests present even before a coverage row names them.
  for (const reader of standingGrantReaders) write(reader, '// fixture test\n');
  git('init', '-q', '-b', 'staging'); hermeticGit(repo);
  git('add', '.'); git('commit', '-qm', 'base');
  git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  git('switch', '-qc', 'feature');
  const cli = () => spawnExited(join(root, 'bin/orbit'), ['test', 'affected', '--json'], { cwd: repo, env, encoding: 'utf8' });
  return { config, write, git, cli };
}

// BF-MVK4JI81658D: each input must select the grant reader without a simultaneous test-file edit.
for (const file of ['batches/PROGRAM-GRANT.md', '.orbit/config.json']) {
  test(`CLI selects batch-briefs for a ${file}-only program grant change`, t => {
    const p = project(t);
    p.config.chain.programGrant.terms.atMost['limits.budget_usd'] = 1200;
    p.write(file, file.endsWith('.json') ? JSON.stringify(p.config) : 'Granted budget: 1200.\n');
    assert.equal(p.git('diff', '--name-only'), file);
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(JSON.parse(r.stdout).includes('tests/batch-briefs.test.mjs'), `${file}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
}

// T-MVKXJZQ2138Y: the readers take the grant's path from the config, so no exact-path row named the file itself.
test('CLI selects batch-briefs for a batches/STANDING-GRANT.md-only standing grant change', t => {
  const config = JSON.parse(readFileSync(join(root, '.orbit/config.json'), 'utf8'));
  assert.equal(config.chain.standingGrant.file, 'batches/STANDING-GRANT.md', 'the fixture edits the configured grant');
  for (const reader of standingGrantReaders) {
    assert.match(readFileSync(join(root, reader), 'utf8'), /\bconfig\.chain\.standingGrant\.file\b/, `${reader} reads it`);
  }
  const p = project(t);
  p.write('batches/STANDING-GRANT.md', 'Granted unit cap: 12.\n');
  assert.equal(p.git('diff', '--name-only'), 'batches/STANDING-GRANT.md');
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  for (const reader of standingGrantReaders) assert.ok(JSON.parse(r.stdout).includes(reader), `${reader}: ${r.stdout}`);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
});

test('CLI does not select batch-briefs for an unrelated change', t => {
  const p = project(t);
  p.write('notes.txt', 'Unrelated edit.\n');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), []);
});

// BF-MVR13ELFL3MI: the research test pins code in both runtime files by regex, so a change to either must select it,
// not only a change to the note it checks them against.
const pmPractice = 'tests/program-pm-practice.test.mjs';

test('CLI selects program-pm-practice for a chain/run.mjs or chain/start.mjs change', t => {
  const reader = readFileSync(join(root, pmPractice), 'utf8');
  for (const file of ['chain/run.mjs', 'chain/start.mjs']) {
    assert.ok(reader.includes(`'${file}'`), `${pmPractice} reads ${file}`);
    const p = project(t);
    p.write(file, '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', `base ${file}`);
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file, '// changed\n');
    p.git('commit', '-qam', `change ${file}`);
    assert.equal(p.git('diff', '--name-only', 'origin/staging', 'HEAD'), file);
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(JSON.parse(r.stdout).includes(pmPractice), `${file}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  }
});

test('CLI selects every test that imports chain/program.mjs for a chain/program.mjs-only change', t => {
  const file = 'chain/program.mjs';
  const readers = ['program', 'program-boundary', 'program-check', 'program-runtime', 'ops-program-watch', 'start']
    .map(name => `tests/${name}.test.mjs`);
  for (const reader of readers) {
    assert.ok(readFileSync(join(root, reader), 'utf8').includes(`from '../${file}'`), `${reader} imports ${file}`);
  }
  const p = project(t);
  commitOnly(p, file, readers);
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const selected = JSON.parse(r.stdout);
  assert.deepEqual(readers.filter(reader => !selected.includes(reader)), [], `${file}: ${r.stdout}`);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
});

test('CLI does not select program-pm-practice for an unrelated change', t => {
  const p = project(t);
  p.write('notes.txt', 'Unrelated edit.\n');
  p.git('commit', '-qam', 'unrelated');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.ok(!JSON.parse(r.stdout).includes(pmPractice), r.stdout);
});

// T-MVNF9LEZUQLE: tests/design-map-dev.test.mjs imports ops/design_map.mjs and pins its digest, so an edit there
// must select it beside the module's own test.
const devSet = ['tests/design-map.test.mjs', 'tests/design-map-dev.test.mjs'];

test('CLI: design_map.mjs selects the dev-set test for an ops/design_map.mjs-only change', t => {
  assert.match(readFileSync(join(root, 'tests/design-map-dev.test.mjs'), 'utf8'), /from '\.\.\/ops\/design_map\.mjs'/);
  const p = project(t);
  p.write('ops/design_map.mjs', '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'design map module');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('ops/design_map.mjs', '// changed\n');
  assert.equal(p.git('diff', '--name-only'), 'ops/design_map.mjs');
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  for (const file of devSet) assert.ok(JSON.parse(r.stdout).includes(file), `${file}: ${r.stdout}`);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
});

// BF-MVR6JAC6G7VE: the dev-set test imports docs/research/design-map-dev/evaluate.mjs, which imports these modules,
// so an edit to any one must select it too.
const evaluatorImports = ['embeddings', 'vectors', 'resident', 'rerank'].map(name => `ops/design_map_${name}.mjs`);

test('CLI selects the dev-set test for a change to a module its evaluator imports', t => {
  const evaluator = readFileSync(join(root, 'docs/research/design-map-dev/evaluate.mjs'), 'utf8');
  for (const file of evaluatorImports) {
    assert.ok(evaluator.includes(`from '../../../${file}'`), `evaluate.mjs imports ${file}`);
    const p = project(t);
    p.write(file, '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', `base ${file}`);
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file, '// changed\n');
    assert.equal(p.git('diff', '--name-only'), file);
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(JSON.parse(r.stdout).includes('tests/design-map-dev.test.mjs'), `${file}: ${r.stdout}`);
  }
});

test('CLI does not select the dev-set test for an unrelated change', t => {
  const p = project(t);
  p.write('notes.txt', 'Unrelated edit.\n');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  for (const file of devSet) assert.ok(!JSON.parse(r.stdout).includes(file), `${file}: ${r.stdout}`);
});

// BF-MVRYN3BUB0W5: selection reads exact-path rows, not the import graph, so a module a test reaches through a
// docs/research script needs its own row. One level only: the full closure reaches nearly every module.
const relativeImports = text =>
  [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.mjs)['"]/g)].map(m => m[1]);

test('every research script a test imports selects that test for the modules it imports', () => {
  const maps = [JSON.parse(readFileSync(join(root, 'tests/fixtures/review-coverage.json'), 'utf8')), ...extraMaps(root)];
  const covering = file => maps.flatMap(map => Object.hasOwn(map, file) ? [map[file]].flat() : []);
  const missing = new Set();
  let scripts = 0;
  for (const name of readdirSync(join(root, 'tests')).filter(file => file.endsWith('.test.mjs'))) {
    const test = `tests/${name}`;
    for (const spec of relativeImports(readFileSync(join(root, test), 'utf8'))) {
      const script = posix.join('tests', spec);
      if (!script.startsWith('docs/research/')) continue;
      scripts++;
      for (const imported of relativeImports(readFileSync(join(root, script), 'utf8'))) {
        const file = posix.join(posix.dirname(script), imported);
        if (!covering(file).includes(test)) missing.add(`${file} -> ${test} (via ${script})`);
      }
    }
  }
  assert.ok(scripts > 0, 'some test imports a docs/research script');
  assert.deepEqual([...missing].sort(), []);
});

// T-MVNSUQS6JGV7: the kind templates sit outside the runtime roots, and dispatch renders them through
// ops/task_brief.mjs, so a template-only or renderer-only edit must select the tests that dispatch with them.
const kinds = ['bugfix', 'docs', 'feature', 'hook', 'ops-view', 'refactor'];
const templateReaders = ['tests/templates.test.mjs', 'tests/yolo-briefs.test.mjs'];
const headlessDispatch = 'tests/dispatch-headless.test.mjs';

/** Commit `file` on the fixture's base, then edit it, so the branch's only change is that file. */
function editOnly(p, file) {
  p.write(file, '// base\n');
  for (const reader of [...templateReaders, headlessDispatch]) p.write(reader, '// fixture test\n');
  p.git('add', '.'); p.git('commit', '-qm', `base ${file}`);
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write(file, '// changed\n');
  assert.equal(p.git('diff', '--name-only'), file);
}

test('the kind-template cases cover every shipped kind', () => {
  assert.deepEqual(readdirSync(join(root, 'templates/kinds')).filter(file => file.endsWith('.md'))
    .map(file => file.replace(/\.md$/, '')).sort(), kinds);
});

for (const kind of kinds) {
  test(`CLI: a templates/kinds/${kind}.md-only change selects the kind-template readers`, t => {
    const p = project(t);
    editOnly(p, `templates/kinds/${kind}.md`);
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    for (const file of templateReaders) assert.ok(JSON.parse(r.stdout).includes(file), `${kind}: ${file}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
}

test('CLI: an ops/task_brief.mjs-only change selects the headless-dispatch test', t => {
  // orbit dispatch --headless renders its brief through the shell layer's _task_brief, which runs ops/task_brief.mjs.
  assert.match(readFileSync(join(root, headlessDispatch), 'utf8'), /'--headless'/);
  assert.match(readFileSync(join(root, 'ops/agents.zsh'), 'utf8'), /node "\$OPS_DIR\/task_brief\.mjs"/);
  const p = project(t);
  editOnly(p, 'ops/task_brief.mjs');
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.ok(JSON.parse(r.stdout).includes(headlessDispatch), r.stdout);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
});

test('CLI does not select the dispatch regressions for an unrelated change', t => {
  const p = project(t);
  editOnly(p, 'notes.txt');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  for (const file of [...templateReaders, headlessDispatch]) {
    assert.ok(!JSON.parse(r.stdout).includes(file), `${file}: ${r.stdout}`);
  }
});

// BF-MVR6JAFCZHOW: the rows above name the dispatch tests, not every reader. tests/orbit-skills.test.mjs mints a task
// of each kind with that template's required tags, and these tests spawn ops/task_brief.mjs by path, so a change to
// either must select them.
const kindMinter = 'tests/orbit-skills.test.mjs';
const taskBriefSpawners = ['backlog-cli', 'backlog-spec', 'batch-briefs', 'design-map', 'design-map-brief', 'design-map-study',
  'drain-report-back', 'hooks-packs', 'inbox', 'morse-launch', 'ops-tooling', 'templates', 'ui-design-flow', 'yolo-briefs'].map(name => `tests/${name}.test.mjs`).sort();
const spawnsTaskBrief = /(?:spawnSync|spawnExited|\.cli)\([^\n]*\btask_brief\.mjs\b/;

/** Commit `file` on the fixture's base with `readers` present, then commit a change to it alone. */
function commitOnly(p, file, readers) {
  p.write(file, '// base\n');
  for (const reader of readers) p.write(reader, '// fixture test\n');
  p.git('add', '.'); p.git('commit', '-qm', `base ${file}`);
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write(file, '// changed\n');
  p.git('commit', '-qam', `change ${file}`);
  assert.equal(p.git('diff', '--name-only', 'origin/staging', 'HEAD'), file);
}

test('T-MW1HX4QKAQR4: a commit changing only a test selects the env-isolation scanners that refuse its environment', t => {
  // PR #1071: tests/router-d5.test.mjs passed `env: process.env`, and R1 caught it first in CI.
  const scanners = ['tests/chain-env-isolation.test.mjs', 'tests/env-isolation.test.mjs'];
  const p = project(t);
  commitOnly(p, 'tests/router-d5.test.mjs', scanners);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  for (const scanner of scanners) assert.ok(JSON.parse(r.stdout).includes(scanner), `${scanner}: ${r.stdout}`);
});

test('T-MW1HX4QKAQR4: a project without the scanners is not handed paths node cannot run', t => {
  const scanners = ['tests/chain-env-isolation.test.mjs', 'tests/env-isolation.test.mjs'];
  const p = project(t);
  p.git('rm', '-qf', ...scanners); // project() writes every test a map row names
  commitOnly(p, 'tests/router-d5.test.mjs', []);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  const selected = JSON.parse(r.stdout);
  assert.ok(selected.includes('tests/router-d5.test.mjs'), r.stdout);
  for (const scanner of scanners) assert.ok(!selected.includes(scanner), r.stdout);
});

test('CLI selects ops and plugin importers for module-only commits', async t => {
  const cases = [
    ['ops/activity.mjs', 'tests/ops-ui.test.mjs'],
    ['plugin/lib/autonomy.mjs', 'tests/autonomy-flags.test.mjs'],
  ];
  const readers = cases.map(([, reader]) => reader);
  for (const [file, reader] of cases) await t.test(file, t => {
    const p = project(t);
    commitOnly(p, file, readers);
    for (const test of readers) assert.equal(p.git('show', `origin/staging:${test}`), '// fixture test');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(JSON.parse(r.stdout).includes(reader), `${file} must select ${reader}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
  await t.test('unrelated notes.txt commit selects neither importer', t => {
    const p = project(t);
    commitOnly(p, 'notes.txt', readers);
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout), []);
  });
});

test('CLI selects lib importers for module-only commits', async t => {
  const cases = [
    ['lib/adopt.mjs', 'tests/agent-deck-recovery.test.mjs'],
    ['lib/yolo.mjs', 'tests/unblock.test.mjs'],
  ];
  const readers = cases.map(([, reader]) => reader);
  for (const [file, reader] of cases) await t.test(file, t => {
    const p = project(t);
    commitOnly(p, file, readers);
    for (const test of readers) assert.equal(p.git('show', `origin/staging:${test}`), '// fixture test');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(JSON.parse(r.stdout).includes(reader), `${file} must select ${reader}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
  await t.test('unrelated notes.txt commit selects neither lib importer', t => {
    const p = project(t);
    commitOnly(p, 'notes.txt', readers);
    for (const test of readers) assert.equal(p.git('show', `origin/staging:${test}`), '// fixture test');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout), []);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
});

test('CLI selects test-module importers for module-only commits', async t => {
  const cases = [
    ['tests/helpers/child-status.mjs', 'tests/backlog-cli.test.mjs'],
    ['tests/helpers/ops-fixture.mjs', 'tests/test-affected.test.mjs'],
    ['tests/scan.test.mjs', 'tests/program-state.test.mjs'],
  ];
  const readers = cases.map(([, reader]) => reader);
  for (const [file, reader] of cases) await t.test(file, t => {
    const p = project(t);
    commitOnly(p, file, readers);
    for (const test of readers) assert.equal(p.git('show', `origin/staging:${test}`), '// fixture test');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(JSON.parse(r.stdout).includes(reader), `${file} must select ${reader}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
  await t.test('unrelated notes.txt commit selects no test-module importer', t => {
    const p = project(t);
    commitOnly(p, 'notes.txt', readers);
    for (const test of readers) assert.equal(p.git('show', `origin/staging:${test}`), '// fixture test');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout), []);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
});

// BF-MVTHB3NU2BYH: generated imports inside node -e programs need explicit routes too.
const nodeEvalImports = [
  ['ops/backlog_cli.mjs', 'tests/ops-brainstorm.test.mjs'],
  ['ops/stranded_tasks.mjs', 'tests/backlog-cli.test.mjs'],
];
const nodeEvalReaders = nodeEvalImports.map(([, reader]) => reader);

test('CLI selects tests importing ops modules inside node eval programs', async t => {
  for (const [file, reader] of nodeEvalImports) await t.test(file, t => {
    const p = project(t);
    commitOnly(p, file, nodeEvalReaders);
    for (const test of nodeEvalReaders) assert.equal(p.git('show', `origin/staging:${test}`), '// fixture test');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.ok(JSON.parse(r.stdout).includes(reader), `${file} must select ${reader}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
});

test('CLI excludes node eval import readers for an unrelated change', t => {
  const p = project(t);
  commitOnly(p, 'notes.txt', nodeEvalReaders);
  for (const test of nodeEvalReaders) assert.equal(p.git('show', `origin/staging:${test}`), '// fixture test');
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const selected = JSON.parse(r.stdout);
  for (const reader of nodeEvalReaders) assert.ok(!selected.includes(reader), `${reader}: ${r.stdout}`);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
});

test('CLI selects every test that spawns ops/task_brief.mjs or mints from a kind template', t => {
  assert.match(readFileSync(join(root, kindMinter), 'utf8'), /\bTEMPLATES\[kind\]\.required\b/, `${kindMinter} mints`);
  const spawners = readdirSync(join(root, 'tests')).filter(name => name.endsWith('.test.mjs')).map(name => `tests/${name}`)
    .filter(file => spawnsTaskBrief.test(readFileSync(join(root, file), 'utf8'))).sort();
  assert.deepEqual(spawners, taskBriefSpawners, 'a test that spawns ops/task_brief.mjs needs a row and a place here');
  const cases = [...kinds.map(kind => [`templates/kinds/${kind}.md`, [kindMinter]]),
    ['ops/task_brief.mjs', taskBriefSpawners]];
  for (const [file, readers] of cases) {
    const p = project(t);
    commitOnly(p, file, readers);
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    const selected = JSON.parse(r.stdout);
    for (const reader of readers) assert.ok(selected.includes(reader), `${file}: ${reader}: ${r.stdout}`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  }
});

test('CLI selects no kind-template minter or task_brief.mjs spawner for an unrelated change', t => {
  const p = project(t);
  commitOnly(p, 'notes.txt', [kindMinter, ...taskBriefSpawners]);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), []);
});

test('CLI selects every test that spawns ops/tab_status.mjs for an ops/tab_status.mjs-only change', t => {
  const readers = ['tests/ops-codex.test.mjs', 'tests/tab-speech.test.mjs'];
  for (const reader of readers) {
    assert.match(readFileSync(join(root, reader), 'utf8'), /spawn\([^\n]*join\(OPS, 'tab_status\.mjs'\)/);
  }
  const p = project(t);
  commitOnly(p, 'ops/tab_status.mjs', readers);
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const selected = JSON.parse(r.stdout);
  for (const reader of readers) assert.ok(selected.includes(reader), `${reader}: ${r.stdout}`);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
});

// T-MVT4QUJM23C0: ops/templates.mjs loads every kind template at import, so a change to it selects every test that
// imports it, and a template-only change selects the importers that assert a template's text. ops-brainstorm reads
// TEMPLATE_POINTER and TEMPLATE_DIR, voyager-design reads KINDS: the module, not a template's text.
const templatesImporters = ['backlog-cli', 'ops-brainstorm', 'orbit-skills', 'packs', 'readiness', 'templates', 'voyager-design',
  'yolo-briefs'].map(name => `tests/${name}.test.mjs`);
const importsTemplates = /\bfrom\s*['"]\.\.\/ops\/templates\.mjs['"]/;
const templateTextReads = {
  'tests/backlog-cli.test.mjs': [/\bTEMPLATES\.feature\.required\b/, /\bsection\('bugfix', 'Tests that prove it'\)/],
  'tests/orbit-skills.test.mjs': [/\bTEMPLATES\[kind\]\.required\b/],
  'tests/packs.test.mjs': [/\bTEMPLATES\[kind\]\.required\b/],
  'tests/readiness.test.mjs': [/\bObject\.entries\(TEMPLATES\)/, /\.check_hint\b/],
  'tests/templates.test.mjs': [/\bsection\(kind, s\)/],
  'tests/yolo-briefs.test.mjs': [/\bsection\("bugfix", "How"\)/],
};

test('CLI selects every test that reads kind templates through ops/templates.mjs', t => {
  const importers = readdirSync(join(root, 'tests')).filter(name => name.endsWith('.test.mjs')).map(name => `tests/${name}`)
    .filter(file => importsTemplates.test(readFileSync(join(root, file), 'utf8'))).sort();
  assert.deepEqual(importers, templatesImporters, 'a test that imports ops/templates.mjs needs a row and a place here');
  for (const [file, reads] of Object.entries(templateTextReads)) {
    for (const read of reads) assert.match(readFileSync(join(root, file), 'utf8'), read, `${file} reads a template`);
  }
  const cases = [['ops/templates.mjs', templatesImporters],
    ...kinds.map(kind => [`templates/kinds/${kind}.md`,
      kind === 'feature' ? [...Object.keys(templateTextReads), 'tests/voyager-design.test.mjs'].sort() : Object.keys(templateTextReads)])];
  for (const [file, readers] of cases) {
    const p = project(t);
    commitOnly(p, file, templatesImporters);
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout).filter(test => templatesImporters.includes(test)), readers, file);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  }
});

test('CLI selects no ops/templates.mjs reader for an unrelated change', t => {
  const p = project(t);
  commitOnly(p, 'notes.txt', templatesImporters);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), []);
});

test('CLI selects the discovered Voyager task fixture for a feature template change', t => {
  const p = project(t);
  commitOnly(p, 'templates/kinds/feature.md', ['tests/voyager-design.test.mjs']);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.ok(JSON.parse(r.stdout).includes('tests/voyager-design.test.mjs'), `feature: ${r.stdout}`);
  const p2 = project(t);
  p2.write('notes.txt', 'Unrelated edit.\n');
  const r2 = p2.cli();
  assert.equal(r2.status, 0, r2.stderr);
  assert.equal(r2.stderr, '');
  assert.ok(!JSON.parse(r2.stdout).includes('tests/voyager-design.test.mjs'), `notes: ${r2.stdout}`);
});

// T-MVTFEG4ITQBP: these fixtures pin required tags reached through a runtime module.
const runtimeTemplateReaders = {
  bugfix: ['tests/backlog-cli.test.mjs', 'tests/backlog-lint.test.mjs', 'tests/backlog-refresh.test.mjs',
    'tests/readiness.test.mjs', 'tests/templates.test.mjs'],
  docs: ['tests/backlog-cli.test.mjs', 'tests/backlog-lint.test.mjs', 'tests/templates.test.mjs'],
  feature: ['tests/acceptance-timeout.test.mjs', 'tests/adopt.test.mjs', 'tests/backlog-cli.test.mjs',
    'tests/backlog-lint.test.mjs', 'tests/ops-test-affected.test.mjs', 'tests/orbit-backlog.test.mjs',
    'tests/readiness.test.mjs', 'tests/ready.test.mjs', 'tests/voyager-design.test.mjs'],
  hook: [],
  'ops-view': ['tests/ops-backlog.test.mjs'],
  refactor: ['tests/backlog-lint.test.mjs'],
};
const runtimeTemplateFixtures = {
  'tests/acceptance-timeout.test.mjs': [/criterion\('BEHAVIOUR', [^\n]*'behaviour-test'\)/,
    /criterion\('DOCS', [^\n]*'docs-updated'\)/, /criterion\('SUITE', [^\n]*'suite-green'\)/],
  'tests/adopt.test.mjs': [/const tagged = \{ kind: 'feature'/,
    /covers: \['behaviour-test', 'docs-updated', 'suite-green'\]/],
  'tests/backlog-cli.test.mjs': [/withCriteria\(good, 'bugfix', crit\('regression-test',[^\n]*crit\('suite-green'\)/,
    /withCriteria\(both, 'docs', crit\('\[docs-accurate, suite-green\]'\)/, /TEMPLATES\.feature\.required/],
  // This test lints the checkout's real tasks as well as its hard-coded feature fixtures.
  'tests/backlog-lint.test.mjs': [/spawnSync\(process.execPath, \[cli, 'lint'\], \{ cwd: ROOT/],
  'tests/backlog-refresh.test.mjs': [/const passing = \[[^\n]*covers: \['regression-test', 'suite-green'\]/],
  'tests/ops-backlog.test.mjs': [/const SPECIFIED = \[crit\('AC1', 'view-test',[^\n]*crit\('AC2', 'docs-updated',[^\n]*crit\('AC3', 'suite-green'/],
  // The copied test executes the feature fixtures in backlog-lint, against the linked runtime modules.
  'tests/ops-test-affected.test.mjs': [/copyFileSync\(resolve\(import\.meta\.dirname, 'backlog-lint\.test\.mjs'\)/,
    /spawnExited\(process.execPath, \['--test', 'tests\/backlog-lint\.test\.mjs'\]/],
  'tests/orbit-backlog.test.mjs': [/covers: \[behaviour-test, docs-updated, suite-green\]/],
  'tests/readiness.test.mjs': [/kind: 'bugfix', acceptance_criteria: \[ac\('suite-green'/,
    /const complete = [^\n]*ac\('behaviour-test'\)[^\n]*ac\('docs-updated',[^\n]*ac\('suite-green'/],
  'tests/ready.test.mjs': [/acceptance_criteria: \['behaviour-test', 'docs-updated', 'suite-green'\]\.map/],
  'tests/templates.test.mjs': [/TEMPLATES\.bugfix\.required\.map\(\(r\) => r\.tag\)/,
    /TEMPLATES\.docs\.required\.map\(r => r\.tag\)/],
  'tests/voyager-design.test.mjs': [/covers: \[behaviour-test, docs-updated, suite-green\]/],
};

test('CLI selects every test that reaches a kind template through a runtime module', async t => {
  assert.deepEqual(Object.keys(runtimeTemplateReaders), kinds, 'every kind was probed, including empty results');
  const allReaders = [...new Set(Object.values(runtimeTemplateReaders).flat())].sort();
  // Existing direct-reader rows intentionally cover every kind; only the additional readers are kind-specific.
  const additionalReaders = allReaders.filter(reader => !Object.hasOwn(templateTextReads, reader));
  for (const reader of allReaders) {
    const source = readFileSync(join(root, reader), 'utf8');
    for (const fixture of runtimeTemplateFixtures[reader]) {
      assert.match(source, fixture, `${reader} pins required tags`);
    }
  }
  for (const [kind, readers] of Object.entries(runtimeTemplateReaders)) await t.test(kind, t => {
    const file = `templates/kinds/${kind}.md`;
    const p = project(t);
    commitOnly(p, file, allReaders);
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    const selected = JSON.parse(r.stdout);
    assert.deepEqual(readers.filter(reader => !selected.includes(reader)), [], `${file}: ${r.stdout}`);
    assert.deepEqual(selected.filter(reader => additionalReaders.includes(reader)),
      readers.filter(reader => additionalReaders.includes(reader)), `${file}: only measured additional readers`);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
});

test('CLI selects no transitive kind-template reader for an unrelated change', t => {
  const readers = [...new Set(Object.values(runtimeTemplateReaders).flat())].sort();
  const p = project(t);
  commitOnly(p, 'notes.txt', readers);
  for (const reader of readers) assert.equal(p.git('show', `origin/staging:${reader}`), '// fixture test');
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const selected = JSON.parse(r.stdout);
  for (const reader of readers) assert.ok(!selected.includes(reader), `${reader}: ${r.stdout}`);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
});
