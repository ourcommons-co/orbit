import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { spawnExited } from './child-status.mjs';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { makeProject } from './project.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { initProgram, loadProgram, logProgram } from '../../chain/program.mjs';
import { readLog } from '../../chain/run.mjs';

export const CHAIN = path.resolve(import.meta.dirname, '../../chain');
export async function programFixture(t) {
  const root = makeProject(), home = path.join(root, 'home'), runRoot = path.join(root, '.orbit/chain');
  const programsRoot = path.join(root, '.orbit/programs'), id = 'fixture-program', dir = path.join(programsRoot, id);
  const sessions = path.join(root, 'pty-sessions');
  mkdirSync(home); mkdirSync(runRoot, { recursive: true });
  t.after(() => {
    // The owner outlives a driver's outer timeout. End every PTY session group,
    // including fzf reloads/previews, and prove absence before removing files.
    if (existsSync(sessions)) {
      const cleanup = spawnExited('python3', [path.join(import.meta.dirname, 'open_view_processes.py'), sessions], {
        encoding: 'utf8', timeout: 10_000,
      });
      assert.equal(cleanup.status, 0, cleanup.error?.message || cleanup.stderr);
    }
    rmSync(root, { recursive: true, force: true });
  });
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE_|GH_|GITHUB_)/.test(k))),
    HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: runRoot,
    CHAIN_PROGRAMS_DIR: programsRoot, CHAIN_WAIT_POLL_MS: '10', PROGRAM_PTY_SESSIONS: sessions };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: root, env, encoding: 'utf8' });
  git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const at = Date.now(), readings = { at, memory: { level: 1 }, cpu_idle_pct: 90, processes: { count: 10, limit: 1000 }, sessions: { count: 1, stale: 0, source: 'registry' }, github: { remaining: 90, limit: 100 }, claude: { windows: [] }, codex: { windows: [] }, ci: { queued: 0, in_progress: 0 } };
  const alive = new Set(), launches = [], waiters = [];
  const opts = { root, runRoot, programsRoot, dir, base: 'origin/staging', records: [], readings, at,
    sh: () => ({ code: 1, stdout: '', stderr: 'no GitHub reading in this fixture' }),
    isAlive: pid => alive.has(pid), workspace: () => ({ worktree: root, branch: 'fixture', main: root }),
    sessionObservation: () => ({ pct: null, cost_usd: null }),
    spawnWaiter: info => { waiters.push(info); const pid = 2000 + waiters.length; alive.add(pid); return pid; },
    launch: info => {
      assert.ok(existsSync(path.join(dir, 'lock')), 'boundary spawn is held under the state lock');
      const record = { info, pid: 1000 + launches.length, released: false, cancelled: false };
      launches.push(record);
      return { pid: record.pid, release() {
        assert.equal(readLog(dir).at(-1).event, 'boundary-launched');
        assert.equal(loadProgram(id, { dir, runRoot }).state.boundary.pid, record.pid);
        record.released = true; alive.add(record.pid);
      }, cancel() { record.cancelled = true; alive.delete(record.pid); } };
    },
  };
  await initProgram('plans/fixture-program/PROGRAM.md', opts);
  const stateFile = path.join(dir, 'program.json');
  const state = () => JSON.parse(readFileSync(stateFile, 'utf8'));
  const edit = fn => { const s = state(); fn(s); writeFileSync(stateFile, JSON.stringify(s)); };
  edit(s => { s.snapshot.limits.budget_usd = 100; s.snapshot.limits.unattended_mints = 2; });
  const cli = (args, script = 'program.mjs', extra = {}) => spawnExited(process.execPath, [path.join(CHAIN, script), ...args], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8' });
  const log = (event, fields) => logProgram(id, event, fields, opts);
  const member = (runId = 'member', plan = 'plans/two-unit/PLAN.md') => {
    const r = cli(['init', plan, runId, '--program', id], 'run.mjs');
    assert.equal(r.status, 0, r.stderr);
    const rd = path.join(runRoot, runId);
    writeFileSync(path.join(rd, 'authorisation.md'), 'Fixture run grant\n');
    const append = (event, fields = {}) => appendFileSync(path.join(rd, 'log.jsonl'), `${JSON.stringify({ event, ts: new Date(at).toISOString(), session_id: 'agent', ...fields })}\n`);
    const ctx = () => { const run = JSON.parse(readFileSync(path.join(rd, 'run.json'), 'utf8')); return { dir: rd, runId, run, plan: run.plan_snapshot, entries: readLog(rd), stopFile: false, programContext: loadProgram(id, { dir, runRoot }) }; };
    return { runId, dir: rd, append, ctx };
  };
  return { root, home, runRoot, id, dir, opts, env, git, cli, log, edit, state, member, alive, launches, waiters, entries: () => readLog(dir), context: () => loadProgram(id, { dir, runRoot }) };
}
