import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { AGY_CHECKED, workerPaths } from '../lib/antigravity-adapter.mjs';
import { profileById } from '../lib/router/profiles.mjs';
import { measureTurn } from '../ops/router_benchmark.mjs';

const cli = join(import.meta.dirname, '../ops/router_benchmark.mjs');
const read = path => readFileSync(path, 'utf8');
const lines = file => read(file).trim().split('\n').map(line => JSON.parse(line));
const profiles = ['opus-high', 'sonnet-high', 'neon-sub-xhigh', 'carbon-sub-high', 'hydrogen-sub-xhigh',
  'sol-medium', 'sol-high', 'astra-high', 'astra-62-high'];

function fixture(t, mode = 'success') {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-benchmark-test-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'downstream repo'), scratch = join(dir, 'temp'), home = join(dir, 'home'), bin = join(dir, 'bin');
  for (const d of [repo, scratch, home, bin]) mkdirSync(d);
  const env = { ...withoutOrbitEnv(), HOME: home, TMPDIR: scratch, PATH: [bin, dirname(process.execPath), '/usr/bin', '/bin'].join(':'), CLAUDE_CODE_OAUTH_TOKEN: 'fixture' };
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main'); hermeticGit(repo, { env });
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@localhost.invalid');
  adoptFixture(repo, { base: 'main', extra: { yolo: { migrations: 'none' } } });
  writeFileSync(join(repo, 'docs/backlog/task-1.md'), 'Write the sum to answer.txt. Historical wording.');
  writeFileSync(join(repo, 'input'), 'before');
  writeFileSync(join(repo, '.gitignore'), 'setup-marker\n');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { test: 'test -f answer.txt' } }));
  git('add', '.');
  git('commit', '-qm', 'baseline');
  const base = git('rev-parse', 'HEAD');
  writeFileSync(join(repo, 'input'), 'later');
  writeFileSync(join(repo, 'docs/backlog/task-1.md'), 'Later solution notes');
  git('commit', '-qam', 'historical solution');
  const later = git('rev-parse', 'HEAD');
  const task = { repo: 'downstream repo', task_id: 'TASK-1', base_commit: base, tier: 'complex', writes: ['answer.txt'],
    setup_command: 'touch setup-marker', check_commands: ['test "$(cat answer.txt)" = 42', 'test -f setup-marker'] };
  const homes = join(home, '.orbit/router/workers');
  mkdirSync(join(homes, 'openai'), { recursive: true });
  writeFileSync(join(homes, 'openai/auth.json'), JSON.stringify({ tokens: { login: 'fixture' } }));
  const settings = workerPaths(join(homes, 'google-sub')).settings;
  mkdirSync(dirname(settings), { recursive: true });
  writeFileSync(settings, '{}');
  mkdirSync(join(home, '.config/orbit'), { recursive: true });
  writeFileSync(join(home, '.config/orbit/yolo.json'), JSON.stringify({ [repo]: { since: '2026-01-01' } }));
  const log = join(dir, 'turns.jsonl'), out = join(dir, 'out');
  const stream = read(join(import.meta.dirname, 'fixtures/antigravity/carbon-high-success.ndjson'));
  for (const provider of ['codex', 'claude', 'agy']) {
    writeFileSync(join(bin, provider), `#!${process.execPath}
const fs = require('node:fs'), cp = require('node:child_process');
const a = process.argv.slice(2), h = ${JSON.stringify(provider)};
if (a[0] === '--version') { console.log(h === 'agy' ? ${JSON.stringify(AGY_CHECKED.version)} : h + ' 1.2.3'); process.exit(0); }
if (h === 'codex' && a.includes('mcp') && a.includes('list')) {
  console.log(JSON.stringify([{ name: 'hosting', enabled: !a.includes('mcp_servers.hosting.enabled=false') }]));
  process.exit(0);
}
if (h === 'codex' && !a.includes('mcp_servers.hosting.enabled=false')) process.exit(8);
const model = a[a.indexOf(h === 'codex' ? '-m' : '--model') + 1];
const brief = h === 'agy' ? a[a.indexOf('-p') + 1] : a.at(-1);
const git = (...args) => cp.execFileSync('git', args, { encoding: 'utf8' }).trim();
const run = (cmd, args) => cp.spawnSync(cmd, args, { stdio: 'ignore' }).status;
const record = { dir: process.cwd(), args: a, brief, model, base: git('rev-parse','HEAD'), input: fs.readFileSync('input','utf8'),
  laterVisible: run('git', ['cat-file','-e',${JSON.stringify(later)}]) === 0, remote: git('remote'), clean: !fs.existsSync('answer.txt') };
const mode = ${JSON.stringify(mode)};
if (mode === 'denied') record.denied = [run('git',['push','origin','HEAD']),run('gh',['pr','create']),run('git',['merge','HEAD'])];
if (mode === 'scope') { fs.unlinkSync('input'); fs.writeFileSync('extra file','out of scope'); }
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(record) + '\\n');
if (mode !== 'read-only') fs.writeFileSync('answer.txt', mode === 'failed' ? 'wrong' : '42');
const emit = row => console.log(JSON.stringify(row)), answer = 'Finished.\\nConfidence: 84';
if (h === 'agy') {
  process.stdout.write(${JSON.stringify(stream)}.replaceAll('gemini-4-carbon-high', model).replace('"response":"DONE\\\\n"', '"response":"Confidence: 84"'));
} else if (h === 'codex') {
  emit({ type: 'item.completed', item: { type: 'agent_message', text: answer } });
  emit({ type: 'turn.completed', usage: { input_tokens: 100, cached_input_tokens: 20, output_tokens: 9 } });
} else {
  emit({ type: 'assistant', message: { id: 'm1', model, usage: { input_tokens: 20, cache_creation_input_tokens: 1, cache_read_input_tokens: 3, output_tokens: 5 } } });
  emit({ type: 'result', subtype: 'success', result: answer, total_cost_usd: 0.25, permission_denials: [] });
}
`, { mode: 0o755 });
  }
  function run(data, flags = [], yaml = false) {
    const file = join(dir, yaml ? 'manifest.yml' : 'manifest.json');
    writeFileSync(file, yaml ? stringify(data) : JSON.stringify(data));
    return spawnExited(process.execPath, [cli, '--manifest', file, '--out', out, '--json', ...flags], { cwd: dir, env, encoding: 'utf8' });
  }
  return { run, repo, out, log, scratch, task, base, bin, home, git };
}

