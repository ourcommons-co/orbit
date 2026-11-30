// Real drain process, real git origin and backlog CLI; only dispatch/load and GitHub are process-boundary stubs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTask } from '../lib/backlog-source.mjs';
import { routeCandidates } from '../ops/drain_routes.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';

const failed = (id) => ({ id, route: { class: 'ops', detail: 'two runs' }, run_folders: ['run-1', 'run-2'] });
test('route candidates use the fetched task paths and keep the report detail', () => {
  assert.deepEqual(routeCandidates([failed('a')], [{ id: 'a', status: 'TODO', file: 'backlog/a.md' }]),
    [{ ...failed('a'), file: 'backlog/a.md' }]);
});
test('route candidates preserve existing routes and newly closed tasks', () => {
  assert.deepEqual(routeCandidates(['a', 'b', 'c'].map(failed), [
    { id: 'a', route: { class: 'product' } }, { id: 'b', status: 'DONE' }, { id: 'c', status: 'WONTFIX' },
  ]), []);
});
test('route candidates refuse a task missing from the fetched base', () => {
  assert.throws(() => routeCandidates([failed('missing')], []), /no task missing on the fetched base/);
});

function fixture(t, tasks = [{ key: 'a' }]) {
  const p = drainProject(t, { tasks });
  p.plan(Object.fromEntries(tasks.filter((task) => !task.deps).map(({ key }) => [key, [{ land: false }, { land: false }]])));
  return p;
}
const branchOf = (p) => `drain/${p.en.toLowerCase()}-routes`;
const fileOf = (p, key) => `backlog/${p.ids[key].toLowerCase()}.md`;
const remoteFiles = (p) => p.git('-C', p.main, 'diff', '--name-only', `origin/${p.config.branches.base}`, `origin/${branchOf(p)}`).split('\n');
const remoteTask = (p, key) => parseTask(p.git('-C', p.main, 'show', `origin/${branchOf(p)}:${fileOf(p, key)}`)).fm;
const worktrees = (p) => p.git('-C', p.main, 'worktree', 'list', '--porcelain');
function creates(p) {
  let text;
  try { text = readFileSync(join(p.base, 'pr-create.jsonl'), 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return text.trim().split('\n').map(JSON.parse);
}
function assertFailed(p, result) {
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(p.json('report.json'), report);
  assert.equal(report.complete, false);
  assert.equal(report.failed[0].attempts, 2);
  assert.equal(report.failed[0].run_folders.length, 2);
  assert.ok(report.failed[0].route.command.startsWith('orbit backlog route '));
  return report;
}

test('--land-routes publishes only the failed files together, using the report details and run folders', async (t) => {
  const p = fixture(t, [{ key: 'a' }, { key: 'b' }, { key: 'blocked', deps: ['a'] }]);
  const base = p.git('-C', p.main, 'rev-parse', `origin/${p.config.branches.base}`);
  const report = assertFailed(p, await p.drain(['--land-routes', '--json']));
  assert.deepEqual(report.routes_pr, { number: 900, url: 'https://example.invalid/project/pull/900' });
  assert.equal(report.routes_pr_error, undefined);
  assert.deepEqual(remoteFiles(p).sort(), [fileOf(p, 'a'), fileOf(p, 'b')].sort());
  assert.equal(p.git('-C', p.main, 'rev-parse', `origin/${branchOf(p)}^`), base, 'one commit from origin/base');
  for (const key of ['a', 'b']) {
    const fm = remoteTask(p, key), task = report.failed.find((row) => row.id === p.ids[key]);
    assert.deepEqual(fm.route, { class: 'ops', detail: task.route.detail });
    assert.equal(fm.owner, 'operator');
    assert.equal(fm.stream, 'needs_operator');
    const source = parseTask(readFileSync(join(p.attempts().find((a) => a.task === p.ids[key]).worktree, fileOf(p, key)), 'utf8')).fm;
    assert.equal(source.route, undefined, 'the failed agent worktree stays untouched');
  }
  const [pr, ...extra] = creates(p);
  assert.deepEqual(extra, [], 'one combined pull request');
  assert.equal(pr.args[pr.args.indexOf('--base') + 1], p.config.branches.base);
  assert.equal(pr.args[pr.args.indexOf('--head') + 1], branchOf(p));
  for (const task of report.failed) {
    assert.ok(pr.body.includes(task.id));
    for (const folder of task.run_folders) assert.ok(pr.body.includes(folder));
  }
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /Routes pull request: #900/);
  assert.equal(p.git('-C', p.main, 'rev-parse', `origin/${p.config.branches.base}`), base, 'the loop never merges');
  assert.ok(!worktrees(p).includes('routes-worktree'));
});

test('without the flag the failed tasks remain report-only, with no route commit or PR', async (t) => {
  const p = fixture(t);
  const report = assertFailed(p, await p.drain(['--json']));
  assert.equal(report.routes_pr, undefined);
  assert.equal(report.routes_pr_error, undefined);
  assert.deepEqual(creates(p), []);
  assert.equal(p.git('-C', p.main, 'branch', '--list', 'drain/*'), '');
  assert.equal(parseTask(readFileSync(join(p.main, fileOf(p, 'a')), 'utf8')).fm.route, undefined);
});

test('--land-routes with no failed task creates no branch, worktree or pull request', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const preview = await p.drain(['--check', '--land-routes', '--json']);
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(existsSync(p.dir), false, '--check does not create drain state or publication worktrees');
  assert.deepEqual(creates(p), []);
  const result = await p.drain(['--land-routes', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).failed, []);
  assert.equal(JSON.parse(result.stdout).routes_pr, undefined);
  assert.deepEqual(creates(p), []);
  assert.equal(p.git('-C', p.main, 'branch', '--list', 'drain/*'), '');
  assert.ok(!worktrees(p).includes('routes-worktree'));
});

test('a task already routed on the base is omitted, and all-routed drains publish nothing', async (t) => {
  const p = fixture(t, [{ key: 'a' }, { key: 'b' }]);
  assertFailed(p, await p.drain(['--json']));
  assert.equal(p.cli(['route', p.ids.a, 'product', '--detail', 'keep this decision']).status, 0);
  p.git('-C', p.main, 'add', fileOf(p, 'a'));
  p.git('-C', p.main, 'commit', '-qm', 'operator routed a');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const report = assertFailed(p, await p.drain(['--land-routes', '--json']));
  assert.equal(report.routes_pr.number, 900);
  assert.deepEqual(remoteFiles(p), [fileOf(p, 'b')]);
  assert.deepEqual(remoteTask(p, 'a').route, { class: 'product', detail: 'keep this decision' });
  assert.ok(!creates(p)[0].body.includes(p.ids.a));
  // Simulate the operator merging it, then run the drain again.
  p.git('-C', p.main, 'merge', '--ff-only', branchOf(p));
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  writeFileSync(join(p.base, 'prs', '900.json'), JSON.stringify({ number: 900, state: 'MERGED', headRefName: branchOf(p) }));
  const again = assertFailed(p, await p.drain(['--land-routes', '--json']));
  assert.equal(again.routes_pr, undefined);
  assert.equal(again.routes_pr_error, undefined);
  assert.equal(creates(p).length, 1);
  assert.ok(!worktrees(p).includes('routes-worktree'));
});

test('gh publication failure keeps the pushed route commit and the original failed report', async (t) => {
  const p = fixture(t);
  p.put('gh-create-fail');
  const report = assertFailed(p, await p.drain(['--land-routes', '--json']));
  assert.equal(report.routes_pr, undefined);
  assert.match(report.routes_pr_error, /gh: publication refused.*; retained commit/s);
  assert.deepEqual(remoteFiles(p), [fileOf(p, 'a')]);
  assert.equal(remoteTask(p, 'a').route.detail, report.failed[0].route.detail);
  assert.ok(creates(p)[0].body.includes(report.failed[0].run_folders[1]));
  assert.ok(worktrees(p).includes('routes-worktree'));
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /Routes pull request error:/);
});

