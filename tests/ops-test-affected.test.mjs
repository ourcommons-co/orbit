import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, renameSync, readFileSync, copyFileSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { extraMaps, referencesJev } from '../ops/test_affected.mjs';

test('brief gate research references stay manual while runtime and other docs remain guarded', () => {
  const text = ['experiments', 'jev', 'design-map-brief-gate.mjs'].join('/');
  for (const path of ['docs/research/design-map-brief-gate.md', 'docs/superpowers/plans/2026-10-28-brief-gate.md',
    'tests/fixtures/review-coverage-extra/jev-design-map-brief-gate.json']) {
    assert.equal(referencesJev(path, text), false);
  }
  for (const path of ['ops/task_brief.mjs', 'lib/design-map-brief.mjs', 'docs/OPS-MENU.md']) {
    assert.equal(referencesJev(path, text), true);
  }
});

test('the fresh and larger Jev rerank studies stay manual: their reports and scripts may name the experiment, other research may not', () => {
  const text = ['experiments', 'jev', 'design-map-rerank-fresh.mjs'].join('/');
  for (const path of ['docs/research/design-map-jev-rerank-fresh.md', 'docs/research/design-map-jev-rerank-fresh/metrics.mjs',
    'tests/fixtures/review-coverage-extra/jev-design-map-rerank-fresh.json', 'docs/research/design-map-jev-rerank-larger.md',
    'docs/research/design-map-jev-rerank-larger/judge.mjs', 'tests/fixtures/review-coverage-extra/jev-design-map-rerank-larger.json']) {
    assert.equal(referencesJev(path, text), false, path);
  }
  assert.equal(referencesJev('docs/research/design-map-retrieval-fresh/metrics.mjs', text), true);
});

const orbit = resolve(import.meta.dirname, '../bin/orbit');
/** Orbit's own extra rows as one map, each path's tests unioned across the files that name it, as the reader does. */
function orbitExtra() {
  const rows = {};
  for (const map of extraMaps(resolve(import.meta.dirname, '..'))) {
    for (const [path, tests] of Object.entries(map)) rows[path] = [...new Set([...(rows[path] ?? []), ...[tests].flat()])];
  }
  return rows;
}
const coverage = {
  'ops/alpha.mjs': 'tests/alpha.test.mjs',
  'ops/shared.mjs': 'tests/alpha.test.mjs',
  'lib/beta.mjs': 'tests/beta.test.mjs',
};

