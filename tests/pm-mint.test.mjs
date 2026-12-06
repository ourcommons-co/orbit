import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import TOML from '@iarna/toml';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import {
  MAX_CONCURRENT_MINTS,
  appendPmNotice,
  buildSingleMintPrompt,
  consumePmNotices,
  formatPmNotices,
  mintsRoot,
  pruneMintReceipts,
  startMintJob,
  validateMintPlan,
  workerInvocation,
} from '../ops/pm_mint.mjs';
import { readMintJobs } from '../lib/pm-snapshot.mjs';
import { extractHeadingDigests, normalizedBodyDigest } from '../lib/socrates-incorporation.mjs';
import { pmMintsStateSummary } from '../ops/systems_state.mjs';
import { judgePm } from '../plugin/lib/pm-guard.mjs';

// Production runs the monitor in a detached child with startMintJob's env.
// Use the same process boundary so its process.env is the fixture's, too.
function runFixtureMonitor(job, env) {
  const file = join(job.dir, 'job.json');
  const result = spawnExited(process.execPath, [
    fileURLToPath(new URL('../ops/pm_mint.mjs', import.meta.url)), '--monitor', file,
  ], { cwd: job.main, env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr + readFileSync(file, 'utf8') + readFileSync(job.logFile, 'utf8'));
  return JSON.parse(readFileSync(file, 'utf8'));
}

function makeMintRepo(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-pm-mint-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const origin = join(base, 'origin.git');
  const main = join(base, 'repo');
  const wt = join(base, 'wt');
  const ideas = join(base, 'ideas');
  mkdirSync(main, { recursive: true });
  mkdirSync(wt, { recursive: true });
  mkdirSync(ideas, { recursive: true });

  assert.equal(spawnExited('git', ['init', '--bare', '-b', 'main', origin], { encoding: 'utf8' }).status, 0); hermeticGit(origin);
  assert.equal(spawnExited('git', ['init', '-b', 'main', main], { encoding: 'utf8' }).status, 0); hermeticGit(main);
  assert.equal(spawnExited('git', ['-C', main, 'remote', 'add', 'origin', origin], { encoding: 'utf8' }).status, 0);

  mkdirSync(join(main, '.orbit'), { recursive: true });
  mkdirSync(join(main, 'backlog'), { recursive: true });
  mkdirSync(join(main, 'scripts'), { recursive: true });
  writeFileSync(join(main, 'scripts', 'backlog.sh'), '#!/bin/sh\nexec node "$ORBIT_OPS/backlog_cli.mjs" "$@"\n', { mode: 0o755 });
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify({
    orbit: 1,
    name: 'mint-fixture',
    branches: { base: 'main', protected: ['main'] },
    paths: { worktrees: wt, ideas },
    backlog: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' },
  }, null, 2));
  writeFileSync(join(main, 'README.md'), '# Mint fixture\n');
  assert.equal(spawnExited('git', ['-C', main, 'add', '.'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'init'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, 'push', '-u', 'origin', 'main'], { encoding: 'utf8' }).status, 0);

  return { base, main, wt, ideas };
}

test('validateMintPlan rejects cycles and duplicate keys and accepts valid DAGs', () => {
  assert.throws(() => validateMintPlan({ tasks: [] }), /non-empty/);
  assert.throws(() => validateMintPlan({
    tasks: [
      { key: 'a', title: 'Task A', depends_on: ['b'] },
      { key: 'b', title: 'Task B', depends_on: ['a'] },
    ],
  }), /cycle detected/);
  assert.throws(() => validateMintPlan({
    tasks: [{ key: 'a', title: 'One' }, { key: 'a', title: 'Two' }],
  }), /duplicate task key/);

  const ok = validateMintPlan({
    initiative: { title: 'My umbrella', summary: 'Ship feature' },
    tasks: [
      { key: 'a', title: 'Step A', type: 'NF', kind: 'docs', points: 1, depends_on: [] },
      { key: 'b', title: 'Step B', type: 'EN', kind: 'docs', points: 2, depends_on: ['a'] },
    ],
  });
  assert.equal(ok.initiative.title, 'My umbrella');
  assert.equal(ok.tasks.length, 2);
});

