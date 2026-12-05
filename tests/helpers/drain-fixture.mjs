// The drain tests' scratch project (tests/drain.test.mjs, drain-stop.test.mjs, drain-scope.test.mjs): the backlog
// fixture's project (a main checkout with a bare origin, Orbit's own backlog CLI behind bin/backlog, a temporary HOME
// and no inherited ORBIT_* or CHAIN_* variable), with an EN- initiative over the tasks a test names, a recorded drain
// grant, and a scratch PATH whose `orbit` and `gh` are the stubs under tests/fixtures/drain/. The loop under test
// (ops/drain.mjs) runs as a child process; the stubs stand in for the dispatch, the machine's load and GitHub, which
// are process boundaries, and write the run folder shape ops/dispatch_headless.mjs documents.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { create, setStatus } from '../../ops/backlog_cli.mjs';
import { project } from './backlog-fixture.mjs';
import { testOwner } from './test-owner.mjs';
import { spawnExited } from './child-status.mjs';
import { makeReady } from '../fixtures/drain/ready-task.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const STUBS = join(ROOT, 'tests', 'fixtures', 'drain');
export const DRAIN = join(ROOT, 'ops', 'drain.mjs');
const RECORDING = join(STUBS, 'drain-recording-spawn.mjs');
const PHASE_KILL = join(STUBS, 'drain-phase-kill.mjs');
export const GRANT = 'docs/DRAIN-GRANT.md';
const MINTED = Date.UTC(2026, 10, 1);