function project(t, { map = coverage, extra = null, adopted = true, backlog = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-affected-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'repo'), home = join(dir, 'home');
  mkdirSync(root); mkdirSync(home);
  const env = {
    ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Test\nemail = test@example.invalid\n[commit]\ngpgsign = false\n');
  const git = (...args) => {
    const r = spawnExited('git', args, { cwd: root, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const write = (path, text = '// changed\n') => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  if (adopted) adoptFixture(root, { base: 'staging', backlog: false, adapter: false, chain: false, commands: {}, extra: backlog ? { backlog } : {} });
  write('.gitignore', 'ignored/\n');
  for (const file of [...Object.keys(coverage), ...Object.values(coverage), 'tests/deleted.test.mjs']) write(file, '// base\n');
  if (map !== null) write('tests/fixtures/review-coverage.json', JSON.stringify(map));
  if (extra !== null) write('tests/fixtures/review-coverage-extra/fixture.json', JSON.stringify(extra));
  git('init', '-q', '-b', adopted ? 'staging' : 'main'); hermeticGit(root);
  git('add', '.'); git('commit', '-qm', 'base');
  git('update-ref', `refs/remotes/origin/${adopted ? 'staging' : 'main'}`, 'HEAD');
  git('switch', '-qc', 'feature');
  const cli = (args = [], cwd = root) => spawnExited(orbit, ['test', 'affected', ...args], { cwd, env, encoding: 'utf8' });
  return { root, write, git, cli, env };
}

test('pure selection maps changed runtime files, unions changed tests, sorts and deduplicates', async () => {
  const { selectAffected } = await import('../ops/test_affected.mjs');
  assert.deepEqual(selectAffected([
    'lib/beta.mjs', 'ops/alpha.mjs', 'ops/shared.mjs', 'tests/alpha.test.mjs',
    'tests/new.test.mjs', 'README.md', 'ops/new.mjs',
  ], coverage), {
    tests: ['tests/alpha.test.mjs', 'tests/beta.test.mjs', 'tests/chain-env-isolation.test.mjs', 'tests/child-status.test.mjs', 'tests/env-isolation.test.mjs', 'tests/new.test.mjs', 'tests/no-clock-coordination.test.mjs', 'tests/operator-docs.test.mjs', 'tests/review-inventory.test.mjs', 'tests/static-safety.test.mjs'],
    unmapped: ['ops/new.mjs'],
  });
  assert.deepEqual(selectAffected([], coverage), { tests: [], unmapped: [] });
  assert.deepEqual(selectAffected(['tests/new.test.mjs', 'README.md'], null), {
    tests: ['tests/chain-env-isolation.test.mjs', 'tests/child-status.test.mjs', 'tests/env-isolation.test.mjs', 'tests/new.test.mjs', 'tests/no-clock-coordination.test.mjs', 'tests/operator-docs.test.mjs', 'tests/review-inventory.test.mjs', 'tests/static-safety.test.mjs'], unmapped: [],
  });
  assert.deepEqual(selectAffected(['src/custom.mjs'], { 'src/custom.mjs': 'tests/custom.test.mjs' }), {
    tests: ['tests/custom.test.mjs'], unmapped: [],
  });
});

test('pure selection adds every test an extra map names, without changing what counts as unmapped', async () => {
  const { selectAffected } = await import('../ops/test_affected.mjs');
  const extra = [{ 'ops/alpha.mjs': 'tests/docs.test.mjs' }, { 'ops/new.mjs': ['tests/docs.test.mjs', 'tests/more.test.mjs'] }];
  assert.deepEqual(selectAffected(['ops/alpha.mjs', 'ops/new.mjs'], coverage, null, extra), {
    tests: ['tests/alpha.test.mjs', 'tests/docs.test.mjs', 'tests/more.test.mjs', 'tests/static-safety.test.mjs'], unmapped: ['ops/new.mjs'],
  });
});

test('R16: pure selection adds the backlog lint test for any change under the backlog dir, and only for it', async () => {
  const { selectAffected } = await import('../ops/test_affected.mjs');
  const lint = { tests: ['tests/backlog-lint.test.mjs'], unmapped: [] };
  for (const backlogDir of ['backlog', './backlog/', 'backlog/']) {
    assert.deepEqual(selectAffected(['backlog/bf-aaaaaaaaaaaa.md'], coverage, null, [], { backlogDir }), lint, backlogDir);
  }
  assert.deepEqual(selectAffected(['backlog/archive/t-aaaaaaaaaaaa.md', 'backlog/README.md'], coverage, null, [],
    { backlogDir: 'backlog' }), lint, 'an archived task and the folder README');
  assert.deepEqual(selectAffected(['docs/backlog/t-aaaaaaaaaaaa.md'], coverage, null, [], { backlogDir: 'docs/backlog' }),
    { tests: ['tests/backlog-lint.test.mjs', 'tests/operator-docs.test.mjs'], unmapped: [] });
  assert.deepEqual(selectAffected(['ops/alpha.mjs', 'backlogs/x.md', 'docs/backlog.md'], coverage, null, [], { backlogDir: 'backlog' }),
    { tests: ['tests/alpha.test.mjs', 'tests/operator-docs.test.mjs', 'tests/static-safety.test.mjs'], unmapped: [] }, 'docs still select their recursive reader');
  assert.deepEqual(selectAffected(['backlog/bf-aaaaaaaaaaaa.md'], coverage), { tests: [], unmapped: [] }, 'no backlog: nothing');
});

// T-MVIH59CAZTX8: static-safety discovers sources independently of the coverage rows.
test('pure selection adds static-safety for a new runtime module with an empty map', async () => {
  const { selectAffected } = await import('../ops/test_affected.mjs');
  assert.deepEqual(selectAffected(['ops/new_module.mjs'], {}), {
    tests: ['tests/static-safety.test.mjs'], unmapped: ['ops/new_module.mjs'],
  });
});

test('pure selection adds static-safety for every runtime root, including mapped edits', async () => {
  const { selectAffected } = await import('../ops/test_affected.mjs');
  for (const file of ['bin/new', 'ops/new.mjs', 'chain/new.mjs', 'lib/new.mjs', 'plugin/new.mjs',
    'claude/new.md', 'codex/new.md', 'zsh/new.zsh', '.githooks/new', 'install.sh']) {
    const expected = ['tests/alpha.test.mjs', 'tests/static-safety.test.mjs'];
    if (file === 'chain/new.mjs') expected.push('tests/operator-docs.test.mjs');
    assert.deepEqual(selectAffected([file], { [file]: 'tests/alpha.test.mjs' }), {
      tests: expected.sort(), unmapped: [],
    }, file);
  }
});

test('pure selection leaves docs and neighbouring paths outside the static-safety rule', async () => {
  const { selectAffected } = await import('../ops/test_affected.mjs');
  assert.deepEqual(selectAffected(['docs/new.md', 'docs/ops/new.mjs', 'ops-extra/new.mjs',
    'install.sh.bak', 'src/new.mjs'], {}), {
    tests: ['tests/operator-docs.test.mjs'], unmapped: [],
  });
});

for (const state of ['untracked', 'staged', 'committed']) {
  test(`CLI selects static-safety for ${state} runtime module additions without a map row`, t => {
    const p = project(t, { map: {} });
    p.write('tests/static-safety.test.mjs', '// guard\n');
    p.git('add', '.'); p.git('commit', '-qm', 'static-safety fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write('ops/new_module.mjs');
    if (state !== 'untracked') p.git('add', 'ops/new_module.mjs');
    if (state === 'committed') p.git('commit', '-qm', 'new runtime module');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), ['tests/static-safety.test.mjs']);
    assert.match(r.stderr, /unmapped.*ops\/new_module\.mjs/);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
}

test('CLI unions static-safety with a mapped runtime edit and filters an absent guard', t => {
  const p = project(t);
  p.write('tests/static-safety.test.mjs', '// guard\n');
  p.git('add', '.'); p.git('commit', '-qm', 'static-safety fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('ops/alpha.mjs');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), ['tests/alpha.test.mjs', 'tests/static-safety.test.mjs']);
  rmSync(join(p.root, 'tests/static-safety.test.mjs'));
  const absent = p.cli(['--json']);
  assert.equal(absent.status, 0, absent.stderr);
  assert.deepEqual(JSON.parse(absent.stdout), ['tests/alpha.test.mjs']);
});

test('CLI selects nothing for an unmapped runtime module when static-safety is absent', t => {
  const p = project(t, { map: {} });
  p.write('ops/new_module.mjs');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /unmapped.*ops\/new_module\.mjs/);
  assert.deepEqual(JSON.parse(r.stdout), []);
});

test('CLI selects committed, staged, unstaged and untracked changes against configured origin base', t => {
  const p = project(t);
  p.write('lib/beta.mjs');
  p.git('add', 'lib/beta.mjs'); p.git('commit', '-qm', 'feature');
  p.write('ops/shared.mjs'); p.git('add', 'ops/shared.mjs');
  p.write('ops/alpha.mjs');
  p.write('tests/new.test.mjs');
  p.write('tests/alpha.test.mjs');
  p.write('ignored/skip.test.mjs');
  p.write('tests/fixtures/data.json', '{}');
  p.write('README.md', 'docs');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\ntests/new.test.mjs\n');
  assert.equal(r.stderr, '');
});

test('CLI retains staged changes even when the working file is restored to its base contents', t => {
  const p = project(t);
  p.write('ops/alpha.mjs'); p.git('add', 'ops/alpha.mjs');
  p.write('ops/alpha.mjs', '// base\n');
  assert.equal(p.cli().stdout, 'tests/alpha.test.mjs\n');
});

// T-MVHZZWJZPAE1: the manual-only guard reads text, so a path row cannot select it for the next reference.
for (const reference of ['experiments\/jev\/cli.mjs', 'jev\/cli.mjs']) {
  for (const state of ['untracked', 'unstaged', 'staged', 'committed']) {
    test(`CLI selects the jev guard for ${state} text naming ${reference}`, t => {
      const p = project(t), file = 'docs/new-reference.md';
      p.write('tests/jev-retrieval.test.mjs', '// guard\n');
      if (state !== 'untracked') p.write(file, 'Unrelated text.\n');
      p.git('add', '.'); p.git('commit', '-qm', 'guard fixture');
      p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
      p.write(file, `Run ${reference} manually.\n`);
      if (['staged', 'committed'].includes(state)) p.git('add', file);
      if (state === 'committed') p.git('commit', '-qm', 'new reference');
      const before = p.git('status', '--porcelain=v1');
      const r = p.cli(['--json']);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stderr, '');
      assert.deepEqual(JSON.parse(r.stdout), ['tests/jev-retrieval.test.mjs']);
      assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
    });
  }
}

test('CLI does not select the jev guard for unrelated text, deleted or binary files', t => {
  const p = project(t);
  p.write('tests/jev-retrieval.test.mjs', '// guard\n');
  p.write('docs/deleted.md', 'experiments\/jev\/cli.mjs\n');
  p.git('add', '.'); p.git('commit', '-qm', 'guard fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('docs/plain.md', 'An unrelated change.\n');
  p.write('docs/binary.bin', '\0experiments\/jev\/cli.mjs\n');
  rmSync(join(p.root, 'docs/deleted.md'));
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), []);
});

test('CLI uses the jev guard allowlist for experiment, test, backlog and research references', t => {
  const p = project(t);
  p.write('tests/jev-retrieval.test.mjs', '// guard\n');
  p.git('add', '.'); p.git('commit', '-qm', 'guard fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  for (const file of ['experiments\/jev/notes.md', 'tests/jev-data.json', 'tests/helpers/jev-data.json',
    'backlog/notes.md', ...['results', 'citations'].map(name => `docs/research/jev-${name}.md`)]) {
    p.write(file, 'experiments\/jev\/cli.mjs\n');
  }
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), []);
});

