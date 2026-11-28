import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { frontMatter, loadBacklogRecords, extractTaskIds } from '../chain/backlog_records.mjs';
import { readLog, pidAlive } from '../chain/run.mjs';

test('R10: malformed backlog data and recursive links fail explicitly', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-records-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(frontMatter('# guide'), null);
  assert.throws(() => frontMatter('---\nid: ['));
  assert.throws(() => frontMatter('---\nid: x\ndepends_on: x\n---'), /depends_on/);
  writeFileSync(join(dir, 'task.md'), '---\r\nid: T-123456789ABC\r\nstatus: TODO\r\n---\r\n');
  assert.equal(loadBacklogRecords(dir)[0].status, 'TODO');
  assert.deepEqual(extractTaskIds('feat/t-123456789abc-review'), ['T-123456789ABC']);
  symlinkSync(dir, join(dir, 'loop'));
  assert.throws(() => loadBacklogRecords(dir), /symlink/);
});

test('R10: tolerate only an incomplete log tail and conservatively handle failed ps', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-log-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'log.jsonl');
  writeFileSync(file, '{"event":"stop"}\n{"event":');
  assert.equal(readLog(dir).length, 1);
  for (const input of ['{bad}\n{"event":"stop"}\n', 'null\n', '[]\n']) {
    writeFileSync(file, input); assert.throws(() => readLog(dir), /invalid run log/);
  }
  assert.equal(pidAlive(process.pid, null, () => ({ status: 1 })), true);
});

import { ensureProjectEnv, loadAdapter } from '../ops/project.mjs';
import { projectAdapter } from '../chain/ready.mjs';
import { measure } from '../chain/context-pct.mjs';
import { mkdirSync } from 'node:fs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