test('pm-mint enforces duplicate-slug and max-concurrency caps and prunes old receipts', (t) => {
  const { main } = makeMintRepo(t);
  const env = hermeticEnv({ ORBIT_STATE_DIR: join(main, '.orbit') });

  // Seed live running jobs with current PID so liveness check treats them as running
  const root = mintsRoot(main, env);
  mkdirSync(root, { recursive: true });
  const seed = (id, slug, status, endedAt = null) => {
    const dir = join(root, id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'job.json'), JSON.stringify({
      id, title: slug, slug, status, pid: process.pid, startedAt: new Date().toISOString(), endedAt,
    }));
  };
  seed('job-1', 'alpha-task', 'running');
  assert.throws(() => startMintJob({ cwd: main, title: 'Alpha Task', env, spawnMonitor: false }), /already running/);

  seed('job-2', 'beta-task', 'running');
  seed('job-3', 'gamma-task', 'running');
  assert.equal(readMintJobs(main, { env }).running.length, MAX_CONCURRENT_MINTS);
  assert.throws(() => startMintJob({ cwd: main, title: 'Delta Task', env, spawnMonitor: false }), /already running \(cap 3\)/);

  // Old landed and failed receipts prune after 14d (BF-MX5UB2ZXDR6G: a failure past the TTL is no longer news);
  // a recent failure is kept.
  const oldIso = new Date(Date.now() - 20 * 86_400_000).toISOString();
  seed('job-old-landed', 'old-landed', 'landed', oldIso);
  seed('job-old-failed', 'old-failed', 'failed', oldIso);
  seed('job-new-failed', 'new-failed', 'failed', new Date().toISOString());
  const { pruned } = pruneMintReceipts(main, { env });
  assert.equal(pruned, 2);
  assert.equal(existsSync(join(root, 'job-old-landed')), false);
  assert.equal(existsSync(join(root, 'job-old-failed')), false);
  assert.equal(existsSync(join(root, 'job-new-failed')), true);
});

test('pm-mint batch --plan --dry-run wires initiative + child depends_on, lints, cleans up worktree, and writes notice', async (t) => {
  const { main, wt } = makeMintRepo(t);
  const env = hermeticEnv({ ORBIT_STATE_DIR: join(main, '.orbit') });
  const job = startMintJob({
    cwd: main,
    dryRun: true,
    plan: {
      initiative: { title: 'Docs refresh umbrella', summary: 'Refresh guides' },
      tasks: [
        { key: 'a', title: 'Update quickstart doc', type: 'DO', kind: 'docs', points: 1, summary: 'Clarify quickstart.' },
        { key: 'b', title: 'Update reference doc', type: 'DO', kind: 'docs', points: 2, summary: 'Link quickstart.', depends_on: ['a'] },
      ],
    },
    env,
    spawnMonitor: false,
  });

  const finished = runFixtureMonitor(job, env);
  assert.equal(finished.status, 'dry-run', finished.error || '');
  assert.equal(finished.taskIds.length, 3);
  assert.match(finished.taskIds[0], /^EN-/);
  assert.match(finished.taskIds[1], /^DO-/);
  assert.match(finished.taskIds[2], /^DO-/);

  // Disposable worktree must be removed immediately
  const wtList = spawnExited('git', ['-C', main, 'worktree', 'list'], { encoding: 'utf8' }).stdout;
  assert.ok(!wtList.includes(wt), `expected disposable mint worktree removed, got:\n${wtList}`);

  // Turn-boundary notice is delivered once per session and deduplicated afterwards
  const first = consumePmNotices(main, { session: 'sess-1', env });
  assert.equal(first.length, 1);
  assert.match(formatPmNotices(first), /Background mint .* finished \(dry-run\)/);
  assert.deepEqual(consumePmNotices(main, { session: 'sess-1', env }), []);
  // A different session still gets unread notices
  assert.equal(consumePmNotices(main, { session: 'sess-2', env }).length, 1);
});

test('appendPmNotice formats failed jobs clearly', (t) => {
  const { main } = makeMintRepo(t);
  const env = hermeticEnv({ ORBIT_STATE_DIR: join(main, '.orbit') });
  appendPmNotice(main, { jobId: 'pm-mint-fail1', status: 'failed', title: 'Broken task', error: 'lint failed' }, { env });
  const unread = consumePmNotices(main, { session: 's1', env });
  assert.match(formatPmNotices(unread), /pm-mint-fail1.*failed: lint failed/);
  assert.equal(existsSync(join(mintsRoot(main, env), 'notices.jsonl')), true);
  assert.ok(readFileSync(join(mintsRoot(main, env), 'notices.jsonl'), 'utf8').includes('Broken task'));
});