test('CLI reports unmapped added runtime paths on stderr and still succeeds with valid JSON', t => {
  const p = project(t);
  p.write('ops/unmapped.mjs');
  p.write('tests/new.test.mjs');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), ['tests/new.test.mjs']);
  assert.match(r.stderr, /unmapped.*ops\/unmapped\.mjs/);
});

test('CLI with no changes prints nothing and exits zero; JSON is an empty array', t => {
  const p = project(t);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(p.cli(['--json']).stdout), []);
});

test('CLI without a coverage map still prints changed tests and diagnoses the absent map', t => {
  const p = project(t, { map: null, adopted: false });
  p.write('tests/alpha.test.mjs');
  p.write('tests/new.test.mjs');
  p.write('ops/alpha.mjs');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/alpha.test.mjs\ntests/new.test.mjs\n');
  assert.match(r.stderr, /map absent.*tests\/fixtures\/review-coverage\.json/);
});

test('CLI accepts an explicit base branch or origin ref, overriding config and inherited Orbit facts', t => {
  const p = project(t);
  p.git('update-ref', 'refs/remotes/origin/release', 'HEAD');
  p.write('ops/alpha.mjs'); p.git('add', '.'); p.git('commit', '-qm', 'on staging');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.env.ORBIT_BASE = 'foreign';
  assert.equal(p.cli().stdout, '');
  for (const base of ['release', 'origin/release']) {
    const r = p.cli(['--base', base]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'tests/alpha.test.mjs\n');
  }
});

test('CLI uses the merge base so upstream-only edits are excluded', t => {
  const p = project(t);
  p.write('ops/alpha.mjs'); p.git('add', '.'); p.git('commit', '-qm', 'feature');
  p.git('switch', '-q', 'staging');
  p.write('lib/beta.mjs'); p.git('add', '.'); p.git('commit', '-qm', 'upstream');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.git('switch', '-q', 'feature');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/alpha.test.mjs\n');
});

test('CLI handles renamed/deleted runtime files and excludes deleted tests', t => {
  const p = project(t);
  renameSync(join(p.root, 'ops/alpha.mjs'), join(p.root, 'ops/renamed.mjs'));
  rmSync(join(p.root, 'lib/beta.mjs'));
  p.git('rm', '-q', 'tests/deleted.test.mjs');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\n');
  assert.match(r.stderr, /unmapped.*ops\/renamed\.mjs/);
});

test('CLI retains old dependents when deleting runtime files and their required inventory rows', t => {
  const p = project(t);
  rmSync(join(p.root, 'ops/alpha.mjs'));
  p.write('tests/fixtures/review-coverage.json', JSON.stringify({
    'ops/shared.mjs': coverage['ops/shared.mjs'], 'lib/beta.mjs': coverage['lib/beta.mjs'],
  }));
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/alpha.test.mjs\n');
  assert.equal(r.stderr, '');
});

