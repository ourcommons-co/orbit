import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const secret = 'sk-proj-' + 'A'.repeat(32); // Synthetic shape; never a real credential.

function fixture(t, { tracked = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-scan-read-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'tests'), { recursive: true });
  mkdirSync(join(root, 'plugin/lib'), { recursive: true });
  copyFileSync(new URL('./scan.test.mjs', import.meta.url), join(root, 'tests/scan.test.mjs'));
  copyFileSync(new URL('../plugin/lib/generality.mjs', import.meta.url), join(root, 'plugin/lib/generality.mjs'));
  writeFileSync(join(root, 'blocked.txt'), 'safe first line\n' + secret + '\n');
  const options = { cwd: root, encoding: 'utf8', timeout: 10_000,
    env: hermeticEnv({ HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: devNull }) };
  const git = args => {
    const result = spawnExited('git', args, options);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  };
  git(['init', '-q', '-b', 'scan-fixture']); hermeticGit(root, { env: options.env });
  git(['add', 'tests', 'plugin', ...(tracked ? ['blocked.txt'] : [])]);
  const scan = (preload = []) => {
    const result = spawnExited(process.execPath, [...preload, '--test', '--test-reporter=tap',
      '--test-name-pattern=^Orbit holds nothing', 'tests/scan.test.mjs'], options);
    const output = result.stdout + result.stderr;
    assert.match(output, /# tests 1\b/, 'the actual repository scan must execute');
    return { ...result, output };
  };
  return { root, scan };
}

for (const tracked of [true, false]) for (const code of ['EACCES', 'EPERM', 'EIO', null]) {
  test(`scanner refuses ${code ?? 'uncoded'} read errors in ${tracked ? 'tracked' : 'new'} files`, t => {
    const f = fixture(t, { tracked });
    const loader = join(f.root, '.git/deny-read.mjs');
    // Inject a filesystem failure deterministically, including on privileged test runners.
    // The trace proves the read was attempted. Git metadata keeps this probe out of scanner input.
    writeFileSync(loader, `import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {resolve} from 'node:path';
const read=fs.readFileSync,target=resolve('blocked.txt');
fs.readFileSync=function(file,...args){
  if(String(file)===target){
    fs.appendFileSync('.git/read-attempts','x');
    const error=new Error('private error detail: '+'sk-proj-'+'A'.repeat(32));
    ${code ? `error.code=${JSON.stringify(code)};` : ''}
    throw error;
  }
  return read.call(this,file,...args);
};syncBuiltinESMExports();\n`);
    const result = f.scan(['--import', loader]);
    assert.equal(readFileSync(join(f.root, '.git/read-attempts'), 'utf8'), 'x');
    assert.equal(result.status, 1, result.output);
    assert.ok(result.output.includes(`cannot scan blocked.txt: ${code ?? 'read failed'}`), result.output);
    assert.match(result.output, /# fail 1\b/);
    assert.equal(result.output.includes(secret), false, 'diagnostics omit input and private error detail');
  });
}

test('scanner accepts readable clean tracked and new files', t => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'blocked.txt'), 'safe text\n');
  writeFileSync(join(f.root, 'new.txt'), 'more safe text\n');
  const result = f.scan();
  assert.equal(result.status, 0, result.output);
});

test('scanner still detects a readable prohibited value without echoing it', t => {
  const f = fixture(t), result = f.scan();
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /blocked\.txt:2: an OpenAI API key/);
  assert.equal(result.output.includes(secret), false);
});

test('scanner preserves working-tree deletions that remain in the Git index', t => {
  const f = fixture(t);
  rmSync(join(f.root, 'blocked.txt'));
  const result = f.scan();
  assert.equal(result.status, 0, result.output);
});

test('scanner preserves binary and ignored-file exclusions', t => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'blocked.txt'), '\0' + secret);
  writeFileSync(join(f.root, '.gitignore'), 'ignored.txt\n');
  writeFileSync(join(f.root, 'ignored.txt'), secret);
  const result = f.scan();
  assert.equal(result.status, 0, result.output);
});