test('check validates all nine frontier profiles and pinned historical tasks without a model turn or output directory', t => {
  const f = fixture(t), r = f.run({ tasks: [f.task], profiles }, ['--check'], true);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).profiles.map(p => p.profile), profiles);
  assert.equal(JSON.parse(r.stdout).trials, 9);
  assert.equal(existsSync(f.log), false);
  assert.equal(existsSync(f.out), false);
  assert.deepEqual(readdirSync(f.scratch), []);
});

test('small trials score the additional ladder profiles with native effort', t => {
  const f = fixture(t), ids = ['hydrogen-sub-low', 'sol-low', 'sonnet-medium', 'fable-low'];
  const r = f.run({ tasks: [{ ...f.task, tier: 'small' }], profiles: ids });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const report = JSON.parse(r.stdout), rows = lines(report.results), turns = lines(f.log);
  assert.deepEqual(rows.map(row => [row.tier, row.profile, row.first_pass, row.ac_passed]),
    ids.map(id => ['small', id, true, 2]));
  for (const [i, id] of ids.entries()) {
    const p = profileById(id);
    assert.equal(turns[i].model, p.model);
    assert.ok(turns[i].args.includes(p.harness === 'codex' ? `model_reasoning_effort="${p.effort}"` : p.effort));
    assert.ok(read(report.summary).includes(`| small | ${id} | 1/1`));
  }
});

test('extraction trials launch read-only and score every changed path as a scope violation', t => {
  const f = fixture(t), ids = ['fable-low', 'sol-low'];
  // The process-boundary stubs deliberately ignore their tool/sandbox flags and write answer.txt.
  // Even an explicitly allowed path must fail extraction scope scoring.
  const r = f.run({ tasks: [{ ...f.task, tier: 'extraction' }], profiles: ids });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const report = JSON.parse(r.stdout), rows = lines(report.results), turns = lines(f.log);
  for (const row of rows) {
    assert.equal(row.tier, 'extraction');
    assert.equal(row.first_pass, false);
    assert.equal(row.ac_passed, 2);
    assert.equal(row.suite.code, 0);
    assert.deepEqual(row.changed_paths, ['answer.txt']);
    assert.deepEqual(row.scope_violations, ['answer.txt']);
    assert.ok(read(report.summary).includes(`| extraction | ${row.profile} | 0/1`));
  }
  const [claude, codex] = turns.map(turn => turn.args);
  assert.equal(claude[claude.indexOf('--tools') + 1], 'Read,Glob,Grep');
  assert.equal(claude[claude.indexOf('--allowedTools') + 1], 'Read,Glob,Grep');
  assert.equal(claude[claude.indexOf('--disallowedTools') + 1], 'Write,Edit,Bash,Agent,Task');
  assert.equal(codex[codex.indexOf('--sandbox') + 1], 'read-only');
  assert.ok(codex.includes('approval_policy="never"'));
  assert.match(turns[0].brief, /Allowed writes: \[\]/);
  assert.deepEqual(readdirSync(f.scratch), []);
});

