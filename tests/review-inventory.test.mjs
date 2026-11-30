import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { staticImportCoverage } from '../ops/test_affected.mjs';

const root = join(import.meta.dirname, '..');
const inventory = JSON.parse(readFileSync(join(root, 'tests/fixtures/review-coverage.json'), 'utf8'));
const RUNTIME = /^(?:install\.sh$|(?:bin|ops|chain|lib|plugin|claude|codex|zsh|\.githooks)\/)/;
const EXTRA_DIR = 'tests/fixtures/review-coverage-extra';

function discoveredFiles() {
  return new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
}

function extraFiles() {
  const names = existsSync(join(root, EXTRA_DIR)) ? readdirSync(join(root, EXTRA_DIR)).filter(n => n.endsWith('.json')).sort() : [];
  return names.map(n => `${EXTRA_DIR}/${n}`);
}

/** Keys a JSON object's text names twice: JSON.parse keeps the last, so duplicate rows silently drop tests. */
function repeatedKeys(text) {
  const seen = new Set(), repeated = new Set();
  let depth = 0, key = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      if (depth === 1 && key) {
        const name = JSON.parse(text.slice(i, j + 1));
        (seen.has(name) ? repeated : seen).add(name);
      }
      i = j;
    } else if (c === '{' || c === '[') { depth++; key = c === '{'; }
    else if (c === '}' || c === ']') depth--;
    else if (c === ':') key = false;
    else if (c === ',' && depth === 1) key = true;
  }
  return [...repeated].sort();
}

test('R16: every tracked runtime file is covered by static ESM imports or review-coverage.json', () => {
  const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
  const files = [...discoveredFiles()].filter(file => RUNTIME.test(file) && existsSync(join(root, file))).sort();
  const staticMap = staticImportCoverage(root);
  for (const file of files) {
    assert.ok(Object.hasOwn(inventory, file) || Object.hasOwn(staticMap, file),
      `${file}: runtime files need an importing test or a row in tests/fixtures/review-coverage.json`);
  }
  for (const [file, coveringTest] of Object.entries(inventory)) {
    assert.ok(tracked.has(file) && existsSync(join(root, file)), `${file}: mapped file must exist and be tracked`);
    assert.match(coveringTest, /^tests\/.+\.test\.[cm]?[jt]sx?$/, `${file}: expected a test path`);
    assert.ok(existsSync(join(root, coveringTest)), `${file}: missing test ${coveringTest}`);
  }
});

test('R16: any optional extra coverage map is valid JSON with existing targets', () => {
  const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
  for (const file of extraFiles()) {
    const text = readFileSync(join(root, file), 'utf8');
    let extra;
    try { extra = JSON.parse(text); } catch (e) { assert.fail(`${file}: ${e.message}`); }
    assert.ok(extra && typeof extra === 'object' && !Array.isArray(extra), `${file}: expected an object`);
    assert.deepEqual(repeatedKeys(text), [], `${file}: duplicate key in coverage map`);
    for (const [path, covering] of Object.entries(extra)) {
      assert.ok(tracked.has(path) && existsSync(join(root, path)), `${file}: ${path}: mapped file must exist and be tracked`);
      const tests = [covering].flat();
      assert.ok(tests.length && new Set(tests).size === tests.length, `${file}: ${path}: expected one test or distinct tests`);
      for (const t of tests) {
        assert.match(String(t), /^tests\/.+\.test\.[cm]?[jt]sx?$/, `${file}: ${path}: expected a test path`);
        assert.ok(existsSync(join(root, t)), `${file}: ${path}: missing test ${t}`);
      }
    }
  }
});

function inventoryProject(t) {
  const repo = mkdtempSync(join(tmpdir(), 'orbit-inventory-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const write = (file, text = '// fixture\n') => {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), text);
  };
  const map = {
    'ops/shell.sh': 'tests/runtime.test.mjs',
    'ops/test_affected.mjs': 'tests/review-inventory.test.mjs',
    'plugin/lib/config.mjs': 'tests/review-inventory.test.mjs',
  };
  write('ops/shell.sh', '#!/bin/sh\n');
  write('lib/auto.mjs', 'export const ok = true;\n');
  write('tests/runtime.test.mjs', "import '../lib/auto.mjs';\n");
  write('tests/fixtures/review-coverage.json', JSON.stringify(map));
  write('ops/test_affected.mjs', readFileSync(join(root, 'ops/test_affected.mjs'), 'utf8'));
  write('plugin/lib/config.mjs', 'export const readConfig = () => null; export const mainCheckout = p => p; export const validBranch = () => true;\n');
  write('tests/review-inventory.test.mjs', readFileSync(join(root, 'tests/review-inventory.test.mjs'), 'utf8'));
  for (const helper of ['hermetic-git.mjs', 'hermetic-env.mjs', 'child-status.mjs']) {
    write(`tests/helpers/${helper}`, readFileSync(join(root, `tests/helpers/${helper}`), 'utf8'));
  }
  const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
  git('init', '-q'); hermeticGit(repo);
  git('add', '.');
  const env = hermeticEnv();
  const run = () => spawnExited(process.execPath, [
    '--test', '--test-name-pattern=^R16:', 'tests/review-inventory.test.mjs',
  ], { cwd: repo, env, encoding: 'utf8' });
  return { repo, map, write, git, run };
}

test('inventory accepts a runtime module covered solely by static ESM import without a JSON row', t => {
  const p = inventoryProject(t);
  const r = p.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('inventory rejects an unimported, unmapped runtime file and a stale map entry', t => {
  const p = inventoryProject(t);
  const unmapped = ['ops', 'unmapped.mjs'].join('/');
  p.write(unmapped, 'export const x = 1;\n');
  p.git('add', unmapped);
  let r = p.run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /ops\/unmapped\.mjs/);
  p.git('rm', '-qf', unmapped, 'ops/shell.sh');
  r = p.run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /ops\/shell\.sh/);
});
