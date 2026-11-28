import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, renameSync, readFileSync, copyFileSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { referencesJev, selectAffected, staticImportCoverage } from '../ops/test_affected.mjs';

test('brief gate research references stay manual while runtime and other docs remain guarded', () => {
  const text = ['experiments', 'jev', 'design-map-brief-gate.mjs'].join('/');
  for (const path of ['docs/research/design-map-brief-gate.md', 'docs/superpowers/plans/2026-10-28-brief-gate.md']) {
    assert.equal(referencesJev(path, text), false);
  }
  for (const path of ['ops/task_brief.mjs', 'lib/design-map-brief.mjs', 'docs/OPS-MENU.md']) {
    assert.equal(referencesJev(path, text), true);
  }
});

test('the fresh and larger Jev rerank studies stay manual: their reports and scripts may name the experiment, other research may not', () => {
  const text = ['experiments', 'jev', 'design-map-rerank-fresh.mjs'].join('/');
  for (const path of ['docs/research/design-map-jev-rerank-fresh.md', 'docs/research/design-map-jev-rerank-fresh/metrics.mjs',
    'docs/research/design-map-jev-rerank-larger.md', 'docs/research/design-map-jev-rerank-larger/judge.mjs']) {
    assert.equal(referencesJev(path, text), false, path);
  }
  assert.equal(referencesJev('docs/research/design-map-retrieval-fresh/metrics.mjs', text), true);
});

const orbit = resolve(import.meta.dirname, '../bin/orbit');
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