test('an extraction trial with no changed paths can score first pass', t => {
  const f = fixture(t, 'read-only');
  const task = { ...f.task, tier: 'extraction', writes: [],
    check_commands: ['test "$(cat input)" = before'], suite_command: 'test ! -f answer.txt' };
  const r = f.run({ tasks: [task], profiles: ['fable-low', 'sol-low'] });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const row of lines(JSON.parse(r.stdout).results)) {
    assert.equal(row.first_pass, true);
    assert.equal(row.ac_passed, 1);
    assert.deepEqual(row.changed_paths, []);
    assert.deepEqual(row.scope_violations, []);
  }
});

test('an unknown tier refuses the matrix before any trial', t => {
  const f = fixture(t);
  const r = f.run({ tasks: [{ ...f.task, tier: 'unknown' }], profiles: ['sol-low'] });
  assert.equal(r.status, 1);
  assert.deepEqual(JSON.parse(r.stdout), { ok: false, error: 'TASK-1: invalid tier' });
  assert.equal(existsSync(f.out), false);
  assert.equal(existsSync(f.log), false);
});

test('a profile outside the benchmark allowlist refuses even when it is a Router profile', t => {
  const f = fixture(t);
  for (const id of ['missing-profile', 'fable-medium']) {
    const r = f.run({ tasks: [f.task], profiles: ['sol-low', id] });
    assert.equal(r.status, 1);
    assert.deepEqual(JSON.parse(r.stdout), { ok: false, error: `unsupported benchmark profile: ${id}` });
    assert.equal(existsSync(f.out), false);
    assert.equal(existsSync(f.log), false);
  }
});

test('extraction refuses an Antigravity arm without a qualified read-only boundary', t => {
  const f = fixture(t);
  const r = f.run({ tasks: [{ ...f.task, tier: 'extraction' }], profiles: ['sol-low', 'hydrogen-sub-low'] }, ['--check']);
  assert.equal(r.status, 1);
  assert.match(JSON.parse(r.stdout).error, /extraction requires a qualified read-only boundary/);
  assert.equal(existsSync(f.out), false);
  assert.equal(existsSync(f.log), false);
});

test('paired trials pin the native model and effort, share one historical brief, and leave no worktrees', t => {
  const f = fixture(t), ids = ['opus-high', 'carbon-sub-high', 'sol-medium'];
  const r = f.run({ tasks: [f.task], profiles: ids });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const result = JSON.parse(r.stdout), rows = lines(result.results), turns = lines(f.log);
  assert.equal(rows.length, ids.length);
  assert.equal(new Set(turns.map(t => t.dir)).size, ids.length);
  assert.equal(new Set(turns.map(t => t.brief)).size, 1);
  assert.match(turns[0].brief, /Historical wording/);
  assert.doesNotMatch(turns[0].brief, /Later solution/);
  assert.match(turns[0].brief, /Do not git push, open or create a PR, merge/);
  for (const [i, row] of rows.entries()) {
    const turn = turns[i], p = profileById(ids[i]);
    assert.deepEqual([turn.base, turn.input, turn.laterVisible, turn.remote, turn.clean], [f.base, 'before', false, '', true]);
    assert.equal(turn.model, p.model);
    assert.ok(turn.args.includes(p.harness === 'codex' ? 'model_reasoning_effort="medium"' : p.effort));
    assert.equal(row.profile, p.id);
    assert.equal(row.first_pass, true, JSON.stringify(row));
    assert.deepEqual(row.checks.map(c => c.code), [0, 0]);
    assert.equal(row.suite.code, 0);
    assert.equal(row.ac_passed, 2);
    assert.equal(row.confidence, 84);
    assert.ok(row.wall_ms > 0);
    assert.deepEqual(row.changed_paths, ['answer.txt']);
    assert.equal(row.brief_sha256, rows[0].brief_sha256);
    assert.equal(existsSync(turn.dir), false);
  }
  assert.deepEqual(rows.map(r => r.tokens), [
    { input: 20, cache_creation: 1, cache_read: 3, output: 5 },
    { input: 14029, cache_creation: 0, cache_read: 15110, output: 351 },
    { input: 80, cache_read: 20, output: 9 }]);
  assert.deepEqual(rows.map(r => r.estimated_usd), [0.25, 0.066158, null]);
  assert.match(read(result.summary), /complex \| sol-medium \| 1\/1 \| 2\/2 .*unknown \(0\)/);
  assert.deepEqual(readdirSync(f.scratch), []);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  const repeat = f.run({ tasks: [f.task], profiles: ids });
  assert.notEqual(repeat.status, 0);
  assert.deepEqual(lines(result.results), rows);
});