test('CLI selects both old and current test mappings when a changed runtime file is remapped', t => {
  const p = project(t);
  p.write('ops/alpha.mjs');
  p.write('tests/fixtures/review-coverage.json', JSON.stringify({
    ...coverage, 'ops/alpha.mjs': 'tests/beta.test.mjs',
  }));
  assert.equal(p.cli().stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\n');
});

test('CLI still diagnoses a missing current map row on a live changed runtime file with old coverage', t => {
  const p = project(t);
  p.write('ops/alpha.mjs');
  p.write('tests/fixtures/review-coverage.json', JSON.stringify({
    'ops/shared.mjs': coverage['ops/shared.mjs'], 'lib/beta.mjs': coverage['lib/beta.mjs'],
  }));
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/alpha.test.mjs\n');
  assert.match(r.stderr, /unmapped.*ops\/alpha\.mjs/);
});

test('CLI excludes a removed mapped test rather than asking node to run a nonexistent path', t => {
  const p = project(t);
  p.write('ops/alpha.mjs');
  rmSync(join(p.root, 'tests/alpha.test.mjs'));
  assert.equal(p.cli().stdout, '');
});

test('CLI reads the current worktree map from nested directories and preserves spaces', t => {
  const p = project(t);
  const wt = join(p.root, '../worktree');
  p.git('worktree', 'add', '-qb', 'linked', wt, 'feature');
  writeFileSync(join(wt, 'tests/fixtures/review-coverage.json'), JSON.stringify({ 'ops/alpha.mjs': 'tests/space name.test.mjs' }));
  writeFileSync(join(wt, 'tests/space name.test.mjs'), '// new\n');
  writeFileSync(join(wt, 'ops/alpha.mjs'), '// changed\n');
  const before = readFileSync(join(p.root, 'tests/fixtures/review-coverage.json'), 'utf8');
  const r = p.cli(['--json'], join(wt, 'ops'));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), ['tests/alpha.test.mjs', 'tests/space name.test.mjs']);
  assert.equal(readFileSync(join(p.root, 'tests/fixtures/review-coverage.json'), 'utf8'), before);
});

test('CLI fails visibly for missing base refs, malformed maps and invalid arguments', t => {
  const p = project(t);
  for (const args of [['--base', 'missing'], ['--base'], ['--wat'], ['--base', '--json']]) {
    const r = p.cli(args);
    assert.equal(r.status, 2);
    assert.equal(r.stdout, '');
    assert.ok(r.stderr.trim());
  }
  for (const map of ['{broken', '[]', '{"ops/alpha.mjs":42}', '{"ops/alpha.mjs":["tests/alpha.test.mjs"]}']) {
    p.write('tests/fixtures/review-coverage.json', map);
    const r = p.cli();
    assert.equal(r.status, 2);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /review-coverage\.json/);
  }
});

test('CLI unions the extra map, keeps its fork-point rows, and fails visibly on a malformed one', t => {
  const p = project(t, { extra: { 'lib/beta.mjs': ['tests/alpha.test.mjs', 'tests/deleted.test.mjs'] } });
  p.write('lib/beta.mjs');
  assert.equal(p.cli().stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\ntests/deleted.test.mjs\n');
  rmSync(join(p.root, 'tests/fixtures/review-coverage-extra/fixture.json'));
  assert.equal(p.cli().stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\ntests/deleted.test.mjs\n');
  for (const extra of ['{broken', '[]', '{"lib/beta.mjs":[]}', '{"lib/beta.mjs":["tests/alpha.test.mjs","README.md"]}',
    '{"lib/beta.mjs":[["tests/alpha.test.mjs"]]}']) {
    p.write('tests/fixtures/review-coverage-extra/fixture.json', extra);
    const r = p.cli();
    assert.equal(r.status, 2, extra);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /review-coverage-extra\/fixture\.json/);
  }
});

// CH-MVHVEQ9A9D2D: every pull request that adds a claim check or a cross-file test added rows to the one extra file,
// and neighbouring rows conflicted. Each change now adds its own file to the directory, and the reader unions them.
test('R16: two branches that each add an extra-map file merge without conflict, and the merge selects both sides', t => {
  const dir = 'tests/fixtures/review-coverage-extra';
  const p = project(t);
  p.write(`${dir}/base.json`, JSON.stringify({ 'ops/shared.mjs': 'tests/base-extra.test.mjs' }));
  for (const file of ['tests/base-extra.test.mjs', 'tests/one.test.mjs', 'tests/two.test.mjs']) p.write(file, '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'extra map directory');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  // one adds a row for ops/new-a.mjs, two for ops/new-b.mjs beside it, and both add a test to ops/shared.mjs
  p.git('switch', '-qc', 'one');
  p.write('ops/new-a.mjs');
  p.write(`${dir}/one.json`, '{\n  "ops/new-a.mjs": "tests/one.test.mjs",\n  "ops/shared.mjs": "tests/one.test.mjs"\n}\n');
  p.git('add', '.'); p.git('commit', '-qm', 'one');
  p.git('switch', '-qc', 'two', 'origin/staging');
  p.write('ops/new-b.mjs');
  p.write(`${dir}/two.json`, '{\n  "ops/new-b.mjs": ["tests/two.test.mjs"],\n  "ops/shared.mjs": ["tests/two.test.mjs"]\n}\n');
  p.git('add', '.'); p.git('commit', '-qm', 'two');
  p.git('merge', '-q', '--no-edit', 'one');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  for (const [file, selected] of [
    ['ops/shared.mjs', ['tests/alpha.test.mjs', 'tests/base-extra.test.mjs', 'tests/one.test.mjs', 'tests/two.test.mjs']],
    ['ops/new-a.mjs', ['tests/one.test.mjs']],
    ['ops/new-b.mjs', ['tests/two.test.mjs']],
  ]) {
    p.write(file, '// changed again\n');
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), selected, file);
    p.git('checkout', '--', file);
  }
});

// T-MVI3JWQZ7FET: a new extra map has no self-row, but every directory reader still depends on it.
for (const state of ['untracked', 'staged', 'committed', 'unstaged', 'deleted']) {
  test(`R16: extra-map directory selects its readers for ${state} map changes without a self-row`, t => {
    const p = project(t), file = 'tests/fixtures/review-coverage-extra/new.json';
    for (const reader of ['tests/operator-docs.test.mjs', 'tests/ops-test-affected.test.mjs',
      'tests/review-inventory.test.mjs', 'tests/test-affected.test.mjs']) p.write(reader, '// reader\n');
    if (['unstaged', 'deleted'].includes(state)) p.write(file, '{}\n');
    p.git('add', '.'); p.git('commit', '-qm', 'extra map readers');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    if (state === 'deleted') p.git('rm', '-q', file);
    else p.write(file, JSON.stringify({ 'ops/shared.mjs': 'tests/alpha.test.mjs' }));
    if (['staged', 'committed'].includes(state)) p.git('add', file);
    if (state === 'committed') p.git('commit', '-qm', 'new extra map');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout), [
      'tests/operator-docs.test.mjs', 'tests/ops-test-affected.test.mjs',
      'tests/review-inventory.test.mjs', 'tests/test-affected.test.mjs',
    ]);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
}