test('an uneditable task aborts the combined route and removes the uncommitted worktree', async (t) => {
  const p = fixture(t, [{ key: 'a' }, { key: 'b' }]);
  const file = join(p.main, fileOf(p, 'b'));
  writeFileSync(file, readFileSync(file, 'utf8').replace('owner: agent', '"owner": agent'));
  p.git('-C', p.main, 'add', fileOf(p, 'b'));
  p.git('-C', p.main, 'commit', '-qm', 'quoted key readable but not safely editable');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const report = assertFailed(p, await p.drain(['--land-routes', '--json']));
  assert.match(report.routes_pr_error, /layout this command cannot edit safely/);
  assert.equal(report.routes_pr, undefined);
  assert.equal(p.git('-C', p.main, 'branch', '--list', 'drain/*'), '');
  assert.equal(p.git('-C', p.main, 'ls-remote', '--heads', 'origin', 'refs/heads/drain/*'), '');
  assert.deepEqual(creates(p), []);
  assert.ok(!worktrees(p).includes('routes-worktree'));
  assert.equal(existsSync(join(p.dir, 'routes-worktree')), false);
  assert.equal(parseTask(readFileSync(join(p.main, fileOf(p, 'a')), 'utf8')).fm.route, undefined);
});

test('a refused push retains the local route commit, creates no PR, and leaves the drain exit unchanged', async (t) => {
  const p = fixture(t);
  const hook = join(p.base, 'origin.git', 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\necho "route push refused" >&2\nexit 1\n');
  chmodSync(hook, 0o755);
  const report = assertFailed(p, await p.drain(['--land-routes', '--json']));
  assert.match(report.routes_pr_error, /route push refused/);
  assert.equal(report.routes_pr, undefined);
  assert.equal(p.git('-C', p.main, 'ls-remote', '--heads', 'origin', `refs/heads/${branchOf(p)}`), '');
  assert.equal(parseTask(p.git('-C', p.main, 'show', `${branchOf(p)}:${fileOf(p, 'a')}`)).fm.route.detail, report.failed[0].route.detail);
  assert.deepEqual(creates(p), []);
  assert.ok(worktrees(p).includes('routes-worktree'));
});

test('a once-failed task is routed', async (t) => {
  const p = fixture(t);
  p.plan({ a: [{ land: false, hold: 'release' }] });
  const run = p.start(['--land-routes', '--json']);
  await p.until(() => p.attempts().some((a) => a.outcome === 'live'), 'a live attempt');
  writeFileSync(join(p.dir, 'STOP'), '');
  p.put('release');
  const result = await run.done;
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ended_by, 'stop');
  assert.equal(report.live, false);
  assert.equal(report.failed[0].attempts, 1);
  assert.match(report.failed[0].route.detail, /failed once and was not continued/);
  assert.deepEqual(remoteTask(p, 'a').route, { class: 'ops', detail: report.failed[0].route.detail });
  assert.equal(creates(p).length, 1);
});