test('pure selection maps changed runtime files, unions changed tests, sorts and deduplicates', () => {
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

test('pure selection treats staticCoverage entries as mapped and selects all importing tests', () => {
  const staticCoverage = { 'ops/new.mjs': ['tests/consumer.test.mjs', 'tests/alpha.test.mjs'] };
  assert.deepEqual(selectAffected(['ops/new.mjs'], coverage, null, [], { staticCoverage }), {
    tests: ['tests/alpha.test.mjs', 'tests/consumer.test.mjs', 'tests/static-safety.test.mjs'],
    unmapped: [],
  });
});

test('pure selection adds optional extra maps without changing unmapped status', () => {
  const extra = [{ 'ops/alpha.mjs': 'tests/docs.test.mjs' }, { 'ops/new.mjs': ['tests/docs.test.mjs', 'tests/more.test.mjs'] }];
  assert.deepEqual(selectAffected(['ops/alpha.mjs', 'ops/new.mjs'], coverage, null, extra), {
    tests: ['tests/alpha.test.mjs', 'tests/docs.test.mjs', 'tests/more.test.mjs', 'tests/static-safety.test.mjs'], unmapped: ['ops/new.mjs'],
  });
});

test('R16: pure selection adds backlog-lint only under backlogDir and unpins docs/research & docs/superpowers', () => {
  const lint = { tests: ['tests/backlog-lint.test.mjs'], unmapped: [] };
  for (const backlogDir of ['backlog', './backlog/', 'backlog/']) {
    assert.deepEqual(selectAffected(['backlog/bf-aaaaaaaaaaaa.md'], coverage, null, [], { backlogDir }), lint, backlogDir);
  }
  assert.deepEqual(selectAffected(['docs/research/study.md', 'docs/superpowers/plan.md'], coverage), {
    tests: [], unmapped: [],
  }, 'nested research and historical plans do not trigger operator-docs');
  assert.deepEqual(selectAffected(['docs/CONFIG.md', 'README.md', 'bin/orbit', '.orbit/config.json'], { 'bin/orbit': 'tests/bin.test.mjs' }), {
    tests: ['tests/bin.test.mjs', 'tests/operator-docs.test.mjs', 'tests/static-safety.test.mjs'], unmapped: [],
  });
});

test('pure selection adds static-safety for every runtime root and leaves docs outside it', () => {
  for (const file of ['bin/new', 'ops/new.mjs', 'chain/new.mjs', 'lib/new.mjs', 'plugin/new.mjs',
    'claude/new.md', 'codex/new.md', 'zsh/new.zsh', '.githooks/new', 'install.sh']) {
    assert.deepEqual(selectAffected([file], { [file]: 'tests/alpha.test.mjs' }), {
      tests: ['tests/alpha.test.mjs', 'tests/static-safety.test.mjs'], unmapped: [],
    }, file);
  }
  assert.deepEqual(selectAffected(['docs/new.md', 'docs/ops/new.mjs', 'ops-extra/new.mjs', 'src/new.mjs'], {}), {
    tests: ['tests/operator-docs.test.mjs'], unmapped: [],
  });
});

test('staticImportCoverage discovers direct, transitive, cyclic imports and ops/*.mjs spawns', t => {
  const p = project(t, { map: {} });
  p.write('lib/leaf.mjs', "import './cycle.mjs';\nexport const leaf = 1;\n");
  p.write('lib/cycle.mjs', "import './leaf.mjs';\nexport const cycle = 2;\n");
  p.write('lib/mid.mjs', "export { leaf } from './leaf.mjs';\n");
  p.write('ops/cli_tool.mjs', 'console.log(1);\n');
  p.write('tests/consumer.test.mjs', "import '../lib/mid.mjs';\nconst script = 'ops/cli_tool.mjs';\n");
  p.git('add', '.'); p.git('commit', '-qm', 'static graph');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const map = staticImportCoverage(p.root);
  assert.deepEqual(map['lib/mid.mjs'], ['tests/consumer.test.mjs']);
  assert.deepEqual(map['lib/leaf.mjs'], ['tests/consumer.test.mjs']);
  assert.deepEqual(map['lib/cycle.mjs'], ['tests/consumer.test.mjs']);
  assert.deepEqual(map['ops/cli_tool.mjs'], ['tests/consumer.test.mjs']);
  p.write('lib/leaf.mjs', "import './cycle.mjs';\nexport const leaf = 99;\n");
  const r = p.cli(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.deepEqual(JSON.parse(r.stdout), ['tests/consumer.test.mjs']);
});

for (const state of ['untracked', 'staged', 'committed']) {
  test(`CLI selects static-safety for ${state} unmapped runtime module additions`, t => {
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

test('CLI selects committed, staged, unstaged and untracked changes against configured origin base', t => {
  const p = project(t);
  p.write('lib/beta.mjs'); p.git('add', 'lib/beta.mjs'); p.git('commit', '-qm', 'feature');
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

test('CLI handles jev guard references, exclusions, and allowlist', t => {
  const p = project(t);
  const ref = ['experiments', 'jev', 'cli.mjs'].join('/');
  p.write('tests/jev-retrieval.test.mjs', '// guard\n');
  p.git('add', '.'); p.git('commit', '-qm', 'guard fixture');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  p.write('docs/new-reference.md', `Run ${ref} manually.\n`);
  assert.deepEqual(JSON.parse(p.cli(['--json']).stdout), ['tests/jev-retrieval.test.mjs']);
  rmSync(join(p.root, 'docs/new-reference.md'));
  p.write('docs/research/jev-results.md', `${ref}\n`);
  assert.deepEqual(JSON.parse(p.cli(['--json']).stdout), []);
});

test('CLI uses the merge base, explicit --base, handles renames/deletes, and validates maps/args', t => {
  const p = project(t);
  p.git('update-ref', 'refs/remotes/origin/release', 'HEAD');
  p.write('ops/alpha.mjs'); p.git('add', '.'); p.git('commit', '-qm', 'on staging');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  assert.equal(p.cli().stdout, '');
  assert.equal(p.cli(['--base', 'release']).stdout, 'tests/alpha.test.mjs\n');
  renameSync(join(p.root, 'ops/alpha.mjs'), join(p.root, 'ops/renamed.mjs'));
  rmSync(join(p.root, 'lib/beta.mjs'));
  p.git('rm', '-q', 'tests/deleted.test.mjs');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\n');
  assert.match(r.stderr, /unmapped.*ops\/renamed\.mjs/);
  for (const args of [['--base', 'missing'], ['--base'], ['--wat']]) {
    assert.equal(p.cli(args).status, 2);
  }
});

test('CLI retains optional extra-map directory compatibility and fails visibly on malformed files', t => {
  const p = project(t, { extra: { 'lib/beta.mjs': ['tests/alpha.test.mjs', 'tests/deleted.test.mjs'] } });
  p.write('lib/beta.mjs');
  assert.equal(p.cli().stdout, 'tests/alpha.test.mjs\ntests/beta.test.mjs\ntests/deleted.test.mjs\n');
  p.write('tests/fixtures/review-coverage-extra/fixture.json', '{broken');
  const r = p.cli();
  assert.equal(r.status, 2);
  assert.match(r.stderr, /review-coverage-extra\/fixture\.json/);
});

test('CLI reads the current worktree map from nested directories and preserves spaces', t => {
  const p = project(t);
  const wt = join(p.root, '../worktree');
  p.git('worktree', 'add', '-qb', 'linked', wt, 'feature');
  writeFileSync(join(wt, 'tests/fixtures/review-coverage.json'), JSON.stringify({ 'ops/alpha.mjs': 'tests/space name.test.mjs' }));
  writeFileSync(join(wt, 'tests/space name.test.mjs'), '// new\n');
  writeFileSync(join(wt, 'ops/alpha.mjs'), '// changed\n');
  const r = p.cli(['--json'], join(wt, 'ops'));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), ['tests/alpha.test.mjs', 'tests/space name.test.mjs']);
});

test('R16: a backlog change selects the backlog lint test, which catches a wrapped decision line', t => {
  const p = project(t, { backlog: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' } });
  p.write('scripts/backlog.sh', '#!/bin/sh\n');
  symlinkSync(resolve(import.meta.dirname, '../ops'), join(p.root, 'ops-real'));
  rmSync(join(p.root, 'ops'), { recursive: true });
  renameSync(join(p.root, 'ops-real'), join(p.root, 'ops'));
  copyFileSync(resolve(import.meta.dirname, 'backlog-lint.test.mjs'), join(p.root, 'tests/backlog-lint.test.mjs'));
  for (const h of ['ops-fixture.mjs', 'hermetic-git.mjs', 'probe.mjs', 'pid-file.mjs', 'hermetic-env.mjs', 'child-status.mjs']) {
    p.write(`tests/helpers/${h}`, readFileSync(resolve(import.meta.dirname, `helpers/${h}`), 'utf8'));
  }
  p.git('add', '-A'); p.git('commit', '-qm', 'backlog lint');
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const made = spawnExited(process.execPath, [resolve(import.meta.dirname, '../ops/backlog_cli.mjs'), 'new', 'A fixture task'], { cwd: p.root, env: p.env, encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  const file = join(p.root, made.stdout.trim().split('\t')[1]);
  const decision = 'Agent decision (2026-10-21, yolo): keep the map. Why: it is the pattern. Alternatives: a glob row (rejected: keys are files);';
  writeFileSync(file, `${readFileSync(file, 'utf8')}\n${decision}\na lint step (rejected: agents forget it)\n`);
  assert.equal(p.cli().stdout, 'tests/backlog-lint.test.mjs\n');
  const env = { ...p.env };
  delete env.NODE_TEST_CONTEXT;
  const run = () => spawnExited(process.execPath, ['--test', 'tests/backlog-lint.test.mjs'], { cwd: p.root, env, encoding: 'utf8' });
  assert.notEqual(run().status, 0);
  writeFileSync(file, readFileSync(file, 'utf8').replace(`${decision}\n`, `${decision} `));
  assert.equal(run().status, 0);
});