test('R16: extra-map directory reader selection preserves explicit rows and excludes neighbouring directories', async () => {
  const { selectAffected } = await import('../ops/test_affected.mjs');
  const file = 'tests/fixtures/review-coverage-extra/new.json';
  assert.deepEqual(selectAffected([file], coverage, null, [{ [file]: 'tests/alpha.test.mjs' }]), {
    tests: ['tests/alpha.test.mjs', 'tests/operator-docs.test.mjs', 'tests/ops-test-affected.test.mjs',
      'tests/review-inventory.test.mjs', 'tests/test-affected.test.mjs'], unmapped: [],
  });
  assert.deepEqual(selectAffected(['tests/fixtures/review-coverage-extras/new.json',
    'tests/fixtures/review-coverage-extra-other/new.json', 'tests/fixtures/other.json'], coverage), {
    tests: [], unmapped: [],
  });
});

test('CLI reads the extra-map directory, keeps a deleted file\'s fork-point rows, and fails visibly on a malformed one', t => {
  const dir = 'tests/fixtures/review-coverage-extra';
  const p = project(t, { extra: { 'lib/beta.mjs': 'tests/alpha.test.mjs' } });
  p.write(`${dir}/deleted.json`, JSON.stringify({ 'lib/beta.mjs': ['tests/deleted.test.mjs'] }));
  p.write(`${dir}/notes.txt`, 'not a map\n');
  p.git('add', '.'); p.git('commit', '-qm', 'extra map directory');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('lib/beta.mjs');
  assert.equal(p.cli().stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\ntests/deleted.test.mjs\n');
  rmSync(join(p.root, dir), { recursive: true });
  assert.equal(p.cli().stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\ntests/deleted.test.mjs\n');
  for (const extra of ['{broken', '[]', '{"lib/beta.mjs":[]}', '{"lib/beta.mjs":["tests/alpha.test.mjs","README.md"]}']) {
    p.write(`${dir}/added.json`, extra);
    const r = p.cli();
    assert.equal(r.status, 2, extra);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /review-coverage-extra\/added\.json/);
  }
});

test('extra coverage stays in the directory and ignores a sibling file in the worktree and fork point', t => {
  const dir = 'tests/fixtures/review-coverage-extra';
  assert.equal(existsSync(resolve(import.meta.dirname, '..', `${dir}.json`)), false, 'the frozen copy stays removed');
  const p = project(t, { extra: { 'lib/beta.mjs': 'tests/alpha.test.mjs' } });
  p.write(`${dir}.json`, '{broken at the fork point');
  p.git('add', '.'); p.git('commit', '-qm', 'obsolete sibling file');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write(`${dir}.json`, '{broken in the worktree');
  p.write('lib/beta.mjs');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), ['tests/alpha.test.mjs', 'tests/beta.test.mjs']);
});

// A study's claim-check block, run by tests/operator-docs.test.mjs, reads some of these files, so the extra map
// selects that test too: a renamed workflow step must fail locally, not first in CI.
for (const [file, selected] of [
  ['.github/workflows/test.yml', ['tests/ci-workflow.test.mjs', 'tests/operator-docs.test.mjs']],
  ['tests/helpers/ci-shard.mjs', ['tests/ci-workflow.test.mjs', 'tests/operator-docs.test.mjs']],
  ['chain/base-verdict.mjs', ['tests/base-verdict.test.mjs', 'tests/operator-docs.test.mjs']],
  ['package.json', ['tests/operator-docs.test.mjs']],
  ['tests/helpers/ci-timings.mjs', ['tests/ci-workflow.test.mjs']],
  ['tests/helpers/ci-timings-budget.mjs', ['tests/ci-timings-budget.test.mjs']],
  ['tests/helpers/ci-evidence.mjs', ['tests/ci-evidence.test.mjs']],
  ['tests/fixtures/ci-timings.json', ['tests/ci-workflow.test.mjs']],
]) {
  test(`CLI selects ${selected.join(' and ')} for a ${file}-only diff using Orbit's coverage maps`, t => {
    const read = name => JSON.parse(readFileSync(resolve(import.meta.dirname, `fixtures/${name}`), 'utf8'));
    const p = project(t, { map: read('review-coverage.json'), extra: orbitExtra() });
    p.write(file, '// base\n');
    for (const covering of selected) p.write(covering, '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'CI files');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file);
    const r = p.cli();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, `${selected.join('\n')}\n`);
    assert.equal(r.stderr, '');
  });
}

