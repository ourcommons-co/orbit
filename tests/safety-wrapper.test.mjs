import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { sanitizeWorkerEnv, validateWorkerTarget, guardProtectedPaths } from '../lib/safety-wrapper.mjs';
import { autoHarnesses, admitHarness, isExperimentalHarness, tierFor, selectRoute } from '../lib/router/simple-router.mjs';
import { sessionEnv } from '../ops/dispatch_headless.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

test('sanitizeWorkerEnv strips host secrets by default and honors allowlist / ORBIT_WORKER_ENV_ALLOW', () => {
  const input = {
    PATH: '/usr/bin',
    HOME: '/tmp/worker',
    ANTHROPIC_API_KEY: 'sk-ant-ok',
    AWS_SECRET_ACCESS_KEY: 'secret-aws',
    SUPABASE_SERVICE_ROLE_KEY: 'secret-sb',
    DATABASE_URL: 'postgres://secret',
    STRIPE_SECRET_KEY: 'sk_live_x',
    NPM_TOKEN: 'npm_secret',
    CUSTOM_SIGNING_KEY: 'sign_secret',
  };
  const { env, stripped } = sanitizeWorkerEnv(input);
  assert.equal(env.PATH, '/usr/bin');
  assert.equal(env.ANTHROPIC_API_KEY, 'sk-ant-ok');
  assert.equal(env.AWS_SECRET_ACCESS_KEY, undefined);
  assert.equal(env.SUPABASE_SERVICE_ROLE_KEY, undefined);
  assert.equal(env.DATABASE_URL, undefined);
  assert.equal(env.STRIPE_SECRET_KEY, undefined);
  assert.equal(env.NPM_TOKEN, undefined);
  assert.equal(env.CUSTOM_SIGNING_KEY, undefined);
  assert.equal(stripped.length, 6);

  const allow1 = sanitizeWorkerEnv(input, { allowlist: ['DATABASE_URL'] });
  assert.equal(allow1.env.DATABASE_URL, 'postgres://secret');
  const allow2 = sanitizeWorkerEnv({ ...input, ORBIT_WORKER_ENV_ALLOW: 'NPM_TOKEN, AWS_SECRET_ACCESS_KEY' });
  assert.equal(allow2.env.NPM_TOKEN, 'npm_secret');
  assert.equal(allow2.env.AWS_SECRET_ACCESS_KEY, 'secret-aws');

  const sess = sessionEnv(input, 'run-123');
  assert.equal(sess.ORBIT_DISPATCH_RUN, 'run-123');
  assert.equal(sess.SUPABASE_SERVICE_ROLE_KEY, undefined);
  assert.equal(sess.DATABASE_URL, undefined);
});

test('validateWorkerTarget refuses installed copy, main checkout, and missing dirs', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'orbit-safety-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const installed = join(tmp, 'installed');
  const main = join(tmp, 'main');
  const wt = join(tmp, 'wt-1');
  mkdirSync(installed); mkdirSync(main); mkdirSync(wt);

  assert.equal(validateWorkerTarget('', { main, installedRoot: installed }).code, 'invalid_target');
  assert.equal(validateWorkerTarget(join(tmp, 'nope'), { main, installedRoot: installed }).code, 'missing_target');
  assert.equal(validateWorkerTarget(installed, { main, installedRoot: installed }).code, 'installed_copy');
  assert.equal(validateWorkerTarget(main, { main, installedRoot: installed }).code, 'main_checkout');
  assert.equal(validateWorkerTarget(wt, { main, installedRoot: installed }).ok, true);
});

test('guardProtectedPaths blocks .githooks, .github/workflows, installed.mjs, and config unless allowed', () => {
  const res = guardProtectedPaths(['lib/foo.mjs', '.githooks/pre-commit', '.github/workflows/test.yml', 'plugin/lib/installed.mjs', '.orbit/config.json']);
  assert.equal(res.ok, false);
  assert.deepEqual(res.blocked, ['.githooks/pre-commit', '.github/workflows/test.yml', 'plugin/lib/installed.mjs', '.orbit/config.json']);

  const ok = guardProtectedPaths(['lib/foo.mjs', 'tests/foo.test.mjs']);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.blocked, []);

  const overridden = guardProtectedPaths(['.orbit/config.json'], { allowed: ['.orbit/config.json'] });
  assert.equal(overridden.ok, true);
});