test('an interrupted drain’s routes are published by the next start', async (t) => {
  const p = fixture(t, [{ key: 'a' }, { key: 'b', deps: ['a'] }]);
  const killed = await p.killedAt('reported', ['--json']).done;
  assert.equal(killed.signal, 'SIGKILL', killed.stderr);
  const attempts = p.attempts();
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].outcome, 'ended');
  const next = await p.killedAt('prelaunch', ['--land-routes', '--json']).done;
  assert.equal(next.signal, 'SIGKILL', next.stderr);
  assert.deepEqual(p.attempts(), attempts, 'catch-up publishes before the first launch');
  assert.equal(p.json('report.json').routes_pr.number, 900);
  assert.match(remoteTask(p, 'a').route.detail, /failed once and was not continued/);
  const resumed = await p.drain(['--land-routes', '--json']);
  assert.equal(resumed.status, 1, resumed.stderr);
  assert.equal(JSON.parse(resumed.stdout).routes_pr.number, 900);
  assert.equal(creates(p).length, 1, 'one PR across interrupted sittings');
  assert.ok(!worktrees(p).includes('routes-worktree'));
});

test('a backlog CLI without route is reported, not thrown', async (t) => {
  const p = fixture(t);
  const cli = join(p.main, 'bin', 'backlog');
  writeFileSync(cli, '#!/bin/sh\necho "unknown verb: $1; usage: backlog list|done" >&2\nexit 1\n');
  p.git('-C', p.main, 'add', 'bin/backlog');
  p.git('-C', p.main, 'commit', '-qm', 'CLI without route');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  // A post-checkout hook records any route worktree creation, even one immediately removed.
  const marker = join(p.base, 'cut-route-worktree');
  const hook = join(p.main, '.git', 'hooks', 'post-checkout');
  writeFileSync(hook, `#!/bin/sh\ncase "$PWD" in *routes-worktree) touch '${marker}' ;; esac\n`);
  chmodSync(hook, 0o755);
  const report = assertFailed(p, await p.drain(['--land-routes', '--json']));
  assert.equal(report.routes_pr_error, 'the backlog CLI has no route verb');
  assert.equal(report.routes_pr, undefined);
  assert.equal(existsSync(marker), false, 'no route worktree was cut');
  assert.ok(!worktrees(p).includes('routes-worktree'));
  assert.deepEqual(creates(p), []);
});