test('pm-mint batch --plan supports spec + acceptance_criteria (under requireSpec) and existing initiative.members', async (t) => {
  const { main } = makeMintRepo(t);
  // Enable specBlock: starter + requireSpec: true as Orbit itself configures, and seed two existing tasks
  const cfgPath = join(main, '.orbit', 'config.json');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  cfg.backlog.specBlock = 'starter';
  cfg.backlog.requireSpec = true;
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const seedTask = (id, title) => writeFileSync(join(main, 'backlog', `${id.toLowerCase()}.md`),
    `---\nid: ${id}\ntitle: ${title}\nstatus: TODO\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\nblocked_reason: null\ncreated: 2026-11-30\n---\n\nSeeded existing task.\n`);
  seedTask('T-EXISTING1234', 'Existing task one');
  seedTask('BF-EXISTING5678', 'Existing task two');
  assert.equal(spawnExited('git', ['-C', main, 'add', '.orbit/config.json', 'backlog/'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'requireSpec'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, 'push', 'origin', 'main'], { encoding: 'utf8' }).status, 0);

  const env = hermeticEnv({ ORBIT_STATE_DIR: join(main, '.orbit') });
  // 1. New feature task with full spec + real acceptance_criteria passes lint & readiness under requireSpec: true
  const job1 = startMintJob({
    cwd: main,
    dryRun: true,
    plan: {
      initiative: { title: 'Feature drain', summary: 'Ship feature', members: ['T-EXISTING1234'] },
      tasks: [{
        key: 'feat',
        title: 'Add typed feature',
        type: 'NF',
        kind: 'feature',
        points: 2,
        summary: 'Implements feature cleanly.',
        spec: {
          outputs: [{ kind: 'path', ref: 'ops/feat.mjs', ac: ['AC1', 'AC2'] }],
          effects: { writes: ['ops/feat.mjs', 'tests/feat.test.mjs'], changes: ['cli-surface'] },
          capabilities: { required: ['node-tests'], tier_hint: 'standard' },
          consequence: 'low',
          complexity: 'small',
        },
        acceptance_criteria: [
          { id: 'AC1', covers: 'behaviour-test', text: 'Feature behaves as specified', check: { command: 'node --test tests/feat.test.mjs', expected_exit: 0 } },
          { id: 'AC2', covers: 'docs-updated', text: 'Docs describe the feature', check: { command: 'node --test tests/operator-docs.test.mjs', expected_exit: 0 } },
          { id: 'AC3', covers: 'suite-green', text: 'Affected tests stay green', check: { command: 'node --test tests/feat.test.mjs', expected_exit: 0 } },
        ],
      }],
    },
    env,
    spawnMonitor: false,
  });
  const fin1 = runFixtureMonitor(job1, env);
  assert.equal(fin1.status, 'dry-run', fin1.error || '');
  assert.equal(fin1.taskIds.length, 2);

  // 2. Initiative wrapping ONLY existing backlog tasks (tasks: []) validates and lints cleanly
  const job2 = startMintJob({
    cwd: main,
    dryRun: true,
    plan: {
      initiative: { title: 'Existing tasks drain', summary: 'Group existing backlog work', members: ['T-EXISTING1234', 'BF-EXISTING5678'] },
      tasks: [],
    },
    env,
    spawnMonitor: false,
  });
  const fin2 = runFixtureMonitor(job2, env);
  assert.equal(fin2.status, 'dry-run', fin2.error || '');
  assert.equal(fin2.taskIds.length, 1);
  assert.match(fin2.taskIds[0], /^EN-/);
});