test('pre-commit hook refuses protected-path commits from unattended workers unless explicitly allowed', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'orbit-precommit-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  assert.equal(spawnExited('git', ['init', '-q', repo]).status, 0); hermeticGit(repo);
  assert.equal(spawnExited('git', ['-C', repo, 'checkout', '-q', '-b', 'feat/worker-test']).status, 0);
  mkdirSync(join(repo, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(repo, '.github', 'workflows', 'ci.yml'), 'name: ci\n');
  assert.equal(spawnExited('git', ['-C', repo, 'add', '.github/workflows/ci.yml']).status, 0);

  const hook = resolve('.githooks/pre-commit');
  const blocked = spawnExited('sh', [hook], { cwd: repo, env: hermeticEnv({ ORBIT_DISPATCH_RUN: 'run-abc', HOME: repo }), encoding: 'utf8' });
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /unattended worker \(run-abc\) cannot commit protected paths/);

  const allowed = spawnExited('sh', [hook], { cwd: repo, env: hermeticEnv({ ORBIT_DISPATCH_RUN: 'run-abc', ORBIT_ALLOW_PROTECTED_PATHS: '1', HOME: repo }), encoding: 'utf8' });
  assert.equal(allowed.status, 0, allowed.stderr);

  const operator = spawnExited('sh', [hook], { cwd: repo, env: hermeticEnv({ ORBIT_DISPATCH_RUN: '', HOME: repo }), encoding: 'utf8' });
  assert.equal(operator.status, 0, operator.stderr);
});

test('pre-commit hook refuses every path in PROTECTED_WORKER_PATHS, .orbit/config.json included (BF-MXIY5Y0JW9E5)', (t) => {
  const hook = resolve('.githooks/pre-commit');
  for (const file of ['.orbit/config.json', '.githooks/pre-push', 'plugin/lib/installed.mjs']) {
    const repo = mkdtempSync(join(tmpdir(), 'orbit-precommit-'));
    t.after(() => rmSync(repo, { recursive: true, force: true }));
    assert.equal(spawnExited('git', ['init', '-q', repo]).status, 0); hermeticGit(repo);
    assert.equal(spawnExited('git', ['-C', repo, 'checkout', '-q', '-b', 'feat/worker-test']).status, 0);
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), '{}\n');
    assert.equal(spawnExited('git', ['-C', repo, 'add', file]).status, 0);
    const blocked = spawnExited('sh', [hook], { cwd: repo, env: hermeticEnv({ ORBIT_DISPATCH_RUN: 'run-abc', HOME: repo }), encoding: 'utf8' });
    assert.equal(blocked.status, 1, `${file} was not refused`);
    assert.ok(blocked.stderr.includes(file), blocked.stderr);
    const allowed = spawnExited('sh', [hook], { cwd: repo, env: hermeticEnv({ ORBIT_DISPATCH_RUN: 'run-abc', ORBIT_ALLOW_PROTECTED_PATHS: '1', HOME: repo }), encoding: 'utf8' });
    assert.equal(allowed.status, 0, allowed.stderr);
  }
});

test('simple-router enforces 2-harness default contract, 3-tier effort, and automatic quota failover', () => {
  assert.deepEqual(autoHarnesses({}), ['claude', 'codex']);
  assert.deepEqual(autoHarnesses({ ORBIT_EXPERIMENTAL_HARNESSES: '1' }), ['claude', 'codex', 'mirror', 'antigravity']);
  assert.equal(isExperimentalHarness('mirror'), true);
  assert.equal(isExperimentalHarness('antigravity'), true);
  assert.equal(isExperimentalHarness('claude'), false);
  assert.equal(admitHarness('mirror', { env: {} }).ok, false);
  assert.equal(admitHarness('mirror', { explicit: true, env: {} }).ok, true);
  assert.equal(admitHarness('antigravity', { env: { ORBIT_EXPERIMENTAL_HARNESSES: '1' } }).ok, true);

  assert.equal(tierFor({ consequence: 'high', complexity: 'small', points: 1 }), 'high');
  assert.equal(tierFor({ consequence: 'low', complexity: 'small', points: 1 }), 'low');
  assert.equal(tierFor({ consequence: 'low', complexity: 'medium', points: 3 }), 'medium');
  assert.equal(tierFor({ consequence: 'low', complexity: 'large', points: 2 }), 'high');

  const r1 = selectRoute({ consequence: 'low', complexity: 'small', preferredHarness: 'claude', quota: { claude: { remaining_fraction: 0.8 } } });
  assert.deepEqual(r1, { ok: true, harness: 'claude', tier: 'low', effort: 'low', failover: false, reason: 'preferred-available' });

  const r2 = selectRoute({ consequence: 'high', preferredHarness: 'claude', quota: { claude: { remaining_fraction: 0.05 }, codex: { remaining_fraction: 0.5 } } });
  assert.deepEqual(r2, { ok: true, harness: 'codex', tier: 'high', effort: 'high', failover: true, reason: 'failover-from-claude' });

  const r3 = selectRoute({ consequence: 'medium', preferredHarness: 'codex', quota: { claude: { exhausted: true }, codex: { blocked: true } } });
  assert.equal(r3.ok, false);
  assert.equal(r3.reason, 'both-harnesses-exhausted');
});