function projectEnvSandbox(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-project-env-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home');
  mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => {
    const r = spawnExited('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  const project = (name, { backlog = true, adapter = true } = {}) => {
    const root = join(dir, name);
    mkdirSync(join(root, '.orbit'), { recursive: true });
    mkdirSync(join(root, 'bin'));
    mkdirSync(join(root, `${name}-backlog`));
    writeFileSync(join(root, 'bin', name), '#!/bin/sh\n');
    writeFileSync(join(root, '.orbit', 'adapter.mjs'), `export const projectName = '${name}';\n`);
    writeFileSync(join(root, '.orbit', 'config.json'), JSON.stringify({
      orbit: 1, name, branches: { base: 'release', protected: ['release'] }, paths: { ideas: `~/${name}-ideas` },
      ...(backlog ? { backlog: { dir: `${name}-backlog`, cli: `bin/${name}`, operator: `${name}-operator` } } : {}),
      ...(adapter ? { adapter: '.orbit/adapter.mjs' } : {}),
    }));
    git('init', '-q', '-b', 'release', root); hermeticGit(root);
    git('-C', root, 'add', '-A');
    git('-C', root, 'commit', '-qm', 'fixture');
    return root;
  };
  const other = project('other');
  const foreign = {
    ORBIT_MAIN: other, ORBIT_BASE: 'staging', ORBIT_BACKLOG_DIR: 'other-backlog', ORBIT_BACKLOG_CLI: 'bin/other',
    ORBIT_ADAPTER: join(other, '.orbit', 'adapter.mjs'), ORBIT_BACKLOG_OPERATOR: 'other-operator',
    ORBIT_IDEAS: join(home, 'other-ideas'), ORBIT_PROJECT: 'other', ORBIT_TEST_SENTINEL: 'keep',
  };
  const run = (repo, facts, script = '') => spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { ensureProjectEnv, loadAdapter } from ${JSON.stringify(new URL('../ops/project.mjs', import.meta.url).href)};
    ensureProjectEnv(process.argv[1]);
    ${script || "console.log(JSON.stringify(Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('ORBIT_')))));"} // env-allow: the child inspects the environment it was given
  `, repo], { env: { ...env, ...facts }, encoding: 'utf8' });
  const facts = (repo, exports) => {
    const r = run(repo, exports);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  return { dir, home, git, project, foreign, run, facts };
}

test('Ops project facts replace a foreign snapshot for an explicit repository and its external worktree', t => {
  const s = projectEnvSandbox(t), local = s.project('local'), wt = join(s.dir, 'outside-worktree');
  s.git('-C', local, 'worktree', 'add', '-qb', 'task', wt);
  for (const repo of [local, wt]) for (const complete of [true, false]) {
    const inherited = { ...s.foreign };
    if (!complete) delete inherited.ORBIT_IDEAS;
    assert.deepEqual(s.facts(repo, inherited), {
      ORBIT_MAIN: local, ORBIT_BASE: 'release', ORBIT_BACKLOG_DIR: 'local-backlog', ORBIT_BACKLOG_CLI: 'bin/local',
      ORBIT_ADAPTER: join(local, '.orbit', 'adapter.mjs'), ORBIT_BACKLOG_OPERATOR: 'local-operator',
      ORBIT_IDEAS: join(s.home, 'local-ideas'), ORBIT_PROJECT: 'local', ORBIT_TEST_SENTINEL: 'keep',
    });
  }
  const adapter = s.run(wt, s.foreign, 'console.log((await loadAdapter()).projectName);');
  assert.equal(adapter.status, 0, adapter.stderr);
  assert.equal(adapter.stdout.trim(), 'local');
});

test('Ops project facts preserve same-repository and unscoped overrides, including partial snapshots', t => {
  const s = projectEnvSandbox(t), local = s.project('local'), wt = join(s.dir, 'outside-worktree');
  s.git('-C', local, 'worktree', 'add', '-qb', 'task', wt);
  for (const main of [local, wt, undefined]) for (const complete of [true, false]) {
    const inherited = { ...s.foreign, ORBIT_PROJECT: 'override' };
    if (main) inherited.ORBIT_MAIN = main;
    else delete inherited.ORBIT_MAIN;
    if (!complete) delete inherited.ORBIT_PROJECT;
    const expected = { ...inherited };
    if (!complete) {
      expected.ORBIT_MAIN ??= local;
      expected.ORBIT_PROJECT = 'local';
    }
    assert.deepEqual(s.facts(wt, inherited), expected);
  }
});

test('foreign Ops facts cannot hide malformed target configuration', t => {
  const s = projectEnvSandbox(t), local = s.project('local');
  for (const [config, error] of [['{broken', /not valid JSON/], ['{"orbit":1}', /name:/]]) {
    writeFileSync(join(local, '.orbit', 'config.json'), config);
    const r = s.run(local, s.foreign);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, error);
    assert.equal(r.stdout, '');
  }
});

test('foreign Ops facts clear optional target facts and leave unadopted repositories at defaults', t => {
  const s = projectEnvSandbox(t), local = s.project('local', { backlog: false, adapter: false });
  assert.deepEqual(s.facts(local, s.foreign), {
    ORBIT_MAIN: local, ORBIT_BASE: 'release', ORBIT_BACKLOG_DIR: '', ORBIT_BACKLOG_CLI: '', ORBIT_ADAPTER: '',
    ORBIT_BACKLOG_OPERATOR: '', ORBIT_IDEAS: join(s.home, 'local-ideas'), ORBIT_PROJECT: 'local', ORBIT_TEST_SENTINEL: 'keep',
  });
  rmSync(join(local, '.orbit', 'config.json'));
  assert.deepEqual(s.facts(local, s.foreign), { ORBIT_TEST_SENTINEL: 'keep' });
});

test('R13: malformed adoption cannot silently disable project rules', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-adoption-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(spawnExited('git', ['init', '-q', dir]).status, 0); hermeticGit(dir);
  assert.deepEqual(ensureProjectEnv(dir, {}), {});
  mkdirSync(join(dir, '.orbit')); writeFileSync(join(dir, '.orbit/config.json'), '{broken');
  assert.throws(() => ensureProjectEnv(dir, {}), /not valid JSON/);
  await assert.rejects(projectAdapter(dir), /not valid JSON/);
  await assert.rejects(loadAdapter({}, { ORBIT_ADAPTER: join(dir, 'missing') }), /does not exist/);
});
test('R13: malformed usage never yields a misleading context percentage', () => {
  for (const usage of [{ input_tokens: '100' }, { output_tokens: -1 }]) {
    assert.equal(measure(JSON.stringify({ type: 'assistant', message: { usage } })), null);
  }
});