function singleMintWorkerFixture(t, { writeDraft = true, provider = 'codex', holdRelease } = {}) {
  const { base, main, ideas } = makeMintRepo(t);
  const bin = join(base, 'bin');
  mkdirSync(bin);
  const env = hermeticEnv({
    ORBIT_STATE_DIR: join(main, '.orbit'),
    ORBIT_SESSION_ROLE: 'pm',
    ORBIT_PM_IDEAS: ideas,
    AGY_CLI_DISABLE_AUTO_UPDATE: holdRelease,
  });
  env.PATH = `${bin}:${env.PATH}`;
  const job = startMintJob({ cwd: main, title: 'Guarded mint', provider, dryRun: true, env, spawnMonitor: false });
  const guardUrl = new URL('../plugin/lib/pm-guard.mjs', import.meta.url).href;
  const evidence = join(job.dir, 'worker-env.json');
  const draft = `---
id: MINT-ID
title: Guarded mint
type: BF
kind: bugfix
status: TODO
owner: agent
stream: implement
points: 1
depends_on: []
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Regression passes
    check: { command: node --test tests/regression.test.mjs, expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: The whole suite passes
    check: { command: npm test, expected_exit: 0 }
---
Regression fixture.
`;
  writeFileSync(join(bin, provider === 'antigravity' ? 'agy' : provider), `#!${process.execPath}
const { writeFileSync } = await import('node:fs');
const { judgePm } = await import(${JSON.stringify(guardUrl)});
const target = ${JSON.stringify(job.draftFile)};
const denial = judgePm({ tool: 'Write', targets: [target] });
writeFileSync(${JSON.stringify(evidence)}, JSON.stringify({ hasRole: Object.hasOwn(process.env, 'ORBIT_SESSION_ROLE'), denial, stateDir: process.env.ORBIT_STATE_DIR, holdRelease: process.env.AGY_CLI_DISABLE_AUTO_UPDATE ?? null }));
if (denial) { console.error(denial); process.exit(1); }
if (${writeDraft}) writeFileSync(target, ${JSON.stringify(draft)});
`, { mode: 0o755 });
  return { main, env, job, evidence };
}

test('single-task pm mint gives the draft worker the complete skill without discovery frontmatter', () => {
  const prompt = buildSingleMintPrompt({
    main: '/fixture/repo', draftFile: '/fixture/job/draft.md', title: 'Guarded mint',
    type: 'EN', kind: 'feature', note: 'idea.md', brief: 'Use the existing command.',
  });
  const skill = readFileSync(new URL('../plugin/skills/orbit-mint/SKILL.md', import.meta.url), 'utf8');
  const frontEnd = skill.indexOf('\n---\n') + '\n---\n'.length;
  assert.ok(prompt.includes(skill.slice(frontEnd).trim()));
  assert.ok(!prompt.includes(skill.slice(0, frontEnd).trim()));
  assert.ok(prompt.includes('id: MINT-ID'));
  assert.ok(prompt.includes('The host lands /fixture/job/draft.md'));
});

test('single-task pm mint confines the mint worker at launch', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-mint-policy-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'repo');
  const jobDir = join(root, "job's [draft]");
  mkdirSync(main);
  mkdirSync(jobDir);
  const launch = provider => workerInvocation({ provider, main, jobDir, prompt: 'draft a task' });
  const option = (args, name) => {
    assert.ok(args.includes(name), `missing ${name}`);
    return args[args.indexOf(name) + 1];
  };

  await t.test('Claude permits the draft and its Write hook refuses repository writes', () => {
    const { command, args, cwd } = launch('claude');
    assert.equal(command, 'claude');
    assert.equal(cwd, jobDir);
    assert.equal(option(args, '--permission-mode'), 'dontAsk');
    assert.deepEqual(option(args, '--tools').split(',').sort(), ['Glob', 'Grep', 'Read', 'Write']);
    assert.ok(args.includes('--strict-mcp-config'));
    const settings = JSON.parse(option(args, '--settings'));
    assert.deepEqual(settings.permissions.allow, ['Read(//**)', 'Edit(./draft.md)']);
    assert.equal(settings.permissions.blockWritesOutsideWorkingDirectories, true);
    const [rule] = settings.hooks.PreToolUse;
    assert.equal(rule.matcher, 'Write');
    for (const [target, status] of [[join(jobDir, 'draft.md'), 0], [join(main, 'README.md'), 2]]) {
      const result = spawnExited('sh', ['-c', rule.hooks[0].command], { cwd, env: hermeticEnv(),
        input: JSON.stringify({ cwd, tool_name: 'Write', tool_input: { file_path: target } }), encoding: 'utf8' });
      assert.equal(result.status, status, result.stderr);
    }
  });

  await t.test('Codex can read the repository and its only write grant is the job directory', () => {
    const { command, args, cwd } = launch('codex');
    assert.equal(command, 'codex');
    assert.equal(cwd, jobDir);
    assert.equal(option(args, '-C'), jobDir);
    assert.ok(args.includes('--skip-git-repo-check'));
    const config = TOML.parse(args.filter((_, i) => args[i - 1] === '-c').join('\n'));
    assert.equal(config.approval_policy, 'never');
    const profile = config.permissions[config.default_permissions];
    assert.equal(profile.extends, ':read-only');
    assert.deepEqual(profile.filesystem, { ':project_roots': 'write' });
    assert.deepEqual(config.mcp_servers, {});
    assert.equal(config.agents.enabled, false);
    assert.ok(args.includes('--ignore-rules') && args.includes('--ignore-user-config'));
    assert.ok(!args.includes('--add-dir') && !args.includes('--dangerously-bypass-approvals-and-sandbox'));
  });

  await t.test('confined providers refuse to start without a job directory', () => {
    for (const provider of ['claude', 'codex']) {
      assert.throws(() => workerInvocation({ provider, main, prompt: 'draft a task' }), /absolute job directory/);
    }
  });

  await t.test('Antigravity is unconfined', () => {
    const { command, args } = launch('antigravity');
    assert.equal(command, 'agy');
    assert.ok(args.includes('--dangerously-skip-permissions'));
  });
});

