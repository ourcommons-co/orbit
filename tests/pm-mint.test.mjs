import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import {
  MAX_CONCURRENT_MINTS,
  appendPmNotice,
  consumePmNotices,
  formatPmNotices,
  mintsRoot,
  pruneMintReceipts,
  runMonitor,
  startMintJob,
  validateMintPlan,
} from '../ops/pm_mint.mjs';
import { readMintJobs } from '../lib/pm-snapshot.mjs';

function makeMintRepo(t) {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-mint-'));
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

  // Old landed receipt prunes after 14d; failed receipt is kept
  const oldIso = new Date(Date.now() - 20 * 86_400_000).toISOString();
  seed('job-old-landed', 'old-landed', 'landed', oldIso);
  seed('job-old-failed', 'old-failed', 'failed', oldIso);
  const { pruned } = pruneMintReceipts(main, { env });
  assert.equal(pruned, 1);
  assert.equal(existsSync(join(root, 'job-old-landed')), false);
  assert.equal(existsSync(join(root, 'job-old-failed')), true);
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

  const finished = await runMonitor(join(job.dir, 'job.json'));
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
