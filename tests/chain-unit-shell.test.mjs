import './helpers/chain-project.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readLog } from '../chain/run.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { makeProject } from './helpers/project.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const orbit = join(import.meta.dirname, '../bin/orbit');
const task = 'T-FIXTURE00001';
const usage = { input: 8, output: 6, cache_creation: 2, cache_read: 1 };

function fixture(t, { provider = 'claude', custom = false } = {}) {
  const main = makeProject({ patch(config) {
    if (!custom) config.backlog.cli = 'bin/backlog_cli.mjs';
  } });
  t.after(() => rmSync(main, { recursive: true, force: true }));
  const home = join(main, '.scratch'), bin = join(home, 'bin'), runs = join(home, 'runs');
  mkdirSync(bin, { recursive: true });
  const worktree = n => join(main, '.worktrees', `dry-unit-${n}`);
  const env = {
    ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:${process.env.PATH}`, // path-allow: fixture commands plus real Git, Bash, jq and Node
    CHAIN_REPO_ROOT: main, CHAIN_RUNS_DIR: runs, CHAIN_UNIT: '1', CHAIN_SESSION_ID: 'agent',
    CHAIN_PROVIDER: provider, REAL_ORBIT: orbit, GIT_CONFIG_NOSYSTEM: '1',
  };
  function run(command, args, cwd = main, extra = {}) {
    return spawnExited(command, args, { cwd, env: { ...env, ...extra }, encoding: 'utf8', timeout: 30_000 });
  }
  function ok(result) {
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return result.stdout;
  }
  const git = (...args) => ok(run('git', args));
  const script = (path, text) => writeFileSync(path, '#!/bin/sh\nset -eu\n' + text, { mode: 0o755 });
  script(join(main, 'bin/backlog_cli.mjs'), `case "$1" in
    list) echo '{"ok":true,"data":[]}' ;;
    show) if [ "$2" = dependency ]; then echo "$DEP_ROW"; else echo "$TASK_ROW"; fi ;;
    ready) echo "$READY"; exit "\${READY_RC:-0}" ;;
    *) exit 2 ;;
  esac`);
  script(join(bin, 'orbit'), `case "$1 $2" in
    'chain base-verdict') cat "$HOME/verdict"; exit "\${BASE_RC:-0}" ;;
    'chain ci-rounds') echo '{"ci_attempts":2}'; exit "\${ROUNDS_RC:-0}" ;;
    'chain usage') echo "$MEASURED"; exit "\${USAGE_RC:-0}" ;;
    'chain context-pct') echo '{"pct":10}'; exit "\${CONTEXT_RC:-0}" ;;
    'chain run') if [ "$3" = boundary ] && [ -n "\${GATE:-}" ]; then echo "$GATE"; exit 0; fi ;;
  esac
  exec "$REAL_ORBIT" "$@"`);
  script(join(bin, 'gh'), `case "$1 $2" in
    'pr list') echo "$OPEN_PRS" ;;
    'pr view') cat "$HOME/pr.json" ;;
    'pr edit') cp "$5" "$HOME/published" ;;
    *) exit 2 ;;
  esac`);
  script(join(bin, 'npm'), '[ "$1" = ci ] && echo "installed in $PWD"');
  writeFileSync(join(main, 'package-lock.json'), '{}');
  writeFileSync(join(main, '.gitignore'), '.scratch/\n.worktrees/\n');
  const plan = 'plans/two-unit/PLAN.md';
  const planFile = join(main, plan);
  writeFileSync(planFile, readFileSync(planFile, 'utf8').replace('units:\n', `engine:\n  provider: ${provider}\nunits:\n`));
  git('add', '-A');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'unit shell fixture');
  git('remote', 'add', 'origin', main);
  Object.assign(env, {
    OPEN_PRS: '[]', TASK_ROW: JSON.stringify({ ok: true, data: { status: 'TODO', owner: 'agent', depends_on: [] } }),
    READY: '{"ok":true,"data":{"ready":true}}', MEASURED: JSON.stringify({ tokens: usage, cost_usd: 1, throttled: 3 }),
  });
  const dir = join(runs, 'run');
  ok(run(orbit, ['chain', 'run', 'init', plan, 'run']));
  const verdict = value => writeFileSync(join(home, 'verdict'), JSON.stringify(value));
  verdict({ status: 'green' });
  const events = () => readLog(dir);
  function start(tasks = [task], extra = {}, shell = 'bash') {
    return run(shell, ['-c', 'exec "$@"', 'tool', orbit, 'chain', 'run', 'unit-shell-start', 'run', '--unit', '1', ...tasks], main, extra);
  }
  function prepareClose(n = 1, mode = 'coordinator') {
    const wt = worktree(n), branch = `chore/dry-unit-${n}`;
    git('worktree', 'add', wt, '-b', branch);
    mkdirSync(join(wt, '.scratch'));
    const snapshot = { state: mode === 'none' ? 'OPEN' : 'MERGED', headRefName: branch,
      headRefOid: 'tip', mergeCommit: mode === 'none' ? null : { oid: 'landed' },
      statusCheckRollup: [{ name: 'ci-ok', conclusion: 'SUCCESS', detailsUrl: 'https://example.invalid/runs/42/job/3' }] };
    const pr = value => writeFileSync(join(home, 'pr.json'), JSON.stringify(value));
    pr(snapshot);
    const inputs = { closed: [task], routed: [], found: [], minted: [], lesson: 'none' };
    writeFileSync(join(wt, '.scratch/unit'), JSON.stringify(inputs));
    writeFileSync(join(wt, '.scratch/handover'), 'Read the cursor.');
    writeFileSync(join(wt, '.scratch/body draft'), 'Keep this.\n<!-- final-ci -->pending<!-- /final-ci -->\n');
    const close = (extra = {}) => run(orbit, ['chain', 'run', 'unit-shell-close', 'run', '--unit', String(n), '--pr', '7',
      '--merge-mode', mode, '--body-draft', '.scratch/body draft', '--body', '.scratch/published',
      '--handover-body', '.scratch/handover', '--unit-end-file', '.scratch/unit'], wt, extra);
    return { wt, pr, snapshot, close, inputs };
  }
  return { home, dir, worktree, ok, start, prepareClose, events, verdict };
}

for (const shell of ['bash', 'zsh']) test(`start from ${shell} accepts a large green verdict and records the retained tasks in the new worktree`, t => {
  const f = fixture(t);
  f.verdict({ status: 'green', detail: 'x'.repeat(30000) });
  const out = f.ok(f.start([task], { OPEN_PRS: '[{"number":8,"headRefName":"other-branch"}]' }, shell));
  assert.ok(out.includes('x'.repeat(30000)));
  assert.ok(out.includes(`orbit-worktree-created: ${f.worktree(1)}`));
  assert.ok(out.includes(`installed in ${f.worktree(1)}`));
  const [refresh, started] = f.events().slice(-2);
  assert.equal(refresh.event, 'backlog-refreshed');
  assert.deepEqual([started.event, started.plan_unit, started.unit, started.tasks], ['unit-start', 'first', 1, [task]]);
});

test('start prints the gate or base verdict and leaves the worktree absent on every pre-creation pause', t => {
  const f = fixture(t);
  for (const gate of [{ action: 'stop' }, { action: 'wait' }, { action: 'go', directives: ['read this'] }]) {
    assert.deepEqual(JSON.parse(f.ok(f.start([], { GATE: JSON.stringify(gate) }))), gate);
    assert.equal(existsSync(f.worktree(1)), false);
  }
  for (const [status, rc] of [['pending', '3'], ['unknown', '4'], ['red', '1'], ['red', '0'], ['green', '7']]) {
    f.verdict({ status });
    const r = f.start([], { BASE_RC: rc });
    assert.equal(r.status, status === 'green' ? 1 : 0, r.stderr);
    assert.ok(r.stdout.includes(JSON.stringify({ status })));
    assert.equal(existsSync(f.worktree(1)), false);
  }
  f.verdict({ status: 'green' });
  assert.match(f.ok(f.start([], { OPEN_PRS: '[{"number":8,"headRefName":"chore/dry-unit-23"}]' }, 'zsh')), /dry-unit-23/);
  assert.equal(existsSync(f.worktree(1)), false);
});

test('an empty task list reaches the run’s unit-dropped refusal and recovery preserves the worktree', t => {
  const f = fixture(t);
  const r = f.start([]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /logs unit-dropped/);
  writeFileSync(join(f.worktree(1), 'unfinished'), 'keep');
  assert.match(f.ok(f.start()), /\?\? unfinished/);
  assert.ok(f.events().every(e => e.event !== 'unit-start'));
});

test('an unfinished dependency pauses start and names the task to drop', t => {
  const f = fixture(t);
  const out = f.ok(f.start([task], {
    TASK_ROW: '{"ok":true,"data":{"status":"TODO","owner":"agent","depends_on":["dependency"]}}',
    DEP_ROW: '{"ok":true,"data":{"status":"BLOCKED"}}',
  }));
  assert.ok(out.includes(`Review drop ${task}; dependency dependency is not DONE`));
  assert.equal(f.events().at(-1).event, 'run-init');
});

for (const [status, owner] of [['DONE', 'agent'], ['WONTFIX', 'agent'], ['BLOCKED', 'agent'], ['TODO', 'operator']]) {
  test(`start pauses for a ${status} task owned by ${owner}`, t => {
    const f = fixture(t);
    const out = f.ok(f.start([task], { TASK_ROW: JSON.stringify({ ok: true, data: { status, owner, depends_on: [] } }) }));
    assert.ok(out.includes(`Review drop ${task}`));
    assert.equal(f.events().at(-1).event, 'run-init');
  });
}

test('a failed readiness check prints the refusal and leaves the unit unstarted', t => {
  const f = fixture(t);
  const result = f.start([task], { READY: '{"ok":false,"reason":"spec_missing"}', READY_RC: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /spec_missing/);
  assert.equal(f.events().at(-1).event, 'run-init');
});

test('custom adapters receive a worktree for their refresh without probing readiness', t => {
  const f = fixture(t, { custom: true });
  assert.match(f.ok(f.start()), /Custom backlog: continue step 3/);
  assert.equal(existsSync(f.worktree(1)), true);
  assert.equal(f.events().at(-1).event, 'run-init');
});

for (const [action, provider, n, mode] of [
  ['continue', 'claude', 1, 'coordinator'], ['handover', 'codex', 1, 'coordinator'],
  ['stop', 'claude', 2, 'coordinator'], ['operator stop', 'claude', 1, 'none'],
]) test(`close records final PR evidence, consumes the drafts and follows ${action}`, t => {
  const f = fixture(t, { provider }), { wt, close, inputs } = f.prepareClose(n, mode);
  f.ok(close({ CHAIN_REPO_ROOT: undefined, CONTEXT_RC: provider === 'codex' ? '1' : '0' }));
  assert.equal(readFileSync(join(f.home, 'published'), 'utf8').trim(),
    'Keep this.\n<!-- final-ci -->ci-ok run 42; final PR head tip; result success.<!-- /final-ci -->');
  const events = f.events().slice(1), [end] = events;
  assert.equal(end.event, 'unit-end');
  for (const [key, value] of Object.entries({ ...inputs, unit: n, pr: 7, merge_sha: mode === 'none' ? null : 'landed',
    ci_attempts: 2, usage, cost_usd: provider === 'claude' ? 1 : null, throttled: 3 })) assert.deepEqual(end[key], value, key);
  assert.equal(existsSync(wt), false);
  const tail = events.slice(1).map(e => e.event);
  if (action === 'handover') {
    assert.deepEqual(tail, ['handover-written', 'handover-ready']);
    assert.equal(events.at(-1).next_unit, 2);
    assert.match(readFileSync(join(f.dir, 'handover-2.md'), 'utf8'), /Read the cursor\./);
  } else if (action === 'continue') {
    assert.deepEqual(tail, ['context']);
  } else {
    assert.deepEqual(tail, mode === 'none' ? ['stop', 'summary'] : ['context', 'stop', 'summary']);
    assert.equal(events.at(-1).stop_reason, mode === 'none' ? "operator: PR #7 waits for the operator's merge" : 'plan-complete');
  }
});

test('close refuses missing final-head CI and a rejected unit-end leaves the worktree recoverable', t => {
  const f = fixture(t), { wt, pr, snapshot, close } = f.prepareClose();
  pr({ ...snapshot, statusCheckRollup: [] });
  const red = close();
  assert.notEqual(red.status, 0);
  assert.match(red.stderr, /need one successful ci-ok/);
  assert.equal(existsSync(join(f.home, 'published')), false);
  pr(snapshot);
  writeFileSync(join(wt, '.scratch/unit'), '{"closed":42}');
  const invalid = close();
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /unit-end does not meet the event contract/);
  assert.equal(f.events().at(-1).event, 'run-init');
  assert.ok(existsSync(join(wt, '.scratch/handover')));
});