test('single-task pm mint worker strips ORBIT_SESSION_ROLE', (t) => {
  const { main, env, job, evidence } = singleMintWorkerFixture(t);
  const event = { tool: 'Write', targets: [job.draftFile], cwd: main };
  assert.match(judgePm(event, { env }), /outside the ideas folder/);
  const finished = runFixtureMonitor(job, env);
  const child = JSON.parse(readFileSync(evidence, 'utf8'));
  assert.equal(child.hasRole, false);
  assert.equal(child.denial, null);
  assert.equal(child.stateDir, env.ORBIT_STATE_DIR);
  assert.equal(existsSync(job.draftFile), true);
  assert.equal(finished.status, 'dry-run', finished.error || '');
  assert.equal(env.ORBIT_SESSION_ROLE, 'pm');
  assert.match(judgePm(event, { env }), /outside the ideas folder/);
});

test('single-task pm mint reports a worker that omits draft.md', (t) => {
  const { env, job, evidence } = singleMintWorkerFixture(t, { writeDraft: false });
  const result = spawnExited(process.execPath, [
    fileURLToPath(new URL('../ops/pm_mint.mjs', import.meta.url)), '--monitor', join(job.dir, 'job.json'),
  ], { cwd: job.main, env, encoding: 'utf8' });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(JSON.parse(readFileSync(evidence, 'utf8')).hasRole, false);
  const finished = JSON.parse(readFileSync(join(job.dir, 'job.json'), 'utf8'));
  assert.equal(finished.status, 'failed');
  assert.equal(finished.error, 'mint worker exited without writing draft.md');
  assert.equal(existsSync(job.draftFile), false);
});

// ── BF-MX5UB2ZXDR6G: stale and dry-run mint failures, --prune and --clear-failed, a one-task plan's title ──

function seedMints(t) {
  const main = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-pm-mints-')));
  t.after(() => rmSync(main, { recursive: true, force: true }));
  const env = hermeticEnv({ ORBIT_STATE_DIR: join(main, '.orbit') });
  const root = mintsRoot(main, env);
  const at = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  const seed = (id, slug, status, startedMinutesAgo, extra = {}) => {
    mkdirSync(join(root, id), { recursive: true });
    writeFileSync(join(root, id, 'job.json'), JSON.stringify({ id, title: slug, slug, status, pid: process.pid,
      startedAt: at(startedMinutesAgo), endedAt: at(startedMinutesAgo - 1), ...extra }));
  };
  seed('dry', 'probe', 'failed', 50, { dryRun: true });              // a validation probe
  seed('old-fail', 'alpha', 'failed', 40);                           // retried and landed since
  seed('alpha-ok', 'alpha', 'landed', 30);
  seed('beta-ok', 'beta', 'pr-open', 30);                            // landed before it failed: still news
  seed('beta-fail', 'beta', 'failed', 20);
  seed('gamma', 'gamma', 'crashed', 10);
  seed('live', 'delta', 'running', 5);
  return { main, env, root };
}