test('an unreadable earlier report is diagnosed and supplies no routes', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const killed = await p.killedAt('reported', ['--json']).done;
  assert.equal(killed.signal, 'SIGKILL', killed.stderr);
  writeFileSync(join(p.dir, 'report.json'), '{broken');
  const result = await p.drain(['--land-routes', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(JSON.parse(result.stdout).previous_report_error, /JSON|position|property/i);
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /Earlier report unreadable:/);
  assert.deepEqual(creates(p), []);
});

test('catch-up omits a once-failed task that landed by hand', async (t) => {
  const p = fixture(t);
  assert.equal((await p.killedAt('reported', ['--json']).done).signal, 'SIGKILL');
  assert.equal(p.cli(['done', p.ids.a]).status, 0);
  p.git('-C', p.main, 'add', fileOf(p, 'a'));
  p.git('-C', p.main, 'commit', '-qm', 'landed by hand');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const result = await p.drain(['--land-routes', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(creates(p), []);
  assert.equal(JSON.parse(result.stdout).landed[0].id, p.ids.a);
});

test('an overlapping start cannot publish the lease holder’s live report', async (t) => {
  const p = fixture(t);
  const killed = await p.killedAt('reported', ['--json']).done;
  assert.equal(killed.signal, 'SIGKILL', killed.stderr);
  p.plan({ a: [{ land: false }, { hold: 'release', land: false }] });
  const holder = p.start(['--json']);
  await p.until(() => p.attempts().some((a) => a.attempt === 2 && a.outcome === 'live'), 'continuation launch');
  const overlapping = await p.drain(['--land-routes', '--json']);
  assert.equal(overlapping.status, 2, overlapping.stderr);
  assert.match(overlapping.stderr, /lock busy|already running/);
  assert.deepEqual(creates(p), []);
  p.put('release');
  assert.equal((await holder.done).status, 1);
});

test('later failures extend the catch-up pull request instead of opening another', async (t) => {
  const p = fixture(t, [{ key: 'a' }, { key: 'b' }]);
  const first = await p.killedAt('reported', ['--workers', '1', '--json']).done;
  assert.equal(first.signal, 'SIGKILL', first.stderr);
  const second = await p.drain(['--workers', '1', '--land-routes', '--json']);
  const report = assertFailed(p, second);
  assert.equal(report.routes_pr.number, 900);
  assert.equal(report.routes_pr_error, undefined);
  assert.equal(creates(p).length, 1);
  assert.deepEqual(remoteFiles(p).sort(), [fileOf(p, 'a'), fileOf(p, 'b')].sort());
  assert.match(remoteTask(p, 'a').route.detail, /failed once and was not continued/);
  assert.equal(remoteTask(p, 'b').route.detail, report.failed.find((r) => r.id === p.ids.b).route.detail);
  const pr = JSON.parse(readFileSync(join(p.base, 'prs', '900.json'), 'utf8'));
  assert.ok(pr.body.includes(p.ids.a) && pr.body.includes(p.ids.b));
  assert.ok(!worktrees(p).includes('routes-worktree'));
});