// BF-MVIV6WALSD7E: the headroom caveat depends on the registry's provider rows through chain/headroom.mjs.
test('R16: a chain/harnesses.mjs-only model row change selects the headroom caveat tests', t => {
  const map = JSON.parse(readFileSync(resolve(import.meta.dirname, 'fixtures/review-coverage.json'), 'utf8'));
  const extra = orbitExtra(), p = project(t, { map, extra });
  p.write('chain/harnesses.mjs', 'export const MODELS = [];\n');
  for (const covering of new Set([...Object.values(map), ...Object.values(extra).flat()])) p.write(covering, '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'registry coverage fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('chain/harnesses.mjs', 'export const MODELS = [{ provider: "openrouter" }];\n');
  assert.equal(p.git('diff', '--name-only'), 'chain/harnesses.mjs');
  const before = p.git('status', '--porcelain=v1');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const selected = JSON.parse(r.stdout);
  assert.ok(selected.includes('tests/harnesses.test.mjs'), 'retain the primary registry test');
  assert.ok(selected.includes('tests/headroom.test.mjs'), `select the registry's headroom consumer: ${r.stdout}`);
  assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  p.git('checkout', '--', 'chain/harnesses.mjs');
  p.write('ops/test_affected.mjs');
  const unrelated = p.cli(['--json']);
  assert.equal(unrelated.status, 0, unrelated.stderr);
  assert.equal(unrelated.stderr, '');
  assert.ok(!JSON.parse(unrelated.stdout).includes('tests/headroom.test.mjs'),
    'an unrelated runtime edit does not select headroom');
});

// BF-MVHO4JI2DONL: each runtime path must select the dry-launch regression on its own,
// without relying on a simultaneous change to chain/launch.mjs or a test file.
for (const file of ['chain/run.mjs', 'chain/launch-agent.sh', 'chain/dry-agent.mjs']) {
  test(`R16: a ${file}-only change selects the program dry-launch tests`, t => {
    const read = name => JSON.parse(readFileSync(resolve(import.meta.dirname, `fixtures/${name}`), 'utf8'));
    const map = read('review-coverage.json'), extra = orbitExtra();
    const p = project(t, { map, extra });
    p.write(file, '// base\n');
    for (const covering of new Set([
      ...Object.values(map), ...Object.values(extra).flat(), 'tests/program-dry-launch.test.mjs',
    ])) p.write(covering, '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'chain coverage fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file);
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    const selected = JSON.parse(r.stdout);
    assert.ok(selected.includes('tests/run.test.mjs'), 'retain the primary execution test');
    assert.ok(selected.includes('tests/program-dry-launch.test.mjs'), `${file}: ${r.stdout}`);
  });
}

// BF-MVHQWA9652XJ: chain/launch.mjs is the launch wrapper that unlocked launch-agent.sh execs, so every test that
// launches a unit, runs a dry supervisor or a readiness dry run executes it; tests that only read the launcher's
// text do not, and stay out.
// T-MVIHGGWJV3OV: include the later launch-agent and program execution tests too.
test('R16: a chain/launch.mjs-only change selects the run, readiness and dry-launch tests that execute the wrapper', t => {
  const read = name => JSON.parse(readFileSync(resolve(import.meta.dirname, `fixtures/${name}`), 'utf8'));
  const map = read('review-coverage.json'), extra = orbitExtra();
  const p = project(t, { map, extra });
  p.write('chain/launch.mjs', '// base\n');
  for (const covering of new Set([...Object.values(map), ...Object.values(extra).flat()])) p.write(covering, '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'launch wrapper fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('chain/launch.mjs');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), [
    'tests/chain-isolation.test.mjs',
    'tests/chain-usage.test.mjs',
    'tests/design-map-study.test.mjs',
    'tests/launch-agent.test.mjs',
    'tests/operator-docs.test.mjs',
    'tests/program-check.test.mjs',
    'tests/program-dry-launch.test.mjs',
    'tests/program-state.test.mjs',
    'tests/program.test.mjs',
    'tests/ready.test.mjs',
    'tests/run.test.mjs',
    'tests/static-safety.test.mjs',
  ]);
});

// T-MVHYZZDWNKQQ: launch-lock is shared by the launch wrapper, member starts and Ops sync.
// Select its measured executors even when neither a caller nor a test file changed.
test('R16: a plugin/lib/launch-lock.mjs-only change selects every measured execution test', t => {
  const read = name => JSON.parse(readFileSync(resolve(import.meta.dirname, `fixtures/${name}`), 'utf8'));
  const map = read('review-coverage.json'), extra = orbitExtra();
  const p = project(t, { map, extra });
  p.write('plugin/lib/launch-lock.mjs', '// base\n');
  for (const covering of new Set([...Object.values(map), ...Object.values(extra).flat()])) p.write(covering, '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'launch lock fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('plugin/lib/launch-lock.mjs');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), [
    'tests/adopt.test.mjs',
    'tests/chain-isolation.test.mjs',
    'tests/chain-usage.test.mjs',
    'tests/design-map-study.test.mjs',
    'tests/launch-agent.test.mjs',
    'tests/maintain-tick.test.mjs',
    'tests/ops-backlog.test.mjs',
    'tests/ops-pull-launch-lock.test.mjs',
    'tests/ops-tooling.test.mjs',
    'tests/ops-ui.test.mjs',
    'tests/program-boundary.test.mjs',
    'tests/program-check.test.mjs',
    'tests/program-dry-launch.test.mjs',
    'tests/program-state.test.mjs',
    'tests/program.test.mjs',
    'tests/ready.test.mjs',
    'tests/run.test.mjs',
    'tests/start.test.mjs',
    'tests/static-safety.test.mjs',
  ]);
});

// T-MVI0VH8PMW1S: the Markdown walk reads README and all docs, including paths with no literal-path map row.
for (const [file, change] of [
  ['README.md', 'edited'],
  ['docs/unrowed.md', 'edited'],
  ['docs/nested/unrowed.md', 'edited'],
  ['docs/nested/new.md', 'added'],
  ['docs/.md', 'added'],
  ['docs/deleted.md', 'deleted'],
]) {
  test(`R16: Markdown walk selects operator-docs for ${change} ${file} without a row`, t => {
    const p = project(t);
    p.write('tests/operator-docs.test.mjs', '// base\n');
    if (change !== 'added') p.write(file, '# Base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'Markdown reader fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    if (change === 'deleted') rmSync(join(p.root, file));
    else p.write(file, '# Changed heading\n');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout), ['tests/operator-docs.test.mjs']);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
}

test('R16: Markdown walk does not select operator-docs for paths outside its walk', t => {
  const p = project(t);
  p.write('tests/operator-docs.test.mjs', '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'Markdown reader fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  for (const file of ['NOTES.md', 'guides/README.md', 'docs-like/reference.md', 'docs/reference.txt']) p.write(file);
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), []);
});