test('R4: pm mint failures on HOME and pm status leave out dry-run probes and failures a later mint superseded', (t) => {
  const { main, env } = seedMints(t);
  const summary = pmMintsStateSummary(main, { env, probe: () => 'node pm_mint.mjs --monitor' });
  assert.deepEqual(summary.failed.map((j) => j.id), ['gamma', 'beta-fail']);
  assert.deepEqual(summary.running.map((j) => j.id), ['live']);
  assert.deepEqual(readMintJobs(main, { env }).failed.map((j) => j.id), ['gamma', 'beta-fail'], 'orbit pm status agrees');
});

test('R4: orbit pm mints --prune removes dry-run and superseded failures; --clear-failed removes every failed receipt', (t) => {
  const { main, env, root } = seedMints(t);
  assert.equal(pruneMintReceipts(main, { env }).pruned, 2);
  for (const id of ['dry', 'old-fail']) assert.equal(existsSync(join(root, id)), false, id);
  for (const id of ['alpha-ok', 'beta-ok', 'beta-fail', 'gamma', 'live']) assert.equal(existsSync(join(root, id)), true, id);
  assert.equal(pruneMintReceipts(main, { env, clearFailed: true }).pruned, 2);
  for (const id of ['beta-fail', 'gamma']) assert.equal(existsSync(join(root, id)), false, id);
  for (const id of ['alpha-ok', 'beta-ok', 'live']) assert.equal(existsSync(join(root, id)), true, `${id}: never a running or landed receipt`);
  // A corrupt receipt is skipped, not fatal.
  mkdirSync(join(root, 'corrupt'), { recursive: true });
  writeFileSync(join(root, 'corrupt', 'job.json'), '{');
  assert.equal(pruneMintReceipts(main, { env, clearFailed: true }).pruned, 0);
  assert.equal(existsSync(join(root, 'corrupt')), true);
});

test('R4: orbit pm mints --clear-failed is a CLI flag', (t) => {
  const { main, env, root } = seedMints(t);
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'main', main], { encoding: 'utf8' }).status, 0); hermeticGit(main);
  const r = spawnExited(process.execPath, [fileURLToPath(new URL('../ops/pm_mint.mjs', import.meta.url)), '--clear-failed', '--json'],
    { cwd: main, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).pruned, 4);
  assert.deepEqual(JSON.parse(r.stdout).failed, []);
  assert.equal(existsSync(join(root, 'live')), true);
});

test('R4: a one-task --plan with no initiative takes its task\'s title, not batch-1-tasks', (t) => {
  const { main } = makeMintRepo(t);
  const env = hermeticEnv({ ORBIT_STATE_DIR: join(main, '.orbit') });
  const job = startMintJob({ cwd: main, dryRun: true, env, spawnMonitor: false,
    plan: { tasks: [{ key: 'a', title: 'Clarify the quickstart', type: 'DO', kind: 'docs', points: 1, summary: 'Clarify.' }] } });
  assert.equal(job.title, 'Clarify the quickstart');
  assert.equal(job.slug, 'clarify-the-quickstart');
  const two = startMintJob({ cwd: main, dryRun: true, env, spawnMonitor: false,
    plan: { tasks: [{ key: 'a', title: 'One', points: 1, summary: 'x' }, { key: 'b', title: 'Two', points: 1, summary: 'y' }] } });
  assert.equal(two.title, 'batch-2-tasks', 'several tasks without an initiative keep the batch title');
});

test('R1: the Antigravity mint worker holds the checked agy release', async (t) => {
  for (const [provider, holdRelease, expected] of [
    ['antigravity', undefined, 'true'],
    ['antigravity', '', 'true'],
    ['antigravity', 'false', 'false'],
    ['claude', undefined, null],
    ['codex', undefined, null],
  ]) {
    await t.test(provider + ': ' + JSON.stringify(holdRelease), (t) => {
      const { env, job, evidence } = singleMintWorkerFixture(t, { provider, holdRelease });
      const finished = runFixtureMonitor(job, env);
      assert.equal(finished.status, 'dry-run', finished.error || '');
      assert.equal(JSON.parse(readFileSync(evidence, 'utf8')).holdRelease, expected);
      assert.equal(env.AGY_CLI_DISABLE_AUTO_UPDATE, holdRelease, 'parent environment stays intact');
    });
  }
});

// ── EN-MXAA9ZWKRYRM: socrates.specPanelGate enforcement in ops/pm_mint.mjs ──

