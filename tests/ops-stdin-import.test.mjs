import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const moduleURL = name => new URL(`../ops/${name}.mjs`, import.meta.url);

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'ops-stdin-import-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  mkdirSync(home);
  writeFileSync(join(root, 'sentinel'), 'leave this project alone\n');
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: home };
  const run = (args, input = '') => spawnExited(process.execPath, args, {
    cwd: root, env, input, encoding: 'utf8', timeout: 10_000,
  });
  return { root, env, run };
}

function snapshot(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true }).map(entry => {
    const path = join(entry.parentPath, entry.name);
    return [path, entry.isDirectory() ? null : readFileSync(path, 'utf8')];
  }).sort(([a], [b]) => a.localeCompare(b));
}

for (const name of ['stranded_tasks', 'for_you']) {
  for (const entry of ['explicit stdin', 'implicit stdin', 'missing entry path', 'file importer']) {
    test(`${name}: ${entry} imports without CLI output or project writes`, t => {
      const { root, run } = fixture(t);
      const url = JSON.stringify(moduleURL(name).href);
      let source = `await import(${url});\nprocess.stdout.write('imported\\n');\n`;
      let args = ['--input-type=module'];
      if (entry === 'explicit stdin') args.push('-');
      if (entry === 'missing entry path') {
        const missing = join(root, 'missing-entry.mjs');
        assert.equal(existsSync(missing), false);
        source = `process.argv[1] = ${JSON.stringify(missing)};\n${source}`;
        args.push('-');
      }
      if (entry === 'file importer') {
        const importer = join(root, 'importer.mjs');
        writeFileSync(importer, source);
        args = [importer];
      }
      assert.equal(existsSync(join(root, '-')), false);
      const before = snapshot(root);
      const result = run(args, source);
      assert.equal(result.status, 0, result.stderr || String(result.error));
      assert.equal(result.stderr, '');
      assert.equal(result.stdout, 'imported\n', 'only the importing script prints; no CLI scan runs');
      assert.deepEqual(snapshot(root), before, 'imports leave the project and isolated home unchanged');
    });
  }
}

for (const symlink of [false, true]) {
  test(`stranded_tasks: ${symlink ? 'symlink' : 'file'} entry still runs the CLI`, t => {
    const { root, run } = fixture(t);
    let entry = fileURLToPath(moduleURL('stranded_tasks'));
    if (symlink) {
      const link = join(root, 'stranded.mjs');
      symlinkSync(entry, link);
      entry = link;
    }
    const count = join(root, 'count');
    const result = run([entry, '--repo', root, '--json', '--count-file', count]);
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.equal(result.stderr, '');
    assert.deepEqual(JSON.parse(result.stdout), { tasks: [], checked: { origin: true, prs: true } });
    assert.equal(readFileSync(count, 'utf8'), '0\n');
  });

  test(`backlog_view: ${symlink ? 'symlink' : 'file'} entry still reports CLI usage errors`, t => {
    const { root, run } = fixture(t);
    let entry = fileURLToPath(moduleURL('backlog_view'));
    if (symlink) {
      const link = join(root, 'backlog.mjs');
      symlinkSync(entry, link);
      entry = link;
    }
    const result = run([entry]);
    assert.equal(result.status, 2, result.stderr || String(result.error));
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /backlog_view: usage:/);
  });
}

test('stranded_tasks: CLI reports an unreadable repository instead of an empty scan', t => {
  const { root, env, run } = fixture(t);
  env.ORBIT_BACKLOG_DIR = 'backlog';
  const count = join(root, 'count');
  const result = run([fileURLToPath(moduleURL('stranded_tasks')), '--repo', root, '--json', '--count-file', count]);
  assert.equal(result.status, 1, result.stderr || String(result.error));
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /stranded_tasks: cannot read origin\/main/);
  assert.equal(existsSync(count), false);
});

test('for_you: file entry still renders its cached-source fallback', t => {
  const { root, run } = fixture(t);
  const before = snapshot(root);
  const result = run([fileURLToPath(moduleURL('for_you')), 'source-pane', root, '__keep_awake__']);
  assert.equal(result.status, 0, result.stderr || String(result.error));
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /Local snapshot unavailable/);
  assert.deepEqual(snapshot(root), before);
});
