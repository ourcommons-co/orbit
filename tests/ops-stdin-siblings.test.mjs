import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const names = [
  'open_file', 'brainstorm_brief', 'tab_status', 'socrates', 'brainstorm', 'ui_design',
  'design_map_study', 'review_once', 'agent_holds', 'socrates_mcp', 'github_read_mcp', 'unblock_queue', 'clean_view',
];
const moduleURL = name => new URL(`../ops/${name}.mjs`, import.meta.url);

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'ops-stdin-siblings-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  mkdirSync(home);
  writeFileSync(join(root, 'sentinel'), 'leave this project alone\n');
  const procs = join(root, 'procs.json');
  writeFileSync(procs, JSON.stringify([{ pid: 301, ppid: 1, args: 'codex', cwd: root, started: 1000, files: [] }]));
  const env = {
    ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(OPS_|CODEX_|CLAUDE_|CHAIN_)/.test(k))),
    HOME: home, XDG_CONFIG_HOME: home, OPS_PROCS: procs,
  };
  const run = (args, input = '') => spawnExited(process.execPath, args, {
    cwd: root, env, input, encoding: 'utf8', timeout: 10_000,
  });
  return { root, run };
}

function snapshot(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true }).map(entry => {
    const path = join(entry.parentPath, entry.name);
    const content = entry.isSymbolicLink() ? readlinkSync(path) : entry.isDirectory() ? null : readFileSync(path, 'base64');
    return [path, content];
  }).sort(([a], [b]) => a.localeCompare(b));
}

for (const name of names) {
  for (const entry of ['explicit stdin', 'implicit stdin', 'missing entry path', 'file importer']) {
    test(`${name}: ${entry} imports without CLI output or project writes`, t => {
      const { root, run } = fixture(t);
      let source = `await import(${JSON.stringify(moduleURL(name).href)});\nprocess.stdout.write('imported\\n');\n`;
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
      assert.equal(result.stdout, 'imported\n', 'only the importer prints; no CLI runs');
      assert.deepEqual(snapshot(root), before, 'imports leave the project and isolated HOME unchanged');
    });
  }
}

// Each CLI has an observable result, including the failure paths: a guard that
// always returns false must fail these tests. None launches a viewer or agent.
const cliCases = [
  { name: 'open_file', args: [], code: 1, stdout: /Cannot open: this row has no file available locally/, stderr: '' },
  { name: 'brainstorm_brief', args: root => ['--note', 'Guard fixture', '--ideas', root, '--date', '2026-01-01'], code: 0,
    stdout: /2026-01-01-guard-fixture\.md\n$/, stderr: '' },
  { name: 'tab_status', args: [], code: 2, stdout: '', stderr: /usage: tab_status\.mjs watch/ },
  { name: 'socrates', args: ['--file'], code: 64, stdout: '', stderr: /socrates: --file requires a value/ },
  { name: 'brainstorm', args: root => ['live-topics', '--dir', root],
    input: root => `AGENT\tcodex:301\tcodex\t301\t\tinteractive\tworking\t1000\t${root}\tbrainstorm: Guard fixture\n`,
    code: 0, stdout: 'guard-fixture\tcodex:301\n', stderr: '' },
  { name: 'ui_design', args: ['scope', '--topic', 'Guard fixture', '--json'], code: 1, stdout: /"ui":false/, stderr: '' },
  { name: 'design_map_study', args: ['prepare', '--dir'], code: 64, stdout: '', stderr: /design-map study: --dir needs a value/ },
  { name: 'review_once', args: ['--file'], code: 64, stdout: '', stderr: /socrates: --file requires a value/ },
  { name: 'agent_holds', args: [], code: 0, stdout: /^AGENT\tcodex:301\tcodex\t301\t/m, stderr: '' },
  { name: 'socrates_mcp', args: [], code: 64, stdout: '', stderr: /usage: socrates_mcp\.mjs --note/ },
  { name: 'github_read_mcp', args: [], code: 64, stdout: '', stderr: /usage: github_read_mcp\.mjs --main/ },
  { name: 'unblock_queue', args: ['--invalid'], code: 1, stdout: '', stderr: /unblock_queue: Unknown option '--invalid'/ },
  { name: 'clean_view', args: root => ['--holder', root],
    input: root => `AGENT\tcodex:301\tcodex\t301\t\tinteractive\tworking\t1000\t${root}\tfixture\nHOLD\t${root}\tcodex:301\tfolder\t1000\t\n`,
    code: 0, stdout: 'codex:301\n', stderr: '' },
];

for (const row of cliCases) {
  for (const symlink of [false, true]) {
    test(`${row.name}: ${symlink ? 'symlink' : 'file'} entry retains its CLI result`, t => {
      const { root, run } = fixture(t);
      let entry = fileURLToPath(moduleURL(row.name));
      if (symlink) {
        const link = join(root, `${row.name}.mjs`);
        symlinkSync(entry, link);
        entry = link;
      }
      const before = snapshot(root);
      const args = typeof row.args === 'function' ? row.args(root) : row.args;
      const result = run([entry, ...args], row.input?.(root));
      assert.equal(result.status, row.code, result.stderr || String(result.error));
      for (const stream of ['stdout', 'stderr']) {
        if (row[stream] instanceof RegExp) assert.match(result[stream], row[stream]);
        else assert.equal(result[stream], row[stream]);
      }
      assert.deepEqual(snapshot(root), before, 'safe CLI fixtures remain unchanged');
    });
  }
}