function writePmPanelNote(ideas, name, { threeSeats = true, whitespaceOnly = false } = {}) {
  mkdirSync(ideas, { recursive: true });
  const v1 = '# Wave Plan\n\n## Architecture\nSerial queue.\n';
  const digests = extractHeadingDigests(v1);
  const bodySha = normalizedBodyDigest(v1);
  const table = [
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    '| codex | ran |  | gpt-6.2-astra | codex exec, read-only, one turn, astra-62-high | plan.socrates-codex.md |',
    '| claude | ran |  | claude-fable-5-1[1m] | claude -p, read-only, one turn, fable-high | plan.socrates-claude.md |',
    threeSeats
      ? '| antigravity | ran |  | gemini-4-carbon-high | /usr/bin/sandbox-exec, scratch checkout, high effort, carbon-sub-high | plan.socrates-antigravity.md |'
      : '| antigravity | unavailable | non-darwin: Carbon needs macOS sandbox-exec | gemini-4-carbon-high | not run | plan.socrates-antigravity.md |',
  ].join('\n');
  const notePath = join(ideas, `${name}.md`);
  const recordPath = join(ideas, `${name}.socrates-panel.md`);
  writeFileSync(recordPath, [
    '# Socrates panel',
    '',
    `Document: ${notePath}`,
    `Normalized body SHA-256: ${bodySha}`,
    '',
    table,
    '',
    '### Pre-review section digests',
    '',
    '| Heading | SHA-256 |',
    '| --- | --- |',
    ...digests.map((d) => `| ${d.heading} | ${d.sha256} |`),
    '',
  ].join('\n'));
  const v2 = whitespaceOnly ? v1.replace('Serial queue.', 'Serial   queue.  \n') : v1.replace('Serial queue.', 'Parallel bounded queue.');
  writeFileSync(notePath, [
    v2,
    '## Adversarial review',
    '',
    table,
    '',
    '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| F1 | Accepted | ## Architecture | Switched to parallel queue | codex, claude | None | Serial queue stalls |',
    '',
    '**Synthesis:** Adopted parallel bounded queue after verifying code.',
    '',
  ].join('\n'));
  return { notePath, recordPath };
}

test('EN-MXAA9ZWKRYRM: validateMintPlan validates panelNote, allowDegraded, and skipPanel', () => {
  const ok = validateMintPlan({
    panelNote: '~/ideas/wave.md',
    allowDegraded: 'Carbon credits depleted',
    skipPanel: 'Operator override',
    tasks: [{ key: 'a', title: 'Task A', type: 'NF' }],
  });
  assert.equal(ok.panelNote, '~/ideas/wave.md');
  assert.equal(ok.allowDegraded, 'Carbon credits depleted');
  assert.equal(ok.skipPanel, 'Operator override');

  assert.throws(() => validateMintPlan({ panelNote: '   ', tasks: [{ key: 'a', title: 'A' }] }), /panelNote must be a non-empty/);
  assert.throws(() => validateMintPlan({ allowDegraded: 42, tasks: [{ key: 'a', title: 'A' }] }), /allowDegraded must be a non-empty/);
  assert.throws(() => validateMintPlan({ skipPanel: '', tasks: [{ key: 'a', title: 'A' }] }), /skipPanel must be a non-empty/);
});

