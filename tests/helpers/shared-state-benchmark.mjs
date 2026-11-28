// Local, resource-gated experiment; deliberately excluded from CI timing assertions.
// orbit load run --priority side -- node tests/helpers/shared-state-benchmark.mjs
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, realpathSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { writeBacklogFixture } from './latency-backlog-fixture.mjs';
import { hermeticEnv } from './hermetic-env.mjs';
import { BacklogIndex, repositoryIdentity, worktreeRecords, git } from '../../lib/backlog-index.mjs';
const mode = ['baseline', 'index'].includes(process.argv[2]) ? process.argv[2] : null, root = process.argv[3];
const latencyOnly = process.argv[2] === '--latency';
if (mode) {
  const main = join(root, 'main'), common = await repositoryIdentity(main);
  const worktrees = worktreeRecords(await git(common, ['worktree', 'list', '--porcelain', '-z']));
  if (mode === 'baseline') {
    let starts = 0;
    for (const [path, args] of [...[['list', '--json'], ['list', '--actionable', '--json'], ['blockers', '--json'], ['unblockers', '--json']].map(args => [main, args]),
      ...worktrees.filter(w => w.path !== main).map(w => [w.path, ['list', '--json']])]) {
      const r = spawnSync(join(path, 'scripts/backlog.sh'), args, { cwd: path, stdio: 'ignore' });
      if (r.status !== 0) throw new Error('baseline query failed'); starts++;
    }
    console.log(JSON.stringify({ cycles: 1, backlogCLIProcesses: starts }));
  } else {
    const db = new DatabaseSync(join(root, 'index.sqlite')), index = new BacklogIndex(db);
    const desc = { common, main, base: 'refs/remotes/origin/main', config: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' } };
    const cycles = 10;
    for (let i = 0; i < cycles; i++) await index.reconcile(desc);
    console.log(JSON.stringify({ cycles, backlogCLIProcesses: 0, ...index.stats })); db.close();
  }
} else {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-shared-benchmark-')));
  try {
    const main = join(temp, 'main'), home = join(temp, 'home'); mkdirSync(main); mkdirSync(home);
    const env = hermeticEnv({ HOME: home, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' });
    writeBacklogFixture(main, { env });
    for (let i = 0; i < 34; i++) {
      const r = spawnSync('git', ['-C', main, 'worktree', 'add', '--detach', '-q', join(temp, `wt-${i}`)], { env });
      if (r.status !== 0) throw new Error('fixture worktree failed');
    }
    const db = new DatabaseSync(join(temp, 'index.sqlite'));
    await new BacklogIndex(db).reconcile({ common: await repositoryIdentity(main), main, base: 'refs/remotes/origin/main', config: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' } }); db.close();
    if (latencyOnly) {
      const file = join(temp, 'wt-5/backlog/t-fix000000001.md'), original = readFileSync(file, 'utf8');
      const child = spawn(process.execPath, [new URL('../../ops/backlog_state.mjs', import.meta.url).pathname, 'watch', '--json', '--repo', main], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let owner, started, buffer = '', iteration = 0, error = '', timer;
      const lags = [], exited = new Promise(resolve => child.once('exit', resolve));
      try {
        await new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new Error('observer latency experiment timed out')), 60000);
          child.on('error', reject); child.stderr.on('data', bytes => error += bytes);
          child.on('exit', code => { if (code) reject(new Error(error)); });
          child.stdout.on('data', bytes => {
            buffer += bytes;
            while (buffer.includes('\n')) {
              const end = buffer.indexOf('\n'), value = JSON.parse(buffer.slice(0, end)); buffer = buffer.slice(end + 1); owner = value.owner;
              if (iteration && !value.observations.some(o => o.worktree === join(temp, 'wt-5') && o.row.title.startsWith(`Edit ${iteration}:`))) continue;
              if (iteration) lags.push(performance.now() - started);
              if (iteration === 10) { clearTimeout(timer); resolve(); return; }
              iteration++; started = performance.now(); writeFileSync(file, original.replace('Fixture task 1:', `Edit ${iteration}:`));
            }
          });
        });
        const sorted = [...lags].sort((a, b) => a - b);
        console.log(JSON.stringify({ fixture: { worktrees: 35, openPerWorktree: 50, archivedPerWorktree: 500 }, edits: lags.length, lagMs: lags,
          p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1] }, null, 2));
      } finally {
        clearTimeout(timer); child.kill('SIGTERM'); await exited;
        if (owner) { try { process.kill(owner.pid, 'SIGTERM'); } catch {} }
      }
    } else {
    const result = {};
    for (const action of ['baseline', 'index']) {
      // RUSAGE_CHILDREN includes waited descendants, including Git and each baseline CLI.
      const python = 'import json,resource,subprocess,sys,time\ns=time.monotonic()\np=subprocess.run(sys.argv[1:],capture_output=True,text=True)\nif p.returncode: raise RuntimeError(p.stderr)\nr=resource.getrusage(resource.RUSAGE_CHILDREN)\nd=json.loads(p.stdout);d.update(cpuSeconds=r.ru_utime+r.ru_stime,wallSeconds=time.monotonic()-s);print(json.dumps(d))';
      const r = spawnSync('python3', ['-c', python, process.execPath, import.meta.filename, action, temp], { env, encoding: 'utf8', timeout: 120000 });
      if (r.status !== 0) throw new Error(r.stderr || r.error?.message); result[action] = JSON.parse(r.stdout);
    }
    const baselineCPU = result.baseline.cpuSeconds, indexedCPU = result.index.cpuSeconds / result.index.cycles;
    console.log(JSON.stringify({ fixture: { worktrees: 35, openPerWorktree: 50, archivedPerWorktree: 500 }, ...result,
      cpuReductionPct: 100 * (1 - indexedCPU / baselineCPU), idleCorePctAt30Seconds: 100 * indexedCPU / 30 }, null, 2));
    }
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
