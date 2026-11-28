import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { claudeSessionUsage } from '../chain/usage.mjs';
import { projectSlug } from '../plugin/lib/claude-paths.mjs';
import { codexTranscript } from '../chain/codex.mjs';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SESSION = '5a49421e-6bfb-4ee0-87bc-ad35c5866acb';
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'transcript-lookup-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const main = join(dir, 'main');
  mkdirSync(main);
  assert.equal(spawnExited('git', ['init', main], { env: hermeticEnv(), encoding: 'utf8' }).status, 0); hermeticGit(main);
  const config = join(dir, 'config');
  const transcript = join(config, 'projects', projectSlug(join(dir, 'unit-one')), `${SESSION}.jsonl`);
  mkdirSync(resolve(transcript, '..'), { recursive: true });
  writeFileSync(transcript, JSON.stringify({ type: 'assistant', message: { id: 'msg', model: 'claude-opus-5-5', usage: { input_tokens: 250000 } } }) + '\n');
  return { dir, main, config, transcript, env: hermeticEnv({ CLAUDE_CONFIG_DIR: config, CHAIN_PROVIDER: undefined }) };
}
function run(f, script, extra = [], cwd = f.main) {
  return spawnExited(process.execPath, [join(ROOT, 'chain', script + '.mjs'), '--session', SESSION, '--json', ...extra], { cwd, env: f.env, encoding: 'utf8' });
}
test('finds a worktree transcript from the main checkout', t => {
  const f = fixture(t);
  const failures = [];
  for (const script of ['context-pct', 'usage']) {
    for (const extra of [[], ['--provider', 'claude']]) {
      const r = run(f, script, extra);
      if (r.status !== 0) { failures.push(`${script} ${extra.join(' ')} exit ${r.status}: ${r.stderr}`); continue; }
      assert.equal(JSON.parse(r.stdout).transcript, f.transcript);
    }
  }
  assert.deepEqual(failures, []);
  assert.equal(claudeSessionUsage(SESSION, { env: f.env }).transcript, f.transcript);
});

test('lists subagent transcripts and their newest change', t => {
  const f = fixture(t);
  const subdir = join(resolve(f.transcript, '..'), SESSION, 'subagents');
  mkdirSync(subdir, { recursive: true });
  const subagent = join(subdir, 'agent-one.jsonl');
  const other = join(subdir, 'agent-two.jsonl');
  writeFileSync(subagent, '');
  writeFileSync(other, '');
  writeFileSync(join(subdir, 'ignore.txt'), '');
  const old = new Date(Date.now() - 30 * 60000);
  // Whole seconds round-trip through utimes even when a filesystem truncates fractional precision.
  const recent = new Date(Math.floor(Date.now() / 1000) * 1000 - 2 * 60000);
  utimesSync(f.transcript, old, old);
  utimesSync(other, old, old);
  utimesSync(subagent, recent, recent);
  const r = spawnExited('bash', [join(ROOT, 'bin/orbit'), 'chain', 'transcript', '--session', SESSION, '--json'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { transcript: f.transcript, subagents: [subagent, other], changed_at: recent.toISOString(), idle_minutes: 2 });
});

test('reports a missing transcript as not found', t => {
  const f = fixture(t);
  rmSync(f.config, { recursive: true });
  for (const script of ['transcript', 'context-pct', 'usage']) {
    const r = run(f, script);
    assert.equal(r.status, 2, r.stderr);
    assert.equal(r.stdout, '');
  }
  mkdirSync(join(f.config, 'projects'), { recursive: true });
  writeFileSync(join(f.config, 'projects', 'not-a-folder'), '');
  mkdirSync(f.transcript, { recursive: true });
  const r = run(f, 'transcript');
  assert.equal(r.status, 2, r.stderr);
  assert.equal(r.stdout, '');
  assert.equal(claudeSessionUsage(SESSION, { env: f.env }), null);
});

test('selects the newest parent match and only its subagents', t => {
  const f = fixture(t);
  const newer = join(f.config, 'projects', 'another-project', `${SESSION}.jsonl`);
  mkdirSync(resolve(newer, '..'), { recursive: true });
  writeFileSync(newer, JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 500000 } } }));
  const old = new Date('2025-01-01T00:00:00Z');
  const next = new Date('2025-01-02T00:00:00Z');
  utimesSync(f.transcript, old, old);
  utimesSync(newer, next, next);
  const oldSubdir = join(resolve(f.transcript, '..'), SESSION, 'subagents');
  mkdirSync(oldSubdir, { recursive: true });
  writeFileSync(join(oldSubdir, 'recent.jsonl'), '');
  assert.deepEqual(JSON.parse(run(f, 'transcript').stdout).subagents, []);
  for (const script of ['transcript', 'context-pct', 'usage']) {
    const r = run(f, script);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).transcript, newer);
  }
  assert.equal(claudeSessionUsage(SESSION, { env: f.env }).transcript, newer);
});

test('measures the boundary after the worktree is removed', t => {
  const f = fixture(t);
  const worktree = join(f.dir, 'unit-one');
  mkdirSync(worktree);
  rmSync(worktree, { recursive: true });
  const later = join(f.dir, 'unit-two');
  mkdirSync(later);
  for (const cwd of [f.main, later]) {
    const r = run(f, 'context-pct', [], cwd);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).pct, 25);
    assert.equal(JSON.parse(r.stdout).transcript, f.transcript);
  }
});

test('finds an empty transcript before assistant usage exists', t => {
  const f = fixture(t);
  writeFileSync(f.transcript, '');
  assert.equal(run(f, 'transcript').status, 0);
  assert.equal(run(f, 'context-pct').status, 2);
  assert.equal(run(f, 'usage').status, 2);
});

test('uses the existing Codex rollout lookup and provider default', t => {
  const f = fixture(t);
  f.env.CODEX_HOME = join(f.dir, 'codex');
  f.env.CHAIN_PROVIDER = 'codex';
  const rollout = join(f.env.CODEX_HOME, 'sessions', '2026', '11', 'rollout-' + SESSION + '.jsonl');
  mkdirSync(resolve(rollout, '..'), { recursive: true });
  writeFileSync(rollout, '');
  for (const extra of [[], ['--provider', 'codex']]) {
    const r = run(f, 'transcript', extra);
    assert.equal(r.status, 0, r.stderr);
    const result = JSON.parse(r.stdout);
    assert.equal(result.transcript, codexTranscript(SESSION, f.env));
    assert.deepEqual(result.subagents, []);
  }
  rmSync(rollout);
  assert.equal(run(f, 'transcript').status, 2);
});

test('rejects unsupported providers and malformed or missing session ids', t => {
  const f = fixture(t);
  for (const args of [['--provider', 'mirror'], ['--session', '../bad'], ['--session', '-'.repeat(36)], ['--session'], ['--provider'], ['--unknown']]) {
    const r = run(f, 'transcript', args);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /usage: orbit chain transcript/);
    assert.equal(r.stdout, '');
  }
});