const lines = (file) => { try { return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };

/**
 * tasks: [{ key, deps?: [key], owner?, status?: 'BLOCKED' | 'DEFERRED', outside?: true, origin?, bare?: true }] in mint
 * order; a task is a member of the initiative unless `outside`, and has the kind and criteria the pre-launch protocol
 * asks for unless `bare`. grant: false leaves the project without a drain grant; missing adds
 * member ids that no task file has. Returns the project plus ids (key to task id), en (the initiative's id) and the
 * helpers the tests drive the loop with.
 */
export function drainProject(t, { tasks = [], grant = true, missing = [], workers = 2, autoClean = false, pm = null } = {}) {
  const p = project(t);
  // Most fixtures own dispatch monitors only; cleanup integration fixtures explicitly enable its detached worker.
  const configFile = join(p.main, '.orbit', 'config.json');
  writeFileSync(configFile, JSON.stringify({ ...JSON.parse(readFileSync(configFile, 'utf8')), worktrees: { autoClean }, ...(pm ? { pm } : {}) }));
  const bin = join(p.base, 'stub-bin');
  mkdirSync(bin);
  for (const [name, file] of [['orbit', 'orbit-stub.mjs'], ['gh', 'gh-stub.mjs']]) {
    writeFileSync(join(bin, name), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(STUBS, file))} "$@"\n`);
    chmodSync(join(bin, name), 0o755);
  }
  // State and task worktrees stay out of git status, as in an adopted project: the loop syncs a clean main checkout.
  writeFileSync(join(p.main, '.gitignore'), '.orbit/*\n.claude/worktrees/\n');
  if (grant) {
    const file = join(p.main, '.orbit', 'config.json');
    writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), drain: { grant: { file: GRANT, terms: { atMost: { workers } } } } }, null, 2)}\n`);
    mkdirSync(join(p.main, 'docs'), { recursive: true });
    writeFileSync(join(p.main, GRANT), `# Drain grant (fixture)\n\nUnattended drain launches on this backlog, at most ${workers} workers.\n`);
  }
  const ids = {};
  tasks.forEach((task, i) => {
    const { id, file } = create(p.b, { title: task.title ?? `Task ${task.key}`, owner: task.owner ?? 'agent', points: 1,
      dependsOn: (task.deps ?? []).map((k) => ids[k]), now: new Date(MINTED + i * 1000), ...(task.origin ? { origin: task.origin } : {}) });
    ids[task.key] = id;
    if (!task.bare) makeReady(join(p.main, file));
    if (task.status) setStatus(p.b, id, task.status, task.status === 'BLOCKED' ? 'waiting on a decision' : null);
  });
  const en = create(p.b, { title: 'Drain fixture initiative', type: 'EN', now: new Date(MINTED + 3_600_000),
    dependsOn: [...tasks.filter((x) => !x.outside).map((x) => ids[x.key]), ...missing] }).id;
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'the initiative and its tasks');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);

  const dir = join(p.main, '.orbit', 'drain', en.toLowerCase());
  const env = { ...p.env, PATH: `${bin}${delimiter}${p.env.PATH}`, DRAIN_STUB: p.base, DRAIN_TEST_OWNER: JSON.stringify(testOwner()), ORBIT_DRAIN_TICK_SECONDS: '0.1', ORBIT_DRAIN_SPACING_SECONDS: '0' };
  /** Start the loop (for another initiative id when given): { child, done }; done resolves to { status, signal, stdout, stderr }; a run over 90 s is killed. */
  const start = (args = [], extra = {}, initiative = en, script = DRAIN) => {
    const child = spawn(process.execPath, [script, initiative, ...args], { cwd: p.main, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    const late = setTimeout(() => child.kill('SIGKILL'), 90_000);
    const done = new Promise((resolve) => child.on('close', (status, signal) => { clearTimeout(late); resolve({ status, signal, stdout, stderr }); }));
    return { child, done };
  };
  return {
    ...p, ids, en, dir, env, start,
    /** Run the loop to its end. */
    drain: (args, extra) => start(args, extra).done,
    /** Start the loop with its end's background spawn recorded, not run (drain-recording-spawn.mjs): { child, done }. */
    recording: (args, extra) => start(args, extra, en, RECORDING),
    /** Start the loop to be killed at a phase (drain-phase-kill.mjs): { child, done }. */
    killedAt: (phase, args = [], extra = {}) => start(args, { DRAIN_KILL_AT: phase, ...extra }, en, PHASE_KILL),
    /** What the loop's end would have started. */
    spawned: () => lines(join(p.base, 'spawned.jsonl')),
    /** Turn the project-map refresh schedule on, as `orbit design-map refresh --class project schedule` records it, or write `text` there instead. */
    refreshSchedule(text = JSON.stringify({ cadence: 'daily', label: 'fixture', platform: 'darwin' })) {
      mkdirSync(join(p.main, '.orbit', 'project-map'), { recursive: true });
      writeFileSync(join(p.main, '.orbit', 'project-map', 'schedule.json'), text);
    },
    /** The drain-end log's path. */
    endLog: join(p.main, '.orbit', 'project-map', 'drain-end.log'),
    /** What each dispatch of a task does, by task key: { a: [<first dispatch>, <second>] } (orbit-stub.mjs). */
    plan: (steps) => writeFileSync(join(p.base, 'plan.json'), JSON.stringify(Object.fromEntries(Object.entries(steps).map(([k, v]) => [ids[k] ?? k, v])))),
    /** Fail only dispatch's initial fetch, deterministically; null times keeps failing. Calls remain inspectable. */
    failInitialFetch(error, times = 1) {
      const git = spawnExited('sh', ['-c', 'command -v git'], { env, encoding: 'utf8' }).stdout.trim();
      const shim = join(bin, 'git');
      const injector = join(p.base, 'initial-fetch.mjs');
      // Only the injected boundary needs Node. A Node/spawnSync trampoline on every Git read multiplies drain's
      // report-back work while workers are held, and can exhaust the fixture's bounded waits on a loaded host.
      const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`;
      writeFileSync(shim, `#!/bin/sh
if [ -n "$ORBIT_DRAIN_PLAN" ] && [ "$1" = -C ] && [ "$2" = ${quote(p.main)} ] && [ "$3" = fetch ]; then
  exec ${quote(process.execPath)} ${quote(injector)} "$@"
fi
exec ${quote(git)} "$@"
`);
      writeFileSync(injector, `#!${process.execPath}
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2), base = process.env.DRAIN_STUB;
appendFileSync(base + '/calls.jsonl', JSON.stringify({ cmd: 'fetch-injector', args }) + String.fromCharCode(10));
if (process.env.ORBIT_DRAIN_PLAN && args[0] === '-C' && args[1] === ${JSON.stringify(p.main)} && args[2] === 'fetch') {
  const file = base + '/initial-fetch-count';
  let previous = 0;
  try { previous = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (!Number.isSafeInteger(previous) || previous < 0) throw new Error('invalid initial-fetch counter');
  const n = previous + 1;
  writeFileSync(file, String(n));
  appendFileSync(base + '/calls.jsonl', JSON.stringify({ cmd: 'initial-fetch', n }) + String.fromCharCode(10));
  if (${JSON.stringify(times)} === null || n <= ${JSON.stringify(times)}) {
    console.error(${JSON.stringify(error)});
    process.exit(1);
  }
}
const r = spawnSync(${JSON.stringify(git)}, args, { stdio: 'inherit' });
if (r.error) throw r.error;
process.exit(r.status ?? 1);
`);
      chmodSync(shim, 0o755);
    },
    /** Inject one failure per named worker or worktree-add Git operation; all later calls use real Git. */
    failWorkerGit(errors) {
      const git = spawnExited('sh', ['-c', 'command -v git'], { env, encoding: 'utf8' }).stdout.trim();
      const injector = join(p.base, 'worker-git.mjs');
      writeFileSync(join(bin, 'git'), `#!/bin/sh
if [ "$1" = -C ] && [ "$3" = worktree ] && [ "$4" = add ]; then
  exec ${JSON.stringify(process.execPath)} ${JSON.stringify(injector)} "$@"
fi
case "$1" in add|commit|fetch|rebase|push) exec ${JSON.stringify(process.execPath)} ${JSON.stringify(injector)} "$@" ;; esac
exec ${JSON.stringify(git)} "$@"
`, { mode: 0o755 });
      writeFileSync(injector, `
import { existsSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2), errors = ${JSON.stringify(errors)};
const op = args[0] === '-C' ? args[2] : args[0];
const marker = ${JSON.stringify(p.base)} + '/failed-' + op;
if (errors[op] && !existsSync(marker)) {
  writeFileSync(marker, 'injected');
  console.error(errors[op]); process.exit(1);
}
const r = spawnSync(${JSON.stringify(git)}, args, { stdio: 'inherit' });
if (r.error) throw r.error;
process.exit(r.status ?? 1);
`);
    },
    /** Create a file under the scratch folder: the release a held agent waits for, load.json, gh-fail. */
    put: (name, text = '') => writeFileSync(join(p.base, name), text),
    calls: (cmd = 'dispatch') => lines(join(p.base, 'calls.jsonl')).filter((c) => c.cmd === cmd),
    attempts: () => lines(join(dir, 'attempts.jsonl')),
    log: (event) => lines(join(dir, 'log.jsonl')).filter((e) => !event || e.event === event),
    json: (name) => JSON.parse(readFileSync(join(dir, name), 'utf8')),
    /** Worker final messages for assertions after the loop ends, including continued runs. */
    diagnostics() {
      return this.attempts().map(a => {
        let final;
        try { final = readFileSync(join(a.run_dir, 'final.md'), 'utf8').trim(); } catch { final = a.detail ?? 'no final message'; }
        return `${this.key(a.task)} attempt ${a.attempt}: ${a.outcome}: ${final}`;
      }).join('\n');
    },
    /** A task's worktree, as the stub dispatch cuts it. */
    worktree: (k) => join(p.main, '.claude', 'worktrees', `feat-${(ids[k] ?? k).toLowerCase()}`),
    /**
     * Merge the open pull request of a task whose agent left one: close the task on its branch, push the branch onto
     * origin's base and mark the pull request merged, as GitHub does when its checks pass.
     */
    mergePr(k) {
      const id = ids[k] ?? k, wt = join(p.main, '.claude', 'worktrees', `feat-${id.toLowerCase()}`), trunk = p.config.branches.base;
      const closed = p.cli(['done', id], wt);
      assert.equal(closed.status, 0, closed.stderr);
      p.git('-C', wt, 'add', '-A'); p.git('-C', wt, 'commit', '-q', '-m', `close ${id}`);
      p.git('-C', wt, 'fetch', '-q', 'origin', trunk); p.git('-C', wt, 'rebase', '-q', `origin/${trunk}`); p.git('-C', wt, 'push', '-q', 'origin', `HEAD:${trunk}`);
      for (const f of readdirSync(join(p.base, 'prs'))) {
        const file = join(p.base, 'prs', f), pr = JSON.parse(readFileSync(file, 'utf8'));
        if (pr.headRefName === `feat/${id.toLowerCase()}`) writeFileSync(file, JSON.stringify({ ...pr, state: 'MERGED', mergedAt: new Date().toISOString() }));
      }
    },
    /** Wait until the loop has begun n more ticks: the handshake for "it looked again and still did nothing". */
    async ticks(n = 3) {
      const read = () => { try { return JSON.parse(readFileSync(join(dir, 'drain.json'), 'utf8')).ticks ?? 0; } catch { return 0; } };
      const from = read();
      for (const end = Date.now() + 30_000; Date.now() < end; await sleep(50)) if (read() >= from + n) return;
      assert.fail(`timed out waiting for ${n} more ticks`);
    },
    /**
     * Wait until an attempt of a task has reported back as `outcome`. An attempt that reported back any other way
     * fails here with how it came out and its run's final message, rather than at the end of the wait.
     */
    async reported(k, outcome = 'landed') {
      const id = ids[k] ?? k, what = `${k} to have ${outcome}`;
      const final = (a) => { try { return readFileSync(join(a.run_dir, 'final.md'), 'utf8').trim(); } catch { return a.detail ?? 'no final message'; } };
      return this.until(() => {
        const rows = lines(join(dir, 'attempts.jsonl')).filter((a) => a.task === id && !['launching', 'live'].includes(a.outcome));
        const other = rows.find((a) => a.outcome !== outcome);
        if (other && !rows.some((a) => a.outcome === outcome)) assert.fail(`waiting for ${what}: attempt ${other.attempt} reported back as ${other.outcome}, not ${outcome}: ${final(other)}`);
        return rows.find((a) => a.outcome === outcome);
      }, what);
    },
    /** The key of a task id, for assertions that read better by key. */
    key: (id) => Object.keys(ids).find((k) => ids[k] === id) ?? id,
    /** Poll until fn() is truthy; fails after ms, naming what was waited for. */
    async until(fn, what, ms = 30_000) {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) { const v = fn(); if (v) return v; }
      const runs = this.attempts().map(a => {
        const read = name => { try { return readFileSync(join(a.run_dir, name), 'utf8'); } catch { return null; } };
        return { task: this.key(a.task), outcome: a.outcome, exit: read('exit.json'), final: read('final.md') };
      });
      assert.fail(`timed out waiting for ${what}: ${JSON.stringify({ runs, log: this.log().slice(-8) })}`);
    },
  };
}

/** The report's outcomes by task key: { landed: [...], blocked: [...], failed: [...], pending: [...] }, each sorted. */
export const outcomes = (p, report) => Object.fromEntries(['landed', 'blocked', 'failed', 'pending'].map((o) => [o, report[o].map((x) => p.key(x.id)).sort()]));