// T-MVHZZW3LYFCV: the docs test's recursive chain walk also reads modules with no literal-path extra row.
test('R16: a chain/turnaround.mjs-only change selects the docs walk reader without an extra row', t => {
  const map = JSON.parse(readFileSync(resolve(import.meta.dirname, 'fixtures/review-coverage.json'), 'utf8'));
  const extra = orbitExtra(), file = 'chain/turnaround.mjs';
  assert.equal(map[file], 'tests/turnaround.test.mjs');
  assert.ok(![extra[file] ?? []].flat().includes('tests/operator-docs.test.mjs'));
  const p = project(t, { map, extra });
  p.write(file, '// base\n');
  p.write('tests/turnaround.test.mjs', '// base\n');
  p.write('tests/operator-docs.test.mjs', '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'docs walk fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write(file);
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), ['tests/operator-docs.test.mjs', 'tests/turnaround.test.mjs']);
});

for (const [file, selected] of [
  ['chain/future.mjs', ['tests/operator-docs.test.mjs']],
  ['chain/transports/future.mjs', ['tests/operator-docs.test.mjs']],
  ['chain/future.json', []],
  ['chain/.json', []],
  ['lib/future.mjs', []],
  ['lib/.mjs', []],
]) {
  test(`R16: docs walk selection for a new ${file} preserves unmapped diagnostics`, t => {
    const p = project(t);
    p.write('tests/operator-docs.test.mjs', '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'docs reader fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file);
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, `test affected: unmapped ${file}\n`);
    assert.deepEqual(JSON.parse(r.stdout), selected);
  });
}

// T-MVKYS8COSVC5: the walk keeps every chain entry ending in .mjs, so a bare chain/.mjs is read too.
for (const change of ['added', 'edited']) {
  test(`R16: docs walk selects operator-docs for an ${change} chain/.mjs without a row`, t => {
    const p = project(t), file = 'chain/.mjs';
    p.write('tests/operator-docs.test.mjs', '// base\n');
    if (change === 'edited') p.write(file, '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'docs walk fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file);
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, `test affected: unmapped ${file}\n`);
    assert.deepEqual(JSON.parse(r.stdout), ['tests/operator-docs.test.mjs']);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
}

test('R16: a malformed extra map still refuses a chain/.mjs change with no selection', t => {
  const p = project(t);
  p.write('tests/operator-docs.test.mjs', '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'docs walk fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('chain/.mjs');
  p.write('tests/fixtures/review-coverage-extra/broken.json', '{broken');
  const r = p.cli(['--json']);
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /review-coverage-extra\/broken\.json/);
});

// T-MVI0VHGSIXUN: the R16 doc-read guard scans every tracked test, including the next new test without a row.
for (const [file, state] of [
  ['tests/alpha.test.mjs', 'unstaged'],
  ['tests/alpha.test.mjs', 'staged'],
  ['tests/alpha.test.mjs', 'committed'],
  ['tests/new.test.mjs', 'untracked'],
  ['tests/nested/component.test.tsx', 'unstaged'],
  ['tests/deleted.test.mjs', 'deleted'],
]) {
  test(`R16: a ${state} ${file}-only change selects the inventory doc-read guard`, t => {
    const p = project(t);
    p.write('tests/review-inventory.test.mjs', '// guard\n');
    if (state !== 'untracked') p.write(file, '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'inventory guard fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    if (state === 'deleted') p.git('rm', '-q', file);
    else p.write(file);
    if (['staged', 'committed'].includes(state)) p.git('add', file);
    if (state === 'committed') p.git('commit', '-qm', 'test change');
    const before = p.git('status', '--porcelain=v1');
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    const expected = state === 'deleted' ? ['tests/review-inventory.test.mjs'] : [file, 'tests/review-inventory.test.mjs'].sort();
    assert.deepEqual(JSON.parse(r.stdout), expected);
    assert.equal(p.git('status', '--porcelain=v1'), before, 'selection is read-only');
  });
}

test('R16: helpers, fixture data and runtime changes select the inventory guard only through existing rows', t => {
  const p = project(t, { extra: { 'tests/helpers/mapped.mjs': 'tests/review-inventory.test.mjs' } });
  for (const file of ['tests/review-inventory.test.mjs', 'tests/helpers/example.mjs', 'tests/fixtures/example.json', 'tests/helpers/mapped.mjs']) {
    p.write(file, '// base\n');
  }
  p.git('add', '.'); p.git('commit', '-qm', 'inventory scope fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  for (const [file, expected] of [
    ['tests/helpers/example.mjs', []],
    ['tests/fixtures/example.json', []],
    ['ops/alpha.mjs', ['tests/alpha.test.mjs']],
    ['tests/helpers/mapped.mjs', ['tests/review-inventory.test.mjs']],
  ]) {
    p.write(file);
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout), expected, file);
    p.git('checkout', '--', file);
  }
});

// T-MVHZZVVCI9F5: the docs test also pins test-file text; each single-file edit must select its reader too.
for (const file of ['tests/program.test.mjs', 'tests/ready.test.mjs', 'tests/ops-chain-watch.test.mjs',
  'tests/config.test.mjs', 'tests/scan.test.mjs']) {
  test(`R16: a ${file}-only change selects the docs test-text reader using Orbit's coverage maps`, t => {
    const map = JSON.parse(readFileSync(resolve(import.meta.dirname, 'fixtures/review-coverage.json'), 'utf8'));
    const p = project(t, { map, extra: orbitExtra() });
    p.write(file, '// base\n');
    p.write('tests/operator-docs.test.mjs', '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'docs test-text fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file);
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(JSON.parse(r.stdout), [file, 'tests/operator-docs.test.mjs'].sort());
  });
}