test('EN-MXAA9ZWKRYRM: orbit pm mint enforces socrates.specPanelGate on --plan and single-task --note with --skip-panel provenance', (t) => {
  const { main, ideas } = makeMintRepo(t);
  const cfgPath = join(main, '.orbit', 'config.json');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  cfg.socrates = { specPanelGate: true };
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  assert.equal(spawnExited('git', ['-C', main, 'add', '.orbit/config.json'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'enable specPanelGate'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, 'push', 'origin', 'main'], { encoding: 'utf8' }).status, 0);

  const env = hermeticEnv({ ORBIT_STATE_DIR: join(main, '.orbit'), ORBIT_IDEAS: ideas });
  const verified3 = writePmPanelNote(ideas, 'verified-wave', { threeSeats: true });
  const twoSeat = writePmPanelNote(ideas, 'two-seat-wave', { threeSeats: false });
  const wsOnly = writePmPanelNote(ideas, 'ws-only-wave', { threeSeats: true, whitespaceOnly: true });

  // 1. Batch --plan with EN / multi-task wave / high-consequence BF refuses before creating any job directory.
  const wavePlan = {
    initiative: { title: 'Gated wave', summary: 'Ship wave' },
    tasks: [
      { key: 'a', title: 'Doc A', type: 'DO', kind: 'docs', points: 1, summary: 'A' },
      { key: 'b', title: 'Doc B', type: 'DO', kind: 'docs', points: 1, summary: 'B', depends_on: ['a'] },
    ],
  };
  assert.throws(() => startMintJob({ cwd: main, dryRun: true, plan: wavePlan, env, spawnMonitor: false }), /socrates\.specPanelGate requires/);
  assert.throws(
    () => startMintJob({ cwd: main, dryRun: true, plan: { ...wavePlan, panelNote: wsOnly.notePath }, env, spawnMonitor: false }),
    /normalized content digest is unchanged/,
  );
  // Platform-aware seat check: Darwin rejects 2-seat panel without allowDegraded, Linux accepts it.
  assert.throws(
    () => startMintJob({ cwd: main, dryRun: true, plan: { ...wavePlan, panelNote: twoSeat.notePath }, env, platform: 'darwin', spawnMonitor: false }),
    /antigravity must have run on gemini-4-carbon-high/,
  );
  const linuxJob = startMintJob({
    cwd: main,
    dryRun: true,
    plan: { ...wavePlan, initiative: { title: 'Linux gated wave', summary: 'Ship wave' }, panelNote: twoSeat.notePath },
    env,
    platform: 'linux',
    spawnMonitor: false,
  });
  assert.equal(linuxJob.panelGate.skipped, false);
  assert.deepEqual(linuxJob.panelGate.reviewersRan, ['codex', 'claude']);

  // Single high-consequence BF plan is gated too.
  assert.throws(() => startMintJob({
    cwd: main,
    dryRun: true,
    plan: { tasks: [{ key: 'h', title: 'High BF', type: 'BF', kind: 'bugfix', points: 1, spec: { consequence: 'high', effects: { writes: ['lib/a.mjs'] } } }] },
    env,
    spawnMonitor: false,
  }), /consequence: high/);

  // 2. Batch --plan with verified panelNote runs monitor cleanly and records panelGate provenance.
  const okBatch = startMintJob({
    cwd: main,
    dryRun: true,
    plan: { ...wavePlan, initiative: { title: 'Verified gated wave', summary: 'Ship wave' }, panelNote: verified3.notePath },
    env,
    spawnMonitor: false,
  });
  const finBatch = runFixtureMonitor(okBatch, env);
  assert.equal(finBatch.status, 'dry-run', finBatch.error || '');
  assert.equal(finBatch.panelGate.skipped, false);
  assert.deepEqual(finBatch.panelGate.reviewersRan, ['codex', 'claude', 'antigravity']);

  // 3. Batch --plan with explicit --skip-panel records skip provenance; blank --skip-panel refuses.
  assert.throws(() => startMintJob({ cwd: main, dryRun: true, plan: wavePlan, skipPanel: '  ', env, spawnMonitor: false }), /--skip-panel requires a non-empty reason/);
  const skipBatch = startMintJob({
    cwd: main,
    dryRun: true,
    plan: { tasks: [{ key: 's', title: 'Emergency NF', type: 'NF', kind: 'docs', points: 1, summary: 'Urgent.' }] },
    skipPanel: 'Operator approved hotfix',
    env,
    spawnMonitor: false,
  });
  assert.equal(skipBatch.panelGate.skipped, true);
  assert.equal(skipBatch.panelGate.skipReason, 'Operator approved hotfix');
  const finSkip = runFixtureMonitor(skipBatch, env);
  assert.equal(finSkip.status, 'dry-run', finSkip.error || '');
  assert.equal(finSkip.panelGate.skipReason, 'Operator approved hotfix');

  // 4. Single-task orbit pm mint --type NF refuses upfront without verified --note; --type BF starts without --note.
  assert.throws(() => startMintJob({ cwd: main, title: 'Gated NF single', type: 'NF', dryRun: true, env, spawnMonitor: false }), /socrates\.specPanelGate requires/);
  const okNfSingle = startMintJob({ cwd: main, title: 'Verified NF single', type: 'NF', note: verified3.notePath, dryRun: true, env, spawnMonitor: false });
  assert.equal(okNfSingle.panelGate.skipped, false);
  const okBfSingle = startMintJob({ cwd: main, title: 'Low BF single', type: 'BF', dryRun: true, env, spawnMonitor: false });
  assert.equal(okBfSingle.panelGate, null);
});