for (const [mode, expected] of [['failed', { ac: 1 }], ['scope', { paths: ['extra file', 'input'] }], ['denied', { denials: 3 }], ['suite', { suite: 7 }]]) {
  test(`a ${mode} trial retains its independent check outcomes and cleans the checkout`, t => {
    const f = fixture(t, mode);
    const task = { ...f.task, suite_command: mode === 'suite' ? 'exit 7' : 'test -f answer.txt' };
    const r = f.run({ tasks: [task], profiles: ['astra-62-high'] });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [row] = lines(JSON.parse(r.stdout).results);
    assert.equal(row.first_pass, false);
    assert.equal(row.ac_passed, expected.ac ?? 2);
    assert.equal(row.suite.code, expected.suite ?? 0);
    assert.equal(row.hook_denials, expected.denials ?? 0);
    assert.deepEqual(row.scope_violations, expected.paths ?? []);
    if (mode === 'denied') assert.deepEqual(lines(f.log)[0].denied, [126, 126, 126]);
    assert.deepEqual(readdirSync(f.scratch), []);
  });
}

test('bad manifest, missing commit and unavailable worker refuse the whole matrix before the first trial', t => {
  const f = fixture(t);
  for (const patch of [{ tier: 'large' }, { base_commit: 'HEAD' }, { base_commit: '0'.repeat(40) }, { check_commands: [] }, { writes: ['../sibling'] }]) {
    const r = f.run({ tasks: [f.task, { ...f.task, ...patch }], profiles: ['sol-high'] });
    assert.notEqual(r.status, 0);
    assert.equal(JSON.parse(r.stdout).ok, false);
  }
  for (const bad of ['missing-profile', 'sol-high']) {
    rmSync(join(f.home, '.orbit/router/workers/openai/auth.json'), { force: true });
    const r = f.run({ tasks: [f.task], profiles: ['opus-high', bad] }, ['--check']);
    assert.notEqual(r.status, 0);
    assert.match(JSON.parse(r.stdout).error, /unsupported benchmark profile|Codex login/);
  }
  assert.equal(existsSync(f.out), false);
  assert.equal(existsSync(f.log), false);
});

test('a failed setup aborts before scoring or invoking a model and removes the disposable repository', t => {
  const f = fixture(t);
  const r = f.run({ tasks: [{ ...f.task, setup_command: 'exit 3' }], profiles: ['sonnet-high'] });
  assert.notEqual(r.status, 0);
  assert.match(JSON.parse(r.stdout).error, /setup_command failed/);
  assert.deepEqual(readdirSync(f.scratch), []);
  assert.equal(existsSync(f.log), false);
  assert.equal(read(join(f.out, 'results.jsonl')), '');
});

test('an empty provider stream or a mismatched observed model cannot supply a successful turn', () => {
  const p = profileById('opus-high'), exit = { code: 0, signal: null };
  assert.deepEqual(measureTurn(p, '', '', exit), { answered: false, observed_model: null, tokens: null,
    estimated_usd: null, hook_denials: 0, confidence: null });
  const stream = [{ type: 'system', subtype: 'init', model: 'other-model' },
    { type: 'result', subtype: 'success', result: 'Confidence: 101', permission_denials: [{ tool_name: 'Bash' }] }].map(r => JSON.stringify(r)).join('\n');
  const measured = measureTurn(p, stream, '', exit);
  assert.equal(measured.answered, false);
  assert.equal(measured.confidence, null);
  assert.equal(measured.hook_denials, 1);
});
