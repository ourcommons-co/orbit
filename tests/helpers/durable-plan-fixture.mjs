import { mkdtempSync, mkdirSync, realpathSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { adoptFixture, withoutOrbitEnv } from './ops-fixture.mjs';
import { spawnExited } from './child-status.mjs';
import { hermeticGit } from './hermetic-git.mjs';

export const orbit = resolve('bin/orbit');
export const actor = { provider: 'codex', session_id: 'session-one' };
export const task = { kind: 'task', id: 'T-FIXTURE' };
export const createInput = () => ({
  writer: actor, reason: 'Initial explicit plan', goal: { text: 'Ship the fixture', source: { kind: 'task', ref: 'T-FIXTURE' } },
  bindings: [task], steps: [{ id: 'build', text: 'Build', status: 'in_progress' }, { id: 'verify', text: 'Verify', status: 'pending', depends_on: ['build'] }],
});
export const assignmentInput = (step_id = 'build') => ({
  step_id, step_revision: 1, binding: task, scope: 'fixture acceptance', role: 'implementation',
  requested: { provider: 'codex', model: 'fixture-model', effort: 'high' }, mode: 'fixed', operator_lock: true,
  acceptance_ref: 'acceptance:v1', policy_ref: 'policy:v1', qualification_ref: 'qualification:v1',
  input_refs: ['requirements:v1'], recovery_refs: [], provenance: { kind: 'operator', ref: 'decision:fixture' },
});
export function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-plan-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), main = join(root, 'main');
  mkdirSync(home); mkdirSync(main);
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'), GIT_CONFIG_NOSYSTEM: '1' };
  const git = (args, cwd = main) => {
    const r = spawnExited('git', args, { cwd, env, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
    return r.stdout.trim();
  };
  git(['init', '-b', 'main']); hermeticGit(main, { env });
  git(['config', 'user.name', 'Fixture']); git(['config', 'user.email', 'fixture@example.test']);
  git(['commit', '--allow-empty', '-m', 'fixture']);
  adoptFixture(main);
  const worktree = join(root, 'work-tree'), other = join(root, 'work_tree');
  git(['worktree', 'add', '-b', 'first', worktree]); git(['worktree', 'add', '-b', 'second', other]);
  function cli(args, input, cwd = worktree, extra = {}) {
    return spawnExited(orbit, ['plan', ...args], { cwd, env: { ...env, ...extra }, encoding: 'utf8', input: input === undefined ? undefined : JSON.stringify(input), timeout: 15000 });
  }
  function concurrent(args, input, cwd = worktree) {
    return new Promise((resolvePromise, reject) => {
      const p = spawn(orbit, ['plan', ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      p.stdout.on('data', c => { stdout += c; }); p.stderr.on('data', c => { stderr += c; });
      p.on('error', reject); p.on('exit', (status, signal) => signal ? reject(new Error(`CLI killed by ${signal}`)) : resolvePromise({ status, stdout, stderr }));
      p.stdin.end(JSON.stringify(input));
    });
  }
  return { root, home, main, worktree, other, env, git, cli, concurrent };
}
export function mutation(command, plan, input) {
  return [command, '--plan', plan.plan_id, '--expected-revision', String(plan.revision), '--input', '-', '--json'];
}
export const firstCreate = ['create', '--expected-revision', '0', '--input', '-', '--json'];
