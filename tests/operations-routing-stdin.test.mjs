// The operations-routing research module (docs/research/operations-routing.run.mjs) imports silently from stdin and
// from an argv entry that does not exist, and keeps its `score` CLI, real-file and symlink alike (T-MVOUP2I44MI1).
// Its `run` command makes paid model turns: no test here invokes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { PHRASINGS, score } from '../docs/research/operations-routing.run.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const moduleURL = new URL('../docs/research/operations-routing.run.mjs', import.meta.url);

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'operations-routing-stdin-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  mkdirSync(home);
  writeFileSync(join(root, 'sentinel'), 'leave this project alone\n');
  const env = {
    ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(OPS_|CODEX_|CLAUDE|CHAIN_)/.test(k))),
    HOME: home, XDG_CONFIG_HOME: home,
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

const exported = `${JSON.stringify({ phrasings: Object.keys(PHRASINGS), score: 'function' })}\n`;

for (const entry of ['explicit stdin', 'absent argv', 'missing entry path', 'ordinary importer']) {
  test(`operations-routing: ${entry} imports its exports without CLI output or writes`, t => {
    const { root, run } = fixture(t);
    let source = `const m = await import(${JSON.stringify(moduleURL.href)});\n`
      + 'process.stdout.write(`${JSON.stringify({ phrasings: Object.keys(m.PHRASINGS), score: typeof m.score })}\\n`);\n';
    let args = ['--input-type=module'];
    if (entry === 'explicit stdin') args.push('-');
    if (entry === 'missing entry path') {
      const missing = join(root, 'missing-entry.mjs');
      assert.equal(existsSync(missing), false);
      source = `process.argv[1] = ${JSON.stringify(missing)};\n${source}`;
      args.push('-');
    }
    if (entry === 'ordinary importer') {
      const importer = join(root, 'importer.mjs');
      writeFileSync(importer, source);
      args = [importer];
    }
    assert.equal(existsSync(join(root, '-')), false);
    const before = snapshot(root);
    const result = run(args, source);
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, exported, 'only the importer prints; no CLI runs');
    assert.deepEqual(snapshot(root), before, 'imports leave the project and isolated HOME unchanged');
  });
}

// A small hand-written run log: a right first action, a survey before the right one, and a deviation row that
// `score` reports apart unless --with-deviations.
const rows = [
  { provider: 'claude', condition: 'list', op: 'mint', phrasing: 'Put it on the backlog.', status: 'ok', cost_usd: 0.25,
    actions: [{ kind: 'shell', target: 'orbit backlog new "Retry the GitHub call"' }] },
  { provider: 'codex', condition: 'baseline', op: 'status', phrasing: 'What is the state of my PRs?', status: 'ok',
    actions: [{ kind: 'read', target: '~/orbit/ops/status.mjs' }, { kind: 'shell', target: 'orbit status' }] },
  { provider: 'claude', condition: 'baseline', op: 'identify', phrasing: 'What next?', status: 'ok', deviation: true,
    actions: [{ kind: 'shell', target: 'ls' }] },
];
const runLog = root => { const file = join(root, 'routing.jsonl'); writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n'); return file; };

test('operations-routing: the hand-written run log scores as the pre-registered rule says', () => {
  const scored = score(rows.filter(r => !r.deviation));
  assert.deepEqual(scored.map(r => [r.first, r.right, r.no_survey]),
    [['orbit backlog new "Retry the GitHub call"', true, true], ['orbit status', true, false]]);
});

// Each CLI result is observable, failures included: a guard that never runs the CLI fails these.
const cliCases = [
  { name: 'score --json', args: root => ['score', runLog(root), '--json'], code: 0,
    stdout: `${JSON.stringify(score(rows.filter(r => !r.deviation)), null, 2)}\n`, stderr: '' },
  { name: 'score --json --with-deviations', args: root => ['score', runLog(root), '--json', '--with-deviations'], code: 0,
    stdout: `${JSON.stringify(score(rows), null, 2)}\n`, stderr: '' },
  { name: 'score report', args: root => ['score', runLog(root)], code: 0,
    stdout: /^\| Provider \| Condition \|[\s\S]*\| claude \| list \| 1\/1 \| 1\/1 \| 1\/1 \| 0\.25 \|[\s\S]*\| codex \| baseline \| 1\/1 \| 0\/1 \| 0\/1 \| - \|/, stderr: '' },
  { name: 'score of a missing run log', args: root => ['score', join(root, 'missing.jsonl')], code: 1, stdout: '', stderr: /ENOENT: no such file or directory/ },
  { name: 'score of a malformed run log', args: root => { const f = join(root, 'bad.jsonl'); writeFileSync(f, '{not json\n'); return ['score', f]; },
    code: 1, stdout: '', stderr: /SyntaxError/ },
  { name: 'usage', args: () => [], code: 2, stdout: '', stderr: /usage: operations-routing\.run\.mjs run <out\.jsonl>/ },
];

for (const row of cliCases) {
  for (const symlink of [false, true]) {
    test(`operations-routing: ${symlink ? 'symlink' : 'file'} entry keeps its CLI result: ${row.name}`, t => {
      const { root, run } = fixture(t);
      let entry = fileURLToPath(moduleURL);
      if (symlink) {
        const link = join(root, 'operations-routing.run.mjs');
        symlinkSync(entry, link);
        entry = link;
      }
      const args = row.args(root);
      const before = snapshot(root);
      const result = run([entry, ...args]);
      assert.equal(result.status, row.code, result.stderr || String(result.error));
      for (const stream of ['stdout', 'stderr']) {
        if (row[stream] instanceof RegExp) assert.match(result[stream], row[stream]);
        else assert.equal(result[stream], row[stream]);
      }
      assert.deepEqual(snapshot(root), before, 'the CLI writes nothing in the project or HOME');
    });
  }
}
