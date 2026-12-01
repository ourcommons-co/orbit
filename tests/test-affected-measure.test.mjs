import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { main, selectAffected } from '../ops/test_affected.mjs';
import { collectMeasurement } from '../ops/test_affected_trace.mjs';
import { pathToFileURL } from 'node:url';

const orbit = resolve(import.meta.dirname, '../bin/orbit');
// The real command loads ops/test_affected_trace.mjs only for --measure.
function project(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-measure-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'repo'), home = join(dir, 'home');
  mkdirSync(root); mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Test\nemail = test@example.invalid\n[commit]\ngpgsign = false\n');
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  const git = (...args) => {
    const r = spawnExited('git', args, { cwd: root, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  adoptFixture(root, { base: 'main', backlog: false, chain: false, adapter: false });
  write('package.json', JSON.stringify({ type: 'module', scripts: { test: 'node --test tests/*.test.mjs' } }));
  write('tests/fixtures/review-coverage.json', JSON.stringify({ 'lib/mapped.mjs': 'tests/reader.test.mjs' }));
  write('lib/leaf.mjs', 'export const value = 42;\n');
  write('lib/mapped.mjs', 'export const value = 42;\n');
  write('tests/helpers/bridge.mjs', "export const load = name => import('../../lib/' + name + '.mjs');\n");
  write('tests/reader.test.mjs', `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers/bridge.mjs';
test('computed transitive readers', async () => {
  assert.equal((await load('leaf')).value, 42);
  assert.equal((await load('mapped')).value, 42);
});\n`);
  git('init', '-q', '-b', 'main'); hermeticGit(root);
  git('add', '.'); git('commit', '-qm', 'fixture');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD'); git('switch', '-qc', 'feature');
  const cli = (args = ['--measure', '--json']) => {
    const r = spawnExited(orbit, ['test', 'affected', ...args], { cwd: root, env, encoding: 'utf8' });
    if (args.includes('--measure') && args.includes('--json') && r.stdout.trim()) {
      const result = JSON.parse(r.stdout);
      t.after(() => rmSync(result.traceDirectory, { recursive: true, force: true }));
    }
    return r;
  };
  return { root, write, git, cli };
}

test('measure reports a transitive reader with no coverage row as an unselected pair, and not a mapped one', t => {
  const p = project(t);
  p.write('lib/leaf.mjs', 'export const value = 42; // changed\n');
  const ordinary = p.cli(['--json']);
  assert.equal(ordinary.status, 0, ordinary.stderr);
  assert.deepEqual(JSON.parse(ordinary.stdout), [], 'the current selector really misses the planted reader');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const report = JSON.parse(r.stdout);
  assert.equal(report.complete, true);
  assert.deepEqual(report.unselected.map(({ module, test }) => ({ module, test })), [
    { module: 'lib/leaf.mjs', test: 'tests/reader.test.mjs' },
  ]);
  assert.deepEqual(report.byRoot, { lib: 1 });
  assert.ok(report.unselected[0].observed.includes('execution'));
});

test('a failed traced run reports the measurement incomplete and exits nonzero', t => {
  const p = project(t);
  p.write('lib/leaf.mjs', 'throw new Error("broken fixture module");\n');
  const r = p.cli();
  assert.equal(r.status, 1, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.complete, false);
  assert.equal(report.suiteExit, 1);
  assert.ok(report.issues.some(issue => issue.includes('suite failed')));
  assert.match(readFileSync(report.log, 'utf8'), /broken fixture module/);
});

test('a partial successful suite is incomplete when a test trace is missing', t => {
  const p = project(t);
  p.write('package.json', JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }));
  const r = p.cli();
  assert.equal(r.status, 1, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.complete, false);
  assert.equal(report.suiteExit, 0);
  assert.ok(report.issues.some(issue => issue.includes('tests/reader.test.mjs: missing')));
});

test('measure names a shell child read as a blind spot', t => {
  const p = project(t);
  p.write('lib/shell-only.txt', 'shell fixture');
  p.write('tests/shell.test.mjs', `import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
assert.equal(execFileSync('sh', ['-c', 'cat lib/shell-only.txt'], { encoding: 'utf8' }), 'shell fixture');\n`);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const report = JSON.parse(r.stdout);
  assert.ok(report.blindSpots.some(spot => /[Ff]iles read by shell children/.test(spot)));
  assert.ok(!report.unselected.some(pair => pair.module === 'lib/shell-only.txt'));
});