// T-MVHB6MHIH3OW: tests/operator-docs.test.mjs reads and imports runtime files whose main rows name their own test,
// so a change to one must select the docs test too; that test's guard keeps the extra rows complete.
for (const [file, own] of [['ops/acceptance_evidence.mjs', 'tests/acceptance-evidence.test.mjs'],
  ['lib/operator-help.mjs', 'tests/operator-help.test.mjs']]) {
  test(`R16: a ${file}-only change selects tests/operator-docs.test.mjs as well as its mapped test`, t => {
    const read = name => JSON.parse(readFileSync(resolve(import.meta.dirname, `fixtures/${name}`), 'utf8'));
    const map = read('review-coverage.json'), extra = orbitExtra();
    assert.equal(map[file], own);
    const p = project(t, { map, extra });
    p.write(file, '// base\n');
    for (const covering of new Set([...Object.values(map), ...Object.values(extra).flat()])) p.write(covering, '// base\n');
    p.git('add', '.'); p.git('commit', '-qm', 'docs test fixture');
    p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
    p.write(file);
    const r = p.cli(['--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    const selected = JSON.parse(r.stdout);
    assert.ok(selected.includes(own), `${file}: ${r.stdout}`);
    assert.ok(selected.includes('tests/operator-docs.test.mjs'), `${file}: ${r.stdout}`);
  });
}

// BF-MVHPZWXCYKXP: suite tests match sentences of docs/BATCH.md, so a docs-only edit must select them locally, not
// first in CI; the main map's keys stay runtime files (R16), and review-inventory's guard keeps the doc rows complete.
test('R16: a docs/BATCH.md-only change selects the suite tests that read it', t => {
  const read = name => JSON.parse(readFileSync(resolve(import.meta.dirname, `fixtures/${name}`), 'utf8'));
  const map = read('review-coverage.json'), extra = orbitExtra();
  assert.ok(!Object.hasOwn(map, 'docs/BATCH.md'));
  const p = project(t, { map, extra });
  p.write('docs/BATCH.md', '# Batch\n');
  for (const covering of new Set([...Object.values(map), ...Object.values(extra).flat()])) p.write(covering, '// base\n');
  p.git('add', '.'); p.git('commit', '-qm', 'docs fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('docs/BATCH.md', '# Batch\n\nA changed sentence.\n');
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  const selected = JSON.parse(r.stdout);
  for (const reader of ['tests/operator-docs.test.mjs', 'tests/ops-chain-watch.test.mjs', 'tests/plan-check.test.mjs',
    'tests/program-spec.test.mjs', 'tests/voyager-design.test.mjs']) assert.ok(selected.includes(reader), `${reader}: ${r.stdout}`);
});

// A unit closes its task and mints found work, so every unit edits backlog files: the lint must run locally,
// not first in CI (BF-MVHEJBKQ2JWQ: #494's first head wrapped two decision lines and failed only in CI).
test('R16: a backlog change selects the backlog lint test, which fails a wrapped decision line and passes it joined', t => {
  const p = project(t, { backlog: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' } });
  // The fixture runs Orbit's own lint test file and backlog CLI (ops linked in) against its own backlog;
  // config validation refuses a linked backlog.cli, so the config names a stub.
  p.write('scripts/backlog.sh', '#!/bin/sh\n');
  symlinkSync(resolve(import.meta.dirname, '../ops'), join(p.root, 'ops-real'));
  rmSync(join(p.root, 'ops'), { recursive: true });
  renameSync(join(p.root, 'ops-real'), join(p.root, 'ops'));
  copyFileSync(resolve(import.meta.dirname, 'backlog-lint.test.mjs'), join(p.root, 'tests/backlog-lint.test.mjs'));
  p.write('tests/helpers/ops-fixture.mjs', readFileSync(resolve(import.meta.dirname, 'helpers/ops-fixture.mjs'), 'utf8'));
  p.write('tests/helpers/hermetic-git.mjs', readFileSync(resolve(import.meta.dirname, 'helpers/hermetic-git.mjs'), 'utf8'));
  p.write('tests/helpers/probe.mjs', readFileSync(resolve(import.meta.dirname, 'helpers/probe.mjs'), 'utf8'));
  p.write('tests/helpers/pid-file.mjs', readFileSync(resolve(import.meta.dirname, 'helpers/pid-file.mjs'), 'utf8'));
  p.write('tests/helpers/hermetic-env.mjs', readFileSync(resolve(import.meta.dirname, 'helpers/hermetic-env.mjs'), 'utf8'));
  p.write('tests/helpers/child-status.mjs', readFileSync(resolve(import.meta.dirname, 'helpers/child-status.mjs'), 'utf8'));
  p.git('add', '-A'); p.git('commit', '-qm', 'backlog lint');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const made = spawnExited(process.execPath, [resolve(import.meta.dirname, '../ops/backlog_cli.mjs'), 'new', 'A fixture task'], { cwd: p.root, env: p.env, encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  const file = join(p.root, made.stdout.trim().split('\t')[1]);
  const decision = 'Agent decision (2026-10-21, yolo): keep the map. Why: it is the pattern. Alternatives: a glob row (rejected: keys are files);';
  const second = 'a lint step (rejected: agents forget it)';
  writeFileSync(file, `${readFileSync(file, 'utf8')}\n${decision}\n${second}\n`);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/backlog-lint.test.mjs\n');
  const env = { ...p.env };
  delete env.NODE_TEST_CONTEXT; // a fresh test runner, not a child of this one
  const run = () => spawnExited(process.execPath, ['--test', 'tests/backlog-lint.test.mjs'], { cwd: p.root, env, encoding: 'utf8' });
  const wrapped = run();
  assert.notEqual(wrapped.status, 0, wrapped.stdout);
  assert.match(wrapped.stdout, /at least two distinct alternatives/);
  writeFileSync(file, readFileSync(file, 'utf8').replace(`${decision}\n`, `${decision} `));
  const joined = run();
  assert.equal(joined.status, 0, joined.stdout + joined.stderr);
});

test("docs/BATCH.md's local loop says backlog edits are covered by the affected-test run", () => {
  const batch = readFileSync(resolve(import.meta.dirname, '../docs/BATCH.md'), 'utf8');
  assert.match(batch, /change under `backlog\.dir`\s+selects `tests\/backlog-lint\.test\.mjs`/);
  assert.match(batch, /no separate lint step/);
});