test('measure writes no coverage map and no tracked file', t => {
  const p = project(t), before = p.git('status', '--porcelain');
  const map = readFileSync(join(p.root, 'tests/fixtures/review-coverage.json'), 'utf8');
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(p.git('status', '--porcelain'), before);
  assert.equal(readFileSync(join(p.root, 'tests/fixtures/review-coverage.json'), 'utf8'), map);
  const report = JSON.parse(r.stdout);
  assert.ok(!report.traceDirectory.startsWith(p.root));
  assert.deepEqual(JSON.parse(readFileSync(join(report.traceDirectory, 'report.json'), 'utf8')), report);
  p.write('package.json', '{"scripts":{"test":"exit 37"}}');
  const plain = p.cli(['--json']);
  assert.equal(plain.status, 0, plain.stderr);
  assert.deepEqual(JSON.parse(plain.stdout), [], 'ordinary selection never runs the broken suite');
});

test('measure rejects a malformed coverage map before executing the suite', t => {
  const p = project(t);
  p.write('tests/fixtures/review-coverage.json', '{');
  const r = p.cli();
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /review-coverage.json/);
});

test('measure attributes a node -e read and a sanitized child execution to the originating test', t => {
  const p = project(t);
  p.write('lib/read.txt', 'reader fixture');
  p.write('lib/child.mjs', 'export const value = 42;\n');
  p.write('tests/children.test.mjs', `import { execFileSync } from 'node:child_process';
execFileSync(process.execPath, ['-e', "require('node:fs').readFileSync('lib/read.txt')"]);
// env-allow: scratch child strips its supplied trace environment to model suite helper isolation.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('ORBIT_')));
execFileSync(process.execPath, ['lib/child.mjs'], { env });\n`);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const pairs = JSON.parse(r.stdout).unselected;
  assert.ok(pairs.some(pair => pair.module === 'lib/read.txt' && pair.test === 'tests/children.test.mjs' && pair.observed.includes('read')));
  assert.ok(pairs.some(pair => pair.module === 'lib/child.mjs' && pair.test === 'tests/children.test.mjs' && pair.observed.includes('execution')));
});

test('measure reports experimental execution separately from selection gaps', t => {
  const p = project(t);
  p.write('experiments/probe.mjs', 'export const value = 1;\n');
  p.write('tests/experiment.test.mjs', "await import('../experiments/' + 'probe.mjs');\n");
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const report = JSON.parse(r.stdout);
  assert.ok(report.experimental.some(pair => pair.module === 'experiments/probe.mjs'));
  assert.ok(!report.unselected.some(pair => pair.module.startsWith('experiments/')));
});

test('an expected failing child does not turn a successful measured suite incomplete', t => {
  const p = project(t);
  p.write('tests/failure-child.test.mjs', `import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
assert.equal(spawnSync(process.execPath, ['-e', 'process.exit(7)']).status, 7);\n`);
  const r = p.cli();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(JSON.parse(r.stdout).complete, true);
});

test('prescreen refuses --measure instead of starting a suite', async () => {
  await assert.rejects(main(['prescreen', '--measure']), /usage: orbit test affected/);
});

test('measurement keeps distinct process instances when an OS pid is reused', t => {
  const p = project(t), dir = mkdtempSync(join(tmpdir(), 'orbit-measure-pid-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (file, value) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), JSON.stringify(value));
  };
  for (const name of ['first', 'second', 'child']) p.write(`lib/${name}.mjs`, 'export const value = 1;\n');
  for (const [id, reader, startedAt] of [['a', 'tests/first.test.mjs', 10], ['b', 'tests/second.test.mjs', 30]]) {
    write(`process-101-${id}.json`, { pid: 101, startedAt, reader, primary: true });
    write(`process-101-${id}.end`, { code: 0 });
    writeFileSync(join(dir, `process-101-${id}.reads`), `${JSON.stringify(`lib/${id === 'a' ? 'first' : 'second'}.mjs`)}\n`);
  }
  const covered = module => ({ result: [{ url: pathToFileURL(join(p.root, module)).href,
    functions: [{ ranges: [{ count: 1 }] }] }] });
  write('coverage/coverage-101-20-0.json', covered('lib/first.mjs'));
  write('coverage/coverage-101-40-0.json', covered('lib/second.mjs'));
  // A sanitized child has no process record; its inherited directory wins over a reused PID.
  write(`children/${encodeURIComponent('tests/first.test.mjs')}/coverage-101-50-0.json`, covered('lib/child.mjs'));
  const report = collectMeasurement({ root: p.root, dir,
    expectedTests: ['tests/first.test.mjs', 'tests/second.test.mjs'], select: file => selectAffected([file], {}).tests,
    runtime: /^lib\//, suite: { status: 0 } });
  assert.equal(report.complete, true, JSON.stringify(report.issues));
  assert.deepEqual(report.unselected.map(({ module, test }) => ({ module, test })), [
    { module: 'lib/child.mjs', test: 'tests/first.test.mjs' },
    { module: 'lib/first.mjs', test: 'tests/first.test.mjs' },
    { module: 'lib/second.mjs', test: 'tests/second.test.mjs' },
  ]);
});
